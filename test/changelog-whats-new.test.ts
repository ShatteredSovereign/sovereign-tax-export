import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  changelogDeltaHasNotes,
  compareSemver,
  computeChangelogDelta,
  formatChangelogDelta,
  formatChangelogDeltaJson,
  normalizeVersion,
  parseChangelogMarkdown,
  PACKAGE_VERSION,
  runCli,
  type CliIo,
} from "../src/index.js";
import { loadLocalChangelog } from "../src/cli/changelog-load.js";
import { assertSafeLocalPath } from "../src/cli/safe-path.js";
import {
  dismissWhatsNew,
  loadWhatsNewState,
  resolveWhatsNewStatePath,
  shouldShowWhatsNew,
  whatsNewFromVersion,
} from "../src/cli/whats-new-state.js";

const SAMPLE = [
  "# Changelog",
  "",
  "## [Unreleased]",
  "",
  "### Features",
  "- Unreleased helper",
  "",
  "## [0.3.0] - 2026-12-26",
  "",
  "### Features",
  "- Multi-version delta",
  "",
  "### Bug fixes",
  "- Exit 2 on unknown flags",
  "",
  "### Tax-law updates",
  "- 2026 1099 threshold",
  "",
  "## [0.2.0] - 2026-12-24",
  "",
  "### Features",
  "- Offline age hint",
  "",
  "### Bug fixes",
  "- Deterministic manifest",
  "",
  "## 0.1.0 - 2026-12-24",
  "",
  "- Added initial adapters",
  "- Fixed formula injection",
  "- Taxonomy for Schedule C",
  "",
].join("\r\n");

function makeIo(): { io: CliIo; stdout: string[]; stderr: string[] } {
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
      fetchImpl: async () => {
        throw new Error("network should not run");
      },
    },
  };
}

function tempDir(prefix: string): string {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

describe("changelog parser and multi-version aggregator", () => {
  it("parses Keep a Changelog sections and classifies legacy unsectioned bullets", () => {
    const releases = parseChangelogMarkdown(SAMPLE);
    expect(releases[0]?.version).toBe("unreleased");
    expect(releases[1]?.features).toEqual(["Multi-version delta"]);
    expect(releases[1]?.bugFixes).toEqual(["Exit 2 on unknown flags"]);
    expect(releases[1]?.taxLawUpdates).toEqual(["2026 1099 threshold"]);
    const legacy = releases.find((item) => item.version === "0.1.0");
    expect(legacy?.features).toContain("Added initial adapters");
    expect(legacy?.bugFixes).toContain("Fixed formula injection");
    expect(legacy?.taxLawUpdates).toContain("Taxonomy for Schedule C");
    expect(parseChangelogMarkdown("")).toEqual([]);
    expect(parseChangelogMarkdown(null)).toEqual([]);
  });

  it("aggregates every hop from currentVersion exclusive to targetVersion inclusive", () => {
    const delta = computeChangelogDelta(SAMPLE, "0.1.0", "0.3.0");
    expect(delta.releases.map((item) => item.version)).toEqual(["0.3.0", "0.2.0"]);
    expect(delta.features).toEqual(["Multi-version delta", "Offline age hint"]);
    expect(delta.bugFixes).toEqual(["Exit 2 on unknown flags", "Deterministic manifest"]);
    expect(delta.taxLawUpdates).toEqual(["2026 1099 threshold"]);
    expect(changelogDeltaHasNotes(delta)).toBe(true);
    expect(computeChangelogDelta(SAMPLE, "0.3.0", "0.3.0").features).toEqual([]);
    expect(computeChangelogDelta(SAMPLE, "bad", "0.3.0").releases).toEqual([]);
    expect(computeChangelogDelta(SAMPLE, "0.2.0", "unreleased").features).toContain("Unreleased helper");
    expect(formatChangelogDelta(delta)).toContain("Features");
    expect(formatChangelogDelta(delta)).toContain("Tax-law updates");
    expect(formatChangelogDelta({ fromVersion: "0.1.0", toVersion: "0.1.0" })).toContain("No documented changes");
    expect(JSON.parse(formatChangelogDeltaJson(delta)).toVersion).toBe("0.3.0");
    expect(formatChangelogDelta(null)).toContain("What's New");
    expect(normalizeVersion("v0.2.0")).toBe("0.2.0");
    expect(normalizeVersion("nope")).toBeNull();
    expect(compareSemver("0.3.0", "0.2.0")).toBe(1);
    expect(compareSemver("unreleased", "0.3.0")).toBe(1);
  });
});

describe("safe local paths and What's New state", () => {
  it("refuses vault, NUL, encoded traversal, and symlink targets", () => {
    const dir = tempDir("ste-path-");
    try {
      const vaultDir = path.join(dir, "vault");
      mkdirSync(vaultDir);
      expect(() => assertSafeLocalPath(path.join(vaultDir, "state.json"), "state")).toThrow(/vault/);
      expect(() => assertSafeLocalPath(path.join(dir, ".vault", "state.json"), "state")).toThrow(/vault/);
      expect(() => assertSafeLocalPath(path.join(dir, "sovereign-vault", "x"), "changelog")).toThrow(/vault/);
      expect(() => assertSafeLocalPath("C:\\firm\\vault\\whats-new.json", "state")).toThrow(/vault/);
      expect(() => assertSafeLocalPath("notes\0.json", "state")).toThrow(/NUL/);
      expect(() => assertSafeLocalPath(path.join(dir, "%2e%2e", "x.json"), "state")).toThrow(/encoded traversal/);
      expect(() => assertSafeLocalPath("", "state")).toThrow(/non-empty/);
      const real = path.join(dir, "real.json");
      const link = path.join(dir, "link.json");
      writeFileSync(real, "{}");
      symlinkSync(real, link);
      expect(() => assertSafeLocalPath(link, "state")).toThrow(/symbolic links/);
      expect(assertSafeLocalPath(real, "state")).toContain("real.json");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("allows ancestor OS symlinks and refuses symlink escapes into vault directories", () => {
    const dir = tempDir("ste-anc-");
    try {
      const realRoot = path.join(dir, "real-root");
      mkdirSync(realRoot);
      const ancestor = path.join(dir, "os-link");
      symlinkSync(realRoot, ancestor);
      const allowed = path.join(ancestor, "whats-new.json");
      expect(assertSafeLocalPath(allowed, "state")).toContain("whats-new.json");

      const vaultRoot = path.join(dir, "vault");
      mkdirSync(vaultRoot);
      const escape = path.join(dir, "escape-link");
      symlinkSync(vaultRoot, escape);
      expect(() => assertSafeLocalPath(path.join(escape, "state.json"), "state")).toThrow(/vault/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("shows What's New until dismissed and suppresses that version afterwards", () => {
    const dir = tempDir("ste-wn-");
    try {
      const statePath = path.join(dir, "whats-new.json");
      expect(shouldShowWhatsNew(loadWhatsNewState(statePath), PACKAGE_VERSION)).toBe(true);
      expect(whatsNewFromVersion(loadWhatsNewState(statePath))).toBe("0.0.0");
      dismissWhatsNew(statePath, PACKAGE_VERSION);
      expect(loadWhatsNewState(statePath).dismissedVersion).toBe(PACKAGE_VERSION);
      expect(shouldShowWhatsNew(loadWhatsNewState(statePath), PACKAGE_VERSION)).toBe(false);
      expect(shouldShowWhatsNew(loadWhatsNewState(statePath), "9.9.9")).toBe(true);
      writeFileSync(statePath, "{not-json");
      expect(loadWhatsNewState(statePath).dismissedVersion).toBeNull();
      expect(resolveWhatsNewStatePath({ SOVEREIGN_WHATS_NEW_STATE: statePath })).toContain("whats-new.json");
      expect(resolveWhatsNewStatePath({ XDG_CONFIG_HOME: dir }, dir)).toContain(path.join("sovereign-tax-export", "whats-new.json"));
      expect(() => dismissWhatsNew(statePath, "unreleased")).toThrow(/numbered package version/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("offline check-update and whats-new CLI", () => {
  it("prints aggregated local changelog notes without network access", async () => {
    const dir = tempDir("ste-cu-");
    try {
      const changelogPath = path.join(dir, "CHANGELOG.md");
      writeFileSync(changelogPath, SAMPLE);
      const jsonRun = makeIo();
      expect(
        await runCli(["check-update", "--from", "0.1.0", "--to", "0.3.0", "--changelog", changelogPath, "--json"], jsonRun.io),
      ).toBe(0);
      const delta = JSON.parse(jsonRun.stdout.join("")) as { features: string[]; taxLawUpdates: string[] };
      expect(delta.features).toContain("Multi-version delta");
      expect(delta.taxLawUpdates).toContain("2026 1099 threshold");

      const textRun = makeIo();
      expect(await runCli(["check-update", "--from", "0.2.0", "--to", "0.3.0", "--changelog", changelogPath], textRun.io)).toBe(0);
      expect(textRun.stdout.join("")).toContain("Exit 2 on unknown flags");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("shows unseen notes until dismiss and then suppresses them", async () => {
    const dir = tempDir("ste-cli-wn-");
    try {
      const changelogPath = path.join(dir, "CHANGELOG.md");
      const statePath = path.join(dir, "state.json");
      writeFileSync(changelogPath, SAMPLE);
      const first = makeIo();
      expect(await runCli(["whats-new", "--state", statePath, "--changelog", changelogPath], first.io)).toBe(0);
      expect(first.stdout.join("")).toContain("What's New");

      const jsonFirst = makeIo();
      expect(await runCli(["whats-new", "--state", statePath, "--changelog", changelogPath, "--json"], jsonFirst.io)).toBe(0);
      expect(JSON.parse(jsonFirst.stdout.join("")).show).toBe(true);

      const dismissed = makeIo();
      expect(await runCli(["whats-new", "--dismiss", "--state", statePath, "--json"], dismissed.io)).toBe(0);
      expect(JSON.parse(dismissed.stdout.join("")).dismissed).toBe(true);

      const after = makeIo();
      expect(await runCli(["whats-new", "--state", statePath, "--changelog", changelogPath], after.io)).toBe(0);
      expect(after.stdout.join("")).toContain("No unseen release notes");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails closed on unsafe paths and invalid check-update flags", async () => {
    const dir = tempDir("ste-bad-");
    try {
      const vault = path.join(dir, "vault", "CHANGELOG.md");
      mkdirSync(path.join(dir, "vault"));
      writeFileSync(vault, SAMPLE);
      const badPath = makeIo();
      expect(await runCli(["check-update", "--changelog", vault], badPath.io)).toBe(2);
      expect(badPath.stderr.join("")).toContain("vault");

      const missingValue = makeIo();
      expect(await runCli(["check-update", "--from"], missingValue.io)).toBe(2);
      expect(missingValue.stderr.join("")).toContain("requires a value");

      const badVer = makeIo();
      expect(await runCli(["check-update", "--from", "nope"], badVer.io)).toBe(2);

      const unknown = makeIo();
      expect(await runCli(["whats-new", "--bogus"], unknown.io)).toBe(2);

      const trailing = makeIo();
      expect(await runCli(["--help", "extra"], trailing.io)).toBe(2);
      expect(await runCli(["--version", "extra"], trailing.io)).toBe(2);
      expect(await runCli(["export", "--help", "extra"], trailing.io)).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads the packaged changelog and rejects missing explicit files", () => {
    expect(loadLocalChangelog({ cwd: process.cwd() })).toContain("Keep a Changelog");
    expect(() => loadLocalChangelog({ explicitPath: path.join(tmpdir(), "missing-ste-changelog.md") })).toThrow(
      /Unable to read local CHANGELOG.md/,
    );
  });
});
