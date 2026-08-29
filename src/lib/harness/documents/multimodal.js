/**
 * Multimodal Understanding (Phase 17) — combine text, tables, layout,
 * images, and OCR into one provenance-preserving representation and one
 * model request. Large media is downsized safely; privacy rules apply to
 * every modality (confidential ⇒ local models only, via the router).
 */
import fs from "node:fs";
import { ulid } from "ulid";
import { Jimp } from "jimp";
import { IMAGE_LIMITS } from "../vision/perception.js";

export class MultimodalError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Downsize an image to fit the pixel budget; returns base64 PNG + dims. */
export async function normalizeImagePart(filePath, { maxPixels = IMAGE_LIMITS.maxPixels, maxBase64Bytes = 4 * 1024 * 1024 } = {}) {
  const image = await Jimp.read(filePath);
  const { width, height } = image.bitmap;
  let out = image;
  if (width * height > maxPixels) {
    const scale = Math.sqrt(maxPixels / (width * height));
    out = image.clone().scale(scale);
  }
  const buffer = await out.getBuffer("image/png");
  if (buffer.length > maxBase64Bytes) {
    const scale = Math.sqrt(maxBase64Bytes / buffer.length);
    out = out.clone().scale(scale);
    const shrunk = await out.getBuffer("image/png");
    return {
      data: shrunk.toString("base64"),
      mediaType: "image/png",
      width: out.bitmap.width,
      height: out.bitmap.height,
      downsized: true,
    };
  }
  return {
    data: buffer.toString("base64"),
    mediaType: "image/png",
    width: out.bitmap.width,
    height: out.bitmap.height,
    downsized: width * height > maxPixels,
  };
}

/**
 * Multimodal document representation: ordered blocks, each with provenance.
 * Block kinds: text (chunk/section), table (sheet ref), image (artifact or
 * file ref + optional OCR blocks), observation (vision output).
 */
export function buildMultimodalDocument({ documentId, blocks }) {
  return {
    documentId,
    blocks: blocks.map((b, i) => ({ index: i, ...b })),
  };
}

/**
 * Assemble a multimodal model request: text blocks become labeled text
 * parts with provenance headers; image blocks become bounded image parts.
 * Everything carries its provenance into the prompt so interpretations can
 * cite sources.
 */
export async function assembleMultimodalRequest({ workspaceId, taskId = null, question, document, model = "auto", privacyClass = "internal" }) {
  const parts = [];
  for (const block of document.blocks) {
    if (block.kind === "text") {
      parts.push({
        type: "text",
        text: `[TEXT ${block.index} provenance=${JSON.stringify(block.provenance ?? {})}]\n${block.text}`,
      });
    } else if (block.kind === "table") {
      parts.push({
        type: "text",
        text: `[TABLE ${block.index} provenance=${JSON.stringify(block.provenance ?? {})}]\n${block.text}`,
      });
    } else if (block.kind === "image") {
      const normalized = await normalizeImagePart(block.filePath, block.limits);
      parts.push({
        type: "text",
        text: `[IMAGE ${block.index} provenance=${JSON.stringify(block.provenance ?? {})} size=${normalized.width}x${normalized.height}${normalized.downsized ? " (downsized)" : ""}]`,
      });
      parts.push({ type: "image_base64", data: normalized.data, mediaType: normalized.mediaType });
    } else {
      throw new MultimodalError("MM_BLOCK_UNKNOWN", `unknown block kind ${block.kind}`);
    }
  }

  return {
    id: ulid(),
    v: 1,
    workspaceId,
    taskId,
    model,
    messages: [
      {
        role: "user",
        provenance: "user_content",
        sensitivity: privacyClass === "confidential" ? "sensitive" : "normal",
        parts: [{ type: "text", text: question }, ...parts],
      },
    ],
    responseFormat: { type: "json_schema" },
    stream: false,
    metadata: { privacyClass, routingHints: ["multimodal"] },
  };
}

/**
 * Parse an interpretation into { claims: [{ claim, confidence, sources[] }] }.
 * Sources reference block indexes / provenance, never free-floating text.
 */
export function parseInterpretation(content) {
  if (!content) return { claims: [] };
  let parsed = null;
  try {
    parsed = JSON.parse(content);
  } catch {
    const match = /\{[\s\S]*"claims"[\s\S]*\}/.exec(content);
    if (!match) return { claims: [{ claim: String(content).slice(0, 1000), confidence: null, sources: [] }] };
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return { claims: [{ claim: String(content).slice(0, 1000), confidence: null, sources: [] }] };
    }
  }
  const claims = Array.isArray(parsed?.claims) ? parsed.claims : [];
  return {
    claims: claims.slice(0, 100).map((c) => ({
      claim: String(c?.claim ?? "").slice(0, 1000),
      confidence: typeof c?.confidence === "number" ? Math.max(0, Math.min(1, c.confidence)) : null,
      sources: (Array.isArray(c?.sources) ? c.sources : []).slice(0, 20).map((s) => ({
        block: typeof s?.block === "number" ? s.block : null,
        provenance: s?.provenance ?? null,
      })),
    })),
  };
}
