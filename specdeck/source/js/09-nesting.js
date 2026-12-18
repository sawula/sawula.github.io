// ----- nesting helpers -----
function nestHTML(it, d) {
  const bad = new Set([it.id, ...(it.kind === 'frame' ? descendants(d, it).map((x) => x.id) : [])]);
  const depth = (f) => {
    let n = 0,
      q = f;
    while (q.parent && n < 20) {
      q = byId(q.parent);
      n++;
    }
    return n;
  };
  const opts = d.items
    .filter((x) => !bad.has(x.id) && x.id !== it.parent)
    .map(
      (f) =>
        '<option value="' +
        f.id +
        '"' +
        (it.parent === f.id ? ' selected' : '') +
        '>' +
        '— '.repeat(depth(f)) +
        esc(f.name) +
        '</option>'
    )
    .join('');
  return (
    '<div class="row"><button class="btn" id="addin" style="width:100%;text-align:left">Add a box inside</button></div>' +
    '<div class="row" style="margin-top:6px"><button class="btn" id="wrap" style="width:100%;text-align:left">Put a box around this</button></div>' +
    '<div class="row" style="margin-top:6px"><select id="f-par" aria-label="Move into" style="width:100%"><option value="" selected disabled>Move into…</option>' +
    (it.parent ? '<option value="__top">Top level</option>' : '') +
    opts +
    '</select></div>'
  );
}
function moveInto(it, fid) {
  const d = deck();
  if (!fid && !it.parent) return;
  commit(() =>
    growTracked(d, () => {
      const own = it.kind === 'frame' ? [it, ...descendants(d, it)] : [it],
        oldP = it.parent;
      if (fid) {
        const f = byId(fid);
        let q = f;
        while (q) {
          delete q.collapsed;
          q = q.parent && byId(q.parent);
        }
        const kids = d.items.filter((x) => x.parent === f.id && x !== it && x.id !== undefined);
        if (!kids.length) f.th = thOf(f);
        const { x: nx, y: ny } = nextSpot(f, kids);
        const dx = nx - it.x,
          dy = ny - it.y;
        own.forEach((g) => {
          g.x += dx;
          g.y += dy;
        });
        const r0 = vr(it);
        f.w = Math.max(f.w, r0.x + r0.w + 20 - f.x);
        f.h = Math.max(f.h, r0.y + r0.h + 20 - f.y);
        let a = f;
        while (a.parent && byId(a.parent)) {
          const P = byId(a.parent);
          P.w = Math.max(P.w, a.x + a.w + 20 - P.x);
          P.h = Math.max(P.h, a.y + a.h + 20 - P.y);
          a = P;
        }
        it.parent = f.id;
      } else {
        let root = it;
        while (root.parent && byId(root.parent)) root = byId(root.parent);
        const dx = root.x + root.w + 40 - it.x,
          dy = root.y - it.y;
        own.forEach((g) => {
          g.x += dx;
          g.y += dy;
        });
        delete it.parent;
      }
      if (oldP && oldP !== it.parent) fitChain(d, oldP);
      settle(d);
    })
  );
  inspector();
}
function wrapInFrame(it) {
  const d = deck(),
    r = vr(it),
    pad = 20,
    f = {
      id: nid(),
      kind: 'frame',
      name: 'New box',
      label: '',
      text: '',
      x: r.x - pad,
      y: r.y - FHEAD - pad,
      w: r.w + 2 * pad,
      h: r.h + FHEAD + 2 * pad
    };
  commit(() => {
    if (it.parent) f.parent = it.parent;
    d.items.push(f);
    it.parent = f.id;
    settle(d);
  });
  select({ kind: 'frame', id: f.id });
  focusTitle();
}
// After expanding, if the frame now lies on top of something else, re-pack everything (undoable).
function crowds(d, f) {
  const hid = hiddenSet(d),
    own = new Set(descendants(d, f).map((x) => x.id)),
    m = mapOf(d),
    anc = new Set();
  let q = f.parent;
  while (q) {
    anc.add(q);
    q = m.get(q) && m.get(q).parent;
  }
  const a = vr(f);
  return d.items.some((o) => {
    if (o === f || hid.has(o.id) || own.has(o.id) || anc.has(o.id)) return false;
    const b = vr(o);
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  });
}
const topOf = (it) => {
  let t = it;
  while (t.parent && byId(t.parent)) t = byId(t.parent);
  return t;
};
// When a top-level box grows downward, slide whatever sat below it down by the same amount (like inserting space).
// Nothing else moves, so the rest of the layout stays exactly as the author arranged it.
function makeRoom(d, top, oldBottom) {
  const r = vr(top),
    grow = r.y + r.h - oldBottom;
  if (grow <= 0 || !crowds(d, top)) return;
  const hid = hiddenSet(d),
    own = new Set(descendants(d, top).map((x) => x.id));
  own.add(top.id);
  // a box already poking up under the old bottom edge (a slight overlap) counts as below too
  let pivot = oldBottom;
  d.items.forEach((o) => {
    if (o.parent || own.has(o.id) || hid.has(o.id)) return;
    const b = vr(o);
    if (o.y > top.y && o.y < pivot && r.x < b.x + b.w && b.x < r.x + r.w && r.y < b.y + b.h && b.y < r.y + r.h) pivot = o.y;
  });
  const dy = pivot === oldBottom ? grow : Math.max(grow, r.y + r.h + GAP - pivot);
  d.items
    .filter((o) => !o.parent && !own.has(o.id) && o.y >= pivot - 1)
    .forEach((o) => {
      o.y += dy;
      descendants(d, o).forEach((c) => {
        c.y += dy;
      });
    });
}
// The other way round: when a top-level box got shorter, slide whatever sat below it back up (as far as the shrink, never onto anything else).
function closeGap(d, top, oldBottom) {
  const r = vr(top),
    shrink = oldBottom - (r.y + r.h);
  if (shrink <= 0) return;
  const hid = hiddenSet(d),
    own = new Set(descendants(d, top).map((x) => x.id));
  own.add(top.id);
  const others = d.items.filter((o) => !o.parent && !own.has(o.id) && !hid.has(o.id));
  const movers = others.filter((o) => o.y >= oldBottom - 1),
    stay = others.filter((o) => o.y < oldBottom - 1);
  if (!movers.length) return;
  let dy = shrink;
  movers.forEach((o) => {
    const b = vr(o);
    let floor = -Infinity;
    if (r.x < b.x + b.w && b.x < r.x + r.w) floor = r.y + r.h + GAP;
    stay.forEach((q) => {
      const sb = vr(q);
      if (b.x < sb.x + sb.w && sb.x < b.x + b.w) floor = Math.max(floor, sb.y + sb.h + GAP);
    });
    dy = Math.min(dy, o.y - floor);
  });
  if (dy <= 0) return;
  movers.forEach((o) => {
    o.y -= dy;
    descendants(d, o).forEach((c) => {
      c.y -= dy;
    });
  });
}
// Expanding makes boxes bigger. Instead of re-packing the deck, push neighbours out of the way: a box that sat to the right of a grown box
// moves right, a box that sat below it moves down. Left-to-right and top-to-bottom order, and the gaps between boxes (up to 30 px), are kept.
// `old` is the rectangle of every box before the change (see rectsNow). Boxes inside the same outer box are pushed apart among themselves,
// innermost group first, so an outer box that had to grow pushes its own neighbours in turn.
// With `level` (opening boxes back up), whatever started level with a pushed box, or after it, moves at least as far,
// so rows and columns stay lined up.
const rectsNow = (d) => new Map(d.items.map((i) => [i.id, Object.assign({}, vr(i))]));
function reflow(d, old, level) {
  const m = mapOf(d),
    hid = hiddenSet(d),
    groups = {};
  const dep = (id) => {
    let n = 0,
      q = m.get(id);
    while (q && q.parent && n < 50) {
      q = m.get(q.parent);
      n++;
    }
    return n;
  };
  const mv = (it, dx, dy) => {
    it.x += dx;
    it.y += dy;
    descendants(d, it).forEach((c) => {
      c.x += dx;
      c.y += dy;
    });
  };
  d.items.forEach((it) => {
    if (hid.has(it.id) || !old.has(it.id)) return;
    const k = it.parent || '';
    (groups[k] = groups[k] || []).push(it);
  });
  Object.keys(groups)
    .sort((a, b) => (b ? dep(b) : -1) - (a ? dep(a) : -1))
    .forEach((k) => {
      const g = groups[k];
      for (let pass = 0; pass < 300; pass++) {
        let moved = false;
        for (let i = 0; i < g.length; i++)
          for (let j = i + 1; j < g.length; j++) {
            const a = g[i],
              b = g[j],
              A = vr(a),
              B = vr(b),
              oa = old.get(a.id),
              ob = old.get(b.id),
              c = [];
            const ys = A.y < B.y + B.h && B.y < A.y + A.h,
              xs = A.x < B.x + B.w && B.x < A.x + A.w;
            const sx = oa.x + oa.w <= ob.x + 1 ? 1 : ob.x + ob.w <= oa.x + 1 ? 2 : 0; // which one sat on the left before
            if (sx && ys) {
              const [P, Q, op, oq, q] = sx === 1 ? [A, B, oa, ob, b] : [B, A, ob, oa, a];
              const amt = Math.ceil(P.x + P.w + Math.min(30, Math.max(0, oq.x - (op.x + op.w))) - Q.x);
              if (amt > 0) c.push({ q, dx: amt, dy: 0 });
            }
            const sy = oa.y + oa.h <= ob.y + 1 ? 1 : ob.y + ob.h <= oa.y + 1 ? 2 : 0; // which one sat above before
            if (sy && xs) {
              const [P, Q, op, oq, q] = sy === 1 ? [A, B, oa, ob, b] : [B, A, ob, oa, a];
              const amt = Math.ceil(P.y + P.h + Math.min(30, Math.max(0, oq.y - (op.y + op.h))) - Q.y);
              if (amt > 0) c.push({ q, dx: 0, dy: amt });
            }
            if (c.length) {
              c.sort((p, q) => p.dx + p.dy - (q.dx + q.dy));
              mv(c[0].q, c[0].dx, c[0].dy);
              moved = true;
            }
          }
        if (level)
          ['y', 'x'].forEach((pos) => {
            let run = 0,
              row = [];
            const flush = () => {
              run = Math.max(run, ...row.map((it) => it[pos] - old.get(it.id)[pos]));
              row.forEach((it) => {
                const by = old.get(it.id)[pos] + run - it[pos];
                if (by > 0.5) {
                  mv(it, pos === 'x' ? by : 0, pos === 'y' ? by : 0);
                  moved = true;
                }
              });
              row = [];
            };
            g.slice()
              .sort((a, b) => old.get(a.id)[pos] - old.get(b.id)[pos])
              .forEach((it) => {
                if (row.length && old.get(it.id)[pos] - old.get(row[0].id)[pos] > 1) flush();
                row.push(it);
              });
            if (row.length) flush();
          });
        if (!moved) break;
      }
      growFrames(d); // an outer box grows to hold what was pushed, before its own neighbours are looked at
    });
}
// The other way round from reflow: when boxes fold up, take out the space that folding emptied, and only that.
// Every box after an emptied strip moves back by its width, so rows and columns stay lined up, order is kept
// and nothing can land on anything else. Space the author left empty on purpose is not touched.
// `old` is the rectangle of every box before the change. Groups are handled innermost first, so an outer box
// that got smaller lets its own neighbours move in.
function pullIn(d, old) {
  const m = mapOf(d),
    hid = hiddenSet(d),
    groups = {},
    changed = new Set();
  const dep = (id) => {
    let n = 0,
      q = m.get(id);
    while (q && q.parent && n < 50) {
      q = m.get(q.parent);
      n++;
    }
    return n;
  };
  d.items.forEach((it) => {
    if (hid.has(it.id) || !old.has(it.id)) return;
    const a = old.get(it.id),
      b = vr(it);
    if (b.w < a.w || b.h < a.h) changed.add(it.id);
    (groups[it.parent || ''] = groups[it.parent || ''] || []).push(it);
  });
  // the stretches of one axis covered by these [from, to] pairs, joined up
  const join = (spans) =>
    spans
      .sort((a, b) => a[0] - b[0])
      .reduce((out, [from, to]) => {
        const last = out[out.length - 1];
        if (last && from <= last[1]) last[1] = Math.max(last[1], to);
        else out.push([from, to]);
        return out;
      }, []);
  const close = (g, pos, len) => {
    // covered before the change, and covered now with every box still where it was
    const before = join(g.map((it) => [old.get(it.id)[pos], old.get(it.id)[pos] + old.get(it.id)[len]])),
      now = join(g.map((it) => [old.get(it.id)[pos], old.get(it.id)[pos] + vr(it)[len]]));
    const emptied = [];
    before.forEach(([from, to]) => {
      let at = from;
      now.forEach(([f, t]) => {
        if (t <= at || f >= to) return;
        if (f > at) emptied.push([at, f]);
        at = t;
      });
      if (at < to) emptied.push([at, to]);
    });
    g.forEach((it) => {
      const start = old.get(it.id)[pos],
        by = Math.floor(emptied.reduce((n, [from, to]) => n + Math.max(0, Math.min(to, start) - from), 0));
      if (by <= 0) return;
      [it, ...descendants(d, it)].forEach((c) => {
        c[pos] -= by;
      });
      changed.add(it.id);
    });
  };
  Object.keys(groups)
    .sort((a, b) => (b ? dep(b) : -1) - (a ? dep(a) : -1))
    .forEach((k) => {
      const g = groups[k];
      close(g, 'y', 'h');
      close(g, 'x', 'w');
      const f = k && m.get(k);
      if (!f || !g.some((it) => changed.has(it.id))) return;
      const was = { w: f.w, h: f.h };
      fitFrame(d, f); // the box around them only gets smaller here
      f.w = Math.min(f.w, was.w);
      f.h = Math.min(f.h, was.h);
      if (f.w < was.w || f.h < was.h) changed.add(f.id);
    });
}
function toggleFrame(id) {
  const f = byId(id);
  if (!f) return;
  commit(() => {
    const d = deck();
    dropRoom(d);
    const old = rectsNow(d),
      was = !!f.collapsed;
    if (was) delete f.collapsed;
    else f.collapsed = true;
    if (was) reflow(d, old, true);
    else pullIn(d, old);
    settle(d);
    roomForNames(d);
  });
  state.sel = { kind: f.kind, id };
  state.barOn = false;
  renderCanvas();
  inspector();
}
$('colAll').onclick = () => {
  commit(() => {
    const d = deck();
    dropRoom(d);
    const old = rectsNow(d);
    d.items.forEach((i) => {
      if (i.kind === 'frame') i.collapsed = true;
    });
    pullIn(d, old);
    settle(d);
    roomForNames(d);
  });
  inspector();
  fit();
};
$('expAll').onclick = () => {
  commit(() => {
    const d = deck();
    dropRoom(d);
    const old = rectsNow(d);
    d.items.forEach((i) => {
      delete i.collapsed;
    });
    reflow(d, old, true);
    settle(d);
  });
  inspector();
  fit();
};

// Burgers has no names on its arrows, so boxes side by side can sit closer: each column moves left until it is `gap` clear of whatever is level with it on its left.
function tighten(d, gap = 80) {
  const hid = hiddenSet(d),
    tops = d.items.filter((i) => !i.parent && !hid.has(i.id)),
    cols = [];
  tops
    .slice()
    .sort((a, b) => a.x - b.x)
    .forEach((i) => {
      const c = cols.find((k) => Math.abs(k.x - i.x) < 2);
      if (c) c.items.push(i);
      else cols.push({ x: i.x, items: [i] });
    });
  cols.forEach((c, n) => {
    let req = -Infinity;
    c.items.forEach((b) => {
      const B = vr(b);
      cols.slice(0, n).forEach((k) =>
        k.items.forEach((a) => {
          const A = vr(a);
          if (A.y < B.y + B.h && B.y < A.y + A.h) req = Math.max(req, A.x + A.w + gap);
        })
      );
    });
    if (req > -Infinity && c.items[0].x > req + 1) {
      const dx = req - c.items[0].x;
      c.items.forEach((b) => {
        [b, ...descendants(d, b)].forEach((g) => {
          g.x += dx;
        });
      });
      c.x += dx;
    }
  });
}
// Burgers is a view: turning it on makes room (burgers are taller, IN and OUT squarer), turning it off puts every box that was not moved since back where it was.
let burgerSaved = null;
$('burg').onclick = () => {
  commit(() => {
    const d = deck(),
      at = () => new Map(d.items.map((i) => [i.id, { x: i.x, y: i.y }]));
    dropRoom(d);
    if (!state.burgers) {
      // Burgers is a view of folded boxes, so it folds everything first, as Collapse all does
      const old0 = rectsNow(d);
      d.items.forEach((i) => {
        if (i.kind === 'frame') i.collapsed = true;
        else if (!i.collapsed && lab(i) !== 'Detail') {
          i.collapsed = true; // a box with nothing inside folds too: a step on its own is a burger (like frames, it stays folded when Burgers goes off; Expand all opens it)
        }
      });
      pullIn(d, old0);
      settle(d);
      const before = at(),
        old = rectsNow(d);
      state.burgers = true;
      reflow(d, old, true);
      tighten(d);
      settle(d);
      burgerSaved = { d, before, after: at() };
    } else {
      const old = rectsNow(d);
      state.burgers = false;
      const sv = burgerSaved && burgerSaved.d === d ? burgerSaved : null;
      burgerSaved = null;
      if (sv)
        d.items.forEach((i) => {
          const b = sv.before.get(i.id),
            a = sv.after.get(i.id);
          if (b && a && Math.abs(i.x - a.x) < 1 && Math.abs(i.y - a.y) < 1) {
            i.x = b.x;
            i.y = b.y;
          }
        });
      if (!sv) reflow(d, old, true); // no saved places (the deck changed): just make room
      settle(d);
    }
    $('burg').classList.toggle('on', state.burgers);
    cv.classList.toggle('burgers', state.burgers);
    if (!state.burgers) roomForNames(d); // burger arrows carry no names, so they need no room for them
  });
  inspector();
  fit();
};
