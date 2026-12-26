/**
 * Round-trip diagnostics for tax-prep export:
 * unmapped accounts, balance-sheet / Schedule L / K-1 tie-out,
 * truncated field warnings, and fail-closed malformed-row reporting.
 */
import { fail } from "./errors.js";
import {
  getAdapterFieldWidths,
  truncationWarning,
  type TruncatedFieldWarning,
} from "./formats/field-width.js";
import { verifyBalanceSheetInvariant } from "./gate.js";
import { crossFootScheduleK1 } from "./k1/crossfoot.js";
import type { K1CrossFootResult, ScheduleK1Package } from "./k1/types.js";
import { renderTxf } from "./formats/txf.js";
import { resolveTaxLine } from "./taxonomy/index.js";
import type {
  EntityType,
  TaxExportFormat,
  TaxSummaryJson,
  TaxYear,
} from "./types.js";
import { validateTaxSummary } from "./validate.js";
import type { BalanceSheetCheck } from "./gate-types.js";

/** One input account that has no target tax-line mapping. */
export interface UnmappedAccountDiagnostic {
  readonly accountNumber: string;
  readonly accountName: string;
  readonly category: string;
}

/** Schedule L / balance-sheet identity check included in diagnostics. */
export interface ScheduleLTieOut {
  readonly assetsCents: string;
  readonly liabilitiesCents: string;
  readonly equityCents: string;
  readonly balanced: boolean;
  readonly basis: BalanceSheetCheck["basis"];
  readonly imbalanceCents: string;
}

/** Structured round-trip diagnostic report. */
export interface RoundTripDiagnostics {
  readonly format: TaxExportFormat;
  readonly taxYear: TaxYear;
  readonly entityType: EntityType;
  readonly unmappedAccounts: readonly UnmappedAccountDiagnostic[];
  readonly unmappedCategories: readonly string[];
  readonly skippedUnmappedCount: number;
  readonly unmappedLines: readonly { readonly category: string; readonly amountCents: string; readonly reason: string }[];
  readonly balanceSheet: ScheduleLTieOut;
  readonly k1CrossFoot: K1CrossFootResult | null;
  readonly truncatedFields: readonly TruncatedFieldWarning[];
  readonly passed: boolean;
  readonly errors: readonly string[];
}

/** Options for collectRoundTripDiagnostics. */
export interface DiagnosticsOptions {
  readonly format: TaxExportFormat;
  readonly taxYear: TaxYear;
  readonly entityType: EntityType;
  readonly k1Package?: ScheduleK1Package;
  readonly allowUnsealed?: boolean;
  readonly verifySeal?: boolean;
}

function serializeBalanceSheet(check: BalanceSheetCheck): ScheduleLTieOut {
  return {
    assetsCents: check.assetsCents.toString(),
    liabilitiesCents: check.liabilitiesCents.toString(),
    equityCents: check.equityCents.toString(),
    balanced: check.balanced,
    basis: check.basis,
    imbalanceCents: check.imbalanceCents.toString(),
  };
}

function collectUnmapped(
  doc: TaxSummaryJson,
  taxYear: TaxYear,
  entityType: EntityType,
): { accounts: UnmappedAccountDiagnostic[]; categories: string[] } {
  const accounts: UnmappedAccountDiagnostic[] = [];
  const categories = new Set<string>();
  for (const rollup of doc.rollups) {
    const mapping = resolveTaxLine(rollup.category, rollup.accountClass, taxYear, entityType);
    if (mapping.mapped) continue;
    categories.add(rollup.category);
    for (const account of rollup.accounts) {
      accounts.push({
        accountNumber: account.accountNumber,
        accountName: account.accountName,
        category: rollup.category,
      });
    }
  }
  return { accounts, categories: [...categories] };
}

function pushWarning(warnings: TruncatedFieldWarning[], warning: TruncatedFieldWarning | undefined): void {
  if (warning !== undefined) warnings.push(warning);
}

function collectAccountTruncations(doc: TaxSummaryJson, format: TaxExportFormat): TruncatedFieldWarning[] {
  const widths = getAdapterFieldWidths(format);
  const warnings: TruncatedFieldWarning[] = [];
  for (const rollup of doc.rollups) {
    for (const account of rollup.accounts) {
      pushWarning(warnings, truncationWarning(format, "accountNumber", account.accountNumber, widths.accountNumber));
      pushWarning(warnings, truncationWarning(format, "description", account.accountName, widths.description));
    }
  }
  return warnings;
}

function collectPayeeTruncations(doc: TaxSummaryJson, format: TaxExportFormat): TruncatedFieldWarning[] {
  const widths = getAdapterFieldWidths(format);
  const warnings: TruncatedFieldWarning[] = [];
  for (const item of doc.form1099s ?? []) {
    pushWarning(warnings, truncationWarning(format, "payee", item.recipientName, widths.payee));
  }
  return warnings;
}

function collectTruncations(doc: TaxSummaryJson, format: TaxExportFormat): TruncatedFieldWarning[] {
  return [...collectAccountTruncations(doc, format), ...collectPayeeTruncations(doc, format)];
}

function k1Errors(result: K1CrossFootResult | null): string[] {
  if (result === null) return [];
  const errors: string[] = [];
  if (!result.ownershipBalanced) errors.push("Schedule K-1 ownership percentages do not sum to 100.00%");
  if (!result.boxesBalanced) errors.push("Schedule K-1 box amounts do not tie to Schedule K totals");
  if (!result.profitBalanced || !result.lossBalanced || !result.capitalBalanced) {
    errors.push("Schedule K-1 allocation percentages do not foot cleanly");
  }
  return errors;
}

function validationOptionsFrom(options: DiagnosticsOptions): {
  allowUnsealed: boolean;
  verifySeal?: boolean;
} {
  return {
    allowUnsealed: options.allowUnsealed ?? true,
    ...(options.verifySeal !== undefined ? { verifySeal: options.verifySeal } : {}),
  };
}

function txfSkipSnapshot(
  doc: TaxSummaryJson,
  options: DiagnosticsOptions,
): { skippedUnmappedCount: number; unmappedLines: RoundTripDiagnostics["unmappedLines"] } {
  if (options.format !== "txf") return { skippedUnmappedCount: 0, unmappedLines: [] };
  const txf = renderTxf(doc, options.taxYear, options.entityType);
  return { skippedUnmappedCount: txf.skippedUnmappedCount, unmappedLines: txf.unmappedLines };
}

function diagnosticErrors(
  balanceSheet: ScheduleLTieOut,
  k1CrossFoot: K1CrossFootResult | null,
  skippedUnmappedCount: number,
): string[] {
  const errors: string[] = [];
  if (!balanceSheet.balanced) {
    errors.push("Balance sheet / Schedule L Assets != Liabilities + Equity");
  }
  errors.push(...k1Errors(k1CrossFoot));
  if (skippedUnmappedCount > 0) {
    errors.push("TXF v042 cannot represent " + String(skippedUnmappedCount) + " non-zero unmapped line(s)");
  }
  return errors;
}

/**
 * Collects structured round-trip diagnostics. Malformed TaxSummaryJson rows
 * fail closed through validateTaxSummary before any diagnostic is emitted.
 */
export function collectRoundTripDiagnostics(
  doc: TaxSummaryJson,
  options: DiagnosticsOptions,
): RoundTripDiagnostics {
  validateTaxSummary(doc, validationOptionsFrom(options));
  const unmapped = collectUnmapped(doc, options.taxYear, options.entityType);
  const balanceSheet = serializeBalanceSheet(verifyBalanceSheetInvariant(doc.totals));
  const k1CrossFoot = options.k1Package !== undefined ? crossFootScheduleK1(options.k1Package) : null;
  const truncatedFields = collectTruncations(doc, options.format);
  const txf = txfSkipSnapshot(doc, options);
  const errors = diagnosticErrors(balanceSheet, k1CrossFoot, txf.skippedUnmappedCount);
  return {
    format: options.format,
    taxYear: options.taxYear,
    entityType: options.entityType,
    unmappedAccounts: unmapped.accounts,
    unmappedCategories: unmapped.categories,
    skippedUnmappedCount: txf.skippedUnmappedCount,
    unmappedLines: txf.unmappedLines,
    balanceSheet,
    k1CrossFoot,
    truncatedFields,
    passed: errors.length === 0,
    errors,
  };
}

/** Fails closed when diagnostics report a balance-sheet or K-1 tie-out error. */
export function assertDiagnosticsTieOut(report: RoundTripDiagnostics): void {
  if (!report.passed) {
    fail("TIE_OUT_MISMATCH", "Round-trip diagnostics failed: " + report.errors.join("; "));
  }
}
