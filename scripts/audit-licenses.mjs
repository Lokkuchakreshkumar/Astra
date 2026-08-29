#!/usr/bin/env node
/**
 * Dependency license audit (Phase 33 / final gate).
 * Walks direct dependencies from package.json, reads each installed
 * package's license, and fails on anything outside the approved list.
 * Usage: node scripts/audit-licenses.mjs [--json]
 */
import fs from "node:fs";
import path from "node:path";

const APPROVED = new Set([
  "MIT", "MIT-0", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC",
  "CC0-1.0", "0BSD", "Python-2.0", "MPL-2.0",
]);

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const deps = { ...pkg.dependencies, ...pkg.devDependencies };

const results = [];
let failed = 0;

for (const [name, range] of Object.entries(deps)) {
  const pkgPath = path.join(root, "node_modules", name, "package.json");
  let license = "UNKNOWN";
  let version = "not-installed";
  if (fs.existsSync(pkgPath)) {
    const installed = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    version = installed.version ?? version;
    const raw = installed.license ?? installed.licenses;
    license = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.map((l) => l.type ?? l).join(" OR ") : "UNKNOWN";
    // Normalizations
    license = license.replace(/^\(|\)$/g, "").replace(/\s+OR\s+/gi, " OR ");
  }
  const licenses = license.split(/\s+OR\s+/i).map((l) => l.trim());
  const ok = licenses.some((l) => APPROVED.has(l));
  if (!ok) failed += 1;
  results.push({ package: name, declared: range, version, license, approved: ok });
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(results, null, 2));
} else {
  for (const r of results) {
    console.log(`${r.approved ? "OK  " : "FAIL"} ${r.package}@${r.version} — ${r.license}`);
  }
}
console.log(`\n${results.length} direct dependencies, ${failed} with unapproved licenses.`);
process.exit(failed ? 1 : 0);
