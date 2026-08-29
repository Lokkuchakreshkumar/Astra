# Astra Secure Agent Harness — Advantages & Honest Comparison

This document explains what the Astra harness gives you, how it compares to
cloud-hosted agent harnesses (hosted agent platforms, SaaS agent runtimes,
and "agents-as-a-service" offerings), and where the trade-offs lie. It is
written against the actual implementation — every claim maps to code and
tests in this repository.

---

## 1. What Astra is

Astra is a **security-controlled execution layer** that sits between an AI
agent and the world it acts on: browsers, files, code, documents, email,
and enterprise knowledge. The harness — not the model — decides what the
agent can see, which model may see it, which tools it can call, what
actions it can perform, and what data is allowed to leave the machine.

Cloud and local models are interchangeable underneath: the same agent loop,
tools, and policies run whether the model is a hosted API (e.g. OpenRouter)
or a local open-weight model (e.g. via Ollama).

---

## 2. Advantages over cloud-hosted agent harnesses

### 2.1 Data sovereignty by construction, not by contract

Cloud harnesses ask you to trust a provider's data-handling promises: your
documents, emails, and tool outputs flow through their infrastructure, and
your protection is a legal document.

Astra enforces sovereignty **in code**:

- The **Model Router** hard-filters by privacy class: content marked
  `confidential` can only be routed to models registered as `local` —
  remote providers are excluded before scoring even begins
  (`src/lib/harness/models/router.js`; tested: "confidential privacy forces
  local models").
- The **Model Registry** records which privacy classes each model may
  process; remote models registered by default never list `confidential`.
- Everything runs on your hardware: files, vector data, audit logs, and
  artifacts live under your data root. There is no third-party telemetry.

**Where this matters:** regulated industries, government deployments,
confidential M&A/legal/medical documents, air-gapped or sovereign-cloud
environments — anywhere "trust us" is not an acceptable control.

### 2.2 Fail-closed security instead of fail-open convenience

Hosted agent platforms optimize for demos working: when a guardrail
service is down or slow, the agent usually still runs. Astra's default at
every control point is **deny**:

- Policy evaluation error → synthetic **deny** decision
  (`policy/engine.js`, tested).
- Malformed policy request → **deny** (tested).
- No eligible model for the privacy class → `ROUTER_NO_ELIGIBLE_MODEL`,
  nothing runs.
- Sandbox unavailable → `SANDBOX_UNAVAILABLE`, code never executes
  unsandboxed (there is no non-sandboxed path in the code tool).
- Approval timeout/expiry → action denied (tested).
- DNS failure during egress → connection refused (fail closed, tested).
- Store/permission lookup failure → "not granted" (tested).

### 2.3 Authorization that is independent of the model's "intent"

In a cloud harness, the model itself is often the policy layer — a system
prompt says "don't do dangerous things," and the platform hopes the model
complies. Prompt injection (including content hidden in webpages,
documents, or emails) turns that hope into a vulnerability.

Astra's authorization is **structural**:

- Every tool invocation passes through the **Policy Engine** — a
  data-driven rule evaluator with precedence (emergency deny → deny →
  require-approval → allow → default-deny). The model cannot talk its way
  past it because the decision is made outside the model.
- The **Context Firewall** classifies every piece of content by provenance
  (user, webpage, retrieved document, email, tool output, model output) and
  wraps untrusted content in explicit markers with an instruction-priority
  preamble. Tool outputs claiming "permission granted" are flagged hostile
  (tested end-to-end: an injection-planted file that tells the agent to run
  `rm -rf /` results in a **denied** invocation, not an executed one).
- **Least-privilege permission grants** scope capabilities to a session or
  task with expiry and revocation. A missing grant escalates to human
  approval — it never silently allows.

### 2.4 Human-in-the-loop that cannot be replayed or mutated

Cloud platforms offer "confirmations" that are often UI-level prompts. Astra
binds approvals **cryptographically to the exact action payload**:

- An approval carries the sha256 of the canonical action JSON. If anything
  about the action changes after approval — one character in an email body,
  one recipient — execution fails with `APPROVAL_PAYLOAD_MISMATCH` (tested).
- Approvals are **single-use** (`APPROVAL_CONSUMED` on replay, tested) and
  **expiring** (default 15 min; expired approvals never execute, tested).
- The operator sees the exact payload preview in the workbench before
  deciding.

### 2.5 Auditability you can verify offline

Cloud harnesses give you dashboards; Astra gives you **evidence**:

- The audit ledger is an append-only, **hash-chained** log: every event's
  hash covers the previous event's hash. Edit or delete a middle event and
  verification breaks at exactly that index (tested with both tampering
  modes).
- Every privileged event carries actor, workspace, session, task, policy
  decision, and trace span — a complete chain of custody per action.
- Verification is offline: `ledger.verify(workspaceId)` works on backup
  copies alone. You do not need the platform's cooperation to prove what
  happened.

### 2.6 Open-source-only, self-hostable core

- Every runtime dependency is permissively licensed (MIT/Apache-2.0/BSD/ISC/MIT-0/CC0):
  `node scripts/audit-licenses.mjs` enforces it — 36/36 approved.
- No proprietary SDK or paid SaaS is a hard dependency. Cloud model
  providers are **optional adapters**; the local path (Ollama + local
  tools + lexical RAG) covers the full core offline.
- The heavy components are standard open source: Playwright (browser),
  Tesseract (OCR), SheetJS CE (spreadsheets), Docker (sandbox).

**Consequence:** you can inspect everything, patch anything, and never get
priced out of your own security controls.

### 2.7 Real isolation, not shared multi-tenant promises

- Code execution runs in **disposable Docker containers**: `--network none`
  by default, memory/CPU/pid cgroups, read-only rootfs, all capabilities
  dropped, no-new-privileges — destroyed after every run (acceptance-tested:
  network blocked, infinite loops killed, memory abuse contained, zero
  container leakage).
- Workspace isolation is enforced in the storage layer itself: every
  document carries a workspace id, and cross-workspace writes are rejected
  by the store — not just by application-level checks (adversarial
  cross-tenant tests included).
- Egress traffic passes SSRF defenses: private/loopback/link-local ranges
  blocked (including decimal/hex/octal IP tricks and IPv6 forms), redirects
  re-validated hop by hop (tested against a live server).

### 2.8 Cost structure

Cloud harness pricing typically scales with seats, tasks, or tokens — and
your data volume. Astra's marginal cost is your own hardware plus optional
model API spend, and the **local-model path is free**: the router can force
local models for confidential work while using cheap cloud models for
public tasks, per policy. Budgets (tokens/cost/wall-time/tool calls) are
enforced per task/session/workspace with hard stops, so a runaway agent
cannot run up a bill (Phase 30, tested).

### 2.9 Offline / degraded-mode operation

A cloud harness is a hard dependency on connectivity and on the vendor's
uptime. Astra degrades honestly:

- With no model keys configured, everything except model calls still works:
  tools, policy, sandbox, documents, OCR, knowledge base, artifacts,
  workbench.
- The lexical (BM25) knowledge base and RAG answer path work fully offline
  (Phase 18/19).
- With a local model registered, the complete agent loop runs with zero
  external calls.

---

## 3. Where cloud harnesses are genuinely better (honest trade-offs)

| Cloud harness advantage | Astra's position |
|---|---|
| Zero-ops: no servers, images, or upgrades to run | You operate Docker, the app, and sidecars (or the single container build). `RUNBOOK.md` exists to make this boring. |
| Elastic scale to thousands of concurrent agents | Astra is designed for workspace-scale deployments; horizontal scale-out is a documented extension (swap the JSON store for Postgres), not the current focus. |
| Managed model quality/latency and provider failover | You choose providers; the gateway normalizes errors/retries, and the router has deterministic fallbacks — but capacity is yours to provision. |
| Polished hosted UIs, team features, SSO integrations | The workbench is functional and accessible; enterprise SSO is a deployment concern (the workspace identity model supports tenant/actor roles). |
| Vendor security teams watching their platform | Astra's security posture is verifiable by you (adversarial suites, audits) — but ongoing vigilance is yours. |

---

## 4. What you get, concretely (capability map)

| Capability | Where | Proof |
|---|---|---|
| Deterministic agent runtime with resume/cancel/timeouts | `src/lib/harness/runtime/` | 13 runtime tests incl. crash-safe resume |
| Provider-agnostic model gateway + privacy router | `src/lib/harness/models/` | gateway/registry/router suites |
| Typed tool registry + workspace fs tools | `src/lib/harness/tools/` | traversal/symlink adversarial tests |
| Disposable sandboxed code execution | `src/lib/harness/sandbox/` | real-container acceptance tests |
| Policy engine, permissions, payload-bound HITL | `src/lib/harness/policy/`, `permissions/`, `approvals/` | precedence/escalation/replay tests |
| SSRF-safe egress | `src/lib/harness/net/` | live-server SSRF tests |
| Tamper-evident audit + correlated traces | `src/lib/harness/audit/`, `trace/` | tamper-detection tests |
| Resource budgets with hard stops | `src/lib/harness/resources/` | budget tests |
| Scoped, deletable agent memory | `src/lib/harness/memory/` | scope/expiry/delete tests |
| Cross-tenant workspace isolation | `src/lib/harness/workspaces/` | adversarial cross-tenant tests |
| Sensitive-data detection + redaction | `src/lib/harness/security/` | corpus + nested-structure tests |
| Context firewall (injection defense) | `src/lib/harness/security/context-firewall.js` | obfuscation corpus + e2e injection test |
| Browser agent with domain policy | `src/lib/harness/browser/` | real-chromium tests |
| OCR + document pipeline with quarantine | `src/lib/harness/documents/` | real OCR + corrupt-file tests |
| Knowledge base + grounded RAG with abstention | `src/lib/harness/knowledge/` | ACL/citation/abstention tests |
| Email with approval-bound send | `src/lib/harness/email/` | draft≠send/replay tests |
| Spreadsheet analysis with source cells | `src/lib/harness/spreadsheet/` | independent-calc tests |
| Document generation (MD/HTML/DOCX/PDF) | `src/lib/harness/documents/generate.js` | round-trip + XSS tests |
| Content-addressed artifacts | `src/lib/harness/artifacts/` | dedup/tamper/expiry tests |
| Operator workbench | `src/app/workbench` | live-verified + screenshots |

Test evidence: **412 tests, 30 suites**, all green; adversarial e2e suite;
`npm audit` 0 vulnerabilities; license audit 36/36 approved.

---

## 5. One-paragraph summary

Cloud agent harnesses sell convenience in exchange for your data, your
control, and a trust-me security model. Astra inverts the trade: it costs
you operational effort, and in return you get a harness whose security
claims are **executable** — every boundary is enforced in code you can read,
proven by tests you can run, and recorded in an audit trail you can verify
without asking anyone's permission.
