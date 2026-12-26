/**
 * CLI handlers for offline `check-update` changelog deltas and dismissible What's New.
 * Never performs network I/O.
 */

import { computeChangelogDelta } from "../changelog/delta.js";
import { formatChangelogDelta, formatChangelogDeltaJson } from "../changelog/format.js";
import { PACKAGE_VERSION } from "../types.js";
import { fail } from "../errors.js";
import { loadLocalChangelog } from "./changelog-load.js";
import type { CliIo } from "./help.js";
import {
  dismissWhatsNew,
  loadWhatsNewState,
  resolveWhatsNewStatePath,
  shouldShowWhatsNew,
  whatsNewFromVersion,
} from "./whats-new-state.js";
import { assertSafeLocalPath } from "./safe-path.js";
import { executeUpdateCommand } from "./update-command.js";

export { executeUpdateCommand };

/** Parsed `check-update` command. */
export interface CheckUpdateNotesCommand {
  readonly kind: "check-update";
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly changelogPath?: string;
  readonly json: boolean;
}

/** Parsed `whats-new` command. */
export interface WhatsNewCommand {
  readonly kind: "whats-new";
  readonly dismiss: boolean;
  readonly statePath?: string;
  readonly changelogPath?: string;
  readonly json: boolean;
}

/** Run offline `check-update` against local CHANGELOG.md. */
export function executeCheckUpdateNotes(cmd: CheckUpdateNotesCommand, io: CliIo): number {
  const markdown = loadLocalChangelog({
    ...(cmd.changelogPath !== undefined ? { explicitPath: cmd.changelogPath } : {}),
    ...(io.scriptPath !== undefined ? { scriptPath: io.scriptPath } : {}),
  });
  const delta = computeChangelogDelta(markdown, cmd.fromVersion, cmd.toVersion);
  io.writeStdout(cmd.json ? formatChangelogDeltaJson(delta) : formatChangelogDelta(delta));
  return 0;
}

/** Run dismissible `whats-new` against a local state file. */
export function executeWhatsNew(cmd: WhatsNewCommand, io: CliIo): number {
  const statePath = resolveCommandStatePath(cmd, io);
  if (cmd.dismiss) return emitDismiss(statePath, cmd.json, io);
  return emitWhatsNew(cmd, statePath, io);
}

function resolveCommandStatePath(cmd: WhatsNewCommand, io: CliIo): string {
  if (cmd.statePath !== undefined) return assertSafeLocalPath(cmd.statePath, "state");
  return resolveWhatsNewStatePath(io.env ?? {}, io.homedir);
}

function emitDismiss(statePath: string, json: boolean, io: CliIo): number {
  const state = dismissWhatsNew(statePath, PACKAGE_VERSION);
  if (json) {
    io.writeStdout(JSON.stringify({ dismissed: true, version: PACKAGE_VERSION, state }, null, 2) + "\n");
    return 0;
  }
  io.writeStdout("What's New dismissed for v" + PACKAGE_VERSION + ".\n");
  return 0;
}

function emitWhatsNew(cmd: WhatsNewCommand, statePath: string, io: CliIo): number {
  const state = loadWhatsNewState(statePath);
  const show = shouldShowWhatsNew(state, PACKAGE_VERSION);
  const markdown = loadLocalChangelog({
    ...(cmd.changelogPath !== undefined ? { explicitPath: cmd.changelogPath } : {}),
    ...(io.scriptPath !== undefined ? { scriptPath: io.scriptPath } : {}),
  });
  const delta = computeChangelogDelta(markdown, whatsNewFromVersion(state), PACKAGE_VERSION);
  writeWhatsNewOutput(cmd.json, io, { show, statePath, delta });
  return 0;
}

function writeWhatsNewOutput(
  json: boolean,
  io: CliIo,
  view: {
    readonly show: boolean;
    readonly statePath: string;
    readonly delta: ReturnType<typeof computeChangelogDelta>;
  },
): void {
  if (json) {
    io.writeStdout(
      JSON.stringify({ show: view.show, version: PACKAGE_VERSION, statePath: view.statePath, delta: view.delta }, null, 2) +
        "\n",
    );
    return;
  }
  if (!view.show) {
    io.writeStdout("No unseen release notes.\n");
    return;
  }
  io.writeStdout(formatChangelogDelta(view.delta));
}

/** Require a numbered or unreleased version flag value. */
export function assertCliVersion(raw: string, flag: string): string {
  const trimmed = raw.trim();
  if (trimmed.toLowerCase() === "unreleased") return "unreleased";
  if (!/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(trimmed)) {
    fail("CLI_USAGE_ERROR", flag + " must be a semantic version such as 0.2.0");
  }
  return trimmed.replace(/^v/i, "");
}
