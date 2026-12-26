/**
 * Structured Schedule K-1 CSV import with fail-closed row validation.
 */
import { fail } from "../errors.js";
import { assertTaxYear } from "../taxonomy/index.js";
import type { ScheduleK1FormType, TaxYear } from "../types.js";
import { assertK1FormType, resolveK1Box } from "./boxes.js";
import { parseK1Cents } from "./cents.js";
import { parseK1Csv, type K1CsvRow } from "./csv.js";
import { parsePercentTenThousandths } from "./percent.js";
import { K1_PACKAGE_SCHEMA_VERSION, type ScheduleK1Package } from "./types.js";

const SCHEDULE_K_RECIPIENT = "__SCHEDULE_K__";

interface MutableRecipient {
  recipientName: string;
  tinLast4?: string;
  ownershipPercent: string;
  profitPercent?: string;
  lossPercent?: string;
  capitalPercent?: string;
  boxes: Record<string, string>;
}

function applyCsvIdentity(target: MutableRecipient, row: K1CsvRow): void {
  if (target.ownershipPercent !== row.ownershipPercent) {
    fail("MALFORMED_ROW", "K-1 CSV line " + String(row.lineNumber) + ": ownershipPercent changed for " + row.recipientName);
  }
}

function upsertRecipient(map: Map<string, MutableRecipient>, row: K1CsvRow): MutableRecipient {
  const existing = map.get(row.recipientName);
  if (existing !== undefined) {
    applyCsvIdentity(existing, row);
    return existing;
  }
  parsePercentTenThousandths(row.ownershipPercent, "ownershipPercent");
  const created: MutableRecipient = {
    recipientName: row.recipientName,
    ownershipPercent: row.ownershipPercent,
    boxes: {},
    ...(row.tinLast4.length > 0 ? { tinLast4: row.tinLast4 } : {}),
    ...(row.profitPercent.length > 0 ? { profitPercent: row.profitPercent } : {}),
    ...(row.lossPercent.length > 0 ? { lossPercent: row.lossPercent } : {}),
    ...(row.capitalPercent.length > 0 ? { capitalPercent: row.capitalPercent } : {}),
  };
  map.set(row.recipientName, created);
  return created;
}

interface CsvIngestState {
  readonly formType: ScheduleK1FormType;
  readonly entityName: string;
  readonly taxYear: TaxYear;
  readonly scheduleK: Record<string, string>;
  readonly partners: Map<string, MutableRecipient>;
}

function assertCsvRowShape(row: K1CsvRow, state: CsvIngestState): void {
  if (assertK1FormType(row.formType) !== state.formType) {
    fail("MALFORMED_ROW", "K-1 CSV line " + String(row.lineNumber) + ": mixed formType values");
  }
  if (row.entityName !== state.entityName) {
    fail("MALFORMED_ROW", "K-1 CSV line " + String(row.lineNumber) + ": mixed entityName values");
  }
  if (assertTaxYear(Number(row.taxYear)) !== state.taxYear) {
    fail("MALFORMED_ROW", "K-1 CSV line " + String(row.lineNumber) + ": mixed taxYear values");
  }
  if (row.recipientName.length === 0 || row.boxCode.length === 0) {
    fail("MALFORMED_ROW", "K-1 CSV line " + String(row.lineNumber) + ": recipientName and boxCode are required");
  }
  if (resolveK1Box(state.formType, row.boxCode) === undefined) {
    fail("MALFORMED_ROW", "K-1 CSV line " + String(row.lineNumber) + ': unknown box code "' + row.boxCode + '"');
  }
}

function ingestCsvRow(row: K1CsvRow, state: CsvIngestState): void {
  assertCsvRowShape(row, state);
  const amount = parseK1Cents(row.amountCents, "amountCents").toString();
  const box = row.boxCode.trim().toLowerCase();
  if (row.recipientName === SCHEDULE_K_RECIPIENT) {
    state.scheduleK[box] = amount;
    return;
  }
  upsertRecipient(state.partners, row).boxes[box] = amount;
}

/** Parses a Schedule K-1 CSV document into a structured package without cross-footing. */
export function parseCsvK1Package(raw: string): ScheduleK1Package {
  const rows = parseK1Csv(raw);
  const first = rows[0];
  if (first === undefined) fail("MALFORMED_ROW", "K-1 CSV contains no data rows");
  const state: CsvIngestState = {
    formType: assertK1FormType(first.formType),
    entityName: first.entityName,
    taxYear: assertTaxYear(Number(first.taxYear)),
    scheduleK: {},
    partners: new Map<string, MutableRecipient>(),
  };
  for (const row of rows) ingestCsvRow(row, state);
  if (state.partners.size === 0) fail("MALFORMED_ROW", "K-1 CSV contains no partner/shareholder rows");
  return {
    schemaVersion: K1_PACKAGE_SCHEMA_VERSION,
    formType: state.formType,
    taxYear: state.taxYear,
    entityName: state.entityName,
    scheduleK: state.scheduleK,
    partners: [...state.partners.values()],
  };
}
