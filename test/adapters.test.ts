import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  exportTaxSummary,
  sealTaxSummary,
  TaxExportError,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

function extractZipTextFiles(zipBytes: Uint8Array): Map<string, string> {
  const buf = Buffer.from(zipBytes);
  const files = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    const raw = inflateRawSync(buf.subarray(dataStart, dataStart + compSize));
    files.set(name, raw.toString("utf8"));
    offset = dataStart + compSize;
  }
  return files;
}

describe("US tax-prep adapters", () => {
  it("emits compliant TXF v042 with CRLF endings, rollups, Form 8949, and Form 1099 records", () => {
    const doc = makeSampleTaxSummary();
    const res = exportTaxSummary(doc, {
      format: "txf",
      taxYear: 2026,
      entityType: "1040-sch-c",
      exportDate: "2026-12-31",
      verifySeal: true,
    });
    expect(typeof res.content).toBe("string");
    const text = res.content as string;
    expect(text.startsWith("V042\r\nASovereignTaxExport\r\nD12/31/2026\r\n^\r\n")).toBe(true);
    expect(text).toContain("TD\r\nN293\r\nC1\r\nL1\r\n$100000.00\r\n");
    expect(text).toContain("TD\r\nN304\r\nC1\r\nL1\r\n$15000.00\r\n");
    expect(text).toContain("TD\r\nN321\r\nC1\r\nL1\r\nP100 sh ACME Corp\r\n");
    expect(text).toContain("TD\r\nN681\r\nC1\r\nL1\r\n$8500.00\r\n");
    expect(res.tieOut.balanced).toBe(true);
    expect(res.tieOut.imbalanceCents).toBe(0n);
    expect(res.skippedUnmappedCount).toBe(0);
    expect(res.sealVerified).toBe(true);
    expect(res.recordCount).toBe(7);
  });

  it("emits UltraTax, CCH, Lacerte, and Drake tax-mapped Trial Balance CSVs", () => {
    const doc = makeSampleTaxSummary({
      entity: { name: "Delta S-Corp", entityType: "1120s" },
    });
    for (const fmt of ["ultratax-csv", "cch-csv", "lacerte-csv", "drake-csv"] as const) {
      const res = exportTaxSummary(doc, { format: fmt, taxYear: 2026 });
      expect(res.entityType).toBe("1120s");
      expect(res.extension).toBe(".csv");
      expect(res.recordCount).toBe(6);
      expect(res.tieOut.balanced).toBe(true);
      const lines = (res.content as string).trim().split("\r\n");
      expect(lines.length).toBe(7);
    }
  });

  it("emits a valid pure-TS UltraTax .xlsx OOXML workbook with two sheets", () => {
    const doc = makeSampleTaxSummary();
    const res = exportTaxSummary(doc, {
      format: "ultratax-xlsx",
      taxYear: 2026,
      entityType: "1065",
    });
    expect(res.content).toBeInstanceOf(Uint8Array);
    expect(res.extension).toBe(".xlsx");
    const files = extractZipTextFiles(res.content as Uint8Array);
    expect(files.has("[Content_Types].xml")).toBe(true);
    expect(files.has("xl/workbook.xml")).toBe(true);
    expect(files.get("xl/worksheets/sheet1.xml")).toContain("1065-1A");
    expect(files.get("xl/worksheets/sheet1.xml")).toContain("150000.00");
    expect(files.get("xl/worksheets/sheet2.xml")).toContain("Acme Advisory LLC");
    expect(files.get("xl/worksheets/sheet2.xml")).toContain("60000.00");
  });

  it("emits Form 8949 CSV with combined, short-term, and long-term filters and wash-sale tie-out", () => {
    const doc = makeSampleTaxSummary();
    const all = exportTaxSummary(doc, { format: "form8949-csv", termFilter: "all" });
    expect(all.recordCount).toBe(2);
    expect(all.tieOut.netAmountCents).toBe(500000n); // 0 + 5000.00
    expect(all.content as string).toContain(",W,1500.00,Y,0.00");

    const st = exportTaxSummary(doc, { format: "form8949-csv", termFilter: "short-term" });
    expect(st.recordCount).toBe(1);
    expect(st.tieOut.netAmountCents).toBe(0n);

    const lt = exportTaxSummary(doc, { format: "form8949-csv", termFilter: "long-term" });
    expect(lt.recordCount).toBe(1);
    expect(lt.tieOut.netAmountCents).toBe(500000n);

    const noDisp = sealTaxSummary({ ...doc, dispositions: [] });
    expect(() => exportTaxSummary(noDisp, { format: "form8949-csv" })).toThrow(TaxExportError);
  });

  it("provides neutral cross-hint when a bookkeeping format is passed", () => {
    const doc = makeSampleTaxSummary();
    try {
      exportTaxSummary(doc, { format: "qbo-csv" as unknown as "txf" });
      expect.fail("Should have thrown");
    } catch (err: unknown) {
      expect(err).toBeInstanceOf(TaxExportError);
      const e = err as TaxExportError;
      expect(e.code).toBe("UNSUPPORTED_FORMAT");
      expect(e.diagnosticHint).toContain("sovereign-accounting");
    }
  });
});
