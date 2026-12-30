/**
 * Versioned IRS Form 1065 (Partnership) tax-line taxonomy for 2025 and 2026
 * covering Page 1 Income/Deductions, Guaranteed Payments, and Schedule L Balance Sheet.
 */
import { scheduleMSpecs } from "./schedule-m.js";
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const FORM_1065_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income_statement.revenue", "R", "1065", "Line 1a", "Gross receipts or sales", "501", "1065-1A", "1065.01A", "P1.1A", "1065-1A", "TA-1065-1A"],
  ["income_statement.returns_allowances", "R", "1065", "Line 1b", "Returns and allowances", "502", "1065-1B", "1065.01B", "P1.1B", "1065-1B", "TA-1065-1B"],
  ["income_statement.cogs", "X", "1065", "Line 2", "Cost of goods sold", "503", "1065-2", "1065.02", "P1.2", "1065-2", "TA-1065-2"],
  ["income_statement.other_income", "R", "1065", "Line 7", "Other income", "507", "1065-7", "1065.07", "P1.7", "1065-7", "TA-1065-7"],
  ["expense.wages", "X", "1065", "Line 9", "Salaries and wages (other than to partners)", "509", "1065-9", "1065.09", "P1.9", "1065-9", "TA-1065-9"],
  ["expense.guaranteed_payments", "X", "1065", "Line 10", "Guaranteed payments to partners", "510", "1065-10", "1065.10", "P1.10", "1065-10", "TA-1065-10"],
  ["expense.repairs", "X", "1065", "Line 11", "Repairs and maintenance", "511", "1065-11", "1065.11", "P1.11", "1065-11", "TA-1065-11"],
  ["expense.rent", "X", "1065", "Line 13", "Rent", "513", "1065-13", "1065.13", "P1.13", "1065-13", "TA-1065-13"],
  ["expense.taxes_licenses", "X", "1065", "Line 14", "Taxes and licenses", "514", "1065-14", "1065.14", "P1.14", "1065-14", "TA-1065-14"],
  ["expense.interest", "X", "1065", "Line 15", "Interest", "515", "1065-15", "1065.15", "P1.15", "1065-15", "TA-1065-15"],
  ["expense.depreciation", "X", "1065", "Line 16a", "Depreciation", "516", "1065-16A", "1065.16A", "P1.16A", "1065-16A", "TA-1065-16A"],
  ["expense.advertising", "X", "1065", "Line 21", "Other deductions - advertising", "521", "1065-21A", "1065.21.AD", "P1.21A", "1065-21", "TA-1065-21A"],
  ["expense.legal_professional", "X", "1065", "Line 21", "Other deductions - legal and professional", "521", "1065-21L", "1065.21.LP", "P1.21L", "1065-21", "TA-1065-21L"],
  ["income_statement.expenses", "X", "1065", "Line 21", "Other deductions", "521", "1065-21", "1065.21", "P1.21", "1065-21", "TA-1065-21"],
  ["balance_sheet.cash", "A", "1065 Sch L", "Line 1", "Cash", "551", "1065-L1", "1065.L01", "PL.1", "1065-L1", "TA-1065-L1"],
  ["balance_sheet.assets", "A", "1065 Sch L", "Line 13", "Other assets", "563", "1065-L13", "1065.L13", "PL.13", "1065-L13", "TA-1065-L13"],
  ["balance_sheet.liabilities", "L", "1065 Sch L", "Line 17", "Other current liabilities", "567", "1065-L17", "1065.L17", "PL.17", "1065-L17", "TA-1065-L17"],
  ["balance_sheet.equity", "E", "1065 Sch L", "Line 21", "Partners capital accounts", "571", "1065-L21", "1065.L21", "PL.21", "1065-L21", "TA-1065-L21"],
  ...scheduleMSpecs("1065"),
]);

/** Returns the Form 1065 taxonomy table for 2025 or 2026. */
export function getForm1065Taxonomy(): readonly TaxLineMapping[] {
  return FORM_1065_TABLE;
}
