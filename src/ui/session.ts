/**
 * In-memory CPA workspace session: imported accounts, mappings, and last export.
 */
import type { IntakeAccount } from "../intake/accounts.js";
import type {
  CapitalDisposition,
  EntityType,
  Form1041Completeness,
  Form990Completeness,
  ScheduleK1Summary,
  TaxExportFormat,
  TaxSummaryJson,
  TaxYear,
} from "../types.js";

/** Mutable workspace state for one loopback UI process. */
export interface WorkspaceSession {
  entityName: string;
  taxYear: TaxYear;
  entityType: EntityType;
  source: "none" | "trial-balance" | "transactions" | "hand" | "summary";
  accounts: IntakeAccount[];
  dispositions: CapitalDisposition[];
  k1Partners: ScheduleK1Summary[];
  categoryMemory: Partial<Record<EntityType, Record<string, string>>>;
  form990: Form990Completeness | null;
  form1041: Form1041Completeness | null;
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
    dispositions: [],
    k1Partners: [],
    categoryMemory: {},
    form990: null,
    form1041: null,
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
