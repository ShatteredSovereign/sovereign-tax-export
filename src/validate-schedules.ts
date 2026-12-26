/**
 * Validators for optional supplemental schedules in TaxSummaryJson v1.0:
 * Form 8949 dispositions, Form 1099-NEC/MISC, Form W-2, and Schedule K-1 summaries.
 */
import { fail } from "./errors.js";
import { isValidCalendarDate, parseCents } from "./sanitize.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PERCENT_RE = /^\d{1,3}(?:\.\d{1,4})?$/;
const VALID_TERMS: ReadonlySet<string> = new Set(["short-term", "long-term"]);
const VALID_1099_TYPES: ReadonlySet<string> = new Set(["1099-NEC", "1099-MISC"]);
const VALID_K1_TYPES: ReadonlySet<string> = new Set(["1120-S", "1065", "1041"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getString(obj: Record<string, unknown>, key: string, path: string): string {
  const val = obj[key];
  if (typeof val !== "string" || val.trim().length === 0) {
    fail("INVALID_SCHEMA", 'Field "' + path + '" must be a non-empty string');
  }
  return val;
}

function getCentsField(obj: Record<string, unknown>, key: string, path: string): bigint {
  const val = obj[key];
  if (typeof val !== "string") {
    fail("INVALID_SCHEMA", 'Field "' + path + '" must be an integer-cent string');
  }
  return parseCents(val, path);
}

function validateOptionalCents(item: Record<string, unknown>, key: string, p: string): void {
  if (item[key] !== undefined) getCentsField(item, key, p + "." + key);
}

function assertIsoDate(value: unknown, field: string): string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value) || !isValidCalendarDate(value)) {
    fail("INVALID_SCHEMA", 'Field "' + field + '" must be a valid YYYY-MM-DD calendar date');
  }
  return value;
}

function validateOneDisposition(item: unknown, p: string): void {
  if (!isRecord(item)) fail("INVALID_SCHEMA", p + " must be an object");
  getString(item, "description", p + ".description");
  assertIsoDate(item["dateAcquired"], p + ".dateAcquired");
  assertIsoDate(item["dateSold"], p + ".dateSold");
  if (typeof item["term"] !== "string" || !VALID_TERMS.has(item["term"])) {
    fail("INVALID_SCHEMA", p + '.term must be "short-term" or "long-term"');
  }
  getCentsField(item, "proceedsCents", p + ".proceedsCents");
  getCentsField(item, "costBasisCents", p + ".costBasisCents");
  validateOptionalCents(item, "adjustmentCents", p);
}

/** Validates optional Form 8949 capital dispositions array. */
export function validateDispositions(raw: unknown): number {
  if (raw === undefined) return 0;
  if (!Array.isArray(raw)) fail("INVALID_SCHEMA", 'Field "dispositions" must be an array');
  for (let i = 0; i < raw.length; i += 1) {
    validateOneDisposition(raw[i], "dispositions[" + String(i) + "]");
  }
  return raw.length;
}

function validateOne1099(item: unknown, p: string): void {
  if (!isRecord(item)) fail("INVALID_SCHEMA", p + " must be an object");
  if (typeof item["formType"] !== "string" || !VALID_1099_TYPES.has(item["formType"])) {
    fail("INVALID_SCHEMA", p + '.formType must be "1099-NEC" or "1099-MISC"');
  }
  getString(item, "recipientName", p + ".recipientName");
  getString(item, "boxCode", p + ".boxCode");
  getCentsField(item, "amountCents", p + ".amountCents");
  validateOptionalCents(item, "federalTaxWithheldCents", p);
}

/** Validates optional Form 1099-NEC / 1099-MISC summary array. */
export function validateForm1099s(raw: unknown): number {
  if (raw === undefined) return 0;
  if (!Array.isArray(raw)) fail("INVALID_SCHEMA", 'Field "form1099s" must be an array');
  for (let i = 0; i < raw.length; i += 1) {
    validateOne1099(raw[i], "form1099s[" + String(i) + "]");
  }
  return raw.length;
}

function validateOneW2(item: unknown, p: string): void {
  if (!isRecord(item)) fail("INVALID_SCHEMA", p + " must be an object");
  getString(item, "employeeName", p + ".employeeName");
  getCentsField(item, "wagesCents", p + ".wagesCents");
  validateOptionalCents(item, "federalTaxWithheldCents", p);
  validateOptionalCents(item, "socialSecurityWagesCents", p);
  validateOptionalCents(item, "medicareWagesCents", p);
  validateOptionalCents(item, "stateTaxWithheldCents", p);
}

/** Validates optional Form W-2 employee summary array. */
export function validateW2Summaries(raw: unknown): number {
  if (raw === undefined) return 0;
  if (!Array.isArray(raw)) fail("INVALID_SCHEMA", 'Field "w2Summaries" must be an array');
  for (let i = 0; i < raw.length; i += 1) {
    validateOneW2(raw[i], "w2Summaries[" + String(i) + "]");
  }
  return raw.length;
}

function validateOneK1(item: unknown, p: string): void {
  if (!isRecord(item)) fail("INVALID_SCHEMA", p + " must be an object");
  if (typeof item["formType"] !== "string" || !VALID_K1_TYPES.has(item["formType"])) {
    fail("INVALID_SCHEMA", p + '.formType must be "1120-S", "1065", or "1041"');
  }
  getString(item, "recipientName", p + ".recipientName");
  const pct = getString(item, "ownershipPercent", p + ".ownershipPercent").trim();
  if (!PERCENT_RE.test(pct)) {
    fail("INVALID_SCHEMA", p + ".ownershipPercent must be a non-negative decimal percentage");
  }
  getCentsField(item, "ordinaryBusinessIncomeCents", p + ".ordinaryBusinessIncomeCents");
  validateOptionalCents(item, "distributionsCents", p);
  validateOptionalCents(item, "guaranteedPaymentsCents", p);
}

/** Validates optional Schedule K-1 summary array. */
export function validateK1Summaries(raw: unknown): number {
  if (raw === undefined) return 0;
  if (!Array.isArray(raw)) fail("INVALID_SCHEMA", 'Field "k1Summaries" must be an array');
  for (let i = 0; i < raw.length; i += 1) {
    validateOneK1(raw[i], "k1Summaries[" + String(i) + "]");
  }
  return raw.length;
}
