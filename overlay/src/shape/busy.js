// How busy a page is (docs/briefs/shape-engine.md, section 21.24). Pure: the rows and columns of the seen picture,
// the lines they keep, the page's steps, its copies and how each thing is drawn in; bits out.
//
// Rosenholtz calls clutter excess or disorganised items. The simplicity principle (section 21.23) gives both one
// measure: the length of the page's shortest description. Here the page is written down with its own recipe and
// the bits are counted. Three things are written: where each thing sits across its row or column, each space
// between two neighbours, and which of the page's looks each thing wears. A value is written the shortest of the
// ways open to it: by the line or step it keeps, as that line or step and a little off (which way, and how far in
// steps a person can tell apart), or as a length of its own.
//
// What makes the description short is what makes a page calm, so each is in the code:
//   - A thing built like its neighbours is written once (Leyton's reuse, section 21.13). Every copy after the
//     first costs nothing here; where a copy differs, the copies reading says so.
//   - A row's or column's own start, middle and end are known once its things are: a line there is not a length
//     anybody has to be told. Any other line is.
//   - A space is held against the steps the whole page keeps in that direction, since a page's spaces are one
//     scale and not one for each row.
//   - The recipe is paid for: each line that is not the frame's own, and each step, is a length of its own,
//     counted once, and each look is a value named from each of the page's palettes. So is saying which way each value is written, by how often each way is used.
//
//   tell(length)   how many lengths a person can tell apart up to `length` px. Up to 60px every pixel, since no
//                  step is finer than a pixel; beyond, each step is one part in sixty longer than the last.
//                  Counting this way is ours, from Weber's law as chance.js takes it.
//   busy(runs, lines, steps, looks, copyOf)
//     runs    as `sided` gives them: [{ axis, boxes, gaps, skip, units: [[unit]] }]
//     lines   aligned(runs).lines: [{ run, type, at, members }]
//     steps   { x: [px], y: [px] }  the steps the page keeps across its rows and down its columns
//     looks   [{ look, unit }]  each thing that is drawn some way: everything drawn about it, and the unit it is in
//     copyOf  Map unit → a name for the copy it is inside, for every copy but the first of its set
//   → { bits, where, spaces, drawn, free, saves, once }
//     where, spaces  { bits, recipe, kept, near, own, free, lines | steps }  `bits` is everything written for this
//                    part, the recipe (`recipe`) included; kept, near and own count the values written each way;
//                    `free` is what the part would take with every value a length of its own
//     drawn          { bits, recipe, things, ways, made }  `recipe`: what the looks themselves take, inside `bits`;
//                    `made`: for each kind of thing, how many looks and how many values each of their parts takes
//     saves          the share of `free` that the lines, steps and copies save, over where and spaces together
//     once           how many things are inside a copy that is written by the first of its set

import { bits as whole, SAME, WEBER, HALF, LENGTH } from './chance.js';
import { sameColour } from './roles.js';

export const tell = (length) => Math.max(1, length <= SAME / WEBER ? length / SAME : 1 / WEBER + Math.log((length * WEBER) / SAME) / Math.log(1 + WEBER));

const entropy = (counts) => { const n = counts.reduce((s, c) => s + c, 0); return counts.reduce((s, c) => (c ? s - (c / n) * Math.log2(c / n) : s), 0); };
// one value, written the shortest way. `dists`: how far it is from each kept value; `units`: the step a person can
// tell at each. Within one step of a kept value it is on it.
const write = (part, dists, units, own) => {
  part.free += own;
  if (!dists.length) { part.own++; part.bits += own; return; }
  const d = Math.min(...dists.map((x, j) => x / units[j])), which = Math.log2(dists.length);
  if (d <= 1) { part.kept++; part.bits += which; return; }
  const near = which + 1 + whole(Math.round(d));
  if (near < own) { part.near++; part.bits += near; } else { part.own++; part.bits += own; }
};

export function busy(runs, lines, steps, looks, copyOf = new Map()) {
  const where = { bits: 0, recipe: 0, kept: 0, near: 0, own: 0, free: 0, lines: 0 }, spaces = { bits: 0, recipe: 0, kept: 0, near: 0, own: 0, free: 0, steps: 0 };
  // a row or column that lies wholly inside one later copy is written by the first copy of its set
  const again = (run) => { const all = (run.units ?? []).flat(); if (!all.length) return false; const k = copyOf.get(all[0]); return k !== undefined && all.every((u) => copyOf.get(u) === k); };
  const longest = { x: 0, y: 0 };
  runs.forEach((run, r) => {
    const col = run.axis === 'y', along = (b) => (col ? [b.y, b.y + b.h] : [b.x, b.x + b.w]);
    run.gaps.forEach((g, i) => { if (g > HALF && !run.skip?.[i] && !run.skip?.[i + 1]) longest[run.axis] = Math.max(longest[run.axis], g); });
    const lo = (b) => (col ? b.x : b.y), size = (b) => (col ? b.w : b.h), at = { start: lo, middle: (b) => lo(b) + size(b) / 2, end: (b) => lo(b) + size(b) };
    const live = run.boxes.map((_, i) => i).filter((i) => !run.skip?.[i]);
    if (again(run)) {
      // written by the first copy: nothing here, but with no recipe at all it would all be written again
      if (live.length >= 2) { const boxes = live.map((i) => run.boxes[i]); where.free += live.length * Math.log2(tell(Math.max(...boxes.map(at.end)) - Math.min(...boxes.map(at.start)))); }
      const sp = run.boxes.map(along), ownGap = Math.log2(tell(Math.max(...sp.map((x) => x[1])) - Math.min(...sp.map((x) => x[0]))));
      run.gaps.forEach((g, i) => { if (g > HALF && !run.skip?.[i] && !run.skip?.[i + 1]) spaces.free += ownGap; });
      return;
    }
    if (live.length >= 2) {
      // across the row or column: each thing against the lines it keeps
      const boxes = live.map((i) => run.boxes[i]), from = Math.min(...boxes.map(at.start)), to = Math.max(...boxes.map(at.end)), own = Math.log2(tell(to - from));
      const mine = lines.filter((l) => l.run === r), frame = { start: from, middle: (from + to) / 2, end: to };
      where.lines += mine.length;
      for (const l of mine) where.recipe += Math.log2(3) + (Math.abs(l.at - frame[l.type]) <= SAME ? 0 : own);
      for (const i of live) {
        const b = run.boxes[i], [s, e] = along(b);
        // how far it is from each line, and the step a person can tell at the distance to the nearest thing on it
        const dists = mine.map((l) => Math.abs(at[l.type](b) - l.at)), units = mine.map((l) => (l.members.includes(i) ? Infinity : Math.max(SAME, WEBER * Math.min(...l.members.map((m) => { const [ms, me] = along(run.boxes[m]); return Math.max(0, ms - e, s - me); })))));
        write(where, dists, units, own);
      }
    }
    // along it: each space against the steps the page keeps in this direction. A space of its own could have been
    // any length up to the row's or column's.
    const spans = run.boxes.map(along), own = Math.log2(tell(Math.max(...spans.map((x) => x[1])) - Math.min(...spans.map((x) => x[0])))), kept = steps[run.axis] ?? [];
    run.gaps.forEach((g, i) => {
      if (g <= HALF || run.skip?.[i] || run.skip?.[i + 1]) return; // touching, or beside a turned thing: no space to write
      write(spaces, kept.map((st) => Math.abs(g - st)), kept.map((st) => Math.max(SAME, st * WEBER)), own);
    });
  });
  for (const axis of ['x', 'y']) { const n = (steps[axis] ?? []).length; spaces.steps += n; spaces.recipe += n * Math.log2(tell(longest[axis])); }
  // which of the three ways each value is written, and the recipe itself
  for (const part of [where, spaces]) part.bits += (part.kept + part.near + part.own) * entropy([part.kept, part.near, part.own]) + part.recipe;
  // A block of text wears a look once, however many pieces the page cuts its words into (a heading split into a
  // span for each word is one thing drawn one way); a block that mixes three looks wears three.
  const worn = new Set(), first = looks.filter((l) => { const k = `${l.unit}|${l.look}`; if (copyOf.has(l.unit) || worn.has(k)) return false; worn.add(k); return true; }), count = new Map(); for (const l of first) count.set(l.look, (count.get(l.look) ?? 0) + 1);
  // What the looks themselves take. A look is a set of choices: a typeface, a size, a weight, a colour and so on
  // (the parts of the string, split at '|'; the first names the kind of thing). The page's palette for each choice
  // is the values it uses there, and a look is written by naming one value from each. Fifty looks made from three
  // sizes and four colours are cheaper than fifty made from fifty. What a palette value costs to state (a colour
  // of its own, say) is not counted. A palette is counted as the eye tells its values apart: two sizes or two corners
  // within a noticeable step (3%, or half a pixel: LENGTH, chance.js) are one value, and so are two colours under one
  // just-noticeable difference in OKLab (roles.js); a typeface, a weight or a case is counted as written.
  const made = {}; let palette = 0;
  for (const look of count.keys()) { const [kind, ...parts] = look.split('|'); (made[kind] ??= []).push(parts); }
  const LEN = { text: [1], box: [3] }, INK = { text: [3, 7], box: [1, 2] };
  const ink = (v) => /#[0-9a-f]{3,8}\b/i.exec(v ?? '')?.[0] ?? null;
  const one = (kind, k, a, b) => {
    if (a === b) return true;
    if (LEN[kind]?.includes(k)) { const x = parseFloat(a), y = parseFloat(b); return x >= 0 && y >= 0 && Math.abs(x - y) <= Math.max(HALF, Math.max(x, y) * LENGTH); }
    if (INK[kind]?.includes(k)) { const x = ink(a), y = ink(b); return !!x && !!y && a.replace(x, '') === b.replace(y, '') && sameColour(x, y); }
    return false;
  };
  const distinct = (kind, k, vals) => { const reps = []; for (const v of vals) if (!reps.some((r) => one(kind, k, r, v))) reps.push(v); return reps.length; };
  for (const kind of Object.keys(made)) {
    const list = made[kind], wide = Math.max(...list.map((f) => f.length)), values = Array.from({ length: wide }, (_, k) => distinct(kind, k, [...new Set(list.map((f) => f[k] ?? ''))]));
    palette += list.length * values.reduce((sum, v) => sum + Math.log2(v), 0); made[kind] = { ways: list.length, values };
  }
  const drawn = { bits: first.length * entropy([...count.values()]) + palette, recipe: palette, things: first.length, ways: count.size };
  const free = where.free + spaces.free, round = (o) => { for (const k of Object.keys(o)) o[k] = Math.round(o[k] * 10) / 10; return o; };
  return { bits: Math.round((where.bits + spaces.bits + drawn.bits) * 10) / 10, where: round(where), spaces: round(spaces), drawn: { ...round(drawn), made }, free: Math.round(free * 10) / 10, saves: free ? Math.round((1 - (where.bits + spaces.bits) / free) * 1000) / 1000 : 0, once: copyOf.size };
}
