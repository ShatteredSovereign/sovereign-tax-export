/**
 * Symlink-safe, bounded input reader and atomic output writer for CLI file I/O.
 */
import { randomUUID } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  fsyncSync,
  lstatSync,
  openSync,
  readSync,
  renameSync,
  rmSync,
  writeSync,
} from "node:fs";
import { fail, TaxExportError } from "../errors.js";

/** Default maximum size for an input TaxSummaryJson file (16 MiB). */
export const DEFAULT_MAX_INPUT_BYTES = 16 * 1024 * 1024;

const NOFOLLOW_FLAG = (constants as { O_NOFOLLOW?: number }).O_NOFOLLOW ?? 0;
const READ_FLAGS = constants.O_RDONLY | NOFOLLOW_FLAG;

function errnoCode(err: unknown): string | undefined {
  return (err as NodeJS.ErrnoException).code;
}

function rethrowFsError(err: unknown, action: string, filePath: string): never {
  if (err instanceof TaxExportError) throw err;
  const code = errnoCode(err);
  fail("INVALID_INPUT", action + " " + filePath + (code !== undefined ? " (" + code + ")" : ""));
}

function rejectExistingSymlink(filePath: string): void {
  try {
    if (lstatSync(filePath).isSymbolicLink()) {
      fail("INVALID_INPUT", "Refusing to follow symbolic link: " + filePath);
    }
  } catch (err: unknown) {
    if (errnoCode(err) === "ENOENT") return;
    rethrowFsError(err, "Cannot inspect path", filePath);
  }
}

function readOpenedUtf8(filePath: string, maxBytes: number): string {
  const fd = openSync(filePath, READ_FLAGS);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) fail("INVALID_INPUT", "Input path is not a regular file: " + filePath);
    if (stat.size > maxBytes) {
      fail("INVALID_INPUT", "Input file exceeds maximum allowed size (" + String(maxBytes) + " bytes)");
    }
    const buf = Buffer.allocUnsafe(stat.size);
    const bytesRead = readSync(fd, buf, 0, stat.size, 0);
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    closeSync(fd);
  }
}

/** Reads a UTF-8 input file safely without following symlinks and with a finite size cap. */
export function readInputFileSafe(
  filePath: string,
  maxBytes: number = DEFAULT_MAX_INPUT_BYTES,
): string {
  if (!Number.isFinite(maxBytes) || maxBytes < 1) {
    fail("INVALID_INPUT", "maxBytes must be a finite positive number");
  }
  rejectExistingSymlink(filePath);
  try {
    return readOpenedUtf8(filePath, maxBytes);
  } catch (err: unknown) {
    rethrowFsError(err, "Cannot read input file", filePath);
  }
}

/** Writes an export output file atomically via temp-file + fsync + rename, refusing symlink targets. */
export function writeOutputFileAtomic(filePath: string, data: string | Uint8Array): void {
  rejectExistingSymlink(filePath);
  const tmpPath = filePath + "." + String(process.pid) + "." + randomUUID() + ".tmp";
  const payload = typeof data === "string" ? Buffer.from(data, "utf8") : data;
  try {
    const fd = openSync(tmpPath, "wx", 0o600);
    try {
      writeSync(fd, payload);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmpPath, filePath);
  } catch (err: unknown) {
    rmSync(tmpPath, { force: true });
    rethrowFsError(err, "Cannot write output file", filePath);
  }
}
