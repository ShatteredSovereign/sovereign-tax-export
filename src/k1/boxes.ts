/**
 * IRS Schedule K-1 box catalogs for Form 1065 and Form 1120-S with TXF v042 refs
 * where the official TXF v042 K-1 worksheet assigns a reference number.
 */
import { fail } from "../errors.js";
import type { ScheduleK1FormType } from "../types.js";
import type { K1BoxMapping } from "./types.js";

type BoxSpec = readonly [boxCode: string, description: string, txfRef: string];

const SPECS_1065: readonly BoxSpec[] = [
  ["1", "Ordinary business income (loss)", "448"],
  ["2", "Net rental real estate income (loss)", "449"],
  ["3", "Other net rental income (loss)", "450"],
  ["4a", "Guaranteed payments for services", "455"],
  ["4b", "Guaranteed payments for capital", "455"],
  ["4c", "Total guaranteed payments", "455"],
  ["5", "Interest income", "451"],
  ["6a", "Ordinary dividends", "452"],
  ["7", "Royalties", "527"],
  ["8", "Net short-term capital gain (loss)", "453"],
  ["9a", "Net long-term capital gain (loss)", "454"],
  ["10", "Net section 1231 gain (loss)", "456"],
  ["11", "Other income (loss)", "676"],
  ["12", "Section 179 deduction", "0"],
  ["13", "Other deductions", "0"],
  ["14", "Self-employment earnings (loss)", "0"],
  ["18", "Tax-exempt income and nondeductible expenses", "528"],
  ["19", "Distributions", "0"],
];

const SPECS_1120S: readonly BoxSpec[] = [
  ["1", "Ordinary business income (loss)", "448"],
  ["2", "Net rental real estate income (loss)", "449"],
  ["3", "Other net rental income (loss)", "450"],
  ["4", "Interest income", "451"],
  ["5a", "Ordinary dividends", "452"],
  ["6", "Royalties", "527"],
  ["7", "Net short-term capital gain (loss)", "453"],
  ["8a", "Net long-term capital gain (loss)", "454"],
  ["9", "Net section 1231 gain (loss)", "456"],
  ["10", "Other income (loss)", "676"],
  ["11", "Section 179 deduction", "0"],
  ["12", "Other deductions", "0"],
  ["16", "Tax-exempt income and nondeductible expenses", "528"],
  ["16d", "Distributions", "0"],
];

function buildCatalog(formType: ScheduleK1FormType, specs: readonly BoxSpec[]): readonly K1BoxMapping[] {
  return specs.map(([boxCode, description, txfRef]) => ({
    formType,
    boxCode,
    description,
    txfRef: Number.parseInt(txfRef, 10),
  }));
}

const BOXES_1065 = buildCatalog("1065", SPECS_1065);
const BOXES_1120S = buildCatalog("1120-S", SPECS_1120S);

const CATALOG: ReadonlyMap<ScheduleK1FormType, readonly K1BoxMapping[]> = new Map([
  ["1065", BOXES_1065],
  ["1120-S", BOXES_1120S],
]);

/** Returns the Schedule K-1 box catalog for Form 1065 or Form 1120-S. */
export function getK1BoxCatalog(formType: ScheduleK1FormType): readonly K1BoxMapping[] {
  return CATALOG.get(formType) ?? BOXES_1065;
}

/** Looks up one K-1 box mapping; returns undefined for unknown box codes. */
export function resolveK1Box(formType: ScheduleK1FormType, boxCode: string): K1BoxMapping | undefined {
  const normalized = boxCode.trim().toLowerCase();
  return getK1BoxCatalog(formType).find((entry) => entry.boxCode === normalized);
}

/** Validates and narrows a K-1 form type string. */
export function assertK1FormType(raw: string): ScheduleK1FormType {
  const normalized = raw.trim();
  if (normalized === "1065" || normalized === "1120-S") return normalized;
  if (normalized.toLowerCase() === "1120s" || normalized.toLowerCase() === "1120-s") return "1120-S";
  fail("MALFORMED_ROW", 'K-1 formType must be "1065" or "1120-S", got "' + raw + '"');
}
