/**
 * Model Router (Phase 05) — deterministic, explainable, privacy-aware
 * selection over the Model Registry.
 *
 * Hard filters (never violated): required capabilities, privacy class,
 * down-status, context-size fit. Scoring is a pure function of
 * (entry, request, policy), so identical inputs route identically.
 */
import { requiredCapabilities } from "./gateway.js";

export class ModelRouterError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

/** Rough token estimate for context-fit filtering (chars / 4 + headroom). */
export function estimateTokens(request) {
  let chars = 0;
  for (const m of request.messages) {
    for (const p of m.parts) chars += (p.text ?? "").length;
  }
  return Math.ceil(chars / 4) + (request.maxTokens ?? 1024) + 256;
}

function scoreEntry(entry, request, policy) {
  let score = 0;
  const reasons = [];

  // Cost: cheaper is better; unknown cost is neutral.
  if (entry.cost) {
    const blended = entry.cost.inputPer1kUsd + entry.cost.outputPer1kUsd;
    const points = Math.max(0, 40 - blended * 4000);
    score += points;
    reasons.push(`cost ${blended.toFixed(5)}/1k → +${points.toFixed(1)}`);
  } else {
    score += entry.locality === "local" ? 35 : 20;
    reasons.push(entry.locality === "local" ? "no usage cost (local) → +35" : "unknown cost → +20");
  }

  // Health: healthy > degraded > unknown.
  const health = { healthy: 25, degraded: 10, unknown: 5 }[entry.status] ?? 0;
  score += health;
  reasons.push(`status ${entry.status} → +${health}`);

  // NOTE: privacy is a hard filter (see routeModel), not a score — scoring
  // stays cost/health-driven so identical policy/config routes identically.

  // Capability richness is a mild tiebreaker.
  score += entry.capabilities.length;
  reasons.push(`${entry.capabilities.length} capabilities → +${entry.capabilities.length}`);

  // Operator preference hint.
  if (policy?.preferredProviders?.includes(entry.provider)) {
    score += 15;
    reasons.push("preferred provider → +15");
  }

  return { score, reasons };
}

/**
 * Route a ModelRequest to a concrete registry model.
 * @returns {{ selected, reason, candidates, fallbacks, decision }}
 */
export function routeModel(request, { registry, policy = {} } = {}) {
  if (!registry) throw new ModelRouterError("ROUTER_CONFIG", "registry is required");
  const needed = requiredCapabilities(request);
  const privacyClass = request.metadata?.privacyClass ?? "internal";
  const estTokens = estimateTokens(request);

  // Explicit model request: validate instead of selecting.
  if (request.model && request.model !== "auto") {
    const entry = registry.require(request.model); // throws MODEL_UNKNOWN
    const problems = [];
    const missingCaps = needed.filter((c) => !entry.capabilities.includes(c));
    if (missingCaps.length) problems.push(`missing capabilities: ${missingCaps.join(", ")}`);
    if (!entry.privacyClasses.includes(privacyClass)) {
      problems.push(`privacy class ${privacyClass} not permitted on ${entry.locality} model`);
    }
    if (entry.status === "down") problems.push("model is down");
    if (entry.contextSize < estTokens) problems.push(`context ${entry.contextSize} < estimated ${estTokens}`);
    if (problems.length) {
      throw new ModelRouterError(
        "MODEL_CAPABILITY_MISMATCH",
        `requested model ${entry.id} is incompatible: ${problems.join("; ")}`,
        { problems }
      );
    }
    return {
      selected: entry,
      reason: `explicit model ${entry.id} validated (capabilities ok, privacy ${privacyClass} ok)`,
      candidates: [{ id: entry.id, score: null }],
      fallbacks: [],
      decision: { kind: "explicit", privacyClass, needed },
    };
  }

  const forceLocal = policy.forceLocal === true || privacyClass === "confidential";

  const candidates = [];
  const rejected = [];
  for (const entry of registry.list()) {
    const missingCaps = needed.filter((c) => !entry.capabilities.includes(c));
    if (missingCaps.length) {
      rejected.push({ id: entry.id, why: `missing capabilities: ${missingCaps.join(", ")}` });
      continue;
    }
    if (!entry.privacyClasses.includes(privacyClass)) {
      rejected.push({ id: entry.id, why: `privacy class ${privacyClass} not permitted` });
      continue;
    }
    if (forceLocal && entry.locality !== "local") {
      rejected.push({ id: entry.id, why: "policy requires local processing" });
      continue;
    }
    if (entry.status === "down") {
      rejected.push({ id: entry.id, why: "model is down" });
      continue;
    }
    if (entry.contextSize < estTokens) {
      rejected.push({ id: entry.id, why: `context ${entry.contextSize} < estimated ${estTokens}` });
      continue;
    }
    const { score, reasons } = scoreEntry(entry, request, policy);
    candidates.push({ id: entry.id, entry, score, reasons });
  }

  if (!candidates.length) {
    throw new ModelRouterError(
      "ROUTER_NO_ELIGIBLE_MODEL",
      `no eligible model for privacy=${privacyClass} capabilities=[${needed.join(", ")}]` +
        (rejected.length ? ` — rejected: ${rejected.map((r) => `${r.id} (${r.why})`).join("; ")}` : ""),
      { rejected }
    );
  }

  // Deterministic order: score desc, then id asc.
  candidates.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const [best, ...rest] = candidates;

  return {
    selected: best.entry,
    reason: `selected ${best.id}: score ${best.score.toFixed(1)} (${best.reasons.join("; ")})`,
    candidates: candidates.map(({ id, score, reasons, entry }) => ({
      id,
      score,
      reasons,
      locality: entry.locality,
      provider: entry.provider,
    })),
    fallbacks: rest.map((c) => c.entry),
    rejected,
    decision: { kind: "auto", privacyClass, needed, estTokens },
  };
}

/**
 * Route and return a gateway-bound request copy with the concrete model id
 * stamped in. The routing decision is returned for the trace.
 */
export function routeRequest(request, ctx) {
  const routing = routeModel(request, ctx);
  return {
    request: { ...request, model: routing.selected.id },
    routing: {
      model: routing.selected.id,
      reason: routing.reason,
      fallbacks: routing.fallbacks.map((f) => f.id),
      decision: routing.decision,
    },
  };
}
