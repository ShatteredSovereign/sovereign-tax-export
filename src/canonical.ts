/**
 * Deterministic RFC 8785 (JCS) canonical JSON serializer and SHA-256 seal verification,
 * byte-for-byte compatible with sovereign-accounting's TaxSummaryJson integrity seal.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { fail } from "./errors.js";
import type { TaxSummaryIntegrity, TaxSummaryJson } from "./types.js";

const MAX_DEPTH = 64;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

function writeNumber(value: number): string {
  if (!Number.isSafeInteger(value)) {
    fail("INVALID_INPUT", "Only safe integers can be canonicalized, got " + String(value));
  }
  return Object.is(value, -0) ? "0" : String(value);
}

function writePrimitive(value: unknown): string | null {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return writeNumber(value);
  return null;
}

function writeArray(items: readonly unknown[], depth: number): string {
  return "[" + items.map((item) => writeValue(item, depth + 1)).join(",") + "]";
}

function writeObject(obj: object, depth: number): string {
  const proto: unknown = Object.getPrototypeOf(obj);
  if (proto !== Object.prototype && proto !== null) {
    fail("INVALID_INPUT", "Only plain objects can be canonicalized");
  }
  const record = obj as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const parts = keys.map((key) => {
    const val = record[key];
    if (val === undefined) {
      fail("INVALID_INPUT", 'Property "' + key + '" is undefined; omit or use null');
    }
    return JSON.stringify(key) + ":" + writeValue(val, depth + 1);
  });
  return "{" + parts.join(",") + "}";
}

function writeValue(value: unknown, depth: number): string {
  if (depth > MAX_DEPTH) {
    fail("INVALID_INPUT", "Value is nested too deeply to canonicalize");
  }
  const prim = writePrimitive(value);
  if (prim !== null) return prim;
  if (typeof value === "object" && value !== null) {
    return Array.isArray(value) ? writeArray(value, depth) : writeObject(value, depth);
  }
  return fail("INVALID_INPUT", "Cannot canonicalize value of type " + typeof value);
}

/**
 * Serializes a JSON-compatible value into deterministic RFC 8785 canonical JSON
 * (UTF-16 sorted object keys, no whitespace, safe integers only).
 */
export function canonicalize(value: unknown): string {
  return writeValue(value, 0);
}

/** Computes a lowercase hexadecimal SHA-256 digest over a UTF-8 string. */
export function sha256Hex(payload: string): string {
  return createHash("sha256").update(payload, "utf8").digest("hex");
}

function stripIntegrity(doc: object): Record<string, unknown> {
  // Null prototype: an own "__proto__" key must be copied as data, not applied as the
  // prototype, so the seal covers it and verification never throws on it (FM-014).
  const copy: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [key, value] of Object.entries(doc)) {
    if (key !== "integrity" && value !== undefined) {
      copy[key] = value;
    }
  }
  return copy;
}

function extractValidSha(integrity: unknown): string | null {
  if (integrity === null || typeof integrity !== "object" || Array.isArray(integrity)) {
    return null;
  }
  const seal = integrity as Record<string, unknown>;
  if (seal["algorithm"] !== "sha256" || seal["canonicalization"] !== "rfc8785") {
    return null;
  }
  const sha = seal["sha256"];
  return typeof sha === "string" && SHA256_HEX_RE.test(sha) ? sha : null;
}

/** Computes and attaches a deterministic RFC 8785 + SHA-256 integrity seal to a TaxSummaryJson. */
export function sealTaxSummary(doc: Omit<TaxSummaryJson, "integrity">): TaxSummaryJson {
  const unsigned = stripIntegrity(doc);
  const integrity: TaxSummaryIntegrity = {
    algorithm: "sha256",
    canonicalization: "rfc8785",
    sha256: sha256Hex(canonicalize(unsigned)),
  };
  return { ...doc, integrity };
}

/**
 * Verifies a TaxSummaryJson document's RFC 8785 + SHA-256 integrity seal using
 * constant-time comparison. Returns false if the seal is missing, malformed, or mismatched.
 */
export function verifyTaxSummarySeal(doc: TaxSummaryJson): boolean {
  const sha = extractValidSha(doc.integrity);
  if (sha === null) return false;
  const expected = sha256Hex(canonicalize(stripIntegrity(doc)));
  const a = Buffer.from(sha, "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Verifies an unknown object's RFC 8785 + SHA-256 integrity seal for schema validators. */
export function verifyUnknownSeal(doc: object): boolean {
  const record = doc as { integrity?: unknown };
  const sha = extractValidSha(record.integrity);
  if (sha === null) return false;
  const expected = sha256Hex(canonicalize(stripIntegrity(doc)));
  const a = Buffer.from(sha, "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
