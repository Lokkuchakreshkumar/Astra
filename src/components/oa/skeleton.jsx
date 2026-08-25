"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * OA Skeletons:
 * 1. Chrome never waits
 * 2. Pixel-matched slots
 * 3. Data arrives by focus (.oa-arrive)
 */

export function SkeletonBar({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block rounded bg-muted-foreground/15 oa-skeleton-shimmer", className)}
    />
  );
}

export function SkeletonLine({
  slot = "h-6",
  bar = "h-3 w-2/3",
}) {
  return (
    <span className={cn("flex items-center", slot)}>
      <SkeletonBar className={cn("max-w-full", bar)} />
    </span>
  );
}

export function Arrive({
  children,
  className,
}) {
  return <div className={cn("oa-arrive", className)}>{children}</div>;
}
