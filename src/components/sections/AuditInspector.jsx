"use client";

import * as React from "react";
import { ShieldCheck, Search, Filter, Download, Terminal, CheckCircle2, RefreshCw, FileCode } from "lucide-react";
import { Reveal } from "@/components/oa/reveal";
import { SquircleSurface } from "@/components/oa/squircle-card";
import { Button } from "@/components/oa/button";
import { SkeletonLine, Arrive } from "@/components/oa/skeleton";
import { Toast } from "@/components/oa/toast";

const MOCK_AUDIT_LOGS = [
  {
    id: "evt_9011",
    timestamp: "14:38:02.104",
    module: "ContextFirewall",
    action: "PII_MASK",
    detail: "Masked bearer authorization token on vendor inspection portal",
    hash: "0x892a...f41e",
    level: "SECURITY",
    status: "PASS",
  },
  {
    id: "evt_9012",
    timestamp: "14:38:02.420",
    module: "ModelGateway",
    action: "ROUTER_DISPATCH",
    detail: "Dispatched prompt to Sovereign-Local vLLM (DeepSeek-R1-70B)",
    hash: "0x771c...092a",
    level: "GATEWAY",
    status: "PASS",
  },
  {
    id: "evt_9013",
    timestamp: "14:38:03.110",
    module: "ToolSandbox",
    action: "BROWSER_PDF_DOWNLOAD",
    detail: "Fetched vendor_batch_77.pdf into isolated memory buffer (14.2 MB)",
    hash: "0x334d...e881",
    level: "TOOL",
    status: "PASS",
  },
  {
    id: "evt_9014",
    timestamp: "14:38:03.850",
    module: "PolicyEngine",
    action: "RULE_EVALUATION",
    detail: "Validated SOP-CORP-402 against vector tolerance database",
    hash: "0x120f...c774",
    level: "SECURITY",
    status: "PASS",
  },
  {
    id: "evt_9015",
    timestamp: "14:38:04.290",
    module: "DeliverableSandbox",
    action: "FILE_SIGN_HMAC",
    detail: "Signed approval_note.docx with Astra Sovereign compliance key",
    hash: "0x98f2...11b0",
    level: "TOOL",
    status: "PASS",
  },
  {
    id: "evt_9016",
    timestamp: "14:38:04.500",
    module: "AuditLedger",
    action: "BLOCK_MERKLE_COMMIT",
    detail: "Committed block #4429 with 5 verifiable state transitions",
    hash: "0xef41...392d",
    level: "SECURITY",
    status: "PASS",
  },
];

export function AuditInspector() {
  const [filterLevel, setFilterLevel] = React.useState("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [logs, setLogs] = React.useState(MOCK_AUDIT_LOGS);
  const [toastBeat, setToastBeat] = React.useState(0);
  const [exported, setExported] = React.useState(false);

  const handleRefresh = () => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
    }, 450);
  };

  const handleExport = () => {
    setExported(true);
    setToastBeat((b) => b + 1);
    setTimeout(() => setExported(false), 2500);
  };

  const filteredLogs = logs.filter((log) => {
    const matchesFilter = filterLevel === "ALL" || log.level === filterLevel;
    const matchesSearch =
      log.module.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.detail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.hash.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <section id="audit" className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-20 border-t border-border relative">
      {/* Toast */}
      <div className="fixed bottom-6 right-6 z-50 pointer-events-none">
        {exported ? (
          <Toast kind="success" beat={toastBeat}>
            Audit trace JSON downloaded & verified
          </Toast>
        ) : null}
      </div>

      {/* Section Header */}
      <Reveal delay={80}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
              Tamper-Evident Telemetry
            </div>
            <h2 className="mt-1 text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
              Cryptographic audit trail inspector
            </h2>
            <p className="mt-2 text-sm text-muted-foreground max-w-2xl leading-6">
              Every tool call, visual perception frame, and policy decision is
              recorded in an immutable SHA-256 chained ledger for forensic auditing.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={handleRefresh} className="gap-1">
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh stream
            </Button>
            <Button size="sm" variant="primary" onClick={handleExport} className="gap-1">
              <Download className="size-3.5" />
              Export JSON trace
            </Button>
          </div>
        </div>
      </Reveal>

      {/* Main Audit Plate */}
      <Reveal delay={160} className="mt-8">
        <SquircleSurface className="border border-border bg-white p-1 shadow-[0_1px_2px_rgba(0,0,0,0.06),0_8px_24px_rgba(0,0,0,0.04)]">
          {/* Controls Bar: Search & Level Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <div className="relative w-full">
                <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter logs or hashes..."
                  className="w-full rounded-full border border-border bg-[#f6f6f6] pl-8 pr-3 py-1 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                />
              </div>
            </div>

            <div className="flex items-center gap-1 text-xs font-medium">
              <span className="text-muted-foreground mr-1 text-[11px]">Level:</span>
              {["ALL", "SECURITY", "GATEWAY", "TOOL"].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setFilterLevel(level)}
                  className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] transition-colors ${
                    filterLevel === level
                      ? "bg-secondary text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          {/* Audit Log Table Inset */}
          <div className="p-4 sm:p-6 bg-[#f6f6f6] rounded-[22px] sm:rounded-[40px] m-1 overflow-x-auto">
            {loading ? (
              <div className="flex flex-col gap-2 py-4 px-2">
                <SkeletonLine slot="h-8" bar="h-4 w-full" />
                <SkeletonLine slot="h-8" bar="h-4 w-5/6" />
                <SkeletonLine slot="h-8" bar="h-4 w-4/5" />
                <SkeletonLine slot="h-8" bar="h-4 w-full" />
              </div>
            ) : (
              <Arrive>
                <div className="min-w-[600px] flex flex-col divide-y divide-border/60 text-xs font-mono">
                  <div className="grid grid-cols-12 pb-2 text-[11px] font-medium text-muted-foreground uppercase">
                    <span className="col-span-2">Time</span>
                    <span className="col-span-3">Module // Action</span>
                    <span className="col-span-5">Audit Description</span>
                    <span className="col-span-2 text-right">Block Hash</span>
                  </div>

                  {filteredLogs.map((log) => (
                    <div
                      key={log.id}
                      className="grid grid-cols-12 py-2.5 items-center hover:bg-white/80 rounded-lg px-1 transition-colors"
                    >
                      <span className="col-span-2 text-muted-foreground text-[11px]">
                        {log.timestamp}
                      </span>
                      <span className="col-span-3 flex items-center gap-1.5 truncate">
                        <span className="size-1.5 rounded-full bg-primary" />
                        <span className="text-foreground font-medium">{log.module}</span>
                        <span className="text-[10px] text-muted-foreground">/{log.action}</span>
                      </span>
                      <span className="col-span-5 text-muted-foreground text-[11px] truncate pr-2">
                        {log.detail}
                      </span>
                      <span className="col-span-2 text-right text-[10px] text-primary font-mono truncate">
                        {log.hash}
                      </span>
                    </div>
                  ))}
                </div>
              </Arrive>
            )}

            {/* Footer Verification Summary */}
            <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-emerald-600" />
                <span className="font-medium text-foreground">Merkle Hash Chain Verified: </span>
                <span>All 6 block signatures match local enclave certificate</span>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground">
                HMAC-SHA256-ROOT: 0x9f1a8c...
              </span>
            </div>
          </div>
        </SquircleSurface>
      </Reveal>
    </section>
  );
}
