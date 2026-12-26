/**
 * IRS Form 1041 (Estates and Trusts) tax-line taxonomy for 2025 and 2026.
 * TXF v042 assigns no Form 1041 reference numbers; every txfRef is 0.
 */
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const FORM_1041_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income.interest", "R", "1041", "Line 1", "Interest income", "0", "1041-1", "1041.01", "F1.1", "1041-1", "TA-1041-1", "PC-1041-1"],
  ["income.dividends", "R", "1041", "Line 2a", "Total ordinary dividends", "0", "1041-2A", "1041.02A", "F1.2A", "1041-2A", "TA-1041-2A", "PC-1041-2A"],
  ["income.business", "R", "1041", "Line 3", "Business income or (loss)", "0", "1041-3", "1041.03", "F1.3", "1041-3", "TA-1041-3", "PC-1041-3"],
  ["income.capital_gain", "R", "1041", "Line 4", "Capital gain or (loss)", "0", "1041-4", "1041.04", "F1.4", "1041-4", "TA-1041-4", "PC-1041-4"],
  ["income.rents_royalties_passthrough", "R", "1041", "Line 5", "Rents, royalties, partnerships, other estates and trusts", "0", "1041-5", "1041.05", "F1.5", "1041-5", "TA-1041-5", "PC-1041-5"],
  ["income.farm", "R", "1041", "Line 6", "Farm income or (loss)", "0", "1041-6", "1041.06", "F1.6", "1041-6", "TA-1041-6", "PC-1041-6"],
  ["income.ordinary_gain", "R", "1041", "Line 7", "Ordinary gain or (loss)", "0", "1041-7", "1041.07", "F1.7", "1041-7", "TA-1041-7", "PC-1041-7"],
  ["income.other", "R", "1041", "Line 8", "Other income", "0", "1041-8", "1041.08", "F1.8", "1041-8", "TA-1041-8", "PC-1041-8"],
  ["income_statement.revenue", "R", "1041", "Line 8", "Other income (mapped from revenue)", "0", "1041-8", "1041.08", "F1.8", "1041-8", "TA-1041-8", "PC-1041-8"],
  ["income_statement.other_income", "R", "1041", "Line 8", "Other income", "0", "1041-8", "1041.08", "F1.8", "1041-8", "TA-1041-8", "PC-1041-8"],
  ["expense.interest", "X", "1041", "Line 10", "Interest", "0", "1041-10", "1041.10", "F1.10", "1041-10", "TA-1041-10", "PC-1041-10"],
  ["expense.taxes_licenses", "X", "1041", "Line 11", "Taxes", "0", "1041-11", "1041.11", "F1.11", "1041-11", "TA-1041-11", "PC-1041-11"],
  ["expense.fiduciary_fees", "X", "1041", "Line 12", "Fiduciary fees", "0", "1041-12", "1041.12", "F1.12", "1041-12", "TA-1041-12", "PC-1041-12"],
  ["expense.charitable", "X", "1041", "Line 13", "Charitable deduction", "0", "1041-13", "1041.13", "F1.13", "1041-13", "TA-1041-13", "PC-1041-13"],
  ["expense.legal_professional", "X", "1041", "Line 14", "Attorney, accountant, and return preparer fees", "0", "1041-14", "1041.14", "F1.14", "1041-14", "TA-1041-14", "PC-1041-14"],
  ["expense.other", "X", "1041", "Line 15a", "Other deductions not subject to the 2% floor", "0", "1041-15A", "1041.15A", "F1.15A", "1041-15A", "TA-1041-15A", "PC-1041-15A"],
  ["income_statement.expenses", "X", "1041", "Line 15a", "Other deductions not subject to the 2% floor", "0", "1041-15A", "1041.15A", "F1.15A", "1041-15A", "TA-1041-15A", "PC-1041-15A"],
  ["expense.nol", "X", "1041", "Line 15b", "Net operating loss deduction", "0", "1041-15B", "1041.15B", "F1.15B", "1041-15B", "TA-1041-15B", "PC-1041-15B"],
  ["deduction.distribution", "X", "1041", "Line 18", "Income distribution deduction", "0", "1041-18", "1041.18", "F1.18", "1041-18", "TA-1041-18", "PC-1041-18"],
  ["deduction.exemption", "X", "1041", "Line 20", "Exemption", "0", "1041-20", "1041.20", "F1.20", "1041-20", "TA-1041-20", "PC-1041-20"],
  ["income.dni", "R", "1041", "Schedule B Line 8", "Distributable net income", "0", "1041-B8", "1041.B08", "F1.B8", "1041-B8", "TA-1041-B8", "PC-1041-B8"],
  ["balance_sheet.assets", "A", "1041", "Memo-Asset", "Fiduciary assets (memo)", "0", "BS-A", "BS.ASSET", "BS.A", "BS-A", "TA-BS-A", "PC-BS-A"],
  ["balance_sheet.liabilities", "L", "1041", "Memo-Liab", "Fiduciary liabilities (memo)", "0", "BS-L", "BS.LIAB", "BS.L", "BS-L", "TA-BS-L", "PC-BS-L"],
  ["balance_sheet.equity", "E", "1041", "Memo-Eq", "Fiduciary corpus / equity (memo)", "0", "BS-E", "BS.EQ", "BS.E", "BS-E", "TA-BS-E", "PC-BS-E"],
]);

/** Returns the Form 1041 taxonomy table for 2025 or 2026. */
export function getForm1041Taxonomy(): readonly TaxLineMapping[] {
  return FORM_1041_TABLE;
}
