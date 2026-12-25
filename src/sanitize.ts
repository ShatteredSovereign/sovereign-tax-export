/**
 * Input hardening, prototype-pollution guards, formula/CSV/TXF injection neutralization,
 * and exact bigint cent formatting/parsing utilities.
 */
import { fail } from "./errors.js";

const DANGEROUS_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

const MAX_WALK_DEPTH = 64;
const CENTS_RE = /^-?\d+$/;
const FORMULA_PREFIX_RE = /^\s*[=+\-@]|^[\t\r]/;

const ASCII_BS = 8;
const ASCII_VT = 11;
const ASCII_FF = 12;
const ASCII_SO = 14;
const ASCII_US = 31;
const ASCII_DEL = 127;

function isUnsafeControlCode(code: number): boolean {
  if (code <= ASCII_BS || code === ASCII_VT || code === ASCII_FF || code === ASCII_DEL) return true;
  return code >= ASCII_SO && code <= ASCII_US;
}

function stripControlChars(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    if (!isUnsafeControlCode(text.charCodeAt(i))) {
      out += text.charAt(i);
    }
  }
  return out;
}

function walkArrayKeys(items: readonly unknown[], label: string, depth: number): void {
  for (const item of items) {
    assertSafeObjectKeys(item, label, depth + 1);
  }
}

function walkObjectKeys(record: Record<string, unknown>, label: string, depth: number): void {
  for (const key of Object.keys(record)) {
    if (DANGEROUS_KEYS.has(key)) {
      fail("UNSAFE_OBJECT_KEY", 'Forbidden key "' + key + '" in ' + label);
    }
    assertSafeObjectKeys(record[key], label + "." + key, depth + 1);
  }
}

/**
 * Recursively rejects prototype-pollution keys (__proto__, constructor, prototype)
 * in any plain object or array tree.
 */
export function assertSafeObjectKeys(
  value: unknown,
  label = "input",
  depth = 0,
): void {
  if (depth > MAX_WALK_DEPTH) {
    fail("INVALID_INPUT", label + " exceeds maximum nesting depth (" + String(MAX_WALK_DEPTH) + ")");
  }
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    walkArrayKeys(value, label, depth);
    return;
  }
  walkObjectKeys(value as Record<string, unknown>, label, depth);
}

function makeSafeReviver(label: string): (key: string, value: unknown) => unknown {
  return (key: string, value: unknown): unknown => {
    if (DANGEROUS_KEYS.has(key)) {
      fail("UNSAFE_OBJECT_KEY", 'Forbidden key "' + key + '" in ' + label);
    }
    return value;
  };
}

/**
 * Parses a JSON string while rejecting prototype-pollution keys (__proto__, constructor, prototype)
 * both during JSON.parse reviver traversal and on the resulting object tree.
 */
export function safeJsonParse(raw: string, label = "JSON input"): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw, makeSafeReviver(label));
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "TaxExportError") throw err;
    const detail = err instanceof Error ? err.message : "malformed JSON";
    fail("INVALID_INPUT", "Failed to parse " + label + ": " + detail);
  }
  assertSafeObjectKeys(parsed, label);
  return parsed;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, TAB, CR) and strips unsafe
 * control characters on text cells. Never call on numeric amount cells.
 */
export function neutralizeFormula(text: string): string {
  const cleaned = stripControlChars(text).replace(/\r\n?|\n/g, " ");
  if (FORMULA_PREFIX_RE.test(cleaned)) {
    return "'" + cleaned;
  }
  return cleaned;
}

/**
 * Escapes a text field for RFC 4180 CSV output with formula-injection neutralization.
 */
export function escapeCsvText(text: string): string {
  const safe = neutralizeFormula(text);
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n") || safe.includes("\r")) {
    return '"' + safe.replace(/"/g, '""') + '"';
  }
  return safe;
}

/**
 * Escapes a raw numeric or date field for CSV without prepending a formula quote
 * (preserves negative numbers like -123.45).
 */
export function escapeCsvNumeric(value: string): string {
  const cleaned = stripControlChars(value).trim();
  if (cleaned.includes(",") || cleaned.includes('"')) {
    return '"' + cleaned.replace(/"/g, '""') + '"';
  }
  return cleaned;
}

/**
 * Sanitizes a text value for TXF v042 records by removing CR, LF, NUL, control chars,
 * and TXF record-terminator carets (^), preventing record forgery.
 */
export function sanitizeTxfText(text: string): string {
  return stripControlChars(text)
    .replace(/\r\n?|\n/g, " ")
    .replace(/\^/g, "")
    .trim();
}

/** Parses an integer-cent string (e.g. "-125050") into an exact bigint. */
export function parseCents(raw: string, fieldName: string): bigint {
  if (typeof raw !== "string" || !CENTS_RE.test(raw)) {
    fail("INVALID_INPUT", 'Field "' + fieldName + '" must be an integer-cent string, got "' + String(raw) + '"');
  }
  return BigInt(raw);
}

/** Formats an exact bigint cent value as a fixed two-decimal string (e.g. -125050n -> "-1250.50"). */
export function formatCents(cents: bigint): string {
  const sign = cents < 0n ? "-" : "";
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return sign + whole.toString() + "." + frac;
}

/** Returns the absolute value of a bigint. */
export function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/** Returns true when an ISO YYYY-MM-DD string represents a real calendar date. */
export function isValidCalendarDate(iso: string): boolean {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 0, (m ?? 0) - 1, d ?? 0));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}
