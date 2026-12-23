// ----- pointer interactions -----
let drag = null;
cv.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.ctrlKey || e.target.closest('#zoomctl, #addbar, #bar, #empty button')) return; // Control-click is a right-click on a Mac
  const t = e.target,
    hEl = t.closest('[data-h]'),
    lk = t.closest('[data-lk]'),
    itEl = t.closest('[data-id]');
  if (hEl && itEl && hEl.dataset.h === 'menu') {
    e.preventDefault();
    showMenu(itEl.dataset.id, !state.barOn);
    return;
  }
  if (t.isContentEditable || t.tagName === 'TEXTAREA') return;
  if (t.closest('[data-toggle]') && itEl) {
    toggleFrame(itEl.dataset.id);
    return;
  }
  if (t.closest('[data-det]') && itEl) {
    e.preventDefault();
    openDetMenu(itEl.dataset.id, t.closest('[data-det]'));
    return;
  }
  if (t.closest('[data-add]') && itEl) {
    e.preventDefault();
    addIn(itEl.dataset.id, true);
    return;
  }
  cv.setPointerCapture(e.pointerId);
  const w = toWorld(e);
  if (lk) {
    const key = lk.dataset.lk,
      now = Date.now();
    if (state.lastTap && state.lastTap.id === key && now - state.lastTap.t < 450) {
      state.lastTap = null;
      drag = null;
      e.preventDefault();
      followArrow(lk);
      return;
    }
    state.lastTap = { id: key, t: now };
    if (state.sel && state.sel.kind !== 'link') state.fromBox = state.sel.id; // the box you were on, before this click selects the arrow
    select({ kind: 'link', key });
    state.barOn = true;
    inspector();
    drag = null;
    return;
  }
  if (hEl && itEl) {
    const it = byId(itEl.dataset.id);
    if (hEl.dataset.h === 'link') {
      drag = { kind: 'connect', from: it };
      const tmp = $('tmp');
      tmp.style.display = '';
      return;
    }
    drag = {
      kind: 'resize',
      it,
      dir: hEl.dataset.h,
      before: snap(),
      o: { x: it.x, y: it.y, w: it.w, h: it.h },
      w0: w,
      moved: false
    };
    return;
  }
  if (
    itEl &&
    (itEl.classList.contains('card') || t.closest('.ft') || t.closest('.ftxt') || itEl.classList.contains('collapsed'))
  ) {
    state.pressT = Date.now();
    const it = byId(itEl.dataset.id),
      canRename = isSel(it) && !!t.closest('.ttl'),
      canBody = isSel(it) && (it.kind === 'card' ? !!t.closest('.bd') : !!t.closest('.ftxt'));
    if (!isSel(it)) select({ kind: it.kind, id: it.id });
    const group = [it];
    if (it.kind === 'frame') descendants(deck(), it).forEach((c) => group.push(c));
    drag = {
      kind: 'move',
      it,
      group,
      starts: group.map((g) => ({ x: g.x, y: g.y })),
      before: snap(),
      w0: w,
      moved: false,
      rename: canRename,
      body: canBody
    };
    cv.style.cursor = 'grabbing';
    return;
  }
  drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, v0: { ...state.v }, moved: false };
  cv.classList.add('panning');
});
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  requestAnimationFrame(positionBar);
  const w = toWorld(e);
  if (drag.kind === 'pan') {
    const dx = e.clientX - drag.sx,
      dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    state.v = { ...drag.v0, x: drag.v0.x + dx, y: drag.v0.y + dy };
    applyView();
    return;
  }
  if (drag.kind === 'move') {
    let dx = w.x - drag.w0.x,
      dy = w.y - drag.w0.y;
    if (Math.abs(dx) + Math.abs(dy) < 3 && !drag.moved) return;
    drag.moved = true;
    $('bar').hidden = true;
    dx = snapv(drag.starts[0].x + dx, e) - drag.starts[0].x;
    dy = snapv(drag.starts[0].y + dy, e) - drag.starts[0].y;
    drag.group.forEach((g, i) => {
      g.x = drag.starts[i].x + dx;
      g.y = drag.starts[i].y + dy;
      const el = els.get(g.id);
      if (el) place(g, el);
    });
    renderLinks();
    showDrop(drag.it);
    return;
  }
  if (drag.kind === 'resize') {
    const it = drag.it,
      o = drag.o,
      minW = it.kind === 'frame' ? 160 : 120,
      minH = it.kind === 'frame' ? 100 : 60;
    drag.moved = true;
    $('bar').hidden = true;
    let x0 = o.x,
      y0 = o.y,
      x1 = o.x + o.w,
      y1 = o.y + o.h;
    if (drag.dir.includes('w')) x0 = Math.min(snapv(w.x, e), x1 - minW);
    else x1 = Math.max(snapv(w.x, e), x0 + minW);
    if (drag.dir.includes('n')) y0 = Math.min(snapv(w.y, e), y1 - minH);
    else y1 = Math.max(snapv(w.y, e), y0 + minH);
    Object.assign(it, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    place(it, els.get(it.id));
    renderLinks();
    return;
  }
  if (drag.kind === 'connect') {
    const f = drag.from,
      p = edge(f, w),
      tmp = $('tmp');
    tmp.setAttribute('x1', p.x);
    tmp.setAttribute('y1', p.y);
    tmp.setAttribute('x2', w.x);
    tmp.setAttribute('y2', w.y);
  }
});
// While a box is dragged it rides on top, and the box it would go into is outlined.
function showDrop(it) {
  const d = deck(),
    t = dropTarget(d, it, true),
    mine = new Set([it.id, ...descendants(d, it).map((x) => x.id)]);
  els.forEach((el, id) => {
    el.classList.toggle('lifted', mine.has(id));
    el.classList.toggle('droptgt', !!t && t.id === id && it.parent !== id);
  });
}
function endDrag(e) {
  if (!drag) return;
  const dr = drag;
  drag = null;
  cv.classList.remove('panning');
  cv.style.cursor = '';
  if (dr.kind === 'pan') {
    if (!dr.moved) select(null);
    return;
  }
  if (dr.kind === 'move' && !dr.moved) {
    state.barOn = false;
    inspector(); // a click only selects: the menu opens from its button or a right-click
    const now = Date.now(),
      twice = !dr.it.collapsed && state.lastTap && state.lastTap.id === dr.it.id && now - state.lastTap.t < 450;
    state.lastTap = { id: dr.it.id, t: now };
    if (dr.body) {
      state.lastTap = null;
      startBody(dr.it.id);
      return;
    }
    if (dr.rename || twice) {
      state.lastTap = null;
      startInline(dr.it.id);
      return;
    }
  }
  if (dr.kind === 'move' || dr.kind === 'resize') {
    if (dr.moved) {
      state.barOn = false;
      growTracked(deck(), () => settle(deck(), dr.kind === 'move' ? [dr.it] : null, dr.kind === 'move'));
      if (snap() !== dr.before) {
        pushHist(dr.before);
        save();
      }
    }
    if (dr.kind === 'move' && dr.moved)
      dr.group.forEach((g) => {
        const el = els.get(g.id);
        if (el) world.appendChild(el);
      }); // what was dragged stays on top
    renderAll();
    return;
  }
  if (dr.kind === 'connect') {
    const t = document.elementFromPoint(e.clientX, e.clientY),
      el = t && t.closest('[data-id]');
    const to = el && byId(el.dataset.id);
    $('tmp') && ($('tmp').style.display = 'none');
    if (to && to !== dr.from && !deck().links.some((l) => l.a === dr.from.id && l.b === to.id)) {
      commit(() => deck().links.push({ a: dr.from.id, b: to.id }));
      select({ kind: 'link', key: dr.from.id + '>' + to.id });
    } else if ((!to || to === dr.from) && (isStep(dr.from) || (!lab(dr.from) && !dr.from.text))) {
      // let go on empty canvas, or just clicked the handle: a new step comes next
      addBlankNext(dr.from.id);
    }
  }
}
cv.addEventListener('pointerup', endDrag);
function showMenu(id, on) {
  const it = byId(id);
  if (!it) return;
  if (!isSel(it)) select({ kind: it.kind, id });
  state.barOn = on;
  inspector();
}
cv.addEventListener('contextmenu', (e) => {
  const t = e.target;
  if (t.isContentEditable || t.tagName === 'TEXTAREA' || t.closest('#zoomctl, #addbar, #bar')) return;
  const lk = t.closest('[data-lk]'),
    itEl = t.closest('[data-id]');
  if (lk) {
    e.preventDefault();
    select({ kind: 'link', key: lk.dataset.lk });
    state.barOn = true;
    inspector();
  } else if (itEl) {
    e.preventDefault();
    showMenu(itEl.dataset.id, true);
  }
});
cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('dblclick', (e) => {
  const itEl = e.target.closest('[data-id]');
  if (itEl) {
    const it0 = byId(itEl.dataset.id);
    if (it0 && it0.collapsed) {
      toggleFrame(it0.id);
      return;
    }
    return;
  }
  if (Date.now() - (state.pressT || 0) < 600) return; // a double-click on a box whose element was just redrawn
  if (e.target.closest('#zoomctl, #addbar, #bar, #empty button, [data-add], [data-det]')) return;
  const w = toWorld(e),
    d = deck(),
    hid = hiddenSet(d);
  // inside a box that has boxes inside: type its description (the box-plus button adds a box there)
  const around = d.items
    .filter(
      (i) =>
        i.kind === 'frame' && !i.collapsed && !hid.has(i.id) && w.x >= i.x && w.x <= i.x + i.w && w.y >= i.y && w.y <= i.y + i.h
    )
    .sort((a, b) => a.w * a.h - b.w * b.h)[0];
  if (around) {
    select({ kind: 'frame', id: around.id });
    openFrameText(around);
    return;
  }
  addBox(w);
  askType(state.sel.id);
});

// A card grows to fit what is written in it (never shrinks): boxes below it in the same group slide down, parents stretch.
// A table in a box (see textHTML) gets the width it needs, so its rows stay on one line. Boxes to its right slide over.
const MAX_CARD_W = 560;
function widenForTable(it) {
  const el = els.get(it.id),
    bd = el && el.querySelector('.bd');
  if (!bd) return false;
  let extra = 0;
  bd.querySelectorAll('.cols').forEach((t) => {
    const w0 = t.style.width;
    t.style.width = 'max-content';
    extra = Math.max(extra, t.offsetWidth - bd.clientWidth);
    t.style.width = w0;
  });
  const dx = Math.min(it.w + Math.ceil(extra) + 2, MAX_CARD_W) - it.w;
  if (extra <= 0 || dx <= 0) return false;
  const d = deck(),
    right = it.x + it.w;
  d.items.filter((o) => !o.parent && o !== it && o.x >= right).forEach((o) => (o.x += dx));
  it.w += dx;
  return true;
}
function fitCard(it, live) {
  if (!it || it.kind !== 'card') return;
  if (!it.parent && widenForTable(it)) {
    renderAll();
    live = false;
  }
  const el = els.get(it.id),
    inn = el && el.querySelector('.in'),
    last = inn && inn.lastElementChild;
  if (!last) return;
  const need = Math.min(400, Math.ceil(last.offsetTop + last.offsetHeight + 16 + (el.classList.contains('hd') ? 30 : 0))),
    dy = need - it.h;
  if (dy <= 0) return;
  const d = deck(),
    top = topOf(it),
    r0 = vr(top),
    oldBottom = r0.y + r0.h,
    ob = it.y + it.h;
  it.h = need;
  if (it.parent)
    d.items.forEach((o) => {
      if (o === it || o.parent !== it.parent) return;
      const r = vr(o);
      if (r.y < ob - 1 || r.x >= it.x + it.w || r.x + r.w <= it.x) return;
      o.y += dy;
      descendants(d, o).forEach((c) => {
        c.y += dy;
      });
    });
  growFrames(d);
  makeRoom(d, top, oldBottom);
  if (live) {
    d.items.forEach((o) => {
      const e2 = els.get(o.id);
      if (e2) place(o, e2);
    });
    renderLinks();
  } else renderCanvas();
}
// When a container's own text changes height, slide its contents down (or up) and let the container follow.
function syncTh(f) {
  const n = thOf(f),
    dth = n - (f.th || 0);
  if (!dth) return false;
  f.th = n;
  if (f.kind === 'frame') {
    const d = deck(),
      top = topOf(f),
      r0 = vr(top),
      ob = r0.y + r0.h;
    descendants(d, f).forEach((c) => {
      c.y += dth;
    });
    f.h += dth;
    growFrames(d);
    makeRoom(d, top, ob);
  }
  return true;
}
const fitSel = () => {
  const s = state.sel;
  if (s && s.kind !== 'link') fitCard(byId(s.id));
};

// Write a box's text in place: a textarea opens inside the box and grows with what is typed.
function startBody(id) {
  const it = byId(id),
    el = els.get(id);
  if (!it || !el) return;
  const box = el.querySelector(it.kind === 'card' ? '.bd' : '.ftxt');
  if (!box || box.querySelector('textarea')) return;
  state.barOn = false;
  inspector();
  const before = snap(),
    ta = document.createElement('textarea');
  ta.value = it.text || '';
  ta.rows = 1;
  box.textContent = '';
  box.classList.remove('empty');
  box.appendChild(ta);
  const grow = () => {
    if (it.kind !== 'card') return;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  };
  grow();
  zoomToWrite(it);
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(ta.value.length, ta.value.length);
  keepInView(ta);
  let done = false;
  ta.addEventListener('input', () => {
    it.text = ta.value;
    grow();
    if (it.kind === 'card') fitCard(it, true);
    else {
      syncTh(it);
      box.style.height = it.th - 4 + 'px';
      const d = deck();
      d.items.forEach((o) => {
        const e2 = els.get(o.id);
        if (e2) place(o, e2);
      });
      renderLinks();
    }
    keepInView(ta);
    save();
  });
  ta.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      ta.blur();
    }
  });
  ta.addEventListener('blur', () => {
    if (done) return;
    done = true;
    if (it.kind === 'frame') syncTh(it);
    if (snap() !== before) pushHist(before);
    save();
    renderAll();
    fitCard(it); // a table in the text widens the box; the text may also need a taller one
  });
}
// Rename a box in place: edit its title where it sits on the canvas.
function startInline(id) {
  const el = els.get(id),
    t = el && el.querySelector('.ttl');
  if (!t || t.isContentEditable) return;
  state.barOn = false;
  $('bar').hidden = true;
  t.contentEditable = 'true';
  t.spellcheck = false;
  const q0 = byId(id);
  if (q0) zoomToWrite(q0);
  t.focus({ preventScroll: true });
  const rg = document.createRange();
  rg.selectNodeContents(t);
  const sl = getSelection();
  sl.removeAllRanges();
  sl.addRange(rg);
  let done = false;
  const finish = (ok, next) => {
    if (done) return;
    done = true;
    t.contentEditable = 'false';
    const v = t.textContent.replace(/\s+/g, ' ').trim(),
      it = byId(id);
    if (ok && v && it && v !== it.name && !(it.ph && v === 'Name this')) {
      commit(() => {
        it.name = v;
        delete it.ph;
      });
      fitCard(it);
    } else renderCanvas();
    inspector();
    if (next) {
      const q = byId(id);
      if (q && q.kind === 'card') startBody(id);
    }
  };
  t.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true, true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
  t.addEventListener('blur', () => finish(true));
}
