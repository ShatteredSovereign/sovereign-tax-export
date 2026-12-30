import { describe, expect, it } from "vitest";
import { assembleTaxSummary } from "../src/intake/assemble.js";
import { filledAccountCount, isBlankAccount, withoutBlankAccounts } from "../src/intake/blank-row.js";
import { buildScheduleSummary, returnUsesCapitalSchedules } from "../src/intake/schedules.js";
import { reviewIntakeAccounts } from "../src/intake/review.js";
import {
  dispositionFromUnknown,
  form1041FromUnknown,
  form990FromUnknown,
  k1FromUnknown,
} from "../src/ui/extras.js";
import { importWorkspaceK1, produceK1Package } from "../src/ui/k1-workspace.js";
import { workspaceCss } from "../src/ui/page-css.js";
import { workspaceCoreHasTotals } from "../src/ui/page-js.js";
import { workspaceExtrasReady } from "../src/ui/page-js-extras.js";
import { createWorkspaceSession } from "../src/ui/session.js";
import { TaxExportError } from "../src/errors.js";

describe("workspace extras, blank rows, and schedules", () => {
  it("builds workspace styles and scripts with readable totals", () => {
    expect(workspaceCss()).toContain("scrollbar-color:#c9b89a #f6f1e7");
    expect(workspaceCoreHasTotals()).toBe(true);
    expect(workspaceExtrasReady()).toBe(true);
  });

  it("drops fully blank mapping rows and keeps partial rows", () => {
    const blank = {
      accountNumber: "",
      accountName: "",
      accountClass: "X" as const,
      debitCents: "0",
      creditCents: "0",
      category: "",
    };
    expect(isBlankAccount(blank)).toBe(true);
    expect(withoutBlankAccounts([blank])).toEqual([]);
    expect(filledAccountCount([blank])).toBe(0);
    expect(reviewIntakeAccounts([blank])[0]?.message).toMatch(/Add accounts/);
    expect(isBlankAccount({ ...blank, accountName: "Cash" })).toBe(false);
  });

  it("parses capital sales, K-1 partners, and Form 990/1041 completeness", () => {
    expect(dispositionFromUnknown({ description: "" }, 0)).toBeNull();
    expect(dispositionFromUnknown({
      description: "Lot 4",
      dateAcquired: "2024-02-01",
      dateSold: "2026-03-01",
      term: "long-term",
      proceeds: "1,200.00",
      costBasis: "800.00",
    }, 0)?.proceedsCents).toBe("120000");
    expect(() => dispositionFromUnknown("bad", 0)).toThrow(TaxExportError);
    expect(k1FromUnknown({ recipientName: "" }, "1065", 0)).toBeNull();
    expect(k1FromUnknown({ recipientName: "Pat" }, "1120", 0)).toBeNull();
    expect(k1FromUnknown({
      recipientName: "Pat",
      ownershipPercent: "100.00",
      ordinaryIncome: "50.00",
      distributions: "10.00",
      guaranteedPayments: "5.00",
    }, "1065", 0)?.guaranteedPaymentsCents).toBe("500");
    expect(() => k1FromUnknown("bad", "1065", 0)).toThrow(TaxExportError);
    expect(form990FromUnknown({})).toBeUndefined();
    expect(form990FromUnknown({ programServices: "10.00" })?.totalFunctionalExpensesCents).toBe("1000");
    expect(form1041FromUnknown({})).toBeUndefined();
    expect(form1041FromUnknown({ entityKind: "estate", adjustedTotalIncome: "25.00" })?.exemptionCents).toBe("60000");
    expect(form1041FromUnknown({ entityKind: "simple-trust", adjustedTaxExemptInterest: "1.00" })?.exemptionCents).toBe("30000");
    expect(form1041FromUnknown({ entityKind: "complex-trust", adjustedTotalIncome: "1.00" })?.exemptionCents).toBe("10000");
    expect(form990FromUnknown("bad")).toBeUndefined();
    expect(form1041FromUnknown(null)).toBeUndefined();
  });

  it("builds Schedule L, M-1, and M-2 only for partnership and corporation returns", () => {
    expect(returnUsesCapitalSchedules("1040-sch-c")).toBe(false);
    const doc = assembleTaxSummary({
      entityName: "Bayou Client LLC",
      taxYear: 2026,
      entityType: "1065",
      accounts: [
        { accountNumber: "1000", accountName: "Cash", accountClass: "A", debitCents: "500000", creditCents: "0", category: "balance_sheet.cash" },
        { accountNumber: "3000", accountName: "Capital", accountClass: "E", debitCents: "0", creditCents: "200000", category: "balance_sheet.equity" },
        { accountNumber: "3100", accountName: "Beginning capital", accountClass: "E", debitCents: "0", creditCents: "0", category: "schedule_m2.beginning_capital" },
        { accountNumber: "4000", accountName: "Sales", accountClass: "R", debitCents: "0", creditCents: "400000", category: "income_statement.revenue" },
        { accountNumber: "6000", accountName: "Rent", accountClass: "X", debitCents: "100000", creditCents: "0", category: "expense.rent" },
      ],
    });
    const lines = buildScheduleSummary(doc, "1065");
    expect(lines.some((row) => row.schedule === "L" && row.label === "Total assets")).toBe(true);
    expect(lines.some((row) => row.schedule === "M-1")).toBe(true);
    expect(lines.some((row) => row.schedule === "M-2")).toBe(true);
    expect(buildScheduleSummary(doc, "1040-sch-e")).toEqual([]);
  });

  it("imports and exports a workspace K-1 package", () => {
    const session = createWorkspaceSession();
    expect(importWorkspaceK1(session, "tb.csv", new TextEncoder().encode("Account,Name\n1000,Cash\n"))).toBe(false);
    expect(importWorkspaceK1(session, "summary.json", new TextEncoder().encode('{"schemaVersion":"1.0"}'))).toBe(false);
    const csv = [
      "formType,entityName,taxYear,recipientName,tinLast4,ownershipPercent,profitPercent,lossPercent,capitalPercent,boxCode,amountCents",
      "1065,Bayou Partners LLC,2026,__SCHEDULE_K__,,100.00,,,,1,200000",
      "1065,Bayou Partners LLC,2026,Alice Partner,1111,100.00,100.00,100.00,100.00,1,200000",
    ].join("\n");
    expect(importWorkspaceK1(session, "k1.csv", new TextEncoder().encode(csv))).toBe(true);
    expect(session.k1Partners).toHaveLength(1);
    const produced = produceK1Package(session);
    expect(produced.fileName).toBe("2026-1065-k1.csv");
    expect(Buffer.from(produced.bytes).toString("utf8")).toContain("Alice Partner");
    session.k1Partners = [];
    expect(() => produceK1Package(session)).toThrow(TaxExportError);
    const scorp = createWorkspaceSession();
    scorp.entityType = "1120s";
    scorp.k1Partners = [{
      formType: "1120-S",
      recipientName: "Sam Shareholder",
      ownershipPercent: "100.00",
      ordinaryBusinessIncomeCents: "150000",
      distributionsCents: "25000",
    }];
    expect(Buffer.from(produceK1Package(scorp).bytes).toString("utf8")).toContain("16d");
    const estate = createWorkspaceSession();
    estate.entityType = "1041";
    estate.entityName = "Bayou Estate";
    const json = JSON.stringify({
      schemaVersion: "1.0",
      formType: "1041",
      taxYear: 2026,
      entityName: "Bayou Estate",
      scheduleK: { "6": "10000" },
      partners: [{ recipientName: "Heir", ownershipPercent: "100.00", boxes: { "6": "10000" } }],
    });
    expect(importWorkspaceK1(estate, "estate.json", new TextEncoder().encode(json))).toBe(true);
    expect(estate.k1Partners[0]?.ordinaryBusinessIncomeCents).toBe("10000");
    const paid = createWorkspaceSession();
    paid.entityName = "Bayou Partners LLC";
    paid.k1Partners = [{
      formType: "1065",
      recipientName: "Alice Partner",
      ownershipPercent: "100.00",
      ordinaryBusinessIncomeCents: "200000",
      distributionsCents: "50000",
      guaranteedPaymentsCents: "40000",
    }];
    expect(Buffer.from(produceK1Package(paid).bytes).toString("utf8")).toContain("4c");
  });
});
