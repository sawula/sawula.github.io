const FILE_ID = (document.querySelector('meta[name=file-id]') || {}).content || 'web';
const KEY = FILE_ID === 'web' ? 'specdeck-v3' : 'specdeck-v4-' + FILE_ID;
{
  const bi = document.getElementById('buildInfo');
  if (bi)
    bi.textContent =
      'This file: build ' + ((document.querySelector('meta[name=build]') || {}).content || 'dev') + ' · save slot ' + FILE_ID;
}
const KIT = __PROMPTS__; // the prompts and Copy for AI wording come from prompts.json, put here by the build
const REQUEST = KIT.request.join('\n');
const CELL_REQUEST = KIT.cellRequest.join('\n');
const CHANGE_REQUEST = KIT.changeRequest.join('\n');
const BOX_REQUEST = KIT.boxRequest.join('\n');
const $ = (id) => document.getElementById(id);
// inside a notebook: the deck already shows live in the notebook, so the AI must not draw another picture of it
const IN_NB = window.parent !== window && new URLSearchParams(location.search).has('nb'); // the notebook cell adds ?nb=1
const forNotebook = (t) =>
  t
    .split('\n')
    .filter((l) => !l.startsWith('- DIAGRAM (SVG)'))
    .map((l) =>
      l.startsWith('- Make the first cell')
        ? '- My notebook is already open and its first cell already shows this deck. Do not draw a diagram or picture of the deck, do not change or remove that first cell, and add your cells after the ones already in my notebook.'
        : l.replace(' It is only useful for placing boxes in the diagram.', '')
    )
    .join('\n');
// Label -> color. The color is never stored: it always follows the label word.
const LABELS = KIT.labels;
const ALIAS = KIT.alias;
// Optional prompts for each type. "Add detail boxes" puts one small box per prompt inside the box; the answer is that box's text.
const PROMPTS = KIT.prompts;
const STARTERS = KIT.starters;
const showLab = (it) => (lab(it) === 'Detail' ? '' : lab(it) === 'Step' ? stepKindOf(it) || 'Step' : lab(it)); // Detail boxes are recognised by the AI header, so no chip is drawn on them
const kindKey = (it) => {
  const k = lab(it).toLowerCase();
  return ALIAS[k] || k;
};
const CHART_TYPES = KIT.chartTypes;
const SUB = KIT.sub || {};
const promptsFor = (it) => {
  const t = ((it && it.name) || '').trim().toLowerCase();
  if (lab(it) !== 'Detail' && SUB[t]) return SUB[t]; // a box named Transform, Fields, ... has its own short list
  let k = lab(it).toLowerCase();
  k = ALIAS[k] || k;
  const ps = PROMPTS[k];
  return ps
    ? ps.some((p) => p[0] === '>')
      ? ps
      : ps.concat(['Insight:'], k === 'data viz' ? CHART_TYPES.map((t) => 'Chart type=' + t) : [])
    : [];
};
// A prompt like "Chart type=Bar chart" makes a Detail box titled "Chart type" with the text already filled in.
const COMMON = KIT.common;
const pName = (p) => p.split('=')[0].replace(/^>/, '').split('|')[0].replace(/:$/, ''); // ">Title|Label" is a prompt that adds a box, not a detail
const pBox = (p) => p[0] === '>';
const OPTIONAL = new Set(KIT.optional || []); // prompts left out of "Add all" (still in the list)
const isOpt = (p, f) => OPTIONAL.has(pName(p).toLowerCase()) || (!!f && OPTIONAL.has(kindKey(f) + ':' + pName(p).toLowerCase())); // "kind:prompt" is optional only on boxes of that kind
// The kind of step a Step box is (DATA, PREPROCESS, ...), from the step its "do:" line names; '' until it has one.
const stepKindOf = (it) => {
  const m = /^do:[ \t]*(.+)$/im.exec((it && it.text) || '');
  return (m && KIT.stepKind[m[1].trim().toLowerCase()]) || '';
};
const colorOf = (it) => {
  let k = lab(it).toLowerCase();
  if (k === 'step') {
    const kind = stepKindOf(it);
    return kind ? KIT.kinds[kind] : '#e9edf2'; // a Step is coloured by its kind; a new one with no "do:" yet is grey
  }
  k = ALIAS[k] || k;
  const m = LABELS.find((x) => x[0].toLowerCase() === k);
  return m ? m[1] : '';
};
const lab = (it) => ((it && it.label) || '').trim();
const cap = (w) => {
  w = String(w || '').trim();
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : '';
};
const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plural = (k, w) => k + ' ' + (k === 1 ? w : w === 'box' ? 'boxes' : w + 's');
let uid = 0;
const nid = () => 'i' + Date.now().toString(36) + uid++;

const state = { lib: [], ix: -1, sel: null, barOn: false, v: { x: 40, y: 40, k: 1 }, hist: [], fut: [], tab: 'edit', burgers: false };
const deck = () => state.lib[state.ix];
