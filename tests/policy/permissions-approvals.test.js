import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { createJsonStore } from "@/lib/harness/store/json-store.js";
import { createPermissionService } from "@/lib/harness/permissions/grants.js";
import { createApprovalService, payloadHashOf, canonicalJson } from "@/lib/harness/approvals/service.js";

let root, store, nowMs;
const WS = ulid();
const SID = ulid();
const TID = ulid();

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-perm-"));
  store = createJsonStore({ root });
  nowMs = Date.parse("2026-08-29T00:00:00Z");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const clock = () => new Date(nowMs);

describe("agent permissions (Phase 25)", () => {
  it("session-scoped grant covers its tasks but not other sessions", async () => {
    const perms = createPermissionService({ store, clock });
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:write", subject: { kind: "session", id: SID }, grantedBy: "operator-1" });

    expect((await perms.isGranted({ workspaceId: WS, actorId: "agent", scope: "fs:write", sessionId: SID, taskId: TID })).granted).toBe(true);
    expect((await perms.isGranted({ workspaceId: WS, actorId: "agent", scope: "fs:write", sessionId: ulid(), taskId: TID })).granted).toBe(false);
  });

  it("task-scoped grant only covers that task", async () => {
    const perms = createPermissionService({ store, clock });
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "email:send", subject: { kind: "task", id: TID }, grantedBy: "operator-1" });
    expect((await perms.isGranted({ workspaceId: WS, actorId: "agent", scope: "email:send", taskId: TID })).granted).toBe(true);
    expect((await perms.isGranted({ workspaceId: WS, actorId: "agent", scope: "email:send", taskId: ulid() })).granted).toBe(false);
  });

  it("grants expire as configured", async () => {
    const perms = createPermissionService({ store, clock });
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:write", subject: { kind: "workspace", id: WS }, grantedBy: "operator-1", ttlMs: 60_000 });
    expect((await perms.isGranted({ workspaceId: WS, actorId: "agent", scope: "fs:write" })).granted).toBe(true);
    nowMs += 61_000;
    expect((await perms.isGranted({ workspaceId: WS, actorId: "agent", scope: "fs:write" })).granted).toBe(false);
    expect(await perms.sweepExpired({ workspaceId: WS })).toBe(1);
  });

  it("revocation is immediate and audited via events", async () => {
    const events = [];
    const perms = createPermissionService({ store, clock, onEvent: (e) => events.push(e) });
    const g = await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:delete", subject: { kind: "workspace", id: WS }, grantedBy: "operator-1" });
    await perms.revoke({ workspaceId: WS, grantId: g.id, revokedBy: "operator-1" });
    expect((await perms.isGranted({ workspaceId: WS, actorId: "agent", scope: "fs:delete" })).granted).toBe(false);
    expect(events.map((e) => e.type)).toEqual(["permission.grant", "permission.revoke"]);
  });

  it("grants do not leak across workspaces", async () => {
    const perms = createPermissionService({ store, clock });
    await perms.grant({ workspaceId: WS, actorId: "agent", scope: "fs:write", subject: { kind: "workspace", id: WS }, grantedBy: "operator-1" });
    expect((await perms.isGranted({ workspaceId: ulid(), actorId: "agent", scope: "fs:write" })).granted).toBe(false);
  });
});

describe("HITL approvals (Phase 26)", () => {
  const action = { kind: "email.send", tool: "email.send@1.0.0", args: { to: ["a@b.c"], body: "hi" } };

  it("approve → consume executes exactly once; replay fails", async () => {
    const approvals = createApprovalService({ store, clock });
    const req = await approvals.create({ workspaceId: WS, sessionId: SID, taskId: TID, actorId: "agent", action, risk: "high", preview: "send to a@b.c" });
    await approvals.decide({ workspaceId: WS, approvalId: req.id, decidedBy: "operator-1", approve: true });

    const consumed = await approvals.consume({ workspaceId: WS, approvalId: req.id, action });
    expect(consumed.state).toBe("consumed");
    await expect(approvals.consume({ workspaceId: WS, approvalId: req.id, action })).rejects.toMatchObject({ code: "APPROVAL_CONSUMED" });
  });

  it("payload mutated after approval cannot execute (TOCTOU binding)", async () => {
    const approvals = createApprovalService({ store, clock });
    const req = await approvals.create({ workspaceId: WS, sessionId: SID, taskId: TID, actorId: "agent", action, risk: "high", preview: "x" });
    await approvals.decide({ workspaceId: WS, approvalId: req.id, decidedBy: "operator-1", approve: true });
    const tampered = { ...action, args: { to: ["attacker@evil.c"], body: "hi" } };
    await expect(approvals.consume({ workspaceId: WS, approvalId: req.id, action: tampered })).rejects.toMatchObject({ code: "APPROVAL_PAYLOAD_MISMATCH" });
  });

  it("rejected and expired approvals never execute", async () => {
    const approvals = createApprovalService({ store, clock });
    const r1 = await approvals.create({ workspaceId: WS, sessionId: SID, taskId: TID, actorId: "agent", action, risk: "high", preview: "x" });
    await approvals.decide({ workspaceId: WS, approvalId: r1.id, decidedBy: "operator-1", approve: false, reason: "no" });
    await expect(approvals.consume({ workspaceId: WS, approvalId: r1.id, action })).rejects.toMatchObject({ code: "APPROVAL_REJECTED" });

    const r2 = await approvals.create({ workspaceId: WS, sessionId: SID, taskId: TID, actorId: "agent", action, risk: "high", preview: "x", ttlMs: 1000 });
    nowMs += 2000;
    await approvals.decide({ workspaceId: WS, approvalId: r2.id, decidedBy: "operator-1", approve: true });
    await expect(approvals.consume({ workspaceId: WS, approvalId: r2.id, action })).rejects.toMatchObject({ code: "APPROVAL_EXPIRED" });
  });

  it("double-decide is rejected", async () => {
    const approvals = createApprovalService({ store, clock });
    const req = await approvals.create({ workspaceId: WS, sessionId: SID, taskId: TID, actorId: "agent", action, risk: "high", preview: "x" });
    await approvals.decide({ workspaceId: WS, approvalId: req.id, decidedBy: "operator-1", approve: true });
    await expect(approvals.decide({ workspaceId: WS, approvalId: req.id, decidedBy: "operator-2", approve: false })).rejects.toMatchObject({ code: "APPROVAL_ALREADY_DECIDED" });
  });

  it("canonical JSON is key-order independent", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, 2], c: "x" } })).toBe(canonicalJson({ a: { c: "x", d: [1, 2] }, b: 1 }));
    expect(payloadHashOf(action)).toBe(payloadHashOf({ kind: action.kind, tool: action.tool, args: { body: "hi", to: ["a@b.c"] } }));
  });
});
