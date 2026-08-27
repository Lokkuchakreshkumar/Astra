import { openhandsRuntime } from "./openhands.js";

/**
 * The runtime seam. Every caller goes through getAgentRuntime() so OpenHands
 * can later be replaced or supplemented by another agent runtime without
 * touching policy, audit, trace, routes, or UI.
 *
 * Runtime contract:
 *   id: string
 *   runTask({ task, model?, workspace, signal?, onPolicyCheck }) →
 *     AsyncIterable of safe trace events (no chain-of-thought fields):
 *       { type: "status" | "tool_call" | "observation" | "message"
 *              | "policy_decision" | "done" | "error", ... }
 *   onPolicyCheck(event) → { decision: "allow" | "deny", reason? }
 */
export function getAgentRuntime() {
  // AGENT_RUNTIME=openhands is the only adapter today.
  return openhandsRuntime;
}
