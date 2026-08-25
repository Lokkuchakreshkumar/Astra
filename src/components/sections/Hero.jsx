"use client";

import * as React from "react";
import Image from "next/image";
import astraIcon from "@/../public/images/icon.png";
import { ArrowRight, Activity, Globe, Terminal, FileCode, Shield } from "lucide-react";
import { Reveal } from "@/components/oa/reveal";
import { Button } from "@/components/oa/button";
import { SquircleSurface, SquircleCard, SquircleCardRow } from "@/components/oa/squircle-card";
import { TabBar } from "@/components/oa/tab-bar";

export function Hero({ gatewayMode, onToggleGateway }) {
  const [activeTab, setActiveTab] = React.useState("overview");

  const heroTabs = [
    { id: "overview", label: "Overview", icon: <Activity className="size-3.5" /> },
    { id: "perception", label: "Perception Firewall", icon: <Globe className="size-3.5" /> },
    { id: "sandboxes", label: "Tool Sandboxes", icon: <Terminal className="size-3.5" /> },
    { id: "audit", label: "Audit Ledger", icon: <FileCode className="size-3.5" /> },
  ];

  return (
    <section className="relative mx-auto max-w-5xl px-4 pt-10 pb-16 sm:px-6 sm:pt-16 sm:pb-24">
      {/* Eyebrow badge */}
      <Reveal delay={80} className="flex justify-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-3.5 py-1 text-xs font-medium text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="flex size-2 rounded-full bg-primary animate-pulse" />
          <span className="font-normal text-foreground">Sovereign AI Execution Runtime</span>
          <span className="text-border">|</span>
          <span className="text-muted-foreground">Perception, Sandboxing &amp; Audit</span>
        </div>
      </Reveal>

      {/* Centered Headline */}
      <Reveal delay={160} className="mt-6 text-center">
        <h1 className="mx-auto max-w-4xl text-3xl font-medium tracking-tight text-foreground sm:text-5xl lg:text-6xl text-balance">
          Build on AI agents without{" "}
          <br className="hidden sm:block" />
          <span className="text-muted-foreground font-normal">
            surrendering your perimeter.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
          A security-controlled web runtime for AI agents that see, think, and act
          across browsers, files, documents, and enterprise APIs—with interchangeable Cloud and Local sovereign models underneath.
        </p>
      </Reveal>

      {/* Primary / Secondary CTAs */}
      <Reveal delay={240} className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <a href="#architecture">
          <Button size="lg" variant="primary" className="gap-2 shadow-sm">
            Explore Architecture
            <ArrowRight className="size-3.5" />
          </Button>
        </a>
        <a href="#how-it-works">
          <Button size="lg" variant="secondary" className="gap-2">
            How It Works
          </Button>
        </a>
      </Reveal>

      {/* Top TabBar matching Screenshot 3 */}
      <Reveal delay={300} className="mt-12 flex justify-center">
        <TabBar
          tabs={heroTabs}
          activeId={activeTab}
          onChange={setActiveTab}
          layoutId="hero-product-tab"
        />
      </Reveal>

      {/* Product Showcase Frame */}
      <Reveal delay={360} className="mt-6 relative">
        {/* Subtle colorful ambient aura behind the plate */}
        <div className="absolute -inset-2 rounded-[44px] bg-gradient-to-r from-blue-100/50 via-purple-100/30 to-emerald-100/40 blur-2xl opacity-70 pointer-events-none" />

        <SquircleSurface className="relative border border-black/[0.08] bg-white p-2.5 sm:p-4 shadow-[0_2px_12px_rgba(0,0,0,0.06),0_24px_48px_rgba(0,0,0,0.04)]">
          {/* Header Row */}
          <div className="flex items-center justify-between border-b border-border/80 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-2">
              <div className="size-6 rounded-full overflow-hidden flex items-center justify-center shadow-sm">
                <Image
                  src={astraIcon}
                  alt="Astra Logo"
                  width={28}
                  height={28}
                  className="size-6 object-contain scale-[1.38] rounded-full"
                />
              </div>
              <span className="text-xs font-medium text-foreground">Astra Sovereign Enclave</span>
              <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60 px-2 py-0.5 text-[10px] font-medium">
                {gatewayMode === "local" ? "Air-Gapped Local" : "Cloud Frontier"}
              </span>
            </div>

            {/* Interval / Mode Switcher */}
            <div className="flex items-center gap-1 rounded-full border border-border bg-secondary p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => onToggleGateway("cloud")}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 transition-all text-[11px] ${
                  gatewayMode === "cloud" ? "bg-white text-foreground shadow-sm font-medium" : "text-muted-foreground"
                }`}
              >
                Cloud
              </button>
              <button
                type="button"
                onClick={() => onToggleGateway("local")}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 transition-all text-[11px] ${
                  gatewayMode === "local" ? "bg-white text-foreground shadow-sm font-medium" : "text-muted-foreground"
                }`}
              >
                Local Sovereign
              </button>
            </div>
          </div>

          {/* 5 Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 sm:p-4 bg-[#fafafa] rounded-[20px] sm:rounded-[36px] my-2">
            <div className="rounded-xl border border-border/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <span className="text-[10px] text-muted-foreground">Active Agents</span>
              <div className="text-xl font-medium text-foreground mt-0.5 tabular-nums">24</div>
            </div>

            <div className="rounded-xl border border-border/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <span className="text-[10px] text-muted-foreground">Tool Sandboxes</span>
              <div className="text-xl font-medium text-foreground mt-0.5 tabular-nums">45</div>
            </div>

            <div className="rounded-xl border border-border/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <span className="text-[10px] text-muted-foreground">Policy Pass Rate</span>
              <div className="text-xl font-medium text-emerald-700 mt-0.5 tabular-nums">100%</div>
            </div>

            <div className="rounded-xl border border-border/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <span className="text-[10px] text-muted-foreground">Redaction Speed</span>
              <div className="text-xl font-medium text-foreground mt-0.5 tabular-nums">&lt;1.2ms</div>
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-xl border border-border/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <span className="text-[10px] text-muted-foreground">Unauthorized Egress</span>
              <div className="text-xl font-medium text-primary mt-0.5 tabular-nums">0 Bytes</div>
            </div>
          </div>

          {/* Real-time SVG Wave Chart Area */}
          <div className="p-4 sm:p-6 bg-white rounded-[20px] sm:rounded-[36px] border border-border/80 mb-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-4">
              <span className="font-medium text-foreground">Real-time Token &amp; Policy Telemetry</span>
              <span className="font-mono text-[11px] text-muted-foreground">24h telemetry window</span>
            </div>

            {/* Smooth SVG chart wave */}
            <div className="h-32 sm:h-40 w-full relative">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 800 160" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="heroChartGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#305dde" stopOpacity="0.20" />
                    <stop offset="100%" stopColor="#305dde" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0,130 C120,130 160,20 240,20 C320,20 360,110 440,110 C520,110 560,35 640,35 C720,35 760,90 800,90 L800,160 L0,160 Z"
                  fill="url(#heroChartGradient)"
                />
                <path
                  d="M0,130 C120,130 160,20 240,20 C320,20 360,110 440,110 C520,110 560,35 640,35 C720,35 760,90 800,90"
                  fill="none"
                  stroke="#305dde"
                  strokeWidth="2.2"
                />
                <circle cx="240" cy="20" r="4.5" fill="#305dde" stroke="#ffffff" strokeWidth="2" />
                <circle cx="640" cy="35" r="4.5" fill="#305dde" stroke="#ffffff" strokeWidth="2" />
              </svg>
            </div>

            {/* Time labels */}
            <div className="flex items-center justify-between pt-2 border-t border-border/40 font-mono text-[10px] text-muted-foreground">
              <span>00:00</span>
              <span>04:00</span>
              <span>08:00</span>
              <span>12:00</span>
              <span>16:00</span>
              <span>20:00</span>
            </div>
          </div>

          {/* 3 Mini Squircle Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-1">
            <SquircleCard title="Sanitized Sources" icon={<Globe className="size-3.5" />}>
              <SquircleCardRow label="vendor.internal.co" value="1,204" subtext="DOM" />
              <SquircleCardRow label="sops.corp.private" value="486" subtext="RAG" />
              <SquircleCardRow label="epic.ehr.hospital" value="312" subtext="FHIR" />
            </SquircleCard>

            <SquircleCard title="Active Sandboxes" icon={<Terminal className="size-3.5" />}>
              <SquircleCardRow label="Chromium Headless" value="100%" subtext="Pass" />
              <SquircleCardRow label="Chroot Filesystem" value="Locked" subtext="Jail" />
              <SquircleCardRow label="MicroVM Python" value="Air-gap" subtext="Local" />
            </SquircleCard>

            <SquircleCard title="Audit Ledger Blocks" icon={<FileCode className="size-3.5" />}>
              <SquircleCardRow label="Block #4429" value="0x8f2d" subtext="Valid" />
              <SquircleCardRow label="Block #4428" value="0x11b0" subtext="Valid" />
              <SquircleCardRow label="Block #4427" value="0xc774" subtext="Valid" />
            </SquircleCard>
          </div>
        </SquircleSurface>
      </Reveal>
    </section>
  );
}
