// ================= persistence + history =================
function save() {
  bridgeOut();
  // inside a notebook the notebook is the only home for the decks: browser storage is not read or written
  if (IN_NB) {
    const n = $('savedNote');
    if (n) n.textContent = 'Kept in this notebook · save the notebook';
    return;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(state.lib));
    const n = $('savedNote');
    if (n)
      n.textContent = 'Saved in this browser only · ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    /* not available here: carry on */
  }
}
function loadLib() {
  if (IN_NB) return seedDecks();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(s) && s.length && s.every((d) => Array.isArray(d.items))) {
      s.forEach((d) => {
        migrateDeck(d);
        settle(d);
      });
      return s;
    }
  } catch {
    /* not available here: carry on */
  }
  return seedDecks();
}
const fromB64 = (s) => decodeURIComponent(escape(atob(s)));
const toB64 = (s) => btoa(unescape(encodeURIComponent(s)));
function seedDecks() {
  const el = $('seed');
  let t = el.textContent;
  if (el.dataset.b64) t = fromB64(t.trim());
  return t.trim() ? parseText(t).map(deckFromParsed) : [];
}
const snap = () => JSON.stringify(deck());
function pushHist(before) {
  state.hist.push(before);
  if (state.hist.length > 100) state.hist.shift();
  state.fut = [];
  syncUndo();
}
function syncUndo() {
  $('undo').disabled = !state.hist.length;
  $('redo').disabled = !state.fut.length;
}
function restore(json) {
  state.lib[state.ix] = JSON.parse(json);
  if (state.sel && !exists(state.sel)) state.sel = null;
  save();
  renderAll();
}
function undo() {
  if (!state.hist.length) return;
  state.fut.push(snap());
  restore(state.hist.pop());
  syncUndo();
}
function redo() {
  if (!state.fut.length) return;
  state.hist.push(snap());
  restore(state.fut.pop());
  syncUndo();
}
function commit(fn) {
  const b = snap();
  fn();
  pushHist(b);
  save();
  renderAll();
}
function exists(s) {
  const d = deck();
  if (!s) return false;
  if (s.kind === 'link') return d.links.some((l) => l.a + '>' + l.b === s.key);
  return d.items.some((i) => i.id === s.id);
}
const byId = (id) => deck().items.find((i) => i.id === id);
