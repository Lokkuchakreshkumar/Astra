# Demo 38 — Cloud → Local

**Goal:** policy-aware movement of data from an external source into the
isolated local workspace — unauthorized sources blocked, sensitive fields
redacted, provenance recorded, temporary copies cleaned up.

**Run:** `npx vitest run tests/e2e -t "DEMO 38"`

**What happens:**

1. A fixture "cloud" endpoint serves JSON containing a live-looking API key.
2. Fetching it **without an allowlist entry** is blocked
   (`EGRESS_PRIVATE_BLOCKED`).
3. With the source explicitly allowlisted, the fetch succeeds under the
   egress policy (DNS-validated, redirect-safe, size-capped).
4. The sensitive-data detector finds the key; the redaction engine replaces
   it with a deterministic placeholder — the stored copy never contains the
   secret.
5. The redacted content lands as a temporary artifact with the source URL
   in provenance; after expiry, the sweeper removes it.

**Evidence:** block code, redaction findings, placeholder-only artifact
content, provenance, sweep count — `tests/e2e/demos.test.js`.
