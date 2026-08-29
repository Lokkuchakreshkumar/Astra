/**
 * Safe trace model — the explainability layer's vocabulary.
 * Execution metadata only: tool calls, observations (truncated), policy
 * decisions, status. No reasoning text ever takes this shape.
 */
export function toTraceEntry(event) {
  switch (event.type) {
    case "tool_call":
      return {
        kind: "tool_call",
        tool: event.tool,
        args: event.args,
        risk: event.risk ?? null,
        summary: event.summary ?? null,
      };
    case "observation":
      return {
        kind: "observation",
        tool: event.tool ?? null,
        preview: String(event.content ?? "").slice(0, 1200),
        isError: Boolean(event.is_error),
      };
    case "message":
      return { kind: "message", text: String(event.text ?? "").slice(0, 1500) };
    case "message_delta":
      // Streamed answer text (UX affordance; the full text still arrives as a
      // "message" entry) — forwarded to the UI, never written to audit.
      return { kind: "message_delta", text: String(event.text ?? "").slice(0, 2000) };
    case "policy_decision":
      return {
        kind: "policy",
        tool: event.tool,
        allow: Boolean(event.allow),
        reason: event.reason ?? null,
      };
    case "status":
      return { kind: "status", status: event.status };
    case "done":
      return { kind: "done", status: event.status, usage: event.usage ?? null };
    case "error":
      return { kind: "error", error: event.error };
    case "thought":
      // Display-only reasoning — forwarded to the UI, never written to audit.
      return {
        kind: "thought",
        text: String(event.text ?? "").slice(0, 4000),
        streaming: Boolean(event.streaming),
      };
    default:
      return { kind: "event", type: event.type };
  }
}
