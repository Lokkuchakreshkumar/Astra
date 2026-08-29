/**
 * Model Registry (Phase 04) — capability-aware inventory of models.
 * The registry is the source of truth for what a model can do; the router
 * and gateway both validate against it. Invalid entries never register.
 */
import { z } from "zod";
import { vField, isoTimestamp } from "../contracts/common.js";

export const MODEL_CAPABILITIES = [
  "text",
  "vision",
  "tool_calling",
  "embeddings",
  "structured_output",
];

export const PRIVACY_CLASSES = ["public", "internal", "confidential"];

export const modelEntrySchema = z.strictObject({
  /** Registry id, e.g. "openrouter/openai/gpt-4o-mini" or "ollama/llama3.1:8b". */
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9._:/-]{1,190}$/i, "invalid model id"),
  v: vField,
  provider: z.string().min(1).max(60),
  displayName: z.string().min(1).max(200),
  locality: z.enum(["local", "remote"]),
  capabilities: z.array(z.enum(MODEL_CAPABILITIES)).min(1),
  contextSize: z.number().int().positive(),
  maxOutputTokens: z.number().int().positive().nullable().default(null),
  cost: z
    .strictObject({
      inputPer1kUsd: z.number().nonnegative(),
      outputPer1kUsd: z.number().nonnegative(),
    })
    .nullable()
    .default(null),
  /** Privacy classes this model may process. Remote models must not list
   *  "confidential" unless an explicit policy exception is documented. */
  privacyClasses: z.array(z.enum(PRIVACY_CLASSES)).min(1),
  status: z.enum(["unknown", "healthy", "degraded", "down"]).default("unknown"),
  version: z.string().max(80).nullable().default(null),
  endpoint: z.url().nullable().default(null),
  registeredAt: isoTimestamp,
  updatedAt: isoTimestamp,
});

export class ModelRegistryError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function createModelRegistry({ clock = () => new Date(), healthCheckers = {} } = {}) {
  const models = new Map();
  const now = () => clock().toISOString();

  function register(input) {
    const parsed = modelEntrySchema.safeParse({
      status: "unknown",
      ...input,
      registeredAt: input.registeredAt ?? now(),
      updatedAt: now(),
    });
    if (!parsed.success) {
      throw new ModelRegistryError(
        "MODEL_REGISTRY_INVALID",
        "Model entry failed validation.",
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
      );
    }
    const entry = parsed.data;
    models.set(entry.id, entry);
    return entry;
  }

  /** Convenience for local (self-hosted) models. */
  function registerLocal(input) {
    return register({
      locality: "local",
      cost: null,
      privacyClasses: ["public", "internal", "confidential"],
      ...input,
    });
  }

  function get(id) {
    return models.get(id) ?? null;
  }

  function require(id) {
    const entry = models.get(id);
    if (!entry) throw new ModelRegistryError("MODEL_UNKNOWN", `Unknown model: ${id}`);
    return entry;
  }

  function list(filter) {
    const all = [...models.values()];
    return filter ? all.filter(filter) : all;
  }

  function capabilitiesOf(id) {
    return require(id).capabilities;
  }

  function setStatus(id, status, note) {
    const entry = require(id);
    if (!["unknown", "healthy", "degraded", "down"].includes(status)) {
      throw new ModelRegistryError("MODEL_STATUS_INVALID", `Invalid status: ${status}`);
    }
    const updated = { ...entry, status, statusNote: note ?? null, updatedAt: now() };
    models.set(id, updated);
    return updated;
  }

  /** Run the provider's health checker; status transitions are recorded. */
  async function healthCheck(id) {
    const entry = require(id);
    const checker = healthCheckers[entry.provider];
    if (!checker) return setStatus(id, "unknown", "no health checker for provider");
    try {
      const ok = await checker(entry);
      return setStatus(id, ok ? "healthy" : "degraded");
    } catch (err) {
      return setStatus(id, "down", String(err?.message ?? err).slice(0, 200));
    }
  }

  async function healthCheckAll() {
    const results = {};
    for (const id of models.keys()) results[id] = (await healthCheck(id)).status;
    return results;
  }

  return { register, registerLocal, get, require, list, capabilitiesOf, setStatus, healthCheck, healthCheckAll };
}

/**
 * Seed a registry from environment configuration. Only what is configured
 * gets registered; local Ollama models are declared via ASTRA_LOCAL_MODELS
 * (comma-separated "id:contextSize" pairs) so nothing remote is required.
 */
export function createDefaultRegistry({ env = process.env, clock } = {}) {
  const registry = createModelRegistry({ clock });
  const remoteKey = env.OPENROUTER_API_KEY || env.OPENROUTER_KEY;
  if (remoteKey) {
    const model = env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
    registry.register({
      id: `openrouter/${model}`,
      v: 1,
      provider: "openrouter",
      displayName: model,
      locality: "remote",
      capabilities: ["text", "tool_calling", "structured_output"],
      contextSize: 128_000,
      cost: null,
      // Remote providers never receive confidential content by default.
      privacyClasses: ["public", "internal"],
      endpoint: "https://openrouter.ai/api/v1",
    });
  }
  for (const spec of (env.ASTRA_LOCAL_MODELS || "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const [id, ctx] = spec.split(":");
    registry.registerLocal({
      id: `ollama/${id}`,
      v: 1,
      provider: "ollama",
      displayName: id,
      capabilities: ["text", "tool_calling"],
      contextSize: Number(ctx) > 0 ? Number(ctx) : 8_192,
      endpoint: env.OLLAMA_BASE_URL || "http://localhost:11434/v1",
    });
  }
  return registry;
}
