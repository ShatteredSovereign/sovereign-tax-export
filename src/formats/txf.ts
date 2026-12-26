/**
 * Tax Exchange Format (TXF v042) deterministic emitter with CRLF line endings,
 * rollup detail records, Form 8949 capital disposition records, Form 1099 rollups,
 * and total tie-out verification.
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

function pushRollups(
  lines: string[],
  rollups: readonly TaxCategoryRollup[],
  taxYear: TaxYear,
  entityType: EntityType,
): { count: number; unmapped: string[]; debit: bigint; credit: bigint; net: bigint } {
  const unmapped: string[] = [];
  let count = 0;
  let debit = 0n;
  let credit = 0n;
  let net = 0n;

  for (const rollup of rollups) {
    debit += parseCents(rollup.debitCents, "rollup.debitCents");
    credit += parseCents(rollup.creditCents, "rollup.creditCents");
    const rNet = parseCents(rollup.netBalanceCents, "rollup.netBalanceCents");
    const mapping = resolveTaxLine(rollup.category, rollup.accountClass, taxYear, entityType);
    if (!mapping.mapped) {
      unmapped.push(rollup.category);
      continue;
    }
    if (mapping.txfRef === 0) continue;
    pushRollupRecord(lines, mapping.txfRef, rNet, mapping.irsForm + " " + mapping.irsLine + " - " + rollup.category);
    count += 1;
    net += rNet;
  }
  return { count, unmapped, debit, credit, net };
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

function push1099Records(lines: string[], items: readonly Form1099Summary[], taxYear: TaxYear): number {
  let count = 0;
  for (const item of items) {
    const mapping = resolveForm1099Mapping(taxYear, item.formType, item.boxCode);
    if (mapping === undefined) continue;
    const amount = parseCents(item.amountCents, "form1099s.amountCents");
    pushRollupRecord(lines, mapping.txfRef, amount, item.formType + " Box " + item.boxCode + " " + item.recipientName);
    count += 1;
  }
  return count;
}

/** Result returned by the TXF v042 adapter. */
export interface TxfAdapterOutput {
  readonly content: string;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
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
  const f1099Count = push1099Records(lines, doc.form1099s ?? [], taxYear);
  const imbalance = absBigInt(rolled.debit - rolled.credit);
  return {
    content: lines.join(CRLF) + CRLF,
    recordCount: rolled.count + dispCount + f1099Count,
    unmappedCategories: rolled.unmapped,
    tieOut: {
      totalDebitCents: rolled.debit,
      totalCreditCents: rolled.credit,
      netAmountCents: rolled.net,
      balanced: imbalance === 0n,
      imbalanceCents: imbalance,
    },
  };
}
