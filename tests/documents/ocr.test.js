import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  createTesseractEngine,
  createOcrService,
  parseTesseractTsv,
  sniffImageType,
  OcrError,
} from "@/lib/harness/documents/ocr.js";

let tmp;
beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "astra-ocr-test-"));
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** Generate a PNG with known text via PIL (deterministic fixture). */
function makeTextImage(file, text) {
  execFileSync("python3", [
    "-c",
    `from PIL import Image, ImageDraw, ImageFont
img = Image.new("RGB", (800, 200), "white")
d = ImageDraw.Draw(img)
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 48)
d.text((20, 70), ${JSON.stringify(text)}, fill="black", font=font)
img.save(${JSON.stringify(file)})`,
  ]);
}

describe("OCR (Phase 12)", () => {
  it("magic-byte sniffing identifies types", () => {
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2]))).toBe("png");
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(sniffImageType(Buffer.from("%PDF-1.7"))).toBe("pdf");
    expect(sniffImageType(Buffer.from("garbage!"))).toBeNull();
  });

  it("TSV parser normalizes blocks/lines/bboxes/confidence", () => {
    const tsv = [
      "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
      "5\t1\t1\t1\t1\t1\t10\t10\t50\t20\t95.5\tHello",
      "5\t1\t1\t1\t1\t2\t70\t10\t50\t20\t90.0\tworld",
      "5\t1\t2\t1\t1\t1\t10\t50\t80\t20\t88\tsecond",
    ].join("\n");
    const blocks = parseTesseractTsv(tsv);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].text).toBe("Hello world");
    expect(blocks[0].bbox).toEqual([10, 10, 110, 20]);
    expect(blocks[0].confidence).toBeCloseTo(0.9275, 3);
    expect(blocks[1].text).toBe("second");
  });

  it("printed-document OCR works end-to-end with provenance", async () => {
    const img = path.join(tmp, "hello.png");
    makeTextImage(img, "ASTRA OCR TEST 123");
    const ocr = createOcrService({ engines: [createTesseractEngine()] });
    const result = await ocr.extract(img);
    expect(result.engine).toBe("tesseract");
    expect(result.pages).toHaveLength(1);
    const text = result.pages[0].text.toUpperCase();
    expect(text).toContain("ASTRA");
    expect(text).toContain("OCR");
    expect(result.pages[0].blocks[0].bbox).toHaveLength(4);
    expect(result.pages[0].blocks[0].confidence).toBeGreaterThan(0.3);
  }, 60_000);

  it("scanned multi-page PDF retains page references", async () => {
    const pdf = path.join(tmp, "multi.pdf");
    execFileSync("python3", [
      "-c",
      `from PIL import Image, ImageDraw, ImageFont
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 48)
pages = []
for label in ["PAGE ONE ALPHA", "PAGE TWO BETA"]:
    img = Image.new("RGB", (900, 300), "white")
    ImageDraw.Draw(img).text((30, 120), label, fill="black", font=font)
    pages.append(img)
pages[0].save(${JSON.stringify(pdf)}, save_all=True, append_images=pages[1:])`,
    ]);
    const ocr = createOcrService();
    const result = await ocr.extract(pdf);
    expect(result.pages.length).toBe(2);
    expect(result.pages[0].page).toBe(1);
    expect(result.pages[0].text.toUpperCase()).toContain("ALPHA");
    expect(result.pages[1].page).toBe(2);
    expect(result.pages[1].text.toUpperCase()).toContain("BETA");
  }, 120_000);

  it("corrupt files fail safely with a coded error", async () => {
    const bad = path.join(tmp, "corrupt.png");
    fs.writeFileSync(bad, "not an image at all");
    const ocr = createOcrService();
    await expect(ocr.extract(bad)).rejects.toMatchObject({ code: "OCR_UNSUPPORTED_TYPE" });
  });

  it("size limits are enforced", async () => {
    const big = path.join(tmp, "big.png");
    fs.writeFileSync(big, Buffer.alloc(2 * 1024 * 1024, 1));
    const ocr = createOcrService({ engines: [createTesseractEngine({ limits: { maxFileBytes: 1024, maxPages: 5, timeoutMs: 5000 } })] });
    await expect(ocr.extract(big)).rejects.toMatchObject({ code: "OCR_FILE_TOO_LARGE" });
  });
});
