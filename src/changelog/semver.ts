/**
 * Semver helpers for changelog version hops.
 * Accepts optional leading `v` and compares major.minor.patch cores.
 */

const SEMVER_CORE = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

/** Normalize a version or tag to `major.minor.patch` with an optional pre-release. */
export function normalizeVersion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.toLowerCase() === "unreleased") return "unreleased";
  const match = SEMVER_CORE.exec(trimmed);
  if (match === null) return null;
  return trimmed.replace(/^v/i, "");
}

function parseCore(raw: string): readonly [number, number, number] | null {
  const match = SEMVER_CORE.exec(raw.trim());
  if (match === null) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Compare two semver strings.
 * Returns 1 if a > b, -1 if a < b, 0 if equal. Unreleased sorts above numbered versions.
 */
export function compareSemver(a: string, b: string): number {
  const leftUnreleased = a.trim().toLowerCase() === "unreleased";
  const rightUnreleased = b.trim().toLowerCase() === "unreleased";
  if (leftUnreleased || rightUnreleased) return unreleasedOrder(leftUnreleased, rightUnreleased);
  const left = parseCore(a);
  const right = parseCore(b);
  if (left === null || right === null) return a.localeCompare(b);
  return compareCores(left, right);
}

function unreleasedOrder(left: boolean, right: boolean): number {
  if (left && right) return 0;
  return left ? 1 : -1;
}

function compareCores(
  left: readonly [number, number, number],
  right: readonly [number, number, number],
): number {
  for (let i = 0; i < 3; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}
