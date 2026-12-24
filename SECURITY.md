# Security Policy

## Reporting a Vulnerability
Please report security vulnerabilities privately using GitHub Private Vulnerability Reporting:

https://github.com/ShatteredSovereign/sovereign-tax-export/security/advisories/new

Do not open public issues for security vulnerabilities or include real EINs, SSNs, or taxpayer data in public reports.

## Security Controls
- **Zero runtime dependencies**: no third-party supply-chain surface at runtime.
- **RFC 8785 + SHA-256 seal verification**: constant-time `timingSafeEqual` verification of `TaxSummaryJson` v1.0 integrity seals.
- **Prototype-pollution rejection**: `__proto__`, `constructor`, and `prototype` keys are rejected during JSON parsing and recursive object validation.
- **Injection neutralization**: CSV/Excel formula prefixes (`=`, `+`, `-`, `@`, TAB, CR) are neutralized on text cells; TXF record-terminator carets (`^`) and newlines are stripped from text fields.
- **Zero background network calls**: `check-update` runs only when explicitly invoked by the user.
