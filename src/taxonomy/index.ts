/**
 * Public entry points for versioned IRS tax-line taxonomies (2025, 2026)
 * across Form 1040 Schedules C/E/F, Form 1120-S, Form 1065, Form 1120,
 * Form 1041, Form 990, Form 8949, and Form 1099.
 */
import { fail } from "../errors.js";
import {
  SUPPORTED_ENTITY_TYPES,
  SUPPORTED_TAX_YEARS,
  type AccountClass,
  type EntityType,
  type TaxYear,
} from "../types.js";
import { formLabelForEntity, loadTaxonomyTable } from "./tables.js";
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

const SUPPORTED_ENTITY_SET: ReadonlySet<string> = new Set(SUPPORTED_ENTITY_TYPES);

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
  if (SUPPORTED_ENTITY_SET.has(entityType)) return entityType as EntityType;
  fail(
    "UNSUPPORTED_ENTITY_TYPE",
    `Unsupported entity type "${entityType}". Supported: ${SUPPORTED_ENTITY_TYPES.join(", ")}`,
  );
}

/** Returns the full tax-line taxonomy table for a given tax year and entity type. */
export function getTaxonomy(taxYear: TaxYear, entityType: EntityType): readonly TaxLineMapping[] {
  assertTaxYear(taxYear);
  const table = loadTaxonomyTable(entityType);
  if (table === undefined) {
    fail("UNSUPPORTED_ENTITY_TYPE", `Unsupported entity type "${entityType}"`);
  }
  return table;
}

function unmappedFallback(category: string, accountClass: AccountClass, entityType: EntityType): TaxLineMapping {
  const form = formLabelForEntity(entityType);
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
    proConnectCode: "UNMAPPED",
    mapped: false,
    memoOnly: false,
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
