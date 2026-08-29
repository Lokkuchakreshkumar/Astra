/**
 * Resource Monitoring (Phase 30) — budget model, charging, soft warnings,
 * hard stops. Budgets live in the store and tie every charge to
 * workspace/scope ids; overruns fail closed (BUDGET_EXCEEDED).
 */
import { ulid } from "ulid";
import { resourceBudgetSchema } from "../contracts/observability.js";

export class BudgetError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export const COLLECTION = "resource_budgets";

const DIMENSION_MAP = {
  tokens: "maxTokens",
  costUsd: "maxCostUsd",
  wallMs: "maxWallMs",
  toolCalls: "maxToolCalls",
  sandboxCpuMs: "maxSandboxCpuMs",
  sandboxMemMb: "maxSandboxMemMb",
  egressBytes: "maxEgressBytes",
  artifactsBytes: "maxArtifactsBytes",
};

const SOFT_WARN_RATIO = 0.8;

export function createBudgetService({ store, clock = () => new Date(), onEvent = () => {} }) {
  const now = () => clock().toISOString();
  // Warn-once per (budget, dimension) so soft warnings don't spam.
  const warned = new Set();

  async function create({ workspaceId, scope, scopeId, limits = {}, hardStop = true }) {
    const doc = resourceBudgetSchema.parse({
      id: ulid(),
      v: 1,
      workspaceId,
      scope,
      scopeId,
      limits: {
        maxTokens: null, maxCostUsd: null, maxWallMs: null, maxToolCalls: null,
        maxSandboxCpuMs: null, maxSandboxMemMb: null, maxEgressBytes: null, maxArtifactsBytes: null,
        ...limits,
      },
      usage: {
        tokens: 0, costUsd: 0, wallMs: 0, toolCalls: 0,
        sandboxCpuMs: 0, sandboxMemMb: 0, egressBytes: 0, artifactsBytes: 0,
      },
      hardStop,
      createdAt: now(),
      updatedAt: now(),
    });
    await store.put(COLLECTION, workspaceId, doc);
    return doc;
  }

  async function get({ workspaceId, budgetId }) {
    return store.get(COLLECTION, workspaceId, budgetId);
  }

  async function findFor({ workspaceId, scope, scopeId }) {
    const all = await store.list(COLLECTION, workspaceId, (b) => b.scope === scope && b.scopeId === scopeId);
    return all[0] ?? null;
  }

  /**
   * Charge `amount` to a dimension. Returns the updated budget.
   * Throws BUDGET_EXCEEDED when a hard limit would be crossed (fail closed);
   * soft warnings fire once per dimension at 80%.
   */
  async function charge({ workspaceId, budgetId, dimension, amount }) {
    if (!(dimension in DIMENSION_MAP)) throw new BudgetError("BUDGET_DIMENSION_UNKNOWN", `unknown dimension ${dimension}`);
    if (typeof amount !== "number" || amount < 0 || !Number.isFinite(amount)) {
      throw new BudgetError("BUDGET_AMOUNT_INVALID", "charge amount must be a non-negative number");
    }
    const limitKey = DIMENSION_MAP[dimension];
    let result = null;
    await store.update(COLLECTION, workspaceId, budgetId, (doc) => {
      if (!doc) throw new BudgetError("BUDGET_NOT_FOUND", "budget not found");
      const limit = doc.limits[limitKey];
      const next = (doc.usage[dimension] ?? 0) + amount;
      if (limit !== null && next > limit && doc.hardStop) {
        throw new BudgetError(
          "BUDGET_EXCEEDED",
          `budget exceeded: ${dimension} ${next} > ${limit}`,
          { dimension, usage: next, limit }
        );
      }
      doc.usage[dimension] = next;
      doc.updatedAt = now();
      result = { doc, limit, next };
      return doc;
    });
    const { doc, limit, next } = result;
    if (limit !== null && next >= SOFT_WARN_RATIO * limit && next <= limit) {
      const key = `${budgetId}:${dimension}`;
      if (!warned.has(key)) {
        warned.add(key);
        onEvent({ type: "budget.soft_warning", workspaceId, budgetId, dimension, usage: next, limit });
      }
    }
    if (limit !== null && next > limit && !doc.hardStop) {
      onEvent({ type: "budget.exceeded_soft", workspaceId, budgetId, dimension, usage: next, limit });
    }
    return doc;
  }

  /** Map a closed trace span to budget charges (model/tool/sandbox dims). */
  async function chargeFromSpan({ workspaceId, scope, scopeId, span }) {
    const budget = await findFor({ workspaceId, scope, scopeId });
    if (!budget) return null;
    const charges = [];
    if (span.kind === "model") {
      const tokens = (span.attrs.inputTokens ?? 0) + (span.attrs.outputTokens ?? 0);
      if (tokens) charges.push([ "tokens", tokens ]);
    }
    if (span.kind === "tool") charges.push(["toolCalls", 1]);
    if (span.kind === "sandbox" && span.attrs.durationMs) charges.push(["sandboxCpuMs", span.attrs.durationMs]);
    if (span.durationMs) charges.push(["wallMs", span.durationMs]);
    for (const [dimension, amount] of charges) {
      await charge({ workspaceId, budgetId: budget.id, dimension, amount });
    }
    return budget;
  }

  /** Per-task/session summary for dashboards. */
  async function summarize({ workspaceId, scope, scopeId }) {
    const budget = await findFor({ workspaceId, scope, scopeId });
    if (!budget) return null;
    const dimensions = {};
    for (const [dim, limitKey] of Object.entries(DIMENSION_MAP)) {
      const limit = budget.limits[limitKey];
      const usage = budget.usage[dim] ?? 0;
      dimensions[dim] = { usage, limit, ratio: limit ? usage / limit : null };
    }
    return { budgetId: budget.id, scope, scopeId, hardStop: budget.hardStop, dimensions };
  }

  return { create, get, findFor, charge, chargeFromSpan, summarize };
}
