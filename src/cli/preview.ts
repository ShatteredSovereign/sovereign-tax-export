/**
 * Standalone local preview formatter for sovereign-tax-export CLI.
 * Displays pre-export verification (trial balance tie-out, Assets == Liabilities + Equity,
 * K-1 / W-2 / 1099 reconciliation summary) and a bounded preview of the rendered artifact.
 */
import type { GatedExportResult } from "../gate.js";
import { formatCents } from "../sanitize.js";

/** Official 4-pointed Sovereign crown emblem SVG (shared across the Sovereign suite UI). */
export const SOVEREIGN_CROWN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M3 18h18l-1.5-9-4.5 3.5L12 5l-3 7.5L4.5 9 3 18z"/>' +
  '<path d="M4 20h16"/>' +
  "</svg>";

function slicePreviewLines(content: string | Uint8Array, maxRows: number): readonly string[] {
  if (typeof content !== "string") {
    return ["[Binary XLSX workbook: " + String(content.byteLength) + " bytes]"];
  }
  const all = content.replace(/\r\n/g, "\n").split("\n").filter((l) => l.length > 0);
  return all.slice(0, maxRows + 1);
}

/** Formats a machine-readable JSON preview payload (zero decorative noise). */
export function formatPreviewJson(gated: GatedExportResult, maxRows: number): string {
  const { result, verification, manifest } = gated;
  return (
    JSON.stringify(
      {
        format: result.format,
        taxYear: result.taxYear,
        entityType: result.entityType,
        recordCount: result.recordCount,
        sealVerified: result.sealVerified,
        artifactSha256: manifest.artifactSha256,
        manifestSha256: manifest.manifestSha256,
        unmappedCategories: result.unmappedCategories,
        tieOut: manifest.tieOut,
        balanceSheet: manifest.balanceSheet,
        reconciliation: manifest.reconciliation,
        gatePassed: verification.passed,
        previewLines: slicePreviewLines(result.content, maxRows),
      },
      null,
      2,
    ) + "\n"
  );
}

/** Formats a human-readable standalone terminal preview with verification and sample rows. */
export function formatPreviewText(gated: GatedExportResult, maxRows: number): string {
  const { result, verification, manifest } = gated;
  const bs = verification.balanceSheet;
  const rec = verification.reconciliation;
  const lines = [
    "Sovereign Tax Export Preview | " + result.format + " (" + String(result.taxYear) + " " + result.entityType + ")",
    "  Entity: " + manifest.entityName + " | Records: " + String(result.recordCount) + " | Seal: " + (result.sealVerified ? "VERIFIED" : "UNSEALED"),
    "  Trial Balance: Dr " + formatCents(result.tieOut.totalDebitCents) + " / Cr " + formatCents(result.tieOut.totalCreditCents) + " (" + (result.tieOut.balanced ? "BALANCED" : "IMBALANCE") + ")",
    "  Balance Sheet: Assets " + formatCents(bs.assetsCents) + " | Liab " + formatCents(bs.liabilitiesCents) + " | Equity " + formatCents(bs.equityCents) + " | NetInc " + formatCents(bs.netIncomeCents) + " [" + bs.basis + "]",
    "  Reconciliation: K-1=" + String(rec.k1.count) + " (100%=" + String(rec.k1.ownershipBalanced) + ") | W-2=" + String(rec.w2.count) + " (wages=" + formatCents(rec.w2.totalWagesCents) + ") | 1099=" + String(rec.form1099.count) + " (total=" + formatCents(rec.form1099.totalAmountCents) + ")",
    "  SHA-256 Artifact: " + manifest.artifactSha256,
    "  SHA-256 Manifest: " + manifest.manifestSha256,
    "--- Preview (up to " + String(maxRows) + " rows) ---",
    ...slicePreviewLines(result.content, maxRows),
  ];
  return lines.join("\n") + "\n";
}
