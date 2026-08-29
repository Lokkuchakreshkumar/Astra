# Dependency / License Ledger

Policy (from the master checklist): open-source only, prefer permissive OSI
licenses, no proprietary SDKs or paid SaaS as hard dependencies, verify
license from the project repository before install, audit before release.

Audit commands: `npm audit` (last run 2026-08-29: **0 vulnerabilities**),
`node scripts/audit-licenses.mjs` (last run 2026-08-29: **36 direct deps, 0 unapproved licenses**),
secret scan over tracked files (**clean**).

## Runtime dependencies added by the harness build

| Package | Version | Purpose | Repository | License | Runtime-critical? | Security review | Approved |
|---|---|---|---|---|---|---|---|
| zod | 4.5.1 | Contract/schema validation at every boundary | https://github.com/colinhacks/zod | MIT | yes | zero-dep, actively maintained, npm audit clean | yes |
| ulid | 3.0.2 | Time-ordered URL-safe contract ids | https://github.com/ulid/javascript | MIT | yes | tiny, zero-dep, maintained | yes |
| ajv | 8.20.0 | JSON Schema validation for tool args | https://github.com/ajv-validator/ajv | MIT | yes | de-facto standard, maintained, audit clean | yes |
| jimp | 1.6.1 | Image crop/normalization for vision pipeline | https://github.com/jimp-dev/jimp | MIT | yes | pure-JS, maintained, audit clean | yes |
| jszip | 3.10.1 | PPTX package reading | https://github.com/Stuk/jszip | MIT (or GPL-3.0; MIT selected) | yes | long-maintained, audit clean | yes |
| xlsx (SheetJS CE) | 0.20.3 (cdn.sheetjs.com tarball — official channel; npm registry 0.18.5 had GHSA-4r6h-8v6p-xvw6 + GHSA-5pgg-2g8v-p4x9, unfixed) | XLSX/CSV parsing (Community Edition only) | https://github.com/SheetJS/sheetjs | Apache-2.0 | yes | upgraded past both advisories; npm audit clean; `set_fs` wired for Vite bundling | yes |
| mammoth | 1.12.2 | DOCX text extraction | https://github.com/mwilliamson/mammoth.js | BSD-2-Clause | yes | focused, maintained, audit clean | yes |
| docx | 9.7.1 | DOCX generation (Phase 22) | https://github.com/dolanmiu/docx | MIT | yes | de-facto standard, audit clean | yes |
| pdfkit | 0.20.1 | PDF generation (Phase 22) | https://github.com/foliojs/pdfkit | MIT | yes | established, audit clean | yes |
| nodemailer | 9.0.6 | SMTP send adapter (Phase 20) | https://github.com/nodemailer/nodemailer | MIT-0 | yes | the standard SMTP lib, audit clean | yes |
| imapflow | 1.7.6 | IMAP read adapter (Phase 20) | https://github.com/postalsys/imapflow | MIT | yes | maintained, audit clean | yes |

## Dev dependencies added by the harness build

| Package | Version | Purpose | Repository | License | Runtime-critical? | Security review | Approved |
|---|---|---|---|---|---|---|---|
| vitest | 4.1.11 | Unit/integration/security test runner | https://github.com/vitest-dev/vitest | MIT | no (dev) | actively maintained, npm audit clean | yes |
| playwright | 1.62.1 | Browser automation (Phase 10) | https://github.com/microsoft/playwright | Apache-2.0 | no (runtime tool, chromium fetched separately) | stewarded by Microsoft, audit clean | yes |

## Pre-existing project dependencies (baseline, kept)

| Package | Version | Purpose | Repository | License | Runtime-critical? | Notes |
|---|---|---|---|---|---|---|
| next | ^16.3.2 | UI + API server framework | https://github.com/vercel/next.js | MIT | yes | breaking-change docs under node_modules/next/dist/docs |
| react / react-dom | ^19.2.8 | UI | https://github.com/facebook/react | MIT | yes | |
| tailwindcss / @tailwindcss/postcss | ^4.0.6 | styling | https://github.com/tailwindlabs/tailwindcss | MIT | yes | |
| lucide-react | ^0.475.0 | icons | https://github.com/lucide-icons/lucide | ISC | yes | |
| motion | ^12.4.7 | animation | https://github.com/motiondivision/motion | MIT | yes | |
| react-markdown / remark-gfm | ^10.1.0 / ^4.0.1 | markdown rendering | https://github.com/remarkjs/react-markdown | MIT | yes | |
| react-syntax-highlighter | ^16.1.1 | code blocks | https://github.com/react-syntax-highlighter/react-syntax-highlighter | MIT | yes | |
| clsx / tailwind-merge | ^2.1.1 / ^3.0.1 | class composition | https://github.com/lukeed/clsx · https://github.com/dcastil/tailwind-merge | MIT | yes | |
| cobe / maplibre-gl / glimm / simple-icons / @icons-pack/react-simple-icons | various | landing-page visuals | respective repos | MIT / BSD-3 / MIT / CC0-1.0+MIT / MIT | no (landing only) | verify before reuse in workbench |

## Python sidecar dependencies (existing)

See `services/document-intelligence/requirements.txt` and
`../astra/rag_service/requirements.txt` — Tesseract OCR (Apache-2.0 engine),
FastAPI, pandas, openpyxl, pypdf, python-docx, ragflow-sdk. All open-source;
audit with `pip-licenses` before release gate.

## External open-source services referenced (optional, self-hostable)

| Service | License | Role |
|---|---|---|
| Ollama | MIT | local model serving (planned) |
| RAGFlow | Apache-2.0 | RAG/KB backend (existing sidecar) |
| Tesseract OCR | Apache-2.0 | OCR engine (existing sidecar) |
| Playwright | Apache-2.0 | browser automation (planned) |

Cloud providers (OpenRouter) remain **optional adapters** — never a hard
dependency; the local path (Ollama + local tools) covers core functionality.
