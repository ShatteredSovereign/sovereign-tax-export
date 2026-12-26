/**
 * Command execution handlers for export, preview, validate, taxonomy, check-update, and help.
 */
import {
  createTaxExportModuleAdapter,
  type GatedExportOptions,
  type GatedExportResult,
} from "../module.js";
import { formatCents, safeJsonParse } from "../sanitize.js";
import { getTaxonomy, getTaxYearMetadata } from "../taxonomy/index.js";
import {
  PACKAGE_VERSION,
  SUPPORTED_ENTITY_TYPES,
  SUPPORTED_EXPORT_FORMATS,
  SUPPORTED_TAX_YEARS,
  type TaxSummaryJson,
} from "../types.js";
import { validateTaxSummary } from "../validate.js";
import type { ParsedCommand } from "./args.js";
import { formatFeedbackOutput } from "./feedback.js";
import { formatPreviewJson, formatPreviewText } from "./preview.js";
import { executeUpdateCommand, type CommandRunner, type FetchLike } from "./update-command.js";

const REPO_URL = "https://github.com/ShatteredSovereign/sovereign-tax-export";

/** Injectable I/O interface for pure, deterministic CLI execution and testing. */
export interface CliIo {
  readonly isInteractive: boolean;
  readonly writeStdout: (data: string | Uint8Array) => void;
  readonly writeStderr: (text: string) => void;
  readonly readTextFile: (path: string) => string;
  readonly writeFile: (path: string, data: string | Uint8Array) => void;
  readonly fetchImpl?: FetchLike;
  readonly scriptPath?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly commandRunner?: CommandRunner;
}

/** Builds CLI help text (includes Star + Feedback links only in interactive terminals). */
export function formatHelpText(isInteractive: boolean): string {
  const lines = [
    "sovereign-tax-export v" + PACKAGE_VERSION + " - Zero-dependency US tax-prep export adapters",
    "",
    "Usage:",
    "  sovereign-tax-export export <input.json> --format <fmt> [options]",
    "  sovereign-tax-export preview <input.json> --format <fmt> [--rows 10] [--json]",
    "  sovereign-tax-export validate <input.json> [--verify-seal] [--allow-unsealed] [--json]",
    "  sovereign-tax-export taxonomy [--tax-year 2025|2026] [--entity-type 1040-sch-c|1120s|1065|1120] [--json]",
    "  sovereign-tax-export check-update [--apply] [--dry-run] [--json]",
    "  sovereign-tax-export update [--dry-run] [--json]",
    "  sovereign-tax-export feedback [--bug|--feature] [--note <text>]",
    "",
    "Formats: " + SUPPORTED_EXPORT_FORMATS.join(", "),
    "Tax Years: " + SUPPORTED_TAX_YEARS.join(", "),
    "Entity Types: " + SUPPORTED_ENTITY_TYPES.join(", "),
    "",
    "Export options: --output/-o <file> --manifest <file> --store <dir> --attest <name>",
    "  --attest-role <role> --tax-year 2025|2026 --entity-type <type> --term all|short-term|long-term",
    "  --export-date YYYY-MM-DD --verify-seal --allow-unsealed --penny-tolerance --skip-balance-sheet --json",
  ];
  if (isInteractive) {
    lines.push("", "Star on GitHub: " + REPO_URL, "Feedback: " + REPO_URL + "/issues/new/choose");
  }
  return lines.join("\n") + "\n";
}

function buildExportJsonSummary(
  gated: GatedExportResult,
  outputPath?: string,
  manifestPath?: string,
): string {
  const { result, manifest } = gated;
  return (
    JSON.stringify(
      {
        format: result.format,
        taxYear: result.taxYear,
        entityType: result.entityType,
        outputPath: outputPath ?? null,
        manifestPath: manifestPath ?? null,
        recordCount: result.recordCount,
        sealVerified: result.sealVerified,
        artifactSha256: manifest.artifactSha256,
        manifestSha256: manifest.manifestSha256,
        balanceSheet: manifest.balanceSheet,
        reconciliation: manifest.reconciliation,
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

function buildGatedOptions(
  cmd: Extract<ParsedCommand, { kind: "export" | "preview" }>,
): GatedExportOptions {
  return {
    format: cmd.format,
    ...(cmd.taxYear !== undefined ? { taxYear: cmd.taxYear } : {}),
    ...(cmd.entityType !== undefined ? { entityType: cmd.entityType } : {}),
    verifySeal: cmd.verifySeal,
    allowUnsealed: cmd.allowUnsealed,
    maxImbalanceCents: cmd.pennyTolerance ? 1n : 0n,
    requireBalancedSheet: !cmd.skipBalanceSheet,
    termFilter: cmd.termFilter,
    ...(cmd.exportDate !== undefined ? { exportDate: cmd.exportDate } : {}),
    ...(cmd.kind === "export" && cmd.attestBy !== undefined
      ? {
          attestation: {
            attestedBy: cmd.attestBy,
            ...(cmd.attestRole !== undefined ? { attestedRole: cmd.attestRole } : {}),
            disclaimerAccepted: true,
          },
        }
      : {}),
  };
}

function runExportExecution(
  cmd: Extract<ParsedCommand, { kind: "export" }>,
  parsed: TaxSummaryJson,
): { gated: GatedExportResult; storedArtifactPath?: string; storedManifestPath?: string } {
  const opts = buildGatedOptions(cmd);
  if (cmd.storeDir !== undefined) {
    const adapter = createTaxExportModuleAdapter({ activeBooksPath: cmd.storeDir });
    const res = adapter.exportWithGate(parsed, { ...opts, persistToStorage: true });
    return {
      gated: res,
      ...(res.artifactPath !== undefined ? { storedArtifactPath: res.artifactPath } : {}),
      ...(res.manifestPath !== undefined ? { storedManifestPath: res.manifestPath } : {}),
    };
  }
  const adapter = createTaxExportModuleAdapter();
  return { gated: adapter.exportWithGate(parsed, opts) };
}

function handleExport(cmd: Extract<ParsedCommand, { kind: "export" }>, io: CliIo): number {
  const parsed = safeJsonParse(io.readTextFile(cmd.inputPath), cmd.inputPath) as TaxSummaryJson;
  const { gated, storedArtifactPath, storedManifestPath } = runExportExecution(cmd, parsed);
  if (cmd.outputPath !== undefined) io.writeFile(cmd.outputPath, gated.result.content);
  if (cmd.manifestPath !== undefined) {
    io.writeFile(cmd.manifestPath, JSON.stringify(gated.manifest, null, 2) + "\n");
  }
  const effectiveOut = cmd.outputPath ?? storedArtifactPath;
  const effectiveManifest = cmd.manifestPath ?? storedManifestPath;
  if (cmd.json) {
    io.writeStdout(buildExportJsonSummary(gated, effectiveOut, effectiveManifest));
    return 0;
  }
  if (effectiveOut === undefined) {
    io.writeStdout(gated.result.content);
    return 0;
  }
  io.writeStdout(
    "Exported " + String(gated.result.recordCount) + " records (" + gated.result.format + ", " +
      String(gated.result.taxYear) + " " + gated.result.entityType + ") -> " + effectiveOut + "\n",
  );
  return 0;
}

function handlePreview(cmd: Extract<ParsedCommand, { kind: "preview" }>, io: CliIo): number {
  const parsed = safeJsonParse(io.readTextFile(cmd.inputPath), cmd.inputPath) as TaxSummaryJson;
  const gated = createTaxExportModuleAdapter().exportWithGate(parsed, buildGatedOptions(cmd));
  const out = cmd.json ? formatPreviewJson(gated, cmd.rows) : formatPreviewText(gated, cmd.rows);
  io.writeStdout(out);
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
          w2Count: res.w2Count,
          k1Count: res.k1Count,
        },
        null,
        2,
      ) + "\n",
    );
    return 0;
  }
  io.writeStdout(
    "VALID TaxSummaryJson v1.0 | balanced=" + String(res.balanced) + " | seal=" + String(res.sealVerified) +
      " | rollups=" + String(res.rollupCount) +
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
        " LAC=" + e.lacerteCode + " DRK=" + e.drakeCode + " TA=" + e.taxActCode,
    ),
  ];
  io.writeStdout(lines.join("\n") + "\n");
  return 0;
}

async function handleUpdate(
  cmd: Extract<ParsedCommand, { kind: "check-update" | "update" }>,
  io: CliIo,
): Promise<number> {
  return executeUpdateCommand(
    { apply: cmd.kind === "update" ? true : cmd.apply, dryRun: cmd.dryRun, json: cmd.json },
    io,
  );
}

function executeSyncMetaCommand(
  cmd: Extract<ParsedCommand, { kind: "help" | "version" | "feedback" }>,
  io: CliIo,
): number {
  if (cmd.kind === "help") {
    io.writeStdout(formatHelpText(io.isInteractive));
    return 0;
  }
  if (cmd.kind === "version") {
    io.writeStdout(PACKAGE_VERSION + "\n");
    return 0;
  }
  const text = formatFeedbackOutput(cmd.mode, io.isInteractive, cmd.note);
  if (text.length > 0) io.writeStdout(text);
  return 0;
}

/** Dispatches a parsed CLI command using the supplied I/O interface. */
export async function executeCommand(cmd: ParsedCommand, io: CliIo): Promise<number> {
  if (cmd.kind === "help" || cmd.kind === "version" || cmd.kind === "feedback") {
    return executeSyncMetaCommand(cmd, io);
  }
  if (cmd.kind === "export") return handleExport(cmd, io);
  if (cmd.kind === "preview") return handlePreview(cmd, io);
  if (cmd.kind === "validate") return handleValidate(cmd, io);
  if (cmd.kind === "taxonomy") return handleTaxonomy(cmd, io);
  return handleUpdate(cmd, io);
}
