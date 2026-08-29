import { getHarness } from "@/lib/harness/server";

// GET /api/harness/models — model registry with capabilities, availability,
// limits, and local/remote indicators for the model selector.
export async function GET() {
  try {
    const harness = await getHarness();
    const models = harness.modelRegistry.list().map((m) => ({
      id: m.id,
      provider: m.provider,
      displayName: m.displayName,
      locality: m.locality,
      capabilities: m.capabilities,
      contextSize: m.contextSize,
      privacyClasses: m.privacyClasses,
      status: m.status,
      cost: m.cost,
    }));
    return Response.json({ models, default: models[0]?.id ?? null });
  } catch (err) {
    return Response.json({ error: { code: "MODELS_UNAVAILABLE", message: "Could not load models." } }, { status: 500 });
  }
}
