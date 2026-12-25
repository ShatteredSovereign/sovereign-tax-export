/**
 * Strict validator for TaxSummaryJson v1.0 documents with RFC 8785 + SHA-256 seal
 * verification, penny-tolerance balance checks, and rollup/totals tie-out verification.
 */
import { verifyUnknownSeal } from "./canonical.js";
import { fail } from "./errors.js";
import { absBigInt, assertSafeObjectKeys, isValidCalendarDate, parseCents } from "./sanitize.js";
import {
  MAX_PENNY_TOLERANCE_CENTS,
  TAX_SUMMARY_SCHEMA_VERSION,
  type ValidationOptions,
  type ValidationResult,
} from "./types.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_CLASSES: ReadonlySet<string> = new Set(["A", "L", "E", "R", "X"]);
const VALID_SIDES: ReadonlySet<string> = new Set(["D", "C"]);
const VALID_TERMS: ReadonlySet<string> = new Set(["short-term", "long-term"]);
const VALID_1099_TYPES: ReadonlySet<string> = new Set(["1099-NEC", "1099-MISC"]);
const MIN_TAX_YEAR = 1900;
const MAX_TAX_YEAR = 2200;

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

function assertIsoDate(value: unknown, field: string): string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value) || !isValidCalendarDate(value)) {
    fail("INVALID_SCHEMA", 'Field "' + field + '" must be a valid YYYY-MM-DD calendar date');
  }
  return value;
}

function validateTaxYear(year: unknown): void {
  const ok =
    typeof year === "number" &&
    Number.isInteger(year) &&
    year >= MIN_TAX_YEAR &&
    year <= MAX_TAX_YEAR;
  if (!ok) {
    fail("INVALID_SCHEMA", 'Field "taxYear" must be an integer between ' + String(MIN_TAX_YEAR) + " and " + String(MAX_TAX_YEAR));
  }
}

function validatePeriod(period: unknown): void {
  if (!isRecord(period)) fail("INVALID_SCHEMA", 'Field "period" must be an object');
  const start = assertIsoDate(period["startDate"], "period.startDate");
  const end = assertIsoDate(period["endDate"], "period.endDate");
  if (start > end) {
    fail("INVALID_SCHEMA", "period.startDate must be on or before period.endDate");
  }
}

function validateHeader(doc: Record<string, unknown>): void {
  if (doc["schemaVersion"] !== TAX_SUMMARY_SCHEMA_VERSION) {
    fail("INVALID_SCHEMA", 'Expected schemaVersion "' + TAX_SUMMARY_SCHEMA_VERSION + '", got "' + String(doc["schemaVersion"]) + '"');
  }
  const entity = doc["entity"];
  if (!isRecord(entity)) fail("INVALID_SCHEMA", 'Field "entity" must be an object');
  getString(entity, "name", "entity.name");
  validateTaxYear(doc["taxYear"]);
  validatePeriod(doc["period"]);
  getString(doc, "currency", "currency");
}

function validateAccountLine(acct: unknown, path: string): {
  debit: bigint;
  credit: bigint;
  net: bigint;
} {
  if (!isRecord(acct)) fail("INVALID_SCHEMA", path + " must be an object");
  getString(acct, "accountNumber", path + ".accountNumber");
  getString(acct, "accountName", path + ".accountName");
  if (typeof acct["accountClass"] !== "string" || !VALID_CLASSES.has(acct["accountClass"])) {
    fail("INVALID_SCHEMA", path + ".accountClass must be one of A, L, E, R, X");
  }
  if (typeof acct["normalSide"] !== "string" || !VALID_SIDES.has(acct["normalSide"])) {
    fail("INVALID_SCHEMA", path + ".normalSide must be D or C");
  }
  return {
    debit: getCentsField(acct, "debitCents", path + ".debitCents"),
    credit: getCentsField(acct, "creditCents", path + ".creditCents"),
    net: getCentsField(acct, "netBalanceCents", path + ".netBalanceCents"),
  };
}

function sumAccountLines(accounts: readonly unknown[], path: string): {
  debit: bigint;
  credit: bigint;
  net: bigint;
} {
  let debit = 0n;
  let credit = 0n;
  let net = 0n;
  for (let i = 0; i < accounts.length; i += 1) {
    const a = validateAccountLine(accounts[i], path + ".accounts[" + String(i) + "]");
    debit += a.debit;
    credit += a.credit;
    net += a.net;
  }
  return { debit, credit, net };
}

function validateRollup(rollup: unknown, idx: number): {
  debit: bigint;
  credit: bigint;
  accountCount: number;
} {
  const path = "rollups[" + String(idx) + "]";
  if (!isRecord(rollup)) fail("INVALID_SCHEMA", path + " must be an object");
  getString(rollup, "category", path + ".category");
  if (typeof rollup["accountClass"] !== "string" || !VALID_CLASSES.has(rollup["accountClass"])) {
    fail("INVALID_SCHEMA", path + ".accountClass must be one of A, L, E, R, X");
  }
  const accounts = rollup["accounts"];
  if (!Array.isArray(accounts)) fail("INVALID_SCHEMA", path + ".accounts must be an array");
  const rDebit = getCentsField(rollup, "debitCents", path + ".debitCents");
  const rCredit = getCentsField(rollup, "creditCents", path + ".creditCents");
  const rNet = getCentsField(rollup, "netBalanceCents", path + ".netBalanceCents");
  const sums = sumAccountLines(accounts, path);
  if (sums.debit !== rDebit || sums.credit !== rCredit || sums.net !== rNet) {
    fail("TIE_OUT_MISMATCH", path + " account lines do not tie out to rollup totals");
  }
  return { debit: rDebit, credit: rCredit, accountCount: accounts.length };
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
  if (item["adjustmentCents"] !== undefined) {
    getCentsField(item, "adjustmentCents", p + ".adjustmentCents");
  }
}

function validateDispositions(raw: unknown): number {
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
  if (item["federalTaxWithheldCents"] !== undefined) {
    getCentsField(item, "federalTaxWithheldCents", p + ".federalTaxWithheldCents");
  }
}

function validateForm1099s(raw: unknown): number {
  if (raw === undefined) return 0;
  if (!Array.isArray(raw)) fail("INVALID_SCHEMA", 'Field "form1099s" must be an array');
  for (let i = 0; i < raw.length; i += 1) {
    validateOne1099(raw[i], "form1099s[" + String(i) + "]");
  }
  return raw.length;
}

function checkSeal(doc: Record<string, unknown>, options: ValidationOptions): {
  sealPresent: boolean;
  sealVerified: boolean;
} {
  const sealPresent = doc["integrity"] !== undefined;
  const requireSeal = options.verifySeal === true || (!options.allowUnsealed && sealPresent);
  if (!sealPresent) {
    if (options.verifySeal === true || !options.allowUnsealed) {
      fail("SEAL_MISSING", "TaxSummaryJson is missing its RFC 8785 + SHA-256 integrity seal");
    }
    return { sealPresent: false, sealVerified: false };
  }
  const verified = verifyUnknownSeal(doc);
  if (requireSeal && !verified) {
    fail("SEAL_MISMATCH", "TaxSummaryJson SHA-256 integrity seal does not match canonical payload");
  }
  return { sealPresent: true, sealVerified: verified };
}

function checkTotalsAndBalance(
  totalsObj: Record<string, unknown>,
  rollupDebit: bigint,
  rollupCredit: bigint,
  maxImbalance: bigint,
): { totalDebit: bigint; totalCredit: bigint; netIncome: bigint; imbalance: bigint } {
  const totalDebit = getCentsField(totalsObj, "totalDebitCents", "totals.totalDebitCents");
  const totalCredit = getCentsField(totalsObj, "totalCreditCents", "totals.totalCreditCents");
  const revenue = getCentsField(totalsObj, "totalRevenueCents", "totals.totalRevenueCents");
  const expense = getCentsField(totalsObj, "totalExpenseCents", "totals.totalExpenseCents");
  const netIncome = getCentsField(totalsObj, "netIncomeCents", "totals.netIncomeCents");
  if (rollupDebit !== totalDebit || rollupCredit !== totalCredit) {
    fail("TIE_OUT_MISMATCH", "Rollup debit/credit totals do not match totals block");
  }
  if (revenue - expense !== netIncome) {
    fail("TIE_OUT_MISMATCH", "totals.netIncomeCents does not equal totalRevenueCents - totalExpenseCents");
  }
  const imbalance = absBigInt(totalDebit - totalCredit);
  if (imbalance > maxImbalance) {
    fail(
      "UNBALANCED_TRIAL_BALANCE",
      "Trial balance is out of balance by " + imbalance.toString() + " cents (max allowed: " + maxImbalance.toString() + ")",
    );
  }
  return { totalDebit, totalCredit, netIncome, imbalance };
}

function resolveTolerance(maxImbalanceCents?: bigint): bigint {
  const tol = maxImbalanceCents ?? 0n;
  if (tol < 0n || tol > MAX_PENNY_TOLERANCE_CENTS) {
    fail("INVALID_INPUT", "maxImbalanceCents must be between 0n and " + MAX_PENNY_TOLERANCE_CENTS.toString() + "n");
  }
  return tol;
}

/**
 * Validates a TaxSummaryJson v1.0 document, checks prototype-pollution safety,
 * verifies rollup and income-statement tie-out, enforces penny-tolerance balance rules,
 * and verifies the RFC 8785 + SHA-256 integrity seal.
 */
export function validateTaxSummary(
  input: unknown,
  options: ValidationOptions = {},
): ValidationResult {
  assertSafeObjectKeys(input, "taxSummary");
  if (!isRecord(input)) {
    fail("INVALID_SCHEMA", "TaxSummaryJson root must be a plain object");
  }
  validateHeader(input);
  const totalsObj = input["totals"];
  const rollups = input["rollups"];
  if (!isRecord(totalsObj) || !Array.isArray(rollups) || !isRecord(input["ajeSummary"])) {
    fail("INVALID_SCHEMA", "TaxSummaryJson requires totals, rollups, and ajeSummary blocks");
  }
  const maxImbalance = resolveTolerance(options.maxImbalanceCents);
  let rollupDebit = 0n;
  let rollupCredit = 0n;
  let accountCount = 0;
  for (let i = 0; i < rollups.length; i += 1) {
    const r = validateRollup(rollups[i], i);
    rollupDebit += r.debit;
    rollupCredit += r.credit;
    accountCount += r.accountCount;
  }
  const totals = checkTotalsAndBalance(totalsObj, rollupDebit, rollupCredit, maxImbalance);
  const dispositionCount = validateDispositions(input["dispositions"]);
  const form1099Count = validateForm1099s(input["form1099s"]);
  const { sealPresent, sealVerified } = checkSeal(input, options);
  return {
    valid: true,
    sealPresent,
    sealVerified,
    balanced: totals.imbalance === 0n,
    imbalanceCents: totals.imbalance,
    totalDebitCents: totals.totalDebit,
    totalCreditCents: totals.totalCredit,
    netIncomeCents: totals.netIncome,
    rollupCount: rollups.length,
    accountCount,
    dispositionCount,
    form1099Count,
  };
}

