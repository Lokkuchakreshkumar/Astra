import { getHarness } from "@/lib/harness/server";
import { z } from "zod";

const decideSchema = z.strictObject({
  approve: z.boolean(),
  reason: z.string().max(500).default(""),
});

// POST /api/harness/approvals/[id] — operator decision on an approval.
export async function POST(request, { params }) {
  const { id } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "BAD_JSON", message: "Invalid JSON body." } }, { status: 400 });
  }
  const parsed = decideSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: { code: "DECISION_INVALID", message: "Decision failed validation." } }, { status: 400 });
  }
  try {
    const harness = await getHarness();
    const result = await harness.approvals.decide({
      workspaceId: harness.workspace.workspaceId,
      approvalId: id,
      decidedBy: harness.actorId,
      approve: parsed.data.approve,
      reason: parsed.data.reason,
    });
    harness.audit.append(
      {
        actorId: harness.actorId, workspaceId: harness.workspace.workspaceId,
        kind: "approval", action: parsed.data.approve ? "approval.approved" : "approval.rejected",
        target: id, decision: parsed.data.approve ? "allow" : "deny", reason: parsed.data.reason || null,
      },
      { swallowErrors: true }
    );
    return Response.json({ approval: result });
  } catch (err) {
    const status = err?.code === "APPROVAL_NOT_FOUND" ? 404 : err?.code === "APPROVAL_ALREADY_DECIDED" ? 409 : 400;
    return Response.json({ error: { code: err?.code ?? "APPROVAL_DECIDE_FAILED", message: String(err?.message ?? err).slice(0, 300) } }, { status });
  }
}
