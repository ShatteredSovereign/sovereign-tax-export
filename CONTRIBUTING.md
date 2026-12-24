# Contributing

Contributions are welcome. Every pull request passes the same automated deterministic gate (`sovereign-repo-standard` strict audit, `sovereign-repo-guardrails`, CI matrix across Linux/macOS/Windows on Node 22 & 24, and CodeQL).

## Local Verification
```bash
npm ci
npm run verify
npm run smoke
```

## Guidelines
- Keep zero runtime dependencies.
- Keep functions flat and cohesive (cyclomatic complexity <= 8, nesting depth <= 3, function length <= 50 lines).
- Use exact `bigint` cents for all monetary math.
- Add unit and red-team tests for every new adapter, taxonomy line, or bug fix.
