"use client";

import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { cn } from "@/lib/cn";
import { LAYOUT } from "@/lib/springs";

const LABEL_EXIT_PX = 130;

const labelVariants = {
  enter: (dir) => ({ x: `${dir * 110}%` }),
  center: { x: "0%" },
  exit: (dir) => ({ x: dir * -LABEL_EXIT_PX }),
};

export function TabBar({
  tabs,
  activeId,
  onChange,
  className,
  layoutId = "oa-tab-pill",
}) {
  const activeIndex = tabs.findIndex((tab) => tab.id === activeId);
  const previousIndex = React.useRef(activeIndex);
  const dir = activeIndex >= previousIndex.current ? 1 : -1;

  React.useEffect(() => {
    previousIndex.current = activeIndex;
  }, [activeIndex]);

  const active = tabs[activeIndex];

  return (
    <nav
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-border bg-card p-1",
        "shadow-[0_1px_2px_rgba(0,0,0,0.08),0_8px_24px_rgba(0,0,0,0.08)]",
        className
      )}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={selected ? "page" : undefined}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs sm:text-sm font-medium outline-none",
              "transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
              selected
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                transition={LAYOUT}
                className="absolute inset-0 rounded-full bg-secondary"
                aria-hidden="true"
              />
            ) : null}
            {tab.icon ? (
              <span className="relative z-10 [&_svg]:size-4">{tab.icon}</span>
            ) : null}
            {selected && active ? (
              <span className="relative z-10 overflow-hidden">
                <AnimatePresence custom={dir} initial={false} mode="popLayout">
                  <motion.span
                    key={active.id}
                    custom={dir}
                    variants={labelVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={LAYOUT}
                    className="block whitespace-nowrap"
                  >
                    {active.label}
                  </motion.span>
                </AnimatePresence>
              </span>
            ) : (
              <span className="relative z-10 hidden sm:inline-block whitespace-nowrap opacity-80">
                {tab.label}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
