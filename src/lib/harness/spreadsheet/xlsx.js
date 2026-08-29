/**
 * SheetJS entry point — wires node:fs into XLSX (required by the 0.20.x
 * CDN build when bundled by Vite/Vitest) and re-exports the module.
 * Import XLSX from here everywhere.
 */
import fs from "node:fs";
import * as XLSX from "xlsx";

XLSX.set_fs(fs);

export default XLSX;
export * from "xlsx";
