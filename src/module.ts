/**
 * Unified Suite Shell & Module Contract (sovereign.module.v1) for sovereign-tax-export.
 * Allows sovereign-tax-export to run 100% standalone OR bolt seamlessly into
 * sovereign-accounting's Unified Suite Shell with shared context compatibility and
 * non-destructive tax-export/ storage.
 */
import { lstatSync, mkdirSync, readdirSync, realpathSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import { readInputFileSafe, writeOutputFileAtomic } from "./cli/fs-safe.js";
import { fail } from "./errors.js";
import {
  exportTaxSummaryWithGate,
  verifyExportManifest,
  type ExportManifest,
  type GatedExportOptions,
  type GatedExportResult,
} from "./gate.js";
export type { GatedExportOptions, GatedExportResult };
import { safeJsonParse } from "./sanitize.js";
import { PACKAGE_VERSION, SUPPORTED_TAX_YEARS, type TaxSummaryJson, type TaxYear } from "./types.js";

/** Canonical contract identifier shared across Sovereign Accounting bolted-in modules. */
export const SOVEREIGN_MODULE_CONTRACT = "sovereign.module.v1" as const;

/** Versioned module contract tag for sovereign-tax-export. */
export const TAX_EXPORT_MODULE_CONTRACT_TAG = "sovereign.tax-export.v1" as const;

/** Canonical module identifier registered in the Unified Suite Shell. */
export const TAX_EXPORT_MODULE_ID = "tax-export" as const;

/** Non-destructive storage subdirectory owned by sovereign-tax-export. */
export const TAX_EXPORT_STORAGE_SUBDIR = "tax-export" as const;

/** Active seat role carried on the shared top-bar context bus. */
export type ContextSeatRole =
  | "owner"
  | "partner"
  | "manager"
  | "preparer"
  | "reviewer"
  | "bookkeeper"
  | "read-only";

/** Declarative manifest conforming to sovereign.module.v1. */
export interface SovereignModuleManifest {
  readonly contract: typeof SOVEREIGN_MODULE_CONTRACT;
  readonly moduleContractTag: typeof TAX_EXPORT_MODULE_CONTRACT_TAG;
  readonly id: typeof TAX_EXPORT_MODULE_ID;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly required: boolean;
  readonly defaultEnabled: boolean;
  readonly navRoutes: readonly string[];
  readonly dataTables: readonly string[];
  readonly storageSubdir: typeof TAX_EXPORT_STORAGE_SUBDIR;
}

/** Shared top-bar context state broadcast by sovereign-accounting's SuiteContextBus. */
export interface SuiteContextState {
  readonly activeCompanyId: string | null;
  readonly activeCompanyName: string;
  readonly activeBooksPath: string | null;
  readonly taxYear: number;
  readonly activeSeatId: string | null;
  readonly activeSeatName: string;
  readonly activeSeatRole: ContextSeatRole;
  readonly updatedAt: string;
}

/** Partial context update accepted by the module adapter. */
export interface SuiteContextPatch {
  readonly activeCompanyId?: string | null;
  readonly activeCompanyName?: string;
  readonly activeBooksPath?: string | null;
  readonly taxYear?: number;
  readonly activeSeatId?: string | null;
  readonly activeSeatName?: string;
  readonly activeSeatRole?: ContextSeatRole;
}

/** Canonical sovereign.module.v1 manifest exported by sovereign-tax-export. */
export const TAX_EXPORT_MODULE_MANIFEST: SovereignModuleManifest = {
  contract: SOVEREIGN_MODULE_CONTRACT,
  moduleContractTag: TAX_EXPORT_MODULE_CONTRACT_TAG,
  id: TAX_EXPORT_MODULE_ID,
  name: "Tax Export",
  version: PACKAGE_VERSION,
  description:
    "Deterministic US tax-prep export adapters (Drake, UltraTax, ProConnect/Lacerte, CCH Axcess/ProSystem fx, TaxAct, TXF v042, Form 8949) with pre-export verification and SHA-256 manifests.",
  required: false,
  defaultEnabled: true,
  navRoutes: ["/reports", "/firm"],
  dataTables: ["tax_mappings"],
  storageSubdir: TAX_EXPORT_STORAGE_SUBDIR,
};

/** Options for persisting a gated export into non-destructive tax-export/ storage. */
export interface ModuleExportOptions extends GatedExportOptions {
  /** Persist the exported artifact and SHA-256 manifest into <booksPath>/tax-export/. */
  readonly persistToStorage?: boolean;
  /** Explicit base directory override when running standalone without activeBooksPath. */
  readonly storageBaseDir?: string;
  /** Optional base file stem (sanitized to alphanumeric, hyphen, underscore). */
  readonly fileStem?: string;
}

/** Result returned by TaxExportModuleAdapter.exportWithGate(). */
export interface ModuleExportResult extends GatedExportResult {
  readonly artifactPath?: string;
  readonly manifestPath?: string;
}

/** Bolt-in module adapter for sovereign-tax-export (works standalone or inside Suite Shell). */
export interface TaxExportModuleAdapter {
  readonly manifest: SovereignModuleManifest;
  getContext(): SuiteContextState;
  applyContext(patch: SuiteContextPatch): SuiteContextState;
  exportWithGate(doc: TaxSummaryJson, options: ModuleExportOptions): ModuleExportResult;
  listStoredManifests(baseDir?: string): readonly ExportManifest[];
}

function rejectSymlink(targetPath: string): void {
  try {
    if (lstatSync(targetPath).isSymbolicLink()) {
      fail("STORAGE_ERROR", "Refusing to use symlinked storage path: " + targetPath);
    }
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return;
    throw err;
  }
}

/**
 * Resolves and ensures the non-destructive <baseDir>/tax-export/ directory,
 * enforcing realpath containment (FM-008) and rejecting symlinks (FM-031).
 */
export function resolveTaxExportStorageDir(baseDir: string): string {
  const trimmed = baseDir.trim();
  if (trimmed.length === 0) {
    fail("STORAGE_ERROR", "Storage base directory must be a non-empty path");
  }
  const resolvedBase = resolve(trimmed);
  rejectSymlink(resolvedBase);
  mkdirSync(resolvedBase, { recursive: true, mode: 0o700 });
  const realBase = realpathSync(resolvedBase);
  const subDir = join(realBase, TAX_EXPORT_STORAGE_SUBDIR);
  rejectSymlink(subDir);
  mkdirSync(subDir, { recursive: true, mode: 0o700 });
  const realSub = realpathSync(subDir);
  const expectedPrefix = realBase.endsWith(sep) ? realBase : realBase + sep;
  if (!realSub.startsWith(expectedPrefix)) {
    fail("STORAGE_ERROR", "Resolved tax-export storage escaped base directory: " + realSub);
  }
  return realSub;
}

function sanitizeFileStem(raw: string): string {
  const cleaned = basename(raw).replace(/[^A-Za-z0-9._-]/g, "_").replace(/^\.+/, "");
  return cleaned.length > 0 ? cleaned : "tax-export";
}

const BASE_CONTEXT: Omit<SuiteContextState, "updatedAt"> = {
  activeCompanyId: null,
  activeCompanyName: "Standalone Workspace",
  activeBooksPath: null,
  taxYear: SUPPORTED_TAX_YEARS[SUPPORTED_TAX_YEARS.length - 1] ?? 2026,
  activeSeatId: null,
  activeSeatName: "Local User",
  activeSeatRole: "owner",
};

function mergeContext(base: Omit<SuiteContextState, "updatedAt">, patch?: SuiteContextPatch): SuiteContextState {
  return {
    ...base,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
}

function resolveOptionalTaxYear(ctxYear: number, explicit?: TaxYear): TaxYear | undefined {
  if (explicit !== undefined) return explicit;
  for (const year of SUPPORTED_TAX_YEARS) {
    if (year === ctxYear) return year;
  }
  return undefined;
}

function persistExportFiles(
  baseDir: string,
  stem: string,
  gated: GatedExportResult,
): { artifactPath: string; manifestPath: string } {
  const dir = resolveTaxExportStorageDir(baseDir);
  const safeStem = sanitizeFileStem(stem);
  const artifactPath = join(dir, safeStem + gated.result.extension);
  const manifestPath = join(dir, safeStem + ".manifest.json");
  writeOutputFileAtomic(artifactPath, gated.result.content);
  writeOutputFileAtomic(manifestPath, JSON.stringify(gated.manifest, null, 2) + "\n");
  return { artifactPath, manifestPath };
}

function readStoredManifestsFromDir(baseDir: string): ExportManifest[] {
  const dir = resolveTaxExportStorageDir(baseDir);
  const entries = readdirSync(dir)
    .filter((name) => name.endsWith(".manifest.json"))
    .sort();
  const manifests: ExportManifest[] = [];
  for (const name of entries) {
    const raw = readInputFileSafe(join(dir, name));
    const parsed = safeJsonParse(raw) as ExportManifest;
    if (!verifyExportManifest(parsed)) {
      fail("STORAGE_ERROR", "Stored export manifest failed SHA-256 verification: " + name);
    }
    manifests.push(parsed);
  }
  return manifests;
}

/**
 * Creates a sovereign.module.v1 adapter for sovereign-tax-export that operates
 * either standalone or bolted into sovereign-accounting's Unified Suite Shell.
 */
function executeModuleExport(
  ctx: SuiteContextState,
  doc: TaxSummaryJson,
  options: ModuleExportOptions,
): ModuleExportResult {
  const mergedAttestation = options.attestation ?? {
    attestedBy: ctx.activeSeatName,
    attestedRole: ctx.activeSeatRole,
    disclaimerAccepted: true,
  };
  const taxYear = resolveOptionalTaxYear(ctx.taxYear, options.taxYear);
  const gated = exportTaxSummaryWithGate(doc, {
    ...options,
    ...(taxYear !== undefined ? { taxYear } : {}),
    attestation: mergedAttestation,
  });
  if (!options.persistToStorage) return gated;
  const baseDir = options.storageBaseDir ?? ctx.activeBooksPath;
  if (baseDir === null || baseDir.trim().length === 0) {
    fail("STORAGE_ERROR", "persistToStorage requires storageBaseDir or activeBooksPath in suite context");
  }
  const stem = options.fileStem ?? `${gated.result.taxYear}-${gated.result.entityType}-${gated.result.format}`;
  return { ...gated, ...persistExportFiles(baseDir, stem, gated) };
}

/**
 * Creates a sovereign.module.v1 adapter for sovereign-tax-export that operates
 * either standalone or bolted into sovereign-accounting's Unified Suite Shell.
 */
export function createTaxExportModuleAdapter(
  initialContext?: SuiteContextPatch,
): TaxExportModuleAdapter {
  let ctx: SuiteContextState = mergeContext(BASE_CONTEXT, initialContext);

  return {
    manifest: TAX_EXPORT_MODULE_MANIFEST,
    getContext: (): SuiteContextState => ({ ...ctx }),
    applyContext: (patch: SuiteContextPatch): SuiteContextState => {
      ctx = mergeContext(ctx, patch);
      return { ...ctx };
    },
    exportWithGate: (doc: TaxSummaryJson, options: ModuleExportOptions): ModuleExportResult =>
      executeModuleExport(ctx, doc, options),
    listStoredManifests: (baseDir?: string): readonly ExportManifest[] => {
      const target = baseDir ?? ctx.activeBooksPath;
      return target !== null && target.trim().length > 0 ? readStoredManifestsFromDir(target) : [];
    },
  };
}
