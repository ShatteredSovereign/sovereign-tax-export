/**
 * Interactive-only feedback and prefilled GitHub issue URL generator with automatic
 * secret, EIN/SSN, and local filesystem path redaction. Completely silent in CI/pipes.
 */
import { PACKAGE_VERSION } from "../types.js";

const REPO_URL = "https://github.com/ShatteredSovereign/sovereign-tax-export";

const REDACTION_PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b/g, "[REDACTED_TOKEN]"],
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_KEY]"],
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]"],
  [/\b\d{2}-\d{7}\b/g, "[REDACTED_EIN]"],
  [/(?:\/Users\/|\/home\/)[^\s/]+/g, "/home/[REDACTED_USER]"],
  [/[A-Za-z]:\\Users\\[^\s\\]+/g, "C:\\Users\\[REDACTED_USER]"],
];

/** Redacts common API tokens, SSNs, EINs, and user home-directory paths from text. */
export function redactSensitiveText(input: string): string {
  let out = input;
  for (const [pattern, replacement] of REDACTION_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Builds a prefilled GitHub issue URL matching .github/ISSUE_TEMPLATE/bug_report.yml
 * or feature_request.yml with redacted details.
 */
export function buildFeedbackUrl(
  mode: "bug" | "feature" | "general",
  note?: string,
  runtime: { readonly nodeVersion: string; readonly platform: string } = {
    nodeVersion: process.version,
    platform: process.platform,
  },
): string {
  if (mode === "general") {
    return REPO_URL + "/issues/new/choose";
  }
  const params = new URLSearchParams();
  const safeNote = note !== undefined ? redactSensitiveText(note) : "";
  if (mode === "bug") {
    params.set("template", "bug_report.yml");
    params.set("version", PACKAGE_VERSION);
    params.set("node", runtime.nodeVersion);
    params.set("os", runtime.platform);
    if (safeNote.length > 0) params.set("what-happened", safeNote);
  } else {
    params.set("template", "feature_request.yml");
    params.set("version", PACKAGE_VERSION);
    if (safeNote.length > 0) params.set("proposal", safeNote);
  }
  return REPO_URL + "/issues/new?" + params.toString();
}

/** Formats interactive feedback guidance. Returns empty string when non-interactive. */
export function formatFeedbackOutput(
  mode: "bug" | "feature" | "general",
  isInteractive: boolean,
  note?: string,
): string {
  if (!isInteractive) return "";
  const url = buildFeedbackUrl(mode, note);
  return [
    "sovereign-tax-export feedback",
    "  Issue URL: " + url,
    "  Star on GitHub: " + REPO_URL,
    "  (Tokens, EINs/SSNs, and home paths are automatically redacted.)",
  ].join("\n") + "\n";
}
