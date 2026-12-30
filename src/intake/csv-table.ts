/**
 * RFC 4180 CSV table reader with row/column caps. Quoted newlines are rejected
 * so a hostile file cannot hide extra records inside one cell.
 */
import { fail } from "../errors.js";
import { MAX_SHEET_COLS, MAX_SHEET_ROWS } from "./limits.js";

/** One parsed spreadsheet as a header row plus data rows. */
export interface SheetTable {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

interface CsvScan {
  cells: string[];
  current: string;
  inQuotes: boolean;
  index: number;
}

function consumeQuoted(scan: CsvScan, line: string): void {
  const ch = line.charAt(scan.index);
  if (ch !== '"') {
    scan.current += ch;
    return;
  }
  if (line.charAt(scan.index + 1) === '"') {
    scan.current += '"';
    scan.index += 1;
    return;
  }
  scan.inQuotes = false;
}

function consumeBare(scan: CsvScan, ch: string): void {
  if (ch === '"') {
    scan.inQuotes = true;
    return;
  }
  if (ch === ",") {
    scan.cells.push(scan.current);
    scan.current = "";
    return;
  }
  scan.current += ch;
}

function parseCsvLine(line: string, lineNumber: number): string[] {
  const scan: CsvScan = { cells: [], current: "", inQuotes: false, index: 0 };
  while (scan.index < line.length) {
    if (scan.inQuotes) consumeQuoted(scan, line);
    else consumeBare(scan, line.charAt(scan.index));
    scan.index += 1;
  }
  if (scan.inQuotes) fail("MALFORMED_ROW", "CSV line " + String(lineNumber) + ": unclosed quoted field");
  scan.cells.push(scan.current);
  if (scan.cells.length > MAX_SHEET_COLS) {
    fail("INVALID_INPUT", "CSV line " + String(lineNumber) + " exceeds " + String(MAX_SHEET_COLS) + " columns");
  }
  return scan.cells.map((cell) => cell.trim());
}

function splitCsvLines(text: string): string[] {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  return normalized.split("\n");
}

function isBlankRow(cells: readonly string[]): boolean {
  return cells.every((cell) => cell.length === 0);
}

function keepCsvLine(line: string, index: number, total: number): boolean {
  return !(line.length === 0 && index === total - 1);
}

function collectCsvRows(lines: readonly string[]): string[][] {
  const parsed: string[][] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (!keepCsvLine(line, i, lines.length)) continue;
    const cells = parseCsvLine(line, i + 1);
    if (isBlankRow(cells)) continue;
    parsed.push(cells);
    if (parsed.length > MAX_SHEET_ROWS + 1) {
      fail("INVALID_INPUT", "Spreadsheet exceeds " + String(MAX_SHEET_ROWS) + " data rows");
    }
  }
  return parsed;
}

/** Parses a CSV spreadsheet into headers and data rows. */
export function parseCsvTable(text: string): SheetTable {
  const parsed = collectCsvRows(splitCsvLines(text));
  const headers = parsed[0];
  if (headers === undefined || headers.every((h) => h.length === 0)) {
    fail("INVALID_INPUT", "Spreadsheet is missing a header row");
  }
  return { headers, rows: parsed.slice(1) };
}
