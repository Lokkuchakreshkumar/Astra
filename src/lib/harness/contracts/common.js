/**
 * Shared contract primitives. All harness contracts are strict (unknown keys
 * rejected), versioned with `v: 1`, and JSON-serializable.
 * Source of truth for semantics: docs/CONTRACTS.md.
 */
import { z } from "zod";

export const CONTRACT_VERSION = 1;
export const vField = z.literal(CONTRACT_VERSION);

/** ULID: 26 chars, Crockford base32. */
export const ulidSchema = z
  .string()
  .regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i, "invalid ULID");

/** ISO-8601 timestamp (UTC or offset). */
export const isoTimestamp = z.iso.datetime({ offset: true });

/** Workspace-scoped identity carried by every persisted contract. */
export const workspaceScope = {
  workspaceId: ulidSchema,
};

/** Safe, length-capped free text (never a secret carrier). */
export const cappedText = (max) => z.string().max(max);

export const safeError = z.object({
  code: z.string().max(80),
  message: z.string().max(500),
});

/** Provenance classification used by the Context Firewall. */
export const provenanceClass = z.enum([
  "trusted_instruction", // harness system prompts / policy text
  "user_content", // direct operator input
  "retrieved_content", // RAG/KB chunks
  "webpage_content", // browser-extracted content
  "file_content", // workspace files
  "tool_output", // observations from tools
  "model_output", // generated content
  "email_content",
]);

export const sensitivityClass = z.enum(["normal", "sensitive"]);

export const riskLevel = z.enum(["low", "medium", "high", "critical"]);

/** Permission scope strings: `<domain>:<action>` e.g. fs:write, email:send. */
export const permissionScope = z
  .string()
  .regex(/^[a-z][a-z0-9_]*:[a-z][a-z0-9_*-]*$/, "invalid permission scope");

export const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/, "invalid sha256");
