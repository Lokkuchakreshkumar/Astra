/**
 * Document extractors (Phase 16) — one function per format, each returning
 * a normalized [{ text, provenance }] section list. Provenance is preserved
 * at extraction time: PDF page, XLSX sheet/rows, PPTX slide, DOCX document.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import { promisify } from "node:util";
import mammoth from "mammoth";
import JSZip from "jszip";
import XLSX from "../spreadsheet/xlsx.js";

const execFileP = promisify(execFile);

export class ExtractError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const MIME_BY_EXT = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".tiff": "image/tiff",
  ".bmp": "image/bmp",
};

/** PDF: pdftotext with page breaks (\f), preserving page numbers. */
export async function extractPdf(filePath, { maxPages = 200 } = {}) {
  let stdout;
  try {
    const res = await execFileP("pdftotext", ["-layout", "-l", String(maxPages), filePath, "-"], {
      timeout: 60_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    stdout = res.stdout;
  } catch (err) {
    throw new ExtractError("DOC_PARSE_FAILED", `pdftotext failed: ${String(err?.message ?? err).slice(0, 200)}`);
  }
  const pages = stdout.split("\f").map((t) => t.trim());
  return pages
    .map((text, i) => ({ text, provenance: { page: i + 1 } }))
    .filter((s) => s.text.length > 0);
}

/** DOCX: mammoth → raw text (single-document provenance). */
export async function extractDocx(filePath) {
  try {
    const { value } = await mammoth.extractRawText({ path: filePath });
    const text = value.trim();
    return text ? [{ text, provenance: { page: 1 } }] : [];
  } catch (err) {
    throw new ExtractError("DOC_PARSE_FAILED", `docx extraction failed: ${String(err?.message ?? err).slice(0, 200)}`);
  }
}

/** PPTX: slide XML text extraction, slide-number provenance. */
export async function extractPptx(filePath) {
  let zip;
  try {
    zip = await JSZip.loadAsync(fs.readFileSync(filePath));
  } catch {
    throw new ExtractError("DOC_CORRUPT", "pptx is not a valid zip package");
  }
  const slideNames = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(/slide(\d+)/.exec(a)[1]) - Number(/slide(\d+)/.exec(b)[1]));
  const sections = [];
  for (const name of slideNames) {
    const xml = await zip.file(name).async("string");
    const texts = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]);
    const text = texts.join(" ").trim();
    const slide = Number(/slide(\d+)/.exec(name)[1]);
    if (text) sections.push({ text, provenance: { slide } });
  }
  return sections;
}

/** XLSX/CSV: SheetJS (Apache-2.0 CE) — sheet + row-range provenance. */
export function extractSpreadsheet(filePath) {
  let wb;
  try {
    wb = XLSX.readFile(filePath, { dense: true });
  } catch (err) {
    throw new ExtractError("DOC_PARSE_FAILED", `spreadsheet parse failed: ${String(err?.message ?? err).slice(0, 200)}`);
  }
  const sections = [];
  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: "" });
    if (!rows.length) continue;
    // Chunk rows in blocks so large sheets keep row-range provenance.
    const BLOCK = 100;
    for (let start = 0; start < rows.length; start += BLOCK) {
      const block = rows.slice(start, start + BLOCK);
      const text = block.map((r) => r.map((c) => String(c ?? "")).join(" | ")).join("\n");
      sections.push({
        text,
        provenance: { sheet: sheetName, rowRange: [start + 1, start + block.length] },
      });
    }
  }
  return sections;
}

/** Plain text / markdown. */
export function extractText(filePath) {
  const text = fs.readFileSync(filePath, "utf8").trim();
  return text ? [{ text, provenance: { page: 1 } }] : [];
}

/** Images: OCR via the harness OCR service (blocks carry bboxes). */
export async function extractImage(filePath, { ocrService }) {
  if (!ocrService) throw new ExtractError("OCR_UNAVAILABLE", "no OCR service configured for image documents");
  const result = await ocrService.extract(filePath);
  return result.pages.map((p) => ({
    text: p.text,
    provenance: { page: p.page },
    blocks: p.blocks,
  }));
}

/** Dispatch by extension. All paths throw ExtractError subclasses on failure. */
export async function extractDocument(filePath, opts = {}) {
  const { ocrService } = opts;
  const ext = filePath.slice(filePath.lastIndexOf(".")).toLowerCase();
  switch (ext) {
    case ".pdf": {
      // forceOcr: image-only PDFs (scans) have no text layer for pdftotext.
      if (opts.forceOcr) return { mime: MIME_BY_EXT[ext], sections: await extractImage(filePath, opts) };
      return { mime: MIME_BY_EXT[ext], sections: await extractPdf(filePath) };
    }
    case ".docx":
      return { mime: MIME_BY_EXT[ext], sections: await extractDocx(filePath) };
    case ".pptx":
      return { mime: MIME_BY_EXT[ext], sections: await extractPptx(filePath) };
    case ".xlsx":
    case ".csv":
      return { mime: MIME_BY_EXT[ext], sections: extractSpreadsheet(filePath) };
    case ".txt":
    case ".md":
      return { mime: MIME_BY_EXT[ext], sections: extractText(filePath) };
    case ".png":
    case ".jpg":
    case ".jpeg":
    case ".tiff":
    case ".bmp":
      return { mime: MIME_BY_EXT[ext], sections: await extractImage(filePath, { ocrService }) };
    default:
      throw new ExtractError("DOC_UNSUPPORTED_TYPE", `unsupported document type: ${ext}`);
  }
}
