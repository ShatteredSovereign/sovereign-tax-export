/**
 * Pure-TypeScript OOXML (.xlsx) workbook emitter for UltraTax CS Tax-Mapped Trial Balance
 * (Sheet 1: UltraTax TB, Sheet 2: Summary & Tie-Out). Zero runtime dependencies.
 */
import { absBigInt, formatCents, neutralizeFormula, parseCents } from "../sanitize.js";
import { resolveTaxLine, type TaxLineMapping } from "../taxonomy/index.js";
import { getAdapterFieldWidths, truncateField } from "./field-width.js";
import type {
  EntityType,
  ExportTieOut,
  TaxSummaryAccountLine,
  TaxSummaryJson,
  TaxYear,
} from "../types.js";
import { buildZip, type ZipEntry } from "./zip.js";

const CONTENT_TYPES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
  '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
  '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
  '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
  "</Types>";

const ROOT_RELS_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
  "</Relationships>";

const WORKBOOK_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
  "<sheets>" +
  '<sheet name="UltraTax TB" sheetId="1" r:id="rId1"/>' +
  '<sheet name="Summary &amp; Tie-Out" sheetId="2" r:id="rId2"/>' +
  "</sheets></workbook>";

const WORKBOOK_RELS_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
  '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  "</Relationships>";

const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;(#,##0.00);0.00"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="3">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  "</cellXfs></styleSheet>";

const ASCII_UPPER_A = 65;

const TB_HEADERS = [
  "Account Number",
  "Description",
  "Tax Code",
  "IRS Form Line",
  "Debit",
  "Credit",
  "Net Balance",
];

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function textCell(colIdx: number, rowNum: number, value: string, bold = false): string {
  const ref = String.fromCharCode(ASCII_UPPER_A + colIdx) + String(rowNum);
  const style = bold ? ' s="1"' : "";
  return '<c r="' + ref + '" t="inlineStr"' + style + "><is><t>" + escapeXml(neutralizeFormula(value)) + "</t></is></c>";
}

function numericCell(colIdx: number, rowNum: number, cents: bigint): string {
  const ref = String.fromCharCode(ASCII_UPPER_A + colIdx) + String(rowNum);
  return '<c r="' + ref + '" s="2"><v>' + formatCents(cents) + "</v></c>";
}

function buildAccountRowXml(
  rowNum: number,
  acct: TaxSummaryAccountLine,
  mapping: TaxLineMapping,
  amounts: { debit: bigint; credit: bigint; net: bigint },
): string {
  const widths = getAdapterFieldWidths("ultratax-xlsx");
  const cells = [
    textCell(0, rowNum, truncateField(acct.accountNumber, widths.accountNumber)),
    textCell(1, rowNum, truncateField(acct.accountName, widths.description)),
    textCell(2, rowNum, mapping.ultraTaxCode),
    textCell(3, rowNum, mapping.irsForm + " " + mapping.irsLine),
    numericCell(4, rowNum, amounts.debit),
    numericCell(5, rowNum, amounts.credit),
    numericCell(6, rowNum, amounts.net),
  ].join("");
  return '<row r="' + String(rowNum) + '">' + cells + "</row>";
}

function buildTotalRowXml(rowNum: number, debit: bigint, credit: bigint, net: bigint): string {
  const cells = [
    textCell(0, rowNum, "TOTAL", true),
    textCell(1, rowNum, "Trial Balance Tie-Out", true),
    textCell(2, rowNum, "", true),
    textCell(3, rowNum, "", true),
    numericCell(4, rowNum, debit),
    numericCell(5, rowNum, credit),
    numericCell(6, rowNum, net),
  ].join("");
  return '<row r="' + String(rowNum) + '">' + cells + "</row>";
}

function wrapWorksheet(rowsXml: readonly string[]): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    "<sheetData>" + rowsXml.join("") + "</sheetData></worksheet>"
  );
}

function buildTrialBalanceSheet(
  doc: TaxSummaryJson,
  taxYear: TaxYear,
  entityType: EntityType,
): { xml: string; recordCount: number; unmapped: string[]; tieOut: ExportTieOut } {
  const rowsXml = ['<row r="1">' + TB_HEADERS.map((h, i) => textCell(i, 1, h, true)).join("") + "</row>"];
  const unmappedSet = new Set<string>();
  let rowNum = 2;
  let totalDebit = 0n;
  let totalCredit = 0n;
  let netAmount = 0n;

  for (const rollup of doc.rollups) {
    const mapping = resolveTaxLine(rollup.category, rollup.accountClass, taxYear, entityType);
    if (!mapping.mapped) unmappedSet.add(rollup.category);
    for (const acct of rollup.accounts) {
      const debit = parseCents(acct.debitCents, "account.debitCents");
      const credit = parseCents(acct.creditCents, "account.creditCents");
      const net = parseCents(acct.netBalanceCents, "account.netBalanceCents");
      totalDebit += debit;
      totalCredit += credit;
      netAmount += net;
      rowsXml.push(buildAccountRowXml(rowNum, acct, mapping, { debit, credit, net }));
      rowNum += 1;
    }
  }
  rowsXml.push(buildTotalRowXml(rowNum, totalDebit, totalCredit, netAmount));
  const imbalance = absBigInt(totalDebit - totalCredit);
  return {
    xml: wrapWorksheet(rowsXml),
    recordCount: rowNum - 2,
    unmapped: [...unmappedSet],
    tieOut: {
      totalDebitCents: totalDebit,
      totalCreditCents: totalCredit,
      netAmountCents: netAmount,
      balanced: imbalance === 0n,
      imbalanceCents: imbalance,
    },
  };
}

function buildSummarySheet(
  doc: TaxSummaryJson,
  taxYear: TaxYear,
  entityType: EntityType,
  tieOut: ExportTieOut,
): string {
  const pairs: readonly (readonly [string, string])[] = [
    ["Entity Name", doc.entity.name],
    ["Tax Year", String(taxYear)],
    ["Entity Type", entityType],
    ["Period", doc.period.startDate + " to " + doc.period.endDate],
    ["Currency", doc.currency],
    ["Balanced", tieOut.balanced ? "YES" : "NO"],
    ["Total Debits", formatCents(tieOut.totalDebitCents)],
    ["Total Credits", formatCents(tieOut.totalCreditCents)],
    ["Imbalance", formatCents(tieOut.imbalanceCents)],
    ["Net Income", formatCents(parseCents(doc.totals.netIncomeCents, "totals.netIncomeCents"))],
  ];
  const rowsXml = pairs.map((pair, idx) => {
    const r = idx + 1;
    return '<row r="' + String(r) + '">' + textCell(0, r, pair[0], true) + textCell(1, r, pair[1]) + "</row>";
  });
  return wrapWorksheet(rowsXml);
}

/** Result returned by the UltraTax pure-TS .xlsx emitter. */
export interface XlsxAdapterOutput {
  readonly content: Uint8Array;
  readonly recordCount: number;
  readonly unmappedCategories: readonly string[];
  readonly tieOut: ExportTieOut;
}

/** Emits a deterministic pure-TS .xlsx workbook for UltraTax CS Trial Balance import. */
export function renderUltraTaxXlsx(
  doc: TaxSummaryJson,
  taxYear: TaxYear,
  entityType: EntityType,
): XlsxAdapterOutput {
  const sheet1 = buildTrialBalanceSheet(doc, taxYear, entityType);
  const sheet2Xml = buildSummarySheet(doc, taxYear, entityType, sheet1.tieOut);
  const enc = new TextEncoder();
  const entries: ZipEntry[] = [
    { name: "[Content_Types].xml", data: enc.encode(CONTENT_TYPES_XML) },
    { name: "_rels/.rels", data: enc.encode(ROOT_RELS_XML) },
    { name: "xl/workbook.xml", data: enc.encode(WORKBOOK_XML) },
    { name: "xl/_rels/workbook.xml.rels", data: enc.encode(WORKBOOK_RELS_XML) },
    { name: "xl/styles.xml", data: enc.encode(STYLES_XML) },
    { name: "xl/worksheets/sheet1.xml", data: enc.encode(sheet1.xml) },
    { name: "xl/worksheets/sheet2.xml", data: enc.encode(sheet2Xml) },
  ];
  return {
    content: buildZip(entries),
    recordCount: sheet1.recordCount,
    unmappedCategories: sheet1.unmapped,
    tieOut: sheet1.tieOut,
  };
}
