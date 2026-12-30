import { describe, expect, it } from "vitest";
import {
  assembleTaxSummary,
  exportTaxSummary,
  listWorkingFormats,
  loadUploadedSheet,
  parseCsvTable,
  parseDollarCents,
  parseTransactionTable,
  parseTrialBalanceTable,
  parseXlsxTable,
  renderUltraTaxXlsx,
  reviewIntakeAccounts,
  suggestAccountCategories,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

const TB_CSV = [
  "Account Number,Account Name,Debit,Credit",
  "1000,Operating Cash,\"$11,000.00\",",
  "2000,Accounts Payable,,2000.00",
  "3000,Partner Capital,,3000.00",
  "4000,Gross Receipts,,10000.00",
  "6100,Advertising,1500.00,",
  "6200,Legal Fees,2500.00,",
].join("\n");

const TX_CSV = [
  "Date,Account Number,Account Name,Debit,Credit",
  "2026-01-05,1000,Operating Cash,11000.00,",
  "2026-01-05,3000,Partner Capital,,11000.00",
  "2026-02-01,1000,Operating Cash,10000.00,",
  "2026-02-01,4000,Gross Receipts,,10000.00",
  "2026-03-01,6100,Advertising,1500.00,",
  "2026-03-01,1000,Operating Cash,,1500.00",
].join("\n");

describe("spreadsheet intake", () => {
  it("parses dollar amounts including parentheses and thousands separators", () => {
    expect(parseDollarCents("$1,234.50", "amount")).toBe(123450n);
    expect(parseDollarCents("(12.00)", "amount")).toBe(-1200n);
    expect(parseDollarCents("12.00-", "amount")).toBe(-1200n);
  });

  it("imports a trial balance CSV and suggests tax categories", () => {
    const table = parseCsvTable(TB_CSV);
    const accounts = suggestAccountCategories(parseTrialBalanceTable(table), 2026, "1065");
    expect(accounts).toHaveLength(6);
    expect(accounts[0]?.debitCents).toBe("1100000");
    expect(accounts[0]?.category).toBe("balance_sheet.cash");
    expect(reviewIntakeAccounts(accounts).filter((p) => p.severity === "error")).toHaveLength(0);
  });

  it("rolls transactions up into a trial balance", () => {
    const accounts = parseTransactionTable(parseCsvTable(TX_CSV));
    const cash = accounts.find((row) => row.accountNumber === "1000");
    expect(cash?.debitCents).toBe("2100000");
    expect(cash?.creditCents).toBe("150000");
  });

  it("reads the first sheet of an UltraTax workbook produced by the engine", () => {
    const xlsx = renderUltraTaxXlsx(makeSampleTaxSummary(), 2026, "1040-sch-c");
    const table = parseXlsxTable(xlsx.content);
    expect(table.headers[0]).toBe("Account Number");
    expect(table.rows.length).toBeGreaterThan(0);
  });

  it("assembles a TaxSummaryJson that the existing engine can export", () => {
    const accounts = suggestAccountCategories(parseTrialBalanceTable(parseCsvTable(TB_CSV)), 2026, "1065");
    const doc = assembleTaxSummary({
      entityName: "Pelican Bayou CPAs LLP",
      taxYear: 2026,
      entityType: "1065",
      accounts,
    });
    const csv = exportTaxSummary(doc, { format: "drake-csv", taxYear: 2026, entityType: "1065", allowUnsealed: true });
    expect(String(csv.content)).toContain("Operating Cash");
    const formats = listWorkingFormats(doc, "1065").map((item) => item.format);
    expect(formats).toContain("txf");
    expect(formats).toContain("ultratax-xlsx");
    expect(formats).not.toContain("form8949-csv");
  });

  it("loads a JSON tax summary without requiring a spreadsheet", () => {
    const sample = makeSampleTaxSummary();
    const loaded = loadUploadedSheet("summary.json", new TextEncoder().encode(JSON.stringify(sample)));
    expect(loaded.kind).toBe("summary");
    if (loaded.kind === "summary") {
      expect(listWorkingFormats(loaded.document, "1040-sch-c").some((item) => item.format === "form8949-csv")).toBe(true);
    }
  });

  it("does not offer TXF for Form 1041 because TXF v042 has no 1041 refs", () => {
    const accounts = suggestAccountCategories(parseTrialBalanceTable(parseCsvTable(TB_CSV)), 2026, "1041");
    const doc = assembleTaxSummary({
      entityName: "Bayou Trust",
      taxYear: 2026,
      entityType: "1041",
      accounts,
    });
    expect(listWorkingFormats(doc, "1041").some((item) => item.format === "txf")).toBe(false);
  });
});
