/**
 * HTML for the Tax Export CPA workspace.
 */
import { workspaceCss } from "./page-css.js";
import { WORKSPACE_JS_CORE, workspaceCoreHasTotals } from "./page-js.js";
import { WORKSPACE_JS_EXTRAS, workspaceExtrasReady } from "./page-js-extras.js";

function workspaceHead(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Sovereign Tax Export</title>
<style>${workspaceCss()}</style></head>`;
}

function workspaceIntro(): string {
  return `<body>
<h1>Sovereign Tax Export</h1>
<p>Bring in a trial balance or transactions, map each account to a tax category, review problems, and download a file for your tax software. Your information stays on this computer.</p>
<div class="steps"><span class="on">1. Import</span><span>2. Map</span><span>3. Review</span><span>4. Download</span></div>`;
}

function workspaceHeaderForm(): string {
  return `<div class="row">
  <label>Business name<input id="entityName" aria-label="Business name" placeholder="Client or business name"/></label>
  <label>Tax year<select id="year" aria-label="Tax year"><option>2026</option><option>2025</option></select></label>
  <label>Return type<select id="entity" aria-label="Return type">
    <option value="1065">1065 — Partnership</option>
    <option value="1120s">1120-S — S corporation</option>
    <option value="1120">1120 — Corporation</option>
    <option value="1040-sch-c">1040 — Business (Schedule C)</option>
    <option value="1040-sch-e">1040 — Rentals and royalties (Schedule E)</option>
    <option value="1040-sch-f">1040 — Farm (Schedule F)</option>
    <option value="1041">1041 — Estate or trust</option>
    <option value="990">990 — Nonprofit organization</option>
  </select></label>
</div>`;
}

function workspaceMapTable(): string {
  return `<div class="drop" id="drop">Drop a CSV or Excel trial balance, a transaction spreadsheet, a K-1 package, or a saved tax summary here.
  <div class="row"><label>Choose file<input id="file" type="file" accept=".csv,.xlsx,.json,text/csv,application/json"/></label>
  <button type="button" id="addRow">Add account by hand</button></div>
</div>
<table>
  <colgroup><col style="width:10%"/><col style="width:18%"/><col style="width:12%"/><col style="width:13%"/><col style="width:13%"/><col style="width:24%"/><col style="width:10%"/></colgroup>
  <thead><tr><th>Account</th><th>Name</th><th>Class</th><th class="num">Debit</th><th class="num">Credit</th><th>Tax category</th><th></th></tr></thead>
  <tbody id="mapBody"></tbody>
  <tfoot><tr><td colspan="3">Totals</td><td class="num" id="debitTotal">0.00</td><td class="num" id="creditTotal">0.00</td><td colspan="2"></td></tr></tfoot>
</table>`;
}

function workspaceDispositions(): string {
  return `<div class="panel" id="dispPanel">
  <h2>Capital sales (Form 8949)</h2>
  <p>Enter each sale of stock or other capital property. Form 8949 appears after review when at least one sale is listed.</p>
  <table>
    <thead><tr><th>Description</th><th>Date acquired</th><th>Date sold</th><th>Term</th><th class="num">Proceeds</th><th class="num">Cost basis</th><th></th></tr></thead>
    <tbody id="dispBody"></tbody>
  </table>
  <div class="row"><button type="button" id="addDisp">Add capital sale</button></div>
</div>`;
}

function workspaceK1(): string {
  return `<div class="panel" id="k1Panel">
  <h2>Schedule K-1 partners</h2>
  <p>Enter each partner, shareholder, or beneficiary. Ownership must total 100.00% before the K-1 package can download. You can also import a K-1 CSV or JSON package.</p>
  <table>
    <thead><tr><th>Name</th><th class="num">Ownership %</th><th class="num">Ordinary income</th><th class="num">Distributions</th><th class="num">Guaranteed payments</th><th></th></tr></thead>
    <tbody id="k1Body"></tbody>
  </table>
  <div class="row"><button type="button" id="addK1">Add K-1 partner</button>
  <button type="button" id="k1Download" hidden>Download K-1 package</button></div>
</div>`;
}

function workspaceForm990(): string {
  return `<div class="panel" id="f990Panel" hidden>
  <h2>Form 990 completeness</h2>
  <div class="row">
    <label>Program services<input id="f990program" inputmode="decimal"/></label>
    <label>Management and general<input id="f990mgmt" inputmode="decimal"/></label>
    <label>Fundraising<input id="f990fund" inputmode="decimal"/></label>
    <label>Net assets without donor restrictions<input id="f990without" inputmode="decimal"/></label>
    <label>Net assets with donor restrictions<input id="f990with" inputmode="decimal"/></label>
  </div>
</div>`;
}

function workspaceForm1041(): string {
  return `<div class="panel" id="f1041Panel" hidden>
  <h2>Form 1041 completeness</h2>
  <div class="row">
    <label>Entity kind<select id="f1041kind"><option value="estate">Estate</option><option value="simple-trust">Simple trust</option><option value="complex-trust">Complex trust</option></select></label>
    <label>Adjusted total income<input id="f1041income" inputmode="decimal"/></label>
    <label>Tax-exempt interest<input id="f1041exempt" inputmode="decimal"/></label>
    <label>Schedule D net gain<input id="f1041d" inputmode="decimal"/></label>
    <label>Schedule A line 4<input id="f1041a" inputmode="decimal"/></label>
    <label>Capital gains on Schedule A<input id="f1041gain" inputmode="decimal"/></label>
    <label>Capital loss adjustment<input id="f1041loss" inputmode="decimal"/></label>
    <label>Capital gain adjustment<input id="f1041gainadj" inputmode="decimal"/></label>
  </div>
</div>`;
}

function workspaceReview(): string {
  return `<div class="row">
  <button type="button" id="saveMap">Save mapping</button>
  <button type="button" class="primary" id="review">Review problems</button>
</div>
<div class="problems" id="problems">Import a spreadsheet or add accounts by hand to begin.</div>
<div class="panel" id="schedules" hidden></div>
<div class="formats" id="formats"></div>
<p id="status" class="muted" aria-live="polite"></p>
<script>${workspaceCoreHasTotals() && workspaceExtrasReady() ? WORKSPACE_JS_CORE + WORKSPACE_JS_EXTRAS : ""}</script>
</body></html>`;
}

/** Returns the workspace HTML document. */
export function workspaceHtml(): string {
  return workspaceHead() + workspaceIntro() + workspaceHeaderForm() + workspaceMapTable()
    + workspaceDispositions() + workspaceK1() + workspaceForm990() + workspaceForm1041() + workspaceReview();
}
