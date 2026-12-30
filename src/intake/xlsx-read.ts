/**
 * Reads the first worksheet of an .xlsx workbook into a header/row table.
 */
import { fail } from "../errors.js";
import { parseCsvTable, type SheetTable } from "./csv-table.js";
import { MAX_SHEET_BYTES, MAX_SHEET_COLS, assertByteCap } from "./limits.js";
import { firstSheetPath, parseSharedStrings, parseSheetGrid } from "./xlsx-xml.js";
import { readZipMembers, zipMemberText } from "./zip-read.js";

function gridToTable(grid: readonly (readonly string[])[]): SheetTable {
  const nonempty = grid.filter((row) => row.some((cell) => cell.trim().length > 0));
  if (nonempty.length === 0) fail("INVALID_INPUT", "Excel workbook has no data");
  const width = Math.max(...nonempty.map((row) => row.length));
  if (width > MAX_SHEET_COLS) fail("INVALID_INPUT", "Spreadsheet exceeds " + String(MAX_SHEET_COLS) + " columns");
  const lines = nonempty.map((row) => {
    const cells = [];
    for (let i = 0; i < width; i += 1) cells.push(csvEscape(row[i] ?? ""));
    return cells.join(",");
  });
  return parseCsvTable(lines.join("\n"));
}

function csvEscape(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return '"' + value.replace(/"/g, '""') + '"';
  }
  return value;
}

/** Parses an .xlsx buffer into the same table shape as a CSV import. */
export function parseXlsxTable(bytes: Uint8Array): SheetTable {
  assertByteCap(bytes.length, MAX_SHEET_BYTES, "Workbook");
  const members = readZipMembers(bytes);
  const workbook = zipMemberText(members, "xl/workbook.xml");
  const rels = zipMemberText(members, "xl/_rels/workbook.xml.rels") ?? "";
  if (workbook === undefined) fail("INVALID_INPUT", "Excel workbook is missing xl/workbook.xml");
  const sheetPath = firstSheetPath(workbook, rels);
  const sheet = zipMemberText(members, sheetPath);
  if (sheet === undefined) fail("INVALID_INPUT", "Excel workbook is missing its first worksheet");
  const shared = parseSharedStrings(zipMemberText(members, "xl/sharedStrings.xml"));
  return gridToTable(parseSheetGrid(sheet, shared));
}
