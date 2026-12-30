/**
 * Parses Form 990 and Form 1041 completeness fields from the workspace.
 */
import { parseDollarCents } from "../intake/dollars.js";
import type { Form1041Completeness, Form1041EntityKind, Form990Completeness } from "../types.js";

const ESTATE_EXEMPTION_CENTS = 60000n;
const SIMPLE_TRUST_EXEMPTION_CENTS = 30000n;
const COMPLEX_TRUST_EXEMPTION_CENTS = 10000n;

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function anyFilled(row: Record<string, unknown>, keys: readonly string[]): boolean {
  return keys.some((key) => asString(row[key]).length > 0);
}

function asObject(raw: unknown): Record<string, unknown> | undefined {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  return raw as Record<string, unknown>;
}

function entityKind(value: unknown): Form1041EntityKind {
  if (value === "estate" || value === "simple-trust" || value === "complex-trust") return value;
  return "complex-trust";
}

function exemptionFor(kind: Form1041EntityKind): bigint {
  if (kind === "estate") return ESTATE_EXEMPTION_CENTS;
  if (kind === "simple-trust") return SIMPLE_TRUST_EXEMPTION_CENTS;
  return COMPLEX_TRUST_EXEMPTION_CENTS;
}

function form990FromRow(row: Record<string, unknown>): Form990Completeness {
  const program = parseDollarCents(asString(row["programServices"]) || "0", "program services");
  const management = parseDollarCents(asString(row["managementGeneral"]) || "0", "management and general");
  const fundraising = parseDollarCents(asString(row["fundraising"]) || "0", "fundraising");
  const without = parseDollarCents(asString(row["netAssetsWithoutDonorRestrictions"]) || "0", "net assets without donor restrictions");
  const withRest = parseDollarCents(asString(row["netAssetsWithDonorRestrictions"]) || "0", "net assets with donor restrictions");
  return {
    programServicesCents: program.toString(),
    managementGeneralCents: management.toString(),
    fundraisingCents: fundraising.toString(),
    totalFunctionalExpensesCents: (program + management + fundraising).toString(),
    netAssetsWithoutDonorRestrictionsCents: without.toString(),
    netAssetsWithDonorRestrictionsCents: withRest.toString(),
    totalNetAssetsCents: (without + withRest).toString(),
  };
}

function form1041FromRow(row: Record<string, unknown>): Form1041Completeness {
  const income = parseDollarCents(asString(row["adjustedTotalIncome"]) || "0", "adjusted total income");
  const exempt = parseDollarCents(asString(row["adjustedTaxExemptInterest"]) || "0", "tax-exempt interest");
  const scheduleD = parseDollarCents(asString(row["scheduleDNetGain"]) || "0", "Schedule D gain");
  const scheduleA = parseDollarCents(asString(row["scheduleALine4"]) || "0", "Schedule A line 4");
  const gains = parseDollarCents(asString(row["capitalGainsOnScheduleA"]) || "0", "capital gains on Schedule A");
  const lossAdj = parseDollarCents(asString(row["capitalLossAdjustment"]) || "0", "capital loss adjustment");
  const gainAdj = parseDollarCents(asString(row["capitalGainAdjustment"]) || "0", "capital gain adjustment");
  const kind = entityKind(row["entityKind"]);
  return {
    entityKind: kind,
    exemptionCents: exemptionFor(kind).toString(),
    adjustedTotalIncomeCents: income.toString(),
    adjustedTaxExemptInterestCents: exempt.toString(),
    scheduleDNetGainCents: scheduleD.toString(),
    scheduleALine4Cents: scheduleA.toString(),
    capitalGainsOnScheduleACents: gains.toString(),
    capitalLossAdjustmentCents: lossAdj.toString(),
    capitalGainAdjustmentCents: gainAdj.toString(),
    dniCents: (income + exempt + scheduleD + scheduleA + gains + lossAdj + gainAdj).toString(),
  };
}

/** Reads Form 990 completeness amounts when any field is filled. */
export function form990FromUnknown(raw: unknown): Form990Completeness | undefined {
  const row = asObject(raw);
  if (row === undefined) return undefined;
  if (!anyFilled(row, [
    "programServices",
    "managementGeneral",
    "fundraising",
    "netAssetsWithoutDonorRestrictions",
    "netAssetsWithDonorRestrictions",
  ])) return undefined;
  return form990FromRow(row);
}

/** Reads Form 1041 completeness amounts when any field is filled. */
export function form1041FromUnknown(raw: unknown): Form1041Completeness | undefined {
  const row = asObject(raw);
  if (row === undefined) return undefined;
  if (!anyFilled(row, [
    "adjustedTotalIncome",
    "adjustedTaxExemptInterest",
    "scheduleDNetGain",
    "scheduleALine4",
    "capitalGainsOnScheduleA",
    "capitalLossAdjustment",
    "capitalGainAdjustment",
    "dni",
  ])) return undefined;
  return form1041FromRow(row);
}
