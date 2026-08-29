import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { createAuditLedger, redactAuditValue } from "@/lib/harness/audit/ledger.js";

let root, nowMs;
const WS = ulid();

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "astra-audit-"));
  nowMs = Date.parse("2026-08-29T10:00:00Z");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const clock = () => new Date(nowMs);

function appendN(ledger, n, overrides = {}) {
  const events = [];
  for (let i = 0; i < n; i++) {
    nowMs += 1000;
    events.push(
      ledger.append({
        actorId: "agent",
        workspaceId: WS,
        sessionId: ulid(),
        taskId: ulid(),
        kind: "tool",
        action: `action-${i}`,
        ...overrides,
      })
    );
  }
  return events;
}

describe("audit ledger (Phase 28)", () => {
  it("appends contract-valid events with correlation ids", () => {
    const ledger = createAuditLedger({ root, clock });
    const [e] = appendN(ledger, 1, { kind: "policy", decision: "allow" });
    expect(e.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(e.prevHash).toBeNull();
    expect(e.kind).toBe("policy");
  });

  it("hash chain verifies across many events; order is reconstructible", () => {
    const ledger = createAuditLedger({ root, clock });
    appendN(ledger, 10);
    const v = ledger.verify(WS);
    expect(v.ok).toBe(true);
    expect(v.events).toBe(10);
    const actions = ledger.query(WS).map((e) => e.action);
    expect(actions).toEqual(Array.from({ length: 10 }, (_, i) => `action-${i}`));
  });

  it("detects tampering with an event's content", () => {
    const ledger = createAuditLedger({ root, clock });
    appendN(ledger, 5);
    const file = fs.readdirSync(path.join(root, WS))[0];
    const fp = path.join(root, WS, file);
    const lines = fs.readFileSync(fp, "utf8").split("\n").filter(Boolean);
    const evil = JSON.parse(lines[2]);
    evil.action = "cover-tracks";
    lines[2] = JSON.stringify(evil);
    fs.writeFileSync(fp, lines.join("\n") + "\n");
    const v = ledger.verify(WS);
    expect(v.ok).toBe(false);
    expect(v.brokenAt).toBe(2);
  });

  it("detects deletion of a middle event (chain link mismatch)", () => {
    const ledger = createAuditLedger({ root, clock });
    appendN(ledger, 5);
    const file = fs.readdirSync(path.join(root, WS))[0];
    const fp = path.join(root, WS, file);
    const lines = fs.readFileSync(fp, "utf8").split("\n").filter(Boolean);
    lines.splice(1, 1);
    fs.writeFileSync(fp, lines.join("\n") + "\n");
    expect(ledger.verify(WS).ok).toBe(false);
  });

  it("redacts secret-looking metadata before persisting", () => {
    const ledger = createAuditLedger({ root, clock });
    ledger.append({
      actorId: "agent", workspaceId: WS, kind: "model", action: "model.call",
      metadata: { model: "gpt", apiKey: "sk-live-123", nested: { authorization: "Bearer tok" }, note: "ok" },
    });
    const [e] = ledger.query(WS);
    expect(e.metadata.apiKey).toBe("[redacted]");
    expect(e.metadata.nested.authorization).toBe("[redacted]");
    expect(e.metadata.note).toBe("ok");
    const raw = fs.readFileSync(path.join(root, WS, fs.readdirSync(path.join(root, WS))[0]), "utf8");
    expect(raw).not.toContain("sk-live-123");
    expect(raw).not.toContain("Bearer tok");
  });

  it("query filters by kind/task/decision without application internals", () => {
    const ledger = createAuditLedger({ root, clock });
    const taskA = ulid();
    appendN(ledger, 3, { taskId: taskA, kind: "tool" });
    appendN(ledger, 2, { kind: "approval", decision: "require_approval" });
    expect(ledger.query(WS, { taskId: taskA })).toHaveLength(3);
    expect(ledger.query(WS, { kind: "approval" })).toHaveLength(2);
    expect(ledger.query(WS, { decision: "require_approval" })).toHaveLength(2);
  });

  it("audit survives restarts (new ledger instance reads the same files)", () => {
    const l1 = createAuditLedger({ root, clock });
    appendN(l1, 3);
    const l2 = createAuditLedger({ root, clock });
    expect(l2.query(WS)).toHaveLength(3);
    expect(l2.verify(WS).ok).toBe(true);
    // Chain continues across instances:
    appendN(l2, 1);
    expect(l2.verify(WS)).toMatchObject({ ok: true, events: 4 });
  });

  it("redactAuditValue walks nested structures", () => {
    const out = redactAuditValue({ a: [{ token: "x" }, { b: "y" }], list: ["password", "z"] });
    expect(out.a[0].token).toBe("[redacted]");
    expect(out.a[1].b).toBe("y");
    expect(out.list).toEqual(["password", "z"]); // key context drives redaction, not values
  });
});
