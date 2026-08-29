import { getHarness } from "@/lib/harness/server";

// GET /api/harness/tasks/[id] — task detail with trace spans + invocations.
export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const harness = await getHarness();
    const ws = harness.workspace.workspaceId;
    const task = await harness.store.get("tasks", ws, id);
    if (!task) return Response.json({ error: { code: "TASK_NOT_FOUND", message: "Task not found." } }, { status: 404 });
    const invocations = await harness.store.list("tool_invocations", ws, (i) => i.taskId === id);
    const spans = await harness.tracer.listTrace(ws, id);
    const artifacts = await harness.store.list("artifacts", ws, (a) => a.taskId === id);
    const state = await store_getState(harness, ws, id);
    return Response.json({
      task,
      invocations: invocations.map((i) => ({
        id: i.id, tool: i.tool, state: i.state, startedAt: i.startedAt, endedAt: i.endedAt,
        policyDecisionId: i.policyDecisionId, approvalId: i.approvalId, error: i.error,
      })),
      spans,
      artifacts: artifacts.map((a) => ({ id: a.id, name: a.name, mime: a.mime, sizeBytes: a.sizeBytes, version: a.version })),
      turns: state?.turns?.map((t) => ({ role: t.role, provenance: t.provenance, at: t.at, preview: (t.content ?? "").slice(0, 500) })) ?? [],
    });
  } catch (err) {
    return Response.json({ error: { code: "TASK_UNAVAILABLE", message: "Could not load task." } }, { status: 500 });
  }
}

async function store_getState(harness, ws, id) {
  return harness.store.get("agent_states", ws, id);
}
