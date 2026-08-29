/**
 * MemoryEntry / AuditEvent / TraceSpan / ResourceBudget / WorkspaceIdentity
 * (CONTRACTS.md §16-20).
 */
import { z } from "zod";
import {
  vField,
  ulidSchema,
  isoTimestamp,
  workspaceScope,
  sensitivityClass,
  sha256Hex,
} from "./common.js";

export const memoryEntrySchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  scope: z.enum(["session", "workspace", "user"]),
  scopeId: z.string().min(1).max(120),
  kind: z.enum(["fact", "preference", "summary", "procedure"]),
  content: z.string().min(1).max(16 * 1024),
  provenance: z.strictObject({
    taskId: ulidSchema.nullable().default(null),
    source: z.string().max(300),
  }),
  sensitivity: sensitivityClass.default("normal"),
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
  expiresAt: isoTimestamp.nullable().default(null),
  version: z.number().int().min(1),
});

export const AUDIT_KINDS = [
  "auth",
  "permission",
  "policy",
  "tool",
  "approval",
  "file",
  "network",
  "model",
  "artifact",
  "memory",
  "admin",
];

export const auditEventSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ts: isoTimestamp,
  actorId: z.string().min(1).max(120),
  ...workspaceScope,
  sessionId: ulidSchema.nullable().default(null),
  taskId: ulidSchema.nullable().default(null),
  kind: z.enum(AUDIT_KINDS),
  action: z.string().min(1).max(160),
  target: z.string().max(500).nullable().default(null),
  decision: z.enum(["allow", "deny", "require_approval"]).nullable().default(null),
  reason: z.string().max(500).nullable().default(null),
  /** Redacted metadata — never raw secrets. */
  metadata: z.record(z.string(), z.unknown()).default({}),
  /** Hash chain: sha256(prevHash + canonical(event without hash)). */
  prevHash: sha256Hex.nullable().default(null),
  hash: sha256Hex,
});

export const SPAN_KINDS = [
  "task",
  "turn",
  "model",
  "tool",
  "policy",
  "approval",
  "sandbox",
  "browser",
  "rag",
  "artifact",
  "email",
  "ocr",
];

export const traceSpanSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  traceId: ulidSchema,
  parentSpanId: ulidSchema.nullable().default(null),
  ...workspaceScope,
  sessionId: ulidSchema,
  kind: z.enum(SPAN_KINDS),
  name: z.string().min(1).max(200),
  startedAt: isoTimestamp,
  endedAt: isoTimestamp.nullable().default(null),
  durationMs: z.number().nonnegative().nullable().default(null),
  attrs: z.record(z.string(), z.union([z.string().max(1000), z.number(), z.boolean()])).default({}),
  status: z.enum(["ok", "error", "denied", "timeout"]),
  error: z.string().max(500).nullable().default(null),
});

const budgetShape = z.strictObject({
  maxTokens: z.number().int().positive().nullable().default(null),
  maxCostUsd: z.number().positive().nullable().default(null),
  maxWallMs: z.number().positive().nullable().default(null),
  maxToolCalls: z.number().int().positive().nullable().default(null),
  maxSandboxCpuMs: z.number().positive().nullable().default(null),
  maxSandboxMemMb: z.number().positive().nullable().default(null),
  maxEgressBytes: z.number().positive().nullable().default(null),
  maxArtifactsBytes: z.number().positive().nullable().default(null),
});

const usageShape = z.strictObject({
  tokens: z.number().nonnegative().default(0),
  costUsd: z.number().nonnegative().default(0),
  wallMs: z.number().nonnegative().default(0),
  toolCalls: z.number().int().nonnegative().default(0),
  sandboxCpuMs: z.number().nonnegative().default(0),
  sandboxMemMb: z.number().nonnegative().default(0),
  egressBytes: z.number().nonnegative().default(0),
  artifactsBytes: z.number().nonnegative().default(0),
});

export const resourceBudgetSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  scope: z.enum(["task", "session", "workspace"]),
  scopeId: z.string().min(1).max(120),
  limits: budgetShape,
  usage: usageShape,
  hardStop: z.boolean().default(true),
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
});

export const workspaceIdentitySchema = z.strictObject({
  workspaceId: ulidSchema,
  v: vField,
  slug: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/, "invalid workspace slug"),
  displayName: z.string().min(1).max(200),
  tenantId: z.string().max(120).nullable().default(null),
  actors: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(120),
        roles: z.array(z.enum(["operator", "auditor", "admin"])).min(1),
      })
    )
    .min(1),
  storageRoot: z.string().min(1).max(500),
  createdAt: isoTimestamp,
  state: z.enum(["active", "suspended", "purged"]),
});
