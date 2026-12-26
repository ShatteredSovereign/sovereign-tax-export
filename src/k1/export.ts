/**
 * Deterministic Schedule K-1 JSON/CSV export with cross-foot enforcement
 * and exact integer-cent preservation.
 */
import { canonicalize } from "../canonical.js";
import { fail } from "../errors.js";
import { assertK1CrossFoot } from "./crossfoot.js";
import { renderK1Csv } from "./csv.js";
import type { K1IoFormat, K1Recipient, ScheduleK1Package } from "./types.js";

const SCHEDULE_K_RECIPIENT = "__SCHEDULE_K__";

function sortedBoxEntries(boxes: Readonly<Record<string, string>>): [string, string][] {
  return Object.entries(boxes).sort((a, b) => a[0].localeCompare(b[0]));
}

function recipientCsvRows(pkg: ScheduleK1Package, partner: K1Recipient): string[][] {
  const rows: string[][] = [];
  for (const [box, amount] of sortedBoxEntries(partner.boxes)) {
    rows.push([
      pkg.formType,
      pkg.entityName,
      String(pkg.taxYear),
      partner.recipientName,
      partner.tinLast4 ?? "",
      partner.ownershipPercent,
      partner.profitPercent ?? "",
      partner.lossPercent ?? "",
      partner.capitalPercent ?? "",
      box,
      amount,
    ]);
  }
  return rows;
}

function scheduleKCsvRows(pkg: ScheduleK1Package): string[][] {
  const rows: string[][] = [];
  for (const [box, amount] of sortedBoxEntries(pkg.scheduleK)) {
    rows.push([
      pkg.formType,
      pkg.entityName,
      String(pkg.taxYear),
      SCHEDULE_K_RECIPIENT,
      "",
      "100.00",
      "",
      "",
      "",
      box,
      amount,
    ]);
  }
  return rows;
}

function exportCsv(pkg: ScheduleK1Package): string {
  const rows: string[][] = [...scheduleKCsvRows(pkg)];
  const partners = [...pkg.partners].sort((a, b) => a.recipientName.localeCompare(b.recipientName));
  for (const partner of partners) rows.push(...recipientCsvRows(pkg, partner));
  return renderK1Csv(rows);
}

function exportJson(pkg: ScheduleK1Package): string {
  return canonicalize(pkg) + "\n";
}

/** Result of a structured Schedule K-1 export. */
export interface K1ExportResult {
  readonly format: K1IoFormat;
  readonly content: string;
  readonly partnerCount: number;
  readonly boxCount: number;
}

/**
 * Cross-foots and exports a structured Schedule K-1 package as JSON or CSV.
 * Fails closed when allocations do not tie to Schedule K.
 */
export function exportScheduleK1(pkg: ScheduleK1Package, format: K1IoFormat): K1ExportResult {
  assertK1CrossFoot(pkg);
  if (format !== "json" && format !== "csv") {
    fail("INVALID_INPUT", 'Unsupported K-1 format "' + String(format) + '". Use json or csv.');
  }
  const content = format === "json" ? exportJson(pkg) : exportCsv(pkg);
  return {
    format,
    content,
    partnerCount: pkg.partners.length,
    boxCount: Object.keys(pkg.scheduleK).length,
  };
}
