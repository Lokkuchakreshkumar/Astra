import fs from "node:fs";
import path from "node:path";

const AUDIT_DIR = path.join(process.cwd(), "harness", "audit");

const cut = (value, limit = 2000) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text && text.length > limit ? text.slice(0, limit) + "…" : value;
};

/**
 * Append-only audit ledger (JSONL per day). Records task, tool calls,
 * policy decisions, approvals and status — never chain-of-thought.
 * Auditing must never break a run, so every failure is swallowed.
 */
export function writeAudit(runId, entry) {
  try {
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    const safe = { ...entry };
    if (safe.args !== undefined) safe.args = cut(safe.args);
    if (safe.content !== undefined) safe.content = cut(safe.content);
    if (safe.preview !== undefined) safe.preview = cut(safe.preview, 1200);
    const line =
      JSON.stringify({ runId, ts: new Date().toISOString(), ...safe }) + "\n";
    fs.appendFileSync(path.join(AUDIT_DIR, `${new Date().toISOString().slice(0, 10)}.jsonl`), line);
  } catch {
    // audit is observability, not a gate
  }
}
