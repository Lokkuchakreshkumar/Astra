import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createToolRegistry } from "@/lib/harness/tools/registry.js";
import { registerCodeTools } from "@/lib/harness/tools/code.js";
import { createProcessSandbox } from "@/lib/harness/sandbox/process-sandbox.js";

let wsRoot, registry, exec;

beforeEach(() => {
  wsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "astra-code-"));
  registry = createToolRegistry();
  registerCodeTools(registry, { sandbox: createProcessSandbox({ workspaceRoot: wsRoot }) });
  exec = registry.executor(() => ({}));
});
afterEach(() => fs.rmSync(wsRoot, { recursive: true, force: true }));

describe("code.exec tool", () => {
  it("manifest obligations: sandbox-only execution, network allowlist, audited", () => {
    const m = registry.list().find((x) => x.name === "code.exec");
    expect(m.network).toBe("allowlist");
    expect(m.permissions).toContain("code:exec");
    expect(m.risk).toBe("medium");
  });

  it("executes and reports structured results", async () => {
    const r = await exec.execute({ tool: "code.exec@1.0.0", args: { command: "echo hi && exit 0" } }, {});
    const out = JSON.parse(r.resultInline);
    expect(out.exitCode).toBe(0);
    expect(out.stdout.trim()).toBe("hi");
    expect(out.backend).toBe("process");
  });

  it("args validation rejects empty commands before execution", async () => {
    await expect(exec.execute({ tool: "code.exec@1.0.0", args: { command: "" } }, {})).rejects.toMatchObject({
      code: "TOOL_ARGS_INVALID",
    });
  });
});
