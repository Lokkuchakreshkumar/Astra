"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * OA Notice Strip: How to explain a standing state above the content.
 * Deliberately not an alarm and non-dismissable: describes condition.
 */

export function NoticeStrip({
  claim,
  children,
  action,
  icon,
  className,
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-2 rounded-2xl border border-border bg-card px-4 py-3",
        "sm:flex-row sm:items-center sm:justify-between shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
        className
      )}
    >
      <div className="flex items-start sm:items-center gap-2.5">
        {icon ? <span className="mt-0.5 sm:mt-0 shrink-0 text-muted-foreground [&_svg]:size-4">{icon}</span> : null}
        <p className="text-xs sm:text-sm leading-5 text-muted-foreground">
          <span className="font-medium text-foreground">{claim}</span> {children}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
