import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "dist", "bin.js");
const TSC = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");

function ensureDist(): void {
  execFileSync(process.execPath, [TSC, "-p", "tsconfig.build.json"], { cwd: ROOT, stdio: "pipe" });
  if (!existsSync(BIN)) throw new Error("dist/bin.js was not produced");
}

function runBin(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, [BIN, ...args], {
      cwd: ROOT,
      encoding: "utf8",
      env: { ...process.env, CI: "true" },
    });
    return { status: 0, stdout, stderr: "" };
  } catch (err: unknown) {
    const failed = err as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failed.status ?? 1,
      stdout: String(failed.stdout ?? ""),
      stderr: String(failed.stderr ?? ""),
    };
  }
}

function expectUsageFailure(args: readonly string[], snippet: string): void {
  const result = runBin(args);
  expect(result.status).toBe(2);
  expect(result.stderr).toContain(snippet);
  expect(result.stderr).not.toMatch(/\n\s+at\s+/);
  expect(result.stdout).toBe("");
}

describe("built CLI binary usage hardening", () => {
  ensureDist();

  it("prints help and version, and rejects trailing args after --help/--version", () => {
    expect(runBin(["--help"]).status).toBe(0);
    expect(runBin(["-h"]).stdout).toContain("whats-new");
    expect(runBin(["help"]).stdout).toContain("check-update");
    expect(runBin(["--version"]).stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
    expect(runBin(["-v"]).status).toBe(0);
    expectUsageFailure(["--help", "extra"], "Unexpected argument after --help");
    expectUsageFailure(["--version", "extra"], "Unexpected argument after --version");
    expectUsageFailure(["export", "--help", "--json"], "Unexpected argument after --help");
  });

  it("exits 2 for unknown flags, missing values, and invalid option values", () => {
    const unknown = runBin(["validate", "summary.json", "--verfy-seal"]);
    expect(unknown.status).toBe(2);
    expect(unknown.stderr).toContain("Unknown option for validate");
    expect(unknown.stderr).not.toMatch(/\n\s+at\s+/);
    expectUsageFailure(["validate", "summary.json", "--verfy-seal"], "Unknown option for validate");
    expectUsageFailure(["export", "summary.json", "--format"], "requires a value");
    expectUsageFailure(["taxonomy", "--tax-year", "1999"], "Unsupported tax year");
    expectUsageFailure(["taxonomy", "--entity-type", "nope"], "Unsupported entity type");
    expectUsageFailure(["preview", "in.json", "--format", "drake-csv", "--rows", "0"], "--rows must be an integer");
    expectUsageFailure(["check-update", "--bogus"], "Unknown option for check-update");
    expectUsageFailure(["whats-new", "--state"], "requires a value");
    expectUsageFailure(["update", "--apply"], "Unknown option for update");
    expectUsageFailure(["feedback", "--nope"], "Unknown option for feedback");
    expectUsageFailure(["diagnose", "in.json", "--format", "txf", "--bogus"], "Unknown option for diagnose");
    expectUsageFailure(["k1-import", "k1.json", "--nope"], "Unknown option for k1-import");
    expectUsageFailure(["k1-export", "k1.json", "--format", "xml"], "--format must be json or csv");
    expectUsageFailure(["taxonomy", "extra"], "Unexpected argument for taxonomy");
    expectUsageFailure(["export", "a.json", "b.json", "--format", "txf"], "Unexpected argument for export");
  });

  it("runs offline check-update and whats-new from the built binary", () => {
    const notes = runBin(["check-update", "--from", "0.1.0", "--to", "0.2.0", "--json"]);
    expect(notes.status).toBe(0);
    const delta = JSON.parse(notes.stdout) as { fromVersion: string; features: string[] };
    expect(delta.fromVersion).toBe("0.1.0");
    expect(delta.features.length).toBeGreaterThan(0);

    const dir = mkdtempSync(path.join(tmpdir(), "ste-bin-wn-"));
    try {
      const statePath = path.join(dir, "state.json");
      const first = runBin(["whats-new", "--state", statePath, "--json"]);
      expect(first.status).toBe(0);
      expect(JSON.parse(first.stdout).show).toBe(true);
      expect(runBin(["whats-new", "--dismiss", "--state", statePath]).status).toBe(0);
      const after = runBin(["whats-new", "--state", statePath]);
      expect(after.status).toBe(0);
      expect(after.stdout).toContain("No unseen release notes");
      writeFileSync(path.join(dir, "vault-marker"), "x");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
