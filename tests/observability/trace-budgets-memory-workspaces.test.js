import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { createJsonStore } from "@/lib/harness/store/json-store.js";
import { createTracer, createRuntimeTraceHandler } from "@/lib/harness/trace/spans.js";
import { createBudgetService, BudgetError } from "@/lib/harness/resources/budgets.js";
import { createMemoryService, MemoryError } from "@/lib/harness/memory/store.js";
import { createWorkspaceService, WorkspaceError } from "@/lib/harness/workspaces/identity.js";
import { createAgentRuntime } from "@/lib/harness/runtime/agent-runtime.js";
import { taskSchema } from "@/lib/harness/contracts";
import { validTask } from "../fixtures.js";

let root, store, nowMs;
const WS = ulid();
const SID = ulid();

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-obs-"));
  store = createJsonStore({ root: path.join(root, "store"), systemCollections: ["workspaces"] });
  nowMs = Date.parse("2026-08-29T00:00:00Z");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const clock = () => new Date(nowMs);

describe("execution trace (Phase 29)", () => {
  it("spans open/close with duration and persist in order", async () => {
    const tracer = createTracer({ store, clock });
    const tid = ulid();
    const parent = await tracer.startSpan({ traceId: tid, workspaceId: WS, sessionId: SID, kind: "task", name: "task.run" });
    nowMs += 50;
    const child = await tracer.startSpan({ traceId: tid, workspaceId: WS, sessionId: SID, kind: "model", name: "model.complete", parentSpanId: parent.id });
    nowMs += 30;
    await child.end({ attrs: { inputTokens: 10 } });
    nowMs += 20;
    await parent.end();

    const spans = await tracer.listTrace(WS, tid);
    expect(spans).toHaveLength(2);
    expect(spans[0].name).toBe("task.run");
    expect(spans[1].parentSpanId).toBe(parent.id);
    expect(spans[1].durationMs).toBe(30);
    expect(spans[0].durationMs).toBe(100);
  });

  it("redacts secret-looking attrs", async () => {
    const tracer = createTracer({ store, clock });
    const s = await tracer.startSpan({ traceId: ulid(), workspaceId: WS, sessionId: SID, kind: "model", name: "x", attrs: { apiKey: "sk-123", model: "gpt" } });
    const closed = await s.end();
    expect(closed.attrs.apiKey).toBe("[redacted]");
    expect(closed.attrs.model).toBe("gpt");
  });

  it("runtime bridge produces a replayable task trace", async () => {
    const tracer = createTracer({ store, clock });
    const handler = createRuntimeTraceHandler({ tracer, workspaceId: WS, sessionId: SID, taskId: validTask.id });

    let calls = 0;
    const gateway = {
      complete: async () => {
        calls += 1;
        return calls === 1
          ? { id: ulid(), v: 1, requestId: ulid(), model: "m", provider: "p", content: null, toolCalls: [{ id: "c", name: "fs.read@1.0.0", argumentsJson: "{}" }], finishReason: "tool_calls", usage: { inputTokens: 5, outputTokens: 2, costUsd: 0, latencyMs: 3 }, warnings: [] }
          : { id: ulid(), v: 1, requestId: ulid(), model: "m", provider: "p", content: "done", toolCalls: [], finishReason: "stop", usage: { inputTokens: 5, outputTokens: 2, costUsd: 0, latencyMs: 3 }, warnings: [] };
      },
    };
    const task = taskSchema.parse({ ...validTask, id: ulid(), workspaceId: WS, sessionId: SID, state: "queued" });
    await store.put("tasks", WS, task);
    const runtime = createAgentRuntime({
      store, gateway,
      toolExecutor: { execute: async () => ({ resultInline: "ok" }) },
      authorize: async () => ({ decision: "allow", decisionId: ulid() }),
      onEvent: (e) => handler(e),
      clock,
    });
    const tid = task.id;
    const h2 = createRuntimeTraceHandler({ tracer, workspaceId: WS, sessionId: SID, taskId: tid });
    const rt2 = createAgentRuntime({
      store, gateway,
      toolExecutor: { execute: async () => ({ resultInline: "ok" }) },
      authorize: async () => ({ decision: "allow", decisionId: ulid() }),
      onEvent: (e) => h2(e),
      clock,
    });
    await rt2.runTask({ taskId: tid, workspaceId: WS });

    const spans = await tracer.listTrace(WS, tid);
    const kinds = spans.map((s) => s.kind);
    expect(kinds).toContain("task");
    expect(kinds).toContain("turn");
    expect(kinds).toContain("model");
    expect(kinds).toContain("tool");
    expect(kinds).toContain("policy");
    const taskSpan = spans.find((s) => s.kind === "task");
    expect(taskSpan.status).toBe("ok");
    expect(taskSpan.durationMs).not.toBeNull();
    // Overhead measurement exists (Phase 29 acceptance).
    expect(tracer.stats().avgPersistMs).toBeGreaterThanOrEqual(0);
  });
});

describe("resource budgets (Phase 30)", () => {
  it("charges accumulate and soft warning fires at 80%", async () => {
    const events = [];
    const budgets = createBudgetService({ store, clock, onEvent: (e) => events.push(e) });
    const b = await budgets.create({ workspaceId: WS, scope: "task", scopeId: "t1", limits: { maxTokens: 100 } });
    await budgets.charge({ workspaceId: WS, budgetId: b.id, dimension: "tokens", amount: 79 });
    expect(events).toHaveLength(0);
    await budgets.charge({ workspaceId: WS, budgetId: b.id, dimension: "tokens", amount: 2 });
    expect(events.filter((e) => e.type === "budget.soft_warning")).toHaveLength(1);
  });

  it("hard stop throws BUDGET_EXCEEDED and blocks the charge", async () => {
    const budgets = createBudgetService({ store, clock });
    const b = await budgets.create({ workspaceId: WS, scope: "task", scopeId: "t1", limits: { maxTokens: 100 }, hardStop: true });
    await expect(budgets.charge({ workspaceId: WS, budgetId: b.id, dimension: "tokens", amount: 150 })).rejects.toMatchObject({ code: "BUDGET_EXCEEDED" });
    const after = await budgets.get({ workspaceId: WS, budgetId: b.id });
    expect(after.usage.tokens).toBe(0); // charge rejected, not partially applied
  });

  it("soft mode (hardStop=false) records overruns as events", async () => {
    const events = [];
    const budgets = createBudgetService({ store, clock, onEvent: (e) => events.push(e) });
    const b = await budgets.create({ workspaceId: WS, scope: "task", scopeId: "t1", limits: { maxCostUsd: 0.5 }, hardStop: false });
    await budgets.charge({ workspaceId: WS, budgetId: b.id, dimension: "costUsd", amount: 0.7 });
    expect(events.some((e) => e.type === "budget.exceeded_soft")).toBe(true);
  });

  it("chargeFromSpan ties model/tool usage to task scope; summarize reports ratios", async () => {
    const budgets = createBudgetService({ store, clock });
    await budgets.create({ workspaceId: WS, scope: "task", scopeId: "t1", limits: { maxTokens: 1000, maxToolCalls: 10 } });
    await budgets.chargeFromSpan({ workspaceId: WS, scope: "task", scopeId: "t1", span: { kind: "model", attrs: { inputTokens: 100, outputTokens: 50 }, durationMs: 200 } });
    await budgets.chargeFromSpan({ workspaceId: WS, scope: "task", scopeId: "t1", span: { kind: "tool", attrs: {}, durationMs: 50 } });
    const summary = await budgets.summarize({ workspaceId: WS, scope: "task", scopeId: "t1" });
    expect(summary.dimensions.tokens.usage).toBe(150);
    expect(summary.dimensions.toolCalls.usage).toBe(1);
    expect(summary.dimensions.wallMs.usage).toBe(250);
  });

  it("unknown dimensions and negative amounts are rejected", async () => {
    const budgets = createBudgetService({ store, clock });
    const b = await budgets.create({ workspaceId: WS, scope: "task", scopeId: "t1", limits: {} });
    await expect(budgets.charge({ workspaceId: WS, budgetId: b.id, dimension: "mana", amount: 1 })).rejects.toMatchObject({ code: "BUDGET_DIMENSION_UNKNOWN" });
    await expect(budgets.charge({ workspaceId: WS, budgetId: b.id, dimension: "tokens", amount: -5 })).rejects.toMatchObject({ code: "BUDGET_AMOUNT_INVALID" });
  });
});

describe("agent memory (Phase 31)", () => {
  it("write/read/list/update with provenance and versioning", async () => {
    const mem = createMemoryService({ store, clock });
    const e = await mem.write({ workspaceId: WS, scope: "user", scopeId: "u1", kind: "preference", content: "likes bullets", provenance: { taskId: null, source: "chat" } });
    expect(e.version).toBe(1);
    const updated = await mem.update({ workspaceId: WS, scope: "user", scopeId: "u1", id: e.id, content: "likes numbered lists" });
    expect(updated.version).toBe(2);
    const list = await mem.list({ workspaceId: WS, scope: "user", scopeId: "u1" });
    expect(list[0].content).toBe("likes numbered lists");
    expect(list[0].provenance.source).toBe("chat");
  });

  it("scopes cannot cross authorization boundaries", async () => {
    const mem = createMemoryService({ store, clock });
    const e = await mem.write({ workspaceId: WS, scope: "session", scopeId: SID, kind: "fact", content: "secret plan", provenance: { taskId: null, source: "task" } });
    await expect(mem.read({ workspaceId: WS, scope: "session", scopeId: ulid(), id: e.id })).rejects.toMatchObject({ code: "MEMORY_SCOPE_FORBIDDEN" });
    await expect(mem.update({ workspaceId: WS, scope: "workspace", scopeId: WS, id: e.id, content: "x" })).rejects.toMatchObject({ code: "MEMORY_SCOPE_FORBIDDEN" });
  });

  it("deletion actually removes retrievable data", async () => {
    const mem = createMemoryService({ store, clock });
    const e = await mem.write({ workspaceId: WS, scope: "user", scopeId: "u1", kind: "fact", content: "to forget", provenance: { taskId: null, source: "chat" } });
    expect(await mem.remove({ workspaceId: WS, scope: "user", scopeId: "u1", id: e.id })).toBe(true);
    expect(await mem.read({ workspaceId: WS, scope: "user", scopeId: "u1", id: e.id })).toBeNull();
    expect(await store.get("memory_entries", WS, e.id)).toBeNull();
  });

  it("expired entries are not retrievable; inspect groups by scope", async () => {
    const mem = createMemoryService({ store, clock });
    await mem.write({ workspaceId: WS, scope: "user", scopeId: "u1", kind: "fact", content: "short-lived", provenance: { taskId: null, source: "chat" }, ttlMs: 1000 });
    await mem.write({ workspaceId: WS, scope: "workspace", scopeId: WS, kind: "procedure", content: "durable", provenance: { taskId: null, source: "admin" } });
    nowMs += 2000;
    const view = await mem.inspect({ workspaceId: WS, userId: "u1" });
    expect(view.user).toHaveLength(0);
    expect(view.workspace).toHaveLength(1);
  });

  it("sensitive entries can be excluded from remote-model contexts", async () => {
    const mem = createMemoryService({ store, clock });
    await mem.write({ workspaceId: WS, scope: "user", scopeId: "u1", kind: "fact", content: "SSN-ish", provenance: { taskId: null, source: "chat" }, sensitivity: "sensitive" });
    const safe = await mem.list({ workspaceId: WS, scope: "user", scopeId: "u1", includeSensitive: false });
    expect(safe).toHaveLength(0);
  });
});

describe("workspace isolation (Phase 32)", () => {
  function makeWsService() {
    return createWorkspaceService({ store, dataRoot: path.join(root, "data"), clock });
  }

  it("create/get/authorize happy path with roles", async () => {
    const ws = makeWsService();
    const w = await ws.create({ slug: "acme", displayName: "Acme", actors: [{ id: "alice", roles: ["operator"] }, { id: "admin", roles: ["admin"] }] });
    expect(fs.existsSync(w.storageRoot)).toBe(true);
    const { roles } = await ws.authorize({ workspaceId: w.workspaceId, actorId: "alice" });
    expect(roles).toContain("operator");
    await expect(ws.authorize({ workspaceId: w.workspaceId, actorId: "alice", requiredRole: "admin" })).rejects.toMatchObject({ code: "WORKSPACE_ROLE_DENIED" });
    await expect(ws.authorize({ workspaceId: w.workspaceId, actorId: "mallory" })).rejects.toMatchObject({ code: "WORKSPACE_FORBIDDEN" });
  });

  it("suspended and purged workspaces deny access", async () => {
    const ws = makeWsService();
    const w = await ws.create({ slug: "acme", displayName: "Acme", actors: [{ id: "alice", roles: ["operator"] }] });
    await ws.setState(w.workspaceId, "suspended");
    await expect(ws.authorize({ workspaceId: w.workspaceId, actorId: "alice" })).rejects.toMatchObject({ code: "WORKSPACE_SUSPENDED" });
  });

  it("adversarial: WS1 data is unreachable from WS2 in the store layer", async () => {
    const ws = makeWsService();
    const w1 = await ws.create({ slug: "tenant-one", displayName: "One", actors: [{ id: "alice", roles: ["operator"] }] });
    const w2 = await ws.create({ slug: "tenant-two", displayName: "Two", actors: [{ id: "bob", roles: ["operator"] }] });
    await store.put("artifacts", w1.workspaceId, { id: ulid(), workspaceId: w1.workspaceId, secret: "tenant1" });
    expect(store.list("artifacts", w2.workspaceId)).toHaveLength(0);
    expect(store.get("artifacts", w2.workspaceId, (await store.list("artifacts", w1.workspaceId))[0].id)).toBeNull();
    await expect(store.put("artifacts", w2.workspaceId, { id: ulid(), workspaceId: w1.workspaceId })).rejects.toMatchObject({ code: "STORE_WORKSPACE_MISMATCH" });
  });

  it("purge deletes store data and storage root, then tombstones", async () => {
    const ws = makeWsService();
    const w = await ws.create({ slug: "doomed", displayName: "Doomed", actors: [{ id: "alice", roles: ["admin"] }] });
    fs.writeFileSync(path.join(w.storageRoot, "file.txt"), "data");
    await store.put("tasks", w.workspaceId, { id: ulid(), workspaceId: w.workspaceId });
    await ws.purge(w.workspaceId);
    expect(fs.existsSync(w.storageRoot)).toBe(false);
    expect(store.list("tasks", w.workspaceId)).toHaveLength(0);
    const tomb = await ws.get(w.workspaceId);
    expect(tomb.state).toBe("purged");
    await expect(ws.authorize({ workspaceId: w.workspaceId, actorId: "alice" })).rejects.toMatchObject({ code: "WORKSPACE_PURGED" });
  });

  it("storage root cannot escape the data root", async () => {
    const ws = makeWsService();
    const w = await ws.create({ slug: "acme2", displayName: "Acme", actors: [{ id: "a", roles: ["admin"] }] });
    expect(w.storageRoot.startsWith(path.join(root, "data"))).toBe(true);
  });
});
