/**
 * Converts a trial-balance spreadsheet into intake accounts.
 */
import { fail } from "../errors.js";
import type { SheetTable } from "./csv-table.js";
import { amountsFromColumns, inferAccountClass, type IntakeAccount } from "./accounts.js";
import { cellAt, looksLikeTransactions, mapSheetHeaders } from "./headers.js";
import { parseTransactionTable } from "./transactions.js";

function requireAccountColumns(columns: ReadonlyMap<string, number>): void {
  if (!columns.has("accountNumber") && !columns.has("accountName")) {
    fail("INVALID_INPUT", "Trial balance needs an account number or account name column");
  }
  if (!columns.has("debit") && !columns.has("credit") && !columns.has("balance")) {
    fail("INVALID_INPUT", "Trial balance needs debit and credit columns, or a balance column");
  }
}

function rowAccount(row: readonly string[], columns: ReadonlyMap<string, number>, index: number): IntakeAccount | undefined {
  const accountNumber = cellAt(row, columns, "accountNumber") || String(index + 1);
  const accountName = cellAt(row, columns, "accountName") || accountNumber;
  if (accountNumber.length === 0 && accountName.length === 0) return undefined;
  const accountClass = inferAccountClass(cellAt(row, columns, "accountClass"), accountNumber);
  const amounts = amountsFromColumns({
    debitRaw: cellAt(row, columns, "debit"),
    creditRaw: cellAt(row, columns, "credit"),
    balanceRaw: cellAt(row, columns, "balance"),
    accountClass,
    rowLabel: "Row " + String(index + 2),
  });
  return {
    accountNumber,
    accountName,
    accountClass,
    debitCents: amounts.debitCents,
    creditCents: amounts.creditCents,
    category: cellAt(row, columns, "category"),
  };
}

/** Chooses trial-balance or transaction parsing from the sheet headers. */
export function accountsFromSheet(table: SheetTable): {
  readonly source: "trial-balance" | "transactions";
  readonly accounts: readonly IntakeAccount[];
} {
  const columns = mapSheetHeaders(table.headers);
  if (looksLikeTransactions(columns)) {
    return { source: "transactions", accounts: parseTransactionTable(table) };
  }
  return { source: "trial-balance", accounts: parseTrialBalanceTable(table) };
}

/** Parses a trial-balance table into intake accounts. */
export function parseTrialBalanceTable(table: SheetTable): readonly IntakeAccount[] {
  const columns = mapSheetHeaders(table.headers);
  requireAccountColumns(columns);
  const accounts: IntakeAccount[] = [];
  for (let i = 0; i < table.rows.length; i += 1) {
    const account = rowAccount(table.rows[i] ?? [], columns, i);
    if (account !== undefined) accounts.push(account);
  }
  if (accounts.length === 0) fail("INVALID_INPUT", "Trial balance has no account rows");
  return accounts;
}
