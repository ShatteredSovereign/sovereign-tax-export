/**
 * Suggests a tax category for each imported account from names and taxonomy text.
 */
import { getTaxonomy } from "../taxonomy/index.js";
import type { EntityType, TaxYear } from "../types.js";
import type { IntakeAccount } from "./accounts.js";

const KEYWORDS: ReadonlyArray<readonly [string, string]> = [
  ["cash", "balance_sheet.cash"],
  ["receivable", "balance_sheet.assets"],
  ["inventory", "balance_sheet.assets"],
  ["payable", "balance_sheet.liabilities"],
  ["capital", "balance_sheet.equity"],
  ["equity", "balance_sheet.equity"],
  ["drawing", "balance_sheet.equity"],
  ["sales", "income_statement.revenue"],
  ["revenue", "income_statement.revenue"],
  ["receipt", "income_statement.revenue"],
  ["cogs", "income_statement.cogs"],
  ["cost of goods", "income_statement.cogs"],
  ["advertis", "expense.advertising"],
  ["wage", "expense.wages"],
  ["salary", "expense.wages"],
  ["rent", "expense.rent"],
  ["repair", "expense.repairs"],
  ["utilit", "expense.utilities"],
  ["insur", "expense.insurance"],
  ["deprec", "expense.depreciation"],
  ["legal", "expense.legal_professional"],
  ["professional", "expense.legal_professional"],
  ["interest", "expense.interest"],
  ["tax", "expense.taxes_licenses"],
  ["office", "expense.office"],
  ["supplies", "expense.supplies"],
  ["travel", "expense.travel"],
  ["meal", "expense.meals"],
  ["guaranteed", "expense.guaranteed_payments"],
];

function categorySet(taxYear: TaxYear, entityType: EntityType): ReadonlySet<string> {
  return new Set(getTaxonomy(taxYear, entityType).map((row) => row.category));
}

function fallbackCategory(account: IntakeAccount, known: ReadonlySet<string>): string {
  if (account.accountClass === "A") return known.has("balance_sheet.cash") ? "balance_sheet.cash" : "balance_sheet.assets";
  if (account.accountClass === "L") return "balance_sheet.liabilities";
  if (account.accountClass === "E") return "balance_sheet.equity";
  if (account.accountClass === "R") return "income_statement.revenue";
  return known.has("income_statement.expenses") ? "income_statement.expenses" : "expense.advertising";
}

function keywordCategory(name: string, known: ReadonlySet<string>): string | undefined {
  const lower = name.toLowerCase();
  for (const [needle, category] of KEYWORDS) {
    if (lower.includes(needle) && known.has(category)) return category;
  }
  return undefined;
}

/** Fills blank categories with a taxonomy suggestion the CPA can still change. */
export function suggestAccountCategories(
  accounts: readonly IntakeAccount[],
  taxYear: TaxYear,
  entityType: EntityType,
): readonly IntakeAccount[] {
  const known = categorySet(taxYear, entityType);
  return accounts.map((account) => {
    if (account.category.length > 0 && known.has(account.category)) return account;
    const suggested = keywordCategory(account.accountName, known) ?? fallbackCategory(account, known);
    return { ...account, category: known.has(suggested) ? suggested : "" };
  });
}
