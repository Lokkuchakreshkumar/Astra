import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ulid } from "ulid";
import {
  inspectImage,
  assertDimensions,
  cropRegion,
  createVisionAdapter,
  parseObservations,
  VisionError,
  IMAGE_LIMITS,
} from "@/lib/harness/vision/perception.js";
import { createModelRegistry } from "@/lib/harness/models/registry.js";

let tmp;
beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "astra-vision-"));
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

function makeImage(file, w = 400, h = 300, color = "red") {
  execFileSync("python3", [
    "-c",
    `from PIL import Image
img = Image.new("RGB", (${w}, ${h}), ${JSON.stringify(color)})
img.save(${JSON.stringify(file)})`,
  ]);
}

const TS = "2026-08-29T00:00:00Z";

function registryWithVision() {
  const reg = createModelRegistry({ clock: () => new Date(TS) });
  reg.registerLocal({
    id: "ollama/llava", v: 1, provider: "ollama", displayName: "llava",
    capabilities: ["text", "vision"], contextSize: 4096, endpoint: "http://localhost:11434/v1",
  });
  return reg;
}

describe("image safety limits (Phase 11)", () => {
  it("accepts valid images and reports type", () => {
    const img = path.join(tmp, "ok.png");
    makeImage(img);
    const buf = fs.readFileSync(img);
    expect(inspectImage(buf).type).toBe("png");
  });

  it("rejects oversized bytes and bad types", () => {
    expect(() => inspectImage(Buffer.alloc(IMAGE_LIMITS.maxBytes + 1, 0))).toThrowError(
      expect.objectContaining({ code: "IMAGE_TOO_LARGE" })
    );
    expect(() => inspectImage(Buffer.from("plain text"))).toThrowError(
      expect.objectContaining({ code: "IMAGE_TYPE_BLOCKED" })
    );
  });

  it("enforces pixel/dimension budgets", () => {
    expect(() => assertDimensions(9000, 10)).toThrowError(expect.objectContaining({ code: "IMAGE_DIMENSION_EXCEEDED" }));
    expect(() => assertDimensions(5000, 5000)).toThrowError(expect.objectContaining({ code: "IMAGE_PIXELS_EXCEEDED" }));
    expect(assertDimensions(100, 100)).toEqual({ width: 100, height: 100 });
  });
});

describe("region extraction (Phase 11)", () => {
  it("crops a region with source reference", async () => {
    const img = path.join(tmp, "crop-src.png");
    makeImage(img, 400, 300);
    const out = path.join(tmp, "crop-out.png");
    const r = await cropRegion(img, { x: 10, y: 20, width: 100, height: 50 }, out);
    expect(fs.existsSync(out)).toBe(true);
    expect(r.region).toEqual({ x: 10, y: 20, width: 100, height: 50 });
    expect(r.sourceFile).toBe(img);
    const { Jimp } = await import("jimp");
    const cropped = await Jimp.read(out);
    expect(cropped.bitmap.width).toBe(100);
    expect(cropped.bitmap.height).toBe(50);
  });

  it("rejects out-of-bounds regions", async () => {
    const img = path.join(tmp, "bounds.png");
    makeImage(img, 100, 100);
    await expect(cropRegion(img, { x: 90, y: 0, width: 50, height: 50 }, path.join(tmp, "x.png"))).rejects.toMatchObject({ code: "REGION_OUT_OF_BOUNDS" });
    await expect(cropRegion(img, { x: -1, y: 0, width: 10, height: 10 }, path.join(tmp, "x.png"))).rejects.toMatchObject({ code: "REGION_INVALID" });
  });
});

describe("vision adapter (Phase 11)", () => {
  it("confidential content without a local vision model fails closed", async () => {
    const reg = createModelRegistry({ clock: () => new Date(TS) }); // empty
    const adapter = createVisionAdapter({ gateway: {}, registry: reg });
    await expect(adapter.analyze({ workspaceId: ulid(), imageBase64: "AAAA", privacyClass: "confidential" })).rejects.toMatchObject({ code: "VISION_UNAVAILABLE" });
  });

  it("routes confidential images only to local vision models", async () => {
    const reg = registryWithVision();
    let captured = null;
    const gateway = {
      complete: async (req) => {
        captured = req;
        return {
          id: ulid(), v: 1, requestId: req.id, model: req.model, provider: "ollama",
          content: '{"observations":[{"label":"a red rectangle","confidence":0.9,"region":null}]}',
          toolCalls: [], finishReason: "stop",
          usage: { inputTokens: 10, outputTokens: 5, costUsd: 0, latencyMs: 50 }, warnings: [],
        };
      },
    };
    const adapter = createVisionAdapter({ gateway, registry: reg });
    const result = await adapter.analyze({ workspaceId: ulid(), imageBase64: "iVBORw0KGgo=", privacyClass: "confidential", source: { artifactId: ulid() }, region: { x: 0, y: 0, width: 10, height: 10 } });
    expect(captured.model).toBe("ollama/llava");
    expect(result.observations[0].label).toBe("a red rectangle");
    expect(result.observations[0].confidence).toBe(0.9);
    expect(result.source.region).toEqual({ x: 0, y: 0, width: 10, height: 10 });
  });

  it("parseObservations tolerates prose-wrapped JSON and plain text", () => {
    expect(parseObservations('Here you go: {"observations":[{"label":"cat","confidence":0.7}]}')[0].label).toBe("cat");
    expect(parseObservations("just a description")[0].label).toBe("just a description");
    expect(parseObservations(null)).toEqual([]);
  });
});
