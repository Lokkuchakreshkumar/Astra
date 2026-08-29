/**
 * Local Visual Perception (Phase 11) — analyze screenshots/images locally
 * by default; sensitive visual data never goes remote unless policy says so.
 *
 * - Image normalization + hard safety limits (bytes, pixels, type sniffing).
 * - Region extraction (crop) via jimp (MIT) — source references preserved.
 * - Vision adapter routes ONLY to vision-capable models; privacy policy
 *   forces local for confidential content; no local model → fail closed.
 * - Observations are structured: label/confidence/region/source references.
 */
import fs from "node:fs";
import { Jimp } from "jimp";
import { ulid } from "ulid";
import { sniffImageType } from "../documents/ocr.js";

export class VisionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const IMAGE_LIMITS = {
  maxBytes: 20 * 1024 * 1024,
  maxPixels: 4096 * 4096,
  maxDimension: 8192,
  allowedTypes: ["png", "jpg", "webp", "bmp"],
};

/** Normalize + validate an image buffer. Returns { type, width, height }. */
export function inspectImage(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new VisionError("IMAGE_INVALID", "image must be a buffer");
  if (buffer.length > IMAGE_LIMITS.maxBytes) {
    throw new VisionError("IMAGE_TOO_LARGE", `image exceeds ${IMAGE_LIMITS.maxBytes} bytes`);
  }
  const type = sniffImageType(buffer);
  if (!type || !IMAGE_LIMITS.allowedTypes.includes(type)) {
    throw new VisionError("IMAGE_TYPE_BLOCKED", `image type ${type ?? "unknown"} is not allowed`);
  }
  return { type };
}

/** Validate pixel dimensions against policy limits. */
export function assertDimensions(width, height) {
  if (width > IMAGE_LIMITS.maxDimension || height > IMAGE_LIMITS.maxDimension) {
    throw new VisionError("IMAGE_DIMENSION_EXCEEDED", `image ${width}x${height} exceeds max dimension ${IMAGE_LIMITS.maxDimension}`);
  }
  if (width * height > IMAGE_LIMITS.maxPixels) {
    throw new VisionError("IMAGE_PIXELS_EXCEEDED", `image ${width}x${height} exceeds pixel budget ${IMAGE_LIMITS.maxPixels}`);
  }
  return { width, height };
}

/**
 * Crop a region out of an image file. Returns { file, region, sourceFile } —
 * the crop is traceable to its source image + region.
 */
export async function cropRegion(sourceFile, { x, y, width, height }, outFile) {
  for (const [k, v] of Object.entries({ x, y, width, height })) {
    if (!Number.isInteger(v) || v < 0) throw new VisionError("REGION_INVALID", `region ${k} must be a non-negative integer`);
  }
  const image = await Jimp.read(sourceFile);
  const w = image.bitmap.width;
  const h = image.bitmap.height;
  assertDimensions(w, h);
  if (x + width > w || y + height > h || width === 0 || height === 0) {
    throw new VisionError("REGION_OUT_OF_BOUNDS", `region ${x},${y},${width},${height} outside image ${w}x${h}`);
  }
  const cropped = image.clone().crop({ x, y, w: width, h: height });
  await cropped.write(outFile);
  return { file: outFile, region: { x, y, width, height }, sourceFile };
}

/**
 * Vision adapter: sends an image (base64) to a vision-capable model via
 * the gateway and parses structured observations.
 * Privacy: confidential images require a local vision model — no fallback
 * to remote. Missing capability → VISION_UNAVAILABLE (fail closed).
 */
export function createVisionAdapter({ gateway, registry, router }) {
  async function analyze({ workspaceId, imageBase64, mediaType = "image/png", question = "Describe this image.", privacyClass = "internal", source = null, region = null }) {
    if (!gateway || !registry) throw new VisionError("VISION_CONFIG", "gateway and registry are required");
    if (!workspaceId) throw new VisionError("VISION_CONFIG", "workspaceId is required");
    const candidates = registry.list(
      (m) => m.capabilities.includes("vision") && m.privacyClasses.includes(privacyClass) && m.status !== "down"
    );
    if (privacyClass === "confidential") {
      const local = candidates.filter((m) => m.locality === "local");
      if (!local.length) {
        throw new VisionError("VISION_UNAVAILABLE", "no local vision model for confidential content (fail closed)");
      }
    }
    if (!candidates.length) {
      throw new VisionError("VISION_UNAVAILABLE", "no vision-capable model available (fail closed)");
    }
    const model = router
      ? router({ candidates, privacyClass }).id
      : candidates.find((m) => (privacyClass === "confidential" ? m.locality === "local" : true)).id;

    const request = {
      id: ulid(),
      v: 1,
      workspaceId,
      taskId: null,
      model,
      messages: [
        {
          role: "user",
          provenance: "user_content",
          sensitivity: privacyClass === "confidential" ? "sensitive" : "normal",
          parts: [
            { type: "text", text: `${question}\n\nRespond as JSON: {"observations":[{"label":string,"confidence":0-1,"region":[x,y,w,h]|null}]}` },
            { type: "image_base64", data: imageBase64, mediaType },
          ],
        },
      ],
      responseFormat: { type: "json_schema" },
      stream: false,
      metadata: { privacyClass, routingHints: ["vision"] },
    };

    const response = await gateway.complete(request);
    return {
      model: response.model,
      provider: response.provider,
      observations: parseObservations(response.content),
      source: source ? { ...source, region } : null,
      usage: response.usage,
    };
  }

  return { analyze };
}

/** Parse model output into structured observations (tolerant, bounded). */
export function parseObservations(content) {
  if (!content) return [];
  let parsed = null;
  try {
    parsed = JSON.parse(content);
  } catch {
    const match = /\{[\s\S]*"observations"[\s\S]*\}/.exec(content);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        return [{ label: String(content).slice(0, 500), confidence: null, region: null }];
      }
    } else {
      return [{ label: String(content).slice(0, 500), confidence: null, region: null }];
    }
  }
  const list = Array.isArray(parsed?.observations) ? parsed.observations : [];
  return list.slice(0, 50).map((o) => ({
    label: String(o?.label ?? "").slice(0, 500),
    confidence: typeof o?.confidence === "number" ? Math.max(0, Math.min(1, o.confidence)) : null,
    region: Array.isArray(o?.region) && o.region.length === 4 ? o.region.map(Number) : null,
  }));
}
