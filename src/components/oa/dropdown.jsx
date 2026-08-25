"use client";

import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { cn } from "@/lib/cn";
import { PANEL } from "@/lib/springs";

export function Dropdown({
  trigger,
  children,
  align = "end",
  className,
  panelClassName,
}) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef(null);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative inline-flex", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-full"
      >
        {trigger(open)}
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: -4,
              scale: 0.98,
              transition: { duration: 0.1 },
            }}
            transition={PANEL}
            className={cn(
              "absolute top-full z-40 mt-2 min-w-48 origin-top rounded-2xl border border-border bg-popover p-1",
              "shadow-[0_1px_2px_rgba(0,0,0,0.08),0_8px_24px_rgba(0,0,0,0.08)]",
              align === "end" ? "right-0" : "left-0",
              panelClassName
            )}
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function DropdownItem({
  children,
  onSelect,
  selected = false,
  destructive = false,
  className,
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={cn(
        "flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 text-xs sm:text-sm outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring/50",
        destructive
          ? "text-destructive-foreground hover:bg-destructive/10"
          : "hover:bg-accent text-foreground",
        selected && "bg-accent font-medium",
        className
      )}
    >
      {children}
    </button>
  );
}

export function DropdownSeparator() {
  return <div className="mx-2 my-1 h-px bg-border" aria-hidden="true" />;
}
