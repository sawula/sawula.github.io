// ---------- saving ----------
function download(name, text, mime) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    return true;
  } catch {
    return false;
  }
}
const slug = (s) =>
  (s || 'deck')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'deck';
function dlDeckNow() {
  if (state.ix < 0) return;
  const ok = download(slug(deck().name) + '.txt', toText(deck(), { layout: true }) + '\n', 'text/plain');
  const n = $('savedNote');
  if (n)
    n.textContent = ok
      ? 'Downloaded'
      : 'This page cannot download files. Use the Text tab to copy your deck instead.';
}
$('dlDeck2').onclick = dlDeckNow;
$('menu').addEventListener('toggle', () => {
  if (!$('menu').open) $('menuMsg').textContent = '';
});
// ---- a link that carries the deck: the deck text, compressed, after the # (which is never sent to the web server) ----
const linkText = (d) => toText(d, { layout: true, noFolder: true });
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
async function deckLink(d) {
  const z = await pipe(new TextEncoder().encode(linkText(d)), new CompressionStream('deflate-raw'));
  let s = '';
  z.forEach((b) => (s += String.fromCharCode(b)));
  const web = location.protocol.startsWith('http') && !embedded;
  const base = web ? location.origin + location.pathname : 'https://poolish.org/specdeck/';
  return base + '#deck=' + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const linkedDeck = () => (location.hash.startsWith('#deck=') ? location.hash.slice(6) : '');
// Open the deck a link carries. A deck already here is never overwritten.
async function openLink() {
  const code = linkedDeck();
  // take the deck out of the address, so reloading does not add it again
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')));
    const list = parseText(text).map(deckFromParsed);
    if (!list.length || !list[0].items.length) throw new Error('empty');
    const d = list[0],
      name = d.name;
    let n = 1,
      k;
    while ((k = state.lib.findIndex((x) => x.name === d.name)) >= 0) {
      const same = linkText(Object.assign({}, state.lib[k], { name })) === linkText(Object.assign({}, d, { name }));
      if (same) return openDeck(k);
      d.name = name + ' ' + ++n;
    }
    state.lib.push(d);
    save();
    openDeck(state.lib.length - 1);
  } catch {
    if (state.ix < 0) boot();
    alert('This link does not hold a whole deck. It may have been cut off. Ask for it again.');
  }
}
window.addEventListener('hashchange', () => {
  if (linkedDeck() && !IN_NB) openLink();
});
let linkReady = '';
$('menu').addEventListener('toggle', async () => {
  linkReady = '';
  if (!$('menu').open || state.ix < 0 || IN_NB) return;
  try {
    linkReady = await deckLink(deck());
  } catch {
    /* an old browser: the button says so */
  }
});
$('linkBtn').onclick = async () => {
  const msg = $('menuMsg');
  if (!linkReady) {
    msg.textContent = 'This browser cannot make the link. Use Download deck.';
    return;
  }
  try {
    await navigator.clipboard.writeText(linkReady);
    msg.textContent = 'Link copied.';
  } catch {
    prompt('Copy this link:', linkReady);
  }
};
// ---- save as image (PNG), drawn straight onto a canvas ----
function downloadBlob(name, blob) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    return true;
  } catch {
    return false;
  }
}
function saveImage(rootId) {
  const d = deck(),
    hid = hiddenSet(d),
    m = mapOf(d),
    root = rootId ? byId(rootId) : null;
  const set = (root ? [root, ...descendants(d, root)] : d.items).filter((i) => !hid.has(i.id)),
    ids = new Set(set.map((i) => i.id));
  if (!set.length) return false;
  // the arrows are worked out first: a name can sit outside the boxes, and the picture has to hold it
  const shapeOf = exportArrows(d, m),
    shapes = new Map();
  d.links.forEach((l) => {
    const a0 = m.get(l.a),
      b0 = m.get(l.b);
    if (!a0 || !b0) return;
    const a = proxyOf(m, a0),
      b = proxyOf(m, b0);
    if (a !== b && ids.has(a.id) && ids.has(b.id)) shapes.set(l, shapeOf(l, a, b));
  });
  const rs = set.map(vr).concat([...shapes.values()].filter((s) => s.tag).map(tagRect)),
    pad = 24;
  const x0 = Math.min(...rs.map((r) => r.x)) - pad,
    y0 = Math.min(...rs.map((r) => r.y)) - pad;
  const x1 = Math.max(...rs.map((r) => r.x + r.w)) + pad,
    y1 = Math.max(...rs.map((r) => r.y + r.h)) + pad;
  const sc = Math.min(2, 3600 / Math.max(x1 - x0, y1 - y0)),
    cvs = document.createElement('canvas');
  cvs.width = Math.round((x1 - x0) * sc);
  cvs.height = Math.round((y1 - y0) * sc);
  const g = cvs.getContext('2d'),
    F = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  g.scale(sc, sc);
  g.translate(-x0, -y0);
  g.fillStyle = '#fff';
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.textBaseline = 'top';
  const rr = (r, rad) => {
    g.beginPath();
    g.roundRect ? g.roundRect(r.x, r.y, r.w, r.h, rad) : g.rect(r.x, r.y, r.w, r.h);
  };
  const wrap = (text, w) => {
    const out = [];
    String(text)
      .split('\n')
      .forEach((par) => {
        let line = '';
        par.split(/\s+/).forEach((wd) => {
          const t = line ? line + ' ' + wd : wd;
          if (g.measureText(t).width > w && line) {
            out.push(line);
            line = wd;
          } else line = t;
        });
        out.push(line);
      });
    return out;
  };
  const fit1 = (t, w) => {
    if (g.measureText(t).width <= w) return t;
    while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1);
    return t + '…';
  };
  // containers first (largest underneath), then arrows, then cards and tiles
  set
    .filter((i) => i.kind === 'frame' && !i.collapsed)
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .forEach((f) => {
      const r = vrPlain(f),
        n = descendants(d, f).length;
      rr(r, 12);
      g.fillStyle = '#f6f5f0';
      g.fill();
      g.setLineDash([7, 5]);
      g.strokeStyle = '#9a9784';
      g.lineWidth = 2;
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = colorOf(f) || '#ececE6';
      g.beginPath();
      g.roundRect
        ? g.roundRect(r.x + 1, r.y + 1, r.w - 2, FHEAD - 6, [11, 11, 0, 0])
        : g.rect(r.x + 1, r.y + 1, r.w - 2, FHEAD - 6);
      g.fill();
      g.fillStyle = '#1f2328';
      g.font = '700 15px ' + F;
      const nm = fit1(f.name, r.w - 24);
      g.fillText(nm, r.x + 12, r.y + 8);
      g.fillStyle = '#5b636b';
      g.font = '12px ' + F;
      const meta = (f.step ? 'step ' + f.step + ' · ' : '') + (lab(f) ? lab(f) + ' · ' : '') + plural(n, 'box');
      g.font = '700 15px ' + F;
      const nw = g.measureText(nm).width;
      g.font = '12px ' + F;
      if (nw + 20 + g.measureText(meta).width < r.w - 12) g.fillText(meta, r.x + 12 + nw + 10, r.y + 10);
    });
  g.strokeStyle = '#3b4148';
  g.fillStyle = '#3b4148';
  const labels = []; // drawn after the boxes, so nothing crosses a name
  d.links.forEach((l) => {
    const a0 = m.get(l.a),
      b0 = m.get(l.b);
    if (!a0 || !b0) return;
    const a = proxyOf(m, a0),
      b = proxyOf(m, b0);
    if (a === b || !ids.has(a.id) || !ids.has(b.id)) return;
    const { pts, names, tag } = shapes.get(l),
      p = pts[pts.length - 2],
      q = pts[pts.length - 1],
      head = names.length ? 17 : 11;
    if (tag) labels.push({ names, tag });
    g.lineWidth = names.length ? 5 : 2.2;
    g.setLineDash(a !== a0 || b !== b0 ? [7, 5] : []);
    g.beginPath();
    pts.forEach((o, i) => (i ? g.lineTo(o.x, o.y) : g.moveTo(o.x, o.y)));
    g.stroke();
    g.setLineDash([]);
    const ang = Math.atan2(q.y - p.y, q.x - p.x);
    g.beginPath();
    g.moveTo(q.x, q.y);
    g.lineTo(q.x - head * Math.cos(ang - 0.4), q.y - head * Math.sin(ang - 0.4));
    g.lineTo(q.x - head * Math.cos(ang + 0.4), q.y - head * Math.sin(ang + 0.4));
    g.closePath();
    g.fill();
  });
  set
    .filter((i) => i.kind === 'card' || i.collapsed)
    .forEach((it) => {
      const r = vrPlain(it);
      g.save();
      g.shadowColor = '#0003';
      g.shadowBlur = 3;
      g.shadowOffsetY = 1;
      rr(r, 8);
      g.fillStyle = colorOf(it) || '#fff';
      g.fill();
      g.restore();
      rr(r, 8);
      g.strokeStyle = it.collapsed ? '#8a8878' : '#0004';
      g.lineWidth = it.collapsed ? 2 : 1;
      g.stroke();
      g.save();
      rr(r, 8);
      g.clip();
      let y = r.y + 7;
      const head = ((it.step ? 'step ' + it.step + ' ' : '') + (it.kind === 'card' ? cardKind(it, d) : showLab(it))).toUpperCase();
      if (it.collapsed) {
        g.fillStyle = '#1f2328';
        g.font = '700 15px ' + F;
        g.fillText('▸ ' + fit1(it.name, r.w - 30), r.x + 12, y + 3);
        g.fillStyle = '#5b636b';
        g.font = '12px ' + F;
        g.fillText(
          (lab(it) ? lab(it) + ' · ' : '') + descendants(d, it).length
            ? plural(descendants(d, it).length, 'box') + ' inside'
            : '',
          r.x + 12,
          y + 26
        );
      } else {
        if (head) {
          g.fillStyle = '#5b636b';
          g.font = '700 10px ' + F;
          g.fillText(head, r.x + 9, y);
          y += 14;
        }
        g.fillStyle = '#1f2328';
        g.font = '700 14px ' + F;
        wrap(it.name, r.w - 18).forEach((t) => {
          g.fillText(t, r.x + 9, y);
          y += 18;
        });
        if (it.text) {
          g.fillStyle = '#3b4148';
          g.font = '12px ' + F;
          y += 2;
          wrap(it.text, r.w - 18).forEach((t) => {
            if (y < r.y + r.h) {
              g.fillText(t, r.x + 9, y);
            }
            y += 15;
          });
        }
      }
      g.restore();
    });
  labels.forEach(({ names, tag }) => {
    const { w, h } = tagSize(names);
    if (tag.stem) {
      g.strokeStyle = '#3b4148';
      g.lineWidth = 1.5;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(tag.stem[0], tag.stem[1]);
      g.lineTo(tag.stem[2], tag.stem[3]);
      g.stroke();
      g.setLineDash([]);
    }
    rr({ x: tag.x - w / 2, y: tag.y - h / 2, w, h }, 9);
    g.fillStyle = '#fff';
    g.fill();
    g.strokeStyle = '#3b4148';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#1f2328';
    g.font = '600 13px ui-monospace, Menlo, Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    names.forEach((t, i) => g.fillText(t, tag.x, tag.y - h / 2 + 18 + i * 17));
    g.textAlign = 'left';
  });
  cvs.toBlob((b) => {
    if (b) downloadBlob(slug(d.name) + (root ? '-' + slug(root.name) : '') + '.png', b);
  }, 'image/png');
  return true;
}
// ---- the deck as an SVG picture (every box open) for the notebook's first cell ----
function deckSVG(d0) {
  const d = JSON.parse(JSON.stringify(d0));
  if (!d.items.length) return '';
  {
    const old = rectsNow(d);
    d.items.forEach((i) => {
      delete i.collapsed;
    });
    reflow(d, old, true);
    settle(d);
  }
  const m = mapOf(d),
    shapeOf = exportArrows(d, m),
    shapes = [];
  d.links.forEach((l) => {
    const a = m.get(l.a),
      b = m.get(l.b);
    if (a && b && a !== b) shapes.push(shapeOf(l, a, b));
  });
  const labels = shapes.filter((s) => s.tag);
  const rs = d.items.map(vrPlain).concat(labels.map(tagRect)),
    pad = 20;
  const x0 = Math.min(...rs.map((r) => r.x)) - pad,
    y0 = Math.min(...rs.map((r) => r.y)) - pad;
  const W = Math.max(...rs.map((r) => r.x + r.w)) + pad - x0,
    H = Math.max(...rs.map((r) => r.y + r.h)) + pad - y0;
  const g = document.createElement('canvas').getContext('2d'),
    F = 'sans-serif';
  const X = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&apos;');
  const wrap = (text, w, font) => {
    g.font = font;
    const out = [];
    String(text)
      .split('\n')
      .forEach((par) => {
        let line = '';
        par
          .split(/\s+/)
          .filter(Boolean)
          .forEach((wd) => {
            while (g.measureText(wd).width > w && wd.length > 1) {
              let k = wd.length - 1;
              while (k > 1 && g.measureText(wd.slice(0, k)).width > w) k--;
              if (line) {
                out.push(line);
                line = '';
              }
              out.push(wd.slice(0, k));
              wd = wd.slice(k);
            }
            const t2 = line ? line + ' ' + wd : wd;
            if (g.measureText(t2).width > w && line) {
              out.push(line);
              line = wd;
            } else line = t2;
          });
        out.push(line);
      });
    return out;
  };
  const fit1 = (t2, w, font) => {
    g.font = font;
    if (g.measureText(t2).width <= w) return t2;
    while (t2.length > 1 && g.measureText(t2 + '…').width > w) t2 = t2.slice(0, -1);
    return t2 + '…';
  };
  const n = (v) => Math.round(v),
    tx = (x, y, s, size, wt, fill) =>
      "<text x='" +
      n(x) +
      "' y='" +
      n(y) +
      "' font-size='" +
      size +
      "'" +
      (wt ? " font-weight='bold'" : '') +
      " fill='" +
      fill +
      "'>" +
      X(s) +
      '</text>';
  const o = [];
  o.push(
    "<svg xmlns='http://www.w3.org/2000/svg' width='" +
      n(Math.min(W, 1000)) +
      "' height='" +
      n((Math.min(W, 1000) * H) / W) +
      "' viewBox='" +
      n(x0) +
      ' ' +
      n(y0) +
      ' ' +
      n(W) +
      ' ' +
      n(H) +
      "' font-family='" +
      F +
      "'>"
  );
  o.push(
    "<defs><marker id='ah' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='8' markerHeight='8' orient='auto'><path d='M0,0L10,5L0,10z' fill='#3b4148'/></marker><marker id='ahf' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='3.6' markerHeight='3.6' orient='auto'><path d='M0,0L10,5L0,10z' fill='#3b4148'/></marker></defs>"
  );
  o.push("<rect x='" + n(x0) + "' y='" + n(y0) + "' width='" + n(W) + "' height='" + n(H) + "' fill='#ffffff'/>");
  d.items
    .filter((i) => i.kind === 'frame')
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .forEach((f) => {
      const r = vrPlain(f),
        cnt = descendants(d, f).length,
        nm = fit1(f.name, r.w - 24, 'bold 15px ' + F);
      o.push(
        "<rect x='" +
          n(r.x) +
          "' y='" +
          n(r.y) +
          "' width='" +
          n(r.w) +
          "' height='" +
          n(r.h) +
          "' rx='12' fill='#f6f5f0' stroke='#9a9784' stroke-width='2' stroke-dasharray='7 5'/>"
      );
      o.push(
        "<rect x='" +
          n(r.x + 1) +
          "' y='" +
          n(r.y + 1) +
          "' width='" +
          n(r.w - 2) +
          "' height='" +
          (FHEAD - 6) +
          "' rx='10' fill='" +
          (colorOf(f) || '#ececE6') +
          "'/>"
      );
      o.push(tx(r.x + 12, r.y + 22, nm, 15, 1, '#1f2328'));
      g.font = 'bold 15px ' + F;
      const nw = g.measureText(nm).width,
        meta = (f.step ? 'step ' + f.step + ' · ' : '') + (lab(f) ? lab(f) + ' · ' : '') + plural(cnt, 'box');
      g.font = '12px ' + F;
      if (nw + 20 + g.measureText(meta).width < r.w - 12) o.push(tx(r.x + 22 + nw, r.y + 22, meta, 12, 0, '#5b636b'));
      if ((f.text || '').trim()) {
        let y = r.y + FHEAD + 12;
        wrap(f.text, r.w - 24, '12px ' + F).forEach((l) => {
          if (y < r.y + hdOf(f)) {
            o.push(tx(r.x + 12, y, l, 12, 0, '#3b4148'));
          }
          y += 15;
        });
      }
    });
  shapes.forEach(({ pts, names }) => {
    o.push(
      "<polyline points='" +
        pts.map((pt) => n(pt.x) + ',' + n(pt.y)).join(' ') +
        "' fill='none' stroke='#3b4148' stroke-width='" +
        (names.length ? "5' marker-end='url(#ahf)'/>" : "2.2' marker-end='url(#ah)'/>")
    );
  });
  d.items
    .filter((i) => i.kind === 'card')
    .forEach((it) => {
      const r = vrPlain(it),
        head = ((it.step ? 'step ' + it.step + ' ' : '') + cardKind(it, d)).toUpperCase();
      o.push(
        "<rect x='" +
          n(r.x) +
          "' y='" +
          n(r.y) +
          "' width='" +
          n(r.w) +
          "' height='" +
          n(r.h) +
          "' rx='8' fill='" +
          (colorOf(it) || '#ffffff') +
          "' stroke='#888888' stroke-width='1'/>"
      );
      let y = r.y + 8;
      if (head) {
        o.push(tx(r.x + 9, y + 9, head, 10, 1, '#5b636b'));
        y += 14;
      }
      wrap(it.name, r.w - 18, 'bold 14px ' + F).forEach((l) => {
        if (y + 13 < r.y + r.h) {
          o.push(tx(r.x + 9, y + 13, l, 14, 1, '#1f2328'));
        }
        y += 18;
      });
      if (it.text) {
        y += 2;
        wrap(it.text, r.w - 18, '12px ' + F).forEach((l) => {
          if (y + 11 < r.y + r.h) {
            o.push(tx(r.x + 9, y + 11, l, 12, 0, '#3b4148'));
          }
          y += 15;
        });
      }
    });
  labels.forEach(({ names, tag }) => {
    const { w, h } = tagSize(names);
    if (tag.stem)
      o.push(
        "<polyline points='" +
          n(tag.stem[0]) +
          ',' +
          n(tag.stem[1]) +
          ' ' +
          n(tag.stem[2]) +
          ',' +
          n(tag.stem[3]) +
          "' stroke='#3b4148' stroke-width='1.5' stroke-dasharray='3 3'/>"
      );
    o.push(
      "<rect x='" +
        n(tag.x - w / 2) +
        "' y='" +
        n(tag.y - h / 2) +
        "' width='" +
        n(w) +
        "' height='" +
        n(h) +
        "' rx='9' fill='#ffffff' stroke='#3b4148' stroke-width='2'/>"
    );
    names.forEach((t, i) =>
      o.push(
        "<text x='" +
          n(tag.x) +
          "' y='" +
          n(tag.y - h / 2 + 18 + i * 17) +
          "' font-family='monospace' font-size='13' font-weight='600' text-anchor='middle' fill='#1f2328'>" +
          X(t) +
          '</text>'
      )
    );
  });
  o.push('</svg>');
  return o.join('\n');
}
// ---- save as Mermaid: one way out, for Miro or mermaid.live. Positions are left to Mermaid's own layout. ----
// Mermaid reads its own #name; codes inside quoted labels; "#" goes first so the codes themselves survive.
const MM_CODES = [['#', '#35;'], ['&', '#amp;'], ['"', '#quot;'], ['<', '#lt;'], ['>', '#gt;'], ['`', '#96;']];
const mmText = (s) => MM_CODES.reduce((t, [c, code]) => t.split(c).join(code), s);
function toMermaid(d) {
  const ids = new Map(),
    out = ['%% ' + d.name, 'flowchart LR'];
  const label = (it) => {
    const body = (it.text || '').split('\n').map((l) => l.trim()).filter(Boolean),
      name = (it.name || '').trim();
    const lines = name && !(name === 'New box' && body.length) ? [name, ...body] : body;
    return mmText(lines.join('\n') || 'New box').replace(/\n/g, '<br/>');
  };
  (function walk(n, ind) {
    n.children.forEach((c) => {
      const id = 'n' + (ids.size + 1);
      ids.set(c.it.id, id);
      if (!c.children.length) out.push(ind + id + '["' + label(c.it) + '"]');
      else {
        out.push(ind + 'subgraph ' + id + ' ["' + label(c.it) + '"]');
        walk(c, ind + '  ');
        out.push(ind + 'end');
      }
    });
  })(treeOf(d), '  ');
  const m = mapOf(d);
  d.links.forEach((l) => {
    const a = m.get(l.a),
      b = m.get(l.b);
    // Mermaid cannot draw an arrow between a box and a box that holds it
    if (!a || !b || up(m, a.id).some((x) => x.id === b.id && x.id !== a.id) || up(m, b.id).some((x) => x.id === a.id && x.id !== b.id)) return;
    const names = passed(d, m, a, b);
    out.push('  ' + ids.get(a.id) + ' -->' + (names.length ? '|"' + mmText(names.join(', ')) + '"|' : '') + ' ' + ids.get(b.id));
  });
  return out.join('\n') + '\n';
}
$('mmdBtn').onclick = () => {
  if (state.ix < 0) return;
  const ok = download(slug(deck().name) + '.mmd', toMermaid(deck()), 'text/plain');
  $('menuMsg').textContent = ok
    ? 'Mermaid file downloaded. Open it, copy everything, and paste it into Miro or mermaid.live.'
    : 'This page cannot download files.';
};
$('dlImg').onclick = () => {
  if (state.ix < 0) return;
  saveImage(null);
  $('menuMsg').textContent = 'Image saved to your downloads (if your browser allows downloads here).';
};
