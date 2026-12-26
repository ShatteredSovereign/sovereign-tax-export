/**
 * Strict integer-cent parsing for K-1 import. Rejects NaN, Infinity, floats,
 * and non-string amounts so malformed rows fail closed.
 */
import { fail } from "../errors.js";
import { parseCents } from "../sanitize.js";

const FORBIDDEN_NUMERIC = /^(?:nan|[-+]?inf(?:inity)?)$/i;

/** Parses a required integer-cent amount from an unknown JSON/CSV value. */
export function parseK1Cents(value: unknown, field: string): bigint {
  if (typeof value === "number") {
    fail("MALFORMED_ROW", 'Field "' + field + '" must be an integer-cent string, not a JSON number');
  }
  if (typeof value !== "string") {
    fail("MALFORMED_ROW", 'Field "' + field + '" must be an integer-cent string');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || FORBIDDEN_NUMERIC.test(trimmed)) {
    fail("MALFORMED_ROW", 'Field "' + field + '" is not a finite integer-cent amount');
  }
  try {
    return parseCents(trimmed, field);
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : "invalid integer-cent amount";
    fail("MALFORMED_ROW", detail);
  }
}

/** Returns the canonical integer-cent string for a bigint amount. */
export function centsToString(value: bigint): string {
  return value.toString();
}
