import { getHarness } from "@/lib/harness/server";

// GET /api/harness/policies — the active policy rule set (read-only view).
export async function GET() {
  try {
    const harness = await getHarness();
    return Response.json({
      defaultEffect: harness.policyEngine.defaultEffect,
      rules: harness.policyEngine.listRules().map((r) => ({
        id: r.id, description: r.description, effect: r.effect,
        emergency: r.emergency, priority: r.priority, enabled: r.enabled, reason: r.reason,
      })),
    });
  } catch (err) {
    return Response.json({ error: { code: "POLICIES_UNAVAILABLE", message: "Could not load policies." } }, { status: 500 });
  }
}
