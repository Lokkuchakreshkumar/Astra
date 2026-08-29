/**
 * Spreadsheet Agent (Phase 21) — read, analyze, and transform workbook data
 * without silently corrupting formulas or types. All analysis is
 * deterministic (no generated code); every result cites its source cells;
 * mutations produce a new workbook + diff preview, never in-place edits.
 */
import XLSX from "./xlsx.js";

export class SpreadsheetError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Load a workbook preserving formulas (cell.f) and raw values. */
export function loadWorkbook(filePath) {
  let wb;
  try {
    wb = XLSX.readFile(filePath, { dense: false, cellFormula: true, cellDates: true });
  } catch (err) {
    throw new SpreadsheetError("SHEET_PARSE_FAILED", `cannot parse workbook: ${String(err?.message ?? err).slice(0, 200)}`);
  }
  return wb;
}

/** Structure inspection: sheets, dimensions, column types, formula count. */
export function inspectWorkbook(wb) {
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const ref = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]) : null;
    const rows = ref ? ref.e.r - ref.s.r + 1 : 0;
    const cols = ref ? ref.e.c - ref.s.c + 1 : 0;
    let formulas = 0;
    const columnTypes = {};
    const TYPE_RANK = { text: 0, boolean: 1, date: 2, number: 3, formula: 4 };
    if (ref) {
      for (let r = ref.s.r; r <= Math.min(ref.e.r, ref.s.r + 50); r++) {
        for (let c = ref.s.c; c <= ref.e.c; c++) {
          const cell = ws[XLSX.utils.encode_cell({ r, c })];
          if (!cell) continue;
          if (cell.f) formulas += 1;
          const colLetter = XLSX.utils.encode_col(c);
          const type = cell.f ? "formula" : cell.t === "n" ? "number" : cell.t === "d" ? "date" : cell.t === "b" ? "boolean" : "text";
          // The richest type seen wins — headers don't hide formula columns.
          if ((TYPE_RANK[type] ?? 0) > (TYPE_RANK[columnTypes[colLetter]] ?? -1)) {
            columnTypes[colLetter] = type;
          }
        }
      }
    }
    return { sheet: name, rows, cols, formulas, columnTypes };
  });
}

/** Rows of a sheet as objects with 1-based row numbers and cell refs. */
export function sheetRows(wb, sheetName) {
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new SpreadsheetError("SHEET_NOT_FOUND", `no sheet named ${sheetName}`);
  const ref = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]) : null;
  if (!ref) return [];
  const headers = [];
  for (let c = ref.s.c; c <= ref.e.c; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: ref.s.r, c })];
    headers.push(cell ? String(cell.v ?? "") : `col${c}`);
  }
  const rows = [];
  for (let r = ref.s.r + 1; r <= ref.e.r; r++) {
    const values = {};
    let hasData = false;
    for (let c = ref.s.c; c <= ref.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      const header = headers[c - ref.s.c];
      values[header] = cell ? (cell.f !== undefined ? { formula: cell.f, value: cell.v } : cell.v) : null;
      if (cell && cell.v !== undefined && cell.v !== null && cell.v !== "") hasData = true;
    }
    if (hasData) rows.push({ rowNumber: r + 1, values });
  }
  return { headers, rows };
}

const AGGREGATIONS = ["sum", "avg", "min", "max", "count"];

/**
 * Aggregate a numeric column, optionally grouped. Every returned figure
 * carries the source cell range it was computed from.
 */
export function aggregate(wb, { sheet, column, op, filter = null, groupBy = null }) {
  if (!AGGREGATIONS.includes(op)) throw new SpreadsheetError("SHEET_OP_INVALID", `unknown aggregation ${op}`);
  const { rows } = sheetRows(wb, sheet);
  const filtered = filter ? rows.filter((r) => String(r.values[filter.column]?.value ?? r.values[filter.column]) === String(filter.equals)) : rows;

  const groups = new Map();
  for (const row of filtered) {
    const key = groupBy ? String(row.values[groupBy]?.value ?? row.values[groupBy] ?? "") : "__all__";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  const results = [];
  for (const [key, groupRows] of groups) {
    const cells = [];
    const nums = [];
    for (const row of groupRows) {
      const v = row.values[column];
      const raw = v && typeof v === "object" ? v.value : v;
      if (typeof raw === "number" && Number.isFinite(raw)) {
        nums.push(raw);
        cells.push(`${column}${row.rowNumber}`);
      }
    }
    let value;
    switch (op) {
      case "sum": value = nums.reduce((a, b) => a + b, 0); break;
      case "avg": value = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null; break;
      case "min": value = nums.length ? Math.min(...nums) : null; break;
      case "max": value = nums.length ? Math.max(...nums) : null; break;
      case "count": value = nums.length; break;
    }
    results.push({ group: key === "__all__" ? null : key, op, column, value, sourceCells: cells, rowCount: groupRows.length });
  }
  return { sheet, results };
}

/**
 * Build a NEW workbook from an original + row updates, and produce a diff
 * preview. The original file is never touched (destructive changes require
 * explicit approval upstream and a separate write step).
 */
export function buildRevisedWorkbook(wb, { sheet, updates }) {
  const clone = XLSX.utils.book_new();
  for (const name of wb.SheetNames) {
    clone.SheetNames.push(name);
    clone.Sheets[name] = { ...wb.Sheets[name] };
  }
  const ws = clone.Sheets[sheet];
  if (!ws) throw new SpreadsheetError("SHEET_NOT_FOUND", `no sheet named ${sheet}`);
  const changes = [];
  for (const u of updates) {
    const addr = u.cell;
    const before = ws[addr] ? (ws[addr].f !== undefined ? `=${ws[addr].f}` : ws[addr].v) : null;
    ws[addr] = { t: typeof u.value === "number" ? "n" : "s", v: u.value };
    changes.push({ cell: addr, before, after: u.value });
  }
  return { workbook: clone, diff: { sheet, changes } };
}

/** Round-trip check: formulas survive load/save (not flattened to values). */
export function formulasPreserved(wb, sheetName) {
  const ws = wb.Sheets[sheetName];
  const kept = [];
  for (const addr of Object.keys(ws)) {
    if (addr.startsWith("!")) continue;
    if (ws[addr].f !== undefined) kept.push({ cell: addr, formula: ws[addr].f });
  }
  return kept;
}
