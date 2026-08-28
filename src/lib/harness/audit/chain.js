/**
 * SHA-256 Cryptographic Audit Hash-Chain Engine
 * Implements Tenet #5 (Cryptographic auditability) from GOAL.md.
 *
 * Each audit log entry is chained to the previous block's SHA-256 digest:
 *   hash[n] = SHA256(prevHash + index + timestamp + runId + payload)
 *
 * This provides mathematical proof of integrity: modifying, deleting,
 * or inserting a single record breaks the entire hash chain.
 */

import crypto from "node:crypto";

export const GENESIS_PREV_HASH = "0000000000000000000000000000000000000000000000000000000000000000";

/**
 * Calculates SHA-256 digest for an audit block.
 */
export function calculateBlockHash({ index, prevHash, ts, runId, payload }) {
  const content = `${prevHash}|${index}|${ts}|${runId}|${JSON.stringify(payload)}`;
  return crypto.createHash("sha256").update(content).digest("hex");
}

/**
 * Creates a new verifiable audit block chained to prevHash.
 */
export function createAuditBlock(prevHash, payload, runId, index = 0) {
  const ts = new Date().toISOString();
  const safePayload = { ...payload };
  const hash = calculateBlockHash({ index, prevHash, ts, runId, payload: safePayload });

  return {
    index,
    runId,
    ts,
    prevHash: prevHash || GENESIS_PREV_HASH,
    payload: safePayload,
    hash,
  };
}

/**
 * Computes a Merkle Root digest over an array of block hashes.
 */
export function computeMerkleRoot(hashes) {
  if (!hashes || hashes.length === 0) return GENESIS_PREV_HASH;
  let currentLevel = [...hashes];

  while (currentLevel.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const left = currentLevel[i];
      const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : left;
      const combined = crypto.createHash("sha256").update(left + right).digest("hex");
      nextLevel.push(combined);
    }
    currentLevel = nextLevel;
  }

  return currentLevel[0];
}

/**
 * Validates the cryptographic integrity of an audit chain.
 *
 * @param {Array<object>} entries - List of chained audit block objects
 * @returns {object} { valid: boolean, totalBlocks: number, brokenAt: number | null, error: string | null, merkleRoot: string }
 */
export function verifyAuditChain(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      valid: true,
      totalBlocks: 0,
      brokenAt: null,
      error: null,
      merkleRoot: GENESIS_PREV_HASH,
    };
  }

  const blockHashes = [];

  for (let i = 0; i < entries.length; i++) {
    const block = entries[i];
    blockHashes.push(block.hash);

    // 1. Verify genesis block or previous hash linkage
    if (i === 0) {
      if (block.prevHash !== GENESIS_PREV_HASH && typeof block.prevHash !== "string") {
        return {
          valid: false,
          totalBlocks: entries.length,
          brokenAt: 0,
          error: "Invalid genesis block prevHash structure",
          merkleRoot: null,
        };
      }
    } else {
      const prevBlock = entries[i - 1];
      if (block.prevHash !== prevBlock.hash) {
        return {
          valid: false,
          totalBlocks: entries.length,
          brokenAt: i,
          error: `Hash chain broken at block index ${i}: prevHash '${block.prevHash}' does not match prior block hash '${prevBlock.hash}'`,
          merkleRoot: null,
        };
      }
    }

    // 2. Recompute and verify the current block's hash
    const recomputedHash = calculateBlockHash({
      index: block.index,
      prevHash: block.prevHash,
      ts: block.ts,
      runId: block.runId,
      payload: block.payload,
    });

    if (recomputedHash !== block.hash) {
      return {
        valid: false,
        totalBlocks: entries.length,
        brokenAt: i,
        error: `Tampering detected at block index ${i}: stored hash '${block.hash}' does not match calculated digest '${recomputedHash}'`,
        merkleRoot: null,
      };
    }
  }

  const merkleRoot = computeMerkleRoot(blockHashes);

  return {
    valid: true,
    totalBlocks: entries.length,
    brokenAt: null,
    error: null,
    merkleRoot,
  };
}
