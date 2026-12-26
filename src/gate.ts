/**
 * Pre-Export Verification & Attestation Gate for sovereign-tax-export.
 * Enforces zero-error trial-balance tie-out, Assets == Liabilities + Equity
 * balance sheet invariants, and K-1 / W-2 / 1099 reconciliation summaries.
 */
import { fail } from "./errors.js";
import { exportTaxSummary } from "./formats/dispatch.js";
import { buildExportManifest, verifyExportManifest } from "./gate-manifest.js";
import type {
  BalanceSheetCheck,
  Form1099Reconciliation,
  GatedExportOptions,
  GatedExportResult,
  K1Reconciliation,
  PreExportGateOptions,
  PreExportVerification,
  ReconciliationSummary,
  W2Reconciliation,
} from "./gate-types.js";
import { absBigInt, parseCents } from "./sanitize.js";
import {
  MAX_PENNY_TOLERANCE_CENTS,
  type Form1099Summary,
  type FormW2Summary,
  type ScheduleK1Summary,
  type TaxSummaryJson,
  type TaxSummaryTotals,
} from "./types.js";
import { validateTaxSummary } from "./validate.js";

export { EXPORT_MANIFEST_SCHEMA_VERSION } from "./gate-types.js";
export type {
  BalanceSheetBasis,
  BalanceSheetCheck,
  ExportAttestation,
  ExportAttestationInput,
  ExportManifest,
  Form1099Reconciliation,
  GatedExportOptions,
  GatedExportResult,
  K1Reconciliation,
  PreExportGateOptions,
  PreExportVerification,
  ReconciliationSummary,
  W2Reconciliation,
} from "./gate-types.js";
export { buildExportManifest, verifyExportManifest };

const HUNDRED_PERCENT_SCALE = 1_000_000n;
const PERCENT_FRAC_SCALE = 10_000n;
const PERCENT_FRAC_DIGITS = 4;

function parsePercentTenThousandths(raw: string): bigint {
  const parts = raw.trim().split(".");
  const whole = BigInt(parts[0] ?? "0");
  const fracRaw = (parts[1] ?? "").slice(0, PERCENT_FRAC_DIGITS).padEnd(PERCENT_FRAC_DIGITS, "0");
  return whole * PERCENT_FRAC_SCALE + BigInt(fracRaw);
}

function parseOptionalCents(raw: string | undefined, field: string): bigint {
  return raw !== undefined ? parseCents(raw, field) : 0n;
}

/**
 * Verifies the balance sheet accounting identity:
 * Assets == Liabilities + Equity (post-closing) or
 * Assets == Liabilities + Equity + NetIncome (pre-closing trial balance).
 */
export function verifyBalanceSheetInvariant(
  totals: TaxSummaryTotals,
  maxImbalanceCents: bigint = 0n,
): BalanceSheetCheck {
  if (maxImbalanceCents < 0n || maxImbalanceCents > MAX_PENNY_TOLERANCE_CENTS) {
    fail("INVALID_INPUT", "maxImbalanceCents must be between 0n and " + MAX_PENNY_TOLERANCE_CENTS.toString() + "n");
  }
  const assets = parseCents(totals.totalAssetsCents, "totals.totalAssetsCents");
  const liabilities = parseCents(totals.totalLiabilitiesCents, "totals.totalLiabilitiesCents");
  const equity = parseCents(totals.totalEquityCents, "totals.totalEquityCents");
  const netIncome = parseCents(totals.netIncomeCents, "totals.netIncomeCents");
  const base = { assetsCents: assets, liabilitiesCents: liabilities, equityCents: equity, netIncomeCents: netIncome };

  const postDiff = absBigInt(assets - (liabilities + equity));
  if (postDiff <= maxImbalanceCents) {
    return { ...base, balanced: true, basis: "post-closing", imbalanceCents: postDiff };
  }
  const preDiff = absBigInt(assets - (liabilities + equity + netIncome));
  if (preDiff <= maxImbalanceCents) {
    return { ...base, balanced: true, basis: "pre-closing", imbalanceCents: preDiff };
  }
  const minDiff = postDiff <= preDiff ? postDiff : preDiff;
  return { ...base, balanced: false, basis: "unbalanced", imbalanceCents: minDiff };
}

function summarizeK1s(items: readonly ScheduleK1Summary[]): K1Reconciliation {
  let ordinary = 0n;
  let distributions = 0n;
  let guaranteed = 0n;
  let pctTotal = 0n;
  for (const item of items) {
    ordinary += parseCents(item.ordinaryBusinessIncomeCents, "k1.ordinaryBusinessIncomeCents");
    distributions += parseOptionalCents(item.distributionsCents, "k1.distributionsCents");
    guaranteed += parseOptionalCents(item.guaranteedPaymentsCents, "k1.guaranteedPaymentsCents");
    pctTotal += parsePercentTenThousandths(item.ownershipPercent);
  }
  return {
    count: items.length,
    totalOrdinaryIncomeCents: ordinary,
    totalDistributionsCents: distributions,
    totalGuaranteedPaymentsCents: guaranteed,
    ownershipTotalTenThousandths: pctTotal,
    ownershipBalanced: items.length === 0 || pctTotal === HUNDRED_PERCENT_SCALE,
  };
}

function summarizeW2s(items: readonly FormW2Summary[]): W2Reconciliation {
  let wages = 0n;
  let fedWithheld = 0n;
  let stateWithheld = 0n;
  for (const item of items) {
    wages += parseCents(item.wagesCents, "w2.wagesCents");
    fedWithheld += parseOptionalCents(item.federalTaxWithheldCents, "w2.federalTaxWithheldCents");
    stateWithheld += parseOptionalCents(item.stateTaxWithheldCents, "w2.stateTaxWithheldCents");
  }
  return {
    count: items.length,
    totalWagesCents: wages,
    totalFederalWithheldCents: fedWithheld,
    totalStateWithheldCents: stateWithheld,
  };
}

function summarize1099s(items: readonly Form1099Summary[]): Form1099Reconciliation {
  let necCount = 0;
  let miscCount = 0;
  let totalAmount = 0n;
  let fedWithheld = 0n;
  for (const item of items) {
    if (item.formType === "1099-NEC") necCount += 1;
    else miscCount += 1;
    totalAmount += parseCents(item.amountCents, "form1099.amountCents");
    fedWithheld += parseOptionalCents(item.federalTaxWithheldCents, "form1099.federalTaxWithheldCents");
  }
  return {
    count: items.length,
    necCount,
    miscCount,
    totalAmountCents: totalAmount,
    totalFederalWithheldCents: fedWithheld,
  };
}

/** Builds a deterministic K-1 / W-2 / 1099 reconciliation summary from TaxSummaryJson. */
export function buildReconciliationSummary(doc: TaxSummaryJson): ReconciliationSummary {
  return {
    k1: summarizeK1s(doc.k1Summaries ?? []),
    w2: summarizeW2s(doc.w2Summaries ?? []),
    form1099: summarize1099s(doc.form1099s ?? []),
  };
}

/**
 * Runs the Pre-Export Verification Gate:
 * 1. Full TaxSummaryJson v1.0 schema, seal, and trial-balance tie-out validation.
 * 2. Balance sheet Assets == Liabilities + Equity invariant check.
 * 3. K-1 / W-2 / 1099 reconciliation summary & K-1 100% ownership check.
 */
export function runPreExportGate(
  doc: TaxSummaryJson,
  options: PreExportGateOptions = {},
): PreExportVerification {
  const validation = validateTaxSummary(doc, options);
  const balanceSheet = verifyBalanceSheetInvariant(doc.totals, options.maxImbalanceCents ?? 0n);
  const reconciliation = buildReconciliationSummary(doc);
  const errors: string[] = [];

  if (options.requireBalancedSheet !== false && !balanceSheet.balanced) {
    errors.push(
      "Balance sheet Assets != Liabilities + Equity (imbalance: " +
        balanceSheet.imbalanceCents.toString() +
        " cents)",
    );
  }
  if (options.requireK1Ownership100 !== false && !reconciliation.k1.ownershipBalanced) {
    errors.push(
      "Schedule K-1 ownership percentages do not sum to 100.00% (sum ten-thousandths: " +
        reconciliation.k1.ownershipTotalTenThousandths.toString() +
        ")",
    );
  }
  return { passed: errors.length === 0, errors, validation, balanceSheet, reconciliation };
}

/**
 * Runs the Pre-Export Verification & Attestation Gate, fails closed if any invariant fails,
 * renders the requested tax-prep export artifact, and emits its SHA-256 manifest.
 */
export function exportTaxSummaryWithGate(
  doc: TaxSummaryJson,
  options: GatedExportOptions,
): GatedExportResult {
  const verification = runPreExportGate(doc, options);
  if (!verification.passed) {
    const code = !verification.balanceSheet.balanced ? "BALANCE_SHEET_IMBALANCE" : "GATE_FAILED";
    fail(code, "Pre-export verification gate failed: " + verification.errors.join("; "));
  }
  const result = exportTaxSummary(doc, options);
  const manifest = buildExportManifest(doc, result, verification, options.attestation);
  return { result, verification, manifest };
}
