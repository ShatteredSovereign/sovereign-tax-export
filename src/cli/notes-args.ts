/**
 * CLI parsers for offline `check-update` and `whats-new`.
 */

import { PACKAGE_VERSION } from "../types.js";
import { fail } from "../errors.js";
import {
  assertKnownFlags,
  getStr,
  hasBool,
  parseFlags,
} from "./flag-guard.js";
import { assertCliVersion, type CheckUpdateNotesCommand, type WhatsNewCommand } from "./notes-commands.js";

const CHECK_UPDATE_ALLOWED: ReadonlySet<string> = new Set([
  "--from", "--to", "--changelog", "--json", "--help", "-h",
]);

const WHATS_NEW_ALLOWED: ReadonlySet<string> = new Set([
  "--dismiss", "--state", "--changelog", "--json", "--help", "-h",
]);

/** Parse `check-update [--from <ver>] [--to <ver>] [--json] [--changelog <path>]`. */
export function parseCheckUpdateNotesCommand(tokens: readonly string[]): CheckUpdateNotesCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, CHECK_UPDATE_ALLOWED, "check-update");
  rejectPositionals(bag.positionals, "check-update");
  const fromRaw = getStr(bag.flags, "--from") ?? "0.0.0";
  const toRaw = getStr(bag.flags, "--to") ?? PACKAGE_VERSION;
  const changelogPath = getStr(bag.flags, "--changelog");
  return {
    kind: "check-update",
    fromVersion: assertCliVersion(fromRaw, "--from"),
    toVersion: assertCliVersion(toRaw, "--to"),
    json: hasBool(bag.flags, "--json"),
    ...(changelogPath !== undefined ? { changelogPath } : {}),
  };
}

/** Parse `whats-new [--dismiss] [--state <path>] [--json] [--changelog <path>]`. */
export function parseWhatsNewCommand(tokens: readonly string[]): WhatsNewCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, WHATS_NEW_ALLOWED, "whats-new");
  rejectPositionals(bag.positionals, "whats-new");
  const statePath = getStr(bag.flags, "--state");
  const changelogPath = getStr(bag.flags, "--changelog");
  return {
    kind: "whats-new",
    dismiss: hasBool(bag.flags, "--dismiss"),
    json: hasBool(bag.flags, "--json"),
    ...(statePath !== undefined ? { statePath } : {}),
    ...(changelogPath !== undefined ? { changelogPath } : {}),
  };
}

function rejectPositionals(positionals: readonly string[], command: string): void {
  if (positionals.length === 0) return;
  fail("CLI_USAGE_ERROR", "Unexpected argument for " + command + ": " + String(positionals[0]));
}
