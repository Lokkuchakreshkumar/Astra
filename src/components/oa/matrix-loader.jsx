"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * Transitions.dev — Matrix Dot Loader
 * 4x4 animated pixel grid with staggered pulse delays.
 */

const TWINKLE_ORDER = [7, 2, 11, 5, 14, 9, 0, 12, 3, 15, 6, 10, 13, 1, 8, 4];
const ORBIT_RING = [1, 2, 7, 11, 14, 13, 8, 4];
const INNER_PULSE = [5, 6, 9, 10];
const CORNERS = [0, 3, 12, 15];

function computeDelay(index, variant, cycle) {
  const row = Math.floor(index / 4);
  const col = index % 4;

  if (variant === "scan") {
    return Math.round((col * cycle) / 10);
  }

  if (variant === "twinkle") {
    const orderIndex = TWINKLE_ORDER.indexOf(index);
    return Math.round(((orderIndex !== -1 ? orderIndex : index) * cycle) / 16);
  }

  if (variant === "orbit") {
    const ringIndex = ORBIT_RING.indexOf(index);
    if (ringIndex !== -1) {
      return Math.round((ringIndex * cycle) / 8);
    }
    return Math.round(cycle / 2); // center dots
  }

  if (variant === "pulse") {
    return INNER_PULSE.includes(index) ? 0 : Math.round(cycle * 0.16);
  }

  return 0;
}

export function MatrixLoader({
  variant = "scan",
  rounded = false,
  cycle = 1200,
  size = "md",
  className,
  "aria-label": ariaLabel = "Thinking…",
  ...props
}) {
  const dots = React.useMemo(() => {
    return Array.from({ length: 16 }, (_, i) => {
      const isGap = rounded && CORNERS.includes(i);
      const delay = computeDelay(i, variant, cycle);
      return { id: i, isGap, delay };
    });
  }, [variant, rounded, cycle]);

  const sizeClasses = {
    sm: "gap-[1.5px] [&>i]:size-[1.5px]",
    md: "gap-[2.5px] [&>i]:size-[2.5px]",
    lg: "gap-[3.5px] [&>i]:size-[3.5px]",
  };

  return (
    <div
      role="status"
      aria-label={ariaLabel}
      className={cn(
        "t-matrix inline-grid grid-cols-4 grid-rows-4 select-none",
        sizeClasses[size] || sizeClasses.md,
        className
      )}
      style={{
        "--matrix-cycle": `${cycle}ms`,
      }}
      {...props}
    >
      {dots.map(({ id, isGap, delay }) => (
        <i
          key={id}
          className={cn(
            "block rounded-[0.5px] transition-colors",
            isGap && "is-gap"
          )}
          style={{
            "--d": delay,
          }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
