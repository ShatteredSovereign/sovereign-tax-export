import { afterEach, describe, expect, it } from "vitest";
import { startTaxExportUi, type TaxExportUiHandle } from "../src/index.js";

const TB_CSV = [
  "Account Number,Account Name,Debit,Credit",
  "1000,Operating Cash,11000.00,",
  "2000,Accounts Payable,,2000.00",
  "3000,Partner Capital,,3000.00",
  "4000,Gross Receipts,,10000.00",
  "6100,Advertising,1500.00,",
  "6200,Legal Fees,2500.00,",
].join("\n");

const handles: TaxExportUiHandle[] = [];

afterEach(async () => {
  while (handles.length > 0) {
    const handle = handles.pop();
    if (handle !== undefined) await handle.close();
  }
});

async function start(): Promise<TaxExportUiHandle> {
  const handle = await startTaxExportUi({ port: 0 });
  handles.push(handle);
  return handle;
}

describe("Tax Export workspace UI", () => {
  it("serves an import workspace instead of category-only controls", async () => {
    const handle = await start();
    const html = await (await fetch("http://127.0.0.1:" + String(handle.port) + "/")).text();
    expect(html).toContain("Bring in a trial balance");
    expect(html).toContain("Add account by hand");
    expect(html).toContain("Review problems");
    expect(html).not.toContain("Show tax categories");
  });

  it("imports a trial balance, reviews it, and downloads a Drake CSV", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const imported = await fetch(base + "/api/import?name=tb.csv", { method: "POST", body: TB_CSV });
    expect(imported.ok).toBe(true);
    const mapped = await imported.json() as { workspace: { accounts: Array<Record<string, string>> } };
    const review = await fetch(base + "/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Pelican Bayou CPAs LLP",
        taxYear: 2026,
        entityType: "1065",
        accounts: mapped.workspace.accounts.map((row) => ({
          ...row,
          debit: (Number(row["debitCents"]) / 100).toFixed(2),
          credit: (Number(row["creditCents"]) / 100).toFixed(2),
        })),
      }),
    });
    const reviewed = await review.json() as { ok: boolean; workspace: { ready: boolean; formats: Array<{ format: string }> } };
    expect(reviewed.ok).toBe(true);
    expect(reviewed.workspace.ready).toBe(true);
    expect(reviewed.workspace.formats.some((item) => item.format === "drake-csv")).toBe(true);
    const exported = await fetch(base + "/api/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format: "drake-csv" }),
    });
    expect(exported.ok).toBe(true);
    const download = await fetch(base + "/download");
    expect(download.headers.get("content-disposition")).toMatch(/attachment/);
    const text = await download.text();
    expect(text).toContain("Operating Cash");
  });

  it("reports a review error when the business name is missing", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const review = await fetch(base + "/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "",
        taxYear: 2026,
        entityType: "1065",
        accounts: [{ accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "1.00", credit: "0", category: "balance_sheet.cash" }],
      }),
    });
    const body = await review.json() as { ok: boolean; error?: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/business name/);
  });

  it("accepts hand-entered dollar amounts", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const review = await fetch(base + "/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Hand Entry LLC",
        taxYear: 2026,
        entityType: "1065",
        accounts: [
          { accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "5000.00", credit: "0", category: "balance_sheet.cash" },
          { accountNumber: "3000", accountName: "Capital", accountClass: "E", debit: "0", credit: "2000.00", category: "balance_sheet.equity" },
          { accountNumber: "4000", accountName: "Sales", accountClass: "R", debit: "0", credit: "4000.00", category: "income_statement.revenue" },
          { accountNumber: "6000", accountName: "Rent", accountClass: "X", debit: "1000.00", credit: "0", category: "expense.rent" },
        ],
      }),
    });
    const body = await review.json() as { ok: boolean; workspace: { ready: boolean } };
    expect(body.ok).toBe(true);
    expect(body.workspace.ready).toBe(true);
    const blocked = await fetch(base + "/api/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format: "form8949-csv" }),
    });
    expect(blocked.status).toBe(400);
    const xlsx = await fetch(base + "/api/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format: "ultratax-xlsx" }),
    });
    expect(xlsx.ok).toBe(true);
    const download = await fetch(base + "/download");
    expect(download.ok).toBe(true);
    expect((await download.arrayBuffer()).byteLength).toBeGreaterThan(20);
  });
});
