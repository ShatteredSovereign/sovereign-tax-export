/**
 * Styles for the Tax Export CPA workspace.
 */

function token(name: string, value: string): string {
  return "--" + name + ":" + value;
}

function darkTokens(): string {
  return [
    token("bg", "#0c1c30"),
    token("panel", "#0f2238"),
    token("line", "#24415f"),
    token("text", "#f4efe4"),
    token("muted", "#d9d0bf"),
    token("gold", "#d4af37"),
    token("link", "#7dd3fc"),
    token("input", "#13283f"),
    token("danger", "#fecaca"),
    token("on-gold", "#0c1c30"),
  ].join(";");
}

function lightTokens(): string {
  return [
    token("bg", "#f6f1e7"),
    token("panel", "#fff"),
    token("line", "#c9b89a"),
    token("text", "#1c1917"),
    token("muted", "#44403c"),
    token("gold", "#8a6d1b"),
    token("link", "#1d4ed8"),
    token("input", "#fff"),
    token("danger", "#991b1b"),
    token("on-gold", "#fffaf0"),
  ].join(";");
}

/** Returns the workspace stylesheet. */
export function workspaceCss(): string {
  return `
:root{color-scheme:dark light;` + darkTokens() + `}
html[data-theme="light"],body.light{` + lightTokens() + `}
@media (prefers-color-scheme:light){:root:not([data-theme="dark"]){` + lightTokens() + `}}
html[data-theme="light"]{scrollbar-color:#c9b89a #f6f1e7}
html[data-theme="light"]::-webkit-scrollbar,html[data-theme="light"] *::-webkit-scrollbar{width:11px;height:11px;background:#f6f1e7}
html[data-theme="light"]::-webkit-scrollbar-thumb,html[data-theme="light"] *::-webkit-scrollbar-thumb{background:#c9b89a;border:2px solid #f6f1e7;border-radius:6px}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font:15px/1.4 "Segoe UI",sans-serif}
body{padding:16px}
h1{margin:0 0 6px;font-size:22px}
h2{margin:0 0 8px;font-size:17px}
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
.num,td.num input,th.num,tfoot td.num{text-align:right!important;font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;white-space:nowrap}
.problems{margin:10px 0;padding:10px;border:1px solid var(--line);border-radius:8px}
.problems .error{color:var(--danger)}
.formats{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin:12px 0}
.formats:not(:has(button)){display:block}
.formats button{width:100%;text-align:left;min-height:44px}
.cat-full{display:block;margin-top:4px;color:var(--muted);font-size:12px;white-space:normal}
.panel{margin:12px 0;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--panel)}
#status{margin:8px 0 0}
#schedules div{margin:4px 0}
@media (max-width:1024px){body{padding:12px} table{font-size:13px} .formats{grid-template-columns:repeat(auto-fill,minmax(180px,1fr))} .cat-full{font-size:12px}}
`;
}
