# Astra Secure Agent Harness — Architecture

**Product name:** Astra Secure Agent Harness ("Astra" for short).

## Canonical terminology

| Term | Meaning |
|---|---|
| **Harness** | The security-controlled execution layer around the agent. Owns policy, permissions, sandboxing, audit, trace. |
| **Runtime** | The deterministic event loop that drives agent turns and durable task state (`src/lib/harness/runtime`). |
| **Workspace** | An isolated tenant boundary. All files, artifacts, memory, traces, and sessions belong to exactly one workspace. |
| **Session** | A conversation context inside a workspace. Sessions contain tasks. |
| **Task** | One unit of agent work with a state machine, budget, and trace. |
| **Agent loop** | model → context firewall → policy → tools → observe → repeat. |
| **Model Gateway** | Provider-agnostic model interface (chat, tools, streaming, embeddings, vision). |
| **Model Router** | Policy-aware selection among registered models (local vs remote, capability, cost, privacy). |
| **Tool Registry** | Typed manifests: schema, risk, permissions, timeout, network needs, audit metadata. |
| **Policy Engine** | Central allow / deny / require-approval decision point for every privileged action. |
| **Context Firewall** | Provenance-aware content classification that stops untrusted content from becoming instructions. |
| **Trace** | Operator-visible execution timeline (no secrets, no hidden chain-of-thought persisted). |
| **Audit** | Tamper-evident security ledger of privileged events. |
| **Artifact** | Content-addressed, versioned output file linked to its originating task/step. |
| **HITL** | Human-in-the-loop approval bound to one exact action payload. |

## Security promise

> Astra lets an AI agent see, think, and act on a user's computer and enterprise data **only** within explicit, least-privilege boundaries: every model call is routed by policy, every tool call is authorized before execution, untrusted content is firewalled from instructions, code runs in a disposable sandbox, sensitive data is detected and redacted before it can leave the machine, high-risk actions stop for human approval, and every privileged action leaves a correlated audit and trace record. When any security control cannot be evaluated, Astra **fails closed** — the action does not happen.

## System context

```
                         ┌──────────────────────────────────────────────┐
                         │                OPERATOR UI                    │
                         │  Next.js workbench (sessions, tasks, trace,   │
                         │  approvals, artifacts, policies, models)      │
                         └───────────────────┬──────────────────────────┘
                                             │ HTTPS / SSE
   trust boundary ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─│─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
                                             ▼
┌─────────────────────────── HARNESS CORE (Node, src/lib/harness) ───────────────────────────┐
│                                                                                            │
│   ┌────────────┐   ┌───────────────┐   ┌─────────────┐   ┌─────────────┐   ┌───────────┐  │
│   │  Runtime   │──▶│ Context       │──▶│ Policy      │──▶│ Permissions │──▶│ Approval  │  │
│   │  (state    │   │ Firewall      │   │ Engine      │   │ (scopes,    │   │ (HITL)    │  │
│   │   machine) │   └───────────────┘   │ (fail       │   │  grants,    │   └───────────┘  │
│   └─────┬──────┘                       │  closed)    │   │  expiry)    │                  │
│         │                              └─────────────┘   └─────────────┘                  │
│         ▼                                                                                  │
│   ┌────────────┐   ┌───────────────┐   ┌─────────────┐   ┌─────────────────────────────┐  │
│   │   Model    │──▶│    Model      │──▶│    Tool     │──▶│  Tools: fs / code-sandbox / │  │
│   │   Router   │   │   Gateway     │   │  Registry   │   │  browser / email / RAG /    │  │
│   │ (privacy,  │   │ (providers,   │   │ (manifests, │   │  docs / sheets / OCR …      │  │
│   │  capability│   │  streaming,   │   │  validation)│   └──────────────┬──────────────┘  │
│   │  fallback) │   │  quotas)      │   └─────────────┘                  │                 │
│   └────────────┘   └───────┬───────┘                                    ▼                 │
│                            │                                   ┌─────────────────┐        │
│                            │                                   │  Sandbox (isolated,      │
│                            │                                   │  resource-limited,       │
│                            │                                   │  disposable exec env)    │
│                            │                                   └─────────────────┘        │
│   ┌────────────────────────┴───────────────────────────────────────────────────────────┐  │
│   │  Cross-cutting: Audit ledger · Trace spans · Resource budgets · Memory · Artifacts │  │
│   └────────────────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────┬───────────────────────────────────────────────────┘
   trust boundary ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─│─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
                                         ▼
        ┌────────────────────┬─────────────────────┬──────────────────────┐
        │ Model providers    │ Sidecar services    │ External world       │
        │ local (Ollama) /   │ Python: OCR, RAG/   │ web (allowlisted),   │
        │ remote (OpenRouter)│ KB (rag_service)    │ email (IMAP/SMTP),   │
        └────────────────────┴─────────────────────┴ cloud sources        │
```

## Data-flow diagram

```mermaid
flowchart TD
    U[User] -->|task + attachments| UI[Workbench UI]
    UI -->|POST /api/agent/tasks| ORCH[Runtime / Orchestrator]
    ORCH -->|PolicyRequest: create task| POL{Policy Engine}
    POL -->|deny| REJ[structured error]
    ORCH --> CFW[Context Firewall]
    CFW -->|trusted instructions + quarantined untrusted content| MR[Model Router]
    MR -->|routing decision logged| MG[Model Gateway]
    MG -->|normalized ModelRequest| PROV[Provider: local or remote]
    PROV -->|ModelResponse + tool calls| ORCH
    ORCH -->|ToolInvocation| TR[Tool Registry]
    TR -->|validate manifest + schema| POL
    POL -->|allow / deny / require_approval| GATE{Decision}
    GATE -->|require_approval| HITL[Human approval UI]
    HITL -->|approved exact payload| EXEC[Tool execution]
    GATE -->|allow| EXEC
    EXEC --> SBX[Sandbox / sidecar service]
    SBX --> OBS[Observation: untrusted content]
    OBS --> CFW
    EXEC --> ART[Artifacts: content-addressed store]
    ORCH --> TRC[Trace spans]
    POL --> AUD[Audit ledger]
    EXEC --> AUD
    HITL --> AUD
    MG --> AUD
    TRC --> UI
    ART --> UI
```

## Module boundaries

| Module | Path | Responsibility |
|---|---|---|
| Contracts | `src/lib/harness/contracts/` | Zod schemas + types for the 20 core contracts. Single source of truth. |
| Runtime | `src/lib/harness/runtime/` | Task/session state machines, event loop, cancellation, resume, retries. |
| Model Gateway | `src/lib/harness/models/` | Normalized request/response, provider adapters (OpenRouter, Ollama), streaming, retries, quotas. |
| Model Registry | `src/lib/harness/models/registry.js` | Capability-aware model inventory, health checks, validation. |
| Model Router | `src/lib/harness/models/router.js` | Deterministic scoring: capability, privacy, cost, latency, fallback. |
| Tool Registry | `src/lib/harness/tools/registry.js` | Tool manifests, discovery, versioning, JSON-schema validation. |
| FS tools | `src/lib/harness/tools/fs.js` | Workspace-rooted file ops, traversal/symlink defense, limits. |
| Sandbox | `src/lib/harness/sandbox/` | Isolated code execution, resource limits, cleanup. |
| Policy Engine | `src/lib/harness/policy/` | Rules, precedence, deny/allow/require-approval, emergency deny. |
| Permissions | `src/lib/harness/permissions/` | Scopes, grants, escalation, revocation, expiry. |
| Approvals | `src/lib/harness/approvals/` | HITL requests bound to exact payloads, expiry, UI endpoints. |
| Network | `src/lib/harness/net/` | Egress policy, SSRF defense, redirect checking, secure fetch. |
| Audit | `src/lib/harness/audit/` | Append-only tamper-evident ledger, correlation IDs, redaction. |
| Trace | `src/lib/harness/trace/` | Span model, instrumentation, correlation, UI feed. |
| Resources | `src/lib/harness/resources/` | Budgets, metering, hard limits, soft warnings. |
| Memory | `src/lib/harness/memory/` | Session + long-term memory, provenance, deletion. |
| Workspaces | `src/lib/harness/workspaces/` | Tenant identity, storage isolation, authorization middleware. |
| Security | `src/lib/harness/security/` | Sensitive-data detection, redaction, context firewall. |
| Documents | `src/lib/harness/documents/` | Ingestion pipeline, OCR client, multimodal, doc generation. |
| Knowledge | `src/lib/harness/knowledge/` | KB metadata + RAG client over the `astra/rag_service` sidecar. |
| Email | `src/lib/harness/email/` | Provider adapters (IMAP/SMTP), draft/send with approval. |
| Browser | `src/lib/harness/browser/` | Playwright/CDP control, domain policy, session lifecycle. |
| Artifacts | `src/lib/harness/artifacts/` | Content-addressed store, versioning, retention. |
| UI | `src/app`, `src/components` | Workbench, approval UI, trace viewer, model selector. |
| OCR service | `services/document-intelligence/` | Tesseract-based OCR sidecar (Python). |
| RAG service | `../astra/rag_service/` | FastAPI RAG/KB/spreadsheet/browser-CDP sidecar (Python). |

## Key invariants

1. **All privileged actions cross the Policy Engine.** No tool executes without a `PolicyDecision`; deny-by-default when evaluation errors.
2. **Every privileged event carries** actor, workspace, session, task, policy decision, trace span, and audit event.
3. **Untrusted content never becomes instructions.** Webpages, documents, emails, tool output, and model output are quarantined by the Context Firewall with provenance envelopes.
4. **Secrets never cross boundaries raw.** Detection + redaction run before model egress, logging, tracing, or artifact storage; redacted audit metadata never contains the secret value.
5. **Workspaces are hard boundaries.** Storage keys, cache keys, vector indexes, sessions, artifacts, and browser state are namespaced per workspace and enforced at every resource boundary.
6. **Sandbox is disposable.** Code execution gets CPU/memory/wall-time/network limits and is destroyed after the run.
7. **Approvals bind to exact payloads.** An approved action cannot be mutated before execution; expiry and rejection fail closed.
8. **Open-source core.** No proprietary SDK or paid SaaS as a hard dependency; cloud providers are optional adapters, local models cover the sovereign path.

## Interfaces between processes

- **UI ↔ Harness core:** Next.js route handlers under `src/app/api/harness/*` (REST + SSE), typed by the contracts, validated with Zod on both ingress and egress.
- **Harness ↔ agent worker:** JSONL over stdio (`harness/python/agent_worker.py`), policy-check round-trip, display-only thought channel, fail-closed on timeout.
- **Harness ↔ RAG sidecar:** HTTP (`astra/rag_service` :8100), `X-API-Key` + workspace-scoped user id; ownership enforced server-side.
- **Harness ↔ OCR sidecar:** local process/HTTP (`services/document-intelligence`).
- **Harness ↔ model providers:** Model Gateway adapters only; provider credentials live in env, never in prompts/traces.

## Technology choices (open-source only)

- Next.js 16 / React 19 (existing UI), Tailwind 4, Zod for contract validation, Vitest for tests.
- Node 20 for the harness core (same process as the UI server; extractable later).
- Python sidecars kept where they are strong: OCR (Tesseract), RAG (FastAPI + RAGFlow or fake provider), spreadsheet (pandas/openpyxl via sidecar).
- Playwright (Apache-2.0) for browser automation; CDP attach for user-profile browsing via the sidecar.
- Ollama (MIT) for local model serving; OpenRouter as optional remote provider.
- SQLite/JSONL for local-first persistence (upgrade path: PostgreSQL).

Every dependency is recorded in `DEPENDENCIES.md` with version, purpose, repository, license, and runtime-criticality before use.
