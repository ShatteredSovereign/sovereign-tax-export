import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  compareSemver,
  computeChangelogDelta,
  formatChangelogDelta,
  normalizeVersion,
  parseChangelogMarkdown,
  runCli,
  type CliIo,
} from "../src/index.js";
import { loadLocalChangelog } from "../src/cli/changelog-load.js";
import { parseCliEntityType, parseCliTaxYear } from "../src/cli/option-values.js";
import { assertSafeLocalPath } from "../src/cli/safe-path.js";
import {
  dismissWhatsNew,
  loadWhatsNewState,
  resolveWhatsNewStatePath,
  shouldShowWhatsNew,
  whatsNewFromVersion,
} from "../src/cli/whats-new-state.js";

function makeIo(overrides: Partial<CliIo> = {}): { io: CliIo; stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    io: {
      isInteractive: false,
      writeStdout: (data) => {
        stdout.push(typeof data === "string" ? data : Buffer.from(data).toString("utf8"));
      },
      writeStderr: (text) => {
        stderr.push(text);
      },
      readTextFile: () => "",
      writeFile: () => undefined,
      ...overrides,
    },
  };
}

function tempDir(prefix: string): string {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

describe("changelog helper branch coverage", () => {
  it("covers semver, parser, delta, and formatter edge cases", () => {
    expect(normalizeVersion(1)).toBeNull();
    expect(normalizeVersion("  Unreleased ")).toBe("unreleased");
    expect(compareSemver("unreleased", "unreleased")).toBe(0);
    expect(compareSemver("0.1.0", "unreleased")).toBe(-1);
    expect(compareSemver("0.2.0", "0.2.0")).toBe(0);
    expect(compareSemver("0.2.1", "0.2.0")).toBe(1);
    expect(compareSemver("0.3.0", "0.2.9")).toBe(1);
    expect(compareSemver("nope", "also-nope")).toBe("nope".localeCompare("also-nope"));
    expect(compareSemver("1.0.0-alpha", "1.0.0")).toBe(0);

    const truncated = parseChangelogMarkdown("## [0.1.0]\n- Added x\n" + "x".repeat(1_048_580));
    expect(truncated[0]?.features).toContain("Added x");
    const unknownSection = parseChangelogMarkdown(
      ["## 0.4.0", "### Notes:", "- leftover", "- Stop silent skip", "- statutory catalog", "### Features", "-"].join(
        "\n",
      ),
    );
    expect(unknownSection[0]?.date).toBeNull();
    expect(unknownSection[0]?.features).toContain("leftover");
    expect(unknownSection[0]?.bugFixes).toContain("Stop silent skip");
    expect(unknownSection[0]?.taxLawUpdates).toContain("statutory catalog");

    expect(computeChangelogDelta(SAMPLE_UNRELEASED, 1, 2).releases).toEqual([]);
    expect(computeChangelogDelta(SAMPLE_UNRELEASED, "0.0.0", "0.1.0").features).toEqual(["Ship it"]);
    expect(formatChangelogDelta({ fromVersion: "unreleased", toVersion: "nope", bugFixes: ["Fixed x"] })).toContain(
      "Unreleased",
    );
    expect(formatChangelogDelta({ bugFixes: ["Fixed x"], features: "nope" })).toContain("Bug fixes");
  });
});

const SAMPLE_UNRELEASED = ["## [0.1.0] - 2026-12-24", "", "### Features", "- Ship it", ""].join("\n");

describe("changelog loader and path-guard coverage", () => {
  it("walks package roots, skips missing candidates, and fails closed on bad files", () => {
    const dir = tempDir("ste-load-");
    try {
      expect(loadLocalChangelog({ scriptPath: path.join(process.cwd(), "dist", "bin.js"), cwd: process.cwd() })).toContain(
        "Keep a Changelog",
      );
      expect(loadLocalChangelog({ scriptPath: "  ", cwd: process.cwd() })).toContain("Keep a Changelog");

      const nested = path.join(dir, "a", "b", "c", "d", "e", "f", "g");
      mkdirSync(nested, { recursive: true });
      expect(() => loadLocalChangelog({ scriptPath: path.join(nested, "bin.js"), cwd: dir })).toThrow(
        /Unable to read local CHANGELOG.md/,
      );
      expect(() => loadLocalChangelog({ cwd: dir })).toThrow(/Unable to read local CHANGELOG.md/);
      expect(() => loadLocalChangelog({ scriptPath: "/bin.js", cwd: dir })).toThrow(/Unable to read local CHANGELOG.md/);

      const asDir = path.join(dir, "CHANGELOG.md");
      mkdirSync(asDir);
      expect(() => loadLocalChangelog({ explicitPath: asDir })).toThrow(/not a regular file/);

      const huge = path.join(dir, "huge.md");
      writeFileSync(huge, "x".repeat(1_048_577));
      expect(() => loadLocalChangelog({ explicitPath: huge })).toThrow(/maximum allowed size/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses malformed encoding, inspect failures, and preserves Windows separators", () => {
    const dir = tempDir("ste-guard-");
    try {
      expect(() => assertSafeLocalPath(path.join(dir, "%zz", "x.json"), "state")).toThrow(/encoded traversal/);
      expect(assertSafeLocalPath("D:\\notes\\whats-new.json", "state")).toContain("\\");

      const blocker = path.join(dir, "not-a-dir");
      writeFileSync(blocker, "file");
      expect(() => assertSafeLocalPath(path.join(blocker, "state.json"), "state")).toThrow(/not a directory/);

      if (process.platform !== "win32") {
        const locked = path.join(dir, "locked");
        mkdirSync(locked);
        const secret = path.join(locked, "state.json");
        writeFileSync(secret, "{}");
        chmodSync(locked, 0);
        try {
          expect(() => assertSafeLocalPath(secret, "state")).toThrow(/Cannot inspect/);
        } finally {
          chmodSync(locked, 0o700);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("What's New state and CLI coverage", () => {
  it("covers default state paths, oversized/unreadable files, and write failures", () => {
    const dir = tempDir("ste-state-");
    try {
      expect(resolveWhatsNewStatePath({}, dir)).toContain(path.join(".config", "sovereign-tax-export", "whats-new.json"));
      expect(shouldShowWhatsNew({ lastSeenVersion: null, dismissedVersion: null }, "unreleased")).toBe(false);
      expect(whatsNewFromVersion({ lastSeenVersion: "0.1.0", dismissedVersion: null })).toBe("0.1.0");

      const huge = path.join(dir, "huge.json");
      writeFileSync(huge, "x".repeat(5000));
      expect(() => loadWhatsNewState(huge)).toThrow(/maximum allowed size/);

      const asDir = path.join(dir, "as-dir.json");
      mkdirSync(asDir);
      expect(() => loadWhatsNewState(asDir)).toThrow(/Cannot read What's New state file/);

      const occupied = path.join(dir, "occupied.json");
      mkdirSync(occupied);
      expect(() => dismissWhatsNew(occupied, "0.2.0")).toThrow(/Cannot write What's New state file/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("covers CLI defaults, text dismiss, extra positionals, and option-value parsers", async () => {
    const dir = tempDir("ste-cli-cov-");
    try {
      const statePath = path.join(dir, "whats-new.json");
      const shown = makeIo({ env: { SOVEREIGN_WHATS_NEW_STATE: statePath }, homedir: dir });
      expect(await runCli(["whats-new"], shown.io)).toBe(0);
      expect(shown.stdout.join("")).toContain("What's New");

      const dismissed = makeIo({ env: { SOVEREIGN_WHATS_NEW_STATE: statePath }, homedir: dir });
      expect(await runCli(["whats-new", "--dismiss"], dismissed.io)).toBe(0);
      expect(dismissed.stdout.join("")).toContain("What's New dismissed");

      const extra = makeIo();
      expect(await runCli(["check-update", "extra"], extra.io)).toBe(2);
      expect(await runCli(["whats-new", "extra"], extra.io)).toBe(2);
      expect(await runCli(["taxonomy", "--tax-year", "20.5"], extra.io)).toBe(2);
      expect(await runCli(["feedback", "--feature"], extra.io)).toBe(0);
      expect(await runCli(["version"], extra.io)).toBe(0);
      expect(await runCli(["preview", "in.json", "--format", "drake-csv", "--term", "short-term"], extra.io)).toBe(1);
      expect(() => parseCliTaxYear("nope")).toThrow(/must be an integer/);
      expect(() => parseCliTaxYear("1999")).toThrow(/Unsupported tax year/);
      expect(parseCliTaxYear("2026")).toBe(2026);
      expect(parseCliEntityType("1040-sch-c")).toBe("1040-sch-c");
      expect(() => parseCliEntityType("nope")).toThrow(/Unsupported entity type/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reports update registry failures in text and JSON", async () => {
    const failFetch = async (): Promise<never> => {
      throw new Error("offline");
    };
    const text = makeIo({ fetchImpl: failFetch });
    expect(await runCli(["update"], text.io)).toBe(1);
    expect(text.stderr.join("")).toContain("Update check failed:");

    const json = makeIo({ fetchImpl: failFetch });
    expect(await runCli(["update", "--json"], json.io)).toBe(1);
    expect(JSON.parse(json.stdout.join("")).error).toBe("offline");
  });
});
