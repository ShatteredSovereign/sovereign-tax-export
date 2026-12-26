/**
 * RFC 8785 + SHA-256 tamper-evident export manifest builder and verifier.
 */
import { createHash } from "node:crypto";
import { canonicalize, sha256Hex } from "./canonical.js";
import {
  EXPORT_MANIFEST_SCHEMA_VERSION,
  type BalanceSheetCheck,
  type ExportAttestation,
  type ExportAttestationInput,
  type ExportManifest,
  type PreExportVerification,
  type ReconciliationSummary,
} from "./gate-types.js";
import type { TaxExportResult, TaxSummaryJson } from "./types.js";

function sha256Artifact(content: string | Uint8Array): { sha256: string; bytes: number } {
  const buf = typeof content === "string" ? Buffer.from(content, "utf8") : content;
  const sha256 = createHash("sha256").update(buf).digest("hex");
  return { sha256, bytes: buf.byteLength };
}

function computeSourceSha256(doc: TaxSummaryJson): string {
  if (doc.integrity !== undefined) return doc.integrity.sha256;
  const copy: Record<string, unknown> = { ...doc };
  delete copy["integrity"];
  return sha256Hex(canonicalize(copy));
}

function nonEmptyOr(value: string | undefined, fallback: string): string {
  const trimmed = value !== undefined ? value.trim() : "";
  return trimmed.length > 0 ? trimmed : fallback;
}

function defaultAttestedAt(periodEndDate: string): string {
  return periodEndDate + "T00:00:00.000Z";
}

function buildAttestation(
  passed: boolean,
  periodEndDate: string,
  input?: ExportAttestationInput,
): ExportAttestation {
  return {
    attestedBy: nonEmptyOr(input?.attestedBy, "unassigned"),
    attestedRole: nonEmptyOr(input?.attestedRole, "preparer"),
    attestedAt: input?.attestedAt ?? defaultAttestedAt(periodEndDate),
    zeroErrorVerified: passed,
    disclaimerAccepted: input?.disclaimerAccepted ?? true,
  };
}

function serializeBalanceSheet(bs: BalanceSheetCheck): ExportManifest["balanceSheet"] {
  return {
    balanced: bs.balanced,
    basis: bs.basis,
    assetsCents: bs.assetsCents.toString(),
    liabilitiesCents: bs.liabilitiesCents.toString(),
    equityCents: bs.equityCents.toString(),
    netIncomeCents: bs.netIncomeCents.toString(),
    imbalanceCents: bs.imbalanceCents.toString(),
  };
}

function serializeReconciliation(rec: ReconciliationSummary): ExportManifest["reconciliation"] {
  return {
    k1Count: rec.k1.count,
    k1OrdinaryIncomeCents: rec.k1.totalOrdinaryIncomeCents.toString(),
    k1OwnershipBalanced: rec.k1.ownershipBalanced,
    w2Count: rec.w2.count,
    w2WagesCents: rec.w2.totalWagesCents.toString(),
    w2FederalWithheldCents: rec.w2.totalFederalWithheldCents.toString(),
    form1099Count: rec.form1099.count,
    form1099TotalCents: rec.form1099.totalAmountCents.toString(),
  };
}

/** Builds a tamper-evident RFC 8785 + SHA-256 ExportManifest for a verified export artifact. */
export function buildExportManifest(
  doc: TaxSummaryJson,
  result: TaxExportResult,
  verification: PreExportVerification,
  attestationInput?: ExportAttestationInput,
): ExportManifest {
  const artifact = sha256Artifact(result.content);
  const unsigned = {
    schemaVersion: EXPORT_MANIFEST_SCHEMA_VERSION,
    moduleContract: "sovereign.tax-export.v1" as const,
    entityName: doc.entity.name,
    format: result.format,
    taxYear: result.taxYear,
    entityType: result.entityType,
    sourceSealSha256: computeSourceSha256(doc),
    artifactSha256: artifact.sha256,
    artifactBytes: artifact.bytes,
    recordCount: result.recordCount,
    unmappedCategories: [...result.unmappedCategories],
    tieOut: {
      totalDebitCents: result.tieOut.totalDebitCents.toString(),
      totalCreditCents: result.tieOut.totalCreditCents.toString(),
      netAmountCents: result.tieOut.netAmountCents.toString(),
      balanced: result.tieOut.balanced,
      imbalanceCents: result.tieOut.imbalanceCents.toString(),
    },
    balanceSheet: serializeBalanceSheet(verification.balanceSheet),
    reconciliation: serializeReconciliation(verification.reconciliation),
    attestation: buildAttestation(verification.passed, doc.period.endDate, attestationInput),
  };
  return { ...unsigned, manifestSha256: sha256Hex(canonicalize(unsigned)) };
}

/** Verifies both the canonical manifestSha256 and the exported artifactSha256. */
export function verifyExportManifest(
  manifest: ExportManifest,
  artifactContent?: string | Uint8Array,
): boolean {
  const copy: Record<string, unknown> = { ...manifest };
  delete copy["manifestSha256"];
  const expectedManifestHash = sha256Hex(canonicalize(copy));
  if (expectedManifestHash !== manifest.manifestSha256) return false;
  if (artifactContent !== undefined) {
    const artifact = sha256Artifact(artifactContent);
    if (artifact.sha256 !== manifest.artifactSha256) return false;
    if (artifact.bytes !== manifest.artifactBytes) return false;
  }
  return true;
}
