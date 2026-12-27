/**
 * CLI parsers for diagnose, k1-import, and k1-export with fail-closed unknown flags.
 */
import { fail } from "../errors.js";
import { assertExportFormat } from "../formats/dispatch.js";
import { parseCliEntityType, parseCliTaxYear } from "./option-values.js";
import type { EntityType, TaxExportFormat, TaxYear } from "../types.js";
import type { K1IoFormat } from "../k1/types.js";
import {
  assertKnownFlags,
  assertPositionalBudget,
  getStr,
  hasBool,
  parseFlags,
  type FlagBag,
} from "./flag-guard.js";

/** Parsed diagnose command. */
export interface DiagnoseCommand {
  readonly kind: "diagnose";
  readonly inputPath: string;
  readonly format: TaxExportFormat;
  readonly taxYear?: TaxYear;
  readonly entityType?: EntityType;
  readonly k1Path?: string;
  readonly k1Format?: K1IoFormat;
  readonly verifySeal: boolean;
  readonly allowUnsealed: boolean;
  readonly json: boolean;
}

/** Parsed k1-import command. */
export interface K1ImportCommand {
  readonly kind: "k1-import";
  readonly inputPath: string;
  readonly format: K1IoFormat;
  readonly json: boolean;
}

/** Parsed k1-export command. */
export interface K1ExportCommand {
  readonly kind: "k1-export";
  readonly inputPath: string;
  readonly inputFormat: K1IoFormat;
  readonly format: K1IoFormat;
  readonly outputPath?: string;
  readonly json: boolean;
}

export const DIAGNOSE_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  "--format", "-f", "--input", "-i", "--tax-year", "--entity-type",
  "--k1", "--k1-format", "--verify-seal", "--allow-unsealed", "--json", "--help", "-h",
]);

export const K1_IMPORT_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  "--format", "-f", "--input", "-i", "--json", "--help", "-h",
]);

export const K1_EXPORT_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  "--format", "-f", "--input", "-i", "--input-format", "--output", "-o", "--json", "--help", "-h",
]);

function parseInputPath(bag: FlagBag, command: string): string {
  const flagged = getStr(bag.flags, "--input", "-i");
  assertPositionalBudget(bag.positionals, command, flagged === undefined ? 1 : 0);
  const inputPath = flagged ?? bag.positionals[0];
  if (inputPath === undefined || inputPath.trim().length === 0) {
    fail("CLI_USAGE_ERROR", "Missing input file path (pass --input <file> or positional path)");
  }
  return inputPath;
}

function parseK1Format(raw: string | undefined, flag: string): K1IoFormat {
  if (raw === "json" || raw === "csv") return raw;
  fail("CLI_USAGE_ERROR", flag + " must be json or csv");
}

function inferK1Format(path: string, explicit: string | undefined, flag: string): K1IoFormat {
  if (explicit !== undefined) return parseK1Format(explicit, flag);
  const lower = path.trim().toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".json")) return "json";
  fail("CLI_USAGE_ERROR", "Cannot infer K-1 format from path; pass " + flag + " json|csv");
}

/** Parses `diagnose` argv tokens. */
export function parseDiagnoseCommand(tokens: readonly string[]): DiagnoseCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, DIAGNOSE_ALLOWED_FLAGS, "diagnose");
  const rawFormat = getStr(bag.flags, "--format", "-f");
  if (rawFormat === undefined) fail("CLI_USAGE_ERROR", "Missing required flag --format <tax-prep-format>");
  const rawYear = getStr(bag.flags, "--tax-year");
  const rawEntity = getStr(bag.flags, "--entity-type");
  const k1Path = getStr(bag.flags, "--k1");
  const k1FormatRaw = getStr(bag.flags, "--k1-format");
  return {
    kind: "diagnose",
    inputPath: parseInputPath(bag, "diagnose"),
    format: assertExportFormat(rawFormat),
    verifySeal: hasBool(bag.flags, "--verify-seal"),
    allowUnsealed: hasBool(bag.flags, "--allow-unsealed"),
    json: hasBool(bag.flags, "--json"),
    ...(rawYear !== undefined ? { taxYear: parseCliTaxYear(rawYear) } : {}),
    ...(rawEntity !== undefined ? { entityType: parseCliEntityType(rawEntity) } : {}),
    ...(k1Path !== undefined ? { k1Path } : {}),
    ...(k1Path !== undefined ? { k1Format: inferK1Format(k1Path, k1FormatRaw, "--k1-format") } : {}),
  };
}

/** Parses `k1-import` argv tokens. */
export function parseK1ImportCommand(tokens: readonly string[]): K1ImportCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, K1_IMPORT_ALLOWED_FLAGS, "k1-import");
  const inputPath = parseInputPath(bag, "k1-import");
  return {
    kind: "k1-import",
    inputPath,
    format: inferK1Format(inputPath, getStr(bag.flags, "--format", "-f"), "--format"),
    json: hasBool(bag.flags, "--json"),
  };
}

/** Parses `k1-export` argv tokens. */
export function parseK1ExportCommand(tokens: readonly string[]): K1ExportCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, K1_EXPORT_ALLOWED_FLAGS, "k1-export");
  const inputPath = parseInputPath(bag, "k1-export");
  const outputPath = getStr(bag.flags, "--output", "-o");
  const rawOut = getStr(bag.flags, "--format", "-f");
  if (rawOut === undefined) fail("CLI_USAGE_ERROR", "Missing required flag --format json|csv");
  return {
    kind: "k1-export",
    inputPath,
    inputFormat: inferK1Format(inputPath, getStr(bag.flags, "--input-format"), "--input-format"),
    format: parseK1Format(rawOut, "--format"),
    json: hasBool(bag.flags, "--json"),
    ...(outputPath !== undefined ? { outputPath } : {}),
  };
}
