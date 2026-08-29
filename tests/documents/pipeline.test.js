import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ulid } from "ulid";
import XLSX from "@/lib/harness/spreadsheet/xlsx.js";
import JSZip from "jszip";
import { createJsonStore } from "@/lib/harness/store/json-store.js";
import { createDocumentPipeline } from "@/lib/harness/documents/pipeline.js";
import { createOcrService } from "@/lib/harness/documents/ocr.js";

let root, store, tmp, nowMs;
const WS = ulid();

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-pipe-"));
  tmp = path.join(root, "fixtures");
  fs.mkdirSync(tmp);
  store = createJsonStore({ root: path.join(root, "store") });
  nowMs = Date.parse("2026-08-29T00:00:00Z");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const clock = () => new Date(nowMs);
const pipeline = (withOcr = false) =>
  createDocumentPipeline({
    store,
    clock,
    ocrService: withOcr ? createOcrService() : null,
  });

function makePdf(file, text) {
  execFileSync("python3", [
    "-c",
    `from PIL import Image, ImageDraw, ImageFont
img = Image.new("RGB", (900, 300), "white")
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 36)
ImageDraw.Draw(img).text((30, 120), ${JSON.stringify(text)}, fill="black", font=font)
img.save(${JSON.stringify(file)})`,
  ]);
}

function makeDocx(file, text) {
  execFileSync("python3", [
    "-c",
    `import docx
d = docx.Document()
d.add_paragraph(${JSON.stringify(text)})
d.save(${JSON.stringify(file)})`,
  ]);
}

async function makePptx(file, slides) {
  const zip = new JSZip();
  for (let i = 0; i < slides.length; i++) {
    const xml = `<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${slides[i]}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
    zip.file(`ppt/slides/slide${i + 1}.xml`, xml);
  }
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
}

function makeXlsx(file, sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  }
  XLSX.writeFile(wb, file);
}

describe("document pipeline (Phase 16)", () => {
  it("PDF: text extraction with page provenance, indexed state", async () => {
    const pdf = path.join(tmp, "report.pdf");
    makePdf(pdf, "QUARTERLY INSPECTION REPORT");
    // Image-only PDF → pdftotext finds nothing → OCR fallback kicks in.
    const p = pipeline(true);
    const doc = await p.ingest({ workspaceId: WS, filePath: pdf, name: "report.pdf" });
    expect(doc.state).toBe("indexed");
    const chunks = await p.chunksOf({ workspaceId: WS, documentId: doc.id });
    expect(chunks[0].text.toUpperCase()).toContain("QUARTERLY");
    expect(chunks[0].provenance.page).toBe(1);
    expect(chunks[0].tokenCount).toBeGreaterThan(0);
  }, 120_000);

  it("DOCX: extraction works", async () => {
    const f = path.join(tmp, "notes.docx");
    makeDocx(f, "Vendor SOP section four two one");
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "notes.docx" });
    expect(doc.state).toBe("indexed");
    const chunks = await pipeline().chunksOf({ workspaceId: WS, documentId: doc.id });
    expect(chunks[0].text).toContain("Vendor SOP");
  });

  it("PPTX: slide provenance preserved", async () => {
    const f = path.join(tmp, "deck.pptx");
    await makePptx(f, ["Title Slide Alpha", "Second Slide Beta"]);
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "deck.pptx" });
    expect(doc.state).toBe("indexed");
    const chunks = await pipeline().chunksOf({ workspaceId: WS, documentId: doc.id });
    expect(chunks.map((c) => c.provenance.slide)).toEqual([1, 2]);
    expect(chunks[0].text).toContain("Alpha");
  });

  it("XLSX: sheet + row-range provenance", async () => {
    const f = path.join(tmp, "data.xlsx");
    makeXlsx(f, { Sales: [["region", "amount"], ["north", 10], ["south", 20]], Meta: [["k", "v"]] });
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "data.xlsx" });
    expect(doc.state).toBe("indexed");
    const chunks = await pipeline().chunksOf({ workspaceId: WS, documentId: doc.id });
    const sales = chunks.find((c) => c.provenance.sheet === "Sales");
    expect(sales.provenance.rowRange).toEqual([1, 3]);
    expect(sales.text).toContain("north");
  });

  it("TXT/MD/CSV ingestion", async () => {
    const f = path.join(tmp, "notes.md");
    fs.writeFileSync(f, "# Title\n\nmarkdown body");
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "notes.md" });
    expect(doc.state).toBe("indexed");
    const csv = path.join(tmp, "data.csv");
    fs.writeFileSync(csv, "a,b\n1,2");
    const doc2 = await pipeline().ingest({ workspaceId: WS, filePath: csv, name: "data.csv" });
    expect(doc2.state).toBe("indexed");
  });

  it("corrupt files fail safely into quarantine, nothing indexed", async () => {
    const f = path.join(tmp, "fake.pdf");
    fs.writeFileSync(f, "this is not a pdf");
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "fake.pdf" });
    expect(["quarantined", "failed"]).toContain(doc.state);
    expect(doc.error).toBeTruthy();
    const chunks = await pipeline().chunksOf({ workspaceId: WS, documentId: doc.id });
    expect(chunks).toHaveLength(0);
  });

  it("wrong magic bytes → validation failure (quarantine)", async () => {
    const f = path.join(tmp, "evil.pdf");
    fs.writeFileSync(f, "#!/bin/sh\necho pwned");
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "evil.pdf" });
    expect(doc.state).toBe("quarantined");
    expect(doc.error).toContain("does not match");
  });

  it("unsupported types are rejected", async () => {
    const f = path.join(tmp, "prog.exe");
    fs.writeFileSync(f, "MZ....");
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "prog.exe" });
    expect(doc.state).toBe("quarantined");
  });

  it("deletion removes the document AND all chunks", async () => {
    const f = path.join(tmp, "doc.txt");
    fs.writeFileSync(f, "to be deleted");
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "doc.txt" });
    expect(doc.state).toBe("indexed");
    const removed = await pipeline().remove({ workspaceId: WS, documentId: doc.id });
    expect(removed).toBeGreaterThan(0);
    expect(await store.get("documents", WS, doc.id)).toBeNull();
    expect(await store.list("document_chunks", WS, (c) => c.documentId === doc.id)).toHaveLength(0);
  });

  it("reindex replaces chunks idempotently", async () => {
    const f = path.join(tmp, "doc.txt");
    fs.writeFileSync(f, "version one");
    const p = pipeline();
    const doc1 = await p.ingest({ workspaceId: WS, filePath: f, name: "doc.txt" });
    fs.writeFileSync(f, "version two content");
    const doc2 = await p.reindex({ workspaceId: WS, documentId: doc1.id, filePath: f });
    const chunks = await p.chunksOf({ workspaceId: WS, documentId: doc2.id });
    expect(chunks).toHaveLength(1);
    expect(chunks[0].text).toContain("version two");
    // No stale chunks from the first ingest remain anywhere.
    const allChunks = await store.list("document_chunks", WS);
    expect(allChunks.every((c) => c.text.includes("version two"))).toBe(true);
  });

  it("chunking splits long sections with bounded sizes", async () => {
    const f = path.join(tmp, "long.txt");
    fs.writeFileSync(f, "x".repeat(10_000));
    const doc = await pipeline().ingest({ workspaceId: WS, filePath: f, name: "long.txt" });
    const chunks = await pipeline().chunksOf({ workspaceId: WS, documentId: doc.id });
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.every((c) => c.text.length <= 4000)).toBe(true);
  });
});
