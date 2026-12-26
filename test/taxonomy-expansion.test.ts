import { describe, expect, it } from "vitest";
import {
  exportTaxSummary,
  getTaxonomy,
  resolveTaxLine,
  SUPPORTED_ENTITY_TYPES,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

describe("expanded IRS taxonomies (1041, 990, Sch E, Sch F)", () => {
  it("registers the four new entity types and keeps ProConnect codes on every mapped line", () => {
    expect(SUPPORTED_ENTITY_TYPES).toEqual([
      "1040-sch-c",
      "1040-sch-e",
      "1040-sch-f",
      "1120s",
      "1065",
      "1120",
      "1041",
      "990",
    ]);
    for (const entity of ["1041", "990", "1040-sch-e", "1040-sch-f"] as const) {
      const table = getTaxonomy(2026, entity);
      expect(table.length).toBeGreaterThanOrEqual(16);
      for (const row of table) {
        expect(row.proConnectCode.length).toBeGreaterThan(0);
        expect(row.ultraTaxCode.length).toBeGreaterThan(0);
        expect(row.cchGroupCode.length).toBeGreaterThan(0);
        expect(row.lacerteCode.length).toBeGreaterThan(0);
        expect(row.drakeCode.length).toBeGreaterThan(0);
      }
    }
  });

  it("documents official TXF v042 refs for Schedule E and Schedule F and uses 0 for 1041/990", () => {
    expect(resolveTaxLine("income.rents", "R", 2026, "1040-sch-e").txfRef).toBe(326);
    expect(resolveTaxLine("income.royalties", "R", 2025, "1040-sch-e").txfRef).toBe(327);
    expect(resolveTaxLine("expense.management", "X", 2026, "1040-sch-e").txfRef).toBe(502);
    expect(resolveTaxLine("expense.depreciation", "X", 2026, "1040-sch-e").txfRef).toBe(0);
    expect(resolveTaxLine("income.raised", "R", 2026, "1040-sch-f").txfRef).toBe(368);
    expect(resolveTaxLine("expense.wages", "X", 2026, "1040-sch-f").txfRef).toBe(344);
    expect(resolveTaxLine("expense.car_truck", "X", 2026, "1040-sch-f").txfRef).toBe(543);
    expect(resolveTaxLine("expense.depreciation", "X", 2026, "1040-sch-f").txfRef).toBe(0);
    expect(resolveTaxLine("income.interest", "R", 2026, "1041").txfRef).toBe(0);
    expect(resolveTaxLine("income.interest", "R", 2026, "1041").irsLine).toBe("Line 1");
    expect(resolveTaxLine("income.contributions", "R", 2026, "990").irsLine).toBe("Part VIII Line 1h");
    expect(resolveTaxLine("balance_sheet.equity", "E", 2026, "990").irsLine).toBe("Part X Line 32");
  });

  it("exports Schedule E, Schedule F, Form 1041, and Form 990 through TXF and CSV adapters", () => {
    const doc = makeSampleTaxSummary();
    const cases = [
      { entityType: "1040-sch-e" as const, needle: "E-3", txf: "N326" },
      { entityType: "1040-sch-f" as const, needle: "F-2", txf: "N368" },
      { entityType: "1041" as const, needle: "1041-8", txf: null },
      { entityType: "990" as const, needle: "990-8-2G", txf: null },
    ];
    for (const item of cases) {
      const csv = exportTaxSummary(doc, {
        format: "ultratax-csv",
        taxYear: 2026,
        entityType: item.entityType,
        allowUnsealed: true,
      });
      expect(csv.content as string).toContain(item.needle);
      const pro = exportTaxSummary(doc, {
        format: "proconnect-csv",
        taxYear: 2026,
        entityType: item.entityType,
        allowUnsealed: true,
      });
      expect(pro.content as string).toContain("PC-");
      for (const fmt of ["cch-csv", "lacerte-csv", "drake-csv"] as const) {
        const out = exportTaxSummary(doc, {
          format: fmt,
          taxYear: 2026,
          entityType: item.entityType,
          allowUnsealed: true,
        });
        expect(out.recordCount).toBe(6);
        expect(out.tieOut.balanced).toBe(true);
      }
      const txf = exportTaxSummary(doc, {
        format: "txf",
        taxYear: 2026,
        entityType: item.entityType,
        exportDate: "2026-12-31",
        allowUnsealed: true,
      });
      if (item.txf !== null) expect(txf.content as string).toContain(item.txf);
      else expect(txf.content as string).toContain("V042");
    }
  });
});
