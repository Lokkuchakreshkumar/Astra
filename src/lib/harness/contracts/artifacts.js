/**
 * FileRef / Artifact (CONTRACTS.md §11-12).
 */
import { z } from "zod";
import {
  vField,
  ulidSchema,
  isoTimestamp,
  workspaceScope,
  sha256Hex,
} from "./common.js";

/** Workspace-relative normalized path: no leading slash, no `..` segments. */
export const workspacePathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine((p) => !p.startsWith("/") && !/^[a-zA-Z]:[\\/]/.test(p), {
    message: "absolute paths are not allowed",
  })
  .refine((p) => !p.split(/[\\/]+/).includes(".."), {
    message: "path traversal segments are not allowed",
  })
  .refine((p) => !p.includes("\0"), { message: "NUL bytes are not allowed" });

export const fileRefSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  path: workspacePathSchema,
  kind: z.enum(["file", "dir"]),
  sizeBytes: z.number().int().nonnegative().nullable().default(null),
  mime: z.string().max(200).nullable().default(null),
  sha256: sha256Hex.nullable().default(null),
  createdBy: z.strictObject({
    taskId: ulidSchema.nullable().default(null),
    tool: z.string().max(160).nullable().default(null),
  }),
  createdAt: isoTimestamp,
});

export const artifactProvenanceSchema = z.strictObject({
  taskId: ulidSchema,
  stepRef: z.string().max(120).nullable().default(null),
  tool: z.string().max(160).nullable().default(null),
  model: z.string().max(200).nullable().default(null),
  sources: z.array(z.string().max(500)).max(64).default([]),
});

export const artifactSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  sha256: sha256Hex,
  name: z.string().min(1).max(300),
  mime: z.string().max(200),
  sizeBytes: z.number().int().nonnegative(),
  version: z.number().int().min(1),
  supersedes: ulidSchema.nullable().default(null),
  taskId: ulidSchema,
  provenance: artifactProvenanceSchema,
  retention: z.enum(["default", "temporary"]),
  createdAt: isoTimestamp,
  /** Required iff retention === "temporary". */
  expiresAt: isoTimestamp.nullable().default(null),
});
