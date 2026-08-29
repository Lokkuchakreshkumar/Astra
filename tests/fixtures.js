/** Valid samples for every core contract. Tests mutate copies for negatives. */
import { ulid } from "ulid";

export const TS = "2026-08-29T00:00:00Z";
export const WS = ulid();
export const SID = ulid();
export const TID = ulid();

const base = { v: 1, workspaceId: WS };

export const validTask = {
  id: ulid(),
  ...base,
  sessionId: SID,
  actorId: "operator-1",
  title: "Analyze Q3 report",
  input: "Summarize the attached workbook",
  state: "queued",
  priority: "normal",
  budgetRef: null,
  policyRef: "default",
  createdAt: TS,
  updatedAt: TS,
  startedAt: null,
  endedAt: null,
  error: null,
  resultArtifactIds: [],
};

export const validSession = {
  id: SID,
  ...base,
  actorId: "operator-1",
  title: "Q3 analysis",
  createdAt: TS,
  lastActiveAt: TS,
  taskIds: [TID],
  memoryScopeId: ulid(),
  state: "active",
};

export const validAgentState = {
  taskId: TID,
  attempt: 1,
  v: 1,
  step: 0,
  turns: [
    {
      turnId: ulid(),
      role: "user",
      provenance: "user_content",
      sensitivity: "normal",
      content: "Summarize the attached workbook",
      contentArtifactId: null,
      toolInvocationIds: [],
      at: TS,
    },
  ],
  pendingToolCallId: null,
  pendingApprovalId: null,
  budgetUsage: { inputTokens: 0, outputTokens: 0, costUsd: 0, wallMs: 0, toolCalls: 0 },
  checkpointAt: TS,
  state: "queued",
};

export const validModelRequest = {
  id: ulid(),
  ...base,
  taskId: TID,
  model: "auto",
  messages: [
    {
      role: "user",
      provenance: "user_content",
      sensitivity: "normal",
      parts: [{ type: "text", text: "hello" }],
    },
  ],
  responseFormat: { type: "text" },
  stream: false,
  metadata: { privacyClass: "internal", routingHints: [] },
};

export const validModelResponse = {
  id: ulid(),
  v: 1,
  requestId: validModelRequest.id,
  model: "openai/gpt-4o-mini",
  provider: "openrouter",
  content: "Hi!",
  toolCalls: [],
  finishReason: "stop",
  usage: { inputTokens: 5, outputTokens: 2, costUsd: 0.0001, latencyMs: 120 },
  warnings: [],
};

export const validToolManifest = {
  name: "fs.read",
  v: 1,
  version: "1.0.0",
  description: "Read a workspace file",
  inputSchema: { type: "object", properties: { path: { type: "string" } } },
  outputSchema: { type: "object" },
  risk: "low",
  permissions: ["fs:read"],
  timeoutMs: 10000,
  network: "none",
  idempotent: true,
  requiresApproval: false,
  audit: { recordArgs: true, recordResult: true, redactFields: [] },
};

export const validToolInvocation = {
  id: ulid(),
  ...base,
  sessionId: SID,
  taskId: TID,
  turnId: ulid(),
  tool: "fs.read@1.0.0",
  args: { path: "notes.txt" },
  policyDecisionId: null,
  approvalId: null,
  state: "proposed",
  startedAt: null,
  endedAt: null,
  resultRef: null,
  resultInline: null,
  error: null,
};

export const validPolicyRequest = {
  id: ulid(),
  ...base,
  actor: { id: "operator-1", roles: ["operator"] },
  sessionId: SID,
  taskId: TID,
  action: "tool.invoke",
  tool: "fs.read@1.0.0",
  argsSummary: '{"path":"notes.txt"}',
  risk: "low",
  context: { privacyClass: "internal", provenanceClasses: ["user_content"], budgetExceeded: false },
};

export const validPolicyDecision = {
  id: ulid(),
  v: 1,
  requestId: validPolicyRequest.id,
  decision: "allow",
  rules: ["default-allow-read"],
  reason: null,
  obligations: [],
  decidedAt: TS,
  latencyMs: 2,
};

export const validApprovalRequest = {
  id: ulid(),
  ...base,
  sessionId: SID,
  taskId: TID,
  actorId: "operator-1",
  action: { kind: "email.send", tool: "email.send@1.0.0", args: { to: ["a@b.c"] } },
  payloadHash: "a".repeat(64),
  risk: "high",
  preview: "Send email to a@b.c",
  state: "pending",
  createdAt: TS,
  expiresAt: "2026-08-29T00:15:00Z",
  decidedBy: null,
  decidedAt: null,
  decisionReason: null,
};

export const validFileRef = {
  id: ulid(),
  ...base,
  path: "reports/q3.xlsx",
  kind: "file",
  sizeBytes: 1024,
  mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  sha256: "b".repeat(64),
  createdBy: { taskId: TID, tool: "fs.write@1.0.0" },
  createdAt: TS,
};

export const validArtifact = {
  id: ulid(),
  ...base,
  sha256: "c".repeat(64),
  name: "approval-note.docx",
  mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  sizeBytes: 2048,
  version: 1,
  supersedes: null,
  taskId: TID,
  provenance: { taskId: TID, stepRef: "generate", tool: "doc.generate@1.0.0", model: null, sources: [] },
  retention: "default",
  createdAt: TS,
  expiresAt: null,
};

export const validDocument = {
  id: ulid(),
  ...base,
  sourceRef: { kind: "upload", uri: null },
  name: "inspection.pdf",
  mime: "application/pdf",
  sizeBytes: 4096,
  state: "indexed",
  pages: 3,
  metadata: {},
  error: null,
  createdAt: TS,
  indexedAt: TS,
};

export const validDocumentChunk = {
  id: ulid(),
  ...base,
  documentId: validDocument.id,
  index: 0,
  text: "Section 1: findings…",
  provenance: { page: 1 },
  tokenCount: 42,
  embeddingRef: null,
  aclTags: [],
  createdAt: TS,
};

export const validRetrievalResult = {
  id: ulid(),
  ...base,
  query: "project deadline",
  chunks: [
    {
      chunkId: validDocumentChunk.id,
      documentId: validDocument.id,
      score: 0.91,
      rank: 1,
      source: "vector",
      snippet: "Section 1: findings…",
      provenance: { page: 1 },
    },
  ],
  filters: { aclTags: [], documentIds: [] },
  latencyMs: 12,
  createdAt: TS,
};

export const validMemoryEntry = {
  id: ulid(),
  ...base,
  scope: "user",
  scopeId: "operator-1",
  kind: "preference",
  content: "Prefers concise bullet answers",
  provenance: { taskId: TID, source: "chat" },
  sensitivity: "normal",
  createdAt: TS,
  updatedAt: TS,
  expiresAt: null,
  version: 1,
};

export const validAuditEvent = {
  id: ulid(),
  ...base,
  ts: TS,
  actorId: "operator-1",
  sessionId: SID,
  taskId: TID,
  kind: "policy",
  action: "tool.invoke",
  target: "fs.read@1.0.0",
  decision: "allow",
  reason: null,
  metadata: {},
  prevHash: null,
  hash: "d".repeat(64),
};

export const validTraceSpan = {
  id: ulid(),
  ...base,
  traceId: TID,
  parentSpanId: null,
  sessionId: SID,
  kind: "tool",
  name: "fs.read",
  startedAt: TS,
  endedAt: TS,
  durationMs: 5,
  attrs: { path: "notes.txt" },
  status: "ok",
  error: null,
};

export const validResourceBudget = {
  id: ulid(),
  ...base,
  scope: "task",
  scopeId: TID,
  limits: {
    maxTokens: 100000,
    maxCostUsd: 1,
    maxWallMs: 600000,
    maxToolCalls: 50,
    maxSandboxCpuMs: null,
    maxSandboxMemMb: null,
    maxEgressBytes: null,
    maxArtifactsBytes: null,
  },
  usage: {
    tokens: 0,
    costUsd: 0,
    wallMs: 0,
    toolCalls: 0,
    sandboxCpuMs: 0,
    sandboxMemMb: 0,
    egressBytes: 0,
    artifactsBytes: 0,
  },
  hardStop: true,
  createdAt: TS,
  updatedAt: TS,
};

export const validWorkspaceIdentity = {
  workspaceId: WS,
  v: 1,
  slug: "acme-corp",
  displayName: "Acme Corp",
  tenantId: null,
  actors: [{ id: "operator-1", roles: ["operator", "admin"] }],
  storageRoot: "harness/workspaces/acme-corp",
  createdAt: TS,
  state: "active",
};
