"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/** Shared loading / error / empty states (Phase 01 acceptance). */
export function StateView({ state, error, empty, children, onRetry }) {
  if (state === "loading") {
    return (
      <div role="status" aria-live="polite" className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <span className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
        Loading…
      </div>
    );
  }
  if (state === "error") {
    return (
      <div role="alert" className="m-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-medium">Something went wrong</p>
        <p className="mt-1 text-red-700">{error}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 rounded-md bg-red-100 px-3 py-1 text-xs font-medium text-red-900 outline-none focus-visible:ring-2 focus-visible:ring-red-400 hover:bg-red-200"
          >
            Retry
          </button>
        ) : null}
      </div>
    );
  }
  if (state === "empty") {
    return (
      <div className="p-6 text-center text-sm text-muted-foreground">
        <p>{empty ?? "Nothing here yet."}</p>
      </div>
    );
  }
  return children;
}

export function StateBadge({ value }) {
  const tones = {
    completed: "bg-emerald-100 text-emerald-800 border-emerald-200",
    running: "bg-blue-100 text-blue-800 border-blue-200 animate-pulse",
    queued: "bg-zinc-100 text-zinc-700 border-zinc-200",
    planning: "bg-blue-50 text-blue-700 border-blue-200",
    waiting_approval: "bg-amber-100 text-amber-800 border-amber-200 animate-pulse",
    failed: "bg-red-100 text-red-800 border-red-200",
    cancelled: "bg-zinc-200 text-zinc-600 border-zinc-300",
    paused: "bg-amber-50 text-amber-700 border-amber-200",
    healthy: "bg-emerald-100 text-emerald-800 border-emerald-200",
    degraded: "bg-amber-100 text-amber-800 border-amber-200",
    down: "bg-red-100 text-red-800 border-red-200",
    unknown: "bg-zinc-100 text-zinc-600 border-zinc-200",
    low: "bg-zinc-100 text-zinc-600 border-zinc-200",
    medium: "bg-amber-100 text-amber-800 border-amber-200",
    high: "bg-orange-100 text-orange-800 border-orange-200",
    critical: "bg-red-100 text-red-800 border-red-200",
    succeeded: "bg-emerald-100 text-emerald-800 border-emerald-200",
    denied: "bg-red-100 text-red-800 border-red-200",
    timed_out: "bg-amber-100 text-amber-800 border-amber-200",
    allow: "bg-emerald-100 text-emerald-800 border-emerald-200",
    deny: "bg-red-100 text-red-800 border-red-200",
    require_approval: "bg-amber-100 text-amber-800 border-amber-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize",
        tones[value] ?? "bg-zinc-100 text-zinc-600 border-zinc-200"
      )}
    >
      {String(value ?? "").replaceAll("_", " ")}
    </span>
  );
}

export function CategoryBadge({ category }) {
  const styles = {
    task: "bg-indigo-50 text-indigo-700 border-indigo-200",
    turn: "bg-purple-50 text-purple-700 border-purple-200",
    model: "bg-sky-50 text-sky-700 border-sky-200",
    tool: "bg-emerald-50 text-emerald-700 border-emerald-200",
    policy: "bg-amber-50 text-amber-700 border-amber-200",
    approval: "bg-orange-50 text-orange-700 border-orange-200",
    artifact: "bg-teal-50 text-teal-700 border-teal-200",
    audit: "bg-zinc-100 text-zinc-700 border-zinc-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider",
        styles[category] ?? "bg-zinc-50 text-zinc-600 border-zinc-200"
      )}
    >
      {category ?? "event"}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const styles = {
    info: "text-blue-600 bg-blue-50 border-blue-200",
    success: "text-emerald-700 bg-emerald-50 border-emerald-200",
    warn: "text-amber-700 bg-amber-50 border-amber-200",
    error: "text-red-700 bg-red-50 border-red-200 font-bold",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase",
        styles[severity] ?? "text-zinc-600 bg-zinc-50 border-zinc-200"
      )}
    >
      {severity ?? "info"}
    </span>
  );
}

export function formatTimestamp(isoString) {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }) +
      "." + String(d.getMilliseconds()).padStart(3, "0");
  } catch {
    return isoString;
  }
}

export function Panel({ title, badge, children, actions, className = "" }) {
  return (
    <section aria-label={title} className={cn("rounded-2xl border border-border bg-white shadow-sm flex flex-col", className)}>
      <header className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3 shrink-0">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          {title}
          {badge != null ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{badge}</span>
          ) : null}
        </h2>
        {actions}
      </header>
      <div className="p-2 flex-1 min-h-0">{children}</div>
    </section>
  );
}

export function useApiResource(path, { refreshMs = 0, onResourceEvent } = {}) {
  const [state, setState] = React.useState("loading");
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState(null);

  const load = React.useCallback(async () => {
    try {
      setError(null);
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setData(await res.json());
      setState("ok");
    } catch (err) {
      setError(String(err?.message ?? err));
      setState("error");
    }
  }, [path]);

  React.useEffect(() => {
    load();
    if (refreshMs > 0) {
      const t = setInterval(load, refreshMs);
      return () => clearInterval(t);
    }
  }, [load, refreshMs]);

  return { state, data, error, reload: load, setData };
}

/**
 * Real-time SSE event stream hook for Workbench components.
 * Connects to /api/harness/events and streams live events & logs.
 */
export function useEventStream({ taskId, category, severity, minSeverity, limit = 100, onEvent, enabled = true } = {}) {
  const [events, setEvents] = React.useState([]);
  const [connected, setConnected] = React.useState(false);
  const [lastError, setLastError] = React.useState(null);
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;

  React.useEffect(() => {
    if (!enabled) return;

    const params = new URLSearchParams();
    if (taskId) params.set("taskId", taskId);
    if (category) params.set("category", category);
    if (severity) params.set("severity", severity);
    if (minSeverity) params.set("minSeverity", minSeverity);
    if (limit) params.set("limit", String(limit));

    const url = `/api/harness/events?${params.toString()}`;
    let es = null;
    let abortCtrl = new AbortController();

    function connect() {
      try {
        es = new EventSource(url);

        es.onopen = () => {
          setConnected(true);
          setLastError(null);
        };

        es.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            setEvents((prev) => {
              // Deduplicate by event ID if present
              if (data.id && prev.some((p) => p.id === data.id)) return prev;
              const next = [...prev, data];
              return next.length > 500 ? next.slice(-400) : next;
            });
            onEventRef.current?.(data);
          } catch {
            // Ignore non-json lines
          }
        };

        es.onerror = () => {
          setConnected(false);
          setLastError("Stream disconnected. Reconnecting...");
        };
      } catch (err) {
        setConnected(false);
        setLastError(String(err?.message ?? err));
      }
    }

    connect();

    return () => {
      abortCtrl.abort();
      if (es) {
        es.close();
      }
      setConnected(false);
    };
  }, [taskId, category, severity, minSeverity, limit, enabled]);

  const clear = React.useCallback(() => {
    setEvents([]);
  }, []);

  return { events, connected, lastError, clear };
}
