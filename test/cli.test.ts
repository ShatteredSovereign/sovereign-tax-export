import { describe, expect, it } from "vitest";
import {
  buildFeedbackUrl,
  PACKAGE_VERSION,
  redactSensitiveText,
  runCheckUpdate,
  runCli,
  type CliIo,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

function makeMemoryIo(files: Record<string, string>, isInteractive = false): {
  io: CliIo;
  stdout: string[];
  stderr: string[];
  written: Map<string, string | Uint8Array>;
} {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const written = new Map<string, string | Uint8Array>();
  const io: CliIo = {
    isInteractive,
    writeStdout: (data) => {
      stdout.push(typeof data === "string" ? data : Buffer.from(data).toString("base64"));
    },
    writeStderr: (text) => {
      stderr.push(text);
    },
    readTextFile: (path) => {
      const found = files[path];
      if (found === undefined) throw new Error("ENOENT: " + path);
      return found;
    },
    writeFile: (path, data) => {
      written.set(path, data);
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ version: "9.9.9" }),
    }),
  };
  return { io, stdout, stderr, written };
}

describe("CLI commands", () => {
  it("runs export, validate, taxonomy, --help, and --version cleanly", async () => {
    const sample = JSON.stringify(makeSampleTaxSummary());
    const mem = makeMemoryIo({ "summary.json": sample }, true);

    expect(await runCli(["--version"], mem.io)).toBe(0);
    expect(mem.stdout.join("").trim()).toBe(PACKAGE_VERSION);

    const helpMem = makeMemoryIo({}, true);
    expect(await runCli(["--help"], helpMem.io)).toBe(0);
    expect(helpMem.stdout.join("")).toContain("Star on GitHub:");

    const ciHelp = makeMemoryIo({}, false);
    expect(await runCli(["--help"], ciHelp.io)).toBe(0);
    expect(ciHelp.stdout.join("")).not.toContain("Star on GitHub:");

    const valMem = makeMemoryIo({ "summary.json": sample });
    expect(await runCli(["validate", "summary.json", "--verify-seal", "--json"], valMem.io)).toBe(0);
    expect(JSON.parse(valMem.stdout.join("")).sealVerified).toBe(true);

    const expMem = makeMemoryIo({ "summary.json": sample });
    expect(
      await runCli(
        ["export", "summary.json", "--format", "ultratax-xlsx", "--output", "out.xlsx", "--json"],
        expMem.io,
      ),
    ).toBe(0);
    expect(expMem.written.get("out.xlsx")).toBeInstanceOf(Uint8Array);
    expect(JSON.parse(expMem.stdout.join("")).recordCount).toBe(6);

    const taxMem = makeMemoryIo({});
    expect(await runCli(["taxonomy", "--tax-year", "2026", "--entity-type", "1120s", "--json"], taxMem.io)).toBe(0);
    expect(JSON.parse(taxMem.stdout.join("")).metadata.taxYear).toBe(2026);
  });

  it("emits diagnostic cross-hints ONLY on stderr for bookkeeping formats and .pdf inputs", async () => {
    const sample = JSON.stringify(makeSampleTaxSummary());
    const bkMem = makeMemoryIo({ "summary.json": sample });
    expect(await runCli(["export", "summary.json", "--format", "qbd-iif"], bkMem.io)).toBe(1);
    expect(bkMem.stdout.join("")).toBe("");
    expect(bkMem.stderr.join("")).toContain("sovereign-accounting");

    const pdfMem = makeMemoryIo({});
    expect(await runCli(["export", "statement.pdf", "--format", "txf"], pdfMem.io)).toBe(1);
    expect(pdfMem.stdout.join("")).toBe("");
    expect(pdfMem.stderr.join("")).toContain("sovereign-pdf-to-xlsx");
  });

  it("handles offline check-update from local CHANGELOG.md without network access", async () => {
    const mem = makeMemoryIo({});
    expect(await runCli(["check-update", "--from", "0.1.0", "--to", "0.2.0", "--json"], mem.io)).toBe(0);
    const delta = JSON.parse(mem.stdout.join("")) as { fromVersion: string; toVersion: string; features: string[] };
    expect(delta.fromVersion).toBe("0.1.0");
    expect(delta.toVersion).toBe("0.2.0");
    expect(delta.features.length).toBeGreaterThan(0);

    const upToDate = await runCheckUpdate(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ version: PACKAGE_VERSION }),
    }));
    expect(upToDate.updateAvailable).toBe(false);

    const httpErr = await runCheckUpdate(async () => ({
      ok: false,
      status: 503,
      json: async () => ({}),
    }));
    expect(httpErr.error).toContain("503");

    const netErr = await runCheckUpdate(async () => {
      throw new Error("offline");
    });
    expect(netErr.error).toBe("offline");
  });

  it("keeps feedback silent in CI/pipes and redacts secrets/EINs/SSNs/paths in interactive mode", async () => {
    const ciMem = makeMemoryIo({}, false);
    expect(await runCli(["feedback", "--bug", "--note", "fail"], ciMem.io)).toBe(0);
    expect(ciMem.stdout.join("")).toBe("");

    const ttyMem = makeMemoryIo({}, true);
    const rawNote =
      "Token " + ["ghp", "1234567890abcdefghij1234567890"].join("_") + " SSN 123-45-6789 EIN 12-3456789 path /Users/alice/tax.json";
    expect(await runCli(["feedback", "--bug", "--note", rawNote], ttyMem.io)).toBe(0);
    const out = ttyMem.stdout.join("");
    expect(out).toContain("template=bug_report.yml");
    expect(out).not.toContain("1234567890abcdefghij");
    expect(out).not.toContain("123-45-6789");
    expect(out).not.toContain("12-3456789");
    expect(out).not.toContain("/Users/alice");

    expect(redactSensitiveText("C:\\Users\\bob\\file.json")).toContain("[REDACTED_USER]");
    expect(buildFeedbackUrl("feature", "Add 1041")).toContain("template=feature_request.yml");
    expect(buildFeedbackUrl("general")).toContain("/issues/new/choose");
  });

  it("fails closed on unknown flags and prints help for subcommand --help (FM-001)", async () => {
    const sample = JSON.stringify(makeSampleTaxSummary());
    const unknown = makeMemoryIo({ "summary.json": sample });
    expect(await runCli(["validate", "summary.json", "--verfy-seal"], unknown.io)).toBe(2);
    expect(unknown.stderr.join("")).toContain('Unknown option for validate: --verfy-seal');
    expect(unknown.stdout.join("")).toBe("");

    const exportUnknown = makeMemoryIo({ "summary.json": sample });
    expect(await runCli(["export", "summary.json", "--format", "txf", "--not-a-real-flag"], exportUnknown.io)).toBe(2);
    expect(exportUnknown.stderr.join("")).toContain("Unknown option for export: --not-a-real-flag");

    const helpMem = makeMemoryIo({}, false);
    expect(await runCli(["export", "--help"], helpMem.io)).toBe(0);
    expect(helpMem.stdout.join("")).toContain("Usage:");
    expect(helpMem.stdout.join("")).toContain("--output/-o");
    expect(helpMem.stdout.join("")).toContain("--verify-seal");

    const validateHelp = makeMemoryIo({}, false);
    expect(await runCli(["validate", "--help"], validateHelp.io)).toBe(0);
    expect(validateHelp.stdout.join("")).toContain("validate");
  });
});
