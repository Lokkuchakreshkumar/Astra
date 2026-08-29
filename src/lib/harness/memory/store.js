/**
 * Agent Memory (Phase 31) — explicit, scoped, inspectable memory.
 * Every entry has provenance; writes are policy-checkable; deletion is
 * destructive (no retrievable residue); scopes never cross authorization
 * boundaries (session/workspace/user are checked on every access).
 */
import { ulid } from "ulid";
import { memoryEntrySchema } from "../contracts/observability.js";

export class MemoryError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const COLLECTION = "memory_entries";

export function createMemoryService({ store, clock = () => new Date(), onEvent = () => {} }) {
  const now = () => clock().toISOString();

  function assertScopeAccess({ entry, scope, scopeId }) {
    if (entry.scope !== scope || entry.scopeId !== scopeId) {
      throw new MemoryError("MEMORY_SCOPE_FORBIDDEN", `entry is ${entry.scope}:${entry.scopeId}, not ${scope}:${scopeId}`);
    }
  }

  function isExpired(entry) {
    return entry.expiresAt && clock() >= new Date(entry.expiresAt);
  }

  async function write({ workspaceId, scope, scopeId, kind, content, provenance, sensitivity = "normal", ttlMs = null }) {
    // Sensitive content must never land in scopes that feed remote models
    // unknowingly — sensitivity is explicit, never inferred away.
    const doc = memoryEntrySchema.parse({
      id: ulid(),
      v: 1,
      workspaceId,
      scope,
      scopeId,
      kind,
      content,
      provenance,
      sensitivity,
      createdAt: now(),
      updatedAt: now(),
      expiresAt: ttlMs ? new Date(clock().getTime() + ttlMs).toISOString() : null,
      version: 1,
    });
    await store.put(COLLECTION, workspaceId, doc);
    onEvent({ type: "memory.write", workspaceId, scope, scopeId, kind, sensitivity });
    return doc;
  }

  async function read({ workspaceId, scope, scopeId, id }) {
    const doc = await store.get(COLLECTION, workspaceId, id);
    if (!doc) return null;
    assertScopeAccess({ entry: doc, scope, scopeId });
    if (isExpired(doc)) return null;
    return doc;
  }

  /** List entries for a scope (expired ones are filtered out). */
  async function list({ workspaceId, scope, scopeId, kind = null, includeSensitive = true }) {
    const all = await store.list(COLLECTION, workspaceId, (e) => e.scope === scope && e.scopeId === scopeId);
    return all.filter((e) => !isExpired(e) && (!kind || e.kind === kind) && (includeSensitive || e.sensitivity !== "sensitive"));
  }

  async function update({ workspaceId, scope, scopeId, id, content, sensitivity }) {
    let updated = null;
    await store.update(COLLECTION, workspaceId, id, (doc) => {
      if (!doc) throw new MemoryError("MEMORY_NOT_FOUND", "entry not found");
      assertScopeAccess({ entry: doc, scope, scopeId });
      updated = memoryEntrySchema.parse({
        ...doc,
        content: content ?? doc.content,
        sensitivity: sensitivity ?? doc.sensitivity,
        updatedAt: now(),
        version: doc.version + 1,
      });
      return updated;
    });
    onEvent({ type: "memory.update", workspaceId, scope, scopeId, id });
    return updated;
  }

  /** Destructive delete — after this, no query can retrieve the entry. */
  async function remove({ workspaceId, scope, scopeId, id }) {
    const doc = await store.get(COLLECTION, workspaceId, id);
    if (!doc) return false;
    assertScopeAccess({ entry: doc, scope, scopeId });
    await store.delete(COLLECTION, workspaceId, id);
    onEvent({ type: "memory.delete", workspaceId, scope, scopeId, id });
    return true;
  }

  /** User/workspace inspection: everything a user can see, grouped. */
  async function inspect({ workspaceId, userId }) {
    const all = await store.list(COLLECTION, workspaceId);
    const visible = all.filter((e) => e.scope !== "user" || e.scopeId === userId);
    return {
      workspace: visible.filter((e) => e.scope === "workspace" && !isExpired(e)),
      user: visible.filter((e) => e.scope === "user" && !isExpired(e)),
      sessions: visible.filter((e) => e.scope === "session" && !isExpired(e)),
    };
  }

  /** Delete everything in a scope (user right-to-be-forgotten path). */
  async function purgeScope({ workspaceId, scope, scopeId }) {
    const all = await store.list(COLLECTION, workspaceId, (e) => e.scope === scope && e.scopeId === scopeId);
    for (const e of all) await store.delete(COLLECTION, workspaceId, e.id);
    onEvent({ type: "memory.purge", workspaceId, scope, scopeId, count: all.length });
    return all.length;
  }

  return { write, read, list, update, remove, inspect, purgeScope };
}
