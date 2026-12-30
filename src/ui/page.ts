/**
 * HTML, CSS, and browser script for the Tax Export CPA workspace.
 */

const WORKSPACE_CSS = `
:root{color-scheme:dark light;--bg:#0c1c30;--panel:#0f2238;--line:#24415f;--text:#f4efe4;--muted:#d9d0bf;--gold:#d4af37;--link:#7dd3fc;--input:#13283f;--danger:#fecaca;--on-gold:#0c1c30}
html[data-theme="light"],body.light{--bg:#f6f1e7;--panel:#fff;--line:#c9b89a;--text:#1c1917;--muted:#44403c;--gold:#8a6d1b;--link:#1d4ed8;--input:#fff;--danger:#991b1b;--on-gold:#fffaf0}
@media (prefers-color-scheme:light){:root:not([data-theme="dark"]){--bg:#f6f1e7;--panel:#fff;--line:#c9b89a;--text:#1c1917;--muted:#44403c;--gold:#8a6d1b;--link:#1d4ed8;--input:#fff;--danger:#991b1b;--on-gold:#fffaf0}}
html[data-theme="light"]{scrollbar-color:#c9b89a #f6f1e7}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font:15px/1.4 "Segoe UI",sans-serif}
body{padding:16px}
h1{margin:0 0 6px;font-size:22px}
p,label,.muted{color:var(--muted)}
a,a:visited{color:var(--link);text-decoration:underline}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:12px 0}
label{display:grid;gap:4px}
input,select,button,textarea{font:inherit;border-radius:8px;border:1px solid var(--gold);background:var(--input);color:var(--text);padding:7px 10px}
table input,table select{width:100%;min-width:0;padding:4px 6px}
td.num input{text-align:right;font-variant-numeric:tabular-nums}
button.primary{background:var(--gold);color:var(--on-gold);font-weight:600}
button:disabled{opacity:.55}
.drop{border:2px dashed var(--gold);border-radius:12px;padding:16px;margin:12px 0}
.steps{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}
.steps span{border:1px solid var(--line);border-radius:999px;padding:4px 10px}
.steps .on{background:var(--gold);color:var(--on-gold)}
table{width:100%;border-collapse:collapse;background:var(--panel);table-layout:fixed}
th,td{border-bottom:1px solid var(--line);padding:6px;vertical-align:middle;overflow-wrap:anywhere}
th{text-align:left;background:var(--input)}
.num,td.num input,th.num{text-align:right!important;font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;white-space:nowrap}
.problems{margin:10px 0;padding:10px;border:1px solid var(--line);border-radius:8px}
.problems .error{color:var(--danger)}
.formats a{display:inline-block;margin:4px 10px 4px 0}
#status{margin:8px 0 0}
@media (max-width:1024px){body{padding:12px} table{font-size:13px}}
`;

const WORKSPACE_JS = `
const state = { workspace: null };
const $ = (id) => document.getElementById(id);
function setStatus(text){ $("status").textContent = text; $("status").scrollIntoView({block:"nearest"}); }
function applyTheme(theme){
  if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
}
function themeFromParent(){
  try {
    const theme = window.parent.document.documentElement.getAttribute("data-theme");
    if (theme) { applyTheme(theme); return; }
  } catch (_) { /* iframe is cross-origin inside the desktop shell */ }
  applyTheme(window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
}
async function api(path, options){
  const res = await fetch(path, options);
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error || "Request failed");
  return data;
}
function headerPayload(){
  return { taxYear: $("year").value, entityType: $("entity").value, entityName: $("entityName").value, accounts: readAccounts() };
}
function readAccounts(){
  return [...document.querySelectorAll("#mapBody tr")].map((tr) => ({
    accountNumber: tr.querySelector(".acct").value,
    accountName: tr.querySelector(".name").value,
    accountClass: tr.querySelector(".cls").value,
    debit: tr.querySelector(".debit").value,
    credit: tr.querySelector(".credit").value,
    category: tr.querySelector(".cat").value
  }));
}
function optionList(taxonomy, selected){
  return '<option value="">Choose a tax category</option>' + taxonomy.map((row) => '<option value="'+row.category+'"'+(row.category===selected?' selected':'')+'>'+row.description+'</option>').join("");
}
function renderAccounts(ws){
  const body = $("mapBody");
  body.replaceChildren();
  for (const acct of ws.accounts) {
    const tr = document.createElement("tr");
    tr.innerHTML = '<td><input class="acct" value=""></td><td><input class="name" value=""></td><td><select class="cls"><option>A</option><option>L</option><option>E</option><option>R</option><option>X</option></select></td><td class="num"><input class="debit" inputmode="decimal"></td><td class="num"><input class="credit" inputmode="decimal"></td><td><select class="cat"></select></td>';
    tr.querySelector(".acct").value = acct.accountNumber;
    tr.querySelector(".name").value = acct.accountName;
    tr.querySelector(".cls").value = acct.accountClass;
    tr.querySelector(".debit").value = centsToDollar(acct.debitCents);
    tr.querySelector(".credit").value = centsToDollar(acct.creditCents);
    tr.querySelector(".cat").innerHTML = optionList(ws.taxonomy, acct.category);
    body.appendChild(tr);
  }
}
function centsToDollar(cents){
  const n = BigInt(cents || "0");
  const sign = n < 0n ? "-" : "";
  const abs = n < 0n ? -n : n;
  return sign + (abs / 100n).toString() + "." + (abs % 100n).toString().padStart(2,"0");
}
function renderProblems(ws){
  const box = $("problems");
  if (!ws.problems.length) { box.textContent = "No problems found. You can download an export."; return; }
  box.replaceChildren(...ws.problems.map((p) => { const d = document.createElement("div"); d.className = p.severity; d.textContent = p.message; return d; }));
}
function renderFormats(ws){
  const box = $("formats");
  box.replaceChildren();
  if (!ws.formats.length) { box.textContent = "Review the mapped accounts to see export formats that can produce a file."; return; }
  for (const fmt of ws.formats) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Download " + fmt.software + " (" + fmt.fileType + ")";
    btn.onclick = () => downloadFormat(fmt.format);
    box.appendChild(btn);
  }
}
function markStep(ws){
  const steps = document.querySelectorAll(".steps span");
  const on = !ws.accounts.length ? 0 : (ws.formats.length ? 3 : 1);
  steps.forEach((el, i) => el.classList.toggle("on", i === on || (ws.formats.length && i === 2)));
}
function render(ws){
  state.workspace = ws;
  $("year").value = String(ws.taxYear);
  $("entity").value = ws.entityType;
  $("entityName").value = ws.entityName || "";
  renderAccounts(ws);
  renderProblems(ws);
  renderFormats(ws);
  markStep(ws);
}
async function refresh(){
  const data = await api("/api/state");
  render(data.workspace);
}
async function importFile(file){
  setStatus("Reading " + file.name + "…");
  const buf = await file.arrayBuffer();
  const data = await api("/api/import?name=" + encodeURIComponent(file.name) + "&entityName=" + encodeURIComponent($("entityName").value), { method:"POST", body: buf });
  const typedName = $("entityName").value;
  render(data.workspace);
  if (typedName) $("entityName").value = typedName;
  setStatus("Imported " + file.name + ". Map each account, then review.");
}
async function saveAccounts(){
  const data = await api("/api/accounts", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify(headerPayload()) });
  render(data.workspace);
}
async function reviewNow(){
  const data = await fetch("/api/review", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify(headerPayload()) }).then((r) => r.json());
  render(data.workspace);
  setStatus(data.ok ? "Review complete." : (data.error || "Fix the problems listed below."));
}
async function downloadFormat(format){
  await saveAccounts();
  const reviewed = await fetch("/api/review", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify(headerPayload()) }).then((r) => r.json());
  render(reviewed.workspace);
  if (!reviewed.ok) { setStatus(reviewed.error || "Fix the problems listed below."); return; }
  const data = await api("/api/export", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify({ format }) });
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = data.download;
  document.body.appendChild(frame);
  setStatus("Download started for " + data.fileName + ".");
}
function addBlankRow(){
  const ws = state.workspace;
  ws.accounts.push({ accountNumber:"", accountName:"", accountClass:"X", debitCents:"0", creditCents:"0", category:"" });
  renderAccounts(ws);
}
window.addEventListener("message", (ev) => {
  if (ev.data && ev.data.type === "sovereign-theme") applyTheme(ev.data.theme);
});
window.addEventListener("DOMContentLoaded", async () => {
  themeFromParent();
  $("file").onchange = (ev) => { const file = ev.target.files[0]; if (file) importFile(file).catch((err) => setStatus(err.message)); };
  $("drop").ondragover = (ev) => ev.preventDefault();
  $("drop").ondrop = (ev) => { ev.preventDefault(); const file = ev.dataTransfer.files[0]; if (file) importFile(file).catch((err) => setStatus(err.message)); };
  $("addRow").onclick = addBlankRow;
  $("saveMap").onclick = () => saveAccounts().catch((err) => setStatus(err.message));
  $("review").onclick = () => reviewNow().catch((err) => setStatus(err.message));
  $("year").onchange = $("entity").onchange = () => saveAccounts().catch((err) => setStatus(err.message));
  try { await refresh(); } catch (err) { setStatus(err.message); }
});
`;

function workspaceHead(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Sovereign Tax Export</title>
<style>${WORKSPACE_CSS}</style></head>`;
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

function workspaceImportAndMap(): string {
  return `<div class="drop" id="drop">Drop a CSV or Excel trial balance, a transaction spreadsheet, or a saved tax summary here.
  <div class="row"><label>Choose file<input id="file" type="file" accept=".csv,.xlsx,.json,text/csv,application/json"/></label>
  <button type="button" id="addRow">Add account by hand</button></div>
</div>
<table>
  <colgroup><col style="width:11%"/><col style="width:22%"/><col style="width:8%"/><col style="width:16%"/><col style="width:16%"/><col style="width:27%"/></colgroup>
  <thead><tr><th>Account</th><th>Name</th><th>Class</th><th class="num">Debit</th><th class="num">Credit</th><th>Tax category</th></tr></thead>
  <tbody id="mapBody"></tbody>
</table>
<div class="row">
  <button type="button" id="saveMap">Save mapping</button>
  <button type="button" class="primary" id="review">Review problems</button>
</div>
<div class="problems" id="problems">Import a spreadsheet or add accounts by hand to begin.</div>
<div class="formats" id="formats"></div>
<p id="status" class="muted" aria-live="polite"></p>
<script>${WORKSPACE_JS}</script>
</body></html>`;
}

/** Returns the workspace HTML document. */
export function workspaceHtml(): string {
  return workspaceHead() + workspaceIntro() + workspaceHeaderForm() + workspaceImportAndMap();
}
