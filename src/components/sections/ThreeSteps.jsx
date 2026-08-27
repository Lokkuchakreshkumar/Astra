"use client";

import * as React from "react";
import Image from "next/image";
import blueBg from "@/../public/images/blue.png";
import greenBg from "@/../public/images/green.png";
import pinkBg from "@/../public/images/pink.png";
import astraIcon from "@/../public/images/icon.png";
import { Globe, ChevronDown, ShieldCheck, Terminal, Cpu } from "lucide-react";
import { Reveal } from "@/components/oa/reveal";

export function ThreeSteps() {
  return (
    <section id="how-it-works" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
      {/* Centered Heading with Astra Agent Security proposition */}
      <Reveal delay={60} className="text-center max-w-3xl mx-auto mb-14">
        <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-foreground leading-tight sm:leading-snug">
          Three steps from prompt to deliverable, <br className="hidden sm:inline" />
          <span className="text-[#888888] font-normal">and the firewall runs right in your browser.</span>
        </h2>
      </Reveal>

      {/* 3 Step Cards Grid */}
      <Reveal delay={120} className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* ========================================================================= */}
        {/* Step 1: Launch in your harness (blue.png image background)                */}
        {/* ========================================================================= */}
        <div className="flex flex-col justify-between">
          <div className="relative rounded-[22px] p-3 border border-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden">
            {/* blue.png image asset */}
            <Image
              src={blueBg}
              alt="Blue background"
              fill
              className="object-cover object-top pointer-events-none select-none z-0"
              priority
            />

            {/* Header: 01 Launch in your browser */}
            <div className="relative z-10 px-1 pt-1 pb-3 text-[13px] font-semibold text-foreground flex items-center gap-2">
              <span className="font-mono text-xs text-foreground/70 font-medium">01</span>
              <span>Launch your agent harness</span>
            </div>

            {/* Inner Window: Terminal code snippet with macOS colored dots */}
            <div className="relative z-10 rounded-[18px] bg-white p-4.5 border border-black/[0.06] shadow-[0_2px_8px_rgba(0,0,0,0.04)] font-mono text-[11px] leading-relaxed min-h-[168px] flex flex-col justify-between">
              <div>
                {/* 3 Colored macOS Window Circles */}
                <div className="flex items-center gap-1.5 mb-3.5">
                  <span className="size-2 rounded-full bg-[#ff5f56]" />
                  <span className="size-2 rounded-full bg-[#ffbd2e]" />
                  <span className="size-2 rounded-full bg-[#27c93f]" />
                </div>

                {/* Command & Detected Runtime */}
                <div className="text-foreground/90 font-medium">
                  $ astra run &quot;Analyze vendor invoice&quot;
                </div>
                <div className="text-[#059669] mt-2 flex items-center gap-1.5">
                  <span>✓</span>
                  <span>isolated browser sandbox mounted</span>
                </div>
                <div className="text-foreground/80 mt-1 flex items-center gap-1.5 text-[10.5px]">
                  <span>✓</span>
                  <span>local redaction firewall active</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-[13px] leading-relaxed text-[#6d6d6d] mt-4 px-0.5">
            One command in your terminal, or click Run in your browser. No heavyweight cloud daemon, no leaked env vars. That&apos;s all.
          </p>
        </div>

        {/* ========================================================================= */}
        {/* Step 2: Context sanitized on-device (green.png image background)          */}
        {/* ========================================================================= */}
        <div className="flex flex-col justify-between">
          <div className="relative rounded-[22px] p-3 border border-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden">
            {/* green.png image asset */}
            <Image
              src={greenBg}
              alt="Green background"
              fill
              className="object-cover object-top pointer-events-none select-none z-0"
              priority
            />

            {/* Header: 02 Context sanitized on-device */}
            <div className="relative z-10 px-1 pt-1 pb-3 text-[13px] font-semibold text-foreground flex items-center gap-2">
              <span className="font-mono text-xs text-foreground/70 font-medium">02</span>
              <span>Context sanitized on-device</span>
            </div>

            {/* Inner Window: Installation / Redaction connector */}
            <div className="relative z-10 rounded-[18px] bg-white p-4 border border-black/[0.06] shadow-[0_2px_8px_rgba(0,0,0,0.04)] min-h-[168px] flex flex-col justify-between">
              {/* Window Title */}
              <div className="flex items-center gap-1.5 text-[11px] text-[#6d6d6d] pb-2 border-b border-black/[0.04]">
                <ShieldCheck className="size-3 text-emerald-600" />
                <span className="font-medium text-foreground">Perception Firewall</span>
              </div>

              {/* Connecting Nodes (Web Frame -> Dashed Line -> Astra Shield) */}
              <div className="flex flex-col items-center justify-center my-auto py-1 text-center">
                <div className="flex items-center justify-center gap-3 mb-2.5">
                  <div className="size-7 rounded-full bg-[#f6f6f6] border border-black/[0.08] flex items-center justify-center text-[#6d6d6d]">
                    <Globe className="size-3.5" />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="size-1 rounded-full bg-primary/40" />
                    <span className="size-1 rounded-full bg-primary/60" />
                    <span className="size-1 rounded-full bg-primary animate-pulse" />
                  </div>
                  <div className="size-7.5 rounded-full overflow-hidden flex items-center justify-center shadow-[0_0_10px_rgba(48,93,222,0.3)]">
                    <Image
                      src={astraIcon}
                      alt="Astra Logo"
                      width={32}
                      height={32}
                      className="size-7.5 object-contain scale-[1.38] rounded-full"
                      priority
                    />
                  </div>
                </div>

                <div className="text-[12px] font-semibold text-foreground">
                  Sanitizing visual frames...
                </div>
                <div className="text-[10.5px] text-[#737373] mt-1 max-w-[210px] leading-4">
                  Passwords and secrets blacked out before the LLM perceives them.
                </div>
              </div>
            </div>
          </div>

          <p className="text-[13px] leading-relaxed text-[#6d6d6d] mt-4 px-0.5">
            Every browser screenshot and prompt is scrubbed in milliseconds on-device: zero API keys or customer PII transmitted unredacted.
          </p>
        </div>

        {/* ========================================================================= */}
        {/* Step 3: Watch it execute live (pink.png image background)                 */}
        {/* ========================================================================= */}
        <div className="flex flex-col justify-between">
          <div className="relative rounded-[22px] p-3 border border-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden">
            {/* pink.png image asset */}
            <Image
              src={pinkBg}
              alt="Pink background"
              fill
              className="object-cover object-top pointer-events-none select-none z-0"
              priority
            />

            {/* Header: 03 Watch it execute live */}
            <div className="relative z-10 px-1 pt-1 pb-3 text-[13px] font-semibold text-foreground flex items-center gap-2">
              <span className="font-mono text-xs text-foreground/70 font-medium">03</span>
              <span>Watch it execute live</span>
            </div>

            {/* Inner Window: Tool Execution Dropdown Table with OS Cursor */}
            <div className="relative z-10 rounded-[18px] bg-white p-3.5 border border-black/[0.06] shadow-[0_2px_8px_rgba(0,0,0,0.04)] min-h-[168px] flex flex-col justify-between relative overflow-hidden">
              {/* Dropdown Title */}
              <div className="flex items-center justify-between pb-2 border-b border-black/[0.04] mb-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                  <Terminal className="size-3 text-[#6d6d6d]" />
                  <span>Sandboxed Actions</span>
                  <ChevronDown className="size-3 text-[#6d6d6d] ml-0.5" />
                </div>
              </div>

              {/* Data Table with Astra Tools */}
              <div className="flex flex-col gap-1 text-[11px]">
                {/* Row 1: Chromium Browser */}
                <div className="flex items-center justify-between py-0.5">
                  <div className="flex items-center gap-2">
                    <span className="size-3.5 rounded-full bg-blue-500 text-[8px] text-white font-bold flex items-center justify-center">
                      🌐
                    </span>
                    <span className="font-medium text-foreground">Browser Session</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-foreground/80 font-medium">412 ops</span>
                    <span className="font-mono tabular-nums text-[10px] text-[#737373] w-7 text-right">100%</span>
                  </div>
                </div>

                {/* Row 2: Optical OCR */}
                <div className="flex items-center justify-between py-0.5">
                  <div className="flex items-center gap-2">
                    <span className="size-3.5 rounded-full bg-purple-500 text-[8px] text-white font-bold flex items-center justify-center">
                      👁️
                    </span>
                    <span className="font-medium text-foreground">Visual OCR Frame</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-foreground/80 font-medium">268 ops</span>
                    <span className="font-mono tabular-nums text-[10px] text-[#737373] w-7 text-right">65%</span>
                  </div>
                </div>

                {/* Row 3: Milvus Vector RAG */}
                <div className="flex items-center justify-between py-0.5">
                  <div className="flex items-center gap-2">
                    <span className="size-3.5 rounded-full bg-amber-500 text-[8px] text-white font-bold flex items-center justify-center">
                      ⚡
                    </span>
                    <span className="font-medium text-foreground">SOP Vector RAG</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-foreground/80 font-medium">194 ops</span>
                    <span className="font-mono tabular-nums text-[10px] text-[#737373] w-7 text-right">47%</span>
                  </div>
                </div>

                {/* Row 4: Cryptographic Proof */}
                <div className="flex items-center justify-between py-0.5">
                  <div className="flex items-center gap-2">
                    <span className="size-3.5 rounded-full bg-emerald-500 text-[8px] text-white font-bold flex items-center justify-center">
                      ✓
                    </span>
                    <span className="font-medium text-foreground">Signed Audit Block</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-foreground/80 font-medium">122 ops</span>
                    <span className="font-mono tabular-nums text-[10px] text-[#737373] w-7 text-right">30%</span>
                  </div>
                </div>
              </div>

              {/* Black OS Mouse Pointer Cursor placed on dropdown */}
              <div className="pointer-events-none absolute top-2 right-14 z-20">
                <svg
                  className="size-4 text-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)] fill-black"
                  viewBox="0 0 24 24"
                >
                  <path d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87a.5.5 0 0 0 .35-.85L6.35 2.85a.5.5 0 0 0-.85.36z" />
                </svg>
              </div>
            </div>
          </div>

          <p className="text-[13px] leading-relaxed text-[#6d6d6d] mt-4 px-0.5">
            Real-time tool actions, cryptographic audit trails, and redacted perception feeds updating live without leaving your console.
          </p>
        </div>
      </Reveal>
    </section>
  );
}
