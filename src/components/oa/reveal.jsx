"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * OA Scroll Reveal: Pure CSS transition (opacity + 14px travel over 0.7s ease-out)
 * Stagger siblings in 80ms beats.
 */

export function Reveal({
  children,
  className,
  delay = 0,
}) {
  const ref = React.useRef(null);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          node.classList.add("is-inview");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn("reveal", className)}
      style={delay ? { ["--reveal-delay"]: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
