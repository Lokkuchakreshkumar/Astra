"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * OA Badge / Pill tag
 * Compact status indicators with ink-derived semantic tints.
 */

const VARIANTS = {
  neutral: "bg-muted text-muted-foreground border-transparent",
  primary: "bg-primary/10 text-primary border-primary/20",
  success: "bg-success/10 text-success-foreground border-success/20",
  warning: "bg-warning/10 text-warning-foreground border-warning/20",
  destructive: "bg-destructive/10 text-destructive-foreground border-destructive/20",
  info: "bg-info/10 text-info-foreground border-info/20",
  outline: "bg-transparent text-foreground border-border",
};

const SIZES = {
  xs: "h-5 px-1.5 text-[10px] gap-1",
  sm: "h-6 px-2 text-xs gap-1.5",
  md: "h-7 px-2.5 text-xs gap-1.5",
};

const DOT_COLORS = {
  neutral: "bg-muted-foreground",
  primary: "bg-primary",
  success: "bg-success-foreground",
  warning: "bg-warning-foreground",
  destructive: "bg-destructive",
  info: "bg-info",
  outline: "bg-foreground",
};

export function Badge({
  children,
  variant = "neutral",
  size = "sm",
  dot = false,
  className,
  ...props
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center font-medium rounded-full border select-none transition-colors",
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {dot ? (
        <span
          className={cn("size-1.5 rounded-full shrink-0", DOT_COLORS[variant])}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
