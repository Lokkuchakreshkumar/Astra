import { describe, it, expect } from "vitest";
import {
  taskSchema,
  sessionSchema,
  agentStateSchema,
  modelRequestSchema,
  modelResponseSchema,
  toolManifestSchema,
  toolInvocationSchema,
  policyRequestSchema,
  policyDecisionSchema,
  approvalRequestSchema,
  fileRefSchema,
  artifactSchema,
  documentSchema,
  documentChunkSchema,
  retrievalResultSchema,
  memoryEntrySchema,
  auditEventSchema,
  traceSpanSchema,
  resourceBudgetSchema,
  workspaceIdentitySchema,
  workspacePathSchema,
  validate,
} from "@/lib/harness/contracts";
import * as F from "./fixtures.js";

const CASES = [
  ["Task", taskSchema, F.validTask],
  ["Session", sessionSchema, F.validSession],
  ["AgentState", agentStateSchema, F.validAgentState],
  ["ModelRequest", modelRequestSchema, F.validModelRequest],
  ["ModelResponse", modelResponseSchema, F.validModelResponse],
  ["ToolManifest", toolManifestSchema, F.validToolManifest],
  ["ToolInvocation", toolInvocationSchema, F.validToolInvocation],
  ["PolicyRequest", policyRequestSchema, F.validPolicyRequest],
  ["PolicyDecision", policyDecisionSchema, F.validPolicyDecision],
  ["ApprovalRequest", approvalRequestSchema, F.validApprovalRequest],
  ["FileRef", fileRefSchema, F.validFileRef],
  ["Artifact", artifactSchema, F.validArtifact],
  ["Document", documentSchema, F.validDocument],
  ["DocumentChunk", documentChunkSchema, F.validDocumentChunk],
  ["RetrievalResult", retrievalResultSchema, F.validRetrievalResult],
  ["MemoryEntry", memoryEntrySchema, F.validMemoryEntry],
  ["AuditEvent", auditEventSchema, F.validAuditEvent],
  ["TraceSpan", traceSpanSchema, F.validTraceSpan],
  ["ResourceBudget", resourceBudgetSchema, F.validResourceBudget],
  ["WorkspaceIdentity", workspaceIdentitySchema, F.validWorkspaceIdentity],
];

describe("core contracts", () => {
  it.each(CASES)("%s: valid sample parses", (_name, schema, sample) => {
    const result = schema.safeParse(sample);
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });

  it.each(CASES)("%s: unknown keys are rejected (strict)", (_name, schema, sample) => {
    const tampered = { ...structuredClone(sample), unexpectedField: "x" };
    expect(schema.safeParse(tampered).success).toBe(false);
  });

  it.each(CASES)("%s: wrong contract version is rejected", (_name, schema, sample) => {
    const tampered = { ...structuredClone(sample), v: 99 };
    expect(schema.safeParse(tampered).success).toBe(false);
  });
});

describe("workspacePathSchema (traversal defense)", () => {
  it.each([
    "../secret.txt",
    "a/../../secret.txt",
    "/etc/passwd",
    "C:\\Windows\\system32",
    "foo/../../..",
    "..",
  ])("rejects %p", (p) => {
    expect(workspacePathSchema.safeParse(p).success).toBe(false);
  });

  it.each(["notes.txt", "reports/q3.xlsx", "a/b/c/deep.md"])("accepts %p", (p) => {
    expect(workspacePathSchema.safeParse(p).success).toBe(true);
  });
});

describe("contract-specific invariants", () => {
  it("ToolManifest rejects non-namespaced names", () => {
    const bad = { ...F.validToolManifest, name: "read" };
    expect(toolManifestSchema.safeParse(bad).success).toBe(false);
  });

  it("Task rejects oversized input", () => {
    const bad = { ...F.validTask, input: "x".repeat(33 * 1024) };
    expect(taskSchema.safeParse(bad).success).toBe(false);
  });

  it("ApprovalRequest rejects malformed payloadHash", () => {
    const bad = { ...F.validApprovalRequest, payloadHash: "not-a-hash" };
    expect(approvalRequestSchema.safeParse(bad).success).toBe(false);
  });

  it("ModelRequest requires at least one message", () => {
    const bad = { ...F.validModelRequest, messages: [] };
    expect(modelRequestSchema.safeParse(bad).success).toBe(false);
  });

  it("WorkspaceIdentity rejects bad slugs", () => {
    const bad = { ...F.validWorkspaceIdentity, slug: "Bad Slug!" };
    expect(workspaceIdentitySchema.safeParse(bad).success).toBe(false);
  });
});

describe("validate() boundary helper", () => {
  it("returns structured ok", () => {
    const r = validate(taskSchema, F.validTask);
    expect(r.ok).toBe(true);
    expect(r.value.state).toBe("queued");
  });

  it("returns structured safe error without leaking internals", () => {
    const r = validate(taskSchema, { id: "x" });
    expect(r.ok).toBe(false);
    expect(r.error.code).toBe("CONTRACT_VALIDATION_FAILED");
    expect(r.error.message).toBe("Request failed validation.");
    expect(Array.isArray(r.error.details)).toBe(true);
  });
});
