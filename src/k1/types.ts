/**
 * Structured Schedule K-1 package types for Form 1065, Form 1120-S, and Form 1041.
 * All money amounts are integer-cent strings.
 */
import type { ScheduleK1FormType, TaxYear } from "../types.js";

/** Schema version for structured Schedule K-1 packages. */
export const K1_PACKAGE_SCHEMA_VERSION = "1.0" as const;

/** One K-1 box catalog entry with IRS box code and optional TXF v042 ref. */
export interface K1BoxMapping {
  readonly formType: ScheduleK1FormType;
  readonly boxCode: string;
  readonly description: string;
  readonly txfRef: number;
}

/** One partner or shareholder K-1 allocation row. */
export interface K1Recipient {
  readonly recipientName: string;
  readonly tinLast4?: string;
  readonly ownershipPercent: string;
  readonly profitPercent?: string;
  readonly lossPercent?: string;
  readonly capitalPercent?: string;
  readonly boxes: Readonly<Record<string, string>>;
}

/** Entity-level Schedule K totals keyed by IRS box code (integer-cent strings). */
export type ScheduleKTotals = Readonly<Record<string, string>>;

/** Structured Schedule K-1 import/export package. */
export interface ScheduleK1Package {
  readonly schemaVersion: typeof K1_PACKAGE_SCHEMA_VERSION;
  readonly formType: ScheduleK1FormType;
  readonly taxYear: TaxYear;
  readonly entityName: string;
  readonly einLast4?: string;
  readonly scheduleK: ScheduleKTotals;
  readonly partners: readonly K1Recipient[];
}

/** One box-level cross-foot mismatch. */
export interface K1BoxMismatch {
  readonly boxCode: string;
  readonly scheduleKCents: string;
  readonly partnerSumCents: string;
  readonly differenceCents: string;
}

/** Result of partner/shareholder allocation cross-footing. */
export interface K1CrossFootResult {
  readonly formType: ScheduleK1FormType;
  readonly partnerCount: number;
  readonly ownershipTotalTenThousandths: string;
  readonly ownershipBalanced: boolean;
  readonly profitBalanced: boolean;
  readonly lossBalanced: boolean;
  readonly capitalBalanced: boolean;
  readonly boxesBalanced: boolean;
  readonly mismatches: readonly K1BoxMismatch[];
}

/** Supported K-1 import/export encodings. */
export type K1IoFormat = "json" | "csv";
