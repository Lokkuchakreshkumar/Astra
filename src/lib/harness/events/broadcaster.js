/**
 * Real-time Event Broadcaster & In-Memory Log Bus.
 *
 * Provides pub/sub and buffered event distribution for the Workbench UI,
 * SSE endpoints, and audit/tracer listeners. Supports global subscriptions
 * and fine-grained channel filtering (by taskId, category, severity).
 */
import { ulid } from "ulid";

export function createEventBroadcaster({ maxBufferSize = 300 } = {}) {
  const subscribers = new Set();
  const buffer = [];

  function formatLogMessage(event) {
    if (event.message) return event.message;
    switch (event.type) {
      case "task.created":
        return `Task created (${event.taskId?.slice(0, 8) ?? ""}): "${event.title ?? event.input?.slice(0, 40) ?? ""}"`;
      case "task.state":
        return `Task state transition: ${event.state}`;
      case "turn.start":
        return `Turn ${event.turn} started`;
      case "turn.end":
        return `Turn ${event.turn} completed`;
      case "model.request":
        return `Model request routed to ${event.model ?? "model"}`;
      case "model.response":
        return `Model responded (${event.usage?.inputTokens ?? 0} in / ${event.usage?.outputTokens ?? 0} out tokens, ${event.toolCalls ?? 0} tool calls)`;
      case "model.retry":
        return `Model retry attempt ${event.attempt} (delay ${event.delayMs}ms, code: ${event.code ?? "unknown"})`;
      case "tool.proposed":
        return `Tool proposed: ${event.tool} (inv: ${event.invocationId?.slice(0, 8) ?? ""})`;
      case "tool.decision":
        return `Policy decision for ${event.tool}: ${event.decision?.toUpperCase() ?? "UNKNOWN"}${event.reason ? ` — ${event.reason}` : ""}`;
      case "tool.start":
        return `Executing tool ${event.tool} in sandbox/process`;
      case "tool.end":
        return `Tool ${event.tool} ${event.state} in ${event.durationMs ?? 0}ms`;
      case "approval.requested":
        return `Action requires human approval: ${event.action?.kind ?? event.tool ?? "action"}`;
      case "approval.decided":
        return `Approval ${event.approvalId?.slice(0, 8) ?? ""} ${event.approved ? "APPROVED" : "REJECTED"} by operator`;
      case "artifact.created":
        return `Artifact created: ${event.name ?? event.id} (${event.mime ?? "file"}, ${event.sizeBytes ?? 0} bytes)`;
      case "audit.entry":
        return `Audit log: ${event.action} by ${event.actorId ?? "actor"} [${event.decision ?? "ok"}]`;
      case "task.done":
        return `Task ${event.taskId?.slice(0, 8) ?? ""} completed (${event.state ?? "done"})`;
      case "task.error":
        return `Task failed: ${event.message ?? event.code ?? "error"}`;
      default:
        return `${event.type ?? "event"}: ${JSON.stringify(event.payload ?? {})}`;
    }
  }

  function inferCategory(event) {
    if (event.category) return event.category;
    const type = event.type ?? "";
    if (type.startsWith("policy") || type.includes("decision")) return "policy";
    if (type.startsWith("tool")) return "tool";
    if (type.startsWith("model")) return "model";
    if (type.startsWith("approval")) return "approval";
    if (type.startsWith("artifact")) return "artifact";
    if (type.startsWith("audit")) return "audit";
    if (type.startsWith("turn")) return "turn";
    return "task";
  }

  function inferSeverity(event) {
    if (event.severity) return event.severity;
    const type = event.type ?? "";
    if (type.includes("error") || event.state === "failed" || event.decision === "deny") return "error";
    if (type.includes("retry") || type.includes("warning") || event.decision === "require_approval" || event.state === "timed_out") return "warn";
    if (type.includes("done") || event.state === "completed" || event.state === "succeeded" || event.decision === "allow") return "success";
    return "info";
  }

  function emit(rawEvent) {
    const ts = rawEvent.ts ?? new Date().toISOString();
    const event = {
      id: rawEvent.id ?? ulid(),
      ts,
      ...rawEvent,
      category: inferCategory(rawEvent),
      severity: inferSeverity(rawEvent),
      message: formatLogMessage(rawEvent),
    };

    // Store in ring buffer
    buffer.push(event);
    if (buffer.length > maxBufferSize) {
      buffer.shift();
    }

    // Broadcast to active subscribers
    for (const sub of subscribers) {
      try {
        if (matchesFilter(event, sub.filter)) {
          sub.callback(event);
        }
      } catch {
        // Subscribers must not break emitter
      }
    }

    return event;
  }

  function matchesFilter(event, filter) {
    if (!filter) return true;
    if (filter.taskId && event.taskId && event.taskId !== filter.taskId) return false;
    if (filter.category && event.category !== filter.category) return false;
    if (filter.severity && event.severity !== filter.severity) return false;
    if (filter.minSeverity) {
      const order = { info: 0, success: 1, warn: 2, error: 3 };
      if ((order[event.severity] ?? 0) < (order[filter.minSeverity] ?? 0)) return false;
    }
    return true;
  }

  function subscribe(callback, filter = null) {
    const sub = { callback, filter };
    subscribers.add(sub);
    return () => {
      subscribers.delete(sub);
    };
  }

  function getRecentEvents(filter = null, limit = 100) {
    const matched = filter ? buffer.filter((e) => matchesFilter(e, filter)) : buffer;
    return matched.slice(-limit);
  }

  function clear() {
    subscribers.clear();
    buffer.length = 0;
  }

  return {
    emit,
    subscribe,
    getRecentEvents,
    clear,
    get subscriberCount() {
      return subscribers.size;
    },
    get bufferSize() {
      return buffer.length;
    },
  };
}

// Global process-wide broadcaster instance for harness
let globalBroadcaster = null;

export function getGlobalBroadcaster() {
  if (!globalBroadcaster) {
    globalBroadcaster = createEventBroadcaster();
  }
  return globalBroadcaster;
}

export function resetGlobalBroadcaster() {
  if (globalBroadcaster) {
    globalBroadcaster.clear();
  }
  globalBroadcaster = null;
}
