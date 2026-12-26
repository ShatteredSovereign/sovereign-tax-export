import { describe, expect, it } from "vitest";
import {
  assertDiagnosticsTieOut,
  assertK1FormType,
  collectRoundTripDiagnostics,
  exportScheduleK1,
  getAdapterFieldWidths,
  getK1BoxCatalog,
  getTaxonomy,
  importScheduleK1,
  parseK1Cents,
  parseK1Csv,
  parsePercentTenThousandths,
  runCli,
  sealTaxSummary,
  truncationWarning,
  type CliIo,
} from "../src/index.js";
import { centsToString } from "../src/k1/cents.js";
import { makeSampleTaxSummary } from "./fixtures.js";
import { makePartnershipK1, makeScorpK1 } from "./k1-fixtures.js";

function makeIo(files: Record<string, string>): {
  io: CliIo;
  stdout: string[];
  stderr: string[];
  written: Map<string, string | Uint8Array>;
} {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const written = new Map<string, string | Uint8Array>();
  return {
    stdout,
    stderr,
    written,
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
      writeFile: (p, data) => {
        written.set(p, data);
      },
    },
  };
}

describe("expansion coverage for K-1, diagnostics, and CLI branches", () => {
  it("covers K-1 CSV quoting, aliases, cents, and percent edge cases", () => {
    const quoted = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      '1065,"Bayou, Partners",2026,"Alice ""Ace"" Partner",100.00,1,100',
      "",
    ].join("\n");
    const rows = parseK1Csv(quoted);
    expect(rows[0]?.entityName).toBe("Bayou, Partners");
    expect(rows[0]?.recipientName).toBe('Alice "Ace" Partner');
    expect(() => parseK1Csv("")).toThrow(/empty/);
    expect(() => parseK1Csv("formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents\n")).toThrow(/no data rows/);
    expect(() =>
      parseK1Csv("formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents\n1065,X,2026,A,100.00,1\n"),
    ).toThrow(/column count/);
    expect(() =>
      parseK1Csv('formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents\n1065,"X,2026,A,100.00,1,1\n'),
    ).toThrow(/unclosed quoted field/);
    expect(() =>
      parseK1Csv("formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents\n\n"),
    ).toThrow(/blank rows/);

    expect(assertK1FormType("1120s")).toBe("1120-S");
    expect(assertK1FormType("1120-s")).toBe("1120-S");
    expect(() => assertK1FormType("1040")).toThrow(/1065/);
    expect(getK1BoxCatalog("1120-S").length).toBeGreaterThan(5);
    expect(parseK1Cents(" 42 ", "amt")).toBe(42n);
    expect(centsToString(-5n)).toBe("-5");
    expect(() => parseK1Cents(null, "amt")).toThrow(/integer-cent string/);
    expect(() => parseK1Cents("", "amt")).toThrow(/finite/);
    expect(() => parseK1Cents("-Inf", "amt")).toThrow(/finite/);
    expect(parsePercentTenThousandths("12.5", "pct")).toBe(125000n);
    expect(() => parsePercentTenThousandths("abc", "pct")).toThrow(/percentage/);
    expect(() => parsePercentTenThousandths("100.01", "pct")).toThrow(/exceeds/);
  });

  it("covers malformed JSON K-1 packages and CSV identity mismatches", () => {
    expect(() => importScheduleK1("[]", "json")).toThrow(/plain object/);
    expect(() =>
      importScheduleK1(JSON.stringify({ schemaVersion: "2.0", formType: "1065", taxYear: 2026, entityName: "X", scheduleK: {}, partners: [] }), "json"),
    ).toThrow(/schemaVersion/);
    expect(() =>
      importScheduleK1(
        JSON.stringify({
          schemaVersion: "1.0",
          formType: "1065",
          taxYear: 2026,
          entityName: "X",
          einLast4: "9999",
          scheduleK: { "1": "100" },
          partners: [{ recipientName: "A", ownershipPercent: "100.00", boxes: { "1": "100" }, tinLast4: 12 }],
        }),
        "json",
      ),
    ).toThrow(/must be a string/);
    const withEin = importScheduleK1(
      JSON.stringify({ ...makePartnershipK1(), einLast4: "4821" }),
      "json",
    );
    expect(withEin.einLast4).toBe("4821");

    const mixed = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      "1065,Bayou,2026,__SCHEDULE_K__,100.00,1,100",
      "1120-S,Bayou,2026,Alice,100.00,1,100",
    ].join("\n");
    expect(() => importScheduleK1(mixed, "csv")).toThrow(/mixed formType/);

    const changed = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      "1065,Bayou,2026,__SCHEDULE_K__,100.00,1,100",
      "1065,Bayou,2026,Alice,60.00,1,60",
      "1065,Bayou,2026,Alice,40.00,1,40",
    ].join("\n");
    expect(() => importScheduleK1(changed, "csv")).toThrow(/ownershipPercent changed/);

    expect(() => exportScheduleK1(makeScorpK1(), "xml" as "json")).toThrow(/Unsupported K-1 format/);
    const brokenProfit = makePartnershipK1({
      partners: [
        { recipientName: "Alice Partner", ownershipPercent: "60.00", profitPercent: "50.00", boxes: { "1": "120000", "4c": "24000", "19": "30000" } },
        { recipientName: "Bob Partner", ownershipPercent: "40.00", profitPercent: "40.00", boxes: { "1": "80000", "4c": "16000", "19": "20000" } },
      ],
    });
    expect(() => exportScheduleK1(brokenProfit, "json")).toThrow(/profit percentages/);

    const brokenLoss = makePartnershipK1({
      partners: [
        { recipientName: "Alice Partner", ownershipPercent: "60.00", lossPercent: "50.00", capitalPercent: "50.00", boxes: { "1": "120000", "4c": "24000", "19": "30000" } },
        { recipientName: "Bob Partner", ownershipPercent: "40.00", lossPercent: "40.00", capitalPercent: "40.00", boxes: { "1": "80000", "4c": "16000", "19": "20000" } },
      ],
    });
    expect(() => exportScheduleK1(brokenLoss, "csv")).toThrow(/loss percentages|capital percentages/);

    expect(() =>
      importScheduleK1(JSON.stringify({ ...makePartnershipK1(), entityName: "" }), "json"),
    ).toThrow(/non-empty string/);
    expect(() =>
      importScheduleK1(JSON.stringify({ ...makePartnershipK1(), scheduleK: ["1"] }), "json"),
    ).toThrow(/must be an object/);
    expect(() =>
      importScheduleK1(JSON.stringify({ ...makePartnershipK1(), partners: ["x"] }), "json"),
    ).toThrow(/must be an object/);
    expect(() =>
      importScheduleK1(JSON.stringify({ ...makePartnershipK1(), partners: [] }), "json"),
    ).toThrow(/non-empty array/);

    const onlyK = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      "1065,Bayou,2026,__SCHEDULE_K__,100.00,1,100",
    ].join("\n");
    expect(() => importScheduleK1(onlyK, "csv")).toThrow(/no partner/);

    const mixedName = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      "1065,Bayou,2026,__SCHEDULE_K__,100.00,1,100",
      "1065,Other,2026,Alice,100.00,1,100",
    ].join("\n");
    expect(() => importScheduleK1(mixedName, "csv")).toThrow(/mixed entityName/);

    const mixedYear = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      "1065,Bayou,2026,__SCHEDULE_K__,100.00,1,100",
      "1065,Bayou,2025,Alice,100.00,1,100",
    ].join("\n");
    expect(() => importScheduleK1(mixedYear, "csv")).toThrow(/mixed taxYear/);

    const missingBox = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      "1065,Bayou,2026,__SCHEDULE_K__,100.00,1,100",
      "1065,Bayou,2026,Alice,100.00,,100",
    ].join("\n");
    expect(() => importScheduleK1(missingBox, "csv")).toThrow(/required/);

    const unknownBox = [
      "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents",
      "1065,Bayou,2026,__SCHEDULE_K__,100.00,1,100",
      "1065,Bayou,2026,Alice,100.00,99,100",
    ].join("\n");
    expect(() => importScheduleK1(unknownBox, "csv")).toThrow(/unknown box/);
  });

  it("covers diagnostics tie-out helpers, truncation, and CLI text/json paths", async () => {
    const doc = makeSampleTaxSummary();
    const report = collectRoundTripDiagnostics(doc, {
      format: "txf",
      taxYear: 2026,
      entityType: "1065",
      verifySeal: true,
    });
    expect(() => assertDiagnosticsTieOut(report)).not.toThrow();
    const schCTxf = collectRoundTripDiagnostics(doc, {
      format: "txf",
      taxYear: 2026,
      entityType: "1040-sch-c",
      verifySeal: true,
    });
    expect(schCTxf.passed).toBe(false);
    expect(schCTxf.skippedUnmappedCount).toBeGreaterThan(0);

    const broken = sealTaxSummary({ ...doc, totals: { ...doc.totals, totalAssetsCents: "1" } });
    const bad = collectRoundTripDiagnostics(broken, {
      format: "cch-csv",
      taxYear: 2026,
      entityType: "1041",
      k1Package: makePartnershipK1({
        partners: [
          { recipientName: "Alice Partner", ownershipPercent: "60.00", lossPercent: "10.00", capitalPercent: "10.00", boxes: { "1": "120000", "4c": "24000", "19": "30000" } },
          { recipientName: "Bob Partner", ownershipPercent: "40.00", lossPercent: "10.00", capitalPercent: "10.00", boxes: { "1": "80000", "4c": "16000", "19": "20000" } },
        ],
      }),
    });
    expect(bad.passed).toBe(false);
    expect(() => assertDiagnosticsTieOut(bad)).toThrow(/diagnostics failed/);

    const longPayee = sealTaxSummary({
      ...doc,
      form1099s: [{ formType: "1099-NEC", recipientName: "Very Long Payee Name That Exceeds Drake Width Limit", boxCode: "1", amountCents: "100" }],
    });
    const trunc = collectRoundTripDiagnostics(longPayee, { format: "drake-csv", taxYear: 2026, entityType: "990" });
    expect(trunc.truncatedFields.some((w) => w.field === "payee")).toBe(true);
    expect(getAdapterFieldWidths("lacerte-csv").accountNumber).toBe(10);
    expect(truncationWarning("txf", "description", "short", 80)).toBeUndefined();

    const sample = JSON.stringify(doc);
    const missing = makeIo({});
    expect(await runCli(["k1-import"], missing.io)).toBe(1);
    expect(missing.stderr.join("")).toContain("Missing input file path");

    const inferFail = makeIo({ "k1.txt": "{}" });
    expect(await runCli(["k1-import", "k1.txt"], inferFail.io)).toBe(1);
    expect(inferFail.stderr.join("")).toContain("Cannot infer K-1 format");

    const badFmt = makeIo({ "k1.json": JSON.stringify(makePartnershipK1()) });
    expect(await runCli(["k1-export", "k1.json", "--format", "xml"], badFmt.io)).toBe(1);

    const noFmt = makeIo({ "summary.json": sample });
    expect(await runCli(["diagnose", "summary.json"], noFmt.io)).toBe(1);

    const text = makeIo({ "summary.json": sample });
    expect(await runCli(["diagnose", "summary.json", "--format", "ultratax-csv", "--tax-year", "2026", "--entity-type", "1040-sch-f"], text.io)).toBe(0);
    expect(text.stdout.join("")).toContain("Round-trip diagnostics");

    const failDiag = makeIo({ "summary.json": JSON.stringify(broken) });
    expect(await runCli(["diagnose", "summary.json", "--format", "txf"], failDiag.io)).toBe(1);

    const k1json = JSON.stringify(makePartnershipK1());
    const expJson = makeIo({ "k1.json": k1json });
    expect(await runCli(["k1-export", "k1.json", "--format", "json", "--json"], expJson.io)).toBe(0);
    expect(JSON.parse(expJson.stdout.join("")).partnerCount).toBe(2);

    const expStdout = makeIo({ "k1.json": k1json });
    expect(await runCli(["k1-export", "k1.json", "--format", "csv"], expStdout.io)).toBe(0);
    expect(expStdout.stdout.join("")).toContain("formType,entityName");

    const expHelp = makeIo({});
    expect(await runCli(["k1-export", "--help"], expHelp.io)).toBe(0);
    expect(await runCli(["diagnose", "--help"], expHelp.io)).toBe(0);

    const noEntity = makeIo({
      "summary.json": JSON.stringify(sealTaxSummary({ ...doc, entity: { name: "No Type LLC" } })),
    });
    expect(await runCli(["diagnose", "summary.json", "--format", "taxact-csv"], noEntity.io)).toBe(0);

    const truncText = makeIo({
      "summary.json": JSON.stringify(
        sealTaxSummary({
          ...doc,
          rollups: doc.rollups.map((r, i) =>
            i === 0
              ? {
                  ...r,
                  accounts: r.accounts.map((a) => ({
                    ...a,
                    accountName: "Very long operating cash account description for truncation",
                  })),
                }
              : r,
          ),
        }),
      ),
    });
    expect(await runCli(["diagnose", "summary.json", "--format", "drake-csv"], truncText.io)).toBe(0);
    expect(truncText.stdout.join("")).toContain("TRUNCATED:");

    const k1Bad = collectRoundTripDiagnostics(doc, {
      format: "txf",
      taxYear: 2026,
      entityType: "1065",
      k1Package: makePartnershipK1({
        scheduleK: { "1": "1", "4c": "40000", "19": "50000" },
        partners: [
          { recipientName: "Alice Partner", ownershipPercent: "10.00", boxes: { "1": "120000", "4c": "24000", "19": "30000" } },
          { recipientName: "Bob Partner", ownershipPercent: "40.00", boxes: { "1": "80000", "4c": "16000", "19": "20000" } },
        ],
      }),
    });
    expect(k1Bad.errors.join(" ")).toContain("ownership");
    expect(k1Bad.errors.join(" ")).toContain("box amounts");

    expect(() => getTaxonomy(2026, "nope" as "1041")).toThrow(/Unsupported entity type/);
  });
});
