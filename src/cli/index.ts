/**
 * Pure, testable CLI entry point for sovereign-tax-export.
 */
import { TaxExportError } from "../errors.js";
import { parseCliArgs } from "./args.js";
import { executeCommand } from "./commands.js";
import type { CliIo } from "./help.js";

export type { CliIo } from "./help.js";
export { formatHelpText } from "./help.js";
export { parseCliArgs } from "./args.js";
export type { ParsedCommand } from "./parsed-command.js";
export { runCheckUpdate, type CheckUpdateResult, type FetchLike } from "./check-update.js";
export { buildFeedbackUrl, formatFeedbackOutput, redactSensitiveText } from "./feedback.js";

function taxExportExitCode(err: TaxExportError): number {
  return err.code === "CLI_USAGE_ERROR" ? 2 : 1;
}

function reportCliFailure(err: unknown, io: CliIo): number {
  if (err instanceof TaxExportError) {
    io.writeStderr("Error [" + err.code + "]: " + err.message + "\n");
    if (err.diagnosticHint !== undefined) io.writeStderr(err.diagnosticHint + "\n");
    return taxExportExitCode(err);
  }
  const detail = err instanceof Error ? err.message : String(err);
  io.writeStderr("Error: " + detail + "\n");
  return 1;
}

/** Runs the CLI with the given argv and I/O adapter, returning a POSIX exit code. */
export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  try {
    const cmd = parseCliArgs(argv);
    return await executeCommand(cmd, io);
  } catch (err: unknown) {
    return reportCliFailure(err, io);
  }
}
export {
  BUILD_AGE_HINT_DAYS,
  TOOL_RELEASE_DATE,
  buildAgeDays,
  buildAgeHintLine,
  isAgeHintSuppressed,
  parseIsoDateUtc,
  type BuildAgeHintInput,
} from "./update-notice.js";
export {
  applyUpdate,
  classifyInstallPath,
  detectInstallMode,
  detectLocalPackageManager,
  isGlobalInstall,
  spawnTarget,
  upgradeCommandFor,
  type ApplyUpdateOptions,
  type CommandRunner,
  type InstallDetectInput,
  type InstallMode,
  type PackageManager,
  type UpdateOutcome,
} from "./self-update.js";
export { executeUpdateCommand, type UpdateCommandIo, type UpdateCommandOptions } from "./update-command.js";
