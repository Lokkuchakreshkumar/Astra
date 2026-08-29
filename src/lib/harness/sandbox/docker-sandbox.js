/**
 * Docker Sandbox — primary isolation backend (Phase 08).
 * Every execution is a fresh, disposable container: no network by default,
 * memory/cpu/pid/file-size limits, read-only rootfs, wall-time kill.
 * The workspace is bind-mounted at /work; containers never run as root.
 */
import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { SandboxError } from "./process-sandbox.js";

const execFileP = promisify(execFile);

export const DOCKER_DEFAULT_LIMITS = {
  cpuSeconds: 60, // enforced via --cpus ratio + wall time
  memoryMb: 512,
  maxProcesses: 64,
  maxFileSizeMb: 32,
  wallTimeMs: 60_000,
  maxOutputBytes: 256 * 1024,
};

export async function hasDocker() {
  try {
    await execFileP("docker", ["info", "--format", "{{.ServerVersion}}"], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

export async function hasImage(image) {
  try {
    await execFileP("docker", ["image", "inspect", image], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

export function createDockerSandbox({ workspaceRoot, image = "python:3.13-slim", limits: overrides, dockerBin = "docker" } = {}) {
  const limits = { ...DOCKER_DEFAULT_LIMITS, ...overrides };
  if (!workspaceRoot) throw new SandboxError("SANDBOX_CONFIG", "workspaceRoot is required");
  const realRoot = fs.realpathSync(path.resolve(workspaceRoot));

  async function exec({ command, env = {}, stdin = "", timeoutMs, limits: callLimits, network = "none" } = {}) {
    if (typeof command !== "string" || !command.trim()) {
      throw new SandboxError("SANDBOX_INPUT", "command must be a non-empty string");
    }
    const lim = { ...limits, ...callLimits };
    const wallMs = Math.min(timeoutMs ?? lim.wallTimeMs, lim.wallTimeMs);
    // Named so we can force-remove it if the client is killed on timeout —
    // SIGKILLing the docker CLI does NOT stop the container otherwise.
    const name = `astra-sbx-${crypto.randomUUID().slice(0, 12)}`;

    const args = [
      "run", "--rm",
      "--name", name,
      "--network", network, // default "none" — explicit policy opens more
      "--memory", `${lim.memoryMb}m`,
      "--memory-swap", `${lim.memoryMb}m`,
      "--cpus", "1",
      "--pids-limit", String(lim.maxProcesses),
      "--read-only",
      "--tmpfs", `/tmp:rw,noexec,nosuid,size=${lim.maxFileSizeMb}m`,
      "--cap-drop", "ALL",
      "--security-opt", "no-new-privileges",
      // Run as the host uid/gid (non-root) so the /work bind mount stays
      // writable without making the container root.
      "--user", `${process.getuid?.() ?? 65534}:${process.getgid?.() ?? 65534}`,
      "--workdir", "/work",
      "-v", `${realRoot}:/work:rw`,
      "-i",
    ];
    for (const [k, v] of Object.entries(env)) {
      // Only explicitly passed env crosses the boundary.
      args.push("-e", `${k}=${v}`);
    }
    args.push(image, "/bin/sh", "-c", command);

    const started = Date.now();
    const child = spawn(dockerBin, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = Buffer.alloc(0);
    let stderr = Buffer.alloc(0);
    let outputTruncated = false;
    child.stdout.on("data", (c) => {
      if (stdout.length < lim.maxOutputBytes) stdout = Buffer.concat([stdout, c]);
      else outputTruncated = true;
    });
    child.stderr.on("data", (c) => {
      if (stderr.length < lim.maxOutputBytes) stderr = Buffer.concat([stderr, c]);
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

    if (result.timedOut) {
      // The CLI is dead but the container may still run — force-remove it.
      await execFileP(dockerBin, ["rm", "-f", name], { timeout: 10_000 }).catch(() => {});
    }

    return {
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      spawnError: result.spawnError ?? null,
      stdout: stdout.toString("utf8").slice(0, lim.maxOutputBytes),
      stderr: stderr.toString("utf8").slice(0, lim.maxOutputBytes),
      outputTruncated,
      durationMs: Date.now() - started,
      networkIsolated: network === "none",
      backend: "docker",
    };
  }

  return { kind: "docker", networkIsolated: true, image, limits, exec, async destroy() {} };
}
