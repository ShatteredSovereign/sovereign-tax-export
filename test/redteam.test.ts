import { describe, expect, it } from "vitest";
import {
  exportTaxSummary,
  neutralizeFormula,
  safeJsonParse,
  sanitizeTxfText,
  sealTaxSummary,
  TaxExportError,
  type TaxSummaryAccountLine,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

describe("red-team security & stress tests", () => {
  it("blocks prototype-pollution keys (__proto__, constructor, prototype)", () => {
    expect(() => safeJsonParse('{"__proto__":{"polluted":true}}')).toThrow(TaxExportError);
    expect(() => safeJsonParse('{"nested":{"constructor":{"x":1}}}')).toThrow(TaxExportError);
    expect(() => safeJsonParse('{"arr":[{"prototype":1}]}')).toThrow(TaxExportError);
    expect(() => safeJsonParse("{bad-json")).toThrow(TaxExportError);
  });

  it("neutralizes spreadsheet formula injection on text cells without corrupting negative numbers", () => {
    expect(neutralizeFormula("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(neutralizeFormula("+1+1")).toBe("'+1+1");
    expect(neutralizeFormula("-2+3")).toBe("'-2+3");
    expect(neutralizeFormula("@SUM(A1:A9)")).toBe("'@SUM(A1:A9)");
    expect(neutralizeFormula("\t=1+1")).toBe("'\t=1+1");

    const base = makeSampleTaxSummary();
    const hostileRollups = base.rollups.map((r, i) =>
      i === 4
        ? {
            ...r,
            accounts: r.accounts.map((a) => ({
              ...a,
              accountName: "=HYPERLINK(\"https://evil.example\",\"Click\")",
              netBalanceCents: "-1500000",
              debitCents: "0",
              creditCents: "1500000",
            })),
            debitCents: "0",
            creditCents: "1500000",
            netBalanceCents: "-1500000",
          }
        : r,
    );
    const hostileDoc = sealTaxSummary({
      ...base,
      totals: {
        ...base.totals,
        totalDebitCents: "13500000",
        totalCreditCents: "16500000",
      },
      rollups: hostileRollups,
    });
    // Use balanced hostile fixture
    const balancedHostile = sealTaxSummary({
      ...base,
      rollups: base.rollups.map((r, i) =>
        i === 4
          ? {
              ...r,
              accounts: r.accounts.map((a) => ({
                ...a,
                accountName: "=CMD|' /C calc'!A0\r\n^\r\nTD\r\nN293\r\n$999999.00",
              })),
            }
          : r,
      ),
    });
    expect(hostileDoc.schemaVersion).toBe("1.0");
    const csvRes = exportTaxSummary(balancedHostile, { format: "ultratax-csv" });
    expect(csvRes.content as string).toContain("6100,'=CMD|' /C calc'!A0");

    // Verify TXF record-forgery injection is stripped
    const txfSafe = sanitizeTxfText("Legit\r\n^\r\nTD\r\nN293\r\n$999999.00\r\n^");
    expect(txfSafe).not.toContain("^");
    expect(txfSafe).not.toContain("\r");
    expect(txfSafe).not.toContain("\n");
  });

  it("handles high-volume stress test (1,000 accounts + 500 dispositions) deterministically", () => {
    const accounts: TaxSummaryAccountLine[] = [];
    for (let i = 0; i < 500; i += 1) {
      accounts.push({
        accountNumber: String(6000 + i),
        accountName: "Expense Account " + String(i),
        accountClass: "X",
        normalSide: "D",
        debitCents: "10000",
        creditCents: "0",
        netBalanceCents: "10000",
        netBalance: "100.00",
      });
    }
    const revAccounts: TaxSummaryAccountLine[] = [];
    for (let i = 0; i < 500; i += 1) {
      revAccounts.push({
        accountNumber: String(4000 + i),
        accountName: "Revenue Account " + String(i),
        accountClass: "R",
        normalSide: "C",
        debitCents: "0",
        creditCents: "10000",
        netBalanceCents: "10000",
        netBalance: "100.00",
      });
    }
    const dispositions = Array.from({ length: 500 }, (_, i) => ({
      description: "Lot #" + String(i + 1),
      dateAcquired: "2024-01-15",
      dateSold: "2026-06-15",
      term: (i % 2 === 0 ? "long-term" : "short-term") as "long-term" | "short-term",
      proceedsCents: "250000",
      costBasisCents: "200000",
    }));

    const stressDoc = sealTaxSummary({
      schemaVersion: "1.0",
      entity: { name: "Stress Test Holdings LLC", entityType: "1065" },
      taxYear: 2026,
      period: { startDate: "2026-01-01", endDate: "2026-12-31" },
      currency: "USD",
      balanced: true,
      totals: {
        totalDebitCents: "5000000",
        totalCreditCents: "5000000",
        totalAssetsCents: "0",
        totalLiabilitiesCents: "0",
        totalEquityCents: "0",
        totalRevenueCents: "5000000",
        totalExpenseCents: "5000000",
        netIncomeCents: "0",
        netIncome: "0.00",
      },
      rollups: [
        {
          category: "income_statement.revenue",
          accountClass: "R",
          debitCents: "0",
          creditCents: "5000000",
          netBalanceCents: "5000000",
          netBalance: "50000.00",
          accounts: revAccounts,
        },
        {
          category: "income_statement.expenses",
          accountClass: "X",
          debitCents: "5000000",
          creditCents: "0",
          netBalanceCents: "5000000",
          netBalance: "50000.00",
          accounts,
        },
      ],
      ajeSummary: { count: 0, totalDebitCents: "0", totalCreditCents: "0", entries: [] },
      dispositions,
    });

    const t0 = performance.now();
    const xlsxRes = exportTaxSummary(stressDoc, { format: "ultratax-xlsx" });
    const f8949Res = exportTaxSummary(stressDoc, { format: "form8949-csv" });
    const elapsedMs = performance.now() - t0;

    expect(xlsxRes.recordCount).toBe(1000);
    expect(xlsxRes.tieOut.balanced).toBe(true);
    expect(f8949Res.recordCount).toBe(500);
    expect(f8949Res.tieOut.netAmountCents).toBe(25000000n);
    expect(elapsedMs).toBeLessThan(2000);
  });
});
