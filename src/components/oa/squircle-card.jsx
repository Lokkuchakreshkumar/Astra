"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

const CARD_CLIP_PATH =
  "shape(from var(--card-clip-radius) 0px, line to calc(100% - var(--card-clip-radius)) 0px, curve to 100% var(--card-clip-radius) with calc(100% - var(--card-clip-handle)) 0px / 100% var(--card-clip-handle), line to 100% calc(100% - var(--card-clip-radius)), curve to calc(100% - var(--card-clip-radius)) 100% with 100% calc(100% - var(--card-clip-handle)) / calc(100% - var(--card-clip-handle)) 100%, line to var(--card-clip-radius) 100%, curve to 0px calc(100% - var(--card-clip-radius)) with var(--card-clip-handle) 100% / 0px calc(100% - var(--card-clip-handle)), line to 0px var(--card-clip-radius), curve to var(--card-clip-radius) 0px with 0px var(--card-clip-handle) / var(--card-clip-handle) 0px, close)";

export function SquircleSurface({
  className,
  style,
  children,
  ...props
}) {
  return (
    <div
      data-slot="squircle-surface"
      className={cn(
        "relative flex min-w-0 flex-col rounded-[26px] bg-card text-card-foreground",
        "[--card-clip-handle:2.25px] [--card-clip-radius:14px] [clip-path:var(--card-clip-path)] [corner-shape:squircle]",
        "sm:rounded-[44px] sm:[--card-clip-handle:3px] sm:[--card-clip-radius:20px]",
        className
      )}
      style={{ "--card-clip-path": CARD_CLIP_PATH, ...style }}
      {...props}
    >
      {children}
    </div>
  );
}

export function SquircleCard({
  title,
  icon,
  badge,
  children,
  seeAllHref,
  onSeeAll,
  className,
  contentClassName,
}) {
  const seeAll =
    "group/seeall flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 hover:bg-accent/60 hover:text-foreground";
  const arrow = (
    <span
      aria-hidden="true"
      className="transition-transform duration-200 group-hover/seeall:translate-x-0.5"
    >
      ›
    </span>
  );

  return (
    <SquircleSurface
      className={cn(
        "border border-border bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 pb-2 pl-3.5 pr-2 pt-1.5">
        <h2 className="ml-1 flex min-w-0 items-center gap-2 text-sm font-medium text-foreground/90 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-primary">
          {icon}
          <span className="truncate">{title}</span>
          {badge ? (
            <span className="ml-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {badge}
            </span>
          ) : null}
        </h2>
        {onSeeAll ? (
          <button type="button" onClick={onSeeAll} className={cn(seeAll, "cursor-pointer")}>
            See all {arrow}
          </button>
        ) : seeAllHref ? (
          <a href={seeAllHref} className={seeAll}>
            See all {arrow}
          </a>
        ) : null}
      </div>
      <SquircleSurface
        className={cn(
          "overflow-hidden rounded-[20px] border border-border/80 bg-[#f6f6f6] py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] [--card-clip-radius:12px] sm:rounded-[36px] sm:[--card-clip-radius:16px]",
          contentClassName
        )}
      >
        {children}
      </SquircleSurface>
    </SquircleSurface>
  );
}

export function SquircleCardRow({
  label,
  value,
  subtext,
  icon,
  className,
  onClick,
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex h-8.5 w-full items-center justify-between gap-3 px-3.5 text-xs sm:text-sm transition-colors hover:bg-black/[0.03] text-left",
        onClick && "cursor-pointer",
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {icon ? <span className="shrink-0 text-muted-foreground [&_svg]:size-3.5">{icon}</span> : null}
        <span className="min-w-0 truncate font-normal text-foreground">{label}</span>
        {subtext ? (
          <span className="shrink-0 rounded bg-black/[0.04] px-1.5 py-0.5 text-[10px] text-muted-foreground font-normal">
            {subtext}
          </span>
        ) : null}
      </div>
      {value !== undefined ? (
        <span className="shrink-0 tabular-nums text-xs font-medium text-muted-foreground ml-2">
          {value}
        </span>
      ) : null}
    </Comp>
  );
}
