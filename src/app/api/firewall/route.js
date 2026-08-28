import { sanitizeText, unmaskText, POLICY_MODES } from "../../../lib/harness/firewall/sanitizer.js";
import { FIREWALL_RULES } from "../../../lib/harness/firewall/rules.js";

// GET /api/firewall — Inspect firewall rules and policy presets
export async function GET() {
  return Response.json({
    status: "active",
    engine: "Astra On-Device Context Privacy Firewall (SIH26171)",
    modes: Object.values(POLICY_MODES),
    totalRules: FIREWALL_RULES.length,
    categories: ["SECRET", "PII", "INFRASTRUCTURE"],
    rules: FIREWALL_RULES.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      subcategory: r.subcategory,
      severity: r.severity,
      description: r.description,
      aliasPrefix: r.aliasPrefix,
    })),
  });
}

// POST /api/firewall — Scan and sanitize text via Context Firewall
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { text, mode = "balanced", categories, scanEntropy, testUnmask = false } = body || {};

  if (typeof text !== "string") {
    return Response.json({ error: "text field is required and must be a string" }, { status: 400 });
  }

  const result = sanitizeText(text, {
    mode,
    enabledCategories: categories,
    scanEntropy,
  });

  let unmasked = null;
  if (testUnmask) {
    unmasked = unmaskText(result.sanitizedText, result.vault);
  }

  return Response.json({
    originalLength: text.length,
    sanitizedLength: result.sanitizedText.length,
    isSanitized: result.isSanitized,
    mode: result.mode,
    sanitizedText: result.sanitizedText,
    detections: result.detections,
    stats: result.stats,
    unmaskedMatch: testUnmask ? unmasked === text : undefined,
  });
}
