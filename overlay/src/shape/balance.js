// Balance (docs/briefs/shape-engine.md, section 21.19, set aside, retried). Pure: the reading's plain data in, the
// copies that lean when their siblings do not out.
//
// Section 21.19 set balance aside: a page weighted evenly left and right is not a thing a page means or fails to
// mean, and a page hung off its left edge is as deliberate as a centred one. That still holds for a page, and it holds
// for one card: a card set left (its words from the left edge, its figure in a corner) is a choice. What can be held
// against a thing is that it leans where its copies do not: four stat cards drawn alike, three of them even and one
// heavy on its right. Then the copies say what was meant, and the one that leans is the odd one out.
//
// Visual weight, as Arnheim describes it (Art and Visual Perception, 1954, chapter 1, "Weight": weight grows with
// size, with how a colour stands out, and with how saturated it is; from memory, not re-read), is read here from the
// pixels of the whole page (run.js takes one picture of it, down to 16,000px; pull.js `colours` keeps it as the same
// squares the eye's pull keeps of the first screen, which is used when there is no picture of the whole): each square of 8
// pixels weighs its area times how far its colour stands from the thing's own ground in OKLab, the eye's colour space
// (ΔE, so a contrast of lightness and a saturated hue both count). The ground is the colour most of the thing's
// squares share, within one JND (0.02, CSS Color 4, as roles.js).
// The weight is gathered by block: each block of words and each picture the reading found inside the thing weighs
// what its squares weigh, spread evenly across the block's width. Where in a block its ink falls is left out: inside
// a picture it is what the picture shows (a phone mock-up, a frame of a video), and that is not how the thing is laid
// out (found on saved sites: cards of screenshots, and of videos not drawn yet, leaned by what they showed). For the
// same reason a picture weighs by its area, at the mean weight the thing's pictures have: a row of two screenshots,
// one dark and one light, does not lean to the dark one.
//   lean    (left − right) / (left + right) of the thing's weight, its halves split at its middle; −1 all right, 1 all
//           left
//
// Judged against chance, the Helmholtz way (chance.js). Were the thing's columns of squares thrown to either half at
// random, its lean would be a sum of ± signs, with a spread of √(Σ s²) / Σ s for the columns' weights s. A lean is a
// lean when that many spreads from even would happen less than once in all the things tested (two-sided, the normal
// tail; the number of false alarms under one). A copy is held against its siblings: its lean less theirs, over the
// spread chance gives its own and the spread they show among themselves. A copy said leans where they do not: where
// they sit even (their lean within twice what chance gives one of them) and it leans, or where they lean one way and
// it leans the other.
// A copy with no box drawn round it is weighed across the span it shares with the siblings stacked with it (the
// furthest left and right any of them reaches), not across its own words: in a list of rows, the row whose line runs
// longer is not a row that leans (found on a saved site: one of four rows of a title and a sentence said to lean left).
// When those siblings keep no edge with it, nothing frames it and it is not weighed.
//
// Sections are weighed the same way. Sections of one page built alike (the blocks one column of the page is cut into,
// made of the same kinds of thing in the same order, three or more) are siblings as copies are, but a section is set in its column: its weight is taken across the whole width of the column it sits
// in, not across its own words, so a section whose words hang left where its siblings are centred leans left. A
// section built with the same parts as its siblings and a picture on one side leans to it; siblings that alternate
// (a picture left, then right) lean both ways, and their spread keeps any one from standing out. A section is held to
// lean only where every sibling sits even on its own: sections are not copies, and their words run to their own
// lengths.
// Only what the pixels show is weighed: a copy whose words are not drawn yet (a section that fades in as it is
// scrolled to, never scrolled to) is left out, when fewer than half its blocks of words and pictures differ from its
// ground anywhere.
//
//   balance(d)  d: a reading (run.js) while it still has `shape` (tree, units) and `whole` or `eye.map.colours`
//               (pull.js `colours`)
//     → { tested, sets, sections, page: whether the whole page was weighed, leans: [{ at: { x, y, w, h }, lean, side,
//         share, siblings: [lean], of, nfa, section }] }

import { copies } from './copies.js';
import { boxOf } from './seen.js';
import { JND_OK } from './roles.js';

// the chance a standard normal lies |z| or further from zero (Abramowitz and Stegun 7.1.26, to 1.5e-7)
const tail2 = (z) => { const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return 1 - y; };

// the weight of each block inside a box against the thing's ground, and where it lies; `shows`: whether the blocks of
// words and pictures in it are drawn (at least half of them differ from the ground somewhere)
function weigh(C, box, blocks = []) {
  const x0 = Math.max(0, Math.floor(box.x / C.cell)), x1 = Math.min(C.width, Math.ceil((box.x + box.w) / C.cell));
  const y0 = Math.max(0, Math.floor(box.y / C.cell)), y1 = Math.min(C.height, Math.ceil((box.y + box.h) / C.cell));
  if (x1 - x0 < 4 || y1 - y0 < 2) return null;
  const at = (x, y) => { const k = (y * C.width + x) * 3; return [C.lab[k], C.lab[k + 1], C.lab[k + 2]]; };
  // the ground: the colour most squares share within one JND (each square votes for every one it is near; the first
  // with most votes is kept)
  const all = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) all.push(at(x, y));
  const step = Math.max(1, Math.floor(all.length / 200)), probe = all.filter((_, i) => i % step === 0);
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < JND_OK;
  let ground = probe[0], most = -1; for (const c of probe) { const v = probe.reduce((n, d) => n + (near(c, d) ? 1 : 0), 0); if (v > most) { most = v; ground = c; } }
  const off = (c) => Math.hypot(c[0] - ground[0], c[1] - ground[1], c[2] - ground[2]);
  // each block: what its squares weigh, spread evenly over the columns of squares it covers. A picture weighs by its
  // area at the mean weight of the thing's pictures: a dark screenshot beside a light one is what each shows
  const cols = new Array(x1 - x0).fill(0), got = [];
  let seen = 0;
  for (const b of blocks) {
    const bx0 = Math.max(x0, Math.floor(b.x / C.cell)), bx1 = Math.min(x1, Math.ceil((b.x + b.w) / C.cell)), by0 = Math.max(y0, Math.floor(b.y / C.cell)), by1 = Math.min(y1, Math.ceil((b.y + b.h) / C.cell));
    if (bx1 <= bx0 || by1 <= by0) continue;
    let w = 0, any = false; for (let y = by0; y < by1; y++) for (let x = bx0; x < bx1; x++) { const v = off(at(x, y)); w += v; if (v >= JND_OK) any = true; }
    if (any) seen++;
    got.push({ w, from: bx0, to: bx1, area: (bx1 - bx0) * (by1 - by0), picture: b.kind === 'picture' });
  }
  const pics = got.filter((g) => g.picture), per = pics.reduce((t, g) => t + g.w, 0) / Math.max(1, pics.reduce((t, g) => t + g.area, 0));
  for (const g of got) { const w = g.picture ? g.area * per : g.w; for (let x = g.from; x < g.to; x++) cols[x - x0] += w / (g.to - g.from); }
  const count = got.length;
  // only what the pixels show: at least half the blocks differ from the ground somewhere
  return { cols, mid: (box.x + box.w / 2) / C.cell - x0, shows: count > 0 && seen * 2 >= count };
}

function leanOf(w) {
  let L = 0, R = 0, sq = 0;
  w.cols.forEach((s, i) => { const centre = i + 0.5; if (centre < w.mid) L += s; else R += s; sq += s * s; });
  const T = L + R; if (T <= 0) return null;
  const lean = (L - R) / T, spread = Math.sqrt(sq) / T;
  return { lean, spread, z: spread > 0 ? lean / spread : 0, total: T };
}

const kids = (n) => n.children ?? [];
const unitsIn = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); kids(n).forEach((c) => unitsIn(c, out)); return out; };
const axis = (n) => (n.type === 'box' ? n.how?.axis : n.axis) ?? '';
// built alike, for sections: drawn in a box or not, alike, and made of the same kinds of thing in the same order, read
// down the section, a run of one kind counted once (one section has three paragraphs where its sibling has two, and
// the eye's grouping may cut one into runs where it leaves its sibling whole)
const builtOf = (n, units) => {
  const seq = []; for (const i of unitsIn(n)) { const x = units[i]?.kind; if (x && x !== 'line' && seq[seq.length - 1] !== x) seq.push(x); }
  return `${n.type === 'box' ? 'box' : 'set'}(${seq.join(',')})`;
};

export function balance(d) {
  const C = d.whole ?? d.eye?.map?.colours, tree = d.shape?.tree, units = d.shape?.units;
  if (!C || !tree || !units) return null;
  const tall = C.height * C.cell;
  const lookOf = (i) => d.shape.lookOf?.[i] ?? undefined;
  let sets;
  try { sets = copies(tree, units, boxOf, lookOf, () => 0, (i) => units[i]?.does === 'here', d.screen ?? 900).sets; } catch { return null; }
  const blocksOf = (n) => unitsIn(n).map((i) => units[i]).filter((u) => u && (u.kind === 'text' || u.kind === 'picture'));
  const read = (nodes, boxes, section) => nodes.map((n, k) => { const b = boxes[k], w = weigh(C, b, blocksOf(n)); const l = w && w.shows && leanOf(w); return l ? { at: b, section, what: unitsIn(n).map((i) => d.shape.texts?.[i]).find(Boolean) ?? null, ...l } : null; }).filter(Boolean);
  // the copies on the page, three or more of a set, each wide enough to have halves
  const tested = [], inSet = new Set();
  for (const s of sets) {
    // a copy of one line of words leans with its words' length, which is what it says, not how it is laid out: only
    // copies two lines tall or more (40px, two lines of 14px text at 1.4) and of two parts or more are weighed
    const nodes = s.nodes.filter((n) => (n.children?.length ?? 0) >= 2 && (() => { const b = boxOf(n); return b && b.y >= 0 && b.y + b.h <= tall && b.w >= 48 && b.h >= 40; })());
    s.nodes.forEach((n) => inSet.add(n));
    if (nodes.length < 3) continue;
    // the frame a copy is weighed in: its drawn box; or, with none, the span of the siblings stacked with it, when they
    // keep a line with it (a left or a right edge within 2px); with neither, nothing frames it, and it is not weighed
    // (found on a saved site: quotes set at staggered places down a page, on purpose, one said to lean)
    const span = (n) => { const b = boxOf(n); if (n.type === 'box') return b; const with_ = nodes.map(boxOf).filter((o) => o !== b && o.x < b.x + b.w && b.x < o.x + o.w); if (!with_.some((o) => Math.abs(o.x - b.x) <= 2 || Math.abs(o.x + o.w - b.x - b.w) <= 2)) return null; const x = Math.min(b.x, ...with_.map((o) => o.x)), r = Math.max(b.x + b.w, ...with_.map((o) => o.x + o.w)); return { x, w: r - x, y: b.y, h: b.h }; };
    const framed = nodes.map((n) => [n, span(n)]).filter(([, f]) => f);
    const reads = read(framed.map(([n]) => n), framed.map(([, f]) => f), false);
    if (reads.length >= 3) tested.push(reads);
  }
  // the sections of each column: the blocks it is cut into, two lines tall or more, built alike, three or more, and not
  // already weighed as copies; each weighed across the column's width (a section's own words may be narrow: centred,
  // or hung to one side, is what is asked)
  let sections = 0;
  const walk = (n) => {
    if (axis(n) === 'y' && kids(n).length >= 3) {
      const col = boxOf(n), by = new Map();
      for (const c of kids(n)) {
        if (c.type === 'unit' || kids(c).length < 2 || inSet.has(c)) continue;
        const b = boxOf(c); if (!b || b.w < 48 || b.h < 40 || b.y < 0 || b.y + b.h > tall) continue;
        const k = builtOf(c, units); (by.get(k) ?? by.set(k, []).get(k)).push(c);
      }
      for (const nodes of by.values()) {
        if (nodes.length < 3) continue;
        const reads = read(nodes, nodes.map((c) => { const b = boxOf(c); return { x: col.x, w: col.w, y: b.y, h: b.h }; }), true);
        if (reads.length >= 3) { tested.push(reads); sections++; }
      }
    }
    kids(n).forEach(walk);
  };
  walk(tree);
  const tests = tested.reduce((n, r) => n + r.length, 0), leans = [];
  for (const reads of tested) {
    for (const r of reads) {
      // against its siblings: how far its lean is from theirs, in the spread chance gives its own lean and the spread
      // the siblings show among themselves
      const others = reads.filter((o) => o !== r), m = others.reduce((t, o) => t + o.lean, 0) / others.length;
      const sd = Math.sqrt(others.reduce((t, o) => t + (o.lean - m) ** 2, 0) / others.length), z = (r.lean - m) / Math.sqrt(r.spread ** 2 + sd ** 2);
      const nfa = tests * tail2(z); if (nfa >= 1) continue;
      // the siblings sit even when their own lean is no more than chance gives one of them
      // (sections: each sibling sits even on its own. A section's words are its own, and run longer or shorter across
      // its column, so sections that lean by different amounts say nothing; one off its middle among sections set on
      // theirs does. Found on crafting-ui: rows of type specimens, grouped into sections, said to lean by their lines)
      const even = r.section ? others.every((o) => Math.abs(o.lean) <= 2 * o.spread) : Math.abs(m) <= 2 * Math.sqrt(others.reduce((t, o) => t + o.spread ** 2, 0) / others.length);
      // and it leans itself, beyond chance, to a side its siblings do not: where they sit even, either side; where they
      // lean, the other side. A copy that leans the same way less or more is its words being longer or shorter (found on
      // the messy dashboard: the "Overdue" card, whose figure is one digit, sits 62% on its left where its siblings sit
      // 70 to 78%), not a layout of its own
      if (tests * tail2(r.lean / r.spread) >= 1 || (!even && (r.section || Math.sign(r.lean) === Math.sign(m)))) continue;
      const side = r.lean > 0 ? 'left' : 'right';
      leans.push({ at: { x: Math.round(r.at.x), y: Math.round(r.at.y), w: Math.round(r.at.w), h: Math.round(r.at.h) }, lean: Math.round(r.lean * 100) / 100, side, share: Math.round(((1 + (side === 'left' ? r.lean : -r.lean)) / 2) * 100), siblings: others.map((o) => Math.round(o.lean * 100) / 100), even, of: reads.length, nfa, section: r.section, what: r.what });
    }
  }
  return { tested: tests, sets: tested.length, sections, page: !!d.whole, leans, lines: leans.map(balanceLine) };
}

// "one of 4 alike leans right: 71% of its weight on its right half, where the other 3 sit even (52%, 49%, 50% on the right)"
const pctOn = (lean, side) => Math.round(((1 + (side === 'left' ? lean : -lean)) / 2) * 100);
export const balanceLine = (b) => `one of ${b.of} ${b.section ? 'sections built alike' : 'alike'} leans ${b.side}: ${b.share}% of its weight on its ${b.side} half, where the other ${b.of - 1} ${b.even ? 'sit even' : `lean ${b.side === 'left' ? 'right' : 'left'}`} (${b.siblings.map((x) => `${pctOn(x, b.side)}%`).join(', ')} on the ${b.side})`;
