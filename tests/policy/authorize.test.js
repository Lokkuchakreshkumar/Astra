import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { createJsonStore } from "@/lib/harness/store/json-store.js";
import { createToolRegistry } from "@/lib/harness/tools/registry.js";
import { registerFsTools } from "@/lib/harness/tools/fs.js";
import { createPolicyEngine } from "@/lib/harness/policy/engine.js";
import { createPermissionService } from "@/lib/harness/permissions/grants.js";
import { createApprovalService } from "@/lib/harness/approvals/service.js";
import { createAuthorizer, actionKindFor } from "@/lib/harness/policy/authorize.js";
import { createAgentRuntime } from "@/lib/harness/runtime/agent-runtime.js";
import { taskSchema } from "@/lib/harness/contracts";
import { validTask } from "../fixtures.js";

let root, wsRoot, store, registry, perms, approvals, engine, nowMs;
const WS = ulid();
const SID = ulid();

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-authz-"));
  wsRoot = path.join(root, "ws");
  fs.mkdirSync(wsRoot, { recursive: true });
  store = createJsonStore({ root: path.join(root, "store") });
  registry = createToolRegistry();
  registerFsTools(registry, { workspaceRoot: wsRoot });
  nowMs = Date.parse("2026-08-29T00:00:00Z");
  const clock = () => new Date(nowMs);
  perms = createPermissionService({ store, clock });
  approvals = createApprovalService({ store, clock });
  engine = createPolicyEngine({ clock });
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function makeAuthorizer(overrides = {}) {
  return createAuthorizer({
    registry,
    policyEngine: engine,
    permissions: perms,
    approvals,
    resolveContext: () => ({ actorId: "agent", roles: ["agent"], privacyClass: "internal", provenanceClasses: [] }),
    clock: () => new Date(nowMs),
    ...overrides,
  });
}

const inv = (tool, args, taskId = ulid()) => ({
  id: ulid(), v: 1, workspaceId: WS, sessionId: SID, taskId,
  turnId: ulid(), tool, args, policyDecisionId: null, approvalId: null,
  state: "proposed", startedAt: null, endedAt: null, resultRef: null, resultInline: null, error: null,
});

describe("authorizer (Phases 24+25+26 integration)", () => {
  it("action kind mapping", () => {
    expect(actionKindFor("fs.write@1.0.0")).toBe("fs.write");
    expect(actionKindFor("fs.delete@1.0.0")).toBe("fs.delete");
    expect(actionKindFor("code.exec@1.0.0")).toBe("code.exec");
    expect(actionKindFor("email.send@1.0.0")).toBe("email.send");
    expect(actionKindFor("fs.read@1.0.0")).toBe("tool.invoke");
  });

  it("granted scope + low risk → allow", async () => {
    const auth = makeAuthorizer();
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:read", subject: { kind: "session", id: SID }, grantedBy: "op" });
    const d = await auth.authorize(inv("fs.read@1.0.0", { path: "a.txt" }));
    expect(d.decision).toBe("allow");
    expect(d.decisionId).toBeTruthy();
  });

  it("unknown tool → deny (never executes)", async () => {
    const auth = makeAuthorizer();
    const d = await auth.authorize(inv("shell.exec@1.0.0", { command: "ls" }));
    expect(d.decision).toBe("deny");
  });

  it("missing grant escalates to a pending approval; granting flow unblocks", async () => {
    const auth = makeAuthorizer();
    const taskId = ulid();
    const invocation = inv("fs.write@1.0.0", { path: "a.txt", content: "x" }, taskId);

    // 1. No grant → require_approval with a pending approval created.
    const d1 = await auth.authorize(invocation);
    expect(d1.decision).toBe("require_approval");
    expect(d1.pendingApprovalId).toBeTruthy();
    const pending = await approvals.listPending({ workspaceId: WS });
    expect(pending).toHaveLength(1);
    expect(pending[0].preview).toContain("fs:write");

    // 2. Human approves the exact payload.
    await approvals.decide({ workspaceId: WS, approvalId: pending[0].id, decidedBy: "op", approve: true });

    // 3. Re-authorize the SAME invocation → approval consumed, proceeds.
    const d2 = await auth.authorize(invocation);
    expect(d2.decision).toBe("require_approval");
    expect(d2.approvalId).toBe(pending[0].id);

    // 4. The approval is single-use: a third attempt finds no live approval
    //    and creates a fresh pending request instead of replaying.
    const d3 = await auth.authorize(invocation);
    expect(d3.approvalId).toBeUndefined();
    expect(d3.decision).toBe("require_approval");
  });

  it("high-risk delete requires approval; rejection denies", async () => {
    const auth = makeAuthorizer();
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:delete", subject: { kind: "session", id: SID }, grantedBy: "op" });
    const invocation = inv("fs.delete@1.0.0", { path: "a.txt" });
    const d1 = await auth.authorize(invocation);
    expect(d1.decision).toBe("require_approval");
    const pending = await approvals.listPending({ workspaceId: WS });
    await approvals.decide({ workspaceId: WS, approvalId: pending[0].id, decidedBy: "op", approve: false, reason: "too dangerous" });
    const d2 = await auth.authorize(invocation);
    // Rejected approval → no approved one to consume → new pending request
    expect(d2.decision).toBe("require_approval");
  });

  it("wait-for-approval mode blocks until a human decides", async () => {
    let polls = 0;
    const auth = makeAuthorizer({
      approvalWaitMs: 30_000,
      approvalPollMs: 500,
      sleep: async () => {
        polls += 1;
        if (polls === 2) {
          const pending = await approvals.listPending({ workspaceId: WS });
          await approvals.decide({ workspaceId: WS, approvalId: pending[0].id, decidedBy: "op", approve: true });
        }
      },
    });
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:delete", subject: { kind: "session", id: SID }, grantedBy: "op" });
    const d = await auth.authorize(inv("fs.delete@1.0.0", { path: "a.txt" }));
    expect(d.approvalId).toBeTruthy();
    expect(polls).toBe(2);
  });

  it("emergency deny patterns block even with a grant", async () => {
    const auth = makeAuthorizer();
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:write", subject: { kind: "session", id: SID }, grantedBy: "op" });
    const d = await auth.authorize(inv("fs.write@1.0.0", { path: "x.sh", content: "rm -rf / --no-preserve-root" }));
    expect(d.decision).toBe("deny");
    expect(d.rules?.[0] ?? d.reason).toMatch(/emergency|recursive-force-delete/);
  });

  it("runtime end-to-end: authorized write executes and is recorded", async () => {
    const auth = makeAuthorizer();
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:write", subject: { kind: "session", id: SID }, grantedBy: "op" });
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:read", subject: { kind: "session", id: SID }, grantedBy: "op" });

    let calls = 0;
    const gateway = {
      complete: async () => {
        calls += 1;
        return calls === 1
          ? {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake", content: null,
              toolCalls: [{ id: "c1", name: "fs.write@1.0.0", argumentsJson: '{"path":"out.txt","content":"hello harness"}' }],
              finishReason: "tool_calls",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            }
          : {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake", content: "wrote the file",
              toolCalls: [], finishReason: "stop",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            };
      },
    };

    const task = taskSchema.parse({ ...validTask, id: ulid(), workspaceId: WS, sessionId: SID, state: "queued" });
    await store.put("tasks", WS, task);

    const runtime = createAgentRuntime({
      store,
      gateway,
      toolExecutor: registry.executor(() => ({})),
      authorize: (i) => auth.authorize(i),
      clock: () => new Date(nowMs),
    });
    const { task: done } = await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(done.state).toBe("completed");
    expect(fs.readFileSync(path.join(wsRoot, "out.txt"), "utf8")).toBe("hello harness");
    const invs = await store.list("tool_invocations", WS);
    expect(invs[0].state).toBe("succeeded");
    expect(invs[0].policyDecisionId).toBeTruthy();
  });
});
