/**
 * CLI handlers for diagnose, k1-import, k1-export, and the CPA workspace.
 */
import { collectRoundTripDiagnostics } from "../diagnostics.js";
import { exportScheduleK1, importScheduleK1, summarizeK1Package } from "../k1/index.js";
import { safeJsonParse } from "../sanitize.js";
import { assertEntityType, assertTaxYear } from "../taxonomy/index.js";
import type { TaxSummaryJson } from "../types.js";
import { startTaxExportUi } from "../ui/start.js";
import type { CliIo } from "./help.js";
import type { ParsedCommand } from "./parsed-command.js";
import type { DiagnoseCommand, K1ExportCommand, K1ImportCommand } from "./expansion-args.js";

type ExpansionCommand = DiagnoseCommand | K1ImportCommand | K1ExportCommand;

function workspaceReadyLine(port: number): string {
  return "Tax Export workspace http://127.0.0.1:" + String(port) + "/\n";
}

/** Binds the Tax Export workspace and prints its loopback URL. */
export async function executeUiCommand(
  cmd: Extract<ParsedCommand, { kind: "ui" }>,
  io: CliIo,
): Promise<number> {
  const handle = await startTaxExportUi({ port: cmd.port });
  io.writeStdout(workspaceReadyLine(handle.port));
  return 0;
}

/** Dispatches diagnose / k1-import / k1-export commands. */
export function executeExpansionCommand(cmd: ExpansionCommand, io: CliIo): number {
  if (cmd.kind === "diagnose") return handleDiagnose(cmd, io);
  if (cmd.kind === "k1-import") return handleK1Import(cmd, io);
  return handleK1Export(cmd, io);
}

function inferEntity(doc: TaxSummaryJson, override: DiagnoseCommand["entityType"]): NonNullable<DiagnoseCommand["entityType"]> {
  if (override !== undefined) return override;
  const raw = doc.entity.entityType?.trim().toLowerCase() ?? "";
  if (raw.length === 0) return "1040-sch-c";
  return assertEntityType(raw);
}

function formatDiagnoseText(report: ReturnType<typeof collectRoundTripDiagnostics>): string {
  const lines = [
    "Round-trip diagnostics | " + report.format + " (" + String(report.taxYear) + " " + report.entityType + ")",
    "  Passed: " + String(report.passed),
    "  Unmapped accounts: " + String(report.unmappedAccounts.length),
    "  Balance sheet / Schedule L: " + (report.balanceSheet.balanced ? "TIED" : "MISMATCH") +
      " [" + report.balanceSheet.basis + "]",
    "  Truncated fields: " + String(report.truncatedFields.length),
    "  K-1 cross-foot: " + (report.k1CrossFoot === null ? "n/a" : report.k1CrossFoot.boxesBalanced ? "TIED" : "MISMATCH"),
  ];
  for (const err of report.errors) lines.push("  ERROR: " + err);
  for (const acct of report.unmappedAccounts) {
    lines.push("  UNMAPPED: " + acct.accountNumber + " " + acct.accountName + " (" + acct.category + ")");
  }
  for (const cut of report.truncatedFields) {
    lines.push("  TRUNCATED: " + cut.field + " " + cut.original + " -> " + cut.truncated);
  }
  return lines.join("\n") + "\n";
}

/** Runs the diagnose command and writes structured diagnostics. */
export function handleDiagnose(cmd: DiagnoseCommand, io: CliIo): number {
  const parsed = safeJsonParse(io.readTextFile(cmd.inputPath), cmd.inputPath) as TaxSummaryJson;
  const taxYear = cmd.taxYear ?? assertTaxYear(parsed.taxYear);
  const entityType = inferEntity(parsed, cmd.entityType);
  const k1Package =
    cmd.k1Path !== undefined && cmd.k1Format !== undefined
      ? importScheduleK1(io.readTextFile(cmd.k1Path), cmd.k1Format)
      : undefined;
  const report = collectRoundTripDiagnostics(parsed, {
    format: cmd.format,
    taxYear,
    entityType,
    allowUnsealed: cmd.allowUnsealed || !cmd.verifySeal,
    verifySeal: cmd.verifySeal,
    ...(k1Package !== undefined ? { k1Package } : {}),
  });
  io.writeStdout(cmd.json ? JSON.stringify(report, null, 2) + "\n" : formatDiagnoseText(report));
  return report.passed ? 0 : 1;
}

/** Runs the k1-import command, cross-foots, and writes the structured package. */
export function handleK1Import(cmd: K1ImportCommand, io: CliIo): number {
  const pkg = importScheduleK1(io.readTextFile(cmd.inputPath), cmd.format);
  if (cmd.json) {
    io.writeStdout(JSON.stringify(pkg, null, 2) + "\n");
    return 0;
  }
  io.writeStdout("Imported " + summarizeK1Package(pkg) + "\n");
  return 0;
}

/** Runs the k1-export command after import + cross-foot. */
export function handleK1Export(cmd: K1ExportCommand, io: CliIo): number {
  const pkg = importScheduleK1(io.readTextFile(cmd.inputPath), cmd.inputFormat);
  const exported = exportScheduleK1(pkg, cmd.format);
  if (cmd.outputPath !== undefined) io.writeFile(cmd.outputPath, exported.content);
  if (cmd.json) {
    io.writeStdout(
      JSON.stringify(
        {
          format: exported.format,
          partnerCount: exported.partnerCount,
          boxCount: exported.boxCount,
          outputPath: cmd.outputPath ?? null,
        },
        null,
        2,
      ) + "\n",
    );
    return 0;
  }
  if (cmd.outputPath === undefined) {
    io.writeStdout(exported.content);
    return 0;
  }
  io.writeStdout(
    "Exported Schedule K-1 " + exported.format + " (" + String(exported.partnerCount) + " partners) -> " +
      cmd.outputPath + "\n",
  );
  return 0;
}
