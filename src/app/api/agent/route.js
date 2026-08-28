import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getAgentRuntime } from "../../../lib/harness/runtime/index.js";
import { evaluateToolCall } from "../../../lib/harness/policy.js";
import { writeAudit } from "../../../lib/harness/audit.js";
import { toTraceEntry } from "../../../lib/harness/trace.js";
import { sanitizeText } from "../../../lib/harness/firewall/sanitizer.js";

// POST { task, model? } → SSE stream of safe trace entries from the agent run.
// Every tool call passes the Policy Engine before execution; everything is
// written to the audit ledger. Chain-of-thought never crosses the boundary.
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const { task, model, session, history, mcp_config, attachments, firewallMode = "balanced", policyPreset = "standard" } = body ?? {};
  if (!task || typeof task !== "string" || !task.trim()) {
    return Response.json({ error: "task is required." }, { status: 400 });
  }

  const runId = crypto.randomUUID().slice(0, 8);
  // Runs in one chat session share a workspace, so files persist across
  // agent turns; the transcript below gives the agent textual memory.
  const workspace = session
    ? path.join(
        process.cwd(),
        "harness",
        "workspaces",
        "sessions",
        String(session).replace(/[^a-zA-Z0-9-]/g, "").slice(0, 8) || "default"
      )
    : path.join(process.cwd(), "harness", "workspaces", runId);
  fs.mkdirSync(workspace, { recursive: true });

  // 1. Sanitize incoming task prompt through Context Privacy Firewall (SIH26171)
  const firewallResult = sanitizeText(task.trim(), { mode: firewallMode });
  let fullTask = firewallResult.sanitizedText;

  // If user attached files, write them directly into the workspace and scan content
  if (Array.isArray(attachments) && attachments.length > 0) {
    for (const att of attachments) {
      if (att && typeof att.name === "string") {
        const safeName = path.basename(att.name);
        if (safeName && att.content != null) {
          try {
            fs.writeFileSync(path.join(workspace, safeName), String(att.content));
          } catch {}
        }
      }
    }
    const fileList = attachments.map((a) => (typeof a === "string" ? a : a.name)).filter(Boolean).join(", ");
    if (fileList) {
      fullTask += `\n\n[Attached files available in your workspace: ${fileList}]`;
    }
  }

  if (Array.isArray(history) && history.length) {
    const transcript = history
      .filter((t) => t && typeof t.content === "string" && (t.role === "user" || t.role === "assistant"))
      .slice(-6)
      .map((t) => {
        const sanitizedTurn = sanitizeText(t.content.slice(0, 300), { mode: firewallMode }).sanitizedText;
        return `${t.role === "user" ? "USER" : "ASSISTANT"}: ${sanitizedTurn}`;
      })
      .join("\n");
    if (transcript) {
      fullTask = `Conversation so far:\n${transcript}\n\nContinue from this conversation. Files from earlier turns may already exist in your working directory.\n\nNew task: ${fullTask}`;
    }
  }

  writeAudit(runId, {
    kind: "task",
    task: fullTask.slice(0, 500),
    model: model ?? null,
    session: session ?? null,
    mcp: Boolean(mcp_config),
    firewall: {
      redactions: firewallResult.stats.totalRedactions,
      mode: firewallMode,
    },
  });

  // Inject active MCP capabilities so the model knows its browser tools are live
  if (mcp_config && (mcp_config.chrome_devtools || mcp_config.devtools)) {
    fullTask += `\n\n[Active Tool Suite: Chrome DevTools MCP is CONNECTED and ready. You have direct access to browser tools: \`navigate_page\`, \`new_page\`, \`close_page\`, \`select_page\`, \`list_pages\`, \`click\`, \`hover\`, \`fill\`, \`fill_form\`, \`type_text\`, \`press_key\`, \`take_snapshot\`, \`take_screenshot\`, \`evaluate_script\`, \`list_console_messages\`, \`list_network_requests\`, \`lighthouse_audit\`, etc. For web navigation, checking tabs, or DOM inspection, invoke these tools directly instead of bash.]`;
  }

  // Instruct the agent to think step-by-step and respect sanitized context tokens.
  fullTask += "\n\nBefore calling any tool, think step-by-step and clearly explain your reasoning and plan. Note: [SECRET_*] and [PII_*] tokens represent opaque sensitive data protected by the Astra Context Firewall.";

  const runtime = getAgentRuntime();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (entry) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(entry)}\n\n`));
      try {
        send({ kind: "status", status: "started", runId, workspace: `harness/workspaces/${runId}` });

        // Emit firewall status if any redactions took place
        if (firewallResult.isSanitized) {
          send({
            kind: "firewall",
            sanitized: true,
            mode: firewallMode,
            detectionsCount: firewallResult.stats.totalRedactions,
            categories: firewallResult.detections.map((d) => d.category),
          });
        }

        for await (const event of runtime.runTask({
          task: fullTask,
          model,
          workspace,
          mcp_config,
          signal: request.signal,
          onPolicyCheck: async (check) => {
            const decision = evaluateToolCall({
              tool: check.tool,
              args: check.args,
              preset: policyPreset,
              workspaceRoot: workspace,
            });
            const allow = decision.decision === "allow";
            // The worker echoes the verdict as policy_decision — we only audit.
            writeAudit(runId, {
              kind: "policy",
              tool: check.tool,
              allow,
              decision: decision.decision,
              reason: decision.reason ?? null,
              args: check.args,
              risk: decision.risk || check.risk,
              rule: decision.rule ?? null,
              preset: policyPreset,
            });
            return {
              decision: allow ? "allow" : "deny",
              reason: decision.reason || (allow ? undefined : "Denied by Astra Policy Engine"),
            };
          },
        })) {
          const entry = toTraceEntry(event);

          // Sanitize observation output if it contains sensitive tokens
          if (entry.kind === "observation" && typeof entry.content === "string") {
            const sanitizedObs = sanitizeText(entry.content, { mode: firewallMode });
            entry.content = sanitizedObs.sanitizedText;
          }

          if (entry.kind !== "thought") writeAudit(runId, entry); // CoT never persisted
          send(entry);
        }
      } catch (err) {
        const entry = { kind: "error", error: String(err.message ?? err).slice(0, 800) };
        writeAudit(runId, entry);
        send(entry);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
