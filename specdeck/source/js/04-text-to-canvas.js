// ----- parsed deck -> canvas deck -----
function deckFromParsed(p) {
  const d = { name: p.name, desc: p.text || '', items: [], links: [] },
    meta = [];
  {
    const fm = d.desc.match(/^Folder:[ \t]*(.*?)[ \t]*(?:\n|$)/i);
    if (fm) {
      if (fm[1]) d.folder = fm[1];
      d.desc = d.desc.slice(fm[0].length);
    }
  }
  const walk = (node, parent, pname) => {
    (node.children || []).forEach((ch) => {
      const kids = (ch.children || []).length;
      const it = { id: nid(), kind: kids ? 'frame' : 'card', name: ch.name, label: ch.label || '', text: ch.text || '' };
      if (parent) it.parent = parent;
      if (ch.step) it.step = ch.step;
      if (ch.collapsed) it.collapsed = true;
      if (ch.box) Object.assign(it, ch.box);
      d.items.push(it);
      meta.push({ it, fname: pname });
      walk(ch, it.id, ch.name);
    });
  };
  walk(p, null, null);
  d.items.forEach((i) => {
    if (i.kind === 'frame') i.th = thOf(i);
  });
  const complete = d.items.every((i) => ['x', 'y', 'w', 'h'].every((k) => typeof i[k] === 'number'));
  if (!complete) layoutStruct(d, structOf(d));
  else {
    // fit every box that has boxes inside to them, innermost first, so a loaded deck has no empty space left inside its boxes
    const byId0 = new Map(d.items.map((i) => [i.id, i])),
      depth = (it) => (it.parent ? 1 + depth(byId0.get(it.parent)) : 0);
    d.items
      .filter((i) => i.kind === 'frame')
      .sort((a, b) => depth(b) - depth(a))
      .forEach((f) => fitFrame(d, f));
  }
  (p.flows || []).forEach((pair) => {
    const A = resolveRef(meta, pair[0]),
      B = resolveRef(meta, pair[1]);
    if (A && B && A !== B && !d.links.some((l) => l.a === A.id && l.b === B.id)) d.links.push({ a: A.id, b: B.id });
  });
  return d;
}
function resolveRef(meta, label) {
  const l = label.trim().toLowerCase();
  let m = meta.find((x) => x.it.name.toLowerCase() === l);
  if (m) return m.it;
  const i = label.indexOf(' / ');
  if (i > 0) {
    const fr = label.slice(0, i).trim().toLowerCase(),
      t = label
        .slice(i + 3)
        .trim()
        .toLowerCase();
    m = meta.find((x) => (x.fname || '').toLowerCase() === fr && x.it.name.toLowerCase() === t);
    if (m) return m.it;
  }
  return null;
}
function migrateDeck(o) {
  o.desc = o.desc || '';
  o.links = o.links || [];
  o.items.forEach((i) => {
    if (!i.id) i.id = nid();
    if (i.label === undefined) i.label = i.kind !== 'frame' && i.type ? (i.type === 'edge' ? 'Edge case' : cap(i.type)) : '';
    if (!i.text) i.text = i.desc || '';
    delete i.type;
    delete i.desc;
  });
  return o;
}
function normalizeDeck(o) {
  if (Array.isArray(o.items)) {
    migrateDeck(o);
    settle(o);
    return o;
  }
  return deckFromParsed(o);
}
