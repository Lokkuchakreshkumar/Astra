/**
 * ModelRequest / ModelResponse — the Model Gateway's normalized nouns
 * (CONTRACTS.md §4-5). Provider SDK shapes never leak past the gateway.
 */
import { z } from "zod";
import {
  vField,
  ulidSchema,
  workspaceScope,
  provenanceClass,
  sensitivityClass,
} from "./common.js";

export const modelCapabilities = [
  "text",
  "vision",
  "tool_calling",
  "embeddings",
  "structured_output",
];

export const messagePartSchema = z.strictObject({
  type: z.enum(["text", "image_ref", "image_base64"]),
  text: z.string().max(256 * 1024).optional(),
  /** Image parts reference artifacts, or bounded inline base64 (screenshots). */
  artifactId: ulidSchema.optional(),
  data: z.string().max(30 * 1024 * 1024).optional(),
  mediaType: z.enum(["image/png", "image/jpeg", "image/webp", "image/bmp"]).optional(),
});

export const modelMessageSchema = z.strictObject({
  role: z.enum(["system", "user", "assistant", "tool"]),
  provenance: provenanceClass,
  sensitivity: sensitivityClass.default("normal"),
  parts: z.array(messagePartSchema).min(1),
  /** Tool result correlation when role === "tool". */
  toolCallId: z.string().max(120).optional(),
  name: z.string().max(120).optional(),
});

export const modelRequestSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  ...workspaceScope,
  taskId: ulidSchema.nullable().default(null),
  /** Registry model id, or "auto" to let the router decide. */
  model: z.string().min(1).max(200),
  messages: z.array(modelMessageSchema).min(1),
  tools: z
    .array(
      z.strictObject({
        name: z.string().min(1).max(120),
        description: z.string().max(2000),
        parameters: z.record(z.string(), z.unknown()),
      })
    )
    .max(128)
    .optional(),
  responseFormat: z
    .strictObject({
      type: z.enum(["text", "json_schema"]),
      schema: z.record(z.string(), z.unknown()).optional(),
    })
    .default({ type: "text" }),
  stream: z.boolean().default(false),
  maxTokens: z.number().int().positive().max(200000).optional(),
  temperature: z.number().min(0).max(2).optional(),
  metadata: z
    .strictObject({
      privacyClass: z.enum(["public", "internal", "confidential"]).default("internal"),
      routingHints: z.array(z.string().max(60)).max(16).default([]),
    })
    .default({ privacyClass: "internal", routingHints: [] }),
});

export const toolCallSchema = z.strictObject({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(120),
  /** Raw JSON args string as emitted by the provider; validated later. */
  argumentsJson: z.string().max(64 * 1024),
});

export const usageSchema = z.strictObject({
  inputTokens: z.number().int().nonnegative().default(0),
  outputTokens: z.number().int().nonnegative().default(0),
  costUsd: z.number().nonnegative().nullable().default(null),
  latencyMs: z.number().nonnegative().default(0),
});

export const modelResponseSchema = z.strictObject({
  id: ulidSchema,
  v: vField,
  requestId: ulidSchema,
  model: z.string().min(1).max(200),
  provider: z.string().min(1).max(120),
  content: z.string().max(512 * 1024).nullable().default(null),
  toolCalls: z.array(toolCallSchema).default([]),
  finishReason: z.enum(["stop", "length", "tool_calls", "content_filter", "error"]),
  usage: usageSchema,
  warnings: z.array(z.string().max(300)).default([]),
});
