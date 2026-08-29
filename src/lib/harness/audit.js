import fs from "node:fs";
import path from "node:path";
import { getGlobalBroadcaster } from "./events/broadcaster.js";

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
    const ts = new Date().toISOString();
    const line =
      JSON.stringify({ runId, ts, ...safe }) + "\n";
    fs.appendFileSync(path.join(AUDIT_DIR, `${ts.slice(0, 10)}.jsonl`), line);

    // Broadcast audit event to Workbench
    const broadcaster = getGlobalBroadcaster();
    broadcaster.emit({
      type: safe.kind ? `audit.${safe.kind}` : "audit.entry",
      category: safe.kind === "policy" ? "policy" : safe.kind === "tool" ? "tool" : "audit",
      severity: safe.allow === false || safe.kind === "error" ? "error" : "info",
      taskId: runId,
      actorId: "operator",
      ...safe,
      message:
        safe.message ??
        safe.preview ??
        (safe.tool
          ? `Tool ${safe.tool}: ${safe.allow !== undefined ? (safe.allow ? "allowed" : "denied") : "invoked"}`
          : `Audit ${safe.kind ?? "entry"}`),
    });
  } catch {
    // audit is observability, not a gate
  }
}
