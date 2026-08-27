"use client";

import * as React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Check, Copy, PanelRight } from "lucide-react";

/**
 * Astra Markdown — the Fascinity renderer rebuilt on the OA ink system.
 * Light surfaces, one accent, dark-ink code plates with an honest copy button.
 * Memoized: completed messages never re-parse while the composer re-renders.
 */
export const Markdown = React.memo(function Markdown({ content, streaming = false, onOpenCode }) {
  return (
    <div className="w-full min-w-0 wrap-break-word text-[15px] leading-7 text-foreground/90">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // A fenced block arrives as <pre><code className="language-x">…</code></pre>.
          // Render it straight from the child's props — v10 no longer passes `inline`.
          pre({ children }) {
            const codeEl = React.Children.toArray(children)[0];
            if (React.isValidElement(codeEl) && codeEl.props) {
              const { className, children: code } = codeEl.props;
              const language = /language-(\w+)/.exec(className || "")?.[1] ?? "";
              return (
                <CodeBlock
                  language={language}
                  value={String(code).replace(/\n$/, "")}
                  onOpenCode={onOpenCode}
                />
              );
            }
            return (
              <pre className="my-4 overflow-x-auto rounded-2xl bg-[#1f1f1f] p-4 text-[13px] text-white/90">
                {children}
              </pre>
            );
          },
          // Only inline code reaches this renderer (blocks are consumed by `pre` above).
          code({ children }) {
            return (
              <code className="rounded-md border border-border/70 bg-black/[0.045] px-1.5 py-0.5 font-mono text-[0.82em] font-normal text-foreground">
                {children}
              </code>
            );
          },
          table({ children }) {
            return (
              <div className="my-5 w-full overflow-x-auto rounded-2xl border border-border bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <table className="w-full border-collapse text-left text-[13px] [&_tr:last-child_td]:border-b-0">
                  {children}
                </table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-black/[0.03] text-foreground">{children}</thead>;
          },
          th({ children }) {
            return (
              <th className="border-b border-r border-border px-4 py-2.5 font-medium whitespace-nowrap last:border-r-0">
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td className="border-b border-r border-border/70 px-4 py-2.5 align-top last:border-r-0">
                {children}
              </td>
            );
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-normal text-primary underline decoration-primary/30 underline-offset-[3px] transition-colors hover:decoration-primary"
              >
                {children}
              </a>
            );
          },
          h1({ children }) {
            return <h1 className="mt-7 mb-3 text-xl font-medium tracking-tight text-foreground first:mt-0">{children}</h1>;
          },
          h2({ children }) {
            return <h2 className="mt-6 mb-2.5 text-lg font-medium tracking-tight text-foreground first:mt-0">{children}</h2>;
          },
          h3({ children }) {
            return <h3 className="mt-5 mb-2 text-base font-medium text-foreground first:mt-0">{children}</h3>;
          },
          h4({ children }) {
            return <h4 className="mt-4 mb-1.5 text-[15px] font-medium text-foreground first:mt-0">{children}</h4>;
          },
          ul({ children }) {
            return <ul className="my-3 list-disc space-y-1.5 pl-5 [&_li::marker]:text-ink/35">{children}</ul>;
          },
          ol({ children }) {
            return <ol className="my-3 list-decimal space-y-1.5 pl-5 [&_li::marker]:text-ink/35">{children}</ol>;
          },
          li({ children }) {
            return <li className="pl-1 leading-7">{children}</li>;
          },
          p({ children }) {
            return <p className="my-3 first:mt-0 last:mb-0">{children}</p>;
          },
          strong({ children }) {
            return <strong className="font-medium text-foreground">{children}</strong>;
          },
          blockquote({ children }) {
            return (
              <blockquote className="my-4 rounded-r-xl border-l-2 border-primary/40 bg-primary/[0.045] px-4 py-2.5 text-muted-foreground [&_p]:my-1">
                {children}
              </blockquote>
            );
          },
          hr() {
            return <hr className="my-6 border-border" />;
          },
        }}
      >
        {streaming ? closeDanglingFence(content) : content}
      </ReactMarkdown>
      {streaming ? (
        <span className="mt-1.5 inline-block size-2 rounded-full bg-primary/70 animate-pulse" aria-label="Generating" />
      ) : null}
    </div>
  );
});

// While tokens are arriving, an opening ``` may lack its closer — append one so
// the half-written block renders as code instead of flickering as prose.
function closeDanglingFence(text) {
  const fences = text.match(/```/g);
  return fences && fences.length % 2 === 1 ? text + "\n```" : text;
}

function CodeBlock({ language, value, onOpenCode }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable (non-secure context) — leave state untouched
    }
  };

  return (
    <div className="my-4 w-full overflow-hidden rounded-2xl border border-black/50 bg-[#1f1f1f] shadow-[0_1px_2px_rgba(0,0,0,0.25),0_16px_40px_rgba(0,0,0,0.18)]">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.035] px-4 py-2">
        <span className="font-mono text-[11px] lowercase tracking-wide text-white/45">
          {language || "text"}
        </span>
        <div className="flex items-center gap-1.5">
          {onOpenCode ? (
            <button
              type="button"
              onClick={() =>
                onOpenCode({
                  file: `snippet.${language || "ts"}`,
                  code: value,
                  variant: "Code",
                  language,
                })
              }
              title="Inspect in side panel"
              className="flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] text-white/45 outline-none transition-colors hover:bg-white/[0.06] hover:text-white/85 focus-visible:ring-2 focus-visible:ring-white/30"
            >
              <PanelRight className="size-3.5" />
              <span>inspect</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleCopy}
            className="flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[11px] text-white/45 outline-none transition-colors hover:bg-white/[0.06] hover:text-white/85 focus-visible:ring-2 focus-visible:ring-white/30"
          >
            {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
            {copied ? "copied" : "copy"}
          </button>
        </div>
      </div>
      <SyntaxHighlighter
        language={language || "text"}
        style={vscDarkPlus}
        customStyle={{
          margin: 0,
          padding: "0.9rem 1.1rem 1.1rem",
          background: "transparent",
          fontSize: "13px",
          lineHeight: "1.7",
        }}
        codeTagProps={{ style: { fontFamily: "var(--font-mono), ui-monospace, monospace" } }}
      >
        {value}
      </SyntaxHighlighter>
    </div>
  );
}
