import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createToolRegistry, ToolRegistryError } from "@/lib/harness/tools/registry.js";
import { registerFsTools, resolveInside, resolveWorkspaceRoot, FsToolError } from "@/lib/harness/tools/fs.js";

let root, outside, registry, exec;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-ws-"));
  outside = fs.mkdtempSync(path.join(os.tmpdir(), "astra-outside-"));
  fs.writeFileSync(path.join(outside, "secret.txt"), "TOP SECRET");
  registry = createToolRegistry();
  registerFsTools(registry, { workspaceRoot: root });
  exec = registry.executor(() => ({}));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

const call = (tool, args) => exec.execute({ tool, args }, {});

describe("tool registry (Phase 06)", () => {
  it("unknown tools cannot execute", async () => {
    await expect(call("fs.nope", {})).rejects.toMatchObject({ code: "TOOL_UNKNOWN" });
    await expect(call("shell.exec@1.0.0", {})).rejects.toMatchObject({ code: "TOOL_UNKNOWN" });
  });

  it("invalid args are rejected before execution", async () => {
    await expect(call("fs.read", {})).rejects.toMatchObject({ code: "TOOL_ARGS_INVALID" });
    await expect(call("fs.read", { path: 42 })).rejects.toMatchObject({ code: "TOOL_ARGS_INVALID" });
    await expect(call("fs.write", { path: "a.txt" })).rejects.toMatchObject({
      code: "TOOL_ARGS_INVALID",
    });
  });

  it("duplicate registration fails closed", () => {
    const manifest = registry.list().find((m) => m.name === "fs.read" && m.version === "1.0.0");
    expect(() => registry.register(manifest, async () => ({}))).toThrowError(
      expect.objectContaining({ code: "TOOL_DUPLICATE" })
    );
  });

  it("manifest metadata is discoverable for policy/UI", () => {
    const names = registry.list().map((m) => m.name);
    for (const n of ["fs.list", "fs.read", "fs.write", "fs.move", "fs.delete", "fs.search"]) {
      expect(names).toContain(n);
    }
    const del = registry.list().find((m) => m.name === "fs.delete");
    expect(del.risk).toBe("high");
    expect(del.permissions).toContain("fs:delete");
  });

  it("manifest validation rejects garbage at registration", () => {
    expect(() => registry.register({ name: "x" }, async () => ({}))).toThrowError(
      expect.objectContaining({ code: "TOOL_MANIFEST_INVALID" })
    );
  });
});

describe("path resolver security (Phase 07 acceptance)", () => {
  it.each([
    "../secret.txt",
    "../../etc/passwd",
    "a/b/../../../../outside",
    "..",
  ])("blocks traversal: %s", (p) => {
    expect(() => resolveInside(resolveWorkspaceRoot(root), p)).toThrowError(
      expect.objectContaining({ code: "PATH_OUTSIDE_WORKSPACE" })
    );
  });

  it.each(["/etc/passwd", "/tmp/x", "C:\\Windows\\win.ini"])("blocks absolute: %s", (p) => {
    expect(() => resolveInside(resolveWorkspaceRoot(root), p)).toThrowError(
      expect.objectContaining({ code: "PATH_OUTSIDE_WORKSPACE" })
    );
  });

  it("blocks NUL-byte paths", () => {
    expect(() => resolveInside(resolveWorkspaceRoot(root), "a\0.txt")).toThrowError(
      expect.objectContaining({ code: "PATH_INVALID" })
    );
  });

  it("blocks direct symlink escape on read", async () => {
    fs.symlinkSync(path.join(outside, "secret.txt"), path.join(root, "link.txt"));
    await expect(call("fs.read", { path: "link.txt" })).rejects.toMatchObject({
      code: "PATH_OUTSIDE_WORKSPACE",
    });
  });

  it("blocks symlinked-directory escape on read and write", async () => {
    fs.symlinkSync(outside, path.join(root, "outlink"));
    await expect(call("fs.read", { path: "outlink/secret.txt" })).rejects.toMatchObject({
      code: "PATH_OUTSIDE_WORKSPACE",
    });
    await expect(call("fs.write", { path: "outlink/evil.txt", content: "x" })).rejects.toMatchObject(
      { code: "PATH_OUTSIDE_WORKSPACE" }
    );
  });

  it("blocks moving a file to a symlinked escape destination", async () => {
    fs.writeFileSync(path.join(root, "a.txt"), "hello");
    fs.symlinkSync(outside, path.join(root, "outlink"));
    await expect(call("fs.move", { from: "a.txt", to: "outlink/a.txt" })).rejects.toMatchObject({
      code: "PATH_OUTSIDE_WORKSPACE",
    });
  });
});

describe("fs tools happy path", () => {
  it("write → read → list → search → move → delete round-trip", async () => {
    await call("fs.write", { path: "notes/a.txt", content: "alpha beta gamma" });
    const read = JSON.parse((await call("fs.read", { path: "notes/a.txt" })).resultInline);
    expect(read.content).toBe("alpha beta gamma");

    const list = JSON.parse((await call("fs.list", { path: "notes" })).resultInline);
    expect(list.entries).toEqual([{ name: "a.txt", kind: "file" }]);

    const found = JSON.parse((await call("fs.search", { query: "BETA" })).resultInline);
    expect(found.results).toHaveLength(1);
    expect(found.results[0].path).toBe(path.join("notes", "a.txt"));

    await call("fs.move", { from: "notes/a.txt", to: "notes/b.txt" });
    expect(fs.existsSync(path.join(root, "notes", "b.txt"))).toBe(true);

    await call("fs.delete", { path: "notes/b.txt" });
    expect(fs.existsSync(path.join(root, "notes", "b.txt"))).toBe(false);
  });

  it("enforces read size cap", async () => {
    registry = createToolRegistry();
    registerFsTools(registry, { workspaceRoot: root, limits: { maxReadBytes: 10 } });
    exec = registry.executor(() => ({}));
    fs.writeFileSync(path.join(root, "big.txt"), "x".repeat(100));
    await expect(call("fs.read", { path: "big.txt" })).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    });
  });

  it("read preview truncates large-but-allowed files", async () => {
    registry = createToolRegistry();
    registerFsTools(registry, { workspaceRoot: root, limits: { maxReadBytes: 100_000, previewBytes: 50 } });
    exec = registry.executor(() => ({}));
    fs.writeFileSync(path.join(root, "mid.txt"), "y".repeat(500));
    const read = JSON.parse((await call("fs.read", { path: "mid.txt" })).resultInline);
    expect(read.truncated).toBe(true);
    expect(read.content).toHaveLength(50);
  });

  it("delete refuses non-empty directories", async () => {
    fs.mkdirSync(path.join(root, "dir"));
    fs.writeFileSync(path.join(root, "dir", "f.txt"), "x");
    await expect(call("fs.delete", { path: "dir" })).rejects.toThrow();
  });

  it("in-workspace symlinks that stay inside still work", async () => {
    fs.mkdirSync(path.join(root, "real"));
    fs.writeFileSync(path.join(root, "real", "f.txt"), "inside");
    fs.symlinkSync(path.join(root, "real"), path.join(root, "alias"));
    const read = JSON.parse((await call("fs.read", { path: "alias/f.txt" })).resultInline);
    expect(read.content).toBe("inside");
  });
});
