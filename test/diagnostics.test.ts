import { describe, expect, it } from "vitest";
import {
  TaxExportError,
  collectRoundTripDiagnostics,
  exportTaxSummary,
  runCli,
  sealTaxSummary,
  truncateField,
  type CliIo,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";
import { makePartnershipK1 } from "./k1-fixtures.js";

function makeIo(files: Record<string, string>): { io: CliIo; stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    io: {
      isInteractive: false,
      writeStdout: (d) => {
        stdout.push(typeof d === "string" ? d : Buffer.from(d).toString("utf8"));
      },
      writeStderr: (t) => {
        stderr.push(t);
      },
      readTextFile: (p) => {
        const found = files[p];
        if (found === undefined) throw new Error("ENOENT");
        return found;
      },
      writeFile: () => undefined,
    },
  };
}

describe("round-trip diagnostics", () => {
  it("reports unmapped accounts, balance-sheet tie-out, and truncation warnings", () => {
    const base = makeSampleTaxSummary();
    const unsigned = {
      ...base,
      rollups: [
        ...base.rollups,
        {
          category: "custom.unmapped_bucket",
          accountClass: "X" as const,
          debitCents: "100",
          creditCents: "0",
          netBalanceCents: "100",
          netBalance: "1.00",
          accounts: [
            {
              accountNumber: "6999-LONG-ACCOUNT-NUMBER",
              accountName: "A very long unmapped expense description that exceeds Drake width",
              accountClass: "X" as const,
              normalSide: "D" as const,
              debitCents: "100",
              creditCents: "0",
              netBalanceCents: "100",
              netBalance: "1.00",
            },
          ],
        },
      ],
      totals: {
        ...base.totals,
        totalDebitCents: "15000100",
        totalCreditCents: "15000000",
      },
    };
    expect(() =>
      collectRoundTripDiagnostics(unsigned as typeof base, {
        format: "drake-csv",
        taxYear: 2026,
        entityType: "1040-sch-c",
        allowUnsealed: true,
      }),
    ).toThrow(TaxExportError);

    const balancedUnmapped = sealTaxSummary({
      ...base,
      rollups: unsigned.rollups.map((r, idx) =>
        idx === unsigned.rollups.length - 1
          ? {
              ...r,
              debitCents: "0",
              creditCents: "0",
              netBalanceCents: "0",
              netBalance: "0.00",
              accounts: r.accounts.map((a) => ({
                ...a,
                debitCents: "0",
                creditCents: "0",
                netBalanceCents: "0",
                netBalance: "0.00",
              })),
            }
          : r,
      ),
    });
    const report = collectRoundTripDiagnostics(balancedUnmapped, {
      format: "drake-csv",
      taxYear: 2026,
      entityType: "1040-sch-c",
    });
    expect(report.unmappedAccounts).toHaveLength(1);
    expect(report.unmappedAccounts[0]?.accountNumber).toBe("6999-LONG-ACCOUNT-NUMBER");
    expect(report.balanceSheet.balanced).toBe(true);
    expect(report.truncatedFields.length).toBeGreaterThan(0);
    expect(truncateField("abcdef", 3)).toBe("abc");

    const exported = exportTaxSummary(balancedUnmapped, {
      format: "drake-csv",
      taxYear: 2026,
      entityType: "1040-sch-c",
    });
    expect(exported.content as string).toContain("6999-LONG-");
    expect(exported.unmappedCategories).toContain("custom.unmapped_bucket");
  });

  it("includes K-1 cross-foot results and fails diagnostics when Schedule L does not tie", () => {
    const doc = makeSampleTaxSummary();
    const ok = collectRoundTripDiagnostics(doc, {
      format: "txf",
      taxYear: 2026,
      entityType: "1065",
      k1Package: makePartnershipK1(),
    });
    expect(ok.k1CrossFoot?.boxesBalanced).toBe(true);
    expect(ok.passed).toBe(true);

    const brokenSheet = sealTaxSummary({
      ...doc,
      totals: { ...doc.totals, totalAssetsCents: "1" },
    });
    const bad = collectRoundTripDiagnostics(brokenSheet, {
      format: "ultratax-csv",
      taxYear: 2026,
      entityType: "1120s",
    });
    expect(bad.passed).toBe(false);
    expect(bad.errors.join(" ")).toContain("Schedule L");
  });

  it("fails closed on malformed TaxSummaryJson rows and rejects unknown diagnose flags", async () => {
    const malformed = { schemaVersion: "1.0", entity: { name: "X" } };
    expect(() =>
      collectRoundTripDiagnostics(malformed as never, {
        format: "txf",
        taxYear: 2026,
        entityType: "1040-sch-c",
        allowUnsealed: true,
      }),
    ).toThrow(TaxExportError);

    const sample = JSON.stringify(makeSampleTaxSummary());
    const help = makeIo({});
    expect(await runCli(["diagnose", "--help"], help.io)).toBe(0);
    expect(help.stdout.join("")).toContain("diagnose");

    const unknown = makeIo({ "summary.json": sample });
    expect(await runCli(["diagnose", "summary.json", "--format", "txf", "--bogus"], unknown.io)).toBe(1);
    expect(unknown.stderr.join("")).toContain("Unknown option for diagnose: --bogus");

    const ok = makeIo({ "summary.json": sample, "k1.json": JSON.stringify(makePartnershipK1()) });
    expect(
      await runCli(
        ["diagnose", "summary.json", "--format", "drake-csv", "--k1", "k1.json", "--json"],
        ok.io,
      ),
    ).toBe(0);
    const parsed = JSON.parse(ok.stdout.join("")) as { unmappedAccounts: unknown[]; k1CrossFoot: { boxesBalanced: boolean } };
    expect(parsed.k1CrossFoot.boxesBalanced).toBe(true);
  });
});
