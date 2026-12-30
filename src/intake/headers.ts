/**
 * Maps common CPA spreadsheet headers onto trial-balance and transaction fields.
 */

const ALIASES: ReadonlyMap<string, string> = new Map([
  ["account number", "accountNumber"],
  ["account no", "accountNumber"],
  ["account #", "accountNumber"],
  ["acct", "accountNumber"],
  ["acct no", "accountNumber"],
  ["account", "accountNumber"],
  ["account name", "accountName"],
  ["account description", "accountName"],
  ["description", "accountName"],
  ["name", "accountName"],
  ["debit", "debit"],
  ["debits", "debit"],
  ["credit", "credit"],
  ["credits", "credit"],
  ["balance", "balance"],
  ["amount", "balance"],
  ["net", "balance"],
  ["net balance", "balance"],
  ["ending balance", "balance"],
  ["type", "accountClass"],
  ["class", "accountClass"],
  ["account type", "accountClass"],
  ["account class", "accountClass"],
  ["tax category", "category"],
  ["category", "category"],
  ["tax line", "category"],
  ["date", "date"],
  ["memo", "memo"],
  ["transaction", "memo"],
]);

function canonHeader(raw: string): string {
  return raw.trim().toLowerCase().replace(/[_/]+/g, " ").replace(/\s+/g, " ");
}

/** Returns a map of logical field name to column index. */
export function mapSheetHeaders(headers: readonly string[]): ReadonlyMap<string, number> {
  const mapped = new Map<string, number>();
  for (let i = 0; i < headers.length; i += 1) {
    const key = ALIASES.get(canonHeader(headers[i] ?? ""));
    if (key !== undefined && !mapped.has(key)) mapped.set(key, i);
  }
  return mapped;
}

/** Reads one cell by logical field name. */
export function cellAt(row: readonly string[], columns: ReadonlyMap<string, number>, field: string): string {
  const idx = columns.get(field);
  if (idx === undefined) return "";
  return (row[idx] ?? "").trim();
}

/** True when the sheet looks like a journal/transaction listing rather than a trial balance. */
export function looksLikeTransactions(columns: ReadonlyMap<string, number>): boolean {
  return columns.has("date") && (columns.has("debit") || columns.has("credit") || columns.has("balance"));
}
