/**
 * PolicyRequest / PolicyDecision / ApprovalRequest (CONTRACTS.md §8-10).
 */
import { z } from "zod";
import {
  vField,
  ulidSchema,
  isoTimestamp,
  workspaceScope,
  riskLevel,
  sha256Hex,
} from "./common.js";

export const POLICY_ACTION_KINDS = [
  "model.call",
  "tool.invoke",
  "fs.write",
  "fs.delete",
  "net.egress",
  "browser.navigate",
  "email.send",
  "code.exec",
  "artifact.publish",
  "memory.write",
];

export const policyRequestSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  actor: z.strictObject({
    id: z.string().min(1).max(120),
    roles: z.array(z.enum(["operator", "auditor", "admin", "agent"])).min(1),
  }),
  ...workspaceScope,
  sessionId: ulidSchema.nullable().default(null),
  taskId: ulidSchema.nullable().default(null),
  action: z.enum(POLICY_ACTION_KINDS),
  tool: z.string().max(160).nullable().default(null),
  /** Args must be redacted by the caller BEFORE building this request. */
  argsSummary: z.string().max(4000).nullable().default(null),
  risk: riskLevel,
  context: z
    .strictObject({
      privacyClass: z.enum(["public", "internal", "confidential"]).default("internal"),
      provenanceClasses: z.array(z.string().max(40)).default([]),
      budgetExceeded: z.boolean().default(false),
    })
    .default({ privacyClass: "internal", provenanceClasses: [], budgetExceeded: false }),
});

export const policyDecisionSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  requestId: ulidSchema,
  decision: z.enum(["allow", "deny", "require_approval"]),
  rules: z.array(z.string().max(120)).default([]),
  reason: z.string().max(500).nullable().default(null),
  obligations: z
    .array(
      z.enum([
        "redact",
        "force_local_model",
        "require_sandbox",
        "require_approval",
        "network_allowlist",
        "read_only",
      ])
    )
    .default([]),
  decidedAt: isoTimestamp,
  latencyMs: z.number().nonnegative().default(0),
});

export const APPROVAL_STATES = ["pending", "approved", "rejected", "expired", "consumed"];

export const approvalRequestSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  sessionId: ulidSchema,
  taskId: ulidSchema,
  actorId: z.string().min(1).max(120),
  action: z.strictObject({
    kind: z.enum(POLICY_ACTION_KINDS),
    tool: z.string().max(160).nullable().default(null),
    /** The EXACT args that will execute — canonical JSON. */
    args: z.unknown(),
  }),
  /** sha256 of canonical action JSON; recomputed at execution time. */
  payloadHash: sha256Hex,
  risk: riskLevel,
  preview: z.string().max(4000),
  state: z.enum(APPROVAL_STATES),
  createdAt: isoTimestamp,
  expiresAt: isoTimestamp,
  decidedBy: z.string().max(120).nullable().default(null),
  decidedAt: isoTimestamp.nullable().default(null),
  decisionReason: z.string().max(500).nullable().default(null),
});
