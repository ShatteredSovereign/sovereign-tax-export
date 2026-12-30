/**
 * Parses CPA dollar amounts into exact integer cents. Never uses IEEE-754 math (FM-023).
 */
import { fail } from "../errors.js";

const DOLLAR_RE = /^-?\d+(\.\d{1,2})?$/;
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

/** Strips currency punctuation and returns a signed decimal dollar string. */
export function normalizeDollarText(raw: string): string {
  let text = raw.replace(INVISIBLE_RE, "").trim();
  if (text.length === 0) return "0";
  let negative = false;
  if (text.startsWith("(") && text.endsWith(")")) {
    negative = true;
    text = text.slice(1, -1).trim();
  }
  if (text.endsWith("-")) {
    negative = true;
    text = text.slice(0, -1).trim();
  }
  if (text.startsWith("-")) {
    negative = !negative;
    text = text.slice(1).trim();
  }
  text = text.replace(/[$,\s]/g, "");
  if (text.length === 0) return "0";
  return (negative ? "-" : "") + text;
}

/** Converts a dollar string such as "$1,234.50" or "(12.00)" into integer cents. */
export function parseDollarCents(raw: string, fieldName: string): bigint {
  const normalized = normalizeDollarText(raw);
  if (!DOLLAR_RE.test(normalized)) {
    fail("INVALID_INPUT", 'Field "' + fieldName + '" must be a dollar amount, got "' + raw + '"');
  }
  const negative = normalized.startsWith("-");
  const unsigned = negative ? normalized.slice(1) : normalized;
  const parts = unsigned.split(".");
  const whole = BigInt(parts[0] ?? "0");
  const frac = (parts[1] ?? "").padEnd(2, "0");
  const cents = whole * 100n + BigInt(frac);
  return negative ? -cents : cents;
}

/** Formats cents as a plain dollar string for on-screen inputs (no currency symbol). */
export function formatDollarInput(cents: bigint): string {
  const sign = cents < 0n ? "-" : "";
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return sign + whole.toString() + "." + frac;
}
