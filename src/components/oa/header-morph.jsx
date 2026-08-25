"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

const NOISE_SVG = `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.15'/%3E%3C/svg%3E")`;

export function HeaderMorph({
  threshold = 12,
  stickyTop = "top-3.5 sm:top-5",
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
          // Base resting state: 100% transparent and seamlessly blended with the page background with top offset
          "pointer-events-auto relative mx-auto flex h-14 sm:h-16 w-full max-w-4xl items-center justify-between rounded-full border border-transparent bg-transparent px-2 sm:px-4 shadow-none overflow-hidden",
          "transition-[max-width,height,margin,padding,background-color,border-color,box-shadow,backdrop-filter] duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]",
          // Scrolled state: morphs into the compact floating frosted glass pill
          scrolled && "h-11 sm:h-12 max-w-xl sm:max-w-2xl px-3 sm:px-4 bg-[#d9d9d9]/70 border-black/[0.12] backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-1px_0_rgba(255,255,255,0.25),0_2px_8px_rgba(0,0,0,0.08),0_16px_36px_rgba(0,0,0,0.08)]"
        )}
      >
        {/* Subtle noise grain texture overlay fading in on scroll */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 rounded-full mix-blend-overlay transition-opacity duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]",
            scrolled ? "opacity-75" : "opacity-0"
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
