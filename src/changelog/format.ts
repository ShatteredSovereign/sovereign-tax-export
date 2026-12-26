/**
 * Format a changelog delta as a concise What's New report.
 */

import type { ChangelogDelta } from "./delta.js";
import { changelogDeltaHasNotes } from "./delta.js";
import { normalizeVersion } from "./semver.js";

const GROUP_TITLES = [
  ["features", "Features"],
  ["bugFixes", "Bug fixes"],
  ["taxLawUpdates", "Tax-law updates"],
] as const;

/** Render a What's New report for `delta` as plain text. Never throws. */
export function formatChangelogDelta(delta: unknown): string {
  const safe = asDelta(delta);
  const lines = [
    "What's New (" + displayVersion(safe.fromVersion) + " -> " + displayVersion(safe.toVersion) + ")",
    "",
  ];
  if (!changelogDeltaHasNotes(safe)) {
    lines.push("No documented changes in this range.");
    return lines.join("\n") + "\n";
  }
  appendTextGroups(lines, safe);
  return lines.join("\n") + "\n";
}

/** Serialize a changelog delta as pretty JSON with a trailing newline. */
export function formatChangelogDeltaJson(delta: unknown): string {
  return JSON.stringify(asDelta(delta), null, 2) + "\n";
}

function asDelta(delta: unknown): ChangelogDelta {
  if (typeof delta !== "object" || delta === null) return emptySafeDelta();
  const record = delta as Record<string, unknown>;
  return {
    fromVersion: typeof record["fromVersion"] === "string" ? record["fromVersion"] : "",
    toVersion: typeof record["toVersion"] === "string" ? record["toVersion"] : "",
    releases: Array.isArray(record["releases"]) ? (record["releases"] as ChangelogDelta["releases"]) : [],
    features: stringList(record["features"]),
    bugFixes: stringList(record["bugFixes"]),
    taxLawUpdates: stringList(record["taxLawUpdates"]),
  };
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function emptySafeDelta(): ChangelogDelta {
  return {
    fromVersion: "",
    toVersion: "",
    releases: [],
    features: [],
    bugFixes: [],
    taxLawUpdates: [],
  };
}

function appendTextGroups(lines: string[], delta: ChangelogDelta): void {
  for (const [key, title] of GROUP_TITLES) {
    const items = delta[key];
    if (items.length === 0) continue;
    lines.push(title);
    for (const item of items) lines.push("- " + item);
    lines.push("");
  }
  if (lines[lines.length - 1] === "") lines.pop();
}

function displayVersion(raw: string): string {
  const normalized = normalizeVersion(raw);
  if (normalized === null) return raw;
  if (normalized === "unreleased") return "Unreleased";
  return "v" + normalized;
}
