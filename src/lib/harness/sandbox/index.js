/**
 * Sandbox factory (Phase 08). Isolation mechanism per deployment target:
 * - docker (preferred): real kernel isolation incl. network-none default.
 * - process (fallback): prlimit containment; reports networkIsolated=false
 *   so policy can fail closed on anything requiring network isolation.
 */
import { createDockerSandbox, hasDocker, hasImage, DOCKER_DEFAULT_LIMITS } from "./docker-sandbox.js";
import { createProcessSandbox, hasPrlimit, PROCESS_DEFAULT_LIMITS } from "./process-sandbox.js";
import { SandboxError } from "./process-sandbox.js";

export { SandboxError, DOCKER_DEFAULT_LIMITS, PROCESS_DEFAULT_LIMITS };

/** Probe which backends this machine can actually provide. */
export async function probeSandboxBackends({ image = "python:3.13-slim" } = {}) {
  const docker = (await hasDocker()) && (await hasImage(image));
  const process_ = await hasPrlimit();
  return { docker, process: process_ };
}

/**
 * Create the best available sandbox. `prefer: "docker" | "process" | "auto"`.
 * Fails closed: if the preferred backend is unavailable and no fallback is
 * allowed/available, creation throws SANDBOX_UNAVAILABLE.
 */
export async function createSandbox({ prefer = "auto", workspaceRoot, image, limits, allowProcessFallback = true } = {}) {
  if (prefer === "docker" || prefer === "auto") {
    if ((await hasDocker()) && (await hasImage(image ?? "python:3.13-slim"))) {
      return createDockerSandbox({ workspaceRoot, image, limits });
    }
    if (prefer === "docker") {
      throw new SandboxError("SANDBOX_UNAVAILABLE", "docker backend requested but docker/image unavailable");
    }
  }
  if (allowProcessFallback && (await hasPrlimit())) {
    return createProcessSandbox({ workspaceRoot, limits });
  }
  throw new SandboxError("SANDBOX_UNAVAILABLE", "no sandbox backend available (fail closed)");
}
