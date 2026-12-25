#!/usr/bin/env node
/**
 * Executable CLI wrapper for sovereign-tax-export (and alias ste).
 */
import { readInputFileSafe, writeOutputFileAtomic } from "./cli/fs-safe.js";
import { runCli } from "./cli/index.js";
import { buildAgeHintLine, TOOL_RELEASE_DATE } from "./cli/update-notice.js";
import { PACKAGE_VERSION } from "./types.js";

const argv = process.argv.slice(2);
const isCi = Boolean(process.env["CI"] && process.env["CI"] !== "false" && process.env["CI"] !== "0");
const isInteractive = Boolean(process.stdout.isTTY) && !isCi;

const exitCode = await runCli(argv, {
  isInteractive,
  writeStdout: (data) => {
    process.stdout.write(data);
  },
  writeStderr: (text) => {
    process.stderr.write(text);
  },
  readTextFile: (path) => readInputFileSafe(path),
  writeFile: (path, data) => {
    writeOutputFileAtomic(path, data);
  },
  ...(process.argv[1] !== undefined ? { scriptPath: process.argv[1] } : {}),
  env: process.env,
});

// Offline build-age hint: stderr only, interactive terminals only, zero network calls.
const ageHint = buildAgeHintLine({
  toolName: "sovereign-tax-export",
  version: PACKAGE_VERSION,
  releaseDate: TOOL_RELEASE_DATE,
  now: new Date(),
  isStderrTty: Boolean(process.stderr.isTTY),
  argv,
  env: process.env,
});
if (ageHint !== null) process.stderr.write(ageHint + "\n");

process.exitCode = exitCode;
