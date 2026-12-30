/**
 * Browser script for mapping, review, and downloads on the Tax Export workspace.
 */

function joinScript(parts: readonly string[]): string {
  return parts.join("\n");
}

function scriptOpen(): string {
  return "const state = { workspace: null };";
}

/** Core workspace browser script. */
export const WORKSPACE_JS_CORE = joinScript([scriptOpen(), `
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
  return {
    taxYear: $("year").value,
    entityType: $("entity").value,
    entityName: $("entityName").value,
    accounts: readAccounts(),
    dispositions: readDispositions(),
    k1Partners: readK1(),
    form990: readForm990(),
    form1041: readForm1041()
  };
}
function clearReview(){
  $("problems").textContent = "Review the mapped accounts to see problems and export formats.";
  $("formats").replaceChildren();
  $("formats").style.display = "block";
  $("schedules").replaceChildren();
  $("schedules").hidden = true;
  $("k1Download").hidden = true;
  $("status").textContent = "";
  const steps = document.querySelectorAll(".steps span");
  const on = document.querySelectorAll("#mapBody tr").length ? 1 : 0;
  steps.forEach((el, i) => el.classList.toggle("on", i === on));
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
function classOptions(selected){
  const labels = [["A","Asset"],["L","Liability"],["E","Equity"],["R","Revenue"],["X","Expense"]];
  return labels.map((pair) => '<option value="'+pair[0]+'"'+(pair[0]===selected?' selected':'')+'>'+pair[1]+'</option>').join("");
}
function centsToDollar(cents){
  const n = BigInt(cents || "0");
  const sign = n < 0n ? "-" : "";
  const abs = n < 0n ? -n : n;
  const whole = (abs / 100n).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");
  return sign + whole + "." + (abs % 100n).toString().padStart(2,"0");
}
function parseShownDollar(text){
  const cleaned = String(text || "0").replace(/[$,\\s]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return 0n;
  const neg = cleaned.startsWith("(") || cleaned.startsWith("-") || cleaned.endsWith("-");
  const parts = cleaned.replace(/[()\\-]/g, "").split(".");
  const cents = BigInt(parts[0] || "0") * 100n + BigInt(((parts[1] || "") + "00").slice(0, 2));
  return neg ? -cents : cents;
}
function updateTotals(){
  let debit = 0n, credit = 0n;
  for (const tr of document.querySelectorAll("#mapBody tr")) {
    debit += parseShownDollar(tr.querySelector(".debit").value);
    credit += parseShownDollar(tr.querySelector(".credit").value);
  }
  $("debitTotal").textContent = centsToDollar(debit.toString());
  $("creditTotal").textContent = centsToDollar(credit.toString());
}
function bindRow(tr){
  tr.querySelector(".remove").onclick = () => { tr.remove(); updateTotals(); clearReview(); };
  tr.querySelector(".cat").onchange = () => { tr.querySelector(".cat-full").textContent = tr.querySelector(".cat").selectedOptions[0]?.textContent || ""; clearReview(); };
  tr.querySelectorAll("input,select").forEach((el) => el.addEventListener("input", () => { updateTotals(); clearReview(); }));
}
function renderAccounts(ws){
  const body = $("mapBody");
  body.replaceChildren();
  for (const acct of ws.accounts) {
    const tr = document.createElement("tr");
    tr.innerHTML = '<td><input class="acct" value=""></td><td><input class="name" value=""></td><td><select class="cls"></select></td><td class="num"><input class="debit" inputmode="decimal"></td><td class="num"><input class="credit" inputmode="decimal"></td><td><select class="cat"></select><span class="cat-full"></span></td><td><button type="button" class="remove">Remove</button></td>';
    tr.querySelector(".acct").value = acct.accountNumber;
    tr.querySelector(".name").value = acct.accountName;
    tr.querySelector(".cls").innerHTML = classOptions(acct.accountClass);
    tr.querySelector(".debit").value = centsToDollar(acct.debitCents);
    tr.querySelector(".credit").value = centsToDollar(acct.creditCents);
    tr.querySelector(".cat").innerHTML = optionList(ws.taxonomy, acct.category);
    tr.querySelector(".cat-full").textContent = tr.querySelector(".cat").selectedOptions[0]?.textContent || "";
    bindRow(tr);
    body.appendChild(tr);
  }
  updateTotals();
}
function addBlankRow(){
  const body = $("mapBody");
  const tr = document.createElement("tr");
  tr.innerHTML = '<td><input class="acct" value=""></td><td><input class="name" value=""></td><td><select class="cls"></select></td><td class="num"><input class="debit" inputmode="decimal" value="0.00"></td><td class="num"><input class="credit" inputmode="decimal" value="0.00"></td><td><select class="cat"></select><span class="cat-full"></span></td><td><button type="button" class="remove">Remove</button></td>';
  tr.querySelector(".cls").innerHTML = classOptions("X");
  tr.querySelector(".cat").innerHTML = optionList(state.workspace ? state.workspace.taxonomy : [], "");
  bindRow(tr);
  body.appendChild(tr);
  updateTotals();
  clearReview();
}
`]);

function coreReady(): boolean {
  return WORKSPACE_JS_CORE.includes("updateTotals");
}

function coreHasRemove(): boolean {
  return WORKSPACE_JS_CORE.includes("Remove");
}

function coreHasClassNames(): boolean {
  return WORKSPACE_JS_CORE.includes("Asset") && WORKSPACE_JS_CORE.includes("Expense");
}

/** True when the core workspace script includes debit and credit totals. */
export function workspaceCoreHasTotals(): boolean {
  return coreReady() && coreHasRemove() && coreHasClassNames() && WORKSPACE_JS_CORE.includes("debitTotal");
}
