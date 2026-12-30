/**
 * Parses workspace extras: capital sales and K-1 partners.
 */
import { fail } from "../errors.js";
import { parseDollarCents } from "../intake/dollars.js";
import type {
  CapitalDisposition,
  EntityType,
  HoldingTerm,
  ScheduleK1FormType,
  ScheduleK1Summary,
} from "../types.js";

export { form1041FromUnknown, form990FromUnknown } from "./extras-forms.js";

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function centsField(value: unknown, field: string): string {
  return parseDollarCents(asString(value) || "0", field).toString();
}

function optionalCents(value: unknown, field: string): string | undefined {
  return asString(value).length === 0 ? undefined : centsField(value, field);
}

function asRecord(raw: unknown, message: string): Record<string, unknown> {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) fail("INVALID_INPUT", message);
  return raw as Record<string, unknown>;
}

function holdingTerm(value: unknown): HoldingTerm {
  return value === "long-term" ? "long-term" : "short-term";
}

/** Reads one capital-sale row from the workspace. */
export function dispositionFromUnknown(raw: unknown, index: number): CapitalDisposition | null {
  const row = asRecord(raw, "Capital sale row " + String(index + 1) + " is not an object");
  const description = asString(row["description"]);
  if (description.length === 0) return null;
  return {
    description,
    dateAcquired: asString(row["dateAcquired"]) || "2026-01-01",
    dateSold: asString(row["dateSold"]) || "2026-12-31",
    term: holdingTerm(row["term"]),
    proceedsCents: centsField(row["proceeds"], "proceeds"),
    costBasisCents: centsField(row["costBasis"], "cost basis"),
  };
}

function k1FormType(entityType: EntityType): ScheduleK1FormType | null {
  if (entityType === "1065") return "1065";
  if (entityType === "1120s") return "1120-S";
  if (entityType === "1041") return "1041";
  return null;
}

/** True when the return type can carry Schedule K-1 partner rows. */
export function entityUsesK1(entityType: EntityType): boolean {
  return k1FormType(entityType) !== null;
}

/** Reads one K-1 partner row from the workspace. */
export function k1FromUnknown(raw: unknown, entityType: EntityType, index: number): ScheduleK1Summary | null {
  const formType = k1FormType(entityType);
  if (formType === null) return null;
  const row = asRecord(raw, "K-1 row " + String(index + 1) + " is not an object");
  const recipientName = asString(row["recipientName"]);
  if (recipientName.length === 0) return null;
  const distributions = optionalCents(row["distributions"], "distributions");
  const guaranteed = optionalCents(row["guaranteedPayments"], "guaranteed payments");
  return {
    formType,
    recipientName,
    ownershipPercent: asString(row["ownershipPercent"]) || "0.00",
    ordinaryBusinessIncomeCents: centsField(row["ordinaryIncome"], "ordinary income"),
    ...(distributions !== undefined ? { distributionsCents: distributions } : {}),
    ...(guaranteed !== undefined ? { guaranteedPaymentsCents: guaranteed } : {}),
  };
}
