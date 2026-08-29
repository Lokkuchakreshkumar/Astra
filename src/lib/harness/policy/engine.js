/**
 * Policy Engine (Phase 24) — central allow/deny/require_approval decisions.
 *
 * Precedence: emergency deny → deny (highest priority) → require_approval
 * (highest priority) → allow (highest priority) → default effect (DENY —
 * fail closed). Evaluation errors produce a synthetic deny decision;
 * a PolicyRequest that cannot be validated is denied the same way.
 */
import { ulid } from "ulid";
import { policyRequestSchema, policyDecisionSchema } from "../contracts/policy.js";
import { policyRuleSchema, ruleMatches, createDefaultPolicyRules } from "./rules.js";

export class PolicyEngineError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function createPolicyEngine({
  rules,
  defaultEffect = "deny",
  clock = () => new Date(),
} = {}) {
  const ruleList = (rules ?? createDefaultPolicyRules()).map((r) => policyRuleSchema.parse(r));

  function listRules() {
    return ruleList.map((r) => ({ ...r }));
  }

  function decide(kind, matched, request, nowIso, latencyMs) {
    const top = matched.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0];
    return policyDecisionSchema.parse({
      id: ulid(),
      v: 1,
      requestId: request.id,
      decision: kind,
      rules: top ? [top.id] : [],
      reason: top?.reason || (kind === "deny" ? "No policy rule allows this action (default deny)" : null),
      obligations: top?.obligations ?? [],
      decidedAt: nowIso,
      latencyMs,
    });
  }

  function evaluate(requestInput) {
    const started = clock().getTime();
    const nowIso = () => clock().toISOString();

    const parsed = policyRequestSchema.safeParse(requestInput);
    if (!parsed.success) {
      // Malformed request → deny (fail closed), with a synthetic request id.
      return policyDecisionSchema.parse({
        id: ulid(),
        v: 1,
        requestId: ulid(),
        decision: "deny",
        rules: ["policy-request-invalid"],
        reason: "Policy request failed validation",
        obligations: [],
        decidedAt: nowIso(),
        latencyMs: clock().getTime() - started,
      });
    }
    const request = parsed.data;

    try {
      const matching = ruleList.filter((r) => ruleMatches(r, request));

      const emergency = matching.filter((r) => r.emergency && r.effect === "deny");
      if (emergency.length) return decide("deny", emergency, request, nowIso(), clock().getTime() - started);

      const denies = matching.filter((r) => !r.emergency && r.effect === "deny");
      if (denies.length) return decide("deny", denies, request, nowIso(), clock().getTime() - started);

      const approvals = matching.filter((r) => r.effect === "require_approval");
      if (approvals.length) return decide("require_approval", approvals, request, nowIso(), clock().getTime() - started);

      const allows = matching.filter((r) => r.effect === "allow");
      if (allows.length) return decide("allow", allows, request, nowIso(), clock().getTime() - started);

      return policyDecisionSchema.parse({
        id: ulid(),
        v: 1,
        requestId: request.id,
        decision: defaultEffect,
        rules: [],
        reason: defaultEffect === "deny" ? "No policy rule allows this action (default deny)" : null,
        obligations: [],
        decidedAt: nowIso(),
        latencyMs: clock().getTime() - started,
      });
    } catch (err) {
      // Any evaluation bug denies. Never silently allow.
      return policyDecisionSchema.parse({
        id: ulid(),
        v: 1,
        requestId: request.id,
        decision: "deny",
        rules: ["policy-eval-error"],
        reason: "Policy evaluation error — denied (fail closed)",
        obligations: [],
        decidedAt: nowIso(),
        latencyMs: clock().getTime() - started,
      });
    }
  }

  return { evaluate, listRules, defaultEffect };
}
