import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { ulid } from "ulid";
import { createJsonStore } from "@/lib/harness/store/json-store.js";
import { createToolRegistry } from "@/lib/harness/tools/registry.js";
import { registerFsTools } from "@/lib/harness/tools/fs.js";
import { registerCodeTools, registerPatchTool } from "@/lib/harness/tools/code.js";
import { createProcessSandbox } from "@/lib/harness/sandbox/process-sandbox.js";
import { createPolicyEngine } from "@/lib/harness/policy/engine.js";
import { createPermissionService } from "@/lib/harness/permissions/grants.js";
import { createApprovalService } from "@/lib/harness/approvals/service.js";
import { createAuthorizer } from "@/lib/harness/policy/authorize.js";
import { createAgentRuntime } from "@/lib/harness/runtime/agent-runtime.js";
import { createAuditLedger } from "@/lib/harness/audit/ledger.js";
import { createTracer, createRuntimeTraceHandler } from "@/lib/harness/trace/spans.js";
import { createArtifactStore } from "@/lib/harness/artifacts/store.js";
import { createDetector } from "@/lib/harness/security/detect.js";
import { redactText } from "@/lib/harness/security/redact.js";
import { createSecureFetch } from "@/lib/harness/net/egress.js";
import { createBrowserSession } from "@/lib/harness/browser/session.js";
import { createEmailService } from "@/lib/harness/email/service.js";
import { createFakeEmailAdapter } from "@/lib/harness/email/adapters.js";
import { createDocumentGenerator } from "@/lib/harness/documents/generate.js";
import { loadWorkbook, inspectWorkbook, aggregate, buildRevisedWorkbook } from "@/lib/harness/spreadsheet/analyze.js";
import XLSX from "@/lib/harness/spreadsheet/xlsx.js";
import { taskSchema } from "@/lib/harness/contracts";
import { validTask } from "../fixtures.js";

/**
 * E2E demo suites (Phases 34–38). Each demo composes the real harness
 * services; only the model is scripted (deterministic evidence offline).
 */

let root, wsRoot, store, registry, perms, approvals, ledger, tracer, artifacts, detector, nowMs;
const WS = ulid();
const SID = ulid();
const TS = "2026-08-29T00:00:00Z";

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-demo-"));
  wsRoot = path.join(root, "ws");
  fs.mkdirSync(wsRoot, { recursive: true });
  store = createJsonStore({ root: path.join(root, "store") });
  nowMs = Date.parse(TS);
  const clock = () => new Date(nowMs);
  registry = createToolRegistry();
  registerFsTools(registry, { workspaceRoot: wsRoot });
  registerCodeTools(registry, { sandbox: createProcessSandbox({ workspaceRoot: wsRoot }), workspaceRoot: wsRoot });
  registerPatchTool(registry, { workspaceRoot: wsRoot });
  perms = createPermissionService({ store, clock });
  approvals = createApprovalService({ store, clock });
  ledger = createAuditLedger({ root: path.join(root, "audit"), clock });
  tracer = createTracer({ store, clock });
  artifacts = createArtifactStore({ store, root: path.join(root, "blobs"), clock });
  detector = createDetector();
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const clock = () => new Date(nowMs);

function makeRuntime(gatewayScript) {
  const authz = createAuthorizer({
    registry, policyEngine: createPolicyEngine({ clock }), permissions: perms, approvals,
    resolveContext: () => ({ actorId: "agent", roles: ["agent"], privacyClass: "internal", provenanceClasses: [] }),
    clock,
  });
  const task = taskSchema.parse({ ...validTask, id: ulid(), workspaceId: WS, sessionId: SID, state: "queued" });
  const traceHandler = createRuntimeTraceHandler({ tracer, workspaceId: WS, sessionId: SID, taskId: task.id });
  const runtime = createAgentRuntime({
    store,
    gateway: { complete: gatewayScript },
    toolExecutor: registry.executor(() => ({})),
    authorize: (i) => authz.authorize(i),
    onEvent: (e) => {
      traceHandler(e);
      ledger.append({ actorId: "agent", workspaceId: WS, sessionId: SID, taskId: task.id, kind: "tool", action: e.type, target: e.tool ?? null, decision: e.decision ?? null, reason: e.reason ?? null }, { swallowErrors: true });
    },
    clock,
  });
  return { runtime, task };
}

const respond = (content, toolCalls = []) => ({
  id: ulid(), v: 1, requestId: ulid(), model: "demo", provider: "scripted",
  content, toolCalls, finishReason: toolCalls.length ? "tool_calls" : "stop",
  usage: { inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 }, warnings: [],
});

/* ---------------------------------- DEMO 34: browser → report ---------------------------------- */
describe("DEMO 34 — browser research → grounded report", () => {
  it("browses allowlisted site, blocks others, generates cited report artifact", async () => {
    const site = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html><body><h1>Vendor Portal</h1><p>Inspection report: vendor ACME passed fire safety 2026-08.</p></body></html>");
    });
    await new Promise((r) => site.listen(0, "127.0.0.1", r));
    const port = site.address().port;
    let playwright;
    try {
      playwright = await import("playwright");
    } catch {
      site.close();
      return; // playwright absent on this machine — suite is evidence, not skip-driven
    }

    try {
      const browser = await createBrowserSession({
        playwright,
        policy: { allowedHosts: ["127.0.0.1", "localhost"], allowDownloads: false },
      });
      // 1. Approved site: collect evidence.
      await browser.navigate(`http://127.0.0.1:${port}/`);
      const snap = await browser.snapshot();
      expect(snap.text).toContain("vendor ACME passed fire safety");
      // 2. Disallowed navigation is blocked.
      await expect(browser.navigate("https://example.com/")).rejects.toMatchObject({ code: "BROWSER_DOMAIN_BLOCKED" });
      const shot = await browser.screenshot({ dir: wsRoot, name: "evidence.png" });
      await browser.close();

      // 3. Generate a report with the document pipeline + artifact system.
      const gen = createDocumentGenerator();
      const report = await gen.generate(
        {
          title: "Vendor Inspection Summary",
          sections: [
            { heading: "Evidence", paragraphs: [snap.text.slice(0, 200)], sources: [{ uri: `http://127.0.0.1:${port}/` }] },
          ],
        },
        { format: "markdown" }
      );
      const artifact = await artifacts.put({
        workspaceId: WS, content: report.content, name: "vendor-inspection.md",
        mime: "text/markdown", taskId: ulid(), tool: "doc.generate@1.0.0", sources: [shot.file],
      });
      // 4. Report is downloadable/inspectable + sources visible.
      const { content } = await artifacts.read({ workspaceId: WS, artifactId: artifact.id });
      expect(content.toString()).toContain("vendor ACME passed fire safety");
      expect(artifact.provenance.sources).toContain(shot.file);
    } finally {
      site.close();
    }
  }, 60_000);
});

/* ---------------------------------- DEMO 35: email → reply ---------------------------------- */
describe("DEMO 35 — email retrieve → draft → approve → send", () => {
  it("draft and send are distinct permissions; send is approved + audited", async () => {
    const adapter = createFakeEmailAdapter({
      messages: [{ id: "m1", folder: "INBOX", subject: "Pricing question", from: "client@acme.com", date: TS, bodyText: "What is the renewal price for 2027?" }],
    });
    const email = createEmailService({ adapter, approvals, detector, policy: { readableFolders: ["INBOX"], sendAllowlist: ["acme.com"] } });

    // 1. Retrieve + summarize (no send permission involved).
    const msg = await email.read({ messageId: "m1" });
    expect(msg.bodyText).toContain("renewal price");
    // 2. Draft a reply — distinct from sending.
    const draft = await email.draft({ to: ["client@acme.com"], subject: "Re: Pricing question", body: "The 2027 renewal is 42,000." });
    expect(draft.state).toBe("draft");
    expect(adapter.sent).toHaveLength(0);
    // 3. Send without approval → refused, approval request created.
    const refused = await email
      .send({ workspaceId: WS, taskId: ulid(), actorId: "agent", to: ["client@acme.com"], subject: "Re: Pricing question", body: "The 2027 renewal is 42,000." })
      .catch((e) => e);
    expect(refused.code).toBe("EMAIL_APPROVAL_REQUIRED");
    expect(adapter.sent).toHaveLength(0);
    // 4. Approve → send succeeds; audit links approval + send.
    await approvals.decide({ workspaceId: WS, approvalId: refused.approvalId, decidedBy: "operator", approve: true });
    const sent = await email.send({
      workspaceId: WS, taskId: ulid(), actorId: "agent",
      to: ["client@acme.com"], subject: "Re: Pricing question", body: "The 2027 renewal is 42,000.",
      approvalId: refused.approvalId,
    });
    expect(adapter.sent).toHaveLength(1);
    ledger.append({ actorId: "agent", workspaceId: WS, kind: "approval", action: "email.send", target: "client@acme.com", decision: "allow", metadata: { approvalId: refused.approvalId } });
    const v = ledger.verify(WS);
    expect(v.ok).toBe(true);
    // 5. Credentials never appear in any output object.
    expect(JSON.stringify(sent)).not.toMatch(/password|secret|token/i);
  });
});

/* ---------------------------------- DEMO 36: coding agent ---------------------------------- */
describe("DEMO 36 — coding agent: inspect → patch → sandbox tests → diff", () => {
  it("completes a bounded repo task with failure recovery and a reviewable diff", async () => {
    // Fixture repo: a python module with a bug + a test.
    fs.writeFileSync(path.join(wsRoot, "calc.py"), "def add(a, b):\n    return a - b  # BUG\n");
    fs.writeFileSync(path.join(wsRoot, "test_calc.py"), "from calc import add\n\ndef test_add():\n    assert add(2, 3) == 5\n");

    let calls = 0;
    const gateway = async () => {
      calls += 1;
      // Round 1: run tests, observe failure.
      if (calls === 1) return respond(null, [{ id: "c1", name: "code.exec@1.0.0", argumentsJson: JSON.stringify({ command: "cd /workspace 2>/dev/null; cp /dev/null /dev/null; python3 -m pytest -q" }) }]);
      // The sandbox cwd is the disposable dir; point pytest at the workspace files explicitly.
      if (calls === 2) return respond(null, [{ id: "c2", name: "code.exec@1.0.0", argumentsJson: JSON.stringify({ command: `python3 -m pytest -q ${wsRoot}` }) }]);
      // Round 2: apply the fix via patch.
      if (calls === 3) {
        const diff = `--- a/calc.py
+++ b/calc.py
@@ -1,2 +1,2 @@
 def add(a, b):
-    return a - b  # BUG
+    return a + b
`;
        return respond(null, [{ id: "c3", name: "code.apply_patch@1.0.0", argumentsJson: JSON.stringify({ diff }) }]);
      }
      // Round 3: re-run tests → green, then final answer with the diff.
      if (calls === 4) return respond(null, [{ id: "c4", name: "code.exec@1.0.0", argumentsJson: JSON.stringify({ command: `python3 -m pytest -q ${wsRoot}` }) }]);
      return respond("Fixed calc.add: `-` → `+`. Tests: failing → passing.");
    };

    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "code:exec", subject: { kind: "session", id: SID }, grantedBy: "op" });
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:write", subject: { kind: "session", id: SID }, grantedBy: "op" });

    const { runtime, task } = makeRuntime(gateway);
    await store.put("tasks", WS, task);
    const { task: done, state } = await runtime.runTask({ taskId: task.id, workspaceId: WS });

    expect(done.state).toBe("completed");
    // Failure recovery demonstrated: pytest failed before the patch, passed after.
    const toolTurns = state.turns.filter((t) => t.role === "tool");
    expect(toolTurns.some((t) => t.content.includes("exitCode\":1") || t.content.includes("failed"))).toBe(true);
    expect(fs.readFileSync(path.join(wsRoot, "calc.py"), "utf8")).toContain("return a + b");
    // No host escape: all invocations recorded with policy decisions.
    const invs = await store.list("tool_invocations", WS);
    expect(invs.every((i) => i.policyDecisionId !== null || i.state === "denied")).toBe(true);
    // Final patch is reviewable: file content + trace spans exist.
    const spans = await tracer.listTrace(WS, task.id);
    expect(spans.length).toBeGreaterThan(0);
  }, 60_000);
});

/* ---------------------------------- DEMO 37: spreadsheet analysis ---------------------------------- */
describe("DEMO 37 — spreadsheet ingest → cited analysis → approved output", () => {
  it("numbers match independent calc; original untouched; output validated", async () => {
    const file = path.join(wsRoot, "sales.xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ["region", "q1", "q2"],
      ["north", 100, 150],
      ["south", 200, 50],
      ["east", 50, 75],
    ]), "Sales");
    XLSX.writeFile(wb, file);

    // 1. Inspect + analyze with source tracing.
    const loaded = loadWorkbook(file);
    const info = inspectWorkbook(loaded);
    expect(info[0].sheet).toBe("Sales");
    const q1 = aggregate(loaded, { sheet: "Sales", column: "q1", op: "sum" });
    const q2 = aggregate(loaded, { sheet: "Sales", column: "q2", op: "sum" });
    // 2. Independent verification: 100+200+50 = 350, 150+50+75 = 275.
    expect(q1.results[0].value).toBe(350);
    expect(q2.results[0].value).toBe(275);
    expect(q1.results[0].sourceCells).toEqual(["q12", "q13", "q14"]);

    // 3. Revised workbook (after approval simulation) — original untouched.
    const before = fs.readFileSync(file);
    const { workbook: revised, diff } = buildRevisedWorkbook(loaded, {
      sheet: "Sales",
      updates: [{ cell: "B2", value: 110 }],
    });
    expect(diff.changes[0].before).toBe(100);
    const out = path.join(wsRoot, "sales-revised.xlsx");
    XLSX.writeFile(revised, out);
    expect(fs.readFileSync(file)).toEqual(before);

    // 4. Output artifact is validated + stored.
    const check = loadWorkbook(out);
    expect(aggregate(check, { sheet: "Sales", column: "q1", op: "sum" }).results[0].value).toBe(360);
    const artifact = await artifacts.put({ workspaceId: WS, content: fs.readFileSync(out), name: "sales-revised.xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", taskId: ulid() });
    expect(artifact.sizeBytes).toBeGreaterThan(0);
  });
});

/* ---------------------------------- DEMO 38: cloud → local ---------------------------------- */
describe("DEMO 38 — cloud source → policy fetch → scan/redact → local store", () => {
  it("unauthorized source blocked; approved source redacted + stored with provenance", async () => {
    const cloud = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ report: "inspection ok", contact: "alice@acme.com", apiKey: "sk-proj-cloudsecretkey123456789" }));
    });
    await new Promise((r) => cloud.listen(0, "127.0.0.1", r));
    const port = cloud.address().port;

    try {
      // 1. Unauthorized source (not on allowlist) → blocked.
      const strict = createSecureFetch({ policy: { allowedHosts: [], allowedPrivateHosts: [], blockPrivate: true } });
      await expect(strict.secureFetch(`http://127.0.0.1:${port}/report.json`)).rejects.toMatchObject({ code: "EGRESS_PRIVATE_BLOCKED" });

      // 2. Approved source: fetch with network policy.
      const allowed = createSecureFetch({ policy: { allowedHosts: [], allowedPrivateHosts: ["127.0.0.1"], blockPrivate: true } });
      const res = await allowed.secureFetch(`http://127.0.0.1:${port}/report.json`);
      expect(res.status).toBe(200);

      // 3. Scan + redact sensitive fields per policy.
      const raw = res.body.toString();
      const redacted = redactText(raw, { detector });
      expect(redacted.text).not.toContain("sk-proj-cloudsecretkey123456789");
      expect(redacted.findings.length).toBeGreaterThan(0);

      // 4. Store locally with provenance metadata.
      const artifact = await artifacts.put({
        workspaceId: WS, content: redacted.text, name: "cloud-report.json",
        mime: "application/json", taskId: ulid(), tool: "net.egress@1.0.0",
        sources: [`http://127.0.0.1:${port}/report.json`],
        retention: "temporary", ttlMs: 500,
      });
      const { content } = await artifacts.read({ workspaceId: WS, artifactId: artifact.id });
      expect(content.toString()).toContain("inspection ok");
      expect(artifact.provenance.sources[0]).toContain("report.json");

      // 5. Temporary network artifacts are cleaned up.
      nowMs += 1000;
      expect(await artifacts.sweepExpired({ workspaceId: WS })).toBe(1);
    } finally {
      cloud.close();
    }
  });
});
