import { afterEach, describe, expect, it } from "vitest";
import { startTaxExportUi, type TaxExportUiHandle } from "../src/index.js";
import { workspaceExportFileName } from "../src/ui/export-file.js";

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
  it("keeps a single extension on download file names", () => {
    expect(workspaceExportFileName(2026, "1065", "drake-csv", ".csv")).toBe("2026-1065-drake-csv.csv");
    expect(workspaceExportFileName(2026, "1065", "txf", ".txf")).toBe("2026-1065-txf.txf");
    expect(workspaceExportFileName(2026, "1065", "ultratax-xlsx", "xlsx")).toBe("2026-1065-ultratax-xlsx.xlsx");
  });

  it("serves an import workspace instead of category-only controls", async () => {
    const handle = await start();
    const html = await (await fetch("http://127.0.0.1:" + String(handle.port) + "/")).text();
    expect(html).toContain("Bring in a trial balance");
    expect(html).toContain("Add account by hand");
    expect(html).toContain("Review problems");
    expect(html).toContain("Choose a tax category");
    expect(html).toContain("sovereign-theme");
    expect(html).toContain("Asset");
    expect(html).toContain("Remove");
    expect(html).toContain("debitTotal");
    expect(html).toContain("Capital sales (Form 8949)");
    expect(html).toContain("Schedule K-1 partners");
    expect(html).toContain("Form 990 completeness");
    expect(html).toContain("Form 1041 completeness");
    expect(html).toContain("Client or business name");
    expect(html).not.toContain("Show tax categories");
    expect(html).not.toContain("Tax Exchange Format (TXF)");
    const state = await (await fetch("http://127.0.0.1:" + String(handle.port) + "/api/state")).json() as {
      workspace: { entityName: string };
    };
    expect(state.workspace.entityName).toBe("");
    expect((await fetch("http://127.0.0.1:" + String(handle.port) + "/missing")).status).toBe(404);
    expect((await fetch("http://127.0.0.1:" + String(handle.port) + "/api/unknown", { method: "POST" })).status).toBe(404);
    const blocked = await fetch("http://127.0.0.1:" + String(handle.port) + "/api/k1-export", { method: "POST" });
    expect(blocked.status).toBe(400);
  });

  it("does not claim a clean review before Review problems, and restores mappings after a return-type round trip", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const imported = await fetch(base + "/api/import?name=tb.csv", { method: "POST", body: TB_CSV });
    const mapped = await imported.json() as { workspace: { accounts: Array<Record<string, string>>; ready: boolean; problems: unknown[] } };
    expect(mapped.workspace.ready).toBe(false);
    const accounts = mapped.workspace.accounts.map((row) => ({
      ...row,
      debit: (Number(row["debitCents"]) / 100).toFixed(2),
      credit: (Number(row["creditCents"]) / 100).toFixed(2),
    }));
    await fetch(base + "/api/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Bayou Client LLC",
        taxYear: 2026,
        entityType: "1065",
        accounts,
        k1Partners: [{ recipientName: "Alice Partner", ownershipPercent: "100.00", ordinaryIncome: "2000.00" }],
      }),
    });
    const switched = await fetch(base + "/api/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Bayou Client LLC",
        taxYear: 2026,
        entityType: "1040-sch-e",
        accounts,
        k1Partners: [],
      }),
    });
    const afterSwitch = await switched.json() as { workspace: { k1Partners: unknown[]; accounts: Array<{ category: string }> } };
    expect(afterSwitch.workspace.k1Partners).toHaveLength(1);
    const restored = await fetch(base + "/api/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Bayou Client LLC",
        taxYear: 2026,
        entityType: "1065",
        accounts: afterSwitch.workspace.accounts.map((row) => ({
          ...row,
          debit: (Number((row as { debitCents?: string }).debitCents ?? "0") / 100).toFixed(2),
          credit: (Number((row as { creditCents?: string }).creditCents ?? "0") / 100).toFixed(2),
        })),
      }),
    });
    const back = await restored.json() as { workspace: { accounts: Array<{ accountNumber: string; category: string }>; k1Partners: unknown[] } };
    expect(back.workspace.k1Partners).toHaveLength(1);
    expect(back.workspace.accounts.find((row) => row.accountNumber === "1000")?.category).toBe("balance_sheet.cash");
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
    const exportedBody = await exported.json() as { fileName: string };
    expect(exportedBody.fileName).toBe("2026-1065-drake-csv.csv");
    const download = await fetch(base + "/download");
    expect(download.headers.get("content-disposition")).toMatch(/attachment; filename="2026-1065-drake-csv.csv"/);
    const text = await download.text();
    expect(text).toContain("Operating Cash");
  });

  it("downloads every format the engine can produce for a mapped partnership return", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const imported = await fetch(base + "/api/import?name=tb.csv", { method: "POST", body: TB_CSV });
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
    const reviewed = await review.json() as { workspace: { formats: Array<{ format: string }> } };
    expect(reviewed.workspace.formats.map((item) => item.format)).toEqual([
      "txf", "ultratax-csv", "ultratax-xlsx", "cch-csv", "lacerte-csv", "proconnect-csv", "drake-csv", "taxact-csv",
    ]);
    for (const item of reviewed.workspace.formats) {
      const exported = await fetch(base + "/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ format: item.format }),
      });
      expect(exported.ok).toBe(true);
      const download = await fetch(base + "/download");
      expect(download.ok).toBe(true);
      expect(download.headers.get("content-disposition")).toMatch(/attachment/);
      expect((await download.arrayBuffer()).byteLength).toBeGreaterThan(20);
    }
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

  it("ignores a blank hand-entered row and accepts comma-formatted amounts", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const review = await fetch(base + "/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Bayou Client LLC",
        taxYear: 2026,
        entityType: "1065",
        accounts: [
          { accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "11,000.00", credit: "0", category: "balance_sheet.cash" },
          { accountNumber: "3000", accountName: "Capital", accountClass: "E", debit: "0", credit: "7,000.00", category: "balance_sheet.equity" },
          { accountNumber: "4000", accountName: "Sales", accountClass: "R", debit: "0", credit: "5,000.00", category: "income_statement.revenue" },
          { accountNumber: "6000", accountName: "Rent", accountClass: "X", debit: "1,000.00", credit: "0", category: "expense.rent" },
          { accountNumber: "", accountName: "", accountClass: "X", debit: "0.00", credit: "0.00", category: "" },
        ],
      }),
    });
    const body = await review.json() as {
      ok: boolean;
      workspace: { ready: boolean; schedules: Array<{ schedule: string }>; problems: Array<{ message: string }> };
    };
    expect(body.ok).toBe(true);
    expect(body.workspace.ready).toBe(true);
    expect(body.workspace.problems).toEqual([]);
    expect(body.workspace.schedules.map((row) => row.schedule)).toEqual([
      "L", "L", "L", "M-1", "M-1", "M-1", "M-1", "M-2", "M-2", "M-2", "M-2", "M-2",
    ]);
  });

  it("exports Form 8949 after a capital sale is entered", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const review = await fetch(base + "/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Bayou Client LLC",
        taxYear: 2026,
        entityType: "1065",
        accounts: [
          { accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "5000.00", credit: "0", category: "balance_sheet.cash" },
          { accountNumber: "3000", accountName: "Capital", accountClass: "E", debit: "0", credit: "2000.00", category: "balance_sheet.equity" },
          { accountNumber: "4000", accountName: "Sales", accountClass: "R", debit: "0", credit: "4000.00", category: "income_statement.revenue" },
          { accountNumber: "6000", accountName: "Rent", accountClass: "X", debit: "1000.00", credit: "0", category: "expense.rent" },
        ],
        dispositions: [{
          description: "100 shares of Example Corp",
          dateAcquired: "2025-01-15",
          dateSold: "2026-06-01",
          term: "long-term",
          proceeds: "2500.00",
          costBasis: "1800.00",
        }],
      }),
    });
    const reviewed = await review.json() as { ok: boolean; workspace: { formats: Array<{ format: string; software: string; fileType: string }> } };
    expect(reviewed.ok).toBe(true);
    expect(reviewed.workspace.formats.some((item) => item.format === "form8949-csv")).toBe(true);
    expect(reviewed.workspace.formats.find((item) => item.format === "txf")?.software).toBe("Tax Exchange Format");
    const exported = await fetch(base + "/api/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format: "form8949-csv" }),
    });
    expect(exported.ok).toBe(true);
    const download = await fetch(base + "/download");
    expect(await download.text()).toContain("100 shares of Example Corp");
  });

  it("imports a K-1 package and downloads a K-1 CSV from partner rows", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const imported = await fetch(base + "/api/import?name=partners.csv", {
      method: "POST",
      body: [
        "formType,entityName,taxYear,recipientName,tinLast4,ownershipPercent,profitPercent,lossPercent,capitalPercent,boxCode,amountCents",
        "1065,Bayou Partners LLC,2026,__SCHEDULE_K__,,100.00,,,,1,200000",
        "1065,Bayou Partners LLC,2026,Alice Partner,1111,100.00,100.00,100.00,100.00,1,200000",
      ].join("\n"),
    });
    expect(imported.ok).toBe(true);
    const importedBody = await imported.json() as { workspace: { k1Partners: Array<{ recipientName: string }>; entityName: string } };
    expect(importedBody.workspace.k1Partners[0]?.recipientName).toBe("Alice Partner");
    expect(importedBody.workspace.entityName).toBe("Bayou Partners LLC");
    const exported = await fetch(base + "/api/k1-export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityName: "Bayou Partners LLC",
        taxYear: 2026,
        entityType: "1065",
        accounts: [],
        k1Partners: [{ recipientName: "Alice Partner", ownershipPercent: "100.00", ordinaryIncome: "2000.00" }],
      }),
    });
    expect(exported.ok).toBe(true);
    const download = await fetch(base + "/download");
    expect(await download.text()).toContain("Alice Partner");
  });

  it("reviews Schedule E, Schedule F, Form 1041, and Form 990 returns from the workspace", async () => {
    const handle = await start();
    const base = "http://127.0.0.1:" + String(handle.port);
    const cases = [
      {
        entityType: "1040-sch-e",
        accounts: [
          { accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "3000.00", credit: "0", category: "balance_sheet.assets" },
          { accountNumber: "3000", accountName: "Equity", accountClass: "E", debit: "0", credit: "1000.00", category: "balance_sheet.equity" },
          { accountNumber: "4000", accountName: "Rents", accountClass: "R", debit: "0", credit: "3000.00", category: "income.rents" },
          { accountNumber: "6000", accountName: "Repairs", accountClass: "X", debit: "1000.00", credit: "0", category: "expense.repairs" },
        ],
      },
      {
        entityType: "1040-sch-f",
        accounts: [
          { accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "3000.00", credit: "0", category: "balance_sheet.assets" },
          { accountNumber: "3000", accountName: "Equity", accountClass: "E", debit: "0", credit: "1000.00", category: "balance_sheet.equity" },
          { accountNumber: "4000", accountName: "Raised sales", accountClass: "R", debit: "0", credit: "3000.00", category: "income.raised" },
          { accountNumber: "6000", accountName: "Feed", accountClass: "X", debit: "1000.00", credit: "0", category: "expense.feed" },
        ],
      },
      {
        entityType: "1041",
        accounts: [
          { accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "3000.00", credit: "0", category: "balance_sheet.assets" },
          { accountNumber: "3000", accountName: "Corpus", accountClass: "E", debit: "0", credit: "1000.00", category: "balance_sheet.equity" },
          { accountNumber: "4000", accountName: "Interest", accountClass: "R", debit: "0", credit: "3000.00", category: "income.interest" },
          { accountNumber: "6000", accountName: "Fiduciary fees", accountClass: "X", debit: "1000.00", credit: "0", category: "expense.fiduciary_fees" },
        ],
        form1041: { entityKind: "estate", adjustedTotalIncome: "2000.00" },
      },
      {
        entityType: "990",
        accounts: [
          { accountNumber: "1000", accountName: "Cash", accountClass: "A", debit: "3000.00", credit: "0", category: "balance_sheet.assets" },
          { accountNumber: "3000", accountName: "Net assets", accountClass: "E", debit: "0", credit: "1000.00", category: "balance_sheet.equity" },
          { accountNumber: "4000", accountName: "Contributions", accountClass: "R", debit: "0", credit: "3000.00", category: "income.contributions" },
          { accountNumber: "6000", accountName: "Program", accountClass: "X", debit: "1000.00", credit: "0", category: "expense.program_services" },
        ],
        form990: {
          programServices: "700.00",
          managementGeneral: "200.00",
          fundraising: "100.00",
          netAssetsWithoutDonorRestrictions: "800.00",
          netAssetsWithDonorRestrictions: "200.00",
        },
      },
    ];
    for (const item of cases) {
      const review = await fetch(base + "/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entityName: "Bayou Client",
          taxYear: 2026,
          entityType: item.entityType,
          accounts: item.accounts,
          ...(item.form990 !== undefined ? { form990: item.form990 } : {}),
          ...(item.form1041 !== undefined ? { form1041: item.form1041 } : {}),
        }),
      });
      const body = await review.json() as { ok: boolean; error?: string; workspace: { ready: boolean; formats: Array<{ format: string }> } };
      expect(body.ok, item.entityType + " " + (body.error ?? "")).toBe(true);
      expect(body.workspace.ready).toBe(true);
      const exported = await fetch(base + "/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ format: "drake-csv" }),
      });
      expect(exported.ok).toBe(true);
    }
  });
});
