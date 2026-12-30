/**
 * Versioned IRS Form 1120 (C-Corporation) tax-line taxonomy for 2025 and 2026
 * covering Page 1 Income/Deductions and Schedule L Balance Sheet.
 */
import { scheduleMSpecs } from "./schedule-m.js";
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const FORM_1120_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income_statement.revenue", "R", "1120", "Line 1a", "Gross receipts or sales", "601", "1120-1A", "1120.01A", "C1.1A", "1120-1A", "TA-1120-1A"],
  ["income_statement.returns_allowances", "R", "1120", "Line 1b", "Returns and allowances", "602", "1120-1B", "1120.01B", "C1.1B", "1120-1B", "TA-1120-1B"],
  ["income_statement.cogs", "X", "1120", "Line 2", "Cost of goods sold", "603", "1120-2", "1120.02", "C1.2", "1120-2", "TA-1120-2"],
  ["income_statement.other_income", "R", "1120", "Line 10", "Other income", "610", "1120-10", "1120.10", "C1.10", "1120-10", "TA-1120-10"],
  ["expense.officer_compensation", "X", "1120", "Line 12", "Compensation of officers", "612", "1120-12", "1120.12", "C1.12", "1120-12", "TA-1120-12"],
  ["expense.wages", "X", "1120", "Line 13", "Salaries and wages", "613", "1120-13", "1120.13", "C1.13", "1120-13", "TA-1120-13"],
  ["expense.repairs", "X", "1120", "Line 14", "Repairs and maintenance", "614", "1120-14", "1120.14", "C1.14", "1120-14", "TA-1120-14"],
  ["expense.rent", "X", "1120", "Line 16", "Rents", "616", "1120-16", "1120.16", "C1.16", "1120-16", "TA-1120-16"],
  ["expense.taxes_licenses", "X", "1120", "Line 17", "Taxes and licenses", "617", "1120-17", "1120.17", "C1.17", "1120-17", "TA-1120-17"],
  ["expense.interest", "X", "1120", "Line 18", "Interest", "618", "1120-18", "1120.18", "C1.18", "1120-18", "TA-1120-18"],
  ["expense.depreciation", "X", "1120", "Line 20", "Depreciation", "620", "1120-20", "1120.20", "C1.20", "1120-20", "TA-1120-20"],
  ["expense.advertising", "X", "1120", "Line 22", "Advertising", "622", "1120-22", "1120.22", "C1.22", "1120-22", "TA-1120-22"],
  ["expense.legal_professional", "X", "1120", "Line 26", "Other deductions - legal and professional", "626", "1120-26L", "1120.26.LP", "C1.26L", "1120-26", "TA-1120-26L"],
  ["expense.office", "X", "1120", "Line 26", "Other deductions - office expense", "626", "1120-26O", "1120.26.OF", "C1.26O", "1120-26", "TA-1120-26O"],
  ["income_statement.expenses", "X", "1120", "Line 26", "Other deductions", "626", "1120-26", "1120.26", "C1.26", "1120-26", "TA-1120-26"],
  ["balance_sheet.cash", "A", "1120 Sch L", "Line 1", "Cash", "651", "1120-L1", "1120.L01", "CL.1", "1120-L1", "TA-1120-L1"],
  ["balance_sheet.accounts_receivable", "A", "1120 Sch L", "Line 2a", "Trade notes and accounts receivable", "652", "1120-L2A", "1120.L02A", "CL.2A", "1120-L2A", "TA-1120-L2A"],
  ["balance_sheet.assets", "A", "1120 Sch L", "Line 14", "Other assets", "664", "1120-L14", "1120.L14", "CL.14", "1120-L14", "TA-1120-L14"],
  ["balance_sheet.accounts_payable", "L", "1120 Sch L", "Line 16", "Accounts payable", "666", "1120-L16", "1120.L16", "CL.16", "1120-L16", "TA-1120-L16"],
  ["balance_sheet.liabilities", "L", "1120 Sch L", "Line 18", "Other current liabilities", "668", "1120-L18", "1120.L18", "CL.18", "1120-L18", "TA-1120-L18"],
  ["balance_sheet.equity", "E", "1120 Sch L", "Line 25", "Retained earnings - unappropriated", "675", "1120-L25", "1120.L25", "CL.25", "1120-L25", "TA-1120-L25"],
  ...scheduleMSpecs("1120"),
]);

/** Returns the Form 1120 (C-Corporation) taxonomy table for 2025 or 2026. */
export function getForm1120Taxonomy(): readonly TaxLineMapping[] {
  return FORM_1120_TABLE;
}
