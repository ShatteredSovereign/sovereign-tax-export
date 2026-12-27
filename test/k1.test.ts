import { describe, expect, it } from "vitest";
import {
  TaxExportError,
  assertK1CrossFoot,
  assertK1IoFormat,
  crossFootScheduleK1,
  exportScheduleK1,
  getK1BoxCatalog,
  importScheduleK1,
  parseK1Cents,
  resolveK1Box,
  summarizeK1Package,
  runCli,
  type CliIo,
} from "../src/index.js";
import { parseJsonK1Package } from "../src/k1/parse-json.js";
import { makePartnershipK1, makeScorpK1, PARTNERSHIP_K1_CSV } from "./k1-fixtures.js";

function makeIo(files: Record<string, string>): { io: CliIo; stdout: string[]; stderr: string[]; written: Map<string, string | Uint8Array> } {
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

describe("Schedule K-1 structured import/export and cross-footing", () => {
  it("imports and exports Form 1065 and Form 1120-S packages with exact integer cents", () => {
    const partnership = makePartnershipK1();
    const imported = importScheduleK1(JSON.stringify(partnership), "json");
    expect(imported.partners[0]?.boxes["1"]).toBe("120000");
    const jsonOut = exportScheduleK1(imported, "json");
    expect(jsonOut.content).toContain('"1":"200000"');
    const csvOut = exportScheduleK1(imported, "csv");
    expect(csvOut.content).toContain("Alice Partner");
    expect(csvOut.content).toContain("120000");

    const fromCsv = importScheduleK1(PARTNERSHIP_K1_CSV, "csv");
    expect(fromCsv.formType).toBe("1065");
    expect(fromCsv.partners).toHaveLength(2);
    expect(crossFootScheduleK1(fromCsv).boxesBalanced).toBe(true);

    const scorp = importScheduleK1(JSON.stringify(makeScorpK1()), "json");
    expect(scorp.formType).toBe("1120-S");
    expect(assertK1CrossFoot(scorp).ownershipBalanced).toBe(true);
    expect(getK1BoxCatalog("1065").some((b) => b.boxCode === "4c" && b.txfRef === 455)).toBe(true);
    expect(resolveK1Box("1120-S", "16d")?.description).toContain("Distributions");
    expect(resolveK1Box("1065", "99")).toBeUndefined();
    expect(assertK1IoFormat("json")).toBe("json");
    expect(summarizeK1Package(imported)).toContain("cross-foot=TIED");
  });

  it("fails closed when partner boxes do not tie to Schedule K or percentages do not foot", () => {
    const brokenBoxes = makePartnershipK1({
      scheduleK: { "1": "200001", "4c": "40000", "19": "50000" },
    });
    expect(() => assertK1CrossFoot(brokenBoxes)).toThrow(TaxExportError);
    try {
      assertK1CrossFoot(brokenBoxes);
    } catch (err: unknown) {
      expect((err as TaxExportError).code).toBe("K1_CROSSFOOT_MISMATCH");
      expect((err as TaxExportError).message).toContain("box 1");
    }

    const brokenPct = makePartnershipK1({
      partners: [
        { recipientName: "Alice Partner", ownershipPercent: "60.00", boxes: { "1": "120000", "4c": "24000", "19": "30000" } },
        { recipientName: "Bob Partner", ownershipPercent: "30.00", boxes: { "1": "80000", "4c": "16000", "19": "20000" } },
      ],
    });
    expect(() => importScheduleK1(JSON.stringify(brokenPct), "json")).toThrow(/ownership percentages/);
  });

  it("fails closed on malformed K-1 rows, NaN/Infinity, missing columns, and unknown boxes", () => {
    expect(() => parseK1Cents(Number.NaN, "amountCents")).toThrow(/JSON number/);
    expect(() => parseK1Cents("NaN", "amountCents")).toThrow(/finite/);
    expect(() => parseK1Cents("Infinity", "amountCents")).toThrow(/finite/);
    expect(() => parseK1Cents("12.34", "amountCents")).toThrow(TaxExportError);
    expect(() => importScheduleK1("{bad", "json")).toThrow(TaxExportError);
    expect(() => importScheduleK1("formType,entityName\n1065,X\n", "csv")).toThrow(/missing required column/);
    expect(() =>
      importScheduleK1(
        "formType,entityName,taxYear,recipientName,ownershipPercent,boxCode,amountCents\n1065,X,2026,A,50.00,1,NaN\n",
        "csv",
      ),
    ).toThrow(TaxExportError);
    expect(() =>
      importScheduleK1(
        JSON.stringify({
          schemaVersion: "1.0",
          formType: "1065",
          taxYear: 2026,
          entityName: "X",
          scheduleK: { "99": "1" },
          partners: [{ recipientName: "A", ownershipPercent: "100.00", boxes: { "1": "1" } }],
        }),
        "json",
      ),
    ).toThrow(/unknown box/);
    expect(() => importScheduleK1(JSON.stringify(makePartnershipK1()), "xml" as "json")).toThrow(/Unsupported K-1 format/);
    const polluted = JSON.stringify(makePartnershipK1()).replace(
      '"scheduleK":{"1":',
      '"scheduleK":{"__proto__":"1","1":',
    );
    expect(() => importScheduleK1(polluted, "json")).toThrow(TaxExportError);
    const crafted = {
      schemaVersion: "1.0",
      formType: "1065",
      taxYear: 2026,
      entityName: "X",
      scheduleK: Object.create(null) as Record<string, string>,
      partners: [{ recipientName: "A", ownershipPercent: "100.00", boxes: { "1": "1" } }],
    };
    Object.defineProperty(crafted.scheduleK, "__proto__", {
      value: "1",
      enumerable: true,
      configurable: true,
    });
    expect(() => parseJsonK1Package(crafted)).toThrow(/Forbidden key/);
  });

  it("wires k1-import and k1-export through the CLI with --help and unknown-flag rejection", async () => {
    const json = JSON.stringify(makePartnershipK1());
    const help = makeIo({});
    expect(await runCli(["k1-import", "--help"], help.io)).toBe(0);
    expect(help.stdout.join("")).toContain("k1-import");
    expect(help.stdout.join("")).toContain("k1-export");

    const unknown = makeIo({ "k1.json": json });
    expect(await runCli(["k1-import", "k1.json", "--format", "json", "--nope"], unknown.io)).toBe(2);
    expect(unknown.stderr.join("")).toContain("Unknown option for k1-import: --nope");

    const imported = makeIo({ "k1.json": json });
    expect(await runCli(["k1-import", "k1.json", "--format", "json", "--json"], imported.io)).toBe(0);
    expect(JSON.parse(imported.stdout.join("")).formType).toBe("1065");

    const exported = makeIo({ "k1.json": json });
    expect(
      await runCli(["k1-export", "k1.json", "--input-format", "json", "--format", "csv", "--output", "out.csv"], exported.io),
    ).toBe(0);
    expect(String(exported.written.get("out.csv"))).toContain("__SCHEDULE_K__");

    const csvImp = makeIo({ "k1.csv": PARTNERSHIP_K1_CSV });
    expect(await runCli(["k1-import", "k1.csv"], csvImp.io)).toBe(0);
    expect(csvImp.stdout.join("")).toContain("cross-foot=TIED");
  });
});
