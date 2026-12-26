import { describe, expect, it } from "vitest";
import { exportTaxSummary, renderTxf, resolveTaxLine, sealTaxSummary } from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

describe("TXF memo-only Schedule C balance-sheet lines", () => {
  it("keeps a balanced Schedule C sample export balanced when memo BS lines are omitted from TXF", () => {
    const doc = makeSampleTaxSummary();
    expect(resolveTaxLine("balance_sheet.assets", "A", 2026, "1040-sch-c").memoOnly).toBe(true);
    expect(resolveTaxLine("balance_sheet.liabilities", "L", 2026, "1040-sch-c").memoOnly).toBe(true);
    expect(resolveTaxLine("balance_sheet.equity", "E", 2026, "1040-sch-c").memoOnly).toBe(true);

    const txf = renderTxf(doc, 2026, "1040-sch-c", "2026-12-31");
    expect(txf.tieOut.imbalanceCents).toBe(0n);
    expect(txf.tieOut.balanced).toBe(true);
    expect(txf.skippedUnmappedCount).toBe(0);
    expect(txf.skippedMemoCount).toBe(3);
    expect(txf.memoLines.map((line) => line.category)).toEqual([
      "balance_sheet.assets",
      "balance_sheet.liabilities",
      "balance_sheet.equity",
    ]);
    expect(txf.content.includes("N0")).toBe(false);
    expect(txf.content).toContain("N293");
    expect(txf.content).toContain("N304");

    const exported = exportTaxSummary(doc, {
      format: "txf",
      taxYear: 2026,
      entityType: "1040-sch-c",
      exportDate: "2026-12-31",
      verifySeal: true,
    });
    expect(exported.tieOut.balanced).toBe(true);
    expect(exported.tieOut.imbalanceCents).toBe(0n);
    expect(exported.skippedUnmappedCount).toBe(0);
  });

  it("still fails closed for Form 1041, Form 990, and non-memo txfRef 0 lines", () => {
    const doc = makeSampleTaxSummary();

    expect(resolveTaxLine("balance_sheet.assets", "A", 2026, "1041").memoOnly).toBe(false);
    const form1041 = renderTxf(doc, 2026, "1041");
    expect(form1041.tieOut.balanced).toBe(false);
    expect(form1041.skippedUnmappedCount).toBeGreaterThan(0);
    expect(form1041.unmappedLines.some((line) => line.reason === "txf-ref-zero" && line.amountCents !== "0")).toBe(
      true,
    );

    const form990 = renderTxf(doc, 2026, "990");
    expect(form990.tieOut.balanced).toBe(false);
    expect(form990.skippedUnmappedCount).toBeGreaterThan(0);

    const withDepreciation = sealTaxSummary({
      ...doc,
      rollups: [
        ...doc.rollups.map((rollup) =>
          rollup.category === "balance_sheet.liabilities"
            ? {
                ...rollup,
                creditCents: "2010000",
                netBalanceCents: "2010000",
                netBalance: "20100.00",
                accounts: rollup.accounts.map((account) => ({
                  ...account,
                  creditCents: "2010000",
                  netBalanceCents: "2010000",
                  netBalance: "20100.00",
                })),
              }
            : rollup,
        ),
        {
          category: "expense.depreciation",
          accountClass: "X",
          debitCents: "10000",
          creditCents: "0",
          netBalanceCents: "10000",
          netBalance: "100.00",
          accounts: [
            {
              accountNumber: "6800",
              accountName: "Depreciation",
              accountClass: "X",
              normalSide: "D",
              debitCents: "10000",
              creditCents: "0",
              netBalanceCents: "10000",
              netBalance: "100.00",
            },
          ],
        },
      ],
      totals: {
        ...doc.totals,
        totalDebitCents: "15010000",
        totalCreditCents: "15010000",
        totalLiabilitiesCents: "2010000",
        totalExpenseCents: "4010000",
        netIncomeCents: "5990000",
        netIncome: "59900.00",
      },
    });
    const schE = renderTxf(withDepreciation, 2026, "1040-sch-e");
    expect(resolveTaxLine("expense.depreciation", "X", 2026, "1040-sch-e").memoOnly).toBe(false);
    expect(schE.skippedUnmappedCount).toBeGreaterThan(0);
    expect(schE.unmappedLines.some((line) => line.category === "expense.depreciation")).toBe(true);
    expect(schE.tieOut.balanced).toBe(false);

    const schF = renderTxf(withDepreciation, 2026, "1040-sch-f");
    expect(schF.skippedUnmappedCount).toBeGreaterThan(0);
    expect(schF.tieOut.balanced).toBe(false);

    const unmapped = sealTaxSummary({
      ...doc,
      rollups: doc.rollups.map((rollup, idx) =>
        idx === 4 ? { ...rollup, category: "custom.mystery_expense" } : rollup,
      ),
    });
    const schCUnmapped = renderTxf(unmapped, 2026, "1040-sch-c");
    expect(schCUnmapped.skippedUnmappedCount).toBeGreaterThan(0);
    expect(schCUnmapped.unmappedLines.some((line) => line.reason === "unmapped")).toBe(true);
    expect(schCUnmapped.tieOut.balanced).toBe(false);
  });
});
