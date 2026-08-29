/**
 * code.exec tool — runs shell commands inside the sandbox (Phase 08/09).
 * Manifest obligations (require_sandbox, network_allowlist) are enforced by
 * construction: there is no non-sandboxed execution path in this tool.
 */
import { SandboxError } from "../sandbox/process-sandbox.js";
import { parseUnifiedDiff, applyFilePatch, PatchError } from "./patch.js";
import { resolveInside } from "./fs.js";
import fs from "node:fs";
import path from "node:path";

export class CodeToolError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * @param registry tool registry
 * @param sandbox a created sandbox (see ../sandbox/index.js)
 * @param workspaceRoot required for code.apply_patch (fs-bound tools)
 */
export function registerCodeTools(registry, { sandbox, workspaceRoot }) {
  if (!sandbox?.exec) throw new CodeToolError("CODE_TOOL_CONFIG", "sandbox is required");

  registry.register(
    {
      name: "code.exec",
      v: 1,
      version: "1.0.0",
      description:
        "Execute a shell command inside the disposable sandbox. Resource-limited, network-isolated by default, destroyed after the run.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["command"],
        properties: {
          command: { type: "string", minLength: 1, maxLength: 8000 },
          stdin: { type: "string", maxLength: 64 * 1024 },
          timeoutMs: { type: "integer", minimum: 1000, maximum: 300_000 },
        },
      },
      outputSchema: { type: "object" },
      risk: "medium",
      permissions: ["code:exec"],
      timeoutMs: 320_000,
      network: "allowlist",
      idempotent: false,
      requiresApproval: false,
      audit: { recordArgs: true, recordResult: true, redactFields: [] },
    },
    async ({ command, stdin = "", timeoutMs }) => {
      const result = await sandbox.exec({ command, stdin, timeoutMs });
      if (result.spawnError) {
        throw new CodeToolError("SANDBOX_SPAWN_FAILED", `sandbox failed to start: ${result.spawnError}`);
      }
      return {
        resultInline: JSON.stringify({
          exitCode: result.exitCode,
          timedOut: result.timedOut,
          stdout: result.stdout,
          stderr: result.stderr,
          outputTruncated: result.outputTruncated,
          durationMs: result.durationMs,
          networkIsolated: result.networkIsolated,
          backend: result.backend,
        }),
      };
    }
  );

  return { sandbox };
}

/** Patch-based editing (Phase 09): apply a unified diff inside the workspace. */
export function registerPatchTool(registry, { workspaceRoot }) {
  if (!workspaceRoot) throw new CodeToolError("CODE_TOOL_CONFIG", "workspaceRoot is required");
  const realRoot = fs.realpathSync(path.resolve(workspaceRoot));

  registry.register(
    {
      name: "code.apply_patch",
      v: 1,
      version: "1.0.0",
      description:
        "Apply a unified diff to workspace files. Context lines must match the current file; new/deleted files use /dev/null headers.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["diff"],
        properties: { diff: { type: "string", minLength: 1, maxLength: 256 * 1024 } },
      },
      outputSchema: { type: "object" },
      risk: "medium",
      permissions: ["fs:write"],
      timeoutMs: 15_000,
      network: "none",
      idempotent: false,
      requiresApproval: false,
      audit: { recordArgs: true, recordResult: true, redactFields: [] },
    },
    async ({ diff }) => {
      const patches = parseUnifiedDiff(diff);
      const results = [];
      for (const patch of patches) {
        const rel = patch.isDelete ? patch.oldPath : patch.newPath;
        const abs = resolveInside(realRoot, rel);
        if (patch.isNew) {
          if (fs.existsSync(abs)) {
            throw new PatchError("PATCH_TARGET_EXISTS", `cannot create ${rel}: file exists`);
          }
          const content = applyFilePatch(null, patch);
          fs.mkdirSync(path.dirname(abs), { recursive: true });
          fs.writeFileSync(abs, content, "utf8");
          results.push({ path: rel, action: "created", bytes: Buffer.byteLength(content) });
          continue;
        }
        if (patch.isDelete) {
          if (!fs.existsSync(abs)) throw new PatchError("PATCH_TARGET_MISSING", `cannot delete ${rel}: not found`);
          fs.unlinkSync(abs);
          results.push({ path: rel, action: "deleted" });
          continue;
        }
        if (!fs.existsSync(abs)) throw new PatchError("PATCH_TARGET_MISSING", `cannot patch ${rel}: not found`);
        const original = fs.readFileSync(abs, "utf8");
        const updated = applyFilePatch(original, patch);
        const tmp = `${abs}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, updated, "utf8");
        fs.renameSync(tmp, abs);
        results.push({ path: rel, action: "patched", hunks: patch.hunks.length });
      }
      return { resultInline: JSON.stringify({ files: results }) };
    }
  );
}
