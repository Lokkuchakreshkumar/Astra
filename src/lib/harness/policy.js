/**
 * Policy Engine v1 — every tool call crosses this desk before execution.
 * Fail-closed by contract with the worker: silence or timeout means deny.
 * Later: declarative YAML rules, per-capability permissions, HITL approval.
 */
const DENY_PATTERNS = [
  { re: /\brm\s+-[a-z]*r[a-z]*f\b/i, rule: "recursive-force-delete" },
  { re: /\bsudo\b/i, rule: "privilege-escalation" },
  { re: /\bmkfs\b|\bdd\b[^|;]*of=\/dev\//i, rule: "disk-destruction" },
  { re: /\b(shutdown|reboot|halt|poweroff)\b/i, rule: "power-control" },
  { re: /:\(\)\s*\{/, rule: "fork-bomb" },
  { re: /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z|fi)?sh\b/i, rule: "pipe-to-shell" },
];

export function evaluateToolCall({ tool, args }) {
  const haystack = `${tool ?? ""} ${typeof args === "string" ? args : JSON.stringify(args ?? "")}`;
  const hit = DENY_PATTERNS.find((pattern) => pattern.re.test(haystack));
  if (hit) {
    return { decision: "deny", reason: `Blocked by policy: ${hit.rule} is not permitted` };
  }
  return { decision: "allow" };
}
