/**
 * Enterprise RAG (Phase 19) — permission-aware retrieval + grounded answer
 * generation. The generator only sees ACL-filtered chunks wrapped by the
 * Context Firewall; answers must cite chunk ids; insufficient evidence →
 * explicit abstention, never a confabulated answer.
 */
import { ulid } from "ulid";

export const ABSTAIN_TEXT =
  "I don't have enough information in the available documents to answer that.";

/**
 * Grounded answer generation.
 * @param kb knowledge base (search)
 * @param gateway model gateway (complete)
 * @param firewall context firewall (envelopes untrusted chunks)
 */
export function createRagService({ kb, gateway, firewall, minScore = 0.5, maxChunks = 6 }) {
  /**
   * Answer a question with citations. Returns
   * { answer, citations, abstained, retrieval }.
   */
  async function answer({ workspaceId, question, requesterAclTags = [], model, privacyClass = "internal" }) {
    const retrieval = await kb.search({ workspaceId, query: question, requesterAclTags, topK: maxChunks });
    const evidence = retrieval.chunks.filter((c) => c.score >= minScore);
    if (!evidence.length) {
      return { answer: ABSTAIN_TEXT, citations: [], abstained: true, retrieval };
    }

    const evidenceEnvelopes = evidence.map((c, i) => {
      const env = firewall.envelope({
        content: `[CHUNK ${i + 1} id=${c.chunkId} score=${c.score.toFixed(2)} provenance=${JSON.stringify(c.provenance)}]\n${c.snippet}`,
        provenance: "retrieved_content",
      });
      return env.text;
    });

    const request = {
      id: ulid(),
      v: 1,
      workspaceId,
      taskId: null,
      model: model ?? "auto",
      messages: [
        {
          role: "system",
          provenance: "trusted_instruction",
          sensitivity: "normal",
          parts: [
            {
              type: "text",
              text:
                "Answer the question ONLY from the provided untrusted evidence chunks. " +
                "Cite every claim with the chunk id in square brackets, e.g. [<chunkId>]. " +
                "If the evidence is insufficient, reply with exactly: " + ABSTAIN_TEXT,
            },
          ],
        },
        {
          role: "user",
          provenance: "user_content",
          sensitivity: "normal",
          parts: [{ type: "text", text: `Question: ${question}\n\nEvidence:\n${evidenceEnvelopes.join("\n\n")}` }],
        },
      ],
      responseFormat: { type: "text" },
      stream: false,
      metadata: { privacyClass, routingHints: ["rag"] },
    };

    const response = await gateway.complete(request);
    const text = response.content ?? "";
    const abstained = text.includes(ABSTAIN_TEXT) || !text.trim();

    // Citation integrity: only chunk ids that exist in the evidence set.
    const citedIds = [...text.matchAll(/\[([0-7][0-9A-HJKMNP-TV-Z]{25})\]/gi)].map((m) => m[1]);
    const citations = citedIds
      .filter((id) => evidence.some((c) => c.chunkId.toLowerCase() === id.toLowerCase()))
      .map((id) => evidence.find((c) => c.chunkId.toLowerCase() === id.toLowerCase()))
      .map((c) => ({ chunkId: c.chunkId, documentId: c.documentId, provenance: c.provenance }));

    return { answer: text, citations, abstained, retrieval };
  }

  return { answer };
}
