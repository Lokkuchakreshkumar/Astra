"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import {
  TasksPanel,
  ModelsPanel,
  ToolsPanel,
  ArtifactsPanel,
  PoliciesPanel,
  ApprovalsPanel,
  TaskDetailPanel,
  LiveLogsPanel,
} from "./panels";
import { Panel, CategoryBadge, SeverityBadge, formatTimestamp } from "./ui";

const SECTIONS = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "logs", label: "Live Logs", icon: "📜" },
  { id: "tasks", label: "Tasks", icon: "⚙" },
  { id: "approvals", label: "Approvals", icon: "✋" },
  { id: "models", label: "Models", icon: "◈" },
  { id: "tools", label: "Tools", icon: "🛠" },
  { id: "artifacts", label: "Artifacts", icon: "📦" },
  { id: "policies", label: "Policies", icon: "🛡" },
];

export default function WorkbenchApp() {
  const [section, setSection] = React.useState("dashboard");
  const [collapsed, setCollapsed] = React.useState(false);
  const [selectedTask, setSelectedTask] = React.useState(null);
  const [model, setModel] = React.useState("auto");
  const navRef = React.useRef(null);

  // Roving-tabindex keyboard navigation for the sidebar (↑/↓/Home/End).
  function onNavKeyDown(e) {
    const items = Array.from(navRef.current?.querySelectorAll("[data-nav-item]") ?? []);
    const idx = items.indexOf(document.activeElement);
    if (idx < 0) return;
    let next = null;
    if (e.key === "ArrowDown") next = items[(idx + 1) % items.length];
    if (e.key === "ArrowUp") next = items[(idx - 1 + items.length) % items.length];
    if (e.key === "Home") next = items[0];
    if (e.key === "End") next = items[items.length - 1];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  }

  return (
    <div className="flex min-h-screen bg-[#f4f4f5] text-foreground font-sans selection:bg-primary/20 selection:text-primary">
      <a
        href="#workbench-main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg focus:ring-2 focus:ring-primary"
      >
        Skip to content
      </a>

      {/* Collapsible sidebar */}
      <nav
        aria-label="Workbench sections"
        className={cn(
          "flex shrink-0 flex-col border-r border-border/80 bg-white shadow-2xs transition-[width] duration-200 sticky top-0 h-screen",
          collapsed ? "w-14" : "w-56"
        )}
      >
        <div className="flex items-center justify-between border-b border-border/60 px-3 py-3.5">
          {!collapsed && (
            <div className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-lg bg-primary font-bold text-white text-xs">
                A
              </span>
              <span className="truncate text-sm font-bold tracking-tight text-foreground">
                Astra Workbench
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-lg p-1.5 text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>

        <ul ref={navRef} onKeyDown={onNavKeyDown} className="flex flex-col gap-1 p-2" role="list">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                data-nav-item
                aria-current={section === s.id ? "page" : undefined}
                onClick={() => setSection(s.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring/50",
                  section === s.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
                )}
              >
                <span aria-hidden="true" className="w-4 text-center text-sm">{s.icon}</span>
                {!collapsed && <span className="truncate">{s.label}</span>}
                {collapsed && <span className="sr-only">{s.label}</span>}
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-auto border-t border-border/60 p-3 text-[11px] text-muted-foreground">
          {!collapsed && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-emerald-700">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Real-time Harness Active</span>
              </div>
              <p className="text-[10px] text-zinc-400">Fail-closed • Policy-gated • Audited</p>
            </div>
          )}
        </div>
      </nav>

      {/* Main Content Area */}
      <main id="workbench-main" className="min-w-0 flex-1 p-4 sm:p-6 overflow-y-auto max-w-7xl mx-auto w-full">
        {section === "dashboard" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <TaskComposer
                model={model}
                onCreated={(id) => {
                  setSelectedTask(id);
                }}
              />
              <ApprovalsPanel />
              <TasksPanel
                onSelect={(id) => {
                  setSelectedTask(id);
                  setSection("tasks");
                }}
              />
              <ModelsPanel selected={model} onSelect={setModel} />
            </div>
            {/* Live stream panel embedded on dashboard */}
            <div className="pt-2">
              <LiveLogsPanel />
            </div>
          </div>
        )}

        {section === "logs" && (
          <div className="w-full">
            <LiveLogsPanel />
          </div>
        )}

        {section === "tasks" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <TasksPanel onSelect={setSelectedTask} />
            {selectedTask ? (
              <TaskDetailPanel taskId={selectedTask} onClose={() => setSelectedTask(null)} />
            ) : (
              <TaskComposer model={model} onCreated={setSelectedTask} />
            )}
          </div>
        )}

        {section === "approvals" && <ApprovalsPanel />}
        {section === "models" && <ModelsPanel selected={model} onSelect={setModel} />}
        {section === "tools" && <ToolsPanel />}
        {section === "artifacts" && <ArtifactsPanel />}
        {section === "policies" && <PoliciesPanel />}
      </main>
    </div>
  );
}

/** Create + stream a task run with real-time turn, tool, and policy updates. */
function TaskComposer({ model, onCreated }) {
  const [input, setInput] = React.useState("");
  const [privacyClass, setPrivacyClass] = React.useState("internal");
  const [running, setRunning] = React.useState(false);
  const [events, setEvents] = React.useState([]);
  const liveEndRef = React.useRef(null);

  async function submit(e) {
    e.preventDefault();
    if (!input.trim() || running) return;
    setRunning(true);
    setEvents([]);
    try {
      const res = await fetch("/api/harness/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: input.trim(), model, privacyClass }),
      });
      if (!res.ok || !res.body) throw new Error(`task create failed (${res.status})`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6));
              setEvents((prev) => [...prev, event]);
              if (event.kind === "task.created" || event.type === "task.created") {
                onCreated?.(event.taskId);
              }
            } catch {}
          }
        }
      }
      setInput("");
    } catch (err) {
      setEvents((prev) => [
        ...prev,
        { kind: "task.error", type: "task.error", severity: "error", message: String(err?.message ?? err) },
      ]);
    } finally {
      setRunning(false);
    }
  }

  React.useEffect(() => {
    if (running && liveEndRef.current) {
      liveEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [events, running]);

  return (
    <Panel
      title="Task Composer & Live Runner"
      badge={model === "auto" ? "⚙ Auto Router" : model.split("/").pop()}
    >
      <form onSubmit={submit} className="space-y-3 p-2">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Agent Instruction / Prompt
          </span>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={3}
            disabled={running}
            placeholder="e.g. Inspect recent financial report, check allowlisted data, and summarize findings"
            className="w-full rounded-xl border border-border/80 bg-white p-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-semibold">Privacy Boundary:</span>
            <select
              value={privacyClass}
              onChange={(e) => setPrivacyClass(e.target.value)}
              disabled={running}
              className="rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <option value="public">Public (unrestricted egress)</option>
              <option value="internal">Internal (organization data)</option>
              <option value="confidential">Confidential (local sovereign only)</option>
            </select>
          </label>

          <button
            type="submit"
            disabled={running || !input.trim()}
            className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground shadow-xs outline-none transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50 flex items-center gap-1.5"
          >
            {running ? (
              <>
                <span className="size-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Running Task…</span>
              </>
            ) : (
              <span>▶ Run Task</span>
            )}
          </button>
        </div>

        {/* Real-time execution stream */}
        {events.length > 0 && (
          <div className="mt-3 rounded-xl border border-zinc-800 bg-[#0e1015] p-3 font-mono text-[11px] text-zinc-200 shadow-inner">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5 text-[10px] text-zinc-400">
              <span className="flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", running ? "bg-blue-400 animate-ping" : "bg-emerald-500")} />
                <span className="font-bold text-zinc-300">Live Execution Stream</span>
              </span>
              <span>{events.length} events</span>
            </div>

            <div className="mt-2 max-h-52 space-y-1 overflow-y-auto">
              {events.map((ev, i) => (
                <div key={i} className="flex items-start gap-2 py-0.5 leading-relaxed">
                  <span className="shrink-0 text-[10px] text-zinc-500">{formatTimestamp(ev.ts)}</span>
                  <CategoryBadge category={ev.category ?? (ev.type?.split(".")[0] || "task")} />
                  {ev.severity && <SeverityBadge severity={ev.severity} />}
                  <span
                    className={cn(
                      "flex-1 font-sans text-xs break-words",
                      ev.severity === "error" || ev.type === "task.error"
                        ? "text-red-400 font-semibold"
                        : ev.type === "task.done"
                        ? "text-emerald-400 font-bold"
                        : "text-zinc-200"
                    )}
                  >
                    {ev.message || ev.result || `${ev.type ?? ev.kind}: ${JSON.stringify(ev.error || ev.state || "")}`}
                  </span>
                </div>
              ))}
              <div ref={liveEndRef} />
            </div>
          </div>
        )}
      </form>
    </Panel>
  );
}
