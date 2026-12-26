import { describe, expect, it } from "vitest";
import {
  assertEntityType,
  assertTaxYear,
  getForm1099Mappings,
  getForm8949Mapping,
  getTaxYearMetadata,
  getTaxonomy,
  resolveForm1099Mapping,
  resolveTaxLine,
  TaxExportError,
} from "../src/index.js";

describe("IRS tax-line taxonomy (2025 & 2026)", () => {
  it("provides complete taxonomy tables for Schedule C, 1120-S, and 1065 across 2025 and 2026", () => {
    for (const year of [2025, 2026] as const) {
      expect(getTaxonomy(year, "1040-sch-c").length).toBeGreaterThanOrEqual(20);
      expect(getTaxonomy(year, "1120s").length).toBeGreaterThanOrEqual(18);
      expect(getTaxonomy(year, "1065").length).toBeGreaterThanOrEqual(16);
      expect(getTaxonomy(year, "1040-sch-e").length).toBeGreaterThanOrEqual(16);
      expect(getTaxonomy(year, "1040-sch-f").length).toBeGreaterThanOrEqual(30);
      expect(getTaxonomy(year, "1041").length).toBeGreaterThanOrEqual(16);
      expect(getTaxonomy(year, "990").length).toBeGreaterThanOrEqual(20);
    }
  });

  it("resolves known categories and marks unknown categories as unmapped", () => {
    const schC = resolveTaxLine("expense.advertising", "X", 2026, "1040-sch-c");
    expect(schC.mapped).toBe(true);
    expect(schC.txfRef).toBe(304);
    expect(schC.ultraTaxCode).toBe("C-8");

    const scorp = resolveTaxLine("expense.officer_compensation", "X", 2026, "1120s");
    expect(scorp.irsForm).toBe("1120-S");
    expect(scorp.irsLine).toBe("Line 7");

    const partnership = resolveTaxLine("expense.guaranteed_payments", "X", 2025, "1065");
    expect(partnership.irsForm).toBe("1065");
    expect(partnership.irsLine).toBe("Line 10");

    const unknown = resolveTaxLine("custom.unmapped_bucket", "X", 2026, "1040-sch-c");
    expect(unknown.mapped).toBe(false);
    expect(unknown.irsLine).toBe("UNMAPPED");
    expect(unknown.memoOnly).toBe(false);

    const schCMemo = resolveTaxLine("balance_sheet.assets", "A", 2026, "1040-sch-c");
    expect(schCMemo.memoOnly).toBe(true);
    expect(schCMemo.txfRef).toBe(0);
    expect(resolveTaxLine("expense.depreciation", "X", 2026, "1040-sch-e").memoOnly).toBe(false);
    expect(resolveTaxLine("expense.depreciation", "X", 2026, "1040-sch-f").memoOnly).toBe(false);
  });

  it("provides versioned Form 8949 and Form 1099-NEC/MISC mappings with 2025 vs 2026 thresholds", () => {
    expect(getForm8949Mapping("short-term").txfRef).toBe(321);
    expect(getForm8949Mapping("long-term").txfRef).toBe(323);
    expect(getTaxYearMetadata(2025).form1099NecThresholdDollars).toBe(600);
    expect(getTaxYearMetadata(2026).form1099NecThresholdDollars).toBe(2000);
    expect(getForm1099Mappings(2026).length).toBeGreaterThanOrEqual(5);
    expect(resolveForm1099Mapping(2026, "1099-NEC", "1")?.txfRef).toBe(681);
    expect(resolveForm1099Mapping(2026, "1099-MISC", "99")).toBeUndefined();
  });

  it("rejects unsupported tax years and entity types", () => {
    expect(() => assertTaxYear(2024)).toThrow(TaxExportError);
    expect(() => assertEntityType("1120c")).toThrow(TaxExportError);
    expect(assertEntityType("1041")).toBe("1041");
    expect(assertEntityType("990")).toBe("990");
  });
});
