import { getHarness } from "@/lib/harness/server";

// GET /api/harness/tools — registered tool manifests (metadata for policy/UI).
export async function GET() {
  try {
    const harness = await getHarness();
    const tools = harness.registry.list().map((m) => ({
      name: m.name,
      version: m.version,
      description: m.description,
      risk: m.risk,
      permissions: m.permissions,
      network: m.network,
      idempotent: m.idempotent,
      timeoutMs: m.timeoutMs,
    }));
    return Response.json({ tools, sandbox: harness.sandbox ? harness.sandbox.kind : null });
  } catch (err) {
    return Response.json({ error: { code: "TOOLS_UNAVAILABLE", message: "Could not load tools." } }, { status: 500 });
  }
}
