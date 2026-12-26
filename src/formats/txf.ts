/**
 * Tax Exchange Format (TXF v042) deterministic emitter with CRLF line endings,
 * rollup detail records, Form 8949 capital disposition records, Form 1099 rollups,
 * and fail-closed tracking of amounts that TXF v042 cannot represent.
 */
import { absBigInt, formatCents, parseCents, sanitizeTxfText } from "../sanitize.js";
import { getAdapterFieldWidths, truncateField } from "./field-width.js";
import {
  getForm8949Mapping,
  resolveForm1099Mapping,
  resolveTaxLine,
} from "../taxonomy/index.js";
import type {
  CapitalDisposition,
  EntityType,
  ExportTieOut,
  Form1099Summary,
  TaxCategoryRollup,
  TaxSummaryJson,
  TaxYear,
} from "../types.js";

const CRLF = "\r\n";

/** One source line that TXF v042 cannot represent. */
export interface TxfUnmappedLine {
  readonly source: "rollup" | "form1099";
  readonly category: string;
  readonly amountCents: string;
  readonly reason: "unmapped" | "txf-ref-zero" | "unmapped-1099";
}

/** One intentional memo line omitted from TXF v042 without failing the tie-out. */
export interface TxfMemoLine {
  readonly source: "rollup";
  readonly category: string;
  readonly amountCents: string;
  readonly reason: "memo-only";
}

function isoToTxfDate(isoDate: string): string {
  const parts = isoDate.split("-");
  return (parts[1] ?? "01") + "/" + (parts[2] ?? "01") + "/" + (parts[0] ?? "2025");
}

function pushHeader(lines: string[], exportDate: string): void {
  lines.push("V042", "ASovereignTaxExport", "D" + isoToTxfDate(exportDate), "^");
}

function pushRollupRecord(
  lines: string[],
  txfRef: number,
  amountCents: bigint,
  description: string,
): void {
  lines.push("TD", "N" + String(txfRef), "C1", "L1", "$" + formatCents(amountCents));
  const widths = getAdapterFieldWidths("txf");
  const safeDesc = truncateField(sanitizeTxfText(description), widths.description);
  if (safeDesc.length > 0) lines.push("X" + safeDesc);
  lines.push("^");
}

interface RollupEmitState {
  count: number;
  unmapped: string[];
  skipped: TxfUnmappedLine[];
  memo: TxfMemoLine[];
  debit: bigint;
  credit: bigint;
  sourceNet: bigint;
  emittedNet: bigint;
}

function recordSkip(
  state: RollupEmitState,
  category: string,
  amount: bigint,
  reason: TxfUnmappedLine["reason"],
): void {
  if (reason === "unmapped") state.unmapped.push(category);
  state.skipped.push({
    source: "rollup",
    category,
    amountCents: amount.toString(),
    reason,
  });
}

function emitOrSkipRollup(
  lines: string[],
  rollup: TaxCategoryRollup,
  ctx: { readonly taxYear: TaxYear; readonly entityType: EntityType },
  state: RollupEmitState,
): void {
  const rNet = parseCents(rollup.netBalanceCents, "rollup.netBalanceCents");
  const mapping = resolveTaxLine(rollup.category, rollup.accountClass, ctx.taxYear, ctx.entityType);
  if (!mapping.mapped) {
    recordSkip(state, rollup.category, rNet, "unmapped");
    return;
  }
  if (mapping.txfRef === 0) {
    if (mapping.memoOnly) {
      state.memo.push({
        source: "rollup",
        category: rollup.category,
        amountCents: rNet.toString(),
        reason: "memo-only",
      });
      return;
    }
    recordSkip(state, rollup.category, rNet, "txf-ref-zero");
    return;
  }
  pushRollupRecord(lines, mapping.txfRef, rNet, mapping.irsForm + " " + mapping.irsLine + " - " + rollup.category);
  state.count += 1;
  state.emittedNet += rNet;
}

function pushRollups(
  lines: string[],
  rollups: readonly TaxCategoryRollup[],
  taxYear: TaxYear,
  entityType: EntityType,
): RollupEmitState {
  const state: RollupEmitState = {
    count: 0,
    unmapped: [],
    skipped: [],
    memo: [],
    debit: 0n,
    credit: 0n,
    sourceNet: 0n,
    emittedNet: 0n,
  };
  for (const rollup of rollups) {
    state.debit += parseCents(rollup.debitCents, "rollup.debitCents");
    state.credit += parseCents(rollup.creditCents, "rollup.creditCents");
    state.sourceNet += parseCents(rollup.netBalanceCents, "rollup.netBalanceCents");
    emitOrSkipRollup(lines, rollup, { taxYear, entityType }, state);
  }
  return state;
}

function pushDispositionRecords(lines: string[], dispositions: readonly CapitalDisposition[]): number {
  let count = 0;
  for (const d of dispositions) {
    const mapping = getForm8949Mapping(d.term);
    const proceeds = parseCents(d.proceedsCents, "dispositions.proceedsCents");
    const basis = parseCents(d.costBasisCents, "dispositions.costBasisCents");
    lines.push(
      "TD",
      "N" + String(mapping.txfRef),
      "C1",
      "L1",
      "P" + truncateField(sanitizeTxfText(d.description), getAdapterFieldWidths("txf").description),
      "D" + isoToTxfDate(d.dateAcquired),
      "D" + isoToTxfDate(d.dateSold),
      "$" + formatCents(basis),
      "$" + formatCents(proceeds),
      "^",
    );
    count += 1;
  }
  return count;
}

function push1099Records(
  lines: string[],
  items: readonly Form1099Summary[],
  taxYear: TaxYear,
  skipped: TxfUnmappedLine[],
): number {
  let count = 0;
  for (const item of items) {
    const mapping = resolveForm1099Mapping(taxYear, item.formType, item.boxCode);
    const amount = parseCents(item.amountCents, "form1099s.amountCents");
    if (mapping === undefined) {
      skipped.push({
        source: "form1099",
        category: item.formType + " Box " + item.boxCode,
        amountCents: amount.toString(),
        reason: "unmapped-1099",
      });
      continue;
    }
    pushRollupRecord(lines, mapping.txfRef, amount, item.formType + " Box " + item.boxCode + " " + item.recipientName);
    count += 1;
  }
  return count;
}

function skippedNonZeroCount(lines: readonly { readonly amountCents: string }[]): number {
  let count = 0;
  for (const line of lines) {
    if (line.amountCents !== "0") count += 1;
  }
  return count;
}

/** Result returned by the TXF v042 adapter. */
export interface TxfAdapterOutput {
  readonly content: string;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
  readonly unmappedLines: readonly TxfUnmappedLine[];
  readonly skippedUnmappedCount: number;
  readonly memoLines: readonly TxfMemoLine[];
  readonly skippedMemoCount: number;
  readonly sourceTotalDebitCents: bigint;
  readonly sourceTotalCreditCents: bigint;
  readonly sourceNetAmountCents: bigint;
  readonly emittedNetAmountCents: bigint;
  readonly tieOut: ExportTieOut;
}

/** Emits a deterministic TXF v042 file with CRLF line endings and tie-out totals. */
export function renderTxf(
  doc: TaxSummaryJson,
  taxYear: TaxYear,
  entityType: EntityType,
  exportDate?: string,
): TxfAdapterOutput {
  const lines: string[] = [];
  pushHeader(lines, exportDate ?? doc.period.endDate);
  const rolled = pushRollups(lines, doc.rollups, taxYear, entityType);
  const dispCount = pushDispositionRecords(lines, doc.dispositions ?? []);
  const f1099Count = push1099Records(lines, doc.form1099s ?? [], taxYear, rolled.skipped);
  const imbalance = absBigInt(rolled.debit - rolled.credit);
  const skippedUnmappedCount = skippedNonZeroCount(rolled.skipped);
  const skippedMemoCount = skippedNonZeroCount(rolled.memo);
  const sourceBalanced = imbalance === 0n;
  return {
    content: lines.join(CRLF) + CRLF,
    recordCount: rolled.count + dispCount + f1099Count,
    unmappedCategories: rolled.unmapped,
    unmappedLines: rolled.skipped,
    skippedUnmappedCount,
    memoLines: rolled.memo,
    skippedMemoCount,
    sourceTotalDebitCents: rolled.debit,
    sourceTotalCreditCents: rolled.credit,
    sourceNetAmountCents: rolled.sourceNet,
    emittedNetAmountCents: rolled.emittedNet,
    tieOut: {
      totalDebitCents: rolled.debit,
      totalCreditCents: rolled.credit,
      netAmountCents: rolled.emittedNet,
      balanced: sourceBalanced && skippedUnmappedCount === 0,
      imbalanceCents: imbalance,
    },
  };
}
