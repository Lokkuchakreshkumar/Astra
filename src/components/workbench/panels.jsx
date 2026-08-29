"use client";

import * as React from "react";
import {
  Panel,
  StateBadge,
  CategoryBadge,
  SeverityBadge,
  StateView,
  useApiResource,
  useEventStream,
  formatTimestamp,
} from "./ui";
import { cn } from "@/lib/cn";

/** Recent tasks with real-time status updates, duration, tool count, artifacts. */
export function TasksPanel({ onSelect }) {
  const { state, data, error, reload } = useApiResource("/api/harness/tasks", { refreshMs: 6000 });
  const tasks = data?.tasks ?? [];

  // Re-fetch immediately whenever any task event is broadcast
  useEventStream({
    category: "task",
    onEvent: (event) => {
      if (["task.created", "task.state", "task.done", "task.error"].includes(event.type)) {
        reload();
      }
    },
  });

  return (
    <Panel
      title="Recent Tasks"
      badge={tasks.length}
      actions={
        <div className="flex items-center gap-2">
          <RefreshButton onClick={reload} />
        </div>
      }
    >
      <StateView
        state={tasks.length ? "ok" : state === "ok" ? "empty" : state}
        error={error}
        empty="No tasks yet — compose one to get started."
        onRetry={reload}
      >
        <ul role="list" className="divide-y divide-border/60">
          {tasks.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onSelect?.(t.id)}
                className="group flex w-full items-center justify-between gap-3 rounded-xl p-2.5 text-left outline-none transition-colors hover:bg-accent/70 focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                      {t.title}
                    </span>
                    {t.state === "running" && (
                      <span className="relative flex size-2 shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
                        <span className="relative inline-flex size-2 rounded-full bg-blue-500" />
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="font-mono text-[10px] text-zinc-400">ID: {t.id.slice(0, 8)}</span>
                    <span>•</span>
                    <span>{t.toolCalls} tools</span>
                    <span>•</span>
                    <span>{t.artifacts} artifacts</span>
                    {t.durationMs != null ? (
                      <>
                        <span>•</span>
                        <span>{(t.durationMs / 1000).toFixed(1)}s</span>
                      </>
                    ) : null}
                    {t.error ? <span className="font-medium text-red-600">[{t.error.code}]</span> : null}
                  </div>
                </div>
                <div className="shrink-0">
                  <StateBadge value={t.state} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      </StateView>
    </Panel>
  );
}

/** Model selector with capability metadata + local/remote indicator. */
export function ModelsPanel({ selected, onSelect }) {
  const { state, data, error, reload } = useApiResource("/api/harness/models");
  const models = data?.models ?? [];
  return (
    <Panel title="Model Gateway" badge={models.length} actions={<RefreshButton onClick={reload} />}>
      <StateView
        state={models.length ? "ok" : state === "ok" ? "empty" : state}
        error={error}
        empty="No models registered. Set OPENROUTER_API_KEY or ASTRA_LOCAL_MODELS."
        onRetry={reload}
      >
        <ul role="listbox" aria-label="Model selection" className="space-y-1.5 p-1">
          <li key="auto">
            <ModelRow
              active={selected === "auto"}
              name="Auto Router"
              meta="Automatic policy & privacy-aware model selection"
              locality="auto"
              capabilities={["privacy-routed", "fallback", "fail-closed"]}
              status="healthy"
              onClick={() => onSelect?.("auto")}
            />
          </li>
          {models.map((m) => (
            <li key={m.id}>
              <ModelRow
                active={selected === m.id}
                name={m.displayName}
                meta={`Context ${(m.contextSize / 1000).toFixed(0)}k • ${m.privacyClasses.join("/")}`}
                locality={m.locality}
                capabilities={m.capabilities}
                status={m.status}
                onClick={() => onSelect?.(m.id)}
              />
            </li>
          ))}
        </ul>
      </StateView>
    </Panel>
  );
}

function ModelRow({ active, name, meta, locality, capabilities, status, onClick }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring/50",
        active
          ? "border-primary bg-primary/[0.04] shadow-xs ring-1 ring-primary/20"
          : "border-border/60 hover:border-border hover:bg-accent/50"
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-foreground">{name}</span>
          {active && <span className="rounded bg-primary/10 px-1.5 py-0.2 text-[9px] font-bold text-primary">ACTIVE</span>}
        </div>
        <span className="block truncate text-[11px] text-muted-foreground mt-0.5">{meta}</span>
        {capabilities.length ? (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {capabilities.map((c) => (
              <span key={c} className="rounded bg-secondary/80 px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
                {c}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
            locality === "local"
              ? "bg-emerald-100 text-emerald-800"
              : locality === "remote"
              ? "bg-sky-100 text-sky-800"
              : "bg-purple-100 text-purple-800"
          )}
        >
          {locality === "local" ? "🏠 local" : locality === "remote" ? "☁ remote" : "⚙ auto"}
        </span>
        <StateBadge value={status} />
      </div>
    </button>
  );
}

/** Registered tools with risk + permissions. */
export function ToolsPanel() {
  const { state, data, error, reload } = useApiResource("/api/harness/tools");
  const tools = data?.tools ?? [];
  return (
    <Panel title="Tool Registry" badge={tools.length} actions={<RefreshButton onClick={reload} />}>
      <StateView state={tools.length ? "ok" : state === "ok" ? "empty" : state} error={error} empty="No tools registered." onRetry={reload}>
        <ul className="divide-y divide-border/60">
          {tools.map((t) => (
            <li key={`${t.name}@${t.version}`} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-foreground">{t.name}</span>
                  <span className="text-xs text-muted-foreground">v{t.version}</span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{t.description}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {t.permissions.map((p) => (
                    <span key={p} className="rounded bg-secondary/80 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StateBadge value={t.risk} />
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[9px] text-zinc-600 uppercase font-medium">
                  {t.network}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </StateView>
    </Panel>
  );
}

/** Artifacts list with real-time refresh. */
export function ArtifactsPanel() {
  const { state, data, error, reload } = useApiResource("/api/harness/artifacts", { refreshMs: 8000 });
  const artifacts = data?.artifacts ?? [];

  // Real-time update on newly created artifacts
  useEventStream({
    category: "artifact",
    onEvent: (event) => {
      if (event.type === "artifact.put" || event.type === "artifact.created") {
        reload();
      }
    },
  });

  return (
    <Panel title="Artifact Store" badge={artifacts.length} actions={<RefreshButton onClick={reload} />}>
      <StateView state={artifacts.length ? "ok" : state === "ok" ? "empty" : state} error={error} empty="No artifacts yet." onRetry={reload}>
        <ul className="divide-y divide-border/60">
          {artifacts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium text-foreground">{a.name}</span>
                  <span className="rounded bg-secondary px-1.5 py-0.2 font-mono text-[9px] text-muted-foreground">v{a.version}</span>
                </div>
                <p className="font-mono text-[10px] text-zinc-400 mt-0.5">ID: {a.id.slice(0, 10)}…</p>
              </div>
              <div className="shrink-0 text-right text-[11px] text-muted-foreground">
                <span>{(a.sizeBytes / 1024).toFixed(1)} KB</span>
                <span className="block font-mono text-[10px] text-zinc-400">{a.mime.split("/")[1] ?? a.mime}</span>
              </div>
            </li>
          ))}
        </ul>
      </StateView>
    </Panel>
  );
}

/** Policy rules (read-only). */
export function PoliciesPanel() {
  const { state, data, error, reload } = useApiResource("/api/harness/policies");
  const rules = data?.rules ?? [];
  return (
    <Panel title="Policy Engine" badge={`Default: ${data?.defaultEffect ?? "deny"}`} actions={<RefreshButton onClick={reload} />}>
      <StateView state={rules.length ? "ok" : state === "ok" ? "empty" : state} error={error} empty="No rules configured." onRetry={reload}>
        <ul className="divide-y divide-border/60">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-foreground">{r.id}</span>
                  {r.emergency && (
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-700">EMERGENCY</span>
                  )}
                </div>
                <span className="block truncate text-[11px] text-muted-foreground mt-0.5">{r.description || r.reason}</span>
              </div>
              <div className="shrink-0">
                <StateBadge value={r.effect} />
              </div>
            </li>
          ))}
        </ul>
      </StateView>
    </Panel>
  );
}

/** Pending approvals with real-time alerts + exact payload review + decide. */
export function ApprovalsPanel() {
  const { state, data, error, reload } = useApiResource("/api/harness/approvals", { refreshMs: 5000 });
  const [busy, setBusy] = React.useState(null);
  const approvals = data?.approvals ?? [];

  // Instant real-time refresh on approval requests or decisions
  useEventStream({
    category: "approval",
    onEvent: () => reload(),
  });

  async function decide(id, approve) {
    setBusy(id);
    try {
      await fetch(`/api/harness/approvals/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve }),
      });
      await reload();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Panel
      title="Pending Approvals"
      badge={approvals.length}
      actions={<RefreshButton onClick={reload} />}
      className={approvals.length > 0 ? "ring-2 ring-amber-400/50" : ""}
    >
      <StateView
        state={approvals.length ? "ok" : state === "ok" ? "empty" : state}
        error={error}
        empty="No actions awaiting approval. System is running cleanly."
        onRetry={reload}
      >
        <ul className="space-y-3 p-1">
          {approvals.map((a) => (
            <li key={a.id} className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-amber-950">{a.action?.kind ?? "Privileged Action"}</span>
                <StateBadge value={a.risk} />
              </div>
              <p className="mt-1.5 text-xs text-amber-900 leading-relaxed break-words">{a.preview}</p>
              <details className="mt-2.5 rounded-lg border border-amber-200 bg-amber-100/50 p-2">
                <summary className="cursor-pointer font-mono text-[10px] font-semibold text-amber-800 outline-none">
                  Exact Action Payload (Cryptographically Bound)
                </summary>
                <pre className="mt-1.5 max-h-36 overflow-auto rounded bg-amber-950/5 p-2 font-mono text-[10px] text-amber-950">
                  {JSON.stringify(a.action?.args ?? {}, null, 2)}
                </pre>
              </details>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={busy === a.id}
                  onClick={() => decide(a.id, true)}
                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs outline-none transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy === a.id ? "Processing..." : "✓ Approve Execution"}
                </button>
                <button
                  type="button"
                  disabled={busy === a.id}
                  onClick={() => decide(a.id, false)}
                  className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs outline-none transition hover:bg-red-700 disabled:opacity-50"
                >
                  {busy === a.id ? "Processing..." : "✕ Reject"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </StateView>
    </Panel>
  );
}

/** Real-time Task Detail + Trace Viewer + Task Log Stream. */
export function TaskDetailPanel({ taskId, onClose }) {
  const { state, data, error, reload } = useApiResource(taskId ? `/api/harness/tasks/${taskId}` : "/api/harness/tasks", { refreshMs: 4000 });
  const [tab, setTab] = React.useState("overview");

  // Subscribe to real-time events for this specific task
  const { events: liveEvents } = useEventStream({
    taskId,
    enabled: Boolean(taskId),
    onEvent: (event) => {
      if (["turn.start", "turn.end", "tool.decision", "tool.end", "task.state", "task.done", "task.error"].includes(event.type)) {
        reload();
      }
    },
  });

  if (!taskId) return null;

  return (
    <Panel
      title={`Task ${taskId.slice(0, 8)}…`}
      badge={data?.task?.state}
      actions={
        <div className="flex items-center gap-2">
          <RefreshButton onClick={reload} />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Close ✕
          </button>
        </div>
      }
    >
      <StateView state={state} error={error} onRetry={reload}>
        <div className="space-y-4 p-2">
          {/* Header tabs */}
          <div className="flex items-center gap-1 border-b border-border/70 pb-2">
            <TabButton active={tab === "overview"} onClick={() => setTab("overview")}>
              Overview & Turns
            </TabButton>
            <TabButton active={tab === "trace"} onClick={() => setTab("trace")}>
              Trace Spans ({data?.spans?.length ?? 0})
            </TabButton>
            <TabButton active={tab === "tools"} onClick={() => setTab("tools")}>
              Tool Calls ({data?.invocations?.length ?? 0})
            </TabButton>
            <TabButton active={tab === "logs"} onClick={() => setTab("logs")}>
              Live Stream ({liveEvents.length})
            </TabButton>
          </div>

          {data?.task?.error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <span className="font-bold">[{data.task.error.code}]</span> {data.task.error.message}
            </div>
          ) : null}

          {tab === "overview" && (
            <div className="space-y-3">
              <div className="rounded-xl bg-secondary/40 p-3">
                <span className="text-[10px] font-bold uppercase text-muted-foreground">User Prompt</span>
                <p className="mt-1 text-xs text-foreground">{data?.task?.input}</p>
              </div>

              <section aria-label="Conversation turns">
                <h3 className="mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Execution Turns ({data?.turns?.length ?? 0})
                </h3>
                <ul className="space-y-2">
                  {(data?.turns ?? []).map((t, idx) => (
                    <li key={idx} className="rounded-xl border border-border/60 bg-white p-3 text-xs shadow-2xs">
                      <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-1.5 mb-1.5">
                        <span className="font-semibold text-foreground capitalize flex items-center gap-1.5">
                          {t.role === "user" ? "👤 User" : t.role === "assistant" ? "🤖 Assistant" : "🛠 Tool Observation"}
                        </span>
                        <span className="font-mono text-[9px] text-zinc-400">[{t.provenance}]</span>
                      </div>
                      <p className="whitespace-pre-wrap font-sans text-xs text-foreground/90 leading-relaxed">
                        {t.preview}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}

          {tab === "trace" && (
            <section aria-label="Trace spans">
              <ul className="space-y-1.5">
                {(data?.spans ?? []).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/50 bg-secondary/30 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-medium text-foreground">{s.kind}:{s.name}</span>
                      {s.parentSpanId && <span className="font-mono text-[9px] text-zinc-400 ml-2">↳ sub</span>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">{s.durationMs != null ? `${s.durationMs}ms` : "running..."}</span>
                      <StateBadge value={s.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tab === "tools" && (
            <section aria-label="Tool invocations">
              <ul className="space-y-2">
                {(data?.invocations ?? []).map((i) => (
                  <li key={i.id} className="rounded-xl border border-border/60 p-3 text-xs shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-foreground">{i.tool}</span>
                      <StateBadge value={i.state} />
                    </div>
                    {i.error && (
                      <p className="mt-1 font-mono text-[10px] text-red-600">{i.error.code}: {i.error.message}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tab === "logs" && (
            <div className="rounded-xl border border-border bg-zinc-950 p-3 font-mono text-[11px] text-zinc-200">
              <div className="mb-2 flex items-center justify-between border-b border-zinc-800 pb-1.5 text-[10px] text-zinc-400">
                <span>Real-time Task Event Stream</span>
                <span>{liveEvents.length} events</span>
              </div>
              <div className="max-h-80 space-y-1 overflow-y-auto">
                {liveEvents.length === 0 ? (
                  <p className="text-zinc-500 italic py-2">Listening for events on task {taskId.slice(0, 8)}…</p>
                ) : (
                  liveEvents.map((ev, i) => (
                    <div key={ev.id ?? i} className="flex items-start gap-2 py-0.5">
                      <span className="shrink-0 text-[10px] text-zinc-500">{formatTimestamp(ev.ts)}</span>
                      <CategoryBadge category={ev.category} />
                      <span className="text-zinc-300 break-all">{ev.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </StateView>
    </Panel>
  );
}

/**
 * Real-time Comprehensive Live Logs Console.
 * Logs every action, model routing, policy check, tool call, turn, and audit event.
 */
export function LiveLogsPanel({ taskId = null }) {
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [severityFilter, setSeverityFilter] = React.useState("all");
  const [autoScroll, setAutoScroll] = React.useState(true);
  const [expandedId, setExpandedId] = React.useState(null);
  const [copied, setCopied] = React.useState(false);
  const listEndRef = React.useRef(null);

  const { events, connected, clear } = useEventStream({
    taskId,
    limit: 250,
  });

  const categories = ["all", "task", "turn", "model", "tool", "policy", "approval", "artifact", "audit"];
  const severities = ["all", "info", "success", "warn", "error"];

  // Filter events
  const filtered = React.useMemo(() => {
    return events.filter((ev) => {
      if (categoryFilter !== "all" && ev.category !== categoryFilter) return false;
      if (severityFilter !== "all" && ev.severity !== severityFilter) return false;
      if (search.trim()) {
        const query = search.toLowerCase();
        const str = `${ev.message} ${ev.type} ${ev.tool ?? ""} ${ev.model ?? ""} ${ev.taskId ?? ""}`.toLowerCase();
        if (!str.includes(query)) return false;
      }
      return true;
    });
  }, [events, categoryFilter, severityFilter, search]);

  React.useEffect(() => {
    if (autoScroll && listEndRef.current) {
      listEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [filtered, autoScroll]);

  async function copyLogs() {
    try {
      const text = filtered.map((e) => `[${e.ts}] [${(e.category ?? "").toUpperCase()}] [${(e.severity ?? "").toUpperCase()}] ${e.message}`).join("\n");
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <Panel
      title="Real-Time Live Logs & Execution Stream"
      badge={
        <span className="flex items-center gap-1.5">
          <span className={cn("size-2 rounded-full", connected ? "bg-emerald-500 animate-pulse" : "bg-zinc-400")} />
          <span>{connected ? "LIVE" : "CONNECTING"}</span>
          <span>({filtered.length})</span>
        </span>
      }
      actions={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={cn(
              "rounded-lg px-2.5 py-1 text-xs font-medium outline-none transition-colors",
              autoScroll ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent"
            )}
          >
            {autoScroll ? "📌 Auto-scroll ON" : "Auto-scroll OFF"}
          </button>
          <button
            type="button"
            onClick={copyLogs}
            className="rounded-lg px-2.5 py-1 text-xs text-muted-foreground outline-none hover:bg-accent"
          >
            {copied ? "✓ Copied!" : "📋 Copy"}
          </button>
          <button
            type="button"
            onClick={clear}
            className="rounded-lg px-2.5 py-1 text-xs text-muted-foreground outline-none hover:bg-accent"
          >
            🗑 Clear
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-2 p-1">
        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-secondary/40 p-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search logs, tools, policy reasons, models..."
              className="w-full rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Category:</span>
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategoryFilter(c)}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors outline-none",
                  categoryFilter === c
                    ? "bg-primary text-white"
                    : "bg-white text-muted-foreground border border-border hover:bg-accent"
                )}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Severity:</span>
            {severities.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeverityFilter(s)}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors outline-none",
                  severityFilter === s
                    ? "bg-zinc-800 text-white"
                    : "bg-white text-muted-foreground border border-border hover:bg-accent"
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Live log list */}
        <div className="h-[520px] overflow-y-auto rounded-xl border border-zinc-800 bg-[#0c0d10] p-3 font-mono text-[11px] text-zinc-200 shadow-inner">
          {filtered.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-zinc-500">
              <span className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent mb-2" />
              <p>Waiting for live harness activity and events...</p>
              <p className="text-[10px] text-zinc-600 mt-1">Compose or run a task to see real-time streaming logs.</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filtered.map((ev, idx) => {
                const isExpanded = expandedId === (ev.id ?? idx);
                const hasPayload = ev.args || ev.metadata || ev.usage || ev.error || ev.result;
                return (
                  <div
                    key={ev.id ?? idx}
                    className={cn(
                      "group rounded-lg border border-transparent p-1.5 transition-colors hover:border-zinc-800 hover:bg-zinc-900/60",
                      ev.severity === "error" ? "bg-red-950/20 border-red-900/30" : ""
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 text-[10px] text-zinc-500 select-none">
                        {formatTimestamp(ev.ts)}
                      </span>
                      <CategoryBadge category={ev.category} />
                      <SeverityBadge severity={ev.severity} />
                      <span
                        className={cn(
                          "flex-1 font-sans text-xs leading-relaxed break-words",
                          ev.severity === "error"
                            ? "text-red-400 font-semibold"
                            : ev.severity === "warn"
                            ? "text-amber-300"
                            : ev.severity === "success"
                            ? "text-emerald-300"
                            : "text-zinc-200"
                        )}
                      >
                        {ev.message}
                      </span>
                      {hasPayload && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : (ev.id ?? idx))}
                          className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] text-zinc-400 hover:bg-zinc-700 hover:text-white"
                        >
                          {isExpanded ? "Hide" : "Details"}
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="mt-2 rounded-lg bg-zinc-950 p-2.5 text-[10px] text-zinc-400 border border-zinc-800 overflow-x-auto">
                        <pre>{JSON.stringify(ev, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={listEndRef} />
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg px-3 py-1 text-xs font-semibold transition-colors outline-none",
        active ? "bg-primary text-white" : "text-muted-foreground hover:bg-accent"
      )}
    >
      {children}
    </button>
  );
}

function RefreshButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Refresh"
      className="rounded-lg px-2 py-1 text-xs text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      ↻ Refresh
    </button>
  );
}
