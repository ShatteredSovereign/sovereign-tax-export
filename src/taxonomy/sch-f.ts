/**
 * IRS Form 1040 Schedule F (Profit or Loss From Farming) tax-line taxonomy
 * for 2025 and 2026 with official TXF v042 reference numbers.
 * TXF v042 has no Schedule F depreciation reference; that line uses txfRef 0.
 */
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const SCH_F_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income.resale", "R", "1040 Sch F", "Line 1a", "Sales of livestock and other items bought for resale", "369", "F-1A", "SCHF.01A", "18.01A", "F-L1A", "TA-F-1A", "PC-F-1A"],
  ["income_statement.cogs", "X", "1040 Sch F", "Line 1b", "Cost or other basis of livestock and other items bought for resale", "378", "F-1B", "SCHF.01B", "18.01B", "F-L1B", "TA-F-1B", "PC-F-1B"],
  ["income.raised", "R", "1040 Sch F", "Line 2", "Sales of livestock, produce, grains, and other products raised", "368", "F-2", "SCHF.02", "18.02", "F-L2", "TA-F-2", "PC-F-2"],
  ["income_statement.revenue", "R", "1040 Sch F", "Line 2", "Sales of raised products (mapped from revenue)", "368", "F-2", "SCHF.02", "18.02", "F-L2", "TA-F-2", "PC-F-2"],
  ["income.coop", "R", "1040 Sch F", "Line 3a", "Cooperative distributions", "371", "F-3A", "SCHF.03A", "18.03A", "F-L3A", "TA-F-3A", "PC-F-3A"],
  ["income.ag_program", "R", "1040 Sch F", "Line 4a", "Agricultural program payments", "372", "F-4A", "SCHF.04A", "18.04A", "F-L4A", "TA-F-4A", "PC-F-4A"],
  ["income.ccc_loan", "R", "1040 Sch F", "Line 5a", "Commodity Credit Corporation loans reported under election", "373", "F-5A", "SCHF.05A", "18.05A", "F-L5A", "TA-F-5A", "PC-F-5A"],
  ["income.crop_insurance", "R", "1040 Sch F", "Line 6", "Crop insurance proceeds and federal crop disaster payments", "375", "F-6", "SCHF.06", "18.06", "F-L6", "TA-F-6", "PC-F-6"],
  ["income.custom_hire", "R", "1040 Sch F", "Line 7", "Custom hire (machine work) income", "370", "F-7", "SCHF.07", "18.07", "F-L7", "TA-F-7", "PC-F-7"],
  ["income_statement.other_income", "R", "1040 Sch F", "Line 8", "Other farm income", "377", "F-8", "SCHF.08", "18.08", "F-L8", "TA-F-8", "PC-F-8"],
  ["expense.car_truck", "X", "1040 Sch F", "Line 10", "Car and truck expenses", "543", "F-10", "SCHF.10", "18.10", "F-L10", "TA-F-10", "PC-F-10"],
  ["expense.chemicals", "X", "1040 Sch F", "Line 11", "Chemicals", "366", "F-11", "SCHF.11", "18.11", "F-L11", "TA-F-11", "PC-F-11"],
  ["expense.conservation", "X", "1040 Sch F", "Line 12", "Conservation expenses", "362", "F-12", "SCHF.12", "18.12", "F-L12", "TA-F-12", "PC-F-12"],
  ["expense.custom_hire", "X", "1040 Sch F", "Line 13", "Custom hire (machine work)", "367", "F-13", "SCHF.13", "18.13", "F-L13", "TA-F-13", "PC-F-13"],
  ["expense.depreciation", "X", "1040 Sch F", "Line 14", "Depreciation and section 179 expense", "0", "F-14", "SCHF.14", "18.14", "F-L14", "TA-F-14", "PC-F-14"],
  ["expense.employee_benefits", "X", "1040 Sch F", "Line 15", "Employee benefit programs", "364", "F-15", "SCHF.15", "18.15", "F-L15", "TA-F-15", "PC-F-15"],
  ["expense.feed", "X", "1040 Sch F", "Line 16", "Feed", "350", "F-16", "SCHF.16", "18.16", "F-L16", "TA-F-16", "PC-F-16"],
  ["expense.fertilizer", "X", "1040 Sch F", "Line 17", "Fertilizers and lime", "352", "F-17", "SCHF.17", "18.17", "F-L17", "TA-F-17", "PC-F-17"],
  ["expense.freight", "X", "1040 Sch F", "Line 18", "Freight and trucking", "361", "F-18", "SCHF.18", "18.18", "F-L18", "TA-F-18", "PC-F-18"],
  ["expense.fuel", "X", "1040 Sch F", "Line 19", "Gasoline, fuel, and oil", "356", "F-19", "SCHF.19", "18.19", "F-L19", "TA-F-19", "PC-F-19"],
  ["expense.insurance", "X", "1040 Sch F", "Line 20", "Insurance (other than health)", "359", "F-20", "SCHF.20", "18.20", "F-L20", "TA-F-20", "PC-F-20"],
  ["expense.mortgage_interest", "X", "1040 Sch F", "Line 21a", "Interest - mortgage (paid to banks, etc.)", "346", "F-21A", "SCHF.21A", "18.21A", "F-L21A", "TA-F-21A", "PC-F-21A"],
  ["expense.interest", "X", "1040 Sch F", "Line 21b", "Interest - other", "347", "F-21B", "SCHF.21B", "18.21B", "F-L21B", "TA-F-21B", "PC-F-21B"],
  ["expense.wages", "X", "1040 Sch F", "Line 22", "Labor hired", "344", "F-22", "SCHF.22", "18.22", "F-L22", "TA-F-22", "PC-F-22"],
  ["expense.pension", "X", "1040 Sch F", "Line 23", "Pension and profit-sharing plans", "363", "F-23", "SCHF.23", "18.23", "F-L23", "TA-F-23", "PC-F-23"],
  ["expense.rent_equipment", "X", "1040 Sch F", "Line 24a", "Rent or lease - vehicles, machinery, equipment", "349", "F-24A", "SCHF.24A", "18.24A", "F-L24A", "TA-F-24A", "PC-F-24A"],
  ["expense.rent", "X", "1040 Sch F", "Line 24b", "Rent or lease - other (land, animals, etc.)", "348", "F-24B", "SCHF.24B", "18.24B", "F-L24B", "TA-F-24B", "PC-F-24B"],
  ["expense.repairs", "X", "1040 Sch F", "Line 25", "Repairs and maintenance", "345", "F-25", "SCHF.25", "18.25", "F-L25", "TA-F-25", "PC-F-25"],
  ["expense.seeds", "X", "1040 Sch F", "Line 26", "Seeds and plants", "351", "F-26", "SCHF.26", "18.26", "F-L26", "TA-F-26", "PC-F-26"],
  ["expense.storage", "X", "1040 Sch F", "Line 27", "Storage and warehousing", "357", "F-27", "SCHF.27", "18.27", "F-L27", "TA-F-27", "PC-F-27"],
  ["expense.supplies", "X", "1040 Sch F", "Line 28", "Supplies", "353", "F-28", "SCHF.28", "18.28", "F-L28", "TA-F-28", "PC-F-28"],
  ["expense.taxes_licenses", "X", "1040 Sch F", "Line 29", "Taxes", "358", "F-29", "SCHF.29", "18.29", "F-L29", "TA-F-29", "PC-F-29"],
  ["expense.utilities", "X", "1040 Sch F", "Line 30", "Utilities", "360", "F-30", "SCHF.30", "18.30", "F-L30", "TA-F-30", "PC-F-30"],
  ["expense.veterinary", "X", "1040 Sch F", "Line 31", "Veterinary, breeding, and medicine", "355", "F-31", "SCHF.31", "18.31", "F-L31", "TA-F-31", "PC-F-31"],
  ["income_statement.expenses", "X", "1040 Sch F", "Line 32", "Other farm expenses", "365", "F-32", "SCHF.32", "18.32", "F-L32", "TA-F-32", "PC-F-32"],
  ["balance_sheet.assets", "A", "1040 Sch F", "Memo-Asset", "Farm assets (memo)", "0", "BS-A", "BS.ASSET", "BS.A", "BS-A", "TA-BS-A", "PC-BS-A"],
  ["balance_sheet.liabilities", "L", "1040 Sch F", "Memo-Liab", "Farm liabilities (memo)", "0", "BS-L", "BS.LIAB", "BS.L", "BS-L", "TA-BS-L", "PC-BS-L"],
  ["balance_sheet.equity", "E", "1040 Sch F", "Memo-Eq", "Farm equity (memo)", "0", "BS-E", "BS.EQ", "BS.E", "BS-E", "TA-BS-E", "PC-BS-E"],
]);

/** Returns the Form 1040 Schedule F taxonomy table for 2025 or 2026. */
export function getScheduleFTaxonomy(): readonly TaxLineMapping[] {
  return SCH_F_TABLE;
}
