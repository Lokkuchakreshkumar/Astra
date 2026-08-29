# Demo 36 — Coding Agent

**Goal:** repository understanding, patch-based modification, sandboxed test
execution, failure recovery, and a reviewable final diff.

**Run:** `npx vitest run tests/e2e -t "DEMO 36"`

**What happens:**

1. A fixture repo contains `calc.py` with a bug (`a - b`) and a pytest test
   expecting `a + b`.
2. The agent runs the tests through `code.exec` in the disposable sandbox —
   they fail (red).
3. The agent applies a unified-diff patch via `code.apply_patch`
   (context-verified, traversal-proof).
4. Tests re-run — they pass (green). The trace records the red→green
   recovery as tool observations.
5. Every invocation is recorded with a policy decision id; the workspace
   file shows the final reviewable diff.

**Evidence:** failing-then-passing tool outputs, patched file content,
policy-bound invocation records, trace spans — `tests/e2e/demos.test.js`.
