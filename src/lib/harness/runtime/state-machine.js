/**
 * Task & session state machines (CONTRACTS.md §1-2).
 * Illegal transitions throw StateTransitionError — callers must not catch
 * and continue; an illegal transition means a runtime bug or tampered state.
 */
import { TERMINAL_TASK_STATES } from "../contracts/tasks.js";

export class StateTransitionError extends Error {
  constructor(entity, from, to) {
    super(`Invalid ${entity} transition: ${from} → ${to}`);
    this.code = entity === "task" ? "TASK_STATE_INVALID" : "SESSION_STATE_INVALID";
    this.from = from;
    this.to = to;
  }
}

const TASK_TRANSITIONS = {
  queued: ["planning", "running", "cancelled"],
  planning: ["running", "failed", "cancelled"],
  running: ["waiting_approval", "paused", "completed", "failed", "cancelled"],
  waiting_approval: ["running", "failed", "cancelled"],
  paused: ["running", "cancelled"],
  completed: [],
  failed: [],
  cancelled: [],
};

const SESSION_TRANSITIONS = {
  active: ["archived"],
  archived: [],
};

export function legalTaskTransitions(from) {
  return [...(TASK_TRANSITIONS[from] ?? [])];
}

export function canTransitionTask(from, to) {
  return (TASK_TRANSITIONS[from] ?? []).includes(to);
}

export function assertTaskTransition(from, to) {
  if (!canTransitionTask(from, to)) throw new StateTransitionError("task", from, to);
  return to;
}

export function isTerminalTaskState(state) {
  return TERMINAL_TASK_STATES.includes(state);
}

export function assertSessionTransition(from, to) {
  if (!(SESSION_TRANSITIONS[from] ?? []).includes(to)) {
    throw new StateTransitionError("session", from, to);
  }
  return to;
}
