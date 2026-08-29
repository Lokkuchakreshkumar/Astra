# Release Checklist & Reproducible Deployment (Phase 33)

## Test matrix

| Layer | Suites | Evidence |
|---|---|---|
| Unit | contracts, state machine, store, retry, registry, fs resolver, policy rules, IP classifier, detectors, redaction, BM25, patch parser, IR validators | `npm test` (29 files, 407 tests) |
| Integration | runtime↔gateway, runtime↔tool registry, policy↔tools (authorize chain), KB↔ACL, artifact↔store, approval↔execution, OCR/pipeline | same |
| E2E | demos 34–38 | `tests/e2e/` (Phase 34–38) |
| Security (adversarial) | prompt injection (direct+indirect), SSRF (live server), path traversal, permission bypass, sandbox escape/limits, secret leakage sweep, malicious documents, oversized payloads, cross-tenant isolation | `tests/security/` |
| Dependency | npm audit (0 vulns), license audit (36/36 approved) | `node scripts/audit-licenses.mjs` |

## Quality gates (all must pass)

- [x] Unit + integration + adversarial security tests green (`npm test`)
- [x] `npm audit` — 0 vulnerabilities
- [x] `node scripts/audit-licenses.mjs` — 0 unapproved licenses
- [x] Secret scan over tracked files — clean
- [x] Docker sandbox image pinned (`python:3.13-slim`)
- [ ] `npm run build` — production build succeeds
- [ ] Clean install from scratch (below) succeeds
- [ ] All five demos pass (`tests/e2e/`)

## Clean installation (from scratch)

```bash
git clone <repo> && cd Astra
npm ci                       # reproducible via package-lock.json
cp .env.example .env         # fill OPENROUTER_API_KEY (optional) and local settings
npx playwright install chromium   # browser tool (Phase 10)
docker pull python:3.13-slim      # sandbox image (Phase 08, docker backend)
npm test                     # 407+ tests must pass
npm run build && npm start   # serves on :8000
```

System prerequisites: Node 20+, Docker (recommended sandbox backend),
tesseract + poppler-utils (OCR/PDF), python3 + Pillow (test fixtures only).

## Reproducible container build

```bash
docker build -t astra-harness .
docker run --rm -p 8000:8000 --env-file .env astra-harness
```

## Deployment procedure

1. Set env: `OPENROUTER_API_KEY` (optional cloud), `ASTRA_LOCAL_MODELS`
   (local models), `HARNESS_DATA_ROOT` (defaults to `./harness/data`).
2. Run behind TLS with the workspace authorization middleware active.
3. Audit ledger + trace spans persist under the data root — back it up;
   it is tamper-evident (hash chain) and verifiable offline.
4. Upgrades: `npm ci`, rerun `npm test`, re-run license + npm audits.

## Known limitations (honest list)

- Process-sandbox fallback cannot enforce kernel-level network or pid
  isolation (reported via `networkIsolated:false` /
  `processLimitEnforced:false`); use the docker backend for strong
  isolation.
- DNS-rebinding between validation and connect is a documented residual
  risk window (THREAT_MODEL T6).
- HITL approvals currently deny at the invocation when no approval exists;
  the API layer surfaces pending approvals for operator decision.
