/**
 * CLI help text and injectable I/O contract for sovereign-tax-export.
 */
import {
  PACKAGE_VERSION,
  SUPPORTED_ENTITY_TYPES,
  SUPPORTED_EXPORT_FORMATS,
  SUPPORTED_TAX_YEARS,
} from "../types.js";
import type { CommandRunner, FetchLike } from "./update-command.js";

export { formatFeedbackOutput } from "./feedback.js";

const REPO_URL = "https://github.com/ShatteredSovereign/sovereign-tax-export";

/** Injectable I/O interface for pure, deterministic CLI execution and testing. */
export interface CliIo {
  readonly isInteractive: boolean;
  readonly writeStdout: (data: string | Uint8Array) => void;
  readonly writeStderr: (text: string) => void;
  readonly readTextFile: (path: string) => string;
  readonly writeFile: (path: string, data: string | Uint8Array) => void;
  readonly fetchImpl?: FetchLike;
  readonly scriptPath?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly homedir?: string;
  readonly commandRunner?: CommandRunner;
}

/** Returns true when CLI output should include interactive-only help links. */
export function isInteractiveCli(io: CliIo): boolean {
  return io.isInteractive;
}

/** Builds CLI help text (includes Star + Feedback links only in interactive terminals). */
export function formatHelpText(isInteractive: boolean): string {
  const lines = [
    "sovereign-tax-export v" + PACKAGE_VERSION + " - Zero-dependency US tax-prep export adapters",
    "",
    "Usage:",
    "  sovereign-tax-export export <input.json> --format <fmt> [options]",
    "  sovereign-tax-export preview <input.json> --format <fmt> [--rows 10] [--json]",
    "  sovereign-tax-export validate <input.json> [--verify-seal] [--allow-unsealed] [--json]",
    "  sovereign-tax-export taxonomy [--tax-year 2025|2026] [--entity-type <type>] [--json]",
    "  sovereign-tax-export ui [--port <n>] [--data <dir>] [--no-open]",
    "  sovereign-tax-export diagnose <input.json> --format <fmt> [--k1 <k1.json>] [--json]",
    "  sovereign-tax-export k1-import <k1.json|k1.csv> --format json|csv [--json]",
    "  sovereign-tax-export k1-export <k1.json|k1.csv> --input-format json|csv --format json|csv [-o out]",
    "  sovereign-tax-export check-update [--from <ver>] [--to <ver>] [--changelog <path>] [--json]",
    "  sovereign-tax-export whats-new [--dismiss] [--state <path>] [--changelog <path>] [--json]",
    "  sovereign-tax-export update [--dry-run] [--json]",
    "  sovereign-tax-export feedback [--bug|--feature] [--note <text>]",
    "",
    "Formats: " + SUPPORTED_EXPORT_FORMATS.join(", "),
    "Tax Years: " + SUPPORTED_TAX_YEARS.join(", "),
    "Entity Types: " + SUPPORTED_ENTITY_TYPES.join(", "),
    "",
    "Export options: --output/-o <file> --manifest <file> --store <dir> --attest <name>",
    "  --attest-role <role> --tax-year 2025|2026 --entity-type <type> --term all|short-term|long-term",
    "  --export-date YYYY-MM-DD --verify-seal --allow-unsealed --penny-tolerance --skip-balance-sheet --json",
    "",
    "K-1: structured Form 1065, Form 1120-S, and Form 1041 packages; cross-foots",
    "  partner/shareholder/beneficiary box amounts to Schedule K and requires",
    "  allocation percentages to sum to 100.00%.",
    "Diagnose: reports unmapped accounts, balance-sheet / Schedule L / K-1 tie-out,",
    "  truncated adapter fields, and fails closed on malformed rows.",
  ];
  if (isInteractive) {
    lines.push("", "Star on GitHub: " + REPO_URL, "Feedback: " + REPO_URL + "/issues/new/choose");
  }
  return lines.join("\n") + "\n";
}
