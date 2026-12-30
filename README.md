# sovereign-tax-export

Zero-dependency TypeScript library and CLI that converts standardized `TaxSummaryJson` (v1.0) into deterministic, ready-to-import files for major US tax-prep software suites. Built for Grok Build workflows, local CPA pipelines, and Node.js.

![sovereign-tax-export demo](docs/demo.gif)

## Supported US Tax-Prep Adapters

| Format Flag | Software / Standard | Output | Notes |
|---|---|---|---|
| `txf` | Tax Exchange Format (TXF v042) | `.txf` (CRLF) | Compliant `V042` header, `TD`/`N<ref>`/`C1`/`L1`/`$<amt>`/`^` records, Form 8949 & 1099 rollups |
| `ultratax-csv` | UltraTax CS | `.csv` | Account Number, Description, Tax Code, IRS Form Line, Debit, Credit, Net Balance |
| `ultratax-xlsx` | UltraTax CS | `.xlsx` | Pure-TS OOXML workbook (Sheet 1: `UltraTax TB`, Sheet 2: `Summary & Tie-Out`) |
| `cch-csv` | CCH ProSystem fx / Axcess | `.csv` | Account, Description, Tax Grouping Code, Tax Line, Balance |
| `lacerte-csv` | Intuit Lacerte | `.csv` | Account Code, Description, Lacerte Tax Line, IRS Line, Net Amount |
| `proconnect-csv` | Intuit ProConnect Tax | `.csv` | Account Number, Account Description, ProConnect Tax Code, IRS Form Line, Debit, Credit, Net Balance |
| `drake-csv` | Drake Tax (1040, 1120-S, 1065, 1120) | `.csv` | Account, Description, Form/Line Code, Amount |
| `taxact-csv` | TaxAct Professional / Consumer | `.csv` | Account Number, Description, TaxAct Tax Code, IRS Form Line, Balance |
| `form8949-csv` | IRS Form 8949 / Schedule D | `.csv` | Combined, `short-term`, or `long-term` lots with wash-sale flag, adjustment code, and gain/loss tie-out |

## Versioned IRS Tax-Line Taxonomy (2025 & 2026)

- **Form 1040 Schedule C** (Sole Proprietorship / Disregarded LLC)
- **Form 1040 Schedule E** (Rental / Royalty / Pass-Through) with official TXF v042 refs
- **Form 1040 Schedule F** (Farm) with official TXF v042 refs
- **Form 1120-S** (S-Corporation, Page 1 + Schedule L)
- **Form 1065** (Partnership, Page 1 + Guaranteed Payments + Schedule L)
- **Form 1120** (C-Corporation, Page 1 + Schedule L)
- **Form 1041** (Fiduciary; TXF v042 has no 1041 refs, so `txfRef` is 0)
- **Form 990** (Exempt Organization; TXF v042 has no 990 refs, so `txfRef` is 0)
- **Form 8949 / Schedule D** (Short-term Part I & Long-term Part II dispositions)
- **Form 1099-NEC / 1099-MISC** summary rollups (versioned thresholds: $600 for 2025, $2,000 for 2026)
- **Schedule K-1** structured import/export for Form 1065, Form 1120-S, and Form 1041 with integer-cent cross-footing

Full IRS line and TXF v042 documentation: [docs/TAXONOMY.md](docs/TAXONOMY.md).

> **Source-Available for public code audit, math verification, and non-commercial evaluation.** This repository is part of Sovereign Suite, which is commercial software, not a free MIT npm package. For production or commercial use, get the official Sovereign Suite desktop installer and a license at https://infinitesystems.org.

## Installation

```bash
git clone https://github.com/ShatteredSovereign/sovereign-tax-export.git
cd sovereign-tax-export
npm ci
npm run build
npm link   # puts the sovereign-tax-export command on your PATH for local evaluation
```

## CPA workspace

```bash
sovereign-tax-export ui --port 8765 --no-open
```

The workspace stays on `127.0.0.1`. Import a trial balance or transaction spreadsheet (CSV or Excel), or type amounts in dollars. Map each account to a tax category, review problems, then download only the formats that can produce a file for that return. Form 8949 appears only when capital-asset sales are present. TXF is omitted for Form 1041 and Form 990 because TXF v042 has no reference numbers for those returns.

## CLI Usage

```bash
# Validate a sealed TaxSummaryJson v1.0 document from sovereign-accounting
sovereign-tax-export validate summary.json --verify-seal --json

# Export to TXF v042
sovereign-tax-export export summary.json --format txf --tax-year 2026 --entity-type 1040-sch-c --verify-seal -o return.txf

# Export to UltraTax CS pure-TS .xlsx
sovereign-tax-export export summary.json --format ultratax-xlsx --tax-year 2026 --entity-type 1120s -o ultratax.xlsx

# Export Form 8949 long-term dispositions
sovereign-tax-export export summary.json --format form8949-csv --term long-term -o form8949-lt.csv

# Inspect versioned IRS taxonomy mappings
sovereign-tax-export taxonomy --tax-year 2026 --entity-type 1065
sovereign-tax-export taxonomy --tax-year 2026 --entity-type 1040-sch-e

# Structured Schedule K-1 import/export (Form 1065 or 1120-S) with cross-footing
sovereign-tax-export k1-import k1.json --format json --json
sovereign-tax-export k1-export k1.json --input-format json --format csv -o k1.csv

# Round-trip diagnostics: unmapped accounts, Schedule L / K-1 tie-out, truncation
sovereign-tax-export diagnose summary.json --format drake-csv --k1 k1.json --json

# Offline changelog delta and dismissible What's New (zero background network calls)
sovereign-tax-export check-update --from 0.1.0 --to 0.2.0
sovereign-tax-export whats-new
sovereign-tax-export whats-new --dismiss
# Opt-in global upgrade (npm is queried only when you run update)
sovereign-tax-export update --dry-run
```

Alias: `ste` is installed alongside `sovereign-tax-export`.

## Standalone & Unified Suite Bolt-In (`sovereign.module.v1`)

`sovereign-tax-export` works **100% standalone** with zero runtime dependency on `sovereign-accounting` and also bolts into `sovereign-accounting`'s Unified Suite Shell via `sovereign.module.v1`:

- **Module Manifest**: `contract: "sovereign.module.v1"`, `moduleContractTag: "sovereign.tax-export.v1"`, `id: "tax-export"`, non-destructive storage under `tax-export/`.
- **Pre-Export Verification & Attestation Gate**: enforces zero-error trial-balance tie-out, balance sheet `Assets == Liabilities + Equity` (post-closing and pre-closing), K-1 / W-2 / 1099 reconciliation summary, and RFC 8785 + SHA-256 tamper-evident export manifests.
- **Local Preview CLI**: `sovereign-tax-export preview summary.json --format drake-csv --rows 10`.

## Programmatic API

```ts
import { exportTaxSummary, validateTaxSummary } from "sovereign-tax-export";

const validation = validateTaxSummary(taxSummaryJson, { verifySeal: true });
const txf = exportTaxSummary(taxSummaryJson, {
  format: "txf",
  taxYear: 2026,
  entityType: "1120s",
  verifySeal: true,
});
```

Pass `{ allowUnsealed: true }` when consuming standalone unsealed `TaxSummaryJson` documents that omit the `integrity` block.

## Benchmark Highlights

Measured on Node.js v24.24.0 (1,000 accounts + 500 Form 8949 dispositions). Full reproducible report in [docs/BENCHMARK.md](docs/BENCHMARK.md).

- Validate + RFC 8785 SHA-256 seal (20 accounts): **0.173 ms**
- Validate + RFC 8785 SHA-256 seal (1,000 accounts + 500 lots): **4.619 ms**
- TXF v042 export (1,000 accounts + 500 lots): **5.350 ms**
- UltraTax / CCH / Lacerte / Drake CSV (1,000 accounts): **6.087 - 6.882 ms**
- UltraTax pure-TS `.xlsx` (1,000 accounts, 2 sheets): **13.760 ms**
- Form 8949 CSV (500 lots): **5.810 ms**

## Scope & Limits

- **US tax-prep software adapters only**: for client bookkeeping exports (QuickBooks Desktop IIF, QuickBooks Online CSV, Xero CSV, Generic GL CSV), use [ShatteredSovereign/sovereign-accounting](https://github.com/ShatteredSovereign/sovereign-accounting). For extracting tables from raw PDFs, use [ShatteredSovereign/sovereign-pdf-to-xlsx](https://github.com/ShatteredSovereign/sovereign-pdf-to-xlsx).
- Tax-line mappings provide deterministic starting import files for CPA review; they do not constitute tax advice or e-file transmission.

## Product pages

The desktop app, a live CPA workflow sandbox, and pricing are on infinitesystems.org:

- [Desktop product](https://infinitesystems.org/products/tax-export)
- [Live interactive CPA workflow sandbox](https://infinitesystems.org/demo/cpa-workflow) (no signup required)
- [Pricing](https://infinitesystems.org/pricing) (Scale x Module)

## Star & Feedback

- Star on GitHub: https://github.com/ShatteredSovereign/sovereign-tax-export
- Report a bug or request an adapter: `sovereign-tax-export feedback --bug` or [open an issue](https://github.com/ShatteredSovereign/sovereign-tax-export/issues/new/choose)

## License

**Source-Available (Infinite Systems Commercial License)** — public and auditable for inspection and math verification; production/commercial use requires a Sovereign Suite license from https://infinitesystems.org.

Copyright (c) 2026 Infinite Systems, LLC. See [LICENSE](LICENSE).