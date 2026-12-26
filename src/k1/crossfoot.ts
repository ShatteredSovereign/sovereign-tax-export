/**
 * Partner/shareholder Schedule K-1 allocation cross-footing.
 * Sum of K-1 box amounts must equal entity-level Schedule K totals, and
 * ownership/allocation percentages must foot to 100.00%. Fail closed on mismatch.
 */
import { fail } from "../errors.js";
import { parseCents } from "../sanitize.js";
import { assertGuaranteedPaymentCrossFoot } from "./guaranteed.js";
import { HUNDRED_PERCENT_TEN_THOUSANDTHS, parsePercentTenThousandths } from "./percent.js";
import type { K1BoxMismatch, K1CrossFootResult, K1Recipient, ScheduleK1Package } from "./types.js";

function sumBox(partners: readonly K1Recipient[], boxCode: string): bigint {
  let total = 0n;
  for (const partner of partners) {
    const raw = partner.boxes[boxCode];
    if (raw !== undefined) total += parseCents(raw, "k1.boxes." + boxCode);
  }
  return total;
}

function collectBoxCodes(pkg: ScheduleK1Package): string[] {
  const codes = new Set<string>(Object.keys(pkg.scheduleK));
  for (const partner of pkg.partners) {
    for (const box of Object.keys(partner.boxes)) codes.add(box);
  }
  return [...codes].sort();
}

function crossFootBoxes(pkg: ScheduleK1Package): K1BoxMismatch[] {
  const mismatches: K1BoxMismatch[] = [];
  for (const boxCode of collectBoxCodes(pkg)) {
    const scheduleRaw = pkg.scheduleK[boxCode] ?? "0";
    const scheduleKCents = parseCents(scheduleRaw, "scheduleK." + boxCode);
    const partnerSumCents = sumBox(pkg.partners, boxCode);
    if (scheduleKCents !== partnerSumCents) {
      mismatches.push({
        boxCode,
        scheduleKCents: scheduleKCents.toString(),
        partnerSumCents: partnerSumCents.toString(),
        differenceCents: (partnerSumCents - scheduleKCents).toString(),
      });
    }
  }
  return mismatches;
}

function sumPercentField(
  partners: readonly K1Recipient[],
  field: "ownershipPercent" | "profitPercent" | "lossPercent" | "capitalPercent",
): { total: bigint; present: boolean } {
  let total = 0n;
  let present = false;
  for (const partner of partners) {
    const raw = partner[field];
    if (raw === undefined) continue;
    present = true;
    total += parsePercentTenThousandths(raw, field);
  }
  return { total, present };
}

function percentFoots(sum: { total: bigint; present: boolean }, required: boolean): boolean {
  if (!sum.present) return !required;
  return sum.total === HUNDRED_PERCENT_TEN_THOUSANDTHS;
}

/** Cross-foots K-1 box amounts and allocation percentages without throwing. */
export function crossFootScheduleK1(pkg: ScheduleK1Package): K1CrossFootResult {
  const ownership = sumPercentField(pkg.partners, "ownershipPercent");
  const profit = sumPercentField(pkg.partners, "profitPercent");
  const loss = sumPercentField(pkg.partners, "lossPercent");
  const capital = sumPercentField(pkg.partners, "capitalPercent");
  const mismatches = crossFootBoxes(pkg);
  return {
    formType: pkg.formType,
    partnerCount: pkg.partners.length,
    ownershipTotalTenThousandths: ownership.total.toString(),
    ownershipBalanced: percentFoots(ownership, true),
    profitBalanced: percentFoots(profit, false),
    lossBalanced: percentFoots(loss, false),
    capitalBalanced: percentFoots(capital, false),
    boxesBalanced: mismatches.length === 0,
    mismatches,
  };
}

function mismatchDetail(result: K1CrossFootResult): string {
  const parts: string[] = [];
  if (!result.ownershipBalanced) {
    parts.push("ownership percentages sum to " + result.ownershipTotalTenThousandths + " ten-thousandths (expected 1000000)");
  }
  if (!result.profitBalanced) parts.push("profit percentages do not sum to 100.00%");
  if (!result.lossBalanced) parts.push("loss percentages do not sum to 100.00%");
  if (!result.capitalBalanced) parts.push("capital percentages do not sum to 100.00%");
  for (const miss of result.mismatches) {
    parts.push(
      "box " + miss.boxCode + " Schedule K " + miss.scheduleKCents +
        " != partner sum " + miss.partnerSumCents +
        " (difference " + miss.differenceCents + " cents)",
    );
  }
  return parts.join("; ");
}

function assertPackageGuaranteedPayments(pkg: ScheduleK1Package): void {
  assertGuaranteedPaymentCrossFoot(pkg.formType, pkg.scheduleK, "scheduleK");
  for (let i = 0; i < pkg.partners.length; i += 1) {
    const partner = pkg.partners[i];
    if (partner === undefined) continue;
    assertGuaranteedPaymentCrossFoot(pkg.formType, partner.boxes, "partners[" + String(i) + "].boxes");
  }
}

/** Cross-foots a K-1 package and fails closed with a clear diagnostic on any mismatch. */
export function assertK1CrossFoot(pkg: ScheduleK1Package): K1CrossFootResult {
  const result = crossFootScheduleK1(pkg);
  const ok =
    result.ownershipBalanced &&
    result.profitBalanced &&
    result.lossBalanced &&
    result.capitalBalanced &&
    result.boxesBalanced;
  if (!ok) {
    fail("K1_CROSSFOOT_MISMATCH", "Schedule K-1 cross-foot failed: " + mismatchDetail(result));
  }
  assertPackageGuaranteedPayments(pkg);
  return result;
}
