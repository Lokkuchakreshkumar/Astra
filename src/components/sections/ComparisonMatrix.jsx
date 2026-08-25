"use client";

import * as React from "react";
import Image from "next/image";
import astraIcon from "@/../public/images/icon.png";
import {
  Code,
  EyeOff,
  Server,
  Terminal,
  FileCheck,
  ShieldCheck,
  Zap,
  Globe,
  Lock,
  Cpu,
  Fingerprint,
  Link,
  Layers,
  Sparkles,
  FileText,
  Key,
} from "lucide-react";
import { Reveal } from "@/components/oa/reveal";
import { SquircleSurface } from "@/components/oa/squircle-card";

const COMPARISON_ROWS = [
  {
    icon: <Code className="size-3.5 text-indigo-600" />,
    feature: "100% Web application (No SDK or CLI needed)",
    astra: "included",
    langchain: "not_available",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "limited",
  },
  {
    icon: <EyeOff className="size-3.5 text-purple-600" />,
    feature: "On-device perception & visual PII masking",
    astra: "included",
    langchain: "not_available",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "not_available",
  },
  {
    icon: <Server className="size-3.5 text-blue-600" />,
    feature: "Interchangeable Cloud ↔ Local Sovereign weights",
    astra: "included",
    langchain: "limited",
    browserUse: "limited",
    openaiSwarm: "not_available",
    rpa: "not_available",
  },
  {
    icon: <Terminal className="size-3.5 text-pink-600" />,
    feature: "Deterministic tool sandbox (Browser, Shell, Files)",
    astra: "included",
    langchain: "limited",
    browserUse: "limited",
    openaiSwarm: "not_available",
    rpa: "included",
  },
  {
    icon: <Link className="size-3.5 text-emerald-600" />,
    feature: "Cryptographic SHA-256 Merkle audit ledger",
    astra: "included",
    langchain: "not_available",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "limited",
  },
  {
    icon: <ShieldCheck className="size-3.5 text-teal-600" />,
    feature: "Air-gapped 0 B unauthorized network egress",
    astra: "included",
    langchain: "not_available",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "limited",
  },
  {
    icon: <Key className="size-3.5 text-amber-600" />,
    feature: "Auto-redaction of .env, JWT, and API keys",
    astra: "included",
    langchain: "not_available",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "limited",
  },
  {
    icon: <Zap className="size-3.5 text-orange-600" />,
    feature: "Sub-millisecond on-premise OCR & Vector RAG",
    astra: "included",
    langchain: "limited",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "limited",
  },
  {
    icon: <Lock className="size-3.5 text-cyan-600" />,
    feature: "Compile-time & runtime policy firewall gates",
    astra: "included",
    langchain: "not_available",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "limited",
  },
  {
    icon: <FileText className="size-3.5 text-sky-600" />,
    feature: "Signed compliance deliverable export (Docx/PDF)",
    astra: "included",
    langchain: "limited",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "included",
  },
  {
    icon: <Fingerprint className="size-3.5 text-violet-600" />,
    feature: "Human-in-the-loop triggers for sensitive actions",
    astra: "included",
    langchain: "limited",
    browserUse: "not_available",
    openaiSwarm: "not_available",
    rpa: "included",
  },
];

export function ComparisonMatrix() {
  const renderDot = (status) => {
    if (status === "included") {
      return <span className="inline-block size-2.5 rounded-full bg-primary shadow-[0_0_6px_rgba(48,93,222,0.3)]" title="Included" />;
    }
    if (status === "limited") {
      return (
        <span
          className="inline-block size-2.5 rounded-full border border-primary/50 bg-white"
          title="Limited / Requires Custom Code"
        />
      );
    }
    return <span className="inline-block size-2.5 rounded-full bg-rose-300" title="Not available" />;
  };

  return (
    <section id="comparison" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24 border-t border-border">
      {/* Section Header */}
      <Reveal delay={80} className="text-center max-w-2xl mx-auto mb-10">
        <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-4xl text-balance">
          The harness that changes the game.
        </h2>
        <p className="mt-3 text-sm text-muted-foreground">
          How Astra&apos;s secure execution runtime compares to traditional agent frameworks and automations.
        </p>
      </Reveal>

      {/* Comparison Plate matching Open Analytics Screenshot */}
      <Reveal delay={160}>
        <SquircleSurface className="border border-border bg-white p-1 shadow-[0_1px_3px_rgba(0,0,0,0.05),0_12px_32px_rgba(0,0,0,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-border/80 text-muted-foreground">
                  <th className="py-4 pl-6 pr-4 w-[36%] font-medium text-xs text-foreground/80">
                    Capabilities
                  </th>

                  {/* 1. Astra Column Header with Large Visible Logo */}
                  <th className="py-4 px-3 text-center bg-primary/[0.04] text-foreground font-medium border-x border-border/60 min-w-[105px]">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="size-9 sm:size-10 rounded-full overflow-hidden flex items-center justify-center shadow-sm">
                        <Image
                          src={astraIcon}
                          alt="Astra Logo"
                          width={48}
                          height={48}
                          className="size-9 sm:size-10 object-contain scale-[1.42] rounded-full"
                          priority
                        />
                      </div>
                      <span className="font-medium text-xs text-foreground tracking-tight">Astra</span>
                    </div>
                  </th>

                  {/* 2. LangChain Logo */}
                  <th className="py-4 px-3 text-center font-normal text-muted-foreground min-w-[100px]">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="size-9 sm:size-10 rounded-full bg-[#f6f6f6] border border-border flex items-center justify-center text-emerald-600 shadow-sm">
                        <svg className="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                        </svg>
                      </div>
                      <span className="text-[11px] font-medium text-foreground">LangChain</span>
                    </div>
                  </th>

                  {/* 3. Browser-Use Logo */}
                  <th className="py-4 px-3 text-center font-normal text-muted-foreground min-w-[100px]">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="size-9 sm:size-10 rounded-full bg-[#f6f6f6] border border-border flex items-center justify-center text-purple-600 shadow-sm">
                        <Globe className="size-4.5" />
                      </div>
                      <span className="text-[11px] font-medium text-foreground">Browser-Use</span>
                    </div>
                  </th>

                  {/* 4. OpenAI Swarm Logo */}
                  <th className="py-4 px-3 text-center font-normal text-muted-foreground min-w-[100px]">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="size-9 sm:size-10 rounded-full bg-[#f6f6f6] border border-border flex items-center justify-center text-zinc-800 shadow-sm">
                        <svg className="size-4.5 fill-current" viewBox="0 0 24 24">
                          <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.6667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813v6.7227zm1.1449-2.0729l2.5484-1.4678 2.5484 1.4678v2.9356l-2.5484 1.4678-2.5484-1.4678z" />
                        </svg>
                      </div>
                      <span className="text-[11px] font-medium text-foreground">OpenAI Swarm</span>
                    </div>
                  </th>

                  {/* 5. Enterprise RPA Logo */}
                  <th className="py-4 pr-6 pl-3 text-center font-normal text-muted-foreground min-w-[100px]">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="size-9 sm:size-10 rounded-full bg-[#f6f6f6] border border-border flex items-center justify-center text-amber-600 shadow-sm">
                        <Cpu className="size-4.5" />
                      </div>
                      <span className="text-[11px] font-medium text-foreground">Legacy RPA</span>
                    </div>
                  </th>
                </tr>
              </thead>

              {/* Rows with Colorful Feature Icons */}
              <tbody className="divide-y divide-border/60">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-black/[0.015] transition-colors">
                    <td className="py-3 pl-6 pr-4 font-normal text-foreground/90 flex items-center gap-2.5">
                      <span className="shrink-0">{row.icon}</span>
                      <span>{row.feature}</span>
                    </td>
                    <td className="py-3 px-3 text-center bg-primary/[0.04] border-x border-border/60">
                      {renderDot(row.astra)}
                    </td>
                    <td className="py-3 px-3 text-center">{renderDot(row.langchain)}</td>
                    <td className="py-3 px-3 text-center">{renderDot(row.browserUse)}</td>
                    <td className="py-3 px-3 text-center">{renderDot(row.openaiSwarm)}</td>
                    <td className="py-3 pr-6 pl-3 text-center">{renderDot(row.rpa)}</td>
                  </tr>
                ))}

                {/* Starting Price / Cost Model Row */}
                <tr className="bg-[#fafafa]/60 font-medium">
                  <td className="py-3.5 pl-6 pr-4 text-foreground/80 flex items-center gap-2">
                    <span className="size-3.5 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center text-[10px] font-bold">
                      $
                    </span>
                    <span>License / Deployment model</span>
                  </td>
                  <td className="py-3.5 px-3 text-center bg-primary/[0.06] border-x border-border/60 text-primary font-medium">
                    100% MIT Free
                  </td>
                  <td className="py-3.5 px-3 text-center text-muted-foreground font-normal">
                    Free / Self-setup
                  </td>
                  <td className="py-3.5 px-3 text-center text-muted-foreground font-normal">
                    Cloud API costs
                  </td>
                  <td className="py-3.5 px-3 text-center text-muted-foreground font-normal">
                    Pay-per-token
                  </td>
                  <td className="py-3.5 pr-6 pl-3 text-center text-muted-foreground font-normal">
                    $10k+/yr license
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Footer Legend */}
          <div className="flex flex-wrap items-center justify-center gap-6 py-4 border-t border-border bg-[#fafafa] text-[11px] text-muted-foreground">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-primary shadow-sm" />
              <span>Included out-of-the-box</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full border border-primary/50 bg-white" />
              <span>Limited / requires manual code</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-rose-300" />
              <span>Not available</span>
            </div>
          </div>
        </SquircleSurface>
      </Reveal>
    </section>
  );
}
