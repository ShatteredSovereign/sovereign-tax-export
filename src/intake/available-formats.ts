/**
 * Lists export formats that can actually produce a file for the current document.
 */
import { getTaxonomy } from "../taxonomy/index.js";
import {
  SUPPORTED_EXPORT_FORMATS,
  type EntityType,
  type TaxExportFormat,
  type TaxSummaryJson,
  type TaxYear,
} from "../types.js";

/** One format the workspace may offer. */
export interface AvailableFormat {
  readonly format: TaxExportFormat;
  readonly software: string;
  readonly fileType: string;
  readonly use: string;
}

const FORMAT_LABELS: ReadonlyMap<TaxExportFormat, AvailableFormat> = new Map([
  ["txf", { format: "txf", software: "Tax Exchange Format (TXF)", fileType: "TXF file", use: "Transfer tax amounts to compatible tax software" }],
  ["ultratax-csv", { format: "ultratax-csv", software: "UltraTax", fileType: "CSV spreadsheet", use: "Import amounts into UltraTax" }],
  ["ultratax-xlsx", { format: "ultratax-xlsx", software: "UltraTax", fileType: "Excel workbook", use: "Import amounts into UltraTax" }],
  ["cch-csv", { format: "cch-csv", software: "CCH", fileType: "CSV spreadsheet", use: "Import amounts into CCH" }],
  ["lacerte-csv", { format: "lacerte-csv", software: "Lacerte", fileType: "CSV spreadsheet", use: "Import amounts into Lacerte" }],
  ["proconnect-csv", { format: "proconnect-csv", software: "ProConnect", fileType: "CSV spreadsheet", use: "Import amounts into ProConnect" }],
  ["drake-csv", { format: "drake-csv", software: "Drake", fileType: "CSV spreadsheet", use: "Import amounts into Drake" }],
  ["taxact-csv", { format: "taxact-csv", software: "TaxAct", fileType: "CSV spreadsheet", use: "Import amounts into TaxAct" }],
  ["form8949-csv", { format: "form8949-csv", software: "Form 8949", fileType: "CSV spreadsheet", use: "Transfer sales of capital assets" }],
]);

function taxonomyHasTxf(taxYear: TaxYear, entityType: EntityType): boolean {
  return getTaxonomy(taxYear, entityType).some((row) => row.txfRef > 0);
}

function formatWorks(format: TaxExportFormat, doc: TaxSummaryJson, entityType: EntityType): boolean {
  if (format === "form8949-csv") return (doc.dispositions ?? []).length > 0;
  if (format === "txf") return taxonomyHasTxf(doc.taxYear as TaxYear, entityType);
  return true;
}

/** Returns only the formats that can emit a real file for this return. */
export function listWorkingFormats(
  doc: TaxSummaryJson,
  entityType: EntityType,
): readonly AvailableFormat[] {
  const year = doc.taxYear as TaxYear;
  const out: AvailableFormat[] = [];
  for (const format of SUPPORTED_EXPORT_FORMATS) {
    if (!formatWorks(format, { ...doc, taxYear: year }, entityType)) continue;
    const label = FORMAT_LABELS.get(format);
    if (label !== undefined) out.push(label);
  }
  return out;
}

/** Looks up the download file name stem and extension metadata. */
export function formatLabel(format: TaxExportFormat): AvailableFormat {
  const label = FORMAT_LABELS.get(format);
  return label ?? { format, software: format, fileType: "Export file", use: "Transfer tax information" };
}
