"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * OA Toast: Success pulse (0.32s) or error shake (0.28s) with odd/even alternating parity.
 */

export function Toast({
  kind = "success",
  children,
  className,
  beat = 0,
}) {
  const parity = beat % 2 === 0 ? "odd" : "even";

  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-3 pr-4 text-xs font-medium",
        "shadow-[0_1px_2px_rgba(0,0,0,0.08),0_8px_24px_rgba(0,0,0,0.08)]",
        className
      )}
      style={{
        animation:
          kind === "success"
            ? `oa-toast-success-${parity} 0.32s cubic-bezier(0.5, 1, 0.89, 1)`
            : `oa-toast-error-${parity} 0.28s cubic-bezier(0.5, 1, 0.89, 1)`,
      }}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          kind === "success" ? "bg-success-foreground" : "bg-destructive"
        )}
      />
      <span className="text-foreground">{children}</span>
    </div>
  );
}
