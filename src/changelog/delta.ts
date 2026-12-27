/**
 * Multi-version changelog delta aggregator.
 * Selects every release strictly greater than `fromVersion` and less than or
 * equal to `toVersion`, then flattens Features, Bug fixes, and Tax-law updates.
 */

import { compareSemver, normalizeVersion } from "./semver.js";
import { parseChangelogMarkdown, type ChangelogRelease } from "./parse.js";

/** Aggregated notes between two versions, plus per-release metadata. */
export interface ChangelogDelta {
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly releases: readonly ChangelogRelease[];
  readonly features: readonly string[];
  readonly bugFixes: readonly string[];
  readonly taxLawUpdates: readonly string[];
}

/**
 * Aggregate changelog notes from `fromVersion` exclusive to `toVersion` inclusive.
 * Never throws: invalid versions or markdown yield an empty delta.
 */
export function computeChangelogDelta(
  source: unknown,
  fromVersion: unknown,
  toVersion: unknown,
): ChangelogDelta {
  const from = typeof fromVersion === "string" ? fromVersion : "";
  const to = typeof toVersion === "string" ? toVersion : "";
  const fromNorm = normalizeVersion(from);
  const toNorm = normalizeVersion(to);
  if (fromNorm === null || toNorm === null) return emptyDelta(from, to);
  const selected = selectDeltaReleases(parseChangelogMarkdown(source), fromNorm, toNorm);
  return buildDelta(from, to, selected);
}

/** Return true when a delta contains at least one grouped note. */
export function changelogDeltaHasNotes(delta: ChangelogDelta): boolean {
  return delta.features.length + delta.bugFixes.length + delta.taxLawUpdates.length > 0;
}

function selectDeltaReleases(
  releases: readonly ChangelogRelease[],
  fromNorm: string,
  toNorm: string,
): ChangelogRelease[] {
  const selected = releases.filter((release) => isReleaseInDelta(release, fromNorm, toNorm));
  selected.sort((a, b) => compareSemver(b.version, a.version));
  return selected;
}

function isReleaseInDelta(release: ChangelogRelease, fromNorm: string, toNorm: string): boolean {
  const version = normalizeVersion(release.version);
  if (version === null) return false;
  if (version === "unreleased") return toNorm === "unreleased";
  if (fromNorm !== "unreleased" && compareSemver(version, fromNorm) <= 0) return false;
  if (toNorm === "unreleased") return true;
  return compareSemver(version, toNorm) <= 0;
}

function buildDelta(from: string, to: string, releases: readonly ChangelogRelease[]): ChangelogDelta {
  return {
    fromVersion: from,
    toVersion: to,
    releases,
    features: flattenGroup(releases, "features"),
    bugFixes: flattenGroup(releases, "bugFixes"),
    taxLawUpdates: flattenGroup(releases, "taxLawUpdates"),
  };
}

function flattenGroup(
  releases: readonly ChangelogRelease[],
  group: "features" | "bugFixes" | "taxLawUpdates",
): string[] {
  const items: string[] = [];
  for (const release of releases) items.push(...release[group]);
  return items;
}

function emptyDelta(fromVersion: string, toVersion: string): ChangelogDelta {
  return {
    fromVersion,
    toVersion,
    releases: [],
    features: [],
    bugFixes: [],
    taxLawUpdates: [],
  };
}
