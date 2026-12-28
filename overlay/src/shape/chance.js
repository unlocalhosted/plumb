// What could not happen by chance (docs/briefs/shape-engine.md, section 21). Pure: numbers in, numbers out.
//
// The rule every reading here stands on is the Helmholtz principle as Desolneux, Moisan and Morel state it: a
// structure is seen as meant when the number of times it would turn up in a random picture of the same size, its
// "number of false alarms", is under one. Nothing is tuned: the page's own size and the number of things on it set
// every threshold, so a crowded page needs more agreement than a bare one before a line counts as a line.
//
//   tail(n, k, p)           the chance that k or more of n things land in a place each hits with chance p
//   shared(values, range, same)  the places that more things share than chance allows, most surprising first:
//                           [{ at, members: [index], nfa }]. Two values share a place when they are within `same`
//                           of each other either way (SAME for where an edge is; less for a size that the page
//                           states exactly). A value belongs to one place only.
//   near(delta, range, lines, tests)  how many times, in `tests` tries, a thing set down blindly somewhere in
//                           `range` would land within `delta` of one of `lines` lines. Under one, the nearness is
//                           no accident: the thing was meant for the line and missed it.
//   seen(delta, apart)      whether an offset of `delta` between two things `apart` from each other can be seen
//   bits(n)                 the length, in bits, of the shortest way to write a whole number nobody expected:
//                           Rissanen's universal code for the integers (1983), log n + log log n + ... + log 2.865
//   base(on, of)            the page's own odds that a value was aimed at one it keeps, in bits (empirical Bayes)
//   repeats(k, n, rate, tests)  whether k pieces drawn one way are more than the page's own slips would make
//
// A near miss has to pass three tests, and each is somebody's published result and nobody's chosen pixel. It can be
// seen. Chance would not have put it that close. And "on the line, off by so much" is a shorter thing to write
// down than "at a place of its own": the shortest description of the page has the thing on the line. A thing 194px
// from a line fails the last test however empty the page is, because writing 194 costs more than writing a place.
//
// Three numbers are not the page's own. SAME is what a browser's rounding can produce. WEBER is Weber's law for
// position: the smallest offset the eye can see between two things grows with how far apart they are, by about one
// part in sixty (the hyperacuity essay in Wolfe and others, Sensation and Perception, fourth edition). LENGTH is
// Weber's law for length: two gaps, two sizes or two widths are told apart at about 3% (below).

export const SAME = 1, WEBER = 1 / 60;

// Lengths, gaps and sizes are told apart by another law than places are. Two places are compared across the space
// between them (WEBER). Two lengths are compared as lengths, and the smallest difference the eye sees between two
// lines is about 3% of their length: Harrison, Rensink and van de Panne, "Obscuring length changes during animated
// motion" (ACM Transactions on Graphics 23(3), 2004; abstract and introduction read): "length changes of 3% can be
// perceived when the relevant links are given full attention", and two static lines 2.7% apart are hard to tell
// without a ruler. The same paper finds changes of over 20% unseen without attention; 3% is the attentive eye, the
// designer's. *Not read:* the classic measurements it stands on (Ono 1967, Teghtsoonian 1971).
// *Ours:* the same 3% for a type size (no measurement of type size read first-hand: a size is the height of the
// letters, a length), for a gap (the length of a space) and for a box's width or height.
// A length is never told more finely than SAME, a browser's rounding, so a step is the larger of the two.
export const LENGTH = 0.03;
export const jnd = (v, floor = SAME) => Math.max(floor, Math.abs(v) * LENGTH);
// two lengths the eye cannot tell apart: within one noticeable step of the longer
export const alike = (a, b, floor = SAME) => Math.abs(a - b) <= jnd(Math.max(Math.abs(a), Math.abs(b)), floor);
// How many noticeable steps a length is from nothing: one step a `floor` while a step is the floor, then each step
// 3% longer than the last (Fechner's integration of Weber's law). Differences in this measure are differences in
// steps, so a window of one step is as wide as the eye can tell, at any size.
export const told = (v, floor = SAME) => { const a = Math.abs(v), knee = floor / LENGTH; return Math.sign(v) * (a <= knee ? a / floor : 1 / LENGTH + Math.log(a / knee) / Math.log(1 + LENGTH)); };
// the chance that k or more of independent tries land, each with its own chance (Poisson's binomial)
export const tails = (ps, k) => {
  if (k <= 0) return 1; if (k > ps.length) return 0;
  let f = [1]; for (const p of ps) { const g = new Array(f.length + 1).fill(0); f.forEach((v, i) => { g[i] += v * (1 - p); g[i + 1] += v * p; }); f = g; }
  return Math.min(1, f.slice(k).reduce((s, v) => s + v, 0));
};

const lnChoose = (() => { const f = [0]; return (n, k) => { for (let i = f.length; i <= n; i++) f.push(f[i - 1] + Math.log(i)); return f[n] - f[k] - f[n - k]; }; })();

// How much shorter the story has to be before it is said. A description that is L bits long is a probability of
// 2^-L, so the bits one story saves over another are the log of the odds between them, and Jeffreys' scale for
// such odds (Theory of Probability, 1961) is in powers of ten: under 10^(1/2) to 1, "barely worth mentioning";
// to 10, "substantial"; to 10^(3/2), "strong"; to 100, "very strong"; above, "decisive". In bits: 1.66, 3.32, 4.98
// and 6.64. A miss is said from "substantial" up.
const TEN = Math.log2(10);
export const WORTH = TEN / 2;
export const weigh = (bits) => (bits >= 2 * TEN ? 'decisive' : bits >= 1.5 * TEN ? 'very strong' : bits >= TEN ? 'strong' : bits >= WORTH ? 'substantial' : 'bare');

export function tail(n, k, p) {
  if (k <= 0) return 1;
  if (k > n || p <= 0) return 0;
  if (p >= 1) return 1;
  let sum = 0;
  for (let i = k; i <= n; i++) sum += Math.exp(lnChoose(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
  return Math.min(1, sum);
}

export function shared(values, range, same = SAME) {
  const n = values.length, order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), found = [];
  if (n < 2 || !(range > 0)) return found;
  // a place is one window as wide as `same` either way; the tests are every such window along the range
  const tests = Math.max(1, range / same), p = Math.min(1, (2 * same) / range);
  for (let from = 0; from < n; from++) {
    let to = from; while (to + 1 < n && order[to + 1][0] - order[from][0] <= 2 * same) to++;
    const k = to - from + 1; if (k < 2) continue;
    found.push({ from, to, k, nfa: tests * tail(n, k, p) });
  }
  // the most surprising place first; a value already given to a place is not counted again
  const taken = new Set(), out = [];
  for (const f of found.sort((a, b) => a.nfa - b.nfa || b.k - a.k)) {
    if (f.nfa >= 1) break;
    const members = []; for (let i = f.from; i <= f.to; i++) if (!taken.has(order[i][1])) members.push(order[i]);
    if (members.length < 2) continue;
    const nfa = tests * tail(n, members.length, p); if (nfa >= 1) continue;
    for (const m of members) taken.add(m[1]);
    out.push({ at: members.reduce((s, m) => s + m[0], 0) / members.length, members: members.map((m) => m[1]), nfa });
  }
  return out;
}

// The values more things share than chance allows, as the eye tells lengths apart: `shared` on noticeable steps
// (`told`), so two values within a step of each other (3%, or `floor` where a step is finer than it) are one level.
// Each level is said by the value most of its members have. A space floors at a pixel (a browser's rounding of two
// edges); a type size at a twentieth (it is stated, not measured).
//   levels(values, floor) → [{ at, members: [index], nfa }]
export function levels(values, floor = SAME) {
  if (values.length < 2) return [];
  return shared(values.map((v) => told(v, floor)), told(Math.max(...values), floor), 1 / 2).map((l) => {
    const n = new Map(); for (const m of l.members) n.set(values[m], (n.get(values[m]) ?? 0) + 1);
    return { ...l, at: [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] };
  });
}

export const bits = (n) => { let b = Math.log2(2.865064), t = Math.log2(Math.max(1, n)); while (t > 0) { b += t; t = Math.log2(t); } return b; };
// how many bits shorter the page is to describe with the thing on one of `lines` lines and `delta` off it, than
// with the thing at a place of its own somewhere in `range`. One bit says which side it is off to.
export const shorter = (delta, range, lines) => Math.log2(Math.max(1, range / SAME)) - (Math.log2(lines) + 1 + bits(Math.max(1, Math.round(delta / SAME))));

// What a thing adds to the page's shortest description when it is `steps` off a value the page keeps (section
// 21.23): one bit for which way, and the whole-number code for how far. `steps` are the smallest steps a person
// can tell apart, never pixels: the saving above is the author's side (was it meant), this is the reader's side
// (how much there is to see). A thing on the kept value adds nothing.
export const adds = (steps) => Math.round((1 + bits(Math.max(1, Math.round(steps)))) * 10) / 10;

// How likely a miss is a slip, from the bits its description saves (section 21.23). A description L bits shorter
// is 2^L times as probable, so the odds after looking are the odds before times 2^L, and the chance is
// 1 / (1 + 2^-(L + prior)), with `prior` the odds before looking, in bits. With no prior (0 bits, even odds) 1.66
// bits is about 3 in 4, no saving is 1 in 2, and a description that comes out longer is under that.
// The odds before looking are the page's own (`base`, below): no published prior for "a value off the system is a
// slip" was found (docs/research/thresholds.md), and the page shows how often it keeps its own values.
export const slip = (saved, prior = 0) => 1 / (1 + 2 ** -((saved ?? 0) + (prior ?? 0)));

// The odds, in bits, that a value of the page was aimed at a value the page keeps, from how many of its values sit
// on one (`on` of `of`): an empirical-Bayes base rate (Robbins 1956's idea, the prior read off the data it is used
// on). A page that keeps 95 of its 100 edges on lines aims its edges at lines, and a near miss there is likely a slip;
// a page that keeps half has no habit to slip from, and the odds are even. The share is Laplace's rule of
// succession, (on + 1) / (of + 2), so a page with few values stays near even odds and none is ever certain.
//   base(on, of) → log2 of the odds, (on + 1) / (of − on + 1); 0 when nothing was counted
export const base = (on, of) => (of > 0 ? Math.round(Math.log2((Math.min(on, of) + 1) / (of - Math.min(on, of) + 1)) * 100) / 100 : 0);

// Which misses are findings (story.js, brief.js, onpage.js). A line or a step is a habit to miss only when at least half
// of what could keep it does; and a thing whose own box is on the line, with only its ink off it, is laid out right.
const habit = (keep, of) => keep * 2 >= of;
export const offLine = (e) => habit(e.keep, e.of) && !(e.code && !e.code.found && e.code.boxes === 'agree');
export const offStep = (s) => habit(s.keep, s.of);

// Whether k pieces drawn one way are more than the page's slips would make (the Helmholtz test, as `shared` makes it
// for places): `rate` is the chance one piece slips, the page's own (the share of its pieces drawn a way no other
// piece is, by the rule of succession), and the test is passed when, of `n` pieces, k or more landing on one look by
// slipping would happen less than once in `tests` tries (the looks it could be). Taken as if every slip landed on
// this one look, so a look passes only when slips alone could not fill it. One piece shares nothing: two is the
// fewest that repeat. The bar grows with the role, as a tenth of it was meant to, and falls on a tidy page.
//   repeats(k, n, rate, tests) → true | false
export const repeats = (k, n, rate, tests = 1) => k >= 2 && Math.max(1, tests) * tail(n, k, rate) < 1;

export const near = (delta, range, lines, tests) => tests * Math.min(1, (2 * delta * lines) / range);
export const seen = (delta, apart) => delta > Math.max(SAME, apart * WEBER);

// The things of one row or column against the lines that row or column keeps (section 21.1).
//   runs: [{ axis, boxes: [{ x, y, w, h }] }]  every row ('x') and column ('y') of the seen picture
//   → { lines, strays }
//     lines   [{ run, type, at, members, nfa }]  type is 'start' | 'middle' | 'end': the left edge, middle or
//             right edge of a column's things, the top, middle or bottom of a row's
//     strays  [{ run, item, type, by, line, nfa, saved }]  a thing on none of its row's or column's lines, that
//             sits closer to one than a blind placing would, far enough off it to be seen, and shorter to describe
//             as "on the line, off by so much". `by` is how far, with its sign; `nfa` is how many such near misses
//             chance alone would make on this whole page; `saved` is how many bits shorter the page's description
//             is with the thing on the line. Most saved first.
// A thing made of parts set side by side across the run (two captions, each under its own card) has no middle of its
// own when each part is nearer to its neighbours along the run than to the other part: by the pure distance law
// (section 13) the parts belong to their own columns, and the middle of the pair is a place between columns that
// nothing is centred on. Such a thing is held to its starts and ends, never its middle. (Found by use, on a portfolio:
// two centred captions in two columns were read as one thing 6.7px off the page's middle.) `run.items`, the seen
// picture's nodes, say what a thing is made of; without them every thing has a middle.
const spanOf = (n) => { if (n.bounds) return n.bounds; if (n.rect) return n.rect; const bs = (n.children ?? []).map(spanOf); const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)); return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y }; };
const split = (run, i) => {
  const n = run.items?.[i], across = run.axis === 'y' ? 'x' : 'y', axis = n && (n.type === 'box' ? n.how?.axis : n.axis);
  if (!n || axis !== across || (n.children?.length ?? 0) < 2) return false;
  const lo = (b) => (across === 'x' ? b.x : b.y), hi = (b) => lo(b) + (across === 'x' ? b.w : b.h), parts = n.children.map(spanOf).sort((a, b) => lo(a) - lo(b));
  const inner = Math.max(...parts.slice(1).map((b, k) => lo(b) - hi(parts[k]))), outer = [run.gaps?.[i - 1], run.gaps?.[i]].filter((g) => g > 0);
  return outer.length > 0 && inner > Math.min(...outer);
};
export function aligned(runs) {
  const lines = [], tries = [];
  runs.forEach((run, r) => {
    const col = run.axis === 'y', lo = (b) => (col ? b.x : b.y), size = (b) => (col ? b.w : b.h), along = (b) => (col ? [b.y, b.y + b.h] : [b.x, b.x + b.w]);
    const at = { start: lo, middle: (b) => lo(b) + size(b) / 2, end: (b) => lo(b) + size(b) };
    // a thing that is turned has no edge to line up: the box round it is not what is drawn (`skip`)
    const live = run.boxes.map((_, i) => i).filter((i) => !run.skip?.[i]); if (live.length < 2) return;
    const boxes = live.map((i) => run.boxes[i]), range = Math.max(...boxes.map(at.end)) - Math.min(...boxes.map(at.start));
    // which things have a middle (above); the lines of middles are found among those only
    const whole = new Set(live.filter((i) => !split(run, i))), has = (type, i) => type !== 'middle' || whole.has(i);
    const mine = Object.keys(at).flatMap((type) => { const ids = live.filter((i) => has(type, i)); return ids.length < 2 ? [] : shared(ids.map((i) => at[type](run.boxes[i])), range).map((l) => ({ run: r, type, ...l, members: l.members.map((m) => ids[m]) })); });
    lines.push(...mine);
    // how many things keep the strongest line each thing is on: it can still be off a line more things keep
    const held = new Map(); for (const l of mine) for (const m of l.members) held.set(m, Math.max(held.get(m) ?? 0, l.members.length));
    live.forEach((i) => {
      const b = run.boxes[i];
      for (const type of Object.keys(at)) {
        const of = mine.filter((l) => l.type === type); if (!of.length || !has(type, i)) continue;
        const line = of.reduce((a, c) => (Math.abs(at[type](b) - c.at) < Math.abs(at[type](b) - a.at) ? c : a)), by = at[type](b) - line.at;
        // a thing already on a line is held to another only when that other is the line most of the row or column
        // keeps: more than half of it. Three things of thirteen that agree do not overrule the line a thing is on.
        const own = held.get(i) ?? 0;
        if (line.members.includes(i) || (own && (line.members.length <= own || line.members.length * 2 <= live.length))) continue;
        // how far the thing is from the nearest thing on that line, along the row or column
        const [s, e] = along(b), apart = Math.min(...line.members.map((m) => { const [ms, me] = along(run.boxes[m]); return Math.max(0, ms - e, s - me); }));
        tries.push({ run: r, item: i, type, by, line, range, lines: of.length, held: held.get(i) ?? 0, visible: seen(Math.abs(by), apart), unit: Math.max(SAME, apart * WEBER) });
      }
    });
  });
  // A thing is placed by the line most things keep. Too close to a line to tell apart, it is on that line, and that
  // excuses it from a line fewer things keep, never from one more things keep: a paragraph whose middle happens to
  // fall where one other paragraph's does is still off the left edge that six others share.
  const on = new Map();
  for (const t of tries) { const key = `${t.run}:${t.item}`; on.set(key, Math.max(on.get(key) ?? 0, t.held, t.visible ? 0 : t.line.members.length)); }
  const best = new Map();
  for (const t of tries) {
    const key = `${t.run}:${t.item}`; if (!t.visible || t.line.members.length <= (on.get(key) ?? 0)) continue;
    const nfa = near(Math.abs(t.by), t.range, t.lines, tries.length), saved = shorter(Math.abs(t.by), t.range, t.lines);
    if (nfa < 1 && saved >= WORTH && (!best.has(key) || saved > best.get(key).saved)) best.set(key, { run: t.run, item: t.item, type: t.type, by: Math.round(t.by * 10) / 10, line: t.line, nfa, saved: Math.round(saved * 10) / 10, adds: adds(Math.abs(t.by) / t.unit) });
  }
  return { lines, strays: [...best.values()].sort((a, b) => b.saved - a.saved) };
}

// The spaces of one row or column against the steps that row or column keeps (section 21.4): the same three tests
// as for lines, on the gaps between neighbours.
//   runs: [{ axis, gaps: [px] }]
//   → { steps, strays }
//     steps   [{ run, at, members, nfa }]  a gap that more spaces of the run share than chance allows
//     strays  [{ run, gap, by, step, nfa, saved }]  a space on none of its run's steps, off the nearest by an
//             amount that can be seen (a space is a length, told from another at about 3%: LENGTH), that chance
//             would not leave, and that is shorter to write as "the step, a little off"
// Spaces are measured between what is drawn, so they carry a browser's rounding: two are never told apart within
// HALF either way. Two spaces are one step when the eye cannot tell them apart: within a noticeable step (`told`),
// which is a pixel for spaces up to 33px and 3% of the space past that. The chance a blind space lands on a step is
// counted in the same steps, so the tests are as many as the spaces the eye could tell apart up to the largest.
export const HALF = 0.5;
export function stepped(runs) {
  const steps = [], tries = [];
  runs.forEach((run, r) => {
    const gaps = run.gaps.map((g, i) => [g, i]).filter(([g, i]) => g > HALF && !run.skip?.[i] && !run.skip?.[i + 1]); if (gaps.length < 3) return;
    const values = gaps.map(([g]) => g), range = Math.max(...values), at = (s) => s.members.reduce((t, m) => t + values[m], 0) / s.members.length;
    const mine = shared(values.map((v) => told(v, 2 * HALF)), told(range, 2 * HALF), 1 / 2).map((s) => ({ run: r, ...s, at: at(s), members: s.members.map((m) => gaps[m][1]) }));
    if (!mine.length) return;
    steps.push(...mine);
    const on = new Set(mine.flatMap((s) => s.members));
    for (const [g, i] of gaps) {
      if (on.has(i)) continue;
      // A space is held only against spaces between the same kinds of edge (`faces`). Where text ends inside its
      // box depends on its size and its line height, so the space under a heading and the space under a paragraph
      // are not the same measurement, and a step that no space of this kind keeps says nothing about this one.
      const peers = run.faces ? mine.filter((s) => s.members.some((m) => run.faces[m] === run.faces[i])) : mine; if (!peers.length) continue;
      const step = peers.reduce((a, c) => (Math.abs(g - c.at) < Math.abs(g - a.at) ? c : a));
      // seen when it is past a noticeable step of the step it is near (under a pixel is how the letters fell, not a choice)
      tries.push({ run: r, gap: i, by: g - step.at, step, range, steps: mine.length, visible: !alike(g, step.at), unit: jnd(step.at), d: Math.abs(told(g, 2 * HALF) - told(step.at, 2 * HALF)), span: told(range, 2 * HALF) });
    }
  });
  const strays = [];
  for (const t of tries) {
    if (!t.visible) continue;
    // chance is counted in noticeable steps (the reader's side); what writing it down saves, in what the author
    // writes, half pixels (the author's side), as for lines
    const nfa = near(t.d, t.span, t.steps, tries.length), saved = Math.log2(Math.max(1, t.range / HALF)) - (Math.log2(t.steps) + 1 + bits(Math.max(1, Math.round(Math.abs(t.by) / HALF))));
    if (nfa < 1 && saved >= WORTH) strays.push({ run: t.run, gap: t.gap, by: Math.round(t.by * 10) / 10, step: t.step, nfa, saved: Math.round(saved * 10) / 10, adds: adds(Math.abs(t.by) / t.unit) });
  }
  return { steps, strays: strays.sort((a, b) => b.saved - a.saved) };
}

// The unit a page counts its spaces in (section 21.6): the size that more spaces are a whole number of than chance
// allows. Every size from 2px up is tried, in half pixels. A space counts when it is at least one unit long and as
// near a whole number of units as the eye can tell: within `tol` (a browser's rounding) or a noticeable step of the
// space (LENGTH), whichever is larger. A long space is a whole number of almost any unit to the eye, so it is a weak
// witness: set down blindly it would land that close with chance 2 x its step / unit, each space its own chance
// (Poisson's binomial), so a small unit that fits everything proves nothing and a large one that fits a few proves
// little. The unit with the fewest expected accidents wins, and is given only when that number is under one.
//   unit(values)  → null | { unit, on, of, off: [index], nfa }   `off` are the spaces that are not whole units
export function unit(values, tol = HALF) {
  if (values.length < 3) return null;
  const top = Math.min(64, Math.max(...values)), tries = Math.max(1, Math.floor((top - 2) / 0.5) + 1); let best = null;
  const slack = (v) => Math.max(tol, v * LENGTH), fits = (v, b) => Math.abs(v - Math.round(v / b) * b) <= slack(v);
  for (let b = 2; b <= top; b += 0.5) {
    const live = values.map((v, i) => [v, i]).filter(([v]) => v >= b - tol), on = live.filter(([v]) => fits(v, b));
    // a space whose window covers a whole unit is a whole number of it whatever it is: no witness either way
    const p = (v) => Math.min(1, (2 * slack(v)) / b), ps = live.map(([v]) => p(v)).filter((x) => x < 1), witnessed = on.filter(([v]) => p(v) < 1).length;
    const nfa = tries * tails(ps, witnessed);
    if (witnessed >= 3 && (!best || nfa < best.nfa)) best = { unit: b, on: on.length, of: live.length, off: live.filter(([v]) => !fits(v, b)).map(([, i]) => i), nfa };
  }
  return best && best.nfa < 1 && best.on >= 3 ? best : null;
}

// The columns behind a page's lines (section 21.6). A set of lines is a lattice when more of them fall on evenly
// spaced places than chance allows: every spacing from 24px up to half the range is tried from every line.
//   lattice(at)  at: where the lines are → null | { every, from, on: [where], of, nfa }
//   columns(starts, ends, things)  the lines things start on and the lines they end on, and the things themselves
//                 as [{ x, w }] → null | { count, width, gap,
//                 from, at, every, nfa } when both fall on one spacing more than chance allows: so many columns,
//                 each so wide, so far apart, the first starting at `from`
export function lattice(at) {
  const n = at.length; if (n < 3) return null;
  const lo = Math.min(...at), range = Math.max(...at) - lo, tries = Math.max(1, (range / 2 - 24) / 0.5 + 1) * n; let best = null;
  for (let every = 24; every <= range / 2; every += 0.5) for (const phase of at) {
    const on = at.filter((x) => { const m = (x - phase) / every; return Math.abs(m - Math.round(m)) * every <= SAME; });
    if (on.length < 3) continue;
    const nfa = tries * tail(n, on.length, Math.min(1, (2 * SAME) / every));
    // of two spacings that hold the same lines, the wider is the grid and the narrower a divisor of it
    if (!best || nfa < best.nfa || (nfa === best.nfa && every > best.every)) best = { every, from: Math.min(...on), on: on.sort((a, b) => a - b), of: n, nfa };
  }
  return best && best.nfa < 1 ? best : null;
}
export function columns(starts, ends, things = null) {
  // both lattices are looked for at once: starts and ends on one spacing is far less likely than either alone
  const ns = starts.length, ne = ends.length; if (ns < 3 || ne < 3) return null;
  const all = [...starts, ...ends], range = Math.max(...all) - Math.min(...all), tries = Math.max(1, (range / 2 - 24) / 0.5 + 1) * ns * ne;
  const fit = (at, every) => { let best = []; for (const phase of at) { const on = at.filter((x) => { const m = (x - phase) / every; return Math.abs(m - Math.round(m)) * every <= SAME; }); if (on.length > best.length) best = on; } return best.sort((a, b) => a - b); };
  let best = null;
  for (let every = 24; every <= range / 2; every += 0.5) {
    const s = fit(starts, every), e = fit(ends, every); if (s.length < 3 || e.length < 3) continue;
    const p = Math.min(1, (2 * SAME) / every), nfa = tries * tail(ns, s.length, p) * tail(ne, e.length, p);
    if (!best || nfa < best.nfa || (nfa === best.nfa && every > best.every)) best = { every, s, e, nfa };
  }
  if (!best || best.nfa >= 1) return null;
  const from = best.s[0], first = best.e.find((x) => x > from + SAME); if (first === undefined) return null;
  const width = (((first - from) % best.every) + best.every) % best.every || best.every;
  // the same drawn things have to carry both edges: three or more that start on the lattice and are a column wide
  if (things && things.filter((t) => best.s.some((x) => Math.abs(t.x - x) <= SAME) && Math.abs(t.w - width) <= 2 * SAME).length < 3) return null;
  return { count: best.s.length, width: Math.round(width * 10) / 10, gap: Math.round((best.every - width) * 10) / 10, from, at: best.s, every: best.every, nfa: best.nfa };
}

// The proportions a page keeps (section 21.19): the shapes of its pictures, as width over height, by the same three
// tests as its lines. A shape more pictures share than chance allows is one of the page's own; a picture close to
// one and visibly off it, where saying "that shape, off by this much" is the shorter story, misses it.
//   shaped(things)  things: [{ w, h }]  → { shapes: [{ at, members }], strays: [{ item, is, shape, by, nfa, saved }] }
//                   `at`, `is` are width over height; `by` is how far off as a ratio less one (0.04 is 4% wider)
// Two shapes are told apart by proportion, one part in sixty, as two positions are (*borrowed: the measurement is
// for position*). Shapes are compared as logs, so that twice as wide and twice as tall are equally far from square.
export function shaped(things) {
  const v = things.map((t) => Math.log(t.w / t.h)), same = Math.log(1 + WEBER); if (v.length < 3) return { shapes: [], strays: [] };
  const range = Math.max(Math.max(...v) - Math.min(...v), 2 * same), lines = shared(v, range, same), on = new Set(lines.flatMap((l) => l.members)), tries = [];
  v.forEach((x, i) => { if (on.has(i) || !lines.length) return; const line = lines.reduce((a, c) => (Math.abs(x - c.at) < Math.abs(x - a.at) ? c : a)); tries.push({ item: i, by: x - line.at, line }); });
  const strays = [];
  for (const t of tries) {
    const d = Math.abs(t.by), nfa = tries.length * Math.min(1, (2 * d * lines.length) / range), saved = Math.log2(Math.max(1, range / same)) - (Math.log2(lines.length) + 1 + bits(Math.max(1, Math.round(d / same))));
    if (d > same && nfa < 1 && saved >= WORTH) strays.push({ item: t.item, is: Math.exp(v[t.item]), shape: Math.exp(t.line.at), by: Math.exp(t.by) - 1, nfa, saved: Math.round(saved * 10) / 10, adds: adds(d / same) });
  }
  return { shapes: lines.map((l) => ({ at: Math.exp(l.at), members: l.members })).sort((a, b) => b.members.length - a.members.length), strays: strays.sort((a, b) => b.saved - a.saved) };
}

// A type size among text otherwise drawn the same (section 21.25). A size is one property of a style, so it is
// held only against text that is the same in everything else: one style at two sizes. Within such a set the size
// most pieces have is kept and a size fewer have is tried against it, by the three tests every kind passes: it can
// be seen (more than a noticeable step, 3%: LENGTH), chance would not leave it that close, and "the kept size, so
// many steps off" is shorter to write than "a size of its own" by Jeffreys' 1.66 bits. Steps are sizes a person can
// tell apart; a size of its own is one of those between the page's smallest and largest.
//   drifted(pieces)  pieces: [{ size, like }]  like: everything drawn about the text but its size, as one string
//   → [{ value, members: [index], near, kept, of, by, saved, nfa, adds }]  `kept`: how many pieces have the size
//     it is near; `of`: how many pieces the set has; `by`: a ratio less one; `adds`: what the pieces at the odd
//     size add to describing the page, the shorter of each written as a near miss and one new size
export function drifted(pieces) {
  const sizes = pieces.map((p) => p.size).filter((v) => v > 0); if (sizes.length < 3) return [];
  const step = Math.log(1 + LENGTH), span = Math.log(Math.max(...sizes) / Math.min(...sizes)) / step, own = Math.log2(Math.max(1, span));
  // a set, and inside it the pieces at each size (a size is stated exactly: a twentieth of a pixel is the same)
  const sets = new Map();
  pieces.forEach((p, i) => { if (!(p.size > 0)) return; const set = sets.get(p.like) ?? sets.set(p.like, new Map()).get(p.like), key = Math.round(p.size * 20) / 20; (set.get(key) ?? set.set(key, []).get(key)).push(i); });
  const tries = [];
  for (const set of sets.values()) {
    const of = [...set.values()].reduce((n, l) => n + l.length, 0); if (set.size < 2 || of < 3) continue; // two pieces that differ are two pieces
    for (const [value, members] of set) {
      const kept = [...set].filter(([, l]) => l.length > members.length); if (!kept.length) continue;
      const [near, at] = kept.reduce((a, c) => (Math.abs(Math.log(c[0] / value)) < Math.abs(Math.log(a[0] / value)) ? c : a)), ratio = Math.max(value / near, near / value);
      if (ratio - 1 > LENGTH) tries.push({ value, members, near, kept: at.length, of, lines: kept.length, d: Math.log(ratio) / step, by: ratio - 1 });
    }
  }
  const out = [];
  for (const t of tries) {
    const nfa = tries.length * Math.min(1, (2 * t.d * t.lines) / Math.max(1, span)), saved = own - (Math.log2(t.lines) + 1 + bits(Math.max(1, Math.round(t.d))));
    if (nfa < 1 && saved >= WORTH) out.push({ value: t.value, members: t.members, near: t.near, kept: t.kept, of: t.of, by: t.by, saved: Math.round(saved * 10) / 10, nfa, adds: Math.round(Math.min(t.members.length * adds(t.d), own) * 10) / 10 });
  }
  return out.sort((a, b) => b.saved - a.saved);
}

// A page's type scale (section 26): the step its sizes are counted in. Spacing has its unit (`unit`); type sizes are
// stated exactly, so they can be read more finely. Two kinds of scale are tried, by the same chance test:
//   steps   every size a whole number of one step (11, 13.2, 15.4 and 52.8 are 5, 6, 7 and 24 steps of 2.2px)
//   ratio   every size the smallest times a whole power of one ratio (12, 15, 18.75 are 12 × 1.25^0, ^1, ^2)
// Sizes are first gathered into the levels the eye can tell apart: two sizes within a noticeable step (3%, LENGTH)
// are one level, said by the size most of its pieces have (13px and 13.33px are one level, not two). A candidate is
// every difference between two levels, and every level, divided by 1 to 4 (for a step), and every ratio between two
// levels past a noticeable step, to the 1st to 4th root (for a ratio). How many candidates there were is how many
// tries chance had. A level is on the scale when the eye cannot tell it from the scale's size: within a noticeable
// step of it, and never finer than `tol` (a twentieth of a pixel: sizes are stated, not measured). A blind size is
// written as finely as the page writes most of its own (in whole pixels where most sizes are), and lands on the
// scale with the chance its window of a noticeable step covers, each level its own chance (Poisson's binomial): a
// large size is on almost any step of a pixel or two, and says little.
//   scale(sizes, tol) → null | { kind: 'steps' | 'ratio', step, on: [{ size, n }], off: [size], nfa, saved }
//                       `on` and `off` list every size, a level's sizes together
// A scale is said when chance would not make it and it saves Jeffreys' 1.66 bits; of several, the one that saves most.
export function scale(sizes, tol = 0.05) {
  const counts = new Map(); for (const x of sizes) if (x > 0) { const k = Math.round(x * 100) / 100; counts.set(k, (counts.get(k) ?? 0) + 1); }
  // A scale of steps is what the author wrote, so it is read at the precision sizes are written in (`tol`), not at what
  // the eye can tell apart: 13.2, 15.4 and 19.8px landing on steps of 2.2px is evidence only at that precision, and a
  // 3% window throws it away (found by a test: the scale of a page set in rem of a 17.6px root was lost). A scale of
  // ratios is rounded by whoever wrote it, so it keeps the eye's window, which is also what keeps a 4.6% "ratio" made
  // of near sizes from passing for a scale. Whether a size off the scale can be seen is asked where it is said.
  const v = [...counts.keys()].sort((a, b) => a - b), slack = (x, kind = 'steps') => (kind === 'steps' ? tol : Math.max(tol, x * LENGTH));
  // the levels: from the smallest size up, every size written within the precision of the level's first joins it
  const levels = []; for (const x of v) { const last = levels[levels.length - 1]; if (last && x - last.sizes[0] <= slack(x)) last.sizes.push(x); else levels.push({ sizes: [x] }); }
  for (const l of levels) l.at = l.sizes.reduce((a, b) => (counts.get(b) > counts.get(a) ? b : a));
  const L = levels.map((l) => l.at); if (L.length < 3) return null;
  const steps = new Set(), ratios = new Set();
  for (let i = 0; i < L.length; i++) for (let k = 1; k <= 4; k++) {
    if (L[i] / k >= 1) steps.add(Math.round((L[i] / k) * 1000) / 1000);
    for (let j = i + 1; j < L.length; j++) { if ((L[j] - L[i]) / k >= 1) steps.add(Math.round(((L[j] - L[i]) / k) * 1000) / 1000); const r = (L[j] / L[i]) ** (1 / k); if (r > 1 + LENGTH) ratios.add(Math.round(r * 10000) / 10000); }
  }
  // How finely the page writes its sizes: in whole pixels, if every one is, and then a blind size is a whole pixel too.
  // So a step of a pixel tells nothing on such a page, and a step of 2px is half as telling as it looks.
  const grain = v.filter((x) => Math.abs(x - Math.round(x)) <= tol).length * 2 > v.length ? 1 : 2 * tol; // how most are written
  const tries = steps.size + ratios.size; let best = null;
  const judge = (kind, step, place) => {
    const on = [], off = [], ps = []; let hits = 0, witnessed = 0;
    for (const l of levels) {
      const [n, near] = place(l.at), x = l.at, hit = Math.abs(x - near) <= slack(x, kind);
      for (const size of l.sizes) (hit ? on : off).push({ size, n });
      // the share of places a blind size this large would land on, within its window. A size whose window covers
      // every place (720px on a 14px step) lands on the scale whatever it is, so it witnesses nothing either way
      const p = Math.min(1, Math.max(grain, 2 * slack(x, kind)) / (kind === 'steps' ? step : x * Math.log(step)));
      if (hit) hits++; if (p < 1) { ps.push(p); if (hit) witnessed++; }
    }
    const nfa = tries * tails(ps, witnessed);
    // and shorter to write: each level as so many steps, against each as a size of its own; the step, and which
    // levels are off it, are paid for (section 21.23's account, for a scale)
    const misses = L.length - hits, own = Math.log2((L[L.length - 1] - L[0]) / grain + 1), most = Math.max(...on.map((o) => Math.abs(o.n))) + 1;
    let pick = 0; for (let i = 1; i <= misses; i++) pick += Math.log2((hits + i) / i);
    const saved = L.length * own - (Math.log2(tries) + hits * Math.log2(most) + misses * own + pick);
    if (witnessed >= 3 && nfa < 1 && saved >= WORTH && (!best || saved > best.saved)) best = { kind, step, on, off: off.map((o) => o.size), nfa, saved: Math.round(saved * 10) / 10 };
  };
  for (const s of steps) judge('steps', s, (x) => { const n = Math.round(x / s); return [n, n * s]; });
  for (const r of ratios) judge('ratio', r, (x) => { const n = Math.round(Math.log(x / L[0]) / Math.log(r)); return [n, L[0] * r ** n]; });
  return best;
}
