"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BookOpenText, ChevronDown, ExternalLink } from "lucide-react";
import { AgentDisclosure } from "@/components/agents/agent-disclosure";
import { EASE_OUT, SPRING_LAYOUT, SPRING_SWAP } from "@/lib/ease";
import { cn } from "@/lib/cn";

export function CitationStack({ citations = [], max = 4, className }) {
  const visible = citations.slice(0, max);
  const remaining = citations.length - visible.length;

  return (
    <span className={cn("inline-flex items-center -space-x-1", className)}>
      {visible.map((citation, index) => (
        <span
          key={citation.id || citation.url || citation.domain || index}
          className="relative inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-secondary font-mono text-[8px] font-medium text-muted-foreground ring-1 ring-background"
        >
          {(citation.domain || citation.title || citation.name || "?")[0].toUpperCase()}
        </span>
      ))}
      {remaining > 0 ? (
        <span className="relative inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[8px] font-medium text-muted-foreground ring-1 ring-background">
          +{remaining}
        </span>
      ) : null}
    </span>
  );
}

export function CitationRow({ citation, index, idPrefix }) {
  const title = citation.title || citation.name || citation.url || citation.domain;
  const href = citation.url || citation.href;

  const content = (
    <>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="truncate text-[13px] font-medium text-foreground/90 transition-colors group-hover/citation:text-foreground">
          {title}
        </span>
        {citation.domain ? (
          <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground/70">
            {citation.domain}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="grid size-4.5 place-items-center rounded bg-black/[0.04] text-[10px] font-semibold tabular-nums text-muted-foreground">
          {index}
        </span>
        {href ? (
          <ExternalLink className="size-3 text-muted-foreground/40 transition-colors group-hover/citation:text-muted-foreground" />
        ) : null}
      </span>
    </>
  );

  const className =
    "group/citation flex items-center gap-2 rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-black/[0.04] focus-visible:ring-2 focus-visible:ring-ring";

  return href ? (
    <a
      id={idPrefix ? `${idPrefix}-${citation.id || index}` : undefined}
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className={className}
    >
      {content}
    </a>
  ) : (
    <div
      id={idPrefix ? `${idPrefix}-${citation.id || index}` : undefined}
      className={className}
    >
      {content}
    </div>
  );
}

export function CitationList({ citations = [], idPrefix, className }) {
  const reduce = useReducedMotion() ?? false;
  const baseId = React.useId();
  const resolvedPrefix = idPrefix ?? `citation-list-${baseId.replace(/:/g, "")}`;

  return (
    <div className={cn("grid gap-0.5", className)}>
      <AnimatePresence mode="popLayout">
        {citations.map((citation, index) => (
          <motion.div
            layout="position"
            key={citation.id || citation.url || citation.domain || index}
            initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -3 }}
            transition={
              reduce
                ? { duration: 0 }
                : {
                    opacity: { duration: 0.18, ease: EASE_OUT },
                    y: SPRING_LAYOUT,
                    layout: SPRING_LAYOUT,
                  }
            }
          >
            <CitationRow
              citation={citation}
              index={index + 1}
              idPrefix={resolvedPrefix}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function Citations({
  citations = [],
  title = "Sources",
  open,
  defaultOpen = false,
  onOpenChange,
  idPrefix,
  className,
}) {
  const reduce = useReducedMotion() ?? false;
  const baseId = React.useId();
  const contentId = `${baseId}-content`;
  const resolvedPrefix = idPrefix ?? `citation-${baseId.replace(/:/g, "")}`;
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const currentOpen = open ?? internalOpen;

  const setOpen = React.useCallback(
    (next) => {
      if (open === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange, open]
  );

  return (
    <div className={cn("w-full text-sm", className)}>
      <button
        type="button"
        aria-expanded={currentOpen}
        aria-controls={contentId}
        onClick={() => setOpen(!currentOpen)}
        className="group -ml-1 flex min-h-7 items-center gap-2 rounded-lg px-1.5 text-left text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BookOpenText className="size-3.5" />
        <span className="text-xs font-medium">{title}</span>
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
          {citations.length}
        </span>
        <motion.span
          aria-hidden="true"
          animate={{ rotate: currentOpen ? 180 : 0 }}
          transition={reduce ? { duration: 0 } : SPRING_SWAP}
          className="text-muted-foreground/60"
        >
          <ChevronDown className="size-3" />
        </motion.span>
      </button>

      <AgentDisclosure id={contentId} open={currentOpen}>
        <CitationList
          citations={citations}
          idPrefix={resolvedPrefix}
          className="mt-1"
        />
      </AgentDisclosure>
    </div>
  );
}
