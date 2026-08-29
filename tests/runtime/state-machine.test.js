import { describe, it, expect } from "vitest";
import {
  assertTaskTransition,
  canTransitionTask,
  legalTaskTransitions,
  assertSessionTransition,
  isTerminalTaskState,
  StateTransitionError,
} from "@/lib/harness/runtime/state-machine.js";

describe("task state machine", () => {
  it("accepts the happy-path chain", () => {
    expect(assertTaskTransition("queued", "running")).toBe("running");
    expect(assertTaskTransition("running", "waiting_approval")).toBe("waiting_approval");
    expect(assertTaskTransition("waiting_approval", "running")).toBe("running");
    expect(assertTaskTransition("running", "completed")).toBe("completed");
  });

  it.each([
    ["queued", "completed"],
    ["queued", "waiting_approval"],
    ["completed", "running"],
    ["failed", "running"],
    ["cancelled", "queued"],
    ["waiting_approval", "completed"],
    ["paused", "completed"],
  ])("rejects illegal transition %s → %s", (from, to) => {
    expect(canTransitionTask(from, to)).toBe(false);
    expect(() => assertTaskTransition(from, to)).toThrow(StateTransitionError);
    expect(() => assertTaskTransition(from, to)).toThrowError(
      expect.objectContaining({ code: "TASK_STATE_INVALID" })
    );
  });

  it("terminal states have no outgoing transitions", () => {
    for (const s of ["completed", "failed", "cancelled"]) {
      expect(isTerminalTaskState(s)).toBe(true);
      expect(legalTaskTransitions(s)).toEqual([]);
    }
  });

  it("session archive is one-way", () => {
    expect(assertSessionTransition("active", "archived")).toBe("archived");
    expect(() => assertSessionTransition("archived", "active")).toThrow(StateTransitionError);
  });
});
