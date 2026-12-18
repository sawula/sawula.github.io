// ----- structure helpers (membership is explicit: item.parent = frame id) -----
const CW = 220,
  GAP = 14,
  FHEAD = 38,
  TILE_W = 290,
  TILE_H = 64;
// A box that holds others still shows its own text: a strip under the header, th pixels tall, with the children below it.
const thOf = (f) => {
  const t = (f.text || '').trim();
  if (!t) return 0;
  const w = Math.max(120, (f.w || 260) - 24);
  return Math.min(260, 12 + 16 * t.split('\n').reduce((n, p) => n + Math.max(1, Math.ceil((p.length * 6.9) / w)), 0));
};
const hdOf = (f) => FHEAD + (f.th || 0);
function cardH(c) {
  const t = c.text || '';
  const lines = Math.ceil(t.length / 30) + (t.split('\n').length - 1);
  const hd = canAdd(c) ? 30 : 0;
  return Math.max(88 + hd, Math.min(400, 68 + hd + 16 * lines));
}
const mapOf = (d) => new Map(d.items.map((i) => [i.id, i]));
function hiddenSet(d) {
  const m = mapOf(d),
    hid = new Set();
  d.items.forEach((it) => {
    let p = it.parent,
      n = 0;
    while (p && n++ < 50) {
      const f = m.get(p);
      if (!f) break;
      if (f.collapsed) {
        hid.add(it.id);
        break;
      }
      p = f.parent;
    }
  });
  return hid;
}
function proxyOf(m, it) {
  let res = it,
    p = it.parent,
    n = 0;
  while (p && n++ < 50) {
    const f = m.get(p);
    if (!f) break;
    if (f.collapsed) res = f;
    p = f.parent;
  }
  return res;
}
// A collapsed box is a tile; it grows taller (up to 5 lines) so its summary can wrap instead of being cut off.
const vrPlain = (it) =>
  it.collapsed
    ? { x: it.x, y: it.y, w: it.kind === 'frame' ? Math.min(TILE_W, it.w) : it.w, h: TILE_H }
    : { x: it.x, y: it.y, w: it.w, h: it.h };
// burger view: a folded Process box is a burger and a folded Data or Output box a squarer IN or OUT tile (sizes in burgerSize); exports use vrPlain
const vr = (it) => {
  const b = state.burgers && it.collapsed && burgerSize(it);
  return b ? { x: it.x, y: it.y, w: b.w, h: b.h } : vrPlain(it);
};
function descendants(d, f) {
  const out = [],
    stack = [f.id];
  while (stack.length) {
    const id = stack.pop();
    d.items.forEach((i) => {
      if (i.parent === id) {
        out.push(i);
        if (i.kind === 'frame') stack.push(i.id);
      }
    });
  }
  return out;
}
// A box is a "frame" exactly when something is inside it; otherwise it is a plain card.
function syncKinds(d) {
  const has = new Set();
  d.items.forEach((i) => {
    if (i.parent) has.add(i.parent);
  });
  d.items.forEach((it) => {
    if (has.has(it.id)) {
      it.kind = 'frame';
    } else if (it.kind === 'frame') {
      it.kind = 'card';
      delete it.collapsed;
      it.w = CW;
      it.h = cardH(it);
    } else it.kind = 'card';
  });
}
// Membership only changes when the user does it: dragging a box in or out (adopt = the dragged box) or a menu action.
// Expanding, collapsing, resizing and reloading never move a box into or out of another.
// A dragged box joins the open box you see under its centre (an inner box before the one around it); a frame it leaves shrinks to fit what is left.
// `onto` (a drag): a box with nothing inside takes it too, when the centre is near its middle, and the newcomer is put in a free spot.
// Of two boxes under the same spot: the one inside the other, else the one drawn on top.
function over(d, a, b) {
  const m = mapOf(d),
    within = (x, y) => {
      let p = x.parent,
        n = 0;
      while (p && n++ < 50) {
        if (p === y.id) return true;
        p = m.get(p) && m.get(p).parent;
      }
      return false;
    };
  if (within(a, b)) return true;
  if (within(b, a)) return false;
  const z = (f) => (f.kind === 'frame' && !f.collapsed ? 1 : 3);
  if (z(a) !== z(b)) return z(a) > z(b);
  const A = els.get(a.id),
    B = els.get(b.id);
  return !!(A && B && B.compareDocumentPosition(A) & Node.DOCUMENT_POSITION_FOLLOWING);
}
function dropTarget(d, it, onto) {
  const hid = hiddenSet(d),
    r = vr(it),
    c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  const own = new Set([it.id, ...descendants(d, it).map((x) => x.id)]);
  let best = null;
  d.items.forEach((f) => {
    if (own.has(f.id) || hid.has(f.id) || f.collapsed) return;
    const plain = f.kind !== 'frame';
    if (plain && (!onto || lab(f) === 'Detail')) return;
    if (it.kind === 'frame' && f.w * f.h <= r.w * r.h) return;
    const m = plain ? 0.15 : 0,
      q = vr(f);
    if (
      c.x >= q.x + q.w * m &&
      c.x <= q.x + q.w * (1 - m) &&
      c.y >= q.y + q.h * m &&
      c.y <= q.y + q.h * (1 - m) &&
      (!best || over(d, f, best))
    )
      best = f;
  });
  return best;
}
// Where the next box inside `f` goes: under the boxes already there (`kids`), or at the top if there are none.
function nextSpot(f, kids) {
  const y = kids.length
    ? Math.max(
        ...kids.map((k) => {
          const q = vr(k);
          return q.y + q.h;
        })
      ) + 16
    : f.y + hdOf(f) + 14;
  return { x: f.x + 20, y };
}
// Put a box that has just been dropped into `f` where it does not cover what is already there.
function tuck(d, it, f) {
  const kids = d.items.filter((x) => x.parent === f.id && x !== it);
  if (!kids.length) {
    f.w = Math.max(f.w, vr(it).w + 40);
    f.th = thOf(f);
  }
  const r = vr(it);
  let x = Math.max(r.x, f.x + GAP),
    y = Math.max(r.y, f.y + hdOf(f) + GAP);
  const covers = kids.some((k) => {
    const q = vr(k);
    return x < q.x + q.w && q.x < x + r.w && y < q.y + q.h && q.y < y + r.h;
  });
  if (!kids.length || covers) ({ x, y } = nextSpot(f, kids));
  const dx = x - it.x,
    dy = y - it.y;
  [it, ...descendants(d, it)].forEach((g) => {
    g.x += dx;
    g.y += dy;
  });
  if (!kids.length) fitFrame(d, f);
}
function settle(d, adopt, onto) {
  syncKinds(d);
  const hid = hiddenSet(d),
    left = new Set(),
    joined = [],
    old = onto ? rectsNow(d) : null;
  (adopt || []).forEach((it) => {
    if (hid.has(it.id)) return;
    const best = dropTarget(d, it, onto),
      np = best ? best.id : null;
    if ((it.parent || null) !== np) {
      if (it.parent) left.add(it.parent);
      if (np) {
        it.parent = np;
        joined.push([it, best]);
      } else delete it.parent;
    }
  });
  if (onto) joined.forEach(([it, f]) => tuck(d, it, f));
  syncKinds(d);
  left.forEach((id) => fitChain(d, id));
  growFrames(d);
  if (onto && joined.length) {
    // the box that took it in may be bigger now: push its neighbours out of the way
    joined.forEach(([it]) => [it, ...descendants(d, it)].forEach((g) => old.delete(g.id)));
    reflow(d, old);
  }
}
// Shrink a box to just hold the boxes inside it (and its parents likewise). Never changes who is inside what.
function fitFrame(d, f) {
  if (f.collapsed) return;
  const kids = d.items.filter((c) => c.parent === f.id);
  if (!kids.length) return;
  let r = 0,
    b = 0;
  kids.forEach((c) => {
    const v = vr(c);
    r = Math.max(r, v.x + v.w);
    b = Math.max(b, v.y + v.h);
  });
  f.w = Math.max(200, r + 20 - f.x);
  f.h = Math.max(hdOf(f) + 100, b + GAP + 30 - f.y);
}
// Run fn (which may make a box grow because a box inside it moved or got bigger), then slide whatever sits below a grown top-level box down, so it never lands on top of its neighbour.
function growTracked(d, fn) {
  const tops = d.items.filter((i) => !i.parent).map((i) => [i, vr(i).y + vr(i).h]);
  fn();
  tops.forEach(([t, ob]) => {
    if (!d.items.includes(t) || t.parent) return;
    const nb = vr(t).y + vr(t).h;
    if (nb > ob + 0.5) makeRoom(d, t, ob);
    else if (nb < ob - 0.5) closeGap(d, t, ob);
  });
}
function fitChain(d, id) {
  const m = mapOf(d);
  let f = m.get(id),
    n = 0;
  while (f && n++ < 50) {
    fitFrame(d, f);
    f = f.parent && m.get(f.parent);
  }
}
// A box never hangs out of its parent: grow the parent (innermost first) to contain everything inside it.
function growFrames(d) {
  const hid = hiddenSet(d),
    m = mapOf(d);
  const depth = (it) => {
    let n = 0,
      q = it;
    while (q.parent && m.get(q.parent) && n < 50) {
      q = m.get(q.parent);
      n++;
    }
    return n;
  };
  d.items
    .filter((i) => i.kind === 'frame' && !i.collapsed && !hid.has(i.id))
    .sort((p, q) => depth(q) - depth(p))
    .forEach((f) => {
      d.items.forEach((c) => {
        if (c.parent === f.id) {
          const r = vr(c);
          f.w = Math.max(f.w, r.x + r.w + GAP - f.x);
          f.h = Math.max(f.h, r.y + r.h + GAP + 30 - f.y);
        }
      });
    });
}
// Deleting a box deletes everything inside it too. The box it was in shrinks to fit what is left (and so do the boxes around that one),
// and a box left with nothing inside goes back to being a plain box.
function deleteItem(d, it) {
  const pid = it.parent,
    m0 = mapOf(d);
  let top = it;
  while (top.parent && m0.get(top.parent)) top = m0.get(top.parent);
  const oldBottom = vr(top).y + vr(top).h;
  const gone = new Set([it.id, ...descendants(d, it).map((x) => x.id)]);
  d.items = d.items.filter((x) => !gone.has(x.id));
  d.links = d.links.filter((l) => !gone.has(l.a) && !gone.has(l.b));
  syncKinds(d);
  if (pid) {
    fitChain(d, pid);
    if (top !== it) closeGap(d, top, oldBottom);
  }
}
function structOf(d) {
  const rd = (a, b) => (Math.abs(a.y - b.y) > 30 ? a.y - b.y : a.x - b.x);
  const rf = (a, b) => (Math.abs(a.y - b.y) > 80 ? a.y - b.y : a.x - b.x);
  const build = (fid) => {
    const kids = d.items.filter((i) => (i.parent || null) === fid);
    return {
      cards: kids.filter((k) => k.kind === 'card').sort(rd),
      subs: kids
        .filter((k) => k.kind === 'frame')
        .sort(rf)
        .map((f) => Object.assign(build(f.id), { frame: f }))
    };
  };
  return Object.assign(build(null), { frame: null });
}
function shiftStruct(s, dx, dy) {
  if (s.frame) {
    s.frame.x += dx;
    s.frame.y += dy;
  }
  s.cards.forEach((c) => {
    c.x += dx;
    c.y += dy;
  });
  s.subs.forEach((u) => shiftStruct(u, dx, dy));
}
function lay(s) {
  if (s.frame) s.frame.th = thOf(s.frame);
  const head = s.frame ? hdOf(s.frame) : 0,
    cols = s.cards.length >= 4 ? 2 : 1;
  const blockW = s.cards.length ? cols * CW + (cols - 1) * GAP : 0;
  let y = head + GAP,
    rowMax = 0;
  s.cards.forEach((c, i) => {
    const col = i % cols;
    c.w = CW;
    c.h = cardH(c);
    c.x = GAP + col * (CW + GAP);
    c.y = y;
    rowMax = Math.max(rowMax, c.collapsed ? TILE_H : c.h);
    if (col === cols - 1 || i === s.cards.length - 1) {
      y += rowMax + GAP;
      rowMax = 0;
    }
  });
  const cardsBottom = s.cards.length ? y : head + GAP;
  let sx = GAP + (blockW ? blockW + GAP : 0),
    subsBottom = head + GAP,
    maxRight = GAP + blockW;
  s.subs.forEach((u) => {
    const sz = lay(u);
    shiftStruct(u, sx, head + GAP);
    sx += sz.w + GAP;
    subsBottom = Math.max(subsBottom, head + GAP + sz.h + GAP);
    maxRight = Math.max(maxRight, sx - GAP);
  });
  const w = Math.max(maxRight + GAP, s.frame ? 200 : 0),
    h = Math.max(cardsBottom, subsBottom, head + 90) + (s.frame ? 30 : 0);
  if (s.frame) {
    Object.assign(s.frame, { x: 0, y: 0, w, h });
    return s.frame.collapsed ? { w: Math.min(TILE_W, w), h: TILE_H } : { w, h };
  }
  return { w, h };
}
function layoutStruct(d, root) {
  let x = 0,
    y = 0,
    rowH = 0;
  const maxX = 1500;
  const put = (s) => {
    const sz = lay(s);
    if (x > 0 && x + sz.w > maxX) {
      x = 0;
      y += rowH + 40;
      rowH = 0;
    }
    shiftStruct(s, x, y);
    x += sz.w + 34;
    rowH = Math.max(rowH, sz.h);
  };
  if (root.cards.length) put({ frame: null, cards: root.cards, subs: [] });
  root.subs.forEach(put);
}
