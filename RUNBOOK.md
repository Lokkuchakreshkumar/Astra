# RUNBOOK — operating the Astra harness

## Health checks

- UI: `GET http://localhost:8000/workbench` renders.
- API: `GET /api/harness/models` returns the registry;
  `GET /api/harness/tools` returns manifests (also shows the sandbox
  backend in use: `docker` or `process`).
- Tests: `npm test` green (30 suites).
- Audits: `npm audit` 0 vulns; `node scripts/audit-licenses.mjs` exit 0.

## Common operations

### Verify audit integrity

```js
import { createAuditLedger } from "./src/lib/harness/audit/ledger.js";
const ledger = createAuditLedger({ root: "./harness/data/audit" });
console.log(ledger.verify("<workspaceId>")); // { ok: true, events: N }
```

A `brokenAt` result means tampering or corruption at that event index —
investigate before trusting later events.

### Inspect a task

`GET /api/harness/tasks/<id>` returns the task, tool invocations (with
policyDecisionId), trace spans, artifacts, and turn previews. Trace spans
are also in the store: `harness/data/store/<workspaceId>/trace_spans.json`.

### Purge a workspace (right-to-be-forgotten)

Use the workspace service `purge(workspaceId)` — removes store collections,
the storage root, and tombstones the identity. Sessions/tasks/artifacts/
memory for that workspace become unreachable.

### Rotate provider keys

Keys live only in env (`OPENROUTER_API_KEY`, `OLLAMA_BASE_URL`). Rotate by
updating the environment and restarting. Keys never enter prompts, traces,
or audit (detector + redaction enforce this; verify with a secret scan).

## Failure modes and responses

| Symptom | Meaning | Action |
|---|---|---|
| `SANDBOX_UNAVAILABLE` on code.exec | no docker daemon AND no prlimit | install docker or util-linux; tool fails closed until then |
| `ROUTER_NO_ELIGIBLE_MODEL` | no model matches privacy/capability | register a local model (`ASTRA_LOCAL_MODELS`) or lower the privacy class |
| tasks stuck `waiting_approval`/denied `APPROVAL_REQUIRED` | HITL pending | decide via `POST /api/harness/approvals/<id>` or the workbench Approvals panel |
| `BUDGET_EXCEEDED` | resource limit hit | inspect budget summary; raise limits deliberately via policy |
| `EGRESS_PRIVATE_BLOCKED` | SSRF defense triggered | expected; add an explicit allowlist entry only after review |
| model calls fail `PROVIDER_AUTH` | bad/expired key | rotate key; key text never appears in logs by design |

## Debugging

- Trace first: spans carry kind/name/duration/status per task.
- Audit second: hash-chained events per workspace/day.
- Store is plain JSON under `harness/data/store/` — inspect directly.
- Sandbox: try the command manually with
  `docker run --rm --network none -v <ws>:/work python:3.13-slim sh -c '<cmd>'`.

## Backup

Back up `harness/data/` (store, audit, artifacts). Audit verification is
offline-capable, so integrity can be checked from backups alone.
