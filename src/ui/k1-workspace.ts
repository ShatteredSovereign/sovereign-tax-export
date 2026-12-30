/**
 * Schedule K-1 import and download helpers for the CPA workspace.
 */
import { fail } from "../errors.js";
import { exportScheduleK1, importScheduleK1 } from "../k1/index.js";
import type { ScheduleK1FormType, ScheduleK1Summary } from "../types.js";
import type { WorkspaceSession } from "./session.js";

function ordinaryBox(formType: ScheduleK1FormType): string {
  return formType === "1041" ? "6" : "1";
}

function distributionBox(formType: ScheduleK1FormType): string | null {
  if (formType === "1065") return "19";
  if (formType === "1120-S") return "16d";
  return null;
}

function looksLikeK1(fileName: string, text: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.includes("k1") || lower.includes("k-1")) return true;
  if (lower.endsWith(".json")) return text.includes('"partners"') && text.includes('"formType"');
  return text.includes("formType") && text.includes("recipientName") && text.includes("boxCode");
}

function partnerFromImport(pkgForm: ScheduleK1FormType, partner: {
  readonly recipientName: string;
  readonly ownershipPercent: string;
  readonly boxes: Readonly<Record<string, string>>;
}): ScheduleK1Summary {
  const dist = distributionBox(pkgForm);
  return {
    formType: pkgForm,
    recipientName: partner.recipientName,
    ownershipPercent: partner.ownershipPercent,
    ordinaryBusinessIncomeCents: partner.boxes[ordinaryBox(pkgForm)] ?? "0",
    ...(dist !== null && partner.boxes[dist] !== undefined ? { distributionsCents: partner.boxes[dist] } : {}),
    ...(partner.boxes["4c"] !== undefined ? { guaranteedPaymentsCents: partner.boxes["4c"] } : {}),
  };
}

/** Imports a K-1 JSON or CSV package when the upload looks like K-1 data. */
export function importWorkspaceK1(session: WorkspaceSession, fileName: string, bytes: Uint8Array): boolean {
  const text = Buffer.from(bytes).toString("utf8");
  if (!looksLikeK1(fileName, text)) return false;
  const format = fileName.toLowerCase().endsWith(".json") ? "json" : "csv";
  const pkg = importScheduleK1(text, format);
  session.k1Partners = pkg.partners.map((partner) => partnerFromImport(pkg.formType, partner));
  if (session.entityName.trim().length === 0) session.entityName = pkg.entityName;
  session.document = null;
  return true;
}

function partnerBoxes(partner: ScheduleK1Summary): Record<string, string> {
  const boxes: Record<string, string> = { [ordinaryBox(partner.formType)]: partner.ordinaryBusinessIncomeCents };
  const dist = distributionBox(partner.formType);
  if (dist !== null && partner.distributionsCents !== undefined) boxes[dist] = partner.distributionsCents;
  if (partner.formType === "1065" && partner.guaranteedPaymentsCents !== undefined) {
    boxes["4c"] = partner.guaranteedPaymentsCents;
  }
  return boxes;
}

function addBox(totals: Map<string, bigint>, box: string, cents: string): void {
  totals.set(box, (totals.get(box) ?? 0n) + BigInt(cents));
}

function scheduleKFromTotals(totals: Map<string, bigint>): Record<string, string> {
  const scheduleK: Record<string, string> = {};
  for (const [box, cents] of totals) {
    if (box === "__proto__" || box === "constructor" || box === "prototype") continue;
    Object.defineProperty(scheduleK, box, { value: cents.toString(), enumerable: true });
  }
  return scheduleK;
}

/** Builds a downloadable Schedule K-1 package from the partners entered on the workspace. */
export function produceK1Package(session: WorkspaceSession): { fileName: string; bytes: Uint8Array } {
  if (session.k1Partners.length === 0) fail("INVALID_INPUT", "Add at least one K-1 partner before downloading the K-1 package");
  const formType = session.k1Partners[0]?.formType ?? "1065";
  const totals = new Map<string, bigint>();
  const partners = session.k1Partners.map((partner) => {
    const boxes = partnerBoxes(partner);
    for (const [box, cents] of Object.entries(boxes)) addBox(totals, box, cents);
    return { recipientName: partner.recipientName, ownershipPercent: partner.ownershipPercent, boxes };
  });
  const scheduleK = scheduleKFromTotals(totals);
  const exported = exportScheduleK1({
    schemaVersion: "1.0",
    formType,
    taxYear: session.taxYear,
    entityName: session.entityName.trim() || "Client",
    scheduleK,
    partners,
  }, "csv");
  const fileName = String(session.taxYear) + "-" + session.entityType + "-k1.csv";
  const bytes = new TextEncoder().encode(exported.content);
  session.lastFileName = fileName;
  session.lastBytes = bytes;
  return { fileName, bytes };
}
