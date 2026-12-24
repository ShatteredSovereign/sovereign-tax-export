/**
 * Command execution handlers for export, validate, taxonomy, check-update, and help.
 */
import { exportTaxSummary } from "../formats/dispatch.js";
import { formatCents, safeJsonParse } from "../sanitize.js";
import { getTaxonomy, getTaxYearMetadata } from "../taxonomy/index.js";
import {
  PACKAGE_VERSION,
  SUPPORTED_ENTITY_TYPES,
  SUPPORTED_EXPORT_FORMATS,
  SUPPORTED_TAX_YEARS,
  type TaxExportResult,
  type TaxSummaryJson,
} from "../types.js";
import { validateTaxSummary } from "../validate.js";
import type { ParsedCommand } from "./args.js";
import { runCheckUpdate, type FetchLike } from "./check-update.js";
import { formatFeedbackOutput } from "./feedback.js";

const REPO_URL = "https://github.com/ShatteredSovereign/sovereign-tax-export";

/** Injectable I/O interface for pure, deterministic CLI execution and testing. */
export interface CliIo {
  readonly isInteractive: boolean;
  readonly writeStdout: (data: string | Uint8Array) => void;
  readonly writeStderr: (text: string) => void;
  readonly readTextFile: (path: string) => string;
  readonly writeFile: (path: string, data: string | Uint8Array) => void;
  readonly fetchImpl?: FetchLike;
}

/** Builds CLI help text (includes Star + Feedback links only in interactive terminals). */
export function formatHelpText(isInteractive: boolean): string {
  const lines = [
    "sovereign-tax-export v" + PACKAGE_VERSION + " - Zero-dependency US tax-prep export adapters",
    "",
    "Usage:",
    "  sovereign-tax-export export <input.json> --format <fmt> [options]",
    "  sovereign-tax-export validate <input.json> [--verify-seal] [--allow-unsealed] [--json]",
    "  sovereign-tax-export taxonomy [--tax-year 2025|2026] [--entity-type 1040-sch-c|1120s|1065] [--json]",
    "  sovereign-tax-export check-update [--json]",
    "  sovereign-tax-export feedback [--bug|--feature] [--note <text>]",
    "",
    "Formats: " + SUPPORTED_EXPORT_FORMATS.join(", "),
    "Tax Years: " + SUPPORTED_TAX_YEARS.join(", "),
    "Entity Types: " + SUPPORTED_ENTITY_TYPES.join(", "),
  ];
  if (isInteractive) {
    lines.push("", "Star on GitHub: " + REPO_URL, "Feedback: " + REPO_URL + "/issues/new/choose");
  }
  return lines.join("\n") + "\n";
}

function buildExportJsonSummary(result: TaxExportResult, outputPath?: string): string {
  return (
    JSON.stringify(
      {
        format: result.format,
        taxYear: result.taxYear,
        entityType: result.entityType,
        outputPath: outputPath ?? null,
        recordCount: result.recordCount,
        sealVerified: result.sealVerified,
        unmappedCategories: result.unmappedCategories,
        tieOut: {
          totalDebit: formatCents(result.tieOut.totalDebitCents),
          totalCredit: formatCents(result.tieOut.totalCreditCents),
          netAmount: formatCents(result.tieOut.netAmountCents),
          balanced: result.tieOut.balanced,
          imbalanceCents: result.tieOut.imbalanceCents.toString(),
        },
      },
      null,
      2,
    ) + "\n"
  );
}

function handleExport(cmd: Extract<ParsedCommand, { kind: "export" }>, io: CliIo): number {
  const parsed = safeJsonParse(io.readTextFile(cmd.inputPath), cmd.inputPath) as TaxSummaryJson;
  const result = exportTaxSummary(parsed, {
    format: cmd.format,
    ...(cmd.taxYear !== undefined ? { taxYear: cmd.taxYear } : {}),
    ...(cmd.entityType !== undefined ? { entityType: cmd.entityType } : {}),
    verifySeal: cmd.verifySeal,
    allowUnsealed: cmd.allowUnsealed,
    maxImbalanceCents: cmd.pennyTolerance ? 1n : 0n,
    termFilter: cmd.termFilter,
    ...(cmd.exportDate !== undefined ? { exportDate: cmd.exportDate } : {}),
  });
  if (cmd.outputPath !== undefined) io.writeFile(cmd.outputPath, result.content);
  if (cmd.json) {
    io.writeStdout(buildExportJsonSummary(result, cmd.outputPath));
    return 0;
  }
  if (cmd.outputPath === undefined) {
    io.writeStdout(result.content);
    return 0;
  }
  io.writeStdout(
    "Exported " + String(result.recordCount) + " records (" + result.format + ", " +
      String(result.taxYear) + " " + result.entityType + ") -> " + cmd.outputPath + "\n",
  );
  return 0;
}

function handleValidate(cmd: Extract<ParsedCommand, { kind: "validate" }>, io: CliIo): number {
  const parsed = safeJsonParse(io.readTextFile(cmd.inputPath), cmd.inputPath);
  const res = validateTaxSummary(parsed, {
    verifySeal: cmd.verifySeal,
    allowUnsealed: cmd.allowUnsealed,
    maxImbalanceCents: cmd.pennyTolerance ? 1n : 0n,
  });
  if (cmd.json) {
    io.writeStdout(
      JSON.stringify(
        {
          valid: res.valid,
          sealPresent: res.sealPresent,
          sealVerified: res.sealVerified,
          balanced: res.balanced,
          imbalanceCents: res.imbalanceCents.toString(),
          totalDebit: formatCents(res.totalDebitCents),
          totalCredit: formatCents(res.totalCreditCents),
          netIncome: formatCents(res.netIncomeCents),
          rollupCount: res.rollupCount,
          accountCount: res.accountCount,
          dispositionCount: res.dispositionCount,
          form1099Count: res.form1099Count,
        },
        null,
        2,
      ) + "\n",
    );
    return 0;
  }
  io.writeStdout(
    "VALID TaxSummaryJson v1.0 | seal=" + (res.sealVerified ? "verified" : "unsealed") +
      " | balanced=" + String(res.balanced) + " | rollups=" + String(res.rollupCount) +
      " | accounts=" + String(res.accountCount) + "\n",
  );
  return 0;
}

function handleTaxonomy(cmd: Extract<ParsedCommand, { kind: "taxonomy" }>, io: CliIo): number {
  const entries = getTaxonomy(cmd.taxYear, cmd.entityType);
  const meta = getTaxYearMetadata(cmd.taxYear);
  if (cmd.json) {
    io.writeStdout(JSON.stringify({ metadata: meta, entityType: cmd.entityType, entries }, null, 2) + "\n");
    return 0;
  }
  const lines = [
    "IRS Taxonomy " + String(cmd.taxYear) + " (" + meta.revision + ") | Entity: " +
      cmd.entityType + " | Lines: " + String(entries.length),
    ...entries.map(
      (e) =>
        "  " + e.category + " -> " + e.irsForm + " " + e.irsLine + " | TXF N" +
        String(e.txfRef) + " | UT=" + e.ultraTaxCode + " CCH=" + e.cchGroupCode +
        " LAC=" + e.lacerteCode + " DRK=" + e.drakeCode,
    ),
  ];
  io.writeStdout(lines.join("\n") + "\n");
  return 0;
}

async function handleCheckUpdate(
  cmd: Extract<ParsedCommand, { kind: "check-update" }>,
  io: CliIo,
): Promise<number> {
  const res = await runCheckUpdate(io.fetchImpl);
  if (cmd.json) {
    io.writeStdout(JSON.stringify(res, null, 2) + "\n");
    return res.error === undefined ? 0 : 1;
  }
  if (res.error !== undefined) {
    io.writeStderr("Update check failed: " + res.error + "\n");
    return 1;
  }
  const status = res.updateAvailable
    ? "Update available: " + res.currentVersion + " -> " + String(res.latestVersion)
    : "Up to date: v" + res.currentVersion;
  io.writeStdout(status + "\n");
  return 0;
}

/** Dispatches a parsed CLI command using the supplied I/O interface. */
export async function executeCommand(cmd: ParsedCommand, io: CliIo): Promise<number> {
  if (cmd.kind === "help") {
    io.writeStdout(formatHelpText(io.isInteractive));
    return 0;
  }
  if (cmd.kind === "version") {
    io.writeStdout(PACKAGE_VERSION + "\n");
    return 0;
  }
  if (cmd.kind === "feedback") {
    const text = formatFeedbackOutput(cmd.mode, io.isInteractive, cmd.note);
    if (text.length > 0) io.writeStdout(text);
    return 0;
  }
  if (cmd.kind === "export") return handleExport(cmd, io);
  if (cmd.kind === "validate") return handleValidate(cmd, io);
  if (cmd.kind === "taxonomy") return handleTaxonomy(cmd, io);
  return handleCheckUpdate(cmd, io);
}
