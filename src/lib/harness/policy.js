/**
 * Policy Engine v2.5 — Declarative Rule Evaluation, Sandboxing & HITL Gates.
 * Controls what tools the AI agent can execute across filesystem, network, and bash.
 */

import path from "node:path";

export const POLICY_PRESETS = {
  STANDARD: "standard",               // Enterprise standard: permits workspace tools, HITL on high risk
  AIR_GAPPED: "air_gapped",           // Sovereign zero-egress: blocks all outbound network & external fetches
  STRICT_HIPAA: "strict_hipaa",       // Strict compliance: workspace read-only except designated output dir
  DEVELOPER_AUDIT: "developer_audit", // Broad tooling with cryptographic diff audit
};

export const PRESET_METADATA = {
  [POLICY_PRESETS.STANDARD]: {
    name: "Enterprise Standard",
    badge: "Balanced Governance",
    description: "Sandboxes tool operations to workspace; prompts human approval on high-risk actions.",
    allowNetwork: true,
  },
  [POLICY_PRESETS.AIR_GAPPED]: {
    name: "Air-Gapped Sovereign",
    badge: "Strict Zero-Egress",
    description: "Strict isolation; completely blocks external HTTP, curl, wget, and socket egress.",
    allowNetwork: false,
  },
  [POLICY_PRESETS.STRICT_HIPAA]: {
    name: "Strict HIPAA & Financial",
    badge: "Maximum Compliance",
    description: "Zero external network; enforces read-only data boundary and locks shell execution.",
    allowNetwork: false,
  },
  [POLICY_PRESETS.DEVELOPER_AUDIT]: {
    name: "Developer Audit Mode",
    badge: "Full Observability",
    description: "Permits broader developer tooling while recording complete SHA-256 execution trails.",
    allowNetwork: true,
  },
};

// ── 1. Critical Hard-Deny Patterns (Always blocked across all presets) ──────
const CRITICAL_DENY_PATTERNS = [
  { re: /\brm\s+-[a-z]*r[a-z]*f\b/i, rule: "recursive-force-delete", risk: "critical" },
  { re: /\bsudo\b/i, rule: "privilege-escalation", risk: "critical" },
  { re: /\bmkfs\b|\bdd\b[^|;]*of=\/dev\//i, rule: "disk-destruction", risk: "critical" },
  { re: /\b(shutdown|reboot|halt|poweroff)\b/i, rule: "power-control", risk: "critical" },
  { re: /:\(\)\s*\{/, rule: "fork-bomb", risk: "critical" },
  { re: /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z|fi)?sh\b/i, rule: "pipe-to-shell", risk: "critical" },
  { re: /\b(curl|wget|nc|ncat|socat)\b[^\n]*\.(?:env|pem|key|id_rsa)/i, rule: "secret-data-exfiltration", risk: "critical" },
  { re: /(?:cat|less|more|tail|head)\s+[^\n]*(?:\/etc\/shadow|\/etc\/sudoers|\.ssh\/id_)/i, rule: "host-credential-read", risk: "critical" },
];

// ── 2. Network & Egress Patterns (Blocked in Air-Gapped and HIPAA presets) ───
const NETWORK_EGRESS_PATTERNS = [
  { re: /\b(curl|wget|fetch|axios|urllib|http\.client|requests\.)\b/i, rule: "outbound-http-request" },
  { re: /\b(nc|ncat|netcat|socat|telnet|ssh|scp|sftp)\b/i, rule: "raw-socket-connection" },
  { re: /\b(git\s+clone|git\s+push|git\s+pull|git\s+fetch)\b/i, rule: "vcs-network-sync" },
  { re: /\b(npm\s+install|pip\s+install|cargo\s+install|yarn\s+add)\b/i, rule: "package-registry-download" },
];

// ── 3. High-Risk Action Patterns (Triggers HITL in Standard mode) ────────────
const HIGH_RISK_PATTERNS = [
  { re: /\b(npm\s+publish|pip\s+upload|git\s+push\s+--force)\b/i, rule: "destructive-vcs-publish", risk: "high" },
  { re: /\b(chmod\s+777|chown\s+root)\b/i, rule: "insecure-permission-change", risk: "high" },
  { re: /\bkill\s+-9\s+-1\b/i, rule: "mass-process-termination", risk: "high" },
  { re: /\b(npm\s+install|pip\s+install)\b/i, rule: "package-installation", risk: "high" },
  { re: /\brm\s+[^\n-]+\b/i, rule: "file-deletion", risk: "medium" },
];

/**
 * Validates that a file target path does not escape the tenant workspace boundary.
 *
 * @param {string} targetPath - Relative or absolute path requested by tool
 * @param {string} workspaceRoot - Absolute root of the agent's assigned workspace
 * @returns {boolean} True if safely contained within workspace
 */
export function verifyPathContainment(targetPath, workspaceRoot) {
  if (!targetPath || !workspaceRoot) return true;
  const resolved = path.isAbsolute(targetPath)
    ? path.normalize(targetPath)
    : path.normalize(path.join(workspaceRoot, targetPath));
  const normalizedRoot = path.normalize(workspaceRoot);
  return resolved.startsWith(normalizedRoot) && !resolved.includes("..");
}

/**
 * Evaluate a tool call against the active security policy preset.
 *
 * @param {object} params
 * @param {string} params.tool - Tool name (terminal, file_editor, etc.)
 * @param {any} params.args - Tool arguments
 * @param {string} params.preset - Active policy preset
 * @param {string} [params.workspaceRoot] - Workspace root directory
 * @returns {object} Decision object: { decision: 'allow' | 'deny' | 'require_hitl', risk, reason, rule }
 */
export function evaluateToolCall({ tool, args, preset = POLICY_PRESETS.STANDARD, workspaceRoot }) {
  const haystack = `${tool ?? ""} ${typeof args === "string" ? args : JSON.stringify(args ?? "")}`;

  // 1. Check Critical Hard-Deny Patterns (Always Deny)
  const criticalHit = CRITICAL_DENY_PATTERNS.find((pattern) => pattern.re.test(haystack));
  if (criticalHit) {
    return {
      decision: "deny",
      reason: `Blocked by Policy Engine: ${criticalHit.rule} is strictly prohibited`,
      risk: "critical",
      rule: criticalHit.rule,
    };
  }

  // 2. Check Filesystem Path Containment
  if (workspaceRoot && typeof args === "object" && args !== null) {
    const candidatePath = args.path || args.file_path || args.filename;
    if (candidatePath && !verifyPathContainment(candidatePath, workspaceRoot)) {
      return {
        decision: "deny",
        reason: `Blocked by Sandbox: Path traversal attempt outside workspace boundary (${candidatePath})`,
        risk: "critical",
        rule: "path-containment-violation",
      };
    }
  }

  // 3. Check Network Egress Restrictions (Air-Gapped & Strict HIPAA modes)
  if (preset === POLICY_PRESETS.AIR_GAPPED || preset === POLICY_PRESETS.STRICT_HIPAA) {
    const networkHit = NETWORK_EGRESS_PATTERNS.find((pattern) => pattern.re.test(haystack));
    if (networkHit) {
      return {
        decision: "deny",
        reason: `Blocked in ${PRESET_METADATA[preset].name} mode: Network egress (${networkHit.rule}) is forbidden`,
        risk: "high",
        rule: networkHit.rule,
      };
    }
  }

  // 4. Check Strict HIPAA Shell Lock
  if (preset === POLICY_PRESETS.STRICT_HIPAA && (tool === "terminal" || tool === "bash" || tool === "execute_command")) {
    // Only allow non-modifying commands in strict HIPAA
    if (/\b(echo|ls|pwd|cat|grep|find|wc)\b/i.test(haystack) && !/>\s*|\b(rm|mv|cp|touch|chmod)\b/i.test(haystack)) {
      return { decision: "allow", risk: "low" };
    }
    return {
      decision: "deny",
      reason: "Blocked in Strict HIPAA mode: Shell mutations and arbitrary code execution are restricted",
      risk: "high",
      rule: "shell-mutation-restricted",
    };
  }

  // 5. Check High-Risk Operations for HITL (Human-in-the-Loop) in Standard mode
  const highHit = HIGH_RISK_PATTERNS.find((pattern) => pattern.re.test(haystack));
  if (highHit) {
    if (preset === POLICY_PRESETS.STANDARD) {
      return {
        decision: "require_hitl",
        reason: `High-risk action requires Human-In-The-Loop approval: ${highHit.rule}`,
        risk: highHit.risk,
        rule: highHit.rule,
        actionDetails: { tool, args, rule: highHit.rule },
      };
    }
    if (preset === POLICY_PRESETS.DEVELOPER_AUDIT) {
      return {
        decision: "allow",
        risk: highHit.risk,
        rule: highHit.rule,
        warning: `Executed with developer audit trail: ${highHit.rule}`,
      };
    }
  }

  return {
    decision: "allow",
    risk: "low",
  };
}
