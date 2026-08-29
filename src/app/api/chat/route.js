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

const LOCAL_CANDIDATE_URLS = [
  process.env.LOCAL_LLM_BASE_URL,
  "http://127.0.0.1:1234/v1",
  "http://localhost:1234/v1",
  "http://127.0.0.1:11434/v1",
  "http://localhost:11434/v1",
  "http://127.0.0.1:8000/v1",
  "http://localhost:8000/v1",
  "http://127.0.0.1:8080/v1",
].filter(Boolean);

async function probeLocalEndpoint(rawBaseUrl, apiKey = "ollama") {
  if (!rawBaseUrl) return null;
  const baseURL = rawBaseUrl.replace(/\/+$/, "");
  try {
    const res = await fetch(`${baseURL}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(1200),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const data = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : [];

    const modelList = data
      .map((m) => {
        const id = m?.id || m?.name || (typeof m === "string" ? m : null);
        if (!id) return null;
        const isEmbedding = id.toLowerCase().includes("embed");
        return {
          id,
          label: id.split("/").pop() || id,
          isEmbedding,
        };
      })
      .filter(Boolean);

    const chatModels = modelList.filter((m) => !m.isEmbedding);
    const primary = (chatModels.length > 0 ? chatModels[0].id : modelList[0]?.id) || "default";

    return {
      baseURL,
      ready: true,
      model: process.env.LOCAL_LLM_MODEL || primary,
      models: modelList.map((m) => ({ id: m.id, label: m.label, free: true })),
    };
  } catch {
    return null;
  }
}

async function resolveLocalProvider() {
  const envUrl = process.env.LOCAL_LLM_BASE_URL;
  const apiKey = process.env.LOCAL_LLM_API_KEY || "ollama";

  if (envUrl) {
    const probed = await probeLocalEndpoint(envUrl, apiKey);
    if (probed) {
      return {
        mode: "local",
        baseURL: probed.baseURL,
        apiKey,
        model: probed.model,
        models: probed.models,
        ready: true,
        configured: true,
      };
    }
    return {
      mode: "local",
      baseURL: envUrl.replace(/\/+$/, ""),
      apiKey,
      model: process.env.LOCAL_LLM_MODEL || "llama3.1:8b",
      models: [],
      ready: false,
      configured: true,
    };
  }

  // Probe all candidates in parallel
  const probes = await Promise.all(LOCAL_CANDIDATE_URLS.map((url) => probeLocalEndpoint(url, apiKey)));
  const found = probes.find(Boolean);
  if (found) {
    return {
      mode: "local",
      baseURL: found.baseURL,
      apiKey,
      model: found.model,
      models: found.models,
      ready: true,
      configured: true,
    };
  }

  return {
    mode: "local",
    baseURL: "http://127.0.0.1:1234/v1",
    apiKey,
    model: process.env.LOCAL_LLM_MODEL || "llama3.1:8b",
    models: [],
    ready: false,
    configured: true,
  };
}

function cloudProviderConfig() {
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
  const cloud = cloudProviderConfig();
  const local = await resolveLocalProvider();
  const ctx = await contextMap();
  return Response.json({
    cloud: {
      model: cloud.model,
      models: cloud.models.map((m) => ({ ...m, context: ctx[m.id] ?? null })),
      ready: cloud.configured,
    },
    local: {
      model: local.model,
      models: local.models,
      baseURL: local.baseURL,
      ready: local.ready,
    },
  });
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

  let cfg;
  let model;

  if (mode === "local") {
    cfg = await resolveLocalProvider();
    model = (body?.model && body.model.trim()) || cfg.model;
  } else {
    cfg = cloudProviderConfig();
    if (!cfg.configured) {
      return Response.json(
        { error: "Cloud mode needs an OpenRouter key. Set OPENROUTER_KEY in .env and restart the dev server." },
        { status: 400 }
      );
    }
    model = cfg.models.find((m) => m.id === body?.model)?.id ?? cfg.model;
  }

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
            ? `Local model unreachable at ${cfg.baseURL}. Ensure LM Studio (http://127.0.0.1:1234) or Ollama is running and has a model loaded.`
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
