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
// What a Step box holds once it is a given step: a "do:" line naming it, then the step's own prompt lines
// (an empty "input" line is filled with `given`, the name of what the step before hands on).
function stepBody(p, given) {
  const body = p.includes('=') ? p.split('=').slice(1).join('=') : '';
  const lines = (body ? '\n' + body : '').replace(/^(input(?:[ \t]*\([^)\n]*\))?:)[ \t]*$/im, given ? '$1 ' + given : '$1');
  return { text: 'do: ' + pName(p) + lines, h: 84 + 21 * (1 + body.split('\n').filter(Boolean).length) + 40 }; // title, the lines, and the buttons
}
// A fresh Step box that is given a step from the menu (Read data, Group by, ...) becomes that step itself. No box inside a box.
function fillStep(f, p) {
  const d = deck(),
    from = d.links.filter((l) => l.b === f.id).map((l) => byId(l.a))[0],
    given = ((/^output(?:[ \t]*\([^)\n]*\))?:[ \t]*(\S+)/im.exec((from && from.text) || '') || [])[1] || '').trim(),
    b = stepBody(p, given);
  commit(() =>
    growTracked(d, () => {
      f.label = kindOf(p);
      f.text = b.text;
      f.h = Math.max(f.h, b.h);
      settle(d);
    })
  );
  select({ kind: 'card', id: f.id });
  setTimeout(() => startBody(f.id), 30);
}
// The steps of one kind, in keywords.json order (a ">" entry is a box inside, not a step).
const kindOf = (p) => KIT.stepKind[pName(p).toLowerCase()];
const stepsOfKind = (kind) => KIT.prompts[kind.toLowerCase()].filter((p) => !p.startsWith('>'));
// Open a menu of steps at `rect`; `pick` gets the chosen entry. With a `kind` it lists that kind's steps (and Check);
// without, it first asks for the kind, then lists that kind's steps in the same menu.
function openStepMenu(rect, pick, kind) {
  closeDetMenu();
  const m = document.createElement('div');
  let list = [];
  m.id = 'detmenu';
  const item = (p) => '<button data-i="' + (list.push(p) - 1) + '">' + esc(pName(p)) + '</button>',
    place = () => (m.style.top = Math.max(8, Math.min(rect.bottom + 4, innerHeight - m.offsetHeight - 8)) + 'px'),
    showKinds = () => {
      m.innerHTML = Object.keys(KIT.kinds)
        .filter((k) => KIT.prompts[k.toLowerCase()])
        .map((k) => '<button data-kind="' + esc(k) + '">' + esc(k) + ' ›</button>')
        .join('');
      place();
    },
    showSteps = (k, steps) => {
      list = [];
      m.innerHTML = (kind ? '' : '<button class="gh" data-back>‹ ' + esc(k) + '</button>') + steps.map(item).join('');
      place();
    };
  document.body.appendChild(m);
  m.style.left = Math.min(rect.left, innerWidth - 250) + 'px';
  if (kind) showSteps(kind, KIT.prompts[kind.toLowerCase()]);
  else showKinds();
  m.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.dataset.kind) return showSteps(b.dataset.kind, stepsOfKind(b.dataset.kind));
    if ('back' in b.dataset) return showKinds();
    closeDetMenu();
    pick(list[+b.dataset.i]);
  });
}
// The next step of a chain: a new Step to the right of `fromId`, joined to it by an arrow and already told what it is given.
// With `beforeId` it goes between the two: the arrow from `fromId` to `beforeId` becomes two.
function addNext(fromId, p, beforeId) {
  const d = deck(),
    from = byId(fromId);
  if (!from) return;
  const given = ((/^output(?:[ \t]*\([^)\n]*\))?:[ \t]*(\S+)/im.exec(from.text || '') || [])[1] || '').trim(),
    b = stepBody(p, given),
    it = newBox(kindOf(p));
  it.text = b.text;
  it.h = b.h;
  const before = beforeId && byId(beforeId);
  if (!before) place0(it, { x: from.x + from.w + 70 + it.w / 2, y: from.y + it.h / 2 });
  commit(() => {
    if (before) {
      // between two steps: it takes the place of the one after, which and everything to its right slide over to make room
      const top = (o) => (o.parent ? top(byId(o.parent)) : o),
        dx = it.w + 70;
      d.items.filter((o) => top(o).x >= before.x).forEach((o) => (o.x += dx));
      it.x = before.x - dx;
      it.y = before.y;
      d.links = d.links.filter((l) => !(l.a === fromId && l.b === beforeId)).concat({ a: it.id, b: beforeId });
    }
    d.items.push(it);
    d.links.push({ a: fromId, b: it.id });
    settle(d, [it]);
  });
  select({ kind: 'card', id: it.id });
  focusTitle();
}
// Click the → handle of a Step: a new, empty Step joins it by an arrow (named after what the first one hands on), and the step menu opens on it.
function addBlankNext(fromId) {
  const d = deck(),
    from = byId(fromId);
  if (!from) return;
  const it = newBox('');
  place0(it, { x: from.x + from.w + 70 + it.w / 2, y: from.y + it.h / 2 });
  commit(() => {
    d.items.push(it);
    d.links.push({ a: fromId, b: it.id });
    settle(d, [it]);
  });
  select({ kind: 'card', id: it.id });
  setTimeout(() => {
    const el = els.get(it.id);
    if (el) openStepMenu(el.getBoundingClientRect(), (p) => fillStep(byId(it.id), p));
  }, 60);
}
function addPrompts(fid, names) {
  const d = deck(),
    f = byId(fid);
  if (!f) return;
  if (names && names.length === 1 && !pBox(names[0]) && f.kind === 'card' && isStep(f) && !f.text && !d.items.some((x) => x.parent === f.id) && kindOf(names[0]))
    return fillStep(f, names[0]);
  const have = new Set(d.items.filter((x) => x.parent === f.id).map((x) => x.name.toLowerCase()));
  const ps = (names || STARTERS[kindFor(f)] || promptsFor(f).filter((p) => !isOpt(p, f))).filter(
    (p) => !have.has(pName(p).toLowerCase()) || (names && names.length === 1 && (isRep(p) || isPart(p)))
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
          label: pBox(p) ? p.split('=')[0].split('|')[1] || lab(f) : 'Detail', // ">Title|Label=lines": the label sits between | and =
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
const isPart = (p) => pBox(p) && p.includes('|'); // ">Name|KIND=lines": a part of a step (Scale numbers in a Pipeline) may be added again, a fact (Detail) is asked once
const kindFor = (it) => kindKey(it);
// A step that has parts (Pipeline) offers them, not the steps of its kind: its menu is KIT.prompts under the step's own name.
const partsOf = (f) => {
  const n = ((/^do:[ \t]*(.+)$/im.exec(f.text || '') || [])[1] || '').trim().toLowerCase();
  return KIT.prompts[n] ? n : '';
};
// A small menu under the "+ details" button: pick one detail at a time, or a starter set.
function openDetMenu(id, btn) {
  closeDetMenu();
  const d = deck(),
    f = byId(id);
  if (!f) return;
  if (isStep(f) && kindFor(f) !== 'visualize') return openStepMenu(btn.getBoundingClientRect(), (p) => addPrompts(id, [p]), (partsOf(f) || lab(f)).toUpperCase());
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
  if (kindFor(f) === 'visualize') {
    // two separate lists, one at a time: Altair / Vega-Lite encodings, or chart types
    const enc = left.filter((p) => !p.includes('=') && COMMON.some((c) => pName(p).startsWith(c))),
      rare = left.filter((p) => !p.includes('=') && !COMMON.some((c) => pName(p).startsWith(c))),
      types = left.filter((p) => p.includes('='));
    const back = '<button class="blank" type="button" data-view="top">‹ Back</button>';
    const views = {
      top:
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
function buildPalette() {
  $('startBtn').onclick = () => {
    addBox(undefined, 'DATA');
    fillStep(byId(state.sel.id), stepsOfKind('DATA')[0]); // Read data: "what data do you want to work with?"
  };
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
