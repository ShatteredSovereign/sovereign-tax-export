/**
 * Bounded ZIP reader for .xlsx workbooks. Caps entry count, uncompressed size,
 * and compression ratio to stop zip bombs (FM-009). Rejects path traversal (FM-008).
 */
import { inflateRawSync } from "node:zlib";
import { fail } from "../errors.js";
import {
  MAX_ZIP_ENTRIES,
  MAX_ZIP_ENTRY_BYTES,
  MAX_ZIP_RATIO,
  MAX_ZIP_TOTAL_BYTES,
} from "./limits.js";

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const EOCD_MIN_LEN = 22;
const CENTRAL_HEADER_LEN = 46;
const LOCAL_HEADER_LEN = 30;
const ZIP_COMMENT_MAX = 65535;
const OFF_EXTRA_LEN = 30;
const OFF_NAME_LEN = 26;
const STORED = 0;
const DEFLATE = 8;

/** One extracted ZIP member. */
export interface ZipMember {
  readonly name: string;
  readonly data: Uint8Array;
}

function findEocd(buf: Buffer): number {
  const min = Math.max(0, buf.length - EOCD_MIN_LEN - ZIP_COMMENT_MAX);
  for (let i = buf.length - EOCD_MIN_LEN; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i;
  }
  fail("INVALID_INPUT", "Workbook is not a valid ZIP archive");
}

function assertSafeZipName(name: string): void {
  if (name.includes("..") || name.startsWith("/") || name.startsWith("\\") || name.includes("\\")) {
    fail("INVALID_INPUT", "Workbook contains an unsafe path: " + name);
  }
}

function inflateDeflate(compressed: Buffer, rawSize: number, name: string): Buffer {
  if (compressed.length > 0 && rawSize / compressed.length > MAX_ZIP_RATIO) {
    fail("INVALID_INPUT", "Workbook entry " + name + " exceeds the compression ratio limit");
  }
  try {
    const out = inflateRawSync(compressed, { maxOutputLength: MAX_ZIP_ENTRY_BYTES });
    if (out.length !== rawSize) fail("INVALID_INPUT", "ZIP entry size mismatch: " + name);
    return out;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "TaxExportError") throw err;
    fail("INVALID_INPUT", "Could not decompress workbook entry " + name);
  }
}

function inflateEntry(method: number, compressed: Buffer, rawSize: number, name: string): Buffer {
  if (rawSize > MAX_ZIP_ENTRY_BYTES) {
    fail("INVALID_INPUT", "Workbook entry " + name + " exceeds the uncompressed size limit");
  }
  if (method === STORED) {
    if (compressed.length !== rawSize) fail("INVALID_INPUT", "Stored ZIP entry size mismatch: " + name);
    return compressed;
  }
  if (method !== DEFLATE) fail("INVALID_INPUT", "Unsupported ZIP compression in " + name);
  return inflateDeflate(compressed, rawSize, name);
}

function readCentralEntry(buf: Buffer, offset: number): { name: string; next: number; local: number; method: number; comp: number; raw: number } {
  if (offset + CENTRAL_HEADER_LEN > buf.length || buf.readUInt32LE(offset) !== CENTRAL_SIG) {
    fail("INVALID_INPUT", "Workbook central directory is truncated");
  }
  const method = buf.readUInt16LE(offset + 10);
  const comp = buf.readUInt32LE(offset + 20);
  const raw = buf.readUInt32LE(offset + 24);
  const nameLen = buf.readUInt16LE(offset + 28);
  const extraLen = buf.readUInt16LE(offset + OFF_EXTRA_LEN);
  const commentLen = buf.readUInt16LE(offset + 32);
  const local = buf.readUInt32LE(offset + 42);
  const nameStart = offset + CENTRAL_HEADER_LEN;
  const name = buf.subarray(nameStart, nameStart + nameLen).toString("utf8");
  assertSafeZipName(name);
  return { name, next: nameStart + nameLen + extraLen + commentLen, local, method, comp, raw };
}

function readLocalData(buf: Buffer, local: number, comp: number): Buffer {
  if (local + LOCAL_HEADER_LEN > buf.length || buf.readUInt32LE(local) !== LOCAL_SIG) {
    fail("INVALID_INPUT", "Workbook local ZIP header is truncated");
  }
  const nameLen = buf.readUInt16LE(local + OFF_NAME_LEN);
  const extraLen = buf.readUInt16LE(local + 28);
  const start = local + LOCAL_HEADER_LEN + nameLen + extraLen;
  const end = start + comp;
  if (end > buf.length) fail("INVALID_INPUT", "Workbook ZIP entry data is truncated");
  return buf.subarray(start, end);
}

/** Reads every file entry from a ZIP/XLSX buffer with bomb and traversal guards. */
export function readZipMembers(bytes: Uint8Array): readonly ZipMember[] {
  const buf = Buffer.from(bytes);
  if (buf.length < EOCD_MIN_LEN) fail("INVALID_INPUT", "Workbook is too small to be an Excel file");
  const eocd = findEocd(buf);
  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (count > MAX_ZIP_ENTRIES) fail("INVALID_INPUT", "Workbook has too many ZIP entries");
  const members: ZipMember[] = [];
  let offset = cdOffset;
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const entry = readCentralEntry(buf, offset);
    offset = entry.next;
    if (entry.name.endsWith("/")) continue;
    const compressed = readLocalData(buf, entry.local, entry.comp);
    const data = inflateEntry(entry.method, compressed, entry.raw, entry.name);
    total += data.length;
    if (total > MAX_ZIP_TOTAL_BYTES) fail("INVALID_INPUT", "Workbook uncompressed size exceeds the limit");
    members.push({ name: entry.name, data: new Uint8Array(data) });
  }
  return members;
}

/** Looks up one ZIP member by exact path. */
export function zipMemberText(members: readonly ZipMember[], name: string): string | undefined {
  const found = members.find((member) => member.name === name);
  return found === undefined ? undefined : Buffer.from(found.data).toString("utf8");
}
