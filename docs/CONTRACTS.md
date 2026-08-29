# Astra Core Contracts (v1)

Single source of truth: Zod schemas in `src/lib/harness/contracts/`. Every
contract below is versioned (`v: 1`), validated at every process boundary
(API ingress/egress, worker protocol, sidecar HTTP, persistence), and
serialized as JSON. Unknown fields are rejected (strict parsing) so contracts
cannot silently drift.

Common conventions:
- `id` fields are ULIDs (time-ordered, URL-safe).
- Timestamps are ISO-8601 UTC strings.
- `WorkspaceIdentity.workspaceId` is present on every persisted contract.
- Error semantics: validators return `{ ok: false, error: { code, message, details? } }`; user-facing messages are safe, internal diagnostics stay server-side.
- No contract may carry raw secrets. Fields that could contain sensitive data are documented with their redaction rule.

---

## 1. Task
One unit of agent work.
- **Fields:** `id`, `v`, `workspaceId`, `sessionId`, `actorId`, `title`, `input` (user task text), `state` (`queued|planning|running|waiting_approval|paused|completed|failed|cancelled`), `priority`, `budgetRef`, `policyRef`, `createdAt`, `updatedAt`, `startedAt?`, `endedAt?`, `error?` (safe message), `resultArtifactIds[]`.
- **Validation:** strict schema; `state` enum; `input` length-capped (32 KiB).
- **Ownership:** workspace + actor; session is the parent.
- **Lifecycle:** queued → planning → running ⇄ waiting_approval → completed/failed/cancelled. Terminal states are immutable; resume creates a new attempt on the same task.
- **Errors:** invalid transitions rejected with `TASK_STATE_INVALID`; runtime failures set `failed` with safe `error`.
- **Authorization:** read/write requires workspace membership; cancel requires actor or workspace admin.

## 2. Session
A conversation context inside a workspace.
- **Fields:** `id`, `v`, `workspaceId`, `actorId`, `title`, `createdAt`, `lastActiveAt`, `taskIds[]`, `memoryScopeId`, `state` (`active|archived`).
- **Validation:** strict; `title` capped (200 chars).
- **Ownership:** workspace + actor.
- **Lifecycle:** active → archived (archived is read-only).
- **Errors:** `SESSION_ARCHIVED` on writes to archived sessions.
- **Authorization:** only owning actor (or workspace admin) sees the session.

## 3. AgentState
Durable, resumable runtime state for a task attempt.
- **Fields:** `taskId`, `attempt`, `v`, `step`, `turns[]` (model turns w/ tool-call refs, never raw secrets), `pendingToolCallId?`, `pendingApprovalId?`, `budgetUsage` (tokens, wallMs, toolCalls), `checkpointAt`, `state` (mirrors Task).
- **Validation:** strict; `attempt` ≥ 1; `turns` entries are typed envelopes (role, provenance, content-ref or inline-safe text).
- **Ownership:** derived from parent Task.
- **Lifecycle:** checkpointed after every turn; deleted on workspace purge.
- **Errors:** corrupt checkpoint → `STATE_CHECKPOINT_INVALID`, task re-queued from last valid checkpoint.
- **Authorization:** internal to runtime; UI reads a redacted projection.

## 4. ModelRequest
Normalized provider-agnostic request.
- **Fields:** `id`, `v`, `workspaceId`, `taskId?`, `model` (registry id or `auto`), `messages[]` (role, provenance class, content parts: text/image-ref), `tools?[]` (manifest names + JSON schemas), `responseFormat?` (`text|json_schema`), `stream`, `maxTokens?`, `temperature?`, `metadata` (routing hints, privacy class).
- **Validation:** strict; message content size-capped; image parts are artifact refs, not inline base64 (except bounded screenshots ≤ limit).
- **Ownership:** workspace; created by runtime/router.
- **Lifecycle:** ephemeral; logged as redacted metadata (never full prompt with secrets).
- **Errors:** `MODEL_UNKNOWN`, `MODEL_CAPABILITY_MISMATCH`, `PROMPT_TOO_LARGE`.
- **Authorization:** created only via Model Gateway after routing decision.

## 5. ModelResponse
Normalized provider response.
- **Fields:** `id`, `v`, `requestId`, `model`, `provider`, `content?`, `toolCalls?[]` (name, args JSON), `finishReason`, `usage` (`inputTokens`, `outputTokens`, `costUsd?`, `latencyMs`), `warnings?[]`.
- **Validation:** strict; tool calls are validated against the tool registry before execution.
- **Ownership:** internal.
- **Lifecycle:** ephemeral; usage rolled into budgets + trace.
- **Errors:** provider failures normalized: `PROVIDER_TIMEOUT`, `PROVIDER_RATE_LIMITED`, `PROVIDER_ERROR`, `PROVIDER_AUTH` (never contains credentials).
- **Authorization:** internal only.

## 6. ToolManifest
Static tool registration.
- **Fields:** `name`, `v`, `version`, `description`, `inputSchema` (JSON Schema), `outputSchema`, `risk` (`low|medium|high|critical`), `permissions[]` (scope strings, e.g. `fs:write`, `net:egress`, `email:send`), `timeoutMs`, `network` (`none|allowlist|open`), `idempotent`, `requiresApproval` (rule ref or boolean), `audit` (fields to record).
- **Validation:** schema must compile; name is unique + namespaced (`fs.read`, `code.exec`, …).
- **Ownership:** registry (system); workspace cannot redefine built-ins.
- **Lifecycle:** registered at boot; version bumps keep old version addressable for audit replay.
- **Errors:** unregistered tool → `TOOL_UNKNOWN` (never executed); duplicate → boot failure (fail closed).
- **Authorization:** metadata visible to policy + UI; execution requires permission grant.

## 7. ToolInvocation
One concrete tool call.
- **Fields:** `id`, `v`, `workspaceId`, `sessionId`, `taskId`, `turnId`, `tool` (name@version), `args`, `policyDecisionId`, `approvalId?`, `state` (`proposed|authorized|denied|awaiting_approval|running|succeeded|failed|timed_out`), `startedAt?`, `endedAt?`, `resultRef?` (artifact or inline-safe), `error?`.
- **Validation:** args validated against manifest input schema **before** policy evaluation result is finalized.
- **Ownership:** parent task.
- **Lifecycle:** proposed → (policy) → authorized/denied/awaiting_approval → running → terminal. Denied/timeout never execute.
- **Errors:** schema failure → `TOOL_ARGS_INVALID`; timeout → `timed_out` (process killed); sandbox errors are safe-coded.
- **Authorization:** execution only after `PolicyDecision.allow` (+ approval when required).

## 8. PolicyRequest
Evaluation input to the Policy Engine.
- **Fields:** `id`, `v`, `actor` (id, roles), `workspaceId`, `sessionId?`, `taskId?`, `action` (kind: `model.call|tool.invoke|fs.write|fs.delete|net.egress|browser.navigate|email.send|code.exec|artifact.publish|memory.write`), `tool?`, `argsSummary` (redacted), `risk`, `context` (privacy class, provenance classes present, resource usage).
- **Validation:** strict; `argsSummary` must already be redacted by the caller.
- **Ownership:** system.
- **Lifecycle:** ephemeral input; the decision is persisted.
- **Errors:** malformed request → deny with `POLICY_REQUEST_INVALID` (fail closed).
- **Authorization:** only harness internals may submit.

## 9. PolicyDecision
- **Fields:** `id`, `v`, `requestId`, `decision` (`allow|deny|require_approval`), `rules[]` (matched rule ids), `reason` (safe), `obligations?[]` (e.g. `redact`, `force_local_model`, `require_sandbox`), `decidedAt`, `latencyMs`.
- **Validation:** strict; `deny` always carries a reason.
- **Ownership:** system; append-only.
- **Lifecycle:** immutable; referenced by ToolInvocation/AuditEvent.
- **Errors:** evaluation exception → synthetic deny decision `POLICY_EVAL_ERROR`.
- **Authorization:** readable by workspace operator (safe fields).

## 10. ApprovalRequest
- **Fields:** `id`, `v`, `workspaceId`, `sessionId`, `taskId`, `actorId`, `action` (kind + exact args), `payloadHash` (sha256 of canonical action JSON), `risk`, `preview` (operator-safe rendering), `state` (`pending|approved|rejected|expired|consumed`), `createdAt`, `expiresAt`, `decidedBy?`, `decidedAt?`, `decisionReason?`.
- **Validation:** strict; `payloadHash` recomputed at execution; mismatch → `APPROVAL_PAYLOAD_MISMATCH` (fail closed).
- **Ownership:** workspace; bound to one task.
- **Lifecycle:** pending → approved/rejected/expired; approved → consumed exactly once.
- **Errors:** expiry default 15 min (configurable); replay → `APPROVAL_CONSUMED`.
- **Authorization:** decision requires workspace operator role (not the agent actor).

## 11. FileRef
A reference to a workspace file.
- **Fields:** `id`, `v`, `workspaceId`, `path` (workspace-relative, normalized), `kind` (`file|dir`), `sizeBytes?`, `mime?`, `sha256?`, `createdBy` (task/tool), `createdAt`.
- **Validation:** path must resolve inside the workspace root after symlink resolution; `..`, absolute paths, and escapes rejected.
- **Ownership:** workspace.
- **Lifecycle:** metadata persists while the file exists; tombstoned on delete.
- **Errors:** `PATH_OUTSIDE_WORKSPACE`, `FILE_TOO_LARGE`, `FILE_TYPE_BLOCKED`.
- **Authorization:** per-workspace; destructive ops may require approval.

## 12. Artifact
Content-addressed output.
- **Fields:** `id`, `v`, `workspaceId`, `sha256` (content address), `name`, `mime`, `sizeBytes`, `version`, `supersedes?`, `taskId`, `stepRef?`, `provenance` (sources, tool, model), `retention` (`default|temporary`), `createdAt`, `expiresAt?`.
- **Validation:** sha256 verified on write; `temporary` requires `expiresAt`.
- **Ownership:** workspace + producing task.
- **Lifecycle:** created → referenced → (superseded | expired | deleted); dedup by content hash.
- **Errors:** `ARTIFACT_NOT_FOUND`, `ARTIFACT_EXPIRED`, `ARTIFACT_FORBIDDEN`.
- **Authorization:** workspace-scoped; cross-workspace access denied.

## 13. Document
An ingested enterprise file.
- **Fields:** `id`, `v`, `workspaceId`, `sourceRef` (upload | cloud fetch | email attachment), `name`, `mime`, `sizeBytes`, `state` (`received|validating|parsing|chunking|indexed|failed|quarantined`), `pages?`, `metadata` (author, dates…), `error?`, `createdAt`, `indexedAt?`.
- **Validation:** magic bytes verified; size cap; state machine enforced.
- **Ownership:** workspace + uploader.
- **Lifecycle:** received → validating → parsing → chunking → indexed; failure → failed/quarantined; delete propagates to chunks + indexes.
- **Errors:** `DOC_UNSUPPORTED_TYPE`, `DOC_CORRUPT`, `DOC_TOO_LARGE`.
- **Authorization:** ACL at document level; enforced in retrieval.

## 14. DocumentChunk
A retrievable unit of a Document.
- **Fields:** `id`, `v`, `workspaceId`, `documentId`, `index`, `text`, `provenance` (`page?|sheet?|slide?|rowRange?|cellRange?|bbox?`), `tokenCount`, `embeddingRef?`, `aclTags[]`, `createdAt`.
- **Validation:** strict; `text` capped; provenance required.
- **Ownership:** parent document.
- **Lifecycle:** created at indexing; deleted with document (no orphans retrievable).
- **Errors:** `CHUNK_ORPHANED` triggers re-index or cleanup.
- **Authorization:** retrieval filters by `aclTags` + workspace.

## 15. RetrievalResult
- **Fields:** `id`, `v`, `workspaceId`, `query`, `chunks[]` (chunkId, score, rank, source: `lexical|vector|structured`, snippet), `filters` (acl, metadata), `latencyMs`, `createdAt`.
- **Validation:** strict; snippets capped.
- **Ownership:** requesting session.
- **Lifecycle:** ephemeral (cached per workspace namespace with TTL).
- **Errors:** `RETRIEVAL_BACKEND_DOWN` → abstain path, never silent empty.
- **Authorization:** every chunk re-authorized at retrieval time.

## 16. MemoryEntry
- **Fields:** `id`, `v`, `workspaceId`, `scope` (`session|workspace|user`), `scopeId`, `kind` (`fact|preference|summary|procedure`), `content`, `provenance` (taskId, source), `sensitivity` (`normal|sensitive`), `createdAt`, `updatedAt`, `expiresAt?`, `version`.
- **Validation:** content capped; `sensitive` entries excluded from remote-model contexts.
- **Ownership:** workspace; `user` scope bound to actor.
- **Lifecycle:** write → update (versioned) → expire/delete; deletion is destructive (no retrievable residue).
- **Errors:** `MEMORY_SCOPE_FORBIDDEN` on cross-scope reads.
- **Authorization:** scope rules enforced by memory service; all writes policy-checked.

## 17. AuditEvent
- **Fields:** `id`, `v`, `ts`, `actorId`, `workspaceId`, `sessionId?`, `taskId?`, `kind` (`auth|permission|policy|tool|approval|file|network|model|artifact|memory|admin`), `action`, `target?`, `decision?`, `reason?`, `metadata?` (redacted), `prevHash`, `hash` (sha256 chain).
- **Validation:** strict; hash chain verified on read-audit; sensitive fields redacted before write.
- **Ownership:** system; append-only.
- **Lifecycle:** retained per policy (default 90 days local), exportable.
- **Errors:** write failure is alerted (never silently dropped at the ledger layer).
- **Authorization:** read requires workspace auditor/admin role; querying via API, not internals.

## 18. TraceSpan
- **Fields:** `id`, `v`, `traceId` (= taskId), `parentSpanId?`, `workspaceId`, `sessionId`, `kind` (`task|turn|model|tool|policy|approval|sandbox|browser|rag|artifact|email|ocr`), `name`, `startedAt`, `endedAt?`, `durationMs?`, `attrs` (redacted key/values), `status` (`ok|error|denied|timeout`), `error?`.
- **Validation:** strict; attrs size-capped and redacted.
- **Ownership:** parent task.
- **Lifecycle:** open → closed; retained with task history.
- **Errors:** orphan spans closed as `error` on runtime recovery.
- **Authorization:** workspace operator can view own traces.

## 19. ResourceBudget
- **Fields:** `id`, `v`, `workspaceId`, `scope` (`task|session|workspace`), `scopeId`, `limits` (`maxTokens?`, `maxCostUsd?`, `maxWallMs?`, `maxToolCalls?`, `maxSandboxCpuMs?`, `maxSandboxMemMb?`, `maxEgressBytes?`, `maxArtifactsBytes?`), `usage` (same shape), `hardStop` (bool per dimension), `createdAt`, `updatedAt`.
- **Validation:** limits positive; usage monotonic.
- **Ownership:** workspace policy.
- **Lifecycle:** created with task/session; usage updated per span; soft warn at 80%, hard stop at 100% per policy.
- **Errors:** exceeded → `BUDGET_EXCEEDED` (execution stops or degrades per policy).
- **Authorization:** modified only via policy/admin.

## 20. WorkspaceIdentity
- **Fields:** `workspaceId`, `v`, `slug`, `displayName`, `tenantId?`, `actors[]` (id, roles), `storageRoot`, `createdAt`, `state` (`active|suspended|purged`).
- **Validation:** slug unique; storageRoot confined under harness data root.
- **Ownership:** system; actors are members.
- **Lifecycle:** active → suspended → purged (purge deletes all scoped data).
- **Errors:** `WORKSPACE_SUSPENDED` denies new work; `WORKSPACE_UNKNOWN` 404s.
- **Authorization:** membership checked on every API request; actor roles: `operator|auditor|admin`.

---

## Cross-contract rules

1. Every privileged `AuditEvent` must be correlatable: actor + workspace + session + task + policy decision + trace span.
2. Every content-bearing contract (messages, chunks, memory, artifacts) carries provenance and a sensitivity/privacy class.
3. Contracts crossing to a remote model are projected through the redaction layer first.
4. Version field `v` enables evolution; readers reject unknown major versions with `CONTRACT_VERSION_UNSUPPORTED`.
