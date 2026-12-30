/**
 * Hard caps for spreadsheet intake so a hostile workbook cannot exhaust memory
 * or CPU (FM-009, FM-028, FM-029).
 */
import { fail } from "../errors.js";

/** Maximum uploaded spreadsheet size in bytes (8 MiB). */
export const MAX_SHEET_BYTES = 8 * 1024 * 1024;

/** Maximum CSV/XLSX data rows accepted from one sheet. */
export const MAX_SHEET_ROWS = 20_000;

/** Maximum columns accepted from one sheet. */
export const MAX_SHEET_COLS = 64;

/** Maximum ZIP entries inside an .xlsx workbook. */
export const MAX_ZIP_ENTRIES = 256;

/** Maximum uncompressed bytes for one ZIP entry. */
export const MAX_ZIP_ENTRY_BYTES = 8 * 1024 * 1024;

/** Maximum total uncompressed bytes for a workbook. */
export const MAX_ZIP_TOTAL_BYTES = 16 * 1024 * 1024;

/** Maximum compression ratio before a workbook is treated as a bomb. */
export const MAX_ZIP_RATIO = 100;

/** Rejects a numeric cap that is not a finite positive integer. */
export function assertPositiveCap(value: number, label: string): void {
  if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
    fail("INVALID_INPUT", label + " must be a finite positive integer");
  }
}

/** Fails closed when a payload exceeds a byte cap. */
export function assertByteCap(size: number, cap: number, label: string): void {
  assertPositiveCap(cap, label + " cap");
  if (!Number.isFinite(size) || size < 0) {
    fail("INVALID_INPUT", label + " size is not a finite number");
  }
  if (size > cap) {
    fail("INVALID_INPUT", label + " exceeds the " + String(cap) + " byte limit");
  }
}
