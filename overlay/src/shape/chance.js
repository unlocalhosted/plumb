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
//
// A near miss has to pass three tests, and each is somebody's published result and nobody's chosen pixel. It can be
// seen. Chance would not have put it that close. And "on the line, off by so much" is a shorter thing to write
// down than "at a place of its own": the shortest description of the page has the thing on the line. A thing 194px
// from a line fails the last test however empty the page is, because writing 194 costs more than writing a place.
//
// Two numbers are not the page's own. SAME is what a browser's rounding can produce. WEBER is Weber's law for
// position: the smallest offset the eye can see between two things grows with how far apart they are, by about one
// part in sixty (the hyperacuity essay in Wolfe and others, Sensation and Perception, fourth edition).

export const SAME = 1, WEBER = 1 / 60;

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
// is 2^L times as probable, so with even odds beforehand the chance is 1 / (1 + 2^-L): 1.66 bits is about 3 in 4,
// no saving is 1 in 2, and a description that comes out longer is under that. The even odds are ours.
export const slip = (saved) => 1 / (1 + 2 ** -(saved ?? 0));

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
export function aligned(runs) {
  const lines = [], tries = [];
  runs.forEach((run, r) => {
    const col = run.axis === 'y', lo = (b) => (col ? b.x : b.y), size = (b) => (col ? b.w : b.h), along = (b) => (col ? [b.y, b.y + b.h] : [b.x, b.x + b.w]);
    const at = { start: lo, middle: (b) => lo(b) + size(b) / 2, end: (b) => lo(b) + size(b) };
    // a thing that is turned has no edge to line up: the box round it is not what is drawn (`skip`)
    const live = run.boxes.map((_, i) => i).filter((i) => !run.skip?.[i]); if (live.length < 2) return;
    const boxes = live.map((i) => run.boxes[i]), range = Math.max(...boxes.map(at.end)) - Math.min(...boxes.map(at.start));
    const mine = Object.keys(at).flatMap((type) => shared(boxes.map(at[type]), range).map((l) => ({ run: r, type, ...l, members: l.members.map((m) => live[m]) })));
    lines.push(...mine);
    // how many things keep the strongest line each thing is on: it can still be off a line more things keep
    const held = new Map(); for (const l of mine) for (const m of l.members) held.set(m, Math.max(held.get(m) ?? 0, l.members.length));
    live.forEach((i) => {
      const b = run.boxes[i];
      for (const type of Object.keys(at)) {
        const of = mine.filter((l) => l.type === type); if (!of.length) continue;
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
//             amount that can be seen (a space is told from another by about one part in sixty, the same law), that
//             chance would not leave, and that is shorter to write as "the step, a little off"
// Spaces are measured between what is drawn, so they carry a browser's rounding: two are the same within HALF.
export const HALF = 0.5;
export function stepped(runs) {
  const steps = [], tries = [];
  runs.forEach((run, r) => {
    const gaps = run.gaps.map((g, i) => [g, i]).filter(([g, i]) => g > HALF && !run.skip?.[i] && !run.skip?.[i + 1]); if (gaps.length < 3) return;
    const values = gaps.map(([g]) => g), range = Math.max(...values), mine = shared(values, range, HALF).map((s) => ({ run: r, ...s, members: s.members.map((m) => gaps[m][1]) }));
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
      tries.push({ run: r, gap: i, by: g - step.at, step, range, steps: mine.length, visible: Math.abs(g - step.at) > Math.max(SAME, step.at * WEBER), unit: Math.max(SAME, step.at * WEBER) }); // under a pixel is how the letters fell, not a choice
    }
  });
  const strays = [];
  for (const t of tries) {
    if (!t.visible) continue;
    const nfa = near(Math.abs(t.by), t.range, t.steps, tries.length), saved = Math.log2(Math.max(1, t.range / HALF)) - (Math.log2(t.steps) + 1 + bits(Math.max(1, Math.round(Math.abs(t.by) / HALF))));
    if (nfa < 1 && saved >= WORTH) strays.push({ run: t.run, gap: t.gap, by: Math.round(t.by * 10) / 10, step: t.step, nfa, saved: Math.round(saved * 10) / 10, adds: adds(Math.abs(t.by) / t.unit) });
  }
  return { steps, strays: strays.sort((a, b) => b.saved - a.saved) };
}

// The unit a page counts its spaces in (section 21.6): the size that more spaces are a whole number of than chance
// allows. Every size from 2px up is tried, in half pixels. A space counts when it is at least one unit long and
// within HALF of a whole number of units; set down blindly it would do that with chance 2 x HALF / unit, so a small
// unit that fits everything proves nothing and a large one that fits a few proves little. The unit with the fewest
// expected accidents wins, and is given only when that number is under one.
//   unit(values)  → null | { unit, on, of, off: [index], nfa }   `off` are the spaces that are not whole units
export function unit(values, tol = HALF) {
  if (values.length < 3) return null;
  const top = Math.min(64, Math.max(...values)), tries = Math.max(1, Math.floor((top - 2) / 0.5) + 1); let best = null;
  for (let b = 2; b <= top; b += 0.5) {
    const live = values.map((v, i) => [v, i]).filter(([v]) => v >= b - tol), on = live.filter(([v]) => Math.abs(v - Math.round(v / b) * b) <= tol);
    const nfa = tries * tail(live.length, on.length, Math.min(1, (2 * tol) / b));
    if (!best || nfa < best.nfa) best = { unit: b, on: on.length, of: live.length, off: live.filter(([v]) => Math.abs(v - Math.round(v / b) * b) > tol).map(([, i]) => i), nfa };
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
// be seen (more than one part in sixty), chance would not leave it that close, and "the kept size, so many steps
// off" is shorter to write than "a size of its own" by Jeffreys' 1.66 bits. Steps are sizes a person can tell
// apart; a size of its own is one of those between the page's smallest and largest.
//   drifted(pieces)  pieces: [{ size, like }]  like: everything drawn about the text but its size, as one string
//   → [{ value, members: [index], near, kept, of, by, saved, nfa, adds }]  `kept`: how many pieces have the size
//     it is near; `of`: how many pieces the set has; `by`: a ratio less one; `adds`: what the pieces at the odd
//     size add to describing the page, the shorter of each written as a near miss and one new size
export function drifted(pieces) {
  const sizes = pieces.map((p) => p.size).filter((v) => v > 0); if (sizes.length < 3) return [];
  const step = Math.log(1 + WEBER), span = Math.log(Math.max(...sizes) / Math.min(...sizes)) / step, own = Math.log2(Math.max(1, span));
  // a set, and inside it the pieces at each size (a size is stated exactly: a twentieth of a pixel is the same)
  const sets = new Map();
  pieces.forEach((p, i) => { if (!(p.size > 0)) return; const set = sets.get(p.like) ?? sets.set(p.like, new Map()).get(p.like), key = Math.round(p.size * 20) / 20; (set.get(key) ?? set.set(key, []).get(key)).push(i); });
  const tries = [];
  for (const set of sets.values()) {
    const of = [...set.values()].reduce((n, l) => n + l.length, 0); if (set.size < 2 || of < 3) continue; // two pieces that differ are two pieces
    for (const [value, members] of set) {
      const kept = [...set].filter(([, l]) => l.length > members.length); if (!kept.length) continue;
      const [near, at] = kept.reduce((a, c) => (Math.abs(Math.log(c[0] / value)) < Math.abs(Math.log(a[0] / value)) ? c : a)), ratio = Math.max(value / near, near / value);
      if (ratio - 1 > WEBER) tries.push({ value, members, near, kept: at.length, of, lines: kept.length, d: Math.log(ratio) / step, by: ratio - 1 });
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
// A candidate is every difference between two sizes, and every size, divided by 1 to 4 (for a step), and every
// ratio between two sizes, to the 1st to 4th root (for a ratio). How many candidates there were is how many tries
// chance had. A size is on the scale within `tol` (a twentieth of a pixel: sizes are stated, not measured). A blind
// size is written as finely as the page writes most of its own: in whole pixels where most sizes are.
//   scale(sizes, tol) → null | { kind: 'steps' | 'ratio', step, on: [{ size, n }], off: [size], nfa, saved }
// A scale is said when chance would not make it and it saves Jeffreys' 1.66 bits; of several, the one that saves most.
export function scale(sizes, tol = 0.05) {
  const v = [...new Set(sizes.filter((x) => x > 0).map((x) => Math.round(x * 100) / 100))].sort((a, b) => a - b); if (v.length < 3) return null;
  const steps = new Set(), ratios = new Set();
  for (let i = 0; i < v.length; i++) for (let k = 1; k <= 4; k++) {
    if (v[i] / k >= 1) steps.add(Math.round((v[i] / k) * 1000) / 1000);
    for (let j = i + 1; j < v.length; j++) { if ((v[j] - v[i]) / k >= 1) steps.add(Math.round(((v[j] - v[i]) / k) * 1000) / 1000); const r = (v[j] / v[i]) ** (1 / k); if (r > 1 + WEBER) ratios.add(Math.round(r * 10000) / 10000); }
  }
  // How finely the page writes its sizes: in whole pixels, if every one is, and then a blind size is a whole pixel too.
  // So a step of a pixel tells nothing on such a page, and a step of 2px is half as telling as it looks.
  const grain = v.filter((x) => Math.abs(x - Math.round(x)) <= tol).length * 2 > v.length ? 1 : 2 * tol; // how most are written
  const tries = steps.size + ratios.size; let best = null;
  const judge = (kind, step, place) => {
    const on = [], off = [];
    for (const x of v) { const [n, near] = place(x); (Math.abs(x - near) <= tol ? on : off).push(kind === 'steps' ? { size: x, n } : { size: x, n }); }
    const p = kind === 'steps' ? Math.min(1, grain / step) : Math.min(1, grain / (v[0] * Math.log(step))); // the share of places a blind size would land on
    const nfa = tries * tail(v.length, on.length, p);
    // and shorter to write: each size as so many steps, against each as a size of its own; the step, and which
    // sizes are off it, are paid for (section 21.23's account, for a scale)
    const own = Math.log2((v[v.length - 1] - v[0]) / grain + 1), most = Math.max(...on.map((o) => Math.abs(o.n))) + 1;
    let pick = 0; for (let i = 1; i <= off.length; i++) pick += Math.log2((v.length - off.length + i) / i);
    const saved = v.length * own - (Math.log2(tries) + on.length * Math.log2(most) + off.length * own + pick);
    if (on.length >= 3 && nfa < 1 && saved >= WORTH && (!best || saved > best.saved)) best = { kind, step, on, off: off.map((o) => o.size), nfa, saved: Math.round(saved * 10) / 10 };
  };
  for (const s of steps) judge('steps', s, (x) => { const n = Math.round(x / s); return [n, n * s]; });
  for (const r of ratios) judge('ratio', r, (x) => { const n = Math.round(Math.log(x / v[0]) / Math.log(r)); return [n, v[0] * r ** n]; });
  return best;
}
