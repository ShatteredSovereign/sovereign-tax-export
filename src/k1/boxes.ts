/**
 * IRS Schedule K-1 box catalogs for Form 1065, Form 1120-S, and Form 1041.
 * Form 1065 uses official TXF v042 K-1 worksheet refs where assigned.
 * Form 1120-S never reuses Form 1065 K-1 TXF refs. Form 1041 has no TXF v042 K-1 refs.
 */
import { fail } from "../errors.js";
import type { ScheduleK1FormType } from "../types.js";
import type { K1BoxMapping } from "./types.js";

type BoxSpec = readonly [boxCode: string, description: string, txfRef: string];

const SPECS_1065: readonly BoxSpec[] = [
  ["1", "Ordinary business income (loss)", "448"],
  ["2", "Net rental real estate income (loss)", "449"],
  ["3", "Other net rental income (loss)", "450"],
  ["4a", "Guaranteed payments for services", "0"],
  ["4b", "Guaranteed payments for capital", "0"],
  ["4c", "Total guaranteed payments", "455"],
  ["5", "Interest income", "451"],
  ["6a", "Ordinary dividends", "452"],
  ["6b", "Qualified dividends", "0"],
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
  ["20z", "Section 199A qualified business income", "0"],
];

const SPECS_1120S: readonly BoxSpec[] = [
  ["1", "Ordinary business income (loss)", "0"],
  ["2", "Net rental real estate income (loss)", "0"],
  ["3", "Other net rental income (loss)", "0"],
  ["4", "Interest income", "0"],
  ["5a", "Ordinary dividends", "0"],
  ["5b", "Qualified dividends", "0"],
  ["6", "Royalties", "0"],
  ["7", "Net short-term capital gain (loss)", "0"],
  ["8a", "Net long-term capital gain (loss)", "0"],
  ["9", "Net section 1231 gain (loss)", "0"],
  ["10", "Other income (loss)", "0"],
  ["11", "Section 179 deduction", "0"],
  ["12", "Other deductions", "0"],
  ["16", "Tax-exempt income and nondeductible expenses", "0"],
  ["16d", "Distributions", "0"],
  ["17v", "Section 199A qualified business income", "0"],
];

const SPECS_1041: readonly BoxSpec[] = [
  ["1", "Interest income", "0"],
  ["2a", "Ordinary dividends", "0"],
  ["2b", "Qualified dividends", "0"],
  ["3", "Net short-term capital gain", "0"],
  ["4a", "Net long-term capital gain", "0"],
  ["4b", "28% rate gain", "0"],
  ["4c", "Unrecaptured section 1250 gain", "0"],
  ["5", "Other portfolio and nonbusiness income", "0"],
  ["6", "Ordinary business income", "0"],
  ["7", "Net rental real estate income", "0"],
  ["8", "Other rental income", "0"],
  ["9", "Directly apportioned deductions", "0"],
  ["10", "Estate tax deduction", "0"],
  ["11", "Final year deductions", "0"],
  ["12", "Alternative minimum tax adjustment", "0"],
  ["13", "Credits and credit recapture", "0"],
  ["14", "Other information", "0"],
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
const BOXES_1041 = buildCatalog("1041", SPECS_1041);

const CATALOG: ReadonlyMap<ScheduleK1FormType, readonly K1BoxMapping[]> = new Map([
  ["1065", BOXES_1065],
  ["1120-S", BOXES_1120S],
  ["1041", BOXES_1041],
]);

/** Returns the Schedule K-1 box catalog for Form 1065, Form 1120-S, or Form 1041. */
export function getK1BoxCatalog(formType: ScheduleK1FormType): readonly K1BoxMapping[] {
  const catalog = CATALOG.get(formType);
  if (catalog === undefined) {
    fail("MALFORMED_ROW", 'Unsupported K-1 formType "' + String(formType) + '"');
  }
  return catalog;
}

/** Looks up one K-1 box mapping; returns undefined for unknown box codes. */
export function resolveK1Box(formType: ScheduleK1FormType, boxCode: string): K1BoxMapping | undefined {
  const normalized = boxCode.trim().toLowerCase();
  return getK1BoxCatalog(formType).find((entry) => entry.boxCode === normalized);
}

function normalizeFormTypeAlias(raw: string): string {
  return raw.trim().toLowerCase().replaceAll("_", "-");
}

/** Validates and narrows a K-1 form type string. */
export function assertK1FormType(raw: string): ScheduleK1FormType {
  const normalized = raw.trim();
  if (normalized === "1065" || normalized === "1120-S" || normalized === "1041") return normalized;
  const alias = normalizeFormTypeAlias(raw);
  if (alias === "1120s" || alias === "1120-s") return "1120-S";
  if (alias === "1041" || alias === "form-1041") return "1041";
  fail("MALFORMED_ROW", 'K-1 formType must be "1065", "1120-S", or "1041", got "' + raw + '"');
}
