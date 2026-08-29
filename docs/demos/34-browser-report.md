# Demo 34 — Browser → Report

**Goal:** browse an approved site, collect evidence, and produce a grounded,
auditable report artifact — while disallowed navigation is blocked.

**Run:** `npx vitest run tests/e2e -t "DEMO 34"`

**What happens:**

1. A local fixture site ("Vendor Portal") is served on 127.0.0.1. The
   browser policy allows only `127.0.0.1`/`localhost`.
2. The Playwright browser navigates to the fixture, snapshots the text
   ("vendor ACME passed fire safety 2026-08"), and saves a screenshot into
   the workspace.
3. A navigation attempt to `https://example.com/` is made and **blocked**
   (`BROWSER_DOMAIN_BLOCKED`) — evidence the allowlist is real.
4. The document generator produces a Markdown report whose Evidence section
   cites the source URL; the artifact store persists it with provenance
   linking the screenshot.
5. The report is read back from the content-addressed store and verified to
   contain the sourced claim.

**Evidence:** assertions on snapshot content, block error code, artifact
provenance, and report content — all in `tests/e2e/demos.test.js`.
