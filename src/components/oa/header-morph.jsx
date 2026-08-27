"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

const NOISE_SVG = `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.25 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`;

export function HeaderMorph({
  threshold = 10,
  stickyTop = "top-3 sm:top-5",
  children,
  className,
}) {
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  return (
    <header
      data-scrolled={scrolled}
      className={cn(
        "group sticky z-50 w-full transition-all duration-300 pointer-events-none px-4",
        stickyTop,
        className
      )}
    >
      <div
        className={cn(
          // Top state: perfectly merged with page background, wide layout
          "pointer-events-auto relative mx-auto flex h-14 sm:h-16 w-full max-w-4xl items-center justify-between rounded-full border border-transparent bg-transparent px-2 sm:px-4 shadow-none overflow-hidden",
          "transition-[max-width,height,background-color,border-color,box-shadow,backdrop-filter,padding] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]",
          // Scrolled state: morphs into the getopen.so compact floating frosted glass pill
          scrolled && "h-11 sm:h-12 max-w-xl sm:max-w-2xl px-3 sm:px-4 bg-[#e8e8e8]/85 border-black/[0.1] backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_2px_12px_rgba(0,0,0,0.06)]"
        )}
      >
        {/* Grain texture overlay appearing on the floating pill */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 rounded-full mix-blend-multiply transition-opacity duration-500",
            scrolled ? "opacity-60" : "opacity-0"
          )}
          style={{ backgroundImage: NOISE_SVG }}
        />

        {/* Inner Content */}
        <div className="relative z-10 flex w-full items-center justify-between">
          {children}
        </div>
      </div>
    </header>
  );
}
