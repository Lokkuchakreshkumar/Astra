/**
 * Model Gateway (Phase 03) — the single door to every provider.
 * Responsibilities: registry resolution, capability validation, per-provider
 * rate limiting, timeout composition, usage capture. Credentials never
 * appear in returned errors (providers sanitize; the gateway never adds
 * headers to traces).
 */
import { modelRequestSchema, modelResponseSchema } from "../contracts/models.js";
import { ModelRegistryError } from "./registry.js";
import { ProviderError } from "./providers/openai-compatible.js";

export class ModelGatewayError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Required capabilities implied by a request's shape. */
export function requiredCapabilities(request) {
  const caps = new Set(["text"]);
  if (request.tools?.length) caps.add("tool_calling");
  if (request.responseFormat?.type === "json_schema") caps.add("structured_output");
  if (request.messages.some((m) => m.parts.some((p) => p.type === "image_ref" || p.type === "image_base64"))) caps.add("vision");
  return [...caps];
}

/** Per-provider minimum-interval rate limiter (simple, deterministic). */
export function createRateLimiter({ minIntervalMs = 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), clock = () => Date.now() } = {}) {
  let nextAllowedAt = 0;
  let chain = Promise.resolve();
  return {
    async acquire() {
      const task = chain.then(async () => {
        const now = clock();
        if (now < nextAllowedAt) await sleep(nextAllowedAt - now);
        nextAllowedAt = Math.max(clock(), nextAllowedAt) + minIntervalMs;
      });
      chain = task.catch(() => {});
      return task;
    },
  };
}

export function createModelGateway({
  registry,
  providers, // { [providerId]: adapter }
  defaultTimeoutMs = 60_000,
  rateLimits = {}, // { [providerId]: minIntervalMs }
  sleep,
}) {
  if (!registry) throw new ModelGatewayError("GATEWAY_CONFIG", "registry is required");
  const limiters = new Map();

  function limiterFor(providerId) {
    if (!limiters.has(providerId)) {
      limiters.set(
        providerId,
        createRateLimiter({ minIntervalMs: rateLimits[providerId] ?? 0, sleep })
      );
    }
    return limiters.get(providerId);
  }

  function resolveTarget(request) {
    if (request.model === "auto") {
      throw new ModelGatewayError(
        "MODEL_ROUTING_REQUIRED",
        "request.model is 'auto' — the Model Router must select a concrete model before the gateway"
      );
    }
    let entry;
    try {
      entry = registry.require(request.model);
    } catch (err) {
      if (err instanceof ModelRegistryError) throw err;
      throw err;
    }
    const adapter = providers?.[entry.provider];
    if (!adapter) {
      throw new ModelGatewayError(
        "PROVIDER_UNAVAILABLE",
        `no adapter configured for provider ${entry.provider}`
      );
    }
    return { entry, adapter };
  }

  function validateCapabilities(request, entry) {
    const needed = requiredCapabilities(request);
    const missing = needed.filter((c) => !entry.capabilities.includes(c));
    if (missing.length) {
      throw new ModelGatewayError(
        "MODEL_CAPABILITY_MISMATCH",
        `model ${entry.id} lacks required capabilities: ${missing.join(", ")}`
      );
    }
  }

  /** Compose caller signal with a timeout signal. */
  function withTimeout(signal, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
    const onAbort = () => controller.abort(signal.reason);
    if (signal) {
      if (signal.aborted) controller.abort(signal.reason);
      else signal.addEventListener("abort", onAbort, { once: true });
    }
    return { signal: controller.signal, clear: () => clearTimeout(timer) };
  }

  function prepare(request, timeoutMs) {
    const parsed = modelRequestSchema.safeParse(request);
    if (!parsed.success) {
      throw new ModelGatewayError(
        "MODEL_REQUEST_INVALID",
        "model request failed validation: " +
          parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
      );
    }
    const { entry, adapter } = resolveTarget(parsed.data);
    validateCapabilities(parsed.data, entry);
    if (entry.status === "down") {
      throw new ModelGatewayError("PROVIDER_UNAVAILABLE", `model ${entry.id} is marked down`);
    }
    return { request: parsed.data, entry, adapter, timeoutMs: timeoutMs ?? defaultTimeoutMs };
  }

  return {
    /** request.model must be a concrete registry id (route first for "auto"). */
    async complete(requestInput, { signal, timeoutMs } = {}) {
      const { request, entry, adapter, timeoutMs: tms } = prepare(requestInput, timeoutMs);
      await limiterFor(entry.provider).acquire();
      const { signal: combined, clear } = withTimeout(signal, tms);
      try {
        // Strip the registry prefix: providers know their own model names.
        const modelName = entry.id.slice(entry.provider.length + 1);
        const response = await adapter.complete(request, modelName, { signal: combined });
        const validated = modelResponseSchema.safeParse(response);
        if (!validated.success) {
          throw new ProviderError("PROVIDER_ERROR", `provider ${entry.provider} returned a malformed response`);
        }
        return validated.data;
      } finally {
        clear();
      }
    },

    /** Streaming variant; yields provider deltas, then a normalized done. */
    async *stream(requestInput, { signal, timeoutMs } = {}) {
      const { request, entry, adapter, timeoutMs: tms } = prepare(requestInput, timeoutMs);
      if (typeof adapter.stream !== "function") {
        const response = await this.complete(requestInput, { signal, timeoutMs });
        if (response.content) yield { type: "delta", text: response.content };
        yield { type: "done", response };
        return;
      }
      await limiterFor(entry.provider).acquire();
      const { signal: combined, clear } = withTimeout(signal, tms);
      try {
        const modelName = entry.id.slice(entry.provider.length + 1);
        yield* adapter.stream(request, modelName, { signal: combined });
      } finally {
        clear();
      }
    },
  };
}
