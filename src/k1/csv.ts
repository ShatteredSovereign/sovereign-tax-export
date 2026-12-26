/**
 * Strict RFC 4180 CSV parser/emitter for Schedule K-1 packages.
 * Malformed rows fail closed; rows are never silently dropped or coerced.
 */
import { fail } from "../errors.js";
import { escapeCsvText } from "../sanitize.js";

const REQUIRED_HEADERS = [
  "formType",
  "entityName",
  "taxYear",
  "recipientName",
  "ownershipPercent",
  "boxCode",
  "amountCents",
] as const;

/** One parsed K-1 CSV data row. */
export interface K1CsvRow {
  readonly formType: string;
  readonly entityName: string;
  readonly taxYear: string;
  readonly recipientName: string;
  readonly tinLast4: string;
  readonly ownershipPercent: string;
  readonly profitPercent: string;
  readonly lossPercent: string;
  readonly capitalPercent: string;
  readonly boxCode: string;
  readonly amountCents: string;
  readonly lineNumber: number;
}

function failCsv(line: number, detail: string): never {
  fail("MALFORMED_ROW", "K-1 CSV line " + String(line) + ": " + detail);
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
  if (scan.inQuotes) failCsv(lineNumber, "unclosed quoted field");
  scan.cells.push(scan.current);
  return scan.cells;
}

function splitCsvRecords(raw: string): string[] {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (normalized.trim().length === 0) fail("MALFORMED_ROW", "K-1 CSV is empty");
  return normalized.split("\n").filter((line, idx, all) => !(line.length === 0 && idx === all.length - 1));
}

function headerIndex(headers: readonly string[], name: string): number {
  return headers.findIndex((h) => h.trim() === name);
}

function requireHeaders(headers: readonly string[]): void {
  for (const name of REQUIRED_HEADERS) {
    if (headerIndex(headers, name) < 0) {
      fail("MALFORMED_ROW", 'K-1 CSV is missing required column "' + name + '"');
    }
  }
}

function cell(cells: readonly string[], headers: readonly string[], name: string): string {
  const idx = headerIndex(headers, name);
  if (idx < 0) return "";
  return (cells[idx] ?? "").trim();
}

function toRow(cells: readonly string[], headers: readonly string[], lineNumber: number): K1CsvRow {
  if (cells.length !== headers.length) {
    failCsv(lineNumber, "column count " + String(cells.length) + " does not match header count " + String(headers.length));
  }
  return {
    formType: cell(cells, headers, "formType"),
    entityName: cell(cells, headers, "entityName"),
    taxYear: cell(cells, headers, "taxYear"),
    recipientName: cell(cells, headers, "recipientName"),
    tinLast4: cell(cells, headers, "tinLast4"),
    ownershipPercent: cell(cells, headers, "ownershipPercent"),
    profitPercent: cell(cells, headers, "profitPercent"),
    lossPercent: cell(cells, headers, "lossPercent"),
    capitalPercent: cell(cells, headers, "capitalPercent"),
    boxCode: cell(cells, headers, "boxCode"),
    amountCents: cell(cells, headers, "amountCents"),
    lineNumber,
  };
}

/** Parses a K-1 CSV document into strict data rows. */
export function parseK1Csv(raw: string): readonly K1CsvRow[] {
  const records = splitCsvRecords(raw);
  const headerLine = records[0] ?? "";
  const headers = parseCsvLine(headerLine, 1).map((h) => h.trim());
  requireHeaders(headers);
  const rows: K1CsvRow[] = [];
  for (let i = 1; i < records.length; i += 1) {
    const line = records[i] ?? "";
    if (line.trim().length === 0) failCsv(i + 1, "blank rows are not allowed");
    rows.push(toRow(parseCsvLine(line, i + 1), headers, i + 1));
  }
  if (rows.length === 0) fail("MALFORMED_ROW", "K-1 CSV contains no data rows");
  return rows;
}

const EXPORT_HEADERS = [
  "formType",
  "entityName",
  "taxYear",
  "recipientName",
  "tinLast4",
  "ownershipPercent",
  "profitPercent",
  "lossPercent",
  "capitalPercent",
  "boxCode",
  "amountCents",
];

/** Emits a deterministic K-1 CSV document with CRLF line endings. */
export function renderK1Csv(rows: readonly (readonly string[])[]): string {
  const lines = [EXPORT_HEADERS.join(",")];
  for (const row of rows) {
    lines.push(row.map((value) => escapeCsvText(value)).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
