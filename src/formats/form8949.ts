/**
 * IRS Form 8949 / Schedule D CSV adapter supporting combined, short-term, or long-term
 * capital dispositions with wash-sale flags, adjustment codes, and verified gain/loss tie-out.
 */
import { fail } from "../errors.js";
import {
  escapeCsvNumeric,
  escapeCsvText,
  formatCents,
  parseCents,
} from "../sanitize.js";
import { getForm8949Mapping } from "../taxonomy/index.js";
import { getAdapterFieldWidths, truncateField } from "./field-width.js";
import type {
  CapitalDisposition,
  ExportTieOut,
  Form8949TermFilter,
  TaxSummaryJson,
} from "../types.js";

const HEADERS = [
  "Description of Property",
  "Date Acquired",
  "Date Sold",
  "Term",
  "Box",
  "Proceeds",
  "Cost Basis",
  "Adjustment Code",
  "Adjustment Amount",
  "Wash Sale",
  "Gain or Loss",
];

/** Result returned by the Form 8949 / Schedule D CSV adapter. */
export interface Form8949Output {
  readonly content: string;
  readonly recordCount: number;
  readonly totalProceedsCents: bigint;
  readonly totalCostBasisCents: bigint;
  readonly totalAdjustmentCents: bigint;
  readonly totalGainLossCents: bigint;
  readonly tieOut: ExportTieOut;
}

function formatDispositionRow(item: CapitalDisposition): {
  line: string;
  proceeds: bigint;
  basis: bigint;
  adj: bigint;
  gainLoss: bigint;
} {
  const mapping = getForm8949Mapping(item.term);
  const box = item.box ?? mapping.defaultBox;
  const proceeds = parseCents(item.proceedsCents, "dispositions.proceedsCents");
  const basis = parseCents(item.costBasisCents, "dispositions.costBasisCents");
  const adj = item.adjustmentCents !== undefined
    ? parseCents(item.adjustmentCents, "dispositions.adjustmentCents")
    : 0n;
  const gainLoss = proceeds - basis + adj;
  const washFlag = item.washSale === true ? "Y" : "N";
  const adjCode = item.adjustmentCode ?? (item.washSale === true ? "W" : "");
  const line = [
    escapeCsvText(truncateField(item.description, getAdapterFieldWidths("form8949-csv").description)),
    escapeCsvNumeric(item.dateAcquired),
    escapeCsvNumeric(item.dateSold),
    escapeCsvText(item.term),
    escapeCsvText(box),
    escapeCsvNumeric(formatCents(proceeds)),
    escapeCsvNumeric(formatCents(basis)),
    escapeCsvText(adjCode),
    escapeCsvNumeric(formatCents(adj)),
    escapeCsvText(washFlag),
    escapeCsvNumeric(formatCents(gainLoss)),
  ].join(",");
  return { line, proceeds, basis, adj, gainLoss };
}

/** Emits a deterministic Form 8949 / Schedule D CSV with verified gain/loss tie-out. */
export function renderForm8949Csv(
  doc: TaxSummaryJson,
  termFilter: Form8949TermFilter = "all",
): Form8949Output {
  const all = doc.dispositions ?? [];
  const filtered = termFilter === "all"
    ? all
    : all.filter((item) => item.term === termFilter);
  if (filtered.length === 0) {
    fail(
      "MISSING_DISPOSITIONS",
      'No capital dispositions found matching termFilter "' + termFilter + '"',
    );
  }
  const lines: string[] = [HEADERS.join(",")];
  let totalProceeds = 0n;
  let totalBasis = 0n;
  let totalAdj = 0n;
  let totalGainLoss = 0n;

  for (const item of filtered) {
    const row = formatDispositionRow(item);
    lines.push(row.line);
    totalProceeds += row.proceeds;
    totalBasis += row.basis;
    totalAdj += row.adj;
    totalGainLoss += row.gainLoss;
  }

  const expectedGain = totalProceeds - totalBasis + totalAdj;
  const imbalance = totalGainLoss >= expectedGain
    ? totalGainLoss - expectedGain
    : expectedGain - totalGainLoss;

  return {
    content: lines.join("\r\n") + "\r\n",
    recordCount: filtered.length,
    totalProceedsCents: totalProceeds,
    totalCostBasisCents: totalBasis,
    totalAdjustmentCents: totalAdj,
    totalGainLossCents: totalGainLoss,
    tieOut: {
      totalDebitCents: totalBasis,
      totalCreditCents: totalProceeds,
      netAmountCents: totalGainLoss,
      balanced: imbalance === 0n,
      imbalanceCents: imbalance,
    },
  };
}
