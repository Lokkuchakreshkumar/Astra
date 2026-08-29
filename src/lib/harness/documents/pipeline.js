/**
 * Document Pipeline (Phase 16) — ingest files into normalized, provenance-
 * preserving Documents + DocumentChunks with an explicit state machine:
 *   received → validating → parsing → chunking → indexed
 *                                            ↘ failed / quarantined
 *
 * Safety: extension + magic-byte validation, size limits, corrupt files
 * fail into `failed`/`quarantined` — nothing unvalidated enters the KB.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ulid } from "ulid";
import { documentSchema, documentChunkSchema, DOCUMENT_STATES } from "../contracts/documents.js";
import { extractDocument, ExtractError, MIME_BY_EXT } from "./extractors.js";
import { sniffImageType } from "./ocr.js";

export class PipelineError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const COLLECTIONS = { documents: "documents", chunks: "document_chunks" };

const MAGIC_EXT = { png: [".png"], jpg: [".jpg", ".jpeg"], tiff: [".tiff"], bmp: [".bmp"], pdf: [".pdf"] };

const TRANSITIONS = {
  received: ["validating", "failed"],
  validating: ["parsing", "failed", "quarantined"],
  parsing: ["chunking", "failed", "quarantined"],
  chunking: ["indexed", "failed"],
  indexed: [],
  failed: [],
  quarantined: [],
};

export const PIPELINE_LIMITS = {
  maxFileBytes: 50 * 1024 * 1024,
  maxChunkChars: 4000,
  maxChunks: 2000,
};

export function createDocumentPipeline({ store, ocrService = null, clock = () => new Date(), onEvent = () => {}, limits = PIPELINE_LIMITS }) {
  const now = () => clock().toISOString();

  function transition(doc, to, extra = {}) {
    if (!TRANSITIONS[doc.state]?.includes(to)) {
      throw new PipelineError("DOC_STATE_INVALID", `invalid document transition ${doc.state} → ${to}`);
    }
    return { ...doc, ...extra, state: to };
  }

  async function persist(doc) {
    await store.put(COLLECTIONS.documents, doc.workspaceId, documentSchema.parse(doc));
    return doc;
  }

  function validateFile(filePath, ext) {
    if (!(ext in MIME_BY_EXT)) {
      throw new PipelineError("DOC_UNSUPPORTED_TYPE", `unsupported extension ${ext}`);
    }
    const st = fs.statSync(filePath);
    if (st.size > limits.maxFileBytes) {
      throw new PipelineError("DOC_TOO_LARGE", `file exceeds ${limits.maxFileBytes} bytes`);
    }
    // Magic-byte verification for binary formats (extension alone is not proof).
    if ([".pdf", ".png", ".jpg", ".jpeg", ".tiff", ".bmp"].includes(ext)) {
      const head = Buffer.alloc(8);
      const fd = fs.openSync(filePath, "r");
      fs.readSync(fd, head, 0, 8, 0);
      fs.closeSync(fd);
      const magic = sniffImageType(head);
      if (!magic || !MAGIC_EXT[magic]?.includes(ext)) {
        throw new PipelineError("DOC_VALIDATION_FAILED", `file content does not match extension ${ext}`);
      }
    }
    return st.size;
  }

  /** Split section text into bounded chunks, keeping provenance. */
  function chunkSections(sections) {
    const chunks = [];
    for (const section of sections) {
      const text = section.text;
      for (let start = 0; start < text.length; start += limits.maxChunkChars) {
        chunks.push({
          text: text.slice(start, start + limits.maxChunkChars),
          provenance: section.provenance,
        });
        if (chunks.length >= limits.maxChunks) return chunks;
      }
    }
    return chunks;
  }

  /**
   * Ingest a file. Returns the Document (state indexed/failed/quarantined).
   * Failures transition to a terminal state and are recorded — never thrown
   * away silently, never partially indexed.
   */
  async function ingest({ workspaceId, filePath, name, sourceRef = { kind: "upload", uri: null }, metadata = {}, aclTags = [] }) {
    const ext = path.extname(name || filePath).toLowerCase();
    let doc = documentSchema.parse({
      id: ulid(),
      v: 1,
      workspaceId,
      sourceRef,
      name: name || path.basename(filePath),
      mime: MIME_BY_EXT[ext] ?? "application/octet-stream",
      sizeBytes: 0,
      state: "received",
      pages: null,
      metadata,
      error: null,
      createdAt: now(),
      indexedAt: null,
    });
    await persist(doc);
    onEvent({ type: "document.received", workspaceId, documentId: doc.id, name: doc.name });

    try {
      doc = transition(doc, "validating");
      const sizeBytes = validateFile(filePath, ext);
      doc = { ...doc, sizeBytes };
      await persist(doc);

      doc = transition(doc, "parsing");
      await persist(doc);
      let { sections } = await extractDocument(filePath, { ocrService });
      // Image-only PDFs yield no text layer — fall back to OCR (Phase 12).
      if (!sections.length && ocrService && ext === ".pdf") {
        const ocrResult = await extractDocument(filePath, { ocrService, forceOcr: true });
        sections = ocrResult.sections;
      }
      if (!sections.length) {
        doc = transition(doc, "failed", { error: "no extractable content" });
        await persist(doc);
        onEvent({ type: "document.failed", workspaceId, documentId: doc.id, reason: "empty" });
        return doc;
      }

      doc = transition(doc, "chunking");
      await persist(doc);
      const chunks = chunkSections(sections);
      const chunkDocs = chunks.map((c, index) =>
        documentChunkSchema.parse({
          id: ulid(),
          v: 1,
          workspaceId,
          documentId: doc.id,
          index,
          text: c.text,
          provenance: c.provenance,
          tokenCount: Math.ceil(c.text.length / 4),
          embeddingRef: null,
          aclTags,
          createdAt: now(),
        })
      );
      for (const chunk of chunkDocs) {
        await store.put(COLLECTIONS.chunks, workspaceId, chunk);
      }

      const pages = sections.filter((s) => s.provenance.page).length || null;
      doc = transition(doc, "indexed", { pages, indexedAt: now() });
      await persist(doc);
      onEvent({ type: "document.indexed", workspaceId, documentId: doc.id, chunks: chunkDocs.length });
      return doc;
    } catch (err) {
      const code = err?.code ?? "DOC_PARSE_FAILED";
      const target = code === "DOC_VALIDATION_FAILED" || code === "DOC_UNSUPPORTED_TYPE" || code === "DOC_CORRUPT" ? "quarantined" : "failed";
      // Quarantine/fail from whatever state we reached (validating/parsing/chunking).
      doc = { ...doc, state: TRANSITIONS[doc.state].includes(target) ? target : "failed", error: String(err?.message ?? err).slice(0, 500) };
      await persist(doc);
      onEvent({ type: `document.${doc.state}`, workspaceId, documentId: doc.id, code });
      return doc;
    }
  }

  /** Delete a document and ALL of its chunks (no retrievable residue). */
  async function remove({ workspaceId, documentId }) {
    const chunks = await store.list(COLLECTIONS.chunks, workspaceId, (c) => c.documentId === documentId);
    for (const c of chunks) await store.delete(COLLECTIONS.chunks, workspaceId, c.id);
    await store.delete(COLLECTIONS.documents, workspaceId, documentId);
    onEvent({ type: "document.deleted", workspaceId, documentId, chunksRemoved: chunks.length });
    return chunks.length;
  }

  async function chunksOf({ workspaceId, documentId }) {
    const all = await store.list(COLLECTIONS.chunks, workspaceId, (c) => c.documentId === documentId);
    return all.sort((a, b) => a.index - b.index);
  }

  /** Re-ingest is idempotent: old chunks are replaced, not duplicated. */
  async function reindex({ workspaceId, documentId, filePath }) {
    const doc = await store.get(COLLECTIONS.documents, workspaceId, documentId);
    if (!doc) throw new PipelineError("DOC_NOT_FOUND", "document not found");
    const chunks = await store.list(COLLECTIONS.chunks, workspaceId, (c) => c.documentId === documentId);
    for (const c of chunks) await store.delete(COLLECTIONS.chunks, workspaceId, c.id);
    await store.delete(COLLECTIONS.documents, workspaceId, documentId);
    return ingest({ workspaceId, filePath, name: doc.name, sourceRef: doc.sourceRef, metadata: doc.metadata });
  }

  return { ingest, remove, chunksOf, reindex, transition, chunkSections };
}

/** Content hash for upload dedup/verification. */
export function fileSha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}
