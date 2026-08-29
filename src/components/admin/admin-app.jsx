"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "motion/react";
import {
  Bot,
  ShieldCheck,
  ShieldAlert,
  Sliders,
  Sparkles,
  Zap,
  Lock,
  RotateCcw,
  Check,
  ArrowLeft,
  Terminal,
  Activity,
  Cpu,
  Layers,
  FileCode,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Plus,
  Cloud,
  ArrowUp,
  SlidersHorizontal,
} from "lucide-react";
import astraIcon from "@/../public/images/icon.png";
import { useAdminSettings } from "@/lib/admin-settings";
import { Switch } from "@/components/oa/switch";
import { Badge } from "@/components/oa/badge";
import { Button } from "@/components/oa/button";
import { POP, PANEL } from "@/lib/springs";
import { cn } from "@/lib/cn";

export function AdminApp() {
  const { settings, updateSetting, resetSettings } = useAdminSettings();
  const [toastMessage, setToastMessage] = React.useState(null);
  const [localGateway, setLocalGateway] = React.useState(null);
  const toastTimeoutRef = React.useRef(null);

  React.useEffect(() => {
    fetch("/api/chat")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.local) {
          setLocalGateway(data.local);
        }
      })
      .catch(() => {});
  }, []);

  const showToast = React.useCallback((msg) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  const handleAgentToggle = (checked) => {
    updateSetting("agentEnabled", checked);
    showToast(
      checked
        ? "Agent mode enabled. The 'Agent' trigger is now visible in the prompt box."
        : "Agent mode disabled. The 'Agent' trigger is now removed from the prompt box."
    );
  };

  const handleFirewallToggle = (checked) => {
    updateSetting("policyFirewallEnabled", checked);
    showToast(
      checked ? "Context Firewall activated." : "Context Firewall disabled (unrestricted mode)."
    );
  };

  const handleAuditToggle = (checked) => {
    updateSetting("auditLedgerEnabled", checked);
    showToast(
      checked ? "Audit Ledger logging active." : "Audit Ledger logging paused."
    );
  };

  const handleSandboxToggle = (checked) => {
    updateSetting("sandboxIsolationEnabled", checked);
    showToast(
      checked ? "Sandbox container isolation active." : "Sandbox isolation bypassed."
    );
  };

  const handleReset = () => {
    resetSettings();
    showToast("Admin settings restored to default configuration.");
  };

  return (
    <div className="min-h-screen bg-[#f6f6f6] text-foreground selection:bg-primary/20">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/chat"
              className="flex size-8 items-center justify-center rounded-lg border border-border/60 bg-secondary/50 text-muted-foreground transition-all hover:bg-secondary hover:text-foreground active:scale-95"
              title="Return to Chat"
            >
              <ArrowLeft className="size-4" />
            </Link>

            <Link href="/" className="flex items-center gap-2.5 outline-none">
              <div className="relative flex size-7 items-center justify-center overflow-hidden rounded-full shadow-[0_0_10px_rgba(48,93,222,0.25)]">
                <Image
                  src={astraIcon}
                  alt="Astra Logo"
                  width={28}
                  height={28}
                  className="size-7 scale-[1.38] rounded-full object-contain"
                  priority
                />
              </div>
              <span className="font-semibold text-sm tracking-tight text-foreground">
                Astra
              </span>
            </Link>

            <div className="h-4 w-px bg-border/60" />

            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-[11px] font-medium">
                Admin Console
              </Badge>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                Sovereign AI Runtime Controls
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              onClick={handleReset}
              className="cursor-pointer gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3" />
              Reset Defaults
            </Button>

            <Link href="/chat">
              <Button size="xs" variant="primary" className="cursor-pointer gap-1 shadow-xs">
                <span>Launch Chat</span>
                <ChevronRight className="size-3" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Page Hero */}
        <div className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Runtime Governance & Agent Policies
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Manage autonomous capabilities, prompt box UI controls, and security enclaves across Astra harness sessions.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-full border border-border/80 bg-white px-3 py-1.5 shadow-xs">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-medium text-foreground/80">
                Live Gateway Connected
              </span>
            </div>
          </div>
        </div>

        {/* PRIMARY CONTROL: AGENT MODE TOGGLE */}
        <section className="mb-8">
          <div className="overflow-hidden rounded-[22px] border-2 border-primary/20 bg-white p-6 shadow-[0_2px_12px_rgba(48,93,222,0.06),0_12px_32px_rgba(0,0,0,0.04)]">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              {/* Toggle Info */}
              <div className="max-w-xl">
                <div className="flex items-center gap-2.5">
                  <div
                    className={cn(
                      "flex size-9 items-center justify-center rounded-xl transition-colors",
                      settings.agentEnabled
                        ? "bg-primary/10 text-primary shadow-xs"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    <Bot className="size-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-foreground">
                      Autonomous Agent Mode (Prompt Box)
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      Controls the &quot;Agent&quot; button and autonomous tool loop in the chat composer
                    </span>
                  </div>
                </div>

                <p className="mt-4 text-[13.5px] leading-relaxed text-[#292929]/80">
                  When enabled, users can toggle <strong>Agent Mode</strong> directly in the chat prompt box to run multi-step autonomous tasks via OpenHands. When disabled, the <strong>Agent trigger button is completely removed</strong> from the prompt box across all client sessions.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-all",
                      settings.agentEnabled
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    )}
                  >
                    {settings.agentEnabled ? (
                      <>
                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                        Agent Button Active in Prompt Box
                      </>
                    ) : (
                      <>
                        <AlertCircle className="size-3.5 text-amber-600" />
                        Agent Button Hidden from Prompt Box
                      </>
                    )}
                  </span>

                  <span className="text-xs text-muted-foreground">
                    · Changes reflect immediately without reloading
                  </span>
                </div>
              </div>

              {/* Big Switch Control */}
              <div className="flex shrink-0 flex-col items-start gap-2 rounded-2xl border border-border/60 bg-[#fafafa] p-4 lg:items-end">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {settings.agentEnabled ? "AGENT ENABLED" : "AGENT DISABLED"}
                  </span>
                  <Switch
                    checked={settings.agentEnabled}
                    onChange={handleAgentToggle}
                    aria-label="Toggle autonomous agent capabilities"
                    className={settings.agentEnabled ? "bg-primary" : "bg-neutral-300"}
                  />
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Click switch to toggle prompt box button
                </span>
              </div>
            </div>

            {/* LIVE PREVIEW SIMULATOR */}
            <div className="mt-6 border-t border-border/50 pt-5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-primary" />
                  Live Chat Prompt Box Preview
                </span>
                <span className="text-[11px] text-muted-foreground font-mono">
                  Target: /chat composer
                </span>
              </div>

              {/* Composer Simulation Box */}
              <div className="relative isolate rounded-[20px] border border-border bg-[#fafafa] p-3 shadow-inner">
                <div className="mb-3 px-1 text-[13px] text-muted-foreground/80 italic font-mono">
                  {settings.agentEnabled
                    ? "Give the agent a task…"
                    : "Ask anything…"}
                </div>

                <div className="flex items-center justify-between border-t border-border/40 pt-2">
                  <div className="flex items-center gap-1.5">
                    {/* Plus Icon Mock */}
                    <div className="flex size-6.5 items-center justify-center rounded-full border border-border/70 bg-white text-muted-foreground">
                      <Plus className="size-3" />
                    </div>

                    {/* Dynamic Agent Button in Live Preview */}
                    <AnimatePresence mode="wait">
                      {settings.agentEnabled ? (
                        <motion.div
                          key="agent-preview-button"
                          initial={{ opacity: 0, scale: 0.85, width: 0 }}
                          animate={{ opacity: 1, scale: 1, width: "auto" }}
                          exit={{ opacity: 0, scale: 0.85, width: 0 }}
                          transition={POP}
                          className="overflow-hidden"
                        >
                          <span className="flex h-6.5 items-center gap-1 rounded-full border border-border/80 bg-white px-2.5 text-[11.5px] font-medium text-foreground shadow-xs">
                            <Bot className="size-3 text-primary" />
                            <span>Agent</span>
                            <span className="ml-0.5 size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          </span>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>

                    {/* Mode selector Mock */}
                    <span className="flex h-6.5 items-center gap-1 rounded-full border border-border/70 bg-white px-2 text-[11.5px] font-medium text-foreground">
                      <Cloud className="size-3 text-muted-foreground" />
                      <span>Cloud (Nemotron)</span>
                    </span>
                  </div>

                  {/* Send Button Mock */}
                  <div className="flex size-7 items-center justify-center rounded-full bg-ink text-white shadow-xs">
                    <ArrowUp className="size-3.5" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECURITY & HARNESS EXECUTION POLICIES */}
        <section className="mb-8">
          <div className="mb-4">
            <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
              <ShieldCheck className="size-4.5 text-primary" />
              Runtime Security & Policy Firewall
            </h2>
            <p className="text-xs text-muted-foreground">
              Deterministic interception rules and isolation barriers enforced on model executions.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Policy Firewall Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-white p-4.5 shadow-xs transition-shadow hover:shadow-md">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                    <ShieldCheck className="size-4" />
                  </span>
                  <Switch
                    checked={settings.policyFirewallEnabled}
                    onChange={handleFirewallToggle}
                    aria-label="Toggle Context Firewall"
                  />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-foreground">
                  Context Firewall
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Deterministically intercepts secret exfiltration (`.env`, `id_rsa`, API keys) before model inference.
                </p>
              </div>
              <div className="mt-4 border-t border-border/40 pt-2 text-[11px] font-medium text-emerald-700">
                {settings.policyFirewallEnabled ? "● Deterministic Rules Active" : "○ Rules Bypassed"}
              </div>
            </div>

            {/* Sandbox Isolation Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-white p-4.5 shadow-xs transition-shadow hover:shadow-md">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                    <Lock className="size-4" />
                  </span>
                  <Switch
                    checked={settings.sandboxIsolationEnabled}
                    onChange={handleSandboxToggle}
                    aria-label="Toggle Sandbox Isolation"
                  />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-foreground">
                  Container Sandbox Jail
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Executes untrusted bash and tool commands within ephemeral process namespaces with no network egress.
                </p>
              </div>
              <div className="mt-4 border-t border-border/40 pt-2 text-[11px] font-medium text-blue-700">
                {settings.sandboxIsolationEnabled ? "● Micro-jail Enforced" : "○ Host Access Allowed"}
              </div>
            </div>

            {/* Audit Ledger Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-white p-4.5 shadow-xs transition-shadow hover:shadow-md">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600">
                    <Activity className="size-4" />
                  </span>
                  <Switch
                    checked={settings.auditLedgerEnabled}
                    onChange={handleAuditToggle}
                    aria-label="Toggle Audit Ledger"
                  />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-foreground">
                  Cryptographic Audit Ledger
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Records tamper-evident SHA-256 hash chains of tool payloads, perceptual snapshots, and signatures.
                </p>
              </div>
              <div className="mt-4 border-t border-border/40 pt-2 text-[11px] font-medium text-purple-700">
                {settings.auditLedgerEnabled ? "● Immutable Hash Chaining" : "○ Logging Paused"}
              </div>
            </div>
          </div>
        </section>

        {/* STEP LIMIT & RUNTIME PARAMETERS */}
        <section className="mb-8">
          <div className="rounded-2xl border border-border/80 bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <SlidersHorizontal className="size-4 text-primary" />
                  Max Autonomous Execution Steps
                </h3>
                <p className="mt-1 text-xs text-muted-foreground max-w-lg">
                  Safety tripwire: maximum sequential tool calls and reasoning iterations permitted per single agent task before requiring operator confirmation.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="1"
                  max="30"
                  value={settings.maxAutonomousSteps}
                  onChange={(e) => updateSetting("maxAutonomousSteps", Number(e.target.value))}
                  className="h-2 w-32 cursor-pointer accent-primary sm:w-44"
                />
                <span className="flex min-w-[3rem] justify-center rounded-lg border border-border bg-secondary px-2.5 py-1 font-mono text-xs font-bold text-foreground">
                  {settings.maxAutonomousSteps} steps
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* CONNECTED HARNESSES & MCP STATUS */}
        <section>
          <div className="mb-4">
            <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
              <Cpu className="size-4.5 text-primary" />
              Runtime Adapters & Connected MCP Servers
            </h2>
            <p className="text-xs text-muted-foreground">
              Underlying execution engines bound to the Astra agent orchestration layer.
            </p>
          </div>

          <div className="divide-y divide-border/60 rounded-2xl border border-border/80 bg-white shadow-xs">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
                  <Terminal className="size-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    OpenHands Agent Harness (/api/agent)
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Full-featured file, code edit, and terminal tool execution runtime
                  </div>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                Ready · Active
              </span>
            </div>

            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
                  <Layers className="size-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    Chrome DevTools MCP Adapter
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    DOM inspection, console logs, and visual frame capture
                  </div>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                Connected
              </span>
            </div>

            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
                  <FileCode className="size-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    Sovereign Local Model Adapter (LM Studio / Ollama / vLLM)
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {localGateway?.ready
                      ? `Connected to ${localGateway.baseURL} · Model: ${localGateway.model}`
                      : "Auto-probing ports 1234 (LM Studio), 11434 (Ollama), 8000 (vLLM)"}
                  </div>
                </div>
              </div>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-colors",
                  localGateway?.ready
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-secondary text-muted-foreground border-border"
                )}
              >
                {localGateway?.ready ? "Ready · Connected" : "Offline"}
              </span>
            </div>
          </div>
        </section>
      </main>

      {/* Floating Animated Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={PANEL}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border border-border/80 bg-ink px-4 py-2.5 text-xs font-medium text-white shadow-raised"
          >
            <Check className="size-3.5 text-emerald-400" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
