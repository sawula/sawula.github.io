// ================= top bar, home, routing =================
document.addEventListener('pointerdown', (e) => {
  const m = $('menu');
  if (m.open && !m.contains(e.target)) {
    m.open = false;
    $('menuMsg').textContent = '';
  }
});
$('undo').onclick = undo;
$('redo').onclick = redo;
$('homeBtn').onclick = () => {
  if (state.burgers) $('burg').onclick(); // Burgers is a view of this deck only: switch it off (boxes go back) before leaving
  state.ix = -1;
  state.sel = null;
  showView();
};
$('deckName').addEventListener('input', (e) => {
  if (state.ix >= 0) {
    deck().name = e.target.value;
  }
});
$('deckName').addEventListener('focus', () => {
  $('deckName')._b = snap();
});
$('deckFolder').addEventListener('focus', () => {
  $('deckFolder')._b = snap();
  $('folderList').innerHTML = [...new Set(state.lib.map((d) => (d.folder || '').trim()).filter(Boolean))]
    .map((f) => '<option value="' + esc(f) + '">')
    .join('');
});
$('deckFolder').addEventListener('input', (e) => {
  if (state.ix < 0) return;
  const v = e.target.value.trim();
  if (v) deck().folder = v;
  else delete deck().folder;
});
$('deckFolder').addEventListener('change', () => {
  const b = $('deckFolder')._b;
  if (b && snap() !== b) pushHist(b);
  save();
  refreshText();
});
$('deckName').addEventListener('change', () => {
  const b = $('deckName')._b;
  if (b && snap() !== b) pushHist(b);
  save();
  refreshText();
});
armDelete($('delDeck'), () => {
  if (state.ix < 0) return;
  state.lib.splice(state.ix, 1);
  state.ix = -1;
  $('menu').open = false;
  save();
  showView();
});

function openDeck(i) {
  state.ix = i;
  state.sel = null;
  state.hist = [];
  state.fut = [];
  $('deckName').value = deck().name;
  syncUndo();
  showView();
}
function showView() {
  const home = state.ix < 0;
  $('homeView').style.display = home ? 'block' : 'none';
  $('work').style.display = home ? 'none' : 'flex';
  $('deckTools').style.display = home ? 'none' : 'flex';
  $('deckName').style.display = home ? 'none' : '';
  $('deckFolder').style.display = home ? 'none' : '';
  $('homeBtn').style.display = home ? 'none' : '';
  $('delDeck').style.display = home ? 'none' : '';
  $('dlImg').style.display = home ? 'none' : '';
  $('picBtn').style.display = home ? 'none' : '';
  $('mmdBtn').style.display = home ? 'none' : '';
  $('linkBtn').style.display = IN_NB || home ? 'none' : '';
  $('cellBtn').style.display = IN_NB && !home ? '' : 'none';
  if (IN_NB) {
    ['deckFolder', 'dlDeck2'].forEach((k) => ($(k).style.display = 'none'));
    // a notebook normally holds one deck; if it holds more, keep the way to reach and delete them
    if (state.lib.length <= 1) {
      $('homeBtn').style.display = 'none';
      $('delDeck').style.display = 'none';
    }
  }
  if (home) {
    state.burgers = false; // never carry the Burgers view into another deck
    $('burg').classList.remove('on');
    cv.classList.remove('burgers');
    renderHome();
    return;
  }
  els.forEach((el) => el.remove());
  els.clear();
  renderAll();
  requestAnimationFrame(fit);
}
function renderAll(skipInspector) {
  renderCanvas();
  if (!skipInspector) inspector();
  refreshText();
  syncUndo();
  applyView();
  if (document.activeElement !== $('deckName')) $('deckName').value = deck().name;
  if (document.activeElement !== $('deckFolder')) $('deckFolder').value = deck().folder || '';
}
// ---- backup: one text file holding every deck. The page can tell what changed since the last one it made,
// but not whether that file was saved or still exists, so no deck is ever marked as safe.
const BACKUP_KEY = KEY + '-backup';
const deckText = (d) => toText(d, { layout: true });
function fingerprint(s) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36) + '.' + s.length;
}
function lastBackup() {
  try {
    const b = JSON.parse(localStorage.getItem(BACKUP_KEY));
    if (b && b.at && Array.isArray(b.prints)) return b;
  } catch {
    /* not available here: carry on */
  }
  return null;
}
function backupAll() {
  const texts = state.lib.map(deckText),
    now = new Date(),
    two = (n) => String(n).padStart(2, '0'),
    name =
      'spec-deck-backup ' + now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()) +
      ' ' + two(now.getHours()) + two(now.getMinutes()) + '.txt';
  if (!download(name, texts.join('\n\n\n') + '\n', 'text/plain')) {
    $('backupNote').textContent = 'This page cannot download files. Use the Text tab, Copy all decks, instead.';
    return;
  }
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ at: now.getTime(), name, prints: texts.map(fingerprint) }));
  } catch {
    /* not available here: carry on */
  }
  renderHome();
}
$('backupBtn').onclick = backupAll;
let armDel = -1,
  armT = null;
function renderHome() {
  const svg = $('homeSvg'),
    hv = $('homeView'),
    NS = 'http://www.w3.org/2000/svg';
  const W = Math.max(360, hv.clientWidth - 40);
  const mk = (par, tag, at, txt) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]);
    if (txt != null) e.textContent = txt;
    par.appendChild(e);
    return e;
  };
  svg.textContent = '';
  const p = document.querySelector('#homeView p');
  p.textContent = state.lib.length
    ? 'Each circle is a deck. Click one to open its canvas, or start a new deck with the dashed circle.'
    : 'No decks yet. Click “+ New deck” to start, or drop a deck text file or notebook anywhere on the page.';
  p.style.color = '';
  // inside a notebook the notebook holds the decks, so there is nothing to back up from here
  $('backup').hidden = IN_NB;
  const last = IN_NB ? null : lastBackup(),
    had = new Set(last ? last.prints : []),
    stale = new Set(IN_NB ? [] : state.lib.filter((d) => !had.has(fingerprint(deckText(d)))));
  $('backupBtn').disabled = !state.lib.length;
  $('backupNote').textContent = last
    ? 'Last backup downloaded ' +
      new Date(last.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) +
      ' as “' + last.name + '”. Spec Deck can’t check that the file still exists.'
    : 'No backup downloaded from this browser yet.';
  const NOT_IN = '#9a5b00';
  const rOf = (d) => Math.min(112, 66 + 2.5 * d.items.length),
    gap = 22,
    groups = new Map(),
    units = [];
  state.lib.forEach((d, i) => {
    const f = (d.folder || '').trim();
    if (!f) units.push({ i, d, r: rOf(d) });
    else {
      let u = groups.get(f);
      if (!u) {
        u = { folder: f, kids: [] };
        groups.set(f, u);
        units.push(u);
      }
      u.kids.push({ i, d, r: rOf(d) * 0.85 });
    }
  });
  units.forEach((u) => {
    // a folder is a circle that holds its deck circles, or a single closed circle
    if (!u.folder) return;
    u.closed = u.kids.every((k) => k.d.fold);
    if (u.closed) {
      u.r = 84;
      return;
    }
    const n = u.kids.length,
      cols = n <= 2 ? n : Math.ceil(Math.sqrt(n)),
      rws = [];
    for (let k = 0; k < n; k += cols) rws.push(u.kids.slice(k, k + cols));
    const rh = rws.map((r) => Math.max(...r.map((k) => k.r)) * 2),
      rw = rws.map((r) => r.reduce((s, k) => s + k.r * 2, 0) + 14 * (r.length - 1)),
      th = rh.reduce((s, h) => s + h, 0) + 14 * (rws.length - 1);
    let yy = -th / 2 + 14;
    rws.forEach((r, a) => {
      let xx = -rw[a] / 2;
      r.forEach((k) => {
        k.ox = xx + k.r;
        k.oy = yy + rh[a] / 2;
        xx += k.r * 2 + 14;
      });
      yy += rh[a] + 14;
    });
    u.r = Math.max(70, Math.max(...u.kids.map((k) => Math.hypot(k.ox, k.oy) + k.r)) + 30);
  });
  const items = [...units, { add: true, r: 62 }];
  const rows = [];
  let row = [],
    used = 0;
  items.forEach((it) => {
    const w = it.r * 2;
    if (row.length && used + gap + w > W) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += (row.length ? gap : 0) + w;
    row.push(it);
  });
  rows.push(row);
  let y = 10;
  rows.forEach((r) => {
    const rh = Math.max(...r.map((it) => it.r)) * 2,
      tw = r.reduce((s, it) => s + it.r * 2, 0) + gap * (r.length - 1);
    let x = (W - tw) / 2;
    r.forEach((it) => {
      it.x = x + it.r;
      it.y = y + rh / 2;
      x += it.r * 2 + gap;
      if (it.folder && !it.closed)
        it.kids.forEach((k) => {
          k.x = it.x + k.ox;
          k.y = it.y + k.oy;
        });
    });
    y += rh + gap;
  });
  svg.setAttribute('width', W);
  svg.setAttribute('height', Math.max(380, y));
  const draw = [];
  items.forEach((it) => {
    draw.push(it);
    if (it.folder && !it.closed) it.kids.forEach((k) => draw.push(k));
  });
  draw.forEach((it) => {
    if (it.folder) {
      const r = it.r,
        g = mk(svg, 'g', { class: 'fold', transform: 'translate(' + it.x + ',' + it.y + ')' });
      mk(g, 'circle', { class: 'fmain', r, fill: '#f1efe6', stroke: '#8a8878', 'stroke-width': 2.5 });
      const nm = it.folder.length > 22 ? it.folder.slice(0, 21) + '…' : it.folder;
      const hit = mk(g, 'g', {
        role: 'button',
        tabindex: 0,
        style: 'cursor:pointer',
        'aria-label': (it.closed ? 'Open folder ' : 'Close folder ') + it.folder
      });
      const flip = () => {
        it.kids.forEach((k) => {
          if (it.closed) delete k.d.fold;
          else k.d.fold = true;
        });
        save();
        renderHome();
      };
      hit.addEventListener('click', flip);
      hit.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') flip();
      });
      if (it.closed) {
        mk(hit, 'circle', { r, fill: 'transparent' });
        mk(hit, 'text', { 'text-anchor': 'middle', y: -6, 'font-size': 16, 'font-weight': 700, fill: '#1f2328' }, '▸ ' + nm);
        mk(hit, 'text', { 'text-anchor': 'middle', y: 16, 'font-size': 12.5, fill: '#5b636b' }, plural(it.kids.length, 'deck'));
        const n = it.kids.filter((k) => stale.has(k.d)).length;
        if (n) mk(hit, 'text', { 'text-anchor': 'middle', y: 36, 'font-size': 11, fill: NOT_IN }, n + ' not in last backup');
      } else {
        mk(hit, 'rect', { x: -90, y: -r + 8, width: 180, height: 28, fill: 'transparent' });
        mk(hit, 'text', { 'text-anchor': 'middle', y: -r + 28, 'font-size': 15, 'font-weight': 700, fill: '#1f2328' }, '▾ ' + nm);
      }
      mk(g, 'title', {}, it.folder + ' (folder)');
      return;
    }
    const r = it.r,
      g = mk(svg, 'g', {
        class: 'deck',
        transform: 'translate(' + it.x + ',' + it.y + ')',
        role: 'button',
        tabindex: 0,
        style: 'cursor:pointer'
      });
    const go = () => (it.add ? newDeck() : openDeck(it.i));
    g.addEventListener('click', go);
    g.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') go();
    });
    mk(g, 'circle', {
      class: 'main',
      r,
      fill: it.add ? 'none' : stale.has(it.d) ? '#fff1d6' : '#fff',
      stroke: it.add ? '#9a9784' : stale.has(it.d) ? '#c98a1b' : '#b9b5a2',
      'stroke-width': 2,
      'stroke-dasharray': it.add ? '7 6' : null
    });
    if (it.add) {
      mk(g, 'text', { 'text-anchor': 'middle', dy: '0.35em', 'font-size': 15, fill: '#5b636b' }, '+ New deck');
      return;
    }
    const fs = Math.max(13, Math.min(20, r / 5)),
      max = Math.max(8, Math.floor((r * 1.5) / (fs * 0.56)));
    const lines = [];
    let ln = '';
    it.d.name.split(/\s+/).forEach((w) => {
      if ((ln + ' ' + w).trim().length > max && ln) {
        lines.push(ln);
        ln = w;
      } else ln = (ln + ' ' + w).trim();
    });
    lines.push(ln);
    const L = lines.slice(0, 3),
      t = mk(g, 'text', { 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700, fill: '#1f2328' });
    const y0 = -(L.length * fs * 1.15) / 2 - 6;
    L.forEach((l, k) => mk(t, 'tspan', { x: 0, y: y0 + (k + 1) * fs * 1.15 }, l));
    mk(
      g,
      'text',
      { 'text-anchor': 'middle', y: y0 + L.length * fs * 1.15 + 18, 'font-size': 12.5, fill: '#5b636b' },
      plural(it.d.items.length, 'box')
    );
    if (stale.has(it.d))
      mk(
        g,
        'text',
        { 'text-anchor': 'middle', y: y0 + L.length * fs * 1.15 + 34, 'font-size': 11, fill: NOT_IN },
        'not in last backup'
      );
    mk(g, 'title', {}, it.d.name + (it.d.desc ? ' — ' + it.d.desc : ''));
    const armed = armDel === it.i,
      x = mk(g, 'g', {
        class: 'del' + (armed ? ' armed' : ''),
        transform: 'translate(' + r * 0.7 + ',' + -r * 0.7 + ')',
        role: 'button',
        'aria-label': 'Delete deck ' + it.d.name
      });
    x.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!armed) {
        armDel = it.i;
        clearTimeout(armT);
        armT = setTimeout(() => {
          armDel = -1;
          renderHome();
        }, 3000);
        renderHome();
      } else {
        clearTimeout(armT);
        armDel = -1;
        state.lib.splice(it.i, 1);
        save();
        renderHome();
      }
    });
    x.addEventListener('keydown', (ev) => ev.stopPropagation());
    const cp = mk(g, 'g', {
      class: 'cp',
      transform: 'translate(' + -r * 0.7 + ',' + -r * 0.7 + ')',
      role: 'button',
      'aria-label': 'Duplicate deck ' + it.d.name
    });
    cp.addEventListener('click', (ev) => {
      ev.stopPropagation();
      dupDeck(it.i);
    });
    cp.addEventListener('keydown', (ev) => ev.stopPropagation());
    mk(cp, 'circle', { r: 11, fill: '#fff', stroke: '#b9b5a2' });
    mk(cp, 'rect', { x: -6, y: -4, width: 8, height: 9, rx: 1.5, fill: 'none', stroke: '#5b636b', 'stroke-width': 1.4 });
    mk(cp, 'rect', { x: -2, y: -7, width: 8, height: 9, rx: 1.5, fill: '#fff', stroke: '#5b636b', 'stroke-width': 1.4 });
    mk(cp, 'title', {}, 'Duplicate this deck');
    if (armed) {
      mk(x, 'rect', { x: -56, y: -12, width: 112, height: 24, rx: 12, fill: '#fff', stroke: '#a12626' });
      mk(x, 'text', { 'text-anchor': 'middle', dy: '0.35em', 'font-size': 12.5, fill: '#a12626' }, 'Click to delete');
    } else {
      mk(x, 'circle', { r: 11, fill: '#fff', stroke: '#b9b5a2' });
      mk(x, 'text', { 'text-anchor': 'middle', dy: '0.36em', 'font-size': 16, fill: '#5b636b' }, '×');
      mk(x, 'title', {}, 'Delete this deck');
    }
  });
}
function dupDeck(i) {
  const o = state.lib[i],
    c = JSON.parse(JSON.stringify(o));
  let n = 1;
  const nm = (k) => o.name + ' (copy' + (k > 1 ? ' ' + k : '') + ')';
  while (state.lib.some((x) => x.name === nm(n))) n++;
  c.name = nm(n);
  state.lib.splice(i + 1, 0, c);
  save();
  renderHome();
}
function newDeck() {
  let n = 1;
  while (state.lib.some((d) => d.name === 'Untitled deck' + (n > 1 ? ' ' + n : ''))) n++;
  state.lib.push({ name: 'Untitled deck' + (n > 1 ? ' ' + n : ''), desc: '', items: [], links: [] });
  save();
  openDeck(state.lib.length - 1);
}
window.addEventListener('resize', () => {
  if (state.ix < 0) renderHome();
});
