import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getAgentRuntime } from "@/lib/harness/runtime";
import { evaluateToolCall } from "@/lib/harness/policy";
import { writeAudit } from "@/lib/harness/audit";
import { toTraceEntry } from "@/lib/harness/trace";
import { getGlobalBroadcaster } from "@/lib/harness/events/broadcaster";

const execFileP = promisify(execFile);

// File-state checkpointing (claude-code-style rewind): every run brackets the
// session workspace with git commits, so `git log` in the workspace gives a
// per-run before/after you can reset to. Best-effort; never blocks a run.
async function gitCheckpoint(workspace, message) {
  if (process.env.AGENT_GIT_CHECKPOINTS === "false") return;
  try {
    await execFileP("git", ["init", "-q"], { cwd: workspace });
    await execFileP("git", ["add", "-A"], { cwd: workspace });
    await execFileP(
      "git",
      ["-c", "user.email=astra@local", "-c", "user.name=astra-harness", "commit", "-qm", message, "--allow-empty"],
      { cwd: workspace }
    );
  } catch {
    /* checkpoints must never break a run */
  }
}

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
  const { task, model, session, history, mcp_config, attachments } = body ?? {};
  if (!task || typeof task !== "string" || !task.trim()) {
    return Response.json({ error: "task is required." }, { status: 400 });
  }

  const runId = crypto.randomUUID().slice(0, 8);
  const broadcaster = getGlobalBroadcaster();

  // Broadcast chat run started to Workbench
  broadcaster.emit({
    type: "task.created",
    category: "task",
    severity: "info",
    taskId: runId,
    sessionId: session,
    title: task.slice(0, 80),
    model,
    message: `Chat task started: "${task.slice(0, 60)}"`,
  });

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

  // If user attached files, write them directly into the workspace.
  // Binary files arrive as base64 data URLs — decode back to real bytes,
  // otherwise the agent gets a corrupted file (writing the data URL or a
  // text-decoded binary as-is destroys xlsx/pdf/docx).
  if (Array.isArray(attachments) && attachments.length > 0) {
    for (const att of attachments) {
      if (att && typeof att.name === "string") {
        const safeName = path.basename(att.name);
        if (safeName && att.content != null) {
          try {
            const raw = String(att.content);
            const dataUrl = /^data:([^;]+);base64,(.+)$/s.exec(raw);
            if (att.encoding === "base64" || dataUrl) {
              fs.writeFileSync(
                path.join(workspace, safeName),
                Buffer.from(dataUrl ? dataUrl[2] : raw, "base64")
              );
            } else {
              fs.writeFileSync(path.join(workspace, safeName), raw);
            }
          } catch {}
        }
      }
    }
  }

  let fullTask = task.trim();
  if (Array.isArray(attachments) && attachments.length > 0) {
    const fileList = attachments.map((a) => (typeof a === "string" ? a : a.name)).filter(Boolean).join(", ");
    if (fileList) {
      fullTask += `\n\n[Attached files available in your workspace: ${fileList}]`;
    }
    // Document tooling hint: the workspace python can read office files —
    // steer the agent away from hunting for xlsx2csv/libreoffice.
    fullTask +=
      "\n\n[Document tooling: `python3` on PATH has pandas, openpyxl, xlrd, python-docx and pypdf. " +
      "Read Excel/CSV/Word/PDF with short python3 scripts, e.g. " +
      "python3 -c \"import pandas as pd; print(pd.read_excel('file.xlsx', sheet_name=None).to_string())\". " +
      "Do NOT try xlsx2csv, libreoffice or cat on binary files.]";
    // RAG: index the attachments and inject the grounded knowledge-base answer
    // (exact spreadsheet answers are computed deterministically in the service).
    try {
      const { uploadAttachments, queryKnowledgeBase, ragContextBlock } = await import("@/lib/rag-service");
      const docIds = await uploadAttachments(attachments);
      const rag = await queryKnowledgeBase(task.trim(), docIds.length ? docIds : undefined);
      const block = ragContextBlock(rag);
      if (block) {
        fullTask += `\n\n${block}`;
      }
    } catch {
      // RAG must never break the agent path
    }
  }

  if (Array.isArray(history) && history.length) {
    const transcript = history
      .filter((t) => t && typeof t.content === "string" && (t.role === "user" || t.role === "assistant"))
      .slice(-6)
      .map((t) => `${t.role === "user" ? "USER" : "ASSISTANT"}: ${t.content.slice(0, 300)}`)
      .join("\n");
    if (transcript) {
      fullTask = `Conversation so far:\n${transcript}\n\nContinue from this conversation. Files from earlier turns may already exist in your working directory.\n\nNew task: ${fullTask}`;
    }
  }

  writeAudit(runId, { kind: "task", task: fullTask.slice(0, 500), model: model ?? null, session: session ?? null, mcp: Boolean(mcp_config) });

  // Inject active MCP capabilities so the model knows its browser tools are live
  if (mcp_config && (mcp_config.chrome_devtools || mcp_config.devtools)) {
    fullTask += `\n\n[Active Tool Suite: Chrome DevTools MCP is CONNECTED and ready. You have direct access to browser tools: \`navigate_page\`, \`new_page\`, \`close_page\`, \`select_page\`, \`list_pages\`, \`click\`, \`hover\`, \`fill\`, \`fill_form\`, \`type_text\`, \`press_key\`, \`take_snapshot\`, \`take_screenshot\`, \`evaluate_script\`, \`list_console_messages\`, \`list_network_requests\`, \`lighthouse_audit\`, etc. For web navigation, checking tabs, or DOM inspection, invoke these tools directly instead of bash.]`;
  }

  // Instruct the agent to think step-by-step and state its reasoning and plan.
  fullTask += "\n\nBefore calling any tool, think step-by-step and clearly explain your reasoning and plan.";

  const runtime = getAgentRuntime();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (entry) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(entry)}\n\n`));
      // SSE-comment heartbeat keeps the connection (and any proxies) alive
      // during long tool executions; clients ignore non-data lines.
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": hb\n\n"));
        } catch { }
      }, 15000);
      try {
        await gitCheckpoint(workspace, `astra: before run ${runId}`);
        send({ kind: "status", status: "started", runId, workspace: `harness/workspaces/${runId}` });
        for await (const event of runtime.runTask({
          task: fullTask,
          model,
          workspace,
          mcp_config,
          session,
          signal: request.signal,
          onPolicyCheck: async (check) => {
            const decision = evaluateToolCall(check);
            // The worker echoes the verdict as policy_decision — we only audit.
            writeAudit(runId, {
              kind: "policy",
              tool: check.tool,
              allow: decision.decision === "allow",
              reason: decision.reason ?? null,
              args: check.args,
              risk: check.risk,
            });
            broadcaster.emit({
              type: "tool.decision",
              category: "policy",
              severity: decision.decision === "allow" ? "success" : "error",
              taskId: runId,
              sessionId: session,
              tool: check.tool,
              decision: decision.decision,
              reason: decision.reason ?? null,
              risk: check.risk,
              message: `Policy decision for ${check.tool}: ${decision.decision.toUpperCase()}${decision.reason ? ` — ${decision.reason}` : ""}`,
            });
            return decision;
          },
        })) {
          const entry = toTraceEntry(event);
          // CoT and streamed deltas never touch the audit ledger.
          if (entry.kind !== "thought" && entry.kind !== "message_delta") writeAudit(runId, entry);

          if (entry.kind === "tool_call") {
            broadcaster.emit({
              type: "tool.proposed",
              category: "tool",
              severity: "info",
              taskId: runId,
              sessionId: session,
              tool: entry.tool,
              args: entry.args,
              message: `Tool proposed: ${entry.tool}`,
            });
          } else if (entry.kind === "observation") {
            broadcaster.emit({
              type: "tool.end",
              category: "tool",
              severity: entry.status === "failed" ? "error" : "success",
              taskId: runId,
              sessionId: session,
              tool: entry.tool,
              durationMs: entry.durationMs,
              output: entry.output,
              message: `Tool '${entry.tool}' executed: ${String(entry.output ?? "").slice(0, 150)}`,
            });
          } else if (entry.kind === "thought") {
            broadcaster.emit({
              type: "turn.thought",
              category: "turn",
              severity: "info",
              taskId: runId,
              sessionId: session,
              thought: entry.thought,
              message: `Thinking: ${String(entry.thought ?? "").slice(0, 150)}`,
            });
          } else if (entry.kind === "status") {
            broadcaster.emit({
              type: "task.state",
              category: "task",
              severity: "info",
              taskId: runId,
              sessionId: session,
              state: entry.status,
              message: `Chat task status: ${entry.status}`,
            });
          } else if (entry.kind === "done") {
            broadcaster.emit({
              type: "task.done",
              category: "task",
              severity: "success",
              taskId: runId,
              sessionId: session,
              message: `Chat task run ${runId} completed`,
            });
          }

          send(entry);
        }
        await gitCheckpoint(workspace, `astra: after run ${runId}`);
      } catch (err) {
        const entry = { kind: "error", error: String(err.message ?? err).slice(0, 800) };
        writeAudit(runId, entry);
        broadcaster.emit({
          type: "task.error",
          category: "task",
          severity: "error",
          taskId: runId,
          sessionId: session,
          message: `Chat task error: ${String(err.message ?? err).slice(0, 500)}`,
        });
        send(entry);
      } finally {
        clearInterval(heartbeat);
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
