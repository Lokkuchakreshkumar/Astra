import { describe, it, expect } from "vitest";
import {
  createModelRegistry,
  createDefaultRegistry,
  ModelRegistryError,
} from "@/lib/harness/models/registry.js";

const TS = "2026-08-29T00:00:00Z";
const base = {
  id: "openrouter/openai/gpt-4o-mini",
  v: 1,
  provider: "openrouter",
  displayName: "gpt-4o-mini",
  locality: "remote",
  capabilities: ["text", "tool_calling"],
  contextSize: 128000,
  privacyClasses: ["public", "internal"],
  endpoint: "https://openrouter.ai/api/v1",
};

describe("model registry (Phase 04)", () => {
  it("registers and retrieves a valid model", () => {
    const reg = createModelRegistry({ clock: () => new Date(TS) });
    const entry = reg.register(base);
    expect(entry.status).toBe("unknown");
    expect(reg.get(base.id).displayName).toBe("gpt-4o-mini");
    expect(reg.capabilitiesOf(base.id)).toContain("tool_calling");
  });

  it.each([
    ["missing capabilities", { ...base, capabilities: [] }],
    ["bad id", { ...base, id: "NO SPACES!" }],
    ["bad locality", { ...base, locality: "moon" }],
    ["zero context", { ...base, contextSize: 0 }],
    ["empty privacy classes", { ...base, privacyClasses: [] }],
  ])("rejects invalid configuration: %s", (_label, bad) => {
    const reg = createModelRegistry();
    expect(() => reg.register(bad)).toThrowError(
      expect.objectContaining({ code: "MODEL_REGISTRY_INVALID" })
    );
  });

  it("local registration gets full privacy classes and zero cost", () => {
    const reg = createModelRegistry({ clock: () => new Date(TS) });
    const entry = reg.registerLocal({
      id: "ollama/llama3.1:8b",
      v: 1,
      provider: "ollama",
      displayName: "llama3.1",
      capabilities: ["text", "tool_calling"],
      contextSize: 8192,
    });
    expect(entry.locality).toBe("local");
    expect(entry.privacyClasses).toContain("confidential");
    expect(entry.cost).toBeNull();
  });

  it("health checks transition status; provider errors mark down", async () => {
    const reg = createModelRegistry({
      clock: () => new Date(TS),
      healthCheckers: { openrouter: async () => true, ollama: async () => { throw new Error("connection refused"); } },
    });
    reg.register(base);
    reg.registerLocal({ id: "ollama/llama3.1:8b", v: 1, provider: "ollama", displayName: "x", capabilities: ["text"], contextSize: 8192 });
    const results = await reg.healthCheckAll();
    expect(results[base.id]).toBe("healthy");
    expect(results["ollama/llama3.1:8b"]).toBe("down");
  });

  it("require() on unknown id throws MODEL_UNKNOWN", () => {
    const reg = createModelRegistry();
    expect(() => reg.require("nope/model")).toThrowError(
      expect.objectContaining({ code: "MODEL_UNKNOWN" })
    );
  });

  it("seeds from environment: remote only when key present, local from ASTRA_LOCAL_MODELS", () => {
    const withKey = createDefaultRegistry({
      env: { OPENROUTER_API_KEY: "k", OPENROUTER_MODEL: "openai/gpt-4o-mini", ASTRA_LOCAL_MODELS: "llama3.1:8192,qwen3:8192" },
    });
    const ids = withKey.list().map((m) => m.id);
    expect(ids).toContain("openrouter/openai/gpt-4o-mini");
    expect(ids).toContain("ollama/llama3.1");
    expect(ids).toContain("ollama/qwen3");
    const remote = withKey.get("openrouter/openai/gpt-4o-mini");
    expect(remote.privacyClasses).not.toContain("confidential");

    const withoutKey = createDefaultRegistry({ env: {} });
    expect(withoutKey.list()).toHaveLength(0);
  });
});
