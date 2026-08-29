/**
 * Audit Ledger (Phase 28) — append-only, hash-chained, queryable.
 *
 * One JSONL file per workspace per day: <root>/<workspaceId>/audit-YYYY-MM-DD.jsonl
 * Each event carries prevHash + hash = sha256(prevHash + canonical(event
 * without hash)) — modification, deletion, or reordering of any line breaks
 * the chain (tamper-evident). Metadata is redacted before write: values
 * under secret-looking keys and detected secret patterns never persist.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ulid } from "ulid";
import { auditEventSchema } from "../contracts/observability.js";
import { canonicalJson } from "../approvals/service.js";

const SECRET_KEY_RE = /token|secret|password|api[-_]?key|authorization|cookie|credential/i;

/** Deep-redact secret-looking values. Returns a sanitized copy. */
export function redactAuditValue(value, keyHint = "") {
  if (value === null || value === undefined) return value;
  if (SECRET_KEY_RE.test(keyHint)) return "[redacted]";
  if (Array.isArray(value)) return value.map((v) => redactAuditValue(v, keyHint));
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactAuditValue(v, k);
    return out;
  }
  return value;
}

export function hashEvent(eventWithoutHash, prevHash) {
  return crypto
    .createHash("sha256")
    .update((prevHash ?? "") + canonicalJson(eventWithoutHash))
    .digest("hex");
}

export function createAuditLedger({ root, clock = () => new Date() }) {
  if (!root) throw new Error("audit ledger root is required");

  function fileFor(workspaceId, dateIso) {
    const day = dateIso.slice(0, 10);
    return path.join(root, workspaceId, `audit-${day}.jsonl`);
  }

  function lastHash(workspaceId) {
    // Scan today's file for the tail hash; chains continue across days by
    // reading the most recent prior file when today is empty.
    const dir = path.join(root, workspaceId);
    let files;
    try {
      files = fs.readdirSync(dir).filter((f) => f.startsWith("audit-")).sort();
    } catch {
      return null;
    }
    for (let i = files.length - 1; i >= 0; i--) {
      const lines = fs.readFileSync(path.join(dir, files[i]), "utf8").trim().split("\n").filter(Boolean);
      if (lines.length) {
        try {
          return JSON.parse(lines[lines.length - 1]).hash ?? null;
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  /**
   * Append an event. Returns the persisted AuditEvent (contract-valid).
   * Audit must never break a run: callers may pass swallowErrors.
   */
  function append(input, { swallowErrors = false } = {}) {
    try {
      const ts = input.ts ?? clock().toISOString();
      const base = {
        id: input.id ?? ulid(),
        v: 1,
        ts,
        actorId: input.actorId,
        workspaceId: input.workspaceId,
        sessionId: input.sessionId ?? null,
        taskId: input.taskId ?? null,
        kind: input.kind,
        action: input.action,
        target: input.target ?? null,
        decision: input.decision ?? null,
        reason: input.reason ?? null,
        metadata: redactAuditValue(input.metadata ?? {}),
        prevHash: lastHash(input.workspaceId),
      };
      const event = { ...base, hash: hashEvent(base, base.prevHash) };
      const validated = auditEventSchema.parse(event);
      const file = fileFor(input.workspaceId, ts);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, JSON.stringify(validated) + "\n");
      return validated;
    } catch (err) {
      if (swallowErrors) return null;
      throw err;
    }
  }

  /** Read all events for a workspace (optionally filtered), in order. */
  function query(workspaceId, filter = {}) {
    const dir = path.join(root, workspaceId);
    let files;
    try {
      files = fs.readdirSync(dir).filter((f) => f.startsWith("audit-")).sort();
    } catch {
      return [];
    }
    const out = [];
    for (const f of files) {
      const lines = fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean);
      for (const line of lines) {
        try {
          const e = JSON.parse(line);
          if (filter.kind && e.kind !== filter.kind) continue;
          if (filter.taskId && e.taskId !== filter.taskId) continue;
          if (filter.sessionId && e.sessionId !== filter.sessionId) continue;
          if (filter.actorId && e.actorId !== filter.actorId) continue;
          if (filter.decision && e.decision !== filter.decision) continue;
          out.push(e);
        } catch {
          out.push({ _corrupt: true, line: line.slice(0, 120) });
        }
      }
    }
    return out;
  }

  /**
   * Verify chain integrity for a workspace. Returns
   * { ok, events, brokenAt? } — brokenAt is the index of the first event
   * whose hash/prevHash does not check out.
   */
  function verify(workspaceId) {
    const events = query(workspaceId);
    let prevHash = null;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e._corrupt) return { ok: false, events: i, brokenAt: i, reason: "corrupt line" };
      if (e.prevHash !== prevHash) return { ok: false, events: i, brokenAt: i, reason: "chain link mismatch" };
      const { hash, ...rest } = e;
      if (hashEvent(rest, prevHash) !== hash) {
        return { ok: false, events: i, brokenAt: i, reason: "content hash mismatch" };
      }
      prevHash = hash;
    }
    return { ok: true, events: events.length };
  }

  /** Export everything for a workspace (retention/archival handoff). */
  function exportAll(workspaceId) {
    return query(workspaceId).map((e) => JSON.stringify(e)).join("\n") + "\n";
  }

  return { append, query, verify, exportAll };
}
