// ---------- bridge: when this page sits inside another page (a notebook cell), keep that page's copy of the decks current ----------
const embedded = window.parent !== window;
let lastSent = null,
  live = false;
function allText() {
  return state.lib.map((d) => toText(d, { layout: true })).join('\n\n\n');
}
function bridgeOut() {
  if (!embedded || !live || !state.lib) return;
  try {
    const t = allText();
    if (t !== lastSent) {
      lastSent = t;
      window.parent.postMessage({ specdeck: 'decks', text: t }, '*');
    }
  } catch {
    /* not available here: carry on */
  }
}
window.addEventListener('message', (e) => {
  const m = e.data;
  if (!m || m.specdeck !== 'load' || typeof m.text !== 'string') return;
  if (!m.text.trim()) {
    live = true;
    bridgeOut();
    return;
  }
  try {
    const lib = parseText(m.text).map(deckFromParsed);
    if (!lib.length) return;
    live = true;
    state.lib = lib;
    lastSent = m.text;
    state.ix = -1;
    state.sel = null;
    save();
    if (lib.length === 1) openDeck(0);
    else showView();
  } catch {
    /* not available here: carry on */
  }
});
