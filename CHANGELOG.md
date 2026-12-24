# Changelog

## 0.1.1 - 2026-12-24
- Patch release with no code or behavior changes beyond the version number. It lets the GitHub Actions release workflow publish to npm through OIDC Trusted Publishing, with provenance.
- The CLI test and smoke test now compare `--version` with the version in `package.json` instead of a hardcoded `0.1.0`, and the check-update tests that mock an up-to-date registry now return `PACKAGE_VERSION` instead of `0.1.0`, so the equal-version path stays covered after a version bump.

## 0.1.0 - 2026-12-24
- Initial release of `sovereign-tax-export` (zero-dependency TypeScript library + CLI).
- Full `TaxSummaryJson` v1.0 validation with RFC 8785 + SHA-256 integrity seal verification and optional 1-cent penny tolerance.
- Versioned IRS tax-line taxonomy for 2025 and 2026 across Form 1040 Schedule C, Form 1120-S, Form 1065, Form 8949 / Schedule D, and Form 1099-NEC / 1099-MISC.
- Deterministic US tax-prep adapters: TXF v042 (`.txf`), UltraTax CS CSV and pure-TS OOXML `.xlsx`, CCH ProSystem fx / Axcess CSV, Lacerte CSV, Drake Tax CSV, and Form 8949 / Schedule D CSV.
- Hardened against prototype pollution, CSV/Excel formula injection, and TXF record-forgery injection.
