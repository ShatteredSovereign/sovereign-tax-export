/**
 * Rolls a transaction/journal spreadsheet up into trial-balance intake accounts.
 */
import { fail } from "../errors.js";
import type { SheetTable } from "./csv-table.js";
import { amountsFromColumns, inferAccountClass, type IntakeAccount } from "./accounts.js";
import { cellAt, mapSheetHeaders } from "./headers.js";

interface MutableAccount {
  accountNumber: string;
  accountName: string;
  accountClass: IntakeAccount["accountClass"];
  debit: bigint;
  credit: bigint;
  category: string;
}

function accountKey(number: string, name: string): string {
  return number.length > 0 ? number : name.toLowerCase();
}

function addTransaction(map: Map<string, MutableAccount>, row: readonly string[], columns: ReadonlyMap<string, number>, index: number): void {
  const accountNumber = cellAt(row, columns, "accountNumber");
  const accountName = cellAt(row, columns, "accountName") || accountNumber;
  if (accountNumber.length === 0 && accountName.length === 0) return;
  const accountClass = inferAccountClass(cellAt(row, columns, "accountClass"), accountNumber);
  const amounts = amountsFromColumns({
    debitRaw: cellAt(row, columns, "debit"),
    creditRaw: cellAt(row, columns, "credit"),
    balanceRaw: cellAt(row, columns, "balance"),
    accountClass,
    rowLabel: "Row " + String(index + 2),
  });
  const key = accountKey(accountNumber, accountName);
  const existing = map.get(key);
  if (existing === undefined) {
    map.set(key, {
      accountNumber: accountNumber || String(map.size + 1),
      accountName,
      accountClass,
      debit: BigInt(amounts.debitCents),
      credit: BigInt(amounts.creditCents),
      category: cellAt(row, columns, "category"),
    });
    return;
  }
  existing.debit += BigInt(amounts.debitCents);
  existing.credit += BigInt(amounts.creditCents);
}

/** Parses transactions and returns rolled-up intake accounts. */
export function parseTransactionTable(table: SheetTable): readonly IntakeAccount[] {
  const columns = mapSheetHeaders(table.headers);
  if (!columns.has("accountNumber") && !columns.has("accountName")) {
    fail("INVALID_INPUT", "Transactions need an account number or account name column");
  }
  const map = new Map<string, MutableAccount>();
  for (let i = 0; i < table.rows.length; i += 1) {
    addTransaction(map, table.rows[i] ?? [], columns, i);
  }
  if (map.size === 0) fail("INVALID_INPUT", "Transaction spreadsheet has no account rows");
  return [...map.values()].map((item) => ({
    accountNumber: item.accountNumber,
    accountName: item.accountName,
    accountClass: item.accountClass,
    debitCents: item.debit.toString(),
    creditCents: item.credit.toString(),
    category: item.category,
  }));
}
