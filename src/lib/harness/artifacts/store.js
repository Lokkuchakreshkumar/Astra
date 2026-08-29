/**
 * Artifact System (Phase 23) — content-addressed, versioned, trace-linked
 * storage. Blobs live at <root>/<workspaceId>/<sha256>; metadata in the
 * store. Dedup by content hash; version chains by name; temporary
 * artifacts expire and are swept; cross-workspace access is impossible
 * by construction (storage + store scoping).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ulid } from "ulid";
import { artifactSchema } from "../contracts/artifacts.js";

export class ArtifactError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const COLLECTION = "artifacts";

export function createArtifactStore({ store, root, clock = () => new Date(), onEvent = () => {} }) {
  if (!root) throw new ArtifactError("ARTIFACT_CONFIG", "artifact root is required");
  const realRoot = fs.realpathSync(fs.mkdirSync(path.resolve(root), { recursive: true }) ?? path.resolve(root));
  const now = () => clock().toISOString();

  function blobPath(workspaceId, sha256) {
    // workspaceId is ULID-validated by the store on metadata writes; the
    // path stays confined under the artifact root.
    const p = path.join(realRoot, workspaceId, sha256);
    if (!p.startsWith(realRoot + path.sep)) throw new ArtifactError("ARTIFACT_PATH_ESCAPE", "blob path escapes root");
    return p;
  }

  /**
   * Store content as an artifact. Same content hash → same blob (dedup);
   * same name → new version with supersedes chain.
   */
  async function put({ workspaceId, content, name, mime = "application/octet-stream", taskId, stepRef = null, tool = null, model = null, sources = [], retention = "default", ttlMs = null }) {
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), "utf8");
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

    const file = blobPath(workspaceId, sha256);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) {
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, file);
    }

    // Version chain for this name.
    const siblings = await store.list(COLLECTION, workspaceId, (a) => a.name === name);
    const version = siblings.length ? Math.max(...siblings.map((a) => a.version)) + 1 : 1;
    const supersedes = siblings.length ? siblings.find((a) => a.version === version - 1)?.id ?? null : null;

    const doc = artifactSchema.parse({
      id: ulid(),
      v: 1,
      workspaceId,
      sha256,
      name,
      mime,
      sizeBytes: buf.length,
      version,
      supersedes,
      taskId,
      provenance: { taskId, stepRef, tool, model, sources },
      retention,
      createdAt: now(),
      expiresAt: retention === "temporary" ? new Date(clock().getTime() + (ttlMs ?? 3600_000)).toISOString() : null,
    });
    await store.put(COLLECTION, workspaceId, doc);
    onEvent({ type: "artifact.put", workspaceId, artifactId: doc.id, name, version, sha256 });
    return doc;
  }

  async function get({ workspaceId, artifactId }) {
    const doc = await store.get(COLLECTION, workspaceId, artifactId);
    if (!doc) throw new ArtifactError("ARTIFACT_NOT_FOUND", `artifact ${artifactId} not found`);
    if (doc.expiresAt && clock() >= new Date(doc.expiresAt)) {
      throw new ArtifactError("ARTIFACT_EXPIRED", `artifact ${artifactId} expired`);
    }
    return doc;
  }

  /** Read the blob; verifies the content hash matches metadata. */
  async function read({ workspaceId, artifactId }) {
    const doc = await get({ workspaceId, artifactId });
    const file = blobPath(workspaceId, doc.sha256);
    if (!fs.existsSync(file)) throw new ArtifactError("ARTIFACT_BLOB_MISSING", "blob missing for artifact");
    const buf = fs.readFileSync(file);
    const actual = crypto.createHash("sha256").update(buf).digest("hex");
    if (actual !== doc.sha256) throw new ArtifactError("ARTIFACT_HASH_MISMATCH", "blob content does not match metadata");
    return { doc, content: buf };
  }

  /** Version history for a name, newest first. */
  async function history({ workspaceId, name }) {
    const all = await store.list(COLLECTION, workspaceId, (a) => a.name === name);
    return all.sort((a, b) => b.version - a.version);
  }

  async function list({ workspaceId, taskId = null }) {
    const all = await store.list(COLLECTION, workspaceId, (a) => !taskId || a.taskId === taskId);
    return all.filter((a) => !a.expiresAt || new Date(a.expiresAt) > clock());
  }

  /** Delete metadata; blob removed when no other artifact references it. */
  async function remove({ workspaceId, artifactId }) {
    const doc = await store.get(COLLECTION, workspaceId, artifactId);
    if (!doc) throw new ArtifactError("ARTIFACT_NOT_FOUND", `artifact ${artifactId} not found`);
    await store.delete(COLLECTION, workspaceId, artifactId);
    const refs = await store.list(COLLECTION, workspaceId, (a) => a.sha256 === doc.sha256);
    if (!refs.length) fs.rmSync(blobPath(workspaceId, doc.sha256), { force: true });
    onEvent({ type: "artifact.delete", workspaceId, artifactId, name: doc.name });
    return true;
  }

  /** Sweep expired temporary artifacts (secure temporary storage). */
  async function sweepExpired({ workspaceId }) {
    const all = await store.list(COLLECTION, workspaceId);
    let swept = 0;
    for (const a of all) {
      if (a.expiresAt && clock() >= new Date(a.expiresAt)) {
        await remove({ workspaceId, artifactId: a.id });
        swept += 1;
      }
    }
    return swept;
  }

  return { put, get, read, history, list, remove, sweepExpired, blobPath };
}
