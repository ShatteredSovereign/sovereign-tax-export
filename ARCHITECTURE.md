# Architecture

`sovereign-tax-export` is a zero-runtime-dependency TypeScript library and CLI with a flat, strict layered module layout (37 modules):

```
src/
  types.ts             # Public types, TaxSummaryJson v1.0 contract, constants
  errors.ts            # TaxExportError + neutral stderr cross-hints for out-of-scope formats
  canonical.ts         # RFC 8785 canonical JSON + SHA-256 integrity seal verification
  sanitize.ts          # Prototype-pollution guard, formula/CSV/TXF neutralization, bigint cents
  validate.ts          # Schema, seal, rollup/totals tie-out, and penny-tolerance validation
  taxonomy/
    types.ts           # Versioned IRS tax-line mapping interfaces
    sch-c.ts           # IRS Form 1040 Schedule C (2025, 2026)
    form-1120s.ts      # IRS Form 1120-S + Schedule L (2025, 2026)
    form-1065.ts       # IRS Form 1065 + Schedule L (2025, 2026)
    supplemental.ts    # Form 8949 / Schedule D and Form 1099-NEC / 1099-MISC (2025, 2026)
    index.ts           # Taxonomy lookup and unmapped fallback resolution
  formats/
    txf.ts             # Tax Exchange Format (TXF v042) emitter with CRLF line endings
    csv-suites.ts      # UltraTax CS, CCH ProSystem fx / Axcess, Lacerte, Drake Tax CSV emitters
    zip.ts             # Minimal deterministic ZIP builder (IEEE CRC-32 + RFC 1951 DEFLATE)
    xlsx.ts            # Pure-TS OOXML (.xlsx) UltraTax Trial Balance + Summary workbook emitter
    form8949.ts        # Form 8949 / Schedule D CSV emitter (combined, short-term, long-term)
    dispatch.ts        # Unified exportTaxSummary() dispatcher
  cli/
    args.ts            # Strict CLI argument parser with bookkeeping/PDF cross-hints
    flag-guard.ts      # Fail-closed unknown-flag allowlists and subcommand --help routing
    check-update.ts    # Manual-only npm registry version check (zero background calls)
    feedback.ts        # Interactive-only redacted GitHub issue URL helper (silent in CI/pipes)
    commands.ts        # export, validate, taxonomy, check-update, help handlers
    index.ts           # Pure runCli(argv, io) entry point
  bin.ts               # Thin Node executable wrapper (sovereign-tax-export / ste)
  index.ts             # Public barrel exports
```

## Design Invariants
- Zero circular imports, zero runtime dependencies, zero `process.env` reads in library code.
- Every monetary calculation uses exact `bigint` integer cents (never IEEE-754 floating point).
- Strict scope boundary: US tax-prep software adapters only. Bookkeeping software formats (`qbd-iif`, `qbo-csv`, `xero-csv`, `generic-csv`) and raw `.pdf` files are rejected with a neutral stderr hint pointing to `sovereign-accounting` or `sovereign-pdf-to-xlsx`.
