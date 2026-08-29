import { describe, it, expect, beforeEach } from "vitest";
import { ulid } from "ulid";
import { createModelRegistry } from "@/lib/harness/models/registry.js";
import { createModelGateway, createRateLimiter } from "@/lib/harness/models/gateway.js";
import {
  createOpenAICompatibleProvider,
  sanitizeSecrets,
  toOpenAIPayload,
} from "@/lib/harness/models/providers/openai-compatible.js";

const TS = "2026-08-29T00:00:00Z";
const WS = ulid();

function makeRegistry() {
  const reg = createModelRegistry({ clock: () => new Date(TS) });
  reg.register({
    id: "openrouter/openai/gpt-4o-mini",
    v: 1, provider: "openrouter", displayName: "gpt-4o-mini", locality: "remote",
    capabilities: ["text", "tool_calling", "structured_output"], contextSize: 128000,
    privacyClasses: ["public", "internal"], endpoint: "https://openrouter.ai/api/v1",
  });
  return reg;
}

function makeRequest(overrides = {}) {
  return {
    id: ulid(), v: 1, workspaceId: WS, taskId: null,
    model: "openrouter/openai/gpt-4o-mini",
    messages: [{ role: "user", provenance: "user_content", sensitivity: "normal", parts: [{ type: "text", text: "hello" }] }],
    responseFormat: { type: "text" }, stream: false,
    metadata: { privacyClass: "internal", routingHints: [] },
    ...overrides,
  };
}

const okOpenAIResponse = {
  choices: [
    {
      message: {
        content: "hi there",
        tool_calls: [
          { id: "call_1", function: { name: "fs.read", arguments: '{"path":"a.txt"}' } },
        ],
      },
      finish_reason: "tool_calls",
    },
  ],
  usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.0002 },
};

function fakeFetchOk(body = okOpenAIResponse) {
  return async () => ({ ok: true, json: async () => body, text: async () => JSON.stringify(body) });
}

function makeGateway(fetchImpl, { rateLimits } = {}) {
  const registry = makeRegistry();
  const provider = createOpenAICompatibleProvider({
    id: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiKeyResolver: () => "sk-or-secret-123456",
    fetchImpl,
  });
  const gateway = createModelGateway({ registry, providers: { openrouter: provider }, rateLimits });
  return { gateway, registry };
}

describe("model gateway (Phase 03)", () => {
  let captured;
  beforeEach(() => { captured = null; });

  it("sends a normalized OpenAI payload and normalizes the response", async () => {
    const fetchImpl = async (url, init) => {
      captured = { url, init };
      return fakeFetchOk()(url, init);
    };
    const { gateway } = makeGateway(fetchImpl);
    const res = await gateway.complete(makeRequest({
      tools: [{ name: "fs.read", description: "read", parameters: { type: "object" } }],
      maxTokens: 100, temperature: 0.2,
    }));

    expect(captured.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    const sent = JSON.parse(captured.init.body);
    expect(sent.model).toBe("openai/gpt-4o-mini"); // registry prefix stripped
    expect(sent.tools[0].function.name).toBe("fs.read");
    expect(sent.max_tokens).toBe(100);
    expect(captured.init.headers.Authorization).toBe("Bearer sk-or-secret-123456");

    expect(res.provider).toBe("openrouter");
    expect(res.toolCalls).toEqual([{ id: "call_1", name: "fs.read", argumentsJson: '{"path":"a.txt"}' }]);
    expect(res.finishReason).toBe("tool_calls");
    expect(res.usage).toMatchObject({ inputTokens: 10, outputTokens: 5, costUsd: 0.0002 });
  });

  it("rejects 'auto' model (router must run first)", async () => {
    const { gateway } = makeGateway(fakeFetchOk());
    await expect(gateway.complete(makeRequest({ model: "auto" }))).rejects.toMatchObject({
      code: "MODEL_ROUTING_REQUIRED",
    });
  });

  it("rejects capability mismatch before any HTTP call", async () => {
    let called = false;
    const { gateway } = makeGateway(async () => { called = true; return fakeFetchOk()(); });
    const req = makeRequest({ messages: [
      { role: "user", provenance: "user_content", sensitivity: "normal", parts: [{ type: "image_ref", artifactId: ulid() }] },
    ]});
    await expect(gateway.complete(req)).rejects.toMatchObject({ code: "MODEL_CAPABILITY_MISMATCH" });
    expect(called).toBe(false);
  });

  it("rejects unknown models and malformed requests", async () => {
    const { gateway } = makeGateway(fakeFetchOk());
    await expect(gateway.complete(makeRequest({ model: "openrouter/nope" }))).rejects.toMatchObject({ code: "MODEL_UNKNOWN" });
    await expect(gateway.complete({ ...makeRequest(), messages: [] })).rejects.toMatchObject({ code: "MODEL_REQUEST_INVALID" });
  });

  it.each([
    [401, "PROVIDER_AUTH", false],
    [429, "PROVIDER_RATE_LIMITED", true],
    [500, "PROVIDER_UNAVAILABLE", true],
    [400, "PROVIDER_ERROR", false],
  ])("normalizes HTTP %i to %s", async (status, code, retryable) => {
    const fetchImpl = async () => ({ ok: false, status, text: async () => "boom" });
    const { gateway } = makeGateway(fetchImpl);
    const err = await gateway.complete(makeRequest()).catch((e) => e);
    expect(err.code).toBe(code);
    expect(err.retryable).toBe(retryable);
  });

  it("network failure becomes retryable PROVIDER_UNAVAILABLE without leaking the key", async () => {
    const fetchImpl = async () => { throw new Error("connect ECONNREFUSED sk-or-secret-123456"); };
    const { gateway } = makeGateway(fetchImpl);
    const err = await gateway.complete(makeRequest()).catch((e) => e);
    expect(err.code).toBe("PROVIDER_UNAVAILABLE");
    expect(err.retryable).toBe(true);
    expect(err.message).not.toContain("sk-or-secret-123456");
  });

  it("timeout aborts the provider call with PROVIDER_TIMEOUT", async () => {
    const fetchImpl = (_url, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    const { gateway } = makeGateway(fetchImpl);
    const err = await gateway.complete(makeRequest(), { timeoutMs: 30 }).catch((e) => e);
    expect(err.code).toBe("PROVIDER_TIMEOUT");
  });

  it("rate limiter spaces calls per provider", async () => {
    let now = 0;
    const sleeps = [];
    const limiter = createRateLimiter({ minIntervalMs: 100, clock: () => now, sleep: async (ms) => { now += ms; sleeps.push(ms); } });
    await limiter.acquire();
    await limiter.acquire();
    await limiter.acquire();
    expect(sleeps).toEqual([100, 100]); // first call free, then spaced
  });

  it("streams deltas and tolerates malformed chunks", async () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
      "data: {broken json\n\n",
      'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
      "data: [DONE]\n\n",
    ];
    const body = new ReadableStream({
      start(c) {
        for (const ch of chunks) c.enqueue(new TextEncoder().encode(ch));
        c.close();
      },
    });
    const fetchImpl = async () => ({ ok: true, body, status: 200 });
    const { gateway } = makeGateway(fetchImpl);
    const seen = [];
    for await (const ev of gateway.stream(makeRequest({ stream: true }))) seen.push(ev);
    expect(seen.filter((e) => e.type === "delta").map((e) => e.text).join("")).toBe("Hello");
  });
});

describe("credential hygiene", () => {
  it("sanitizeSecrets scrubs known credentials", () => {
    expect(sanitizeSecrets("failed with key abcdef123456 here", ["abcdef123456"])).toBe(
      "failed with key [redacted] here"
    );
  });

  it("payload builder refuses image parts (documented Phase 17 gap)", () => {
    expect(() =>
      toOpenAIPayload(makeRequest({
        messages: [{ role: "user", provenance: "user_content", sensitivity: "normal", parts: [{ type: "image_ref", artifactId: ulid() }] }],
      }), "m")
    ).toThrowError(expect.objectContaining({ code: "MODEL_CAPABILITY_MISMATCH" }));
  });
});
