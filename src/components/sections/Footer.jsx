"use client";

import * as React from "react";
import Image from "next/image";
import astraIcon from "@/../public/images/icon.png";
import { ArrowUpRight } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-border bg-white py-12 px-4 sm:px-6">
      <div className="mx-auto max-w-5xl flex flex-col gap-8">
        {/* Top Row: Brand & Status */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-full overflow-hidden flex items-center justify-center shadow-sm">
              <Image
                src={astraIcon}
                alt="Astra Logo"
                width={40}
                height={40}
                className="size-9 object-contain scale-[1.38] rounded-full"
                priority
              />
            </div>
            <span className="font-medium text-base tracking-tight text-foreground">Astra</span>
            <span className="text-xs text-muted-foreground ml-2">
              The Sovereign AI Agent Runtime &amp; Web Execution Harness
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <span className="size-2 rounded-full bg-emerald-600 animate-pulse" />
            <span>Harness Status: Operational</span>
          </div>
        </div>

        {/* Links Navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-xs">
          <div className="flex flex-col gap-2">
            <div className="font-medium text-foreground uppercase tracking-wider text-[10px]">
              Platform
            </div>
            <a href="#architecture" className="text-muted-foreground hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="text-muted-foreground hover:text-foreground transition-colors">
              How It Works
            </a>
            <a href="#comparison" className="text-muted-foreground hover:text-foreground transition-colors">
              Comparison Matrix
            </a>
          </div>

          <div className="flex flex-col gap-2">
            <div className="font-medium text-foreground uppercase tracking-wider text-[10px]">
              Governance
            </div>
            <span className="text-muted-foreground">Context Firewall</span>
            <span className="text-muted-foreground">Visual PII Redaction</span>
            <span className="text-muted-foreground">SHA-256 Audit Ledger</span>
          </div>

          <div className="flex flex-col gap-2">
            <div className="font-medium text-foreground uppercase tracking-wider text-[10px]">
              Project
            </div>
            <a href="#faq" className="text-muted-foreground hover:text-foreground transition-colors">
              FAQ
            </a>
            <a
              href="https://github.com/Lokkuchakreshkumar/Astra"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>GitHub Repository</span>
              <ArrowUpRight className="size-3" />
            </a>
          </div>

          <div className="flex flex-col gap-2">
            <div className="font-medium text-foreground uppercase tracking-wider text-[10px]">
              Standards
            </div>
            <span className="text-muted-foreground">SIH26171 Privacy Firewall</span>
            <span className="text-muted-foreground">PS26117 Sovereign Enclave</span>
            <span className="text-muted-foreground">100% Web Application</span>
          </div>
        </div>

        {/* Bottom Row */}
        <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <div>
            © {new Date().getFullYear()} Astra Project. Open source sovereign AI web runtime.
          </div>
          <div className="flex items-center gap-4">
            <span>Inter Tight &amp; Geist Mono</span>
            <span>•</span>
            <span>OA Design System</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
