/**
 * Agent Permissions (Phase 25) — least-privilege scoped grants.
 * Grants bind a permission scope to a session or a task; they expire and
 * are revocable. Checks fail closed: store errors mean "not granted".
 */
import { ulid } from "ulid";
import { z } from "zod";
import { vField, isoTimestamp, workspaceScope, permissionScope } from "../contracts/common.js";

const grantSchema = z.strictObject({
  id: z.string().min(1).max(40),
  v: vField,
  ...workspaceScope,
  actorId: z.string().min(1).max(120),
  scope: permissionScope,
  /** What the grant is bound to: a session, one task, or the workspace. */
  subject: z.strictObject({
    kind: z.enum(["session", "task", "workspace"]),
    id: z.string().min(1).max(40),
  }),
  grantedBy: z.string().min(1).max(120),
  createdAt: isoTimestamp,
  expiresAt: isoTimestamp.nullable().default(null),
  revokedAt: isoTimestamp.nullable().default(null),
  state: z.enum(["active", "expired", "revoked"]),
  reason: z.string().max(300).default(""),
});

export const COLLECTION = "permission_grants";

export function createPermissionService({ store, clock = () => new Date(), onEvent = () => {} }) {
  const now = () => clock().toISOString();

  function effectiveState(grant) {
    if (grant.state === "revoked") return "revoked";
    if (grant.expiresAt && clock() >= new Date(grant.expiresAt)) return "expired";
    return "active";
  }

  async function grant({ workspaceId, actorId, scope, subject, grantedBy, ttlMs = null, reason = "" }) {
    const doc = grantSchema.parse({
      id: ulid(),
      v: 1,
      workspaceId,
      actorId,
      scope,
      subject,
      grantedBy,
      createdAt: now(),
      expiresAt: ttlMs ? new Date(clock().getTime() + ttlMs).toISOString() : null,
      revokedAt: null,
      state: "active",
      reason,
    });
    await store.put(COLLECTION, workspaceId, doc);
    onEvent({ type: "permission.grant", workspaceId, actorId, scope, subject, grantedBy });
    return doc;
  }

  async function revoke({ workspaceId, grantId, revokedBy }) {
    const updated = await store.update(COLLECTION, workspaceId, grantId, (doc) => {
      if (!doc) return null;
      return { ...doc, state: "revoked", revokedAt: now() };
    });
    if (updated) onEvent({ type: "permission.revoke", workspaceId, grantId, revokedBy });
    return updated;
  }

  /** Does actor hold `scope` for (sessionId?, taskId?) right now? */
  async function isGranted({ workspaceId, actorId, scope, sessionId = null, taskId = null }) {
    let grants;
    try {
      grants = await store.list(COLLECTION, workspaceId, (g) => g.actorId === actorId && g.scope === scope);
    } catch {
      return { granted: false, reason: "permission store unavailable (fail closed)" };
    }
    for (const g of grants) {
      if (effectiveState(g) !== "active") continue;
      if (g.subject.kind === "workspace") return { granted: true, grant: g };
      if (g.subject.kind === "session" && sessionId && g.subject.id === sessionId) {
        return { granted: true, grant: g };
      }
      if (g.subject.kind === "task" && taskId && g.subject.id === taskId) {
        return { granted: true, grant: g };
      }
    }
    return { granted: false, reason: `no active grant for scope ${scope}` };
  }

  async function listFor({ workspaceId, actorId }) {
    const all = await store.list(COLLECTION, workspaceId, (g) => !actorId || g.actorId === actorId);
    return all.map((g) => ({ ...g, state: effectiveState(g) }));
  }

  /** Mark elapsed grants expired (lazy states are already honored on read). */
  async function sweepExpired({ workspaceId }) {
    const all = await store.list(COLLECTION, workspaceId);
    let swept = 0;
    for (const g of all) {
      if (g.state === "active" && effectiveState(g) === "expired") {
        await store.put(COLLECTION, workspaceId, { ...g, state: "expired" });
        swept += 1;
      }
    }
    return swept;
  }

  return { grant, revoke, isGranted, listFor, sweepExpired };
}

export { grantSchema as permissionGrantSchema };
