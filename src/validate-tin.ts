/**
 * Strict EIN / SSN / TIN format validation with structured error codes.
 * Accepts 9-digit values or IRS hyphenated forms and rejects all-zero identifiers.
 */
import { fail, type TaxExportErrorCode } from "./errors.js";

const EIN_RE = /^(?:\d{9}|\d{2}-\d{7})$/;
const SSN_RE = /^(?:\d{9}|\d{3}-\d{2}-\d{4})$/;
const LAST4_RE = /^\d{4}$/;

function digitsOnly(value: string): string {
  return value.replaceAll("-", "");
}

function rejectTin(code: TaxExportErrorCode, path: string, detail: string): never {
  fail(code, 'Field "' + path + '" ' + detail);
}

function assertNineDigits(digits: string, path: string, code: TaxExportErrorCode): void {
  if (digits === "000000000") rejectTin(code, path, "must not be all zeros");
}

/** Validates an EIN as 9 digits or NN-NNNNNNN. */
export function assertEin(value: string, path: string): string {
  const trimmed = value.trim();
  if (!EIN_RE.test(trimmed)) rejectTin("INVALID_EIN", path, "must be 9 digits or NN-NNNNNNN");
  const digits = digitsOnly(trimmed);
  assertNineDigits(digits, path, "INVALID_EIN");
  return digits;
}

function assertSsnRanges(digits: string, path: string): void {
  const area = digits.slice(0, 3);
  const group = digits.slice(3, 5);
  const serial = digits.slice(5);
  if (area === "000" || area === "666" || area >= "900") {
    rejectTin("INVALID_SSN", path, "has an invalid SSN area number");
  }
  if (group === "00") rejectTin("INVALID_SSN", path, "has an invalid SSN group number");
  if (serial === "0000") rejectTin("INVALID_SSN", path, "has an invalid SSN serial number");
}

/** Validates an SSN as 9 digits or NNN-NN-NNNN. */
export function assertSsn(value: string, path: string): string {
  const trimmed = value.trim();
  if (!SSN_RE.test(trimmed)) rejectTin("INVALID_SSN", path, "must be 9 digits or NNN-NN-NNNN");
  const digits = digitsOnly(trimmed);
  assertNineDigits(digits, path, "INVALID_SSN");
  assertSsnRanges(digits, path);
  return digits;
}

/** Validates a TIN as either an EIN or an SSN. */
export function assertTin(value: string, path: string): string {
  const trimmed = value.trim();
  if (EIN_RE.test(trimmed) && trimmed.includes("-") && trimmed.indexOf("-") === 2) {
    return assertEin(trimmed, path);
  }
  if (SSN_RE.test(trimmed) && trimmed.includes("-")) return assertSsn(trimmed, path);
  if (/^\d{9}$/.test(trimmed)) {
    if (trimmed === "000000000") rejectTin("INVALID_TIN", path, "must not be all zeros");
    return trimmed;
  }
  rejectTin("INVALID_TIN", path, "must be a 9-digit EIN, SSN, NN-NNNNNNN, or NNN-NN-NNNN");
}

/** Validates a 4-digit TIN/EIN/SSN suffix and rejects 0000. */
export function assertTinLast4(value: string, path: string): string {
  const trimmed = value.trim();
  if (!LAST4_RE.test(trimmed)) rejectTin("INVALID_TIN_LAST4", path, "must be exactly 4 digits");
  if (trimmed === "0000") rejectTin("INVALID_TIN_LAST4", path, "must not be all zeros");
  return trimmed;
}
