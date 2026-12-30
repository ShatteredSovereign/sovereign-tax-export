/**
 * Starts the loopback-only Tax Export CPA workspace.
 */
import { createServer, type Server } from "node:http";
import { handleWorkspaceRequest } from "./routes.js";
import { createWorkspaceSession, type WorkspaceSession } from "./session.js";

const LOOPBACK = "127.0.0.1";

/** Loopback URL for a bound workspace port. */
export function workspaceListenUrl(port: number): string {
  return "http://" + LOOPBACK + ":" + String(port) + "/";
}

/** True when a host string is the loopback address used by the workspace. */
export function isWorkspaceLoopback(host: string): boolean {
  return host === LOOPBACK;
}

/** Resolves the requested listen port, using 0 for an ephemeral port. */
export function resolveWorkspacePort(port: number | undefined): number {
  return port ?? 0;
}

/** Running workspace server handle. */
export interface TaxExportUiHandle {
  readonly port: number;
  readonly session: WorkspaceSession;
  close(): Promise<void>;
}

function listenPort(server: Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, LOOPBACK, () => {
      const address = server.address();
      resolve(typeof address === "object" && address !== null ? address.port : port);
    });
  });
}

let activeHandle: TaxExportUiHandle | null = null;

/** Closes the workspace started by the CLI, if one is still running. */
export async function closeActiveTaxExportUi(): Promise<void> {
  if (activeHandle === null) return;
  const handle = activeHandle;
  activeHandle = null;
  await handle.close();
}

/** Binds the workspace to 127.0.0.1. Port 0 chooses an ephemeral port. */
export async function startTaxExportUi(options: { readonly port?: number } = {}): Promise<TaxExportUiHandle> {
  const session = createWorkspaceSession();
  const server = createServer((req, res) => {
    void handleWorkspaceRequest(req, res, session);
  });
  const port = await listenPort(server, resolveWorkspacePort(options.port));
  const handle: TaxExportUiHandle = {
    port,
    session,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
  activeHandle = handle;
  return handle;
}
