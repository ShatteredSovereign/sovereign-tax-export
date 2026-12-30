/**
 * Loopback HTTP routes for the Tax Export CPA workspace.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { TaxExportError } from "../errors.js";
import { assertExportFormat } from "../formats/dispatch.js";
import {
  applyWorkspaceAccounts,
  applyWorkspaceHeader,
  applyWorkspaceImport,
  ensureWorkspaceDocument,
  tryWorkspaceExport,
  workspaceSnapshot,
} from "./apply.js";
import { produceK1Package } from "./k1-workspace.js";
import { parseJsonBody, readBody, sendJson } from "./json.js";
import { workspaceHtml } from "./page.js";
import type { WorkspaceSession } from "./session.js";

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

function sendError(res: ServerResponse, err: unknown): void {
  const message = err instanceof TaxExportError ? err.message : "The request could not be completed.";
  sendJson(res, HTTP_BAD_REQUEST, { ok: false, error: message });
}

async function handleImport(req: IncomingMessage, res: ServerResponse, session: WorkspaceSession, url: URL): Promise<void> {
  const fileName = url.searchParams.get("name") ?? "upload.csv";
  const entityName = url.searchParams.get("entityName") ?? "";
  applyWorkspaceImport(session, fileName, await readBody(req));
  if (entityName.trim().length > 0) session.entityName = entityName.trim();
  sendJson(res, HTTP_OK, { ok: true, workspace: workspaceSnapshot(session) });
}

async function handleAccounts(req: IncomingMessage, res: ServerResponse, session: WorkspaceSession): Promise<void> {
  applyWorkspaceAccounts(session, parseJsonBody(await readBody(req)));
  sendJson(res, HTTP_OK, { ok: true, workspace: workspaceSnapshot(session) });
}

function applyPatch(session: WorkspaceSession, body: Record<string, unknown>): void {
  if (body["accounts"] !== undefined) applyWorkspaceAccounts(session, body);
  else applyWorkspaceHeader(session, body);
}

async function handleReview(req: IncomingMessage, res: ServerResponse, session: WorkspaceSession): Promise<void> {
  applyPatch(session, parseJsonBody(await readBody(req)));
  try {
    ensureWorkspaceDocument(session);
  } catch (err: unknown) {
    const error = err instanceof TaxExportError ? err.message : "Review failed";
    sendJson(res, HTTP_OK, { ok: false, error, workspace: workspaceSnapshot(session) });
    return;
  }
  sendJson(res, HTTP_OK, { ok: true, workspace: workspaceSnapshot(session) });
}

async function handleExport(req: IncomingMessage, res: ServerResponse, session: WorkspaceSession): Promise<void> {
  const body = parseJsonBody(await readBody(req));
  const format = assertExportFormat(typeof body["format"] === "string" ? body["format"] : "");
  const result = tryWorkspaceExport(session, format);
  if (!result.ok) {
    sendJson(res, HTTP_BAD_REQUEST, result);
    return;
  }
  sendJson(res, HTTP_OK, { ok: true, fileName: session.lastFileName, download: "/download" });
}

async function handleK1Export(req: IncomingMessage, res: ServerResponse, session: WorkspaceSession): Promise<void> {
  const raw = await readBody(req);
  if (raw.length > 0) applyPatch(session, parseJsonBody(raw));
  try {
    const produced = produceK1Package(session);
    sendJson(res, HTTP_OK, { ok: true, fileName: produced.fileName, download: "/download" });
  } catch (err: unknown) {
    const error = err instanceof TaxExportError ? err.message : "The K-1 package could not be created.";
    sendJson(res, HTTP_BAD_REQUEST, { ok: false, error });
  }
}

function handleDownload(res: ServerResponse, session: WorkspaceSession): void {
  if (session.lastBytes === null || session.lastFileName === null) {
    sendJson(res, HTTP_NOT_FOUND, { ok: false, error: "No export file is ready to download." });
    return;
  }
  res.writeHead(HTTP_OK, {
    "content-type": "application/octet-stream",
    "content-disposition": 'attachment; filename="' + session.lastFileName.replace(/"/g, "") + '"',
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(Buffer.from(session.lastBytes));
}

function handleGet(res: ServerResponse, session: WorkspaceSession, path: string): boolean {
  if (path === "/" || path === "/health") {
    res.writeHead(HTTP_OK, { "content-type": path === "/health" ? "text/plain" : "text/html; charset=utf-8" });
    res.end(path === "/health" ? "ok" : workspaceHtml());
    return true;
  }
  if (path === "/api/state") {
    sendJson(res, HTTP_OK, { ok: true, workspace: workspaceSnapshot(session) });
    return true;
  }
  if (path === "/download") {
    handleDownload(res, session);
    return true;
  }
  return false;
}

async function handlePost(
  req: IncomingMessage,
  res: ServerResponse,
  session: WorkspaceSession,
  url: URL,
): Promise<boolean> {
  if (url.pathname === "/api/import") {
    await handleImport(req, res, session, url);
    return true;
  }
  if (url.pathname === "/api/accounts") {
    await handleAccounts(req, res, session);
    return true;
  }
  if (url.pathname === "/api/review") {
    await handleReview(req, res, session);
    return true;
  }
  if (url.pathname === "/api/export") {
    await handleExport(req, res, session);
    return true;
  }
  if (url.pathname === "/api/k1-export") {
    await handleK1Export(req, res, session);
    return true;
  }
  return false;
}

/** Dispatches one workspace request. */
export async function handleWorkspaceRequest(
  req: IncomingMessage,
  res: ServerResponse,
  session: WorkspaceSession,
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  try {
    if (req.method === "GET" && handleGet(res, session, url.pathname)) return;
    if (req.method === "POST" && (await handlePost(req, res, session, url))) return;
    res.writeHead(HTTP_NOT_FOUND, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
  } catch (err: unknown) {
    sendError(res, err);
  }
}
