# Contributing

## Ground rules (from the master checklist)

- Fail closed: never weaken a security check to make a test or demo pass.
- Open-source-only dependencies (MIT/Apache-2.0/BSD/ISC preferred). Record
  every new dependency in `DEPENDENCIES.md` with version, purpose, repo,
  license, and security review before install.
- Typed + validated interfaces: all boundary data goes through the Zod
  contracts in `src/lib/harness/contracts/`.
- Small composable modules over giant classes; match the style of the
  module you are changing.
- Never commit secrets, tokens, cookies, or private data.

## Workflow

1. Pick a phase row in `docs/harness/CHECKLIST_STATUS.md`.
2. Write/extend tests first where practical; every feature needs
   adversarial cases, not only happy paths.
3. `npm test`, `npm run build`, `node scripts/audit-licenses.mjs`,
   `npm audit` must all pass.
4. Update docs + the ledger row (status → DONE with evidence).
5. Commits logically grouped by phase; no git mutations without review.

## Code conventions

- ESM JavaScript (`.js`/`.jsx`), JSDoc types, Zod runtime validation.
- Errors are coded (`class XError extends Error { code }`) and safe for
  user display; internal diagnostics stay server-side.
- Tests: vitest in `tests/<area>/<name>.test.js`; fixtures in
  `tests/fixtures.js`; no network in unit tests (live-server tests spin up
  local fixtures instead).
