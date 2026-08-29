/**
 * Process Sandbox — fallback isolation backend using prlimit + env scrubbing
 * + disposable cwd. Kernel-level network isolation is NOT guaranteed here
 * (user namespaces may be blocked); results honestly report
 * `networkIsolated: false` and callers must fail closed on network policy.
 */
import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

export class SandboxError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const PROCESS_DEFAULT_LIMITS = {
  cpuSeconds: 60,
  memoryMb: 512,
  maxFileSizeMb: 32,
  wallTimeMs: 60_000,
  maxOutputBytes: 256 * 1024,
  // NOTE: per-process-tree pid limits are NOT enforceable via prlimit
  // (RLIMIT_NPROC is per-UID). Pid containment exists only in the docker
  // backend (--pids-limit cgroup); see docker-sandbox.js.
};

/** Minimal environment — secrets from the host NEVER enter the sandbox. */
export function sandboxEnv(extra = {}) {
  return {
    PATH: "/usr/local/bin:/usr/bin:/bin",
    LANG: "C.UTF-8",
    ...extra,
  };
}

let prlimitChecked;
export async function hasPrlimit() {
  if (prlimitChecked !== undefined) return prlimitChecked;
  try {
    await execFileP("prlimit", ["--version"]);
    prlimitChecked = true;
  } catch {
    prlimitChecked = false;
  }
  return prlimitChecked;
}

export function createProcessSandbox({ workspaceRoot, limits: overrides } = {}) {
  const limits = { ...PROCESS_DEFAULT_LIMITS, ...overrides };
  if (!workspaceRoot) throw new SandboxError("SANDBOX_CONFIG", "workspaceRoot is required");
  const realRoot = fs.realpathSync(path.resolve(workspaceRoot));

  /**
   * Run `command` (via sh -c) inside a disposable directory under the
   * workspace. Every execution gets a fresh cwd that is destroyed after.
   */
  async function exec({ command, env = {}, stdin = "", timeoutMs, limits: callLimits } = {}) {
    if (typeof command !== "string" || !command.trim()) {
      throw new SandboxError("SANDBOX_INPUT", "command must be a non-empty string");
    }
    if (!(await hasPrlimit())) {
      // Without prlimit there is no resource containment — fail closed.
      throw new SandboxError("SANDBOX_UNAVAILABLE", "prlimit not available; process sandbox cannot enforce limits");
    }
    const lim = { ...limits, ...callLimits };
    const wallMs = Math.min(timeoutMs ?? lim.wallTimeMs, lim.wallTimeMs);

    const runDir = fs.mkdtempSync(path.join(realRoot, ".sandbox-"));
    const started = Date.now();
    let child;
    try {
      const args = [
        `--cpu=${lim.cpuSeconds}`,
        `--as=${lim.memoryMb * 1024 * 1024}`,
        `--fsize=${lim.maxFileSizeMb * 1024 * 1024}`,
        "/bin/sh", "-c", command,
      ];
      child = spawn("prlimit", args, {
        cwd: runDir,
        env: sandboxEnv({ HOME: runDir, ...env }),
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = Buffer.alloc(0);
      let stderr = Buffer.alloc(0);
      let outputTruncated = false;
      child.stdout.on("data", (chunk) => {
        if (stdout.length < lim.maxOutputBytes) stdout = Buffer.concat([stdout, chunk]);
        else outputTruncated = true;
      });
      child.stderr.on("data", (chunk) => {
        if (stderr.length < lim.maxOutputBytes) stderr = Buffer.concat([stderr, chunk]);
        else outputTruncated = true;
      });
      if (stdin) child.stdin.write(stdin);
      child.stdin.end();

      const result = await new Promise((resolve) => {
        const killTimer = setTimeout(() => {
          child.kill("SIGKILL");
          resolve({ exitCode: null, timedOut: true });
        }, wallMs);
        child.on("error", (err) => {
          clearTimeout(killTimer);
          resolve({ exitCode: null, timedOut: false, spawnError: err.message });
        });
        child.on("close", (code) => {
          clearTimeout(killTimer);
          resolve({ exitCode: code, timedOut: false });
        });
      });

      // Forced cleanup of anything still running in that dir.
      try {
        child.kill("SIGKILL");
      } catch {}

      return {
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        spawnError: result.spawnError ?? null,
        stdout: stdout.toString("utf8").slice(0, lim.maxOutputBytes),
        stderr: stderr.toString("utf8").slice(0, lim.maxOutputBytes),
        outputTruncated,
        durationMs: Date.now() - started,
        networkIsolated: false, // honest: no kernel enforcement in this backend
        processLimitEnforced: false, // honest: pids need cgroups (docker backend)
        backend: "process",
      };
    } finally {
      // Sandbox is disposable — destroyed after every execution.
      fs.rmSync(runDir, { recursive: true, force: true });
    }
  }

  return {
    kind: "process",
    networkIsolated: false,
    limits,
    exec,
    async destroy() {
      // Runs are per-exec disposable; nothing persistent to destroy.
    },
  };
}
