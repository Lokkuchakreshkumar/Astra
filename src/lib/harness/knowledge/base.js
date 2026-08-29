/**
 * Knowledge Base (Phase 18) — normalized enterprise knowledge over the
 * document pipeline's chunk store: tenancy, ACLs, provenance, versioning,
 * deletion semantics. Retrieval is permission-aware by construction:
 * chunks outside the requester's ACL never enter the candidate set.
 *
 * Vector search is provider-pluggable; the built-in default is lexical
 * (BM25) so the KB works fully offline/self-hosted. The rag_service
 * sidecar (RAGFlow) can back the same interface for heavy deployments.
 */
import { ulid } from "ulid";
import { retrievalResultSchema } from "../contracts/documents.js";

export class KnowledgeError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const COLLECTIONS = { documents: "documents", chunks: "document_chunks" };

export function tokenize(text) {
  return String(text).toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 1);
}

/** Okapi BM25 over a chunk corpus (k1=1.5, b=0.75). */
export function bm25Score(queryTerms, docTerms, { avgLen, docCount, docFreqs }) {
  const k1 = 1.5;
  const b = 0.75;
  const tf = new Map();
  for (const t of docTerms) tf.set(t, (tf.get(t) ?? 0) + 1);
  let score = 0;
  for (const term of queryTerms) {
    const freq = tf.get(term);
    if (!freq) continue;
    const df = docFreqs.get(term) ?? 0;
    if (!df) continue;
    const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
    score += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * docTerms.length) / (avgLen || 1))));
  }
  return score;
}

export function createKnowledgeBase({ store, clock = () => new Date() }) {
  /** ACL rule: a chunk is visible when it carries no tags (workspace-public)
   *  or the requester holds at least one of its tags. */
  function visible(chunk, requesterAclTags) {
    if (!chunk.aclTags?.length) return true;
    return chunk.aclTags.some((t) => requesterAclTags.includes(t));
  }

  /** All retrievable chunks for a workspace after ACL filtering. */
  async function authorizedChunks({ workspaceId, requesterAclTags = [], documentIds = [] }) {
    const chunks = await store.list(COLLECTIONS.chunks, workspaceId);
    return chunks.filter(
      (c) => visible(c, requesterAclTags) && (!documentIds.length || documentIds.includes(c.documentId))
    );
  }

  /**
   * Lexical retrieval with metadata filters. Returns a RetrievalResult
   * (contract) with per-chunk provenance and scores.
   */
  async function search({ workspaceId, query, requesterAclTags = [], documentIds = [], topK = 8 }) {
    const started = Date.now();
    const candidates = await authorizedChunks({ workspaceId, requesterAclTags, documentIds });
    if (!candidates.length) {
      return retrievalResultSchema.parse({
        id: ulid(), v: 1, workspaceId, query, chunks: [],
        filters: { aclTags: requesterAclTags, documentIds },
        latencyMs: Date.now() - started, createdAt: clock().toISOString(),
      });
    }
    const corpus = candidates.map((c) => ({ chunk: c, terms: tokenize(c.text) }));
    const avgLen = corpus.reduce((s, d) => s + d.terms.length, 0) / corpus.length;
    const docFreqs = new Map();
    for (const { terms } of corpus) {
      for (const t of new Set(terms)) docFreqs.set(t, (docFreqs.get(t) ?? 0) + 1);
    }
    const queryTerms = [...new Set(tokenize(query))];
    const scored = corpus
      .map((d) => ({
        d,
        score: bm25Score(queryTerms, d.terms, { avgLen, docCount: corpus.length, docFreqs }),
      }))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score || a.d.chunk.id.localeCompare(b.d.chunk.id))
      .slice(0, topK);

    return retrievalResultSchema.parse({
      id: ulid(),
      v: 1,
      workspaceId,
      query,
      chunks: scored.map((s, i) => ({
        chunkId: s.d.chunk.id,
        documentId: s.d.chunk.documentId,
        score: s.score,
        rank: i + 1,
        source: "lexical",
        snippet: s.d.chunk.text.slice(0, 500),
        provenance: s.d.chunk.provenance,
      })),
      filters: { aclTags: requesterAclTags, documentIds },
      latencyMs: Date.now() - started,
      createdAt: clock().toISOString(),
    });
  }

  /** Deletion propagation: removing a document removes its chunks (Phase 16
   *  pipeline does the cascade; KB verifies nothing remains retrievable). */
  async function assertDocumentGone({ workspaceId, documentId }) {
    const leftovers = await store.list(COLLECTIONS.chunks, workspaceId, (c) => c.documentId === documentId);
    return leftovers.length === 0;
  }

  /** Source/version/provenance queries. */
  async function provenanceOf({ workspaceId, chunkId }) {
    const chunk = await store.get(COLLECTIONS.chunks, workspaceId, chunkId);
    if (!chunk) throw new KnowledgeError("CHUNK_NOT_FOUND", "chunk not found");
    const document = await store.get(COLLECTIONS.documents, workspaceId, chunk.documentId);
    return { chunk, document };
  }

  return { search, authorizedChunks, visible, assertDocumentGone, provenanceOf };
}
