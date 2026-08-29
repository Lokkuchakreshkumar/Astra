import { spawn } from "node:child_process";
import path from "node:path";
import readline from "node:readline";

const WORKER = path.join(process.cwd(), "harness", "python", "agent_worker.py");
const PYTHON = path.join(process.cwd(), "harness", "python", ".venv", "bin", "python");
const VENV_BIN = path.dirname(PYTHON);

/**
 * OpenHands runtime adapter — spawns the SDK worker and normalizes its
 * JSONL event stream into an async iterator. Policy checks are answered
 * through onPolicyCheck (our Policy Engine, on this side of the boundary).
 */
export const openhandsRuntime = {
  id: "openhands",

  async *runTask({ task, model, workspace, mcp_config, session, signal, onPolicyCheck }) {
    const child = spawn(PYTHON, [WORKER], {
      cwd: workspace,
      // Put the harness venv first on PATH: the agent's terminal then gets a
      // python3 with pandas/openpyxl/python-docx/pypdf for office documents.
      env: { ...process.env, PATH: `${VENV_BIN}:${process.env.PATH}` },
      stdio: ["pipe", "pipe", "pipe"],
    });
    child.stdin.write(JSON.stringify({ task, model, mcp_config: mcp_config || undefined, session: session || undefined }) + "\n");

    const stderrChunks = [];
    child.stderr.on("data", (chunk) => stderrChunks.push(chunk));
    const kill = () => child.kill("SIGTERM");
    signal?.addEventListener("abort", kill);

    const rl = readline.createInterface({ input: child.stdout });
    try {
      for await (const line of rl) {
        if (!line.trim()) continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === "policy_check") {
          const decision = (await onPolicyCheck?.(event)) ?? { decision: "allow" };
          child.stdin.write(JSON.stringify(decision) + "\n");
          continue;
        }
        yield event;
      }
    } finally {
      rl.close();
      signal?.removeEventListener("abort", kill);
      child.kill("SIGTERM");
    }

    const code = await new Promise((resolve) => child.on("close", resolve));
    if (code !== 0 && !signal?.aborted) {
      const tail = Buffer.concat(stderrChunks).toString("utf8").slice(-800).trim();
      throw new Error(tail || `Agent worker exited with code ${code}`);
    }
  },
};
