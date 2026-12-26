/**
 * Local first-launch What's New state. Reads and writes a caller-supplied
 * state file only. Never phones home and refuses vault directories.
 */

import { closeSync, existsSync, mkdirSync, openSync, readSync, renameSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fail, TaxExportError } from "../errors.js";
import { compareSemver, normalizeVersion } from "../changelog/semver.js";
import { assertSafeLocalPath } from "./safe-path.js";

/** On-disk What's New state. */
export interface WhatsNewStateFile {
  readonly lastSeenVersion: string | null;
  readonly dismissedVersion: string | null;
}

const STATE_FILE_MODE = 0o600;
const MAX_STATE_BYTES = 4096;

/** Empty What's New state for a first launch. */
export function emptyWhatsNewState(): WhatsNewStateFile {
  return { lastSeenVersion: null, dismissedVersion: null };
}

/**
 * Resolve the default local state path from injected environment values.
 * Callers may override with `SOVEREIGN_WHATS_NEW_STATE`.
 */
export function resolveWhatsNewStatePath(
  env: Readonly<Record<string, string | undefined>>,
  homedir: string = os.homedir(),
): string {
  const override = env["SOVEREIGN_WHATS_NEW_STATE"]?.trim();
  if (override !== undefined && override !== "") return assertSafeLocalPath(override, "state");
  const xdg = env["XDG_CONFIG_HOME"]?.trim();
  const base = xdg !== undefined && xdg !== "" ? xdg : path.join(homedir, ".config");
  return assertSafeLocalPath(path.join(base, "sovereign-tax-export", "whats-new.json"), "state");
}

/** Load What's New state; missing or malformed files are treated as first launch. */
export function loadWhatsNewState(statePath: unknown): WhatsNewStateFile {
  const resolved = assertSafeLocalPath(statePath, "state");
  const raw = readStateFile(resolved);
  if (raw === null) return emptyWhatsNewState();
  return parseState(raw);
}

/** Persist dismissed/seen version. Fails closed when the write cannot complete. */
export function dismissWhatsNew(statePath: unknown, version: unknown): WhatsNewStateFile {
  const resolved = assertSafeLocalPath(statePath, "state");
  const normalized = normalizeVersion(version);
  if (normalized === null || normalized === "unreleased") {
    fail("CLI_USAGE_ERROR", "What's New dismiss requires a numbered package version");
  }
  const next: WhatsNewStateFile = { lastSeenVersion: normalized, dismissedVersion: normalized };
  writeStateFile(resolved, next);
  return next;
}

/**
 * Return true when a dismissible What's New report should be shown.
 * First launch and upgrades after a prior dismiss both return true.
 */
export function shouldShowWhatsNew(state: WhatsNewStateFile, currentVersion: unknown): boolean {
  const current = normalizeVersion(currentVersion);
  if (current === null || current === "unreleased") return false;
  if (state.dismissedVersion === null) return true;
  return compareSemver(current, state.dismissedVersion) > 0;
}

/** Version used as the exclusive lower bound for unseen notes. */
export function whatsNewFromVersion(state: WhatsNewStateFile): string {
  return state.dismissedVersion ?? state.lastSeenVersion ?? "0.0.0";
}

function readStateFile(resolved: string): string | null {
  if (!existsSync(resolved)) return null;
  try {
    const text = readBoundedUtf8(resolved, MAX_STATE_BYTES);
    if (text.length > MAX_STATE_BYTES) fail("INVALID_INPUT", "What's New state file exceeds maximum allowed size");
    return text;
  } catch (err: unknown) {
    if (isTaxExport(err)) throw err;
    fail("INVALID_INPUT", "Cannot read What's New state file");
  }
}

function parseState(raw: string): WhatsNewStateFile {
  try {
    const parsed = JSON.parse(raw) as { lastSeenVersion?: unknown; dismissedVersion?: unknown };
    return {
      lastSeenVersion: normalizeVersion(parsed.lastSeenVersion),
      dismissedVersion: normalizeVersion(parsed.dismissedVersion),
    };
  } catch {
    // intentional-fallback: malformed state is treated as unseen first launch.
    return emptyWhatsNewState();
  }
}

function writeStateFile(resolved: string, state: WhatsNewStateFile): void {
  const payload = JSON.stringify(state, null, 2) + "\n";
  const tmp = resolved + ".tmp";
  try {
    mkdirSync(path.dirname(resolved), { recursive: true });
    writeFileSync(tmp, payload, { encoding: "utf8", mode: STATE_FILE_MODE });
    renameSync(tmp, resolved);
  } catch (err: unknown) {
    fail("INVALID_INPUT", "Cannot write What's New state file" + errnoSuffix(err));
  }
}

function readBoundedUtf8(filePath: string, maxBytes: number): string {
  const fd = openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(maxBytes + 1);
    const bytesRead = readSync(fd, buf, 0, buf.length, 0);
    if (bytesRead > maxBytes) fail("INVALID_INPUT", "What's New state file exceeds maximum allowed size");
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    closeSync(fd);
  }
}

function errnoSuffix(err: unknown): string {
  const code = (err as NodeJS.ErrnoException).code;
  return code !== undefined ? " (" + code + ")" : "";
}

function isTaxExport(err: unknown): boolean {
  return err instanceof TaxExportError;
}
