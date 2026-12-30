import { describe, expect, it } from "vitest";
import {
  assembleTaxSummary,
  loadUploadedSheet,
  parseCsvTable,
  parseXlsxTable,
  reviewTaxSummary,
  runCli,
  startTaxExportUi,
  suggestAccountCategories,
  type CliIo,
} from "../src/index.js";
import { closeActiveTaxExportUi } from "../src/ui/start.js";
import { assertByteCap, assertPositiveCap } from "../src/intake/limits.js";
import { firstSheetPath, parseSheetGrid } from "../src/intake/xlsx-xml.js";
import { readZipMembers } from "../src/intake/zip-read.js";
import { buildZip } from "../src/formats/zip.js";
import { makeSampleTaxSummary } from "./fixtures.js";

function memoryIo(): { io: CliIo; stdout: string[] } {
  const stdout: string[] = [];
  return {
    stdout,
    io: {
      isInteractive: false,
      writeStdout: (data) => { stdout.push(typeof data === "string" ? data : ""); },
      writeStderr: () => undefined,
      readTextFile: () => "",
      writeFile: () => undefined,
    },
  };
}

describe("intake branch coverage", () => {
  it("covers CSV quotes, limits, fallbacks, and review warnings", () => {
    const table = parseCsvTable('Account Number,Account Name,Debit,Credit\n1000,"Cash, operating",1.00,\n');
    expect(table.rows[0]?.[1]).toBe("Cash, operating");
    expect(() => assertPositiveCap(0, "cap")).toThrow();
    expect(() => assertByteCap(-1, 10, "Upload")).toThrow();
    expect(() => assertByteCap(11, 10, "Upload")).toThrow();
    const suggested = suggestAccountCategories([
      { accountNumber: "1000", accountName: "Petty", accountClass: "A", debitCents: "1", creditCents: "0", category: "" },
      { accountNumber: "2000", accountName: "Notes", accountClass: "L", debitCents: "0", creditCents: "1", category: "" },
      { accountNumber: "3000", accountName: "Owner", accountClass: "E", debitCents: "0", creditCents: "1", category: "" },
      { accountNumber: "4000", accountName: "Fees", accountClass: "R", debitCents: "0", creditCents: "1", category: "" },
      { accountNumber: "5000", accountName: "Misc", accountClass: "X", debitCents: "1", creditCents: "0", category: "" },
    ], 2026, "1040-sch-c");
    expect(suggested.every((row) => row.category.length > 0)).toBe(true);
    const doc = assembleTaxSummary({
      entityName: "Warn LLC",
      taxYear: 2026,
      entityType: "1065",
      accounts: [
        { accountNumber: "1000", accountName: "Cash", accountClass: "A", debitCents: "100", creditCents: "0", category: "not-mapped-category" },
        { accountNumber: "3000", accountName: "Capital", accountClass: "E", debitCents: "0", creditCents: "100", category: "balance_sheet.equity" },
      ],
    });
    expect(reviewTaxSummary(doc, 2026, "1065", "drake-csv").length).toBeGreaterThan(0);
  });

  it("covers workbook helpers, ZIP members, and JSON workspace import", async () => {
    expect(firstSheetPath('<sheet r:id="rId9"/>', 'Id="rId9" Target="xl/worksheets/sheet2.xml"')).toContain("sheet2");
    expect(parseSheetGrid('<row><c r="A1" t="inlineStr"><is><t>Hi</t></is></c><c r="C1"/></row>', [])[0]?.[0]).toBe("Hi");
    const zip = buildZip([{ name: "hello.txt", data: new TextEncoder().encode("hello") }]);
    expect(readZipMembers(zip)[0]?.name).toBe("hello.txt");
    expect(() => parseXlsxTable(zip)).toThrow(/workbook/);
    const handle = await startTaxExportUi({ port: 0 });
    const base = "http://127.0.0.1:" + String(handle.port);
    try {
      const imported = await fetch(base + "/api/import?name=summary.json", {
        method: "POST",
        body: JSON.stringify(makeSampleTaxSummary()),
      });
      expect(imported.ok).toBe(true);
      const badJson = await fetch(base + "/api/accounts", { method: "POST", body: "[]" });
      expect(badJson.status).toBe(400);
      const reviewMissing = await fetch(base + "/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ entityName: "" }),
      });
      expect(reviewMissing.ok).toBe(true);
    } finally {
      await handle.close();
    }
    const loaded = loadUploadedSheet("notes.txt", new TextEncoder().encode("Account Number,Account Name,Debit,Credit\n1000,Cash,1,\n3000,Cap,,1\n"));
    expect(loaded.kind).toBe("accounts");
  });

  it("starts the workspace from the CLI ui command", async () => {
    const mem = memoryIo();
    const code = await runCli(["ui", "--port", "0", "--no-open"], mem.io);
    expect(code).toBe(0);
    const match = mem.stdout.join("").match(/127\.0\.0\.1:(\d+)/);
    expect(match).not.toBeNull();
    const port = match?.[1] ?? "0";
    try {
      expect(await (await fetch("http://127.0.0.1:" + port + "/health")).text()).toBe("ok");
    } finally {
      await closeActiveTaxExportUi();
    }
  });
});
