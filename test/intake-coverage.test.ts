import { describe, expect, it } from "vitest";
import {
  accountDollarFields,
  amountsFromColumns,
  assembleTaxSummary,
  formatDollarInput,
  inferAccountClass,
  listWorkingFormats,
  loadUploadedSheet,
  parseCliArgs,
  parseCsvTable,
  parseDollarCents,
  parseXlsxTable,
  renderUltraTaxXlsx,
  reviewIntakeAccounts,
  reviewTaxSummary,
  startTaxExportUi,
  workspaceListenUrl,
  isWorkspaceLoopback,
  resolveWorkspacePort,
  suggestAccountCategories,
} from "../src/index.js";
import { formatLabel } from "../src/intake/available-formats.js";
import { firstSheetPath, parseSharedStrings, parseSheetGrid } from "../src/intake/xlsx-xml.js";
import { readZipMembers } from "../src/intake/zip-read.js";
import { makeSampleTaxSummary } from "./fixtures.js";

describe("intake coverage", () => {
  it("covers dollar formatting, class inference, and balance-column amounts", () => {
    expect(formatDollarInput(-1250n)).toBe("-12.50");
    expect(parseDollarCents("", "amount")).toBe(0n);
    expect(parseDollarCents("-8.5", "amount")).toBe(-850n);
    expect(inferAccountClass("Asset", "9999")).toBe("A");
    expect(inferAccountClass("Liability", "9999")).toBe("L");
    expect(inferAccountClass("Equity", "9999")).toBe("E");
    expect(inferAccountClass("Revenue", "9999")).toBe("R");
    expect(inferAccountClass("Expense", "9999")).toBe("X");
    expect(inferAccountClass("", "2100")).toBe("L");
    expect(inferAccountClass("mystery", "9999")).toBe("X");
    expect(amountsFromColumns({ debitRaw: "", creditRaw: "", balanceRaw: "10.00", accountClass: "A", rowLabel: "r" })).toEqual({ debitCents: "1000", creditCents: "0" });
    expect(amountsFromColumns({ debitRaw: "", creditRaw: "", balanceRaw: "10.00", accountClass: "R", rowLabel: "r" })).toEqual({ debitCents: "0", creditCents: "1000" });
    expect(amountsFromColumns({ debitRaw: "", creditRaw: "", balanceRaw: "-4.00", accountClass: "A", rowLabel: "r" })).toEqual({ debitCents: "0", creditCents: "400" });
    expect(amountsFromColumns({ debitRaw: "", creditRaw: "", balanceRaw: "-4.00", accountClass: "L", rowLabel: "r" })).toEqual({ debitCents: "400", creditCents: "0" });
    expect(accountDollarFields({
      accountNumber: "1", accountName: "Cash", accountClass: "A", debitCents: "100", creditCents: "0", category: "",
    }).debit).toBe("1.00");
  });

  it("covers review findings for empty, unmapped, and unbalanced books", () => {
    expect(reviewIntakeAccounts([])[0]?.message).toMatch(/Add accounts/);
    const problems = reviewIntakeAccounts([
      { accountNumber: "1000", accountName: "Cash", accountClass: "A", debitCents: "100", creditCents: "0", category: "" },
    ]);
    expect(problems.some((p) => p.message.includes("not mapped"))).toBe(true);
    expect(problems.some((p) => p.message.includes("out of balance"))).toBe(true);
    const doc = assembleTaxSummary({
      entityName: "Unbalanced LLC",
      taxYear: 2026,
      entityType: "1065",
      accounts: [
        { accountNumber: "1000", accountName: "Cash", accountClass: "A", debitCents: "100", creditCents: "0", category: "balance_sheet.cash" },
        { accountNumber: "3000", accountName: "Capital", accountClass: "E", debitCents: "0", creditCents: "100", category: "balance_sheet.equity" },
      ],
    });
    const broken = { ...doc, totals: { ...doc.totals, netIncome: "1.00" } };
    const reviewed = reviewTaxSummary(broken, 2026, "1065", "drake-csv");
    expect(reviewed.some((p) => p.severity === "error")).toBe(true);
    expect(() => assembleTaxSummary({
      entityName: "X", taxYear: 2026, entityType: "1065",
      accounts: [{ accountNumber: "", accountName: "", accountClass: "A", debitCents: "1", creditCents: "0", category: "balance_sheet.cash" }],
    })).toThrow(/number and a name/);
    expect(() => assembleTaxSummary({
      entityName: "X", taxYear: 2026, entityType: "1065",
      accounts: [{ accountNumber: "1000", accountName: "Cash", accountClass: "A", debitCents: "1", creditCents: "0", category: "" }],
    })).toThrow(/tax category/);
  });

  it("loads CSV and XLSX uploads and rejects unknown extensions", () => {
    const csv = "Account Number,Account Name,Balance\n1000,Cash,10.00\n3000,Capital,-10.00\n";
    const loaded = loadUploadedSheet("tb.csv", new TextEncoder().encode(csv));
    expect(loaded.kind).toBe("accounts");
    const xlsx = renderUltraTaxXlsx(makeSampleTaxSummary(), 2026, "1040-sch-c");
    const fromMagic = loadUploadedSheet("book.xlsx", xlsx.content);
    expect(fromMagic.kind).toBe("accounts");
    expect(() => loadUploadedSheet("notes.pdf", new Uint8Array([1, 2, 3]))).toThrow(/CSV/);
  });

  it("covers spreadsheet XML helpers, ZIP guards, and format labels", () => {
    expect(parseSharedStrings(undefined)).toEqual([]);
    expect(parseSharedStrings("<sst><si><t>Cash</t></si></sst>")).toEqual(["Cash"]);
    expect(parseSharedStrings("<sst><si><t>Cash<!--note--></t></si></sst>")).toEqual(["Cash"]);
    expect(parseSharedStrings("<sst><si><t>&lt;Cash&gt;</t></si></sst>")).toEqual(["<Cash>"]);
    const grid = parseSheetGrid('<row><c r="B1" t="s"><v>0</v></c><c r="C1"><v>12</v></c></row>', ["Cash"]);
    expect(grid[0]?.[1]).toBe("Cash");
    expect(firstSheetPath("<workbook></workbook>", "")).toBe("xl/worksheets/sheet1.xml");
    expect(() => readZipMembers(new Uint8Array([1, 2, 3]))).toThrow();
    expect(formatLabel("drake-csv").software).toBe("Drake");
    expect(formatLabel("not-a-format" as "drake-csv").software).toBe("not-a-format");
    const sample = makeSampleTaxSummary();
    expect(listWorkingFormats(sample, "1040-sch-c").length).toBeGreaterThan(3);
    expect(suggestAccountCategories([
      { accountNumber: "5000", accountName: "Misc", accountClass: "X", debitCents: "1", creditCents: "0", category: "not-a-real-category" },
    ], 2026, "1065")[0]?.category.length).toBeGreaterThan(0);
  });

  it("parses the ui CLI command and rejects a bad port", () => {
    expect(parseCliArgs(["ui", "--port", "0", "--data", "/tmp/x", "--no-open"])).toMatchObject({ kind: "ui", port: 0 });
    expect(() => parseCliArgs(["ui", "--port", "99999"])).toThrow(/port/);
  });
});

describe("workspace HTTP coverage", () => {
  it("covers state, accounts, 404, failed export, and download-before-export", async () => {
    const handle = await startTaxExportUi({ port: 0 });
    const base = "http://127.0.0.1:" + String(handle.port);
    try {
      expect(workspaceListenUrl(handle.port)).toBe(base + "/");
      expect(isWorkspaceLoopback("127.0.0.1")).toBe(true);
      expect(resolveWorkspacePort(undefined)).toBe(0);
      expect(await (await fetch(base + "/health")).text()).toBe("ok");
      expect((await fetch(base + "/api/state")).ok).toBe(true);
      expect((await fetch(base + "/missing")).status).toBe(404);
      expect((await fetch(base + "/download")).status).toBe(404);
      const accounts = await fetch(base + "/api/accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entityName: "Coverage LLC",
          taxYear: "2026",
          entityType: "1065",
          accounts: [{ accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "1.00", credit: "0", category: "balance_sheet.cash" }],
        }),
      });
      expect(accounts.ok).toBe(true);
      const failed = await fetch(base + "/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ format: "drake-csv" }),
      });
      expect(failed.status).toBe(400);
      const badImport = await fetch(base + "/api/import?name=bad.csv", { method: "POST", body: "nope" });
      expect(badImport.status).toBe(400);
      expect(() => parseCsvTable("")).toThrow();
      expect(() => parseXlsxTable(new Uint8Array(10))).toThrow();
    } finally {
      await handle.close();
    }
  });
});
