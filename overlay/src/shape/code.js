// From a move to a declaration (docs/briefs/shape-engine.md, section 23). Runs in the page, on its own elements.
//
// The reading knows a move: this thing sits 5px off the line its column keeps. It does not know what in the page's
// code puts it there, and a move made with a transform is not a fix anybody would write. So the page is asked. Each
// declaration that could be the cause is changed on the live element, the page is measured again, and the change is
// taken back, all inside one task, so nothing is ever drawn. A change counts when it puts the thing on its line and
// moves nothing else in its row or column.
//
// Only values the page already has are tried. Nothing is invented:
//   level   one side set unlike its opposite (padding 24px on the left, 14px on the right): each is set to the other
//   remove  an offset that the things on the line do not have (a margin, a `left`, a translate, an indent): set to
//           what they have
//   like    a way of placing (text-align, align-self, justify-self) or a width that differs from a thing on the
//           line built the same way: set to that thing's
// A padding made lopsided to pull the thing over is never tried, because it would clear the miss on any page.
//
// When nothing counts, that is all that is known: no single declaration was found. It is not proof that the code is
// right, since the cause may be two declarations, or the order of things, or a font. One more thing is measured
// and said as a fact: whether the thing's box sits where the boxes of the things on the line sit. Where the boxes
// agree and the ink does not, the difference is in what is drawn inside them (a row whose ink starts at an icon
// and ends at a word is not centred where its box is), and a person is looking at an optical miss.
//
//   explain(win, { thing, line, others, col, type, by })
//     thing   the thing's own elements, outermost only   line: elements of the nearest thing that keeps the line
//     mates   the elements of every thing that keeps the line, one list for each thing
//     others  every other element of the row or column   col: true in a column (the move is across), false in a row
//     type    'start' | 'middle' | 'end'                 by: how far off, with its sign
//   → { found: true, el, on, property, from, to, how, written }   (`el` is the element itself)
//     | { found: false, tried, boxes }   boxes: 'agree' when the thing's box is where the line's boxes are, else 'differ'
//     on        the element, in words: its tag and the start of its text
//     written   where the value comes from: { selector, sheet } for a rule, { inline: true }, or null when it is the
//               browser's own or inherited
//   declaredBy(win, el, property) → the same `written`, for any property (a font size)

const SAME = 1; // a pixel: what a browser's rounding can produce (chance.js)
const px = (v) => parseFloat(v) || 0;
const say = (el) => `<${el.localName}> ${JSON.stringify((el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40))}`;

/** Where a property's value on an element comes from: the last rule that sets it and matches, or its own style. */
export function declaredBy(win, el, property) {
  if (el.style.getPropertyValue(property)) return { inline: true };
  // a side may be written by its logical name or through a shorthand; the browser keeps the longhand either way
  const side = { left: 'inline-start', right: 'inline-end', top: 'block-start', bottom: 'block-end' }, m = /^(margin|padding)-(left|right|top|bottom)$/.exec(property);
  const names = m ? [property, `${m[1]}-${side[m[2]]}`] : [property];
  let best = null;
  const walk = (rules, sheet) => {
    for (const rule of rules) {
      if (rule.cssRules && !rule.selectorText) { // a media, supports or layer block: only when it applies
        if (rule.media && !win.matchMedia(rule.media.mediaText).matches) continue;
        walk(rule.cssRules, sheet); continue;
      }
      if (!rule.selectorText || !rule.style) continue;
      if (!names.some((n) => rule.style.getPropertyValue(n))) continue;
      let hit = false; try { hit = el.matches(rule.selectorText); } catch { /* a selector this browser cannot read */ }
      if (hit) best = { selector: rule.selectorText.trim().slice(0, 120), sheet };
      if (rule.cssRules?.length) walk(rule.cssRules, sheet);
    }
  };
  for (const sheet of win.document.styleSheets) { let rules; try { rules = sheet.cssRules; } catch { continue; } walk(rules, sheet.href ? sheet.href.split('/').pop().split('?')[0] : 'a style block on the page'); }
  return best;
}

export function explain(win, { thing, line, mates = [], others, col, type, by }) {
  const E = thing[0], M = line[0]; if (!E) return { found: false, tried: 0, boxes: 'differ' };
  const [lo, hi] = col ? ['left', 'right'] : ['top', 'bottom'];
  // Where the thing is, is where its ink is: the reading measures a block of text by its letters and not by its
  // box (a paragraph's box runs the width of its column whatever it says). So the same is measured here.
  const ink = (el) => {
    const range = win.document.createRange(); range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0); range.detach?.();
    if (!rects.length || !(el.textContent ?? '').trim()) return el.getBoundingClientRect();
    return { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
  };
  const edge = (el) => { const r = ink(el), a = col ? r.left : r.top, b = col ? r.right : r.bottom; return type === 'start' ? a : type === 'end' ? b : (a + b) / 2; };
  const all = [...thing, ...line, ...others], where = () => all.map((el) => { const r = ink(el); return [r.left, r.top, r.right, r.bottom]; });
  const before = where(), was = edge(E), style = (el) => win.getComputedStyle(el);
  // the elements whose own declarations can place the thing without placing its neighbours: the thing, and what
  // wraps it alone, up to the element that also holds a neighbour
  const chain = []; for (let el = E; el && el !== win.document.body && !all.some((o) => o !== E && !thing.includes(o) && el.contains(o)); el = el.parentElement) chain.push(el);
  const tries = [];
  const want = (el, property, to, how) => { const from = style(el).getPropertyValue(property); if (from !== to && to != null) tries.push({ el, property, from, to, how }); };
  for (const el of chain) {
    const s = style(el);
    // level: one side unlike its opposite
    for (const kind of ['padding', 'margin', 'border']) {
      const [a, b] = [lo, hi].map((sd) => (kind === 'border' ? `border-${sd}-width` : `${kind}-${sd}`)), [va, vb] = [s.getPropertyValue(a), s.getPropertyValue(b)];
      if (va !== vb && Math.abs(px(va) - px(vb)) > SAME / 2) { want(el, a, vb, 'level'); want(el, b, va, 'level'); }
    }
  }
  // level, inside the thing: a part of it with one side unlike its opposite carries its ink off its middle
  for (const el of [...E.querySelectorAll('*')].slice(0, 60)) {
    const s = style(el);
    for (const kind of ['padding', 'margin']) {
      const [a, b] = [lo, hi].map((sd) => `${kind}-${sd}`), [va, vb] = [s.getPropertyValue(a), s.getPropertyValue(b)];
      if (va !== vb && Math.abs(px(va) - px(vb)) > SAME / 2) { want(el, a, vb, 'level'); want(el, b, va, 'level'); }
    }
  }
  // remove and like: against the same step of the chain above a thing that keeps the line, where it is built alike
  const mate = []; for (let el = M; el && mate.length < chain.length; el = el.parentElement) mate.push(el);
  chain.forEach((el, k) => {
    const other = mate[k]; if (!other || other.localName !== el.localName) return;
    const s = style(el), o = style(other);
    for (const p of [lo, hi, 'translate', 'transform', 'text-indent', `margin-${lo}`, `margin-${hi}`]) if (s.getPropertyValue(p) !== o.getPropertyValue(p)) want(el, p, o.getPropertyValue(p), 'remove');
    for (const p of ['text-align', 'align-self', 'justify-self', 'place-self', 'align-items', 'justify-content', col ? 'width' : 'height', col ? 'max-width' : 'max-height', `padding-${lo}`, `padding-${hi}`]) if (s.getPropertyValue(p) !== o.getPropertyValue(p)) want(el, p, o.getPropertyValue(p), 'like');
  });
  for (const t of tries) {
    const s = t.el.style, held = [s.getPropertyValue(t.property), s.getPropertyPriority(t.property)];
    s.setProperty(t.property, t.to, 'important');
    const now = edge(E), after = where();
    s.setProperty(t.property, held[0], held[1]); if (!held[0]) s.removeProperty(t.property);
    // on its line now, and nothing else in the row or column has moved
    const landed = Math.abs(by + (now - was)) <= SAME;
    const still = after.every((r, k) => all[k] === E || thing.includes(all[k]) || t.el.contains(all[k]) || r.every((v, j) => Math.abs(v - before[k][j]) <= SAME / 2));
    if (landed && still) return { found: true, el: t.el, on: say(t.el), property: t.property, from: t.from, to: t.to, how: t.how, written: declaredBy(win, t.el, t.property) };
  }
  // the boxes: the same edge, measured on each element's own box and not on its ink
  const box = (el) => { const r = el.getBoundingClientRect(), a = col ? r.left : r.top, b = col ? r.right : r.bottom; return type === 'start' ? a : type === 'end' ? b : (a + b) / 2; };
  // a thing of several parts has no box of its own: the smallest element that holds all of them stands for it
  const wrap = (els) => { let a = els[0]; while (a && !els.every((e) => a.contains(e))) a = a.parentElement; return a; };
  const theirs = mates.map((els) => wrap(els.filter(Boolean))).filter(Boolean).map(box).sort((a, b) => a - b), middle = theirs.length ? theirs[theirs.length >> 1] : NaN;
  return { found: false, tried: tries.length, boxes: Math.abs(box(wrap(thing)) - middle) <= SAME ? 'agree' : 'differ' };
}
