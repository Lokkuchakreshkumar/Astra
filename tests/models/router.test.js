import { describe, it, expect } from "vitest";
import { ulid } from "ulid";
import { createModelRegistry } from "@/lib/harness/models/registry.js";
import { routeModel, routeRequest, estimateTokens } from "@/lib/harness/models/router.js";

const TS = "2026-08-29T00:00:00Z";
const WS = ulid();

function makeRegistry() {
  const reg = createModelRegistry({ clock: () => new Date(TS) });
  reg.register({
    id: "openrouter/openai/gpt-4o-mini", v: 1, provider: "openrouter", displayName: "4o-mini",
    locality: "remote", capabilities: ["text", "tool_calling", "structured_output"],
    contextSize: 128000, cost: { inputPer1kUsd: 0.00015, outputPer1kUsd: 0.0006 },
    privacyClasses: ["public", "internal"], endpoint: "https://openrouter.ai/api/v1",
  });
  reg.register({
    id: "openrouter/anthropic/claude", v: 1, provider: "openrouter", displayName: "claude",
    locality: "remote", capabilities: ["text", "tool_calling", "vision", "structured_output"],
    contextSize: 200000, cost: { inputPer1kUsd: 0.003, outputPer1kUsd: 0.015 },
    privacyClasses: ["public", "internal"], endpoint: "https://openrouter.ai/api/v1",
  });
  reg.registerLocal({
    id: "ollama/llama3.1", v: 1, provider: "ollama", displayName: "llama",
    capabilities: ["text", "tool_calling"], contextSize: 8192, endpoint: "http://localhost:11434/v1",
  });
  reg.registerLocal({
    id: "ollama/llava", v: 1, provider: "ollama", displayName: "llava",
    capabilities: ["text", "vision"], contextSize: 4096, endpoint: "http://localhost:11434/v1",
  });
  return reg;
}

function makeRequest(overrides = {}) {
  return {
    id: ulid(), v: 1, workspaceId: WS, taskId: null, model: "auto",
    messages: [{ role: "user", provenance: "user_content", sensitivity: "normal", parts: [{ type: "text", text: "hello" }] }],
    responseFormat: { type: "text" }, stream: false,
    metadata: { privacyClass: "internal", routingHints: [] },
    ...overrides,
  };
}

describe("model router (Phase 05)", () => {
  it("selects the cheapest capable model for a plain text request", () => {
    const reg = makeRegistry();
    const routing = routeModel(makeRequest(), { registry: reg });
    expect(routing.selected.id).toBe("openrouter/openai/gpt-4o-mini");
    expect(routing.reason).toContain("selected openrouter/openai/gpt-4o-mini");
    expect(routing.fallbacks.length).toBeGreaterThan(0);
  });

  it("never selects an incompatible model (vision request)", () => {
    const reg = makeRegistry();
    const req = makeRequest({ messages: [
      { role: "user", provenance: "user_content", sensitivity: "normal", parts: [{ type: "image_ref", artifactId: ulid() }] },
    ]});
    const routing = routeModel(req, { registry: reg });
    expect(["openrouter/anthropic/claude", "ollama/llava"]).toContain(routing.selected.id);
    const ids = routing.candidates.map((c) => c.id);
    expect(ids).not.toContain("openrouter/openai/gpt-4o-mini");
    expect(ids).not.toContain("ollama/llama3.1");
  });

  it("confidential privacy forces local models", () => {
    const reg = makeRegistry();
    const req = makeRequest({ metadata: { privacyClass: "confidential", routingHints: [] } });
    const routing = routeModel(req, { registry: reg });
    expect(routing.selected.locality).toBe("local");
    expect(routing.candidates.every((c) => c.locality === "local")).toBe(true);
  });

  it("policy.forceLocal restricts even for public data", () => {
    const reg = makeRegistry();
    const req = makeRequest({ metadata: { privacyClass: "public", routingHints: [] } });
    const routing = routeModel(req, { registry: reg, policy: { forceLocal: true } });
    expect(routing.selected.locality).toBe("local");
  });

  it("down models are excluded; fallback order is deterministic", () => {
    const reg = makeRegistry();
    reg.setStatus("openrouter/openai/gpt-4o-mini", "down");
    const r1 = routeModel(makeRequest(), { registry: reg });
    const r2 = routeModel(makeRequest(), { registry: reg });
    expect(r1.selected.id).not.toBe("openrouter/openai/gpt-4o-mini");
    expect(r1.selected.id).toBe(r2.selected.id);
    expect(r1.candidates.map((c) => c.id)).toEqual(r2.candidates.map((c) => c.id));
  });

  it("fails with explanation when nothing is eligible", () => {
    const reg = makeRegistry();
    reg.setStatus("openrouter/anthropic/claude", "down");
    reg.setStatus("ollama/llava", "down");
    const req = makeRequest({ messages: [
      { role: "user", provenance: "user_content", sensitivity: "normal", parts: [{ type: "image_ref", artifactId: ulid() }] },
    ]});
    const err = catchErr(() => routeModel(req, { registry: reg }));
    expect(err.code).toBe("ROUTER_NO_ELIGIBLE_MODEL");
    expect(err.message).toContain("rejected");
  });

  it("context-size overflow rejects small models", () => {
    const reg = makeRegistry();
    const big = "x".repeat(40_000); // ~10k tokens > llava 4k context
    const req = makeRequest({ messages: [
      { role: "user", provenance: "user_content", sensitivity: "normal", parts: [{ type: "image_ref", artifactId: ulid() }, { type: "text", text: big }] },
    ]});
    const routing = routeModel(req, { registry: reg });
    expect(routing.selected.id).toBe("openrouter/anthropic/claude");
    expect(estimateTokens(req)).toBeGreaterThan(4096);
  });

  it("explicit model is validated, not re-routed", () => {
    const reg = makeRegistry();
    const ok = routeModel(makeRequest({ model: "ollama/llama3.1" }), { registry: reg });
    expect(ok.selected.id).toBe("ollama/llama3.1");
    expect(ok.decision.kind).toBe("explicit");

    const err = catchErr(() =>
      routeModel(makeRequest({ model: "openrouter/openai/gpt-4o-mini", metadata: { privacyClass: "confidential", routingHints: [] } }), { registry: reg })
    );
    expect(err.code).toBe("MODEL_CAPABILITY_MISMATCH");
  });

  it("routeRequest stamps the concrete model and returns trace-ready decision", () => {
    const reg = makeRegistry();
    const { request, routing } = routeRequest(makeRequest(), { registry: reg });
    expect(request.model).toBe(routing.model);
    expect(routing.reason).toBeTruthy();
    expect(Array.isArray(routing.fallbacks)).toBe(true);
  });

  it("routing is deterministic for identical inputs", () => {
    const reg = makeRegistry();
    const results = Array.from({ length: 5 }, () => routeModel(makeRequest(), { registry: reg }).selected.id);
    expect(new Set(results).size).toBe(1);
  });
});

function catchErr(fn) {
  try {
    fn();
  } catch (e) {
    return e;
  }
  throw new Error("expected throw");
}
