/**
 * Minimal deterministic ZIP archive builder (RFC 1951 DEFLATE via node:zlib + IEEE CRC-32)
 * used by the pure-TypeScript .xlsx OOXML emitter. Zero external dependencies.
 */
import { deflateRawSync } from "node:zlib";

/** Single file entry to pack into a ZIP archive. */
export interface ZipEntry {
  readonly name: string;
  readonly data: Uint8Array;
}

const CRC_TABLE_LEN = 256;
const CRC_BIT_WIDTH = 8;
const CRC_POLY = 0xedb88320;
const CRC_INIT = 0xffffffff;
const BYTE_MASK = 0xff;

const ZIP_VERSION = 20;
const DEFLATE_METHOD = 8;
const DEFLATE_LEVEL = 6;
const FIXED_DOS_DATE = 0x0021;

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;

const LOCAL_HEADER_FIXED_LEN = 30;
const CENTRAL_HEADER_FIXED_LEN = 46;
const EOCD_LEN = 22;

const OFF_VERSION_NEEDED = 4;
const OFF_FLAGS = 6;
const OFF_METHOD = 8;
const OFF_MOD_TIME = 10;
const OFF_MOD_DATE = 12;
const OFF_CRC = 14;
const OFF_COMP_SIZE = 18;
const OFF_RAW_SIZE = 22;
const OFF_NAME_LEN = 26;
const OFF_EXTRA_LEN = 28;

const CENTRAL_OFF_VER_NEEDED = 6;
const CENTRAL_OFF_FLAGS = 8;
const CENTRAL_OFF_METHOD = 10;
const CENTRAL_OFF_MOD_TIME = 12;
const CENTRAL_OFF_MOD_DATE = 14;
const CENTRAL_OFF_CRC = 16;
const CENTRAL_OFF_COMP_SIZE = 20;
const CENTRAL_OFF_RAW_SIZE = 24;
const CENTRAL_OFF_NAME_LEN = 28;
const CENTRAL_OFF_EXTRA_LEN = 30;
const CENTRAL_OFF_COMMENT_LEN = 32;
const CENTRAL_OFF_DISK = 34;
const CENTRAL_OFF_INT_ATTR = 36;
const CENTRAL_OFF_EXT_ATTR = 38;
const CENTRAL_OFF_LOCAL_OFFSET = 42;

const EOCD_OFF_DISK = 4;
const EOCD_OFF_CD_DISK = 6;
const EOCD_OFF_DISK_ENTRIES = 8;
const EOCD_OFF_TOTAL_ENTRIES = 10;
const EOCD_OFF_CD_SIZE = 12;
const EOCD_OFF_CD_OFFSET = 16;
const EOCD_OFF_COMMENT_LEN = 20;

const CRC_TABLE = buildCrcTable();

function buildCrcTable(): Uint32Array {
  const table = new Uint32Array(CRC_TABLE_LEN);
  for (let i = 0; i < CRC_TABLE_LEN; i += 1) {
    let c = i;
    for (let j = 0; j < CRC_BIT_WIDTH; j += 1) {
      c = (c & 1) !== 0 ? CRC_POLY ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
}

/** Computes standard IEEE 802.3 CRC-32 checksum over raw bytes. */
export function crc32(data: Uint8Array): number {
  let crc = CRC_INIT;
  for (let i = 0; i < data.length; i += 1) {
    const byte = data[i] ?? 0;
    const idx = (crc ^ byte) & BYTE_MASK;
    crc = (CRC_TABLE[idx] ?? 0) ^ (crc >>> CRC_BIT_WIDTH);
  }
  return (crc ^ CRC_INIT) >>> 0;
}

function buildLocalHeader(
  nameBytes: Uint8Array,
  crc: number,
  compressedSize: number,
  uncompressedSize: number,
): Buffer {
  const buf = Buffer.alloc(LOCAL_HEADER_FIXED_LEN + nameBytes.length);
  buf.writeUInt32LE(LOCAL_SIG, 0);
  buf.writeUInt16LE(ZIP_VERSION, OFF_VERSION_NEEDED);
  buf.writeUInt16LE(0, OFF_FLAGS);
  buf.writeUInt16LE(DEFLATE_METHOD, OFF_METHOD);
  buf.writeUInt16LE(0, OFF_MOD_TIME);
  buf.writeUInt16LE(FIXED_DOS_DATE, OFF_MOD_DATE);
  buf.writeUInt32LE(crc, OFF_CRC);
  buf.writeUInt32LE(compressedSize, OFF_COMP_SIZE);
  buf.writeUInt32LE(uncompressedSize, OFF_RAW_SIZE);
  buf.writeUInt16LE(nameBytes.length, OFF_NAME_LEN);
  buf.writeUInt16LE(0, OFF_EXTRA_LEN);
  Buffer.from(nameBytes).copy(buf, LOCAL_HEADER_FIXED_LEN);
  return buf;
}

function buildCentralHeader(
  nameBytes: Uint8Array,
  meta: { crc: number; compSize: number; rawSize: number; offset: number },
): Buffer {
  const buf = Buffer.alloc(CENTRAL_HEADER_FIXED_LEN + nameBytes.length);
  buf.writeUInt32LE(CENTRAL_SIG, 0);
  buf.writeUInt16LE(ZIP_VERSION, OFF_VERSION_NEEDED);
  buf.writeUInt16LE(ZIP_VERSION, CENTRAL_OFF_VER_NEEDED);
  buf.writeUInt16LE(0, CENTRAL_OFF_FLAGS);
  buf.writeUInt16LE(DEFLATE_METHOD, CENTRAL_OFF_METHOD);
  buf.writeUInt16LE(0, CENTRAL_OFF_MOD_TIME);
  buf.writeUInt16LE(FIXED_DOS_DATE, CENTRAL_OFF_MOD_DATE);
  buf.writeUInt32LE(meta.crc, CENTRAL_OFF_CRC);
  buf.writeUInt32LE(meta.compSize, CENTRAL_OFF_COMP_SIZE);
  buf.writeUInt32LE(meta.rawSize, CENTRAL_OFF_RAW_SIZE);
  buf.writeUInt16LE(nameBytes.length, CENTRAL_OFF_NAME_LEN);
  buf.writeUInt16LE(0, CENTRAL_OFF_EXTRA_LEN);
  buf.writeUInt16LE(0, CENTRAL_OFF_COMMENT_LEN);
  buf.writeUInt16LE(0, CENTRAL_OFF_DISK);
  buf.writeUInt16LE(0, CENTRAL_OFF_INT_ATTR);
  buf.writeUInt32LE(0, CENTRAL_OFF_EXT_ATTR);
  buf.writeUInt32LE(meta.offset, CENTRAL_OFF_LOCAL_OFFSET);
  Buffer.from(nameBytes).copy(buf, CENTRAL_HEADER_FIXED_LEN);
  return buf;
}

function buildEndOfCentralDir(entryCount: number, centralSize: number, centralOffset: number): Buffer {
  const buf = Buffer.alloc(EOCD_LEN);
  buf.writeUInt32LE(EOCD_SIG, 0);
  buf.writeUInt16LE(0, EOCD_OFF_DISK);
  buf.writeUInt16LE(0, EOCD_OFF_CD_DISK);
  buf.writeUInt16LE(entryCount, EOCD_OFF_DISK_ENTRIES);
  buf.writeUInt16LE(entryCount, EOCD_OFF_TOTAL_ENTRIES);
  buf.writeUInt32LE(centralSize, EOCD_OFF_CD_SIZE);
  buf.writeUInt32LE(centralOffset, EOCD_OFF_CD_OFFSET);
  buf.writeUInt16LE(0, EOCD_OFF_COMMENT_LEN);
  return buf;
}

/** Packs entries into a deterministic ZIP buffer with fixed DOS timestamps. */
export function buildZip(entries: readonly ZipEntry[]): Uint8Array {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, "utf8");
    const raw = Buffer.from(entry.data);
    const compressed = deflateRawSync(raw, { level: DEFLATE_LEVEL });
    const checksum = crc32(raw);
    const local = buildLocalHeader(nameBytes, checksum, compressed.length, raw.length);
    localParts.push(local, compressed);
    centralParts.push(
      buildCentralHeader(nameBytes, {
        crc: checksum,
        compSize: compressed.length,
        rawSize: raw.length,
        offset,
      }),
    );
    offset += local.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = buildEndOfCentralDir(entries.length, centralBuf.length, offset);
  return new Uint8Array(Buffer.concat([...localParts, centralBuf, eocd]));
}
