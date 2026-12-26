/**
 * Documented adapter field-width constraints and deterministic truncation.
 * Truncation never mutates amounts; it only shortens text identifiers.
 */
import type { TaxExportFormat } from "../types.js";

/** Named text fields that adapters may truncate. */
export type TruncatableField = "accountNumber" | "description" | "payee" | "identifier";

/** Per-adapter maximum character widths for text fields. */
export interface AdapterFieldWidths {
  readonly accountNumber: number;
  readonly description: number;
  readonly payee: number;
  readonly identifier: number;
}

/** One truncated field reported by round-trip diagnostics. */
export interface TruncatedFieldWarning {
  readonly adapter: TaxExportFormat | "k1-csv" | "k1-json";
  readonly field: TruncatableField;
  readonly original: string;
  readonly truncated: string;
  readonly maxWidth: number;
}

const WIDTH_TXF: AdapterFieldWidths = {
  accountNumber: 20,
  description: 80,
  payee: 80,
  identifier: 20,
};
const WIDTH_ULTRATAX: AdapterFieldWidths = {
  accountNumber: 20,
  description: 40,
  payee: 40,
  identifier: 20,
};
const WIDTH_CCH: AdapterFieldWidths = {
  accountNumber: 15,
  description: 40,
  payee: 40,
  identifier: 15,
};
const WIDTH_LACERTE: AdapterFieldWidths = {
  accountNumber: 10,
  description: 30,
  payee: 30,
  identifier: 10,
};
const WIDTH_PROCONNECT: AdapterFieldWidths = {
  accountNumber: 20,
  description: 40,
  payee: 40,
  identifier: 20,
};
const WIDTH_DRAKE: AdapterFieldWidths = {
  accountNumber: 10,
  description: 30,
  payee: 30,
  identifier: 10,
};
const WIDTH_TAXACT: AdapterFieldWidths = {
  accountNumber: 20,
  description: 40,
  payee: 40,
  identifier: 20,
};
const WIDTH_FORM8949: AdapterFieldWidths = {
  accountNumber: 20,
  description: 80,
  payee: 80,
  identifier: 20,
};

const WIDTHS: ReadonlyMap<TaxExportFormat, AdapterFieldWidths> = new Map([
  ["txf", WIDTH_TXF],
  ["ultratax-csv", WIDTH_ULTRATAX],
  ["ultratax-xlsx", WIDTH_ULTRATAX],
  ["cch-csv", WIDTH_CCH],
  ["lacerte-csv", WIDTH_LACERTE],
  ["proconnect-csv", WIDTH_PROCONNECT],
  ["drake-csv", WIDTH_DRAKE],
  ["taxact-csv", WIDTH_TAXACT],
  ["form8949-csv", WIDTH_FORM8949],
]);

/** Returns documented field widths for a tax-prep adapter. */
export function getAdapterFieldWidths(format: TaxExportFormat): AdapterFieldWidths {
  return WIDTHS.get(format) ?? WIDTH_ULTRATAX;
}

/** Truncates a text field to maxWidth characters without altering shorter values. */
export function truncateField(value: string, maxWidth: number): string {
  if (value.length <= maxWidth) return value;
  return value.slice(0, maxWidth);
}

/** Builds a truncation warning when a field exceeds the adapter width. */
export function truncationWarning(
  adapter: TruncatedFieldWarning["adapter"],
  field: TruncatableField,
  original: string,
  maxWidth: number,
): TruncatedFieldWarning | undefined {
  if (original.length <= maxWidth) return undefined;
  return {
    adapter,
    field,
    original,
    truncated: original.slice(0, maxWidth),
    maxWidth,
  };
}
