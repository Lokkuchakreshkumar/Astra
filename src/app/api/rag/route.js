import { sovereignKnowledge } from "../../../lib/harness/rag/sop_engine.js";

// GET /api/rag — List all indexed private documents and knowledge status
export async function GET() {
  const docs = sovereignKnowledge.listDocuments();
  return Response.json({
    status: "online",
    engine: "Astra Sovereign Knowledge RAG (PS26117)",
    mode: "air-gapped-on-device",
    totalDocuments: docs.length,
    documents: docs,
  });
}

// POST /api/rag — Query or index private knowledge
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { action = "query", query, topK = 3, category, document } = body || {};

  // Action: Ingest new document
  if (action === "index" && document) {
    if (!document.id || !document.content) {
      return Response.json({ error: "document must have 'id' and 'content'" }, { status: 400 });
    }
    const result = sovereignKnowledge.indexDocument(document);
    return Response.json({ status: "indexed", ...result });
  }

  // Action: Query private knowledge base
  if (!query || typeof query !== "string") {
    return Response.json({ error: "query field is required and must be a string" }, { status: 400 });
  }

  const results = sovereignKnowledge.query(query, { topK, category });

  return Response.json({
    query,
    totalMatches: results.length,
    citations: results,
  });
}
