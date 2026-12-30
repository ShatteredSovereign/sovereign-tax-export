import { describe, expect, it } from "vitest";
import { loadUploadedSheet, parseCsvTable, parseTransactionTable, parseTrialBalanceTable, parseXlsxTable, startTaxExportUi } from "../src/index.js";
import { buildZip } from "../src/formats/zip.js";

function miniXlsx(sheetXml: string): Uint8Array {
  return buildZip([
    { name: "xl/workbook.xml", data: new TextEncoder().encode('<workbook><sheet r:id="rId1"/></workbook>') },
    { name: "xl/_rels/workbook.xml.rels", data: new TextEncoder().encode('<Relationship Id="rId1" Target="worksheets/sheet1.xml"/>') },
    { name: "xl/worksheets/sheet1.xml", data: new TextEncoder().encode(sheetXml) },
  ]);
}
import { readZipMembers } from "../src/intake/zip-read.js";
import { parseJsonBody } from "../src/ui/json.js";

describe("zip and parser branch coverage", () => {
  it("rejects unsafe ZIP names, truncated archives, and missing trial-balance columns", async () => {
    const evil = buildZip([{ name: "../escape.txt", data: new TextEncoder().encode("x") }]);
    expect(() => readZipMembers(evil)).toThrow(/unsafe path/);
    const zip = buildZip([{ name: "ok.txt", data: new TextEncoder().encode("ok") }]);
    const truncated = zip.slice(0, 30);
    expect(() => readZipMembers(truncated)).toThrow();
    expect(() => parseTrialBalanceTable(parseCsvTable("Foo,Bar\n1,2\n"))).toThrow(/account/);
    expect(() => parseTrialBalanceTable(parseCsvTable("Account Number,Account Name\n1000,Cash\n"))).toThrow(/debit/);
    expect(() => parseTransactionTable(parseCsvTable("Date,Memo\n2026-01-01,Hi\n"))).toThrow(/account/);
    expect(() => parseJsonBody(Buffer.from("[]"))).toThrow(/JSON object/);
    expect(parseJsonBody(Buffer.from(""))).toEqual({});
    const workbook = buildZip([
      { name: "xl/workbook.xml", data: new TextEncoder().encode("<workbook></workbook>") },
    ]);
    expect(() => parseXlsxTable(workbook)).toThrow(/worksheet/);
    expect(parseCsvTable('A,B\n"He said ""Hi""",2\n').rows[0]?.[0]).toBe('He said "Hi"');
    expect(() => parseJsonBody(Buffer.from("null"))).toThrow(/JSON object/);
    const rolled = parseTransactionTable(parseCsvTable("Date,Account Name,Amount\n2026-01-01,Cash,5.00\n2026-01-02,Cash,2.00\n"));
    expect(rolled[0]?.debitCents).toBe("700");
    expect(() => parseTrialBalanceTable(parseCsvTable("Account Number,Account Name,Debit,Credit\n"))).toThrow(/no account/);
    expect(parseCsvTable("Account,Name\n\n1000,Cash\n").rows).toHaveLength(1);
    expect(() => parseCsvTable(Array.from({ length: 66 }, (_, i) => "H" + String(i)).join(",") + "\n" + Array.from({ length: 66 }, () => "x").join(","))).toThrow(/columns/);
    expect(parseCsvTable("Account Number,Account Name,Debit,Credit\n1000,Cash,1.00,0\n").headers[0]).toBe("Account Number");
    expect(() => parseTransactionTable(parseCsvTable("Date,Account Number,Account Name,Debit,Credit\n"))).toThrow(/no account/);
    expect(parseCsvTable("Account Number,Account Name,Debit,Credit\r\n1000,Cash,1,0\r\n").rows).toHaveLength(1);
    const good = Buffer.from(buildZip([{ name: "ok.txt", data: new TextEncoder().encode("hello") }]));
    const stored = Buffer.from(good);
    stored.writeUInt16LE(0, stored.length - 22 - (46 + 6) + 10);
    expect(() => readZipMembers(stored)).toThrow();
    const huge = Buffer.from(good);
    const cd = huge.length - 22 - (46 + 6);
    huge.writeUInt32LE(9_000_000, cd + 24);
    expect(() => readZipMembers(huge)).toThrow(/uncompressed/);
    const badLocal = Buffer.from(good);
    badLocal.writeUInt32LE(0, 0);
    expect(() => readZipMembers(badLocal)).toThrow(/local ZIP/);
    const badDeflate = Buffer.from(good);
    badDeflate[30 + 6] = 0;
    expect(() => readZipMembers(badDeflate)).toThrow();
    const ratio = Buffer.from(buildZip([{ name: "z.txt", data: new Uint8Array(4000) }]));
    const cdRatio = ratio.length - 22 - (46 + 5);
    ratio.writeUInt32LE(1, cdRatio + 20);
    expect(() => readZipMembers(ratio)).toThrow();
    const storedOk = Buffer.from(good);
    storedOk.writeUInt16LE(0, cd + 10);
    storedOk.writeUInt32LE(99, cd + 20);
    expect(() => readZipMembers(storedOk)).toThrow();
    const truncCd = Buffer.from(good);
    truncCd.writeUInt32LE(0, truncCd.length - 22 + 16);
    expect(() => readZipMembers(truncCd)).toThrow(/central directory/);
    const handle = await startTaxExportUi({ port: 0 });
    try {
      const bad = await fetch("http://127.0.0.1:" + String(handle.port) + "/api/accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accounts: [null] }),
      });
      expect(bad.status).toBe(400);
    } finally {
      await handle.close();
    }
    expect(() => parseXlsxTable(miniXlsx("<worksheet></worksheet>"))).toThrow(/no data/);
    const quoted = parseXlsxTable(miniXlsx('<row><c r="A1"><v>Account Number</v></c><c r="B1"><v>Account Name</v></c><c r="C1"><v>Debit</v></c><c r="D1"><v>Credit</v></c></row><row><c r="A2"><v>1000</v></c><c r="B2" t="inlineStr"><is><t>Cash, operating</t></is></c><c r="C2"><v>1</v></c><c r="D2"><v>0</v></c></row>'));
    expect(quoted.rows[0]?.[1]).toBe("Cash, operating");
    const tx = loadUploadedSheet("tx.csv", new TextEncoder().encode("Date,Account Number,Account Name,Debit,Credit\n2026-01-01,1000,Cash,1,0\n2026-01-01,3000,Cap,0,1\n"));
    expect(tx.kind).toBe("accounts");
  });
});
