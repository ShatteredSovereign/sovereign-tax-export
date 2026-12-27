/**
 * Fail-closed local path guard for changelog and What's New state files.
 * Refuses vault directories, NUL bytes, encoded traversal, and symlink targets
 * while allowing ancestor OS symlinks such as macOS `/var` -> `/private/var`.
 */

import { lstatSync, realpathSync, type Stats } from "node:fs";
import * as path from "node:path";
import { fail } from "../errors.js";

const VAULT_SEGMENTS: ReadonlySet<string> = new Set([
  "vault",
  "vaults",
  ".vault",
  "sovereign-vault",
  ".sovereign-vault",
]);
const ENCODED_TRAVERSAL = /%(?:2e){2}|%2e%2e|%2f|%5c/i;
const MAX_ANCESTOR_DEPTH = 64;

/** Validate a local changelog or state path and return a native resolved path. */
export function assertSafeLocalPath(filePath: unknown, label: string): string {
  const raw = requirePathString(filePath, label);
  rejectEncodedOrNul(raw, label);
  rejectVaultSegments(raw, label);
  if (isForeignWindowsPath(raw)) return preserveNativeSeparators(raw, raw);
  const resolved = path.resolve(raw);
  rejectVaultSegments(resolved, label);
  rejectSymlinkTarget(resolved, label);
  rejectSymlinkEscape(resolved, label);
  return preserveNativeSeparators(raw, resolved);
}

function requirePathString(filePath: unknown, label: string): string {
  if (typeof filePath !== "string" || filePath.trim() === "") {
    fail("CLI_USAGE_ERROR", label + " path must be a non-empty string");
  }
  return filePath;
}

function rejectEncodedOrNul(raw: string, label: string): void {
  if (raw.includes("\0")) fail("CLI_USAGE_ERROR", label + " path must not contain NUL bytes");
  if (ENCODED_TRAVERSAL.test(raw) || decodedHasTraversal(raw)) {
    fail("CLI_USAGE_ERROR", label + " path must not contain encoded traversal");
  }
}

function decodedHasTraversal(raw: string): boolean {
  try {
    const decoded = decodeURIComponent(raw);
    return decoded !== raw && pathSegments(decoded).includes("..");
  } catch {
    // intentional-fallback: malformed percent-encoding is treated as hostile input.
    return /%/.test(raw);
  }
}

function rejectVaultSegments(filePath: string, label: string): void {
  if (pathSegments(filePath).some((segment) => VAULT_SEGMENTS.has(segment.toLowerCase()))) {
    fail("CLI_USAGE_ERROR", label + " path refuses vault directories");
  }
}

function pathSegments(filePath: string): string[] {
  return filePath.split(/[\\/]/).filter((part) => part.length > 0);
}

function isForeignWindowsPath(filePath: string): boolean {
  return process.platform !== "win32" && (/^[a-zA-Z]:[\\/]/.test(filePath) || filePath.includes("\\"));
}

function rejectSymlinkTarget(resolved: string, label: string): void {
  try {
    if (lstatSync(resolved).isSymbolicLink()) {
      fail("CLI_USAGE_ERROR", label + " path refuses symbolic links");
    }
  } catch (err: unknown) {
    if (isCliUsage(err)) throw err;
    if (isMissingPath(err)) return;
    fail("CLI_USAGE_ERROR", "Cannot inspect " + label + " path");
  }
}

function rejectSymlinkEscape(resolved: string, label: string): void {
  let current = path.dirname(resolved);
  for (let depth = 0; depth < MAX_ANCESTOR_DEPTH; depth += 1) {
    inspectAncestor(current, label);
    const parent = path.dirname(current);
    if (parent === current) return;
    current = parent;
  }
}

function inspectAncestorStat(stat: Stats, current: string, label: string): void {
  if (stat.isSymbolicLink()) {
    rejectVaultSegments(realpathSync(current), label);
    return;
  }
  if (!stat.isDirectory()) fail("CLI_USAGE_ERROR", label + " path parent is not a directory");
}

function inspectAncestor(current: string, label: string): void {
  try {
    inspectAncestorStat(lstatSync(current), current, label);
  } catch (err: unknown) {
    if (isCliUsage(err)) throw err;
    if (isMissingPath(err)) return;
    fail("CLI_USAGE_ERROR", "Cannot inspect " + label + " path");
  }
}

function preserveNativeSeparators(original: string, resolved: string): string {
  if (original.includes("\\") || /^[a-zA-Z]:/.test(original)) return resolved.replace(/\//g, "\\");
  return resolved;
}

function errnoCode(err: unknown): string | undefined {
  return (err as NodeJS.ErrnoException).code;
}

function isMissingPath(err: unknown): boolean {
  const code = errnoCode(err);
  return code === "ENOENT" || code === "ENOTDIR";
}

function isCliUsage(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: unknown }).code === "CLI_USAGE_ERROR";
}
