# Architecture

`sovereign-tax-export` is a zero-runtime-dependency TypeScript library and CLI with a flat, strict layered module layout:

```
src/
  types.ts             # Public types, TaxSummaryJson v1.0 contract, constants
  errors.ts            # TaxExportError + neutral stderr cross-hints for out-of-scope formats
  canonical.ts         # RFC 8785 canonical JSON + SHA-256 integrity seal verification
  sanitize.ts          # Prototype-pollution guard, formula/CSV/TXF neutralization, bigint cents
  validate.ts          # Schema, seal, rollup/totals tie-out, and penny-tolerance validation
  validate-tin.ts      # Strict EIN / SSN / TIN format validation
  validate-completeness.ts # Form 990 Part IX/X and Form 1041 DNI / exemption checks
  validate-extended.ts # Identifier and completeness hooks for TaxSummaryJson
  taxonomy/
    types.ts           # Versioned IRS tax-line mapping interfaces
    sch-c.ts           # IRS Form 1040 Schedule C (2025, 2026)
    sch-e.ts           # IRS Form 1040 Schedule E + official TXF v042 refs
    sch-f.ts           # IRS Form 1040 Schedule F + official TXF v042 refs
    form-1120s.ts      # IRS Form 1120-S + Schedule L (2025, 2026)
    form-1065.ts       # IRS Form 1065 + Schedule L (2025, 2026)
    form-1120.ts       # IRS Form 1120 + Schedule L (2025, 2026)
    form-1041.ts       # IRS Form 1041 fiduciary (TXF v042 refs are 0)
    form-990.ts        # IRS Form 990 exempt organization (TXF v042 refs are 0)
    supplemental.ts    # Form 8949 / Schedule D and Form 1099-NEC / 1099-MISC (2025, 2026)
    tables.ts          # Entity-to-taxonomy loader registry
    index.ts           # Taxonomy lookup and unmapped fallback resolution
  intake/              # CSV/XLSX trial-balance and transaction intake, mapping, review, assembly
  ui/                  # Loopback CPA workspace (import, map, review, download)
  k1/                  # Structured Form 1065 / 1120-S / 1041 K-1 import, export, and cross-foot
    parse.ts           # K-1 import dispatcher and package summary
    parse-json.ts      # Fail-closed K-1 JSON field parsing
    parse-csv.ts       # Fail-closed K-1 CSV package assembly
  diagnostics.ts       # Unmapped accounts, Schedule L / K-1 tie-out, truncation warnings
  formats/
    txf.ts             # Tax Exchange Format (TXF v042) emitter with CRLF line endings
    csv-suites.ts      # UltraTax CS, CCH ProSystem fx / Axcess, Lacerte, ProConnect, Drake, TaxAct CSV
    field-width.ts     # Documented adapter field widths and truncation helpers
    zip.ts             # Minimal deterministic ZIP builder (IEEE CRC-32 + RFC 1951 DEFLATE)
    xlsx.ts            # Pure-TS OOXML (.xlsx) UltraTax Trial Balance + Summary workbook emitter
    form8949.ts        # Form 8949 / Schedule D CSV emitter (combined, short-term, long-term)
    dispatch.ts        # Unified exportTaxSummary() dispatcher
  changelog/
    parse.ts           # Keep a Changelog parser (Features / Bug fixes / Tax-law updates)
    delta.ts           # Multi-version delta aggregator (from exclusive, to inclusive)
    format.ts          # What's New text/JSON formatter
    semver.ts          # Semver normalize/compare helpers
  cli/
    args.ts            # Strict CLI argument parser with bookkeeping/PDF cross-hints
    flag-guard.ts      # Fail-closed unknown-flag allowlists and subcommand --help routing
    check-update.ts    # Manual-only npm registry version check used by `update` (zero background calls)
    notes-args.ts      # Offline check-update / whats-new parsers
    notes-commands.ts  # Offline changelog delta and dismissible What's New handlers
    changelog-load.ts  # Local/packaged CHANGELOG.md loader
    whats-new-state.ts # Dismissible first-launch What's New state
    safe-path.ts       # Vault, NUL, encoded-traversal, and symlink path guard
    feedback.ts        # Interactive-only redacted GitHub issue URL helper (silent in CI/pipes)
    commands.ts        # export, validate, taxonomy, check-update, help handlers
    expansion-args.ts  # diagnose / k1-import / k1-export parsers with unknown-flag rejection
    expansion-commands.ts # diagnose / k1-import / k1-export / ui handlers
    help.ts            # CLI --help text, injectable I/O contract, K-1 and diagnostics usage
    index.ts           # Pure runCli(argv, io) entry point
  bin.ts               # Thin Node executable wrapper (sovereign-tax-export / ste)
  index.ts             # Public barrel exports
```

## Design Invariants
- Zero circular imports, zero runtime dependencies, zero `process.env` reads in library code.
- Every monetary calculation uses exact `bigint` integer cents (never IEEE-754 floating point).
- Strict scope boundary: US tax-prep software adapters only. Bookkeeping software formats (`qbd-iif`, `qbo-csv`, `xero-csv`, `generic-csv`) and raw `.pdf` files are rejected with a neutral stderr hint pointing to `sovereign-accounting` or `sovereign-pdf-to-xlsx`.
