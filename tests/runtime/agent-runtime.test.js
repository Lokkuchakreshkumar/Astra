import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { createJsonStore } from "@/lib/harness/store/json-store.js";
import { createAgentRuntime } from "@/lib/harness/runtime/agent-runtime.js";
import { taskSchema } from "@/lib/harness/contracts";
import { validTask } from "../fixtures.js";

let root, store, nowMs;
const WS = ulid();
const SID = ulid();

function makeTask(input = "do the thing") {
  return taskSchema.parse({
    ...validTask,
    id: ulid(),
    workspaceId: WS,
    sessionId: SID,
    input,
    state: "queued",
  });
}

function makeRuntime(overrides = {}) {
  const events = [];
  const executed = [];
  const runtime = createAgentRuntime({
    store,
    clock: () => new Date(nowMs),
    gateway: overrides.gateway ?? {
      complete: async () => ({
        id: ulid(),
        v: 1,
        requestId: ulid(),
        model: "fake",
        provider: "fake",
        content: "done!",
        toolCalls: [],
        finishReason: "stop",
        usage: { inputTokens: 3, outputTokens: 2, costUsd: 0, latencyMs: 1 },
        warnings: [],
      }),
    },
    toolExecutor: overrides.toolExecutor ?? {
      execute: async (inv) => {
        executed.push(inv);
        return { resultInline: `executed ${inv.tool}` };
      },
    },
    authorize: overrides.authorize ?? (async () => ({ decision: "allow", decisionId: ulid() })),
    onEvent: (e) => events.push(e),
    limits: overrides.limits ?? { maxTurns: 10, maxWallMs: 60_000, toolTimeoutMs: 5_000 },
    retry: overrides.retry ?? { retries: 1, sleep: async () => {} },
  });
  return { runtime, events, executed };
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-rt-"));
  store = createJsonStore({ root });
  nowMs = Date.parse("2026-08-29T00:00:00Z");
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("agent runtime — happy path", () => {
  it("completes a no-tool task and persists durable state", async () => {
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime, events } = makeRuntime();
    const { task: done, state } = await runtime.runTask({ taskId: task.id, workspaceId: WS });

    expect(done.state).toBe("completed");
    expect(done.endedAt).not.toBeNull();
    expect(state.turns.map((t) => t.role)).toEqual(["user", "assistant"]);
    expect(state.budgetUsage.inputTokens).toBe(3);

    const kinds = events.map((e) => e.type);
    expect(kinds).toContain("task.state");
    expect(kinds).toContain("turn.start");
    expect(kinds).toContain("model.response");
    expect(kinds).toContain("task.done");

    // Durable: reload from store
    const persisted = await store.get("agent_states", WS, task.id);
    expect(persisted.state).toBe("completed");
  });

  it("runs tool calls through authorize → execute → observation", async () => {
    let calls = 0;
    const gateway = {
      complete: async () => {
        calls += 1;
        if (calls === 1) {
          return {
            id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
            content: "reading file",
            toolCalls: [{ id: "c1", name: "fs.read@1.0.0", argumentsJson: '{"path":"a.txt"}' }],
            finishReason: "tool_calls",
            usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
          };
        }
        return {
          id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
          content: "final answer", toolCalls: [], finishReason: "stop",
          usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
        };
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime, executed, events } = makeRuntime({ gateway });
    const { task: done, state } = await runtime.runTask({ taskId: task.id, workspaceId: WS });

    expect(done.state).toBe("completed");
    expect(executed).toHaveLength(1);
    expect(executed[0].tool).toBe("fs.read@1.0.0");
    expect(executed[0].args).toEqual({ path: "a.txt" });
    const toolTurn = state.turns.find((t) => t.role === "tool");
    expect(toolTurn.content).toContain("executed fs.read@1.0.0");
    const inv = await store.get("tool_invocations", WS, executed[0].id);
    expect(inv.state).toBe("succeeded");
    expect(events.some((e) => e.type === "tool.decision" && e.decision === "allow")).toBe(true);
  });
});

describe("agent runtime — fail closed", () => {
  it("policy deny prevents execution and informs the agent", async () => {
    let calls = 0;
    const gateway = {
      complete: async () => {
        calls += 1;
        return calls === 1
          ? {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: null,
              toolCalls: [{ id: "c1", name: "fs.delete@1.0.0", argumentsJson: '{"path":"a.txt"}' }],
              finishReason: "tool_calls",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            }
          : {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: "understood, cannot delete", toolCalls: [], finishReason: "stop",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            };
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime, executed } = makeRuntime({
      gateway,
      authorize: async () => ({ decision: "deny", reason: "destructive op needs approval" }),
    });
    const { task: done, state } = await runtime.runTask({ taskId: task.id, workspaceId: WS });

    expect(done.state).toBe("completed");
    expect(executed).toHaveLength(0); // never executed
    const toolTurn = state.turns.find((t) => t.role === "tool");
    expect(toolTurn.content).toContain("denied");
    const inv = await store.list("tool_invocations", WS);
    expect(inv[0].state).toBe("denied");
    expect(inv[0].error.code).toBe("POLICY_DENIED");
  });

  it("require_approval without a granted approvalId never executes", async () => {
    let calls = 0;
    const gateway = {
      complete: async () => {
        calls += 1;
        return calls === 1
          ? {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: null,
              toolCalls: [{ id: "c1", name: "email.send@1.0.0", argumentsJson: "{}" }],
              finishReason: "tool_calls",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            }
          : {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: "ok", toolCalls: [], finishReason: "stop",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            };
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime, executed } = makeRuntime({
      gateway,
      authorize: async () => ({ decision: "require_approval" }),
    });
    await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(executed).toHaveLength(0);
    const inv = await store.list("tool_invocations", WS);
    expect(inv[0].state).toBe("denied");
    expect(inv[0].error.code).toBe("APPROVAL_REQUIRED");
  });

  it("policy evaluation throwing fails closed (deny)", async () => {
    let calls = 0;
    const gateway = {
      complete: async () => {
        calls += 1;
        return calls === 1
          ? {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: null,
              toolCalls: [{ id: "c1", name: "fs.read@1.0.0", argumentsJson: "{}" }],
              finishReason: "tool_calls",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            }
          : {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: "ok", toolCalls: [], finishReason: "stop",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            };
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime, executed } = makeRuntime({
      gateway,
      authorize: async () => {
        throw new Error("policy store unavailable");
      },
    });
    await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(executed).toHaveLength(0);
    const inv = await store.list("tool_invocations", WS);
    expect(inv[0].state).toBe("denied");
  });
});

describe("agent runtime — cancellation, timeout, limits", () => {
  it("aborted signal cancels the task", async () => {
    const controller = new AbortController();
    const gateway = {
      complete: async () => {
        controller.abort();
        return {
          id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
          content: null,
          toolCalls: [{ id: "c1", name: "fs.read@1.0.0", argumentsJson: "{}" }],
          finishReason: "tool_calls",
          usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
        };
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime } = makeRuntime({ gateway });
    const { task: done } = await runtime.runTask({
      taskId: task.id,
      workspaceId: WS,
      signal: controller.signal,
    });
    expect(done.state).toBe("cancelled");
  });

  it("wall-clock deadline fails the task with TASK_TIMEOUT", async () => {
    const gateway = {
      complete: async () => {
        nowMs += 120_000; // jump past the 60s budget on every model call
        return {
          id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
          content: null,
          toolCalls: [{ id: "c1", name: "fs.read@1.0.0", argumentsJson: "{}" }],
          finishReason: "tool_calls",
          usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
        };
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime } = makeRuntime({ gateway, limits: { maxTurns: 50, maxWallMs: 60_000, toolTimeoutMs: 5_000 } });
    const { task: done } = await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(done.state).toBe("failed");
    expect(done.error.code).toBe("TASK_TIMEOUT");
  });

  it("turn limit fails the task with TASK_TURN_LIMIT", async () => {
    const gateway = {
      complete: async () => ({
        id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
        content: null,
        toolCalls: [{ id: "c1", name: "fs.read@1.0.0", argumentsJson: "{}" }],
        finishReason: "tool_calls",
        usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
      }),
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime } = makeRuntime({ gateway, limits: { maxTurns: 3, maxWallMs: 60_000, toolTimeoutMs: 5_000 } });
    const { task: done } = await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(done.state).toBe("failed");
    expect(done.error.code).toBe("TASK_TURN_LIMIT");
  });

  it("tool exceeding its timeout is marked timed_out", async () => {
    let calls = 0;
    const gateway = {
      complete: async () => {
        calls += 1;
        return calls === 1
          ? {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: null,
              toolCalls: [{ id: "c1", name: "code.exec@1.0.0", argumentsJson: "{}" }],
              finishReason: "tool_calls",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            }
          : {
              id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
              content: "handled", toolCalls: [], finishReason: "stop",
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
            };
      },
    };
    const toolExecutor = {
      execute: () => new Promise((r) => setTimeout(r, 10_000)), // never within 50ms
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime } = makeRuntime({ gateway, toolExecutor, limits: { maxTurns: 5, maxWallMs: 60_000, toolTimeoutMs: 50 } });
    const { task: done } = await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(done.state).toBe("completed");
    const inv = await store.list("tool_invocations", WS);
    expect(inv[0].state).toBe("timed_out");
  }, 15_000);
});

describe("agent runtime — resume & retry", () => {
  it("marks crash-orphaned running invocations RECOVERY_UNCERTAIN and does not re-execute", async () => {
    const task = makeTask();
    await store.put("tasks", WS, task);

    // Simulate a crashed attempt: assistant turn proposed a tool that is
    // stuck in "running" (outcome unknown).
    const invId = ulid();
    const turnId = ulid();
    await store.put("agent_states", WS, {
      id: task.id,
      taskId: task.id, attempt: 1, v: 1, step: 1,
      turns: [
        { turnId: ulid(), role: "user", provenance: "user_content", sensitivity: "normal", content: task.input, contentArtifactId: null, toolInvocationIds: [], at: new Date(nowMs).toISOString() },
        { turnId, role: "assistant", provenance: "model_output", sensitivity: "normal", content: "working", contentArtifactId: null, toolInvocationIds: [invId], at: new Date(nowMs).toISOString() },
      ],
      pendingToolCallId: null, pendingApprovalId: null,
      budgetUsage: { inputTokens: 0, outputTokens: 0, costUsd: 0, wallMs: 0, toolCalls: 0 },
      checkpointAt: new Date(nowMs).toISOString(), state: "running",
    });
    await store.put("tool_invocations", WS, {
      id: invId, v: 1, workspaceId: WS, sessionId: SID, taskId: task.id, turnId,
      tool: "email.send@1.0.0", args: {}, policyDecisionId: null, approvalId: null,
      state: "running", startedAt: new Date(nowMs).toISOString(), endedAt: null,
      resultRef: null, resultInline: null, error: null,
    });

    const { runtime, executed } = makeRuntime();
    const { task: done, state } = await runtime.runTask({ taskId: task.id, workspaceId: WS, resume: true });

    expect(executed).toHaveLength(0); // side effect never re-fired
    const inv = await store.get("tool_invocations", WS, invId);
    expect(inv.state).toBe("failed");
    expect(inv.error.code).toBe("RECOVERY_UNCERTAIN");
    const uncertainTurn = state.turns.find((t) => t.content?.includes("outcome unknown"));
    expect(uncertainTurn).toBeDefined();
    expect(state.attempt).toBe(2);
    expect(done.state).toBe("completed");
  });

  it("retries retryable provider errors and succeeds", async () => {
    let attempts = 0;
    const gateway = {
      complete: async () => {
        attempts += 1;
        if (attempts === 1) {
          const err = new Error("timed out");
          err.code = "PROVIDER_TIMEOUT";
          throw err;
        }
        return {
          id: ulid(), v: 1, requestId: ulid(), model: "fake", provider: "fake",
          content: "recovered", toolCalls: [], finishReason: "stop",
          usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
        };
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime, events } = makeRuntime({ gateway });
    const { task: done } = await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(done.state).toBe("completed");
    expect(attempts).toBe(2);
    expect(events.some((e) => e.type === "model.retry")).toBe(true);
  });

  it("does not retry non-retryable errors", async () => {
    let attempts = 0;
    const gateway = {
      complete: async () => {
        attempts += 1;
        const err = new Error("bad key");
        err.code = "PROVIDER_AUTH";
        throw err;
      },
    };
    const task = makeTask();
    await store.put("tasks", WS, task);
    const { runtime } = makeRuntime({ gateway });
    const { task: done } = await runtime.runTask({ taskId: task.id, workspaceId: WS });
    expect(done.state).toBe("failed");
    expect(attempts).toBe(1);
  });

  it("refuses to run a task in a terminal state", async () => {
    const task = taskSchema.parse({ ...makeTask(), state: "completed" });
    await store.put("tasks", WS, task);
    const { runtime } = makeRuntime();
    await expect(runtime.runTask({ taskId: task.id, workspaceId: WS })).rejects.toMatchObject({
      code: "TASK_STATE_INVALID",
    });
  });
});
