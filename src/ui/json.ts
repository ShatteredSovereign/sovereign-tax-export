/**
 * JSON helpers for the loopback workspace API.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { fail } from "../errors.js";
import { MAX_SHEET_BYTES } from "../intake/limits.js";

/** Writes a JSON response. */
export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(text);
}

/** Reads a bounded request body. */
export async function readBody(req: IncomingMessage, cap = MAX_SHEET_BYTES): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > cap) fail("INVALID_INPUT", "Upload exceeds the size limit");
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/** Parses a JSON object body. */
export function parseJsonBody(raw: Buffer): Record<string, unknown> {
  if (raw.length === 0) return {};
  const parsed: unknown = JSON.parse(raw.toString("utf8"));
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    fail("INVALID_INPUT", "Request body must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}
