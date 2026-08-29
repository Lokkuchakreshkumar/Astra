/**
 * Human-in-the-Loop approvals (Phase 26).
 *
 * An ApprovalRequest binds to ONE exact action payload via sha256 of its
 * canonical JSON. Approvals are single-use: `consume` re-validates state,
 * expiry, and payload hash at execution time — a tampered, expired,
 * replayed, or rejected approval can never authorize an action.
 */
import crypto from "node:crypto";
import { ulid } from "ulid";
import { approvalRequestSchema } from "../contracts/policy.js";

export class ApprovalError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const COLLECTION = "approvals";

/** Deterministic JSON: sorted keys at every depth. */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

export function payloadHashOf(action) {
  return crypto.createHash("sha256").update(canonicalJson(action)).digest("hex");
}

export function createApprovalService({
  store,
  clock = () => new Date(),
  defaultTtlMs = 15 * 60 * 1000,
  onEvent = () => {},
}) {
  const now = () => clock().toISOString();

  function effectiveState(approval) {
    if (approval.state !== "pending" && approval.state !== "approved") return approval.state;
    if (approval.state === "pending" && clock() >= new Date(approval.expiresAt)) return "expired";
    return approval.state;
  }

  async function create({ workspaceId, sessionId, taskId, actorId, action, risk, preview, ttlMs }) {
    const doc = approvalRequestSchema.parse({
      id: ulid(),
      v: 1,
      workspaceId,
      sessionId,
      taskId,
      actorId,
      action,
      payloadHash: payloadHashOf(action),
      risk,
      preview: String(preview ?? "").slice(0, 4000),
      state: "pending",
      createdAt: now(),
      expiresAt: new Date(clock().getTime() + (ttlMs ?? defaultTtlMs)).toISOString(),
      decidedBy: null,
      decidedAt: null,
      decisionReason: null,
    });
    await store.put(COLLECTION, workspaceId, doc);
    onEvent({ type: "approval.created", workspaceId, taskId, approvalId: doc.id, action: action.kind });
    return doc;
  }

  /** Idempotent per (taskId, payloadHash): returns the existing live one. */
  async function findLive({ workspaceId, taskId, payloadHash }) {
    const all = await store.list(COLLECTION, workspaceId, (a) => a.taskId === taskId && a.payloadHash === payloadHash);
    return all.find((a) => effectiveState(a) === "pending") ?? null;
  }

  /** Approved-but-unconsumed approval for this exact payload, if any. */
  async function findApproved({ workspaceId, taskId, payloadHash }) {
    const all = await store.list(COLLECTION, workspaceId, (a) => a.taskId === taskId && a.payloadHash === payloadHash);
    return all.find((a) => effectiveState(a) === "approved") ?? null;
  }

  async function get({ workspaceId, approvalId }) {
    const doc = await store.get(COLLECTION, workspaceId, approvalId);
    return doc ? { ...doc, state: effectiveState(doc) } : null;
  }

  async function listPending({ workspaceId }) {
    const all = await store.list(COLLECTION, workspaceId);
    return all.filter((a) => effectiveState(a) === "pending");
  }

  async function decide({ workspaceId, approvalId, decidedBy, approve, reason = "" }) {
    let result = null;
    await store.update(COLLECTION, workspaceId, approvalId, (doc) => {
      if (!doc) throw new ApprovalError("APPROVAL_NOT_FOUND", "approval not found");
      const state = effectiveState(doc);
      if (state === "expired") {
        result = { ...doc, state: "expired" };
        return result;
      }
      if (state !== "pending") {
        throw new ApprovalError("APPROVAL_ALREADY_DECIDED", `approval already ${state}`);
      }
      result = {
        ...doc,
        state: approve ? "approved" : "rejected",
        decidedBy,
        decidedAt: now(),
        decisionReason: String(reason).slice(0, 500),
      };
      return result;
    });
    onEvent({
      type: approve ? "approval.approved" : "approval.rejected",
      workspaceId, approvalId, decidedBy,
    });
    return result;
  }

  /**
   * Consume an approved approval for the EXACT action it authorized.
   * Fail closed on: not found, not approved, expired, already consumed,
   * payload hash mismatch (action mutated after approval).
   */
  async function consume({ workspaceId, approvalId, action }) {
    let result = null;
    await store.update(COLLECTION, workspaceId, approvalId, (doc) => {
      if (!doc) throw new ApprovalError("APPROVAL_NOT_FOUND", "approval not found");
      const state = effectiveState(doc);
      if (state === "expired") throw new ApprovalError("APPROVAL_EXPIRED", "approval expired");
      if (state === "consumed") throw new ApprovalError("APPROVAL_CONSUMED", "approval already used");
      if (state === "rejected") throw new ApprovalError("APPROVAL_REJECTED", "approval was rejected");
      if (state !== "approved") throw new ApprovalError("APPROVAL_NOT_APPROVED", `approval is ${state}`);
      if (doc.payloadHash !== payloadHashOf(action)) {
        throw new ApprovalError(
          "APPROVAL_PAYLOAD_MISMATCH",
          "action payload differs from the approved payload"
        );
      }
      result = { ...doc, state: "consumed" };
      return result;
    });
    onEvent({ type: "approval.consumed", workspaceId, approvalId });
    return result;
  }

  return { create, findLive, findApproved, get, listPending, decide, consume, effectiveState };
}
