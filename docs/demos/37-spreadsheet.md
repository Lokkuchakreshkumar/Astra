# Demo 37 — Spreadsheet Analysis

**Goal:** ingest a workbook, answer an analytical question with source-cell
citations, and produce a revised workbook only after approval — the original
never changes silently.

**Run:** `npx vitest run tests/e2e -t "DEMO 37"`

**What happens:**

1. A fixture `sales.xlsx` (region × q1/q2) is loaded; inspection reports
   sheet structure and column types.
2. Sums are computed deterministically: q1 = 350, q2 = 275 — matched
   against hand-verified values, each carrying `sourceCells`
   (`q12:q14`).
3. A revision (`B2: 100 → 110`) builds a **new** workbook with a diff
   preview; the original file's bytes are verified unchanged.
4. The revised workbook is re-opened and re-validated (new sum 360), then
   stored as a versioned artifact.

**Evidence:** independent-calc equality, source cells, untouched original,
re-validated output — `tests/e2e/demos.test.js`.
