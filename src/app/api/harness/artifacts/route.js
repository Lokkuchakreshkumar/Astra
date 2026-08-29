import { getHarness } from "@/lib/harness/server";

// GET /api/harness/artifacts — artifact list for the workspace.
export async function GET() {
  try {
    const harness = await getHarness();
    const artifacts = await harness.artifactStore.list({ workspaceId: harness.workspace.workspaceId });
    return Response.json({
      artifacts: artifacts.map((a) => ({
        id: a.id, name: a.name, mime: a.mime, sizeBytes: a.sizeBytes,
        version: a.version, retention: a.retention, taskId: a.taskId, createdAt: a.createdAt,
      })),
    });
  } catch (err) {
    return Response.json({ error: { code: "ARTIFACTS_UNAVAILABLE", message: "Could not load artifacts." } }, { status: 500 });
  }
}
