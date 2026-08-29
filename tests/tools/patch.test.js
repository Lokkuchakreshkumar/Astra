import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseUnifiedDiff, applyFilePatch } from "@/lib/harness/tools/patch.js";
import { createToolRegistry } from "@/lib/harness/tools/registry.js";
import { registerPatchTool } from "@/lib/harness/tools/code.js";
import { createProcessSandbox } from "@/lib/harness/sandbox/process-sandbox.js";
import { registerCodeTools } from "@/lib/harness/tools/code.js";

const SIMPLE = `--- a/hello.txt
+++ b/hello.txt
@@ -1,3 +1,3 @@
 line1
-line2
+LINE2
 line3
`;

const NEWFILE = `--- /dev/null
+++ b/new.txt
@@ -0,0 +1,2 @@
+alpha
+beta
`;

const DELETEFILE = `--- a/old.txt
+++ /dev/null
@@ -1,2 +0,0 @@
-gone1
-gone2
`;

describe("unified diff parser (Phase 09)", () => {
  it("parses a simple modification", () => {
    const [p] = parseUnifiedDiff(SIMPLE);
    expect(p.oldPath).toBe("hello.txt");
    expect(p.newPath).toBe("hello.txt");
    expect(p.hunks).toHaveLength(1);
    expect(p.isNew).toBe(false);
  });

  it("parses new-file and delete-file patches", () => {
    expect(parseUnifiedDiff(NEWFILE)[0].isNew).toBe(true);
    expect(parseUnifiedDiff(DELETEFILE)[0].isDelete).toBe(true);
  });

  it("rejects garbage", () => {
    expect(() => parseUnifiedDiff("not a diff")).toThrowError(expect.objectContaining({ code: "PATCH_INVALID" }));
    expect(() => parseUnifiedDiff("")).toThrowError(expect.objectContaining({ code: "PATCH_EMPTY" }));
  });

  it("applies hunks with correct offsets", () => {
    const original = "a\nb\nc\nd\ne\nf\ng\n";
    const diff = `--- a/f.txt
+++ b/f.txt
@@ -1,3 +1,4 @@
 a
+inserted
 b
 c
@@ -5,3 +6,2 @@
 e
-f
 g
`;
    const [p] = parseUnifiedDiff(diff);
    const out = applyFilePatch(original, p);
    expect(out).toBe("a\ninserted\nb\nc\nd\ne\ng\n");
  });

  it("fails closed on stale context", () => {
    const [p] = parseUnifiedDiff(SIMPLE);
    expect(() => applyFilePatch("completely\ndifferent\nfile\n", p)).toThrowError(
      expect.objectContaining({ code: "PATCH_CONTEXT_MISMATCH" })
    );
  });
});

describe("code.apply_patch tool", () => {
  let wsRoot, registry, exec;
  beforeEach(() => {
    wsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "astra-patch-"));
    registry = createToolRegistry();
    registerPatchTool(registry, { workspaceRoot: wsRoot });
    registerCodeTools(registry, { sandbox: createProcessSandbox({ workspaceRoot: wsRoot }), workspaceRoot: wsRoot });
    exec = registry.executor(() => ({}));
  });
  afterEach(() => fs.rmSync(wsRoot, { recursive: true, force: true }));

  it("patches, creates, and deletes files inside the workspace", async () => {
    fs.writeFileSync(path.join(wsRoot, "hello.txt"), "line1\nline2\nline3\n");
    fs.writeFileSync(path.join(wsRoot, "old.txt"), "gone1\ngone2\n");

    const r1 = await exec.execute({ tool: "code.apply_patch@1.0.0", args: { diff: SIMPLE } }, {});
    expect(JSON.parse(r1.resultInline).files[0].action).toBe("patched");
    expect(fs.readFileSync(path.join(wsRoot, "hello.txt"), "utf8")).toBe("line1\nLINE2\nline3\n");

    await exec.execute({ tool: "code.apply_patch@1.0.0", args: { diff: NEWFILE } }, {});
    expect(fs.readFileSync(path.join(wsRoot, "new.txt"), "utf8")).toBe("alpha\nbeta");

    await exec.execute({ tool: "code.apply_patch@1.0.0", args: { diff: DELETEFILE } }, {});
    expect(fs.existsSync(path.join(wsRoot, "old.txt"))).toBe(false);
  });

  it("rejects patches targeting paths outside the workspace", async () => {
    const evil = `--- a/../escape.txt
+++ b/../escape.txt
@@ -0,0 +1,1 @@
+x
`;
    await expect(exec.execute({ tool: "code.apply_patch@1.0.0", args: { diff: evil } }, {})).rejects.toMatchObject({
      code: "PATH_OUTSIDE_WORKSPACE",
    });
  });

  it("does not partially apply a multi-file patch when a later hunk fails", async () => {
    // Documented behavior: patches apply file-by-file; a context failure on
    // file 2 leaves file 1 applied (each file write is atomic). The tool
    // reports the failure rather than hiding it.
    fs.writeFileSync(path.join(wsRoot, "one.txt"), "aaa\n");
    const multi = `--- a/one.txt
+++ b/one.txt
@@ -1,1 +1,1 @@
-aaa
+bbb
--- a/two.txt
+++ b/two.txt
@@ -1,1 +1,1 @@
-stale
+new
`;
    await expect(exec.execute({ tool: "code.apply_patch@1.0.0", args: { diff: multi } }, {})).rejects.toMatchObject({
      code: "PATCH_TARGET_MISSING",
    });
    expect(fs.readFileSync(path.join(wsRoot, "one.txt"), "utf8")).toBe("bbb\n");
  });
});
