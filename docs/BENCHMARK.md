# Benchmark & Stress-Test Report

Reproducible single-command benchmark suite:

```bash
npm run build && npm run benchmark
```

## Environment
- Runtime: Node.js v24.24.0 (Linux)
- Dependencies: 0 runtime dependencies (pure TypeScript + Node built-ins)
- Peak RSS Memory: 101.0 MB

## Results

| Workload | Iterations | Avg Latency | Output Size |
|---|---:|---:|---:|
| `validate + RFC 8785 seal` (20 accounts) | 50 | 0.173 ms | - |
| `validate + RFC 8785 seal` (1,000 accounts + 500 Form 8949 lots) | 20 | 4.619 ms | - |
| `txf` v042 (1,000 accounts + 500 Form 8949 lots) | 20 | 5.350 ms | 42,586 B |
| `ultratax-csv` (1,000 accounts) | 20 | 6.518 ms | 75,860 B |
| `ultratax-xlsx` pure-TS OOXML (1,000 accounts, 2 sheets) | 10 | 13.760 ms | 30,439 B |
| `cch-csv` (1,000 accounts) | 20 | 6.087 ms | 64,340 B |
| `lacerte-csv` (1,000 accounts) | 20 | 6.101 ms | 61,847 B |
| `drake-csv` (1,000 accounts) | 20 | 6.882 ms | 50,827 B |
| `form8949-csv` (500 capital dispositions) | 20 | 5.810 ms | 41,277 B |

## Hardening Verified
- Prototype-pollution keys (`__proto__`, `constructor`, `prototype`) rejected during `JSON.parse` reviver traversal and recursive tree walk.
- Formula injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) neutralized on text cells without corrupting negative numeric amounts.
- TXF v042 record-forgery control characters (`\r`, `\n`, `^`, NUL) stripped from descriptions and property labels.
- Exact `bigint` integer-cent arithmetic with 0-cent default tolerance and optional 1-cent penny tolerance.
