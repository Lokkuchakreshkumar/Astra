import { verifyLedger, verifyAuditChain } from "../../../../lib/harness/audit.js";

// GET /api/audit/verify — Verifies today's ledger integrity
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") || undefined;
  const report = verifyLedger(date);
  return Response.json(report);
}

// POST /api/audit/verify — Verifies an arbitrary array of chained audit blocks or date
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { date, blocks } = body || {};

  if (Array.isArray(blocks)) {
    const report = verifyAuditChain(blocks);
    return Response.json(report);
  }

  const report = verifyLedger(date);
  return Response.json(report);
}
