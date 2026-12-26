/**
 * Form 990 Part IX/X completeness tie-out and Form 1041 Schedule B DNI /
 * Line 20 statutory exemption validation. All money math uses integer cents.
 */
import { fail } from "./errors.js";
import { parseCents } from "./sanitize.js";
import type { Form1041EntityKind } from "./types.js";

const EXEMPTION_CENTS: ReadonlyMap<Form1041EntityKind, bigint> = new Map([
  ["complex-trust", 10000n],
  ["simple-trust", 30000n],
  ["estate", 60000n],
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireCents(obj: Record<string, unknown>, key: string, path: string): bigint {
  const val = obj[key];
  if (typeof val !== "string") fail("INVALID_SCHEMA", 'Field "' + path + "." + key + '" must be an integer-cent string');
  return parseCents(val, path + "." + key);
}

function optionalCents(obj: Record<string, unknown>, key: string, path: string): bigint | undefined {
  if (obj[key] === undefined) return undefined;
  return requireCents(obj, key, path);
}

/** Ties Form 990 Part IX columns and Part X donor-restricted net assets. */
export function validateForm990Completeness(raw: unknown): void {
  if (raw === undefined) return;
  if (!isRecord(raw)) fail("INVALID_SCHEMA", 'Field "form990" must be an object');
  const program = requireCents(raw, "programServicesCents", "form990");
  const management = requireCents(raw, "managementGeneralCents", "form990");
  const fundraising = requireCents(raw, "fundraisingCents", "form990");
  const total = requireCents(raw, "totalFunctionalExpensesCents", "form990");
  if (program + management + fundraising !== total) {
    fail("FORM_990_TIE_OUT", "Form 990 Part IX program + management + fundraising must equal total functional expenses");
  }
  const without = requireCents(raw, "netAssetsWithoutDonorRestrictionsCents", "form990");
  const withRest = requireCents(raw, "netAssetsWithDonorRestrictionsCents", "form990");
  const totalNet = optionalCents(raw, "totalNetAssetsCents", "form990");
  if (totalNet !== undefined && without + withRest !== totalNet) {
    fail("FORM_990_TIE_OUT", "Form 990 Part X Line 27 + Line 28 must equal total net assets");
  }
}

function parseEntityKind(raw: unknown): Form1041EntityKind {
  if (raw === "estate" || raw === "simple-trust" || raw === "complex-trust") return raw;
  fail("INVALID_SCHEMA", 'Field "form1041.entityKind" must be estate, simple-trust, or complex-trust');
}

/** Returns the statutory Form 1041 Line 20 exemption in integer cents. */
export function statutoryForm1041ExemptionCents(kind: Form1041EntityKind): bigint {
  const amount = EXEMPTION_CENTS.get(kind);
  if (amount === undefined) fail("FORM_1041_EXEMPTION", "Unknown Form 1041 entity kind");
  return amount;
}

/** Computes Form 1041 Schedule B distributable net income from integer-cent components. */
export function computeForm1041DniCents(input: {
  readonly adjustedTotalIncomeCents: bigint;
  readonly adjustedTaxExemptInterestCents: bigint;
  readonly scheduleDNetGainCents: bigint;
  readonly scheduleALine4Cents: bigint;
  readonly capitalGainsOnScheduleACents: bigint;
  readonly capitalLossAdjustmentCents: bigint;
  readonly capitalGainAdjustmentCents: bigint;
}): bigint {
  return (
    input.adjustedTotalIncomeCents +
    input.adjustedTaxExemptInterestCents +
    input.scheduleDNetGainCents +
    input.scheduleALine4Cents +
    input.capitalGainsOnScheduleACents +
    input.capitalLossAdjustmentCents +
    input.capitalGainAdjustmentCents
  );
}

function readDniComponents(raw: Record<string, unknown>): {
  adjustedTotalIncomeCents: bigint;
  adjustedTaxExemptInterestCents: bigint;
  scheduleDNetGainCents: bigint;
  scheduleALine4Cents: bigint;
  capitalGainsOnScheduleACents: bigint;
  capitalLossAdjustmentCents: bigint;
  capitalGainAdjustmentCents: bigint;
} {
  return {
    adjustedTotalIncomeCents: requireCents(raw, "adjustedTotalIncomeCents", "form1041"),
    adjustedTaxExemptInterestCents: requireCents(raw, "adjustedTaxExemptInterestCents", "form1041"),
    scheduleDNetGainCents: requireCents(raw, "scheduleDNetGainCents", "form1041"),
    scheduleALine4Cents: requireCents(raw, "scheduleALine4Cents", "form1041"),
    capitalGainsOnScheduleACents: requireCents(raw, "capitalGainsOnScheduleACents", "form1041"),
    capitalLossAdjustmentCents: requireCents(raw, "capitalLossAdjustmentCents", "form1041"),
    capitalGainAdjustmentCents: requireCents(raw, "capitalGainAdjustmentCents", "form1041"),
  };
}

/** Validates Form 1041 Line 20 exemption and Schedule B DNI when the block is present. */
export function validateForm1041Completeness(raw: unknown): void {
  if (raw === undefined) return;
  if (!isRecord(raw)) fail("INVALID_SCHEMA", 'Field "form1041" must be an object');
  const kind = parseEntityKind(raw["entityKind"]);
  const exemption = requireCents(raw, "exemptionCents", "form1041");
  const expected = statutoryForm1041ExemptionCents(kind);
  if (exemption !== expected) {
    fail(
      "FORM_1041_EXEMPTION",
      "Form 1041 Line 20 exemption must be " + expected.toString() + " cents for " + kind,
    );
  }
  const computed = computeForm1041DniCents(readDniComponents(raw));
  const reported = requireCents(raw, "dniCents", "form1041");
  if (computed !== reported) {
    fail("FORM_1041_DNI", "Form 1041 Schedule B DNI does not equal the sum of lines 1 through 7");
  }
}
