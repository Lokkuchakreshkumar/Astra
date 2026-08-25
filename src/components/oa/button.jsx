"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * OA Button: A pill that physically presses.
 * - active:translate-y-px active:scale-[0.98]
 * - Loading keeps the label and adds a spinner
 * - Primary variant has deep indigo-tinted bevel and top/bottom inset highlights
 */

const BASE =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap font-medium outline-none transition-all " +
  "focus-visible:ring-[3px] focus-visible:ring-ring/50 " +
  "disabled:pointer-events-none disabled:opacity-50 " +
  "active:translate-y-px active:scale-[0.98]";

const VARIANTS = {
  primary:
    "border border-[color-mix(in_srgb,var(--primary)_80%,#3a3480)] " +
    "bg-[color-mix(in_srgb,var(--primary)_90%,#3a3480)] text-primary-foreground " +
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(58,52,128,0.30)] " +
    "hover:bg-primary hover:border-[color-mix(in_srgb,var(--primary)_70%,#3a3480)]",
  secondary:
    "border border-transparent bg-secondary text-secondary-foreground " +
    "hover:bg-[color-mix(in_srgb,var(--secondary)_92%,var(--ink))]",
  outline:
    "border border-border bg-card text-foreground " +
    "hover:bg-accent hover:text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]",
  ghost: "text-muted-foreground hover:text-foreground hover:bg-accent",
  destructive: "bg-destructive text-white hover:bg-destructive/90",
};

const SIZES = {
  lg: "h-11 rounded-full px-5 text-sm",
  md: "h-9 rounded-full px-3.5 py-1.5 text-sm",
  sm: "h-8 rounded-full gap-1.5 px-3 text-xs",
  xs: "h-7 rounded-full px-2.5 text-xs",
};

export function Spinner({ className }) {
  return (
    <span
      aria-label="Loading"
      role="status"
      className={cn(
        "inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent",
        className
      )}
    />
  );
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  children,
  type = "button",
  ...props
}) {
  return (
    <button
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      disabled={loading || disabled}
      aria-disabled={loading || undefined}
      type={type}
      {...props}
    >
      {loading ? <Spinner className="pointer-events-none" /> : null}
      {children}
    </button>
  );
}
