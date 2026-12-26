/**
 * Non-overlapping Schedule K-1 TXF v042 entry selection.
 * Guaranteed payments emit a single ref 455 amount; Form 1120-S and Form 1041
 * never reuse Form 1065 K-1 TXF refs.
 */
import { parseCents } from "../sanitize.js";
import type { ScheduleK1FormType } from "../types.js";
import { resolveK1Box } from "./boxes.js";
import { guaranteedPaymentTxfCents } from "./guaranteed.js";

/** One K-1 amount selected for TXF v042 emission. */
export interface K1TxfEntry {
  readonly boxCode: string;
  readonly txfRef: number;
  readonly amountCents: bigint;
  readonly description: string;
}

const GUARANTEED_PAYMENT_BOXES: ReadonlySet<string> = new Set(["4a", "4b", "4c"]);

function pushMappedBox(
  entries: K1TxfEntry[],
  formType: ScheduleK1FormType,
  boxCode: string,
  amountRaw: string,
): void {
  if (formType === "1065" && GUARANTEED_PAYMENT_BOXES.has(boxCode)) return;
  const mapping = resolveK1Box(formType, boxCode);
  if (mapping === undefined || mapping.txfRef === 0) return;
  entries.push({
    boxCode,
    txfRef: mapping.txfRef,
    amountCents: parseCents(amountRaw, "k1.boxes." + boxCode),
    description: mapping.description,
  });
}

/** Selects non-overlapping TXF entries for one K-1 box map. */
export function selectK1TxfEntries(
  formType: ScheduleK1FormType,
  boxes: Readonly<Record<string, string>>,
): readonly K1TxfEntry[] {
  const entries: K1TxfEntry[] = [];
  const guaranteed = guaranteedPaymentTxfCents(formType, boxes, "k1.boxes");
  if (guaranteed !== undefined) {
    entries.push({
      boxCode: "4c",
      txfRef: 455,
      amountCents: guaranteed,
      description: "Total guaranteed payments",
    });
  }
  for (const [boxCode, amountRaw] of Object.entries(boxes)) {
    pushMappedBox(entries, formType, boxCode.trim().toLowerCase(), amountRaw);
  }
  return entries;
}
