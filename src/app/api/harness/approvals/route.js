import { getHarness } from "@/lib/harness/server";
import { z } from "zod";

// GET /api/harness/approvals — pending approval requests for the operator.
export async function GET() {
  try {
    const harness = await getHarness();
    const pending = await harness.approvals.listPending({ workspaceId: harness.workspace.workspaceId });
    return Response.json({
      approvals: pending.map((a) => ({
        id: a.id,
        taskId: a.taskId,
        action: a.action,
        risk: a.risk,
        preview: a.preview,
        createdAt: a.createdAt,
        expiresAt: a.expiresAt,
      })),
    });
  } catch (err) {
    return Response.json({ error: { code: "APPROVALS_UNAVAILABLE", message: "Could not load approvals." } }, { status: 500 });
  }
}
