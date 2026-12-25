import { mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readInputFileSafe, writeOutputFileAtomic } from "../src/cli/fs-safe.js";
import { escapeCsvText, neutralizeFormula } from "../src/sanitize.js";
import { validateTaxSummary } from "../src/validate.js";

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
  });
});
