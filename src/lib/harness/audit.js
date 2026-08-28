import fs from "node:fs";
import path from "node:path";
import { createAuditBlock, verifyAuditChain, GENESIS_PREV_HASH } from "./audit/chain.js";

const AUDIT_DIR = path.join(process.cwd(), "harness", "audit");

const cut = (value, limit = 2000) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text && text.length > limit ? text.slice(0, limit) + "…" : value;
};

// In-memory tracker for the latest block hash per day file to avoid reading the full file each time
const lastBlockMap = new Map(); // dateStr -> { hash, index }

/**
 * Append-only SHA-256 hash-chained audit ledger.
 * Records task events, firewall redaction telemetry, tool executions, and policy decisions.
 * Produces a tamper-evident cryptographic chain.
 */
export function writeAudit(runId, entry) {
  try {
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    const safe = { ...entry };
    if (safe.args !== undefined) safe.args = cut(safe.args);
    if (safe.content !== undefined) safe.content = cut(safe.content);
    if (safe.preview !== undefined) safe.preview = cut(safe.preview, 1200);
    if (safe.task !== undefined) safe.task = cut(safe.task, 1000);

    const dateStr = new Date().toISOString().slice(0, 10);
    const filePath = path.join(AUDIT_DIR, `${dateStr}.jsonl`);

    let prevHash = GENESIS_PREV_HASH;
    let nextIndex = 0;

    if (lastBlockMap.has(dateStr)) {
      const state = lastBlockMap.get(dateStr);
      prevHash = state.hash;
      nextIndex = state.index + 1;
    } else if (fs.existsSync(filePath)) {
      try {
        const lines = fs.readFileSync(filePath, "utf8").trim().split("\n").filter(Boolean);
        if (lines.length > 0) {
          const lastBlock = JSON.parse(lines[lines.length - 1]);
          prevHash = lastBlock.hash || GENESIS_PREV_HASH;
          nextIndex = (lastBlock.index ?? lines.length - 1) + 1;
        }
      } catch {}
    }

    const block = createAuditBlock(prevHash, safe, runId, nextIndex);
    lastBlockMap.set(dateStr, { hash: block.hash, index: nextIndex });

    fs.appendFileSync(filePath, JSON.stringify(block) + "\n");
  } catch {
    // audit is observability, not a gate
  }
}

/**
 * Verifies the cryptographic integrity of a day's audit ledger.
 *
 * @param {string} [dateStr] - YYYY-MM-DD (defaults to today)
 * @returns {object} Verification report
 */
export function verifyLedger(dateStr) {
  const targetDate = dateStr || new Date().toISOString().slice(0, 10);
  const filePath = path.join(AUDIT_DIR, `${targetDate}.jsonl`);

  if (!fs.existsSync(filePath)) {
    return {
      date: targetDate,
      exists: false,
      valid: true,
      totalBlocks: 0,
      merkleRoot: GENESIS_PREV_HASH,
    };
  }

  try {
    const lines = fs.readFileSync(filePath, "utf8").trim().split("\n").filter(Boolean);
    const blocks = lines.map((l) => JSON.parse(l));
    const result = verifyAuditChain(blocks);
    return {
      date: targetDate,
      exists: true,
      ...result,
    };
  } catch (err) {
    return {
      date: targetDate,
      exists: true,
      valid: false,
      error: `Failed to parse audit log: ${err.message}`,
      totalBlocks: 0,
      merkleRoot: null,
    };
  }
}

export * from "./audit/chain.js";
