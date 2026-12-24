# Changelog

## 0.1.0 - 2026-12-24
- Initial release of `sovereign-tax-export` (zero-dependency TypeScript library + CLI).
- Full `TaxSummaryJson` v1.0 validation with RFC 8785 + SHA-256 integrity seal verification and optional 1-cent penny tolerance.
- Versioned IRS tax-line taxonomy for 2025 and 2026 across Form 1040 Schedule C, Form 1120-S, Form 1065, Form 8949 / Schedule D, and Form 1099-NEC / 1099-MISC.
- Deterministic US tax-prep adapters: TXF v042 (`.txf`), UltraTax CS CSV and pure-TS OOXML `.xlsx`, CCH ProSystem fx / Axcess CSV, Lacerte CSV, Drake Tax CSV, and Form 8949 / Schedule D CSV.
- Hardened against prototype pollution, CSV/Excel formula injection, and TXF record-forgery injection.
