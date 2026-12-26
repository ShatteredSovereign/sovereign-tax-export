/**
 * Load a local or packaged CHANGELOG.md. Zero network calls.
 */

import { closeSync, existsSync, openSync, readSync, statSync } from "node:fs";
import * as path from "node:path";
import { fail, TaxExportError } from "../errors.js";
import { assertSafeLocalPath } from "./safe-path.js";

const MAX_CHANGELOG_BYTES = 1_048_576;
const MAX_ROOT_WALK = 6;

/** Read options for locating a local changelog. */
export interface ChangelogLoadInput {
  readonly explicitPath?: string;
  readonly scriptPath?: string;
  readonly cwd?: string;
}

/** Resolve and read CHANGELOG.md from an explicit path or the local package. */
export function loadLocalChangelog(input: ChangelogLoadInput): string {
  return readChangelogText(resolveChangelogPath(input));
}

function resolveChangelogPath(input: ChangelogLoadInput): string {
  if (input.explicitPath !== undefined) return assertSafeLocalPath(input.explicitPath, "changelog");
  for (const candidate of candidateChangelogPaths(input.scriptPath, input.cwd ?? process.cwd())) {
    if (isReadableFile(candidate)) return assertSafeLocalPath(candidate, "changelog");
  }
  fail("INVALID_INPUT", "Unable to read local CHANGELOG.md");
}

function candidateChangelogPaths(scriptPath: string | undefined, cwd: string): string[] {
  const roots: string[] = [];
  const packageRoot = findPackageRoot(scriptPath);
  if (packageRoot !== null) roots.push(packageRoot);
  if (cwd.trim() !== "") roots.push(path.resolve(cwd));
  return uniquePaths(roots).map((root) => path.join(root, "CHANGELOG.md"));
}

function uniquePaths(paths: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of paths) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function findPackageRoot(scriptPath: string | undefined): string | null {
  if (scriptPath === undefined || scriptPath.trim() === "") return null;
  let dir = path.dirname(path.resolve(scriptPath));
  for (let i = 0; i < MAX_ROOT_WALK; i += 1) {
    if (existsSync(path.join(dir, "package.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

function isReadableFile(filePath: string): boolean {
  try {
    const stat = statSync(filePath);
    return stat.isFile() && stat.size <= MAX_CHANGELOG_BYTES;
  } catch {
    // intentional-fallback: a missing candidate is skipped so the next root can be tried.
    return false;
  }
}

function readChangelogText(filePath: string): string {
  try {
    const stat = statSync(filePath);
    if (!stat.isFile()) fail("INVALID_INPUT", "CHANGELOG.md is not a regular file");
    if (stat.size > MAX_CHANGELOG_BYTES) fail("INVALID_INPUT", "CHANGELOG.md exceeds maximum allowed size");
    return readBoundedUtf8(filePath, MAX_CHANGELOG_BYTES);
  } catch (err: unknown) {
    if (isTaxExport(err)) throw err;
    fail("INVALID_INPUT", "Unable to read local CHANGELOG.md");
  }
}

function readBoundedUtf8(filePath: string, maxBytes: number): string {
  const fd = openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(maxBytes + 1);
    const bytesRead = readSync(fd, buf, 0, buf.length, 0);
    if (bytesRead > maxBytes) fail("INVALID_INPUT", "CHANGELOG.md exceeds maximum allowed size");
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    closeSync(fd);
  }
}

function isTaxExport(err: unknown): boolean {
  return err instanceof TaxExportError;
}
