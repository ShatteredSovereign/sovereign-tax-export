import { describe, expect, it } from "vitest";
import {
  canonicalize,
  sealTaxSummary,
  TaxExportError,
  validateTaxSummary,
  verifyTaxSummarySeal,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

describe("canonicalize & seal verification", () => {
  it("produces deterministic RFC 8785 canonical JSON with sorted keys", () => {
    const a = canonicalize({ b: 2, a: 1, nested: { z: true, y: null, x: -0 } });
    const b = canonicalize({ nested: { x: 0, y: null, z: true }, a: 1, b: 2 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":1,"b":2,"nested":{"x":0,"y":null,"z":true}}');
  });

  it("rejects floats, undefined, class instances, functions, and deep nesting", () => {
    expect(() => canonicalize(1.5)).toThrow(TaxExportError);
    expect(() => canonicalize({ a: undefined })).toThrow(TaxExportError);
    expect(() => canonicalize(new Date())).toThrow(TaxExportError);
    expect(() => canonicalize(() => 1)).toThrow(TaxExportError);
    let deep: unknown = 1;
    for (let i = 0; i < 70; i += 1) deep = { child: deep };
    expect(() => canonicalize(deep)).toThrow(TaxExportError);
  });

  it("seals and verifies TaxSummaryJson v1.0 and catches tampering", () => {
    const doc = makeSampleTaxSummary();
    expect(verifyTaxSummarySeal(doc)).toBe(true);
    const tampered = { ...doc, currency: "EUR" };
    expect(verifyTaxSummarySeal(tampered)).toBe(false);
    expect(verifyTaxSummarySeal({ ...doc, integrity: { algorithm: "sha256", canonicalization: "rfc8785", sha256: "not-hex" } })).toBe(false);
  });
});

  it("covers an own __proto__ key in the seal and never throws on it (FM-014)", () => {
    const doc = makeSampleTaxSummary();
    const withPrimitive = JSON.parse(
      JSON.stringify(doc).replace(/}$/, ',"__proto__":"s"}'),
    ) as typeof doc;
    expect(Object.prototype.hasOwnProperty.call(withPrimitive, "__proto__")).toBe(true);
    expect(verifyTaxSummarySeal(withPrimitive)).toBe(false);

    const withObject = JSON.parse(
      JSON.stringify(doc).replace(/}$/, ',"__proto__":{"zz":1}}'),
    ) as typeof doc;
    expect(() => verifyTaxSummarySeal(withObject)).not.toThrow();
    expect(verifyTaxSummarySeal(withObject)).toBe(false);

    const resealed = sealTaxSummary(withPrimitive);
    expect(verifyTaxSummarySeal(resealed)).toBe(true);
    const strippedBack = JSON.parse(JSON.stringify(resealed)) as Record<string, unknown>;
    delete strippedBack["__proto__"];
    expect(verifyTaxSummarySeal(strippedBack as unknown as typeof doc)).toBe(false);
    expect(({} as Record<string, unknown>)["zz"]).toBeUndefined();
  });

describe("validateTaxSummary", () => {
  it("validates a sealed balanced TaxSummaryJson v1.0", () => {
    const doc = makeSampleTaxSummary();
    const res = validateTaxSummary(doc, { verifySeal: true });
    expect(res.valid).toBe(true);
    expect(res.sealPresent).toBe(true);
    expect(res.sealVerified).toBe(true);
    expect(res.balanced).toBe(true);
    expect(res.imbalanceCents).toBe(0n);
    expect(res.rollupCount).toBe(6);
    expect(res.accountCount).toBe(6);
    expect(res.dispositionCount).toBe(2);
    expect(res.form1099Count).toBe(2);
  });

  it("rejects unsealed documents by default, and accepts them when allowUnsealed is true", () => {
    const doc = makeSampleTaxSummary();
    const { integrity: _removed, ...unsealed } = doc;
    expect(_removed).toBeDefined();
    expect(() => validateTaxSummary(unsealed)).toThrow(/missing its RFC 8785/i);
    expect(() => validateTaxSummary(unsealed, { verifySeal: true, allowUnsealed: true })).toThrow(/missing/i);
    const ok = validateTaxSummary(unsealed, { allowUnsealed: true });
    expect(ok.sealPresent).toBe(false);
    expect(ok.sealVerified).toBe(false);
  });

  it("enforces penny-tolerance balance checks (0n vs 1n vs >1n)", () => {
    const doc = makeSampleTaxSummary();
    const imbalancedRollups = doc.rollups.map((r, i) =>
      i === 0
        ? {
            ...r,
            debitCents: "11000001",
            netBalanceCents: "11000001",
            accounts: r.accounts.map((a) => ({ ...a, debitCents: "11000001", netBalanceCents: "11000001" })),
          }
        : r,
    );
    const oneCentOff = sealTaxSummary({
      ...doc,
      totals: { ...doc.totals, totalDebitCents: "15000001" },
      rollups: imbalancedRollups,
    });
    expect(() => validateTaxSummary(oneCentOff)).toThrow(/out of balance/i);
    const allowed = validateTaxSummary(oneCentOff, { maxImbalanceCents: 1n });
    expect(allowed.balanced).toBe(false);
    expect(allowed.imbalanceCents).toBe(1n);
    expect(() => validateTaxSummary(oneCentOff, { maxImbalanceCents: 2n })).toThrow(/between 0n and 1n/i);
  });

  it("rejects malformed schemas, date inversions, and tie-out mismatches", () => {
    const doc = makeSampleTaxSummary();
    expect(() => validateTaxSummary(null)).toThrow(TaxExportError);
    expect(() => validateTaxSummary({ ...doc, schemaVersion: "2.0" })).toThrow(/schemaVersion/i);
    expect(() => validateTaxSummary({ ...doc, period: { startDate: "2026-12-31", endDate: "2026-01-01" } })).toThrow(/startDate/i);
    expect(() => validateTaxSummary({ ...doc, taxYear: 1800 })).toThrow(/taxYear/i);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({ ...doc, totals: { ...doc.totals, netIncomeCents: "1" } }),
      ),
    ).toThrow(/netIncomeCents/i);
  });
});
