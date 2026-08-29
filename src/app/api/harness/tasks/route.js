import { getHarness, createTaskRun } from "@/lib/harness/server";
import { rateLimitResponse } from "@/lib/harness/net/http-hardening";
import { z } from "zod";

const createTaskSchema = z.strictObject({
  input: z.string().min(1).max(32 * 1024),
  sessionId: z.string().max(40).optional(),
  model: z.string().max(200).default("auto"),
  privacyClass: z.enum(["public", "internal", "confidential"]).default("internal"),
});

// GET /api/harness/tasks — recent tasks with status, duration, tool count,
// artifact count, and failure state for the dashboard list.
export async function GET() {
  try {
    const harness = await getHarness();
    const ws = harness.workspace.workspaceId;
    const tasks = await harness.store.list("tasks", ws);
    const invocations = await harness.store.list("tool_invocations", ws);
    const artifacts = await harness.store.list("artifacts", ws);
    const byTask = (list, id) => list.filter((x) => x.taskId === id);
    tasks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return Response.json({
      tasks: tasks.slice(0, 50).map((t) => ({
        id: t.id,
        sessionId: t.sessionId,
        title: t.title,
        state: t.state,
        createdAt: t.createdAt,
        durationMs: t.startedAt && t.endedAt ? new Date(t.endedAt) - new Date(t.startedAt) : null,
        toolCalls: byTask(invocations, t.id).length,
        artifacts: byTask(artifacts, t.id).length,
        error: t.error,
      })),
    });
  } catch (err) {
    return Response.json({ error: { code: "TASKS_UNAVAILABLE", message: "Could not load tasks." } }, { status: 500 });
  }
}

// POST /api/harness/tasks — create + run a task; SSE stream of lifecycle
// events (state, turns, tool decisions, completion).
export async function POST(request) {
  const limited = rateLimitResponse(request.headers.get("x-astra-actor") ?? "operator");
  if (limited) return limited;
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "BAD_JSON", message: "Invalid JSON body." } }, { status: 400 });
  }
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "TASK_INPUT_INVALID", message: "Task input failed validation.", details: parsed.error.issues.map((i) => i.message) } },
      { status: 400 }
    );
  }

  const harness = await getHarness();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (obj) => {
        if (closed) return;
        try {
          const payload = { kind: obj.type ?? obj.kind, type: obj.type ?? obj.kind, ...obj };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Client disconnected
        }
      };

      try {
        const { runtime, task, session } = await createTaskRun(harness, {
          ...parsed.data,
          onEvent: (event) => send(event),
        });

        const { task: done, state } = await runtime.runTask({
          taskId: task.id,
          workspaceId: harness.workspace.workspaceId,
          signal: request.signal,
        });
        const finalText = [...state.turns].reverse().find((t) => t.role === "assistant")?.content ?? "";
        send({
          kind: "task.done",
          type: "task.done",
          taskId: done.id,
          state: done.state,
          error: done.error,
          result: finalText.slice(0, 4000),
          budgetUsage: state.budgetUsage,
        });
      } catch (err) {
        send({ kind: "task.error", type: "task.error", error: String(err?.message ?? err).slice(0, 500) });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {}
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
