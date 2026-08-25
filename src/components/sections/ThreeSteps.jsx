"use client";

import * as React from "react";
import Image from "next/image";
import astraIcon from "@/../public/images/icon.png";
import blueBg from "@/../public/images/blue.png";
import greenBg from "@/../public/images/green.png";
import pinkBg from "@/../public/images/pink.png";
import { Globe, Shield, ChevronDown, CheckCircle2, Lock, FileText, ArrowRight } from "lucide-react";
import { Reveal } from "@/components/oa/reveal";

export function ThreeSteps() {
  return (
    <section id="how-it-works" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24 border-t border-border">
      {/* Headline */}
      <Reveal delay={80} className="text-center max-w-3xl mx-auto mb-12">
        <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-4xl text-balance">
          Three steps from prompt to deliverable,
          <br className="hidden sm:block" />
          <span className="text-muted-foreground font-normal">
            {" "}and everything runs right in your browser.
          </span>
        </h2>
      </Reveal>

      {/* Three Cards Grid using actual provided background image assets */}
      <Reveal delay={160} className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 01: Actual Blue Image Asset */}
        <div className="flex flex-col gap-4">
          <div className="relative rounded-[28px] p-2 border border-border/80 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
            {/* Real blue background image asset */}
            <Image
              src={blueBg}
              alt="Blue background"
              fill
              className="object-cover object-top pointer-events-none select-none -z-10"
              priority
            />

            {/* Header */}
            <div className="relative z-10 px-3 pt-2 pb-2.5 text-xs font-medium text-[#155e75] flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-semibold text-cyan-700">01</span>
              <span>Launch in your browser</span>
            </div>

            {/* Inner Window Card with macOS dots */}
            <div className="relative z-10 rounded-[20px] bg-white p-4 border border-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] font-mono text-[11px] leading-5 min-h-[160px] flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-3">
                  <span className="size-2 rounded-full bg-[#ff5f56]" />
                  <span className="size-2 rounded-full bg-[#ffbd2e]" />
                  <span className="size-2 rounded-full bg-[#27c93f]" />
                </div>
                <div className="text-muted-foreground">$ astra.task(&quot;Analyze vendor report&quot;)</div>
                <div className="text-emerald-700 mt-1.5 flex items-center gap-1">
                  <span>✓</span>
                  <span>detected browser sandbox (Web)</span>
                </div>
                <div className="text-foreground/80 mt-0.5 flex items-center gap-1">
                  <span>✓</span>
                  <span>local OCR &amp; firewall ready</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground leading-5 px-1">
            No SDK, no CLI, no terminal setup. Open the web harness in your browser, enter your task objective, and begin in one click. That&apos;s all.
          </p>
        </div>

        {/* Card 02: Actual Green Image Asset */}
        <div className="flex flex-col gap-4">
          <div className="relative rounded-[28px] p-2 border border-border/80 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
            {/* Real green background image asset */}
            <Image
              src={greenBg}
              alt="Green background"
              fill
              className="object-cover object-top pointer-events-none select-none -z-10"
              priority
            />

            {/* Header */}
            <div className="relative z-10 px-3 pt-2 pb-2.5 text-xs font-medium text-[#065f46] flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-semibold text-emerald-700">02</span>
              <span>Context sanitized on-device</span>
            </div>

            {/* Inner Verification Card matching screenshot */}
            <div className="relative z-10 rounded-[20px] bg-white p-4 border border-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] min-h-[160px] flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground border-b border-border/50 pb-2">
                <Globe className="size-3 text-muted-foreground" />
                <span>Perception Firewall</span>
              </div>

              {/* Connected Icons with Dashed Line */}
              <div className="flex flex-col items-center justify-center my-auto py-2 text-center">
                <div className="flex items-center justify-center gap-3 mb-2">
                  <div className="size-7 rounded-full bg-[#f6f6f6] border border-border flex items-center justify-center text-muted-foreground">
                    <Globe className="size-3.5" />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="h-0.5 w-1.5 rounded-full bg-primary/40" />
                    <span className="h-0.5 w-1.5 rounded-full bg-primary/60" />
                    <span className="h-0.5 w-1.5 rounded-full bg-primary" />
                  </div>
                  <div className="size-8 rounded-full overflow-hidden flex items-center justify-center shadow-[0_0_12px_rgba(48,93,222,0.35)]">
                    <Image
                      src={astraIcon}
                      alt="Astra Logo"
                      width={36}
                      height={36}
                      className="size-8 object-contain scale-[1.38] rounded-full"
                      priority
                    />
                  </div>
                </div>

                <div className="text-xs font-medium text-foreground">
                  Sanitizing visual frames...
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5 max-w-[200px] leading-4">
                  Credentials and PII redacted on-device before any model perceives it.
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground leading-5 px-1">
            The first perception frame lands within milliseconds: credentials redacted on-device before any model sees it, and zero raw secrets leaked.
          </p>
        </div>

        {/* Card 03: Actual Pink Image Asset */}
        <div className="flex flex-col gap-4">
          <div className="relative rounded-[28px] p-2 border border-border/80 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
            {/* Real pink background image asset */}
            <Image
              src={pinkBg}
              alt="Pink background"
              fill
              className="object-cover object-top pointer-events-none select-none -z-10"
              priority
            />

            {/* Header */}
            <div className="relative z-10 px-3 pt-2 pb-2.5 text-xs font-medium text-[#9d174d] flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-semibold text-pink-700">03</span>
              <span>Watch it execute live</span>
            </div>

            {/* Inner Data List Card matching screenshot */}
            <div className="relative z-10 rounded-[20px] bg-white p-3 border border-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] min-h-[160px] flex flex-col justify-between">
              {/* Dropdown Header */}
              <div className="flex items-center justify-between border-b border-border/50 pb-2 mb-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                  <Globe className="size-3 text-muted-foreground" />
                  <span>Sandboxed Actions</span>
                  <ChevronDown className="size-3 text-muted-foreground ml-0.5" />
                </div>
              </div>

              {/* Rows */}
              <div className="flex flex-col divide-y divide-border/40 text-[11px]">
                <div className="flex items-center justify-between py-1">
                  <span className="text-foreground/90">Browser Inspection</span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-mono text-muted-foreground">318</span>
                    <span className="text-[10px] text-muted-foreground w-8 text-right">100%</span>
                  </div>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-foreground/90">Document OCR</span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-mono text-muted-foreground">141</span>
                    <span className="text-[10px] text-muted-foreground w-8 text-right">44%</span>
                  </div>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-foreground/90">SOP Vector RAG</span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-mono text-muted-foreground">96</span>
                    <span className="text-[10px] text-muted-foreground w-8 text-right">30%</span>
                  </div>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-foreground/90">Signed Note Docx</span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-mono text-muted-foreground">38</span>
                    <span className="text-[10px] text-muted-foreground w-8 text-right">12%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground leading-5 px-1">
            Observe tools, redacted frames, and immutable audit logs on one screen, updating as it happens. Switch the gateway without leaving the page.
          </p>
        </div>
      </Reveal>
    </section>
  );
}
