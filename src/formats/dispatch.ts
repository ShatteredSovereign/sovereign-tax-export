/**
 * Unified export dispatcher validating TaxSummaryJson v1.0, resolving tax-year/entity
 * defaults, and routing to the requested US tax-prep adapter.
 */
import { detectBookkeepingFormatHint, fail } from "../errors.js";
import { isValidCalendarDate } from "../sanitize.js";
import { assertEntityType, assertTaxYear } from "../taxonomy/index.js";
import {
  SUPPORTED_EXPORT_FORMATS,
  type EntityType,
  type ExportTieOut,
  type TaxExportFormat,
  type TaxExportOptions,
  type TaxExportResult,
  type TaxSummaryJson,
  type TaxYear,
} from "../types.js";
import { validateTaxSummary } from "../validate.js";
import { renderTaxSuiteCsv, type CsvSuiteFormat } from "./csv-suites.js";
import { renderForm8949Csv } from "./form8949.js";
import { renderTxf } from "./txf.js";
import { renderUltraTaxXlsx } from "./xlsx.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CSV_MIME = "text/csv; charset=utf-8";
const TXF_MIME = "text/plain; charset=utf-8";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const ENTITY_ALIASES: ReadonlyMap<string, EntityType> = new Map([
  ["1120s", "1120s"],
  ["1120-s", "1120s"],
  ["s-corp", "1120s"],
  ["scorp", "1120s"],
  ["1065", "1065"],
  ["partnership", "1065"],
  ["llc-partnership", "1065"],
  ["1120", "1120"],
  ["1120-c", "1120"],
  ["c-corp", "1120"],
  ["ccorp", "1120"],
  ["corporation", "1120"],
  ["1040-sch-c", "1040-sch-c"],
  ["sole-prop", "1040-sch-c"],
  ["1040-sch-e", "1040-sch-e"],
  ["sch-e", "1040-sch-e"],
  ["schedule-e", "1040-sch-e"],
  ["rental", "1040-sch-e"],
  ["1040-sch-f", "1040-sch-f"],
  ["sch-f", "1040-sch-f"],
  ["schedule-f", "1040-sch-f"],
  ["farm", "1040-sch-f"],
  ["1041", "1041"],
  ["fiduciary", "1041"],
  ["estate", "1041"],
  ["trust", "1041"],
  ["990", "990"],
  ["form-990", "990"],
  ["exempt", "990"],
]);

const CSV_SUITE_MAP: ReadonlyMap<TaxExportFormat, CsvSuiteFormat> = new Map([
  ["ultratax-csv", "ultratax-csv"],
  ["cch-csv", "cch-csv"],
  ["lacerte-csv", "lacerte-csv"],
  ["proconnect-csv", "proconnect-csv"],
  ["drake-csv", "drake-csv"],
  ["taxact-csv", "taxact-csv"],
]);

/** Validates and narrows a format string to a supported TaxExportFormat. */
export function assertExportFormat(raw: string): TaxExportFormat {
  const normalized = raw.trim().toLowerCase();
  for (const fmt of SUPPORTED_EXPORT_FORMATS) {
    if (fmt === normalized) return fmt;
  }
  fail(
    "UNSUPPORTED_FORMAT",
    'Unsupported tax export format "' + raw + '". Supported: ' + SUPPORTED_EXPORT_FORMATS.join(", "),
    detectBookkeepingFormatHint(raw),
  );
}

function assertExportDate(exportDate: string | undefined): void {
  if (exportDate === undefined) return;
  if (!ISO_DATE_RE.test(exportDate) || !isValidCalendarDate(exportDate)) {
    fail("INVALID_INPUT", 'exportDate must be a valid YYYY-MM-DD calendar date, got "' + exportDate + '"');
  }
}

function inferEntityType(doc: TaxSummaryJson, override?: EntityType): EntityType {
  if (override !== undefined) return assertEntityType(override);
  const raw = doc.entity.entityType?.trim().toLowerCase() ?? "";
  return ENTITY_ALIASES.get(raw) ?? "1040-sch-c";
}

interface AdapterPayload {
  readonly mimeType: string;
  readonly extension: string;
  readonly content: string | Uint8Array;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
  readonly skippedUnmappedCount?: number;
  readonly tieOut: ExportTieOut;
}

function runAdapter(
  format: TaxExportFormat,
  doc: TaxSummaryJson,
  ctx: { taxYear: TaxYear; entityType: EntityType; options: TaxExportOptions },
): AdapterPayload {
  if (format === "txf") {
    const out = renderTxf(doc, ctx.taxYear, ctx.entityType, ctx.options.exportDate);
    return { mimeType: TXF_MIME, extension: ".txf", ...out };
  }
  if (format === "ultratax-xlsx") {
    const out = renderUltraTaxXlsx(doc, ctx.taxYear, ctx.entityType);
    return { mimeType: XLSX_MIME, extension: ".xlsx", ...out };
  }
  if (format === "form8949-csv") {
    const out = renderForm8949Csv(doc, ctx.options.termFilter ?? "all");
    return { mimeType: CSV_MIME, extension: ".csv", unmappedCategories: [], ...out };
  }
  const csvSuite = CSV_SUITE_MAP.get(format);
  if (csvSuite !== undefined) {
    const out = renderTaxSuiteCsv(doc, csvSuite, ctx.taxYear, ctx.entityType);
    return { mimeType: CSV_MIME, extension: ".csv", ...out };
  }
  return fail("UNSUPPORTED_FORMAT", 'Unsupported tax export format "' + String(format) + '"');
}

/**
 * Validates a TaxSummaryJson v1.0 document and exports it to the requested
 * US tax-prep software format (.txf, UltraTax CSV/XLSX, CCH, Lacerte, ProConnect, Drake, TaxAct, Form 8949 CSV).
 */
export function exportTaxSummary(
  doc: TaxSummaryJson,
  options: TaxExportOptions,
): TaxExportResult {
  const format = assertExportFormat(options.format);
  const validation = validateTaxSummary(doc, options);
  assertExportDate(options.exportDate);
  const taxYear = assertTaxYear(options.taxYear ?? doc.taxYear);
  const entityType = inferEntityType(doc, options.entityType);
  const payload = runAdapter(format, doc, { taxYear, entityType, options });
  return {
    format,
    taxYear,
    entityType,
    sealVerified: validation.sealVerified,
    ...payload,
  };
}
