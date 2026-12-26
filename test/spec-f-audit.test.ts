import { describe, expect, it } from "vitest";
import { validateExtendedTaxSummary } from "../src/validate-extended.js";
import {
  TaxExportError,
  assertEin,
  assertGuaranteedPaymentCrossFoot,
  assertK1CrossFoot,
  assertK1FormType,
  assertSsn,
  assertTin,
  assertTinLast4,
  collectRoundTripDiagnostics,
  computeForm1041DniCents,
  exportTaxSummary,
  getK1BoxCatalog,
  guaranteedPaymentTxfCents,
  importScheduleK1,
  renderTxf,
  resolveK1Box,
  resolveTaxLine,
  sealTaxSummary,
  selectK1TxfEntries,
  statutoryForm1041ExemptionCents,
  validateForm1041Completeness,
  validateForm990Completeness,
  validateTaxSummary,
  type Form1041Completeness,
  type Form990Completeness,
  type ScheduleK1Package,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";
import { makePartnershipK1 } from "./k1-fixtures.js";

function errorCode(err: unknown): string {
  expect(err).toBeInstanceOf(TaxExportError);
  return (err as TaxExportError).code;
}

function catchCode(fn: () => void): string {
  try {
    fn();
    throw new Error("expected TaxExportError");
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "expected TaxExportError") throw err;
    return errorCode(err);
  }
}

const FORM_990_OK: Form990Completeness = {
  programServicesCents: "700000",
  managementGeneralCents: "200000",
  fundraisingCents: "100000",
  totalFunctionalExpensesCents: "1000000",
  netAssetsWithoutDonorRestrictionsCents: "400000",
  netAssetsWithDonorRestrictionsCents: "150000",
  totalNetAssetsCents: "550000",
};

const FORM_1041_OK: Form1041Completeness = {
  entityKind: "estate",
  exemptionCents: "60000",
  adjustedTotalIncomeCents: "500000",
  adjustedTaxExemptInterestCents: "20000",
  scheduleDNetGainCents: "10000",
  scheduleALine4Cents: "0",
  capitalGainsOnScheduleACents: "0",
  capitalLossAdjustmentCents: "0",
  capitalGainAdjustmentCents: "-10000",
  dniCents: "520000",
};

function make1041K1(): ScheduleK1Package {
  return {
    schemaVersion: "1.0",
    formType: "1041",
    taxYear: 2026,
    entityName: "Bayou Family Trust",
    scheduleK: { "1": "100000", "2a": "20000", "2b": "15000" },
    partners: [
      {
        recipientName: "Eve Beneficiary",
        ownershipPercent: "100.00",
        boxes: { "1": "100000", "2a": "20000", "2b": "15000" },
      },
    ],
  };
}

describe("Spec F P0 K-1 box and TXF mapping", () => {
  it("maps 1065 guaranteed payments to TXF 455 only from box 4c and never double-counts 4a/4b/4c", () => {
    expect(resolveK1Box("1065", "4a")?.txfRef).toBe(0);
    expect(resolveK1Box("1065", "4b")?.txfRef).toBe(0);
    expect(resolveK1Box("1065", "4c")?.txfRef).toBe(455);
    const overlapping = selectK1TxfEntries("1065", { "4a": "10000", "4b": "5000", "4c": "15000", "1": "20000" });
    const guaranteed = overlapping.filter((entry) => entry.txfRef === 455);
    expect(guaranteed).toHaveLength(1);
    expect(guaranteed[0]?.amountCents).toBe(15000n);
    expect(overlapping.some((entry) => entry.boxCode === "4a" || entry.boxCode === "4b")).toBe(false);
    expect(guaranteedPaymentTxfCents("1065", { "4a": "10000", "4b": "5000" }, "boxes")).toBe(15000n);
    expect(selectK1TxfEntries("1065", { "4a": "10000", "4b": "5000" }).filter((e) => e.txfRef === 455)).toHaveLength(1);
  });

  it("fails closed when 4a + 4b !== 4c and accepts a matching guaranteed-payment cross-foot", () => {
    expect(() =>
      assertGuaranteedPaymentCrossFoot("1065", { "4a": "10000", "4b": "5000", "4c": "15000" }, "scheduleK"),
    ).not.toThrow();
    expect(
      catchCode(() =>
        assertGuaranteedPaymentCrossFoot("1065", { "4a": "10000", "4b": "5000", "4c": "14000" }, "scheduleK"),
      ),
    ).toBe("K1_CROSSFOOT_MISMATCH");
    const broken = makePartnershipK1({
      scheduleK: { "1": "200000", "4a": "10000", "4b": "5000", "4c": "14000", "19": "50000" },
      partners: [
        { recipientName: "Alice Partner", ownershipPercent: "60.00", boxes: { "1": "120000", "4a": "6000", "4b": "3000", "4c": "9000", "19": "30000" } },
        { recipientName: "Bob Partner", ownershipPercent: "40.00", boxes: { "1": "80000", "4a": "4000", "4b": "2000", "4c": "5000", "19": "20000" } },
      ],
    });
    expect(catchCode(() => assertK1CrossFoot(broken))).toBe("K1_CROSSFOOT_MISMATCH");
  });

  it("keeps Form 1120-S K-1 TXF refs separate from Form 1065 and supports qualified dividends, QBI, and 1041 boxes", () => {
    const refs1065 = new Set(getK1BoxCatalog("1065").map((box) => box.txfRef).filter((ref) => ref !== 0));
    for (const box of getK1BoxCatalog("1120-S")) {
      expect(box.txfRef).toBe(0);
      expect(refs1065.has(box.txfRef)).toBe(false);
    }
    expect(resolveK1Box("1065", "6b")?.description).toContain("Qualified dividends");
    expect(resolveK1Box("1120-S", "5b")?.description).toContain("Qualified dividends");
    expect(resolveK1Box("1065", "20Z")?.description).toContain("199A");
    expect(resolveK1Box("1120-S", "17V")?.description).toContain("199A");
    expect(assertK1FormType("1041")).toBe("1041");
    expect(assertK1FormType("form-1041")).toBe("1041");
    expect(catchCode(() => getK1BoxCatalog("nope" as "1065"))).toBe("MALFORMED_ROW");
    expect(getK1BoxCatalog("1041").length).toBeGreaterThanOrEqual(14);
    expect(resolveK1Box("1041", "2b")?.txfRef).toBe(0);
    expect(selectK1TxfEntries("1120-S", { "1": "150000", "5b": "1000" })).toEqual([]);
    const imported = importScheduleK1(JSON.stringify(make1041K1()), "json");
    expect(imported.formType).toBe("1041");
    expect(imported.partners[0]?.boxes["2b"]).toBe("15000");
  });
});

describe("Spec F P0 TXF silent-skip / false balanced flag", () => {
  it("tracks skipped txfRef 0 lines and refuses balanced:true when non-zero amounts cannot be represented", () => {
    const doc = makeSampleTaxSummary();
    const schC = renderTxf(doc, 2026, "1040-sch-c", "2026-12-31");
    expect(schC.skippedUnmappedCount).toBe(0);
    expect(schC.skippedMemoCount).toBeGreaterThan(0);
    expect(schC.memoLines.some((line) => line.reason === "memo-only" && line.amountCents !== "0")).toBe(true);
    expect(schC.unmappedLines.some((line) => line.reason === "txf-ref-zero")).toBe(false);
    expect(schC.tieOut.balanced).toBe(true);
    expect(schC.tieOut.imbalanceCents).toBe(0n);
    expect(schC.sourceTotalDebitCents).toBe(15000000n);
    expect(schC.sourceTotalCreditCents).toBe(15000000n);
    expect(schC.emittedNetAmountCents).not.toBe(schC.sourceNetAmountCents);

    const form1041 = exportTaxSummary(doc, { format: "txf", taxYear: 2026, entityType: "1041", allowUnsealed: true });
    expect(form1041.tieOut.balanced).toBe(false);
    expect(form1041.skippedUnmappedCount).toBeGreaterThan(0);
    expect((form1041.content as string).includes("N0")).toBe(false);

    const form990 = renderTxf(doc, 2026, "990");
    expect(form990.recordCount).toBeGreaterThan(0);
    expect(form990.tieOut.balanced).toBe(false);

    const partnership = renderTxf(doc, 2026, "1065");
    expect(partnership.skippedUnmappedCount).toBe(0);
    expect(partnership.tieOut.balanced).toBe(true);
    expect(partnership.emittedNetAmountCents).toBe(partnership.sourceNetAmountCents);

    const noSupp = sealTaxSummary({ ...doc, dispositions: [], form1099s: [] });
    const bare = renderTxf(noSupp, 2026, "1065");
    expect(bare.recordCount).toBe(6);

    const zeroMemo = sealTaxSummary({
      ...doc,
      rollups: doc.rollups.map((rollup, idx) =>
        idx === 3
          ? {
              ...rollup,
              debitCents: "0",
              creditCents: "0",
              netBalanceCents: "0",
              netBalance: "0.00",
              accounts: rollup.accounts.map((account) => ({
                ...account,
                debitCents: "0",
                creditCents: "0",
                netBalanceCents: "0",
                netBalance: "0.00",
              })),
            }
          : rollup,
      ),
      totals: {
        ...doc.totals,
        totalDebitCents: "4000000",
        totalAssetsCents: "0",
      },
    });
    const zeroSkip = renderTxf(zeroMemo, 2026, "1041");
    expect(zeroSkip.unmappedLines.some((line) => line.amountCents === "0")).toBe(true);
    expect(zeroSkip.tieOut.balanced).toBe(false);
  });

  it("records unmapped categories and unknown 1099 boxes without claiming a balanced TXF tie-out", () => {
    const doc = makeSampleTaxSummary();
    const withUnmapped = sealTaxSummary({
      ...doc,
      rollups: doc.rollups.map((rollup, idx) =>
        idx === 5 ? { ...rollup, category: "custom.mystery_expense" } : rollup,
      ),
      form1099s: [
        ...(doc.form1099s ?? []),
        { formType: "1099-MISC", recipientName: "Unknown Box", boxCode: "99", amountCents: "500" },
      ],
    });
    const txf = renderTxf(withUnmapped, 2026, "1065");
    expect(txf.unmappedCategories).toContain("custom.mystery_expense");
    expect(txf.unmappedLines.some((line) => line.reason === "unmapped")).toBe(true);
    expect(txf.unmappedLines.some((line) => line.reason === "unmapped-1099")).toBe(true);
    expect(txf.tieOut.balanced).toBe(false);

    const diagnostics = collectRoundTripDiagnostics(doc, {
      format: "txf",
      taxYear: 2026,
      entityType: "1041",
    });
    expect(diagnostics.skippedUnmappedCount).toBeGreaterThan(0);
    expect(diagnostics.passed).toBe(false);
    expect(diagnostics.errors.join(" ")).toContain("TXF v042 cannot represent");
  });
});

describe("Spec F P1 TIN / EIN validation", () => {
  it("accepts canonical EIN/SSN/TIN forms and rejects malformed or all-zero identifiers", () => {
    expect(assertEin("12-3456789", "ein")).toBe("123456789");
    expect(assertEin("123456789", "ein")).toBe("123456789");
    expect(assertSsn("123-45-6789", "ssn")).toBe("123456789");
    expect(assertTin("98-7654321", "tin")).toBe("987654321");
    expect(assertTin("123-45-6789", "tin")).toBe("123456789");
    expect(assertTin("123456789", "tin")).toBe("123456789");
    expect(assertTinLast4("4821", "einLast4")).toBe("4821");

    expect(catchCode(() => assertEin("00-0000000", "ein"))).toBe("INVALID_EIN");
    expect(catchCode(() => assertEin("12345678", "ein"))).toBe("INVALID_EIN");
    expect(catchCode(() => assertEin("12-345678", "ein"))).toBe("INVALID_EIN");
    expect(catchCode(() => assertSsn("000-12-3456", "ssn"))).toBe("INVALID_SSN");
    expect(catchCode(() => assertSsn("666-12-3456", "ssn"))).toBe("INVALID_SSN");
    expect(catchCode(() => assertSsn("900-12-3456", "ssn"))).toBe("INVALID_SSN");
    expect(catchCode(() => assertSsn("123-00-6789", "ssn"))).toBe("INVALID_SSN");
    expect(catchCode(() => assertSsn("123-45-0000", "ssn"))).toBe("INVALID_SSN");
    expect(catchCode(() => assertSsn("12-3456789", "ssn"))).toBe("INVALID_SSN");
    expect(catchCode(() => assertTin("000000000", "tin"))).toBe("INVALID_TIN");
    expect(catchCode(() => assertTin("not-a-tin", "tin"))).toBe("INVALID_TIN");
    expect(catchCode(() => assertTinLast4("0000", "tinLast4"))).toBe("INVALID_TIN_LAST4");
    expect(catchCode(() => assertTinLast4("12", "tinLast4"))).toBe("INVALID_TIN_LAST4");
  });

  it("validates optional TaxSummaryJson EIN/TIN/SSN fields with structured error codes", () => {
    const doc = makeSampleTaxSummary({
      entity: { name: "Acme Advisory LLC", entityType: "1040-sch-c", ein: "12-3456789", einLast4: "6789" },
    });
    expect(validateTaxSummary(doc, { verifySeal: true }).valid).toBe(true);

    const badEin = sealTaxSummary({
      ...makeSampleTaxSummary(),
      entity: { name: "Acme Advisory LLC", ein: "00-0000000" },
    });
    expect(catchCode(() => validateTaxSummary(badEin))).toBe("INVALID_EIN");

    const badSsn = sealTaxSummary({
      ...makeSampleTaxSummary(),
      w2Summaries: [{ employeeName: "Jane Doe", ssn: "000-12-3456", wagesCents: "100" }],
    });
    expect(catchCode(() => validateTaxSummary(badSsn))).toBe("INVALID_SSN");

    const badTin = sealTaxSummary({
      ...makeSampleTaxSummary(),
      form1099s: [{ formType: "1099-NEC", recipientName: "Pat", tin: "bad", boxCode: "1", amountCents: "100" }],
    });
    expect(catchCode(() => validateTaxSummary(badTin))).toBe("INVALID_TIN");
  });
});

describe("Spec F P1 Form 990 and Form 1041 completeness", () => {
  it("ties Form 990 Part IX functional expenses and Part X donor-restriction net assets", () => {
    expect(() => validateForm990Completeness(FORM_990_OK)).not.toThrow();
    const { totalNetAssetsCents: _omit, ...withoutTotal } = FORM_990_OK;
    expect(_omit).toBe("550000");
    expect(() => validateForm990Completeness(withoutTotal)).not.toThrow();
    expect(
      catchCode(() =>
        validateForm990Completeness({ ...FORM_990_OK, totalFunctionalExpensesCents: "999999" }),
      ),
    ).toBe("FORM_990_TIE_OUT");
    expect(
      catchCode(() =>
        validateForm990Completeness({ ...FORM_990_OK, totalNetAssetsCents: "1" }),
      ),
    ).toBe("FORM_990_TIE_OUT");
    expect(resolveTaxLine("expense.program_services", "X", 2026, "990").irsLine).toBe("Part IX Line 25 Col B");
    expect(resolveTaxLine("balance_sheet.net_assets_without_donor_restrictions", "E", 2026, "990").irsLine).toBe(
      "Part X Line 27",
    );
    expect(resolveTaxLine("balance_sheet.net_assets_with_donor_restrictions", "E", 2026, "990").irsLine).toBe(
      "Part X Line 28",
    );

    const tied = sealTaxSummary({ ...makeSampleTaxSummary(), form990: FORM_990_OK });
    expect(validateTaxSummary(tied).valid).toBe(true);
    const broken = sealTaxSummary({
      ...makeSampleTaxSummary(),
      form990: { ...FORM_990_OK, fundraisingCents: "1" },
    });
    expect(catchCode(() => validateTaxSummary(broken))).toBe("FORM_990_TIE_OUT");
  });

  it("computes Form 1041 Schedule B DNI and enforces Line 20 statutory exemptions", () => {
    expect(statutoryForm1041ExemptionCents("complex-trust")).toBe(10000n);
    expect(statutoryForm1041ExemptionCents("simple-trust")).toBe(30000n);
    expect(statutoryForm1041ExemptionCents("estate")).toBe(60000n);
    expect(
      computeForm1041DniCents({
        adjustedTotalIncomeCents: 500000n,
        adjustedTaxExemptInterestCents: 20000n,
        scheduleDNetGainCents: 10000n,
        scheduleALine4Cents: 0n,
        capitalGainsOnScheduleACents: 0n,
        capitalLossAdjustmentCents: 0n,
        capitalGainAdjustmentCents: -10000n,
      }),
    ).toBe(520000n);
    expect(() => validateForm1041Completeness(FORM_1041_OK)).not.toThrow();
    expect(
      catchCode(() => validateForm1041Completeness({ ...FORM_1041_OK, exemptionCents: "10000" })),
    ).toBe("FORM_1041_EXEMPTION");
    expect(
      catchCode(() => validateForm1041Completeness({ ...FORM_1041_OK, dniCents: "1" })),
    ).toBe("FORM_1041_DNI");
    expect(
      catchCode(() =>
        validateForm1041Completeness({ ...FORM_1041_OK, entityKind: "simple-trust", exemptionCents: "60000" }),
      ),
    ).toBe("FORM_1041_EXEMPTION");
    expect(resolveTaxLine("deduction.exemption", "X", 2026, "1041").irsLine).toBe("Line 20");
    expect(resolveTaxLine("income.dni", "R", 2026, "1041").irsLine).toBe("Schedule B Line 8");

    const tied = sealTaxSummary({ ...makeSampleTaxSummary(), form1041: FORM_1041_OK });
    expect(validateTaxSummary(tied).valid).toBe(true);
    const simple = sealTaxSummary({
      ...makeSampleTaxSummary(),
      form1041: { ...FORM_1041_OK, entityKind: "simple-trust", exemptionCents: "30000" },
    });
    expect(validateTaxSummary(simple).valid).toBe(true);
    const complex = sealTaxSummary({
      ...makeSampleTaxSummary(),
      form1041: { ...FORM_1041_OK, entityKind: "complex-trust", exemptionCents: "10000" },
    });
    expect(validateTaxSummary(complex).valid).toBe(true);
  });

  it("rejects malformed Form 990 / 1041 completeness blocks and identifier field types", () => {
    expect(() => validateForm990Completeness(undefined)).not.toThrow();
    expect(catchCode(() => validateForm990Completeness("nope"))).toBe("INVALID_SCHEMA");
    expect(catchCode(() => validateForm990Completeness({ ...FORM_990_OK, programServicesCents: 1 }))).toBe("INVALID_SCHEMA");
    expect(() => validateForm1041Completeness(undefined)).not.toThrow();
    expect(catchCode(() => validateForm1041Completeness([]))).toBe("INVALID_SCHEMA");
    expect(catchCode(() => validateForm1041Completeness({ ...FORM_1041_OK, entityKind: "grantor" }))).toBe("INVALID_SCHEMA");
    expect(catchCode(() => statutoryForm1041ExemptionCents("grantor" as "estate"))).toBe("FORM_1041_EXEMPTION");
    expect(() => validateExtendedTaxSummary({ entity: null })).not.toThrow();
    expect(catchCode(() => validateExtendedTaxSummary({ entity: { name: "X", ein: 12 } }))).toBe("INVALID_SCHEMA");
    expect(guaranteedPaymentTxfCents("1120-S", { "4c": "1" }, "boxes")).toBeUndefined();
    expect(guaranteedPaymentTxfCents("1065", { "1": "1" }, "boxes")).toBeUndefined();
    expect(assertSsn("123456789", "ssn")).toBe("123456789");

    const badEinType = sealTaxSummary({
      ...makeSampleTaxSummary(),
      entity: { name: "Acme Advisory LLC", ein: "" },
    });
    expect(catchCode(() => validateTaxSummary(badEinType))).toBe("INVALID_SCHEMA");
  });
});
