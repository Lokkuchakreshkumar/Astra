"use client";

import * as React from "react";
import {
  Zap,
  Lock,
  Globe,
  Terminal,
  MessageSquare,
  Cpu,
  Shield,
  EyeOff,
  Server,
  FileCode,
  Check,
} from "lucide-react";
import { Reveal } from "@/components/oa/reveal";
import { SquircleSurface } from "@/components/oa/squircle-card";

import { RealGlobe } from "@/components/oa/real-globe";

// Real Astra Agent Execution Feed
const ASTRA_ACTIONS_POOL = [
  { id: "1", agent: "🦊 Fox-Agent", action: "/portal/inspect", latency: "0.8ms", status: "PASS", dot: "bg-emerald-500" },
  { id: "2", agent: "🦅 Falcon-Agent", action: "/redact/visual_pii", latency: "1.2ms", status: "MASKED", dot: "bg-emerald-500" },
  { id: "3", agent: "🦡 Stoat-Agent", action: "/sandbox/fs/jail", latency: "0.4ms", status: "LOCKED", dot: "bg-blue-500" },
  { id: "4", agent: "🦩 Heron-Agent", action: "/rag/sops_query", latency: "1.8ms", status: "LOCAL", dot: "bg-purple-500" },
  { id: "5", agent: "🐆 Lynx-Agent", action: "/audit/block/sign", latency: "0.2ms", status: "VALID", dot: "bg-emerald-500" },
  { id: "6", agent: "🐭 Dormouse-Agent", action: "/vllm/generate", latency: "2.1ms", status: "SOVEREIGN", dot: "bg-blue-500" },
  { id: "7", agent: "🦦 Otter-Agent", action: "/browser/eval_dom", latency: "0.9ms", status: "PASS", dot: "bg-emerald-500" },
];

export function FeatureGrid() {
  // Card 1: Live Astra Telemetry Actions Stream
  const [feedItems, setFeedItems] = React.useState(ASTRA_ACTIONS_POOL.slice(0, 5));

  React.useEffect(() => {
    let poolIndex = 5;
    const interval = setInterval(() => {
      const nextItem = {
        ...ASTRA_ACTIONS_POOL[poolIndex % ASTRA_ACTIONS_POOL.length],
        id: String(Date.now()),
      };
      poolIndex++;

      setFeedItems((prev) => [nextItem, ...prev.slice(0, 4)]);
    }, 2800);

    return () => clearInterval(interval);
  }, []);

  return (
    <section id="features" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24 border-t border-border">
      {/* Section Headline matching Open Analytics Screenshot */}
      <Reveal delay={80} className="text-center max-w-3xl mx-auto mb-14">
        <h2 className="text-3xl font-medium tracking-tight text-foreground sm:text-5xl text-balance">
          Runtime that answers back.
          <br />
          <span className="text-muted-foreground font-normal">
            Observe, redact, sandbox, verify.
          </span>
        </h2>
      </Reveal>

      {/* 6-Card Bento Grid with focused small-element continuous micro-animations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* ========================================================================= */}
        {/* Card 1: Realtime Telemetry Feed                                           */}
        {/* ========================================================================= */}
        <Reveal delay={120} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-3.5 overflow-hidden relative flex flex-col justify-start select-none">
              {/* Dynamic Items Stream */}
              <div className="flex flex-col gap-2 text-[11px]">
                {feedItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between transition-all duration-300 ${
                      idx === 0 ? "animate-astra-feed" : ""
                    } ${idx === 3 ? "opacity-60" : idx === 4 ? "opacity-25" : "opacity-100"}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-foreground truncate">{item.agent}</span>
                      <span className="text-[10px] text-muted-foreground truncate font-mono">{item.action}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono">
                      <span className="text-muted-foreground">{item.latency}</span>
                      <span className="rounded bg-black/5 px-1 py-0.2 text-[9px] font-medium text-foreground/80">
                        {item.status}
                      </span>
                      <span className={`size-1.5 rounded-full ${item.dot}`} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Bottom Fade Gradient Overlay */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#fafafa] via-[#fafafa]/80 to-transparent" />
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-pink-600 mb-1">
                <span className="size-5 rounded-full bg-pink-50 border border-pink-200 flex items-center justify-center">
                  <Zap className="size-3 text-pink-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Realtime telemetry</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Watch agent actions, visual PII redactions, and tool executions stream the moment they occur, with nothing to refresh.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 2: Visual Perception Firewall & Zero Secrets Exfiltration            */}
        {/* ========================================================================= */}
        <Reveal delay={180} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container: Mini Protected Browser Viewport */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-3.5 flex flex-col justify-between overflow-hidden relative select-none">
              {/* Browser Address Bar Header */}
              <div className="flex items-center justify-between pb-2 border-b border-border/60">
                <div className="flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-red-400" />
                  <span className="size-1.5 rounded-full bg-amber-400" />
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                </div>
                <div className="flex items-center gap-1 rounded-md bg-white border border-border/70 px-2 py-0.5 text-[9px] font-mono text-muted-foreground shadow-2xs">
                  <Lock className="size-2.5 text-emerald-600" />
                  <span>vendor.internal/invoice#4412</span>
                </div>
                <div className="text-[9px] font-mono text-muted-foreground">DOM</div>
              </div>

              {/* Document Skeleton Lines with Sensitive Data Input */}
              <div className="flex flex-col gap-1.5 my-auto">
                <div className="h-2 w-2/5 rounded-full bg-border/60" />
                <div className="rounded-lg border border-border/80 bg-white p-2 shadow-2xs flex items-center justify-between">
                  <span className="text-[9px] font-mono text-muted-foreground">AUTH_TOKEN:</span>
                  <span className="animate-astra-blackout rounded px-1 font-mono text-[9px] font-medium transition-all">
                    sk_live_9f82b7c4109a
                  </span>
                </div>
                <div className="h-1.5 w-4/5 rounded-full bg-border/40" />
              </div>

              {/* Inline Floating Redaction Prompt */}
              <div className="rounded-xl border border-border/80 bg-white/95 backdrop-blur-xs p-2 shadow-xs flex items-center justify-between relative z-10">
                <div className="flex items-center gap-1.5">
                  <EyeOff className="size-3 text-emerald-600" />
                  <div className="text-[9px] font-medium text-foreground">
                    Auto-mask visual frames
                  </div>
                </div>

                <div className="animate-astra-mask-btn rounded-md px-2 py-0.5 text-[9px] font-medium transition-colors shadow-2xs">
                  Auto-Mask
                </div>
              </div>

              {/* Animated OS Mouse Cursor with Human-like Easing */}
              <div className="pointer-events-none absolute top-0 left-0 animate-astra-cursor-mask z-20">
                <svg
                  className="size-4 text-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)] fill-black"
                  viewBox="0 0 24 24"
                >
                  <path d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87a.5.5 0 0 0 .35-.85L6.35 2.85a.5.5 0 0 0-.85.36z" />
                </svg>
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-emerald-600 mb-1">
                <span className="size-5 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                  <Shield className="size-3 text-emerald-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Zero prompt leaks</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                No raw credentials or customer PII enter model prompt buffers, neutralizing exfiltration risk before inference.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 3: Real Interactive 3D WebGL Sovereign Globe                         */}
        {/* ========================================================================= */}
        <Reveal delay={240} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container: Real Vector Earth Globe */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#81d4fa] border border-border/70 overflow-hidden relative select-none">
              {/* 3D Realistic MapLibre Globe */}
              <div className="absolute inset-0">
                <RealGlobe />
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-cyan-600 mb-1">
                <span className="size-5 rounded-full bg-cyan-50 border border-cyan-200 flex items-center justify-center">
                  <Globe className="size-3 text-cyan-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Live globe</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Every agent execution and isolated sandbox on a turning globe, pinned to the exact sovereign enclave it runs in.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 4: Integrations (Stripe, Email, Plausible, GA4 style list)          */}
        {/* ========================================================================= */}
        <Reveal delay={300} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-2.5 flex flex-col justify-center gap-1.5 relative overflow-hidden select-none">
              {/* Row 1: Stripe */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-md bg-[#6366f1]/10 text-[#6366f1] flex items-center justify-center font-bold text-xs">
                    S
                  </div>
                  <div>
                    <div className="font-semibold text-foreground text-xs leading-none">Stripe</div>
                    <div className="text-[9px] text-[#737373] mt-0.5">Revenue attribution</div>
                  </div>
                </div>
                <span className="text-[10px] text-[#2563eb] bg-[#eff6ff] border border-[#dbeafe] px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                  <span>✓</span> Connected
                </span>
              </div>

              {/* Row 2: Email */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-md bg-black/5 text-[#525252] flex items-center justify-center text-xs">
                    ✉️
                  </div>
                  <div>
                    <div className="font-semibold text-foreground text-xs leading-none">Email</div>
                    <div className="text-[9px] text-[#737373] mt-0.5">Weekly digest &amp; alerts</div>
                  </div>
                </div>
                <span className="text-[10px] text-[#2563eb] bg-[#eff6ff] border border-[#dbeafe] px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                  <span>✓</span> Connected
                </span>
              </div>

              {/* Row 3: Plausible */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-md bg-[#3b82f6]/10 text-[#3b82f6] flex items-center justify-center font-bold text-xs">
                    P
                  </div>
                  <div>
                    <div className="font-semibold text-foreground text-xs leading-none">Plausible</div>
                    <div className="text-[9px] text-[#737373] mt-0.5">3 years of history</div>
                  </div>
                </div>
                <span className="text-[10px] text-[#4f46e5] bg-[#eef2ff] border border-[#e0e7ff] px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                  <span>✓</span> Imported
                </span>
              </div>

              {/* Row 4: Google Analytics */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-md bg-[#f59e0b]/10 text-[#f59e0b] flex items-center justify-center font-bold text-xs">
                    📊
                  </div>
                  <div>
                    <div className="font-semibold text-foreground text-xs leading-none">Google Analytics</div>
                    <div className="text-[9px] text-[#737373] mt-0.5">Your GA4 history</div>
                  </div>
                </div>
                <span className="text-[10px] text-[#4f46e5] bg-[#eef2ff] border border-[#e0e7ff] px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                  <span>✓</span> Imported
                </span>
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-indigo-600 mb-1">
                <span className="size-5 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center">
                  <Terminal className="size-3 text-indigo-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Integrations</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Bring your history in, and send the numbers where your team already is.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 5: AI chat (Questions & Instant Stat Answers)                       */}
        {/* ========================================================================= */}
        <Reveal delay={360} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-3 flex flex-col justify-center gap-2 overflow-hidden select-none">
              {/* Dialogue Stream matching getopen.so */}
              <div className="text-[10px] text-[#737373] bg-white border border-border/60 rounded-xl px-2.5 py-1 self-start shadow-2xs">
                Mobile up 22%, bounce down to 38%.
              </div>

              <div className="self-end rounded-2xl rounded-tr-none bg-[#2563eb] px-3.5 py-1.5 text-white text-[11px] font-medium shadow-2xs">
                Which page brings the most signups?
              </div>

              <div className="text-[10px] text-[#737373] bg-white border border-border/60 rounded-xl px-2.5 py-1 self-start shadow-2xs">
                /blog/why-cookieless, 42 of 118.
              </div>

              <div className="self-end rounded-2xl rounded-tr-none bg-[#2563eb] px-3.5 py-1.5 text-white text-[11px] font-medium shadow-2xs">
                Where are my visitors from?
              </div>

              <div className="text-[10px] text-[#737373] bg-white border border-border/60 rounded-xl px-2.5 py-1 self-start shadow-2xs">
                Germany 31%, the US 24%.
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-purple-600 mb-1">
                <span className="size-5 rounded-full bg-purple-50 border border-purple-200 flex items-center justify-center">
                  <MessageSquare className="size-3 text-purple-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">AI chat</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Ask your analytics a question and get the number back, not a report.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 6: Revenue attribution (1 colored, remaining greyed out logos)        */}
        {/* ========================================================================= */}
        <Reveal delay={420} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-3.5 flex flex-col justify-center items-center select-none">
              <div className="text-[10px] font-mono font-medium tracking-widest text-muted-foreground mb-3.5 uppercase">
                PADDLE
              </div>

              {/* 3x2 Grid matching getopen.so: exactly 1 colored, rest greyed out */}
              <div className="grid grid-cols-3 gap-2.5 w-full max-w-[190px]">
                {/* 1. Greyed Logo 1 */}
                <div className="size-13 rounded-2xl bg-[#9ca3af]/40 flex items-center justify-center shadow-2xs">
                  <div className="size-5 rounded bg-white/70" />
                </div>

                {/* 2. Greyed Logo 2 */}
                <div className="size-13 rounded-2xl bg-[#9ca3af]/40 flex items-center justify-center shadow-2xs">
                  <div className="size-5 rounded-full border-2 border-white/70 flex items-center justify-center">
                    <span className="h-full w-0.5 bg-white/70" />
                  </div>
                </div>

                {/* 3. Greyed Logo 3 */}
                <div className="size-13 rounded-2xl bg-[#9ca3af]/40 flex items-center justify-center shadow-2xs">
                  <div className="size-5 text-white/70 font-bold text-xs flex items-center justify-center">
                    ✿
                  </div>
                </div>

                {/* 4. ACTIVE COLORED LOGO (Paddle Yellow with Bold 'P') */}
                <div className="size-13 rounded-2xl bg-[#facc15] flex items-center justify-center shadow-sm text-black font-black text-lg">
                  P
                </div>

                {/* 5. Greyed Logo 5 */}
                <div className="size-13 rounded-2xl bg-[#9ca3af]/40 flex items-center justify-center shadow-2xs text-white/70 font-black text-sm">
                  V
                </div>

                {/* 6. Greyed Logo 6 */}
                <div className="size-13 rounded-2xl bg-[#9ca3af]/40 flex items-center justify-center shadow-2xs text-lg text-white/70">
                  🦅
                </div>
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-amber-600 mb-1">
                <span className="size-5 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                  <span className="text-[11px] font-bold">©</span>
                </span>
                <span className="font-medium text-xs sm:text-sm">Revenue attribution</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Follow the money back to the campaign, page and post that earned it.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>
      </div>
    </section>
  );
}
