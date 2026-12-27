/**
 * CLI handlers for the explicit opt-in `update` command.
 *
 * @packageDocumentation
 */

import { runCheckUpdate, type CheckUpdateResult, type FetchLike } from "./check-update.js";
import {
  applyUpdate,
  detectInstallMode,
  detectLocalPackageManager,
  isGlobalInstall,
  type CommandRunner,
  type InstallMode,
  type UpdateOutcome,
} from "./self-update.js";

import { fail } from "../errors.js";

const PACKAGE_NAME = "sovereign-tax-export";
const UPDATE_ALLOWED_FLAGS: ReadonlySet<string> = new Set(["--json", "--dry-run", "--quiet"]);

/** Parsed update command. */
export type ParsedUpdateCommand = { readonly kind: "update"; readonly json: boolean; readonly dryRun: boolean };

/** Parse flags for `update`. */
export function parseUpdateCommand(kind: "update", tokens: readonly string[]): ParsedUpdateCommand {
  const unknown = tokens.find((t) => !UPDATE_ALLOWED_FLAGS.has(t));
  if (unknown !== undefined) fail("CLI_USAGE_ERROR", `Unknown option for ${kind}: ${unknown}`);
  const flags = new Set(tokens);
  return { kind: "update", json: flags.has("--json"), dryRun: flags.has("--dry-run") };
}

/** Minimal I/O subset needed by update commands. */
export interface UpdateCommandIo {
  readonly writeStdout: (data: string) => void;
  readonly writeStderr: (text: string) => void;
  readonly fetchImpl?: FetchLike;
  readonly scriptPath?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly commandRunner?: CommandRunner;
}

/** Parsed options for update / check-update commands. */
export interface UpdateCommandOptions {
  readonly apply: boolean;
  readonly dryRun: boolean;
  readonly json: boolean;
}

function detectMode(io: UpdateCommandIo): { readonly mode: InstallMode; readonly scriptPath: string | undefined } {
  const scriptPath = io.scriptPath ?? process.argv[1];
  return { mode: detectInstallMode({ scriptPath, env: io.env ?? {} }), scriptPath };
}

function describeOutcome(result: CheckUpdateResult, outcome: UpdateOutcome): string {
  const head = `Update available: ${result.currentVersion} -> ${result.latestVersion ?? ""} (install: ${outcome.installMode})`;
  if (outcome.applied) return `${head}\nUpdated with: ${outcome.upgradeCommand}\n`;
  if (outcome.dryRun) return `${head}\nDry run: would run: ${outcome.upgradeCommand}\n`;
  if (isGlobalInstall(outcome.installMode)) return `${head}\nRun: ${outcome.upgradeCommand}\n`;
  return `${head}\nThis install is not modified automatically. To upgrade, run:\n  ${outcome.upgradeCommand}\n`;
}

function finishApply(result: CheckUpdateResult, opts: UpdateCommandOptions, io: UpdateCommandIo): number {
  const { mode, scriptPath } = detectMode(io);
  const outcome = applyUpdate({
    packageName: PACKAGE_NAME,
    installMode: mode,
    localManager: detectLocalPackageManager(scriptPath),
    dryRun: opts.dryRun,
    ...(io.commandRunner !== undefined ? { runner: io.commandRunner } : {}),
  });
  if (opts.json) {
    io.writeStdout(JSON.stringify({ ...result, update: outcome }, null, 2) + "\n");
    return outcome.error === undefined ? 0 : 1;
  }
  if (outcome.error !== undefined) {
    io.writeStderr(`Update failed: ${outcome.error}\nRun manually: ${outcome.upgradeCommand}\n`);
    return 1;
  }
  io.writeStdout(describeOutcome(result, outcome));
  return 0;
}

function reportNoChange(result: CheckUpdateResult, opts: UpdateCommandOptions, io: UpdateCommandIo): number {
  if (opts.json) {
    io.writeStdout(JSON.stringify(result, null, 2) + "\n");
    return result.error === undefined ? 0 : 1;
  }
  if (result.error !== undefined) {
    io.writeStderr("Update check failed: " + result.error + "\n");
    return 1;
  }
  const status = result.updateAvailable
    ? "Update available: " + result.currentVersion + " -> " + String(result.latestVersion)
    : "Up to date: v" + result.currentVersion;
  io.writeStdout(status + "\n");
  return 0;
}

/**
 * Execute `check-update [--apply] [--dry-run] [--json]` or `update [--dry-run] [--json]`.
 */
export async function executeUpdateCommand(opts: UpdateCommandOptions, io: UpdateCommandIo): Promise<number> {
  const result = await runCheckUpdate(io.fetchImpl);
  const canApply = opts.apply && result.error === undefined && result.updateAvailable;
  return canApply ? finishApply(result, opts, io) : reportNoChange(result, opts, io);
}

export type { FetchLike } from "./check-update.js";
export type { CommandRunner } from "./self-update.js";
