/**
 * ToolManifest / ToolInvocation — the Tool Registry's nouns (CONTRACTS.md §6-7).
 */
import { z } from "zod";
import {
  vField,
  ulidSchema,
  isoTimestamp,
  workspaceScope,
  safeError,
  riskLevel,
  permissionScope,
} from "./common.js";

/** Namespaced tool name: `fs.read`, `code.exec`, `email.send`, … */
export const toolNameSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, "tool name must be namespaced");

export const toolManifestSchema = z.strictObject({
  name: toolNameSchema,
  v: vField,
  /** Semver of the tool implementation. */
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "version must be semver"),
  description: z.string().min(1).max(2000),
  /** JSON Schema objects (draft 2020-12 subset). */
  inputSchema: z.record(z.string(), z.unknown()),
  outputSchema: z.record(z.string(), z.unknown()),
  risk: riskLevel,
  permissions: z.array(permissionScope).min(1),
  timeoutMs: z.number().int().positive().max(30 * 60 * 1000),
  network: z.enum(["none", "allowlist", "open"]),
  idempotent: z.boolean(),
  /** true = always ask a human; string = policy rule id decides. */
  requiresApproval: z.union([z.boolean(), z.string().max(120)]),
  audit: z.strictObject({
    recordArgs: z.boolean().default(true),
    recordResult: z.boolean().default(true),
    redactFields: z.array(z.string().max(120)).default([]),
  }),
});

export const TOOL_INVOCATION_STATES = [
  "proposed",
  "authorized",
  "denied",
  "awaiting_approval",
  "running",
  "succeeded",
  "failed",
  "timed_out",
];

export const toolInvocationSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  sessionId: ulidSchema,
  taskId: ulidSchema,
  turnId: ulidSchema,
  /** name@version pin. */
  tool: z.string().min(3).max(160),
  args: z.unknown(),
  policyDecisionId: ulidSchema.nullable().default(null),
  approvalId: ulidSchema.nullable().default(null),
  state: z.enum(TOOL_INVOCATION_STATES),
  startedAt: isoTimestamp.nullable().default(null),
  endedAt: isoTimestamp.nullable().default(null),
  resultRef: ulidSchema.nullable().default(null),
  resultInline: z.string().max(32 * 1024).nullable().default(null),
  error: safeError.nullable().default(null),
});
