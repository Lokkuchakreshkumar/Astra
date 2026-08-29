"use client";

import * as React from "react";
import Image from "next/image";
import astraIcon from "@/../public/images/icon.png";
import { HeaderMorph } from "@/components/oa/header-morph";
import { Button } from "@/components/oa/button";

export function Header() {
  return (
    <HeaderMorph threshold={10}>
      {/* Brand logo */}
      <a
        href="#"
        className="group flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-full shrink-0"
      >
        <div className="relative flex size-7 sm:size-7.5 items-center justify-center rounded-full overflow-hidden transition-transform duration-200 group-hover:scale-105 shadow-[0_0_12px_rgba(48,93,222,0.3)]">
          <Image
            src={astraIcon}
            alt="Astra Logo"
            width={36}
            height={36}
            className="size-7 sm:size-7.5 object-contain scale-[1.38] rounded-full"
            priority
          />
        </div>
        <span className="font-semibold text-sm tracking-tight text-foreground">Astra</span>
      </a>

      {/* Nav Links */}
      <nav className="flex items-center gap-3 sm:gap-5 text-xs font-medium text-[#292929]/75">
        <a
          href="#features"
          className="transition-colors hover:text-foreground"
        >
          Features
        </a>
        <a
          href="#architecture"
          className="transition-colors hover:text-foreground"
        >
          Pillars
        </a>
        <a
          href="#how-it-works"
          className="transition-colors hover:text-foreground"
        >
          How it works
        </a>
        <a
          href="#comparison"
          className="hidden sm:inline-block transition-colors hover:text-foreground"
        >
          Compare
        </a>
        <a
          href="#faq"
          className="hidden sm:inline-block transition-colors hover:text-foreground"
        >
          FAQ
        </a>
        <a
          href="/admin"
          className="transition-colors hover:text-foreground"
        >
          Admin
        </a>
      </nav>

      {/* Right actions: GitHub link + CTA Button */}
      <div className="flex items-center gap-2 shrink-0">
        <a
          href="https://github.com/Lokkuchakreshkumar/Astra"
          target="_blank"
          rel="noreferrer"
          className="hidden xs:flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-foreground/80 hover:text-foreground transition-colors"
        >
          <svg className="size-3.5 fill-current" viewBox="0 0 24 24">
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
          </svg>
          <span className="hidden sm:inline">GitHub</span>
        </a>

        <a href="/chat">
          <Button size="xs" variant="primary" className="rounded-full px-3 text-xs font-medium shadow-[0_1px_3px_rgba(48,93,222,0.3)]">
            Launch Console
          </Button>
        </a>
      </div>
    </HeaderMorph>
  );
}
