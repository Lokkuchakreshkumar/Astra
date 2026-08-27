"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/* ─────────────────────────────────────────────────────────
 * THINKING — expandable agent trace, four variants
 *
 *   steps      step list with spinner → muted checks
 *   reasoning  prose reasoning that expands, then settles
 *   search     web-search trace: query + sources read
 *   coding     tool trace: files read, edits, commands
 *
 * Data-driven, no fake timers: `working`, `rows` and `text` come from the
 * live stream. The trace opens while it runs, settles, and stays expandable.
 * ───────────────────────────────────────────────────────── */

const SOURCE_TONES = ["bg-primary/90", "bg-warning", "bg-success"];

const LABELS = {
  steps: { active: "Thinking" },
  reasoning: { active: "Thinking" },
  search: { active: "Searching the web", settled: "Searched the web" },
  coding: { active: "Running tools" },
};

function settledText(variant, settledLabel, durationMs, rows) {
  if (settledLabel) return settledLabel;
  if (variant === "search") return LABELS.search.settled;
  if (variant === "coding") return `Ran ${rows.length} ${rows.length === 1 ? "tool" : "tools"}`;
  if (durationMs != null) return `Thought for ${Math.max(1, Math.round(durationMs / 1000))} seconds`;
  return "Thought process";
}

function SourceDot({ tone }) {
  return (
    <span className={cn("flex size-3.5 shrink-0 items-center justify-center rounded-full text-white", tone)}>
      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3.5 12h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </svg>
    </span>
  );
}

export function Thinking({
  variant = "reasoning",
  working = false,
  activeLabel,
  settledLabel,
  durationMs,
  rows = [],
  query,
  moreCount,
  text,
  className,
}) {
  const [manualExpanded, setManualExpanded] = React.useState(null);
  const [selectedTool, setSelectedTool] = React.useState(null);
  const autoExpanded = working; // open while the trace runs, settle closed
  const expanded = manualExpanded ?? autoExpanded;

  const traceRef = React.useRef(null);
  const [lineHeight, setLineHeight] = React.useState(0);
  React.useLayoutEffect(() => {
    if (traceRef.current) setLineHeight(traceRef.current.offsetHeight);
  }, [expanded, working, rows.length, text?.length]);

  const active = activeLabel ?? LABELS[variant]?.active ?? "Thinking";
  const settled = settledText(variant, settledLabel, durationMs, rows);

  return (
    <div
      className={cn("flex w-full flex-col", className)}
      style={{
        minHeight: working || expanded ? 44 : undefined,
        transition: "min-height 400ms cubic-bezier(0.23,1,0.32,1)",
      }}
    >
      {/* header — shared across variants */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setManualExpanded((current) => !(current ?? autoExpanded))}
        className="-mx-1.5 flex w-fit cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 outline-none transition-colors duration-100 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={working ? "fill-foreground/70" : "fill-muted-foreground"}
        >
          <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
        </svg>
        <span role="status" className="contents">
          {working ? (
            <span
              className="oa-shimmer-text bg-clip-text text-[13px] font-medium whitespace-nowrap text-transparent"
              style={{
                backgroundImage:
                  "linear-gradient(90deg, var(--muted-foreground) 35%, var(--foreground) 50%, var(--muted-foreground) 65%)",
                backgroundSize: "200% 100%",
              }}
            >
              {active}
            </span>
          ) : (
            <span
              className="oa-fade-up text-[13px] font-medium whitespace-nowrap text-foreground/80"
            >
              {settled}
            </span>
          )}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--muted-foreground)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="transition-transform duration-300"
          style={{ transform: expanded ? "rotate(180deg)" : "rotate(0)" }}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {/* expandable trace */}
      <div
        className="grid transition-[grid-template-rows,opacity] duration-400"
        style={{
          gridTemplateRows: expanded ? "1fr" : "0fr",
          opacity: expanded ? 1 : 0,
          transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
        }}
      >
        <div className="overflow-hidden">
          <div className="relative mt-1 ml-[5px] pl-4">
            <span
              aria-hidden="true"
              className="absolute left-[3px] w-px bg-border"
              style={{
                top: -8,
                height: lineHeight ? lineHeight - 2 : 0,
                transition: "height 500ms cubic-bezier(0.23,1,0.32,1)",
              }}
            />
            <div ref={traceRef} className="flex max-h-80 flex-col gap-1 overflow-y-auto overscroll-contain py-1">
              {variant === "search" && query ? (
                <div className={cn("flex h-6 items-center gap-2 px-1.5", expanded && "oa-fade-up")}>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--muted-foreground)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="shrink-0"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="M21 21l-4.3-4.3" />
                  </svg>
                  <span className="text-[12.5px] text-foreground/80">{query}</span>
                </div>
              ) : null}

              {variant === "reasoning" && text ? (
                <p className="px-1.5 py-0.5 text-[12.5px] leading-relaxed whitespace-pre-wrap text-foreground/75">
                  {text}
                </p>
              ) : null}

              {rows.map((row, i) => {
                  const animation = { animationDelay: `${i * 120}ms` };
                  const content = (
                    <>
                      {variant === "search" && <SourceDot tone={SOURCE_TONES[i % 3]} />}
                      {variant === "steps" &&
                        (i < rows.length - 1 || !working ? (
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="var(--muted-foreground)"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="shrink-0"
                            aria-hidden="true"
                          >
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                        ) : (
                          <span
                            className="size-3 shrink-0 animate-spin rounded-full border-[1.5px] border-ink/20 border-t-foreground/70 [animation-duration:700ms]"
                            aria-label="In progress"
                            role="status"
                          />
                        ))}
                      {variant === "coding" &&
                        (row.state === "failed" ? (
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="var(--destructive-foreground)"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="shrink-0"
                            aria-label="Failed"
                            role="status"
                          >
                            <path d="M18 6L6 18M6 6l12 12" />
                          </svg>
                        ) : row.state === "active" && working ? (
                          <span
                            className="size-3 shrink-0 animate-spin rounded-full border-[1.5px] border-ink/20 border-t-foreground/70 [animation-duration:700ms]"
                            aria-label="In progress"
                            role="status"
                          />
                        ) : (
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="var(--muted-foreground)"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="shrink-0"
                            aria-hidden="true"
                          >
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                        ))}
                      <span
                        className={cn(
                          "min-w-0 shrink-0 text-[12.5px]",
                          variant !== "reasoning" && "truncate",
                          variant === "reasoning" && "whitespace-normal leading-relaxed text-foreground/75",
                          variant === "search" &&
                            "font-medium text-foreground underline decoration-ink/20 underline-offset-2 transition-colors group-hover:decoration-ink/50",
                          variant === "steps" && "font-medium text-foreground",
                          variant === "coding" && "font-medium text-foreground",
                          variant === "coding" &&
                            row.state === "failed" &&
                            "text-destructive-foreground/80 line-through decoration-destructive-foreground/40"
                        )}
                      >
                        {row.primary}
                      </span>
                      {row.secondary ? (
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-[11.5px] text-muted-foreground",
                            row.mono && "font-mono"
                          )}
                        >
                          {row.secondary}
                        </span>
                      ) : null}
                      {row.add !== undefined ? (
                        <span className="shrink-0 font-mono text-[11px] tabular-nums">
                          <span className="text-success-foreground">+{row.add}</span>{" "}
                          <span className="text-destructive-foreground">−{row.del}</span>
                        </span>
                      ) : null}
                    </>
                  );
                  const rowClass = cn(
                    "oa-fade-up flex min-h-7 w-full items-center gap-2 rounded-md px-1.5 py-0.5 text-left"
                  );

                  if (variant === "search") {
                    return (
                      <a
                        key={`${row.primary}-${i}`}
                        href={row.href}
                        target="_blank"
                        rel="noreferrer"
                        className={cn(rowClass, "group transition-colors duration-150 hover:bg-accent")}
                        style={animation}
                      >
                        {content}
                      </a>
                    );
                  }

                  if (variant === "coding") {
                    const selected = selectedTool === row.primary;
                    return (
                      <button
                        key={`${row.primary}-${i}`}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedTool(selected ? null : row.primary)}
                        className={cn(
                          rowClass,
                          "cursor-pointer transition-colors duration-150",
                          selected ? "bg-black/[0.04]" : "hover:bg-accent"
                        )}
                        style={animation}
                      >
                        {content}
                      </button>
                    );
                  }

                  return (
                    <div key={`${row.primary}-${i}`} className={rowClass} style={animation}>
                      {content}
                    </div>
                  );
                })}

              {variant === "search" && moreCount ? (
                <span className="oa-fade-up px-1.5 text-[12px] text-muted-foreground">
                  +{moreCount} more
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
