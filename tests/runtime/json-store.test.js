import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { createJsonStore, StoreError } from "@/lib/harness/store/json-store.js";

let root;
let store;
const WS1 = ulid();
const WS2 = ulid();

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-store-"));
  store = createJsonStore({ root });
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("json store", () => {
  it("put/get/list round-trips documents", async () => {
    const doc = { id: ulid(), workspaceId: WS1, value: 42 };
    await store.put("things", WS1, doc);
    expect(store.get("things", WS1, doc.id)).toEqual(doc);
    expect(store.list("things", WS1)).toHaveLength(1);
    expect(store.list("things", WS1, (d) => d.value === 42)).toHaveLength(1);
  });

  it("isolates workspaces: WS2 cannot see WS1 documents", async () => {
    const doc = { id: ulid(), workspaceId: WS1 };
    await store.put("things", WS1, doc);
    expect(store.get("things", WS2, doc.id)).toBeNull();
    expect(store.list("things", WS2)).toHaveLength(0);
  });

  it("rejects cross-workspace writes (doc.workspaceId mismatch)", async () => {
    await expect(store.put("things", WS2, { id: ulid(), workspaceId: WS1 })).rejects.toMatchObject({
      code: "STORE_WORKSPACE_MISMATCH",
    });
  });

  it("rejects invalid workspace ids (path traversal defense)", async () => {
    await expect(store.put("things", "../../etc", { id: ulid() })).rejects.toThrow(StoreError);
    await expect(store.put("things", "not-a-ulid", { id: ulid() })).rejects.toMatchObject({
      code: "STORE_WORKSPACE_INVALID",
    });
  });

  it("update() applies mutations atomically under concurrency", async () => {
    const id = ulid();
    await store.put("counters", WS1, { id, workspaceId: WS1, n: 0 });
    const increments = Array.from({ length: 25 }, () =>
      store.update("counters", WS1, id, (doc) => ({ ...doc, n: doc.n + 1 }))
    );
    await Promise.all(increments);
    expect(store.get("counters", WS1, id).n).toBe(25);
  });

  it("delete removes the document; purgeWorkspace wipes all collections", async () => {
    const a = { id: ulid(), workspaceId: WS1 };
    const b = { id: ulid(), workspaceId: WS1 };
    await store.put("things", WS1, a);
    await store.put("other", WS1, b);
    await store.delete("things", WS1, a.id);
    expect(store.get("things", WS1, a.id)).toBeNull();
    store.purgeWorkspace(WS1);
    expect(store.list("other", WS1)).toHaveLength(0);
  });

  it("surfaces corrupt files instead of silently resetting them", async () => {
    const dir = path.join(root, WS1);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "broken.json"), "{not json");
    expect(() => store.list("broken", WS1)).toThrowError(
      expect.objectContaining({ code: "STORE_CORRUPT" })
    );
  });
});
