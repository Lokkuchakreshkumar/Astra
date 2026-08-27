"use client";

import * as React from "react";
import {
  EyeOff,
  Server,
  Terminal,
  FileCode,
  ShieldCheck,
  Zap,
  Network,
  Cpu,
  Fingerprint
} from "lucide-react";
import { Reveal } from "@/components/oa/reveal";

const capabilities = [
  {
    icon: EyeOff,
    iconColor: "text-[#305dde]",
    iconBg: "bg-[#305dde]/10",
    title: "Perception & Privacy Firewall",
    description:
      "Visual OCR redact, pixel-level auth token blackout, DOM tree sanitization, and deterministic HMAC pseudonymization under 1.2 ms.",
  },
  {
    icon: Server,
    iconColor: "text-[#ea580c]",
    iconBg: "bg-[#ea580c]/10",
    title: "Sovereign Model Gateway",
    description:
      "Route queries dynamically across cloud frontier endpoints and air-gapped on-premise weights (vLLM) with 8x context compaction.",
  },
  {
    icon: Terminal,
    iconColor: "text-[#8b5cf6]",
    iconBg: "bg-[#8b5cf6]/10",
    title: "Deterministic Tool Sandboxing",
    description:
      "Headless Chromium isolation, chroot copy-on-write restricted filesystem, and namespace jail microVMs with zero unauthorized egress.",
  },
  {
    icon: FileCode,
    iconColor: "text-[#10b981]",
    iconBg: "bg-[#10b981]/10",
    title: "Cryptographic Audit Ledger",
    description:
      "Tamper-evident SHA-256 hash chains per execution step, full context snapshot diffs, and real-time SIEM OpenTelemetry exports.",
  },
  {
    icon: ShieldCheck,
    iconColor: "text-[#ec4899]",
    iconBg: "bg-[#ec4899]/10",
    title: "Zero-Trust Secret Injection",
    description:
      "Inject enterprise credentials directly into isolated worker memory on-the-fly. API keys and passwords never hit the prompt LLM.",
  },
  {
    icon: Network,
    iconColor: "text-[#0284c7]",
    iconBg: "bg-[#0284c7]/10",
    title: "Air-Gapped Enterprise Vector RAG",
    description:
      "Embeddings and similarity queries remain strictly inside your VPC (Milvus/Qdrant) with zero external telemetry or caching leak.",
  },
  {
    icon: Cpu,
    iconColor: "text-[#059669]",
    iconBg: "bg-[#059669]/10",
    title: "Granular Policy Engine",
    description:
      "Define fine-grained operational policies in declarative YAML. Auto-quarantine unauthorized bash scripts and enforce human approval.",
  },
  {
    icon: Fingerprint,
    iconColor: "text-[#d97706]",
    iconBg: "bg-[#d97706]/10",
    title: "Signed Deliverable Verification",
    description:
      "Every generated artifact (DOCX, PDF, SQL, Code) is cryptographically signed with ephemeral HMAC keys for supply-chain integrity.",
  },
  {
    icon: Zap,
    iconColor: "text-[#9333ea]",
    iconBg: "bg-[#9333ea]/10",
    title: "Fast, by construction",
    description:
      "Ultra low-latency interception engine written in Rust. Context masking and egress checks complete in sub-millisecond overhead.",
  },
];

export function WhatWeAre() {
  return (
    <section id="architecture" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
      {/* Section Header matching getopen.so centered headline */}
      <Reveal delay={60} className="text-center max-w-2xl mx-auto">
        <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-foreground leading-tight sm:leading-snug">
          Nothing here is an add-on, <br className="hidden sm:inline" />
          and none of it costs extra.
        </h2>
      </Reveal>

      {/* 3x3 Card Grid matching getopen.so exact structure */}
      <Reveal delay={120} className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {capabilities.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={idx}
              className="group relative flex flex-col justify-start rounded-[20px] bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.02),0_4px_12px_rgba(0,0,0,0.03)] border border-black/[0.04] hover:shadow-[0_4px_20px_rgba(0,0,0,0.06)] hover:border-black/[0.08] transition-all duration-300"
            >
              {/* Icon Container */}
              <div className="mb-4 inline-flex size-8 items-center justify-center">
                <Icon className={`size-5 ${item.iconColor} stroke-[2.2]`} />
              </div>

              {/* Title with distinct color styling matching getopen.so */}
              <h3 className={`text-[15px] font-semibold tracking-tight ${item.iconColor} mb-2`}>
                {item.title}
              </h3>

              {/* Description */}
              <p className="text-[13px] leading-relaxed text-[#6d6d6d]">
                {item.description}
              </p>
            </div>
          );
        })}
      </Reveal>
    </section>
  );
}
