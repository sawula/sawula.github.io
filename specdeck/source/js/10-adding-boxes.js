// ----- adding things -----
const newBox = (label) => ({ id: nid(), kind: 'card', name: 'New box', label: label || '', text: '', w: CW, h: 120 });
function addBox(at, label) {
  const it = newBox(label);
  place0(it, at);
  commit(() => {
    deck().items.push(it);
    settle(deck(), [it]);
  });
  select({ kind: 'card', id: it.id });
  focusTitle();
}
// Add a new box directly inside box `fid`, below what is already there.
function addIn(fid, deferFocus, label) {
  const d = deck(),
    f = byId(fid);
  if (!f) return;
  const it = newBox(label);
  commit(() =>
    growTracked(d, () => {
      let q = f;
      while (q) {
        delete q.collapsed;
        q = q.parent && byId(q.parent);
      }
      const kids = d.items.filter((x) => x.parent === f.id);
      if (!kids.length) f.th = thOf(f);
      Object.assign(it, nextSpot(f, kids));
      it.parent = f.id;
      d.items.push(it);
      syncKinds(d);
      let a = f,
        rr = vr(it);
      while (a) {
        a.w = Math.max(a.w, rr.x + rr.w + 20 - a.x);
        a.h = Math.max(a.h, rr.y + rr.h + 20 - a.y);
        rr = { x: a.x, y: a.y, w: a.w, h: a.h };
        a = a.parent && byId(a.parent);
      }
      settle(d); // slide what sits below down once the box has its final size (growTracked); never re-pack the whole deck
    })
  );
  select({ kind: 'card', id: it.id });
  deferFocus ? setTimeout(focusTitle, 60) : focusTitle();
}
// A fresh Process box that is given one step (Group by, Add column, ...) becomes that step itself: a "do:" line names it, then the step's own prompt lines. No box inside a box.
function fillStep(f, p) {
  const d = deck(),
    body = p.includes('=') ? p.split('=').slice(1).join('=') : '';
  commit(() =>
    growTracked(d, () => {
      f.text = 'do: ' + pName(p) + (body ? '\n' + body : '');
      f.h = Math.max(f.h, 84 + 21 * (1 + body.split('\n').filter(Boolean).length) + 40); // title, the lines, and the buttons
      settle(d);
    })
  );
  select({ kind: 'card', id: f.id });
  setTimeout(() => startBody(f.id), 30);
}
function addPrompts(fid, names) {
  const d = deck(),
    f = byId(fid);
  if (!f) return;
  if (names && names.length === 1 && !pBox(names[0]) && f.kind === 'card' && lab(f) === 'Process' && !f.text && !d.items.some((x) => x.parent === f.id) && /^(group by|add column|select columns|filter rows|sort by|pivot table)$/i.test(pName(names[0])))
    return fillStep(f, names[0]);
  const have = new Set(d.items.filter((x) => x.parent === f.id).map((x) => x.name.toLowerCase()));
  const ps = (names || STARTERS[kindFor(f)] || promptsFor(f).filter((p) => !isOpt(p, f))).filter(
    (p) => !have.has(pName(p).toLowerCase()) || (names && names.length === 1 && isRep(p))
  );
  if (!ps.length) return;
  const n0 = d.items.length;
  commit(() =>
    growTracked(d, () => {
      const oldBot = new Map();
      for (let q = f; q; q = q.parent && byId(q.parent)) oldBot.set(q.id, q.y + q.h);
      let q = f;
      while (q) {
        delete q.collapsed;
        q = q.parent && byId(q.parent);
      }
      const kids = d.items.filter((x) => x.parent === f.id);
      if (!kids.length) f.th = thOf(f);
      let y = kids.length ? Math.max(...kids.map((k) => k.y + k.h)) + 12 : f.y + hdOf(f) + 14,
        x = kids.length ? kids[0].x : f.x + 20;
      ps.forEach((p) => {
        const c = {
          id: nid(),
          kind: 'card',
          name: pName(p),
          label: pBox(p) ? p.split('|')[1] || lab(f) : 'Detail',
          text: p.includes('=') ? p.split('=').slice(1).join('=') : '',
          x,
          y,
          w: CW,
          h: 76,
          parent: f.id
        };
        if (c.text.includes('\n')) c.h = Math.max(76, 52 + 18 * c.text.split('\n').length); // a prompt that fills in several lines (Group by) gets room for them
        d.items.push(c);
        y += c.h + 12;
      });
      syncKinds(d);
      let a = f,
        rr = { x, y: f.y, w: CW, h: y - 12 - f.y };
      while (a) {
        a.w = Math.max(a.w, rr.x + rr.w + 20 - a.x);
        a.h = Math.max(a.h, rr.y + rr.h + 20 - a.y);
        rr = { x: a.x, y: a.y, w: a.w, h: a.h };
        a = a.parent && byId(a.parent);
      }
      // a box inside another that grew: slide its later neighbours down, and grow the box around them
      for (let b = f; b.parent; b = byId(b.parent)) {
        const p = byId(b.parent),
          ob = oldBot.get(b.id),
          delta = b.y + b.h - ob;
        if (delta <= 0) continue;
        const mv = (it) => {
          it.y += delta;
          d.items.filter((c) => c.parent === it.id).forEach(mv);
        };
        d.items.filter((s) => s.parent === p.id && s.id !== b.id && s.y >= ob - 2).forEach(mv);
        const ks = d.items.filter((s) => s.parent === p.id);
        p.h = Math.max(p.h, Math.max(...ks.map((s) => s.y + s.h)) + 20 - p.y);
      }
      settle(d);
    })
  );
  const first = d.items[n0];
  if (first) {
    select({ kind: 'card', id: first.id });
    setTimeout(() => startBody(first.id), 30);
  } else select({ kind: 'frame', id: f.id });
}
const kindFor = (it) => kindKey(it);
// A small menu under the "+ details" button: pick one detail at a time, or a starter set.
function openDetMenu(id, btn) {
  closeDetMenu();
  const d = deck(),
    f = byId(id);
  if (!f) return;
  const left = leftOf(d, f);
  if (!left.length) return;
  const have = haveOf(d, f),
    fresh = left.filter((p) => !p.startsWith('Chart type=') && !have.has(pName(p).toLowerCase())); // chart types are picked one at a time, never by Add all
  const st = (STARTERS[kindFor(f)] || fresh.filter((p) => !isOpt(p, f))).filter((p) => fresh.includes(p));
  const m = document.createElement('div');
  m.id = 'detmenu';
  const row = (t, names, cls) =>
    '<button class="' + (cls || '') + '" data-names="' + esc(JSON.stringify(names)) + '">' + esc(t) + '</button>';
  const top =
    (st.length
      ? row(STARTERS[kindFor(f)] ? 'Starter set: ' + st.map((p) => p.replace(/ \(.*|:$/g, '')).join(', ') : 'Add all', st, 'all')
      : '') + (STARTERS[kindFor(f)] && fresh.length > st.length ? row('Add all (' + fresh.length + ')', fresh, 'all') : '');
  if (kindFor(f) === 'data viz') {
    // two separate lists, one at a time: Altair / Vega-Lite encodings, or chart types
    const enc = left.filter((p) => !p.includes('=') && COMMON.some((c) => pName(p).startsWith(c))),
      rare = left.filter((p) => !p.includes('=') && !COMMON.some((c) => pName(p).startsWith(c))),
      types = left.filter((p) => p.includes('='));
    const back = '<button class="blank" type="button" data-view="top">‹ Back</button>';
    const views = {
      top:
        top +
        (enc.length || rare.length ? '<button type="button" data-view="enc">Altair / Vega-Lite (declarative) ▸</button>' : '') +
        (types.length ? '<button type="button" data-view="types">Chart types ▸</button>' : ''),
      enc:
        back +
        '<div class="gh">Altair / Vega-Lite (declarative)</div>' +
        enc.map((p) => row(pName(p), [p])).join('') +
        (rare.length
          ? '<button class="moreenc" type="button">More encodings ▸</button><div class="rare" hidden>' +
            rare.map((p) => row(pName(p), [p])).join('') +
            '</div>'
          : ''),
      types: back + '<div class="gh">Chart types</div>' + types.map((p) => row(p.split('=')[1], [p])).join('')
    };
    m.innerHTML = views.top;
    m._views = views;
  } else m.innerHTML = top + left.map((p) => row(pName(p), [p])).join('');
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  m.style.left = Math.min(r.left, innerWidth - 250) + 'px';
  m.style.top = Math.min(r.bottom + 4, innerHeight - 320) + 'px';
  m.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.dataset.view) {
      m.innerHTML = m._views[b.dataset.view];
      m.scrollTop = 0;
      return;
    }
    if (b.classList.contains('moreenc')) {
      const r = m.querySelector('.rare');
      r.hidden = !r.hidden;
      b.textContent = r.hidden ? 'More encodings ▸' : 'Fewer encodings ▾';
      return;
    }
    closeDetMenu();
    addPrompts(id, JSON.parse(b.dataset.names));
  });
}
function closeDetMenu() {
  const m = $('detmenu');
  if (m) m.remove();
}
document.addEventListener(
  'pointerdown',
  (e) => {
    if (!e.target.closest('#detmenu, [data-det]')) closeDetMenu();
  },
  true
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDetMenu();
});
function place0(it, at) {
  const r = rectOf(),
    v = state.v;
  const c = at || { x: (r.width / 2 - v.x) / v.k, y: (r.height / 2 - v.y) / v.k };
  let x = Math.round((c.x - it.w / 2) / 10) * 10,
    y = Math.round((c.y - it.h / 2) / 10) * 10;
  const hid = hiddenSet(deck()); // nudge the new box off any card or tile it would land on top of
  const clash = (px, py) =>
    deck().items.some((o) => {
      if (hid.has(o.id) || !(o.kind === 'card' || o.collapsed)) return false;
      const q = vr(o);
      return px < q.x + q.w + 10 && px + it.w + 10 > q.x && py < q.y + q.h + 10 && py + it.h + 10 > q.y;
    });
  for (let n = 0; n < 60 && clash(x, y); n++) {
    x += 30;
    y += 30;
  }
  it.x = x;
  it.y = y;
}
function focusTitle() {
  const s = state.sel;
  if (s && s.kind !== 'link' && els.get(s.id)) {
    startInline(s.id);
  }
}
function addStarter() {
  const r = rectOf(),
    v = state.v,
    gap = 90,
    names = ['Data', 'Process', 'Output'],
    total = names.length * CW + (names.length - 1) * gap;
  // an empty deck gets the row in the middle of the window; otherwise it goes below everything already there
  const old = deck()
      .items.filter((i) => !i.parent)
      .map(vr),
    cx = (r.width / 2 - v.x) / v.k,
    cy = (r.height / 2 - v.y) / v.k,
    x0 = Math.round((old.length ? Math.min(...old.map((b) => b.x)) : cx - total / 2) / 10) * 10,
    y0 = old.length
      ? Math.ceil((Math.max(...old.map((b) => b.y + b.h)) + gap) / 10) * 10
      : Math.round((cy - 10) / 10) * 10;
  const ph = {
    Question: 'Write your question',
    Data: 'Name this data',
    Process: 'Name this process',
    Output: 'Name this output',
    Answer: 'Write your answer'
  };
  // arrows are saved by title, so a later chain numbers its titles to keep them different
  const used = new Set(deck().items.map((i) => i.name));
  let num = 1;
  const title = (n) => ph[n] + (num > 1 ? ' ' + num : '');
  while (names.some((n) => used.has(title(n)))) num++;
  const bs = names.map((n, i) => ({
    id: nid(),
    kind: 'card',
    name: title(n),
    label: n,
    ph: true,
    text: '',
    x: x0 + i * (CW + gap),
    y: y0,
    w: CW,
    h: 130
  }));
  commit(() => {
    bs.forEach((b) => deck().items.push(b));
    for (let i = 0; i < bs.length - 1; i++) deck().links.push({ a: bs[i].id, b: bs[i + 1].id });
  });
  select(null);
  if (!old.length) return fit(); // a row of boxes can be wider than the window at 100%
  const k = Math.min(1, (r.width - 60) / total); // show the new row, not the whole deck
  state.v = { k, x: r.width / 2 - (x0 + total / 2) * k, y: r.height / 2 - (y0 + 65) * k };
  applyView();
}
function buildPalette() {
  $('startBtn').onclick = addStarter;
  $('addChain').onclick = addStarter;
  $('addCard').onclick = () => {
    // next to the selected box (inside the same parent), else on the open canvas
    const s0 = state.sel,
      it = s0 && s0.kind !== 'link' ? byId(s0.id) : null;
    if (it && it.parent && byId(it.parent)) addIn(it.parent, false, it.label);
    else if (it) {
      const r = vr(it);
      addBox({ x: r.x + r.w + 40 + CW / 2, y: r.y + r.h / 2 }, it.label);
    } // top-level: to the right of it
    else addBox();
  };
}
