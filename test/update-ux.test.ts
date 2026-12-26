import { describe, expect, it } from "vitest";
import {
  BUILD_AGE_HINT_DAYS,
  TOOL_RELEASE_DATE,
  applyUpdate,
  buildAgeDays,
  buildAgeHintLine,
  classifyInstallPath,
  detectInstallMode,
  detectLocalPackageManager,
  isAgeHintSuppressed,
  isGlobalInstall,
  parseIsoDateUtc,
  spawnTarget,
  upgradeCommandFor,
} from "../src/index.js";
import { runCheckUpdate, runCli, type CliIo, type FetchLike } from "../src/cli/index.js";

function makeIo(overrides: Partial<CliIo> = {}): {
  readonly io: CliIo;
  readonly out: string[];
  readonly err: string[];
} {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    isInteractive: true,
    writeStdout: (data) => {
      out.push(typeof data === "string" ? data : new TextDecoder().decode(data));
    },
    writeStderr: (text) => {
      err.push(text);
    },
    readTextFile: () => "",
    writeFile: () => undefined,
    ...overrides,
  };
  return { io, out, err };
}

function mockFetch(version: string, ok = true, status = 200): FetchLike {
  return async () => ({
    ok,
    status,
    json: async () => ({ version }),
  });
}

describe("offline build-age hint (update-notice)", () => {
  it("parses valid ISO dates and rejects malformed or impossible dates", () => {
    expect(parseIsoDateUtc("2026-12-24")).toBe(Date.UTC(2026, 11, 24));
    expect(parseIsoDateUtc("2024-02-29")).toBe(Date.UTC(2024, 1, 29));
    expect(parseIsoDateUtc("2026-02-29")).toBeNull();
    expect(parseIsoDateUtc("2026-02-30")).toBeNull();
    expect(parseIsoDateUtc("2026-13-01")).toBeNull();
    expect(parseIsoDateUtc("invalid")).toBeNull();
  });

  it("computes whole UTC days and returns null on invalid inputs", () => {
    expect(buildAgeDays("2026-12-24", new Date("2026-12-24T12:00:00Z"))).toBe(0);
    expect(buildAgeDays("2026-12-24", new Date("2027-03-24T00:00:00Z"))).toBe(90);
    expect(buildAgeDays("2026-12-24", new Date("2027-03-25T00:00:00Z"))).toBe(91);
    expect(buildAgeDays("bad", new Date("2027-03-25T00:00:00Z"))).toBeNull();
    expect(buildAgeDays("2026-12-24", new Date(Number.NaN))).toBeNull();
  });

  it("emits one neutral stderr line after 90 days on interactive TTY and suppresses otherwise", () => {
    expect(TOOL_RELEASE_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(BUILD_AGE_HINT_DAYS).toBe(90);

    const base = {
      toolName: "sovereign-tax-export",
      version: "0.2.0",
      releaseDate: "2026-12-24",
      now: new Date("2027-03-25T00:00:00Z"),
      isStderrTty: true,
      argv: [] as string[],
      env: {} as Record<string, string | undefined>,
    };

    expect(buildAgeHintLine({ ...base, now: new Date("2027-03-24T23:59:59Z") })).toBeNull();
    expect(buildAgeHintLine(base)).toBe(
      'Note: sovereign-tax-export 0.2.0 is over 90 days old. Run "sovereign-tax-export check-update" to review local release notes.',
    );
    expect(buildAgeHintLine({ ...base, isStderrTty: false })).toBeNull();
    expect(buildAgeHintLine({ ...base, env: { CI: "true" } })).toBeNull();
    expect(buildAgeHintLine({ ...base, env: { NO_UPDATE_NOTIFIER: "1" } })).toBeNull();
    expect(buildAgeHintLine({ ...base, argv: ["--json"] })).toBeNull();
    expect(buildAgeHintLine({ ...base, argv: ["--quiet"] })).toBeNull();
    expect(buildAgeHintLine({ ...base, argv: ["--format=json"] })).toBeNull();
    expect(buildAgeHintLine({ ...base, argv: ["--format", "json"] })).toBeNull();
    expect(buildAgeHintLine({ ...base, releaseDate: "not-a-date" })).toBeNull();
    expect(isAgeHintSuppressed({ isStderrTty: true, argv: ["--format", "txf"], env: { CI: "false", NO_UPDATE_NOTIFIER: "0" } })).toBe(false);
  });
});

describe("install-mode detection and self-update (self-update)", () => {
  it("classifies npx and global pnpm/yarn/bun install paths", () => {
    expect(classifyInstallPath("/home/u/.npm/_npx/abc/node_modules/sovereign-tax-export/dist/bin.js")).toBe("npx");
    expect(classifyInstallPath("/home/u/.pnpm-global/5/node_modules/sovereign-tax-export/dist/bin.js")).toBe("global-pnpm");
    expect(classifyInstallPath("c:/users/u/appdata/local/pnpm/global/5/node_modules/sovereign-tax-export/dist/bin.js")).toBe("global-pnpm");
    expect(classifyInstallPath("/home/u/.config/yarn/global/node_modules/sovereign-tax-export/dist/bin.js")).toBe("global-yarn");
    expect(classifyInstallPath("/home/u/.bun/install/global/node_modules/sovereign-tax-export/dist/bin.js")).toBe("global-bun");
    expect(classifyInstallPath("/work/app/node_modules/sovereign-tax-export/dist/bin.js")).toBeNull();
  });

  it("detects global prefixes, POSIX/Windows node_modules, local checkouts, and unknown paths", () => {
    expect(detectInstallMode({ scriptPath: undefined, env: {} })).toBe("unknown");
    expect(
      detectInstallMode({
        scriptPath: "/opt/npm/lib/node_modules/sovereign-tax-export/dist/bin.js",
        env: { npm_config_prefix: "/opt/npm/" },
        realpath: (p) => p,
        exists: () => false,
      }),
    ).toBe("global-npm");
    expect(
      detectInstallMode({
        scriptPath: "C:\\Users\\u\\AppData\\Roaming\\npm\\node_modules\\sovereign-tax-export\\dist\\bin.js",
        env: { npm_config_prefix: "C:\\Users\\u\\AppData\\Roaming\\npm" },
        realpath: (p) => p,
        exists: () => false,
      }),
    ).toBe("global-npm");
    expect(
      detectInstallMode({
        scriptPath: "/usr/local/lib/node_modules/sovereign-tax-export/dist/bin.js",
        env: {},
        realpath: (p) => p,
        exists: () => false,
      }),
    ).toBe("global-npm");
    expect(
      detectInstallMode({
        scriptPath: "/work/app/node_modules/sovereign-tax-export/dist/bin.js",
        env: {},
        realpath: (p) => p,
        exists: (p) => p === "/work/app/package.json",
      }),
    ).toBe("local");
    expect(
      detectInstallMode({
        scriptPath: "C:\\work\\app\\node_modules\\sovereign-tax-export\\dist\\bin.js",
        env: {},
        realpath: (p) => p,
        exists: (p) => p === "C:\\work\\app\\package.json",
      }),
    ).toBe("local");
    expect(
      detectInstallMode({
        scriptPath: "/custom/node_modules/sovereign-tax-export/dist/bin.js",
        env: {},
        realpath: (p) => p,
        exists: () => false,
      }),
    ).toBe("global-npm");
    expect(
      detectInstallMode({
        scriptPath: "/work/repo/dist/bin.js",
        env: {},
        realpath: (p) => p,
        exists: (p) => p === "/work/repo/package.json",
      }),
    ).toBe("local");
    expect(
      detectInstallMode({
        scriptPath: "/tmp/orphan/bin.js",
        env: {},
        realpath: () => {
          throw new Error("ENOENT");
        },
        exists: () => false,
      }),
    ).toBe("unknown");
    expect(
      detectInstallMode({
        scriptPath: "node_modules/sovereign-tax-export/dist/bin.js",
        env: {},
        realpath: (p) => p,
        exists: () => false,
      }),
    ).toBe("unknown");
  });

  it("detects local package managers and applies updates only to global installs", () => {
    expect(detectLocalPackageManager(undefined)).toBe("npm");
    expect(
      detectLocalPackageManager(
        "/work/app/node_modules/sovereign-tax-export/dist/bin.js",
        (p) => p === "/work/app/package.json" || p === "/work/app/pnpm-lock.yaml",
      ),
    ).toBe("pnpm");
    expect(
      detectLocalPackageManager(
        "/work/app/dist/bin.js",
        (p) => p === "/work/app/package.json" || p === "/work/app/yarn.lock",
      ),
    ).toBe("yarn");
    expect(
      detectLocalPackageManager(
        "C:\\work\\app\\dist\\bin.js",
        (p) => p === "C:\\work\\app\\package.json" || p === "C:\\work\\app\\bun.lockb",
      ),
    ).toBe("bun");
    expect(detectLocalPackageManager("/work/app/dist/bin.js", () => false)).toBe("npm");

    expect(isGlobalInstall("global-npm")).toBe(true);
    expect(isGlobalInstall("local")).toBe(false);
    expect(upgradeCommandFor("global-pnpm", "sovereign-tax-export", "npm").command).toBe("pnpm add -g sovereign-tax-export@latest");
    expect(upgradeCommandFor("global-yarn", "sovereign-tax-export", "npm").command).toBe("yarn global add sovereign-tax-export@latest");
    expect(upgradeCommandFor("global-bun", "sovereign-tax-export", "npm").command).toBe("bun add -g sovereign-tax-export@latest");
    expect(upgradeCommandFor("npx", "sovereign-tax-export", "npm").command).toBe("npx sovereign-tax-export@latest");
    expect(upgradeCommandFor("local", "sovereign-tax-export", "npm").command).toBe("npm install -D sovereign-tax-export@latest");
    expect(upgradeCommandFor("local", "sovereign-tax-export", "pnpm").command).toBe("pnpm add -D sovereign-tax-export@latest");
    expect(upgradeCommandFor("local", "sovereign-tax-export", "yarn").command).toBe("yarn add -D sovereign-tax-export@latest");
    expect(upgradeCommandFor("local", "sovereign-tax-export", "bun").command).toBe("bun add -d sovereign-tax-export@latest");

    expect(spawnTarget("npm", ["install", "-g", "pkg@latest"], "linux")).toEqual({
      file: "npm",
      args: ["install", "-g", "pkg@latest"],
    });
    expect(spawnTarget("npm", ["install", "-g", "pkg@latest"], "win32")).toEqual({
      file: "cmd.exe",
      args: ["/d", "/s", "/c", "npm.cmd", "install", "-g", "pkg@latest"],
    });

    const ok = applyUpdate({
      packageName: "sovereign-tax-export",
      installMode: "global-npm",
      localManager: "npm",
      dryRun: false,
      platform: "linux",
      runner: () => ({ status: 0, stdout: "", stderr: "" }),
    });
    expect(ok.applied).toBe(true);

    const fail = applyUpdate({
      packageName: "sovereign-tax-export",
      installMode: "global-npm",
      localManager: "npm",
      dryRun: false,
      platform: "linux",
      runner: () => ({ status: 2, stdout: "", stderr: "" }),
    });
    expect(fail.applied).toBe(false);
    expect(fail.error).toContain("exit code 2");
  });
});

describe("CLI update and check-update --apply commands", () => {
  it("covers runCheckUpdate edge cases (non-object payload, non-Error throw, semver comparison)", async () => {
    const nonObj = await runCheckUpdate(async () => ({ ok: true, status: 200, json: async () => null }));
    expect(nonObj.error).toContain("valid version");
    const nonErr = await runCheckUpdate(async () => {
      throw "string-failure";
    });
    expect(nonErr.error).toBe("network error");
    const major = await runCheckUpdate(async () => ({ ok: true, status: 200, json: async () => ({ version: "2.0.0" }) }), "1.0.0");
    expect(major.updateAvailable).toBe(true);
    const same = await runCheckUpdate(async () => ({ ok: true, status: 200, json: async () => ({ version: "1.2.3" }) }), "1.2.3");
    expect(same.updateAvailable).toBe(false);
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ version: "9.9.9" }), { status: 200 })) as typeof fetch;
    try {
      const def = await runCheckUpdate(undefined, "0.2.0");
      expect(def.updateAvailable).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("rejects unknown options and --dry-run without --apply", async () => {
    const bad = makeIo();
    expect(await runCli(["update", "--bogus"], bad.io)).toBe(2);
    expect(bad.err.join("")).toContain("Unknown option for update: --bogus");

    const badDry = makeIo();
    expect(await runCli(["check-update", "--dry-run"], badDry.io)).toBe(2);
    expect(badDry.err.join("")).toContain("Unknown option for check-update: --dry-run");
  });

  it("handles update --dry-run, update --json, global apply, runner failure, and local refusal", async () => {
    const dry = makeIo({
      fetchImpl: mockFetch("9.9.9"),
      scriptPath: "/usr/local/lib/node_modules/sovereign-tax-export/dist/bin.js",
      env: {},
    });
    expect(await runCli(["update", "--dry-run"], dry.io)).toBe(0);
    expect(dry.out.join("")).toContain("Dry run: would run: npm install -g sovereign-tax-export@latest");

    const dryJson = makeIo({
      fetchImpl: mockFetch("9.9.9"),
      scriptPath: "/usr/local/lib/node_modules/sovereign-tax-export/dist/bin.js",
      env: {},
    });
    expect(await runCli(["update", "--dry-run", "--json"], dryJson.io)).toBe(0);
    const parsed = JSON.parse(dryJson.out.join("")) as { update?: { dryRun: boolean; applied: boolean; installMode: string } };
    expect(parsed.update?.installMode).toBe("global-npm");
    expect(parsed.update?.dryRun).toBe(true);
    expect(parsed.update?.applied).toBe(false);

    const applied = makeIo({
      fetchImpl: mockFetch("9.9.9"),
      scriptPath: "/usr/local/lib/node_modules/sovereign-tax-export/dist/bin.js",
      env: {},
      commandRunner: () => ({ status: 0, stdout: "", stderr: "" }),
    });
    expect(await runCli(["update"], applied.io)).toBe(0);
    expect(applied.out.join("")).toContain("Updated with: npm install -g sovereign-tax-export@latest");

    const failText = makeIo({
      fetchImpl: mockFetch("9.9.9"),
      scriptPath: "/usr/local/lib/node_modules/sovereign-tax-export/dist/bin.js",
      env: {},
      commandRunner: () => ({ status: 1, stdout: "", stderr: "EACCES" }),
    });
    expect(await runCli(["update"], failText.io)).toBe(1);
    expect(failText.err.join("")).toContain("Update failed:");

    const failJson = makeIo({
      fetchImpl: mockFetch("9.9.9"),
      scriptPath: "/usr/local/lib/node_modules/sovereign-tax-export/dist/bin.js",
      env: {},
      commandRunner: () => ({ status: 1, stdout: "", stderr: "EACCES" }),
    });
    expect(await runCli(["update", "--json"], failJson.io)).toBe(1);
    expect(JSON.parse(failJson.out.join("")).update.error).toContain("EACCES");

    const npxCase = makeIo({
      fetchImpl: mockFetch("9.9.9"),
      scriptPath: "/home/u/.npm/_npx/999/node_modules/sovereign-tax-export/dist/bin.js",
      env: {},
    });
    expect(await runCli(["update"], npxCase.io)).toBe(0);
    expect(npxCase.out.join("")).toContain("This install is not modified automatically");

    const upToDate = makeIo({
      fetchImpl: mockFetch("0.1.0"),
      scriptPath: "/usr/local/lib/node_modules/sovereign-tax-export/dist/bin.js",
    });
    expect(await runCli(["update"], upToDate.io)).toBe(0);
    expect(upToDate.out.join("")).toContain("Up to date:");
  });
});
