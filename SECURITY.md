# Security Policy

## Reporting a vulnerability

Report security issues privately to the maintainers (repository owner).
Do NOT open public issues for vulnerabilities. Include: affected component,
reproduction steps, impact, and any suggested mitigation. We aim to
acknowledge within 72 hours.

## Security model summary

Astra is a security-controlled execution layer for AI agents. The enforced
invariants (see `ARCHITECTURE.md` and `THREAT_MODEL.md`):

1. **Fail closed everywhere** — policy, sandbox, approval, network, and
   isolation failures deny the action. Evaluation errors produce denials.
2. **Every privileged action is authorized** — no tool executes without a
   PolicyDecision; high/critical risk requires a human approval bound to
   the exact payload (sha256, single-use, expiring).
3. **Untrusted content is firewalled** — webpages, documents, emails, tool
   output, and model output are wrapped and screened; they cannot override
   instructions, grant permissions, or change policy.
4. **Secrets never persist raw** — detection + deterministic redaction run
   before model egress, logs, traces, artifacts, and error messages.
5. **Sandboxed execution** — code runs in disposable containers
   (network-none default, resource cgroups, read-only rootfs) or, as a
   fallback, prlimit-contained processes with honest capability flags.
6. **Workspace isolation** — storage, cache, sessions, artifacts, memory,
   and vector data are scoped per workspace and enforced at every boundary.
7. **Egress control** — outbound requests pass domain/IP allowlists with
   SSRF defenses (private ranges blocked, redirects re-validated).

## Supported versions

| Version | Supported |
|---|---|
| 0.1.x (current main) | yes |

## Hardening notes for operators

- Run the app as a non-root user; keep the Docker socket rootless where
  possible (the sandbox drops all capabilities and sets no-new-privileges).
- Provider credentials belong in environment variables / a secrets manager,
  never in config files, prompts, or logs (see `.env.example`).
- Review `docs/harness/CHECKLIST_STATUS.md` for the security test evidence
  (adversarial suite: injection, SSRF, traversal, sandbox, secret leakage,
  cross-tenant, malicious documents, oversized payloads).
