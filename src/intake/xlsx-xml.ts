/**
 * Minimal SpreadsheetML helpers for reading cell text from an .xlsx sheet.
 */

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function skipUntil(text: string, start: number, endToken: string): number {
  const end = text.indexOf(endToken, start);
  return end === -1 ? text.length : end + endToken.length;
}

function textOutsideMarkup(xml: string): string {
  let out = "";
  let i = 0;
  while (i < xml.length) {
    if (xml.startsWith("<!--", i)) {
      i = skipUntil(xml, i + 4, "-->");
      continue;
    }
    if (xml.charAt(i) === "<") {
      i = skipUntil(xml, i + 1, ">");
      continue;
    }
    out += xml.charAt(i);
    i += 1;
  }
  return out;
}

function stripTags(xml: string): string {
  return decodeXml(textOutsideMarkup(xml));
}

/** Extracts shared string table values from xl/sharedStrings.xml. */
export function parseSharedStrings(xml: string | undefined): readonly string[] {
  if (xml === undefined || xml.length === 0) return [];
  const items: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let match = siRe.exec(xml);
  while (match !== null) {
    items.push(stripTags(match[1] ?? ""));
    match = siRe.exec(xml);
  }
  return items;
}

const COLUMN_LETTER_BASE = 26;
const ASCII_BEFORE_A = 64;

function colIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "");
  let n = 0;
  for (let i = 0; i < letters.length; i += 1) {
    n = n * COLUMN_LETTER_BASE + (letters.charCodeAt(i) - ASCII_BEFORE_A);
  }
  return n - 1;
}

function sharedStringAt(raw: string, shared: readonly string[]): string {
  const idx = Number(raw);
  if (!Number.isInteger(idx) || idx < 0 || idx >= shared.length) return "";
  return shared[idx] ?? "";
}

function inlineString(cellXml: string): string {
  const inline = cellXml.match(/<is\b[^>]*>([\s\S]*?)<\/is>/);
  return inline === null ? "" : stripTags(inline[1] ?? "");
}

function cellValue(cellXml: string, shared: readonly string[]): string {
  const type = cellXml.match(/\bt="([^"]+)"/)?.[1] ?? "";
  if (type === "inlineStr") return inlineString(cellXml);
  const vMatch = cellXml.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
  const raw = vMatch === null ? "" : decodeXml(vMatch[1] ?? "");
  return type === "s" ? sharedStringAt(raw, shared) : raw;
}

function parseRowCells(rowXml: string, shared: readonly string[]): string[] {
  const cells: string[] = [];
  const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g;
  let cellMatch = cellRe.exec(rowXml);
  while (cellMatch !== null) {
    const attrs = cellMatch[1] ?? cellMatch[3] ?? "";
    const body = cellMatch[2] ?? "";
    const refMatch = attrs.match(/\br="([A-Z]+[0-9]+)"/);
    const idx = refMatch === null ? cells.length : colIndex(refMatch[1] ?? "A1");
    while (cells.length < idx) cells.push("");
    cells[idx] = cellValue("<c " + attrs + ">" + body + "</c>", shared);
    cellMatch = cellRe.exec(rowXml);
  }
  return cells;
}

/** Parses the first worksheet into a dense string grid. */
export function parseSheetGrid(xml: string, shared: readonly string[]): string[][] {
  const rows: string[][] = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch = rowRe.exec(xml);
  while (rowMatch !== null) {
    rows.push(parseRowCells(rowMatch[1] ?? "", shared));
    rowMatch = rowRe.exec(xml);
  }
  return rows;
}

/** Resolves the first worksheet path from workbook relationships. */
export function firstSheetPath(workbookXml: string, relsXml: string): string {
  const sheet = workbookXml.match(/<sheet\b[^>]*r:id="([^"]+)"/);
  const rid = sheet?.[1];
  if (rid === undefined) return "xl/worksheets/sheet1.xml";
  const rel = relsXml.match(new RegExp('Id="' + rid + '"[^>]*Target="([^"]+)"'));
  const target = rel?.[1] ?? "worksheets/sheet1.xml";
  return target.startsWith("xl/") ? target : "xl/" + target.replace(/^\.\//, "");
}
