/**
 * Public types and constants for sovereign-tax-export.
 * Consumes the versioned TaxSummaryJson v1.0 contract from sovereign-accounting
 * or standalone JSON files and emits deterministic US tax-prep import files.
 */

/** Accounting ledger account class code: Asset, Liability, Equity, Revenue, Expense. */
export type AccountClass = "A" | "L" | "E" | "R" | "X";

/** Normal balance side for a ledger account. */
export type NormalSide = "D" | "C";

/** Supported IRS tax-line taxonomy years. */
export type TaxYear = 2025 | 2026;

/** Supported US business entity return types. */
export type EntityType =
  | "1040-sch-c"
  | "1040-sch-e"
  | "1040-sch-f"
  | "1120s"
  | "1065"
  | "1120"
  | "1041"
  | "990";

/** Supported US tax-prep software export formats. */
export type TaxExportFormat =
  | "txf"
  | "ultratax-csv"
  | "ultratax-xlsx"
  | "cch-csv"
  | "lacerte-csv"
  | "proconnect-csv"
  | "drake-csv"
  | "taxact-csv"
  | "form8949-csv";

/** Holding-period classification for Form 8949 / Schedule D dispositions. */
export type HoldingTerm = "short-term" | "long-term";

/** Filter for Form 8949 / Schedule D CSV output. */
export type Form8949TermFilter = "all" | "short-term" | "long-term";

/** IRS Form 8949 reporting box code (A-F for short/long term). */
export type Form8949Box = "A" | "B" | "C" | "D" | "E" | "F";

/** Supported IRS 1099 summary form types. */
export type Form1099Type = "1099-NEC" | "1099-MISC";

/** Supported Schedule K-1 entity form types. */
export type ScheduleK1FormType = "1120-S" | "1065" | "1041";

/** All supported IRS taxonomy years. */
export const SUPPORTED_TAX_YEARS: readonly TaxYear[] = [2025, 2026] as const;

/** All supported US business entity types. */
export const SUPPORTED_ENTITY_TYPES: readonly EntityType[] = [
  "1040-sch-c",
  "1040-sch-e",
  "1040-sch-f",
  "1120s",
  "1065",
  "1120",
  "1041",
  "990",
] as const;

/** All supported US tax-prep export formats. */
export const SUPPORTED_EXPORT_FORMATS: readonly TaxExportFormat[] = [
  "txf",
  "ultratax-csv",
  "ultratax-xlsx",
  "cch-csv",
  "lacerte-csv",
  "proconnect-csv",
  "drake-csv",
  "taxact-csv",
  "form8949-csv",
] as const;

/** Expected schemaVersion on TaxSummaryJson v1.0 documents. */
export const TAX_SUMMARY_SCHEMA_VERSION = "1.0" as const;

/** Maximum penny-tolerance imbalance in cents when explicitly enabled. */
export const MAX_PENNY_TOLERANCE_CENTS = 1n;

/** Package version string. */
export const PACKAGE_VERSION = "0.2.0";

/** Entity metadata block inside TaxSummaryJson. */
export interface TaxSummaryEntity {
  readonly name: string;
  readonly entityType?: string;
  readonly ein?: string;
  readonly einLast4?: string;
  readonly accountingMethod?: "cash" | "accrual";
}

/** Single account line inside a TaxSummaryJson category rollup. */
export interface TaxSummaryAccountLine {
  readonly accountNumber: string;
  readonly accountName: string;
  readonly accountClass: AccountClass;
  readonly normalSide: NormalSide;
  readonly debitCents: string;
  readonly creditCents: string;
  readonly netBalanceCents: string;
  readonly netBalance: string;
}

/** Category-level rollup in TaxSummaryJson. */
export interface TaxCategoryRollup {
  readonly category: string;
  readonly accountClass: AccountClass;
  readonly debitCents: string;
  readonly creditCents: string;
  readonly netBalanceCents: string;
  readonly netBalance: string;
  readonly accounts: readonly TaxSummaryAccountLine[];
}

/** Adjusting journal entry summary item in TaxSummaryJson. */
export interface TaxSummaryAjeItem {
  readonly entryNo: string;
  readonly date: string;
  readonly memo: string;
  readonly debitCents: string;
  readonly creditCents: string;
  readonly lineCount: number;
}

/** Aggregate trial balance and income statement totals in TaxSummaryJson. */
export interface TaxSummaryTotals {
  readonly totalDebitCents: string;
  readonly totalCreditCents: string;
  readonly totalAssetsCents: string;
  readonly totalLiabilitiesCents: string;
  readonly totalEquityCents: string;
  readonly totalRevenueCents: string;
  readonly totalExpenseCents: string;
  readonly netIncomeCents: string;
  readonly netIncome: string;
}

/** RFC 8785 + SHA-256 integrity seal block on TaxSummaryJson. */
export interface TaxSummaryIntegrity {
  readonly algorithm: "sha256";
  readonly canonicalization: "rfc8785";
  readonly sha256: string;
}

/** Single capital asset disposition for Form 8949 / Schedule D exports. */
export interface CapitalDisposition {
  readonly description: string;
  readonly dateAcquired: string;
  readonly dateSold: string;
  readonly term: HoldingTerm;
  readonly box?: Form8949Box;
  readonly proceedsCents: string;
  readonly costBasisCents: string;
  readonly adjustmentCode?: string;
  readonly adjustmentCents?: string;
  readonly washSale?: boolean;
}

/** Summary rollup for IRS Form 1099-NEC or Form 1099-MISC. */
export interface Form1099Summary {
  readonly formType: Form1099Type;
  readonly recipientName: string;
  readonly tin?: string;
  readonly tinLast4?: string;
  readonly boxCode: string;
  readonly amountCents: string;
  readonly federalTaxWithheldCents?: string;
}

/** Summary rollup for IRS Form W-2 employee wages and withholdings. */
export interface FormW2Summary {
  readonly employeeName: string;
  readonly ssn?: string;
  readonly ssnLast4?: string;
  readonly wagesCents: string;
  readonly federalTaxWithheldCents?: string;
  readonly socialSecurityWagesCents?: string;
  readonly medicareWagesCents?: string;
  readonly stateCode?: string;
  readonly stateTaxWithheldCents?: string;
}

/** Summary rollup for IRS Schedule K-1 (Form 1120-S, Form 1065, or Form 1041). */
export interface ScheduleK1Summary {
  readonly formType: ScheduleK1FormType;
  readonly recipientName: string;
  readonly tin?: string;
  readonly tinLast4?: string;
  /** Ownership percentage as a fixed decimal string (e.g. "50.00" for 50%). */
  readonly ownershipPercent: string;
  readonly ordinaryBusinessIncomeCents: string;
  readonly distributionsCents?: string;
  readonly guaranteedPaymentsCents?: string;
}

/** Standardized TaxSummaryJson v1.0 contract consumed by sovereign-tax-export. */
export interface TaxSummaryJson {
  readonly schemaVersion: typeof TAX_SUMMARY_SCHEMA_VERSION;
  readonly entity: TaxSummaryEntity;
  readonly taxYear: number;
  readonly period: {
    readonly startDate: string;
    readonly endDate: string;
  };
  readonly currency: string;
  readonly balanced: boolean;
  readonly totals: TaxSummaryTotals;
  readonly rollups: readonly TaxCategoryRollup[];
  readonly ajeSummary: {
    readonly count: number;
    readonly totalDebitCents: string;
    readonly totalCreditCents: string;
    readonly entries: readonly TaxSummaryAjeItem[];
  };
  readonly dispositions?: readonly CapitalDisposition[];
  readonly form1099s?: readonly Form1099Summary[];
  readonly w2Summaries?: readonly FormW2Summary[];
  readonly k1Summaries?: readonly ScheduleK1Summary[];
  readonly form990?: Form990Completeness;
  readonly form1041?: Form1041Completeness;
  readonly integrity?: TaxSummaryIntegrity;
}

/** Form 990 Part IX functional-expense columns and Part X donor-restriction split. */
export interface Form990Completeness {
  readonly programServicesCents: string;
  readonly managementGeneralCents: string;
  readonly fundraisingCents: string;
  readonly totalFunctionalExpensesCents: string;
  readonly netAssetsWithoutDonorRestrictionsCents: string;
  readonly netAssetsWithDonorRestrictionsCents: string;
  readonly totalNetAssetsCents?: string;
}

/** Form 1041 entity classification used for Line 20 exemption and Schedule B DNI. */
export type Form1041EntityKind = "estate" | "simple-trust" | "complex-trust";

/** Form 1041 Schedule B DNI components and Line 20 exemption (integer-cent strings). */
export interface Form1041Completeness {
  readonly entityKind: Form1041EntityKind;
  readonly exemptionCents: string;
  readonly adjustedTotalIncomeCents: string;
  readonly adjustedTaxExemptInterestCents: string;
  readonly scheduleDNetGainCents: string;
  readonly scheduleALine4Cents: string;
  readonly capitalGainsOnScheduleACents: string;
  readonly capitalLossAdjustmentCents: string;
  readonly capitalGainAdjustmentCents: string;
  readonly dniCents: string;
}

/** Validation options for TaxSummaryJson ingestion. */
export interface ValidationOptions {
  /** Require and verify the RFC 8785 + SHA-256 integrity seal. Defaults to true when integrity is present. */
  readonly verifySeal?: boolean;
  /** Explicitly allow standalone unsealed TaxSummaryJson without an integrity block. */
  readonly allowUnsealed?: boolean;
  /** Maximum allowed trial balance imbalance in cents (0n or 1n). Defaults to 0n. */
  readonly maxImbalanceCents?: bigint;
}

/** Result returned by validateTaxSummary. */
export interface ValidationResult {
  readonly valid: boolean;
  readonly sealPresent: boolean;
  readonly sealVerified: boolean;
  readonly balanced: boolean;
  readonly imbalanceCents: bigint;
  readonly totalDebitCents: bigint;
  readonly totalCreditCents: bigint;
  readonly netIncomeCents: bigint;
  readonly rollupCount: number;
  readonly accountCount: number;
  readonly dispositionCount: number;
  readonly form1099Count: number;
  readonly w2Count: number;
  readonly k1Count: number;
}

/** Options controlling a tax software export run. */
export interface TaxExportOptions extends ValidationOptions {
  readonly format: TaxExportFormat;
  readonly taxYear?: TaxYear;
  readonly entityType?: EntityType;
  /** Optional export date override (YYYY-MM-DD) for deterministic TXF headers. */
  readonly exportDate?: string;
  /** Optional holding-period filter for Form 8949 CSV output. */
  readonly termFilter?: Form8949TermFilter;
}

/** Verified tie-out totals returned alongside every export payload. */
export interface ExportTieOut {
  readonly totalDebitCents: bigint;
  readonly totalCreditCents: bigint;
  readonly netAmountCents: bigint;
  readonly balanced: boolean;
  readonly imbalanceCents: bigint;
}

/** Rendered US tax-prep export artifact with tie-out and verification metadata. */
export interface TaxExportResult {
  readonly format: TaxExportFormat;
  readonly taxYear: TaxYear;
  readonly entityType: EntityType;
  readonly mimeType: string;
  readonly extension: string;
  readonly content: string | Uint8Array;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
  readonly skippedUnmappedCount?: number;
  readonly tieOut: ExportTieOut;
  readonly sealVerified: boolean;
}
