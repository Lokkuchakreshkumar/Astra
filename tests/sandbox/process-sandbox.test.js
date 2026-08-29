import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createProcessSandbox, hasPrlimit } from "@/lib/harness/sandbox/process-sandbox.js";
import { createSandbox, probeSandboxBackends } from "@/lib/harness/sandbox/index.js";

let wsRoot;
beforeEach(() => {
  wsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "astra-sbx-"));
});
afterEach(() => fs.rmSync(wsRoot, { recursive: true, force: true }));

describe("process sandbox (Phase 08 acceptance)", () => {
  it("runs commands, captures stdout/stderr/exit code", async () => {
    const sb = createProcessSandbox({ workspaceRoot: wsRoot });
    const r = await sb.exec({ command: "echo hello; echo err 1>&2; exit 3" });
    expect(r.stdout.trim()).toBe("hello");
    expect(r.stderr.trim()).toBe("err");
    expect(r.exitCode).toBe(3);
    expect(r.timedOut).toBe(false);
    expect(r.backend).toBe("process");
  });

  it("terminates infinite loops (wall-time kill)", async () => {
    const sb = createProcessSandbox({ workspaceRoot: wsRoot, limits: { wallTimeMs: 10_000 } });
    const started = Date.now();
    const r = await sb.exec({ command: "python3 -c 'while True: pass'", timeoutMs: 1500 });
    expect(r.timedOut).toBe(true);
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 15_000);

  it("contains memory abuse", async () => {
    const sb = createProcessSandbox({ workspaceRoot: wsRoot, limits: { memoryMb: 128 } });
    const r = await sb.exec({
      command: "python3 -c \"x=[]\nfor i in range(200): x.append(bytearray(10**7))\nprint('allocated')\"",
    });
    expect(r.exitCode).not.toBe(0); // MemoryError or kill — never "allocated"
    expect(r.stdout).not.toContain("allocated");
    // Proof the interpreter really started and hit the limit (not a spawn failure):
    expect(r.spawnError).toBeNull();
    expect(r.stderr).toContain("MemoryError");
  }, 20_000);

  it("scrubs host environment (no secrets enter the sandbox)", async () => {
    process.env.ASTRA_TEST_SECRET_MARKER = "super-secret-value";
    const sb = createProcessSandbox({ workspaceRoot: wsRoot });
    const r = await sb.exec({ command: "env" });
    expect(r.stdout).not.toContain("ASTRA_TEST_SECRET_MARKER");
    expect(r.stdout).not.toContain("super-secret-value");
    expect(r.stdout).not.toMatch(/OPENROUTER|API_KEY/);
    delete process.env.ASTRA_TEST_SECRET_MARKER;
  });

  it("only explicitly passed env crosses the boundary", async () => {
    const sb = createProcessSandbox({ workspaceRoot: wsRoot });
    const r = await sb.exec({ command: "echo $ALLOWED", env: { ALLOWED: "yes" } });
    expect(r.stdout.trim()).toBe("yes");
  });

  it("destroys the disposable run directory after execution", async () => {
    const sb = createProcessSandbox({ workspaceRoot: wsRoot });
    await sb.exec({ command: "pwd > /tmp/nowhere; echo done" });
    const leftovers = fs.readdirSync(wsRoot).filter((f) => f.startsWith(".sandbox-"));
    expect(leftovers).toEqual([]);
  });

  it("caps oversized output", async () => {
    const sb = createProcessSandbox({ workspaceRoot: wsRoot, limits: { maxOutputBytes: 4096 } });
    const r = await sb.exec({ command: "python3 -c \"print('x'*100000)\"" });
    expect(r.stdout.length).toBeLessThanOrEqual(4096);
    expect(r.outputTruncated).toBe(true);
  });

  it("reports pid-limit enforcement honestly (process backend: not enforced)", async () => {
    // RLIMIT_NPROC is per-UID and cannot contain a single runaway tree;
    // pid containment is a docker-backend guarantee. The result says so.
    const sb = createProcessSandbox({ workspaceRoot: wsRoot });
    const r = await sb.exec({ command: "true" });
    expect(r.processLimitEnforced).toBe(false);
  });

  it("reports network isolation honestly (process backend: not enforced)", async () => {
    const sb = createProcessSandbox({ workspaceRoot: wsRoot });
    const r = await sb.exec({ command: "true" });
    expect(r.networkIsolated).toBe(false);
  });
});

describe("sandbox factory", () => {
  it("probes backends without lying", async () => {
    const probe = await probeSandboxBackends();
    expect(typeof probe.docker).toBe("boolean");
    expect(probe.process).toBe(await hasPrlimit());
  });

  it("auto-selects a working backend and never returns a broken one", async () => {
    const sb = await createSandbox({ prefer: "auto", workspaceRoot: wsRoot });
    expect(["docker", "process"]).toContain(sb.kind);
    const r = await sb.exec({ command: "echo ok" });
    expect(r.exitCode).toBe(0);
  }, 30_000);

  it("fails closed when docker is requested but unusable", async () => {
    const probe = await probeSandboxBackends();
    if (!probe.docker) {
      await expect(createSandbox({ prefer: "docker", workspaceRoot: wsRoot })).rejects.toMatchObject({
        code: "SANDBOX_UNAVAILABLE",
      });
    } else {
      // Docker IS available: requesting it must succeed.
      const sb = await createSandbox({ prefer: "docker", workspaceRoot: wsRoot });
      expect(sb.kind).toBe("docker");
    }
  }, 30_000);
});
