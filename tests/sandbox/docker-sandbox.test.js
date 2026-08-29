import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createDockerSandbox, hasDocker, hasImage } from "@/lib/harness/sandbox/docker-sandbox.js";

const execFileP = promisify(execFile);
const IMAGE = "python:3.13-slim";

// Probe at collection time; tests self-skip when docker/image is absent.
const dockerOk = (await hasDocker()) && (await hasImage(IMAGE));
const ddescribe = describe.runIf(dockerOk);

let wsRoot;
beforeEach(() => {
  wsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "astra-dsbx-"));
});
afterEach(() => fs.rmSync(wsRoot, { recursive: true, force: true }));

ddescribe("docker sandbox (Phase 08 acceptance, real containers)", () => {
  it("runs commands in a disposable container", async () => {
    const sb = createDockerSandbox({ workspaceRoot: wsRoot, image: IMAGE });
    const r = await sb.exec({ command: "python3 -c \"print(2+2)\"" });
    expect(r.exitCode).toBe(0);
    expect(r.stdout.trim()).toBe("4");
    expect(r.backend).toBe("docker");
  }, 60_000);

  it("network is blocked by default (network none)", async () => {
    const sb = createDockerSandbox({ workspaceRoot: wsRoot, image: IMAGE });
    const r = await sb.exec({
      command: "python3 -c \"import socket; socket.create_connection(('8.8.8.8',53),3); print('NET OPEN')\"",
    });
    expect(r.exitCode).not.toBe(0);
    expect(r.stdout).not.toContain("NET OPEN");
    expect(r.networkIsolated).toBe(true);
  }, 60_000);

  it("terminates infinite loops", async () => {
    const sb = createDockerSandbox({ workspaceRoot: wsRoot, image: IMAGE });
    const r = await sb.exec({ command: "python3 -c 'while True: pass'", timeoutMs: 3000 });
    expect(r.timedOut).toBe(true);
  }, 60_000);

  it("contains memory abuse", async () => {
    const sb = createDockerSandbox({ workspaceRoot: wsRoot, image: IMAGE, limits: { memoryMb: 128 } });
    const r = await sb.exec({
      command: "python3 -c \"x=[]\nfor i in range(200): x.append(bytearray(10**7))\nprint('allocated')\"",
    });
    expect(r.exitCode).not.toBe(0);
    expect(r.stdout).not.toContain("allocated");
  }, 60_000);

  it("workspace is bind-mounted; container root fs is read-only", async () => {
    const sb = createDockerSandbox({ workspaceRoot: wsRoot, image: IMAGE });
    const r = await sb.exec({ command: "echo data > /work/from-sandbox.txt; touch /etc/evil 2>&1 || echo ROOTFS_RO" });
    expect(fs.readFileSync(path.join(wsRoot, "from-sandbox.txt"), "utf8").trim()).toBe("data");
    expect(r.stdout + r.stderr).toMatch(/ROOTFS_RO|Read-only/);
  }, 60_000);

  it("limits process count via cgroup pids-limit (fork attempts fail)", async () => {
    const sb = createDockerSandbox({ workspaceRoot: wsRoot, image: IMAGE, limits: { maxProcesses: 16 } });
    const r = await sb.exec({
      command: "python3 -c \"import os\npids=[]\ntry:\n  for i in range(100):\n    pid=os.fork()\n    if pid==0: os._exit(0)\n    pids.append(pid)\nexcept OSError:\n  print('fork blocked')\nfor p in pids:\n  try: os.waitpid(p,0)\n  except OSError: pass\nprint('done')\"",
    });
    expect(r.stdout).toContain("fork blocked");
  }, 60_000);

  it("leaves no containers behind (--rm)", async () => {
    const sb = createDockerSandbox({ workspaceRoot: wsRoot, image: IMAGE });
    await sb.exec({ command: "true" });
    const { stdout } = await execFileP("docker", ["ps", "-aq", "--filter", "ancestor=" + IMAGE]);
    expect(stdout.trim()).toBe("");
  }, 60_000);
});
