import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sealTaxSummary } from "../dist/index.js";

const dir = mkdtempSync(join(tmpdir(), "ste-smoke-"));
try {
  const doc = sealTaxSummary({
    schemaVersion: "1.0",
    entity: { name: "Smoke Test LLC", entityType: "1040-sch-c" },
    taxYear: 2026,
    period: { startDate: "2026-01-01", endDate: "2026-12-31" },
    currency: "USD",
    balanced: true,
    totals: {
      totalDebitCents: "100000",
      totalCreditCents: "100000",
      totalAssetsCents: "100000",
      totalLiabilitiesCents: "0",
      totalEquityCents: "0",
      totalRevenueCents: "100000",
      totalExpenseCents: "0",
      netIncomeCents: "100000",
      netIncome: "1000.00",
    },
    rollups: [
      {
        category: "balance_sheet.assets",
        accountClass: "A",
        debitCents: "100000",
        creditCents: "0",
        netBalanceCents: "100000",
        netBalance: "1000.00",
        accounts: [
          {
            accountNumber: "1000",
            accountName: "Cash",
            accountClass: "A",
            normalSide: "D",
            debitCents: "100000",
            creditCents: "0",
            netBalanceCents: "100000",
            netBalance: "1000.00",
          },
        ],
      },
      {
        category: "income_statement.revenue",
        accountClass: "R",
        debitCents: "0",
        creditCents: "100000",
        netBalanceCents: "100000",
        netBalance: "1000.00",
        accounts: [
          {
            accountNumber: "4000",
            accountName: "Sales",
            accountClass: "R",
            normalSide: "C",
            debitCents: "0",
            creditCents: "100000",
            netBalanceCents: "100000",
            netBalance: "1000.00",
          },
        ],
      },
    ],
    ajeSummary: { count: 0, totalDebitCents: "0", totalCreditCents: "0", entries: [] },
    dispositions: [
      {
        description: "10 sh VOO",
        dateAcquired: "2024-01-10",
        dateSold: "2026-05-10",
        term: "long-term",
        proceedsCents: "550000",
        costBasisCents: "450000",
      },
    ],
  });

  const inputPath = join(dir, "summary.json");
  writeFileSync(inputPath, JSON.stringify(doc, null, 2));

  const run = (args, extraEnv = {}) =>
    execFileSync(process.execPath, ["dist/bin.js", ...args], {
      encoding: "utf8",
      env: { ...process.env, CI: "true", ...extraEnv },
    });

  const version = run(["--version"]).trim();
  if (version !== JSON.parse(readFileSync("package.json", "utf8")).version) throw new Error("Unexpected version: " + version);

  const notes = JSON.parse(run(["check-update", "--from", "0.1.0", "--to", version, "--json"]));
  if (!Array.isArray(notes.features) || notes.toVersion !== version) throw new Error("check-update smoke failed");

  try {
    run(["--help", "extra"]);
    throw new Error("Expected --help extra to exit 2");
  } catch (err) {
    if (err.status !== 2) throw new Error("Expected exit 2 for trailing --help args");
  }

  const valOut = JSON.parse(run(["validate", inputPath, "--verify-seal", "--json"]));
  if (!valOut.valid || !valOut.sealVerified) throw new Error("Validation failed");

  const previewOut = JSON.parse(run(["preview", inputPath, "--format", "drake-csv", "--rows", "5", "--json"]));
  if (!previewOut.gatePassed || !previewOut.artifactSha256) throw new Error("Preview smoke failed");

  for (const fmt of [
    "txf",
    "ultratax-csv",
    "ultratax-xlsx",
    "cch-csv",
    "lacerte-csv",
    "proconnect-csv",
    "drake-csv",
    "taxact-csv",
    "form8949-csv",
  ]) {
    const outPath = join(dir, "out-" + fmt + (fmt === "ultratax-xlsx" ? ".xlsx" : fmt === "txf" ? ".txf" : ".csv"));
    const expOut = JSON.parse(
      run(["export", inputPath, "--format", fmt, "--output", outPath, "--verify-seal", "--json"]),
    );
    if (!expOut.sealVerified || expOut.recordCount < 1) {
      throw new Error("Export smoke failed for " + fmt);
    }
    const bytes = readFileSync(outPath);
    if (bytes.length === 0) throw new Error("Empty output for " + fmt);
  }

  // Feedback must be silent in CI
  const fbOut = run(["feedback", "--bug", "--note", "test"]);
  if (fbOut.length !== 0) throw new Error("Expected silent feedback in CI");

  // Bookkeeping cross-hint on stderr only
  try {
    run(["export", inputPath, "--format", "qbo-csv"]);
    throw new Error("Expected qbo-csv to fail");
  } catch (err) {
    const stderr = String(err.stderr ?? "");
    const stdout = String(err.stdout ?? "");
    if (!stderr.includes("sovereign-accounting") || stdout.length !== 0) {
      throw new Error("Expected cross-hint on stderr only for qbo-csv");
    }
  }

  console.log("Smoke test passed: all 9 adapters, preview, pre-export gate, seal verification, offline check-update, CI silence, and cross-hints verified.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
