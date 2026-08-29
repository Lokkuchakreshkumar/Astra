# Astra Secure Agent Harness

A security-controlled execution layer for AI agents. Astra lets an agent
**see, think, and act** on a user's computer and enterprise data — while the
harness controls what the agent can see, which model sees it, what tools it
can use, what actions it can perform, and what data may leave the machine.

Cloud and local models are interchangeable underneath; the same agent,
tools, and policies work in both modes.

## Architecture

See `ARCHITECTURE.md` (module boundaries, trust boundaries, data-flow
diagram), `THREAT_MODEL.md` (assets/actors/threats/mitigations), and
`docs/CONTRACTS.md` (the 20 typed core contracts).

```
User → Workbench UI → Runtime → Context Firewall → Policy Engine →
Model Router → Model Gateway → Tools (fs / sandbox / browser / email /
RAG / docs / sheets) → Sandbox/Sidecars → Artifacts → Audit + Trace
```

Core invariants: every privileged action is authorized (fail closed),
untrusted content never becomes instructions, secrets never persist raw,
workspaces are hard tenant boundaries, approvals bind to exact payloads.

## Setup

Prerequisites: Node 20+, Docker (sandbox backend), tesseract + poppler-utils
(OCR/PDF), python3 + Pillow (test fixtures only).

```bash
npm ci
cp .env.example .env            # OPENROUTER_API_KEY (optional), ASTRA_LOCAL_MODELS (optional)
npx playwright install chromium # browser tool
docker pull python:3.13-slim    # code-exec sandbox image
npm run build && npm start      # http://localhost:8000/workbench
```

Environment: `OPENROUTER_API_KEY` (cloud models, optional),
`ASTRA_LOCAL_MODELS=llama3.1:8192` (local Ollama models, optional),
`OLLAMA_BASE_URL`, `HARNESS_DATA_ROOT` (default `./harness/data`),
`ASTRA_ACTOR` (default `operator`).

With no keys configured the harness still runs: tools, policy, sandbox,
documents, OCR, KB — model calls fail closed with a structured error.

## Local development

```bash
npm run dev        # dev server on :8000 (workbench at /workbench, chat at /chat)
npm test           # full vitest suite (412 tests: unit, integration, security, e2e)
npm run build      # production build
node scripts/audit-licenses.mjs   # dependency license audit
npm audit          # vulnerability audit
```

## Tests

`tests/` — 30 suites, 412 tests:

- unit: contracts, state machines, store, registry, policy rules, detectors,
  redaction, BM25, IP classifier, patch parser, IR validators
- integration: runtime↔gateway↔tools, policy→execution, KB↔ACL,
  artifact↔trace, approval↔execution, OCR/pipeline
- security (adversarial): prompt injection (direct + indirect), SSRF (live
  server), path traversal, permission bypass, sandbox limits, secret
  leakage, cross-tenant isolation, malicious documents, oversized payloads
- e2e: the five demos (browser→report, email→reply, coding agent,
  spreadsheet, cloud→local) in `tests/e2e/demos.test.js`

## Security model

See `SECURITY.md` and `THREAT_MODEL.md`. Fail closed on policy, sandbox,
approval, network, and isolation failures. Every privileged action records:
actor, workspace, session, task, policy decision, trace span, audit event.

## Deployment

`Dockerfile` (non-root, reproducible) + `docs/RELEASE_CHECKLIST.md`
(clean install, deployment procedure, known limitations). Operational
procedures in `RUNBOOK.md`. API surface in `API.md`.

## Repository layout

```
src/app/              Next.js app — /workbench (operator UI), /chat, /api/harness/*
src/lib/harness/      the harness core (contracts, runtime, models, tools,
                      policy, permissions, approvals, sandbox, net, audit,
                      trace, resources, memory, workspaces, security,
                      documents, knowledge, email, spreadsheet, artifacts)
services/             Python sidecars (document-intelligence OCR)
tests/                vitest suites (unit, integration, security, e2e)
docs/                 CONTRACTS.md, RELEASE_CHECKLIST.md, harness ledger, demos
```

License: Apache-2.0 (`LICENSE`). Dependency ledger: `DEPENDENCIES.md`.
