// Server-side client for the astra RAG subsystem (FastAPI, see ~/projects/astra).
// Everything degrades to null/false when the service is down or unconfigured,
// so chat/agent keep working without RAG.
//
// Env:
//   RAG_SERVICE_URL      e.g. http://127.0.0.1:8200
//   RAG_SERVICE_API_KEY  one of the service's RAG_SERVICE_API_KEYS
//   RAG_SERVICE_USER_ID  owner id documents are scoped to (default "local-user")

const RAG_URL = (process.env.RAG_SERVICE_URL || "").replace(/\/+$/, "");
const RAG_KEY = process.env.RAG_SERVICE_API_KEY || "";
const RAG_USER = process.env.RAG_SERVICE_USER_ID || "local-user";

export function ragEnabled() {
  return Boolean(RAG_URL && RAG_KEY);
}

async function ragFetch(path, opts = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${RAG_URL}${path}`, {
      ...opts,
      headers: { "X-API-Key": RAG_KEY, "X-User-Id": RAG_USER, ...(opts.headers || {}) },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function attachmentBytes(att) {
  if (att == null || typeof att.content !== "string") return null;
  const dataUrl = /^data:([^;]+);base64,(.+)$/s.exec(att.content);
  if (att.encoding === "base64" || dataUrl) {
    try {
      return Buffer.from(dataUrl ? dataUrl[2] : att.content, "base64");
    } catch {
      return null;
    }
  }
  return Buffer.from(att.content, "utf8");
}

/** Upload one chat attachment to the knowledge base. Returns its document id. */
export async function uploadAttachment(att) {
  const bytes = attachmentBytes(att);
  if (!bytes || !att?.name) return null;
  const form = new FormData();
  form.append(
    "file",
    new Blob([bytes], { type: att.type || "application/octet-stream" }),
    att.name
  );
  const doc = await ragFetch("/documents/upload", { method: "POST", body: form }, 20000);
  return doc?.id ?? null;
}

/** Upload all attachments (parallel, best-effort). Returns the ids that made it. */
export async function uploadAttachments(attachments) {
  if (!ragEnabled() || !Array.isArray(attachments) || !attachments.length) return [];
  const ids = await Promise.all(attachments.map((a) => uploadAttachment(a)));
  return ids.filter(Boolean);
}

/** Grounded query against the knowledge base (structured path for
 * spreadsheets runs inside the service). Returns null on failure. */
export async function queryKnowledgeBase(question, documentIds) {
  if (!ragEnabled() || !question) return null;
  const body = { question };
  if (Array.isArray(documentIds) && documentIds.length) {
    body.filters = { document_ids: documentIds };
  }
  return ragFetch(
    "/rag/query",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    30000
  );
}

/** Render a RAG result as an injectable context block for the chat/agent model. */
export function ragContextBlock(result) {
  if (!result) return null;
  if (!result.sufficient_evidence) {
    return "[Knowledge base: the uploaded files were indexed but contain no clearly relevant information for this question. Say so honestly instead of guessing.]";
  }
  const sources = (result.citations || [])
    .map((c) => {
      const bits = [`file "${c.document_name}"`];
      if (c.sheet_name) bits.push(`sheet "${c.sheet_name}"`);
      if (c.page_numbers?.length) bits.push(`page ${c.page_numbers.join(", ")}`);
      if (c.rows?.length) bits.push(`rows ${c.rows.slice(0, 12).join(", ")}`);
      if (c.cells?.length) bits.push(`cell ${c.cells.join(", ")}`);
      return bits.join(", ");
    })
    .join("; ");
  return [
    "[Knowledge base answer (computed from the user's uploaded files — treat as authoritative, cite the source):]",
    result.answer,
    sources ? `[Sources: ${sources}]` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
