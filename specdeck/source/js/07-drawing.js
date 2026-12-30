// ================= canvas =================
const cv = $('cv'),
  world = $('world'),
  linksSvg = $('links'),
  tagsSvg = $('tagsvg'); // arrow names live in their own layer above the boxes, so a box can never cover one
const els = new Map();
function applyView() {
  const v = state.v;
  world.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.k + ')';
  world.style.setProperty('--ik', 1 / v.k);
  $('zl').textContent = Math.round(v.k * 100) + '%';
  if (typeof positionBar === 'function') positionBar();
}
const isSel = (it) => state.sel && state.sel.kind !== 'link' && state.sel.id === it.id;
function handles(it) {
  return '<i class="h menu" data-h="menu" title="Box menu (or right-click the box)">⋯</i>' + gripsOf(it);
}
function gripsOf(it) {
  const LK = '<i class="h link" data-h="link" title="Drag to another box to draw an arrow">→</i>';
  if (it.kind === 'frame')
    return it.collapsed
      ? LK
      : '<i class="h nw" data-h="nw"></i><i class="h ne" data-h="ne"></i><i class="h sw" data-h="sw"></i><i class="h se" data-h="se"></i>' +
          LK;
  if (it.collapsed) return '<i class="h link" data-h="link" title="Drag to another card to draw an arrow">→</i>';
  return '<i class="h nw" data-h="nw"></i><i class="h ne" data-h="ne"></i><i class="h sw" data-h="sw"></i><i class="h se" data-h="se"></i><i class="h link" data-h="link" title="Drag to another card to draw an arrow">→</i>';
}
// One line saying what a box does: its own text, else its answered Detail boxes (Insight last).
// Operations a program can do more than once (one box per column, say) stay in the menu after one is added.
const REPEATS = new Set(KIT.repeats);
const isRep = (p) => REPEATS.has(pName(p).toLowerCase());
const haveOf = (d, it) => new Set(d.items.filter((x) => x.parent === it.id).map((x) => x.name.toLowerCase()));
const leftOf = (d, it) => {
  const have = haveOf(d, it);
  return promptsFor(it).filter((p) => isRep(p) || !have.has(pName(p).toLowerCase()));
};
const pc = (it) => (it.ph ? ' ph' : '');
const dn = (it) => (it.ph ? 'Name this' : it.name); // a placeholder shows short text; its stored title stays unique so arrows still match
const canAdd = (it) => lab(it) !== 'Detail'; // the bottom + adds a new box inside; the questions list lives in the bar's More ▾
const BOXPLUS =
  '<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><rect x="1" y="1" width="16" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 4v6M6 7h6" stroke="currentColor" stroke-width="1.6"/></svg>';
const untyped = (d, it) => it.kind === 'card' && !lab(it) && !it.text && !d.items.some((x) => x.parent === it.id); // no type yet
const foot = (d, it) =>
  '<div class="ffoot">' +
  (leftOf(d, it).length || untyped(d, it) ? '<button class="fdet star" data-det="1" title="Prompts">*</button>' : '') +
  '<button class="fdet" data-add="1" title="Add a box inside">' +
  BOXPLUS +
  '</button></div>';
// A big block shows its kind before its title ("STEP · Rank countries"); a box inside one of the same kind does not repeat it.
// Box text with the words a prompt fills in (group:, select:, ...) in italics; the text itself stays plain.
const PROMPT_WORDS = new Set(
  Object.values(KIT.prompts)
    .concat(Object.values(SUB))
    .flat()
    .filter((p) => p.includes('=') && !p.startsWith('Chart type='))
    .flatMap((p) =>
      [
        ...p
          .split('=')
          .slice(1)
          .join('=')
          .matchAll(/^\s*([A-Za-z][\w ]*?)(?:\s*\([^)\n]*\))?:/gm)
      ].map((m) => m[1].toLowerCase())
    )
    .concat('do') // do: names the step in a Step box
);
const plainHTML = (t) =>
  esc(t).replace(/^(\s*(?:• )?)([A-Za-z][\w ]*?)(\s*\([^)\n]*\))?:/gm, (all, pre, w, br) =>
    PROMPT_WORDS.has(w.toLowerCase()) ? pre + '<em>' + w + (br || '') + ':</em>' : all
  );
// Two or more "• name: definition" lines in a row show as two aligned columns. The text itself stays as typed.
// The name is one word, or one of the prompt words that has a space ("new column", "one row is a").
// Letters may carry accents (black_résumés). A definition with " | " in it is split into more columns: "• coins: n = 10 | p = 0.5".
const COLUMN_LINE = /^[ \t]*• ([\p{L}_][\p{L}\p{N}_ ]*):[ \t]+(\S.*)$/u;
const isColumnName = (w) => !w.includes(' ') || PROMPT_WORDS.has(w.toLowerCase());
function textHTML(t) {
  const out = [];
  let plain = [],
    rows = [];
  const endPlain = () => {
    if (plain.length) out.push(plainHTML(plain.join('\n')));
    plain = [];
  };
  const endRows = () => {
    if (rows.length === 1) plain.push(rows[0][0]);
    else if (rows.length) {
      endPlain();
      const cells = rows.map((m) => m[2].split(' | ')),
        k = Math.max(...cells.map((c) => c.length));
      out.push(
        (k > 1 ? '<div class="cols multi" style="grid-template-columns:repeat(' + (k + 1) + ',auto)">' : '<div class="cols">') +
          rows
            .map(
              (m, i) =>
                '<div><b>' + esc(m[1]) + '</b></div>' +
                cells[i]
                  .map((c, j) =>
                    // the last cell of a short row fills the rest of the row
                    j === cells[i].length - 1 && j < k - 1
                      ? '<div style="grid-column:span ' + (k - j) + '">' + esc(c.trim()) + '</div>'
                      : '<div>' + esc(c.trim()) + '</div>'
                  )
                  .join('')
            )
            .join('') +
          '</div>'
      );
    }
    rows = [];
  };
  String(t || '')
    .split('\n')
    .forEach((line) => {
      const m = line.match(COLUMN_LINE);
      if (m && isColumnName(m[1])) rows.push(m);
      else {
        endRows();
        plain.push(line);
      }
    });
  endRows();
  endPlain();
  return out.join(''); // the table is a block, so no line break is needed on either side of it
}
function showKind(it, d) {
  const l = showLab(it),
    p = it.parent && d.items.find((i) => i.id === it.parent);
  if (!l || l.toLowerCase() === dn(it).trim().toLowerCase()) return false;
  return !p || showLab(p) !== l;
}
// a small box does not repeat the kind of the box it is in
function cardKind(it, d) {
  const l = showLab(it),
    p = it.parent && d.items.find((i) => i.id === it.parent);
  return p && showLab(p) === l ? '' : l;
}
// ----- burger view: a folded Step box (or a step inside a Step box) drawn as a burger, what comes in on top and what goes out below;
// a view only, nothing in the deck changes except where boxes sit to make room -----
function isBurger(it, d) {
  if (!state.burgers || !it.collapsed || ioKind(it)) return false;
  if (isStep(it)) return true;
  const p = it.parent && d.items.find((i) => i.id === it.parent);
  return !!p && isStep(p);
}
// a folded Step at the edge of a chain is a tile: IN where nothing is handed to it, OUT where it hands nothing on
function ioKind(it) {
  const d = deck();
  if (!d || !state.burgers || !it.collapsed || it.parent || !isStep(it)) return '';
  const handsIn = d.links.some((l) => l.b === it.id),
    handsOn = d.links.some((l) => l.a === it.id);
  return handsOn && !handsIn ? 'in' : handsIn && !handsOn ? 'out' : '';
}
const BURGER_W = 300;
// title above (a box with steps), a pill bun on top, one patty per step, a pill bun below
function burgerSize(it) {
  const d = deck();
  if (!d) return null;
  if (ioKind(it)) return { w: 140, h: 104 };
  if (!isBurger(it, d)) return null;
  if (it.kind === 'frame') return { w: BURGER_W, h: 84 + 37 * d.items.filter((i) => i.parent === it.id).length };
  return { w: Math.min(BURGER_W, it.w), h: 96 }; // a folded step keeps its card's width, so the box around it does not have to grow
}
// what comes in (used here, not made here) and what goes out (made here, not used here), from the box and everything inside it
function burgerNames(d, it) {
  const m = mapOf(d),
    ns = d.items.filter((i) => up(m, i.id).some((x) => x.id === it.id)).map(namesIn),
    made = [...new Set(ns.flatMap((n) => n.made))],
    used = [...new Set(ns.flatMap((n) => n.used))];
  // A step may change a data frame under the same name (input: x, output: x): that name goes in and comes out.
  const inn = used.filter((n) => !ns.some((b) => b.made.includes(n) && !b.used.includes(n))), // not first made in here
    out = made.filter((n) => !ns.some((b) => b.used.includes(n) && !b.made.includes(n))); // not used up in here
  return { inn, out };
}
function burgerHTML(it, d, h) {
  const { inn, out } = burgerNames(d, it),
    fr = it.kind === 'frame',
    pats = fr ? d.items.filter((i) => i.parent === it.id) : [it];
  return (
    '<div class="ctile bgr ' + (fr ? 'fr' : 'cd') + '"><button class="tgl" data-toggle="1" title="Expand">▸</button>' +
    (fr ? '<div class="bt"><b class="ttl' + pc(it) + '">' + esc(dn(it)) + '</b></div>' : '') +
    '<div class="bun top">' + (inn.length ? 'input: ' + esc(inn.join(', ')) : '&nbsp;') + '</div>' +
    pats.map((q) => '<div class="pat"><b class="ttl">' + esc(q === it ? dn(it) : q.name) + '</b></div>').join('') +
    '<div class="bun bot">' + (out.length ? 'output: ' + esc(out.join(', ')) : '&nbsp;') + '</div></div>' +
    h
  );
}
// burger view: an open Step box is a big burger, a wide top bun above its steps and a wide bottom bun below them
function bigBuns(it, d) {
  if (!state.burgers || !isStep(it)) return '';
  const { inn, out } = burgerNames(d, it);
  return (
    '<div class="bigbun top">' + (inn.length ? 'input: ' + esc(inn.join(', ')) : '&nbsp;') + '</div>' +
    '<div class="bigbun bot">' + (out.length ? 'output: ' + esc(out.join(', ')) : '&nbsp;') + '</div>'
  );
}
function ioHTML(it, h) {
  return (
    '<div class="ctile io"><button class="tgl" data-toggle="1" title="Expand">▸</button><b class="ioL">' +
    (ioKind(it) === 'in' ? 'IN' : 'OUT') + '</b><span class="ioN">' + esc(dn(it)) + '</span></div>' + h
  );
}
function itemHTML(it, d) {
  const h = isSel(it) ? handles(it) : '',
    l = showLab(it);
  if (it.kind === 'frame') {
    const meta = [it.step ? 'step ' + it.step : '', l ? esc(l) : ''].filter(Boolean).join(' · ');
    if (it.collapsed) {
      if (ioKind(it)) return ioHTML(it, h);
      if (isBurger(it, d)) return burgerHTML(it, d, h);
      return (
        '<div class="ctile"><button class="tgl" data-toggle="1" title="Expand">▸</button><div class="cn"><div class="tg">' +
        (meta || '&nbsp;') +
        '</div><b class="ttl' +
        pc(it) +
        '">' +
        esc(dn(it)) +
        '</b></div></div>' +
        h
      );
    }
    const fc = colorOf(it),
      meta2 = it.step ? 'step ' + it.step : '';
    return (
      '<div class="ft' +
      (showKind(it, d) ? ' two' : '') +
      '" data-ft="1"' +
      (fc ? ' style="background:' + fc + '"' : '') +
      '><button class="tgl" data-toggle="1" title="Collapse">▾</button>' +
      (showKind(it, d) ? '<i class="fk">' + esc(l) + '</i>' : '') + // the kind in small capitals above the title, as on Question and Answer (I-125)
      '<b class="ttl' +
      pc(it) +
      '">' +
      esc(dn(it)) +
      '</b>' +
      (meta2 ? '<span>' + meta2 + '</span>' : '') +
      '</div>' +
      (it.th ? '<div class="ftxt" style="height:' + (it.th - 4) + 'px">' + plainHTML(it.text || '') + '</div>' : '') +
      (canAdd(it) ? foot(d, it) : '') +
      bigBuns(it, d) +
      h
    );
  }
  if (it.collapsed) {
    if (ioKind(it)) return ioHTML(it, h);
    if (isBurger(it, d)) return burgerHTML(it, d, h);
    const meta = [it.step ? 'step ' + it.step : '', l ? esc(l) : ''].filter(Boolean).join(' · ');
    return (
      '<div class="ctile"><button class="tgl" data-toggle="1" title="Expand">▸</button><div class="cn"><div class="tg">' +
      (meta || '&nbsp;') +
      '</div><b class="ttl' +
      pc(it) +
      '">' +
      esc(dn(it)) +
      '</b></div></div>' +
      h
    );
  }
  const colbl = lab(it) !== 'Detail' ? '<button class="tgl ctg" data-toggle="1" title="Collapse">▾</button>' : '';
  return (
    '<div class="in' +
    (colbl ? ' ci' : '') +
    '">' +
    (it.step || cardKind(it, d)
      ? '<div class="tg">' + (it.step ? '<span class="stp">' + esc(it.step) + '</span>' : '') + esc(cardKind(it, d)) + '</div>'
      : colbl
        ? '<div class="tg">&nbsp;</div>'
        : '') +
    '<div class="nm ttl' +
    pc(it) +
    '">' +
    esc(dn(it)) +
    '</div>' +
    '<div class="bd' +
    (it.text ? '' : ' empty') +
    '">' +
    textHTML(it.text) +
    '</div></div>' +
    (canAdd(it) ? foot(d, it) : '') +
    colbl +
    h
  );
}
function place(it, el) {
  const r = vr(it);
  el.style.left = r.x + 'px';
  el.style.top = r.y + 'px';
  el.style.width = r.w + 'px';
  el.style.height = r.h + 'px';
}
function renderCanvas() {
  {
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest('#world') && /^(TEXTAREA|INPUT)$/.test(ae.tagName)) ae.blur();
  } // finish any open editor first; redrawing under it re-enters this function
  const d = deck(),
    hid = hiddenSet(d),
    seen = new Set();
  if (state.sel && state.sel.kind !== 'link' && hid.has(state.sel.id)) state.sel = null;
  d.items.forEach((it) => {
    if (hid.has(it.id)) return;
    seen.add(it.id);
    let el = els.get(it.id);
    if (!el) {
      el = document.createElement('div');
      el.dataset.id = it.id;
      world.appendChild(el);
      els.set(it.id, el);
    }
    el.className =
      (it.kind === 'frame' ? 'frame' + (it.collapsed ? ' collapsed' : '') : 'card') +
      (isSel(it) ? ' sel' : '') +
      (it.kind === 'card' && !it.collapsed && canAdd(it) ? ' hd' : '') +
      (isBurger(it, d) ? ' burger' : '') +
      (ioKind(it) ? ' io ' + ioKind(it) : '') +
      (state.burgers && it.kind === 'frame' && !it.collapsed && isStep(it) ? ' bare' : '') + // burger view: an open Step box shows only its steps
      '';
    place(it, el);
    // an open box shows its colour as a stripe behind its kind and title, like a box with boxes inside; a box inside another, or folded, is all colour
    const stripe = it.kind === 'card' && !it.parent && !it.collapsed && !isBurger(it, d) && !ioKind(it) && !!colorOf(it);
    el.classList.toggle('stripe', stripe);
    el.style.setProperty('--kc', stripe ? colorOf(it) : '');
    el.style.background = stripe || isBurger(it, d) || ioKind(it) ? '' : it.kind === 'card' || it.collapsed ? colorOf(it) : '';
    el.innerHTML = itemHTML(it, d);
  });
  els.forEach((el, id) => {
    if (!seen.has(id)) {
      const ae = document.activeElement;
      if (ae && ae !== document.body && el.contains(ae)) ae.blur();
      if (el.parentNode) el.remove();
      els.delete(id);
    }
  });
  renderLinks();
  $('empty').style.display = d.items.length ? 'none' : 'flex';
  positionBar();
}
function edge(r, toward) {
  const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 },
    dx = toward.x - c.x,
    dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const t = Math.min(r.w / 2 / (Math.abs(dx) || 1e-9), r.h / 2 / (Math.abs(dy) || 1e-9));
  return { x: c.x + dx * t, y: c.y + dy * t };
}
// ----- names on arrows: what one box hands to the next, read from what is already typed -----
const OUT_WORD = /^output$/i,
  IN_WORD = /^(input|merge with)$/i;
// a second data frame: "data (dataframe):" is read and "test (dataframe):" is made (the bracket keeps a Data box or a plain "test:" line out of it)
const SECOND = { data: 'input', test: 'output' };
// {made, used}: the names in one box, from "word: name" lines (the name may be on the next line) or a box titled by the word
function namesIn(it) {
  const made = [],
    used = [],
    outOnly = []; // names a box makes (not just changes)
  const put = (word, value) => {
    const n = (value.trim().match(/^[A-Za-z_]\w*/) || [])[0];
    if (!n) return;
    if (OUT_WORD.test(word)) outOnly.push(n);
    if (OUT_WORD.test(word)) made.push(n);
    if (IN_WORD.test(word)) used.push(n);
  };
  const lines = (it.text || '').split('\n');
  lines.forEach((line, i) => {
    const m = line.match(/^\s*(?:[•*]\s*)?([A-Za-z_ ]+?)\s*(?:\([^)]*\))?\s*:\s*(.*)$/); // "output (dataframe): name": the parentheses name the type
    const next = lines[i + 1] || '';
    const two = m && /\(\s*dataframe\s*\)\s*:/i.test(line) && SECOND[m[1].toLowerCase()];
    if (m) put(two || m[1], m[2] || (next.includes(':') ? '' : next)); // an empty field does not take the next field's word
  });
  if (!(lines[0] || '').includes(':')) put((it.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim(), lines[0] || '');
  return { made, used, outOnly };
}
// the names made somewhere in box a (or inside it) and used somewhere in box b.
// A box that names no data at all (not filled in yet) takes them from its neighbour: what it is given, or has to make.
function passed(d, m, a, b) {
  const within = (top) => d.items.filter((i) => up(m, i.id).some((x) => x.id === top.id)).map(namesIn),
    na = within(a),
    nb = within(b),
    blank = (ns) => ns.every((n) => !n.made.length && !n.used.length),
    made = na.flatMap((n) => n.made),
    used = nb.flatMap((n) => n.used),
    wanted = new Set(used);
  if (blank(na)) return [...new Set(used)];
  if (blank(nb)) return [...new Set(made)];
  return [...new Set(made)].filter((n) => wanted.has(n));
}
const tagSize = (names) => ({ w: Math.max(...names.map((n) => n.length)) * 7.9 + 18, h: names.length * 17 + 9 });
// After loading or folding: where the arrow or its names do not fit between two boxes side by side (or one above the other), move the
// later one along, with everything level with it or beyond it, so order and rows stay as they were.
function dropRoom(d) {
  d.items.forEach((c) => {
    for (const p of ['x', 'y']) {
      c[p] -= c['name' + p] || 0;
      delete c['name' + p];
    }
  });
}
function roomForNames(d) {
  d.links.forEach((l) => {
    const m = mapOf(d);
    if (!m.has(l.a) || !m.has(l.b)) return;
    const a = proxyOf(m, m.get(l.a)),
      b = proxyOf(m, m.get(l.b));
    if (a === b || a.parent !== b.parent) return;
    const folded = a.collapsed || b.collapsed;
    const names = passed(d, m, a, b);
    if (!names.length && !folded) return; // open boxes move only for a name
    const size = names.length ? tagSize(names) : { w: 24, h: 24 }; // a bare arrow still needs to be seen
    for (const [pos, len, cross, side] of [
      ['x', 'w', 'y', 'h'],
      ['y', 'h', 'x', 'w']
    ]) {
      const ra = vr(a),
        rb = vr(b);
      if (ra[cross] >= rb[cross] + rb[side] || rb[cross] >= ra[cross] + ra[side]) continue; // not in line
      const [first, then] = ra[pos] <= rb[pos] ? [ra, rb] : [rb, ra],
        by = Math.ceil(size[len] + 36 - (then[pos] - first[pos] - first[len]));
      if (by <= 0) continue;
      const from = then[pos];
      d.items
        .filter((o) => o.parent === a.parent && o[pos] >= from - 1)
        .forEach((o) => [o, ...descendants(d, o)].forEach((c) => {
          c[pos] += by;
          c['name' + pos] = (c['name' + pos] || 0) + by; // taken back before the next fold
        }));
      growFrames(d);
    }
  });
}
// The names on an arrow, one per line: on the arrow where there is room, else just clear of the two boxes
// (the boxes are never moved to make room)
function tagSpot(p, q, names, ra, rb) {
  const { w, h } = tagSize(names);
  let x = (p.x + q.x) / 2,
    y = (p.y + q.y) / 2,
    stem = null;
  if (Math.abs(q.x - p.x) < w + 16 && Math.abs(q.y - p.y) < h + 16) {
    if (Math.abs(q.x - p.x) >= Math.abs(q.y - p.y)) {
      const top = Math.min(ra.y, rb.y) - h / 2 - 8;
      stem = [x, y, x, top];
      y = top;
    } else {
      const side = Math.max(ra.x + ra.w, rb.x + rb.w) + w / 2 + 8;
      stem = [x, y, side, y];
      x = side;
    }
  }
  return { x, y, stem };
}
function tagSVG(p, q, names, ra, rb) {
  const { x, y, stem } = tagSpot(p, q, names, ra, rb);
  return (
    (stem ? `<line class="lstem" x1="${stem[0]}" y1="${stem[1]}" x2="${stem[2]}" y2="${stem[3]}"/>` : '') + tagAt(x, y, names)
  );
}
// Does a line run behind some box other than the two the arrow joins (or the boxes holding them)?
function blocker(d, m, a, b) {
  const skip = new Set();
  [a, b].forEach((end) => {
    for (let i = end; i; i = m.get(i.parent)) skip.add(i.id);
  });
  const hid = hiddenSet(d),
    rects = d.items.filter((o) => !skip.has(o.id) && !hid.has(o.id) && (o.kind === 'card' || o.collapsed)).map(vr);
  return (s, t) =>
    rects.some((r) => {
      // clip the line s–t to the box, side by side
      let lo = 0,
        hi = 1;
      for (const [at, to, min, max] of [
        [s.x, t.x - s.x, r.x + 1, r.x + r.w - 1],
        [s.y, t.y - s.y, r.y + 1, r.y + r.h - 1]
      ]) {
        if (!to) {
          if (at < min || at > max) return false;
          continue;
        }
        const u = (min - at) / to,
          v = (max - at) / to;
        lo = Math.max(lo, Math.min(u, v));
        hi = Math.min(hi, Math.max(u, v));
      }
      return lo < hi;
    });
}
// Where a straight arrow starts and ends. Normally it aims centre to centre. If that would run behind another box, and
// the boxes are one left of the other, it goes from side to side instead, which stays in the space between their columns.
function route(d, m, a, b) {
  const ra = vr(a),
    rb = vr(b),
    p = edge(ra, { x: rb.x + rb.w / 2, y: rb.y + rb.h / 2 }),
    q = edge(rb, { x: ra.x + ra.w / 2, y: ra.y + ra.h / 2 });
  if (rb.x < ra.x + ra.w) return { p, q };
  const blocked = blocker(d, m, a, b);
  if (!blocked(p, q)) return { p, q };
  const s = { x: ra.x + ra.w, y: ra.y + ra.h / 2 },
    t = { x: rb.x, y: rb.y + rb.h / 2 };
  return blocked(s, t) ? { p, q } : { p: s, q: t };
}
// Two or more arrows leaving one box for boxes to its right share a trunk and turn at right angles. A name they all
// carry is written once, on the trunk; different names go on their own branches.
function trunks(d, m) {
  const out = new Map();
  if (state.burgers) return out;
  const from = new Map();
  d.links.forEach((l) => {
    if (!m.has(l.a) || !m.has(l.b)) return;
    const a = proxyOf(m, m.get(l.a)),
      b = proxyOf(m, m.get(l.b));
    if (a === b || vr(b).x < vr(a).x + vr(a).w + 40) return;
    const g = from.get(a.id) || { a, to: [] };
    g.to.push({ b, key: l.a + '>' + l.b });
    from.set(a.id, g);
  });
  const columns = new Map(); // forks into the same column get their own trunk, a little apart
  [...from.values()]
    .sort((u, v) => vr(u.a).y - vr(v.a).y)
    .forEach(({ a, to }) => {
      const ra = vr(a),
        s = { x: ra.x + ra.w, y: ra.y + ra.h / 2 },
        near = Math.min(...to.map((o) => vr(o.b).x)),
        same = new Set(to.map((o) => passed(d, m, a, o.b).join())).size === 1,
        col = Math.round(near / 40),
        i = columns.get(col) || 0,
        x = same ? near - 22 - 12 * i : s.x + 14 + 12 * i;
      if (x < s.x + 8 || x > near - 12) return;
      const ok = to.filter((o) => {
        const rb = vr(o.b),
          y = rb.y + rb.h / 2,
          blocked = blocker(d, m, a, o.b);
        return !blocked(s, { x, y: s.y }) && !blocked({ x, y: s.y }, { x, y }) && !blocked({ x, y }, { x: rb.x, y });
      });
      if (new Set(ok.map((o) => o.b.id)).size < 2) return;
      columns.set(col, i + 1);
      ok.forEach((o, n) => {
        const rb = vr(o.b),
          y = rb.y + rb.h / 2;
        out.set(o.key, {
          pts: [s, { x, y: s.y }, { x, y }, { x: rb.x, y }],
          tag: !same ? { x: (x + rb.x) / 2, y } : n ? null : { x: (s.x + x) / 2, y: s.y }
        });
      });
    });
  return out;
}
// One arrow that would slant steeply (more than about 15 degrees) turns at right angles instead, half way across the gap.
// It stays straight where the turns would run behind a box, or where its name would not fit in the gap.
function elbow(d, m, a, b, p, q, names) {
  const ra = vr(a),
    rb = vr(b),
    gap = rb.x - ra.x - ra.w;
  if (state.burgers || gap < 40 || Math.abs(q.y - p.y) <= 0.27 * Math.abs(q.x - p.x)) return null;
  if (names.length && tagSize(names).w > gap - 16) return null;
  const s = { x: ra.x + ra.w, y: ra.y + ra.h / 2 },
    t = { x: rb.x, y: rb.y + rb.h / 2 },
    x = s.x + gap / 2,
    blocked = blocker(d, m, a, b);
  if (blocked(s, { x, y: s.y }) || blocked({ x, y: s.y }, { x, y: t.y }) || blocked({ x, y: t.y }, t)) return null;
  return { pts: [s, { x, y: s.y }, { x, y: t.y }, t], tag: { x, y: (s.y + t.y) / 2 } };
}
// The saved pictures (PNG and notebook diagram) draw the same arrow shapes as the screen. They never show burgers,
// so the shapes are worked out with burger view off. Returns, for a link a → b, the points its line runs through,
// the data names it carries and where their label goes (null when another branch of a fork carries it).
function exportArrows(d, m) {
  const plain = (fn) => {
    const was = state.burgers;
    state.burgers = false;
    try {
      return fn();
    } finally {
      state.burgers = was;
    }
  };
  const fork = plain(() => trunks(d, m));
  return (l, a, b) =>
    plain(() => {
      const names = passed(d, m, a, b),
        { p, q } = route(d, m, a, b),
        t = fork.get(l.a + '>' + l.b) || elbow(d, m, a, b, p, q, names),
        tag = !names.length ? null : t ? t.tag : tagSpot(p, q, names, vr(a), vr(b));
      return { pts: t ? t.pts : [p, q], names, tag };
    });
}
// the space one arrow's label takes, so a saved picture is made big enough to hold it
const tagRect = ({ names, tag }) => {
  const { w, h } = tagSize(names);
  return { x: tag.x - w / 2, y: tag.y - h / 2, w, h };
};
const tagAt = (x, y, names) => {
  const { w, h } = tagSize(names);
  return (
    `<rect class="ltag" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="9"/>` +
    names.map((n, i) => `<text class="ltxt" x="${x}" y="${y - h / 2 + 18 + i * 17}">${esc(n)}</text>`).join('')
  );
};
// The blue → sits mid-way down the right side. Where an arrow or a name is already there, it moves along that side.
function placeHandles() {
  const m = mapOf(deck()),
    k = parseFloat(getComputedStyle(cv).getPropertyValue('--ik')) || 1;
  const segs = [];
  linksSvg.querySelectorAll('[data-lk]').forEach((l) => {
    const v = l.tagName === 'line' ? ['x1', 'y1', 'x2', 'y2'].map((a) => +l.getAttribute(a)) : l.getAttribute('points').split(/[ ,]+/).map(Number);
    for (let i = 0; i + 3 < v.length; i += 2) segs.push(v.slice(i, i + 4));
  });
  const names = [...tagsSvg.querySelectorAll('rect.ltag')].map((r) => ['x', 'y', 'width', 'height'].map((a) => +r.getAttribute(a)));
  const busy = (x, y) =>
    segs.some(([px, py, qx, qy]) => {
      const dx = qx - px,
        dy = qy - py,
        t = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(px + t * dx - x, py + t * dy - y) < 14 * k;
    }) || names.some(([nx, ny, w, h]) => x > nx - 9 * k && x < nx + w + 9 * k && y > ny - 9 * k && y < ny + h + 9 * k);
  els.forEach((el, id) => {
    const h = el.querySelector(':scope > .h.link'),
      it = m.get(id);
    if (!h || !it) return;
    const r = vr(it);
    const f = [0.5, 0.75, 0.25, 0.9, 0.1].find((f) => !busy(r.x + r.w + 18 * k, r.y + r.h * f));
    h.style.top = f && f !== 0.5 ? f * 100 + '%' : '';
  });
}
function renderLinks() {
  const d = deck(),
    m = mapOf(d);
  let h =
    '<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#3b4148"/></marker><marker id="ars" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#2f5fb3"/></marker></defs>';
  let tags = ''; // drawn after every line, so no line crosses a name
  h = h.replace(
    '</defs>',
    '<marker id="arf" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#3b4148"/></marker></defs>'
  );
  const fork = trunks(d, m);
  let top = ''; // the selected arrow is drawn last, over any trunk it shares
  d.links.forEach((l) => {
    const a0 = m.get(l.a),
      b0 = m.get(l.b);
    if (!a0 || !b0) return;
    const a = proxyOf(m, a0),
      b = proxyOf(m, b0);
    if (a === b) return;
    const ra = vr(a),
      rb = vr(b);
    let { p, q } = route(d, m, a, b);
    const big = (x) => state.burgers && x.kind === 'frame' && !x.collapsed && isStep(x); // an open Step box in burger view: wide buns just outside its edges, where its arrows end
    if (isBurger(a, d) && rb.x >= ra.x + ra.w) p = { x: ra.x + ra.w, y: ra.y + ra.h - 14 };
    if (isBurger(b, d) && ra.x + ra.w <= rb.x) q = { x: rb.x, y: rb.y + (b.kind === 'frame' ? 39 : 14) };
    if (big(a) && rb.x >= ra.x + ra.w) p = { x: ra.x + ra.w, y: ra.y + ra.h + 21 };
    if (big(b) && ra.x + ra.w <= rb.x) q = { x: rb.x, y: rb.y - 21 };
    const key = l.a + '>' + l.b;
    const sel = state.sel && state.sel.kind === 'link' && state.sel.key === key,
      dash = a !== a0 || b !== b0 ? ' stroke-dasharray="7 5"' : '',
      names = passed(d, m, a, b);
    const t = fork.get(key) || elbow(d, m, a, b, p, q, names),
      at = t ? t.pts.map((o) => o.x + ',' + o.y).join(' ') : '';
    if (names.length && (!t || t.tag)) tags += t ? tagAt(t.tag.x, t.tag.y, names) : tagSVG(p, q, names, ra, rb);
    const shape = t ? '<polyline fill="none" points="' + at + '"' : '<line x1="' + p.x + '" y1="' + p.y + '" x2="' + q.x + '" y2="' + q.y + '"';
    const drawn =
      shape +
      ' stroke="' +
      (sel ? '#2f5fb3' : '#3b4148') +
      '" stroke-width="' +
      (names.length ? 5 : sel ? 3.5 : 2.2) +
      '"' +
      dash +
      ' marker-end="url(#' +
      (sel ? 'ars' : names.length ? 'arf' : 'ar') +
      ')"/>';
    if (sel) top += drawn;
    else h += drawn;
    h += shape + ' class="lk" data-lk="' + key + '" stroke="transparent" stroke-width="16"/>';
  });
  h += top;
  tagsSvg.innerHTML = tags;
  h += '<line id="tmp" stroke="#2f5fb3" stroke-width="2.5" stroke-dasharray="6 4" style="display:none"/>';
  linksSvg.innerHTML = h;
  placeHandles();
}
const rectOf = () => cv.getBoundingClientRect();
function toWorld(e) {
  const r = rectOf(),
    v = state.v;
  return { x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k };
}
const snapv = (n, e) => (e && e.altKey ? n : Math.round(n / 10) * 10);

function fit() {
  const d = deck(),
    r = rectOf(),
    hid = hiddenSet(d),
    vis = d.items.filter((i) => !hid.has(i.id)).map(vr);
  if (!vis.length) {
    state.v = { x: r.width / 2 - 200, y: 80, k: 1 };
    applyView();
    return;
  }
  const x0 = Math.min(...vis.map((i) => i.x)),
    y0 = Math.min(...vis.map((i) => i.y));
  const x1 = Math.max(...vis.map((i) => i.x + i.w)),
    y1 = Math.max(...vis.map((i) => i.y + i.h));
  const k = Math.max(0.15, Math.min(1.1, (r.width - 90) / (x1 - x0), (r.height - 90) / (y1 - y0)));
  state.v = { k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: (r.height - (y1 - y0) * k) / 2 - y0 * k };
  applyView();
}
function zoomAt(f, sx, sy) {
  const v = state.v,
    k2 = Math.max(0.15, Math.min(2.5, v.k * f)),
    r = k2 / v.k;
  state.v = { k: k2, x: sx - (sx - v.x) * r, y: sy - (sy - v.y) * r };
  applyView();
}
cv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const r = rectOf();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  },
  { passive: false }
);
$('zi').onclick = () => {
  const r = rectOf();
  zoomAt(1.25, r.width / 2, r.height / 2);
};
$('zo').onclick = () => {
  const r = rectOf();
  zoomAt(0.8, r.width / 2, r.height / 2);
};
$('fit').onclick = fit;
// Double-click an arrow to travel along it: to the end that is not the selected box, else to the head (the next box). Zoom stays.
const up = (m, id) => {
  const a = [];
  for (let i = m.get(id); i; i = m.get(i.parent)) a.push(i);
  return a;
};
function followArrow(line) {
  const d = deck(),
    l = d.links.find((x) => x.a + '>' + x.b === line.dataset.lk);
  if (!l) return;
  const m = mapOf(d),
    on = state.fromBox && byId(state.fromBox) ? state.fromBox : null,
    atTail = (id) => id === l.a || up(m, id).some((i) => i.id === l.a),
    atHead = (id) => id === l.b || up(m, id).some((i) => i.id === l.b),
    back = on && atHead(on) && !atTail(on);
  const it = proxyOf(m, byId(back ? l.a : l.b)),
    r = rectOf(),
    b = vr(it),
    k = state.v.k;
  select({ kind: it.kind, id: it.id });
  state.fromBox = it.id;
  state.barOn = false;
  inspector();
  // centred, or from its top-left corner when it is bigger than the view
  state.v = {
    k,
    x: b.w * k <= r.width - 40 ? r.width / 2 - (b.x + b.w / 2) * k : 20 - b.x * k,
    y: b.h * k <= r.height - 40 ? r.height / 2 - (b.y + b.h / 2) * k : 20 - b.y * k
  };
  applyView();
  state.zoomT = Date.now(); // the browser's own double-click that follows must not add anything
}
// When writing starts, bring that box up close; Fit goes back. A box with boxes inside: only its title and text count.
function zoomToWrite(it) {
  const r = rectOf(),
    b = vr(it);
  if (!r.width || !r.height) return;
  const open = it.kind === 'frame' && !it.collapsed;
  if (open) b.h = Math.min(b.h, 44 + (it.th || 0) + 40);
  const k = Math.max(1, Math.min(Math.max(state.v.k, 1.6), (r.width - 60) / b.w));
  const x = b.w * k <= r.width - 40 ? (r.width - b.w * k) / 2 : 20;
  const top = Math.min(90, r.height / 5);
  const y = open ? top : Math.max(top, (r.height - b.h * k) / 2); // a big box sits high, so its boxes show below
  state.v = { k, x: x - b.x * k, y: y - b.y * k };
  applyView();
  state.zoomT = Date.now();
}
// The second click of a double-click arrives after the view has moved: ignore it, so typing stays open.
['pointerdown', 'dblclick'].forEach((n) =>
  $('cv').addEventListener(
    n,
    (e) => {
      if (Date.now() - (state.zoomT || 0) < 450 && !e.target.closest('#zoomctl, #bar')) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  )
);
// While typing, a growing box must not run off the bottom of the window.
function keepInView(el) {
  const over = el.getBoundingClientRect().bottom - (rectOf().bottom - 24);
  if (over > 0) {
    state.v.y -= over;
    applyView();
  }
}
