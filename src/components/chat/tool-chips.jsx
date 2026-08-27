"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { basename, countLines, describe, parseArgs } from "@/components/chat/trace-utils";

/* ─────────────────────────────────────────────────────────
 * TOOL CHIPS — a live agent run as compact rows.
 * Tool calls with inline chips; rows expand to show what the
 * tool actually did (policy verdict + observation). File
 * edits become diff chips with a real hover diff, computed
 * from the file_editor arguments.
 * ───────────────────────────────────────────────────────── */

const Icons = {
  think: (
    <path
      fill="currentColor"
      d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"
    />
  ),
  write: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" />
    </g>
  ),
  run: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 17l6-5-6-5M12 19h8" />
    </g>
  ),
  read: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </g>
  ),
  check: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </g>
  ),
  globe: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </g>
  ),
};

// Fold the flat trace into rows (call → verdict → observation) and diff
// chips. A call whose observation reports an error is marked failed and
// never produces a diff chip.
function buildTrace(events, thought, running = false) {
  const rows = [];
  const lastMatch = (tool) => [...rows].reverse().find((r) => r.tool === tool) ?? rows[rows.length - 1];

  for (const event of events) {
    if (event.kind === "tool_call") {
      const args = parseArgs(event.args);
      rows.push({ id: rows.length, tool: event.tool, args, ...describe(event.tool, args), detail: [], settled: false, failed: false });
    } else if (event.kind === "policy") {
      const row = lastMatch(event.tool);
      if (row) {
        row.detail.push(
          event.allow
            ? { text: "policy ✓ allowed", tone: "policy" }
            : { text: `policy ✗ ${event.reason ?? "denied"}`, tone: "deny" }
        );
        if (!event.allow) {
          row.settled = true;
          row.failed = true;
        }
      }
    } else if (event.kind === "observation") {
      const row = lastMatch(event.tool);
      if (row) {
        const tone = event.isError ? "deny" : "obs";
        for (const line of String(event.preview ?? "").split("\n").slice(0, 4)) {
          if (line.trim()) row.detail.push({ text: line.slice(0, 110), tone });
        }
        row.settled = true;
        if (event.isError) row.failed = true;
      }
    } else if (event.kind === "error") {
      const row = rows[rows.length - 1];
      if (row) {
        row.detail.push({ text: String(event.error).slice(0, 110), tone: "deny" });
        row.settled = true;
        row.failed = true;
      }
    }
  }

  const diffs = new Map(); // file → { file, add, del, lines, fullDiff, code, isNew }
  for (const row of rows) {
    if (row.tool !== "file_editor" || row.failed) continue;
    const { args } = row;
    const file = basename(args.path).split("/").pop(); // display name, merges path variants
    if (!file || file === "undefined") continue;
    const entry = diffs.get(file) ?? {
      file,
      add: 0,
      del: 0,
      lines: [],
      fullDiff: [],
      code: "",
      isNew: false,
    };
    if (args.command === "create" && args.file_text) {
      entry.isNew = true;
      entry.code = String(args.file_text);
      const lines = entry.code.split("\n");
      entry.add = lines.length;
      entry.del = 0;
      entry.fullDiff = lines.map((text) => ({ text, tone: "add" }));
      entry.lines = entry.fullDiff.slice(-6);
    } else if (args.old_str || args.new_str) {
      const oldLines = String(args.old_str ?? "").split("\n").filter((l) => l !== "");
      const newLines = String(args.new_str ?? "").split("\n").filter((l) => l !== "");
      entry.del += args.old_str ? oldLines.length : 0;
      entry.add += args.new_str ? newLines.length : 0;
      const stepDiff = [
        ...oldLines.map((text) => ({ text, tone: "del" })),
        ...newLines.map((text) => ({ text, tone: "add" })),
      ];
      entry.fullDiff = [...entry.fullDiff, ...stepDiff];
      entry.lines = entry.fullDiff.slice(-6);
      if (args.file_text || args.content) {
        entry.code = String(args.file_text || args.content);
      }
    } else if (args.file_text || args.content) {
      entry.code = String(args.file_text || args.content);
      const lines = entry.code.split("\n");
      entry.add = lines.length;
      entry.fullDiff = lines.map((text) => ({ text, tone: "add" }));
      entry.lines = entry.fullDiff.slice(-6);
    }
    diffs.set(file, entry);
  }

  // The trace always leads with the agent's plan as a Thinking row —
  // settled once the first real tool call lands. No public plan message?
  // The first call's summary (an action title, not CoT) stands in.
  const plan = events
    .filter((e) => e.kind === "plan")
    .map((e) => e.text)
    .join("\n")
    .trim();
  const firstCall = events.find((e) => e.kind === "tool_call");
  const firstDesc = firstCall ? describe(firstCall.tool, parseArgs(firstCall.args)) : null;
  const planFallback = !plan && firstDesc ? `${firstDesc.label} · ${firstDesc.chip}`.slice(0, 90) : null;
  // Live thought (display-only) is the richest plan content while it lasts.
  const thoughtLines = thought ? thought.split("\n").filter((l) => l.trim()) : [];
  const planText = plan || planFallback || thoughtLines.at(-1) || null;
  const seenToolCall = Boolean(firstCall);
  rows.unshift({
    id: -1,
    tool: "_thinking",
    icon: "think",
    label: "Thinking",
    chip: planText ? (planText.length > 60 ? planText.slice(0, 60).trimEnd() + "…" : planText) : (running ? "Planning the run…" : "Thought process"),
    mono: false,
    detail: thoughtLines.length
      ? thoughtLines.map((text) => ({ text: text.slice(0, 160) }))
      : plan
        ? plan.split("\n").map((text) => ({ text: text.slice(0, 160) }))
        : planFallback
          ? [{ text: `First move: ${planFallback}` }]
          : [{ text: "Analyzing instructions and preparing tools…" }],
    settled: seenToolCall,
    failed: false,
  });

  return { rows, diffs: [...diffs.values()] };
}

export function ToolChips({ events = [], running = false, thought, onOpenDiff, className }) {
  const [open, setOpen] = React.useState(true);
  const [openRows, setOpenRows] = React.useState(() => new Set());

  const { rows } = React.useMemo(() => buildTrace(events, thought, running), [events, thought, running]);
  const activeId = running ? rows.filter((r) => !r.settled).at(-1)?.id : null;

  const toggleRow = (id) =>
    setOpenRows((current) => {
      const next = new Set(current);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <div className={cn("w-full pb-1", className)}>
      {/* run header */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="-mx-1.5 flex w-fit cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 text-[12.5px] text-foreground/80 outline-none transition-colors duration-100 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transition-transform duration-200"
          style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)" }}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
        {running ? (
          <span
            className="size-3 animate-spin rounded-full border-[1.5px] border-ink/20 border-t-foreground/70 [animation-duration:700ms]"
            role="status"
            aria-label="Running"
          />
        ) : null}
        <span className="tabular-nums">
          {rows.filter((r) => r.tool !== "_thinking").length} tool {rows.filter((r) => r.tool !== "_thinking").length === 1 ? "call" : "calls"}
          {running ? "…" : ""}
        </span>
      </button>

      <div
        className="grid transition-[grid-template-rows,opacity] duration-300"
        style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}
      >
        <div className="-mx-1 overflow-hidden px-1.5 pb-1">
          <div className="mt-1.5 flex flex-col gap-1">
            {rows.map((row) => {
              const rowOpen = openRows.has(row.id);
              const active = row.id === activeId;
              return (
                <div key={row.id} className="oa-fade-up">
                  <button
                    type="button"
                    aria-expanded={rowOpen}
                    onClick={() => toggleRow(row.id)}
                    className="group/row -mx-[3px] flex h-7 w-[calc(100%+6px)] min-w-0 cursor-pointer items-center gap-2 rounded-lg px-[3px] text-left outline-none transition-colors duration-100 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span className="relative flex size-4 shrink-0 items-center justify-center text-muted-foreground">
                      {active ? (
                        <span className="size-3 animate-spin rounded-full border-[1.5px] border-ink/20 border-t-foreground/70 [animation-duration:700ms]" />
                      ) : (
                        <>
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            className={cn(
                              "transition-opacity duration-100 group-hover/row:opacity-0",
                              rowOpen && "opacity-0"
                            )}
                          >
                            {Icons[row.icon]}
                          </svg>
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className={cn(
                              "absolute transition-[opacity,transform] duration-150 group-hover/row:opacity-100",
                              rowOpen ? "opacity-100" : "opacity-0"
                            )}
                            style={{ transform: rowOpen ? "rotate(0deg)" : "rotate(-90deg)" }}
                          >
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </>
                      )}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-[12.5px] font-medium text-foreground",
                        row.failed && "text-destructive-foreground/80 line-through decoration-destructive-foreground/40"
                      )}
                    >
                      {row.label}
                    </span>
                    <span
                      className={cn(
                        "inline-flex h-5.5 min-w-0 flex-1 items-center truncate rounded-md bg-black/[0.045] px-1.5 text-[11.5px] text-foreground/75 transition-colors duration-100 group-hover/row:bg-black/[0.07]",
                        row.mono && "font-mono"
                      )}
                    >
                      {row.chip}
                    </span>
                  </button>

                  {/* expanded detail */}
                  <div
                    className="grid transition-[grid-template-rows,opacity] duration-300"
                    style={{
                      gridTemplateRows: rowOpen ? "1fr" : "0fr",
                      opacity: rowOpen ? 1 : 0,
                      transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
                    }}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="mt-0.5 mb-1 ml-2 flex flex-col gap-0.5 border-l border-border py-0.5 pl-3.5">
                        {row.detail.map((line, i) => (
                          <span
                            key={i}
                            className={cn(
                              "truncate font-mono text-[11px] leading-[1.6]",
                              line.tone === "add" && "text-success-foreground",
                              line.tone === "deny" && "text-destructive-foreground",
                              line.tone === "policy" && "text-emerald-700/70",
                              line.tone === "obs" && "text-muted-foreground"
                            )}
                          >
                            {line.text}
                          </span>
                        ))}
                        {row.detail.length === 0 ? (
                          <span className="text-[11px] text-muted-foreground/60">waiting for the tool…</span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* file-diff chips */}
          {!running ? <DiffChips events={events} onOpenDiff={onOpenDiff} /> : null}
        </div>
      </div>
    </div>
  );
}

// Real file diffs from file_editor arguments, with a hover portal preview.
export function DiffChips({ events = [], onOpenDiff, className }) {
  const [preview, setPreview] = React.useState(null); // { diff, x, top?, bottom? }
  const diffs = React.useMemo(() => buildTrace(events).diffs, [events]);

  const openPreview = (diff) => (event) => {
    const rect = event.currentTarget.closest("[data-diffchip]").getBoundingClientRect();
    const height = 38 + diff.lines.length * 19;
    const fitsBelow = rect.bottom + 6 + height <= window.innerHeight - 12;
    setPreview({
      diff,
      x: Math.max(12, Math.min(rect.left, window.innerWidth - 300)),
      ...(fitsBelow ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }),
    });
  };

  if (diffs.length === 0) return null;

  return (
    <div className={cn("mt-2.5 flex max-w-full flex-wrap gap-1.5 border-t border-border/70 pt-2.5", className)}>
      {diffs.map((diff, i) => (
        <span
          key={diff.file}
          data-diffchip
          className="relative"
          onMouseEnter={openPreview(diff)}
          onMouseLeave={() => setPreview((current) => (current?.diff.file === diff.file ? null : current))}
        >
          <button
            type="button"
            aria-expanded={preview?.diff.file === diff.file}
            aria-label={`Show diff for ${diff.file}`}
            onFocus={openPreview(diff)}
            onBlur={() => setPreview(null)}
            onClick={() => {
              const fullDiffList = diff.fullDiff && diff.fullDiff.length > 0 ? diff.fullDiff : diff.lines;
              const fullCodeText =
                diff.code ||
                (diff.fullDiff && diff.fullDiff.length > 0
                  ? diff.fullDiff
                      .filter((l) => l.tone !== "del")
                      .map((l) => l.text)
                      .join("\n")
                  : "");
              onOpenDiff?.({
                file: diff.file,
                diff: fullDiffList,
                code: fullCodeText,
                variant: diff.isNew ? "Code" : "Diff",
              });
            }}
            className="oa-fade-up inline-flex h-7 max-w-full cursor-pointer items-center gap-2 rounded-lg border border-border/70 bg-white px-2 font-mono text-[11.5px] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none transition-colors duration-100 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <span className="min-w-0 truncate">{diff.file}</span>
            <span className="shrink-0 tabular-nums text-success-foreground">+{diff.add}</span>
            {diff.del > 0 ? <span className="shrink-0 tabular-nums text-destructive-foreground">−{diff.del}</span> : null}
          </button>
        </span>
      ))}

      {preview && typeof document !== "undefined"
        ? createPortal(
            <div
              className="oa-fade-up fixed z-50 w-72 overflow-hidden rounded-[10px] border border-border bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08),0_12px_32px_rgba(0,0,0,0.12)]"
              style={{
                left: preview.x,
                top: preview.top,
                bottom: preview.bottom,
                transformOrigin: preview.top === undefined ? "bottom left" : "top left",
              }}
            >
              <div className="flex items-center justify-between border-b border-border px-2.5 py-1.5 font-mono text-[11px]">
                <span className="min-w-0 truncate text-muted-foreground">{preview.diff.file}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="text-success-foreground">+{preview.diff.add}</span>
                  {preview.diff.del > 0 ? <span className="text-destructive-foreground"> −{preview.diff.del}</span> : null}
                </span>
              </div>
              <div className="py-1 font-mono text-[11px] leading-[1.8]">
                {preview.diff.lines.map((line, index) => (
                  <div
                    key={index}
                    className={cn(
                      "flex gap-2 px-2.5 whitespace-pre",
                      line.tone === "add"
                        ? "bg-emerald-50 text-emerald-700"
                        : line.tone === "del"
                          ? "bg-red-50 text-red-700"
                          : "text-muted-foreground"
                    )}
                  >
                    <span className="w-3 shrink-0 select-none">{line.tone === "add" ? "+" : line.tone === "del" ? "−" : " "}</span>
                    <span className="min-w-0 truncate">{line.text}</span>
                  </div>
                ))}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
