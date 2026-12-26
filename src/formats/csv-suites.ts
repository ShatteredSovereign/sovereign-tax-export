/**
 * Tax-mapped Trial Balance CSV adapters for major US CPA & consumer tax-prep suites:
 * UltraTax CS, CCH ProSystem fx / Axcess, Intuit Lacerte / ProConnect, Drake Tax, and TaxAct.
 */
import {
  escapeCsvNumeric,
  escapeCsvText,
  formatCents,
  parseCents,
} from "../sanitize.js";
import { resolveTaxLine, type TaxLineMapping } from "../taxonomy/index.js";
import type {
  EntityType,
  ExportTieOut,
  TaxSummaryAccountLine,
  TaxSummaryJson,
  TaxYear,
} from "../types.js";
import {
  getAdapterFieldWidths,
  truncateField,
  truncationWarning,
  type TruncatedFieldWarning,
} from "./field-width.js";

/** Supported CSV tax-prep suite identifiers. */
export type CsvSuiteFormat =
  | "ultratax-csv"
  | "cch-csv"
  | "lacerte-csv"
  | "proconnect-csv"
  | "drake-csv"
  | "taxact-csv";

/** Result returned by a tax-mapped Trial Balance CSV suite adapter. */
export interface CsvSuiteOutput {
  readonly content: string;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
  readonly truncatedFields: readonly TruncatedFieldWarning[];
  readonly tieOut: ExportTieOut;
}

interface FlattenedTaxRow {
  readonly account: TaxSummaryAccountLine;
  readonly mapping: TaxLineMapping;
  readonly debitCents: bigint;
  readonly creditCents: bigint;
  readonly netCents: bigint;
}

const SUITE_HEADERS: ReadonlyMap<CsvSuiteFormat, readonly string[]> = new Map([
  ["ultratax-csv", ["Account Number", "Description", "Tax Code", "IRS Form Line", "Debit", "Credit", "Net Balance"]],
  ["cch-csv", ["Account", "Description", "Tax Grouping Code", "Tax Line", "Balance"]],
  ["lacerte-csv", ["Account Code", "Description", "Lacerte Tax Line", "IRS Line", "Net Amount"]],
  ["proconnect-csv", ["Account Number", "Account Description", "ProConnect Tax Code", "IRS Form Line", "Debit", "Credit", "Net Balance"]],
  ["drake-csv", ["Account", "Description", "Form/Line Code", "Amount"]],
  ["taxact-csv", ["Account Number", "Description", "TaxAct Tax Code", "IRS Form Line", "Balance"]],
]);

function flattenAccounts(
  doc: TaxSummaryJson,
  taxYear: TaxYear,
  entityType: EntityType,
): {
  rows: FlattenedTaxRow[];
  unmapped: string[];
  totalDebit: bigint;
  totalCredit: bigint;
  netAmount: bigint;
} {
  const rows: FlattenedTaxRow[] = [];
  const unmappedSet = new Set<string>();
  let totalDebit = 0n;
  let totalCredit = 0n;
  let netAmount = 0n;

  for (const rollup of doc.rollups) {
    const mapping = resolveTaxLine(rollup.category, rollup.accountClass, taxYear, entityType);
    if (!mapping.mapped) unmappedSet.add(rollup.category);
    for (const account of rollup.accounts) {
      const debitCents = parseCents(account.debitCents, "account.debitCents");
      const creditCents = parseCents(account.creditCents, "account.creditCents");
      const netCents = parseCents(account.netBalanceCents, "account.netBalanceCents");
      totalDebit += debitCents;
      totalCredit += creditCents;
      netAmount += netCents;
      rows.push({ account, mapping, debitCents, creditCents, netCents });
    }
  }
  return { rows, unmapped: [...unmappedSet], totalDebit, totalCredit, netAmount };
}

type RowFormatter = (row: FlattenedTaxRow, acctNo: string, desc: string, formLine: string) => string;

const ROW_FORMATTERS: ReadonlyMap<CsvSuiteFormat, RowFormatter> = new Map([
  [
    "ultratax-csv",
    (row, acctNo, desc, formLine) =>
      [
        acctNo,
        desc,
        escapeCsvText(row.mapping.ultraTaxCode),
        formLine,
        escapeCsvNumeric(formatCents(row.debitCents)),
        escapeCsvNumeric(formatCents(row.creditCents)),
        escapeCsvNumeric(formatCents(row.netCents)),
      ].join(","),
  ],
  [
    "cch-csv",
    (row, acctNo, desc, formLine) =>
      [
        acctNo,
        desc,
        escapeCsvText(row.mapping.cchGroupCode),
        formLine,
        escapeCsvNumeric(formatCents(row.netCents)),
      ].join(","),
  ],
  [
    "lacerte-csv",
    (row, acctNo, desc, formLine) =>
      [
        acctNo,
        desc,
        escapeCsvText(row.mapping.lacerteCode),
        formLine,
        escapeCsvNumeric(formatCents(row.netCents)),
      ].join(","),
  ],
  [
    "proconnect-csv",
    (row, acctNo, desc, formLine) =>
      [
        acctNo,
        desc,
        escapeCsvText(row.mapping.proConnectCode),
        formLine,
        escapeCsvNumeric(formatCents(row.debitCents)),
        escapeCsvNumeric(formatCents(row.creditCents)),
        escapeCsvNumeric(formatCents(row.netCents)),
      ].join(","),
  ],
  [
    "drake-csv",
    (row, acctNo, desc) =>
      [
        acctNo,
        desc,
        escapeCsvText(row.mapping.drakeCode),
        escapeCsvNumeric(formatCents(row.netCents)),
      ].join(","),
  ],
  [
    "taxact-csv",
    (row, acctNo, desc, formLine) =>
      [
        acctNo,
        desc,
        escapeCsvText(row.mapping.taxActCode),
        formLine,
        escapeCsvNumeric(formatCents(row.netCents)),
      ].join(","),
  ],
]);

function collectTruncation(
  suite: CsvSuiteFormat,
  account: TaxSummaryAccountLine,
): { acctNo: string; desc: string; warnings: TruncatedFieldWarning[] } {
  const widths = getAdapterFieldWidths(suite);
  const warnings: TruncatedFieldWarning[] = [];
  const acctWarn = truncationWarning(suite, "accountNumber", account.accountNumber, widths.accountNumber);
  const descWarn = truncationWarning(suite, "description", account.accountName, widths.description);
  if (acctWarn !== undefined) warnings.push(acctWarn);
  if (descWarn !== undefined) warnings.push(descWarn);
  return {
    acctNo: truncateField(account.accountNumber, widths.accountNumber),
    desc: truncateField(account.accountName, widths.description),
    warnings,
  };
}

function formatSuiteRow(suite: CsvSuiteFormat, row: FlattenedTaxRow): {
  line: string;
  warnings: TruncatedFieldWarning[];
} {
  const cut = collectTruncation(suite, row.account);
  const acctNo = escapeCsvText(cut.acctNo);
  const desc = escapeCsvText(cut.desc);
  const formLine = escapeCsvText(row.mapping.irsForm + " " + row.mapping.irsLine);
  const formatter = ROW_FORMATTERS.get(suite);
  return {
    line: formatter !== undefined ? formatter(row, acctNo, desc, formLine) : "",
    warnings: cut.warnings,
  };
}

/** Emits a deterministic tax-mapped Trial Balance CSV for UltraTax, CCH, Lacerte, ProConnect, Drake, or TaxAct. */
export function renderTaxSuiteCsv(
  doc: TaxSummaryJson,
  suite: CsvSuiteFormat,
  taxYear: TaxYear,
  entityType: EntityType,
): CsvSuiteOutput {
  const { rows, unmapped, totalDebit, totalCredit, netAmount } = flattenAccounts(
    doc,
    taxYear,
    entityType,
  );
  const header = SUITE_HEADERS.get(suite) ?? [];
  const lines: string[] = [header.join(",")];
  const truncatedFields: TruncatedFieldWarning[] = [];
  for (const row of rows) {
    const formatted = formatSuiteRow(suite, row);
    lines.push(formatted.line);
    truncatedFields.push(...formatted.warnings);
  }
  const imbalance = totalDebit >= totalCredit ? totalDebit - totalCredit : totalCredit - totalDebit;
  return {
    content: lines.join("\r\n") + "\r\n",
    recordCount: rows.length,
    unmappedCategories: unmapped,
    truncatedFields,
    tieOut: {
      totalDebitCents: totalDebit,
      totalCreditCents: totalCredit,
      netAmountCents: netAmount,
      balanced: imbalance === 0n,
      imbalanceCents: imbalance,
    },
  };
}
