/**
 * Versioned IRS Form 1040 Schedule C (Sole Proprietorship / Disregarded LLC)
 * tax-line taxonomy for 2025 and 2026 with TXF v042 references and US CPA suite codes.
 * Balance-sheet rows are Memo-* lines with txfRef 0: Schedule C is an income statement,
 * so those amounts are tracked as memoOnly and omitted from TXF emission.
 */
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const SCH_C_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income_statement.revenue", "R", "1040 Sch C", "Line 1", "Gross receipts or sales", "293", "C-1", "SCHC.01", "16.01", "C-L1", "TA-C-1"],
  ["income_statement.returns_allowances", "R", "1040 Sch C", "Line 2", "Returns and allowances", "296", "C-2", "SCHC.02", "16.02", "C-L2", "TA-C-2"],
  ["income_statement.other_income", "R", "1040 Sch C", "Line 6", "Other business income", "303", "C-6", "SCHC.06", "16.06", "C-L6", "TA-C-6"],
  ["income_statement.cogs", "X", "1040 Sch C", "Line 4", "Cost of goods sold", "297", "C-4", "SCHC.04", "16.04", "C-L4", "TA-C-4"],
  ["expense.advertising", "X", "1040 Sch C", "Line 8", "Advertising", "304", "C-8", "SCHC.08", "16.08", "C-L8", "TA-C-8"],
  ["expense.car_truck", "X", "1040 Sch C", "Line 9", "Car and truck expenses", "305", "C-9", "SCHC.09", "16.09", "C-L9", "TA-C-9"],
  ["expense.commissions", "X", "1040 Sch C", "Line 10", "Commissions and fees", "306", "C-10", "SCHC.10", "16.10", "C-L10", "TA-C-10"],
  ["expense.contract_labor", "X", "1040 Sch C", "Line 11", "Contract labor", "307", "C-11", "SCHC.11", "16.11", "C-L11", "TA-C-11"],
  ["expense.depreciation", "X", "1040 Sch C", "Line 13", "Depreciation and section 179", "309", "C-13", "SCHC.13", "16.13", "C-L13", "TA-C-13"],
  ["expense.insurance", "X", "1040 Sch C", "Line 15", "Insurance (other than health)", "311", "C-15", "SCHC.15", "16.15", "C-L15", "TA-C-15"],
  ["expense.interest", "X", "1040 Sch C", "Line 16b", "Interest (other)", "313", "C-16B", "SCHC.16B", "16.16B", "C-L16B", "TA-C-16B"],
  ["expense.legal_professional", "X", "1040 Sch C", "Line 17", "Legal and professional services", "314", "C-17", "SCHC.17", "16.17", "C-L17", "TA-C-17"],
  ["expense.office", "X", "1040 Sch C", "Line 18", "Office expense", "315", "C-18", "SCHC.18", "16.18", "C-L18", "TA-C-18"],
  ["expense.rent", "X", "1040 Sch C", "Line 20b", "Rent or lease (other business property)", "318", "C-20B", "SCHC.20B", "16.20B", "C-L20B", "TA-C-20B"],
  ["expense.repairs", "X", "1040 Sch C", "Line 21", "Repairs and maintenance", "319", "C-21", "SCHC.21", "16.21", "C-L21", "TA-C-21"],
  ["expense.supplies", "X", "1040 Sch C", "Line 22", "Supplies", "320", "C-22", "SCHC.22", "16.22", "C-L22", "TA-C-22"],
  ["expense.taxes_licenses", "X", "1040 Sch C", "Line 23", "Taxes and licenses", "321", "C-23", "SCHC.23", "16.23", "C-L23", "TA-C-23"],
  ["expense.travel", "X", "1040 Sch C", "Line 24a", "Travel", "322", "C-24A", "SCHC.24A", "16.24A", "C-L24A", "TA-C-24A"],
  ["expense.meals", "X", "1040 Sch C", "Line 24b", "Deductible meals", "323", "C-24B", "SCHC.24B", "16.24B", "C-L24B", "TA-C-24B"],
  ["expense.utilities", "X", "1040 Sch C", "Line 25", "Utilities", "324", "C-25", "SCHC.25", "16.25", "C-L25", "TA-C-25"],
  ["expense.wages", "X", "1040 Sch C", "Line 26", "Wages", "325", "C-26", "SCHC.26", "16.26", "C-L26", "TA-C-26"],
  ["income_statement.expenses", "X", "1040 Sch C", "Line 27a", "Other expenses", "326", "C-27A", "SCHC.27A", "16.27A", "C-L27A", "TA-C-27A"],
  ["balance_sheet.assets", "A", "1040 Sch C", "Memo-Asset", "Business assets (memo)", "0", "BS-A", "BS.ASSET", "BS.A", "BS-A", "TA-BS-A"],
  ["balance_sheet.liabilities", "L", "1040 Sch C", "Memo-Liab", "Business liabilities (memo)", "0", "BS-L", "BS.LIAB", "BS.L", "BS-L", "TA-BS-L"],
  ["balance_sheet.equity", "E", "1040 Sch C", "Memo-Eq", "Owner equity (memo)", "0", "BS-E", "BS.EQ", "BS.E", "BS-E", "TA-BS-E"],
]);

/** Returns the Form 1040 Schedule C taxonomy table for 2025 or 2026. */
export function getScheduleCTaxonomy(): readonly TaxLineMapping[] {
  return SCH_C_TABLE;
}
