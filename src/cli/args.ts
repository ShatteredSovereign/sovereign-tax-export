/**
 * Deterministic CLI argument parser for sovereign-tax-export.
 */
import { assertExportFormat } from "../formats/dispatch.js";
import { parseUpdateCommand } from "./update-command.js";
import { detectBookkeepingFormatHint, detectPdfInputHint, fail } from "../errors.js";
import { assertEntityType, assertTaxYear } from "../taxonomy/index.js";
import type { EntityType, Form8949TermFilter, TaxExportFormat, TaxYear } from "../types.js";
import {
  parseDiagnoseCommand,
  parseK1ExportCommand,
  parseK1ImportCommand,
  type DiagnoseCommand,
  type K1ExportCommand,
  type K1ImportCommand,
} from "./expansion-args.js";
import {
  EXPORT_ALLOWED_FLAGS,
  FEEDBACK_ALLOWED_FLAGS,
  PREVIEW_ALLOWED_FLAGS,
  TAXONOMY_ALLOWED_FLAGS,
  VALIDATE_ALLOWED_FLAGS,
  assertKnownFlags,
  getStr,
  hasBool,
  parseFlags,
  parseWithHelp,
  type FlagBag,
} from "./flag-guard.js";

/** Parsed CLI command union. */
export type ParsedCommand =
  | { readonly kind: "help" }
  | { readonly kind: "version" }
  | { readonly kind: "check-update"; readonly json: boolean; readonly apply: boolean; readonly dryRun: boolean }
  | { readonly kind: "update"; readonly json: boolean; readonly dryRun: boolean }
  | { readonly kind: "feedback"; readonly mode: "bug" | "feature" | "general"; readonly note?: string }
  | {
      readonly kind: "taxonomy";
      readonly taxYear: TaxYear;
      readonly entityType: EntityType;
      readonly json: boolean;
    }
  | {
      readonly kind: "validate";
      readonly inputPath: string;
      readonly verifySeal: boolean;
      readonly allowUnsealed: boolean;
      readonly pennyTolerance: boolean;
      readonly json: boolean;
    }
  | {
      readonly kind: "preview";
      readonly inputPath: string;
      readonly format: TaxExportFormat;
      readonly taxYear?: TaxYear;
      readonly entityType?: EntityType;
      readonly verifySeal: boolean;
      readonly allowUnsealed: boolean;
      readonly pennyTolerance: boolean;
      readonly skipBalanceSheet: boolean;
      readonly termFilter: Form8949TermFilter;
      readonly exportDate?: string;
      readonly rows: number;
      readonly json: boolean;
    }
  | {
      readonly kind: "export";
      readonly inputPath: string;
      readonly outputPath?: string;
      readonly manifestPath?: string;
      readonly storeDir?: string;
      readonly attestBy?: string;
      readonly attestRole?: string;
      readonly format: TaxExportFormat;
      readonly taxYear?: TaxYear;
      readonly entityType?: EntityType;
      readonly verifySeal: boolean;
      readonly allowUnsealed: boolean;
      readonly pennyTolerance: boolean;
      readonly skipBalanceSheet: boolean;
      readonly termFilter: Form8949TermFilter;
      readonly exportDate?: string;
      readonly json: boolean;
    }
  | DiagnoseCommand
  | K1ImportCommand
  | K1ExportCommand;

const HELP_TOKENS: ReadonlySet<string> = new Set(["--help", "-h", "help"]);
const HELP_COMMAND: ParsedCommand = { kind: "help" };
const VERSION_TOKENS: ReadonlySet<string> = new Set(["--version", "-v", "version"]);
const DEFAULT_PREVIEW_ROWS = 10;
const MAX_PREVIEW_ROWS = 500;

function assertTermFilter(raw: string | undefined): Form8949TermFilter {
  if (raw === undefined || raw === "all") return "all";
  if (raw === "short-term" || raw === "long-term") return raw;
  fail("CLI_USAGE_ERROR", 'Invalid --term "' + raw + '". Use all, short-term, or long-term.');
}

function parseRowsFlag(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_PREVIEW_ROWS;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PREVIEW_ROWS) {
    fail("CLI_USAGE_ERROR", "--rows must be an integer between 1 and " + String(MAX_PREVIEW_ROWS));
  }
  return n;
}

function parseInputPath(bag: FlagBag): string {
  const inputPath = getStr(bag.flags, "--input", "-i") ?? bag.positionals[0];
  if (inputPath === undefined || inputPath.trim().length === 0) {
    fail("CLI_USAGE_ERROR", "Missing input TaxSummaryJson file path (pass --input <file> or positional path)");
  }
  const pdfHint = detectPdfInputHint(inputPath);
  if (pdfHint !== undefined) {
    fail("INVALID_INPUT", 'Unsupported input file "' + inputPath + '": expected TaxSummaryJson (.json)', pdfHint);
  }
  return inputPath;
}

function parseFormatFlag(flags: Map<string, string | boolean>): TaxExportFormat {
  const raw = getStr(flags, "--format", "-f");
  if (raw === undefined) {
    fail("CLI_USAGE_ERROR", "Missing required flag --format <txf|ultratax-csv|ultratax-xlsx|cch-csv|lacerte-csv|proconnect-csv|drake-csv|taxact-csv|form8949-csv>");
  }
  const hint = detectBookkeepingFormatHint(raw);
  if (hint !== undefined) {
    fail("UNSUPPORTED_FORMAT", 'Unsupported tax export format "' + raw + '"', hint);
  }
  return assertExportFormat(raw);
}

function parseCommonExportFlags(bag: FlagBag): {
  inputPath: string;
  format: TaxExportFormat;
  taxYear?: TaxYear;
  entityType?: EntityType;
  exportDate?: string;
  verifySeal: boolean;
  allowUnsealed: boolean;
  pennyTolerance: boolean;
  skipBalanceSheet: boolean;
  termFilter: Form8949TermFilter;
  json: boolean;
} {
  const rawYear = getStr(bag.flags, "--tax-year");
  const rawEntity = getStr(bag.flags, "--entity-type");
  const exportDate = getStr(bag.flags, "--export-date");
  return {
    inputPath: parseInputPath(bag),
    format: parseFormatFlag(bag.flags),
    ...(rawYear !== undefined ? { taxYear: assertTaxYear(Number(rawYear)) } : {}),
    ...(rawEntity !== undefined ? { entityType: assertEntityType(rawEntity) } : {}),
    ...(exportDate !== undefined ? { exportDate } : {}),
    verifySeal: hasBool(bag.flags, "--verify-seal"),
    allowUnsealed: hasBool(bag.flags, "--allow-unsealed"),
    pennyTolerance: hasBool(bag.flags, "--penny-tolerance"),
    skipBalanceSheet: hasBool(bag.flags, "--skip-balance-sheet"),
    termFilter: assertTermFilter(getStr(bag.flags, "--term")),
    json: hasBool(bag.flags, "--json"),
  };
}

function parseExportCommand(tokens: readonly string[]): ParsedCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, EXPORT_ALLOWED_FLAGS, "export");
  const common = parseCommonExportFlags(bag);
  const outputPath = getStr(bag.flags, "--output", "-o");
  const manifestPath = getStr(bag.flags, "--manifest");
  const storeDir = getStr(bag.flags, "--store");
  const attestBy = getStr(bag.flags, "--attest");
  const attestRole = getStr(bag.flags, "--attest-role");
  return {
    kind: "export",
    ...common,
    ...(outputPath !== undefined ? { outputPath } : {}),
    ...(manifestPath !== undefined ? { manifestPath } : {}),
    ...(storeDir !== undefined ? { storeDir } : {}),
    ...(attestBy !== undefined ? { attestBy } : {}),
    ...(attestRole !== undefined ? { attestRole } : {}),
  };
}

function parsePreviewCommand(tokens: readonly string[]): ParsedCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, PREVIEW_ALLOWED_FLAGS, "preview");
  const common = parseCommonExportFlags(bag);
  return {
    kind: "preview",
    ...common,
    rows: parseRowsFlag(getStr(bag.flags, "--rows")),
  };
}

function parseValidateCommand(tokens: readonly string[]): ParsedCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, VALIDATE_ALLOWED_FLAGS, "validate");
  return {
    kind: "validate",
    inputPath: parseInputPath(bag),
    verifySeal: hasBool(bag.flags, "--verify-seal"),
    allowUnsealed: hasBool(bag.flags, "--allow-unsealed"),
    pennyTolerance: hasBool(bag.flags, "--penny-tolerance"),
    json: hasBool(bag.flags, "--json"),
  };
}

function parseTaxonomyCommand(tokens: readonly string[]): ParsedCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, TAXONOMY_ALLOWED_FLAGS, "taxonomy");
  const rawYear = getStr(bag.flags, "--tax-year") ?? "2026";
  const rawEntity = getStr(bag.flags, "--entity-type") ?? "1040-sch-c";
  return {
    kind: "taxonomy",
    taxYear: assertTaxYear(Number(rawYear)),
    entityType: assertEntityType(rawEntity),
    json: hasBool(bag.flags, "--json"),
  };
}

function parseFeedbackCommand(tokens: readonly string[]): ParsedCommand {
  const bag = parseFlags(tokens);
  assertKnownFlags(bag.flags, FEEDBACK_ALLOWED_FLAGS, "feedback");
  const mode = hasBool(bag.flags, "--bug")
    ? "bug"
    : hasBool(bag.flags, "--feature")
      ? "feature"
      : "general";
  const note = getStr(bag.flags, "--note");
  return { kind: "feedback", mode, ...(note !== undefined ? { note } : {}) };
}

const SUBCOMMAND_PARSERS: ReadonlyMap<string, (rest: readonly string[]) => ParsedCommand> = new Map([
  ["export", (rest) => parseWithHelp(rest, parseExportCommand, HELP_COMMAND)],
  ["preview", (rest) => parseWithHelp(rest, parsePreviewCommand, HELP_COMMAND)],
  ["validate", (rest) => parseWithHelp(rest, parseValidateCommand, HELP_COMMAND)],
  ["taxonomy", (rest) => parseWithHelp(rest, parseTaxonomyCommand, HELP_COMMAND)],
  ["diagnose", (rest) => parseWithHelp<ParsedCommand>(rest, parseDiagnoseCommand, HELP_COMMAND)],
  ["k1-import", (rest) => parseWithHelp<ParsedCommand>(rest, parseK1ImportCommand, HELP_COMMAND)],
  ["k1-export", (rest) => parseWithHelp<ParsedCommand>(rest, parseK1ExportCommand, HELP_COMMAND)],
  ["check-update", (rest) => parseWithHelp<ParsedCommand>(rest, (tokens) => parseUpdateCommand("check-update", tokens), HELP_COMMAND)],
  ["update", (rest) => parseWithHelp<ParsedCommand>(rest, (tokens) => parseUpdateCommand("update", tokens), HELP_COMMAND)],
  ["feedback", (rest) => parseWithHelp(rest, parseFeedbackCommand, HELP_COMMAND)],
]);

function parseSubcommand(name: string, rest: readonly string[]): ParsedCommand {
  const parser = SUBCOMMAND_PARSERS.get(name);
  if (parser !== undefined) return parser(rest);
  return fail("CLI_USAGE_ERROR", 'Unknown command "' + name + '". Run "sovereign-tax-export --help" for usage.');
}

/** Parses CLI argv (without node/script prefix) into a structured command. */
export function parseCliArgs(argv: readonly string[]): ParsedCommand {
  const first = argv[0];
  if (first === undefined || HELP_TOKENS.has(first)) return { kind: "help" };
  if (VERSION_TOKENS.has(first)) return { kind: "version" };
  return parseSubcommand(first, argv.slice(1));
}
