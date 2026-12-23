#!/usr/bin/env python3
"""Make keywords-editor.html: a page for looking at and editing the keywords of every step, and for finding any function
of pandas, scikit-learn, Altair or Keras (from inventory.json) to list as a new step.

  python3 keywords/report.py

Open the page in any browser (it needs nothing else). For each step it shows the keywords students see, which
library parameter each feeds, and the library parameters that are not offered. You can rename a keyword, change
its meaning, add or remove one, move it up or down, and switch a step's pre-fill on or off. "Download keywords.json"
saves your changes; put that file in keywords/ (replacing the old one), then run  python3 keywords/apply.py.
The page only reads the data written into it here: it changes nothing until you do those two things.
"""
import json
from pathlib import Path

here = Path(__file__).resolve().parent
kw = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))
inv = json.loads((here / 'inventory.json').read_text(encoding='utf-8'))
books = json.loads((here / 'books.json').read_text(encoding='utf-8'))
# Data 8's own library (datascience) has its own names; the tool keeps the plain step names. Which step does each call stand for?
D8_STEP = {'where': 'Filter rows', 'select': 'Select columns', 'drop': 'Select columns', 'with_column': 'Add column',
           'with_columns': 'Add column', 'group': 'Group by', 'pivot': 'Pivot table', 'join': 'Merge', 'sort': 'Sort by',
           'read_table': 'Read data', 'show': 'Table'}
for _p in ('equal_to', 'not_equal_to', 'above', 'below', 'above_or_equal_to', 'below_or_equal_to', 'not_below', 'containing', 'contained_in'):
    D8_STEP[_p] = 'Filter rows'      # the condition inside where(...)
data = json.dumps({'kw': kw, 'inv': inv, 'books': books, 'd8': D8_STEP}, ensure_ascii=False).replace('</', '<\\/')

PAGE = r'''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Spec Deck keywords</title>
<style>
body{font:15px system-ui,sans-serif;max-width:68em;margin:1.5em auto;padding:0 1em;color:#222}
h2{margin:1.6em 0 .2em}table{border-collapse:collapse;width:100%;margin:.4em 0 .6em}
th,td{border:1px solid #ccc;padding:.25em .5em;text-align:left;vertical-align:middle}th{background:#f2f2f2;font-weight:600}
input[type=text]{width:100%;box-sizing:border-box;font:inherit;padding:.15em .3em;border:1px solid #bbb;border-radius:3px}
button{font:inherit;cursor:pointer;border:1px solid #999;background:#fff;border-radius:3px;padding:.1em .5em}button:disabled{opacity:.35;cursor:default}
button.main{background:#2d6cdf;color:#fff;border-color:#2d6cdf;padding:.35em 1em}
.hid td{color:#666}.lib{font-size:13px;color:#555}.pre{background:#f6f6f6;border:1px solid #ddd;padding:.4em .7em;white-space:pre;font:13px ui-monospace,monospace;border-radius:3px}
.warn{color:#b00020;font-size:13px}.lock{font-size:12px;color:#555}.bar{position:sticky;top:0;background:#fff;padding:.5em 0;border-bottom:1px solid #ddd;z-index:2}
.dim{color:#777;font-size:13px}code{background:#f4f4f4;padding:0 .25em}
#results .r{display:flex;gap:.8em;align-items:baseline;border-bottom:1px solid #eee;padding:.3em 0}#results .r b{min-width:22em;word-break:break-all}#results .r span{flex:1;color:#555;font-size:14px}
h2 input{font:inherit;font-weight:700;width:18em}
</style>
<div class="bar"><button class="main" id="dl">Download keywords.json</button> <span id="msg" class="warn"></span>
<span class="dim"> Put the file in <code>keywords/</code> (replace the old one), then run <code>python3 keywords/apply.py</code>.</span></div>
<h1>Spec Deck keywords</h1>
<p class="dim">Each step lists the keywords students see in its box, top to bottom. Library parameters you don't use are under "Not offered": press Add to offer one.
The two marked <b>read by the tool</b> must start with <code>input</code> or <code>output</code> (the tool's arrows and code order read them); what you put in parentheses after them is free.</p>
<div id="finder"><h2 style="margin-top:.6em">Find a function</h2>
<input type="text" id="q" placeholder="Search pandas, scikit-learn, Altair, Keras: merge, LinearRegression, mark_bar, Dense ..." style="width:70%">
<select id="lib"><option value="">all libraries</option><option>pandas</option><option>scikit-learn</option><option>altair</option><option>keras</option></select>
<div class="dim" id="count"></div><div id="results"></div></div>
<div id="cover"><h2 style="margin-top:1em">Book coverage</h2>
<p class="dim">Every function the two books call in their code cells. <b>Step</b>: already a step. <b>Same as a step</b>: Data 8's own name for something a plain step does.
<b>Can add</b>: in the inventory, one click makes it a step. <b>Missing</b>: not in the inventory yet (mostly drawing commands). <b>Not planned</b>: matplotlib and the like (charts are Altair here). <b>Python</b>: plain Python, no step needed.</p>
<label>Book <select id="bk"><option value="handbook">Python Data Science Handbook</option><option value="data8">Data 8</option></select></label>
<label style="margin-left:1em">Show <select id="bs"><option value="">everything</option><option value="step">Step</option><option value="same">Same as a step</option><option value="add">Can add</option><option value="missing">Missing</option><option value="not planned">Not planned</option><option value="python">Python</option></select></label>
<input type="text" id="bq" placeholder="filter by name" style="width:16em;margin-left:1em">
<div id="bsum" class="dim" style="margin:.5em 0"></div><div id="bres"></div></div>
<div id="app"></div>
<script>
const DATA = __DATA__;
const ROLES = {in: 'input', out: 'output'};
const INDEX = {}, ITEMS = [];
for (const [lib, v] of Object.entries(DATA.inv)) for (const i of v.items) { const it = {...i, lib, version: v.version}; INDEX[i.name] = it; ITEMS.push(it); }
let state = {};
for (const [name, op] of Object.entries(DATA.kw.operations))
  state[name] = {library: op.library, kind: op.kind, prefill: op.prefill, parent: op.parent, shown: op.keywords.map(k => ({...k}))};
const genOf = name => { const it = INDEX[state[name].library];
  return {library_version: it ? it.lib + ' ' + it.version : 'not in inventory', parameters: it ? it.params.map(p => ({name: p[0], default: p[1], doc: p[2]})) : []}; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const base = s => s.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase();
const used = (op) => new Set(state[op].shown.map(k => k.maps_to).filter(Boolean));
function problems() {
  const out = [];
  for (const [name, op] of Object.entries(state)) {
    const seen = new Set();
    op.shown.forEach(k => {
      const b = base(k.shown);
      if (!k.shown.trim()) out.push(`${name}: a keyword is empty`);
      if (seen.has(b) && b) out.push(`${name}: "${k.shown}" appears twice`); seen.add(b);
      if (/:/.test(k.shown)) out.push(`${name}: "${k.shown}" must not contain a colon (it is added for you)`);
      if (k.role && ROLES[k.role] !== b) out.push(`${name}: "${k.shown}" is read by the tool, so it must start with ${ROLES[k.role]}`);
      if (!k.role && (b === ROLES.in || b === ROLES.out)) out.push(`${name}: "${k.shown}" is a word the tool reads for arrows, so it cannot be used for something else`);
    });
    if (op.prefill && !op.shown.length && (DATA.kw.operations[name]?.keywords || []).length) out.push(`${name}: pre-fill is on but no keyword is shown`);   // a step born with no keywords is fine
  }
  return out;
}
function preview(name) {
  const o = state[name];
  return o.prefill ? o.shown.map(k => k.shown + ': ').join('\n') : '(no pre-filled lines for this step)';
}
function render() {
  const app = document.getElementById('app');
  app.innerHTML = Object.entries(state).map(([name, op]) => {
    const g = genOf(name), params = g.parameters, byName = Object.fromEntries(params.map(p => [p.name, p]));
    const u = used(name);
    const rows = op.shown.map((k, i) => {
      const p = byName[k.maps_to];
      return `<tr data-op="${esc(name)}" data-i="${i}"><td style="width:5.5em"><button data-act="up" ${i ? '' : 'disabled'}>▲</button> <button data-act="down" ${i < op.shown.length - 1 ? '' : 'disabled'}>▼</button></td>
        <td style="width:15em"><input type="text" data-f="shown" value="${esc(k.shown)}">${k.role ? '<div class="lock">read by the tool</div>' : ''}</td>
        <td style="width:9em">${k.maps_to ? esc(k.maps_to) : '<span class="dim">(Spec Deck idea)</span>'}</td>
        <td style="width:6em" class="lib">${p && p.default ? esc(p.default) : ''}</td>
        <td><input type="text" data-f="help" value="${esc(k.help)}"></td>
        <td style="width:5em"><button data-act="remove" ${k.role ? 'disabled title="the tool needs this one"' : ''}>Remove</button></td></tr>`;
    }).join('');
    const hidden = params.filter(p => !u.has(p.name)).map(p => `<tr class="hid" data-op="${esc(name)}" data-p="${esc(p.name)}"><td><button data-act="add">Add</button></td>
        <td>${esc(p.name)}</td><td class="lib">${esc(p.default || '')}</td><td colspan="3">${esc(p.doc)}</td></tr>`).join('');
    const head = op.custom ? `<h2 id="step-${esc(name)}"><input type="text" data-act="stepname" data-op="${esc(name)}" value="${esc(name)}"> <button data-act="dropstep" data-op="${esc(name)}">Remove this step</button></h2>` : `<h2>${esc(name)}</h2>`;
    const note = op.custom ? '<div class="dim">New step. It is listed in keywords.json when you download. To make it appear in Spec Deck\'s menu it also has to be added to a box type\'s list in prompts.json: ask Claude.</div>' : '';
    return `${head}${note}<div class="lib"><code>${esc(op.library)}</code> (${esc(g.library_version)})
      <label style="margin-left:1em">kind <select data-op="${esc(name)}" data-act="kind">${Object.keys(DATA.kw.kinds).map(k => `<option ${k === op.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label style="margin-left:1em"><input type="checkbox" data-op="${esc(name)}" data-act="prefill" ${op.prefill ? 'checked' : ''}> pre-fill these keywords in the box</label></div>
      <table><tr><th>Order</th><th>Shown in the box</th><th>Library parameter</th><th>Default</th><th>What it means</th><th></th></tr>${rows || '<tr><td colspan="6" class="dim">Nothing shown for this step.</td></tr>'}</table>
      <button data-op="${esc(name)}" data-act="idea">+ Add a keyword of my own</button>
      <div class="dim" style="margin:.5em 0 .2em">What the box starts with:</div><div class="pre" id="pre-${esc(name)}">${esc(preview(name))}</div>
      <details style="margin-top:.6em"><summary class="dim">Not offered: library parameters (${params.filter(p => !u.has(p.name)).length})</summary>
      <table><tr><th></th><th>Library parameter</th><th>Default</th><th colspan="3">Library description</th></tr>${hidden}</table></details>`;
  }).join('');
  check();
}
function check() {
  const p = problems();
  document.getElementById('msg').textContent = p.length ? p[0] + (p.length > 1 ? ` (and ${p.length - 1} more)` : '') : '';
  document.getElementById('dl').disabled = p.length > 0;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'addfn') { addStep(b.dataset.path); return; }
  if (b.dataset.act === 'dropstep') { delete state[b.dataset.op]; render(); return; }
  const tr = b.closest('tr'), opn = b.dataset.op || (tr && tr.dataset.op), act = b.dataset.act, op = state[opn];
  if (act === 'prefill') { op.prefill = b.checked; document.getElementById('pre-' + opn).textContent = preview(opn); check(); return; }
  const i = tr ? +tr.dataset.i : -1;
  if (act === 'up' && i > 0) [op.shown[i - 1], op.shown[i]] = [op.shown[i], op.shown[i - 1]];
  else if (act === 'down' && i < op.shown.length - 1) [op.shown[i + 1], op.shown[i]] = [op.shown[i], op.shown[i + 1]];
  else if (act === 'remove') op.shown.splice(i, 1);
  else if (act === 'add') { const p = genOf(opn).parameters.find(x => x.name === tr.dataset.p); op.shown.push({shown: p.name.replace(/^\*+/, ''), maps_to: p.name, help: p.doc || ''}); }
  else if (act === 'idea') op.shown.push({shown: 'new keyword', maps_to: null, help: ''});
  else return;
  render();
});
document.addEventListener('input', e => {
  const f = e.target.dataset.f, tr = e.target.closest('tr'); if (!f || !tr) return;
  state[tr.dataset.op].shown[+tr.dataset.i][f] = e.target.value;
  document.getElementById('pre-' + tr.dataset.op).textContent = preview(tr.dataset.op); check();
});
document.addEventListener('change', e => {
  if (e.target.dataset.act === 'kind') { state[e.target.dataset.op].kind = e.target.value; return; }
  if (e.target.dataset.act !== 'stepname') return;
  const old = e.target.dataset.op, nu = e.target.value.trim();
  if (!nu || (nu !== old && state[nu])) { e.target.value = old; return; }
  state = Object.fromEntries(Object.entries(state).map(([k, v]) => [k === old ? nu : k, v])); render();
});
// ----- finding a function -----
const lc = s => s.toLowerCase();
function search() {
  const q = lc(document.getElementById('q').value).trim().split(/\s+/).filter(Boolean), lib = document.getElementById('lib').value;
  const out = document.getElementById('results'), cnt = document.getElementById('count');
  if (!q.length) { out.innerHTML = ''; cnt.textContent = `${ITEMS.length} functions and classes to search.`; return; }
  const hits = ITEMS.filter(it => (!lib || it.lib === lib) && q.every(t => lc(it.name + ' ' + it.doc).includes(t)))
    .map(it => ({it, score: q.reduce((a, t) => a + (lc(it.name.split('.').pop()).startsWith(t) ? 3 : lc(it.name).includes(t) ? 2 : 0), 0)}))
    .sort((a, b) => b.score - a.score || a.it.name.length - b.it.name.length);
  cnt.textContent = `${hits.length} found` + (hits.length > 25 ? ', showing the first 25. Type more to narrow it.' : '.');
  out.innerHTML = hits.slice(0, 25).map(({it}) => `<div class="r"><b>${esc(it.name)}</b><span>${esc(it.doc)} (${it.params.length} parameters)</span>
    <button data-act="addfn" data-path="${esc(it.name)}">Add as a step</button></div>`).join('');
}
function addStep(path) {
  const it = INDEX[path];
  if (Object.values(state).some(o => o.library === path)) { document.getElementById('count').textContent = `${path} is already a step.`; return; }
  let name = it.name.split('.').pop().replace(/_/g, ' '); name = name[0].toUpperCase() + name.slice(1);
  if (state[name]) name += ' (' + it.lib + ')';
  state[name] = {library: path, kind: Object.keys(DATA.kw.kinds)[0], prefill: false, shown: [], custom: true};
  render(); cover();
  const h = document.getElementById('step-' + name); if (h) h.scrollIntoView();
}
document.getElementById('q').addEventListener('input', search);
document.getElementById('lib').addEventListener('change', search);
search();
// ----- book coverage -----
const stepFor = it => { const n = Object.keys(state).find(k => state[k].library === it.path); if (n) return n;
  return it.library === 'datascience' ? (DATA.d8[it.name.replace(/^.*\./, '')] || '') : ''; };
const cstatus = it => { const n = Object.keys(state).find(k => state[k].library === it.path);
  if (n) return 'step'; if (it.library === 'datascience' && DATA.d8[it.name.replace(/^.*\./, '')]) return 'same'; return it.status; };
function cover() {
  const bk = document.getElementById('bk').value, want = document.getElementById('bs').value, q = lc(document.getElementById('bq').value).trim();
  const rows = DATA.books.books[bk].map(it => ({it, st: cstatus(it)}));
  const tot = {}, dis = {}; rows.forEach(r => { tot[r.st] = (tot[r.st] || 0) + r.it.count; dis[r.st] = (dis[r.st] || 0) + 1; });
  const ord = ['step', 'same', 'add', 'missing', 'not planned', 'python'];
  document.getElementById('bsum').textContent = DATA.books.summary[bk].cells + ' code cells. ' + ord.filter(k => dis[k]).map(k => `${k}: ${dis[k]} names, ${tot[k]} calls`).join(' · ');
  const hits = rows.filter(r => (!want || r.st === want) && (!q || lc(r.it.name + ' ' + r.it.path).includes(q))).sort((a, b) => b.it.count - a.it.count);
  document.getElementById('bres').innerHTML = `<div class="dim">${hits.length} names` + (hits.length > 60 ? ', showing the first 60' : '') + '.</div><table><tr><th>Function</th><th>Calls</th><th>Status</th><th>Step</th><th>First seen in</th><th></th></tr>' +
    hits.slice(0, 60).map(({it, st}) => `<tr><td>${esc(it.name)}<div class="lib">${esc(it.path)}</div></td><td>${it.count}</td><td>${st === 'same' ? 'same as a step' : st}</td><td>${esc(stepFor(it))}</td><td class="lib">${esc(it.in)}</td>
      <td>${st === 'add' && INDEX[it.path] ? `<button data-act="addfn" data-path="${esc(it.path)}">Add as a step</button>` : ''}</td></tr>`).join('') + '</table>';
}
['bk', 'bs'].forEach(i => document.getElementById(i).addEventListener('change', cover)); document.getElementById('bq').addEventListener('input', cover);
cover();
function result() {
  const ops = {};
  for (const [name, op] of Object.entries(state)) ops[name] = {library: op.library, kind: op.kind, ...(op.parent ? {parent: op.parent} : {}), prefill: op.prefill,
    keywords: op.shown.map(k => { const o = {shown: k.shown.trim(), maps_to: k.maps_to ?? null, help: k.help}; if (k.role) o.role = k.role; if (k.value) o.value = k.value; return o; })};
  return JSON.stringify({_about: DATA.kw._about, kinds: DATA.kw.kinds, operations: ops}, null, 2) + '\n';
}
document.getElementById('dl').onclick = () => {
  if (problems().length) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([result()], {type: 'application/json'})); a.download = 'keywords.json'; a.click();
};
render();
</script>
'''
(here / 'keywords-editor.html').write_text(PAGE.replace('__DATA__', data), encoding='utf-8')
print('wrote keywords-editor.html')
