/**
 * Public entry points for versioned IRS tax-line taxonomies (2025, 2026)
 * across Form 1040 Schedule C, Form 1120-S, Form 1065, Form 1120, Form 8949, and Form 1099.
 */
import { fail } from "../errors.js";
import {
  SUPPORTED_ENTITY_TYPES,
  SUPPORTED_TAX_YEARS,
  type AccountClass,
  type EntityType,
  type TaxYear,
} from "../types.js";
import { getForm1065Taxonomy } from "./form-1065.js";
import { getForm1120Taxonomy } from "./form-1120.js";
import { getForm1120STaxonomy } from "./form-1120s.js";
import { getScheduleCTaxonomy } from "./sch-c.js";
import type { TaxLineMapping } from "./types.js";

export type {
  Form1099Mapping,
  Form8949Mapping,
  TaxLineMapping,
  TaxYearMetadata,
} from "./types.js";
export {
  getForm1099Mappings,
  getForm8949Mapping,
  getTaxYearMetadata,
  resolveForm1099Mapping,
} from "./supplemental.js";

const TAX_YEAR_2025 = 2025;
const TAX_YEAR_2026 = 2026;

const ENTITY_FORM_LABELS: ReadonlyMap<EntityType, string> = new Map([
  ["1040-sch-c", "1040 Sch C"],
  ["1120s", "1120-S"],
  ["1065", "1065"],
  ["1120", "1120"],
]);

/** Validates and narrows an integer tax year to a supported TaxYear (2025 | 2026). */
export function assertTaxYear(year: number): TaxYear {
  if (year === TAX_YEAR_2025 || year === TAX_YEAR_2026) return year;
  fail(
    "UNSUPPORTED_TAX_YEAR",
    `Unsupported tax year ${String(year)}. Supported tax years: ${SUPPORTED_TAX_YEARS.join(", ")}`,
  );
}

/** Validates and narrows a string to a supported EntityType. */
export function assertEntityType(entityType: string): EntityType {
  if (
    entityType === "1040-sch-c" ||
    entityType === "1120s" ||
    entityType === "1065" ||
    entityType === "1120"
  ) {
    return entityType;
  }
  fail(
    "UNSUPPORTED_ENTITY_TYPE",
    `Unsupported entity type "${entityType}". Supported: ${SUPPORTED_ENTITY_TYPES.join(", ")}`,
  );
}

/** Returns the full tax-line taxonomy table for a given tax year and entity type. */
export function getTaxonomy(taxYear: TaxYear, entityType: EntityType): readonly TaxLineMapping[] {
  assertTaxYear(taxYear);
  if (entityType === "1040-sch-c") return getScheduleCTaxonomy();
  if (entityType === "1120s") return getForm1120STaxonomy();
  if (entityType === "1120") return getForm1120Taxonomy();
  return getForm1065Taxonomy();
}

function unmappedFallback(category: string, accountClass: AccountClass, entityType: EntityType): TaxLineMapping {
  const form = ENTITY_FORM_LABELS.get(entityType) ?? "1065";
  return {
    category,
    accountClass,
    irsForm: form,
    irsLine: "UNMAPPED",
    description: `Unmapped category (${category})`,
    txfRef: 0,
    ultraTaxCode: "UNMAPPED",
    cchGroupCode: "UNMAPPED",
    lacerteCode: "UNMAPPED",
    drakeCode: "UNMAPPED",
    taxActCode: "UNMAPPED",
    mapped: false,
  };
}

/**
 * Resolves a TaxSummaryJson rollup category + accountClass to its IRS form line,
 * TXF v042 reference number, and vendor suite codes for the requested tax year and entity.
 */
export function resolveTaxLine(
  category: string,
  accountClass: AccountClass,
  taxYear: TaxYear,
  entityType: EntityType,
): TaxLineMapping {
  const table = getTaxonomy(taxYear, entityType);
  const normalized = category.trim().toLowerCase();
  const exact = table.find((entry) => entry.category === normalized);
  if (exact !== undefined) return exact;
  return unmappedFallback(category, accountClass, entityType);
}
