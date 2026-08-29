import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import {
  createEventBroadcaster,
  getGlobalBroadcaster,
  resetGlobalBroadcaster,
} from "@/lib/harness/events/broadcaster.js";
import { getHarness, createTaskRun, resetHarnessCache } from "@/lib/harness/server.js";

describe("Event Broadcaster & Live Log Bus", () => {
  let broadcaster;

  beforeEach(() => {
    broadcaster = createEventBroadcaster({ maxBufferSize: 10 });
  });

  it("formats log messages and infers category and severity correctly", () => {
    const ev1 = broadcaster.emit({ type: "task.created", taskId: "t123", title: "Summarize PDF" });
    expect(ev1.category).toBe("task");
    expect(ev1.severity).toBe("info");
    expect(ev1.message).toContain("Summarize PDF");

    const ev2 = broadcaster.emit({ type: "tool.decision", tool: "fs.read", decision: "deny", reason: "blocked by rule" });
    expect(ev2.category).toBe("policy");
    expect(ev2.severity).toBe("error");
    expect(ev2.message).toContain("DENY");
    expect(ev2.message).toContain("blocked by rule");

    const ev3 = broadcaster.emit({ type: "tool.end", tool: "code.exec", state: "succeeded", durationMs: 42 });
    expect(ev3.category).toBe("tool");
    expect(ev3.severity).toBe("success");
    expect(ev3.message).toContain("succeeded in 42ms");
  });

  it("buffers recent events and respects maxBufferSize ring buffer", () => {
    for (let i = 1; i <= 15; i++) {
      broadcaster.emit({ type: "turn.start", turn: i, taskId: "task-1" });
    }

    expect(broadcaster.bufferSize).toBe(10);
    const recent = broadcaster.getRecentEvents();
    expect(recent.length).toBe(10);
    expect(recent[0].turn).toBe(6);
    expect(recent[9].turn).toBe(15);
  });

  it("delivers events to subscribers with fine-grained filtering", () => {
    const task1Events = [];
    const policyEvents = [];

    const unsub1 = broadcaster.subscribe((e) => task1Events.push(e), { taskId: "task-1" });
    const unsub2 = broadcaster.subscribe((e) => policyEvents.push(e), { category: "policy" });

    broadcaster.emit({ type: "turn.start", taskId: "task-1", turn: 1 });
    broadcaster.emit({ type: "turn.start", taskId: "task-2", turn: 1 });
    broadcaster.emit({ type: "tool.decision", taskId: "task-2", tool: "fs.write", decision: "allow" });

    expect(task1Events.length).toBe(1);
    expect(task1Events[0].taskId).toBe("task-1");

    expect(policyEvents.length).toBe(1);
    expect(policyEvents[0].tool).toBe("fs.write");

    unsub1();
    unsub2();
  });
});

describe("Harness real-time task event streaming integration", () => {
  let tmpRoot;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "astra-broadcaster-"));
    resetHarnessCache();
  });

  afterEach(() => {
    resetHarnessCache();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("streams all runtime events during createTaskRun and runTask", async () => {
    const harness = await getHarness({
      env: { HARNESS_DATA_ROOT: tmpRoot, ASTRA_ACTOR: "test-operator" },
    });

    harness.modelRegistry.register({
      id: "openrouter/openai/gpt-4o-mini",
      v: 1,
      provider: "openrouter",
      displayName: "gpt-4o-mini",
      locality: "remote",
      capabilities: ["text", "tool_calling"],
      contextSize: 128000,
      privacyClasses: ["public", "internal"],
      status: "healthy",
    });

    // Mock gateway response so task completes successfully
    harness.gateway = {
      complete: async () => ({
        id: ulid(),
        v: 1,
        requestId: ulid(),
        model: "openrouter/openai/gpt-4o-mini",
        provider: "openrouter",
        content: "Task completed successfully with real-time streaming!",
        toolCalls: [],
        finishReason: "stop",
        usage: { inputTokens: 12, outputTokens: 8, costUsd: 0.0001, latencyMs: 15 },
        warnings: [],
      }),
    };

    const received = [];
    const { runtime, task } = await createTaskRun(harness, {
      input: "Hello Astra Realtime",
      model: "auto",
      privacyClass: "internal",
      onEvent: (event) => received.push(event),
    });

    // Initial task.created event was emitted
    expect(received.some((e) => e.type === "task.created")).toBe(true);

    const { task: done } = await runtime.runTask({
      taskId: task.id,
      workspaceId: harness.workspace.workspaceId,
    });

    expect(done.state).toBe("completed");

    const types = received.map((e) => e.type);
    expect(types).toContain("task.state");
    expect(types).toContain("turn.start");
    expect(types).toContain("model.request");
    expect(types).toContain("model.response");
    expect(types).toContain("turn.end");
    expect(types).toContain("task.done");

    // All events carry taskId and timestamp
    for (const ev of received) {
      expect(ev.taskId).toBe(task.id);
      expect(ev.ts).toBeDefined();
      expect(ev.message).toBeDefined();
    }
  });

  it("broadcasts approval and artifact events in real time", async () => {
    const harness = await getHarness({
      env: { HARNESS_DATA_ROOT: tmpRoot, ASTRA_ACTOR: "test-operator" },
    });

    const events = [];
    harness.broadcaster.subscribe((e) => events.push(e));

    const tid = ulid();
    const sid = ulid();

    // Create approval
    const approval = await harness.approvals.create({
      workspaceId: harness.workspace.workspaceId,
      sessionId: sid,
      taskId: tid,
      actorId: "test-operator",
      action: { kind: "code.exec", args: { command: "python script.py" } },
      risk: "high",
      preview: "Run script.py",
    });

    expect(events.some((e) => e.type === "approval.created")).toBe(true);

    // Decide approval
    await harness.approvals.decide({
      workspaceId: harness.workspace.workspaceId,
      approvalId: approval.id,
      decidedBy: "test-operator",
      approve: true,
    });

    expect(events.some((e) => e.type === "approval.approved")).toBe(true);

    // Put artifact
    await harness.artifactStore.put({
      workspaceId: harness.workspace.workspaceId,
      taskId: tid,
      name: "summary.md",
      content: "# Hello Artifact",
      mime: "text/markdown",
    });

    expect(events.some((e) => e.type === "artifact.put")).toBe(true);
  });
});
