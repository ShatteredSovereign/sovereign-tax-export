/**
 * Browser script for capital sales, K-1 partners, and Form 990/1041 fields.
 */

function extrasHasDownload(): boolean {
  return WORKSPACE_JS_EXTRAS.includes("downloadK1");
}

function extrasHasReviewClear(): boolean {
  return WORKSPACE_JS_EXTRAS.includes("clearReview");
}

/** Extra workspace browser script. */
export const WORKSPACE_JS_EXTRAS = `
function moneyOrBlank(cents){ return cents ? centsToDollar(cents) : ""; }
function shownPercent(value){
  const text = String(value || "");
  if (!text) return "";
  return text.includes(".") ? text : text + ".00";
}
function renderDispositions(rows){
  const body = $("dispBody");
  body.replaceChildren();
  for (const row of rows || []) addDisposition(row);
}
function addDisposition(row){
  const tr = document.createElement("tr");
  tr.innerHTML = '<td><input class="desc"></td><td><input class="acq" placeholder="YYYY-MM-DD"></td><td><input class="sold" placeholder="YYYY-MM-DD"></td><td><select class="term"><option value="short-term">Short-term</option><option value="long-term">Long-term</option></select></td><td class="num"><input class="proceeds" inputmode="decimal"></td><td class="num"><input class="basis" inputmode="decimal"></td><td><button type="button" class="remove">Remove</button></td>';
  if (row) {
    tr.querySelector(".desc").value = row.description || "";
    tr.querySelector(".acq").value = row.dateAcquired || "";
    tr.querySelector(".sold").value = row.dateSold || "";
    tr.querySelector(".term").value = row.term || "short-term";
    tr.querySelector(".proceeds").value = moneyOrBlank(row.proceedsCents);
    tr.querySelector(".basis").value = moneyOrBlank(row.costBasisCents);
  }
  tr.querySelector(".remove").onclick = () => { tr.remove(); clearReview(); };
  tr.querySelectorAll("input,select").forEach((el) => el.addEventListener("input", clearReview));
  $("dispBody").appendChild(tr);
}
function renderK1(rows){
  const body = $("k1Body");
  body.replaceChildren();
  for (const row of rows || []) addK1(row);
}
function addK1(row){
  const tr = document.createElement("tr");
  tr.innerHTML = '<td><input class="k1name"></td><td class="num"><input class="k1pct" inputmode="decimal"></td><td class="num"><input class="k1inc" inputmode="decimal"></td><td class="num"><input class="k1dist" inputmode="decimal"></td><td class="num"><input class="k1gp" inputmode="decimal"></td><td><button type="button" class="remove">Remove</button></td>';
  if (row) {
    tr.querySelector(".k1name").value = row.recipientName || "";
    tr.querySelector(".k1pct").value = shownPercent(row.ownershipPercent);
    tr.querySelector(".k1inc").value = moneyOrBlank(row.ordinaryBusinessIncomeCents);
    tr.querySelector(".k1dist").value = moneyOrBlank(row.distributionsCents);
    tr.querySelector(".k1gp").value = moneyOrBlank(row.guaranteedPaymentsCents);
  }
  tr.querySelector(".remove").onclick = () => { tr.remove(); clearReview(); };
  tr.querySelectorAll("input").forEach((el) => el.addEventListener("input", clearReview));
  $("k1Body").appendChild(tr);
}
function fillForm990(form){
  $("f990program").value = form ? centsToDollar(form.programServicesCents) : "";
  $("f990mgmt").value = form ? centsToDollar(form.managementGeneralCents) : "";
  $("f990fund").value = form ? centsToDollar(form.fundraisingCents) : "";
  $("f990without").value = form ? centsToDollar(form.netAssetsWithoutDonorRestrictionsCents) : "";
  $("f990with").value = form ? centsToDollar(form.netAssetsWithDonorRestrictionsCents) : "";
}
function fillForm1041(form){
  $("f1041kind").value = form ? form.entityKind : "complex-trust";
  $("f1041income").value = form ? centsToDollar(form.adjustedTotalIncomeCents) : "";
  $("f1041exempt").value = form ? centsToDollar(form.adjustedTaxExemptInterestCents) : "";
  $("f1041d").value = form ? centsToDollar(form.scheduleDNetGainCents) : "";
  $("f1041a").value = form ? centsToDollar(form.scheduleALine4Cents) : "";
  $("f1041gain").value = form ? centsToDollar(form.capitalGainsOnScheduleACents) : "";
  $("f1041loss").value = form ? centsToDollar(form.capitalLossAdjustmentCents) : "";
  $("f1041gainadj").value = form ? centsToDollar(form.capitalGainAdjustmentCents) : "";
}
function showPanels(ws){
  $("k1Panel").hidden = !["1065","1120s","1041"].includes(ws.entityType);
  $("f990Panel").hidden = ws.entityType !== "990";
  $("f1041Panel").hidden = ws.entityType !== "1041";
  $("k1Download").hidden = !ws.k1Ready;
}
function renderExtras(ws){
  renderDispositions(ws.dispositions);
  renderK1(ws.k1Partners);
  fillForm990(ws.form990);
  fillForm1041(ws.form1041);
  showPanels(ws);
}
function renderProblems(ws){
  const box = $("problems");
  if (!ws.problems.length && ws.ready) { box.textContent = "No problems found. You can download an export."; return; }
  if (!ws.problems.length) { box.textContent = "Review the mapped accounts to see problems and export formats."; return; }
  box.replaceChildren(...ws.problems.map((p) => { const d = document.createElement("div"); d.className = p.severity; d.textContent = p.message; return d; }));
}
function renderFormats(ws){
  const box = $("formats");
  box.replaceChildren();
  if (!ws.formats.length) { box.style.display = "block"; box.textContent = "Review the mapped accounts to see export formats that can produce a file."; return; }
  box.style.display = "grid";
  for (const fmt of ws.formats) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = fmt.format === "txf" ? "Download Tax Exchange Format" : "Download " + fmt.software + " " + fmt.fileType;
    btn.onclick = () => downloadFormat(fmt.format);
    box.appendChild(btn);
  }
}
function renderSchedules(ws){
  const box = $("schedules");
  box.replaceChildren();
  if (!ws.schedules || !ws.schedules.length) { box.hidden = true; return; }
  box.hidden = false;
  for (const row of ws.schedules) {
    const line = document.createElement("div");
    line.textContent = "Schedule " + row.schedule + ": " + row.label + " " + centsToDollar(parseShownDollar(row.amount).toString());
    box.appendChild(line);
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
  renderExtras(ws);
  renderProblems(ws);
  renderFormats(ws);
  renderSchedules(ws);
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
function startDownload(path){
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = path;
  document.body.appendChild(frame);
}
async function downloadFormat(format){
  await saveAccounts();
  const reviewed = await fetch("/api/review", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify(headerPayload()) }).then((r) => r.json());
  render(reviewed.workspace);
  if (!reviewed.ok) { setStatus(reviewed.error || "Fix the problems listed below."); return; }
  const data = await api("/api/export", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify({ format }) });
  startDownload(data.download);
  setStatus("Download started for " + data.fileName + ".");
}
async function downloadK1(){
  await saveAccounts();
  const reviewed = await fetch("/api/review", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify(headerPayload()) }).then((r) => r.json());
  render(reviewed.workspace);
  const data = await api("/api/k1-export", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify(headerPayload()) });
  render(reviewed.workspace);
  startDownload(data.download);
  setStatus("Download started for " + data.fileName + ".");
}
function readDispositions(){
  return [...document.querySelectorAll("#dispBody tr")].map((tr) => ({
    description: tr.querySelector(".desc").value,
    dateAcquired: tr.querySelector(".acq").value,
    dateSold: tr.querySelector(".sold").value,
    term: tr.querySelector(".term").value,
    proceeds: tr.querySelector(".proceeds").value,
    costBasis: tr.querySelector(".basis").value
  }));
}
function readK1(){
  return [...document.querySelectorAll("#k1Body tr")].map((tr) => ({
    recipientName: tr.querySelector(".k1name").value,
    ownershipPercent: tr.querySelector(".k1pct").value,
    ordinaryIncome: tr.querySelector(".k1inc").value,
    distributions: tr.querySelector(".k1dist").value,
    guaranteedPayments: tr.querySelector(".k1gp").value
  }));
}
function readForm990(){
  return {
    programServices: $("f990program").value,
    managementGeneral: $("f990mgmt").value,
    fundraising: $("f990fund").value,
    netAssetsWithoutDonorRestrictions: $("f990without").value,
    netAssetsWithDonorRestrictions: $("f990with").value
  };
}
function readForm1041(){
  return {
    entityKind: $("f1041kind").value,
    adjustedTotalIncome: $("f1041income").value,
    adjustedTaxExemptInterest: $("f1041exempt").value,
    scheduleDNetGain: $("f1041d").value,
    scheduleALine4: $("f1041a").value,
    capitalGainsOnScheduleA: $("f1041gain").value,
    capitalLossAdjustment: $("f1041loss").value,
    capitalGainAdjustment: $("f1041gainadj").value
  };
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
  $("addDisp").onclick = () => { addDisposition(); clearReview(); };
  $("addK1").onclick = () => { addK1(); clearReview(); };
  $("saveMap").onclick = () => saveAccounts().catch((err) => setStatus(err.message));
  $("review").onclick = () => reviewNow().catch((err) => setStatus(err.message));
  $("k1Download").onclick = () => downloadK1().catch((err) => setStatus(err.message));
  $("year").onchange = $("entity").onchange = () => { clearReview(); saveAccounts().catch((err) => setStatus(err.message)); };
  $("entityName").addEventListener("input", clearReview);
  document.querySelectorAll("#f990Panel input, #f1041Panel input, #f1041Panel select").forEach((el) => el.addEventListener("input", clearReview));
  try { await refresh(); } catch (err) { setStatus(err.message); }
});
`;

function extrasHasSales(): boolean {
  return WORKSPACE_JS_EXTRAS.includes("addDisp") && WORKSPACE_JS_EXTRAS.includes("dispBody");
}

function extrasHasForms(): boolean {
  return WORKSPACE_JS_EXTRAS.includes("f990program") && WORKSPACE_JS_EXTRAS.includes("f1041income");
}

/** True when the extras script can download a K-1 package and clear a stale review. */
export function workspaceExtrasReady(): boolean {
  return extrasHasDownload() && extrasHasReviewClear() && extrasHasSales() && extrasHasForms();
}
