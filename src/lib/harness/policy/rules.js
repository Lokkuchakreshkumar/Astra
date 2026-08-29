/**
 * Policy rule model + default policy set (Phase 24).
 * Rules are data (Zod-validated), not scattered code checks.
 */
import { z } from "zod";
import { vField, riskLevel } from "../contracts/common.js";
import { POLICY_ACTION_KINDS } from "../contracts/policy.js";

export const policyRuleSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,80}$/, "invalid rule id"),
  v: vField,
  description: z.string().max(500).default(""),
  enabled: z.boolean().default(true),
  /** Emergency deny rules outrank everything, including allows. */
  emergency: z.boolean().default(false),
  /** Higher priority wins within the same effect class. */
  priority: z.number().int().min(0).max(1000).default(100),
  match: z
    .strictObject({
      actions: z.array(z.enum(POLICY_ACTION_KINDS)).default([]),
      /** Tool name patterns: exact, `fs.*`, or `email.send@*`. Empty = all. */
      tools: z.array(z.string().max(160)).default([]),
      risk: z.array(riskLevel).default([]),
      privacyClasses: z.array(z.enum(["public", "internal", "confidential"])).default([]),
      actorRoles: z.array(z.enum(["operator", "auditor", "admin", "agent"])).default([]),
      /** Regex strings tested against the redacted argsSummary. */
      argPatterns: z.array(z.string().max(500)).default([]),
    })
    .default({ actions: [], tools: [], risk: [], privacyClasses: [], actorRoles: [], argPatterns: [] }),
  effect: z.enum(["allow", "deny", "require_approval"]),
  obligations: z
    .array(
      z.enum([
        "redact",
        "force_local_model",
        "require_sandbox",
        "require_approval",
        "network_allowlist",
        "read_only",
      ])
    )
    .default([]),
  reason: z.string().max(300).default(""),
});

/** Matches are conjunctive: every non-empty condition list must match. */
export function ruleMatches(rule, request) {
  if (!rule.enabled) return false;
  const m = rule.match;
  if (m.actions.length && !m.actions.includes(request.action)) return false;
  if (m.tools.length && !m.tools.some((p) => toolPatternMatches(p, request.tool))) return false;
  if (m.risk.length && !m.risk.includes(request.risk)) return false;
  if (m.privacyClasses.length && !m.privacyClasses.includes(request.context.privacyClass)) return false;
  if (m.actorRoles.length && !m.actorRoles.some((r) => request.actor.roles.includes(r))) return false;
  if (m.argPatterns.length) {
    const hay = request.argsSummary ?? "";
    if (!m.argPatterns.some((p) => safeRegex(p)?.test(hay))) return false;
  }
  return true;
}

function toolPatternMatches(pattern, tool) {
  if (!tool) return false;
  if (pattern.endsWith("*")) return tool.startsWith(pattern.slice(0, -1));
  return tool === pattern;
}

function safeRegex(pattern) {
  try {
    return new RegExp(pattern, "i");
  } catch {
    return null;
  }
}

/** Legacy command deny-list (preserved from src/lib/harness/policy.js). */
export const LEGACY_DENY_PATTERNS = [
  { re: /\brm\s+-[a-z]*r[a-z]*f\b/i, rule: "recursive-force-delete" },
  { re: /\bsudo\b/i, rule: "privilege-escalation" },
  { re: /\bmkfs\b|\bdd\b[^|;]*of=\/dev\//i, rule: "disk-destruction" },
  { re: /\b(shutdown|reboot|halt|poweroff)\b/i, rule: "power-control" },
  { re: /:\(\)\s*\{/, rule: "fork-bomb" },
  { re: /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z|fi)?sh\b/i, rule: "pipe-to-shell" },
];

/**
 * The default policy set. Anything not matched falls through to the
 * engine's default effect: DENY (fail closed).
 */
export function createDefaultPolicyRules() {
  const rules = [];

  // Emergency deny: catastrophic shell patterns, any tool, any actor.
  for (const { re, rule } of LEGACY_DENY_PATTERNS) {
    rules.push({
      id: `emergency-${rule}`,
      v: 1,
      description: `Emergency deny: ${rule}`,
      enabled: true,
      emergency: true,
      priority: 1000,
      match: { actions: [], tools: [], risk: [], privacyClasses: [], actorRoles: [], argPatterns: [re.source] },
      effect: "deny",
      obligations: [],
      reason: `Blocked by emergency policy: ${rule} is not permitted`,
    });
  }

  rules.push(
    {
      id: "critical-risk-approval",
      v: 1,
      description: "Critical-risk actions always need a human.",
      enabled: true, emergency: false, priority: 900,
      match: { actions: [], tools: [], risk: ["critical"], privacyClasses: [], actorRoles: [], argPatterns: [] },
      effect: "require_approval", obligations: ["require_approval"],
      reason: "Critical-risk action requires human approval",
    },
    {
      id: "high-risk-approval",
      v: 1,
      description: "High-risk actions (deletes, sends, egress writes) need approval.",
      enabled: true, emergency: false, priority: 800,
      match: { actions: [], tools: [], risk: ["high"], privacyClasses: [], actorRoles: [], argPatterns: [] },
      effect: "require_approval", obligations: ["require_approval"],
      reason: "High-risk action requires human approval",
    },
    {
      id: "confidential-local-only",
      v: 1,
      description: "Confidential content only goes to local models.",
      enabled: true, emergency: false, priority: 850,
      match: { actions: ["model.call"], tools: [], risk: [], privacyClasses: ["confidential"], actorRoles: [], argPatterns: [] },
      effect: "allow", obligations: ["force_local_model", "redact"],
      reason: "Confidential data forced to local model",
    },
    {
      id: "code-exec-sandbox",
      v: 1,
      description: "Code execution must run sandboxed.",
      enabled: true, emergency: false, priority: 700,
      match: { actions: ["code.exec"], tools: [], risk: [], privacyClasses: [], actorRoles: [], argPatterns: [] },
      effect: "allow", obligations: ["require_sandbox", "network_allowlist"],
      reason: "Code execution confined to sandbox",
    },
    {
      id: "low-medium-read-allow",
      v: 1,
      description: "Low/medium-risk read-style actions are allowed by default.",
      enabled: true, emergency: false, priority: 50,
      match: { actions: ["tool.invoke", "fs.write", "model.call", "net.egress", "browser.navigate", "artifact.publish", "memory.write"], tools: [], risk: ["low", "medium"], privacyClasses: [], actorRoles: [], argPatterns: [] },
      effect: "allow", obligations: [],
      reason: "Default allow for low/medium risk",
    }
  );

  return rules.map((r) => policyRuleSchema.parse(r));
}
