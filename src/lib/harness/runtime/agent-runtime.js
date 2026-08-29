/**
 * Agent Runtime (Phase 02) — deterministic event loop with durable state.
 *
 * The runtime owns the turn cycle:
 *   model → assistant turn → tool invocations (authorize → execute) →
 *   tool observations → checkpoint → next turn.
 *
 * Security posture:
 * - Tools NEVER execute directly here; every invocation goes through the
 *   injected `authorize` (Policy Engine) and `toolExecutor` (registry/sandbox)
 *   seams. require_approval without a granted approvalId fails closed.
 * - Cancellation and wall-clock deadlines are checked every turn and
 *   propagated into gateway/tool calls.
 * - Checkpoints after every mutation make runs resumable; invocations left
 *   "running" by a crash are marked RECOVERY_UNCERTAIN, never re-executed
 *   blindly (non-idempotent side effects stay single-fire).
 */
import { ulid } from "ulid";
import { agentStateSchema, taskSchema } from "../contracts/tasks.js";
import { toolInvocationSchema } from "../contracts/tools.js";
import {
  assertTaskTransition,
  canTransitionTask,
  isTerminalTaskState,
} from "./state-machine.js";
import { withRetry } from "./retry.js";

export class RuntimeError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const COLLECTIONS = { tasks: "tasks", states: "agent_states", invocations: "tool_invocations" };

const TERMINAL_INVOCATION_STATES = ["succeeded", "failed", "timed_out", "denied"];

export function createAgentRuntime({
  store,
  gateway,
  toolExecutor,
  authorize,
  onEvent = () => {},
  clock = () => new Date(),
  buildRequest,
  retry = { retries: 2 },
  limits = { maxTurns: 25, maxWallMs: 10 * 60 * 1000, toolTimeoutMs: 60 * 1000 },
}) {
  if (!store) throw new RuntimeError("RUNTIME_CONFIG", "store is required");
  if (!gateway?.complete) throw new RuntimeError("RUNTIME_CONFIG", "gateway.complete is required");
  if (!toolExecutor?.execute)
    throw new RuntimeError("RUNTIME_CONFIG", "toolExecutor.execute is required");
  if (!authorize) throw new RuntimeError("RUNTIME_CONFIG", "authorize is required");

  const now = () => clock().toISOString();
  const emit = (event) => {
    try {
      onEvent({ ts: now(), ...event });
    } catch {
      // event sinks must never break a run
    }
  };

  async function setTaskState(task, to, extra = {}) {
    assertTaskTransition(task.state, to);
    const updated = taskSchema.parse({
      ...task,
      ...extra,
      state: to,
      updatedAt: now(),
      startedAt: to === "running" && !task.startedAt ? now() : task.startedAt,
      endedAt: isTerminalTaskState(to) ? now() : task.endedAt,
    });
    await store.put(COLLECTIONS.tasks, task.workspaceId, updated);
    emit({ type: "task.state", taskId: task.id, state: to });
    return updated;
  }

  async function loadState(task) {
    const existing = await store.get(COLLECTIONS.states, task.workspaceId, task.id);
    if (existing) {
      // AgentState is keyed by taskId in the store; the storage id is not
      // part of the contract and is stripped before validation.
      const { id: _storageId, ...doc } = existing;
      return agentStateSchema.parse(doc);
    }
    const fresh = agentStateSchema.parse({
      taskId: task.id,
      attempt: 1,
      v: 1,
      step: 0,
      turns: [
        {
          turnId: ulid(),
          role: "user",
          provenance: "user_content",
          sensitivity: "normal",
          content: task.input,
          contentArtifactId: null,
          toolInvocationIds: [],
          at: now(),
        },
      ],
      pendingToolCallId: null,
      pendingApprovalId: null,
      budgetUsage: { inputTokens: 0, outputTokens: 0, costUsd: 0, wallMs: 0, toolCalls: 0 },
      checkpointAt: now(),
      state: task.state,
    });
    await store.put(COLLECTIONS.states, task.workspaceId, { id: task.id, ...fresh });
    return fresh;
  }

  async function checkpoint(task, state) {
    state.checkpointAt = now();
    state.state = task.state;
    await store.put(COLLECTIONS.states, task.workspaceId, {
      id: task.id,
      ...agentStateSchema.parse(state),
    });
  }

  async function saveInvocation(inv) {
    await store.put(COLLECTIONS.invocations, inv.workspaceId, toolInvocationSchema.parse(inv));
  }

  function buildModelRequest(task, state) {
    if (buildRequest) return buildRequest({ task, state });
    return {
      id: ulid(),
      v: 1,
      workspaceId: task.workspaceId,
      taskId: task.id,
      model: "auto",
      messages: state.turns.map((t) => ({
        role: t.role,
        provenance: t.provenance,
        sensitivity: t.sensitivity,
        parts: [{ type: "text", text: t.content ?? "" }],
      })),
      responseFormat: { type: "text" },
      stream: false,
      metadata: { privacyClass: "internal", routingHints: [] },
    };
  }

  /**
   * Resolve one invocation: authorize → (deny | execute) → terminal state +
   * tool observation envelope appended to the turn list.
   */
  async function resolveInvocation(task, state, inv, { signal }) {
    const startedAt = clock().getTime();
    emit({ type: "tool.proposed", taskId: task.id, invocationId: inv.id, tool: inv.tool });

    let decision;
    try {
      decision = await authorize(inv);
    } catch (err) {
      // Policy evaluation failure → fail closed.
      decision = { decision: "deny", reason: `policy evaluation failed: ${err?.message ?? err}` };
    }
    emit({
      type: "tool.decision",
      taskId: task.id,
      invocationId: inv.id,
      tool: inv.tool,
      decision: decision.decision,
      reason: decision.reason ?? null,
    });

    // require_approval WITH a granted approvalId proceeds; anything else
    // (deny, or require_approval without approval) can never execute.
    const granted =
      decision.decision === "allow" ||
      (decision.decision === "require_approval" && Boolean(decision.approvalId));

    if (!granted) {
      const reason =
        decision.decision === "require_approval"
          ? "approval required but not granted"
          : decision.reason ?? `decision: ${decision.decision}`;
      inv.state = "denied";
      inv.error = {
        code: decision.decision === "require_approval" ? "APPROVAL_REQUIRED" : "POLICY_DENIED",
        message: reason,
      };
      inv.endedAt = now();
      await saveInvocation(inv);
      state.turns.push({
        turnId: ulid(),
        role: "tool",
        provenance: "tool_output",
        sensitivity: "normal",
        content: `[tool ${inv.tool} denied: ${reason}]`,
        contentArtifactId: null,
        toolInvocationIds: [inv.id],
        at: now(),
      });
      emit({ type: "tool.end", taskId: task.id, invocationId: inv.id, tool: inv.tool, state: inv.state, durationMs: clock().getTime() - startedAt });
      return inv;
    }

    inv.state = "running";
    inv.policyDecisionId = decision.decisionId ?? null;
    inv.approvalId = decision.approvalId ?? null;
    inv.startedAt = now();
    await saveInvocation(inv);

    const timeoutMs = decision.timeoutMs ?? limits.toolTimeoutMs;
    let timeoutHandle;
    try {
      const timeout = new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => {
          const err = new RuntimeError("TOOL_TIMEOUT", `tool ${inv.tool} exceeded ${timeoutMs}ms`);
          reject(err);
        }, timeoutMs);
      });
      const result = await Promise.race([
        toolExecutor.execute(inv, { signal, timeoutMs }),
        timeout,
      ]);
      inv.state = "succeeded";
      inv.resultInline = result?.resultInline ?? null;
      inv.resultRef = result?.resultRef ?? null;
    } catch (err) {
      inv.state = err?.code === "TOOL_TIMEOUT" ? "timed_out" : "failed";
      inv.error = {
        code: err?.code ?? "TOOL_EXECUTION_FAILED",
        message: String(err?.message ?? err).slice(0, 500),
      };
    } finally {
      clearTimeout(timeoutHandle);
    }
    inv.endedAt = now();
    state.budgetUsage.toolCalls += 1;
    await saveInvocation(inv);

    state.turns.push({
      turnId: ulid(),
      role: "tool",
      provenance: "tool_output",
      sensitivity: "normal",
      content:
        inv.state === "succeeded"
          ? inv.resultInline ?? `[result stored as artifact ${inv.resultRef}]`
          : `[tool ${inv.tool} ${inv.state}: ${inv.error?.message ?? "unknown error"}]`,
      contentArtifactId: inv.resultRef,
      toolInvocationIds: [inv.id],
      at: now(),
    });
    emit({ type: "tool.end", taskId: task.id, invocationId: inv.id, tool: inv.tool, state: inv.state, durationMs: clock().getTime() - startedAt });
    return inv;
  }

  /** Resume path: settle invocations a crash may have left unresolved. */
  async function settlePendingInvocations(task, state, { signal }) {
    const last = state.turns[state.turns.length - 1];
    if (!last || last.role !== "assistant" || last.toolInvocationIds.length === 0) return;
    for (const invId of last.toolInvocationIds) {
      const inv = await store.get(COLLECTIONS.invocations, task.workspaceId, invId);
      if (!inv || TERMINAL_INVOCATION_STATES.includes(inv.state)) continue;
      if (inv.state === "running" || inv.state === "authorized") {
        // Crash left outcome unknown — never re-fire possible side effects.
        inv.state = "failed";
        inv.error = {
          code: "RECOVERY_UNCERTAIN",
          message: "Execution outcome unknown after interruption; not re-executed.",
        };
        inv.endedAt = now();
        await saveInvocation(inv);
        state.turns.push({
          turnId: ulid(),
          role: "tool",
          provenance: "tool_output",
          sensitivity: "normal",
          content: `[tool ${inv.tool} failed: outcome unknown after interruption]`,
          contentArtifactId: null,
          toolInvocationIds: [inv.id],
          at: now(),
        });
        continue;
      }
      await resolveInvocation(task, state, inv, { signal });
    }
    await checkpoint(task, state);
  }

  async function runTask({ taskId, workspaceId, signal, resume = false }) {
    let task = await store.get(COLLECTIONS.tasks, workspaceId, taskId);
    if (!task) throw new RuntimeError("TASK_NOT_FOUND", `task ${taskId} not found`);
    if (isTerminalTaskState(task.state)) {
      throw new RuntimeError("TASK_STATE_INVALID", `task ${taskId} is already ${task.state}`);
    }

    const fromOk = canTransitionTask(task.state, "running");
    if (!fromOk) throw new RuntimeError("TASK_STATE_INVALID", `cannot run from ${task.state}`);
    task = await setTaskState(task, "running");

    const state = await loadState(task);
    if (resume) {
      state.attempt += 1;
      await checkpoint(task, state);
    }
    const deadline = clock().getTime() + limits.maxWallMs;

    const throwIfStopped = () => {
      if (signal?.aborted) throw new RuntimeError("TASK_CANCELLED", "task cancelled");
      if (clock().getTime() > deadline) throw new RuntimeError("TASK_TIMEOUT", "task exceeded wall-clock budget");
    };

    try {
      await settlePendingInvocations(task, state, { signal });

      for (; state.step < limits.maxTurns; ) {
        throwIfStopped();
        emit({ type: "turn.start", taskId: task.id, turn: state.step + 1 });

        const request = buildModelRequest(task, state);
        const response = await withRetry(() => gateway.complete(request, { signal }), {
          ...retry,
          onRetry: (err, attempt, delayMs) =>
            emit({ type: "model.retry", taskId: task.id, code: err?.code ?? null, attempt, delayMs }),
        });
        state.budgetUsage.inputTokens += response.usage?.inputTokens ?? 0;
        state.budgetUsage.outputTokens += response.usage?.outputTokens ?? 0;
        state.budgetUsage.costUsd += response.usage?.costUsd ?? 0;
        emit({
          type: "model.response",
          taskId: task.id,
          turn: state.step + 1,
          finishReason: response.finishReason,
          usage: response.usage,
          toolCalls: response.toolCalls?.length ?? 0,
        });

        const assistantTurn = {
          turnId: ulid(),
          role: "assistant",
          provenance: "model_output",
          sensitivity: "normal",
          content: response.content ?? "",
          contentArtifactId: null,
          toolInvocationIds: [],
          at: now(),
        };
        state.turns.push(assistantTurn);
        state.step += 1;
        await checkpoint(task, state);
        emit({ type: "turn.end", taskId: task.id, turn: state.step });

        if (!response.toolCalls || response.toolCalls.length === 0) {
          task = await setTaskState(task, "completed");
          state.budgetUsage.wallMs = clock().getTime() - (deadline - limits.maxWallMs);
          await checkpoint(task, state);
          emit({ type: "task.done", taskId: task.id, state: "completed" });
          return { task, state };
        }

        for (const call of response.toolCalls) {
          throwIfStopped();
          const inv = toolInvocationSchema.parse({
            id: ulid(),
            v: 1,
            workspaceId: task.workspaceId,
            sessionId: task.sessionId,
            taskId: task.id,
            turnId: assistantTurn.turnId,
            tool: call.name,
            args: safeParseArgs(call.argumentsJson),
            policyDecisionId: null,
            approvalId: null,
            state: "proposed",
            startedAt: null,
            endedAt: null,
            resultRef: null,
            resultInline: null,
            error: null,
          });
          await saveInvocation(inv);
          assistantTurn.toolInvocationIds.push(inv.id);
          await resolveInvocation(task, state, inv, { signal });
          await checkpoint(task, state);
        }
      }

      throw new RuntimeError("TASK_TURN_LIMIT", `turn limit ${limits.maxTurns} reached`);
    } catch (err) {
      if (err?.code === "TASK_CANCELLED") {
        task = await setTaskState(task, "cancelled");
      } else {
        task = await setTaskState(task, "failed", {
          error: { code: err?.code ?? "RUNTIME_ERROR", message: String(err?.message ?? err).slice(0, 500) },
        });
      }
      state.budgetUsage.wallMs = clock().getTime() - (deadline - limits.maxWallMs);
      await checkpoint(task, state);
      emit({ type: "task.error", taskId: task.id, code: err?.code ?? "RUNTIME_ERROR", message: String(err?.message ?? err).slice(0, 500) });
      return { task, state };
    }
  }

  return { runTask, limits };
}

function safeParseArgs(argumentsJson) {
  try {
    return JSON.parse(argumentsJson ?? "{}");
  } catch {
    return { _unparseable: String(argumentsJson ?? "").slice(0, 500) };
  }
}
