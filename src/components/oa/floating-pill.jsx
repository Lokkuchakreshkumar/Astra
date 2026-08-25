"use client";

import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { cn } from "@/lib/cn";
import { BANNER } from "@/lib/springs";

/**
 * OA Floating Pill: Fixed top-16 centered condition notification.
 */

export function FloatingPill({
  show,
  tone = "neutral",
  urgent = false,
  href,
  onClick,
  children,
  className,
}) {
  const pill = cn(
    "pointer-events-auto flex items-center gap-2 rounded-full bg-card py-1.5 pl-3 pr-4 text-xs font-medium",
    "shadow-[0_1px_2px_rgba(0,0,0,0.08),0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-border outline-none",
    "transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
  );

  const dot = (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 rounded-full",
        tone === "bad" && "bg-destructive",
        tone === "good" && "bg-success-foreground",
        tone === "neutral" && "bg-primary",
        urgent && "animate-pulse"
      )}
    />
  );

  const body = (
    <>
      {dot}
      <span>{children}</span>
    </>
  );

  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "pointer-events-none fixed inset-x-0 top-18 z-50 flex justify-center px-4",
            className
          )}
          exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
          initial={{ opacity: 0, y: -8 }}
          transition={BANNER}
        >
          {href ? (
            <a className={pill} href={href}>
              {body}
            </a>
          ) : (
            <button className={cn(pill, "cursor-pointer")} onClick={onClick} type="button">
              {body}
            </button>
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
