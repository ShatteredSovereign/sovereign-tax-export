/**
 * Manual-only update check against the npm registry.
 * Never invoked automatically or in the background.
 */
import { PACKAGE_VERSION } from "../types.js";

const REGISTRY_URL = "https://registry.npmjs.org/sovereign-tax-export/latest";
const FETCH_TIMEOUT_MS = 5000;

/** Minimal fetch signature for testable, zero-dependency registry lookup. */
export type FetchLike = (url: string) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}>;

/** Result returned by runCheckUpdate. */
export interface CheckUpdateResult {
  readonly currentVersion: string;
  readonly latestVersion: string | null;
  readonly updateAvailable: boolean;
  readonly error?: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

function extractVersion(payload: unknown): string | null {
  if (payload === null || typeof payload !== "object") return null;
  const ver = (payload as Record<string, unknown>)["version"];
  return typeof ver === "string" && ver.trim().length > 0 ? ver.trim() : null;
}

/** Checks npmjs.org for the latest published version of sovereign-tax-export. */
export async function runCheckUpdate(
  fetchImpl: FetchLike = (url) => fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }),
  currentVersion = PACKAGE_VERSION,
): Promise<CheckUpdateResult> {
  try {
    const res = await fetchImpl(REGISTRY_URL);
    if (!res.ok) {
      return {
        currentVersion,
        latestVersion: null,
        updateAvailable: false,
        error: `Registry returned HTTP ${String(res.status)}`,
      };
    }
    const latest = extractVersion(await res.json());
    if (latest === null) {
      return {
        currentVersion,
        latestVersion: null,
        updateAvailable: false,
        error: "Registry response did not contain a valid version string",
      };
    }
    return {
      currentVersion,
      latestVersion: latest,
      updateAvailable: compareSemver(latest, currentVersion) > 0,
    };
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : "network error";
    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      error: detail,
    };
  }
}
