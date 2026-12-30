/**
 * Builds a gated export artifact from the current workspace document.
 */
import { fail } from "../errors.js";
import { exportTaxSummaryWithGate } from "../gate.js";
import { listWorkingFormats } from "../intake/available-formats.js";
import type { TaxExportFormat } from "../types.js";
import type { WorkspaceSession } from "./session.js";

const MIME: ReadonlyMap<string, string> = new Map([
  [".txf", "text/plain; charset=utf-8"],
  [".csv", "text/csv; charset=utf-8"],
  [".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
]);

/** Result of producing one downloadable export. */
export interface ProducedExport {
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

function toBytes(content: string | Uint8Array): Uint8Array {
  return typeof content === "string" ? new TextEncoder().encode(content) : content;
}

/** Builds a download name that keeps one file extension. */
export function workspaceExportFileName(
  taxYear: number,
  entityType: string,
  format: string,
  extension: string,
): string {
  const ext = extension.startsWith(".") ? extension : "." + extension;
  const stem = String(taxYear) + "-" + entityType + "-" + format;
  return stem.toLowerCase().endsWith(ext.toLowerCase()) ? stem : stem + ext;
}

/** Runs the existing gated engine and stores the artifact on the session. */
export function produceWorkspaceExport(session: WorkspaceSession, format: TaxExportFormat): ProducedExport {
  const doc = session.document;
  if (doc === null) fail("INVALID_INPUT", "Review the mapped accounts before downloading an export");
  const allowed = listWorkingFormats(doc, session.entityType);
  if (!allowed.some((item) => item.format === format)) {
    fail("UNSUPPORTED_FORMAT", "That export format is not available for this return");
  }
  const gated = exportTaxSummaryWithGate(doc, {
    format,
    taxYear: session.taxYear,
    entityType: session.entityType,
    allowUnsealed: true,
    attestation: { attestedBy: "Tax Export workspace", attestedRole: "preparer", disclaimerAccepted: true },
  });
  const fileName = workspaceExportFileName(session.taxYear, session.entityType, format, gated.result.extension);
  const bytes = toBytes(gated.result.content);
  session.lastFormat = format;
  session.lastFileName = fileName;
  session.lastBytes = bytes;
  return { fileName, mimeType: MIME.get(gated.result.extension) ?? "application/octet-stream", bytes };
}
