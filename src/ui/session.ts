/**
 * In-memory CPA workspace session: imported accounts, mappings, and last export.
 */
import type { IntakeAccount } from "../intake/accounts.js";
import type { EntityType, TaxExportFormat, TaxSummaryJson, TaxYear } from "../types.js";

/** Mutable workspace state for one loopback UI process. */
export interface WorkspaceSession {
  entityName: string;
  taxYear: TaxYear;
  entityType: EntityType;
  source: "none" | "trial-balance" | "transactions" | "hand" | "summary";
  accounts: IntakeAccount[];
  document: TaxSummaryJson | null;
  lastFormat: TaxExportFormat | null;
  lastFileName: string | null;
  lastBytes: Uint8Array | null;
}

/** Creates an empty workspace session for the selected year and return type. */
export function createWorkspaceSession(): WorkspaceSession {
  return {
    entityName: "",
    taxYear: 2026,
    entityType: "1065",
    source: "none",
    accounts: [],
    document: null,
    lastFormat: null,
    lastFileName: null,
    lastBytes: null,
  };
}

/** Clears a previous export so a mapping change cannot download a stale file. */
export function clearLastExport(session: WorkspaceSession): void {
  session.lastFormat = null;
  session.lastFileName = null;
  session.lastBytes = null;
}
