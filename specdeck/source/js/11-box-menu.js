// ----- selection + inspector -----
function select(s) {
  state.sel = s;
  state.barOn = false;
  renderCanvas();
  inspector();
}
function setTab(t) {
  state.tab = t;
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
  ['text', 'ai'].forEach((n) => $('pane-' + n).classList.toggle('on', n === t));
  refreshText();
}
document.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.t)));
// The Text and For AI tabs live in a dialog; selecting a box shows a small bar next to it instead of a side panel.
function openDlg(t) {
  if (state.ix < 0) return;
  $('side').classList.add('open');
  setTab(t);
}
function closeDlg() {
  $('side').classList.remove('open');
  state.tab = null;
  outEdited = false;
}
$('dlgx').onclick = closeDlg;
$('side').addEventListener('mousedown', (e) => {
  if (e.target === $('side')) closeDlg();
});
$('txtBtn').onclick = () => {
  $('menu').open = false;
  openDlg('text');
};
function positionBar() {
  const bar = $('bar'),
    s = state.sel;
  if (!bar || bar.hidden) return;
  if (!s || !exists(s)) {
    bar.hidden = true;
    return;
  }
  const target = s.kind === 'link' ? linksSvg.querySelector('[data-lk="' + s.key + '"]') : els.get(s.id);
  if (!target) {
    bar.hidden = true;
    return;
  }
  const c = cv.getBoundingClientRect(),
    r = target.getBoundingClientRect(),
    bw = bar.offsetWidth,
    bh = bar.offsetHeight;
  let x = r.left - c.left + r.width / 2 - bw / 2,
    y = r.bottom - c.top + 8;
  if (y + bh > c.height - 8) y = r.top - c.top - bh - 8;
  x = Math.max(8, Math.min(x, c.width - bw - 8));
  y = Math.max(8, y);
  bar.style.left = x + 'px';
  bar.style.top = y + 'px';
  bar.classList.toggle('up', y + bh + 200 > c.height);
}
// A container with no text has no strip to click; this opens one.
function openFrameText(f) {
  if (!f.th) {
    const d = deck(),
      top = topOf(f),
      r0 = vr(top),
      ob = r0.y + r0.h;
    f.th = 30;
    descendants(d, f).forEach((c) => {
      c.y += 30;
    });
    f.h += 30;
    growFrames(d);
    makeRoom(d, top, ob);
  }
  renderCanvas();
  startBody(f.id);
}

function bind(id, set) {
  const el = $(id);
  if (!el) return;
  let before = null;
  el.addEventListener('focus', () => {
    before = snap();
  });
  el.addEventListener('input', () => {
    set(el.value);
    renderCanvas();
    fitSel();
  });
  el.addEventListener('change', () => {
    if (before && snap() !== before) pushHist(before);
    before = null;
    save();
    refreshText();
  });
}
function armDelete(btn, fn, msg) {
  let armed = false,
    t;
  const o = btn.textContent;
  btn.onclick = () => {
    if (!armed) {
      armed = true;
      btn.textContent = msg || 'Click again to confirm';
      t = setTimeout(() => {
        armed = false;
        btn.textContent = o;
      }, 3000);
    } else {
      clearTimeout(t);
      fn();
    }
  };
}
function inspector() {
  const bar = $('bar'),
    d = deck(),
    s = state.sel;
  if (!s || !exists(s) || !state.barOn) {
    bar.hidden = true;
    bar.innerHTML = '';
    bar.dataset.sig = '';
    return;
  }
  if (s.kind === 'link') {
    bar.dataset.sig = '';
    const [a, b] = s.key.split('>').map(byId);
    bar.innerHTML =
      '<div class="r"><span class="muted" style="text-align:center;white-space:normal">Arrow from [' +
      esc(a.name) +
      '] to [' +
      esc(b.name) +
      ']</span></div><div class="r"><button class="btn" id="ins">Insert a step</button><button class="btn" id="rev">Reverse arrow</button><button class="btn danger" id="del">Delete arrow</button></div><div class="r"><span class="muted" style="text-align:center;white-space:normal">The boxes stay.</span></div>';
    $('ins').onclick = () => openStepMenu($('ins').getBoundingClientRect(), (p) => addNext(a.id, p, b.id));
    $('rev').onclick = () => {
      commit(() => {
        const l = d.links.find((l) => l.a + '>' + l.b === s.key);
        [l.a, l.b] = [l.b, l.a];
      });
      state.sel = { kind: 'link', key: b.id + '>' + a.id };
      renderCanvas();
      inspector();
    };
    $('del').onclick = () => {
      commit(() => {
        d.links = d.links.filter((l) => l.a + '>' + l.b !== s.key);
        state.sel = null;
      });
      inspector();
    };
    bar.hidden = false;
    positionBar();
    return;
  }
  const it = byId(s.id),
    isF = it.kind === 'frame',
    isDet = lab(it) === 'Detail';
  const html =
    (isDet
      ? ''
      : '<div class="r"><select id="f-label" title="Label"><option value="">No label</option>' +
        LABELS.map(
          (x) =>
            '<option value="' +
            x[0] +
            '"' +
            (x[0].toLowerCase() === (it.label || '').toLowerCase() ? ' selected' : '') +
            '>' +
            x[2] +
            ' ' +
            x[0] +
            '</option>'
        ).join('') +
        (it.label && !LABELS.some((x) => x[0].toLowerCase() === it.label.toLowerCase())
          ? '<option value="' + esc(it.label) + '" selected>' + esc(it.label) + '</option>'
          : '') +
        '</select>' +
        '<input type="number" min="1" id="f-step" placeholder="Step" title="Step number (optional)" value="' +
        (it.step || '') +
        '"></div>') +
    (isDet
      ? ''
      : '<div class="r"><button class="btn" id="code" title="Copies a request: your AI adds or updates the cell for this box">Copy box for AI</button></div>') +
    '<div class="r">' +
    (isDet ? '' : '<button class="btn" id="inside" title="Add a new box inside this one">+ Inside</button>') +
    (isF || isDet ? '' : '<button class="btn" id="dup">Duplicate</button>') +
    (!isDet && d.links.some((l) => l.a === it.id)
      ? '<button class="btn" id="dupfrom" title="Copy this box and everything its arrows lead to">Duplicate from here</button>'
      : '') +
    '<button class="btn danger" id="del">Delete</button>' +
    (isDet ? '' : '<button class="btn" id="more">More ▾</button>') +
    '</div>' +
    (isDet
      ? ''
      : '<div class="more" id="morebox" hidden>' +
        nestHTML(it, d) +
        (leftOf(d, it).length ? '<div class="row"><button class="btn" id="qs">Prompts…</button></div>' : '') +
        (isF
          ? '<div class="row"><button class="btn" id="fitbox">Fit to its boxes</button><button class="btn" id="img">Save as image</button></div><div class="muted" id="imgMsg"></div>' +
            (!(it.text || '').trim()
              ? '<div class="row"><button class="btn" id="addtxt">Add text to this box</button></div>'
              : '') +
            ''
          : '') +
        '</div>');
  // Same box, same contents: keep the bar as it is, so a click is not lost when an editor closing causes a redraw. Handlers look the box up when used.
  if (!bar.hidden && bar.dataset.sig === s.id + '|' + html) {
    positionBar();
    return;
  }
  bar.innerHTML = html;
  bar.dataset.sig = s.id + '|' + html;
  const cur = () => byId(s.id);
  if (!isDet) {
    $('f-label').onchange = (e) => {
      const v = e.target.value;
      commit(() => {
        cur().label = v;
      });
    };
    bind('f-step', (v) => {
      const n = parseInt(v, 10),
        c = cur();
      if (n > 0) c.step = n;
      else delete c.step;
    });
    $('more').onclick = () => {
      $('morebox').hidden = !$('morebox').hidden;
    };
    $('inside').onclick = () => addIn(s.id, false);
    $('code').onclick = codeBox;
    if ($('qs')) $('qs').onclick = () => openDetMenu(s.id, $('qs'));
    $('f-par').onchange = (e) => moveInto(cur(), e.target.value === '__top' ? '' : e.target.value);
    $('wrap').onclick = () => wrapInFrame(cur());
    $('addin').onclick = () => addIn(s.id, false);
    if (isF) {
      $('fitbox').onclick = () => {
        commit(() => growTracked(deck(), () => fitChain(deck(), s.id)));
      };
      $('img').onclick = () => {
        $('imgMsg').textContent = saveImage(s.id)
          ? 'Saved to your downloads.'
          : 'The browser blocked the download here. Open this file in your own browser to save images.';
      };
      if ($('addtxt'))
        $('addtxt').onclick = () => {
          $('morebox').hidden = true;
          openFrameText(cur());
        };
    } else {
      $('dup').onclick = () => {
        const o = cur(),
          c = { ...o, id: nid(), x: o.x + 30, y: o.y + 30 };
        delete c.step;
        commit(() => deck().items.push(c));
        select({ kind: 'card', id: c.id });
      };
    }
  }
  if ($('dupfrom')) $('dupfrom').onclick = () => duplicateFrom(cur().id);
  armDelete(
    $('del'),
    () => {
      commit(() => {
        deleteItem(deck(), cur());
        state.sel = null;
      });
      inspector();
    },
    isF ? 'Delete ' + (descendants(d, it).length + 1) + ' boxes?' : ''
  );
  bar.hidden = false;
  positionBar();
}
document.addEventListener('keydown', (e) => {
  if ($('ask').open) return; // the replace question is up: keys must not reach the deck behind it
  const tg = e.target.tagName,
    typing = tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || !!e.target.isContentEditable;
  if (e.key === 'Escape' && $('side').classList.contains('open')) {
    closeDlg();
    return;
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === 'z' &&
    !typing &&
    !$('side').classList.contains('open') &&
    state.ix >= 0
  ) {
    e.preventDefault();
    e.shiftKey ? redo() : undo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !typing && state.ix >= 0) {
    e.preventDefault();
    redo();
    return;
  }
  if (e.key === 'Escape' && $('menu').open) {
    $('menu').open = false;
    return;
  }
  if (typing || state.ix < 0) return;
  if (e.key === 'Escape') select(null);
  if ((e.key === 'Delete' || e.key === 'Backspace') && state.sel && exists(state.sel)) {
    e.preventDefault();
    const s = state.sel,
      d = deck();
    commit(() => {
      if (s.kind === 'link') d.links = d.links.filter((l) => l.a + '>' + l.b !== s.key);
      else deleteItem(d, byId(s.id));
      state.sel = null;
    });
    inspector();
  }
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && state.sel && state.sel.kind !== 'link' && exists(state.sel)) {
    e.preventDefault();
    const it = byId(state.sel.id),
      st = e.shiftKey ? 1 : 10,
      grp = it.kind === 'frame' ? [it, ...descendants(deck(), it)] : [it];
    commit(() => {
      grp.forEach((g) => {
        g.x += arrows[e.key][0] * st;
        g.y += arrows[e.key][1] * st;
      });
      growTracked(deck(), () => settle(deck()));
    });
  }
});
