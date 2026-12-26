/**
 * Form 1065 guaranteed-payment cross-foot and non-overlapping TXF selection.
 * Box 4c is the total of 4a + 4b; TXF ref 455 is emitted once from 4c (or from
 * 4a+4b when 4c is absent) so guaranteed payments are never double-counted.
 */
import { fail } from "../errors.js";
import { parseCents } from "../sanitize.js";
import type { ScheduleK1FormType } from "../types.js";

function optionalBoxCents(boxes: Readonly<Record<string, string>>, boxCode: string, path: string): bigint | undefined {
  const raw = boxes[boxCode];
  if (raw === undefined) return undefined;
  return parseCents(raw, path + "." + boxCode);
}

/** Fails closed when boxes 4a, 4b, and 4c are all present and 4a + 4b !== 4c. */
export function assertGuaranteedPaymentCrossFoot(
  formType: ScheduleK1FormType,
  boxes: Readonly<Record<string, string>>,
  path: string,
): void {
  if (formType !== "1065") return;
  const services = optionalBoxCents(boxes, "4a", path);
  const capital = optionalBoxCents(boxes, "4b", path);
  const total = optionalBoxCents(boxes, "4c", path);
  if (services === undefined || capital === undefined || total === undefined) return;
  if (services + capital !== total) {
    fail(
      "K1_CROSSFOOT_MISMATCH",
      path + " guaranteed payments 4a + 4b (" + (services + capital).toString() +
        ") !== 4c (" + total.toString() + ")",
    );
  }
}

/** Returns the single TXF 455 amount for guaranteed payments, or undefined when none apply. */
export function guaranteedPaymentTxfCents(
  formType: ScheduleK1FormType,
  boxes: Readonly<Record<string, string>>,
  path: string,
): bigint | undefined {
  if (formType !== "1065") return undefined;
  assertGuaranteedPaymentCrossFoot(formType, boxes, path);
  const total = optionalBoxCents(boxes, "4c", path);
  if (total !== undefined) return total;
  const services = optionalBoxCents(boxes, "4a", path) ?? 0n;
  const capital = optionalBoxCents(boxes, "4b", path) ?? 0n;
  if (boxes["4a"] === undefined && boxes["4b"] === undefined) return undefined;
  return services + capital;
}
