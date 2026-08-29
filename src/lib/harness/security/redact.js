/**
 * Redaction Engine (Phase 14) — transform sensitive content into safe,
 * deterministic placeholders while preserving useful context.
 *
 * Modes:
 * - irreversible: one-way placeholders, nothing can recover the value.
 * - reversible: a workspace-scoped vault maps placeholder → value;
 *   rehydration is policy-controlled (never automatic).
 *
 * Placeholders are deterministic: the same value always maps to the same
 * placeholder within a vault, so derived fields cannot leak the secret
 * and equality checks still work. Audit metadata carries types and
 * fingerprints only — never values.
 */
import { fingerprint } from "./detect.js";

export class RedactionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function placeholderFor(type, raw) {
  return `[REDACTED:${type}:${fingerprint(raw)}]`;
}

/**
 * Redact text using detector findings. Returns
 * { text, findings, placeholders: { [placeholder]: fingerprint } }.
 */
export function redactText(text, { detector, vault = null } = {}) {
  if (typeof text !== "string" || !text) return { text, findings: [], placeholders: {} };
  const findings = detector.scan(text);
  if (!findings.length) return { text, findings: [], placeholders: {} };

  let out = "";
  let cursor = 0;
  const placeholders = {};
  for (const f of findings) {
    if (f.start < cursor) continue; // overlapping finding: skip inner
    out += text.slice(cursor, f.start);
    // Placeholder fingerprints the exact segment removed — deterministic,
    // and consistent with what the vault would restore.
    const rawSegment = text.slice(f.start, f.end);
    const ph = placeholderFor(f.type, rawSegment);
    placeholders[ph] = fingerprint(rawSegment);
    if (vault) vault.set(ph, rawSegment);
    out += ph;
    cursor = f.end;
  }
  out += text.slice(cursor);
  return { text: out, findings, placeholders };
}

/**
 * Structured redaction: deep-walk JSON-like data, redacting every string.
 * Keys are preserved (structure stays useful); numbers/booleans pass through.
 */
export function redactStructured(data, { detector, vault = null, keyFilter = null } = {}) {
  const allFindings = [];
  const placeholders = {};

  const walk = (value, keyHint) => {
    if (typeof value === "string") {
      if (keyFilter && !keyFilter(keyHint)) return value;
      const r = redactText(value, { detector, vault });
      if (r.findings.length) {
        allFindings.push(...r.findings.map((f) => ({ ...f, key: keyHint })));
        Object.assign(placeholders, r.placeholders);
      }
      return r.text;
    }
    if (Array.isArray(value)) return value.map((v, i) => walk(v, `${keyHint}[${i}]`));
    if (value && typeof value === "object") {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = walk(v, keyHint ? `${keyHint}.${k}` : k);
      return out;
    }
    return value;
  };

  const result = walk(data, "");
  return { data: result, findings: allFindings, placeholders };
}

/** Audit metadata — safe to log: no values, only types + fingerprints. */
export function redactionAuditMeta(findings) {
  const byType = {};
  for (const f of findings) {
    byType[f.type] = (byType[f.type] ?? 0) + 1;
  }
  return { count: findings.length, byType, fingerprints: findings.map((f) => f.fingerprint) };
}

/**
 * Vault for reversible redaction. Workspace-scoped; rehydration requires
 * an explicit policy decision (allowRehydrate callback) — fail closed.
 */
export function createRedactionVault({ allowRehydrate = () => false } = {}) {
  const map = new Map();
  return {
    set: (placeholder, value) => map.set(placeholder, value),
    has: (placeholder) => map.has(placeholder),
    size: () => map.size,
    /** Replace placeholders back with values — only when policy allows. */
    rehydrate(text, { purpose = "" } = {}) {
      const decision = allowRehydrate({ purpose, placeholders: [...map.keys()] });
      if (decision !== true) {
        throw new RedactionError("REHYDRATION_DENIED", "rehydration is not permitted by policy");
      }
      let out = String(text);
      for (const [ph, value] of map.entries()) out = out.split(ph).join(value);
      return out;
    },
  };
}
