/**
 * Versioned IRS Form 8949 / Schedule D and Form 1099-NEC / 1099-MISC
 * taxonomy mappings and year metadata for 2025 and 2026.
 */
import type { Form1099Type, HoldingTerm, TaxYear } from "../types.js";
import type { Form1099Mapping, Form8949Mapping, TaxYearMetadata } from "./types.js";

const TXF_REF_SHORT_TERM = 321;
const TXF_REF_LONG_TERM = 323;
const TXF_REF_1099_NEC_BOX1 = 681;
const TXF_REF_1099_NEC_BOX4 = 682;
const TXF_REF_1099_MISC_BOX1 = 683;
const TXF_REF_1099_MISC_BOX2 = 684;
const TXF_REF_1099_MISC_BOX3 = 685;
const TAX_YEAR_2025 = 2025;
const TAX_YEAR_2026 = 2026;
const THRESHOLD_2025_DOLLARS = 600;
const THRESHOLD_2026_DOLLARS = 2000;
const ROYALTIES_THRESHOLD_DOLLARS = 10;

const FORM_8949_MAPPINGS: Readonly<Record<HoldingTerm, Form8949Mapping>> = {
  "short-term": {
    term: "short-term",
    irsForm: "Form 8949 / Sch D",
    scheduleDPart: "Part I",
    defaultBox: "A",
    txfRef: TXF_REF_SHORT_TERM,
  },
  "long-term": {
    term: "long-term",
    irsForm: "Form 8949 / Sch D",
    scheduleDPart: "Part II",
    defaultBox: "D",
    txfRef: TXF_REF_LONG_TERM,
  },
};

const YEAR_METADATA: Readonly<Record<TaxYear, TaxYearMetadata>> = {
  [TAX_YEAR_2025]: {
    taxYear: TAX_YEAR_2025,
    revision: "2025.1",
    form1099NecThresholdDollars: THRESHOLD_2025_DOLLARS,
    form1099MiscThresholdDollars: THRESHOLD_2025_DOLLARS,
    supportedEntities: ["1040-sch-c", "1040-sch-e", "1040-sch-f", "1120s", "1065", "1120", "1041", "990"],
  },
  [TAX_YEAR_2026]: {
    taxYear: TAX_YEAR_2026,
    revision: "2026.1",
    form1099NecThresholdDollars: THRESHOLD_2026_DOLLARS,
    form1099MiscThresholdDollars: THRESHOLD_2026_DOLLARS,
    supportedEntities: ["1040-sch-c", "1040-sch-e", "1040-sch-f", "1120s", "1065", "1120", "1041", "990"],
  },
};

/** Returns Form 8949 / Schedule D mapping for short-term or long-term dispositions. */
export function getForm8949Mapping(term: HoldingTerm): Form8949Mapping {
  return FORM_8949_MAPPINGS[term];
}

/** Returns versioned Form 1099-NEC / 1099-MISC box mappings for a tax year. */
export function getForm1099Mappings(taxYear: TaxYear): readonly Form1099Mapping[] {
  const meta = YEAR_METADATA[taxYear];
  return [
    {
      formType: "1099-NEC",
      boxCode: "1",
      description: "Nonemployee compensation",
      txfRef: TXF_REF_1099_NEC_BOX1,
      reportingThresholdDollars: meta.form1099NecThresholdDollars,
    },
    {
      formType: "1099-NEC",
      boxCode: "4",
      description: "Federal income tax withheld (1099-NEC)",
      txfRef: TXF_REF_1099_NEC_BOX4,
      reportingThresholdDollars: 0,
    },
    {
      formType: "1099-MISC",
      boxCode: "1",
      description: "Rents",
      txfRef: TXF_REF_1099_MISC_BOX1,
      reportingThresholdDollars: meta.form1099MiscThresholdDollars,
    },
    {
      formType: "1099-MISC",
      boxCode: "2",
      description: "Royalties",
      txfRef: TXF_REF_1099_MISC_BOX2,
      reportingThresholdDollars: ROYALTIES_THRESHOLD_DOLLARS,
    },
    {
      formType: "1099-MISC",
      boxCode: "3",
      description: "Other income",
      txfRef: TXF_REF_1099_MISC_BOX3,
      reportingThresholdDollars: meta.form1099MiscThresholdDollars,
    },
  ];
}

/** Looks up a single Form 1099 mapping by form type and box code. */
export function resolveForm1099Mapping(
  taxYear: TaxYear,
  formType: Form1099Type,
  boxCode: string,
): Form1099Mapping | undefined {
  return getForm1099Mappings(taxYear).find(
    (m) => m.formType === formType && m.boxCode === boxCode.trim(),
  );
}

/** Returns versioned metadata for the requested IRS tax year. */
export function getTaxYearMetadata(taxYear: TaxYear): TaxYearMetadata {
  return YEAR_METADATA[taxYear];
}
