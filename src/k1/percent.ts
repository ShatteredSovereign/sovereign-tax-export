/**
 * Exact ownership-percentage parsing using integer ten-thousandths of a percent.
 * 100.00% == 1_000_000n. Never uses IEEE-754 floating point.
 */
import { fail } from "../errors.js";

const PERCENT_RE = /^\d{1,3}(?:\.\d{1,4})?$/;
const PERCENT_FRAC_SCALE = 10_000n;
const PERCENT_FRAC_DIGITS = 4;

/** 100.00% expressed in ten-thousandths of a percent. */
export const HUNDRED_PERCENT_TEN_THOUSANDTHS = 1_000_000n;

/** Parses a non-negative decimal percentage into integer ten-thousandths. */
export function parsePercentTenThousandths(raw: string, field: string): bigint {
  const trimmed = raw.trim();
  if (!PERCENT_RE.test(trimmed)) {
    fail("MALFORMED_ROW", 'Field "' + field + '" must be a non-negative decimal percentage, got "' + raw + '"');
  }
  const parts = trimmed.split(".");
  const whole = BigInt(parts[0] ?? "0");
  const fracRaw = (parts[1] ?? "").slice(0, PERCENT_FRAC_DIGITS).padEnd(PERCENT_FRAC_DIGITS, "0");
  const value = whole * PERCENT_FRAC_SCALE + BigInt(fracRaw);
  if (value > HUNDRED_PERCENT_TEN_THOUSANDTHS) {
    fail("MALFORMED_ROW", 'Field "' + field + '" exceeds 100.00%');
  }
  return value;
}
