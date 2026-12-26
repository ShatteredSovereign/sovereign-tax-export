/**
 * IRS Form 990 (Exempt Organization) tax-line taxonomy for 2025 and 2026.
 * TXF v042 assigns no Form 990 reference numbers; every txfRef is 0.
 */
import { buildTaxonomyTable, type TaxLineMapping } from "./types.js";

const FORM_990_TABLE: readonly TaxLineMapping[] = buildTaxonomyTable([
  ["income.contributions", "R", "990", "Part VIII Line 1h", "Contributions, gifts, grants, and other similar amounts", "0", "990-8-1H", "990.VIII.01H", "N8.1H", "990-VIII-1H", "TA-990-1H", "PC-990-1H"],
  ["income.program_service", "R", "990", "Part VIII Line 2g", "Program service revenue", "0", "990-8-2G", "990.VIII.02G", "N8.2G", "990-VIII-2G", "TA-990-2G", "PC-990-2G"],
  ["income.investment", "R", "990", "Part VIII Line 3", "Investment income", "0", "990-8-3", "990.VIII.03", "N8.3", "990-VIII-3", "TA-990-3", "PC-990-3"],
  ["income.bond_proceeds", "R", "990", "Part VIII Line 4", "Income from investment of tax-exempt bond proceeds", "0", "990-8-4", "990.VIII.04", "N8.4", "990-VIII-4", "TA-990-4", "PC-990-4"],
  ["income.royalties", "R", "990", "Part VIII Line 5", "Royalties", "0", "990-8-5", "990.VIII.05", "N8.5", "990-VIII-5", "TA-990-5", "PC-990-5"],
  ["income.rents", "R", "990", "Part VIII Line 6a", "Gross rents", "0", "990-8-6A", "990.VIII.06A", "N8.6A", "990-VIII-6A", "TA-990-6A", "PC-990-6A"],
  ["income.asset_sales", "R", "990", "Part VIII Line 7a", "Gross amount from sales of assets other than inventory", "0", "990-8-7A", "990.VIII.07A", "N8.7A", "990-VIII-7A", "TA-990-7A", "PC-990-7A"],
  ["income.fundraising", "R", "990", "Part VIII Line 8a", "Gross income from fundraising events", "0", "990-8-8A", "990.VIII.08A", "N8.8A", "990-VIII-8A", "TA-990-8A", "PC-990-8A"],
  ["income.gaming", "R", "990", "Part VIII Line 9a", "Gross income from gaming activities", "0", "990-8-9A", "990.VIII.09A", "N8.9A", "990-VIII-9A", "TA-990-9A", "PC-990-9A"],
  ["income.inventory_sales", "R", "990", "Part VIII Line 10a", "Gross sales of inventory", "0", "990-8-10A", "990.VIII.10A", "N8.10A", "990-VIII-10A", "TA-990-10A", "PC-990-10A"],
  ["income.other", "R", "990", "Part VIII Line 11e", "Other revenue", "0", "990-8-11E", "990.VIII.11E", "N8.11E", "990-VIII-11E", "TA-990-11E", "PC-990-11E"],
  ["income_statement.revenue", "R", "990", "Part VIII Line 2g", "Program service revenue (mapped from revenue)", "0", "990-8-2G", "990.VIII.02G", "N8.2G", "990-VIII-2G", "TA-990-2G", "PC-990-2G"],
  ["income_statement.other_income", "R", "990", "Part VIII Line 11e", "Other revenue", "0", "990-8-11E", "990.VIII.11E", "N8.11E", "990-VIII-11E", "TA-990-11E", "PC-990-11E"],
  ["expense.officer_compensation", "X", "990", "Part IX Line 5", "Compensation of current officers, directors, trustees, and key employees", "0", "990-9-5", "990.IX.05", "N9.5", "990-IX-5", "TA-990-5", "PC-990-5"],
  ["expense.wages", "X", "990", "Part IX Line 7", "Other salaries and wages", "0", "990-9-7", "990.IX.07", "N9.7", "990-IX-7", "TA-990-7", "PC-990-7"],
  ["expense.legal_professional", "X", "990", "Part IX Line 11", "Fees for services (non-employees)", "0", "990-9-11", "990.IX.11", "N9.11", "990-IX-11", "TA-990-11", "PC-990-11"],
  ["expense.advertising", "X", "990", "Part IX Line 12", "Advertising and promotion", "0", "990-9-12", "990.IX.12", "N9.12", "990-IX-12", "TA-990-12", "PC-990-12"],
  ["expense.office", "X", "990", "Part IX Line 13", "Office expenses", "0", "990-9-13", "990.IX.13", "N9.13", "990-IX-13", "TA-990-13", "PC-990-13"],
  ["expense.occupancy", "X", "990", "Part IX Line 16", "Occupancy", "0", "990-9-16", "990.IX.16", "N9.16", "990-IX-16", "TA-990-16", "PC-990-16"],
  ["expense.travel", "X", "990", "Part IX Line 17", "Travel", "0", "990-9-17", "990.IX.17", "N9.17", "990-IX-17", "TA-990-17", "PC-990-17"],
  ["expense.interest", "X", "990", "Part IX Line 20", "Interest", "0", "990-9-20", "990.IX.20", "N9.20", "990-IX-20", "TA-990-20", "PC-990-20"],
  ["expense.depreciation", "X", "990", "Part IX Line 22", "Depreciation, depletion, and amortization", "0", "990-9-22", "990.IX.22", "N9.22", "990-IX-22", "TA-990-22", "PC-990-22"],
  ["income_statement.expenses", "X", "990", "Part IX Line 24e", "Other expenses", "0", "990-9-24E", "990.IX.24E", "N9.24E", "990-IX-24E", "TA-990-24E", "PC-990-24E"],
  ["expense.program_services", "X", "990", "Part IX Line 25 Col B", "Program service expenses", "0", "990-9-25B", "990.IX.25B", "N9.25B", "990-IX-25B", "TA-990-25B", "PC-990-25B"],
  ["expense.management_general", "X", "990", "Part IX Line 25 Col C", "Management and general expenses", "0", "990-9-25C", "990.IX.25C", "N9.25C", "990-IX-25C", "TA-990-25C", "PC-990-25C"],
  ["expense.fundraising_expense", "X", "990", "Part IX Line 25 Col D", "Fundraising expenses", "0", "990-9-25D", "990.IX.25D", "N9.25D", "990-IX-25D", "TA-990-25D", "PC-990-25D"],
  ["balance_sheet.assets", "A", "990", "Part X Line 16", "Total assets", "0", "990-10-16", "990.X.16", "N10.16", "990-X-16", "TA-990-X16", "PC-990-X16"],
  ["balance_sheet.liabilities", "L", "990", "Part X Line 26", "Total liabilities", "0", "990-10-26", "990.X.26", "N10.26", "990-X-26", "TA-990-X26", "PC-990-X26"],
  ["balance_sheet.net_assets_without_donor_restrictions", "E", "990", "Part X Line 27", "Net assets without donor restrictions", "0", "990-10-27", "990.X.27", "N10.27", "990-X-27", "TA-990-X27", "PC-990-X27"],
  ["balance_sheet.net_assets_with_donor_restrictions", "E", "990", "Part X Line 28", "Net assets with donor restrictions", "0", "990-10-28", "990.X.28", "N10.28", "990-X-28", "TA-990-X28", "PC-990-X28"],
  ["balance_sheet.equity", "E", "990", "Part X Line 32", "Total net assets or fund balances", "0", "990-10-32", "990.X.32", "N10.32", "990-X-32", "TA-990-X32", "PC-990-X32"],
]);

/** Returns the Form 990 taxonomy table for 2025 or 2026. */
export function getForm990Taxonomy(): readonly TaxLineMapping[] {
  return FORM_990_TABLE;
}
