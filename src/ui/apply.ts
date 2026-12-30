/**
 * Applies workspace actions: import, hand entry, mapping, review, and export.
 */
import { fail, TaxExportError } from "../errors.js";
import {
  assembleTaxSummary,
  inferAccountClass,
  listWorkingFormats,
  loadUploadedSheet,
  parseDollarCents,
  reviewIntakeAccounts,
  reviewTaxSummary,
  suggestAccountCategories,
  type IntakeAccount,
} from "../intake/index.js";
import { getTaxonomy, assertEntityType, assertTaxYear } from "../taxonomy/index.js";
import type { EntityType, TaxYear } from "../types.js";
import { produceWorkspaceExport } from "./export-file.js";
import { clearLastExport, type WorkspaceSession } from "./session.js";

/** JSON body accepted by the workspace header and mapping endpoints. */
export interface WorkspacePatch {
  readonly taxYear?: unknown;
  readonly entityType?: unknown;
  readonly entityName?: unknown;
  readonly accounts?: unknown;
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
  const accountNumber = asString(row["accountNumber"]).trim() || String(index + 1);
  const accountName = asString(row["accountName"]).trim() || accountNumber;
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

/** Updates year, return type, and business name. */
export function applyWorkspaceHeader(session: WorkspaceSession, body: WorkspacePatch): void {
  session.taxYear = asYear(body.taxYear, session.taxYear);
  session.entityType = asEntity(body.entityType, session.entityType);
  if (typeof body.entityName === "string") session.entityName = body.entityName;
  clearLastExport(session);
}

/** Imports an uploaded spreadsheet or TaxSummaryJson. */
export function applyWorkspaceImport(session: WorkspaceSession, fileName: string, bytes: Uint8Array): void {
  const loaded = loadUploadedSheet(fileName, bytes);
  clearLastExport(session);
  if (loaded.kind === "summary") {
    session.document = loaded.document;
    session.source = "summary";
    session.accounts = [];
    session.entityName = loaded.document.entity.name;
    return;
  }
  session.document = null;
  session.source = loaded.source;
  session.accounts = [...suggestAccountCategories(loaded.accounts, session.taxYear, session.entityType)];
}

/** Replaces accounts from the hand-entry / mapping grid. */
export function applyWorkspaceAccounts(session: WorkspaceSession, body: WorkspacePatch): void {
  applyWorkspaceHeader(session, body);
  const rows = body.accounts;
  if (!Array.isArray(rows)) fail("INVALID_INPUT", "Account list is required");
  session.accounts = rows.map((row, index) => accountFromUnknown(row, index));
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
    taxonomy,
    problems: review,
    formats,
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
