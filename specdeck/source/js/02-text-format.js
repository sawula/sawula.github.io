// ================= plain-text format =================
const LAYOUT_RE = /\s+@\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)\s*(\d+)\s*[x×]\s*(\d+)\s*$/;
function takeLayout(s) {
  const m = s.match(LAYOUT_RE);
  return m ? { s: s.slice(0, m.index), box: { x: +m[1], y: +m[2], w: +m[3], h: +m[4] } } : { s, box: null };
}

function parseBullet(str) {
  const tl = takeLayout(str);
  let t = tl.s,
    collapsed = false;
  const cm = t.match(/\s*\(collapsed\)\s*$/i);
  if (cm) {
    collapsed = true;
    t = t.slice(0, cm.index);
  }
  let label = '',
    step = 0,
    name = t.trim();
  const m = t.match(/^([^:()]{0,30}?)\s*(?:\(\s*step\s*(\d+)\s*\))?\s*:(?:\s+(.*))?$/i);
  if (m) {
    label = m[1].trim();
    step = m[2] ? parseInt(m[2], 10) : 0;
    name = (m[3] || '').trim();
  }
  return { name: name || 'Untitled', label, step, collapsed, box: tl.box, text: '', children: [] };
}
function parseText(txt) {
  const flowRe = /^Flow:\s*(.+?)\s*(?:→|->)\s*(.+?)\s*$/i;
  const decks = [],
    stack = [];
  let cur = null,
    blanks = 0;
  const bad = (i, m) => new Error('Line ' + (i + 1) + ': ' + m);
  const unesc = (l) => l.replace(/^(\s*)\\([-*]) /, '$1$2 ');
  txt
    .replace(/\r/g, '')
    .split('\n')
    .forEach((raw0, i) => {
      const raw = raw0.replace(/\t/g, '  ');
      const h = raw.match(/^(#{1,6})\s+(.*?)\s*$/);
      if (h) {
        cur = null;
        blanks = 0;
        const level = h[1].length,
          tl = takeLayout(h[2]),
          isCol = /\s*\(collapsed\)\s*$/i.test(tl.s);
        const node = {
          name: tl.s.replace(/\s*\(collapsed\)\s*$/i, ''),
          label: '',
          text: '',
          children: [],
          box: tl.box,
          flows: [],
          collapsed: isCol
        };
        if (level === 1) {
          decks.push(node);
          stack.length = 0;
          stack.push({ h: 1, node });
          return;
        }
        while (stack.length && (stack[stack.length - 1].b !== undefined || stack[stack.length - 1].h >= level)) stack.pop();
        if (!stack.length)
          throw bad(i, '"' + tl.s + '" is a heading but there is no deck above it. Start with a line like "# My deck".');
        stack[stack.length - 1].node.children.push(node);
        stack.push({ h: level, node });
        return;
      }
      if (!raw.trim()) {
        if (cur) blanks++;
        return;
      }
      const fl = raw.match(flowRe);
      if (fl && !/^\s/.test(raw)) {
        if (!decks.length) throw bad(i, 'a Flow line must come after a deck heading.');
        decks[decks.length - 1].flows.push([fl[1], fl[2]]);
        cur = null;
        blanks = 0;
        return;
      }
      const b = raw.match(/^(\s*)[-*]\s+(.*?)\s*$/);
      if (b) {
        if (!stack.length) throw bad(i, 'this box is not inside a deck. Start with a line like "# My deck".');
        const indent = b[1].length;
        while (stack.length > 1 && stack[stack.length - 1].b !== undefined && stack[stack.length - 1].b >= indent) stack.pop();
        const node = parseBullet(b[2]);
        node._indent = indent;
        stack[stack.length - 1].node.children.push(node);
        stack.push({ b: indent, node });
        cur = node;
        blanks = 0;
        return;
      }
      const ind = raw.match(/^ */)[0].length;
      if (cur && (ind > cur._indent || blanks === 0)) {
        const line = unesc(raw.replace(new RegExp('^ {0,' + (cur._indent + 2) + '}'), ''));
        cur.text += (cur.text ? '\n'.repeat(blanks + 1) : '') + line.replace(/\s+$/, '');
        blanks = 0;
        return;
      }
      if (!stack.length) return;
      const top = stack[stack.length - 1];
      if (top.b !== undefined || top.node.children.length)
        throw bad(i, 'I did not understand this line. Boxes look like "- Data: Title" with their text indented underneath.');
      top.node.text += (top.node.text ? '\n' : '') + raw.trim();
      cur = null;
      blanks = 0;
    });
  if (!decks.length) throw new Error('No deck found. Start with a line like "# My deck".');
  return decks;
}
