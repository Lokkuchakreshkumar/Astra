/**
 * Local-first JSON document store. One file per (workspace, collection),
 * atomic writes (tmp + rename), per-file write queue to serialize updates.
 *
 * Data layout: <root>/<workspaceId>/<collection>.json
 * Every document must carry the workspaceId it is stored under — the store
 * enforces it, so cross-workspace writes fail loudly instead of leaking.
 */
import fs from "node:fs";
import path from "node:path";
import { ulidSchema } from "../contracts/common.js";

export class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function assertWorkspaceId(workspaceId) {
  if (!ulidSchema.safeParse(workspaceId).success) {
    throw new StoreError("STORE_WORKSPACE_INVALID", "Invalid workspace id.");
  }
}

function assertCollection(collection) {
  if (!/^[a-z][a-z0-9_-]{1,60}$/.test(collection)) {
    throw new StoreError("STORE_COLLECTION_INVALID", "Invalid collection name.");
  }
}

export function createJsonStore({ root, systemCollections = [] }) {
  if (!root) throw new StoreError("STORE_ROOT_REQUIRED", "Store root is required.");
  // Per-file promise chains serialize read-modify-write cycles in-process.
  const queues = new Map();
  // System-scope registries (e.g. the workspace identity registry) hold
  // documents whose workspaceId legitimately differs from the scope key.
  const systemSet = new Set(systemCollections);
  const checkScope = (collection, workspaceId, doc) => {
    if (systemSet.has(collection)) return;
    if (doc.workspaceId && doc.workspaceId !== workspaceId) {
      throw new StoreError(
        "STORE_WORKSPACE_MISMATCH",
        "Document workspace does not match store scope."
      );
    }
  };

  function fileFor(collection, workspaceId) {
    assertWorkspaceId(workspaceId);
    assertCollection(collection);
    return path.join(root, workspaceId, `${collection}.json`);
  }

  function readAll(collection, workspaceId) {
    const file = fileFor(collection, workspaceId);
    try {
      const raw = fs.readFileSync(file, "utf8");
      const parsed = JSON.parse(raw);
      return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch (err) {
      if (err.code === "ENOENT") return {};
      throw new StoreError("STORE_CORRUPT", `Corrupt store file: ${file}`);
    }
  }

  function writeAll(collection, workspaceId, docs) {
    const file = fileFor(collection, workspaceId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(docs, null, 2));
    fs.renameSync(tmp, file); // atomic on POSIX
  }

  /** Serialize mutations per file; reads inside a mutation see latest state. */
  function enqueue(file, fn) {
    const prev = queues.get(file) ?? Promise.resolve();
    const next = prev.then(fn, fn); // run even if previous op failed
    queues.set(file, next.catch(() => {}));
    return next;
  }

  return {
    root,

    get(collection, workspaceId, id) {
      const docs = readAll(collection, workspaceId);
      return docs[id] ?? null;
    },

    list(collection, workspaceId, filter) {
      const docs = Object.values(readAll(collection, workspaceId));
      return filter ? docs.filter(filter) : docs;
    },

    /** Insert or replace. Doc.id required; doc.workspaceId must match scope
     *  (system collections exempt — they are cross-tenant registries). */
    async put(collection, workspaceId, doc) {
      if (!doc?.id) throw new StoreError("STORE_ID_REQUIRED", "Document id is required.");
      checkScope(collection, workspaceId, doc);
      const file = fileFor(collection, workspaceId);
      return enqueue(file, async () => {
        const docs = readAll(collection, workspaceId);
        docs[doc.id] = doc;
        writeAll(collection, workspaceId, docs);
        return doc;
      });
    },

    /** Atomic read-modify-write. `mutate` returns the new doc (or null to delete). */
    async update(collection, workspaceId, id, mutate) {
      const file = fileFor(collection, workspaceId);
      return enqueue(file, async () => {
        const docs = readAll(collection, workspaceId);
        const current = docs[id] ?? null;
        const next = await mutate(current);
        if (next === null || next === undefined) {
          delete docs[id];
        } else {
          checkScope(collection, workspaceId, next);
          docs[id] = next;
        }
        writeAll(collection, workspaceId, docs);
        return next ?? null;
      });
    },

    async delete(collection, workspaceId, id) {
      return this.update(collection, workspaceId, id, () => null);
    },

    /** Purge an entire workspace's data (used by workspace purge lifecycle). */
    purgeWorkspace(workspaceId) {
      assertWorkspaceId(workspaceId);
      fs.rmSync(path.join(root, workspaceId), { recursive: true, force: true });
    },
  };
}
