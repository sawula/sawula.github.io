// ----- canvas deck -> text -----
function treeOf(d) {
  const rf = (a, b) => (Math.abs(a.y - b.y) > 60 ? a.y - b.y : a.x - b.x);
  const build = (pid) =>
    d.items
      .filter((i) => (i.parent || null) === pid)
      .sort(rf)
      .map((it) => ({ it, children: build(it.id) }));
  return { it: null, name: d.name, text: d.desc, children: build(null) };
}
function layoutSuffix(it) {
  return typeof it.x === 'number'
    ? ' @(' + Math.round(it.x) + ',' + Math.round(it.y) + ') ' + Math.round(it.w) + 'x' + Math.round(it.h)
    : '';
}
function headOf(it) {
  const l = lab(it),
    head = (l + (it.step ? ' (step ' + it.step + ')' : '')).trim();
  return head ? head + ': ' + it.name : /:(\s|$)/.test(it.name) ? ': ' + it.name : it.name;
}
const countAll = (n) => n.children.reduce((k, c) => k + 1 + countAll(c), 0);
function nodeText(n, depth, o) {
  const kids = o.dropEmpty ? n.children.filter((c) => !(lab(c.it) === 'Detail' && !c.it.text && !c.children.length)) : n.children;
  const it = n.it,
    ind = '  '.repeat(depth),
    st = o.state(n),
    isF = kids.length > 0;
  if (isF && st === 'collapse') return ind + '- ' + headOf(it) + ' — ' + plural(countAll(n), 'box') + ' inside [collapsed]';
  let tail = '';
  if (o.layout) {
    if (it.collapsed) tail += ' (collapsed)';
    tail += layoutSuffix(it);
  }
  let s = ind + '- ' + headOf(it) + tail;
  if (st === 'full' && it.text)
    s +=
      '\n' +
      it.text
        .split('\n')
        .map((l) => (l ? ind + '  ' + l.replace(/^(\s*)([-*]) /, '$1\\$2 ') : ''))
        .join('\n');
  kids.forEach((c) => {
    s += (c.children.length ? '\n\n' : '\n') + nodeText(c, depth + 1, o);
  });
  return s;
}
function toText(d, o) {
  o = Object.assign({ layout: false, state: () => 'full' }, o || {});
  const T = treeOf(d);
  let s = '# ' + d.name;
  if (d.folder && !o.noFolder) s += '\nFolder: ' + d.folder;
  if (d.desc) s += '\n' + d.desc;
  T.children.forEach((c) => {
    s += (c.children.length ? '\n\n' : '\n') + nodeText(c, 0, o);
  });
  const order = [],
    pname = new Map();
  (function walk(n, pn) {
    n.children.forEach((c) => {
      order.push(c.it);
      pname.set(c.it, pn);
      walk(c, c.it.name);
    });
  })(T, '');
  const titleCount = {};
  order.forEach((c) => {
    const k = c.name.toLowerCase();
    titleCount[k] = (titleCount[k] || 0) + 1;
  });
  const label = (c) => (titleCount[c.name.toLowerCase()] > 1 && pname.get(c) ? pname.get(c) + ' / ' + c.name : c.name);
  const byIdm = new Map(order.map((c) => [c.id, c]));
  const flows = d.links
    .map((l) => [byIdm.get(l.a), byIdm.get(l.b)])
    .filter((p) => p[0] && p[1])
    .sort((p, q) => order.indexOf(p[0]) - order.indexOf(q[0]) || order.indexOf(p[1]) - order.indexOf(q[1]));
  if (flows.length) s += '\n\n' + flows.map((p) => 'Flow: ' + label(p[0]) + ' → ' + label(p[1])).join('\n');
  return s;
}
// Plain-English summary of how each box's children are arranged on the canvas (columns / rows).
function layoutNotes(d) {
  const T = treeOf(d),
    out = [];
  const groups = (rs, a, b) => {
    // cluster by overlap along one axis
    const sorted = rs.slice().sort((p, q) => p.r[a] - q.r[a]),
      g = [];
    let end = -1e9;
    sorted.forEach((r) => {
      if (g.length && r.r[a] < end - 8) {
        g[g.length - 1].push(r);
        end = Math.max(end, r.r[a] + r.r[b]);
      } else {
        g.push([r]);
        end = r.r[a] + r.r[b];
      }
    });
    return g;
  };
  const walk = (n, name) => {
    const kids = n.children.filter((c) => lab(c.it) !== 'Detail');
    if (kids.length >= 2) {
      const rs = kids.map((c) => ({ n: c.it.name, r: vrPlain(c.it) }));
      const cols = groups(rs, 'x', 'w');
      if (cols.length > 1) {
        out.push(
          'In ' +
            name +
            ': ' +
            cols.length +
            ' columns, left to right: ' +
            cols
              .map((c) => {
                const l = c.sort((p, q) => p.r.y - q.r.y).map((r) => r.n);
                return l.length > 1 ? '[' + l.join(', ') + ']' : l[0];
              })
              .join(' | ')
        );
      } else {
        const rows = groups(rs, 'y', 'h');
        if (rows.length > 1)
          out.push('In ' + name + ': stacked top to bottom: ' + rows.map((r) => r.map((x) => x.n).join(', ')).join(' | '));
      }
    }
    n.children.forEach((c) => {
      if (c.children.length) walk(c, '"' + c.it.name + '"');
    });
  };
  walk(T, 'the top level');
  return out.join('\n');
}
