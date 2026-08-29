"use client";

import * as React from "react";
import Image from "next/image";
import astraIcon from "@/../public/images/icon.png";
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  Check,
  ChevronDown,
  Cloud,
  CornerDownLeft,
  Ghost,
  HardDrive,
  ShieldAlert,
  Square,
  Bot,
  TriangleAlert,
  Plus,
  Paperclip,
  Layers,
  Terminal,
} from "lucide-react";
import { SiNvidia, SiGoogle, SiMinimax, SiOpenrouter } from "@icons-pack/react-simple-icons";
import { cn } from "@/lib/cn";
import { FileChip, isTextLike } from "@/components/chat/file-chip";
import { Button } from "@/components/oa/button";
import { Dropdown, DropdownItem } from "@/components/oa/dropdown";
import { NoticeStrip } from "@/components/oa/notice-strip";
import { Markdown } from "@/components/chat/markdown";
import { MessageScroller } from "@/components/chat/message-scroller";
import { Thinking } from "@/components/chat/thinking";
import { ToolChips } from "@/components/chat/tool-chips";
import { basename, reasoningRows } from "@/components/chat/trace-utils";
import { StreamingResponse } from "@/components/agents/streaming-response";
import { useSmoothStream } from "@/lib/hooks/use-smooth-stream";
import { MatrixLoader } from "@/components/oa/matrix-loader";
import { SidebarNav } from "@/components/chat/sidebar-nav";
import { AnimatedToastStack, useAnimatedToastStack } from "@/components/oa/animated-toast-stack";
import { CodeSidePanel } from "@/components/chat/code-side-panel";
import { createShader, playSweep, accentChain, ACCENTS } from "glimm";
import { useAdminSettings } from "@/lib/admin-settings";

/* The built-in "prism" palette is only cyan→indigo→magenta, so a sweep
 * reads as blue/purple. Build a true full-spectrum rainbow instead. */
const RAINBOW = accentChain([
  ACCENTS.red,
  ACCENTS.orange,
  ACCENTS.yellow,
  ACCENTS.green,
  ACCENTS.cyan,
  ACCENTS.blue,
  ACCENTS.purple,
]);

const MODES = [
  { id: "cloud", label: "Cloud", icon: Cloud, description: "Frontier models via OpenRouter" },
  { id: "local", label: "Local", icon: HardDrive, description: "Sovereign on-device runtime" },
];

const PROVIDER_ICONS = {
  nvidia: SiNvidia,
  google: SiGoogle,
  minimax: SiMinimax,
  openrouter: SiOpenrouter,
  stealth: Ghost,
};

const SESSIONS_KEY = "astra.sessions.v1";

const shortModel = (full) => (full ? full.split("/").pop().replace(/:free$/, "") : "");

const fmtContext = (n) =>
  n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}k`;

function ProviderIcon({ icon, size = 14 }) {
  const Cmp = PROVIDER_ICONS[icon];
  if (Cmp) return <Cmp size={size} className="shrink-0" aria-hidden="true" />;
  return (
    <span
      className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-secondary font-mono text-[8px] text-muted-foreground"
      aria-hidden="true"
    >
      {(icon || "?")[0].toUpperCase()}
    </span>
  );
}

// Read an OpenAI-style SSE stream, invoking onDelta for each parsed delta.
async function streamSse(body, onDelta) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        onDelta(JSON.parse(data).choices?.[0]?.delta ?? {});
      } catch {
        // keep-alive comments and partial payloads are safe to skip
      }
    }
  }
}

// Read an SSE stream of self-contained JSON entries (the agent trace).
async function streamTrace(body, onEntry) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      try {
        onEntry(JSON.parse(trimmed.slice(5).trim()));
      } catch {
        // partial payloads are safe to skip
      }
    }
  }
}

const DEFAULT_CLOUD_MODELS = [
  { id: "nvidia/nemotron-3.5-lightning:free", label: "Nemotron 3.5 Lightning", icon: "nvidia", free: true, context: 1000000 },
  { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B", icon: "google", free: true, context: 262144 },
  { id: "minimax/minimax-m3:free", label: "MiniMax M3", icon: "minimax", free: true, context: 1048576 },
  { id: "openai/gpt-4o-mini", label: "GPT-4o mini", icon: "openrouter", free: false, context: 128000 },
];

const DEFAULT_CONFIG = {
  cloud: {
    model: "nvidia/nemotron-3.5-lightning:free",
    models: DEFAULT_CLOUD_MODELS,
    ready: true,
  },
  local: {
    model: "llama3.1:8b",
    baseURL: "http://localhost:11434/v1",
    ready: false,
  },
};

export function ChatApp() {
  const [mode, setMode] = React.useState("cloud");
  const [config, setConfig] = React.useState(DEFAULT_CONFIG);
  const [cloudModel, setCloudModel] = React.useState("nvidia/nemotron-3.5-lightning:free");
  const [localModel, setLocalModel] = React.useState("");
  const [messages, setMessages] = React.useState([]);
  const [sessions, setSessions] = React.useState([]);
  const [sessionId, setSessionId] = React.useState(() => crypto.randomUUID());
  const [input, setInput] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [agentMode, setAgentMode] = React.useState(false);
  const [activeCodePanel, setActiveCodePanel] = React.useState(null);
  const { settings: adminSettings } = useAdminSettings();

  // When admin disables agent capability, gracefully disengage any active agent mode
  React.useEffect(() => {
    if (!adminSettings.agentEnabled && agentMode) {
      setAgentMode(false);
    }
  }, [adminSettings.agentEnabled, agentMode]);

  // MCP & Attachments State
  const [plusOpen, setPlusOpen] = React.useState(false);
  const [mcpDevToolsConnected, setMcpDevToolsConnected] = React.useState(true);
  const [customMcpConnected, setCustomMcpConnected] = React.useState(false);
  const [attachments, setAttachments] = React.useState([]);
  const [plusHovered, setPlusHovered] = React.useState(null);
  const [plusBox, setPlusBox] = React.useState(null);
  const plusRowRefs = React.useRef([]);
  const fileInputRef = React.useRef(null);

  // Gliding highlight in plus menu
  React.useLayoutEffect(() => {
    if (!plusOpen || plusHovered === null) return;
    const target = plusRowRefs.current[plusHovered];
    if (target) {
      setPlusBox({ top: target.offsetTop, height: target.offsetHeight });
    }
  }, [plusOpen, plusHovered]);

  React.useEffect(() => {
    if (!plusOpen) setPlusHovered(null);
  }, [plusOpen]);

  // Click outside to dismiss plus menu
  React.useEffect(() => {
    if (!plusOpen) return;
    const handleClickOutside = (e) => {
      if (!e.target.closest("[data-plus-menu]") && !e.target.closest("[data-plus-trigger]")) {
        setPlusOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleClickOutside);
    return () => document.removeEventListener("pointerdown", handleClickOutside);
  }, [plusOpen]);

  const handleFileUpload = (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    files.forEach((file) => {
      // Text files (small ones) are read as text so their content can be
      // inlined into the prompt. EVERYTHING else (xlsx, pdf, docx, images...)
      // is read as a base64 data URL — never as text, which corrupts binary
      // files both on screen and in the agent workspace.
      const textLike = isTextLike(file.name, file.type) && file.size <= 250000;
      const reader = new FileReader();
      reader.onload = (e) => {
        setAttachments((prev) => [
          ...prev,
          {
            name: file.name,
            size: file.size,
            type: file.type,
            encoding: textLike ? "text" : "base64",
            content: typeof e.target?.result === "string" ? e.target.result : "",
          },
        ]);
      };
      if (textLike) {
        reader.readAsText(file);
      } else {
        reader.readAsDataURL(file);
      }
    });
    event.target.value = "";
    setPlusOpen(false);
    inputRef.current?.focus();
  };

  const abortRef = React.useRef(null);
  const viewportElRef = React.useRef(null);
  const lastStreamedIdRef = React.useRef(null);
  const [following, setFollowing] = React.useState(true);
  const inputRef = React.useRef(null);

  // Rainbow sweep (glimm) on Agent select.
  const glimmCanvasRef = React.useRef(null);
  const shaderRef = React.useRef(null);
  const sweepingRef = React.useRef(false);

  /* Build the shader with a pinned hue phase. createShader seeds its
   * internal hueShift from Math.random(), which made the sweep a different
   * colour on every reload — pin it so the rainbow is identical each time. */
  const makeShader = React.useCallback(() => {
    const canvas = glimmCanvasRef.current;
    if (!canvas) return null;
    const random = Math.random;
    Math.random = () => 0;
    try {
      return createShader({
        canvas,
        palette: RAINBOW,
        direction: "ltr",
        bandTight: 10,
        swellAmount: 0.85,
      });
    } finally {
      Math.random = random;
    }
  }, []);

  /* Glimm shader lives inside the composer, invisible at rest. Selecting
   * the flagship model fires a one-shot rainbow sweep across the interior. */
  React.useEffect(() => {
    shaderRef.current = makeShader();
    return () => {
      shaderRef.current?.destroy();
      shaderRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [makeShader]);

  const celebrate = React.useCallback(() => {
    if (sweepingRef.current) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Recreate the shader per sweep so uTime restarts at 0 — the hue phase
    // (which drifts with time) is then identical on every trigger.
    shaderRef.current?.destroy();
    const shader = makeShader();
    shaderRef.current = shader;
    if (!shader) return;
    sweepingRef.current = true;
    const sweep = playSweep(shader, {
      palette: RAINBOW,
      direction: "ltr",
      sweepMs: 1300,
      outroMs: 80,
      peakAlpha: 1.3,
      bandTight: 10,
      brightness: 1.4,
      swellAmount: 1,
      waveSpeed: 1.8,
      easing: "easeOutExpo",
    });
    sweep.done.finally(() => {
      sweepingRef.current = false;
    });
  }, [makeShader]);
  const [limited, setLimited] = React.useState({}); // model id → { until, reason }
  const { toasts, showToast, dismissToast } = useAnimatedToastStack({ defaultDuration: 5200, limit: 3 });

  const isLimited = (id) => Boolean(limited[id] && limited[id].until > Date.now());

  function markLimited(id, retryAfterSec, reason) {
    if (!id) return;
    setLimited((prev) => ({
      ...prev,
      [id]: { until: Date.now() + (retryAfterSec ?? 60) * 1000, reason },
    }));
  }

  function clearLimited(id) {
    setLimited((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  const labelOf = (id) =>
    config?.cloud?.models?.find((m) => m.id === id)?.label ?? shortModel(id);

  const limitedList = Object.entries(limited)
    .filter(([, v]) => v.until > Date.now())
    .map(([id, v]) => ({
      id,
      label: labelOf(id),
      reason: v.reason,
      left: Math.max(1, Math.ceil((v.until - Date.now()) / 1000)),
    }));

  // The limited state retires itself: expired entries drop every 5s.
  const [, bump] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => {
    if (!limitedList.length) return;
    const t = setInterval(() => {
      setLimited((prev) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(prev).filter(([, v]) => v.until > now));
        return Object.keys(next).length === Object.keys(prev).length ? prev : next;
      });
      bump();
    }, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limitedList.length]);

  function fallbackModel(currentId) {
    const models = config?.cloud?.models ?? [];
    const usable = models.filter((m) => m.id !== currentId && !isLimited(m.id));
    return usable.find((m) => m.free) ?? usable[0] ?? null;
  }

  // Fetch real gateway config on mount & on mode switch
  const refreshConfig = React.useCallback(() => {
    fetch("/api/chat")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setConfig(data);
          if (data.cloud?.models?.length) {
            setCloudModel((current) => {
              const valid = data.cloud.models.some((m) => m.id === current);
              return valid ? current : (data.cloud.model || data.cloud.models[0].id);
            });
          }
          if (data.local?.model) {
            setLocalModel((current) => {
              const valid = data.local.models?.some((m) => m.id === current);
              return valid ? current : data.local.model;
            });
          }
        }
      })
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    refreshConfig();
  }, [refreshConfig, mode]);

  // Ensure cloudModel always points to an existing allowed model
  React.useEffect(() => {
    if (config?.cloud?.models?.length) {
      const isValid = config.cloud.models.some((m) => m.id === cloudModel);
      if (!isValid) {
        setCloudModel(config.cloud.model || config.cloud.models[0].id);
      }
    }
  }, [config, cloudModel]);

  // Load real sessions from localStorage & sanitize outdated model references
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const validDefault = "nvidia/nemotron-3.5-lightning:free";
        const sanitized = parsed.map((s) => {
          if (s.model === "stealth/ox-alpha") {
            return { ...s, model: validDefault };
          }
          return s;
        });
        setSessions(sanitized);
      }
    } catch { }
  }, []);

  // Save conversation turns to localStorage
  React.useEffect(() => {
    if (streaming || messages.length === 0) return;
    setSessions((prev) => {
      const existing = prev.find((s) => s.id === sessionId);
      const fallbackTitle = messages.find((m) => m.role === "user")?.content.slice(0, 56) || "New conversation";
      const title = existing?.title || fallbackTitle;
      const titleGenerated = existing?.titleGenerated || false;
      const entry = {
        id: sessionId,
        title,
        titleGenerated,
        // Live thought is display-only — it never enters session storage.
        // Attachment bytes are stripped too (metadata keeps the chips intact
        // on reload without blowing the localStorage quota).
        messages: messages.map(({ thought, ...rest }) => ({
          ...rest,
          attachments: rest.attachments?.map(({ content, encoding, ...meta }) => meta),
        })),
        mode,
        model: cloudModel,
        updatedAt: Date.now(),
      };
      const next = [entry, ...prev.filter((s) => s.id !== sessionId)].slice(0, 30);
      try {
        localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
      } catch { }
      return next;
    });
  }, [messages, streaming, sessionId, mode, cloudModel]);

  const autosize = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 180) + "px";
  };

  // Inline genuinely-textual attachments for the model; binaries are named
  // only. Runs at request time so the visible transcript stays clean.
  function contentForModel(m) {
    if (m.role !== "user" || !Array.isArray(m.attachments) || !m.attachments.length) {
      return m.content;
    }
    const parts = m.attachments.map((a) => {
      if (a.encoding === "text" && typeof a.content === "string") {
        return `[File: ${a.name}]\n${a.content.slice(0, 4000)}`;
      }
      return `[File: ${a.name} — ${a.type || "binary file"}${a.size != null ? `, ${a.size} bytes` : ""}; content not shown inline]`;
    });
    return `${m.content}\n\nAttached files:\n${parts.join("\n\n")}`;
  }

  async function send(rawText, base, opts = {}) {
    const text = (rawText !== undefined ? rawText : input).trim();
    const hasAttachments = attachments.length > 0;
    if ((!text && !hasAttachments) || (streaming && !opts.auto)) return; // auto = internal fallback retry
    if (agentMode && !opts.auto) return sendAgentTask(text);

    setError(null);
    const useModel = opts.model ?? (mode === "cloud" ? cloudModel : config?.local?.model);

    // The displayed user turn stays clean: typed text + attachment chips.
    // File BYTES never enter message content. For the model, text files are
    // inlined at request time (contentForModel); binaries are only named, so
    // the transcript never carries mojibake and retries work even after the
    // composer state is cleared (the data rides on the user message itself).
    const userMsg = {
      id: crypto.randomUUID(),
      role: "user",
      content: text || attachments.map((a) => a.name).join(", "),
      ...(hasAttachments ? { attachments: attachments.map((a) => ({ ...a })) } : {}),
    };

    // opts.history carries the user turn for a fallback retry; otherwise add it.
    const history = opts.history ?? [...(base ?? messages), userMsg];
    const asstMsg = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      reasoning: "",
      mode,
      model: useModel,
      t0: Date.now(),
      reasoningMs: null,
    };
    setMessages([...history, asstMsg]);
    setInput("");
    setAttachments([]);
    if (inputRef.current) autosize(inputRef.current);
    setStreaming(true);

    requestAnimationFrame(() => {
      const el = viewportElRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });

    const controller = new AbortController();
    abortRef.current = controller;
    let handedOff = false;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          model: mode === "cloud" ? useModel : (localModel || config?.local?.model || undefined),
          // full attachment objects (encoding + content) so the server can
          // index them in the RAG knowledge base; undefined on retry turns
          attachments: userMsg.attachments?.length ? userMsg.attachments : undefined,
          messages: history
            .filter((m) => m.role === "user" || m.role === "assistant")
            .map((m) => ({ role: m.role, content: contentForModel(m) })),
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        let message = `Request failed (${res.status}).`;
        let code = res.status;
        let retryAfter = null;
        try {
          const json = await res.json();
          if (json.error) message = json.error;
          if (json.code) code = json.code;
          if (json.retryAfter) retryAfter = json.retryAfter;
        } catch { }
        const err = new Error(message);
        err.code = code;
        err.retryAfter = retryAfter;
        throw err;
      }

      // The gateway passes provider SSE through untouched; parse deltas here.
      await streamSse(res.body, (delta) => {
        const reasoningDelta = delta.reasoning_content || delta.reasoning || delta.thought || "";
        const contentDelta = delta.content || "";
        if (!contentDelta && !reasoningDelta) return;
        setMessages((prev) => {
          const next = [...prev];
          const last = { ...next[next.length - 1] };
          if (reasoningDelta) last.reasoning += reasoningDelta;
          if (contentDelta) {
            if (last.reasoning && last.reasoningMs == null) {
              last.reasoningMs = Date.now() - last.t0;
            }
            last.content += contentDelta;
          }
          next[next.length - 1] = last;
          return next;
        });
      });

      // Ensure final reasoning duration is locked in
      setMessages((prev) => {
        const next = [...prev];
        const last = { ...next[next.length - 1] };
        if (last && last.reasoning && last.reasoningMs == null) {
          last.reasoningMs = Date.now() - last.t0;
          next[next.length - 1] = last;
          return next;
        }
        return prev;
      });
    } catch (err) {
      if (err.name !== "AbortError") {
        if (mode === "cloud" && err.code === 429) markLimited(useModel, err.retryAfter, err.message);
        const fallback = mode === "cloud" && err.code === 429 && !opts.auto ? fallbackModel(useModel) : null;
        if (fallback) {
          // Rate-limited: name the model that took over — permanently in the
          // transcript (gateway note) and momentarily via the toast stack.
          setCloudModel(fallback.id);
          showToast({
            title: `${labelOf(useModel)} is rate-limited`,
            description: `Auto-switched to ${fallback.label} — retry in ~${err.retryAfter ?? 60}s`,
            status: "error",
          });
          const note = {
            id: crypto.randomUUID(),
            role: "gateway",
            kind: "fallback",
            from: {
              id: useModel,
              label: labelOf(useModel),
              icon: config?.cloud?.models?.find((m) => m.id === useModel)?.icon,
            },
            to: { id: fallback.id, label: fallback.label, icon: fallback.icon },
            reason: err.message,
          };
          handedOff = true;
          send(text, undefined, { model: fallback.id, auto: true, history: [...history, note] });
          return;
        }
        setError(
          err.code === 429
            ? `${labelOf(useModel)} is rate-limited right now. Pick another model, or retry it in about a minute.`
            : err.message
        );
        setMessages((prev) =>
          prev.length && prev[prev.length - 1].role === "assistant" && prev[prev.length - 1].content === ""
            ? prev.slice(0, -1)
            : prev
        );
      }
    } finally {
      if (!handedOff) {
        setStreaming(false);
        abortRef.current = null;
        lastStreamedIdRef.current = asstMsg.id;
        inputRef.current?.focus();
      }
    }
  }

  // Agent mode: the task goes to the OpenHands harness (/api/agent) and the
  // run renders as a live ToolChips trace instead of a plain chat reply.
  async function sendAgentTask(text, opts = {}) {
    setError(null);
    const useModel = opts.model ?? cloudModel;
    const currentAttachments = [...attachments];
    const userMsg = {
      id: crypto.randomUUID(),
      role: "user",
      content: text || (currentAttachments.length ? `Inspect files: ${currentAttachments.map((a) => a.name).join(", ")}` : "Task"),
      ...(currentAttachments.length
        ? { attachments: currentAttachments.map(({ name, size, type }) => ({ name, size, type })) }
        : {}),
    };
    // opts.history carries the user turn (and any fallback note) for a retry.
    const history = opts.history ?? [...messages, userMsg];
    const runMsg = {
      id: crypto.randomUUID(),
      role: "assistant",
      kind: "agent",
      events: [],
      content: "",
      status: "running",
      mode: "cloud",
      model: useModel,
      t0: Date.now(),
    };
    setMessages([...history, runMsg]);
    setInput("");
    setAttachments([]);
    if (inputRef.current) autosize(inputRef.current);
    setStreaming(true);
    requestAnimationFrame(() => {
      const el = viewportElRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });

    const controller = new AbortController();
    abortRef.current = controller;
    let handedOff = false;

    // Build active MCP config
    const mcpConfig = {};
    if (mcpDevToolsConnected) {
      // Ask the server how to reach a debuggable Chrome: the user's REAL
      // profile when remote debugging is enabled there, else the dedicated
      // astra profile on :9222, else let the MCP launch its own window.
      let devtoolsCfg = null;
      try {
        const cfgRes = await fetch("/api/mcp-config", { cache: "no-store" });
        if (cfgRes.ok) devtoolsCfg = (await cfgRes.json()).config;
      } catch { }
      mcpConfig["chrome_devtools"] = devtoolsCfg ?? {
        command: "npx",
        args: ["-y", "chrome-devtools-mcp@latest", "--allow-unrestricted-paths", "--no-usage-statistics"],
        transport: "stdio",
        enabled: true,
      };
    }
    if (customMcpConnected) {
      mcpConfig["custom_mcp"] = {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-everything"],
        transport: "stdio",
        enabled: true,
      };
    }

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: text || (currentAttachments.length ? `Inspect files: ${currentAttachments.map((a) => a.name).join(", ")}` : "Task"),
          model: useModel,
          session: sessionId, // one workspace per chat session → files persist
          attachments: currentAttachments.length ? currentAttachments : undefined,
          mcp_config: Object.keys(mcpConfig).length ? mcpConfig : undefined,
          history: history
            .filter((m) => m.role === "user" || m.role === "assistant")
            .slice(-6)
            .map(({ role, content }) => ({ role, content })),
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        let message = `Agent run failed (${res.status}).`;
        try {
          const json = await res.json();
          if (json.error) message = json.error;
        } catch { }
        throw new Error(message);
      }

      await streamTrace(res.body, (entry) => {
        if (handedOff) return; // a retry owns the stream now — ignore stragglers
        // Live thought: display-only. Not in events, not in content, never
        // written to audit or sessions.
        if (entry.kind === "thought") {
          const text = String(entry.text ?? "");
          if (text) {
            setMessages((prev) => {
              const next = [...prev];
              const last = { ...next[next.length - 1] };
              if (entry.streaming) {
                last.thought = (last.thought || "") + text;
              } else {
                last.thought = last.thought && !last.thought.endsWith("\n") ? last.thought + "\n" + text : (last.thought || "") + text;
              }
              last.reasoning = last.thought;
              if (last.t0 && last.reasoningMs == null) {
                last.reasoningMs = Date.now() - last.t0;
              }
              next[next.length - 1] = last;
              return next;
            });
          }
          return;
        }
        // A rate-limited brain gets swapped like in chat, then retried once.
        if (entry.kind === "error" && /rate.?limit|\b429\b/i.test(entry.error ?? "")) {
          const fallback = !opts.auto ? fallbackModel(useModel) : null;
          if (fallback) {
            markLimited(useModel, null, entry.error);
            setCloudModel(fallback.id);
            showToast({
              title: `${labelOf(useModel)} is rate-limited`,
              description: `Auto-switched to ${fallback.label} — retrying the task`,
              status: "error",
            });
            const note = {
              id: crypto.randomUUID(),
              role: "gateway",
              kind: "fallback",
              from: {
                id: useModel,
                label: labelOf(useModel),
                icon: config?.cloud?.models?.find((m) => m.id === useModel)?.icon,
              },
              to: { id: fallback.id, label: fallback.label, icon: fallback.icon },
              reason: entry.error,
            };
            handedOff = true;
            queueMicrotask(() =>
              sendAgentTask(text, { model: fallback.id, auto: true, history: [...history, note] })
            );
            return;
          }
        }
        setMessages((prev) => {
          const next = [...prev];
          const last = { ...next[next.length - 1] };
          if (entry.kind === "message_delta") {
            // Streamed answer text: append live; the full "message" entry that
            // follows replaces it (see deltaStreamed) instead of duplicating.
            last.content = (last.content || "") + entry.text;
            last.deltaStreamed = true;
          } else if (entry.kind === "message") {
            if (last.deltaStreamed) {
              last.content = entry.text;
              last.deltaStreamed = false;
            } else {
              const seenToolCall = last.events.some((e) => e.kind === "tool_call");
              if (seenToolCall) {
                last.content = last.content ? last.content + "\n\n" + entry.text : entry.text;
              } else {
                // A public message before the first tool call is the agent's
                // stated plan — it leads the trace as the Thinking row.
                last.events = [...last.events, { kind: "plan", text: entry.text }];
                last.thought = last.thought ? last.thought + "\n" + entry.text : entry.text;
                last.reasoning = last.thought;
                next[next.length - 1] = last;
                return next;
              }
            }
          } else if (entry.kind === "done") {
            last.status = "done";
            last.usage = entry.usage ?? null;
          } else if (entry.kind === "error") {
            last.status = "error";
            last.runError = entry.error;
            setError(entry.error);
          } else if (entry.kind === "status" && entry.status === "started") {
            last.runId = entry.runId;
          }
          if (
            entry.kind === "tool_call" &&
            (entry.tool === "file_editor" || entry.args?.path || entry.args?.file || entry.args?.diff)
          ) {
            const rawFile = entry.args?.path || entry.args?.file || entry.args?.target_file || "edit.ts";
            const file = basename(rawFile).split("/").pop() || rawFile;
            const rawDiff =
              entry.args?.diff ||
              (entry.args?.old_str && entry.args?.new_str
                ? `- ${entry.args.old_str}\n+ ${entry.args.new_str}`
                : null);
            const code = entry.args?.file_text || entry.args?.content || "";
            setActiveCodePanel({
              file,
              rawDiff,
              code,
              variant: entry.args?.command === "create" && code ? "Code" : (rawDiff ? "Diff" : "Code"),
            });
          }
          last.events = [...last.events, entry];
          next[next.length - 1] = last;
          return next;
        });
      });
      // Stream closed without a done entry (abort or crash) — settle the card.
      if (!handedOff) {
        setMessages((prev) => {
          const next = [...prev];
          const last = { ...next[next.length - 1] };
          if (last.status === "running") last.status = "done";
          next[next.length - 1] = last;
          return next;
        });
      }
    } catch (err) {
      if (err.name === "AbortError") {
        setMessages((prev) => {
          const next = [...prev];
          const last = { ...next[next.length - 1] };
          last.status = "done";
          next[next.length - 1] = last;
          return next;
        });
      } else {
        setError(err.message);
        setMessages((prev) =>
          prev.length && prev[prev.length - 1].kind === "agent" && !prev[prev.length - 1].events.length
            ? prev.slice(0, -1)
            : prev
        );
      }
    } finally {
      if (!handedOff) {
        setStreaming(false);
        abortRef.current = null;
        lastStreamedIdRef.current = runMsg.id;
        inputRef.current?.focus();
      }
    }
  }

  function newChat() {
    abortRef.current?.abort();
    setSessionId(crypto.randomUUID());
    setMessages([]);
    setActiveCodePanel(null);
    setError(null);
    setInput("");
    inputRef.current?.focus();
  }

  function loadSession(session) {
    abortRef.current?.abort();
    setSessionId(session.id);
    setMessages(session.messages);
    setError(null);
    if (session.mode) setMode(session.mode);
    if (session.model) {
      const valid = config?.cloud?.models?.some((m) => m.id === session.model);
      setCloudModel(valid ? session.model : (config?.cloud?.model || config?.cloud?.models?.[0]?.id || "nvidia/nemotron-3.5-lightning:free"));
    }
    requestAnimationFrame(() => {
      const el = viewportElRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  function deleteSession(id, e) {
    e?.stopPropagation();
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
      } catch { }
      return next;
    });
    if (id === sessionId) newChat();
  }

  // Regenerate the answer for the last user turn before this message.
  const retry = React.useCallback(
    (message) => {
      if (streaming) return;
      const idx = messages.findIndex((m) => m.id === message.id);
      if (idx <= 0) return;
      const base = messages.slice(0, idx);
      const lastUser = [...base].reverse().find((m) => m.role === "user");
      if (lastUser) send(lastUser.content, base);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, streaming]
  );

  const feedback = React.useCallback((id, value) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, feedback: m.feedback === value ? null : value } : m))
    );
  }, []);

  const handleFollowUp = React.useCallback(
    (text) => send(text),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, streaming, mode, cloudModel, config]
  );

  // After a fresh answer settles, ask the same model for two follow-ups.
  React.useEffect(() => {
    if (streaming) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant" || !last.content) return;
    if (last.id !== lastStreamedIdRef.current || last.followUps || last.followUpsRequested) return;

    setMessages((prev) => prev.map((m) => (m.id === last.id ? { ...m, followUpsRequested: true } : m)));
    const history = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-6)
      .map(({ role, content }) => ({ role, content }));
    (async () => {
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: last.mode,
            model: last.mode === "cloud" ? last.model : undefined,
            messages: [
              ...history,
              {
                role: "user",
                content:
                  "Suggest exactly 2 short follow-up questions the user might ask next. Reply with a JSON array of 2 strings and nothing else.",
              },
            ],
          }),
        });
        if (!res.ok || !res.body) return;
        let text = "";
        await streamSse(res.body, (delta) => {
          if (delta.content) text += delta.content;
        });
        const match = /\[[\s\S]*\]/.exec(text);
        const items = match
          ? JSON.parse(match[0]).filter((s) => typeof s === "string").slice(0, 2)
          : [];
        if (items.length) {
          setMessages((prev) => prev.map((m) => (m.id === last.id ? { ...m, followUps: items } : m)));
        }
      } catch {
        // follow-ups are a nicety — fail silent
      }
    })();
  }, [messages, streaming]);

  // Generate a concise LLM title for new conversations like ChatGPT
  React.useEffect(() => {
    if (streaming || messages.length < 2) return;
    const firstUser = messages.find((m) => m.role === "user");
    const firstAsst = messages.find((m) => m.role === "assistant");
    if (!firstUser?.content || !firstAsst?.content) return;

    const currentSession = sessions.find((s) => s.id === sessionId);
    if (currentSession?.titleGenerated) return;

    // Mark as requested to prevent duplicate invocations
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, titleGenerated: true } : s))
    );

    const userSnippet = firstUser.content.slice(0, 260);
    const asstSnippet = firstAsst.content.slice(0, 260);

    (async () => {
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            model: mode === "cloud" ? cloudModel : undefined,
            messages: [
              {
                role: "user",
                content: `Summarize this chat in a concise 3-5 word title (like ChatGPT). Reply with ONLY the title text, no quotes, no markdown, no trailing period.\n\nUser: ${userSnippet}\nAssistant: ${asstSnippet}`,
              },
            ],
          }),
        });

        if (!res.ok || !res.body) return;
        let text = "";
        await streamSse(res.body, (delta) => {
          if (delta.content) text += delta.content;
        });

        const cleaned = text
          .replace(/^(Title:|Topic:|\*|#|")+/i, "")
          .replace(/["\n\r]/g, "")
          .replace(/[.]+$/, "")
          .trim();

        if (cleaned && cleaned.length >= 2 && cleaned.length <= 60) {
          setSessions((prev) => {
            const next = prev.map((s) =>
              s.id === sessionId ? { ...s, title: cleaned, titleGenerated: true } : s
            );
            try {
              localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
            } catch { }
            return next;
          });
        }
      } catch {
        // fail silently — user prompt remains fallback title
      }
    })();
  }, [messages, streaming, sessionId, mode, cloudModel, sessions]);

  const active = config?.[mode];
  const ready = active?.ready;
  const readyDot = cn(
    "size-1.5 shrink-0 rounded-full",
    ready === undefined && "animate-pulse bg-muted-foreground/40",
    ready === true && "bg-emerald-500",
    ready === false && "bg-amber-500"
  );
  const currentCloud = config?.cloud?.models?.find((m) => m.id === cloudModel);

  // Rough live usage of the active model's window (~4 chars/token).
  // ponytail: heuristic; swap for a real tokenizer if billing ever matters.
  const usedTokens = React.useMemo(
    () =>
      Math.ceil(
        messages.reduce((n, m) => n + (m.content?.length ?? 0) + (m.reasoning?.length ?? 0), 0) / 4
      ),
    [messages]
  );

  // Pure, authentic composer without speculative widgets
  const composer = (
    <div className="w-full">
      {error ? (
        <NoticeStrip
          className="mb-3 border-destructive/25 bg-destructive/[0.05]"
          claim="Provider error."
          icon={<ShieldAlert className="size-4 text-destructive-foreground" />}
        >
          {error}
        </NoticeStrip>
      ) : config && ready === false ? (
        <NoticeStrip
          className="mb-3"
          claim={mode === "cloud" ? "Cloud mode has no key." : "Local model is offline."}
          icon={<ShieldAlert className="size-4" />}
        >
          <div className="flex items-center justify-between gap-2">
            <span>
              {mode === "cloud"
                ? "Add OPENROUTER_KEY to .env and restart the dev server."
                : `Nothing answered at ${active?.baseURL || "http://127.0.0.1:1234"}. Make sure LM Studio (port 1234) or Ollama (port 11434) is running with a model loaded.`}
            </span>
            <button
              type="button"
              onClick={refreshConfig}
              className="ml-2 shrink-0 cursor-pointer rounded-md border border-border/70 bg-white px-2.5 py-0.5 text-xs font-medium text-foreground hover:bg-secondary active:scale-95"
            >
              Re-check
            </button>
          </div>
        </NoticeStrip>
      ) : null}

      {/* Main Squircle Composer Box */}
      <div className="relative isolate rounded-[26px] border border-border/80 bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.04)] transition-all duration-200 focus-within:border-ink/30 focus-within:shadow-[0_2px_8px_rgba(0,0,0,0.06),0_16px_36px_rgba(0,0,0,0.05)] sm:p-3.5">
        {/* rainbow glimm sweep — plays across the interior on Agent select */}
        <canvas
          ref={glimmCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
          style={{ borderRadius: "inherit" }}
        />

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          multiple
          className="hidden"
        />

        {/* Attachment Chips */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-1 pb-2">
            {attachments.map((file, i) => (
              <FileChip
                key={`${file.name}-${i}`}
                file={file}
                onRemove={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>
        )}

        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          autoFocus
          placeholder={adminSettings.agentEnabled && agentMode ? "Give the agent a task…" : "Ask anything…"}
          onChange={(event) => {
            setInput(event.target.value);
            autosize(event.target);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send(input);
            }
          }}
          className="relative z-10 max-h-44 min-h-[42px] w-full flex-1 resize-none bg-transparent px-1.5 py-1 text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60 selection:bg-primary/20"
        />

        {/* Action Controls Bar */}
        <div className="relative z-10 mt-1 flex items-center justify-between gap-2 pt-1 border-t border-border/30">
          <div className="flex items-center gap-1.5">
            {/* '+' button with MCP / File Attachment Popup Menu */}
            <div className="relative">
              <button
                type="button"
                data-plus-trigger
                aria-label="Add attachments and MCP tools"
                aria-expanded={plusOpen}
                onClick={() => setPlusOpen((v) => !v)}
                className={cn(
                  "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-[#f9f9f9] text-muted-foreground transition-all duration-150 hover:bg-secondary hover:text-foreground active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  plusOpen && "bg-secondary text-foreground border-border"
                )}
              >
                <Plus className={cn("size-3.5 transition-transform duration-150", plusOpen && "rotate-45")} />
              </button>

              {plusOpen && (
                <div
                  data-plus-menu
                  onMouseLeave={() => setPlusHovered(null)}
                  className="absolute bottom-full left-0 z-50 mb-2 w-72 rounded-[14px] border border-border/80 bg-white p-1 shadow-raised"
                  style={{
                    animation: "pop-in 180ms cubic-bezier(0.23, 1, 0.32, 1) both",
                    transformOrigin: "bottom left",
                  }}
                >
                  {/* Single gliding highlight */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-1 rounded-[8px] bg-secondary/80"
                    style={{
                      top: plusBox?.top ?? 0,
                      height: plusBox?.height ?? 0,
                      opacity: plusBox && plusHovered !== null ? 1 : 0,
                      transition:
                        "top 200ms cubic-bezier(0.23, 1, 0.32, 1), height 200ms cubic-bezier(0.23, 1, 0.32, 1), opacity 150ms ease",
                    }}
                  />

                  {/* 1: Files */}
                  <button
                    type="button"
                    ref={(el) => { plusRowRefs.current[0] = el; }}
                    onMouseEnter={() => setPlusHovered(0)}
                    onClick={() => {
                      fileInputRef.current?.click();
                    }}
                    className="relative z-10 flex h-10 w-full items-center gap-2.5 rounded-[8px] px-2 text-left cursor-pointer transition-colors"
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-secondary/70 text-muted-foreground">
                      <Paperclip className="size-3.5" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[12.5px] font-medium text-foreground">Add photos & files</span>
                      <span className="truncate text-[11px] text-muted-foreground">Upload from your device</span>
                    </div>
                  </button>

                  {/* 2: Chrome DevTools MCP */}
                  <button
                    type="button"
                    ref={(el) => { plusRowRefs.current[1] = el; }}
                    onMouseEnter={() => setPlusHovered(1)}
                    onClick={() => {
                      setMcpDevToolsConnected((v) => !v);
                    }}
                    className="relative z-10 flex h-10 w-full items-center gap-2.5 rounded-[8px] px-2 text-left cursor-pointer transition-colors"
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600">
                      <Terminal className="size-3.5" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[12.5px] font-medium text-foreground">Chrome DevTools MCP</span>
                      <span className="truncate text-[11px] text-muted-foreground">DOM, console & network</span>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                        mcpDevToolsConnected
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                          : "border border-border bg-[#f9f9f9] text-muted-foreground"
                      )}
                    >
                      {mcpDevToolsConnected ? "Connected" : "Connect"}
                    </span>
                  </button>

                  {/* 3: Custom MCP Client */}
                  <button
                    type="button"
                    ref={(el) => { plusRowRefs.current[2] = el; }}
                    onMouseEnter={() => setPlusHovered(2)}
                    onClick={() => {
                      setCustomMcpConnected((v) => !v);
                    }}
                    className="relative z-10 flex h-10 w-full items-center gap-2.5 rounded-[8px] px-2 text-left cursor-pointer transition-colors"
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-purple-500/10 text-purple-600">
                      <Layers className="size-3.5" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[12.5px] font-medium text-foreground">Custom MCP Client</span>
                      <span className="truncate text-[11px] text-muted-foreground">Connect stdio or SSE server</span>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                        customMcpConnected
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                          : "border border-border bg-[#f9f9f9] text-muted-foreground"
                      )}
                    >
                      {customMcpConnected ? "Connected" : "Connect"}
                    </span>
                  </button>

                  <div className="mt-1 border-t border-border/40 px-2 pt-1.5 pb-1 text-[10.5px] text-muted-foreground/70">
                    MCP tools run securely under the policy engine
                  </div>
                </div>
              )}
            </div>

            {adminSettings.agentEnabled && (
              <button
                type="button"
                aria-pressed={agentMode}
                title="Agent mode — OpenHands runs tools under the policy engine"
                onClick={() => {
                  const next = !agentMode;
                  setAgentMode(next);
                  if (next) celebrate(); // rainbow sweep, like picking the flagship
                }}
                className={cn(
                  "flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-medium outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring/50",
                  agentMode
                    ? "bg-ink text-white shadow-xs"
                    : "border border-border/60 bg-[#f9f9f9] text-foreground hover:bg-secondary"
                )}
              >
                <Bot className="size-3.5" />
                Agent
              </button>
            )}

            {/* Mode Selector (Cloud vs Local) */}
            <Dropdown
              align="start"
              side="top"
              panelClassName="min-w-60"
              trigger={(open) => (
                <span className="flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border/60 bg-[#f9f9f9] px-2.5 text-xs font-medium text-foreground transition-all hover:bg-secondary">
                  {mode === "cloud" ? (
                    <Cloud className="size-3.5 text-muted-foreground" />
                  ) : (
                    <HardDrive className="size-3.5 text-muted-foreground" />
                  )}
                  <span>{MODES.find((m) => m.id === mode)?.label}</span>
                  <ChevronDown
                    className={cn(
                      "size-3 text-muted-foreground transition-transform duration-150",
                      open && "rotate-180"
                    )}
                  />
                </span>
              )}
            >
              {MODES.map((m) => (
                <DropdownItem
                  key={m.id}
                  selected={m.id === mode}
                  onSelect={() => setMode(m.id)}
                  className="h-auto py-2 text-left"
                >
                  <m.icon className="size-3.5 shrink-0 text-muted-foreground" />
                  {m.id === mode ? <Check className="size-3 shrink-0 text-primary" /> : null}
                </DropdownItem>
              ))}
            </Dropdown>
          </div>

          {/* Model Selector & Submit */}
          <div className="flex items-center gap-2">
            {/* Real Cloud Model Dropdown */}
            {mode === "cloud" && config?.cloud ? (
              <Dropdown
                align="end"
                side="top"
                panelClassName="min-w-64 max-h-80 overflow-y-auto"
                trigger={(open) => (
                  <span className="flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border/60 bg-[#f9f9f9] px-2.5 text-xs font-medium text-foreground transition-all hover:bg-secondary">
                    <span className={readyDot} />
                    <ProviderIcon icon={currentCloud?.icon} size={12} />
                    <span className="max-w-28 truncate sm:max-w-36">
                      {currentCloud?.label ?? "Model"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-3 text-muted-foreground transition-transform duration-150",
                        open && "rotate-180"
                      )}
                    />
                  </span>
                )}
              >
                {(config.cloud.models ?? []).map((m) => (
                  <DropdownItem
                    key={m.id}
                    selected={m.id === cloudModel}
                    onSelect={() => {
                      // Selecting a limited model retries it — the flag clears
                      // and the next request proves the state fresh.
                      if (isLimited(m.id)) clearLimited(m.id);
                      setCloudModel(m.id);
                    }}
                    className="text-left justify-between"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <ProviderIcon icon={m.icon} size={13} />
                      <span className="truncate">{m.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isLimited(m.id) ? (
                        <span
                          title={`${limited[m.id]?.reason ?? "Rate-limited upstream"}\nClears in ~${Math.max(1, Math.ceil((limited[m.id].until - Date.now()) / 1000))}s — click to retry now`}
                          className="rounded-full border border-amber-200/70 bg-amber-50 px-1.5 py-px text-[9px] font-medium text-amber-700"
                        >
                          limited
                        </span>
                      ) : m.free ? (
                        <span className="rounded-full border border-emerald-200/60 bg-emerald-50 px-1.5 py-px text-[9px] font-medium text-emerald-700">
                          free
                        </span>
                      ) : null}
                      {m.context ? (
                        <span className="font-mono text-[9px] text-muted-foreground/60">
                          {fmtContext(m.context)}
                        </span>
                      ) : null}
                      {m.id === cloudModel ? <Check className="size-3 text-primary" /> : <div className="w-3" />}
                    </div>
                  </DropdownItem>
                ))}
              </Dropdown>
            ) : null}

            {/* Real Local Model Display / Selector */}
            {mode === "local" && active ? (
              active.models?.length > 1 ? (
                <Dropdown
                  align="end"
                  side="top"
                  panelClassName="min-w-60"
                  trigger={(open) => (
                    <span className="flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border/60 bg-[#f9f9f9] px-2.5 text-xs font-medium text-foreground transition-all hover:bg-secondary">
                      <span className={readyDot} />
                      <HardDrive className="size-3 text-muted-foreground" />
                      <span className="max-w-36 truncate">{localModel || active.model || "Local model"}</span>
                      <ChevronDown
                        className={cn(
                          "size-3 text-muted-foreground transition-transform duration-150",
                          open && "rotate-180"
                        )}
                      />
                    </span>
                  )}
                >
                  {active.models.map((m) => (
                    <DropdownItem
                      key={m.id}
                      selected={m.id === (localModel || active.model)}
                      onSelect={() => setLocalModel(m.id)}
                      className="justify-between"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <HardDrive className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{m.label || m.id}</span>
                      </div>
                      {m.id === (localModel || active.model) ? <Check className="size-3 text-primary" /> : null}
                    </DropdownItem>
                  ))}
                </Dropdown>
              ) : (
                <span className="flex h-7 items-center gap-1.5 rounded-full border border-border/60 bg-[#f9f9f9] px-2.5 text-xs font-medium text-foreground">
                  <span className={readyDot} />
                  <HardDrive className="size-3 text-muted-foreground" />
                  <span className="max-w-36 truncate" title={localModel || active.model}>
                    {localModel || active.model || "Local model"}
                  </span>
                </span>
              )
            ) : null}

            {/* Context window meter — recomputes when the model changes */}
            {mode === "cloud" && currentCloud?.context ? (
              <span
                title={`≈${usedTokens.toLocaleString()} of ${currentCloud.context.toLocaleString()} tokens (chars/4 estimate)`}
                className="hidden h-7 items-center gap-1.5 rounded-full border border-border/60 bg-[#f9f9f9] px-2.5 font-mono text-[10px] text-muted-foreground sm:flex"
              >
                <span className="h-1 w-8 overflow-hidden rounded-full bg-black/[0.08]">
                  <span
                    className={cn(
                      "block h-full rounded-full transition-all",
                      usedTokens / currentCloud.context > 0.9
                        ? "bg-destructive"
                        : usedTokens / currentCloud.context > 0.7
                          ? "bg-amber-500"
                          : "bg-primary/70"
                    )}
                    style={{ width: `${Math.min(100, (usedTokens / currentCloud.context) * 100)}%` }}
                  />
                </span>
                {fmtContext(currentCloud.context)}
              </span>
            ) : null}

            {/* Send / Stop Button */}
            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop generation"
                className="flex size-7.5 cursor-pointer items-center justify-center rounded-full bg-ink text-white shadow-xs transition-all hover:bg-black active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Square className="size-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => send(input)}
                disabled={!input.trim()}
                aria-label="Send message"
                className={cn(
                  "flex size-7.5 cursor-pointer items-center justify-center rounded-full transition-all duration-150 active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  input.trim()
                    ? "bg-ink text-white shadow-xs hover:bg-black"
                    : "bg-muted text-muted-foreground/40 cursor-not-allowed"
                )}
              >
                <ArrowUp className="size-4" strokeWidth={2.2} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <main className="font-geist flex h-dvh overflow-hidden bg-white text-foreground selection:bg-primary/15 selection:text-primary">
      <SidebarNav
        sessions={sessions}
        sessionId={sessionId}
        onNewChat={newChat}
        onPick={loadSession}
        onDelete={deleteSession}
        mode={mode}
        ready={ready}
      />

      {/* ── Main Chat Stage ── */}
      <div className="relative flex flex-1 flex-col overflow-hidden bg-white min-w-0">
        {/* Central Stage */}
        {messages.length === 0 ? (
          /* Empty State — Clean & Honest */
          <div className="oa-arrive flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-14">
            <div className="w-full max-w-2xl text-center">
              <h1 className="text-3xl font-normal tracking-tight text-[#171717] sm:text-4xl">
                What do you want to know?
              </h1>
              <div className="mt-7 w-full text-left">{composer}</div>
            </div>
          </div>
        ) : (
          /* Active Message Feed */
          <>
            <div className="relative min-h-0 flex-1">
              <MessageScroller
                navigation="rail"
                busy={streaming}
                onFollowChange={setFollowing}
                viewportRef={viewportElRef}
                className="h-full"
              >
                <ol className="mx-auto max-w-3xl space-y-6 px-4 pt-4 pb-8">
                  {messages.map((message, index) => (
                    <MessageRow
                      key={message.id}
                      message={message}
                      streaming={streaming && index === messages.length - 1}
                      isLast={index === messages.length - 1}
                      onRetry={retry}
                      onFeedback={feedback}
                      onFollowUp={handleFollowUp}
                      onOpenCodePanel={setActiveCodePanel}
                    />
                  ))}
                </ol>
              </MessageScroller>

              {!following ? (
                <button
                  type="button"
                  onClick={() => {
                    const el = viewportElRef.current;
                    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
                  }}
                  className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-white px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,0.08),0_8px_24px_rgba(0,0,0,0.08)] outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <ArrowDown className="size-3" />
                  Back to latest
                </button>
              ) : null}
            </div>

            {/* Docked Composer in Active Conversation */}
            <div className="shrink-0 px-4 pt-1 pb-4 sm:pb-5">
              <div className="mx-auto max-w-3xl">{composer}</div>
            </div>
          </>
        )}
      </div>

      {/* ── Right-Side Code & Diff Panel ── */}
      {activeCodePanel ? (
        <CodeSidePanel
          panelData={activeCodePanel}
          onClose={() => setActiveCodePanel(null)}
        />
      ) : null}

      {/* One-off outcomes — rate-limit switches land here (beui stack) */}
      <AnimatedToastStack toasts={toasts} onDismiss={dismissToast} position="bottom-right" fixed />
    </main>
  );
}

const MessageRow = React.memo(function MessageRow({
  message,
  streaming,
  isLast,
  onRetry,
  onFeedback,
  onFollowUp,
  onOpenCodePanel,
}) {
  // Gateway events (auto-fallback) read as a small centered note in the flow.
  if (message.role === "gateway") {
    return (
      <li className="oa-arrive flex justify-center" title={message.reason}>
        <div className="flex items-center gap-1.5 rounded-full border border-border/70 bg-white px-3 py-1 font-mono text-[10px] text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <TriangleAlert className="size-3 text-amber-600" />
          <ProviderIcon icon={message.from?.icon} size={11} />
          <span className="line-through decoration-muted-foreground/60">{message.from?.label}</span>
          <ArrowRight className="size-3" />
          <ProviderIcon icon={message.to?.icon} size={11} />
          <span className="font-medium text-foreground/85">{message.to?.label}</span>
        </div>
      </li>
    );
  }

  if (message.role === "user") {
    return (
      <li data-slot="message" data-from="user" className="oa-arrive flex justify-end">
        <div
          data-slot="message-content"
          className="max-w-[85%] rounded-[22px] border border-border/80 bg-white px-4 py-2.5 text-[15px] leading-relaxed text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:max-w-[75%]"
        >
          {Array.isArray(message.attachments) && message.attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {message.attachments.map((file, i) => (
                <FileChip key={`${file.name}-${i}`} file={file} />
              ))}
            </div>
          )}
          <div className="whitespace-pre-wrap">{message.content}</div>
        </div>
      </li>
    );
  }

  if (message.kind === "agent") {
    return (
      <AgentRunRow
        message={message}
        streaming={streaming}
        isLast={isLast}
        onRetry={onRetry}
        onFeedback={onFeedback}
        onFollowUp={onFollowUp}
        onOpenCodePanel={onOpenCodePanel}
      />
    );
  }

  return (
    <AssistantMessageRow
      message={message}
      streaming={streaming}
      isLast={isLast}
      onRetry={onRetry}
      onFeedback={onFeedback}
      onFollowUp={onFollowUp}
      onOpenCodePanel={onOpenCodePanel}
    />
  );
});

const AgentRunRow = React.memo(function AgentRunRow({
  message,
  streaming,
  isLast,
  onRetry,
  onFeedback,
  onFollowUp,
  onOpenCodePanel,
}) {
  const running = streaming && isLast && message.status === "running";
  const metaText = message.model
    ? `agent · ${shortModel(message.model)}${message.usage?.cost_usd != null ? ` · $${message.usage.cost_usd.toFixed(4)}` : ""
    }`
    : null;

  const thoughtText = message.thought || message.reasoning || "";
  const thoughtRows = React.useMemo(() => reasoningRows(thoughtText), [thoughtText]);
  const thinking = running && (!message.content || (message.events?.length === 0));

  return (
    <li data-slot="message" data-from="assistant" className="oa-arrive flex gap-3">
      <div className="mt-0.5 size-7.5 shrink-0 overflow-hidden rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <Image
          src={astraIcon}
          alt="Astra"
          width={30}
          height={30}
          className="size-7.5 scale-[1.4] rounded-full object-contain"
        />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        {thoughtText ? (
          <Thinking
            variant="reasoning"
            working={thinking}
            durationMs={message.reasoningMs}
            rows={thoughtRows}
            text={thoughtText}
            className="mb-2"
          />
        ) : null}

        <ToolChips events={message.events} running={running} thought={thoughtText} onOpenDiff={onOpenCodePanel} />
        {message.content ? (
          <div data-slot="message-content" className="mt-2">
            <StreamingResponse
              status={running ? "streaming" : "complete"}
              copyText={message.content}
              onRetry={isLast ? () => onRetry(message) : undefined}
              feedback={message.feedback}
              onFeedbackChange={(val) => onFeedback(message.id, val)}
              meta={metaText}
            >
              <Markdown content={message.content} onOpenCode={onOpenCodePanel} />
            </StreamingResponse>
          </div>
        ) : null}
        {message.runError ? (
          <p className="mt-2 text-xs leading-5 text-destructive-foreground">{message.runError}</p>
        ) : null}
        {isLast && !running && message.followUps?.length ? (
          <FollowUps items={message.followUps} onPick={onFollowUp} />
        ) : null}
      </div>
    </li>
  );
});

const AssistantMessageRow = React.memo(function AssistantMessageRow({
  message,
  streaming,
  isLast,
  onRetry,
  onFeedback,
  onFollowUp,
  onOpenCodePanel,
}) {
  const { text: smoothContent, streaming: isSmoothStreaming } = useSmoothStream(
    message.content,
    streaming
  );

  const thinking = streaming && message.content === "";
  const isComplete = !isSmoothStreaming && Boolean(message.content);
  const status = isSmoothStreaming ? "streaming" : "complete";
  const thoughtRows = React.useMemo(() => reasoningRows(message.reasoning), [message.reasoning]);

  const metaText = message.model
    ? `${message.mode === "local" ? "local" : "cloud"} · ${shortModel(message.model)}`
    : null;

  return (
    <li data-slot="message" data-from="assistant" className="oa-arrive flex gap-3">
      <div className="mt-0.5 size-7.5 shrink-0 overflow-hidden rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <Image
          src={astraIcon}
          alt="Astra"
          width={30}
          height={30}
          className="size-7.5 scale-[1.4] rounded-full object-contain"
        />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        {message.reasoning ? (
          <Thinking
            variant="reasoning"
            working={thinking}
            durationMs={message.reasoningMs}
            rows={thoughtRows}
            className="mb-2"
          />
        ) : null}

        {thinking && !message.reasoning ? (
          <div className="flex items-center py-2 pl-0.5">
            <MatrixLoader variant="scan" size="md" />
          </div>
        ) : message.content || smoothContent ? (
          <StreamingResponse
            status={status}
            copyText={message.content}
            onRetry={isLast ? () => onRetry(message) : undefined}
            sources={message.sources}
            feedback={message.feedback}
            onFeedbackChange={(val) => onFeedback(message.id, val)}
            meta={metaText}
          >
            <Markdown
              content={smoothContent}
              streaming={isSmoothStreaming}
              onOpenCode={onOpenCodePanel}
            />
          </StreamingResponse>
        ) : null}

        {isLast && isComplete && message.followUps?.length ? (
          <FollowUps items={message.followUps} onPick={onFollowUp} />
        ) : null}
      </div>
    </li>
  );
});

function FollowUps({ items, onPick }) {
  return (
    <div className="oa-fade-up mt-3">
      <p className="text-[12px] font-medium text-foreground/80">Follow-ups</p>
      <div className="mt-0.5 flex flex-col">
        {items.map((text, i) => (
          <button
            key={text}
            type="button"
            onClick={() => onPick(text)}
            className="oa-fade-up -mx-1.5 flex cursor-pointer items-center gap-2 rounded-lg border-b border-border/50 px-1.5 py-1.5 text-left text-[12.5px] text-foreground outline-none transition-colors duration-100 last:border-b-0 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
            style={{ animationDelay: `${i * 90}ms` }}
          >
            <CornerDownLeft className="size-3 shrink-0 text-muted-foreground" />
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
