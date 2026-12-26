/**
 * Structured Schedule K-1 JSON/CSV import with fail-closed row validation.
 */
import { fail } from "../errors.js";
import { safeJsonParse } from "../sanitize.js";
import { assertK1CrossFoot } from "./crossfoot.js";
import { parseCsvK1Package } from "./parse-csv.js";
import { parseJsonK1Package } from "./parse-json.js";
import type { K1IoFormat, ScheduleK1Package } from "./types.js";

/** Validates that a K-1 I/O format is json or csv. */
export function assertK1IoFormat(format: string): K1IoFormat {
  if (format === "json" || format === "csv") return format;
  fail("INVALID_INPUT", 'Unsupported K-1 format "' + format + '". Use json or csv.');
}

function parseK1ByFormat(raw: string, format: K1IoFormat): ScheduleK1Package {
  if (format === "json") return parseJsonK1Package(safeJsonParse(raw, "K-1 JSON"));
  return parseCsvK1Package(raw);
}

/** Imports a structured Schedule K-1 package from JSON or CSV text and cross-foots allocations. */
export function importScheduleK1(raw: string, format: K1IoFormat): ScheduleK1Package {
  const pkg = parseK1ByFormat(raw, assertK1IoFormat(format));
  assertK1CrossFoot(pkg);
  return pkg;
}

/** Returns a deterministic one-line summary of a cross-footed K-1 package. */
export function summarizeK1Package(pkg: ScheduleK1Package): string {
  return (
    "Schedule K-1 (" + pkg.formType + ") | partners=" + String(pkg.partners.length) +
    " | boxes=" + String(Object.keys(pkg.scheduleK).length) + " | cross-foot=TIED"
  );
}
