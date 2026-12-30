import { describe, expect, it } from "vitest";
import { loadUploadedSheet, parseCsvTable, parseDollarCents, parseXlsxTable } from "../src/index.js";
import { assembleTaxSummary } from "../src/intake/assemble.js";
import { exportTaxSummary } from "../src/index.js";

describe("intake red-team", () => {
  it("rejects prototype-pollution keys in JSON uploads", () => {
    const raw = '{"schemaVersion":"1.0","__proto__":{"admin":true}}';
    expect(() => loadUploadedSheet("bad.json", new TextEncoder().encode(raw))).toThrow();
  });

  it("rejects unclosed CSV quotes and oversized column counts", () => {
    expect(() => parseCsvTable('Account,Name\n"1000,Cash')).toThrow(/unclosed/);
    const headers = Array.from({ length: 70 }, (_, i) => "C" + String(i)).join(",");
    expect(() => parseCsvTable(headers + "\n1")).toThrow(/columns/);
  });

  it("rejects non-dollar garbage and invisible format characters still parse after strip", () => {
    expect(() => parseDollarCents("twelve", "amount")).toThrow(/dollar/);
    expect(parseDollarCents("\u200B12.00", "amount")).toBe(1200n);
  });

  it("neutralizes formula injection in exported account names", () => {
    const doc = assembleTaxSummary({
      entityName: "Safe LLC",
      taxYear: 2026,
      entityType: "1065",
      accounts: [
        { accountNumber: "1000", accountName: "=CMD()", accountClass: "A", debitCents: "10000", creditCents: "0", category: "balance_sheet.cash" },
        { accountNumber: "3000", accountName: "Capital", accountClass: "E", debitCents: "0", creditCents: "4000", category: "balance_sheet.equity" },
        { accountNumber: "4000", accountName: "Sales", accountClass: "R", debitCents: "0", creditCents: "8000", category: "income_statement.revenue" },
        { accountNumber: "6000", accountName: "Rent", accountClass: "X", debitCents: "2000", creditCents: "0", category: "expense.rent" },
      ],
    });
    const csv = String(exportTaxSummary(doc, { format: "drake-csv", allowUnsealed: true, taxYear: 2026, entityType: "1065" }).content);
    expect(csv).toContain("'=CMD()");
  });

  it("rejects a workbook that is not a ZIP archive", () => {
    expect(() => parseXlsxTable(new TextEncoder().encode("not-a-zip"))).toThrow();
  });
});
