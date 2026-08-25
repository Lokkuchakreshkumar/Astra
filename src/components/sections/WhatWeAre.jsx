"use client";

import * as React from "react";
import { EyeOff, Server, Terminal, FileCode, CheckCircle2, Shield, Lock, Layers, Cpu, ArrowRight } from "lucide-react";
import { Reveal } from "@/components/oa/reveal";
import { SquircleCard, SquircleCardRow } from "@/components/oa/squircle-card";

export function WhatWeAre() {
  return (
    <section id="architecture" className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-20 border-t border-border">
      {/* Section Header */}
      <Reveal delay={80}>
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
          Core Capabilities
        </div>
        <h2 className="mt-1 text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          What we are: The four architectural pillars
        </h2>
        <p className="mt-2 text-sm text-muted-foreground max-w-2xl leading-6">
          Astra wraps the entire lifecycle of an AI agent with four purpose-built
          runtime engines, ensuring total isolation and zero data exfiltration.
        </p>
      </Reveal>

      {/* 4 Pillars Squircle Cards Grid */}
      <Reveal delay={160} className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Pillar 1: Perception & Privacy Firewall */}
        <SquircleCard
          title="Perception & Privacy Firewall"
          badge="SIH26171"
          icon={<EyeOff className="size-4 text-primary" />}
        >
          <SquircleCardRow
            label="Visual screenshot PII masking"
            value="<1.2 ms"
            subtext="Local OCR"
          />
          <SquircleCardRow
            label="Secret regex pattern matching"
            value="120+ types"
            subtext="AWS, JWT, SSH"
          />
          <SquircleCardRow
            label="Pixel blackout for auth tokens"
            value="Automatic"
            subtext="Vision NER"
          />
          <SquircleCardRow
            label="Deterministic pseudonymization"
            value="Reversible"
            subtext="HMAC-Vault"
          />
          <SquircleCardRow
            label="DOM tree sanitization"
            value="Zero leak"
            subtext="Pre-inference"
          />
        </SquircleCard>

        {/* Pillar 2: Sovereign Model Gateway */}
        <SquircleCard
          title="Sovereign Model Gateway"
          badge="PS26117"
          icon={<Server className="size-4 text-primary" />}
        >
          <SquircleCardRow
            label="Cloud Frontier endpoint (OpenRouter)"
            value="Claude, GPT-4o"
            subtext="Demo ready"
          />
          <SquircleCardRow
            label="Sovereign on-premise weights (vLLM)"
            value="DeepSeek, Llama"
            subtext="Air-gapped"
          />
          <SquircleCardRow
            label="Application code refactoring needed"
            value="0 lines"
            subtext="Uniform SDK"
          />
          <SquircleCardRow
            label="Dynamic context compaction"
            value="8x saving"
            subtext="Token prune"
          />
          <SquircleCardRow
            label="Failover & circuit breakers"
            value="Deterministic"
            subtext="Zero halt"
          />
        </SquircleCard>

        {/* Pillar 3: Sandboxed Tool Runtime */}
        <SquircleCard
          title="Deterministic Tool Sandboxing"
          badge="Runtime"
          icon={<Terminal className="size-4 text-primary" />}
        >
          <SquircleCardRow
            label="Headless Chromium isolation"
            value="Ephemeral"
            subtext="No cookie leak"
          />
          <SquircleCardRow
            label="Chroot restricted filesystem"
            value="Locked"
            subtext="Copy-on-write"
          />
          <SquircleCardRow
            label="Restricted shell & Python microVM"
            value="No egress"
            subtext="Namespace jail"
          />
          <SquircleCardRow
            label="Private enterprise vector RAG"
            value="On-premise"
            subtext="Milvus / Qdrant"
          />
          <SquircleCardRow
            label="Human-in-the-loop triggers"
            value="Configurable"
            subtext="For deletes"
          />
        </SquircleCard>

        {/* Pillar 4: Cryptographic Audit Ledger */}
        <SquircleCard
          title="Cryptographic Audit Ledger"
          badge="Compliance"
          icon={<FileCode className="size-4 text-primary" />}
        >
          <SquircleCardRow
            label="Tamper-evident hash chain"
            value="SHA-256"
            subtext="Per step"
          />
          <SquircleCardRow
            label="Full prompt & context snapshot diff"
            value="Preserved"
            subtext="Forensic view"
          />
          <SquircleCardRow
            label="SIEM export (Splunk, Datadog)"
            value="OpenTelemetry"
            subtext="Real-time"
          />
          <SquircleCardRow
            label="Deliverable signature verification"
            value="HMAC-Signed"
            subtext="Docx / PDF"
          />
          <SquircleCardRow
            label="Time-travel execution replay"
            value="Supported"
            subtext="Deterministic"
          />
        </SquircleCard>
      </Reveal>
    </section>
  );
}
