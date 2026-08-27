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
  const [inView, setInView] = React.useState(false);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;

    // Fallback if IntersectionObserver isn't supported or on SSR
    if (!window.IntersectionObserver) {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "100px 0px 50px 0px", threshold: 0.01 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn("reveal", inView && "is-inview", className)}
      style={delay ? { ["--reveal-delay"]: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
