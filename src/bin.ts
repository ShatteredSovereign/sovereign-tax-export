#!/usr/bin/env node
/**
 * Executable CLI wrapper for sovereign-tax-export (and alias ste).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { runCli } from "./cli/index.js";

const isCi = process.env["CI"] === "true" || process.env["CI"] === "1";
const isInteractive = Boolean(process.stdout.isTTY) && !isCi;

const exitCode = await runCli(process.argv.slice(2), {
  isInteractive,
  writeStdout: (data) => {
    process.stdout.write(data);
  },
  writeStderr: (text) => {
    process.stderr.write(text);
  },
  readTextFile: (path) => readFileSync(path, "utf8"),
  writeFile: (path, data) => {
    writeFileSync(path, data);
  },
});

process.exitCode = exitCode;
