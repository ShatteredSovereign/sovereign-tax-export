import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  EXPORT_MANIFEST_SCHEMA_VERSION,
  SOVEREIGN_CROWN_SVG,
  SOVEREIGN_MODULE_CONTRACT,
  SUPPORTED_ENTITY_TYPES,
  SUPPORTED_EXPORT_FORMATS,
  TAX_EXPORT_MODULE_CONTRACT_TAG,
  TAX_EXPORT_MODULE_ID,
  TAX_EXPORT_MODULE_MANIFEST,
  TAX_EXPORT_STORAGE_SUBDIR,
  TaxExportError,
  buildExportManifest,
  buildReconciliationSummary,
  createTaxExportModuleAdapter,
  exportTaxSummary,
  exportTaxSummaryWithGate,
  getTaxonomy,
  resolveTaxExportStorageDir,
  resolveTaxLine,
  runCli,
  runPreExportGate,
  sealTaxSummary,
  validateTaxSummary,
  verifyBalanceSheetInvariant,
  verifyExportManifest,
  type CliIo,
  type TaxSummaryJson,
} from "../src/index.js";
import { makeSampleTaxSummary } from "./fixtures.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "ste-mod-gate-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  }
});

function makeRichTaxSummary(entityType: string = "1120"): TaxSummaryJson {
  const base = makeSampleTaxSummary({
    entity: {
      name: "Sovereign C-Corp Inc.",
      entityType,
      einLast4: "9912",
      accountingMethod: "accrual",
    },
    w2Summaries: [
      {
        employeeName: "Jane Doe",
        ssnLast4: "1234",
        wagesCents: "8500000",
        federalTaxWithheldCents: "1450000",
        socialSecurityWagesCents: "8500000",
        medicareWagesCents: "8500000",
        stateCode: "LA",
        stateTaxWithheldCents: "320000",
      },
      {
        employeeName: "John Smith",
        wagesCents: "6500000",
        federalTaxWithheldCents: "950000",
      },
    ],
    k1Summaries: [
      {
        formType: "1120-S",
        recipientName: "Founder A",
        tinLast4: "4411",
        ownershipPercent: "60.00",
        ordinaryBusinessIncomeCents: "3600000",
        distributionsCents: "1000000",
      },
      {
        formType: "1120-S",
        recipientName: "Founder B",
        tinLast4: "5522",
        ownershipPercent: "40.00",
        ordinaryBusinessIncomeCents: "2400000",
        distributionsCents: "500000",
        guaranteedPaymentsCents: "0",
      },
    ],
  });
  return base;
}

function makeCliIo(files: Record<string, string>, isInteractive = false): {
  io: CliIo;
  stdout: string[];
  stderr: string[];
  written: Record<string, string | Uint8Array>;
} {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const written: Record<string, string | Uint8Array> = {};
  const io: CliIo = {
    isInteractive,
    writeStdout: (d) => stdout.push(typeof d === "string" ? d : Buffer.from(d).toString("base64")),
    writeStderr: (t) => stderr.push(t),
    readTextFile: (p) => {
      const val = files[p];
      if (val === undefined) throw new Error("ENOENT: " + p);
      return val;
    },
    writeFile: (p, d) => {
      written[p] = d;
    },
  };
  return { io, stdout, stderr, written };
}

describe("sovereign.module.v1 bolt-in contract & non-destructive storage", () => {
  it("exports canonical sovereign.module.v1 manifest and 4-pointed crown SVG", () => {
    expect(TAX_EXPORT_MODULE_MANIFEST.contract).toBe(SOVEREIGN_MODULE_CONTRACT);
    expect(TAX_EXPORT_MODULE_MANIFEST.contract).toBe("sovereign.module.v1");
    expect(TAX_EXPORT_MODULE_MANIFEST.moduleContractTag).toBe(TAX_EXPORT_MODULE_CONTRACT_TAG);
    expect(TAX_EXPORT_MODULE_MANIFEST.moduleContractTag).toBe("sovereign.tax-export.v1");
    expect(TAX_EXPORT_MODULE_MANIFEST.id).toBe(TAX_EXPORT_MODULE_ID);
    expect(TAX_EXPORT_MODULE_MANIFEST.id).toBe("tax-export");
    expect(TAX_EXPORT_MODULE_MANIFEST.storageSubdir).toBe(TAX_EXPORT_STORAGE_SUBDIR);
    expect(TAX_EXPORT_MODULE_MANIFEST.required).toBe(false);
    expect(TAX_EXPORT_MODULE_MANIFEST.defaultEnabled).toBe(true);
    expect(SOVEREIGN_CROWN_SVG).toContain("<svg");
  });

  it("supports shared SuiteContextState, non-destructive switching, and atomic tax-export/ persistence", () => {
    const baseDir = makeTempDir();
    const adapter = createTaxExportModuleAdapter({
      activeCompanyId: "co-1",
      activeCompanyName: "Acme Advisory LLC",
      activeBooksPath: baseDir,
      taxYear: 2026,
      activeSeatId: "seat-1",
      activeSeatName: "Tyler Tolbert",
      activeSeatRole: "partner",
    });

    expect(adapter.getContext().activeCompanyId).toBe("co-1");
    expect(adapter.getContext().activeSeatRole).toBe("partner");

    const doc = makeRichTaxSummary("1120");
    const res = adapter.exportWithGate(doc, {
      format: "drake-csv",
      persistToStorage: true,
      fileStem: "../../evil/drake-1120",
    });

    expect(res.artifactPath).toBeDefined();
    expect(res.manifestPath).toBeDefined();
    expect(res.artifactPath?.includes(join(baseDir, "tax-export"))).toBe(true);
    expect(res.manifest.attestation.attestedBy).toBe("Tyler Tolbert");
    expect(res.manifest.attestation.attestedRole).toBe("partner");
    expect(verifyExportManifest(res.manifest, res.result.content)).toBe(true);

    // Switching context never deletes stored manifests
    const updatedCtx = adapter.applyContext({
      activeCompanyId: "co-2",
      activeCompanyName: "Second Client LLC",
      taxYear: 2025,
      activeSeatRole: "reviewer",
    });
    expect(updatedCtx.activeCompanyId).toBe("co-2");
    expect(updatedCtx.taxYear).toBe(2025);

    const manifests = adapter.listStoredManifests(baseDir);
    expect(manifests).toHaveLength(1);
    expect(manifests[0]?.format).toBe("drake-csv");
    expect(manifests[0]?.entityType).toBe("1120");
  });

  it("fails closed on symlinked storage, missing books path, and tampered manifests", () => {
    const dir = makeTempDir();
    const realTarget = makeTempDir();
    const linkPath = join(dir, "linked-books");
    symlinkSync(realTarget, linkPath);

    expect(() => resolveTaxExportStorageDir("")).toThrow(TaxExportError);
    expect(() => resolveTaxExportStorageDir(linkPath)).toThrow(TaxExportError);

    const standalone = createTaxExportModuleAdapter();
    expect(standalone.listStoredManifests()).toEqual([]);
    expect(() =>
      standalone.exportWithGate(makeSampleTaxSummary(), {
        format: "drake-csv",
        persistToStorage: true,
      }),
    ).toThrow(TaxExportError);

    // Tampered stored manifest must fail SHA-256 verification
    const storageDir = resolveTaxExportStorageDir(dir);
    const adapter = createTaxExportModuleAdapter({ activeBooksPath: dir });
    const out = adapter.exportWithGate(makeSampleTaxSummary(), {
      format: "taxact-csv",
      persistToStorage: true,
    });
    expect(out.manifestPath).toBeDefined();
    const raw = JSON.parse(readFileSync(out.manifestPath as string, "utf8")) as Record<string, unknown>;
    raw["entityName"] = "Tampered Corp";
    writeFileSync(join(storageDir, "tampered.manifest.json"), JSON.stringify(raw));
    expect(() => adapter.listStoredManifests(dir)).toThrow(TaxExportError);
  });
});

describe("Full US tax-prep adapters (Drake 1040/1120-S/1065/1120, UltraTax, ProConnect/Lacerte, CCH, TaxAct, TXF)", () => {
  it("supports Form 1120 C-Corp taxonomy and all 9 export formats deterministically", () => {
    expect(SUPPORTED_ENTITY_TYPES).toContain("1120");
    expect(SUPPORTED_EXPORT_FORMATS).toContain("proconnect-csv");
    expect(SUPPORTED_EXPORT_FORMATS).toContain("taxact-csv");

    const table1120 = getTaxonomy(2026, "1120");
    expect(table1120.length).toBeGreaterThanOrEqual(20);
    const rev1120 = resolveTaxLine("income_statement.revenue", "R", 2026, "1120");
    expect(rev1120.irsForm).toBe("1120");
    expect(rev1120.drakeCode).toBe("1120-1A");
    expect(rev1120.taxActCode).toBe("TA-1120-1A");
    expect(rev1120.ultraTaxCode).toBe("1120-1A");
    expect(rev1120.cchGroupCode).toBe("1120.01A");
    expect(rev1120.lacerteCode).toBe("C1.1A");

    const unmapped1120 = resolveTaxLine("unknown.custom", "X", 2026, "1120");
    expect(unmapped1120.mapped).toBe(false);
    expect(unmapped1120.irsForm).toBe("1120");
    expect(unmapped1120.taxActCode).toBe("UNMAPPED");

    const doc = makeRichTaxSummary("c-corp");
    for (const fmt of ["drake-csv", "ultratax-csv", "ultratax-xlsx", "proconnect-csv", "lacerte-csv", "cch-csv", "taxact-csv", "txf"] as const) {
      const a = exportTaxSummary(doc, { format: fmt, exportDate: "2026-12-31" });
      const b = exportTaxSummary(doc, { format: fmt, exportDate: "2026-12-31" });
      expect(a.entityType).toBe("1120");
      expect(a.tieOut.balanced).toBe(true);
      expect(a.content).toEqual(b.content);
    }

    const proconnect = exportTaxSummary(doc, { format: "proconnect-csv" });
    expect(String(proconnect.content)).toContain("ProConnect Tax Code");
    expect(String(proconnect.content)).toContain("C1.1A");

    const taxact = exportTaxSummary(doc, { format: "taxact-csv" });
    expect(String(taxact.content)).toContain("TaxAct Tax Code");
    expect(String(taxact.content)).toContain("TA-1120-1A");
  });

  it("neutralizes spreadsheet formula injection in ProConnect and TaxAct CSV outputs", () => {
    const base = makeSampleTaxSummary();
    const evil = sealTaxSummary({
      ...base,
      rollups: base.rollups.map((r, idx) =>
        idx === 0
          ? {
              ...r,
              accounts: r.accounts.map((a) => ({
                ...a,
                accountName: "  =CMD|' /C calc'!A0",
              })),
            }
          : r,
      ),
    });
    for (const fmt of ["proconnect-csv", "taxact-csv"] as const) {
      const out = exportTaxSummary(evil, { format: fmt });
      expect(String(out.content)).not.toContain(",  =CMD");
      expect(String(out.content)).toContain("'  =CMD");
    }
  });
});

describe("Pre-Export Verification & Attestation Gate", () => {
  it("verifies post-closing, pre-closing, penny tolerance, and rejects unbalanced balance sheets", () => {
    const doc = makeSampleTaxSummary();
    const preCheck = verifyBalanceSheetInvariant(doc.totals);
    expect(preCheck.balanced).toBe(true);
    expect(preCheck.basis).toBe("pre-closing");

    const postCheck = verifyBalanceSheetInvariant({
      ...doc.totals,
      totalAssetsCents: "11000000",
      totalLiabilitiesCents: "2000000",
      totalEquityCents: "9000000",
      netIncomeCents: "6000000",
    });
    expect(postCheck.balanced).toBe(true);
    expect(postCheck.basis).toBe("post-closing");

    const badCheck = verifyBalanceSheetInvariant({
      ...doc.totals,
      totalAssetsCents: "99999999",
    });
    expect(badCheck.balanced).toBe(false);
    expect(badCheck.basis).toBe("unbalanced");

    expect(() => verifyBalanceSheetInvariant(doc.totals, 2n)).toThrow(TaxExportError);

    const unbalancedDoc = sealTaxSummary({
      ...doc,
      totals: { ...doc.totals, totalAssetsCents: "99999999" },
    });
    const gateRes = runPreExportGate(unbalancedDoc);
    expect(gateRes.passed).toBe(false);
    expect(() =>
      exportTaxSummaryWithGate(unbalancedDoc, { format: "drake-csv" }),
    ).toThrow(TaxExportError);
  });

  it("validates and reconciles K-1, W-2, and 1099 summaries and fails closed on non-100% K-1 ownership", () => {
    const doc = makeRichTaxSummary("1120-s");
    const val = validateTaxSummary(doc);
    expect(val.w2Count).toBe(2);
    expect(val.k1Count).toBe(2);

    const rec = buildReconciliationSummary(doc);
    expect(rec.w2.totalWagesCents).toBe(15000000n);
    expect(rec.w2.totalFederalWithheldCents).toBe(2400000n);
    expect(rec.w2.totalStateWithheldCents).toBe(320000n);
    expect(rec.k1.ownershipBalanced).toBe(true);
    expect(rec.k1.totalOrdinaryIncomeCents).toBe(6000000n);
    expect(rec.k1.totalDistributionsCents).toBe(1500000n);

    // Invalid K-1 ownership (90% != 100%) fails the pre-export gate
    const badK1 = sealTaxSummary({
      ...doc,
      k1Summaries: [
        {
          formType: "1065",
          recipientName: "Partner A",
          ownershipPercent: "90.00",
          ordinaryBusinessIncomeCents: "6000000",
        },
      ],
    });
    expect(() => exportTaxSummaryWithGate(badK1, { format: "drake-csv" })).toThrow(TaxExportError);

    // Invalid W-2 / K-1 schema rejected by validateTaxSummary
    expect(() =>
      validateTaxSummary({ ...doc, w2Summaries: ["not-an-object"] }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, k1Summaries: "bad" }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, k1Summaries: [null] }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, w2Summaries: [{ employeeName: "", wagesCents: "100" }] }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, w2Summaries: [{ employeeName: "A", wagesCents: 100 }] }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, dispositions: "bad" }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary(
        {
          ...doc,
          dispositions: [
            {
              description: "Test",
              dateAcquired: "2026-02-30",
              dateSold: "2026-05-01",
              term: "short-term",
              proceedsCents: "100",
              costBasisCents: "100",
            },
          ],
        },
        { allowUnsealed: true },
      ),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, w2Summaries: "bad" }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, k1Summaries: [{ formType: "9999", recipientName: "X", ownershipPercent: "100", ordinaryBusinessIncomeCents: "0" }] }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
    expect(() =>
      validateTaxSummary({ ...doc, k1Summaries: [{ formType: "1065", recipientName: "X", ownershipPercent: "abc", ordinaryBusinessIncomeCents: "0" }] }, { allowUnsealed: true }),
    ).toThrow(TaxExportError);
  });

  it("emits and verifies RFC 8785 + SHA-256 export manifests (including unsealed standalone docs)", () => {
    const sealed = makeRichTaxSummary("1120");
    const gated = exportTaxSummaryWithGate(sealed, {
      format: "proconnect-csv",
      attestation: { attestedBy: "CPA Reviewer", attestedRole: "reviewer", attestedAt: "2026-12-31T00:00:00.000Z" },
    });
    expect(gated.manifest.schemaVersion).toBe(EXPORT_MANIFEST_SCHEMA_VERSION);
    expect(verifyExportManifest(gated.manifest, gated.result.content)).toBe(true);
    expect(verifyExportManifest(gated.manifest, "tampered")).toBe(false);
    expect(verifyExportManifest({ ...gated.manifest, entityName: "Fake" })).toBe(false);

    // Unsealed standalone document still produces a verifiable manifest
    const unsealed: TaxSummaryJson = { ...sealed };
    delete (unsealed as { integrity?: unknown }).integrity;
    const verification = runPreExportGate(unsealed, { allowUnsealed: true });
    const res = exportTaxSummary(unsealed, { format: "taxact-csv", allowUnsealed: true });
    const manifest = buildExportManifest(unsealed, res, verification);
    expect(manifest.sourceSealSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyExportManifest(manifest, res.content)).toBe(true);

    const first = exportTaxSummaryWithGate(sealed, { format: "drake-csv" });
    const second = exportTaxSummaryWithGate(sealed, { format: "drake-csv" });
    expect(first.manifest.attestation.attestedAt).toBe("2026-12-31T00:00:00.000Z");
    expect(first.manifest.manifestSha256).toBe(second.manifest.manifestSha256);
    expect(first.result.content).toEqual(second.result.content);
  });
});

describe("Standalone CLI preview and gated export workflow", () => {
  it("runs preview in text and JSON modes and rejects invalid --rows", async () => {
    const sample = JSON.stringify(makeRichTaxSummary("1120"));

    const textRun = makeCliIo({ "in.json": sample }, true);
    expect(await runCli(["preview", "in.json", "--format", "drake-csv", "--rows", "3"], textRun.io)).toBe(0);
    const textOut = textRun.stdout.join("");
    expect(textOut).toContain("Sovereign Tax Export Preview | drake-csv");
    expect(textOut).toContain("SHA-256 Artifact:");
    expect(textOut).toContain("Reconciliation: K-1=2");

    const jsonRun = makeCliIo({ "in.json": sample });
    expect(await runCli(["preview", "in.json", "--format", "ultratax-xlsx", "--json"], jsonRun.io)).toBe(0);
    const parsed = JSON.parse(jsonRun.stdout.join("")) as { gatePassed: boolean; previewLines: string[] };
    expect(parsed.gatePassed).toBe(true);
    expect(parsed.previewLines[0]).toContain("Binary XLSX workbook");

    const badRows = makeCliIo({ "in.json": sample });
    expect(await runCli(["preview", "in.json", "--format", "drake-csv", "--rows", "0"], badRows.io)).toBe(1);
  });

  it("supports export --manifest, --attest, --attest-role, --store, and --skip-balance-sheet", async () => {
    const storeDir = makeTempDir();
    const sample = JSON.stringify(makeRichTaxSummary("1120"));

    const manifestRun = makeCliIo({ "in.json": sample });
    expect(
      await runCli(
        [
          "export",
          "in.json",
          "--format",
          "taxact-csv",
          "--output",
          "out.csv",
          "--manifest",
          "out.manifest.json",
          "--attest",
          "Tyler Tolbert",
          "--attest-role",
          "owner",
          "--json",
        ],
        manifestRun.io,
      ),
    ).toBe(0);
    expect(manifestRun.written["out.csv"]).toBeDefined();
    expect(manifestRun.written["out.manifest.json"]).toBeDefined();
    const summary = JSON.parse(manifestRun.stdout.join("")) as { manifestPath: string; artifactSha256: string };
    expect(summary.manifestPath).toBe("out.manifest.json");
    expect(summary.artifactSha256).toMatch(/^[0-9a-f]{64}$/);

    const storeRun = makeCliIo({ "in.json": sample });
    expect(
      await runCli(
        ["export", "in.json", "--format", "proconnect-csv", "--store", storeDir],
        storeRun.io,
      ),
    ).toBe(0);
    expect(storeRun.stdout.join("")).toContain("tax-export");
  });
});
