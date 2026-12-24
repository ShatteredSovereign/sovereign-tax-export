/**
 * Tax-mapped Trial Balance CSV adapters for major US CPA tax-prep suites:
 * UltraTax CS, CCH ProSystem fx / Axcess, Lacerte, and Drake Tax.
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

/** Supported CSV tax-prep suite identifiers. */
export type CsvSuiteFormat = "ultratax-csv" | "cch-csv" | "lacerte-csv" | "drake-csv";

/** Result returned by a tax-mapped Trial Balance CSV suite adapter. */
export interface CsvSuiteOutput {
  readonly content: string;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
  readonly tieOut: ExportTieOut;
}

interface FlattenedTaxRow {
  readonly account: TaxSummaryAccountLine;
  readonly mapping: TaxLineMapping;
  readonly debitCents: bigint;
  readonly creditCents: bigint;
  readonly netCents: bigint;
}

const SUITE_HEADERS: Readonly<Record<CsvSuiteFormat, readonly string[]>> = {
  "ultratax-csv": [
    "Account Number",
    "Description",
    "Tax Code",
    "IRS Form Line",
    "Debit",
    "Credit",
    "Net Balance",
  ],
  "cch-csv": [
    "Account",
    "Description",
    "Tax Grouping Code",
    "Tax Line",
    "Balance",
  ],
  "lacerte-csv": [
    "Account Code",
    "Description",
    "Lacerte Tax Line",
    "IRS Line",
    "Net Amount",
  ],
  "drake-csv": [
    "Account",
    "Description",
    "Form/Line Code",
    "Amount",
  ],
};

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

function formatSuiteRow(suite: CsvSuiteFormat, row: FlattenedTaxRow): string {
  const acctNo = escapeCsvText(row.account.accountNumber);
  const desc = escapeCsvText(row.account.accountName);
  const formLine = escapeCsvText(row.mapping.irsForm + " " + row.mapping.irsLine);
  if (suite === "ultratax-csv") {
    return [
      acctNo,
      desc,
      escapeCsvText(row.mapping.ultraTaxCode),
      formLine,
      escapeCsvNumeric(formatCents(row.debitCents)),
      escapeCsvNumeric(formatCents(row.creditCents)),
      escapeCsvNumeric(formatCents(row.netCents)),
    ].join(",");
  }
  if (suite === "cch-csv") {
    return [
      acctNo,
      desc,
      escapeCsvText(row.mapping.cchGroupCode),
      formLine,
      escapeCsvNumeric(formatCents(row.netCents)),
    ].join(",");
  }
  if (suite === "lacerte-csv") {
    return [
      acctNo,
      desc,
      escapeCsvText(row.mapping.lacerteCode),
      formLine,
      escapeCsvNumeric(formatCents(row.netCents)),
    ].join(",");
  }
  return [
    acctNo,
    desc,
    escapeCsvText(row.mapping.drakeCode),
    escapeCsvNumeric(formatCents(row.netCents)),
  ].join(",");
}

/** Emits a deterministic tax-mapped Trial Balance CSV for UltraTax, CCH, Lacerte, or Drake. */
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
  const lines: string[] = [SUITE_HEADERS[suite].join(",")];
  for (const row of rows) {
    lines.push(formatSuiteRow(suite, row));
  }
  const imbalance = totalDebit >= totalCredit ? totalDebit - totalCredit : totalCredit - totalDebit;
  return {
    content: lines.join("\r\n") + "\r\n",
    recordCount: rows.length,
    unmappedCategories: unmapped,
    tieOut: {
      totalDebitCents: totalDebit,
      totalCreditCents: totalCredit,
      netAmountCents: netAmount,
      balanced: imbalance === 0n,
      imbalanceCents: imbalance,
    },
  };
}
