"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/oa/reveal";
import { SquircleSurface } from "@/components/oa/squircle-card";

const FAQ_ITEMS = [
  {
    q: "Do I need cloud API keys to run sovereign local mode?",
    a: "No. In sovereign local mode, Astra connects directly to your on-premise vLLM, Ollama, or local llama.cpp endpoints. All reasoning, perception, OCR, and vector RAG execute purely within your local GPU memory without outbound internet connectivity.",
  },
  {
    q: "Can I self-host Astra air-gapped without internet access?",
    a: "Yes. Astra is built specifically for air-gapped enclaves. The entire harness—including the local ONNX OCR model, NER secret regex engine, tool sandboxes, and SHA-256 audit ledger—can be packaged into a single container image that requires 0 bytes of external network egress.",
  },
  {
    q: "What happens when an agent tries to read a .env file or API key?",
    a: "The Context Firewall intercepts the filesystem read before the file bytes enter the agent context window. If the target file matches restricted secret patterns (e.g. .env, id_rsa, *.pem), Astra blocks the read or substitutes sanitized dummy values, recording a policy alert in the audit ledger.",
  },
  {
    q: "Why do local open-weight models perform safely under Astra?",
    a: "Because safety in Astra is enforced deterministically by the harness, not by trusting the model to self-regulate. Even if a local model hallucinates or is prompted adversarially, the harness sandbox restricts tool permissions, validates file paths, and sanitizes output payloads at the runtime boundary.",
  },
  {
    q: "Is there a free open-source edition?",
    a: "Yes. The core Astra harness runtime, SDK, and local sandbox adapters are 100% open source under the MIT license. You can embed it in any agent framework without commercial lock-in.",
  },
  {
    q: "How does the cryptographic audit ledger work?",
    a: "Every single state transition—from incoming user prompt to sanitized visual frame, model thought token, tool execution return, and final file diff—is recorded as a block in a SHA-256 Merkle chain. This provides forensic time-travel replay and verifiable compliance for SOC2 and HIPAA.",
  },
  {
    q: "Will the harness slow down agent execution?",
    a: "No. The on-device Context Firewall and policy evaluation engines are optimized with native C++/Rust bindings and local ONNX runtimes, completing token sanitization and rule checks in under 1.2 milliseconds.",
  },
];

export function FAQ() {
  const [openIndex, setOpenIndex] = React.useState(null);

  const toggle = (idx) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24 border-t border-border">
      {/* Headline matching Screenshot 2 */}
      <Reveal delay={80} className="text-center max-w-2xl mx-auto mb-10">
        <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-4xl">
          Fair questions,{" "}
          <span className="text-muted-foreground font-normal">straight answers.</span>
        </h2>
      </Reveal>

      {/* Accordion Container matching Screenshot 2 */}
      <Reveal delay={160} className="max-w-3xl mx-auto">
        <SquircleSurface className="border border-border bg-white p-2 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] divide-y divide-border/60">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q} className="py-3 px-3 sm:px-4">
                <button
                  type="button"
                  onClick={() => toggle(idx)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-lg py-1"
                >
                  <span className="text-xs sm:text-sm font-medium text-foreground">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`size-4 text-muted-foreground shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-primary" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="mt-2 text-xs leading-6 text-muted-foreground pr-6">
                    {item.a}
                  </div>
                ) : null}
              </div>
            );
          })}
        </SquircleSurface>
      </Reveal>
    </section>
  );
}
