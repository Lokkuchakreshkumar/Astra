"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ChevronDown,
  Home,
  PanelLeft,
  PanelLeftClose,
  Search,
  ShieldCheck,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import astraIcon from "@/../public/images/icon.png";
import { cn } from "@/lib/cn";
import { PANEL } from "@/lib/springs";

/* ─────────────────────────────────────────────────────────
 * SIDEBAR NAV — Astra cut of the workspace sidebar
 * Brand row, New chat + Home, searchable chat history, and
 * a collapse-to-rail that preserves icon alignment. Footer is
 * the real gateway status — no workspace menu, no upgrade CTA.
 * ───────────────────────────────────────────────────────── */

const SIDEBAR_MOTION = {
  expandedWidth: 260,
  collapsedWidth: 52,
  duration: 280,
  copyDuration: 180,
  copyOffset: 8,
  easing: "cubic-bezier(0.16, 1, 0.3, 1)",
};

const SEARCH_MOTION = {
  duration: 180,
  closedWidth: 28,
  easing: "cubic-bezier(0.16, 1, 0.3, 1)",
};

// Traveling hover highlight behind the rows of a group.
function GlideGroup({ children, className, collapsed = false }) {
  const ref = React.useRef(null);
  const [highlight, setHighlight] = React.useState(null);

  const onMouseOver = (event) => {
    if (collapsed) return;
    const row = event.target.closest("[data-row]");
    if (!row || !ref.current?.contains(row)) return;
    const parentRect = ref.current.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    setHighlight({
      top: rowRect.top - parentRect.top,
      height: rowRect.height,
    });
  };

  React.useEffect(() => {
    if (collapsed) setHighlight(null);
  }, [collapsed]);

  return (
    <div
      ref={ref}
      onMouseOver={onMouseOver}
      onMouseLeave={() => setHighlight(null)}
      className={cn("relative flex flex-col gap-px", className)}
    >
      {highlight && !collapsed ? (
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{ top: highlight.top, height: highlight.height }}
          transition={PANEL}
          className="pointer-events-none absolute inset-x-2 z-0 rounded-lg bg-black/[0.045]"
        />
      ) : null}
      {children}
    </div>
  );
}

function RailButton({ icon, label, active = false, onClick, href }) {
  const className = cn(
    "sidebar-row relative z-10 mx-2 flex h-8 items-center rounded-lg px-2 text-left outline-none",
    "transition-[background-color,color,transform] duration-150 active:scale-[0.98]",
    "focus-visible:ring-2 focus-visible:ring-ring/50",
    active && "bg-accent"
  );
  const content = (
    <>
      <span className={cn("flex size-5 shrink-0 items-center justify-center", active ? "text-foreground" : "text-foreground/70")}>
        {icon}
      </span>
      <span className={cn("sidebar-copy ml-1.5 min-w-0 flex-1 truncate text-[13px] font-medium", active ? "text-foreground" : "text-foreground/70")}>
        {label}
      </span>
    </>
  );
  return href ? (
    <Link data-row href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button data-row type="button" onClick={onClick} className={cn(className, "cursor-pointer")}>
      {content}
    </button>
  );
}

export function SidebarNav({
  sessions = [],
  sessionId,
  onNewChat,
  onPick,
  onDelete,
  mode = "cloud",
  ready,
  className,
}) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const searchRef = React.useRef(null);

  const visibleSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(query.trim().toLowerCase())
  );

  React.useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const collapse = () => {
    setCollapsed(true);
    setSearchOpen(false);
    setQuery("");
  };

  const readyDot = cn(
    "size-1.5 shrink-0 rounded-full",
    ready === undefined && "animate-pulse bg-muted-foreground/40",
    ready === true && "bg-emerald-500",
    ready === false && "bg-amber-500"
  );

  return (
    <aside
      data-sidebar-collapsed={collapsed}
      aria-label="Chat navigation"
      className={cn(
        "relative flex h-full shrink-0 overflow-hidden border-r border-border/60 bg-[#fafafa]/80 transition-[width] select-none",
        className
      )}
      style={{
        width: collapsed ? SIDEBAR_MOTION.collapsedWidth : SIDEBAR_MOTION.expandedWidth,
        transitionDuration: `${SIDEBAR_MOTION.duration}ms`,
        transitionTimingFunction: SIDEBAR_MOTION.easing,
        "--sidebar-copy-duration": `${SIDEBAR_MOTION.copyDuration}ms`,
        "--sidebar-copy-offset": `${SIDEBAR_MOTION.copyOffset}px`,
        "--sidebar-easing": SIDEBAR_MOTION.easing,
      }}
    >
      <div className="flex min-h-0 w-[260px] shrink-0 flex-col overflow-x-hidden py-3">
        {/* Brand + collapse/expand controls */}
        <div className="relative mb-2.5 h-10 shrink-0">
          <Link
            href="/"
            aria-hidden={collapsed}
            tabIndex={collapsed ? -1 : 0}
            className="sidebar-workspace-control absolute left-2 top-1 flex h-8 w-[200px] items-center rounded-lg px-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
              <Image
                src={astraIcon}
                alt="Astra"
                width={28}
                height={28}
                className="size-7 scale-[1.4] rounded-full object-contain"
                priority
              />
            </span>
            <span className="sidebar-copy ml-2 min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground">
              Astra
            </span>
          </Link>

          <button
            type="button"
            aria-label="Collapse sidebar"
            aria-hidden={collapsed}
            tabIndex={collapsed ? -1 : 0}
            onClick={collapse}
            className="sidebar-collapse-control absolute right-2 top-1 flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <PanelLeftClose className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Expand sidebar"
            aria-hidden={!collapsed}
            tabIndex={collapsed ? 0 : -1}
            onClick={() => setCollapsed(false)}
            className="sidebar-expand-control absolute left-2 top-0.5 flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <PanelLeft className="size-4" />
          </button>
        </div>

        {/* Primary actions */}
        <GlideGroup collapsed={collapsed}>
          <RailButton icon={<SquarePen className="size-4" />} label="New chat" onClick={onNewChat} />
          <RailButton icon={<Home className="size-4" />} label="Home" href="/" />
          <RailButton icon={<ShieldCheck className="size-4" />} label="Admin" href="/admin" />
        </GlideGroup>

        {/* Chat history with the expanding search storyboard */}
        <div
          className={cn(
            "mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain transition-opacity duration-150",
            collapsed && "pointer-events-none opacity-0 invisible"
          )}
        >
          <div className="sidebar-copy relative mx-2 mb-1 h-8">
            <div
              aria-hidden={searchOpen}
              className={cn(
                "absolute inset-0 flex items-center gap-1.5 px-2 text-[12.5px] font-medium text-muted-foreground transition-[opacity,transform]",
                searchOpen ? "pointer-events-none -translate-x-1 opacity-0" : "translate-x-0 opacity-100"
              )}
              style={{
                transitionDuration: `${SEARCH_MOTION.duration}ms`,
                transitionTimingFunction: SEARCH_MOTION.easing,
              }}
            >
              <ChevronDown className="size-3.5" />
              <span>Chats</span>
            </div>

            <button
              type="button"
              aria-label="Search chats"
              aria-expanded={searchOpen}
              onClick={() => setSearchOpen(true)}
              className={cn(
                "absolute right-0 top-0 z-10 flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-[opacity,background-color,color,transform] outline-none hover:bg-accent hover:text-foreground active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-ring/50",
                searchOpen ? "pointer-events-none opacity-0" : "opacity-100"
              )}
              style={{ transitionDuration: `${SEARCH_MOTION.duration}ms` }}
            >
              <Search className="size-4" />
            </button>

            <div
              className={cn(
                "absolute right-0 top-0 z-20 flex h-8 items-center overflow-hidden rounded-lg bg-black/[0.045] text-muted-foreground transition-[width,opacity] focus-within:text-foreground/80",
                searchOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
              )}
              style={{
                width: searchOpen ? "100%" : SEARCH_MOTION.closedWidth,
                transitionDuration: `${SEARCH_MOTION.duration}ms`,
                transitionTimingFunction: SEARCH_MOTION.easing,
              }}
            >
              <span className="ml-2 flex shrink-0 items-center justify-center">
                <Search className="size-3.5" />
              </span>
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setSearchOpen(false);
                    setQuery("");
                  }
                }}
                placeholder="Search chats"
                aria-label="Search chat history"
                className="ml-1.5 min-w-0 flex-1 bg-transparent text-[13px] font-medium text-foreground outline-none placeholder:text-muted-foreground"
              />
              <button
                type="button"
                aria-label="Close chat search"
                onClick={() => {
                  setSearchOpen(false);
                  setQuery("");
                }}
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-[background-color,color,transform] duration-150 outline-none hover:bg-accent hover:text-foreground active:scale-[0.96]"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="sidebar-recents overflow-x-hidden">
            <GlideGroup collapsed={collapsed}>
              {visibleSessions.map((session) => {
                const active = session.id === sessionId;
                return (
                  <div key={session.id} data-row className="group relative min-w-0">
                    <button
                      type="button"
                      title={session.title}
                      onClick={() => onPick(session)}
                      className={cn(
                        "sidebar-row relative z-10 mx-2 flex h-8 min-w-0 w-[calc(100%-16px)] items-center rounded-lg px-2 text-left outline-none transition-[background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring/50",
                        active && "bg-black/[0.06]"
                      )}
                    >
                      <span
                        className={cn(
                          "sidebar-copy min-w-0 flex-1 truncate pr-5 text-[13px]",
                          active ? "font-medium text-foreground" : "text-foreground/75"
                        )}
                      >
                        {session.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete conversation"
                      title="Delete conversation"
                      onClick={(event) => onDelete(session.id, event)}
                      className="sidebar-copy absolute top-1/2 right-3 z-20 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/[0.08] hover:text-destructive-foreground focus-visible:opacity-100"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                );
              })}
              {sessions.length === 0 ? (
                <div className="sidebar-copy mx-2 px-2 py-2 text-[12.5px] text-muted-foreground/70">
                  No conversations yet
                </div>
              ) : query && visibleSessions.length === 0 ? (
                <div className="sidebar-copy mx-2 px-2 py-2 text-[12.5px] text-muted-foreground/70">
                  No chats found
                </div>
              ) : null}
            </GlideGroup>
          </div>
        </div>

        {/* Footer: the real gateway status, not an upgrade CTA */}
        <div
          className={cn(
            "sidebar-copy mx-2 mt-3 border-t border-border/50 pt-2.5 pb-1 transition-opacity duration-150",
            collapsed && "pointer-events-none opacity-0 invisible"
          )}
        >
          <p className="flex items-center gap-1.5 px-2 font-mono text-[10px] text-muted-foreground/70">
            <span className={readyDot} />
            {mode} gateway · {ready === true ? "ready" : ready === false ? "offline" : "checking…"}
          </p>
        </div>
      </div>
    </aside>
  );
}
