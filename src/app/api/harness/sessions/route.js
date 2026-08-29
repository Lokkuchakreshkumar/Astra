import { getHarness } from "@/lib/harness/server";

// GET /api/harness/sessions — session list for the sidebar.
export async function GET() {
  try {
    const harness = await getHarness();
    const sessions = await harness.store.list("sessions", harness.workspace.workspaceId);
    sessions.sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
    return Response.json({
      workspace: { id: harness.workspace.workspaceId, slug: harness.workspace.slug, displayName: harness.workspace.displayName },
      sessions: sessions.map((s) => ({
        id: s.id,
        title: s.title,
        state: s.state,
        taskCount: s.taskIds.length,
        lastActiveAt: s.lastActiveAt,
      })),
    });
  } catch (err) {
    return Response.json({ error: { code: "SESSIONS_UNAVAILABLE", message: "Could not load sessions." } }, { status: 500 });
  }
}
