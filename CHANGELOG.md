# Changelog

All notable changes to `sovereign-tax-export` are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to Semantic Versioning.

## [Unreleased]

### Features
- Loopback CPA workspace (`sovereign-tax-export ui`) that imports a trial balance or transactions from CSV or Excel, accepts hand-entered dollar amounts, maps accounts to tax categories, reviews problems, and downloads a real export in each format that can produce a file.
- Spreadsheet intake with exact dollar-to-cent parsing, transaction rollup, category suggestions, and fail-closed ZIP/XLSX limits.
- Structured Keep a Changelog sections (`Features`, `Bug fixes`, `Tax-law updates`) with a deterministic parser/aggregator that merges every release from `currentVersion` exclusive through `targetVersion` inclusive.
- Strictly user-initiated offline `check-update [--from <ver>] [--to <ver>] [--json] [--changelog <path>]` that reads local or packaged `CHANGELOG.md` and prints the aggregated multi-version delta. No network calls.
- Dismissible first-launch `whats-new [--dismiss] [--state <path>] [--json]` state that records the last dismissed version locally, shows unseen multi-version notes until dismissed, and stays silent after dismiss for that version.
- Fail-closed CLI usage errors now exit `2` with a clean stderr message for unknown flags, missing option values, invalid option values, and trailing arguments after `--help` / `--version`.

### Bug fixes
- Treat Schedule C / E / F `Memo-*` balance-sheet lines as intentional `memoOnly` TXF omissions (`memoLines` / `skippedMemoCount`) so a tied-out Schedule C export stays `balanced: true`, while non-memo `txfRef` 0 lines still fail closed.
- Stop TXF v042 from silently skipping `txfRef` 0 / unmapped non-zero amounts behind `balanced: true`; track `unmappedLines` / `skippedUnmappedCount` and compute emitted TXF totals separately from source trial-balance totals.
- Fail closed on unknown CLI flags for export, preview, validate, taxonomy, and feedback (FM-001); `export --help` and other subcommand `--help` invocations print usage.
- Make export-manifest `attestedAt` deterministic from `period.endDate` so double-run SHA-256 manifests stay byte-identical (FM-018).
- Require `totals.netIncome` to equal the cents-derived amount and emit that value in UltraTax XLSX summaries (FM-023).
- Reject impossible or malformed `--export-date` values before TXF emission.
- Wrap CLI filesystem errors as `INVALID_INPUT` without leaking Node stack traces or temporary output paths.
- Refuse What's New state and changelog paths that point into vault directories, contain NUL bytes or encoded traversal (`%2e%2e`), or are themselves symbolic links, while allowing ancestor OS symlinks such as macOS `/var` -> `/private/var`.

### Tax-law updates
- Map Form 1065 guaranteed payments to TXF ref 455 only from box 4c (or 4a+4b when 4c is absent), fail closed when 4a+4b !== 4c, keep Form 1120-S K-1 TXF refs separate from Form 1065, and add qualified dividends, §199A QBI, and Form 1041 K-1 box catalogs.
- Add strict EIN/SSN/TIN format validation with structured error codes, Form 990 Part IX/X completeness tie-out, and Form 1041 Schedule B DNI plus Line 20 statutory exemption checks.
- Add Form 1041, Form 990, Schedule E, and Schedule F line taxonomies across TXF v042 and UltraTax, CCH, Lacerte, ProConnect, Drake, and TaxAct, with documented IRS lines and official TXF v042 refs where the spec assigns them.
- Add structured Schedule K-1 import/export for Form 1065 and Form 1120-S with integer-cent preservation and fail-closed partner/shareholder cross-footing.
- Add round-trip diagnostics for unmapped accounts, balance-sheet / Schedule L / K-1 tie-out, adapter field truncation, and malformed-row rejection.

## [0.2.0] - 2026-12-24

### Features
- Zero-telemetry offline build-age hint: bakes release date `2026-12-24` into the build and emits one stderr line suggesting `sovereign-tax-export check-update` on interactive TTYs once a build is >90 days old (silent in CI, pipes, `--json`, `--format=json`, `--quiet`, or with `NO_UPDATE_NOTIFIER`; zero network calls, watchers, or state files).
- Explicit opt-in `update` command (with `--dry-run` and `--json`): detects global npm/pnpm/yarn/bun installs and upgrades via direct argument list (no shell), while leaving local `node_modules`, `npx` caches, and source checkouts untouched and printing the exact upgrade command.

### Bug fixes
- None in this release.

### Tax-law updates
- None in this release.

## [0.1.1] - 2026-12-24

### Features
- Patch release with no code or behavior changes beyond the version number. It lets the GitHub Actions release workflow publish to npm through OIDC Trusted Publishing, with provenance.

### Bug fixes
- The CLI test and smoke test now compare `--version` with the version in `package.json` instead of a hardcoded `0.1.0`, and the check-update tests that mock an up-to-date registry now return `PACKAGE_VERSION` instead of `0.1.0`, so the equal-version path stays covered after a version bump.

### Tax-law updates
- None in this release.

## [0.1.0] - 2026-12-24

### Features
- Initial release of `sovereign-tax-export` (zero-dependency TypeScript library + CLI).
- Full `TaxSummaryJson` v1.0 validation with RFC 8785 + SHA-256 integrity seal verification and optional 1-cent penny tolerance.
- Deterministic US tax-prep adapters: TXF v042 (`.txf`), UltraTax CS CSV and pure-TS OOXML `.xlsx`, CCH ProSystem fx / Axcess CSV, Lacerte CSV, Drake Tax CSV, and Form 8949 / Schedule D CSV.
- Hardened against prototype pollution, CSV/Excel formula injection, and TXF record-forgery injection.

### Bug fixes
- None in the initial public release.

### Tax-law updates
- Versioned IRS tax-line taxonomy for 2025 and 2026 across Form 1040 Schedule C, Form 1120-S, Form 1065, Form 8949 / Schedule D, and Form 1099-NEC / 1099-MISC.
