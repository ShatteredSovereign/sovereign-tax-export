/**
 * Typed error definitions and neutral diagnostic cross-hints for out-of-scope formats.
 */

/** Machine-readable error codes emitted by sovereign-tax-export. */
export type TaxExportErrorCode =
  | "INVALID_INPUT"
  | "INVALID_SCHEMA"
  | "UNSAFE_OBJECT_KEY"
  | "SEAL_MISSING"
  | "SEAL_MISMATCH"
  | "UNBALANCED_TRIAL_BALANCE"
  | "TIE_OUT_MISMATCH"
  | "UNSUPPORTED_FORMAT"
  | "UNSUPPORTED_TAX_YEAR"
  | "UNSUPPORTED_ENTITY_TYPE"
  | "MISSING_DISPOSITIONS"
  | "BALANCE_SHEET_IMBALANCE"
  | "GATE_FAILED"
  | "STORAGE_ERROR"
  | "CLI_USAGE_ERROR"
  | "MALFORMED_ROW"
  | "K1_CROSSFOOT_MISMATCH"
  | "INVALID_EIN"
  | "INVALID_SSN"
  | "INVALID_TIN"
  | "INVALID_TIN_LAST4"
  | "FORM_990_TIE_OUT"
  | "FORM_1041_DNI"
  | "FORM_1041_EXEMPTION"
  | "TXF_UNMAPPED_AMOUNT";

/** Bookkeeping formats handled by sovereign-accounting rather than sovereign-tax-export. */
const BOOKKEEPING_FORMATS: ReadonlySet<string> = new Set([
  "qbd-iif",
  "qbo-csv",
  "xero-csv",
  "generic-csv",
  "iif",
]);

const ACCOUNTING_REPO_URL = "https://github.com/ShatteredSovereign/sovereign-accounting";
const PDF_TO_XLSX_REPO_URL = "https://github.com/ShatteredSovereign/sovereign-pdf-to-xlsx";

/** Structured error thrown by sovereign-tax-export validation, adapters, and CLI parsing. */
export class TaxExportError extends Error {
  readonly code: TaxExportErrorCode;
  readonly diagnosticHint?: string;

  constructor(code: TaxExportErrorCode, message: string, diagnosticHint?: string) {
    super(message);
    this.name = "TaxExportError";
    this.code = code;
    if (diagnosticHint !== undefined) {
      this.diagnosticHint = diagnosticHint;
    }
  }
}

/** Throws a TaxExportError with the specified code, message, and optional neutral hint. */
export function fail(
  code: TaxExportErrorCode,
  message: string,
  diagnosticHint?: string,
): never {
  throw new TaxExportError(code, message, diagnosticHint);
}

/**
 * Returns a neutral, factual diagnostic hint when a caller passes a bookkeeping format
 * handled by sovereign-accounting. Returns undefined for unrelated values.
 */
export function detectBookkeepingFormatHint(format: string): string | undefined {
  const normalized = format.trim().toLowerCase();
  if (BOOKKEEPING_FORMATS.has(normalized)) {
    return (
      `Hint: "${format}" is a bookkeeping-software format. ` +
      `Use ShatteredSovereign/sovereign-accounting (${ACCOUNTING_REPO_URL}) ` +
      `for QuickBooks, Xero, and generic GL exports.`
    );
  }
  return undefined;
}

/**
 * Returns a neutral, factual diagnostic hint when a caller passes a raw PDF path
 * instead of a TaxSummaryJson file. Returns undefined for non-PDF paths.
 */
export function detectPdfInputHint(inputPath: string): string | undefined {
  if (inputPath.trim().toLowerCase().endsWith(".pdf")) {
    return (
      `Hint: "${inputPath}" is a PDF file, not a TaxSummaryJson v1.0 document. ` +
      `Use ShatteredSovereign/sovereign-pdf-to-xlsx (${PDF_TO_XLSX_REPO_URL}) ` +
      `to extract financial tables from raw PDFs.`
    );
  }
  return undefined;
}
