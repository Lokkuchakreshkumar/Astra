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
            {/* Top Visual Container: Real WebGL 3D Globe */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-gradient-to-b from-[#f0f9ff] via-[#e0f2fe] to-[#bae6fd] border border-border/70 overflow-hidden relative flex flex-col justify-between select-none shadow-[inset_0_0_24px_rgba(14,165,233,0.15)]">
              {/* Top Enclave Node Pill */}
              <div className="relative z-10 flex items-center justify-between p-3">
                <div className="rounded-full bg-white/90 px-2.5 py-0.5 shadow-2xs border border-white/80 text-[9px] font-medium text-foreground flex items-center gap-1.5 backdrop-blur-xs">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-ping" />
                  <span>On-Premise GPU (0ms Egress)</span>
                </div>
                <div className="rounded-full bg-white/90 px-2 py-0.5 shadow-2xs border border-white/80 text-[8.5px] font-mono text-muted-foreground backdrop-blur-xs">
                  AIR-GAPPED
                </div>
              </div>

              {/* 3D WebGL Globe Canvas */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none pt-4">
                <RealGlobe />
              </div>

              {/* Bottom Enclave Node Pill */}
              <div className="relative z-10 p-3 pt-0 flex justify-between items-center">
                <div className="rounded-full bg-white/90 px-2.5 py-0.5 shadow-2xs border border-white/80 text-[9px] font-medium text-foreground flex items-center gap-1.5 backdrop-blur-xs">
                  <span className="size-1.5 rounded-full bg-primary animate-ping" />
                  <span>Local Milvus RAG Mesh</span>
                </div>
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-primary mb-1">
                <span className="size-5 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center">
                  <Globe className="size-3 text-primary" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Sovereign local</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Run fully air-gapped on local GPU hardware with zero cloud dependencies, pinned to your secure infrastructure.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 4: Deterministic Sandboxes (Isolated Tool Namespaces)                */}
        {/* ========================================================================= */}
        <Reveal delay={300} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-3 flex flex-col justify-between relative overflow-hidden select-none">
              {/* Row 1: Chromium Isolation */}
              <div className="flex items-center justify-between p-1.5 px-2.5 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-5 rounded-md bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 text-[10px]">
                    <Globe className="size-3" />
                  </div>
                  <div>
                    <div className="font-medium text-foreground text-xs leading-none">Chromium</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Ephemeral sandbox</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="animate-astra-sandbox-btn-1 rounded-md px-2.5 py-0.5 text-[10px] font-medium transition-colors shadow-2xs"
                >
                  Attach
                </button>
              </div>

              {/* Row 2: Chroot Filesystem */}
              <div className="flex items-center justify-between p-1.5 px-2.5 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-5 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 text-[10px]">
                    <Terminal className="size-3" />
                  </div>
                  <div>
                    <div className="font-medium text-foreground text-xs leading-none">Chroot Jail</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Locked copy-on-write</div>
                  </div>
                </div>
                <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                  <Check className="size-3" /> Locked
                </span>
              </div>

              {/* Row 3: Vector RAG */}
              <div className="flex items-center justify-between p-1.5 px-2.5 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-5 rounded-md bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 text-[10px]">
                    <Server className="size-3" />
                  </div>
                  <div>
                    <div className="font-medium text-foreground text-xs leading-none">Milvus RAG</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Private SOP memory</div>
                  </div>
                </div>
                <span className="text-[10px] text-purple-700 bg-purple-50 border border-purple-200/80 px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                  <Check className="size-3" /> Mounted
                </span>
              </div>

              {/* Row 4: Python MicroVM */}
              <div className="flex items-center justify-between p-1.5 px-2.5 rounded-xl bg-white border border-border/80 shadow-2xs">
                <div className="flex items-center gap-2">
                  <div className="size-5 rounded-md bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 text-[10px]">
                    <FileCode className="size-3" />
                  </div>
                  <div>
                    <div className="font-medium text-foreground text-xs leading-none">Python VM</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">No-egress runtime</div>
                  </div>
                </div>
                <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                  <Check className="size-3" /> Jailed
                </span>
              </div>

              {/* Animated OS Mouse Cursor moving to Attach */}
              <div className="pointer-events-none absolute top-0 left-0 animate-astra-cursor-sandbox z-20">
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
              <div className="flex items-center gap-2 text-indigo-600 mb-1">
                <span className="size-5 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center">
                  <Terminal className="size-3 text-indigo-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Deterministic sandboxes</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Isolate browser sessions, file operations, and execution environments in disposable, policy-controlled namespaces.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 5: Ask in Plain English (Forensic Audit Query)                        */}
        {/* ========================================================================= */}
        <Reveal delay={360} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-3 flex flex-col justify-between overflow-hidden">
              {/* Header stats */}
              <div className="text-[10px] font-mono text-muted-foreground border-b border-border/40 pb-1 flex items-center justify-between">
                <span>3,240 tool actions · 0 policy faults</span>
                <span className="text-primary font-medium">Audit Proof</span>
              </div>

              {/* Dialogue Stream */}
              <div className="flex flex-col gap-1.5 my-auto">
                {/* User Bubble 1 */}
                <div className="self-end rounded-2xl rounded-tr-none bg-primary px-3 py-1 text-white text-[11px] max-w-[85%] shadow-2xs">
                  What did the agent do in /billing?
                </div>

                {/* System Answer 1 */}
                <div className="self-start rounded-2xl rounded-tl-none bg-white border border-border/80 px-3 py-1 text-foreground/90 text-[11px] max-w-[90%] shadow-2xs">
                  Masked 2 API keys, blocked unauthorized POST.
                </div>

                {/* User Bubble 2 */}
                <div className="self-end rounded-2xl rounded-tr-none bg-primary px-3 py-1 text-white text-[11px] max-w-[85%] shadow-2xs">
                  Did it follow SOP §4.2?
                </div>

                {/* System Answer 2 */}
                <div className="self-start rounded-2xl rounded-tl-none bg-white border border-border/80 px-3 py-1 text-foreground/90 text-[11px] max-w-[90%] shadow-2xs">
                  Verified 100% compliant · Block #4429 signed.
                </div>
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-cyan-600 mb-1">
                <span className="size-5 rounded-full bg-cyan-50 border border-cyan-200 flex items-center justify-center">
                  <MessageSquare className="size-3 text-cyan-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Ask in plain English</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Query execution history, inspected files, and security decisions in plain English with instant forensic diffs.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>

        {/* ========================================================================= */}
        {/* Card 6: Model Gateway (Authentic AI Brand Vectors & Highlight Beam)        */}
        {/* ========================================================================= */}
        <Reveal delay={420} className="flex flex-col">
          <SquircleSurface className="border border-border bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] h-full flex flex-col justify-between">
            {/* Top Visual Container */}
            <div className="h-52 sm:h-56 rounded-[20px] bg-[#fafafa] border border-border/70 p-3.5 flex flex-col justify-center items-center select-none">
              <div className="text-[10px] font-mono font-medium tracking-widest text-muted-foreground mb-3 uppercase">
                MODEL GATEWAY
              </div>

              {/* 3x2 Grid with Authentic Official Simple-Icons AI Brand Vectors */}
              <div className="grid grid-cols-3 gap-2.5 w-full max-w-[210px]">
                {/* 1. Anthropic Claude (Official Simple-Icon) */}
                <div className="animate-astra-model-1 size-14 rounded-2xl bg-white border border-border/80 shadow-2xs flex flex-col items-center justify-center gap-1 transition-all">
                  <svg viewBox="0 0 24 24" className="size-5 fill-[#D97757]">
                    <path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" />
                  </svg>
                  <span className="text-[8px] font-mono font-medium text-foreground">Claude 3.5</span>
                </div>

                {/* 2. DeepSeek R1 (Official Simple-Icon) */}
                <div className="animate-astra-model-2 size-14 rounded-2xl bg-white border border-border/80 shadow-2xs flex flex-col items-center justify-center gap-1 transition-all">
                  <svg viewBox="0 0 24 24" className="size-5 fill-[#5786FE]">
                    <path d="M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45" />
                  </svg>
                  <span className="text-[8px] font-mono font-medium text-foreground">DeepSeek</span>
                </div>

                {/* 3. OpenAI GPT-4o (Official OpenAI Knot) */}
                <div className="animate-astra-model-3 size-14 rounded-2xl bg-white border border-border/80 shadow-2xs flex flex-col items-center justify-center gap-1 transition-all">
                  <svg viewBox="0 0 24 24" className="size-5 fill-[#10a37f]">
                    <path d="M22.28 9.82a5.98 5.98 0 0 0-.51-4.91 6.05 6.05 0 0 0-6.51-2.9 6.06 6.06 0 0 0-10.28 2.17 5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.2 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.08zm-9.02 12.6a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .4-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.5 4.5zm-9.66-4.12a4.47 4.47 0 0 1-.53-3.01l.14.08 4.78 2.76a.77.77 0 0 0 .78 0l5.85-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65zM2.34 7.9a4.49 4.49 0 0 1 2.37-1.98V11.6a.77.77 0 0 0 .38.68l5.82 3.35-2.02 1.17a.08.08 0 0 1-.07 0L4 14.01a4.5 4.5 0 0 1-1.66-6.11zm16.1 3.85l-5.84-3.37 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.5 4.5 0 0 1-.68 8.1V12.44a.79.79 0 0 0-.4-.69zm2.01-3.02l-.14-.08-4.78-2.79a.78.78 0 0 0-.78 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66zM8.3 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.79 2.76a.8.8 0 0 0-.4.68v6.72zm1.15-2.07l2.55-1.47 2.55 1.47v2.93L12 15.2l-2.55-1.48z" />
                  </svg>
                  <span className="text-[8px] font-mono font-medium text-foreground">GPT-4o</span>
                </div>

                {/* 4. Meta Llama (Official Simple-Icon) */}
                <div className="animate-astra-model-4 size-14 rounded-2xl bg-white border border-border/80 shadow-2xs flex flex-col items-center justify-center gap-1 transition-all">
                  <svg viewBox="0 0 24 24" className="size-5 fill-[#0467DF]">
                    <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" />
                  </svg>
                  <span className="text-[8px] font-mono font-medium text-foreground">Llama 3.3</span>
                </div>

                {/* 5. Qwen (Official Simple-Icon) */}
                <div className="animate-astra-model-5 size-14 rounded-2xl bg-white border border-border/80 shadow-2xs flex flex-col items-center justify-center gap-1 transition-all">
                  <svg viewBox="0 0 24 24" className="size-5 fill-[#6950EF]">
                    <path d="M23.919 14.545 20.817 9.17l1.47-2.544a.56.56 0 0 0 0-.566l-1.633-2.83a.57.57 0 0 0-.49-.283h-6.207L12.487.402a.57.57 0 0 0-.49-.284H8.732a.56.56 0 0 0-.49.284L5.139 5.775h-2.94a.56.56 0 0 0-.49.284L.077 8.887a.56.56 0 0 0 0 .567L3.18 14.83l-1.47 2.545a.56.56 0 0 0 0 .566l1.634 2.83a.57.57 0 0 0 .49.283h6.205l1.47 2.545a.57.57 0 0 0 .49.284h3.266a.57.57 0 0 0 .49-.284l3.104-5.375h2.94a.57.57 0 0 0 .49-.283l1.634-2.828a.55.55 0 0 0-.004-.568M8.733.686l1.634 2.828-1.634 2.828H21.8L20.164 9.17H7.425L5.63 6.06Zm1.306 19.801-6.205-.002 1.634-2.83h3.265L2.201 6.344h3.267q3.182 5.517 6.367 11.032zm10.124-5.66L18.53 12l-6.532 11.315-1.634-2.83c2.129-3.673 4.25-7.351 6.373-11.028h3.592l3.102 5.374z" />
                  </svg>
                  <span className="text-[8px] font-mono font-medium text-foreground">Qwen 2.5</span>
                </div>

                {/* 6. Mistral AI (Official Simple-Icon) */}
                <div className="animate-astra-model-6 size-14 rounded-2xl bg-white border border-border/80 shadow-2xs flex flex-col items-center justify-center gap-1 transition-all">
                  <svg viewBox="0 0 24 24" className="size-5 fill-[#FA520F]">
                    <path d="M17.143 3.429v3.428h-3.429v3.429h-3.428V6.857H6.857V3.43H3.43v13.714H0v3.428h10.286v-3.428H6.857v-3.429h3.429v3.429h3.429v-3.429h3.428v3.429h-3.428v3.428H24v-3.428h-3.43V3.429z" />
                  </svg>
                  <span className="text-[8px] font-mono font-medium text-foreground">Mistral</span>
                </div>
              </div>
            </div>

            {/* Bottom Copy */}
            <div className="p-4 pt-3.5">
              <div className="flex items-center gap-2 text-orange-600 mb-1">
                <span className="size-5 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center">
                  <Cpu className="size-3 text-orange-600" />
                </span>
                <span className="font-medium text-xs sm:text-sm">Model agnostic</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-5 mt-1">
                Switch between frontier cloud models and on-premise sovereign weights with zero application code changes.
              </p>
            </div>
          </SquircleSurface>
        </Reveal>
      </div>
    </section>
  );
}
