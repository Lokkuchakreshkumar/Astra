/**
 * File System Tools (Phase 07) — workspace-rooted, traversal- and
 * symlink-safe file operations. Every path is resolved against the
 * workspace root AND its realpath; anything escaping fails closed.
 */
import fs from "node:fs";
import path from "node:path";

export class FsToolError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const DEFAULT_LIMITS = {
  maxReadBytes: 1024 * 1024, // 1 MiB read cap
  maxWriteBytes: 1024 * 1024, // 1 MiB write cap
  maxListEntries: 1000,
  maxSearchResults: 200,
  previewBytes: 8 * 1024, // inline previews stay small
};

/** Resolve the canonical (symlink-free) workspace root. */
export function resolveWorkspaceRoot(workspaceRoot) {
  if (!workspaceRoot) throw new FsToolError("FS_ROOT_REQUIRED", "workspace root is required");
  const abs = path.resolve(workspaceRoot);
  fs.mkdirSync(abs, { recursive: true });
  return fs.realpathSync(abs);
}

/**
 * Resolve `relPath` inside `realRoot`, rejecting traversal and symlink
 * escapes. For paths that don't exist yet (write targets), the nearest
 * existing ancestor is realpath-checked instead.
 * @returns absolute path guaranteed to be inside realRoot
 */
export function resolveInside(realRoot, relPath) {
  // "" and "." address the workspace root itself.
  if (relPath === "" || relPath === ".") return realRoot;
  if (typeof relPath !== "string" || relPath.length > 1024) {
    throw new FsToolError("PATH_INVALID", "invalid path");
  }
  if (relPath.includes("\0")) throw new FsToolError("PATH_INVALID", "NUL byte in path");
  if (path.isAbsolute(relPath) || /^[a-zA-Z]:[\\/]/.test(relPath)) {
    throw new FsToolError("PATH_OUTSIDE_WORKSPACE", "absolute paths are not allowed");
  }
  const segments = relPath.split(/[\\/]+/);
  if (segments.includes("..")) {
    throw new FsToolError("PATH_OUTSIDE_WORKSPACE", "path traversal is not allowed");
  }
  const candidate = path.resolve(realRoot, segments.join(path.sep));
  if (candidate !== realRoot && !candidate.startsWith(realRoot + path.sep)) {
    throw new FsToolError("PATH_OUTSIDE_WORKSPACE", "path escapes workspace");
  }

  // Symlink check: walk up to the nearest existing ancestor and realpath it.
  let probe = candidate;
  const missing = [];
  for (;;) {
    try {
      const real = fs.realpathSync(probe);
      if (real !== realRoot && !real.startsWith(realRoot + path.sep)) {
        throw new FsToolError("PATH_OUTSIDE_WORKSPACE", "symlink escapes workspace");
      }
      if (missing.length === 0) {
        if (real !== candidate) {
          // Whole path existed and resolved elsewhere (still inside): fine,
          // but confirm the final real target is inside (already checked).
        }
        return real;
      }
      return candidate;
    } catch (err) {
      if (err instanceof FsToolError) throw err;
      if (err.code !== "ENOENT") throw err;
      missing.push(probe);
      const parent = path.dirname(probe);
      if (parent === probe) throw new FsToolError("PATH_OUTSIDE_WORKSPACE", "cannot resolve path");
      probe = parent;
    }
  }
}

function statInside(realRoot, abs) {
  const st = fs.statSync(abs);
  return { size: st.size, isDir: st.isDirectory(), mtime: st.mtime.toISOString() };
}

/** Register all fs tools on a registry, bound to one workspace root. */
export function registerFsTools(registry, { workspaceRoot, limits: limitOverrides } = {}) {
  const realRoot = resolveWorkspaceRoot(workspaceRoot);
  const limits = { ...DEFAULT_LIMITS, ...limitOverrides };
  const V = "1.0.0";

  const readSchema = {
    type: "object",
    additionalProperties: false,
    required: ["path"],
    properties: { path: { type: "string", minLength: 1, maxLength: 1024 } },
  };

  registry.register(
    {
      name: "fs.list", v: 1, version: V,
      description: "List files and directories at a workspace-relative path.",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["path"],
        properties: { path: { type: "string", maxLength: 1024 } },
      },
      outputSchema: { type: "object" },
      risk: "low", permissions: ["fs:read"], timeoutMs: 10_000,
      network: "none", idempotent: true, requiresApproval: false,
      audit: { recordArgs: true, recordResult: true, redactFields: [] },
    },
    async ({ path: rel = "." }) => {
      const abs = resolveInside(realRoot, rel === "." ? "" : rel);
      const st = fs.statSync(abs);
      if (!st.isDirectory()) throw new FsToolError("FS_NOT_A_DIRECTORY", "not a directory");
      const entries = fs
        .readdirSync(abs, { withFileTypes: true })
        .slice(0, limits.maxListEntries)
        .map((e) => ({ name: e.name, kind: e.isDirectory() ? "dir" : "file" }));
      return { resultInline: JSON.stringify({ path: rel, entries, truncated: entries.length >= limits.maxListEntries }) };
    }
  );

  registry.register(
    {
      name: "fs.read", v: 1, version: V,
      description: "Read a workspace file (UTF-8) with size cap and safe preview.",
      inputSchema: readSchema,
      outputSchema: { type: "object" },
      risk: "low", permissions: ["fs:read"], timeoutMs: 10_000,
      network: "none", idempotent: true, requiresApproval: false,
      audit: { recordArgs: true, recordResult: true, redactFields: [] },
    },
    async ({ path: rel }) => {
      const abs = resolveInside(realRoot, rel);
      const st = statInside(realRoot, abs);
      if (st.isDir) throw new FsToolError("FS_IS_DIRECTORY", "path is a directory");
      if (st.size > limits.maxReadBytes) {
        throw new FsToolError("FILE_TOO_LARGE", `file exceeds ${limits.maxReadBytes} bytes`);
      }
      const buf = fs.readFileSync(abs);
      const text = buf.toString("utf8");
      const truncated = buf.length > limits.previewBytes;
      return {
        resultInline: JSON.stringify({
          path: rel,
          sizeBytes: st.size,
          content: truncated ? text.slice(0, limits.previewBytes) : text,
          truncated,
        }),
      };
    }
  );

  registry.register(
    {
      name: "fs.write", v: 1, version: V,
      description: "Write (create or overwrite) a workspace file. Mutation is audited.",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["path", "content"],
        properties: {
          path: { type: "string", minLength: 1, maxLength: 1024 },
          content: { type: "string", maxLength: limits.maxWriteBytes },
        },
      },
      outputSchema: { type: "object" },
      risk: "medium", permissions: ["fs:write"], timeoutMs: 10_000,
      network: "none", idempotent: true, requiresApproval: false,
      audit: { recordArgs: true, recordResult: false, redactFields: ["content"] },
    },
    async ({ path: rel, content }) => {
      const abs = resolveInside(realRoot, rel);
      if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
        throw new FsToolError("FS_IS_DIRECTORY", "path is a directory");
      }
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const tmp = `${abs}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, content, "utf8");
      fs.renameSync(tmp, abs);
      return { resultInline: JSON.stringify({ path: rel, sizeBytes: Buffer.byteLength(content) }) };
    }
  );

  registry.register(
    {
      name: "fs.move", v: 1, version: V,
      description: "Move/rename a workspace file or directory. Both ends must stay inside.",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["from", "to"],
        properties: {
          from: { type: "string", minLength: 1, maxLength: 1024 },
          to: { type: "string", minLength: 1, maxLength: 1024 },
        },
      },
      outputSchema: { type: "object" },
      risk: "high", permissions: ["fs:write"], timeoutMs: 10_000,
      network: "none", idempotent: false, requiresApproval: false,
      audit: { recordArgs: true, recordResult: true, redactFields: [] },
    },
    async ({ from, to }) => {
      const absFrom = resolveInside(realRoot, from);
      if (!fs.existsSync(absFrom)) throw new FsToolError("FS_NOT_FOUND", "source not found");
      const absTo = resolveInside(realRoot, to);
      fs.mkdirSync(path.dirname(absTo), { recursive: true });
      fs.renameSync(absFrom, absTo);
      return { resultInline: JSON.stringify({ from, to }) };
    }
  );

  registry.register(
    {
      name: "fs.delete", v: 1, version: V,
      description: "Delete a workspace file or empty directory. Destructive — policy may require approval.",
      inputSchema: readSchema,
      outputSchema: { type: "object" },
      risk: "high", permissions: ["fs:delete"], timeoutMs: 10_000,
      network: "none", idempotent: false, requiresApproval: false,
      audit: { recordArgs: true, recordResult: true, redactFields: [] },
    },
    async ({ path: rel }) => {
      const abs = resolveInside(realRoot, rel);
      if (!fs.existsSync(abs)) throw new FsToolError("FS_NOT_FOUND", "not found");
      const st = fs.statSync(abs);
      if (st.isDirectory()) {
        fs.rmdirSync(abs); // empty dirs only — recursive delete is a policy-level decision
      } else {
        fs.unlinkSync(abs);
      }
      return { resultInline: JSON.stringify({ path: rel, deleted: true }) };
    }
  );

  registry.register(
    {
      name: "fs.search", v: 1, version: V,
      description: "Search file contents for a substring within the workspace (case-insensitive).",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["query"],
        properties: {
          query: { type: "string", minLength: 1, maxLength: 300 },
          path: { type: "string", maxLength: 1024 },
        },
      },
      outputSchema: { type: "object" },
      risk: "low", permissions: ["fs:read"], timeoutMs: 15_000,
      network: "none", idempotent: true, requiresApproval: false,
      audit: { recordArgs: true, recordResult: true, redactFields: [] },
    },
    async ({ query, path: rel = "." }) => {
      const abs = resolveInside(realRoot, rel === "." ? "" : rel);
      const needle = query.toLowerCase();
      const results = [];
      const walk = (dir) => {
        if (results.length >= limits.maxSearchResults) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (results.length >= limits.maxSearchResults) return;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else {
            try {
              const st = fs.statSync(full);
              if (st.size > limits.maxReadBytes) continue;
              const text = fs.readFileSync(full, "utf8");
              const idx = text.toLowerCase().indexOf(needle);
              if (idx >= 0) {
                results.push({
                  path: path.relative(realRoot, full),
                  offset: idx,
                  preview: text.slice(Math.max(0, idx - 60), idx + needle.length + 60),
                });
              }
            } catch {
              // unreadable file: skip, never fail the whole search
            }
          }
        }
      };
      walk(abs);
      return { resultInline: JSON.stringify({ query, results, truncated: results.length >= limits.maxSearchResults }) };
    }
  );

  return { realRoot, limits };
}
