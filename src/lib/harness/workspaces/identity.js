/**
 * Workspace Isolation (Phase 32) — tenant identity model + authorization
 * middleware. Every resource boundary checks membership/role/state;
 * purge deletes all scoped data; storage roots are confined under the
 * harness data root.
 */
import fs from "node:fs";
import path from "node:path";
import { ulid } from "ulid";
import { workspaceIdentitySchema } from "../contracts/observability.js";

export class WorkspaceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const COLLECTION = "workspaces";
/** System-scope key for the workspace registry itself (valid ULID). */
const SYSTEM_SCOPE = "01ARZ3NDEKTSV4RRFFQ69G5FAV";

export function createWorkspaceService({ store, dataRoot, clock = () => new Date(), onEvent = () => {} }) {
  if (!dataRoot) throw new WorkspaceError("WORKSPACE_CONFIG", "dataRoot is required");
  const realDataRoot = path.resolve(dataRoot);
  const now = () => clock().toISOString();

  /** Storage root must stay inside the harness data root. */
  function confinedStorageRoot(workspaceId) {
    const root = path.join(realDataRoot, "workspaces", workspaceId);
    const resolved = path.resolve(root);
    if (!resolved.startsWith(realDataRoot + path.sep)) {
      throw new WorkspaceError("WORKSPACE_ROOT_ESCAPE", "storage root escapes data root");
    }
    return resolved;
  }

  async function create({ slug, displayName, actors, tenantId = null }) {
    const workspaceId = ulid();
    const storageRoot = confinedStorageRoot(workspaceId);
    const doc = workspaceIdentitySchema.parse({
      workspaceId,
      v: 1,
      slug,
      displayName,
      tenantId,
      actors,
      storageRoot,
      createdAt: now(),
      state: "active",
    });
    // Registry lives in a system collection outside tenant data; the
    // contract is keyed by workspaceId while the store requires `id`.
    await store.put(COLLECTION, SYSTEM_SCOPE, { id: doc.workspaceId, ...doc });
    fs.mkdirSync(storageRoot, { recursive: true });
    onEvent({ type: "workspace.create", workspaceId, slug });
    return doc;
  }

  async function get(workspaceId) {
    const doc = await store.get(COLLECTION, SYSTEM_SCOPE, workspaceId);
    if (!doc) return null;
    const { id: _storageId, ...identity } = doc;
    return identity;
  }

  async function require(workspaceId) {
    const doc = await get(workspaceId);
    if (!doc) throw new WorkspaceError("WORKSPACE_UNKNOWN", `unknown workspace ${workspaceId}`);
    return doc;
  }

  async function setState(workspaceId, state) {
    const updated = await store.update(COLLECTION, SYSTEM_SCOPE, workspaceId, (doc) => {
      if (!doc) throw new WorkspaceError("WORKSPACE_UNKNOWN", `unknown workspace ${workspaceId}`);
      return { ...doc, state };
    });
    onEvent({ type: "workspace.state", workspaceId, state });
    const { id: _storageId, ...identity } = updated;
    return identity;
  }

  /** Purge: delete all workspace-scoped data everywhere, then tombstone. */
  async function purge(workspaceId) {
    const doc = await require(workspaceId);
    // 1. All store collections for this workspace.
    store.purgeWorkspace(workspaceId);
    // 2. Workspace storage root (files, artifacts).
    fs.rmSync(doc.storageRoot, { recursive: true, force: true });
    // 3. Tombstone the identity.
    await setState(workspaceId, "purged");
    onEvent({ type: "workspace.purge", workspaceId });
    return true;
  }

  /**
   * Authorization middleware — call at EVERY resource boundary.
   * Returns the identity + actor roles. Fail closed on everything.
   */
  async function authorize({ workspaceId, actorId, requiredRole = null }) {
    let doc;
    try {
      doc = await require(workspaceId);
    } catch (err) {
      if (err instanceof WorkspaceError) throw err;
      throw new WorkspaceError("WORKSPACE_AUTHZ_FAILED", "authorization failed (fail closed)");
    }
    if (doc.state === "purged") throw new WorkspaceError("WORKSPACE_PURGED", "workspace was purged");
    if (doc.state === "suspended") throw new WorkspaceError("WORKSPACE_SUSPENDED", "workspace is suspended");
    const actor = doc.actors.find((a) => a.id === actorId);
    if (!actor) throw new WorkspaceError("WORKSPACE_FORBIDDEN", "actor is not a workspace member");
    if (requiredRole && !actor.roles.includes(requiredRole) && !actor.roles.includes("admin")) {
      throw new WorkspaceError("WORKSPACE_ROLE_DENIED", `role ${requiredRole} required`);
    }
    return { identity: doc, roles: actor.roles };
  }

  return { create, get, require, setState, purge, authorize, confinedStorageRoot };
}
