/**
 * Document / DocumentChunk / RetrievalResult (CONTRACTS.md §13-15).
 */
import { z } from "zod";
import { vField, ulidSchema, isoTimestamp, workspaceScope } from "./common.js";

export const DOCUMENT_STATES = [
  "received",
  "validating",
  "parsing",
  "chunking",
  "indexed",
  "failed",
  "quarantined",
];

export const documentSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  sourceRef: z.strictObject({
    kind: z.enum(["upload", "cloud_fetch", "email_attachment", "generated"]),
    uri: z.string().max(1000).nullable().default(null),
  }),
  name: z.string().min(1).max(300),
  mime: z.string().max(200),
  sizeBytes: z.number().int().nonnegative(),
  state: z.enum(DOCUMENT_STATES),
  pages: z.number().int().positive().nullable().default(null),
  metadata: z.record(z.string(), z.string().max(500)).default({}),
  error: z.string().max(500).nullable().default(null),
  createdAt: isoTimestamp,
  indexedAt: isoTimestamp.nullable().default(null),
});

/** Where a chunk came from inside its document. At least one locator. */
export const chunkProvenanceSchema = z.strictObject({
  page: z.number().int().positive().optional(),
  sheet: z.string().max(200).optional(),
  slide: z.number().int().positive().optional(),
  rowRange: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).optional(),
  cellRange: z.string().max(40).optional(),
  bbox: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .optional(),
});

export const documentChunkSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  documentId: ulidSchema,
  index: z.number().int().nonnegative(),
  text: z.string().max(64 * 1024),
  provenance: chunkProvenanceSchema,
  tokenCount: z.number().int().nonnegative(),
  embeddingRef: z.string().max(300).nullable().default(null),
  aclTags: z.array(z.string().max(120)).default([]),
  createdAt: isoTimestamp,
});

export const retrievalResultSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  query: z.string().min(1).max(4000),
  chunks: z
    .array(
      z.strictObject({
        chunkId: ulidSchema,
        documentId: ulidSchema,
        score: z.number(),
        rank: z.number().int().positive(),
        source: z.enum(["lexical", "vector", "structured"]),
        snippet: z.string().max(2000),
        provenance: chunkProvenanceSchema,
      })
    )
    .max(200),
  filters: z
    .strictObject({
      aclTags: z.array(z.string().max(120)).default([]),
      documentIds: z.array(ulidSchema).default([]),
    })
    .default({ aclTags: [], documentIds: [] }),
  latencyMs: z.number().nonnegative().default(0),
  createdAt: isoTimestamp,
});
