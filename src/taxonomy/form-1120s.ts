/**
 * Versioned IRS Form 1120-S (S-Corporation) tax-line taxonomy for 2025 and 2026
 * covering Page 1 Income/Deductions and Schedule L Balance Sheet.
 */
import { scheduleMSpecs } from "./schedule-m.js";
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const FORM_1120S_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income_statement.revenue", "R", "1120-S", "Line 1a", "Gross receipts or sales", "420", "1120S-1A", "1120S.01A", "S1.1A", "1120S-1A", "TA-1120S-1A"],
  ["income_statement.returns_allowances", "R", "1120-S", "Line 1b", "Returns and allowances", "421", "1120S-1B", "1120S.01B", "S1.1B", "1120S-1B", "TA-1120S-1B"],
  ["income_statement.cogs", "X", "1120-S", "Line 2", "Cost of goods sold", "422", "1120S-2", "1120S.02", "S1.2", "1120S-2", "TA-1120S-2"],
  ["income_statement.other_income", "R", "1120-S", "Line 5", "Other income", "425", "1120S-5", "1120S.05", "S1.5", "1120S-5", "TA-1120S-5"],
  ["expense.officer_compensation", "X", "1120-S", "Line 7", "Compensation of officers", "427", "1120S-7", "1120S.07", "S1.7", "1120S-7", "TA-1120S-7"],
  ["expense.wages", "X", "1120-S", "Line 8", "Salaries and wages", "428", "1120S-8", "1120S.08", "S1.8", "1120S-8", "TA-1120S-8"],
  ["expense.repairs", "X", "1120-S", "Line 9", "Repairs and maintenance", "429", "1120S-9", "1120S.09", "S1.9", "1120S-9", "TA-1120S-9"],
  ["expense.rent", "X", "1120-S", "Line 11", "Rents", "431", "1120S-11", "1120S.11", "S1.11", "1120S-11", "TA-1120S-11"],
  ["expense.taxes_licenses", "X", "1120-S", "Line 12", "Taxes and licenses", "432", "1120S-12", "1120S.12", "S1.12", "1120S-12", "TA-1120S-12"],
  ["expense.interest", "X", "1120-S", "Line 13", "Interest", "433", "1120S-13", "1120S.13", "S1.13", "1120S-13", "TA-1120S-13"],
  ["expense.depreciation", "X", "1120-S", "Line 14", "Depreciation", "434", "1120S-14", "1120S.14", "S1.14", "1120S-14", "TA-1120S-14"],
  ["expense.advertising", "X", "1120-S", "Line 16", "Advertising", "436", "1120S-16", "1120S.16", "S1.16", "1120S-16", "TA-1120S-16"],
  ["expense.legal_professional", "X", "1120-S", "Line 20", "Other deductions - legal and professional", "440", "1120S-20L", "1120S.20.LP", "S1.20L", "1120S-20", "TA-1120S-20L"],
  ["expense.office", "X", "1120-S", "Line 20", "Other deductions - office expense", "440", "1120S-20O", "1120S.20.OF", "S1.20O", "1120S-20", "TA-1120S-20O"],
  ["income_statement.expenses", "X", "1120-S", "Line 20", "Other deductions", "440", "1120S-20", "1120S.20", "S1.20", "1120S-20", "TA-1120S-20"],
  ["balance_sheet.cash", "A", "1120-S Sch L", "Line 1", "Cash", "451", "1120S-L1", "1120S.L01", "SL.1", "1120S-L1", "TA-1120S-L1"],
  ["balance_sheet.accounts_receivable", "A", "1120-S Sch L", "Line 2a", "Trade notes and accounts receivable", "452", "1120S-L2A", "1120S.L02A", "SL.2A", "1120S-L2A", "TA-1120S-L2A"],
  ["balance_sheet.assets", "A", "1120-S Sch L", "Line 14", "Other assets", "464", "1120S-L14", "1120S.L14", "SL.14", "1120S-L14", "TA-1120S-L14"],
  ["balance_sheet.accounts_payable", "L", "1120-S Sch L", "Line 16", "Accounts payable", "466", "1120S-L16", "1120S.L16", "SL.16", "1120S-L16", "TA-1120S-L16"],
  ["balance_sheet.liabilities", "L", "1120-S Sch L", "Line 18", "Other current liabilities", "468", "1120S-L18", "1120S.L18", "SL.18", "1120S-L18", "TA-1120S-L18"],
  ["balance_sheet.equity", "E", "1120-S Sch L", "Line 24", "Retained earnings / shareholders equity", "474", "1120S-L24", "1120S.L24", "SL.24", "1120S-L24", "TA-1120S-L24"],
  ...scheduleMSpecs("1120-S"),
]);

/** Returns the Form 1120-S taxonomy table for 2025 or 2026. */
export function getForm1120STaxonomy(): readonly TaxLineMapping[] {
  return FORM_1120S_TABLE;
}
