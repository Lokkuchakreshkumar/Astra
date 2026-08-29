/**
 * OpenAI-compatible provider adapter (Phase 03) — covers OpenRouter (remote)
 * and Ollama (local) through one normalized path. No vendor SDK: plain fetch
 * against /chat/completions. Credentials are resolved at send time, never
 * logged, and scrubbed from any error text that leaves this module.
 */
import { ulid } from "ulid";

export class ProviderError extends Error {
  constructor(code, message, { status, provider, retryable = false } = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.provider = provider;
    this.retryable = retryable;
  }
}

/** Remove any occurrence of the credential from text leaving the process. */
export function sanitizeSecrets(text, secrets = []) {
  let out = String(text ?? "");
  for (const secret of secrets) {
    if (secret && typeof secret === "string" && secret.length >= 6) {
      out = out.split(secret).join("[redacted]");
    }
  }
  return out;
}

function normalizeStatus(status, bodyText, provider) {
  const safe = sanitizeSecrets(bodyText, []).slice(0, 300);
  switch (status) {
    case 401:
    case 403:
      return new ProviderError("PROVIDER_AUTH", `provider ${provider} rejected credentials`, { status, provider });
    case 429:
      return new ProviderError("PROVIDER_RATE_LIMITED", `provider ${provider} rate limited the request`, { status, provider, retryable: true });
    case 408:
      return new ProviderError("PROVIDER_TIMEOUT", `provider ${provider} timed out`, { status, provider, retryable: true });
    default:
      if (status >= 500) {
        return new ProviderError("PROVIDER_UNAVAILABLE", `provider ${provider} error ${status}: ${safe}`, { status, provider, retryable: true });
      }
      return new ProviderError("PROVIDER_ERROR", `provider ${provider} error ${status}: ${safe}`, { status, provider });
  }
}

/** Map a normalized ModelRequest to the OpenAI chat-completions payload. */
export function toOpenAIPayload(request, modelName) {
  const messages = request.messages.map((m) => {
    const hasImages = m.parts.some((p) => p.type === "image_base64");
    const text = m.parts
      .map((p) => {
        if (p.type === "text") return p.text ?? "";
        if (p.type === "image_ref") {
          throw new ProviderError(
            "MODEL_CAPABILITY_MISMATCH",
            "image_ref parts need artifact resolution before the gateway (Phase 17)"
          );
        }
        return "";
      })
      .join("");
    const msg = { role: m.role };
    if (hasImages) {
      // OpenAI multimodal content array.
      msg.content = [];
      if (text) msg.content.push({ type: "text", text });
      for (const p of m.parts) {
        if (p.type === "image_base64") {
          msg.content.push({
            type: "image_url",
            image_url: { url: `data:${p.mediaType ?? "image/png"};base64,${p.data}` },
          });
        }
      }
    } else {
      msg.content = text;
    }
    if (m.toolCallId) msg.tool_call_id = m.toolCallId;
    if (m.name) msg.name = m.name;
    return msg;
  });

  const payload = { model: modelName, messages };
  if (request.tools?.length) {
    payload.tools = request.tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters },
    }));
    payload.tool_choice = "auto";
  }
  if (request.responseFormat?.type === "json_schema" && request.responseFormat.schema) {
    payload.response_format = {
      type: "json_schema",
      json_schema: { name: "response", schema: request.responseFormat.schema },
    };
  }
  if (request.maxTokens) payload.max_tokens = request.maxTokens;
  if (request.temperature !== undefined) payload.temperature = request.temperature;
  return payload;
}

/** Map an OpenAI chat-completions response to a normalized ModelResponse. */
export function fromOpenAIResponse(json, { requestId, model, provider, latencyMs }) {
  const choice = json?.choices?.[0];
  if (!choice) {
    throw new ProviderError("PROVIDER_ERROR", `provider ${provider} returned no choices`, { provider });
  }
  const finishMap = {
    stop: "stop",
    length: "length",
    tool_calls: "tool_calls",
    content_filter: "content_filter",
  };
  return {
    id: ulid(),
    v: 1,
    requestId,
    model,
    provider,
    content: choice.message?.content ?? null,
    toolCalls: (choice.message?.tool_calls ?? []).map((tc) => ({
      id: String(tc.id ?? ulid()),
      name: String(tc.function?.name ?? ""),
      argumentsJson: String(tc.function?.arguments ?? "{}"),
    })),
    finishReason: finishMap[choice.finish_reason] ?? "stop",
    usage: {
      inputTokens: json.usage?.prompt_tokens ?? 0,
      outputTokens: json.usage?.completion_tokens ?? 0,
      costUsd: typeof json.usage?.cost === "number" ? json.usage.cost : null,
      latencyMs,
    },
    warnings: [],
  };
}

export function createOpenAICompatibleProvider({
  id,
  baseUrl,
  apiKeyResolver = () => null,
  fetchImpl = fetch,
  defaultHeaders = {},
  clock = () => Date.now(),
}) {
  if (!baseUrl) throw new ProviderError("PROVIDER_CONFIG", "baseUrl is required", { provider: id });

  function authHeaders() {
    const key = apiKeyResolver();
    return key ? { Authorization: `Bearer ${key}` } : {};
  }

  async function post(path, payload, { signal, stream = false } = {}) {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(),
          ...defaultHeaders,
        },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new ProviderError("PROVIDER_TIMEOUT", `provider ${id} request aborted/timed out`, { provider: id, retryable: true });
      }
      throw new ProviderError(
        "PROVIDER_UNAVAILABLE",
        sanitizeSecrets(`provider ${id} unreachable: ${err?.message ?? err}`, [apiKeyResolver()]),
        { provider: id, retryable: true }
      );
    }
    if (!response.ok) {
      const bodyText = sanitizeSecrets(await response.text().catch(() => ""), [apiKeyResolver()]);
      throw normalizeStatus(response.status, bodyText, id);
    }
    return response;
  }

  return {
    id,

    async complete(request, modelName, { signal } = {}) {
      const started = clock();
      const payload = toOpenAIPayload(request, modelName);
      const response = await post("/chat/completions", payload, { signal });
      const json = await response.json();
      return fromOpenAIResponse(json, {
        requestId: request.id,
        model: modelName,
        provider: id,
        latencyMs: clock() - started,
      });
    },

    /** Streaming: yields { type: "delta", text } and a final { type: "done", usage }. */
    async *stream(request, modelName, { signal } = {}) {
      const payload = { ...toOpenAIPayload(request, modelName), stream: true };
      const response = await post("/chat/completions", payload, { signal, stream: true });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const data = trimmed.slice(5).trim();
          if (data === "[DONE]") return;
          try {
            const json = JSON.parse(data);
            const delta = json.choices?.[0]?.delta;
            if (delta?.content) yield { type: "delta", text: delta.content };
            if (json.usage) yield { type: "usage", usage: json.usage };
          } catch {
            // malformed SSE chunk: skip, never crash the stream
          }
        }
      }
      yield { type: "done" };
    },

    async healthCheck() {
      try {
        const response = await fetchImpl(`${baseUrl}/models`, {
          headers: { ...authHeaders(), ...defaultHeaders },
        });
        return response.ok;
      } catch {
        return false;
      }
    },
  };
}
