/**
 * Loads CSV, XLSX, or TaxSummaryJson bytes into intake accounts or a ready document.
 */
import { fail } from "../errors.js";
import { safeJsonParse } from "../sanitize.js";
import type { TaxSummaryJson } from "../types.js";
import { validateTaxSummary } from "../validate.js";
import type { IntakeAccount } from "./accounts.js";
import { parseCsvTable, type SheetTable } from "./csv-table.js";
import { looksLikeTransactions, mapSheetHeaders } from "./headers.js";
import { MAX_SHEET_BYTES, assertByteCap } from "./limits.js";
import { parseTransactionTable } from "./transactions.js";
import { parseTrialBalanceTable } from "./trial-balance.js";
import { parseXlsxTable } from "./xlsx-read.js";

/** Result of reading an uploaded file. */
export type LoadedSheet =
  | { readonly kind: "accounts"; readonly source: "trial-balance" | "transactions"; readonly accounts: readonly IntakeAccount[] }
  | { readonly kind: "summary"; readonly document: TaxSummaryJson };

function sheetFromBytes(fileName: string, bytes: Uint8Array): SheetTable {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) return parseXlsxTable(bytes);
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return parseCsvTable(Buffer.from(bytes).toString("utf8"));
  fail("INVALID_INPUT", "Use a CSV spreadsheet, Excel workbook, or TaxSummaryJson file");
}

function loadJsonSummary(bytes: Uint8Array): TaxSummaryJson {
  const parsed = safeJsonParse(Buffer.from(bytes).toString("utf8"), "TaxSummaryJson");
  validateTaxSummary(parsed, { allowUnsealed: true });
  return parsed as TaxSummaryJson;
}

function accountsFromTable(table: SheetTable): LoadedSheet {
  const columns = mapSheetHeaders(table.headers);
  if (looksLikeTransactions(columns)) {
    return { kind: "accounts", source: "transactions", accounts: parseTransactionTable(table) };
  }
  return { kind: "accounts", source: "trial-balance", accounts: parseTrialBalanceTable(table) };
}

/** Detects file type from the name and magic bytes, then parses it. */
export function loadUploadedSheet(fileName: string, bytes: Uint8Array): LoadedSheet {
  assertByteCap(bytes.length, MAX_SHEET_BYTES, "Upload");
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".json")) return { kind: "summary", document: loadJsonSummary(bytes) };
  if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    return accountsFromTable(parseXlsxTable(bytes));
  }
  return accountsFromTable(sheetFromBytes(fileName, bytes));
}
