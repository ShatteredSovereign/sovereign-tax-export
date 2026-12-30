/**
 * Types and compact table builder for versioned IRS tax-line taxonomies (2025, 2026).
 */
import type { AccountClass, EntityType, Form1099Type, HoldingTerm, TaxYear } from "../types.js";

/** One standardized tax-line mapping row with IRS form line, TXF ref, and vendor suite codes. */
export interface TaxLineMapping {
  readonly category: string;
  readonly accountClass: AccountClass;
  readonly irsForm: string;
  readonly irsLine: string;
  readonly description: string;
  readonly txfRef: number;
  readonly ultraTaxCode: string;
  readonly cchGroupCode: string;
  readonly lacerteCode: string;
  readonly drakeCode: string;
  readonly taxActCode: string;
  readonly proConnectCode: string;
  readonly mapped: boolean;
  /** True when the line is an intentional non-TXF memo (for example Schedule C balance-sheet memos). */
  readonly memoOnly: boolean;
}

/** Form 8949 / Schedule D TXF and box mapping for capital dispositions. */
export interface Form8949Mapping {
  readonly term: HoldingTerm;
  readonly irsForm: string;
  readonly scheduleDPart: string;
  readonly defaultBox: "A" | "D";
  readonly txfRef: number;
}

/** Form 1099-NEC / 1099-MISC box mapping entry. */
export interface Form1099Mapping {
  readonly formType: Form1099Type;
  readonly boxCode: string;
  readonly description: string;
  readonly txfRef: number;
  readonly reportingThresholdDollars: number;
}

/** Versioned metadata for an IRS tax year taxonomy. */
export interface TaxYearMetadata {
  readonly taxYear: TaxYear;
  readonly revision: string;
  readonly form1099NecThresholdDollars: number;
  readonly form1099MiscThresholdDollars: number;
  readonly supportedEntities: readonly EntityType[];
}

/** Compact tuple spec for defining a single TaxLineMapping row. */
export type TaxLineSpec = readonly [
  category: string,
  accountClass: AccountClass,
  irsForm: string,
  irsLine: string,
  description: string,
  txfRef: string,
  ultraTaxCode: string,
  cchGroupCode: string,
  lacerteCode: string,
  drakeCode: string,
  taxActCode: string,
  proConnectCode?: string,
];

/** True for intentional memo IRS lines that TXF v042 is not expected to carry. */
export function isMemoOnlyIrsLine(irsForm: string, irsLine: string, txfRef: number): boolean {
  if (txfRef !== 0) return false;
  if (irsForm.startsWith("1040 Sch ") && irsLine.startsWith("Memo-")) return true;
  return irsForm.includes("Sch M-1") || irsForm.includes("Sch M-2");
}

/** Builds a readonly array of TaxLineMapping entries from compact tuple definitions. */
export function buildTaxonomyTable(specs: readonly TaxLineSpec[]): readonly TaxLineMapping[] {
  return specs.map((s) => {
    const txfRef = Number.parseInt(s[5], 10);
    return {
      category: s[0],
      accountClass: s[1],
      irsForm: s[2],
      irsLine: s[3],
      description: s[4],
      txfRef,
      ultraTaxCode: s[6],
      cchGroupCode: s[7],
      lacerteCode: s[8],
      drakeCode: s[9],
      taxActCode: s[10],
      proConnectCode: s[11] ?? s[8],
      mapped: true,
      memoOnly: isMemoOnlyIrsLine(s[2], s[3], txfRef),
    };
  });
}
