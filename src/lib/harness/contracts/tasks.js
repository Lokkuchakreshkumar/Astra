/**
 * Task / Session / AgentState — the runtime's durable nouns (CONTRACTS.md §1-3).
 */
import { z } from "zod";
import {
  vField,
  ulidSchema,
  isoTimestamp,
  workspaceScope,
  safeError,
  provenanceClass,
  sensitivityClass,
} from "./common.js";

export const TASK_STATES = [
  "queued",
  "planning",
  "running",
  "waiting_approval",
  "paused",
  "completed",
  "failed",
  "cancelled",
];

export const TERMINAL_TASK_STATES = ["completed", "failed", "cancelled"];

export const taskStateSchema = z.enum(TASK_STATES);

export const taskSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  sessionId: ulidSchema,
  actorId: z.string().min(1).max(120),
  title: z.string().max(200),
  input: z.string().min(1).max(32 * 1024),
  state: taskStateSchema,
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  budgetRef: ulidSchema.nullable().default(null),
  policyRef: z.string().max(120).default("default"),
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
  startedAt: isoTimestamp.nullable().default(null),
  endedAt: isoTimestamp.nullable().default(null),
  error: safeError.nullable().default(null),
  resultArtifactIds: z.array(ulidSchema).default([]),
});

export const sessionSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  actorId: z.string().min(1).max(120),
  title: z.string().max(200),
  createdAt: isoTimestamp,
  lastActiveAt: isoTimestamp,
  taskIds: z.array(ulidSchema).default([]),
  memoryScopeId: ulidSchema,
  state: z.enum(["active", "archived"]),
});

/** One model turn inside an AgentState checkpoint. */
export const turnEnvelopeSchema = z.strictObject({
  turnId: ulidSchema,
  role: z.enum(["user", "assistant", "tool"]),
  provenance: provenanceClass,
  sensitivity: sensitivityClass.default("normal"),
  /** Inline-safe text (secrets already redacted) or an artifact ref. */
  content: z.string().max(64 * 1024).nullable().default(null),
  contentArtifactId: ulidSchema.nullable().default(null),
  toolInvocationIds: z.array(ulidSchema).default([]),
  at: isoTimestamp,
});

export const budgetUsageSchema = z.strictObject({
  inputTokens: z.number().int().nonnegative().default(0),
  outputTokens: z.number().int().nonnegative().default(0),
  costUsd: z.number().nonnegative().default(0),
  wallMs: z.number().nonnegative().default(0),
  toolCalls: z.number().int().nonnegative().default(0),
});

export const agentStateSchema = z.strictObject({
  taskId: ulidSchema,
  attempt: z.number().int().min(1),
  v: vField,
  step: z.number().int().nonnegative(),
  turns: z.array(turnEnvelopeSchema),
  pendingToolCallId: ulidSchema.nullable().default(null),
  pendingApprovalId: ulidSchema.nullable().default(null),
  budgetUsage: budgetUsageSchema,
  checkpointAt: isoTimestamp,
  state: taskStateSchema,
});
