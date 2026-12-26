/**
 * Types and constants for the Pre-Export Verification & Attestation Gate
 * and RFC 8785 + SHA-256 tamper-evident export manifests.
 */
import type {
  EntityType,
  TaxExportFormat,
  TaxExportOptions,
  TaxExportResult,
  TaxYear,
  ValidationOptions,
  ValidationResult,
} from "./types.js";

/** Schema version for SHA-256 export manifests. */
export const EXPORT_MANIFEST_SCHEMA_VERSION = "1.0.0" as const;

/** Accounting basis on which the balance sheet equation reconciled. */
export type BalanceSheetBasis = "post-closing" | "pre-closing" | "unbalanced";

/** Result of the Assets == Liabilities + Equity (+ Net Income) invariant check. */
export interface BalanceSheetCheck {
  readonly balanced: boolean;
  readonly basis: BalanceSheetBasis;
  readonly assetsCents: bigint;
  readonly liabilitiesCents: bigint;
  readonly equityCents: bigint;
  readonly netIncomeCents: bigint;
  readonly imbalanceCents: bigint;
}

/** Deterministic Schedule K-1 reconciliation totals. */
export interface K1Reconciliation {
  readonly count: number;
  readonly totalOrdinaryIncomeCents: bigint;
  readonly totalDistributionsCents: bigint;
  readonly totalGuaranteedPaymentsCents: bigint;
  /** Ownership percentage sum in ten-thousandths (100.00% = 1_000_000n). */
  readonly ownershipTotalTenThousandths: bigint;
  readonly ownershipBalanced: boolean;
}

/** Deterministic Form W-2 reconciliation totals. */
export interface W2Reconciliation {
  readonly count: number;
  readonly totalWagesCents: bigint;
  readonly totalFederalWithheldCents: bigint;
  readonly totalStateWithheldCents: bigint;
}

/** Deterministic Form 1099-NEC / 1099-MISC reconciliation totals. */
export interface Form1099Reconciliation {
  readonly count: number;
  readonly necCount: number;
  readonly miscCount: number;
  readonly totalAmountCents: bigint;
  readonly totalFederalWithheldCents: bigint;
}

/** Combined K-1 / W-2 / 1099 reconciliation summary emitted by the verification gate. */
export interface ReconciliationSummary {
  readonly k1: K1Reconciliation;
  readonly w2: W2Reconciliation;
  readonly form1099: Form1099Reconciliation;
}

/** Options controlling the Pre-Export Verification & Attestation Gate. */
export interface PreExportGateOptions extends ValidationOptions {
  /** Require Assets == Liabilities + Equity (post- or pre-closing). Defaults to true. */
  readonly requireBalancedSheet?: boolean;
  /** Require K-1 ownership percentages to sum to 100% when K-1s are present. Defaults to true. */
  readonly requireK1Ownership100?: boolean;
}

/** Structured verification result from runPreExportGate. */
export interface PreExportVerification {
  readonly passed: boolean;
  readonly errors: readonly string[];
  readonly validation: ValidationResult;
  readonly balanceSheet: BalanceSheetCheck;
  readonly reconciliation: ReconciliationSummary;
}

/** Signer / preparer attestation metadata stamped into the SHA-256 export manifest. */
export interface ExportAttestationInput {
  readonly attestedBy: string;
  readonly attestedRole?: string;
  readonly attestedAt?: string;
  readonly disclaimerAccepted?: boolean;
}

/** Canonical JSON-serializable attestation block stored inside ExportManifest. */
export interface ExportAttestation {
  readonly attestedBy: string;
  readonly attestedRole: string;
  readonly attestedAt: string;
  readonly zeroErrorVerified: boolean;
  readonly disclaimerAccepted: boolean;
}

/** Tamper-evident SHA-256 export manifest emitted alongside every gated export. */
export interface ExportManifest {
  readonly schemaVersion: typeof EXPORT_MANIFEST_SCHEMA_VERSION;
  readonly moduleContract: "sovereign.tax-export.v1";
  readonly entityName: string;
  readonly format: TaxExportFormat;
  readonly taxYear: TaxYear;
  readonly entityType: EntityType;
  readonly sourceSealSha256: string;
  readonly artifactSha256: string;
  readonly artifactBytes: number;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
  readonly tieOut: {
    readonly totalDebitCents: string;
    readonly totalCreditCents: string;
    readonly netAmountCents: string;
    readonly balanced: boolean;
    readonly imbalanceCents: string;
  };
  readonly balanceSheet: {
    readonly balanced: boolean;
    readonly basis: BalanceSheetBasis;
    readonly assetsCents: string;
    readonly liabilitiesCents: string;
    readonly equityCents: string;
    readonly netIncomeCents: string;
    readonly imbalanceCents: string;
  };
  readonly reconciliation: {
    readonly k1Count: number;
    readonly k1OrdinaryIncomeCents: string;
    readonly k1OwnershipBalanced: boolean;
    readonly w2Count: number;
    readonly w2WagesCents: string;
    readonly w2FederalWithheldCents: string;
    readonly form1099Count: number;
    readonly form1099TotalCents: string;
  };
  readonly attestation: ExportAttestation;
  readonly manifestSha256: string;
}

/** Combined options for exportTaxSummaryWithGate. */
export interface GatedExportOptions extends TaxExportOptions, PreExportGateOptions {
  readonly attestation?: ExportAttestationInput;
}

/** Combined result from exportTaxSummaryWithGate. */
export interface GatedExportResult {
  readonly result: TaxExportResult;
  readonly verification: PreExportVerification;
  readonly manifest: ExportManifest;
}
