// Rows of one list whose labels do not start on one line. In a menu, a settings list or a feed, every row is an icon
// and a label; one icon drawn a size smaller pulls its label off the line the others keep. The eye finds that at
// once and the seen picture does not (seen.js sets each row as one group, and the rows themselves line up).
// Found by use, 2026-12-29: on the messy dashboard "Reports" starts 2px before the four labels round it, its icon 16px
// where theirs are 18px, and the whole reading said nothing.
//
// Runs in the page. A list is four rows or more of one parent, the same element, one under the other, with the same
// left edge and width, each a picture and then words. A label is a row's first words. A label is off when at least three
// others, and three in four of all of them, start at one place to half a pixel, and it starts elsewhere by a pixel or
// more (what a person can see, chance.js SAME) and by no more than a quarter of the space the labels are set in: further
// than that is an indent, which is meant. *The quarter and the three in four are ours.*
//
//   rowsOff(win) → [{ what, by, keep, of, at, icon: { from, to, written } | null }]
//   rowLine(row) → the finding in words

import { declaredBy } from './code.js';

const NEVER = new Set(['script', 'style', 'template', 'noscript', 'svg', 'option', 'tr', 'td', 'th', 'br']);
const tenth = (v) => Math.round(v * 10) / 10;

export function rowsOff(win) {
  const doc = win.document, out = [], done = new Set();
  const first = (row) => {
    const walk = doc.createTreeWalker(row, 4); // text nodes
    for (let n; (n = walk.nextNode());) {
      if (!n.nodeValue.trim() || n.parentElement.closest('svg')) continue;
      const r = doc.createRange(); r.selectNodeContents(n); const b = r.getClientRects()[0];
      if (b?.width > 1 && b.height > 1 && n.parentElement.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false) return { el: n.parentElement, x: b.left, y: b.top, w: b.width, h: b.height, text: n.nodeValue.trim().replace(/\s+/g, ' ').slice(0, 40) };
    }
    return null;
  };
  for (const parent of doc.body?.querySelectorAll('*') ?? []) {
    if (parent.children.length < 4 || NEVER.has(parent.localName) || parent.closest('svg, [aria-hidden="true"]')) continue;
    const kinds = new Map(); for (const c of parent.children) if (!NEVER.has(c.localName)) (kinds.get(c.localName) ?? kinds.set(c.localName, []).get(c.localName)).push(c);
    for (const kids of kinds.values()) {
      if (kids.length < 4) continue;
      const rows = kids.map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.width > 8 && r.height > 8);
      if (rows.length < 4 || rows.some(({ r }, k) => k && (r.top < rows[k - 1].r.bottom - 1 || Math.abs(r.left - rows[0].r.left) > 0.5 || Math.abs(r.width - rows[0].r.width) > 0.5))) continue;
      // each row's first words, and the picture just before them
      const read = rows.map(({ el, r }) => {
        const label = first(el); if (!label) return null;
        const pic = [...el.querySelectorAll('svg, img')].map((p) => ({ p, b: p.getBoundingClientRect() })).find(({ b }) => b.width > 2 && b.right <= label.x + 1 && b.top < label.y + label.h && b.bottom > label.y);
        return { label, set: label.x - r.left, pic, align: win.getComputedStyle(label.el).textAlign };
      }).filter(Boolean);
      if (read.length < 4 || !read.every((x) => /start|left/.test(x.align) && x.pic)) continue;
      const near = (v) => read.filter((x) => Math.abs(x.set - v) <= 0.5), line = read.map((x) => near(x.set)).reduce((a, b) => (b.length > a.length ? b : a)), at = line.map((x) => x.set).sort((a, b) => a - b)[Math.floor(line.length / 2)];
      if (line.length < 3 || line.length < read.length * 0.75) continue;
      for (const x of read) {
        if (line.includes(x)) continue;
        const by = x.set - at; if (Math.abs(by) < 0.95 || Math.abs(by) > at / 4 || done.has(x.label.el)) continue;
        done.add(x.label.el);
        // the cause, where the row says it: its picture is another size than the ones on the line, all of one size
        const w = x.pic.b.width, theirs = line[0].pic.b.width, same = line.every((l) => Math.abs(l.pic.b.width - theirs) < 0.5);
        const icon = same && Math.abs(w - theirs) >= 0.95 ? { from: tenth(w), to: tenth(theirs), written: declaredBy(win, x.pic.p, 'width') } : null;
        out.push({ what: x.label.text, by: tenth(by), keep: line.length, of: read.length, at: { x: Math.round(x.label.x + win.scrollX), y: Math.round(x.label.y + win.scrollY), w: Math.round(x.label.w), h: Math.round(x.label.h) }, icon });
      }
    }
  }
  return out;
}

export const rowLine = (x) => `"${x.what}" starts ${Math.abs(x.by)}px ${x.by < 0 ? 'left' : 'right'} of the ${x.keep} other labels in its list${x.icon ? `, because its icon is ${x.icon.from}px wide and theirs are ${x.icon.to}px` : ''}`;
