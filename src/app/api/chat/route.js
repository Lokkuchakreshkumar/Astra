// Astra model gateway — one endpoint, two interchangeable providers.
//   cloud → OpenRouter            (OPENROUTER_API_KEY or OPENROUTER_KEY, OPENROUTER_MODEL)
//   local → any OpenAI-compatible (LOCAL_LLM_BASE_URL, LOCAL_LLM_MODEL, LOCAL_LLM_API_KEY)
// Both speak the same /chat/completions SSE dialect, so the agent on top
// never knows which side answered.

const SYSTEM_PROMPT = [
  "You are Astra, the assistant inside a security-controlled agent harness.",
  "Answer directly, use Markdown (headings, lists, tables, fenced code) when it helps,",
  "and keep the tone calm and precise. Never invent tool results or audit data.",
].join(" ");

// Cloud model allowlist — the gateway only routes to these, never to an
// arbitrary id the client sends up. `icon` maps to a provider mark client-side.
const CLOUD_MODELS = [
  { id: "nvidia/nemotron-3.5-lightning:free", label: "Nemotron 3.5 Lightning", icon: "nvidia", free: true },
  { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B", icon: "google", free: true },
  { id: "minimax/minimax-m3:free", label: "MiniMax M3", icon: "minimax", free: true },
  { id: "openai/gpt-4o-mini", label: "GPT-4o mini", icon: "openrouter", free: false },
];

// Context windows come from OpenRouter's live catalog, cached for an hour.
// The static map is the floor when the catalog can't be fetched.
const CONTEXT_FALLBACK = {
  "nvidia/nemotron-3.5-lightning:free": 1000000,
  "google/gemma-4-31b-it:free": 262144,
  "minimax/minimax-m3:free": 1048576,
  "openai/gpt-4o-mini": 128000,
};

let catalogCache = { at: 0, map: null };

async function contextMap() {
  if (catalogCache.map && Date.now() - catalogCache.at < 3600_000) return catalogCache.map;
  try {
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`catalog ${res.status}`);
    const { data } = await res.json();
    const map = { ...CONTEXT_FALLBACK };
    for (const m of data ?? []) {
      if (m?.id && Number.isFinite(m?.context_length)) map[m.id] = m.context_length;
    }
    catalogCache = { at: Date.now(), map };
  } catch {
    catalogCache = { at: Date.now(), map: catalogCache.map ?? CONTEXT_FALLBACK };
  }
  return catalogCache.map;
}

function cloudModels() {
  const envModel = (process.env.OPENROUTER_MODEL || "").trim();
  if (envModel && !CLOUD_MODELS.some((m) => m.id === envModel)) {
    return [{ id: envModel, label: envModel.split("/").pop(), icon: "openrouter", free: false }, ...CLOUD_MODELS];
  }
  return CLOUD_MODELS;
}

function providerConfig(mode) {
  if (mode === "local") {
    return {
      mode,
      baseURL: (process.env.LOCAL_LLM_BASE_URL || "http://localhost:11434/v1").replace(/\/+$/, ""),
      apiKey: process.env.LOCAL_LLM_API_KEY || "ollama",
      model: process.env.LOCAL_LLM_MODEL || "llama3.1:8b",
      configured: true, // local servers need no key
    };
  }
  const apiKey = (process.env.OPENROUTER_API_KEY || process.env.OPENROUTER_KEY || "").trim();
  const models = cloudModels();
  return {
    mode: "cloud",
    baseURL: "https://openrouter.ai/api/v1",
    apiKey,
    models,
    model: models.some((m) => m.id === (process.env.OPENROUTER_MODEL || "").trim())
      ? process.env.OPENROUTER_MODEL.trim()
      : models[0].id,
    configured: Boolean(apiKey),
  };
}

// GET → which providers are ready, so the UI can show an honest status pill.
export async function GET() {
  const cloud = providerConfig("cloud");
  const local = providerConfig("local");
  const ctx = await contextMap();
  return Response.json({
    cloud: {
      model: cloud.model,
      models: cloud.models.map((m) => ({ ...m, context: ctx[m.id] ?? null })),
      ready: cloud.configured,
    },
    local: { model: local.model, baseURL: local.baseURL, ready: await pingLocal(local) },
  });
}

async function pingLocal(local) {
  try {
    const res = await fetch(`${local.baseURL}/models`, {
      headers: { Authorization: `Bearer ${local.apiKey}` },
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { messages, mode, attachments } = body ?? {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "messages must be a non-empty array." }, { status: 400 });
  }

  // RAG: when the turn carries files, index them in the knowledge base and
  // inject the grounded answer (+ sources) into the last user turn. Exact
  // spreadsheet questions are computed deterministically inside the service.
  // Silently skipped when the RAG service is down — chat keeps working.
  if (Array.isArray(attachments) && attachments.length) {
    try {
      const { uploadAttachments, queryKnowledgeBase, ragContextBlock } = await import("@/lib/rag-service");
      const docIds = await uploadAttachments(attachments);
      const lastUser = [...messages].reverse().find((m) => m.role === "user");
      if (lastUser) {
        const question = String(lastUser.content).split("\n\nAttached files:")[0];
        const rag = await queryKnowledgeBase(question, docIds.length ? docIds : undefined);
        const block = ragContextBlock(rag);
        if (block) {
          lastUser.content = `${lastUser.content}\n\n${block}`;
        }
      }
    } catch {
      // RAG must never break the chat path
    }
  }

  const cfg = providerConfig(mode === "local" ? "local" : "cloud");
  if (!cfg.configured) {
    return Response.json(
      { error: "Cloud mode needs an OpenRouter key. Set OPENROUTER_KEY in .env and restart the dev server." },
      { status: 400 }
    );
  }
  // Cloud: honor the pick only if it is on the allowlist; local: env-configured.
  const model =
    cfg.mode === "cloud"
      ? (cfg.models.find((m) => m.id === body.model)?.id ?? cfg.model)
      : cfg.model;

  let upstream;
  try {
    upstream = await fetch(`${cfg.baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        stream: true,
        temperature: 0.6,
      }),
    });
  } catch {
    return Response.json(
      {
        error:
          cfg.mode === "local"
            ? `Local model unreachable at ${cfg.baseURL}. Start Ollama (\`ollama serve\`) or LM Studio, or point LOCAL_LLM_BASE_URL at your server.`
            : "Could not reach OpenRouter. Check the network connection.",
      },
      { status: 502 }
    );
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    const retryAfter = Number(upstream.headers.get("retry-after")) || null;
    return Response.json(
      {
        error:
          upstream.status === 429
            ? `${model} is rate-limited upstream. Try another model, or retry shortly.`
            : `Provider error ${upstream.status}: ${detail.slice(0, 300) || "no detail"}`,
        code: upstream.status,
        retryAfter,
      },
      { status: 502 }
    );
  }

  // Pass the provider's SSE through untouched — the browser parses deltas
  // (content + reasoning) itself, so thinking models stay visibly alive.
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
