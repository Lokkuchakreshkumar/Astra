/**
 * OCR (Phase 12) — extract text from images/PDFs with page/region
 * coordinates. Engine-pluggable; the default engine drives the local
 * Tesseract CLI (Apache-2.0) and parses its TSV into a normalized
 * page/block/line/bbox hierarchy with confidence + language metadata.
 * All inputs are validated (magic bytes, size) and executions time out.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

export class OcrError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const OCR_LIMITS = {
  maxFileBytes: 50 * 1024 * 1024,
  maxPages: 50,
  timeoutMs: 120_000,
};

const MAGIC = [
  ["png", [0x89, 0x50, 0x4e, 0x47]],
  ["jpg", [0xff, 0xd8, 0xff]],
  ["tiff", [0x49, 0x49, 0x2a, 0x00]],
  ["tiff", [0x4d, 0x4d, 0x00, 0x2a]],
  ["bmp", [0x42, 0x4d]],
  ["pdf", [0x25, 0x50, 0x44, 0x46]],
  ["webp", [0x52, 0x49, 0x46, 0x46]],
];

export function sniffImageType(buffer) {
  for (const [type, sig] of MAGIC) {
    if (sig.every((b, i) => buffer[i] === b)) return type;
  }
  return null;
}

/** Parse tesseract TSV into page→block→line structure with bboxes. */
export function parseTesseractTsv(tsv) {
  const lines = tsv.split("\n");
  if (!lines.length || !lines[0].startsWith("level")) {
    throw new OcrError("OCR_OUTPUT_INVALID", "unexpected tesseract TSV output");
  }
  const words = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const cols = line.split("\t");
    if (cols.length < 12) continue;
    const [level, page, block, par, lineNo, wordNo, left, top, width, height, conf, text] = cols;
    if (Number(level) !== 5) continue; // words only; hierarchy derived
    const confidence = Number(conf);
    if (confidence < 0) continue; // structural rows
    words.push({
      page: Number(page),
      block: Number(block),
      line: Number(lineNo),
      text,
      confidence: confidence / 100,
      bbox: [Number(left), Number(top), Number(width), Number(height)],
    });
  }

  const byLine = new Map();
  for (const w of words) {
    const key = `${w.block}:${w.line}`;
    if (!byLine.has(key)) byLine.set(key, { block: w.block, line: w.line, words: [] });
    byLine.get(key).words.push(w);
  }
  const blocks = [];
  for (const { words: ws } of byLine.values()) {
    ws.sort((a, b) => a.bbox[0] - b.bbox[0]);
    const x = Math.min(...ws.map((w) => w.bbox[0]));
    const y = Math.min(...ws.map((w) => w.bbox[1]));
    const right = Math.max(...ws.map((w) => w.bbox[0] + w.bbox[2]));
    const bottom = Math.max(...ws.map((w) => w.bbox[1] + w.bbox[3]));
    blocks.push({
      text: ws.map((w) => w.text).join(" "),
      confidence: ws.reduce((s, w) => s + w.confidence, 0) / ws.length,
      bbox: [x, y, right - x, bottom - y],
      words: ws,
    });
  }
  blocks.sort((a, b) => a.bbox[1] - b.bbox[1] || a.bbox[0] - b.bbox[0]);
  return blocks;
}

async function tesseractAvailable(bin) {
  try {
    await execFileP(bin, ["--version"], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

export function createTesseractEngine({ bin = "tesseract", pdftoppmBin = "pdftoppm", limits = OCR_LIMITS } = {}) {
  async function ocrImage(imagePath, { language = "eng", psm = "3", timeoutMs } = {}) {
    const { stdout } = await execFileP(
      bin,
      [imagePath, "stdout", "-l", language, "--psm", psm, "tsv"],
      { timeout: timeoutMs ?? limits.timeoutMs, maxBuffer: 64 * 1024 * 1024 }
    );
    return parseTesseractTsv(stdout);
  }

  async function pdfToImages(pdfPath, outDir, { maxPages } = {}) {
    const outPrefix = path.join(outDir, "page");
    await execFileP(
      pdftoppmBin,
      ["-png", "-r", "150", "-l", String(maxPages ?? limits.maxPages), pdfPath, outPrefix],
      { timeout: limits.timeoutMs }
    );
    return fs
      .readdirSync(outDir)
      .filter((f) => f.startsWith("page-") && f.endsWith(".png"))
      .sort()
      .map((f) => path.join(outDir, f));
  }

  return {
    id: "tesseract",
    available: () => tesseractAvailable(bin),

    /**
     * Extract normalized OCR from an image or PDF file.
     * Returns { source, engine, language, pages: [{ page, blocks, text }] }.
     */
    async extract(filePath, { language = "eng", maxPages, timeoutMs } = {}) {
      const st = fs.statSync(filePath);
      if (st.size > limits.maxFileBytes) {
        throw new OcrError("OCR_FILE_TOO_LARGE", `file exceeds ${limits.maxFileBytes} bytes`);
      }
      const head = Buffer.alloc(8);
      const fd = fs.openSync(filePath, "r");
      fs.readSync(fd, head, 0, 8, 0);
      fs.closeSync(fd);
      const type = sniffImageType(head);
      if (!type) throw new OcrError("OCR_UNSUPPORTED_TYPE", "unrecognized file type (magic bytes)");

      if (type === "pdf") {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "astra-ocr-"));
        try {
          const images = await pdfToImages(filePath, tmp, { maxPages });
          const pages = [];
          for (let i = 0; i < images.length; i++) {
            const blocks = await ocrImage(images[i], { language, timeoutMs });
            pages.push({ page: i + 1, blocks, text: blocks.map((b) => b.text).join("\n") });
          }
          return { source: filePath, engine: "tesseract", language, pages };
        } finally {
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      }

      const blocks = await ocrImage(filePath, { language, timeoutMs });
      return {
        source: filePath,
        engine: "tesseract",
        language,
        pages: [{ page: 1, blocks, text: blocks.map((b) => b.text).join("\n") }],
      };
    },
  };
}

/** OCR service facade: chooses the first available engine. */
export function createOcrService({ engines = [createTesseractEngine()] } = {}) {
  async function availableEngine() {
    for (const e of engines) {
      if (await e.available()) return e;
    }
    return null;
  }
  return {
    async extract(filePath, opts) {
      const engine = await availableEngine();
      if (!engine) throw new OcrError("OCR_UNAVAILABLE", "no OCR engine available (fail closed)");
      try {
        return await engine.extract(filePath, opts);
      } catch (err) {
        if (err instanceof OcrError) throw err;
        throw new OcrError("OCR_FAILED", `OCR failed: ${String(err?.message ?? err).slice(0, 200)}`);
      }
    },
    available: availableEngine,
  };
}
