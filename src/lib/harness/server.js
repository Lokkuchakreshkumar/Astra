/**
 * Harness composition root — wires every Phase 02–32 service once per
 * process and exposes them to API route handlers. Environment-driven:
 * HARNESS_DATA_ROOT (default ./harness/data), model env (Phase 03–05).
 */
import path from "node:path";
import { ulid } from "ulid";
import { createJsonStore } from "./store/json-store.js";
import { createWorkspaceService } from "./workspaces/identity.js";
import { createToolRegistry } from "./tools/registry.js";
import { registerFsTools } from "./tools/fs.js";
import { registerCodeTools, registerPatchTool } from "./tools/code.js";
import { createSandbox } from "./sandbox/index.js";
import { createDefaultRegistry } from "./models/registry.js";
import { createModelGateway } from "./models/gateway.js";
import { createOpenAICompatibleProvider } from "./models/providers/openai-compatible.js";
import { routeRequest } from "./models/router.js";
import { createPolicyEngine } from "./policy/engine.js";
import { createPermissionService } from "./permissions/grants.js";
import { createApprovalService } from "./approvals/service.js";
import { createBudgetService } from "./resources/budgets.js";
import { createMemoryService } from "./memory/store.js";
import { createArtifactStore } from "./artifacts/store.js";
import { createAuditLedger } from "./audit/ledger.js";
import { createTracer, createRuntimeTraceHandler } from "./trace/spans.js";
import { createDetector } from "./security/detect.js";
import { createContextFirewall } from "./security/context-firewall.js";
import { createKnowledgeBase } from "./knowledge/base.js";
import { createRagService } from "./knowledge/rag.js";
import { createDocumentPipeline } from "./documents/pipeline.js";
import { createOcrService } from "./documents/ocr.js";
import { createAgentRuntime } from "./runtime/agent-runtime.js";
import { createAuthorizer } from "./policy/authorize.js";
import { taskSchema, sessionSchema } from "./contracts/index.js";
import { getGlobalBroadcaster, resetGlobalBroadcaster } from "./events/broadcaster.js";

let cached = null;

export async function getHarness({ env = process.env } = {}) {
  if (cached) return cached;

  const dataRoot = path.resolve(env.HARNESS_DATA_ROOT ?? path.join(process.cwd(), "harness", "data"));
  const store = createJsonStore({ root: path.join(dataRoot, "store"), systemCollections: ["workspaces"] });
  const workspaceService = createWorkspaceService({ store, dataRoot });
  const broadcaster = getGlobalBroadcaster();

  // Default local workspace + operator (single-tenant local deployment).
  const DEFAULT_WS_SLUG = "local";
  const existing = (await store.list("workspaces", "01ARZ3NDEKTSV4RRFFQ69G5FAV")).find((w) => w.slug === DEFAULT_WS_SLUG);
  const workspace =
    existing ??
    (await workspaceService.create({
      slug: DEFAULT_WS_SLUG,
      displayName: "Local Workspace",
      actors: [{ id: env.ASTRA_ACTOR ?? "operator", roles: ["operator", "admin", "auditor"] }],
    }));
  const workspaceRoot = workspace.storageRoot;

  // Tools + sandbox
  const registry = createToolRegistry();
  registerFsTools(registry, { workspaceRoot });
  let sandbox;
  try {
    sandbox = await createSandbox({ prefer: "auto", workspaceRoot });
  } catch {
    sandbox = null; // code.exec reports unavailable honestly via manifest absence
  }
  if (sandbox) {
    registerCodeTools(registry, { sandbox, workspaceRoot });
    registerPatchTool(registry, { workspaceRoot });
  }

  // Models
  const modelRegistry = createDefaultRegistry({ env });
  const providers = {};
  if (env.OPENROUTER_API_KEY || env.OPENROUTER_KEY) {
    providers.openrouter = createOpenAICompatibleProvider({
      id: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKeyResolver: () => env.OPENROUTER_API_KEY ?? env.OPENROUTER_KEY,
      defaultHeaders: { "HTTP-Referer": "https://astra.local", "X-Title": "Astra Harness" },
    });
  }
  if (env.ASTRA_LOCAL_MODELS) {
    providers.ollama = createOpenAICompatibleProvider({
      id: "ollama",
      baseUrl: env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1",
      apiKeyResolver: () => null,
    });
  }
  const gateway = createModelGateway({ registry: modelRegistry, providers });

  // Security services
  const policyEngine = createPolicyEngine();
  const permissions = createPermissionService({ store });
  const approvals = createApprovalService({
    store,
    onEvent: (e) => broadcaster.emit({ ...e, category: "approval" }),
  });
  const detector = createDetector();
  const firewall = createContextFirewall();

  // Observability + state services
  const budgets = createBudgetService({ store });
  const memory = createMemoryService({ store });
  const artifactStore = createArtifactStore({
    store,
    root: path.join(dataRoot, "artifacts"),
    onEvent: (e) => broadcaster.emit({ ...e, category: "artifact" }),
  });
  const audit = createAuditLedger({ root: path.join(dataRoot, "audit") });
  const tracer = createTracer({ store });

  // Knowledge
  const kb = createKnowledgeBase({ store });
  const rag = createRagService({ kb, gateway, firewall });
  const pipeline = createDocumentPipeline({ store, ocrService: createOcrService() });

  cached = {
    dataRoot,
    store,
    workspaceService,
    workspace,
    actorId: env.ASTRA_ACTOR ?? "operator",
    registry,
    sandbox,
    modelRegistry,
    gateway,
    providers,
    policyEngine,
    permissions,
    approvals,
    detector,
    firewall,
    budgets,
    memory,
    artifactStore,
    audit,
    tracer,
    broadcaster,
    kb,
    rag,
    pipeline,
  };
  return cached;
}

/** Create a session + task and run it with the full harness wiring. */
export async function createTaskRun(
  harness,
  { input, sessionId = null, model = "auto", privacyClass = "internal", approvalWaitMs = 0, onEvent = null }
) {
  const { store, workspace, actorId, broadcaster } = harness;
  const ws = workspace.workspaceId;

  let session = sessionId ? await store.get("sessions", ws, sessionId) : null;
  if (!session) {
    session = sessionSchema.parse({
      id: ulid(),
      v: 1,
      workspaceId: ws,
      actorId,
      title: input.slice(0, 80),
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      taskIds: [],
      memoryScopeId: ulid(),
      state: "active",
    });
  }

  const task = taskSchema.parse({
    id: ulid(),
    v: 1,
    workspaceId: ws,
    sessionId: session.id,
    actorId,
    title: input.slice(0, 80),
    input,
    state: "queued",
    priority: "normal",
    budgetRef: null,
    policyRef: "default",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    startedAt: null,
    endedAt: null,
    error: null,
    resultArtifactIds: [],
  });
  session = { ...session, taskIds: [...session.taskIds, task.id], lastActiveAt: new Date().toISOString() };
  await store.put("sessions", ws, session);
  await store.put("tasks", ws, task);

  // Broadcast initial task creation
  const createdEvent = {
    type: "task.created",
    workspaceId: ws,
    sessionId: session.id,
    taskId: task.id,
    actorId,
    title: task.title,
    input: task.input,
    privacyClass,
    model,
  };
  const emittedCreated = broadcaster?.emit(createdEvent) ?? createdEvent;
  if (onEvent) {
    try {
      onEvent(emittedCreated);
    } catch {}
  }

  const authz = createAuthorizer({
    registry: harness.registry,
    policyEngine: harness.policyEngine,
    permissions: harness.permissions,
    approvals: harness.approvals,
    approvalWaitMs,
    resolveContext: () => ({ actorId, roles: ["agent"], privacyClass, provenanceClasses: [] }),
  });

  const traceHandler = createRuntimeTraceHandler({
    tracer: harness.tracer,
    workspaceId: ws,
    sessionId: session.id,
    taskId: task.id,
  });

  const routingGateway = {
    complete: async (request) => {
      const { request: routed, routing } = routeRequest(request, { registry: harness.modelRegistry });
      harness.audit.append(
        {
          actorId,
          workspaceId: ws,
          taskId: task.id,
          kind: "model",
          action: "model.route",
          target: routing.model,
          reason: routing.reason.slice(0, 300),
        },
        { swallowErrors: true }
      );
      const modelEvent = {
        type: "model.request",
        workspaceId: ws,
        sessionId: session.id,
        taskId: task.id,
        actorId,
        model: routing.model,
        reason: routing.reason,
        privacyClass,
      };
      const emittedModel = broadcaster?.emit(modelEvent) ?? modelEvent;
      if (onEvent) {
        try {
          onEvent(emittedModel);
        } catch {}
      }
      return harness.gateway.complete(routed);
    },
  };

  const runtime = createAgentRuntime({
    store,
    gateway: routingGateway,
    toolExecutor: harness.registry.executor(() => ({})),
    authorize: (inv) => authz.authorize(inv),
    onEvent: (event) => {
      traceHandler(event);
      harness.audit.append(
        {
          actorId,
          workspaceId: ws,
          sessionId: session.id,
          taskId: task.id,
          kind: event.type.startsWith("tool") ? "tool" : event.type.startsWith("task") ? "tool" : "policy",
          action: event.type,
          target: event.tool ?? null,
          decision: event.decision ?? null,
          reason: event.reason ?? null,
          metadata: { invocationId: event.invocationId ?? null },
        },
        { swallowErrors: true }
      );
      const enriched = {
        ts: event.ts ?? new Date().toISOString(),
        ...event,
        workspaceId: ws,
        sessionId: session.id,
        taskId: task.id,
        actorId,
      };
      const emitted = broadcaster?.emit(enriched) ?? enriched;
      if (onEvent) {
        try {
          onEvent(emitted);
        } catch {}
      }
    },
  });

  return { runtime, task, session };
}

/** Reset the cached composition root (tests). */
export function resetHarnessCache() {
  cached = null;
  resetGlobalBroadcaster();
}
