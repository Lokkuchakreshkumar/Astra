"use client";

import * as React from "react";
import { Check, ChevronDown, Copy, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { cn } from "@/lib/cn";

/* ─────────────────────────────────────────────────────────
 * MESSAGE ACTIONS — become usable once the answer settles
 *   copy / regenerate / feedback, then the sources button
 *   with its expandable panel (hidden until a search tool
 *   produces real sources).
 * ───────────────────────────────────────────────────────── */

const iconBtn = cn(
  "flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground",
  "outline-none transition-colors duration-100 hover:bg-accent hover:text-foreground/80",
  "focus-visible:ring-2 focus-visible:ring-ring/50"
);

export function MessageActions({
  content,
  meta,
  canRetry = false,
  feedback,
  onRetry,
  onFeedback,
  sources,
}) {
  const [copied, setCopied] = React.useState(false);
  const [sourcesOpen, setSourcesOpen] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable (non-secure context)
    }
  };

  return (
    <div className="oa-fade-up mt-1.5">
      <div className="flex items-center gap-0.5">
        <button type="button" aria-label="Copy answer" title="Copy answer" onClick={handleCopy} className={iconBtn}>
          {copied ? <Check className="size-3.5 text-success-foreground" /> : <Copy className="size-3.5" />}
        </button>
        {canRetry ? (
          <button type="button" aria-label="Regenerate" title="Regenerate" onClick={onRetry} className={iconBtn}>
            <RotateCcw className="size-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          aria-label="Good answer"
          title="Good answer"
          aria-pressed={feedback === "up"}
          onClick={() => onFeedback("up")}
          className={cn(iconBtn, feedback === "up" && "bg-accent text-foreground")}
        >
          <ThumbsUp className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Bad answer"
          title="Bad answer"
          aria-pressed={feedback === "down"}
          onClick={() => onFeedback("down")}
          className={cn(iconBtn, feedback === "down" && "bg-accent text-foreground")}
        >
          <ThumbsDown className="size-3.5" />
        </button>

        {sources?.length ? (
          <button
            type="button"
            aria-expanded={sourcesOpen}
            onClick={() => setSourcesOpen((current) => !current)}
            className="ml-1.5 flex cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-left outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <span className="flex -space-x-1">
              {sources.slice(0, 4).map((source) => (
                <span
                  key={source.domain}
                  className="flex size-3.5 items-center justify-center rounded-full bg-secondary font-mono text-[7px] text-muted-foreground shadow-[0_0_0_1.5px_#fff]"
                  aria-hidden="true"
                >
                  {source.domain[0].toUpperCase()}
                </span>
              ))}
            </span>
            <span className="text-[12px] text-foreground/80">
              {sources.length} {sources.length === 1 ? "source" : "sources"}
            </span>
            <ChevronDown
              className={cn("size-3 text-muted-foreground transition-transform duration-150", sourcesOpen && "rotate-180")}
            />
          </button>
        ) : null}

        {meta ? <span className="ml-auto font-mono text-[10px] text-muted-foreground/70">{meta}</span> : null}
      </div>

      {sources?.length ? (
        <div
          className="grid transition-[grid-template-rows,opacity] duration-300"
          style={{
            gridTemplateRows: sourcesOpen ? "1fr" : "0fr",
            opacity: sourcesOpen ? 1 : 0,
            transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
          }}
        >
          <div className="overflow-hidden">
            <div className="mt-1.5 flex flex-col rounded-[10px] border border-border/60 bg-black/[0.025] p-1">
              {sources.map((source) => (
                <a
                  key={source.domain}
                  href={source.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[12px] text-foreground/80 transition-colors duration-150 hover:bg-accent hover:text-foreground"
                >
                  <span
                    className="flex size-4 items-center justify-center rounded bg-secondary font-mono text-[8px] text-muted-foreground"
                    aria-hidden="true"
                  >
                    {source.domain[0].toUpperCase()}
                  </span>
                  <span className="underline decoration-ink/20 underline-offset-2">{source.name}</span>
                  <span className="ml-auto font-mono text-[10.5px] text-muted-foreground">{source.domain}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
