/**
 * Builds Schedule L, M-1, and M-2 figures from a mapped tax summary.
 */
import { formatCents } from "../sanitize.js";
import type { EntityType, TaxSummaryJson } from "../types.js";

/** One computed schedule line shown on the workspace review. */
export interface ScheduleLine {
  readonly schedule: "L" | "M-1" | "M-2";
  readonly label: string;
  readonly amount: string;
}

function categoryNet(doc: TaxSummaryJson, category: string): bigint {
  const rollup = doc.rollups.find((row) => row.category === category);
  return rollup === undefined ? 0n : BigInt(rollup.netBalanceCents);
}

function line(schedule: ScheduleLine["schedule"], label: string, cents: bigint): ScheduleLine {
  return { schedule, label, amount: formatCents(cents) };
}

function scheduleL(doc: TaxSummaryJson): ScheduleLine[] {
  return [
    line("L", "Total assets", BigInt(doc.totals.totalAssetsCents)),
    line("L", "Total liabilities", BigInt(doc.totals.totalLiabilitiesCents)),
    line("L", "Total equity", BigInt(doc.totals.totalEquityCents)),
  ];
}

function scheduleM1(doc: TaxSummaryJson): ScheduleLine[] {
  const book = categoryNet(doc, "schedule_m1.book_income");
  const additions = categoryNet(doc, "schedule_m1.additions");
  const subtractions = categoryNet(doc, "schedule_m1.subtractions");
  const books = book === 0n ? BigInt(doc.totals.netIncomeCents) : book;
  return [
    line("M-1", "Net income per books", books),
    line("M-1", "Income on the return not recorded on books", additions),
    line("M-1", "Deductions on the return not charged against book income", subtractions),
    line("M-1", "Income on the return", books + additions - subtractions),
  ];
}

function scheduleM2(doc: TaxSummaryJson): ScheduleLine[] {
  const beginning = categoryNet(doc, "schedule_m2.beginning_capital");
  const contributions = categoryNet(doc, "schedule_m2.contributions");
  const distributions = categoryNet(doc, "schedule_m2.distributions");
  const income = BigInt(doc.totals.netIncomeCents);
  return [
    line("M-2", "Capital at the beginning of the year", beginning),
    line("M-2", "Capital contributed during the year", contributions),
    line("M-2", "Net income", income),
    line("M-2", "Distributions", distributions),
    line("M-2", "Capital at the end of the year", beginning + contributions + income - distributions),
  ];
}

/** True when the return type uses Schedules L, M-1, and M-2. */
export function returnUsesCapitalSchedules(entityType: EntityType): boolean {
  return entityType === "1065" || entityType === "1120" || entityType === "1120s";
}

/** Returns Schedule L, M-1, and M-2 lines for returns that file those schedules. */
export function buildScheduleSummary(doc: TaxSummaryJson, entityType: EntityType): readonly ScheduleLine[] {
  if (!returnUsesCapitalSchedules(entityType)) return [];
  return [...scheduleL(doc), ...scheduleM1(doc), ...scheduleM2(doc)];
}
