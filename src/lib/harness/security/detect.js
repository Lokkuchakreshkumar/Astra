/**
 * Sensitive Data Detection (Phase 13) — deterministic detectors for
 * secrets, credentials, PII, tokens, keys, identifiers.
 *
 * Findings NEVER contain the raw value: only type, severity, confidence,
 * location, and a short fingerprint (sha256 prefix) for dedup/correlation.
 */
import crypto from "node:crypto";

export const SENSITIVE_TYPES = [
  "private_key",
  "api_key",
  "jwt",
  "aws_access_key",
  "bearer_token",
  "password_assignment",
  "github_token",
  "slack_token",
  "credit_card",
  "ssn",
  "email",
  "phone",
  "generic_secret",
];

export const SEVERITY = { low: 1, medium: 2, high: 3, critical: 4 };

export function fingerprint(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, 12);
}

function luhnCheck(digits) {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

/**
 * Built-in detectors. Each: { type, severity, confidence, re, verify? }.
 * Patterns target the value, not surrounding prose.
 */
export const DEFAULT_DETECTORS = [
  { type: "private_key", severity: "critical", confidence: 0.99, re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP |DSA )?PRIVATE KEY(?: BLOCK)?-----/g },
  { type: "jwt", severity: "high", confidence: 0.95, re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g },
  { type: "aws_access_key", severity: "critical", confidence: 0.95, re: /\b(?:AKIA|ASIA|ABIA|ACCA)[0-9A-Z]{16}\b/g },
  { type: "github_token", severity: "critical", confidence: 0.95, re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,}/g },
  { type: "slack_token", severity: "high", confidence: 0.95, re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { type: "api_key", severity: "high", confidence: 0.9, re: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { type: "bearer_token", severity: "high", confidence: 0.85, re: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/g },
  {
    type: "password_assignment", severity: "high", confidence: 0.8,
    re: /\b(?:password|passwd|pwd|pass)\s*[:=]\s*["']?[^\s"']{6,}["']?/gi,
    value: (m) => m.replace(/^\S+\s*[:=]\s*/, "").replace(/^["']|["']$/g, ""),
  },
  {
    type: "credit_card", severity: "high", confidence: 0.9,
    re: /\b(?:\d[ -]?){13,19}\b/g,
    value: (m) => m.replace(/[ -]/g, ""),
    verify: (digits) => /^\d{13,19}$/.test(digits) && luhnCheck(digits),
  },
  { type: "ssn", severity: "high", confidence: 0.85, re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { type: "email", severity: "medium", confidence: 0.7, re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { type: "phone", severity: "medium", confidence: 0.6, re: /(?<!\d)\+?\d[\d\s().-]{8,14}\d(?!\d)/g },
];

/**
 * Create a detector. Custom patterns can be added; suppressors remove
 * known false positives (by fingerprint or substring rule).
 */
export function createDetector({
  extraPatterns = [],
  suppressors = [], // [{ fingerprint } | { contains }] matched against the raw value
  minSeverity = "low",
} = {}) {
  const detectors = [...DEFAULT_DETECTORS, ...extraPatterns];

  function isSuppressed(raw) {
    const fp = fingerprint(raw);
    return suppressors.some((s) => (s.fingerprint && s.fingerprint === fp) || (s.contains && raw.includes(s.contains)));
  }

  /**
   * Scan text. Returns findings sorted by position:
   * [{ type, severity, confidence, start, end, fingerprint }]
   */
  function scan(text) {
    if (typeof text !== "string" || !text) return [];
    const findings = [];
    for (const d of detectors) {
      const re = new RegExp(d.re.source, d.re.flags.includes("g") ? d.re.flags : d.re.flags + "g");
      let m;
      while ((m = re.exec(text)) !== null) {
        const raw = d.value ? d.value(m[0]) : m[0];
        if (d.verify && !d.verify(raw, m[0])) continue;
        if (isSuppressed(raw)) continue;
        if (SEVERITY[d.severity] < SEVERITY[minSeverity]) continue;
        findings.push({
          type: d.type,
          severity: d.severity,
          confidence: d.confidence,
          start: m.index,
          end: m.index + m[0].length,
          fingerprint: fingerprint(raw),
        });
        if (m[0].length === 0) re.lastIndex += 1; // avoid zero-width loops
      }
    }
    return findings.sort((a, b) => a.start - b.start || b.end - a.end);
  }

  /** Highest severity present, or null when clean. */
  function maxSeverity(text) {
    const found = scan(text);
    if (!found.length) return null;
    return found.reduce((a, b) => (SEVERITY[a.severity] >= SEVERITY[b.severity] ? a : b)).severity;
  }

  return { scan, maxSeverity, detectors: detectors.map((d) => ({ type: d.type, severity: d.severity })) };
}
