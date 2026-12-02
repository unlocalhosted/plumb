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
// pixels of the first screen, the same picture the eye's pull is read from (pull.js `colours`): each square of 8
// pixels weighs its area times how far its colour stands from the thing's own ground in OKLab, the eye's colour space
// (ΔE, so a contrast of lightness and a saturated hue both count). The ground is the colour most of the thing's
// squares share, within one JND (0.02, CSS Color 4, as roles.js).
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
//
//   balance(d)  d: a reading (run.js) while it still has `shape` (tree, units) and `eye.map.colours` (pull.js)
//     → { tested, sets, leans: [{ at: { x, y, w, h }, lean, side, share, siblings: [lean], of, nfa, what }] }

import { copies } from './copies.js';
import { boxOf } from './seen.js';
import { JND_OK } from './roles.js';

// the chance a standard normal lies |z| or further from zero (Abramowitz and Stegun 7.1.26, to 1.5e-7)
const tail2 = (z) => { const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return 1 - y; };

// the weight of each column of squares inside a box, and the thing's ground
function weigh(C, box) {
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
  const cols = []; for (let x = x0; x < x1; x++) { let s = 0; for (let y = y0; y < y1; y++) { const c = at(x, y); s += Math.hypot(c[0] - ground[0], c[1] - ground[1], c[2] - ground[2]); } cols.push(s); }
  return { cols, mid: (box.x + box.w / 2) / C.cell - x0 };
}

function leanOf(w) {
  let L = 0, R = 0, sq = 0;
  w.cols.forEach((s, i) => { const centre = i + 0.5; if (centre < w.mid) L += s; else R += s; sq += s * s; });
  const T = L + R; if (T <= 0) return null;
  const lean = (L - R) / T, spread = Math.sqrt(sq) / T;
  return { lean, spread, z: spread > 0 ? lean / spread : 0, total: T };
}

export function balance(d) {
  const C = d.eye?.map?.colours, tree = d.shape?.tree, units = d.shape?.units;
  if (!C || !tree || !units) return null;
  const tall = C.height * C.cell;
  const lookOf = (i) => d.shape.lookOf?.[i] ?? undefined;
  let sets;
  try { sets = copies(tree, units, boxOf, lookOf, () => 0, (i) => units[i]?.does === 'here', d.screen ?? 900).sets; } catch { return null; }
  // the copies wholly on the first screen, three or more of a set, each wide enough to have halves
  const tested = [];
  for (const s of sets) {
    // a copy of one line of words leans with its words' length, which is what it says, not how it is laid out: only
    // copies two lines tall or more (40px, two lines of 14px text at 1.4) and of two parts or more are weighed
    const boxes = s.nodes.filter((n) => (n.children?.length ?? 0) >= 2).map(boxOf).filter((b) => b && b.y >= 0 && b.y + b.h <= tall && b.w >= 48 && b.h >= 40);
    if (boxes.length < 3) continue;
    const reads = boxes.map((b) => { const w = weigh(C, b); const l = w && leanOf(w); return l ? { at: b, ...l } : null; }).filter(Boolean);
    if (reads.length >= 3) tested.push(reads);
  }
  const tests = tested.reduce((n, r) => n + r.length, 0), leans = [];
  for (const reads of tested) {
    for (const r of reads) {
      // against its siblings: how far its lean is from theirs, in the spread chance gives its own lean and the spread
      // the siblings show among themselves
      const others = reads.filter((o) => o !== r), m = others.reduce((t, o) => t + o.lean, 0) / others.length;
      const sd = Math.sqrt(others.reduce((t, o) => t + (o.lean - m) ** 2, 0) / others.length), z = (r.lean - m) / Math.sqrt(r.spread ** 2 + sd ** 2);
      const nfa = tests * tail2(z); if (nfa >= 1) continue;
      // the siblings sit even when their own lean is no more than chance gives one of them
      const even = Math.abs(m) <= 2 * Math.sqrt(others.reduce((t, o) => t + o.spread ** 2, 0) / others.length);
      // and it leans itself, beyond chance, to a side its siblings do not: where they sit even, either side; where they
      // lean, the other side. A copy that leans the same way less or more is its words being longer or shorter (found on
      // the messy dashboard: the "Overdue" card, whose figure is one digit, sits 62% on its left where its siblings sit
      // 70 to 78%), not a layout of its own
      if (tests * tail2(r.lean / r.spread) >= 1 || (!even && Math.sign(r.lean) === Math.sign(m))) continue;
      const side = r.lean > 0 ? 'left' : 'right';
      leans.push({ at: { x: Math.round(r.at.x), y: Math.round(r.at.y), w: Math.round(r.at.w), h: Math.round(r.at.h) }, lean: Math.round(r.lean * 100) / 100, side, share: Math.round(((1 + (side === 'left' ? r.lean : -r.lean)) / 2) * 100), siblings: others.map((o) => Math.round(o.lean * 100) / 100), even, of: reads.length, nfa });
    }
  }
  return { tested: tests, sets: tested.length, leans, lines: leans.map(balanceLine) };
}

// "one of 4 alike leans right: 71% of its weight on its right half, where the other 3 sit even (52%, 49%, 50% on the right)"
const pctOn = (lean, side) => Math.round(((1 + (side === 'left' ? lean : -lean)) / 2) * 100);
export const balanceLine = (b) => `one of ${b.of} alike leans ${b.side}: ${b.share}% of its weight on its ${b.side} half, where the other ${b.of - 1} ${b.even ? 'sit even' : `lean ${b.side === 'left' ? 'right' : 'left'}`} (${b.siblings.map((x) => `${pctOn(x, b.side)}%`).join(', ')} on the ${b.side})`;
