/**
 * Unified export dispatcher validating TaxSummaryJson v1.0, resolving tax-year/entity
 * defaults, and routing to the requested US tax-prep adapter.
 */
import { detectBookkeepingFormatHint, fail } from "../errors.js";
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

const CSV_MIME = "text/csv; charset=utf-8";
const TXF_MIME = "text/plain; charset=utf-8";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const ENTITY_ALIASES: Readonly<Record<string, EntityType>> = {
  "1120s": "1120s",
  "1120-s": "1120s",
  "s-corp": "1120s",
  scorp: "1120s",
  "1065": "1065",
  partnership: "1065",
  "llc-partnership": "1065",
  "1040-sch-c": "1040-sch-c",
  "sole-prop": "1040-sch-c",
};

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

function inferEntityType(doc: TaxSummaryJson, override?: EntityType): EntityType {
  if (override !== undefined) return assertEntityType(override);
  const raw = doc.entity.entityType?.trim().toLowerCase() ?? "";
  return ENTITY_ALIASES[raw] ?? "1040-sch-c";
}

function isCsvSuite(format: TaxExportFormat): format is CsvSuiteFormat {
  return (
    format === "ultratax-csv" ||
    format === "cch-csv" ||
    format === "lacerte-csv" ||
    format === "drake-csv"
  );
}

interface AdapterPayload {
  readonly mimeType: string;
  readonly extension: string;
  readonly content: string | Uint8Array;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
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
  if (isCsvSuite(format)) {
    const out = renderTaxSuiteCsv(doc, format, ctx.taxYear, ctx.entityType);
    return { mimeType: CSV_MIME, extension: ".csv", ...out };
  }
  return fail("UNSUPPORTED_FORMAT", 'Unsupported tax export format "' + String(format) + '"');
}

/**
 * Validates a TaxSummaryJson v1.0 document and exports it to the requested
 * US tax-prep software format (.txf, UltraTax CSV/XLSX, CCH, Lacerte, Drake, Form 8949 CSV).
 */
export function exportTaxSummary(
  doc: TaxSummaryJson,
  options: TaxExportOptions,
): TaxExportResult {
  const format = assertExportFormat(options.format);
  const validation = validateTaxSummary(doc, options);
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
