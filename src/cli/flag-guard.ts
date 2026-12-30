/**
 * Fail-closed CLI flag allowlists and subcommand --help detection.
 * Unknown flags must not be ignored (FM-001).
 */
import { fail } from "../errors.js";

/** Parsed flag bag produced by the CLI tokenizer. */
export interface FlagBag {
  readonly flags: Map<string, string | boolean>;
  readonly positionals: string[];
}

const VALUE_FLAGS: ReadonlySet<string> = new Set([
  "--format", "-f", "--input", "-i", "--output", "-o",
  "--manifest", "--store", "--attest", "--attest-role", "--rows",
  "--tax-year", "--entity-type", "--term", "--export-date", "--note",
  "--k1", "--k1-format", "--input-format",
  "--from", "--to", "--changelog", "--state",
  "--port", "--data",
]);

const HELP_TOKENS: ReadonlySet<string> = new Set(["--help", "-h", "help"]);

const COMMON_EXPORT_FLAGS: readonly string[] = [
  "--format", "-f", "--input", "-i", "--tax-year", "--entity-type",
  "--term", "--export-date", "--verify-seal", "--allow-unsealed",
  "--penny-tolerance", "--skip-balance-sheet", "--json", "--help", "-h",
];

/** Allowed flags for `export`. */
export const EXPORT_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  ...COMMON_EXPORT_FLAGS,
  "--output", "-o", "--manifest", "--store", "--attest", "--attest-role",
]);

/** Allowed flags for `preview`. */
export const PREVIEW_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  ...COMMON_EXPORT_FLAGS,
  "--rows",
]);

/** Allowed flags for `validate`. */
export const VALIDATE_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  "--input", "-i", "--verify-seal", "--allow-unsealed", "--penny-tolerance",
  "--json", "--help", "-h",
]);

/** Allowed flags for `taxonomy`. */
export const TAXONOMY_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  "--tax-year", "--entity-type", "--json", "--help", "-h",
]);

/** Allowed flags for `feedback`. */
export const FEEDBACK_ALLOWED_FLAGS: ReadonlySet<string> = new Set([
  "--bug", "--feature", "--note", "--help", "-h",
]);

function consumeToken(
  tokens: readonly string[],
  idx: number,
  bag: FlagBag,
): number {
  const token = tokens[idx] ?? "";
  if (VALUE_FLAGS.has(token)) {
    const next = tokens[idx + 1];
    if (next === undefined || next.startsWith("-")) {
      fail("CLI_USAGE_ERROR", "Flag " + token + " requires a value");
    }
    bag.flags.set(token, next);
    return idx + 2;
  }
  if (token.startsWith("-")) {
    bag.flags.set(token, true);
  } else {
    bag.positionals.push(token);
  }
  return idx + 1;
}

/** Tokenizes CLI argv into flags and positionals. */
export function parseFlags(tokens: readonly string[]): FlagBag {
  const bag: FlagBag = { flags: new Map<string, string | boolean>(), positionals: [] };
  let idx = 0;
  while (idx < tokens.length) {
    idx = consumeToken(tokens, idx, bag);
  }
  return bag;
}

/** Reads a string flag by long name and optional short alias. */
export function getStr(
  flags: Map<string, string | boolean>,
  long: string,
  short?: string,
): string | undefined {
  const v = flags.get(long) ?? (short !== undefined ? flags.get(short) : undefined);
  return typeof v === "string" ? v : undefined;
}

/** Returns true when a boolean flag is present. */
export function hasBool(flags: Map<string, string | boolean>, name: string): boolean {
  return flags.get(name) === true;
}

/** Reject extra positional arguments so they cannot be silently ignored. */
export function assertPositionalBudget(
  positionals: readonly string[],
  command: string,
  max: number,
): void {
  if (positionals.length <= max) return;
  fail("CLI_USAGE_ERROR", "Unexpected argument for " + command + ": " + String(positionals[max]));
}

/** Rejects any parsed flag that is not on the command allowlist. */
export function assertKnownFlags(
  flags: ReadonlyMap<string, string | boolean>,
  allowed: ReadonlySet<string>,
  command: string,
): void {
  for (const key of flags.keys()) {
    if (!allowed.has(key)) {
      fail("CLI_USAGE_ERROR", "Unknown option for " + command + ": " + key);
    }
  }
}

function tokensRequestHelp(tokens: readonly string[]): boolean {
  return tokens.some((token) => HELP_TOKENS.has(token));
}

/** Routes `--help` / `-h` to help before command-specific parsing. */
export function parseWithHelp<T>(
  rest: readonly string[],
  parser: (tokens: readonly string[]) => T,
  helpCommand: T,
): T {
  if (!tokensRequestHelp(rest)) return parser(rest);
  const extras = rest.filter((token) => !HELP_TOKENS.has(token));
  if (extras.length > 0) {
    fail("CLI_USAGE_ERROR", "Unexpected argument after --help: " + String(extras[0]));
  }
  return helpCommand;
}
