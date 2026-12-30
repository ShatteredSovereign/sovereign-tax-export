/**
 * Schedule M-1 and M-2 memo lines for partnership and corporation returns.
 * TXF v042 has no dedicated M-1/M-2 refs, so these rows stay memo-only.
 */
import type { TaxLineSpec } from "./types.js";

interface MemoSpec {
  readonly category: string;
  readonly accountClass: TaxLineSpec[1];
  readonly irsForm: string;
  readonly irsLine: string;
  readonly description: string;
  readonly code: string;
}

function memo(spec: MemoSpec): TaxLineSpec {
  return [spec.category, spec.accountClass, spec.irsForm, spec.irsLine, spec.description, "0", spec.code, spec.code, spec.code, spec.code, spec.code];
}

/** Schedule M-1 and M-2 rows for Form 1065, Form 1120, or Form 1120-S. */
export function scheduleMSpecs(form: "1065" | "1120" | "1120-S"): readonly TaxLineSpec[] {
  const m1 = form + " Sch M-1";
  const m2 = form + " Sch M-2";
  const prefix = form.replace("-", "") + "-";
  return [
    memo({ category: "schedule_m1.book_income", accountClass: "R", irsForm: m1, irsLine: "Line 1", description: "Net income per books", code: prefix + "M1-1" }),
    memo({ category: "schedule_m1.additions", accountClass: "R", irsForm: m1, irsLine: "Line 4", description: "Income on the return not recorded on books", code: prefix + "M1-4" }),
    memo({ category: "schedule_m1.subtractions", accountClass: "X", irsForm: m1, irsLine: "Line 7", description: "Deductions on the return not charged against book income", code: prefix + "M1-7" }),
    memo({ category: "schedule_m2.beginning_capital", accountClass: "E", irsForm: m2, irsLine: "Line 1", description: "Capital balance at the beginning of the year", code: prefix + "M2-1" }),
    memo({ category: "schedule_m2.contributions", accountClass: "E", irsForm: m2, irsLine: "Line 2", description: "Capital contributed during the year", code: prefix + "M2-2" }),
    memo({ category: "schedule_m2.distributions", accountClass: "E", irsForm: m2, irsLine: "Line 6", description: "Distributions", code: prefix + "M2-6" }),
  ];
}
