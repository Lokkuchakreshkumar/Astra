# API Reference

Base: same origin as the app. All errors are
`{ error: { code, message, details? } }` with safe messages.
Contracts: `docs/CONTRACTS.md` (v1, strict-validated).

## Workbench APIs (`/api/harness/*`)

| Method | Path | Description | Response |
|---|---|---|---|
| GET | `/api/harness/models` | Model registry for the selector | `{ models: [{ id, provider, displayName, locality, capabilities[], contextSize, privacyClasses[], status, cost }], default }` |
| GET | `/api/harness/tools` | Tool manifests | `{ tools: [{ name, version, description, risk, permissions[], network, idempotent, timeoutMs }], sandbox }` |
| GET | `/api/harness/sessions` | Sessions + workspace | `{ workspace: { id, slug, displayName }, sessions: [{ id, title, state, taskCount, lastActiveAt }] }` |
| GET | `/api/harness/tasks` | Recent tasks | `{ tasks: [{ id, sessionId, title, state, createdAt, durationMs, toolCalls, artifacts, error }] }` |
| POST | `/api/harness/tasks` | Create + run a task. Body: `{ input, sessionId?, model?, privacyClass? }` | SSE stream: `task.created`, `task.done` / `task.error` |
| GET | `/api/harness/tasks/{id}` | Task detail | `{ task, invocations[], spans[], artifacts[], turns[] }` (404 `TASK_NOT_FOUND`) |
| GET | `/api/harness/approvals` | Pending approvals | `{ approvals: [{ id, taskId, action, risk, preview, createdAt, expiresAt }] }` |
| POST | `/api/harness/approvals/{id}` | Decide. Body: `{ approve: boolean, reason? }` | `{ approval }` (404/409 on unknown/decided) |
| GET | `/api/harness/artifacts` | Artifacts | `{ artifacts: [{ id, name, mime, sizeBytes, version, retention, taskId, createdAt }] }` |
| GET | `/api/harness/policies` | Active policy rules | `{ defaultEffect, rules: [{ id, description, effect, emergency, priority, enabled, reason }] }` |

### POST /api/harness/tasks SSE example

```
data: {"kind":"task.created","taskId":"01M…","sessionId":"01M…"}
data: {"kind":"task.done","taskId":"01M…","state":"completed","error":null,"result":"OK"}
```

## Legacy APIs (kept for backward compatibility)

| Method | Path | Description |
|---|---|---|
| POST | `/api/agent` | OpenHands worker path (policy-checked SSE stream) |
| POST | `/api/chat` | Chat path |

## Error codes (selected)

`TASK_INPUT_INVALID`, `TASK_NOT_FOUND`, `APPROVAL_NOT_FOUND`,
`APPROVAL_ALREADY_DECIDED`, `MODEL_ROUTING_REQUIRED`,
`ROUTER_NO_ELIGIBLE_MODEL`, `TOOL_UNKNOWN`, `TOOL_ARGS_INVALID`,
`POLICY_DENIED`, `APPROVAL_REQUIRED`, `BUDGET_EXCEEDED`,
`EGRESS_PRIVATE_BLOCKED`, `SANDBOX_UNAVAILABLE`, `WORKSPACE_FORBIDDEN`.
