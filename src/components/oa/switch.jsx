"use client";

import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { POP } from "@/lib/springs";

/**
 * OA Switch
 * Accessible toggle control with spring-animated thumb.
 */

export function Switch({
  checked,
  defaultChecked = false,
  onChange,
  disabled = false,
  size = "md",
  className,
  "aria-label": ariaLabel,
  ...props
}) {
  const isControlled = checked !== undefined;
  const [internalChecked, setInternalChecked] = React.useState(defaultChecked);
  const isChecked = isControlled ? checked : internalChecked;

  const handleToggle = () => {
    if (disabled) return;
    if (!isControlled) {
      setInternalChecked(!isChecked);
    }
    onChange?.(!isChecked);
  };

  const isSmall = size === "sm";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isChecked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={handleToggle}
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 outline-none",
        "focus-visible:ring-[3px] focus-visible:ring-ring/50",
        "disabled:cursor-not-allowed disabled:opacity-50",
        isChecked ? "bg-primary" : "bg-muted-foreground/25",
        isSmall ? "h-5 w-9" : "h-6 w-11",
        className
      )}
      {...props}
    >
      <motion.span
        layout
        transition={POP}
        className={cn(
          "pointer-events-none inline-block rounded-full bg-white shadow-sm ring-0",
          isSmall ? "size-4" : "size-5",
          isChecked ? (isSmall ? "translate-x-4" : "translate-x-5") : "translate-x-0"
        )}
      />
    </button>
  );
}
