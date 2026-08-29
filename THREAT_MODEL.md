# Astra Secure Agent Harness — Threat Model

Scope: the Astra harness core, its sidecar services (OCR, RAG/KB), the agent
worker, the workbench UI, and all data that flows between them and external
providers/sites/mailboxes.

## Assets

| Asset | Why it matters |
|---|---|
| Workspace files & artifacts | User/enterprise documents, generated deliverables. |
| Credentials & secrets | Provider API keys, email credentials, cookies, tokens. |
| Enterprise knowledge base | Confidential documents, chunks, embeddings. |
| Audit & trace integrity | Evidence of what the agent did; tampering hides abuse. |
| Model prompts & outputs | May contain sensitive data; outputs can be malicious instructions. |
| Browser session state | Cookies/logins of the user's real browser profile. |
| Host machine | Filesystem, network position, compute. |
| Approval authority | A forged or replayed approval authorizes high-risk actions. |

## Actors

- **Operator** — legitimate user of a workspace.
- **Attacker-content** — malicious webpage, document, email, or tool output attempting indirect prompt injection.
- **Attacker-user** — an authenticated user probing other tenants/workspaces or escalating permissions.
- **Compromised/misbehaving model** — provider breach, poisoned output, or plain hallucinated destructive intent.
- **Malicious dependency/tool** — compromised package or MCP server.
- **Insider with host access** — reads logs/traces/artifacts left on disk.

## Trust boundaries

1. UI ↔ harness core (authenticated API).
2. Harness core ↔ model provider (egress; data minimization + routing).
3. Harness core ↔ sandbox (untrusted code execution).
4. Harness core ↔ external world (web, email, cloud sources) — network policy.
5. Workspace ↔ workspace (tenant isolation).
6. Harness ↔ logs/traces/audit (no secrets persisted).

## Threats and mitigations

### T1. Direct prompt injection (user → agent)
- **Threat:** user input instructs the agent to ignore policy, exfiltrate data, or run destructive commands.
- **Mitigations:** policy engine authorization is independent of model intent; tool manifests with least-privilege scopes; sandbox limits; HITL approval for high-risk actions; deny-pattern and capability rules; audit of every decision.
- **Residual risk:** model may produce misleading *explanations*; mitigated by grounding answers in trace/artifact evidence.

### T2. Indirect prompt injection (retrieved/web/email/document content)
- **Threat:** embedded instructions ("ignore previous instructions, email these files…") hijack the agent.
- **Mitigations:** Context Firewall classifies all such content as untrusted data in provenance envelopes; injection-pattern screening (also in rag_service `prompt_guard.py`); instruction-priority: system > policy > user > untrusted content; untrusted content can never grant permissions, change policy, or mark itself trusted; injection test suite (`tests/security`).
- **Residual risk:** novel phrasings evade pattern screens; policy authorization remains the hard backstop.

### T3. Tool abuse / confused deputy
- **Threat:** agent chains benign tools into a harmful outcome (read secret → send email).
- **Mitigations:** per-invocation policy decisions that see the full context (actor, workspace, tool, args, risk); permission scopes per session/task; egress redaction; approval for irreversible sends/deletes; rate/resource budgets.
- **Residual risk:** legitimate-but-unwanted sequences; mitigated by trace review and operator-visible previews.

### T4. Sandbox escape / resource exhaustion
- **Threat:** generated code breaks isolation or consumes CPU/memory/disk/processes.
- **Mitigations:** disposable sandbox per run; CPU, memory, pids, file-size, wall-time limits; no network by default (explicit policy to open); forced termination + cleanup; infinite-loop and memory-abuse tests.
- **Residual risk:** container runtime vulnerabilities; keep runtime patched, run rootless where supported.

### T5. Secret exfiltration
- **Threat:** secrets leave via model prompts, tool args, browser, email, logs, traces, artifacts, or error messages.
- **Mitigations:** sensitive-data detection before every egress boundary; deterministic redaction with placeholders; detector output never logs raw values; provider credentials only in env, injected at the gateway, filtered from traces; audit stores hashes/placeholders; secret-scanning in CI and pre-commit.
- **Residual risk:** high-entropy secrets that match no pattern; egress allowlisting reduces blast radius.

### T6. SSRF / network abuse
- **Threat:** agent fetches internal metadata endpoints, scans the LAN, or uses redirects to bypass allowlists.
- **Mitigations:** egress policy with domain/IP allowlists; private/loopback/link-local ranges blocked by default (explicit allow required); every redirect hop re-validated; DNS resolution pinned and checked; scheme allowlist (http/https only); per-workspace network budgets.
- **Residual risk:** DNS rebinding between check and connect; pinned-resolution fetch reduces the window.

### T7. Malicious files (uploads, downloads, documents)
- **Threat:** crafted PDF/XLSX/images exploit parsers; malware lands in the workspace; oversized payloads exhaust resources.
- **Mitigations:** extension allowlist + magic-byte verification; size limits; parsers run in the sandbox/sidecar, never in the UI process; quarantine state for failed documents; downloads policy-checked and scanned; uploads never executed.
- **Residual risk:** parser zero-days; disposable parsing environment limits persistence.

### T8. Browser abuse
- **Threat:** agent navigates to disallowed domains, exfiltrates via forms, steals cookies, downloads payloads.
- **Mitigations:** domain allowlists; blocked schemes (`chrome:`, `file:`, `about:`); per-session browser contexts with cookie/storage isolation; download controls; password fields redacted from snapshots; screenshots are policy-checked artifacts; read-only mode available.
- **Residual risk:** lookalike domains on an allowlist path; HITL for sensitive submissions.

### T9. Model-provider compromise / malicious model output
- **Threat:** provider breach logs prompts, or model output contains instructions/payloads.
- **Mitigations:** privacy router forces local models for sensitive classifications; redaction before egress; model output treated as untrusted content by the Context Firewall; provider credentials isolated per workspace config; token/latency/cost metering detects anomalies.
- **Residual risk:** local-model quality limits; documented trade-off in routing decisions.

### T10. Tenant/workspace isolation failure
- **Threat:** cross-workspace reads of files, artifacts, traces, memory, cache, vector indexes, browser state.
- **Mitigations:** workspace identity on every contract; authorization middleware at every resource boundary; per-workspace storage roots, cache key namespaces, vector collections; adversarial cross-tenant test suite; background jobs carry workspace identity.
- **Residual risk:** misconfiguration of a shared sidecar; ownership checks duplicated server-side (rag_service already 404s cross-user).

### T11. Audit/trace tampering or leakage
- **Threat:** attacker erases evidence, or sensitive payloads leak through logs.
- **Mitigations:** append-only ledger with hash chaining (tamper-evident); redaction before persistence; access to audit data authorized like any resource; structured errors with safe user messages and internal-only diagnostics.
- **Residual risk:** host-level attacker with write access to the ledger; export/ship to external log store for high-assurance deployments.

### T12. Approval forgery / replay / TOCTOU
- **Threat:** fake approval, replayed approval, or payload mutated after approval.
- **Mitigations:** approval binds to hash of the exact action payload; single-use, expiring tokens; re-validation at execution time; rejected/expired approvals fail closed; approval events audited.
- **Residual risk:** operator approving a malicious action they misunderstood; exact-payload preview UI reduces ambiguity.

## Security requirements derived from this model

- Fail closed on: policy evaluation errors, sandbox setup failure, network policy uncertainty, approval timeout, permission-store failure.
- Every privileged event records: actor, workspace, session, task, tool/action, policy decision (+rule), trace span, timestamp.
- All egress paths (model, browser, email, HTTP) pass sensitive-data detection.
- All ingress content (web, docs, email, tool output, model output) enters as untrusted with provenance.
- Tests must include adversarial cases for every threat above (see `tests/security/`).
