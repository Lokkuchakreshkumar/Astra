"use client";

import * as React from "react";
import { useCallback, useState, useEffect, useMemo } from "react";
import { X, Check, Copy, FileCode, Split } from "lucide-react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import { cn } from "@/lib/cn";

/* ─────────────────────────────────────────────────────────
 * CODE SIDE PANEL (Astra Design System)
 * Flush, edge-to-edge workbench panel:
 *   · Single top header (no nested double frames / extra codespace margins)
 *   · Geist Mono for code/gutters, Geist / Inter Tight for chrome
 *   · Full code display with accurate line numbers and syntax highlighting
 *   · Full unified diff with additions, removals, and stats
 * ───────────────────────────────────────────────────────── */

const HATCH =
  "repeating-linear-gradient(45deg, var(--red) 0, var(--red) 1.5px, transparent 1.5px, transparent 3px)";

export function detectLanguage(filename, explicitLang) {
  if (explicitLang && explicitLang !== "text") return explicitLang;
  if (!filename) return "javascript";
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const map = {
    html: "html",
    htm: "html",
    js: "javascript",
    jsx: "jsx",
    ts: "typescript",
    tsx: "tsx",
    css: "css",
    scss: "scss",
    json: "json",
    py: "python",
    md: "markdown",
    sh: "bash",
    bash: "bash",
    yaml: "yaml",
    yml: "yaml",
    sql: "sql",
    svg: "markup",
    xml: "markup",
    rs: "rust",
    go: "go",
    cpp: "cpp",
    c: "c",
    java: "java",
  };
  return map[ext] || "javascript";
}

/* Parse a unified diff text string or line objects into structured Row[] */
export function parseDiffRows(rawDiff) {
  if (!rawDiff) return [];
  if (Array.isArray(rawDiff)) {
    if (rawDiff.length > 0 && "type" in rawDiff[0]) {
      return rawDiff;
    }
    let oldNum = 1;
    let curNum = 1;
    return rawDiff.map((l) => {
      const isAdd = l.tone === "add" || l.type === "add";
      const isDel = l.tone === "del" || l.type === "del";
      const rowType = isAdd ? "add" : isDel ? "del" : "ctx";
      const old = isAdd ? null : oldNum++;
      const cur = isDel ? null : curNum++;
      return {
        old,
        cur,
        type: rowType,
        text: l.text ?? "",
      };
    });
  }

  const lines = String(rawDiff).split("\n");
  const rows = [];
  let oldLine = 1;
  let curLine = 1;

  for (const line of lines) {
    if (line.startsWith("@@")) {
      const match = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (match) {
        oldLine = parseInt(match[1], 10);
        curLine = parseInt(match[2], 10);
      }
      continue;
    }
    if (line.startsWith("---") || line.startsWith("+++")) continue;

    if (line.startsWith("+")) {
      rows.push({
        old: null,
        cur: curLine++,
        type: "add",
        text: line.slice(1),
      });
    } else if (line.startsWith("-")) {
      rows.push({
        old: oldLine++,
        cur: null,
        type: "del",
        text: line.slice(1),
      });
    } else {
      const text = line.startsWith(" ") ? line.slice(1) : line;
      rows.push({
        old: oldLine++,
        cur: curLine++,
        type: "ctx",
        text,
      });
    }
  }
  return rows;
}

export function CodeSidePanel({ panelData, onClose }) {
  const [variant, setVariant] = useState(
    panelData?.variant || (panelData?.diff || panelData?.rawDiff ? "Diff" : "Code")
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (panelData?.variant) {
      setVariant(panelData.variant);
    } else if (panelData?.diff || panelData?.rawDiff) {
      setVariant("Diff");
    } else {
      setVariant("Code");
    }
  }, [panelData]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!panelData) return null;

  const { file = "untitled.ts", code = "", diff = null, rawDiff = null, language = null } = panelData;

  const diffRows = useMemo(() => {
    if (diff) return parseDiffRows(diff);
    if (rawDiff) return parseDiffRows(rawDiff);
    return [];
  }, [diff, rawDiff]);

  const codeLines = useMemo(() => {
    if (Array.isArray(code)) return code;
    if (typeof code === "string" && code.trim().length > 0) return code.split("\n");
    if (diffRows.length > 0) {
      return diffRows.filter((r) => r.type !== "del").map((r) => r.text);
    }
    return [];
  }, [code, diffRows]);

  const rawCodeString = useMemo(() => {
    if (typeof code === "string" && code.trim().length > 0) return code;
    return codeLines.join("\n");
  }, [code, codeLines]);

  const effectiveLang = useMemo(() => detectLanguage(file, language), [file, language]);
  const isDiff = variant === "Diff";

  const added = useMemo(() => diffRows.filter((r) => r.type === "add").length, [diffRows]);
  const removed = useMemo(() => diffRows.filter((r) => r.type === "del").length, [diffRows]);
  const hasDiffContent = diffRows.length > 0 && (added > 0 || removed > 0);

  const copy = useCallback(() => {
    const textToCopy = isDiff
      ? diffRows.map((r) => (r.type === "add" ? `+ ${r.text}` : r.type === "del" ? `- ${r.text}` : `  ${r.text}`)).join("\n")
      : rawCodeString;

    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }, [rawCodeString, isDiff, diffRows]);

  return (
    <aside
      role="region"
      aria-label="Code and Diff Inspector"
      className="oa-arrive flex h-full w-full flex-col border-l border-border/80 bg-white lg:w-[480px] xl:w-[580px] shrink-0 z-20"
    >
      {/* Flush Single Header Bar (No nested frames / codespace padding) */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-white px-3.5 sm:px-4">
        {/* Left: File name & metadata */}
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border/60 bg-secondary/60 text-foreground">
            {isDiff ? <Split className="size-3.5" /> : <FileCode className="size-3.5" />}
          </span>
          <span className="truncate font-mono text-[12.5px] font-medium text-foreground">
            {file}
          </span>
          <span className="hidden items-center rounded-md border border-border/60 bg-secondary/30 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground sm:inline-flex">
            {codeLines.length} {codeLines.length === 1 ? "line" : "lines"}
          </span>
        </div>

        {/* Right: Mode toggle, Diff stats, Copy & Close */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Mode Switcher */}
          {hasDiffContent ? (
            <div className="flex items-center rounded-full border border-border/60 bg-secondary/70 p-0.5 text-[11.5px]">
              <button
                type="button"
                onClick={() => setVariant("Code")}
                className={cn(
                  "cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-medium transition-all",
                  variant === "Code"
                    ? "bg-white text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Code
              </button>
              <button
                type="button"
                onClick={() => setVariant("Diff")}
                className={cn(
                  "cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-medium transition-all",
                  variant === "Diff"
                    ? "bg-white text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Diff
              </button>
            </div>
          ) : null}

          {/* Diff stats */}
          {isDiff && hasDiffContent ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11.5px] tabular-nums">
              <span className="font-medium text-emerald-600">+{added}</span>
              {removed > 0 ? <span className="font-medium text-rose-600">−{removed}</span> : null}
            </span>
          ) : null}

          {/* Copy Button */}
          <button
            type="button"
            aria-label="Copy code"
            onClick={copy}
            className={cn(
              "flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border/60 bg-white px-2.5 text-xs font-medium text-muted-foreground shadow-xs outline-none transition-all hover:bg-secondary hover:text-foreground active:scale-95 focus-visible:ring-2 focus-visible:ring-ring/50",
              copied && "border-emerald-200 bg-emerald-50 text-emerald-700"
            )}
          >
            {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
            <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
          </button>

          {/* Close Panel Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel (Esc)"
            title="Close panel (Esc)"
            className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-white text-muted-foreground transition-all hover:bg-secondary hover:text-foreground active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Flush Edge-to-Edge Code / Diff Content Area */}
      <div className="flex-1 overflow-y-auto overflow-x-auto bg-white font-mono text-[12.5px] leading-[1.65]">
        {isDiff && diffRows.length > 0 ? (
          <div className="relative py-2 select-text">
            {diffRows.map((r, i) => {
              const add = r.type === "add";
              const del = r.type === "del";
              return (
                <div
                  key={i}
                  className={cn(
                    "relative grid grid-cols-[34px_18px_minmax(0,1fr)] items-start px-2 py-[1px] font-mono text-[12px] leading-[1.65]",
                    add && "bg-emerald-500/[0.08]",
                    del && "bg-rose-500/[0.08]"
                  )}
                >
                  {(add || del) && (
                    <span
                      className="absolute inset-y-0 left-0 w-[3px]"
                      style={{ background: add ? "var(--green)" : HATCH }}
                    />
                  )}

                  {/* Line Number */}
                  <span
                    className={cn(
                      "select-none pr-1.5 text-right font-mono text-[11px] tabular-nums",
                      add ? "text-emerald-700 font-medium" : del ? "text-rose-700 font-medium" : "text-muted-foreground/45"
                    )}
                  >
                    {del ? r.old : r.cur ?? ""}
                  </span>

                  {/* Gutter sign */}
                  <span
                    className={cn(
                      "select-none text-center font-mono text-[11px] font-medium",
                      add ? "text-emerald-700" : del ? "text-rose-700" : "text-muted-foreground/35"
                    )}
                  >
                    {add ? "+" : del ? "−" : " "}
                  </span>

                  {/* Code Line */}
                  <code className="min-w-0 pr-3 pl-1 break-words whitespace-pre-wrap text-foreground/90 font-mono">
                    {r.text}
                  </code>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="relative">
            <SyntaxHighlighter
              language={effectiveLang}
              style={oneLight}
              showLineNumbers={true}
              lineNumberStyle={{
                minWidth: "2.4rem",
                paddingRight: "0.75rem",
                color: "var(--ink-3)",
                fontSize: "11px",
                fontFamily: "var(--font-mono), Geist Mono, ui-monospace, monospace",
                textAlign: "right",
                userSelect: "none",
                opacity: 0.6,
              }}
              customStyle={{
                margin: 0,
                padding: "0.75rem 1rem",
                background: "transparent",
                fontSize: "12.5px",
                lineHeight: "1.65",
                fontFamily: "var(--font-mono), Geist Mono, ui-monospace, monospace",
              }}
              codeTagProps={{
                style: {
                  fontFamily: "var(--font-mono), Geist Mono, ui-monospace, monospace",
                  fontSize: "12.5px",
                },
              }}
            >
              {rawCodeString || "// Empty file"}
            </SyntaxHighlighter>
          </div>
        )}
      </div>
    </aside>
  );
}

export const CodeBlock = CodeSidePanel;
