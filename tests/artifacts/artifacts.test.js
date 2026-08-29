import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { createJsonStore } from "@/lib/harness/store/json-store.js";
import { createArtifactStore } from "@/lib/harness/artifacts/store.js";

let root, store, nowMs;
const WS1 = ulid();
const WS2 = ulid();
const TID = ulid();

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-art-"));
  store = createJsonStore({ root: path.join(root, "store") });
  nowMs = Date.parse("2026-08-29T00:00:00Z");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const clock = () => new Date(nowMs);

function makeArtifacts() {
  return createArtifactStore({ store, root: path.join(root, "blobs"), clock });
}

describe("artifact system (Phase 23)", () => {
  it("put/read round-trip with content-hash verification", async () => {
    const art = makeArtifacts();
    const doc = await art.put({ workspaceId: WS1, content: "report body", name: "report.md", mime: "text/markdown", taskId: TID, tool: "doc.generate@1.0.0" });
    expect(doc.sha256).toMatch(/^[0-9a-f]{64}$/);
    const { doc: meta, content } = await art.read({ workspaceId: WS1, artifactId: doc.id });
    expect(content.toString()).toBe("report body");
    expect(meta.provenance.taskId).toBe(TID);
    expect(meta.provenance.tool).toBe("doc.generate@1.0.0");
  });

  it("deduplicates blobs by content hash", async () => {
    const art = makeArtifacts();
    const a = await art.put({ workspaceId: WS1, content: "same bytes", name: "a.txt", taskId: TID });
    const b = await art.put({ workspaceId: WS1, content: "same bytes", name: "b.txt", taskId: TID });
    expect(a.sha256).toBe(b.sha256);
    // One blob on disk for both.
    const dir = path.join(root, "blobs", WS1);
    expect(fs.readdirSync(dir).filter((f) => !f.includes(".tmp"))).toHaveLength(1);
  });

  it("versions by name with supersedes chain", async () => {
    const art = makeArtifacts();
    const v1 = await art.put({ workspaceId: WS1, content: "v1", name: "note.md", taskId: TID });
    const v2 = await art.put({ workspaceId: WS1, content: "v2", name: "note.md", taskId: TID });
    expect(v2.version).toBe(2);
    expect(v2.supersedes).toBe(v1.id);
    const history = await art.history({ workspaceId: WS1, name: "note.md" });
    expect(history.map((h) => h.version)).toEqual([2, 1]);
  });

  it("cross-workspace access is blocked by construction", async () => {
    const art = makeArtifacts();
    const doc = await art.put({ workspaceId: WS1, content: "tenant1", name: "x.txt", taskId: TID });
    await expect(art.get({ workspaceId: WS2, artifactId: doc.id })).rejects.toMatchObject({ code: "ARTIFACT_NOT_FOUND" });
  });

  it("temporary artifacts expire and are swept", async () => {
    const art = makeArtifacts();
    const doc = await art.put({ workspaceId: WS1, content: "temp", name: "tmp.txt", taskId: TID, retention: "temporary", ttlMs: 1000 });
    nowMs += 2000;
    await expect(art.get({ workspaceId: WS1, artifactId: doc.id })).rejects.toMatchObject({ code: "ARTIFACT_EXPIRED" });
    expect(await art.sweepExpired({ workspaceId: WS1 })).toBe(1);
    expect(await store.get("artifacts", WS1, doc.id)).toBeNull();
  });

  it("deletion removes the blob only when unreferenced", async () => {
    const art = makeArtifacts();
    const a = await art.put({ workspaceId: WS1, content: "shared", name: "a.txt", taskId: TID });
    const b = await art.put({ workspaceId: WS1, content: "shared", name: "b.txt", taskId: TID });
    await art.remove({ workspaceId: WS1, artifactId: a.id });
    // Blob still needed by b:
    const { content } = await art.read({ workspaceId: WS1, artifactId: b.id });
    expect(content.toString()).toBe("shared");
    await art.remove({ workspaceId: WS1, artifactId: b.id });
    expect(fs.existsSync(art.blobPath(WS1, a.sha256))).toBe(false);
  });

  it("tampered blobs are detected on read", async () => {
    const art = makeArtifacts();
    const doc = await art.put({ workspaceId: WS1, content: "original", name: "t.txt", taskId: TID });
    fs.writeFileSync(art.blobPath(WS1, doc.sha256), "tampered");
    await expect(art.read({ workspaceId: WS1, artifactId: doc.id })).rejects.toMatchObject({ code: "ARTIFACT_HASH_MISMATCH" });
  });

  it("every artifact links to its originating task", async () => {
    const art = makeArtifacts();
    const doc = await art.put({ workspaceId: WS1, content: "x", name: "x.txt", taskId: TID, stepRef: "generate" });
    const listed = await art.list({ workspaceId: WS1, taskId: TID });
    expect(listed.map((a) => a.id)).toContain(doc.id);
  });
});
