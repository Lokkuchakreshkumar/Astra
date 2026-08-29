/**
 * Legacy policy entry point — kept for backward compatibility with
 * src/app/api/agent/route.js (OpenHands path). New code should use
 * src/lib/harness/policy/engine.js directly.
 *
 * Behavior preserved: deny-pattern matches deny; everything else allows.
 * Now implemented over the Phase-24 engine's default rule set.
 */
import { ulid } from "ulid";
import { createPolicyEngine } from "./policy/engine.js";

const engine = createPolicyEngine();

export function evaluateToolCall({ tool, args, actorId = "agent", workspaceId }) {
  const decision = engine.evaluate({
    id: ulid(),
    v: 1,
    actor: { id: actorId, roles: ["agent"] },
    workspaceId: workspaceId ?? "01ARZ3NDEKTSV4RRFFQ69G5FAV", // legacy path predates workspaces
    sessionId: null,
    taskId: null,
    action: "tool.invoke",
    tool: tool ?? null,
    argsSummary: `${tool ?? ""} ${typeof args === "string" ? args : JSON.stringify(args ?? "")}`.slice(0, 4000),
    risk: "medium",
    context: { privacyClass: "internal", provenanceClasses: [], budgetExceeded: false },
  });
  return decision.decision === "deny"
    ? { decision: "deny", reason: decision.reason }
    : { decision: "allow" };
}

export { createPolicyEngine } from "./policy/engine.js";
export { createDefaultPolicyRules, policyRuleSchema } from "./policy/rules.js";
