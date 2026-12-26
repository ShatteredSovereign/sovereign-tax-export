import { mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readInputFileSafe, writeOutputFileAtomic } from "../src/cli/fs-safe.js";
import { exportTaxSummary } from "../src/formats/dispatch.js";
import { escapeCsvText, neutralizeFormula } from "../src/sanitize.js";
import { validateTaxSummary } from "../src/validate.js";
import { makeSampleTaxSummary } from "./fixtures.js";
import { sealTaxSummary } from "../src/canonical.js";

function makeTempDir(): string {
  return mkdtempSync(path.join(tmpdir(), "tax-export-hardening-"));
}

describe("failure-mode hardening regressions", () => {
  it("neutralizes formulas preceded by leading spaces or newlines (FM-016)", () => {
    expect(neutralizeFormula(" =CMD|' /C calc'!A0")).toBe("' =CMD|' /C calc'!A0");
    expect(neutralizeFormula("\n=1+1")).toBe("' =1+1");
    expect(neutralizeFormula("   +SUM(A1:A2)")).toBe("'   +SUM(A1:A2)");
    expect(escapeCsvText("  @HYPERLINK(1)")).toBe("'  @HYPERLINK(1)");
    expect(neutralizeFormula("  Office Supplies")).toBe("  Office Supplies");
  });

  it("rejects impossible calendar dates like 2025-02-31 and 2025-13-45 in validateTaxSummary", () => {
    const doc = {
      schemaVersion: "1.0",
      entity: { name: "Acme LLC" },
      taxYear: 2025,
      period: { startDate: "2025-01-01", endDate: "2025-02-31" },
      currency: "USD",
      rollups: [],
      totals: { totalDebitCents: "0", totalCreditCents: "0", netIncomeCents: "0" },
    };
    expect(() => validateTaxSummary(doc, { allowUnsealed: true })).toThrow(/valid YYYY-MM-DD calendar date/);
  });

  it("rejects symlink input/output targets and writes outputs atomically (FM-006 / FM-011 / FM-031)", () => {
    const dir = makeTempDir();
    const realFile = path.join(dir, "real.json");
    const linkFile = path.join(dir, "link.json");
    writeFileSync(realFile, "{}");
    symlinkSync(realFile, linkFile);
    expect(() => readInputFileSafe(linkFile)).toThrow(/symbolic link/);
    expect(() => writeOutputFileAtomic(linkFile, "x")).toThrow(/symbolic link/);
    expect(() => readInputFileSafe(realFile, Number.NaN)).toThrow(/finite positive/);
    expect(() => readInputFileSafe(dir)).toThrow(/not a regular file/);
    expect(readInputFileSafe(realFile)).toBe("{}");
    expect(() => readInputFileSafe(realFile, 1)).toThrow(/exceeds maximum allowed size/);
    expect(() => writeOutputFileAtomic(dir, new Uint8Array([1, 2]))).toThrow();
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([]);

    const outPath = path.join(dir, "out.csv");
    writeOutputFileAtomic(outPath, "a,b\n1,2\n");
    expect(readFileSync(outPath, "utf8")).toBe("a,b\n1,2\n");
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([]);
    expect(() => readInputFileSafe(path.join(dir, "missing.json"))).toThrow(/Cannot read input file/);
  });

  it("rejects mismatched totals.netIncome and missing display amounts (FM-023)", () => {
    const doc = makeSampleTaxSummary();
    expect(() =>
      validateTaxSummary(sealTaxSummary({ ...doc, totals: { ...doc.totals, netIncome: "1.00" } })),
    ).toThrow(/totals\.netIncome/);
    const missing = { ...doc, totals: { ...doc.totals } } as Record<string, unknown>;
    delete (missing["totals"] as Record<string, unknown>)["netIncome"];
    expect(() => validateTaxSummary(missing, { allowUnsealed: true })).toThrow(/totals\.netIncome/);
  });

  it("rejects impossible --export-date values before TXF emission", () => {
    const doc = makeSampleTaxSummary();
    expect(() => exportTaxSummary(doc, { format: "txf", exportDate: "2026-02-31" })).toThrow(/valid YYYY-MM-DD/);
    expect(() => exportTaxSummary(doc, { format: "txf", exportDate: "not-a-date" })).toThrow(/valid YYYY-MM-DD/);
    const ok = exportTaxSummary(doc, { format: "txf", exportDate: "2026-12-31" });
    expect(String(ok.content).startsWith("V042\r\nASovereignTaxExport\r\nD12/31/2026\r\n")).toBe(true);
  });
});
