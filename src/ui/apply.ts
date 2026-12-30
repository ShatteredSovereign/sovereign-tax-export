/**
 * Applies workspace actions: import, hand entry, mapping, review, and export.
 */
import { fail, TaxExportError } from "../errors.js";
import {
  assembleTaxSummary,
  buildScheduleSummary,
  inferAccountClass,
  listWorkingFormats,
  loadUploadedSheet,
  parseDollarCents,
  reviewIntakeAccounts,
  reviewTaxSummary,
  suggestAccountCategories,
  withoutBlankAccounts,
  type IntakeAccount,
} from "../intake/index.js";
import { getTaxonomy, assertEntityType, assertTaxYear } from "../taxonomy/index.js";
import type { EntityType, TaxYear } from "../types.js";
import { produceWorkspaceExport } from "./export-file.js";
import {
  dispositionFromUnknown,
  entityUsesK1,
  form1041FromUnknown,
  form990FromUnknown,
  k1FromUnknown,
} from "./extras.js";
import { importWorkspaceK1 } from "./k1-workspace.js";
import { rememberAccountCategories, restoreAccountCategories } from "./mapping-memory.js";
import { clearLastExport, type WorkspaceSession } from "./session.js";

/** JSON body accepted by the workspace header and mapping endpoints. */
export interface WorkspacePatch {
  readonly taxYear?: unknown;
  readonly entityType?: unknown;
  readonly entityName?: unknown;
  readonly accounts?: unknown;
  readonly dispositions?: unknown;
  readonly k1Partners?: unknown;
  readonly form990?: unknown;
  readonly form1041?: unknown;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asYear(value: unknown, fallback: TaxYear): TaxYear {
  if (typeof value === "number") return assertTaxYear(value);
  if (typeof value === "string" && value.trim().length > 0) return assertTaxYear(Number(value));
  return fallback;
}

function asEntity(value: unknown, fallback: EntityType): EntityType {
  return typeof value === "string" && value.trim().length > 0 ? assertEntityType(value) : fallback;
}

function accountFromUnknown(raw: unknown, index: number): IntakeAccount {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    fail("INVALID_INPUT", "Account row " + String(index + 1) + " is not an object");
  }
  const row = raw as Record<string, unknown>;
  const accountNumber = asString(row["accountNumber"]).trim();
  const accountName = asString(row["accountName"]).trim();
  const accountClass = inferAccountClass(asString(row["accountClass"]), accountNumber);
  const debit = parseDollarCents(asString(row["debit"], "0"), "debit");
  const credit = parseDollarCents(asString(row["credit"], "0"), "credit");
  return {
    accountNumber,
    accountName,
    accountClass,
    debitCents: debit.toString(),
    creditCents: credit.toString(),
    category: asString(row["category"]).trim(),
  };
}

function dropUnknownCategories(session: WorkspaceSession): void {
  const allowed = new Set(getTaxonomy(session.taxYear, session.entityType).map((row) => row.category));
  session.accounts = session.accounts.map((account) => (
    allowed.has(account.category) ? account : { ...account, category: "" }
  ));
}

/** Updates year, return type, and business name. */
export function applyWorkspaceHeader(session: WorkspaceSession, body: WorkspacePatch): void {
  const previousType = session.entityType;
  session.taxYear = asYear(body.taxYear, session.taxYear);
  session.entityType = asEntity(body.entityType, session.entityType);
  if (typeof body.entityName === "string") session.entityName = body.entityName;
  if (session.entityType !== previousType) {
    rememberAccountCategories(session, previousType);
    restoreAccountCategories(session);
  } else {
    dropUnknownCategories(session);
  }
  applyWorkspaceExtras(session, body);
  clearLastExport(session);
}

function copySummaryExtras(session: WorkspaceSession): void {
  const doc = session.document;
  if (doc === null) return;
  session.dispositions = [...(doc.dispositions ?? [])];
  session.k1Partners = [...(doc.k1Summaries ?? [])];
  session.form990 = doc.form990 ?? null;
  session.form1041 = doc.form1041 ?? null;
}

/** Imports an uploaded spreadsheet, TaxSummaryJson, or K-1 package. */
export function applyWorkspaceImport(session: WorkspaceSession, fileName: string, bytes: Uint8Array): void {
  clearLastExport(session);
  if (importWorkspaceK1(session, fileName, bytes)) return;
  const loaded = loadUploadedSheet(fileName, bytes);
  if (loaded.kind === "summary") {
    session.document = loaded.document;
    session.source = "summary";
    session.accounts = [];
    session.entityName = loaded.document.entity.name;
    copySummaryExtras(session);
    return;
  }
  session.document = null;
  session.source = loaded.source;
  session.accounts = [...suggestAccountCategories(loaded.accounts, session.taxYear, session.entityType)];
}

/** Applies capital sales, K-1 partners, and Form 990/1041 fields from the workspace. */
export function applyWorkspaceExtras(session: WorkspaceSession, body: WorkspacePatch): void {
  if (Array.isArray(body.dispositions)) {
    session.dispositions = body.dispositions
      .map((row, index) => dispositionFromUnknown(row, index))
      .filter((row) => row !== null);
  }
  if (Array.isArray(body.k1Partners) && entityUsesK1(session.entityType)) {
    session.k1Partners = body.k1Partners
      .map((row, index) => k1FromUnknown(row, session.entityType, index))
      .filter((row) => row !== null);
  }
  if (body.form990 !== undefined) session.form990 = form990FromUnknown(body.form990) ?? null;
  if (body.form1041 !== undefined) session.form1041 = form1041FromUnknown(body.form1041) ?? null;
}

/** Replaces accounts from the hand-entry / mapping grid. */
export function applyWorkspaceAccounts(session: WorkspaceSession, body: WorkspacePatch): void {
  const previousType = session.entityType;
  const rows = body.accounts;
  if (!Array.isArray(rows)) fail("INVALID_INPUT", "Account list is required");
  session.accounts = withoutBlankAccounts(rows.map((row, index) => accountFromUnknown(row, index)));
  if (session.entityType === previousType) rememberAccountCategories(session, previousType);
  applyWorkspaceHeader(session, body);
  session.source = session.source === "none" ? "hand" : session.source;
  session.document = null;
}

/** Builds the tax summary from mapped accounts when needed. */
export function ensureWorkspaceDocument(session: WorkspaceSession): void {
  if (session.document !== null) return;
  session.document = assembleTaxSummary({
    entityName: session.entityName,
    taxYear: session.taxYear,
    entityType: session.entityType,
    accounts: session.accounts,
    dispositions: session.dispositions,
    k1Summaries: session.k1Partners,
    ...(session.form990 !== null ? { form990: session.form990 } : {}),
    ...(session.form1041 !== null ? { form1041: session.form1041 } : {}),
  });
}

/** Snapshot returned to the browser after every action. */
export function workspaceSnapshot(session: WorkspaceSession): Record<string, unknown> {
  const taxonomy = getTaxonomy(session.taxYear, session.entityType).map((row) => ({
    category: row.category,
    description: row.description,
    irsForm: row.irsForm,
    irsLine: row.irsLine,
  }));
  const intakeProblems = session.document === null ? reviewIntakeAccounts(session.accounts) : [];
  let review = intakeProblems;
  let formats: ReturnType<typeof listWorkingFormats> = [];
  if (session.document !== null) {
    review = reviewTaxSummary(session.document, session.taxYear, session.entityType, "ultratax-csv");
    formats = [...listWorkingFormats(session.document, session.entityType)];
  }
  return {
    entityName: session.entityName,
    taxYear: session.taxYear,
    entityType: session.entityType,
    source: session.source,
    accounts: session.accounts,
    dispositions: session.dispositions,
    k1Partners: session.k1Partners,
    form990: session.form990,
    form1041: session.form1041,
    schedules: session.document === null ? [] : buildScheduleSummary(session.document, session.entityType),
    taxonomy,
    problems: review,
    formats,
    k1Ready: session.k1Partners.length > 0,
    ready: session.document !== null && review.every((item) => item.severity !== "error"),
    lastFileName: session.lastFileName,
  };
}

/** Produces an export and returns a public error message when the gate fails. */
export function tryWorkspaceExport(session: WorkspaceSession, format: string): { ok: true } | { ok: false; error: string } {
  try {
    ensureWorkspaceDocument(session);
    produceWorkspaceExport(session, format as never);
    return { ok: true };
  } catch (err: unknown) {
    const error = err instanceof TaxExportError ? err.message : "The export could not be created.";
    return { ok: false, error };
  }
}
