/**
 * Structured Schedule K-1 JSON import with fail-closed field validation.
 */
import { fail } from "../errors.js";
import { assertSafeObjectKeys } from "../sanitize.js";
import { assertTaxYear } from "../taxonomy/index.js";
import type { ScheduleK1FormType } from "../types.js";
import { assertK1FormType, resolveK1Box } from "./boxes.js";
import { parseK1Cents } from "./cents.js";
import { parsePercentTenThousandths } from "./percent.js";
import {
  K1_PACKAGE_SCHEMA_VERSION,
  type K1Recipient,
  type ScheduleK1Package,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireString(obj: Record<string, unknown>, key: string, path: string): string {
  const val = obj[key];
  if (typeof val !== "string" || val.trim().length === 0) {
    fail("MALFORMED_ROW", 'Field "' + path + '" must be a non-empty string');
  }
  return val.trim();
}

function optionalString(obj: Record<string, unknown>, key: string): string | undefined {
  const val = obj[key];
  if (val === undefined) return undefined;
  if (typeof val !== "string") fail("MALFORMED_ROW", 'Field "' + key + '" must be a string when present');
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseBoxMap(raw: unknown, formType: ScheduleK1FormType, path: string): Record<string, string> {
  if (!isRecord(raw)) fail("MALFORMED_ROW", path + " must be an object of boxCode -> integer-cent string");
  const out: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [box, amount] of Object.entries(raw)) {
    const code = box.trim().toLowerCase();
    if (code === "__proto__" || code === "constructor" || code === "prototype") {
      fail("UNSAFE_OBJECT_KEY", 'Forbidden key "' + box + '" in ' + path);
    }
    if (resolveK1Box(formType, code) === undefined) {
      fail("MALFORMED_ROW", path + ' has unknown box code "' + box + '" for form ' + formType);
    }
    out[code] = parseK1Cents(amount, path + "." + box).toString();
  }
  return out;
}

function optionalPercent(raw: Record<string, unknown>, key: string, path: string): string | undefined {
  const value = optionalString(raw, key);
  if (value !== undefined) parsePercentTenThousandths(value, path + "." + key);
  return value;
}

function parseRecipient(raw: unknown, formType: ScheduleK1FormType, idx: number): K1Recipient {
  const path = "partners[" + String(idx) + "]";
  if (!isRecord(raw)) fail("MALFORMED_ROW", path + " must be an object");
  const recipientName = requireString(raw, "recipientName", path + ".recipientName");
  const ownershipPercent = requireString(raw, "ownershipPercent", path + ".ownershipPercent");
  parsePercentTenThousandths(ownershipPercent, path + ".ownershipPercent");
  const profitPercent = optionalPercent(raw, "profitPercent", path);
  const lossPercent = optionalPercent(raw, "lossPercent", path);
  const capitalPercent = optionalPercent(raw, "capitalPercent", path);
  const tinLast4 = optionalString(raw, "tinLast4");
  return {
    recipientName,
    ownershipPercent,
    boxes: parseBoxMap(raw["boxes"], formType, path + ".boxes"),
    ...(tinLast4 !== undefined ? { tinLast4 } : {}),
    ...(profitPercent !== undefined ? { profitPercent } : {}),
    ...(lossPercent !== undefined ? { lossPercent } : {}),
    ...(capitalPercent !== undefined ? { capitalPercent } : {}),
  };
}

/** Parses a Schedule K-1 JSON object into a structured package without cross-footing. */
export function parseJsonK1Package(raw: unknown): ScheduleK1Package {
  assertSafeObjectKeys(raw, "k1Package");
  if (!isRecord(raw)) fail("MALFORMED_ROW", "Schedule K-1 JSON root must be a plain object");
  if (raw["schemaVersion"] !== K1_PACKAGE_SCHEMA_VERSION) {
    fail("MALFORMED_ROW", 'Expected schemaVersion "' + K1_PACKAGE_SCHEMA_VERSION + '"');
  }
  const formType = assertK1FormType(requireString(raw, "formType", "formType"));
  const taxYear = assertTaxYear(Number(raw["taxYear"]));
  const entityName = requireString(raw, "entityName", "entityName");
  const partnersRaw = raw["partners"];
  if (!Array.isArray(partnersRaw) || partnersRaw.length === 0) {
    fail("MALFORMED_ROW", 'Field "partners" must be a non-empty array');
  }
  const einLast4 = optionalString(raw, "einLast4");
  return {
    schemaVersion: K1_PACKAGE_SCHEMA_VERSION,
    formType,
    taxYear,
    entityName,
    scheduleK: parseBoxMap(raw["scheduleK"], formType, "scheduleK"),
    partners: partnersRaw.map((item, idx) => parseRecipient(item, formType, idx)),
    ...(einLast4 !== undefined ? { einLast4 } : {}),
  };
}
