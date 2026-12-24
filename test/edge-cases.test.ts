import { describe, expect, it } from "vitest";
import {
  absBigInt,
  assertSafeObjectKeys,
  escapeCsvNumeric,
  escapeCsvText,
  exportTaxSummary,
  formatCents,
  PACKAGE_VERSION,
  parseCents,
  resolveTaxLine,
  runCheckUpdate,
  runCli,
  sealTaxSummary,
  TaxExportError,
  validateTaxSummary,
  verifyTaxSummarySeal,
  type CliIo,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

function makeIo(files: Record<string, string>, fetchImpl?: CliIo["fetchImpl"]): {
  io: CliIo;
  stdout: string[];
  stderr: string[];
} {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    io: {
      isInteractive: false,
      writeStdout: (d) => {
        stdout.push(typeof d === "string" ? d : Buffer.from(d).toString("base64"));
      },
      writeStderr: (t) => {
        stderr.push(t);
      },
      readTextFile: (p) => {
        const v = files[p];
        if (v === undefined) throw new Error("missing " + p);
        return v;
      },
      writeFile: () => undefined,
      ...(fetchImpl !== undefined ? { fetchImpl } : {}),
    },
  };
}

describe("edge-case coverage for sanitize, canonical, validate, adapters, and CLI", () => {
  it("covers sanitize edge cases: depth cap, CSV quoting, negative cents, parseCents errors", () => {
    let deep: unknown = "leaf";
    for (let i = 0; i < 66; i += 1) deep = { child: deep };
    expect(() => assertSafeObjectKeys(deep)).toThrow(TaxExportError);
    expect(escapeCsvText('Acme, "LLC"')).toBe('"Acme, ""LLC"""');
    expect(escapeCsvNumeric('1,234.56')).toBe('"1,234.56"');
    expect(formatCents(-125050n)).toBe("-1250.50");
    expect(absBigInt(-5n)).toBe(5n);
    expect(absBigInt(5n)).toBe(5n);
    expect(() => parseCents("12.34", "amt")).toThrow(TaxExportError);
  });

  it("covers seal malformed algorithm/non-object integrity", () => {
    const doc = makeSampleTaxSummary();
    const { integrity: _drop, ...noSeal } = doc;
    expect(_drop).toBeDefined();
    expect(verifyTaxSummarySeal(noSeal)).toBe(false);
    expect(
      verifyTaxSummarySeal({
        ...doc,
        integrity: { algorithm: "md5" as "sha256", canonicalization: "rfc8785", sha256: "a".repeat(64) },
      }),
    ).toBe(false);
  });

  it("covers validateTaxSummary schema & tie-out error branches", () => {
    const doc = makeSampleTaxSummary();
    expect(() => validateTaxSummary({ ...doc, entity: null })).toThrow(/entity/);
    expect(() => validateTaxSummary({ ...doc, period: null })).toThrow(/period/);
    expect(() => validateTaxSummary({ ...doc, period: { startDate: "bad", endDate: "2026-12-31" } })).toThrow(/YYYY-MM-DD/);
    expect(() => validateTaxSummary({ ...doc, currency: "" })).toThrow(/currency/);
    expect(() => validateTaxSummary({ ...doc, totals: null })).toThrow(/requires totals/);
    expect(() =>
      validateTaxSummary(sealTaxSummary({ ...doc, dispositions: "bad" as unknown as [] })),
    ).toThrow(/dispositions/);
    expect(() =>
      validateTaxSummary(sealTaxSummary({ ...doc, dispositions: [null as unknown as never] })),
    ).toThrow(/dispositions\[0\]/);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          dispositions: [
            {
              description: "X",
              dateAcquired: "2026-01-01",
              dateSold: "2026-02-01",
              term: "invalid" as "short-term",
              proceedsCents: "100",
              costBasisCents: "50",
            },
          ],
        }),
      ),
    ).toThrow(/term/);
    expect(() =>
      validateTaxSummary(sealTaxSummary({ ...doc, form1099s: "bad" as unknown as [] })),
    ).toThrow(/form1099s/);
    expect(() =>
      validateTaxSummary(sealTaxSummary({ ...doc, form1099s: [null as unknown as never] })),
    ).toThrow(/form1099s\[0\]/);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          form1099s: [
            {
              formType: "1099-INT" as "1099-NEC",
              recipientName: "Bank",
              boxCode: "1",
              amountCents: "100",
            },
          ],
        }),
      ),
    ).toThrow(/formType/);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          form1099s: [
            {
              formType: "1099-NEC",
              recipientName: "Contractor",
              boxCode: "1",
              amountCents: "100000",
              federalTaxWithheldCents: "10000",
            },
          ],
        }),
      ),
    ).not.toThrow();

    // Account line & rollup tie-out mismatch
    const badRollup = doc.rollups.map((r, i) =>
      i === 0 ? { ...r, debitCents: "999" } : r,
    );
    expect(() => validateTaxSummary(sealTaxSummary({ ...doc, rollups: badRollup }))).toThrow(/tie out/);

    // Totals block mismatch vs rollup totals
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({ ...doc, totals: { ...doc.totals, totalDebitCents: "15000001" } }),
      ),
    ).toThrow(/do not match totals/);

    // Invalid accountClass / normalSide / non-array accounts / non-string cents
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          rollups: [{ ...doc.rollups[0] ?? ({} as never), accountClass: "Z" as "A" }],
        }),
      ),
    ).toThrow(/accountClass/);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          rollups: [{ ...doc.rollups[0] ?? ({} as never), accounts: "bad" as unknown as [] }],
        }),
      ),
    ).toThrow(/accounts/);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          rollups: [
            {
              ...doc.rollups[0] ?? ({} as never),
              accounts: [{ ...doc.rollups[0]?.accounts[0] ?? ({} as never), accountClass: "Z" as "A" }],
            },
          ],
        }),
      ),
    ).toThrow(/accountClass/);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          rollups: [
            {
              ...doc.rollups[0] ?? ({} as never),
              accounts: [{ ...doc.rollups[0]?.accounts[0] ?? ({} as never), normalSide: "X" as "D" }],
            },
          ],
        }),
      ),
    ).toThrow(/normalSide/);
    expect(() =>
      validateTaxSummary(
        sealTaxSummary({
          ...doc,
          rollups: [
            {
              ...doc.rollups[0] ?? ({} as never),
              debitCents: 123 as unknown as string,
            },
          ],
        }),
      ),
    ).toThrow(/integer-cent string/);
  });

  it("covers unmapped categories across TXF, CSV suites, XLSX, and 1120s/1065 fallbacks", () => {
    const doc = makeSampleTaxSummary();
    const withUnmapped = sealTaxSummary({
      ...doc,
      rollups: doc.rollups.map((r, i) =>
        i === 5 ? { ...r, category: "custom.mystery_expense" } : r,
      ),
      form1099s: [
        ...(doc.form1099s ?? []),
        { formType: "1099-MISC", recipientName: "Unknown Box", boxCode: "99", amountCents: "500" },
      ],
    });
    const txf = exportTaxSummary(withUnmapped, { format: "txf" });
    expect(txf.unmappedCategories).toEqual(["custom.mystery_expense"]);
    const csv = exportTaxSummary(withUnmapped, { format: "cch-csv" });
    expect(csv.unmappedCategories).toEqual(["custom.mystery_expense"]);
    const xlsx = exportTaxSummary(withUnmapped, { format: "ultratax-xlsx" });
    expect(xlsx.unmappedCategories).toEqual(["custom.mystery_expense"]);
    expect(resolveTaxLine("unknown", "X", 2026, "1120s").irsForm).toBe("1120-S");
    expect(resolveTaxLine("unknown", "X", 2026, "1065").irsForm).toBe("1065");
  });

  it("covers CLI text modes, flags, errors, and non-TaxExportError handling", async () => {
    const sample = JSON.stringify(makeSampleTaxSummary());

    // Export to stdout (no --output, no --json)
    const expStdout = makeIo({ "s.json": sample });
    expect(
      await runCli(
        ["export", "-i", "s.json", "-f", "drake-csv", "--tax-year", "2025", "--entity-type", "1065", "--export-date", "2025-12-31"],
        expStdout.io,
      ),
    ).toBe(0);
    expect(expStdout.stdout.join("")).toContain("Form/Line Code");

    // Export to file (non-json)
    const expFile = makeIo({ "s.json": sample });
    expect(await runCli(["export", "s.json", "-f", "txf", "-o", "out.txf"], expFile.io)).toBe(0);
    expect(expFile.stdout.join("")).toContain("Exported");

    // Validate text mode
    const valText = makeIo({ "s.json": sample });
    expect(await runCli(["validate", "s.json"], valText.io)).toBe(0);
    expect(valText.stdout.join("")).toContain("VALID TaxSummaryJson v1.0");

    // Taxonomy text mode
    const taxText = makeIo({});
    expect(await runCli(["taxonomy"], taxText.io)).toBe(0);
    expect(taxText.stdout.join("")).toContain("IRS Taxonomy 2026");

    // check-update text modes (up-to-date, update-available, error, bad payload)
    const cuUp = makeIo({}, async () => ({ ok: true, status: 200, json: async () => ({ version: PACKAGE_VERSION }) }));
    expect(await runCli(["check-update"], cuUp.io)).toBe(0);
    expect(cuUp.stdout.join("")).toContain("Up to date");

    const cuAvail = makeIo({}, async () => ({ ok: true, status: 200, json: async () => ({ version: "0.2.0" }) }));
    expect(await runCli(["check-update"], cuAvail.io)).toBe(0);
    expect(cuAvail.stdout.join("")).toContain("Update available");

    const cuErr = makeIo({}, async () => ({ ok: false, status: 500, json: async () => ({}) }));
    expect(await runCli(["check-update"], cuErr.io)).toBe(1);
    expect(cuErr.stderr.join("")).toContain("Update check failed");

    const badPayload = await runCheckUpdate(async () => ({ ok: true, status: 200, json: async () => null }));
    expect(badPayload.error).toContain("valid version");

    // CLI usage errors & missing file (non-TaxExportError)
    const badCmd = makeIo({});
    expect(await runCli(["bogus"], badCmd.io)).toBe(1);
    expect(await runCli(["export"], badCmd.io)).toBe(1);
    expect(await runCli(["export", "s.json"], badCmd.io)).toBe(1);
    expect(await runCli(["export", "s.json", "--format"], badCmd.io)).toBe(1);
    expect(await runCli(["export", "s.json", "-f", "form8949-csv", "--term", "bad"], badCmd.io)).toBe(1);
    expect(await runCli(["validate", "missing.json"], badCmd.io)).toBe(1);
    expect(badCmd.stderr.join("")).toContain("missing missing.json");
  });
});
