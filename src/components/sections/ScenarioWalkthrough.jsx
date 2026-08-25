"use client";

import * as React from "react";
import {
  Globe,
  Eye,
  EyeOff,
  FileSearch,
  Database,
  Cpu,
  FileCheck,
  CheckCircle2,
  Lock,
  ArrowRight,
  Shield,
  Download,
} from "lucide-react";
import { Reveal } from "@/components/oa/reveal";
import { SquircleSurface } from "@/components/oa/squircle-card";
import { Button } from "@/components/oa/button";
import { Arrive } from "@/components/oa/skeleton";

export function ScenarioWalkthrough({ gatewayMode }) {
  const [activeStep, setActiveStep] = React.useState(0);

  const steps = [
    {
      id: "browser",
      title: "1. Headless Browser Navigation",
      icon: <Globe className="size-4 text-primary" />,
      detail: "Ephemeral Chromium session loads vendor portal. No personal cookies or cross-site history accessible.",
      mock: {
        type: "browser",
        url: "https://vendor.internal.co/portal/inspect/2026-Q3",
        status: "200 OK (TLS 1.3)",
        body: "Vendor Portal // Inspection Batch #7702-D (Status: PENDING REVIEW)",
      },
    },
    {
      id: "redact",
      title: "2. Visual & Token PII Redaction",
      icon: <EyeOff className="size-4 text-warning" />,
      detail: "Local vision model detects Vendor Tax ID and Session Bearer Token on page before frame is sent to model.",
      mock: {
        type: "redaction",
        detected: ["Tax ID: [REDACTED_TID_9901]", "Auth Header: [REDACTED_BEARER]"],
        guarantee: "0 unmasked secrets in prompt token buffer.",
      },
    },
    {
      id: "ocr",
      title: "3. Local OCR & Document Extraction",
      icon: <FileSearch className="size-4 text-primary" />,
      detail: "Downloads `vendor_inspection_batch_77.pdf` into quarantined memory. Local OCR parses technical tolerances.",
      mock: {
        type: "ocr",
        extracted: "Section 3.2: Structural Deviation = 0.042mm (Tension Load Test #4)",
        latency: "140ms on-device ONNX runtime",
      },
    },
    {
      id: "rag",
      title: "4. Air-Gapped SOP Vector Search",
      icon: <Database className="size-4 text-primary" />,
      detail: "Queries internal private vector database for company standard `SOP-CORP-402 §4.3`.",
      mock: {
        type: "rag",
        standard: "SOP-CORP-402: Maximum Allowable Structural Deviation = 0.050mm",
        matchScore: "98.7% semantic alignment",
      },
    },
    {
      id: "inference",
      title: "5. Reasoning Model Evaluation",
      icon: <Cpu className="size-4 text-primary" />,
      detail: "Model checks compliance (0.042mm <= 0.050mm) and drafts formal approval rationale.",
      mock: {
        type: "inference",
        model: gatewayMode === "local" ? "DeepSeek-R1-Sovereign-70B (Local GPU)" : "Claude 3.5 Sonnet (Cloud Gateway)",
        verdict: "COMPLIANT — All mechanical parameters meet corporate tolerance threshold.",
      },
    },
    {
      id: "deliverable",
      title: "6. Deliverable & Audit Hash",
      icon: <FileCheck className="size-4 text-emerald-600" />,
      detail: "Compiles formatted `approval_note.docx` and writes SHA-256 state seal into immutable ledger.",
      mock: {
        type: "deliverable",
        filename: "approval_note_signed.docx",
        sha256: "0x98f2e4a11b0c93df8291aa4b72...",
        signature: "HMAC-SHA256(AstraSovereignKey)",
      },
    },
  ];

  const current = steps[activeStep];

  return (
    <section id="scenarios" className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-20 border-t border-border">
      {/* Section Header */}
      <Reveal delay={80}>
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
          Flagship End-to-End Demo
        </div>
        <h2 className="mt-1 text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          Real-world scenario walkthrough
        </h2>
        <p className="mt-2 text-sm text-muted-foreground max-w-2xl leading-6">
          Step through the exact workflow demonstrating how Astra protects
          data across browser navigation, OCR extraction, private RAG, and deliverable creation.
        </p>
      </Reveal>

      {/* Interactive Scenario Plate */}
      <Reveal delay={160} className="mt-8">
        <SquircleSurface className="border border-border bg-white p-1 shadow-[0_1px_2px_rgba(0,0,0,0.06),0_8px_24px_rgba(0,0,0,0.04)]">
          {/* Header Strip */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
            <div className="text-xs font-medium text-foreground">
              Demo: Vendor Inspection & Internal SOP Approval Note
            </div>
            <div className="flex items-center gap-1">
              {steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`size-6 rounded-full text-xs font-mono font-medium transition-all cursor-pointer ${
                    activeStep === idx
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Step Content */}
          <div className="p-4 sm:p-6 bg-[#f6f6f6] rounded-[22px] sm:rounded-[40px] m-1">
            <Arrive key={activeStep} className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Left Column: Step Description */}
              <div className="md:col-span-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-full bg-white border border-border shadow-sm">
                      {current.icon}
                    </span>
                    <h3 className="text-sm font-medium text-foreground">{current.title}</h3>
                  </div>
                  <p className="mt-3 text-xs leading-6 text-muted-foreground">
                    {current.detail}
                  </p>
                </div>

                <div className="mt-6 flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={activeStep === 0}
                    onClick={() => setActiveStep((p) => Math.max(0, p - 1))}
                  >
                    Back
                  </Button>
                  <Button
                    size="sm"
                    variant={activeStep === steps.length - 1 ? "secondary" : "primary"}
                    disabled={activeStep === steps.length - 1}
                    onClick={() => setActiveStep((p) => Math.min(steps.length - 1, p + 1))}
                  >
                    Next step
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              </div>

              {/* Right Column: Simulated Visual/Data Window */}
              <div className="md:col-span-7 flex flex-col">
                <div className="rounded-xl border border-border bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <div className="flex items-center justify-between pb-3 border-b border-border text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Astra Harness Visual State</span>
                    <span className="font-mono text-[10px]">STAGE_0{activeStep + 1}</span>
                  </div>

                  {/* Dynamic Visual Mock by Type */}
                  <div className="mt-3 text-xs">
                    {current.mock.type === "browser" ? (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
                          <Globe className="size-3.5 text-primary" />
                          <span className="truncate">{current.mock.url}</span>
                          <span className="ml-auto text-emerald-700 text-[10px] font-medium">
                            {current.mock.status}
                          </span>
                        </div>
                        <div className="rounded-lg border border-border bg-[#fafafa] p-3 text-foreground font-mono text-[11px]">
                          {current.mock.body}
                        </div>
                      </div>
                    ) : current.mock.type === "redaction" ? (
                      <div className="flex flex-col gap-2">
                        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
                          <div className="font-medium text-xs">PII / Credential Sanitization:</div>
                          <ul className="mt-1 flex flex-col gap-1 text-[11px] font-mono">
                            {current.mock.detected.map((d) => (
                              <li key={d}>{d}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                          <Lock className="size-3 text-emerald-600" />
                          {current.mock.guarantee}
                        </div>
                      </div>
                    ) : current.mock.type === "ocr" ? (
                      <div className="flex flex-col gap-2">
                        <div className="rounded-lg border border-border bg-white p-3 font-mono text-[11px] text-foreground">
                          {current.mock.extracted}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Execution speed: {current.mock.latency}
                        </div>
                      </div>
                    ) : current.mock.type === "rag" ? (
                      <div className="flex flex-col gap-2">
                        <div className="rounded-lg border border-border bg-white p-3 font-mono text-[11px] text-foreground">
                          {current.mock.standard}
                        </div>
                        <div className="text-[11px] text-primary font-medium">
                          Confidence: {current.mock.matchScore}
                        </div>
                      </div>
                    ) : current.mock.type === "inference" ? (
                      <div className="flex flex-col gap-2">
                        <div className="text-[11px] text-muted-foreground">
                          Active Model: <span className="font-medium text-foreground">{current.mock.model}</span>
                        </div>
                        <div className="rounded-lg border border-border bg-white p-3 text-[11px] text-foreground font-medium">
                          {current.mock.verdict}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-emerald-800">
                          <div className="flex items-center gap-2">
                            <FileCheck className="size-4" />
                            <span className="font-mono font-medium text-xs">
                              {current.mock.filename}
                            </span>
                          </div>
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-medium">
                            Generated
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground truncate">
                          Audit Hash: {current.mock.sha256}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </Arrive>
          </div>
        </SquircleSurface>
      </Reveal>
    </section>
  );
}
