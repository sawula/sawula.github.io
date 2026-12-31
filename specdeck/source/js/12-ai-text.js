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
    used = m === 'cell' || m === 'change' || $('hdr').checked;
  $('runin').disabled = !used;
  $('runRow').style.opacity = used ? 1 : 0.45;
}
// One result and what it needs: the clicked box, everything upstream of it along the arrows,
// the makers of any "input" names, and unattached setup boxes (Style, Goal and the like).
// Sibling branches are left out; where branches join, every parent comes along.
function partDeck(d, sid) {
  const m = mapOf(d);
  const up = (id) => {
    const a = [];
    for (let i = m.get(id); i; i = m.get(i.parent)) a.push(i);
    return a;
  };
  const linked = new Set();
  d.links.forEach((l) => linked.add(l.a).add(l.b));
  // a click inside a box means that box: climb to the nearest one with an arrow
  const unitOf = (id) => up(id).find((i) => linked.has(i.id)) || up(id).pop();
  const whole = new Set(); // ids kept with everything inside them
  const inside = (it) => up(it.id).some((i) => whole.has(i.id));
  const makers = new Map();
  const word = (s) => String(s || '').trim().split(/\s/)[0];
  d.items.forEach((it) => {
    const found = [...String(it.text || '').matchAll(/output(?:[ \t]*\([^)\n]*\))?:[ \t]*(\S+)/gi)].map((x) => x[1]);
    if (/^output\s*(\([^)]*\))?$/i.test(it.name.trim())) found.push(word(it.text));
    found.forEach((n) => n && !makers.has(n) && makers.set(n, it.id));
  });
  const result = unitOf(sid);
  whole.add(result.id);
  d.items.forEach((it) => {
    if (it.parent || isStep(it)) return;
    if (!d.items.some((x) => linked.has(x.id) && up(x.id).some((i) => i.id === it.id))) whole.add(it.id);
  });
  for (let n = -1; n !== whole.size; ) {
    n = whole.size;
    // arrows into a kept box, or into a box that holds it
    const reached = new Set();
    d.items.filter(inside).forEach((it) => up(it.id).forEach((i) => reached.add(i.id)));
    d.links.forEach((l) => reached.has(l.b) && m.has(l.a) && !inside(m.get(l.a)) && whole.add(l.a));
    d.items.filter(inside).forEach((it) => {
      const used = [...String(it.text || '').matchAll(/\binput(?:[ \t]*\([^)\n]*\))?:[ \t]*(\S+)/gi)].map((x) => x[1]);
      if (/^input\s*(\([^)]*\))?$/i.test(it.name.trim())) used.push(word(it.text));
      used.forEach((name) => {
        const id = makers.get(name);
        if (id && !inside(m.get(id))) whole.add(unitOf(id).id);
      });
    });
  }
  const keep = new Set();
  d.items.filter(inside).forEach((it) => up(it.id).forEach((i) => keep.add(i.id)));
  const items = d.items.filter((i) => keep.has(i.id));
  return {
    deck: { ...d, name: d.name + ' - ' + result.name, items, links: d.links.filter((l) => keep.has(l.a) && keep.has(l.b)) },
    names: items.filter((i) => !i.parent || !keep.has(i.parent)).map((i) => i.name)
  };
}
let partNames = []; // what the last "selected result" text holds, shown under it
const partStatus = (lead) =>
  $('mode').value === 'chain' && partNames.length ? lead + 'Includes: ' + partNames.join(', ') + '.' : lead.trim();
function exportText(how) {
  let d = deck();
  const mode = how || $('mode').value;
  partNames = [];
  if (mode === 'chain') {
    const sid = state.sel && state.sel.kind !== 'link' && byId(state.sel.id) ? state.sel.id : null;
    if (!sid) return 'Select the box with the result you want. This will then hold a request for a new notebook with just that result and what it needs.';
    const part = partDeck(d, sid);
    d = part.deck;
    partNames = part.names;
  }
  const lay = !IN_NB; // box positions go along, except inside a notebook, which keeps the deck itself
  let o = { layout: lay, dropEmpty: $('hdr').checked, noFolder: true };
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
let txtShown = ''; // the Text tab's words as the deck wrote them
const markRepl = () => $('repl').classList.toggle('primary', $('txt').value !== txtShown);
function refreshText() {
  if (state.ix < 0) return;
  if (state.tab === 'text') {
    $('txt').value = toText(deck(), { layout: true });
    txtShown = $('txt').value;
    markRepl();
  }
  if (state.tab === 'ai' && document.activeElement !== $('vars')) $('vars').value = deck().vars || '';
  if (state.tab === 'ai' && !outEdited) {
    $('out').value = exportText();
    $('status').textContent = partStatus('');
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
  $('hdr').disabled = c;
  $('hdr').parentNode.style.opacity = c ? 0.45 : 1;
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
$('hdr').onchange = () => {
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
  copyOut($('out').value, $('status'), $('out')).then(() => ($('status').textContent = partStatus($('status').textContent + ' ')));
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
  copyOut($('out').value, $('status'), $('out')).then(() => ($('status').textContent = partStatus($('status').textContent + ' ')));
};

const FENCE = /```specdeck[^\n]*\n([\s\S]*?)\n```/;
const AI_BLOCK = /```[\w-]*[ \t]*\r?\n(#\s[\s\S]*?)\r?\n[ \t]*```/;
function decksFromAny(raw) {
  // Gemini can add [cite: 1] marks to its answers
  const s = String(raw)
    .replace(/\[cite(?:_start|:[\d, ]*)\]/g, '')
    .trim();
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
  // an AI's answer may put the deck in a code block, with chat before and after it
  const m = s.match(FENCE) || s.match(AI_BLOCK);
  return parseText(m ? m[1] : s.replace(/^[ \t]*```.*$/gm, ''));
}
function tmsg(m, bad) {
  const e = $('tstatus');
  e.className = 'status' + (bad ? ' err' : '');
  e.textContent = m;
}
// A question asked inside the page: some frames block the browser's own pop-ups without showing anything.
function askReplace(msg) {
  const box = $('ask');
  if (box.open) return Promise.resolve(false);
  $('askText').textContent = msg;
  box.returnValue = '';
  box.showModal();
  return new Promise((done) => box.addEventListener('close', () => done(box.returnValue === 'replace'), { once: true }));
}
// plain clicks, not a form: a restricted frame blocks form buttons as well as pop-ups
$('askNo').onclick = () => $('ask').close();
$('askYes').onclick = () => $('ask').close('replace');
async function addDecks(list) {
  if (!list.length) throw new Error('Nothing to add.');
  const decks = list.map(normalizeDeck);
  if (decks.some((d) => !d.name)) throw new Error('A deck needs a name.');
  // each deck already here can be matched once, so two loaded decks with the same name are both kept
  const taken = new Set();
  const spots = decks.map((d) => {
    const k = state.lib.findIndex((x, i) => x.name === d.name && !taken.has(i));
    if (k >= 0) taken.add(k);
    return k;
  });
  // never write over a different version without asking
  const differ = IN_NB ? [] : decks.filter((d, j) => spots[j] >= 0 && deckText(state.lib[spots[j]]) !== deckText(d));
  if (differ.length) {
    const names = differ.slice(0, 12).map((d) => '  • ' + d.name);
    if (differ.length > 12) names.push('  … and ' + (differ.length - 12) + ' more');
    const msg =
      plural(differ.length, 'deck') + ' here would be replaced by a different version from what you are loading:\n\n' +
      names.join('\n') + '\n\nCancel loads nothing.';
    if (!(await askReplace(msg))) throw new Error('Nothing was loaded. Your decks are unchanged.');
  }
  let first = -1;
  decks.forEach((d, j) => {
    let k = spots[j];
    if (k >= 0) state.lib[k] = d;
    else k = state.lib.push(d) - 1;
    if (first < 0) first = k;
  });
  save();
  openDeck(first);
  roomForNames(deck()); // a loaded deck may have boxes too close for the names on their arrows
  save();
  renderCanvas();
  fit();
  return decks.length;
}
function readFile(file) {
  const r = new FileReader();
  r.onload = async () => {
    try {
      const n = await addDecks(decksFromAny(r.result));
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
$('txt').addEventListener('input', markRepl);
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
$('addj').onclick = async () => {
  try {
    await addDecks(decksFromAny($('txt').value));
    tmsg('Added.');
  } catch (e) {
    tmsg('Could not add: ' + e.message, true);
  }
};
$('copyTxt').onclick = () => copyOut($('txt').value, $('tstatus'), $('txt'));
// Empties the text box only; the deck changes when Replace or Add is pressed.
$('clearTxt').onclick = () => {
  $('txt').value = '';
  markRepl();
  tmsg('');
  $('txt').focus();
};
$('copyAll').onclick = () => {
  const t = state.lib.map((d) => toText(d, { layout: true })).join('\n\n\n');
  const ta = document.createElement('textarea');
  ta.value = t;
  document.body.appendChild(ta);
  copyOut(t, $('tstatus'), ta).then(() => ta.remove());
};

// The words to give an AI with a photo of a whiteboard; its answer is pasted into the Text tab.
$('photoBtn').onclick = async () => {
  const text = KIT.photoRequest.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    $('menuMsg').textContent =
      'Copied. Paste it to the AI with your photo. Then use Edit this deck as text, paste the answer, and Add as new deck.';
  } catch {
    prompt('Copy this request:', text);
  }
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

// A code cell that shows the deck as it is now: a snapshot to leave in the notebook as the deck grows.
$('picBtn').onclick = async () => {
  const svg = deckSVG(deck()),
    msg = $('menuMsg');
  if (!svg) {
    msg.textContent = 'This deck has no boxes yet.';
    return;
  }
  // a JSON string is also a Python string, whatever quotes or backslashes the boxes hold
  const text =
    '#@title The deck at this point { display-mode: "form" }\n' +
    'from IPython.display import SVG, display\n' +
    'display(SVG(data=' +
    JSON.stringify(svg) +
    '))\n';
  try {
    await navigator.clipboard.writeText(text);
    msg.textContent = 'Copied. In your notebook add a code cell, paste, and run it.';
  } catch {
    msg.textContent = 'The browser blocked copying.';
  }
};
