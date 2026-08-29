/**
 * Contract barrel: the 20 core contracts + shared primitives.
 * Import from "@/lib/harness/contracts" everywhere else.
 */
export * from "./common.js";
export * from "./tasks.js";
export * from "./models.js";
export * from "./tools.js";
export * from "./policy.js";
export * from "./artifacts.js";
export * from "./documents.js";
export * from "./observability.js";

/**
 * Validate `data` against `schema`; return a structured result instead of
 * throwing, so API boundaries can answer with safe 400s.
 * @returns {{ ok: true, value: unknown } | { ok: false, error: { code: string, message: string, details: unknown } }}
 */
export function validate(schema, data) {
  const parsed = schema.safeParse(data);
  if (parsed.success) return { ok: true, value: parsed.data };
  return {
    ok: false,
    error: {
      code: "CONTRACT_VALIDATION_FAILED",
      message: "Request failed validation.",
      details: parsed.error.issues.map((i) => ({
        path: i.path.join("."),
        code: i.code,
        message: i.message,
      })),
    },
  };
}
