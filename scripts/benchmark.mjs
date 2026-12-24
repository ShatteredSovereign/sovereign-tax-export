import { performance } from "node:perf_hooks";
import { exportTaxSummary, sealTaxSummary, validateTaxSummary } from "../dist/index.js";

function buildDataset(accountPairs, dispositionCount) {
  const revAccounts = [];
  const expAccounts = [];
  const perAcct = 25000n;
  for (let i = 0; i < accountPairs; i += 1) {
    revAccounts.push({
      accountNumber: String(40000 + i),
      accountName: "Operating Revenue Stream " + String(i + 1),
      accountClass: "R",
      normalSide: "C",
      debitCents: "0",
      creditCents: perAcct.toString(),
      netBalanceCents: perAcct.toString(),
      netBalance: "250.00",
    });
    expAccounts.push({
      accountNumber: String(60000 + i),
      accountName: "Operating Expense Bucket " + String(i + 1),
      accountClass: "X",
      normalSide: "D",
      debitCents: perAcct.toString(),
      creditCents: "0",
      netBalanceCents: perAcct.toString(),
      netBalance: "250.00",
    });
  }
  const total = (perAcct * BigInt(accountPairs)).toString();
  const dispositions = Array.from({ length: dispositionCount }, (_, i) => ({
    description: "Equity Lot #" + String(i + 1),
    dateAcquired: i % 2 === 0 ? "2023-04-01" : "2026-01-15",
    dateSold: "2026-10-15",
    term: i % 2 === 0 ? "long-term" : "short-term",
    proceedsCents: "320000",
    costBasisCents: "250000",
  }));
  return sealTaxSummary({
    schemaVersion: "1.0",
    entity: { name: "Benchmark Holdings LLC", entityType: "1065" },
    taxYear: 2026,
    period: { startDate: "2026-01-01", endDate: "2026-12-31" },
    currency: "USD",
    balanced: true,
    totals: {
      totalDebitCents: total,
      totalCreditCents: total,
      totalAssetsCents: "0",
      totalLiabilitiesCents: "0",
      totalEquityCents: "0",
      totalRevenueCents: total,
      totalExpenseCents: total,
      netIncomeCents: "0",
      netIncome: "0.00",
    },
    rollups: [
      {
        category: "income_statement.revenue",
        accountClass: "R",
        debitCents: "0",
        creditCents: total,
        netBalanceCents: total,
        netBalance: (Number(total) / 100).toFixed(2),
        accounts: revAccounts,
      },
      {
        category: "income_statement.expenses",
        accountClass: "X",
        debitCents: total,
        creditCents: "0",
        netBalanceCents: total,
        netBalance: (Number(total) / 100).toFixed(2),
        accounts: expAccounts,
      },
    ],
    ajeSummary: { count: 0, totalDebitCents: "0", totalCreditCents: "0", entries: [] },
    dispositions,
  });
}

function measure(label, iterations, fn) {
  fn(); // warmup
  const t0 = performance.now();
  let lastSize = 0;
  for (let i = 0; i < iterations; i += 1) {
    const out = fn();
    if (out && out.content !== undefined) {
      lastSize = typeof out.content === "string" ? Buffer.byteLength(out.content) : out.content.byteLength;
    }
  }
  const totalMs = performance.now() - t0;
  return {
    label,
    iterations,
    avgMs: Number((totalMs / iterations).toFixed(3)),
    outputBytes: lastSize,
  };
}

const smallDoc = buildDataset(10, 20);      // 20 accounts, 20 dispositions
const largeDoc = buildDataset(500, 500);    // 1,000 accounts, 500 dispositions

const results = [
  measure("validate + RFC 8785 seal (20 accts)", 50, () => validateTaxSummary(smallDoc, { verifySeal: true })),
  measure("validate + RFC 8785 seal (1,000 accts + 500 lots)", 20, () => validateTaxSummary(largeDoc, { verifySeal: true })),
  measure("txf v042 (1,000 accts + 500 lots)", 20, () => exportTaxSummary(largeDoc, { format: "txf" })),
  measure("ultratax-csv (1,000 accts)", 20, () => exportTaxSummary(largeDoc, { format: "ultratax-csv" })),
  measure("ultratax-xlsx pure-TS OOXML (1,000 accts)", 10, () => exportTaxSummary(largeDoc, { format: "ultratax-xlsx" })),
  measure("cch-csv (1,000 accts)", 20, () => exportTaxSummary(largeDoc, { format: "cch-csv" })),
  measure("lacerte-csv (1,000 accts)", 20, () => exportTaxSummary(largeDoc, { format: "lacerte-csv" })),
  measure("drake-csv (1,000 accts)", 20, () => exportTaxSummary(largeDoc, { format: "drake-csv" })),
  measure("form8949-csv (500 lots)", 20, () => exportTaxSummary(largeDoc, { format: "form8949-csv" })),
];

const peakRssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));
console.log(JSON.stringify({ node: process.version, platform: process.platform, peakRssMb, results }, null, 2));
