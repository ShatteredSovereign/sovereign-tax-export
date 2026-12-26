/**
 * IRS Form 1040 Schedule E (Supplemental Income and Loss) tax-line taxonomy
 * for 2025 and 2026 with official TXF v042 reference numbers.
 * TXF v042 has no Schedule E depreciation reference; that line uses txfRef 0.
 */
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const SCH_E_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income.rents", "R", "1040 Sch E", "Line 3", "Rents received", "326", "E-3", "SCHE.03", "17.03", "E-L3", "TA-E-3", "PC-E-3"],
  ["income_statement.revenue", "R", "1040 Sch E", "Line 3", "Rents received (mapped from revenue)", "326", "E-3", "SCHE.03", "17.03", "E-L3", "TA-E-3", "PC-E-3"],
  ["income.royalties", "R", "1040 Sch E", "Line 4", "Royalties received", "327", "E-4", "SCHE.04", "17.04", "E-L4", "TA-E-4", "PC-E-4"],
  ["expense.advertising", "X", "1040 Sch E", "Line 5", "Advertising", "328", "E-5", "SCHE.05", "17.05", "E-L5", "TA-E-5", "PC-E-5"],
  ["expense.car_truck", "X", "1040 Sch E", "Line 6", "Auto and travel", "329", "E-6", "SCHE.06", "17.06", "E-L6", "TA-E-6", "PC-E-6"],
  ["expense.auto_travel", "X", "1040 Sch E", "Line 6", "Auto and travel", "329", "E-6", "SCHE.06", "17.06", "E-L6", "TA-E-6", "PC-E-6"],
  ["expense.cleaning", "X", "1040 Sch E", "Line 7", "Cleaning and maintenance", "330", "E-7", "SCHE.07", "17.07", "E-L7", "TA-E-7", "PC-E-7"],
  ["expense.commissions", "X", "1040 Sch E", "Line 8", "Commissions", "331", "E-8", "SCHE.08", "17.08", "E-L8", "TA-E-8", "PC-E-8"],
  ["expense.insurance", "X", "1040 Sch E", "Line 9", "Insurance", "332", "E-9", "SCHE.09", "17.09", "E-L9", "TA-E-9", "PC-E-9"],
  ["expense.legal_professional", "X", "1040 Sch E", "Line 10", "Legal and other professional fees", "333", "E-10", "SCHE.10", "17.10", "E-L10", "TA-E-10", "PC-E-10"],
  ["expense.management", "X", "1040 Sch E", "Line 11", "Management fees", "502", "E-11", "SCHE.11", "17.11", "E-L11", "TA-E-11", "PC-E-11"],
  ["expense.mortgage_interest", "X", "1040 Sch E", "Line 12", "Mortgage interest paid to banks, etc.", "334", "E-12", "SCHE.12", "17.12", "E-L12", "TA-E-12", "PC-E-12"],
  ["expense.interest", "X", "1040 Sch E", "Line 13", "Other interest", "335", "E-13", "SCHE.13", "17.13", "E-L13", "TA-E-13", "PC-E-13"],
  ["expense.repairs", "X", "1040 Sch E", "Line 14", "Repairs", "336", "E-14", "SCHE.14", "17.14", "E-L14", "TA-E-14", "PC-E-14"],
  ["expense.supplies", "X", "1040 Sch E", "Line 15", "Supplies", "337", "E-15", "SCHE.15", "17.15", "E-L15", "TA-E-15", "PC-E-15"],
  ["expense.taxes_licenses", "X", "1040 Sch E", "Line 16", "Taxes", "338", "E-16", "SCHE.16", "17.16", "E-L16", "TA-E-16", "PC-E-16"],
  ["expense.utilities", "X", "1040 Sch E", "Line 17", "Utilities", "339", "E-17", "SCHE.17", "17.17", "E-L17", "TA-E-17", "PC-E-17"],
  ["expense.depreciation", "X", "1040 Sch E", "Line 18", "Depreciation expense or depletion", "0", "E-18", "SCHE.18", "17.18", "E-L18", "TA-E-18", "PC-E-18"],
  ["expense.wages", "X", "1040 Sch E", "Line 19", "Other expenses - wages paid", "340", "E-19W", "SCHE.19.WG", "17.19W", "E-L19", "TA-E-19W", "PC-E-19W"],
  ["income_statement.expenses", "X", "1040 Sch E", "Line 19", "Other expenses", "341", "E-19", "SCHE.19", "17.19", "E-L19", "TA-E-19", "PC-E-19"],
  ["income.k1_passthrough", "R", "1040 Sch E", "Line 28", "Total partnership and S corporation income or (loss)", "448", "E-28", "SCHE.28", "17.28", "E-L28", "TA-E-28", "PC-E-28"],
  ["balance_sheet.assets", "A", "1040 Sch E", "Memo-Asset", "Rental/royalty assets (memo)", "0", "BS-A", "BS.ASSET", "BS.A", "BS-A", "TA-BS-A", "PC-BS-A"],
  ["balance_sheet.liabilities", "L", "1040 Sch E", "Memo-Liab", "Rental/royalty liabilities (memo)", "0", "BS-L", "BS.LIAB", "BS.L", "BS-L", "TA-BS-L", "PC-BS-L"],
  ["balance_sheet.equity", "E", "1040 Sch E", "Memo-Eq", "Rental/royalty equity (memo)", "0", "BS-E", "BS.EQ", "BS.E", "BS-E", "TA-BS-E", "PC-BS-E"],
]);

/** Returns the Form 1040 Schedule E taxonomy table for 2025 or 2026. */
export function getScheduleETaxonomy(): readonly TaxLineMapping[] {
  return SCH_E_TABLE;
}
