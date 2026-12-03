// ================= text + AI panes =================
// The notebook's "My spec deck" cell: always the full deck, with positions and arrows, so the notebook can be loaded back.
const deckCellBlock = (d) =>
  '\n\nMY SPEC DECK CELL\nSTART\n## My spec deck\n\nDeck saved: ' +
  new Date().toISOString() +
  '\n\n```specdeck\n' +
  toText(d, { layout: true }) +
  '\n```\nEND';
// Where the notebook will run: picked at copy time, remembered in this browser, never stored in the deck.
const RUN_KEY = 'specdeck-runin';
const runTarget = (kind) => {
  const t = KIT.targets[$('runin').value] || KIT.targets.colab;
  return t.all.concat(t[kind]).join('\n') + '\n\n';
};
function showRunRow() {
  const m = $('mode').value,
    used = m === 'cell' || m === 'change' || (m !== 'json' && $('hdr').checked);
  $('runin').disabled = !used;
  $('runRow').style.opacity = used ? 1 : 0.45;
}
function exportText(how) {
  const d = deck(),
    mode = how || $('mode').value;
  if (mode === 'json') return JSON.stringify(d, null, 2);
  const lay = $('lay').checked;
  let o = { layout: lay, dropEmpty: $('hdr').checked, noFolder: true };
  if (mode === 'titles') o.state = (n) => (n.children.length ? 'expand' : 'title');
  let target = null;
  const isCell = mode === 'cell' || mode === 'change' || mode === 'box';
  if (mode === 'selection' || isCell) {
    const sid = state.sel && state.sel.kind !== 'link' ? state.sel.id : null,
      sit = sid && byId(sid);
    const fr = sit
      ? isCell
        ? lab(sit) === 'Detail' && sit.parent
          ? byId(sit.parent)
          : sit
        : sit.kind === 'frame'
          ? sit
          : sit.parent
            ? byId(sit.parent)
            : null
      : null;
    if (fr) {
      target = fr;
      const m = mapOf(d),
        anc = new Set();
      let q = fr.parent;
      while (q) {
        anc.add(q);
        q = m.get(q) && m.get(q).parent;
      }
      const under = (it) => {
        let p = it.id === fr.id ? it.id : it.parent;
        while (p) {
          if (p === fr.id) return true;
          p = m.get(p) && m.get(p).parent;
        }
        return false;
      };
      o.state = (n) =>
        n.children.length ? (under(n.it) ? 'full' : anc.has(n.it.id) ? 'expand' : 'collapse') : under(n.it) ? 'full' : 'title';
    }
  }
  if (isCell) {
    o.layout = false;
    o.dropEmpty = true;
    if (!o.state)
      return mode === 'change'
        ? 'Select the box whose cell you want to change. This will then hold a request to change that one cell in the notebook you already have open.'
        : 'Select a box on the canvas first. This will then hold a request for just that box, to add to the notebook you already have open.';
    const vars = (mode === 'box' ? d.vars || '' : $('vars').value || '').trim(),
      vl = vars ? '\n\nMY VARIABLES (names already in my notebook): ' + vars : '',
      dk = '\n\nDECK (this box in full, the others only for context)\n' + toText(d, o);
    const dc = deckCellBlock(d);
    if (mode === 'change')
      return (
        runTarget('cell') +
        CHANGE_REQUEST +
        '\n\nTHE BOX WHOSE CELL TO CHANGE: ' +
        target.name +
        vl +
        '\n\nTHE CELL AS IT IS NOW (paste the code between the lines):\n-----\n[paste the cell here]\n-----\n\nWHAT TO CHANGE:\n[say in a sentence or two what is wrong or what you want]' +
        dk +
        dc
      );
    return (
      runTarget('cell') +
      (mode === 'box' ? BOX_REQUEST : CELL_REQUEST) +
      '\n\nTHE BOX TO WRITE A CELL FOR: ' +
      target.name +
      vl +
      dk +
      dc
    );
  }
  const notes = $('hdr').checked ? layoutNotes(d) : '';
  const svg = $('hdr').checked && !IN_NB ? deckSVG(d) : '';
  return (
    ($('hdr').checked
      ? runTarget('notebook') +
        (IN_NB ? forNotebook(REQUEST) : REQUEST) +
        '\n\n' +
        (notes ? 'LAYOUT (how the boxes are arranged on my canvas)\n' + notes + '\n\n' : '')
      : '') +
    toText(d, o) +
    ($('hdr').checked ? deckCellBlock(d) : '') +
    (svg ? '\n\nDIAGRAM (SVG)\n' + svg : '')
  );
}
let outEdited = false;
function refreshText() {
  if (state.ix < 0) return;
  if (state.tab === 'text') {
    $('txt').value = toText(deck(), { layout: true });
    if (document.activeElement !== $('f-ddesc')) $('f-ddesc').value = deck().desc || '';
  }
  if (state.tab === 'ai' && document.activeElement !== $('vars')) $('vars').value = deck().vars || '';
  if (state.tab === 'ai' && !outEdited) {
    $('out').value = exportText();
    $('status').textContent = '';
  }
}
async function copyOut(text, statusEl, ta) {
  try {
    await navigator.clipboard.writeText(text);
    statusEl.textContent = 'Copied.';
  } catch {
    try {
      ta.focus();
      ta.select();
      document.execCommand('copy');
      statusEl.textContent = 'Copied.';
    } catch {
      statusEl.textContent = 'Select the text and press Ctrl/Cmd+C.';
    }
  }
}
const fresh = () => {
  outEdited = false;
  refreshText();
};
$('out').addEventListener('input', () => {
  outEdited = true;
  $('status').textContent = 'Edited. Changing an option above starts over from the original text.';
});
$('mode').onchange = () => {
  const c = $('mode').value === 'cell' || $('mode').value === 'change';
  ['hdr', 'lay'].forEach((k) => {
    $(k).disabled = c;
    $(k).parentNode.style.opacity = c ? 0.45 : 1;
  });
  $('varsRow').style.display = c ? '' : 'none';
  showRunRow();
  fresh();
};
$('vars').addEventListener('input', (e) => {
  const v = e.target.value.trim();
  if (state.ix >= 0) {
    if (v) deck().vars = v;
    else delete deck().vars;
    save();
  }
  fresh();
});
$('lay').onchange = fresh;
$('hdr').onchange = () => {
  if ($('hdr').checked) $('lay').checked = true;
  showRunRow();
  fresh();
};
$('runin').onchange = () => {
  try {
    localStorage.setItem(RUN_KEY, $('runin').value);
  } catch {
    /* not available here: carry on */
  }
  fresh();
};
try {
  const saved = localStorage.getItem(RUN_KEY);
  if (KIT.targets[saved]) $('runin').value = saved;
} catch {
  /* not available here: carry on */
}
$('copy').onclick = () => {
  if (!outEdited) $('out').value = exportText();
  $('out').select();
  copyOut($('out').value, $('status'), $('out'));
};
// "Copy box for AI": no window. Only if the browser refuses the clipboard is the text shown to copy by hand.
let codeTimer;
async function codeBox() {
  const btn = $('code'),
    text = exportText('box');
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand('copy');
    } catch {
      /* not available here: carry on */
    }
    ta.remove();
  }
  if (!ok) {
    outEdited = true;
    openDlg('ai');
    $('out').value = text;
    $('out').select();
    $('status').textContent = 'Select the text and press Ctrl/Cmd+C.';
    return;
  }
  clearTimeout(codeTimer);
  btn.textContent = 'Copied: paste into your AI';
  codeTimer = setTimeout(() => {
    btn.textContent = 'Copy box for AI';
  }, 4000);
}
$('toAI').onclick = () => {
  outEdited = false;
  openDlg('ai');
  $('out').value = exportText();
  $('out').select();
  copyOut($('out').value, $('status'), $('out'));
};

const FENCE = /```specdeck[^\n]*\n([\s\S]*?)\n```/;
function decksFromAny(raw) {
  const s = String(raw).trim();
  if (s[0] === '{' || s[0] === '[') {
    const o = JSON.parse(s);
    if (o && Array.isArray(o.cells)) {
      const found = [];
      o.cells.forEach((c) => {
        const src = Array.isArray(c.source) ? c.source.join('') : String(c.source || '');
        const m = src.match(FENCE);
        if (m) found.push(...parseText(m[1]));
      });
      if (!found.length) throw new Error('This notebook has no ```specdeck block.');
      return found;
    }
    return Array.isArray(o) ? o : Array.isArray(o.decks) ? o.decks : [o];
  }
  const m = s.match(FENCE);
  return parseText(m ? m[1] : s);
}
function tmsg(m, bad) {
  const e = $('tstatus');
  e.className = 'status' + (bad ? ' err' : '');
  e.textContent = m;
}
function addDecks(list) {
  if (!list.length) throw new Error('Nothing to add.');
  let first = -1;
  list.map(normalizeDeck).forEach((d) => {
    if (!d.name) throw new Error('A deck needs a name.');
    const k = state.lib.findIndex((x) => x.name === d.name);
    if (k >= 0) {
      state.lib[k] = d;
      if (first < 0) first = k;
    } else {
      state.lib.push(d);
      if (first < 0) first = state.lib.length - 1;
    }
  });
  save();
  openDeck(first);
  return list.length;
}
function readFile(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const n = addDecks(decksFromAny(r.result));
      tmsg('Added ' + plural(n, 'deck') + ' from ' + file.name + '.');
    } catch (e) {
      alert0(file.name + ': ' + e.message);
    }
  };
  r.readAsText(file);
}
function alert0(m) {
  if (state.ix >= 0) {
    openDlg('text');
    tmsg(m, true);
  } else {
    const p = document.querySelector('#homeView p');
    p.textContent = m;
    p.style.color = '#a12626';
  }
}
$('file').onchange = (e) => {
  if (e.target.files[0]) readFile(e.target.files[0]);
  e.target.value = '';
  $('menu').open = false;
};
let dragN = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragN++;
  $('drop').style.display = 'flex';
});
window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  if (--dragN <= 0) {
    dragN = 0;
    $('drop').style.display = 'none';
  }
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragN = 0;
  $('drop').style.display = 'none';
  if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
});
$('repl').onclick = () => {
  try {
    const list = decksFromAny($('txt').value);
    if (list.length !== 1) throw new Error('The text holds ' + list.length + ' decks. Use "Add as new deck" instead.');
    const nd = normalizeDeck(list[0]);
    const b = snap();
    state.lib[state.ix] = nd;
    pushHist(b);
    state.sel = null;
    save();
    renderAll();
    fit();
    tmsg('Replaced.');
  } catch (e) {
    tmsg('Could not apply: ' + e.message, true);
  }
};
// Import: other copies of this app, opened from disk in the same browser, keep their decks in the same browser storage under their own slot.
$('impBtn').onclick = () => {
  const box = $('impList');
  if (box.dataset.open) {
    box.innerHTML = '';
    delete box.dataset.open;
    return;
  }
  box.dataset.open = '1';
  const found = [],
    seen = new Set(state.lib.map((d) => JSON.stringify(d.items.map((i) => [i.name, i.label, i.text, i.parent]))));
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!/^specdeck-v[34]/.test(k) || k === KEY) continue;
      let arr;
      try {
        arr = JSON.parse(localStorage.getItem(k));
      } catch {
        continue;
      }
      if (!Array.isArray(arr)) continue;
      arr.forEach((d) => {
        if (!d || !Array.isArray(d.items) || !d.items.length) return;
        const sig = JSON.stringify(d.items.map((i) => [i.name, i.label || i.type || '', i.text || i.desc || '', i.parent]));
        if (seen.has(sig)) return;
        seen.add(sig);
        found.push({ d, slot: k.replace(/^specdeck-v\d-?/, '') || 'older' });
      });
    }
  } catch {
    /* not available here: carry on */
  }
  if (!found.length) {
    box.innerHTML =
      '<div class="muted" style="padding:4px 6px">No decks from other copies were found in this browser. (Browsers can keep copies of the file separate; if so, use Copy all decks in the old file and paste into the Text tab here.)</div>';
    return;
  }
  box.innerHTML =
    '<div class="muted" style="padding:4px 6px">Decks found in other copies. Click one to add it here.</div>' +
    found
      .map(
        (f, i) =>
          '<button class="btn" data-i="' +
          i +
          '" style="text-align:left;width:100%">' +
          esc(f.d.name || 'Untitled') +
          ' <span class="muted">· ' +
          f.d.items.length +
          ' boxes · copy ' +
          esc(f.slot) +
          '</span></button>'
      )
      .join('');
  box.onclick = (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    const f = found[+b.dataset.i];
    try {
      const c = JSON.parse(JSON.stringify(f.d));
      const taken = (n) => state.lib.some((x) => x.name === n);
      if (taken(c.name)) {
        let n = c.name + ' (imported)',
          k = 2;
        while (taken(n)) n = c.name + ' (imported ' + k++ + ')';
        c.name = n;
      }
      addDecks([c]);
      b.disabled = true;
      b.insertAdjacentHTML('beforeend', ' ✓ added');
    } catch {
      b.insertAdjacentHTML('beforeend', ' (could not add)');
    }
  };
};
$('addj').onclick = () => {
  try {
    addDecks(decksFromAny($('txt').value));
    tmsg('Added.');
  } catch (e) {
    tmsg('Could not add: ' + e.message, true);
  }
};
$('copyAll').onclick = () => {
  const t = state.lib.map((d) => toText(d, { layout: true })).join('\n\n\n');
  const ta = document.createElement('textarea');
  ta.value = t;
  document.body.appendChild(ta);
  copyOut(t, $('tstatus'), ta).then(() => ta.remove());
};

// Notebook only: copy the text of the "My spec deck" cell, so it can be pasted into a text cell without asking an AI.
$('cellBtn').onclick = async () => {
  const text = deckCellBlock(deck()).split('\nSTART\n')[1].split('\nEND')[0];
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    ok = false;
  }
  $('menuMsg').textContent = ok
    ? 'Copied. In your notebook add a text cell, delete any older "My spec deck" cell, and paste.'
    : 'The browser blocked copying. Use Edit this deck as text instead.';
};
