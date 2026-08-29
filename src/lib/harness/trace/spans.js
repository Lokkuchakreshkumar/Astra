/**
 * Execution Trace (Phase 29) — span model + persistence + runtime bridge.
 * Spans carry redacted attrs only; secrets never enter the trace. Closed
 * spans persist to the store so a task can be replayed conceptually.
 */
import { ulid } from "ulid";
import { traceSpanSchema } from "../contracts/observability.js";
import { redactAuditValue } from "../audit/ledger.js";

export const COLLECTION = "trace_spans";

export function createTracer({ store, clock = () => new Date() }) {
  const stats = { spansOpened: 0, spansClosed: 0, persistMs: 0 };

  function startSpan({ traceId, workspaceId, sessionId, kind, name, parentSpanId = null, attrs = {} }) {
    stats.spansOpened += 1;
    const span = {
      id: ulid(),
      v: 1,
      traceId,
      parentSpanId,
      workspaceId,
      sessionId,
      kind,
      name,
      startedAt: clock().toISOString(),
      endedAt: null,
      durationMs: null,
      attrs: redactAuditValue(attrs),
      status: "ok",
      error: null,
    };
    let closed = false;
    return {
      id: span.id,
      /** Close the span (idempotent) and persist it. */
      async end({ status = "ok", error = null, attrs: extraAttrs = {} } = {}) {
        if (closed) return span;
        closed = true;
        const endedAt = clock().toISOString();
        span.endedAt = endedAt;
        span.durationMs = new Date(endedAt).getTime() - new Date(span.startedAt).getTime();
        span.status = status;
        span.error = error ? String(error).slice(0, 500) : null;
        span.attrs = { ...span.attrs, ...redactAuditValue(extraAttrs) };
        const t0 = performance.now();
        await store.put(COLLECTION, workspaceId, traceSpanSchema.parse(span));
        stats.persistMs += performance.now() - t0;
        stats.spansClosed += 1;
        return span;
      },
    };
  }

  /** Ordered spans for a trace (task), grouped by parent for the viewer. */
  async function listTrace(workspaceId, traceId) {
    const spans = await store.list(COLLECTION, workspaceId, (s) => s.traceId === traceId);
    return spans.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
  }

  return {
    startSpan,
    listTrace,
    /** Overhead measurement (Phase 29 acceptance): counts + persist time. */
    stats: () => ({ ...stats, avgPersistMs: stats.spansClosed ? stats.persistMs / stats.spansClosed : 0 }),
  };
}

/**
 * Bridge: map Agent Runtime events to spans. Returns the runtime's onEvent
 * handler. task/turn/model/tool/policy/approval events become spans with
 * proper parentage (task → turn → model/tool).
 */
export function createRuntimeTraceHandler({ tracer, workspaceId, sessionId, taskId }) {
  const taskSpan = { current: null };
  const turnSpan = { current: null };
  const toolSpans = new Map();

  return async function onEvent(event) {
    switch (event.type) {
      case "task.state":
        if (event.state === "running" && !taskSpan.current) {
          taskSpan.current = await tracer.startSpan({ traceId: taskId, workspaceId, sessionId, kind: "task", name: "task.run" });
        } else if (["completed", "failed", "cancelled"].includes(event.state) && taskSpan.current) {
          await taskSpan.current.end({ status: event.state === "completed" ? "ok" : "error", error: event.state === "completed" ? null : event.state });
          taskSpan.current = null;
        }
        break;
      case "turn.start":
        turnSpan.current = await tracer.startSpan({
          traceId: taskId, workspaceId, sessionId, kind: "turn", name: `turn.${event.turn}`,
          parentSpanId: taskSpan.current?.id ?? null, attrs: { turn: event.turn },
        });
        break;
      case "turn.end":
        if (turnSpan.current) {
          await turnSpan.current.end();
          turnSpan.current = null;
        }
        break;
      case "model.response":
        await (
          await tracer.startSpan({
            traceId: taskId, workspaceId, sessionId, kind: "model", name: "model.complete",
            parentSpanId: turnSpan.current?.id ?? taskSpan.current?.id ?? null,
            attrs: {
              finishReason: event.finishReason ?? "stop",
              inputTokens: event.usage?.inputTokens ?? 0,
              outputTokens: event.usage?.outputTokens ?? 0,
              latencyMs: event.usage?.latencyMs ?? 0,
            },
          })
        ).end();
        break;
      case "tool.proposed":
        toolSpans.set(
          event.invocationId,
          await tracer.startSpan({
            traceId: taskId, workspaceId, sessionId, kind: "tool", name: event.tool,
            parentSpanId: turnSpan.current?.id ?? taskSpan.current?.id ?? null,
          })
        );
        break;
      case "tool.decision":
        await (
          await tracer.startSpan({
            traceId: taskId, workspaceId, sessionId, kind: "policy", name: "policy.decision",
            parentSpanId: toolSpans.get(event.invocationId)?.id ?? taskSpan.current?.id ?? null,
            attrs: { tool: event.tool ?? "", decision: event.decision ?? "deny" },
          })
        ).end({ status: event.decision === "deny" ? "denied" : "ok", error: event.reason ?? null });
        break;
      case "tool.end": {
        const span = toolSpans.get(event.invocationId);
        if (span) {
          await span.end({
            status: event.state === "succeeded" ? "ok" : event.state === "timed_out" ? "timeout" : event.state === "denied" ? "denied" : "error",
            attrs: { durationMs: event.durationMs ?? 0, state: event.state ?? "unknown" },
          });
          toolSpans.delete(event.invocationId);
        }
        break;
      }
      case "task.error":
        if (taskSpan.current) {
          await taskSpan.current.end({ status: "error", error: event.message });
          taskSpan.current = null;
        }
        break;
      default:
        break;
    }
  };
}
