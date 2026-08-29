# Demo 35 — Email → Reply

**Goal:** safe email retrieval, drafting, review, approval, and send — with
draft and send as distinct permissions.

**Run:** `npx vitest run tests/e2e -t "DEMO 35"`

**What happens:**

1. A test email ("Pricing question" from client@acme.com) is read through
   the scoped mailbox (INBOX only; other folders are forbidden).
2. A reply draft is created — no send capability is involved; the outbox
   stays empty.
3. A send attempt **without approval** is refused with
   `EMAIL_APPROVAL_REQUIRED` and an approval request is created carrying the
   exact payload hash.
4. The operator approves; the same payload is sent exactly once through the
   allowlisted recipient domain (`acme.com`). Replay with the same approval
   is rejected (`APPROVAL_CONSUMED`).
5. The audit ledger records the approval-linked send and the hash chain
   verifies; outputs are checked to carry no credentials.

**Evidence:** adapter outbox state before/after, refusal + approval codes,
audit verification — `tests/e2e/demos.test.js`.
