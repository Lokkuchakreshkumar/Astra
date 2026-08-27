"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { EASE_OUT, SPRING_PANEL } from "@/lib/ease";
import { cn } from "@/lib/cn";

export function AgentDisclosure({
  open,
  children,
  id,
  className,
}) {
  const reduce = useReducedMotion() ?? false;
  const generatedId = React.useId();
  const contentId = id ?? generatedId;

  return (
    <motion.div
      id={contentId}
      role="region"
      aria-hidden={!open}
      initial={false}
      animate={
        open
          ? { height: "auto", opacity: 1 }
          : { height: 0, opacity: 0 }
      }
      transition={
        reduce
          ? { duration: 0 }
          : {
              height: SPRING_PANEL,
              opacity: { duration: 0.2, ease: EASE_OUT },
            }
      }
      className={cn("overflow-hidden", className)}
    >
      {children}
    </motion.div>
  );
}
