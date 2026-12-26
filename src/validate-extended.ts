/**
 * Extended TaxSummaryJson checks: TIN/EIN identifiers and optional Form 990 / 1041
 * completeness blocks. Invoked after core schema validation.
 */
import { fail } from "./errors.js";
import { validateForm1041Completeness, validateForm990Completeness } from "./validate-completeness.js";
import { assertEin, assertSsn, assertTin, assertTinLast4 } from "./validate-tin.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function optionalStringField(obj: Record<string, unknown>, key: string, path: string): string | undefined {
  const val = obj[key];
  if (val === undefined) return undefined;
  if (typeof val !== "string" || val.trim().length === 0) {
    fail("INVALID_SCHEMA", 'Field "' + path + '" must be a non-empty string when present');
  }
  return val;
}

function validateEntityIdentifiers(entity: unknown): void {
  if (!isRecord(entity)) return;
  const ein = optionalStringField(entity, "ein", "entity.ein");
  if (ein !== undefined) assertEin(ein, "entity.ein");
  const einLast4 = optionalStringField(entity, "einLast4", "entity.einLast4");
  if (einLast4 !== undefined) assertTinLast4(einLast4, "entity.einLast4");
}

interface IdentifierSpec {
  readonly tinKey: string;
  readonly last4Key: string;
  readonly kind: "tin" | "ssn";
}

function validateItemTin(item: unknown, path: string, spec: IdentifierSpec): void {
  if (!isRecord(item)) return;
  const tin = optionalStringField(item, spec.tinKey, path + "." + spec.tinKey);
  if (tin !== undefined) {
    if (spec.kind === "ssn") assertSsn(tin, path + "." + spec.tinKey);
    else assertTin(tin, path + "." + spec.tinKey);
  }
  const last4 = optionalStringField(item, spec.last4Key, path + "." + spec.last4Key);
  if (last4 !== undefined) assertTinLast4(last4, path + "." + spec.last4Key);
}

function validateArrayIdentifiers(raw: unknown, key: string, spec: IdentifierSpec): void {
  if (!Array.isArray(raw)) return;
  for (let i = 0; i < raw.length; i += 1) {
    validateItemTin(raw[i], key + "[" + String(i) + "]", spec);
  }
}

/** Validates optional TIN/EIN fields and Form 990 / 1041 completeness blocks. */
export function validateExtendedTaxSummary(doc: unknown): void {
  if (!isRecord(doc)) return;
  validateEntityIdentifiers(doc["entity"]);
  validateArrayIdentifiers(doc["form1099s"], "form1099s", { tinKey: "tin", last4Key: "tinLast4", kind: "tin" });
  validateArrayIdentifiers(doc["w2Summaries"], "w2Summaries", { tinKey: "ssn", last4Key: "ssnLast4", kind: "ssn" });
  validateArrayIdentifiers(doc["k1Summaries"], "k1Summaries", { tinKey: "tin", last4Key: "tinLast4", kind: "tin" });
  validateForm990Completeness(doc["form990"]);
  validateForm1041Completeness(doc["form1041"]);
}
