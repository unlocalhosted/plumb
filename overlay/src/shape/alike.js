// Copies found from what is drawn (docs/briefs/shape-engine.md, section 21.13, on pages the seen picture cannot split).
//
// The seen picture (seen.js) finds copies as neighbours of one row or column built the same way. A page made in a site
// builder (Framer, Webflow) or with no source stamps often defeats that: things set by absolute position, a backdrop
// under a whole section, a wrapper round every word. Nothing in such a page is separated by an empty strip, so it
// reads as one pile, and its cards, testimonials and project tiles are never found as copies. A designer still sees
// them at once. What they see is here, read from what is drawn and never from tag names or classes:
//   - the same parts: the same kinds of thing (text, picture, drawn box), text drawn the same way, and pictures and
//     empty boxes of one size, within a step the eye can tell (3%, chance.js `jnd`)
//   - in the same arrangement: each two parts stand to each other the same way (one above the other, side by side,
//     one on the other)
//   - set out as a series: on one row or one column (their tops, middles or bottoms, or their lefts, middles or
//     rights, alike), as neighbours (nothing else drawn between two of them), at spaces the eye takes for one size
//     (no space more than 1.5 times another: the pure distance law, section 13)
// An element that only wraps another, drawing nothing of its own, is the same thing as what it wraps: the candidates
// are the sets of drawn things an element holds, each taken once, at its outermost element. Elements set by absolute
// position are candidates like any other: where a thing is drawn is what counts.
//
//   alikeSets(cands, units, lookOf)   pure. cands: [{ units: [unit] }], each the drawn things one element holds;
//       units: [{ kind, x, y, w, h }] as read.js gives them; lookOf(unit) → how a block of text is drawn, as a string
//       → [{ members: [cand], axis: 'x' | 'y' | 'xy', parts: [[unit]] }]  members in reading order; `parts` gives each
//         member's units in one order, so the same part of every copy is at the same place in its list
//   drawnCopies(win)                  the page's copies as elements: → [{ els: [Element], axis, parts: [[Element]] }]
//   copiesAt(win, el)                 the component a pointed element belongs to, for G (layouts.js componentAt):
//       → { root, copies: [Element] } with `root` the copy that holds `el`, or null. The largest set of copies that
//       holds it whose copies fit the window (a card, not the caption inside it; not the section round the cards)
//   twinsOf(win, el)                  the same part in every copy, for the edit mode: → [Element], `el` first, or
//       null when `el` is not part of a copy. The part is matched by the drawn things it holds, place for place.
//
// *Ours:* reading the arrangement as the relation of each two parts (above, beside, on); a copy of two parts or more;
// two copies as the fewest that make a series (a pair of testimonials); text drawn the same way as part of "the same
// parts" (survey.js reads looks with more than a type size; here typeface, size, weight and case, never colour).

import { jnd, alike, SAME } from './chance.js';
import { read, pieces, unitsIn } from './read.js';
import { settle, grow } from './seen.js';

const RATIO = 1.5; // seen.js: past this ratio of gaps the farther grouping is almost never seen (Kubovy and Wagemans)
const MOST = 60;   // a copy holds a component's worth of things; past this it is a section (kinds.js `components`)

const bound = (bs) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const b of bs) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };

// The parts of a copy in reading order: in bands down the page (two things are in one band when they share more than
// half of the shorter one's height), and along each band from the left
function order(us, units) {
  const sorted = [...us].sort((a, b) => units[a].y - units[b].y || units[a].x - units[b].x), bands = [];
  for (const i of sorted) {
    const u = units[i], band = bands.find((bd) => bd.some((j) => { const v = units[j], over = Math.min(u.y + u.h, v.y + v.h) - Math.max(u.y, v.y); return over > Math.min(u.h, v.h) / 2; }));
    if (band) band.push(i); else bands.push([i]);
  }
  return bands.flatMap((bd) => bd.sort((a, b) => units[a].x - units[b].x));
}

// How two parts stand to each other: one on the other, above, below, before or after
function relation(a, b) {
  const t = SAME;
  if (a.y + a.h <= b.y + t) return 'a';
  if (b.y + b.h <= a.y + t) return 'b';
  if (a.x + a.w <= b.x + t) return 'l';
  if (b.x + b.w <= a.x + t) return 'r';
  return 'o';
}

// what a copy is built of, as one string two copies built alike share: each part's kind (and a text's look), and how
// each two parts stand
function build(us, units, lookOf) {
  const kinds = us.map((i) => (units[i].kind === 'text' ? `t:${lookOf(i) ?? ''}` : units[i].kind)).join(',');
  const rel = []; for (let a = 0; a < us.length; a++) for (let b = a + 1; b < us.length; b++) rel.push(relation(units[us[a]], units[us[b]]));
  return `${kinds}#${rel.join('')}`;
}

// A part whose size is its own choice: a picture, or a drawn box that holds nothing of the copy (a dot, a bar, an
// empty frame). Text is as wide as its words, and a box round other parts as large as what it holds.
const fixed = (i, us, units) => units[i].kind === 'picture' || (units[i].kind === 'box' && !us.some((j) => j !== i && inside(units[j], units[i])));
const inside = (a, b) => a.x >= b.x - SAME && a.y >= b.y - SAME && a.x + a.w <= b.x + b.w + SAME && a.y + a.h <= b.y + b.h + SAME;
// One size along one direction is enough: tiles of a masonry wall are one width and as tall as their pictures, and
// cards in a row one height whatever their pictures' widths. A picture unlike in both is another thing.
const sized = (p, q, units) => p.every((i, k) => { if (!fixed(i, p, units)) return true; const a = units[i], b = units[q[k]]; return alike(a.w, b.w) || alike(a.h, b.h); });

export function alikeSets(cands, units, lookOf = () => '') {
  // each set of drawn things once (an element that only wraps another holds the same set)
  const seen = new Map();
  cands.forEach((c, k) => { const us = c.units.filter((i) => units[i].kind !== 'line'); if (us.length < (c.one ? 1 : 2) || us.length > MOST) return; const key = [...us].sort((a, b) => a - b).join(','); if (!seen.has(key)) seen.set(key, { k, us }); });
  const all = [...seen.values()].map(({ k, us }) => { const o = order(us, units); return { k, us: o, box: bound(o.map((i) => units[i])), sig: build(o, units, lookOf) }; });
  // the things drawn on the page, to tell whether two copies are neighbours
  // (a thing past a strip's edge, `past`, is not on the page where it rests: the rows of a list scrolled out of view
  // rest over whatever is drawn below the list, and keep nothing there apart)
  const drawn = units.map((u, i) => i).filter((i) => units[i].kind !== 'line' && !units[i].past);
  const bySig = new Map(); for (const c of all) (bySig.get(c.sig) ?? bySig.set(c.sig, []).get(c.sig)).push(c);
  const out = [];
  for (const group of bySig.values()) {
    if (group.length < 2) continue;
    // copies hold no part of each other (two wrappers of one card, nested, are one copy: the larger holds more)
    const free = group.filter((c) => !group.some((d) => d !== c && c.us.some((i) => d.us.includes(i))));
    // the same parts at one size: grouped round the first of each size
    const sizes = [];
    for (const c of free) { const s = sizes.find((x) => sized(x[0].us, c.us, units)); if (s) s.push(c); else sizes.push([c]); }
    for (const same of sizes) if (same.length >= 2) out.push(...series(same, units, drawn));
  }
  // Columns of one thing side by side, as a masonry wall sets them: each column a series of its own, as wide as the
  // other's, starting level with it, with nothing between them, and built of the same kinds of thing but for one
  // part (a testimonial whose quote runs to two paragraphs). Their spaces down differ, so no copy lines up with one in
  // the next column; a designer still sees one set of cards. *Ours:* "but for one part", as a component's variant
  // with a part more or less (kinds.js `variants`).
  const kinds = (us) => { const m = new Map(); for (const i of us) m.set(units[i].kind, (m.get(units[i].kind) ?? 0) + 1); return m; };
  const offBy = (a, b) => { let d = 0; for (const k of new Set([...a.keys(), ...b.keys()])) d += Math.abs((a.get(k) ?? 0) - (b.get(k) ?? 0)); return d; };
  const column = (s) => s.axis !== 'x' && s.members.every((c) => alike(c.box.w, s.members[0].box.w));
  for (let merged = true; merged;) {
    merged = false;
    for (const a of out) for (const b of out) {
      if (a === b || merged || !column(a) || !column(b) || b.box.x < a.box.x || !alike(a.members[0].box.w, b.members[0].box.w)) continue;
      const gap = b.box.x - (a.box.x + a.box.w), top = Math.abs(a.box.y - b.box.y);
      if (gap < -SAME || gap > a.members[0].box.w || top > jnd(Math.min(a.members[0].box.h, b.members[0].box.h))) continue;
      if (offBy(kinds(a.members[0].us), kinds(b.members[0].us)) > 1) continue;
      const lo = Math.max(a.box.y, b.box.y), hi = Math.min(a.box.y + a.box.h, b.box.y + b.box.h), mine = new Set([...a.members, ...b.members].flatMap((c) => c.us));
      if (drawn.some((i) => !mine.has(i) && units[i].x >= a.box.x + a.box.w - SAME && units[i].x + units[i].w <= b.box.x + SAME && units[i].y < hi && units[i].y + units[i].h > lo)) continue;
      a.members = [...a.members, ...b.members].sort((p, q) => p.box.y - q.box.y || p.box.x - q.box.x); a.axis = 'xy'; a.box = bound(a.members.map((c) => c.box));
      out.splice(out.indexOf(b), 1); merged = true;
    }
  }
  // largest first is not needed by anyone; reading order of the first copy is
  return out.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x).map((s) => ({ members: s.members.map((c) => c.k), axis: s.axis, box: s.box, parts: s.members.map((c) => c.us) }));
}

// Copies of one build set out as a series: those that line up on a row or a column with a neighbour, at spaces the eye
// takes for one size. A series can run both ways (a grid). → [{ members, axis, box }]
function series(cs, units, drawn) {
  const n = cs.length, B = cs.map((c) => c.box), link = cs.map(() => new Set()), axes = cs.map(() => new Set());
  const lined = (a, b, axis) => {
    const [p, s] = axis === 'x' ? ['y', 'h'] : ['x', 'w'], t = Math.max(SAME, jnd(Math.min(a[s], b[s])));
    return Math.abs(a[p] - b[p]) <= t || Math.abs(a[p] + a[s] / 2 - b[p] - b[s] / 2) <= t || Math.abs(a[p] + a[s] - b[p] - b[s]) <= t;
  };
  // the space between two along an axis, and whether anything else is drawn in it (across the span they share)
  const space = (a, b, axis) => (axis === 'x' ? Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)) : Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h)));
  const mine = new Set(cs.flatMap((c) => c.us));
  const between = (a, b, axis) => {
    const lo = axis === 'x' ? Math.min(a.x + a.w, b.x + b.w) : Math.min(a.y + a.h, b.y + b.h), hi = axis === 'x' ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
    const c0 = axis === 'x' ? Math.max(a.y, b.y) : Math.max(a.x, b.x), c1 = axis === 'x' ? Math.min(a.y + a.h, b.y + b.h) : Math.min(a.x + a.w, b.x + b.w);
    return drawn.some((i) => { if (mine.has(i)) return false; const u = units[i], f = axis === 'x' ? u.x : u.y, e = axis === 'x' ? u.x + u.w : u.y + u.h, g = axis === 'x' ? u.y : u.x, h = axis === 'x' ? u.y + u.h : u.x + u.w; return f >= lo - SAME && e <= hi + SAME && h > c0 && g < c1; });
  };
  // each copy with its nearest neighbour on each side of each axis: a row is read neighbour to neighbour
  const steps = [];
  for (const axis of ['x', 'y']) for (let i = 0; i < n; i++) {
    let best = -1, gap = Infinity;
    for (let j = 0; j < n; j++) {
      if (j === i || !lined(B[i], B[j], axis)) continue;
      const after = axis === 'x' ? B[j].x >= B[i].x + B[i].w - SAME : B[j].y >= B[i].y + B[i].h - SAME; if (!after) continue;
      const g = space(B[i], B[j], axis); if (g < -SAME || g >= gap) continue;
      best = j; gap = g;
    }
    // A space wider than the copies themselves along it sets them apart: two cards with a section between them, or
    // one at the top of the page and one at its foot, are two things built alike, not a series. (*Ours*: the copy's
    // own length as the bound.)
    const own = axis === 'x' ? Math.min(B[i].w, best >= 0 ? B[best].w : Infinity) : Math.min(B[i].h, best >= 0 ? B[best].h : Infinity);
    if (best >= 0 && gap <= own && !between(B[i], B[best], axis)) steps.push({ i, j: best, axis, gap: Math.max(0, gap) });
  }
  // the spaces of one series are of one size: no space 1.5 times another (the pure distance law, section 13). A space
  // wider than that is a break between two series of the same thing (two sections that each show cards).
  const out = [];
  for (const axis of ['x', 'y']) {
    // each chain of neighbours along this axis on its own: two sections that each show a row of cards keep their own
    // spaces
    const st = steps.filter((s) => s.axis === axis), chain = cs.map((_, i) => i), root = (i) => (chain[i] === i ? i : (chain[i] = root(chain[i])));
    for (const s of st) chain[root(s.i)] = root(s.j);
    const chains = new Map(); for (const s of st) (chains.get(root(s.i)) ?? chains.set(root(s.i), []).get(root(s.i))).push(s);
    for (const mine of chains.values()) {
      // the chain's own space: the most common size, as the eye groups spaces (each within 1.5 of the narrowest of
      // its run)
      const gaps = mine.map((s) => s.gap).sort((a, b) => a - b), runs = [];
      for (const g of gaps) { const r = runs.at(-1); if (r && g <= Math.max(r[0] * RATIO, r[0] + 2 * SAME)) r.push(g); else runs.push([g]); }
      const common = runs.sort((a, b) => b.length - a.length)[0], lo = common[0], hi = common.at(-1);
      for (const s of mine) if (s.gap >= lo - SAME && s.gap <= hi + SAME) { link[s.i].add(s.j); link[s.j].add(s.i); axes[s.i].add(axis); axes[s.j].add(axis); }
    }
  }
  const done = new Set();
  for (let i = 0; i < n; i++) {
    if (done.has(i) || !link[i].size) continue;
    const comp = [], stack = [i]; done.add(i);
    while (stack.length) { const k = stack.pop(); comp.push(k); for (const j of link[k]) if (!done.has(j)) { done.add(j); stack.push(j); } }
    const ax = new Set(comp.flatMap((k) => [...axes[k]]));
    const members = comp.sort((a, b) => B[a].y - B[b].y || B[a].x - B[b].x).map((k) => cs[k]);
    out.push({ members, axis: ax.size === 2 ? 'xy' : [...ax][0], box: bound(members.map((c) => c.box)) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// On the page

// how a block of text is drawn, for telling copies apart: its typeface, size, weight and case. Not its colour: a
// colour is how a copy says its state (a delta drawn green in one stat card and red in the next), and copies.js holds
// each copy's colours against the others' once they are found.
const lookIn = (win, el) => { const s = win.getComputedStyle(el); return `${s.fontFamily.split(',')[0]}|${s.fontSize}|${s.fontWeight}|${s.textTransform}`; };

// Where each drawn thing rests: as the page lays it out, before any transform moves, turns or scales it. Copies in a
// marquee are all slid along by one amount that changes every frame, cards in a carousel are turned and scaled away
// from the middle, and a card that grows under the pointer is larger than its siblings for a moment; laid out, they
// are a row of equal things. The layout's own place is read from offsetLeft and offsetTop up the chain of offset
// parents (the CSSOM View spec: these ignore transforms), and each thing is moved and sized by how its element's
// drawn box differs from that place. (Found by use: a portfolio's marquee of project tiles, its titles slid half
// their width by a transform and the row moving, gave no copies.) A thing the page hides from assistive technology
// (`said`, read.js) stays left out: it is a picture of an interface, not the page's own parts.
function resting(win, got, elOf) {
  const style = new Map(), css = (e) => style.get(e) ?? style.set(e, win.getComputedStyle(e)).get(e), place = new Map();
  const at = (h) => {
    if (place.has(h)) return place.get(h);
    let x = 0, y = 0, fixed = false;
    for (let p = h; p; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; if (css(p).position === 'fixed') { fixed = true; break; } }
    const c = h.getBoundingClientRect(), rest = { x: fixed ? x : x - win.scrollX, y: fixed ? y : y - win.scrollY, w: h.offsetWidth, h: h.offsetHeight };
    const moved = c.width > 0 && c.height > 0 && (Math.abs(rest.x - c.left) > 0.5 || Math.abs(rest.y - c.top) > 0.5 || Math.abs(rest.w - c.width) > 0.5 || Math.abs(rest.h - c.height) > 0.5);
    const out = moved ? { c, rest } : null; place.set(h, out); return out;
  };
  return got.units.map((u, i) => {
    let h = elOf(i); while (h && !(h instanceof win.HTMLElement)) h = h.parentElement;
    const m = h && h !== win.document.body && at(h); if (!m) return u;
    // a thing inside an element laid out in a table cell or set inline has no offset place of its own worth trusting
    if (!(m.rest.w > 0 && m.rest.h > 0)) return u;
    const sx = m.rest.w / m.c.width, sy = m.rest.h / m.c.height;
    return { ...u, x: m.rest.x + (u.x - m.c.left) * sx, y: m.rest.y + (u.y - m.c.top) * sy, w: u.w * sx, h: u.h * sy, rested: true };
  });
}

let cache = null;
// The reading, kept while the page keeps its elements: read.js once, every element's drawn things, the copies
function reading(win) {
  const doc = win.document, count = doc.getElementsByTagName('*').length, at = `${count}|${win.scrollX}|${win.scrollY}|${win.innerWidth}`;
  if (cache && cache.win === win && cache.at === at) return cache;
  // The copies of a strip (a marquee, a carousel, a row that scrolls) are read as the whole row: the ones slid past
  // its edge (read.js `past`) are read beside the ones that show, and one half slid out is read as the whole tile
  // (`whole`). Only here, for finding copies: they are never part of what is judged as seen.
  // (what read.js let back to be drawn for the reading stays so until every place is measured: `hold`)
  const seen = read(win, { hold: true }), holds = new Map(), past = seen.past ?? { units: [], els: [] };
  try {
    const got = { ...seen, units: [...seen.units.map((u, i) => (seen.els[i].whole ? { ...u, ...seen.els[i].whole } : u)), ...past.units], els: [...seen.els, ...past.els] };
    const elOf = (i) => { const e = got.els[i].el; return e.nodeType === 1 ? e : e.parentElement; };
    const units = resting(win, got, elOf);
    // A thing past a strip's edge is held only inside the strip: the strip is a window on its row, and what is round it
    // sees what shows through (two cards that each hold a carousel of their own, of five slides and of four, are still
    // copies of one card)
    units.forEach((u, i) => { if (u.kind === 'line' || (u.turned && u.shown === 'said')) return; const stop = got.els[i].strip; for (let e = elOf(i); e && e !== stop && e !== doc.body && e !== doc.documentElement; e = e.parentElement) (holds.get(e) ?? holds.set(e, []).get(e)).push(i); });
    // each set of drawn things at its outermost element (the walk up meets the outermost last)
    // (an element with no box of its own, a wrapper of size nothing round positioned things, cannot be pointed at nor
    // outlined: the next one in that has a box is the copy)
    const outer = new Map(), boxed = (e) => { const r = e.getBoundingClientRect(); return r.width >= 1 && r.height >= 1; };
    // In a strip a copy may be one picture alone (the slides of a carousel, the tiles of a reel): a series of pictures
    // of one size there is a set of copies with one part. Elsewhere one picture is one thing, not a copy.
    const inStrip = (i) => !!got.els[i].strip || !!got.els[i].clips?.some((b) => b.strip);
    const one = (us) => us.length === 1 && units[us[0]].kind === 'picture' && inStrip(us[0]);
    for (const [e, us] of holds) { if ((us.length < 2 && !one(us)) || us.length > MOST || !boxed(e)) continue; const key = us.join(','); const was = outer.get(key); if (!was || e.contains(was)) outer.set(key, e); }
    const els = [...outer.values()], looks = new Map();
    const lookOf = (i) => { if (units[i].kind !== 'text') return ''; if (!looks.has(i)) looks.set(i, lookIn(win, elOf(i))); return looks.get(i); };
    let sets = alikeSets(els.map((e) => ({ units: holds.get(e), one: one(holds.get(e)) })), units, lookOf).map((s) => ({ ...s, els: s.members.map((k) => els[k]) }));
    // a picture that is the picture of a larger copy (a tile's still) is that copy's part, not a set of its own
    sets = sets.filter((s) => s.parts[0].length > 1 || !s.els.every((e) => sets.some((o) => o !== s && o.parts[0].length > 1 && o.els.some((x) => x !== e && x.contains(e)))));
    cache = { win, at, got, units, holds, els, sets, elOf };
    return cache;
  } finally { seen.restore?.(); }
}

/** The page's copies, as elements: each set in reading order, with each copy's drawn parts in one order. */
export function drawnCopies(win) {
  const r = reading(win);
  return r.sets.map((s) => ({ els: s.els, axis: s.axis, parts: s.parts.map((us) => us.map(r.elOf)) }));
}

// The set of copies a pointed element belongs to, and which copy holds it: the largest set whose copies fit the
// window (the card, not the caption inside it nor the section round the cards), and never a set whose copies are each
// made of two copies of another set or more (the rows of a grid of cards: their cards are the component; two buttons
// in a card do not make the card a row of buttons). *Ours:* "made of" as the copies inside covering half of it or more.
function pick(win, r, el) {
  const tall = win.innerHeight * 1.4, wide = win.innerWidth * 0.97;
  const hits = r.sets.map((s) => { const k = s.els.findIndex((e) => e.contains(el)); return k < 0 ? null : { s, k, root: s.els[k] }; }).filter(Boolean);
  if (!hits.length) return null;
  const area = (e) => { const b = e.getBoundingClientRect(); return b.width * b.height; };
  const many = (root) => r.sets.some((s) => { const inn = s.els.filter((e) => e !== root && root.contains(e)); return inn.length >= 2 && inn.reduce((t, e) => t + area(e), 0) * 2 >= area(root); });
  const fit = hits.filter((h) => { const b = h.root.getBoundingClientRect(); return b.height <= tall && b.width <= wide && !many(h.root); });
  return (fit.length ? fit : hits).reduce((a, b) => (r.holds.get(b.root).length > r.holds.get(a.root).length ? b : a));
}

/** The component a pointed element belongs to: { root, copies } or null. */
export function copiesAt(win, target) {
  const el = target?.nodeType === 1 ? target : target?.parentElement; if (!el) return null;
  const got = pick(win, reading(win), el); if (!got) return null;
  return { root: got.root, copies: [got.root, ...got.s.els.filter((e) => e !== got.root)] };
}

/** The same part in every copy copiesAt finds, `el` first, or null. */
export function twinsOf(win, target) {
  const el = target?.nodeType === 1 ? target : target?.parentElement; if (!el) return null;
  const r = reading(win), got = pick(win, r, el); if (!got) return null;
  const mine = new Set(r.holds.get(el) ?? []);
  if (!mine.size) { for (let e = el; e; e = e.parentElement) if (r.holds.has(e)) { for (const i of r.holds.get(e)) mine.add(i); break; } }
  const { s, k } = got, own = s.parts[k];
  if (!mine.size || ![...mine].every((i) => own.includes(i))) return null;
  const U = r.units;
  const boxOfCopy = (us) => bound(us.map((i) => U[i]));
  // Each of the element's things in another copy: the thing of the same kind (and, for text, drawn the same way) at
  // the same place. A place is read from the nearer edge of the copy: a name at the foot of a testimonial whose quote
  // runs longer is still at its foot. With as many such things as this copy has, their order says it.
  const look = (i) => (U[i].kind === 'text' ? lookIn(win, r.elOf(i)) : U[i].kind);
  const at = (i, box) => { const u = U[i], low = u.y + u.h / 2 > box.y + box.h / 2; return { x: u.x - box.x, y: low ? u.y + u.h - (box.y + box.h) : u.y - box.y, low }; };
  const mapTo = (us) => {
    const ob = boxOfCopy(own), cb = boxOfCopy(us), want = [];
    for (const i of mine) {
      const same = (list) => list.filter((j) => look(j) === look(i));
      const here = same(own), there = same(us);
      if (!there.length) return null;
      if (here.length === there.length) { want.push(there[here.indexOf(i)]); continue; }
      const p = at(i, ob);
      want.push(there.reduce((a, j) => { const q = at(j, cb), d = Math.hypot(q.x - p.x, q.y - p.y) + (q.low !== p.low ? 1e6 : 0), e = at(a, cb), f = Math.hypot(e.x - p.x, e.y - p.y) + (e.low !== p.low ? 1e6 : 0); return d < f ? j : a; }));
    }
    return want;
  };
  // the elements that hold exactly these things, innermost first (wrappers of one thing are one part); the pointed
  // element is taken at the same depth among its wrappers in every copy. Where nothing holds exactly them, the
  // smallest element that holds them all.
  const chain = (want) => { const key = [...want].sort((a, b) => a - b).join(','), out = []; for (let x = r.elOf(want[0]); x && x !== win.document.body; x = x.parentElement) { const h = r.holds.get(x) ?? []; if (h.length > want.length) break; if ([...h].sort((a, b) => a - b).join(',') === key) out.push(x); } return out; };
  const common = (want) => { let x = r.elOf(want[0]); while (x && !want.every((i) => x.contains(r.elOf(i)))) x = x.parentElement; return x; };
  const depth = Math.max(0, chain([...mine]).indexOf(el));
  const out = [el];
  s.parts.forEach((us, c) => {
    if (c === k) return;
    const want = mapTo(us); if (!want) return;
    const ch = chain(want), e = ch.length ? ch[Math.min(depth, ch.length - 1)] : common(want);
    if (e && s.els[c].contains(e)) out.push(e);
  });
  return out.length >= 2 ? out : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Copies past a strip's edge, for the page's own reading of its copies (survey.js, kinds.js)
//
// The seen picture holds only what shows, so its copies of a marquee or a carousel are the few in view. Here each
// strip that hides copies is read again on its own, as the whole row: the units that show in it (each at its whole
// size) with the ones past its edge, grown into a seen picture of their own. Copies found there count for the
// component and its drift; nothing of it is judged as seen (lines, the eye, contrast keep to the page's own picture).
//   hiddenRows(win, site, got)  got: read.js's reading, as survey.js has it
//     → null when no strip hides anything, else { n, units, els, trees, lookOf, says, whole }
//       units  the seen units (each at its whole size), then the hidden ones: unit n + k is `got.past.units[k]`
//       trees  one seen picture for each strip, over `units` (everything outside the strip left out)
//       lookOf, says  for each hidden unit k: how it is drawn, as pieces() writes a look, and its words
//       whole  the whole box of each seen unit a strip cuts, by its number
//   withHidden(same, extra, n)  copies.js's { sets, strays } for the page, and the same for each strip's picture:
//       a strip's set that reaches past its edge stands for the sets that show only part of it (any set sharing a
//       unit with it), and its strays come with it
export function hiddenRows(win, site, got) {
  const past = got.past; if (!past?.units.length) return null;
  const n = got.units.length, elOf = (e) => (e.nodeType === 1 ? e : e.parentElement);
  const groups = new Map();
  past.els.forEach((e, k) => { if (e.strip && past.units[k].kind !== 'line') (groups.get(e.strip) ?? groups.set(e.strip, new Set()).get(e.strip)).add(n + k); });
  if (!groups.size) return null;
  const units = [...got.units.map((u, i) => (got.els[i].whole ? { ...u, ...got.els[i].whole } : u)), ...past.units];
  got.units.forEach((u, i) => { if (u.kind === 'line') return; const el = elOf(got.els[i].el); for (const [strip, mine] of groups) if (strip.contains(el)) mine.add(i); });
  const trees = [...groups.values()].map((mine) => grow(settle(units.map((u, i) => (mine.has(i) ? { ...u, parent: mine.has(u.parent) ? u.parent : -1 } : { ...u, kind: 'line', parent: -9 }))), 'chance'));
  // how each hidden thing is drawn, read by the same code that reads the page's own pieces, with what the page left
  // undrawn let back for the moment (read.js `relift`)
  got.relift?.();
  let found; try { found = pieces(win, site, got, { past: true }); } finally { got.restore?.(); }
  const lookOf = past.units.map(() => null), says = past.units.map(() => null), textAt = new Map();
  past.units.forEach((u, k) => { if (u.kind === 'text') { textAt.set(past.els[k].el, k); says[k] = (past.els[k].el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || null; } });
  found.rows.forEach((r, j) => {
    if (r.kind === 'box') { if (r.unit >= n) lookOf[r.unit - n] = r.look; return; }
    let e = found.els[j].el; while (e && !textAt.has(e)) e = e.parentElement;
    const k = e ? textAt.get(e) : undefined; if (k !== undefined && lookOf[k] === null) lookOf[k] = r.look;
  });
  const whole = {}; got.els.forEach((e, i) => { if (e.whole) whole[i] = { x: Math.round(e.whole.x), y: Math.round(e.whole.y), w: Math.round(e.whole.w), h: Math.round(e.whole.h) }; });
  return { n, units, els: [...got.els, ...past.els], trees, lookOf, says, whole };
}

export function withHidden(same, extra, n) {
  let sets = same.sets.map((s, k) => ({ s, strays: same.strays.filter((t) => t.set === k) }));
  for (const x of extra) x.sets.forEach((s, k) => {
    const us = new Set(s.nodes.flatMap((nd) => unitsIn(nd)));
    if (![...us].some((i) => i >= n)) return;
    sets = sets.filter((o) => !o.s.nodes.some((nd) => unitsIn(nd).some((i) => us.has(i))));
    sets.push({ s, strays: x.strays.filter((t) => t.set === k) });
  });
  return { ...same, sets: sets.map((o) => o.s), strays: sets.flatMap((o, k) => o.strays.map((t) => ({ ...t, set: k }))) };
}
