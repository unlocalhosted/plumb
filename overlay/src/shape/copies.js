// Repetition inside repetition (docs/briefs/shape-engine.md, section 21.13). Pure: the seen picture in, the sets of
// things built the same way out, and the copies that are not quite copies.
//
// Leyton's account of shape is that the best description of a thing reuses its building blocks as far as it can:
// a page is a row of cards, each card a column, each column a picture over two lines, and the card is described
// once. Here that is taken at its plainest. Neighbours built the same way are copies of one thing. Their parts
// answer to each other, part for part, so each part can be set against the same part of every other copy. A copy
// whose part differs a little from what the others share is where the reuse breaks: drift in a component.
//
//   copies(tree, units, boxOf, lookOf, used, chosen, screen)
//     tree     the seen picture (seen.js), boxOf its box for a node, lookOf(unit) → how a block of text is drawn, as
//              one string, or undefined; used(look) → how many pieces of text on the page are drawn that way;
//              chosen(unit) → whether it is the page's own pick (a link to the page you are on), left out of the
//              comparison; screen: the window's height (`room`)
//     → { sets, strays }
//       sets    [{ nodes: [node], parts }]  three or more neighbours of one row or column built the same way
//               (the same kinds of thing nested the same way), each of more than one part
//       strays  [{ set, copy, part, at, what, by, shared, of, saved, nfa }]  one copy's part off what the others
//               share. `at` is the part itself as nodes of the tree: one, or for a space the two it lies between
//               what    'in' (how far in from the copy's own left edge), 'down' (from its top), 'wide', 'tall',
//                       'gap' (a space between two of its parts), 'look' (how its text is drawn)
//               by      how far off, in pixels; for a look, the look it has
//               shared  what the others have; of: how many copies share it
//               saved, nfa  as in chance.js; absent for a look, which is the same or it is not
// What a part of a copy may differ in without being off: how wide a block of text is and how many lines it runs
// to, since those are the words. So text is compared on where it starts and how it is drawn, never on its size,
// and the spaces between parts are compared, not where each part ends up.
//
// The comparison is its own step (`compare`), so that copies found another way can be set against each other:
// the cells of a grid across its rows, every other section of a page that alternates (kinds.js), and one
// component as several pages of a site draw it. A copy there is a `record`: its box, and each part's box and look.
//   shapeOf(node, units)          the string two things built the same way share
//   record(node, units, boxOf, lookOf, chosen)  → { node, box, parts: [{ node, path, free, b, kind, leaf, look, state }], gaps }
//   compare(groups, { used, room })  groups: [[record]], three or more records of one shape in each → strays as above,
//                                 `set` the group's number; `room` the range a space of its own could take (`room`)

import { shared, near, shorter, adds, jnd, SAME, WEBER, HALF, WORTH } from './chance.js';

const LEAST = 3;

// Two looks of text the eye takes for one: the same in everything, and colours under one just-noticeable difference
// apart. Colours are told apart in OKLab by ΔEOK, and one just-noticeable difference is 0.02 of it (CSS Color 4,
// sections 14 and 20.3, as roles.js reads them; Björn Ottosson's matrices). The colour is the fourth part of a look
// (read.js). Each look is said by the first look of its kind found, so that counting is by what is seen.
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lab = (hex) => {
  const m = /^#([0-9a-f]{6})/i.exec(hex ?? ''); if (!m) return null;
  const [R, G, B] = [0, 2, 4].map((k) => linear(parseInt(m[1].slice(k, k + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), mm = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * q];
};
export const sameLook = (a, b) => {
  if (a === b) return true; if (!a || !b) return false;
  const p = a.split('|'), q = b.split('|'); if (p.length !== q.length || p.some((v, k) => k !== 3 && v !== q[k])) return false;
  const x = lab(p[3]), y = lab(q[3]); return !!x && !!y && Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 0.02;
};
// how far apart two colours are, as ΔEOK (one just-noticeable difference is 0.02); null if one is not a colour
export const apart = (a, b) => { const x = lab(a), y = lab(b); return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : null; };
// A look with its mark left out (the tenth part: a picture that travels with the words, inside their link). Between
// copies a picture beside the words is a part of the copy and is compared as a part; a link that happens to wrap the
// card's picture marks its title without anything showing (found on a portfolio: the first of six tiles is a link round
// its picture and title, the rest are not, and its title was "drawn with a mark"). *Lost:* a mark the page adds in CSS
// before or after the words (an arrow), which is drawn and is no part.
const unmarked = (l) => (l ? l.split('|').map((v, k) => (k === 9 ? '' : v)).join('|') : l);
export const seenAs = () => { const kept = []; return (l) => (l ? kept.find((k) => sameLook(k, l)) ?? (kept.push(l), l) : l); };
const kids = (n) => n.children ?? [];
export const axisOf = (n) => (n.type === 'box' ? n.how?.axis : n.axis) ?? '';
const inside = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); kids(n).forEach((c) => inside(c, out)); return out; };
const kind = (n, units) => (n.type === 'unit' ? units[n.unit].kind : n.type === 'box' ? 'box' : 'set');
// built the same way: the same kinds of thing, nested the same way, in the same direction. Whether a row counts
// as one run or as groups is left out: that is about its gaps, which are what gets compared.
export const shapeOf = (n, units) => (n.type === 'unit' ? units[n.unit].kind : `${kind(n, units)}${axisOf(n)}(${kids(n).map((c) => shapeOf(c, units)).join(',')})`);
// a copy's parts in a fixed order, each with the path that leads to it
// `free` says whether where the part starts, from the copy's left, is the copy's own choice: it is not when the
// part comes after another in a row, because then it starts wherever that one's words happened to end.
const partsOf = (n, path = '', free = true, out = []) => { kids(n).forEach((c, k) => { const mine = free && (axisOf(n) !== 'x' || k === 0); out.push({ node: c, path: `${path}${k}`, free: mine }); if (c.type !== 'unit') partsOf(c, `${path}${k}.`, mine, out); }); return out; };
// the spaces between the parts of each row or column inside a copy; `next` is the part after the space, and `ends`
// the thing that reaches furthest towards the space from before it: whether it is text, and how far it runs
const gapsOf = (n, boxOf, units, path = '', out = []) => {
  const ax = axisOf(n), cs = kids(n);
  if (ax && cs.length >= 2) for (let k = 0; k + 1 < cs.length; k++) {
    const a = boxOf(cs[k]), b = boxOf(cs[k + 1]), far = (i) => (ax === 'y' ? units[i].y + units[i].h : units[i].x + units[i].w), us = inside(cs[k]).filter((i) => units[i].kind !== 'line');
    const last = us.length ? us.reduce((x, i) => (far(i) > far(x) ? i : x)) : null;
    out.push({ path: `${path}${k}|${k + 1}`, gap: ax === 'y' ? b.y - (a.y + a.h) : b.x - (a.x + a.w), nodes: [cs[k], cs[k + 1]], axis: ax, next: b, ends: last === null ? null : { text: units[last].kind === 'text', run: ax === 'y' ? units[last].h : units[last].w } });
  }
  cs.forEach((c, k) => { if (c.type !== 'unit') gapsOf(c, boxOf, units, `${path}${k}.`, out); });
  return out;
};

// `chosen(unit)`: whether a thing is the page's own pick (a link to the page you are on, a selected choice). Such a
// part is marked `state`: it is drawn apart on purpose, and is left out of what the copies are held to.
export function record(node, units, boxOf, lookOf = () => undefined, chosen = () => false) {
  return { node, box: boxOf(node), parts: partsOf(node).map((p) => { const leaf = p.node.type === 'unit', on = leaf && chosen(p.node.unit); return { ...p, b: boxOf(p.node), kind: kind(p.node, units), leaf, look: leaf ? lookOf(p.node.unit) : undefined, ...(on ? { state: true } : {}) }; }), gaps: gapsOf(node, boxOf, units) };
}

// The widest space between two neighbours on the page that a person sets beside another (under a screen's height):
// the range a space of its own could be anywhere in. A copy's space of 12px where its kind keeps 14px is a slip on a
// page whose spaces run to 120px; held only against twice its own size it never could be. The range is the page's
// widest space, and its limit the window's own height (`screen`, the caller's `innerHeight`): a space taller than the
// window is never seen beside another. A caller that does not say gets 900px, the height `plumber shape` reads at
// (run.js).
export function room(tree, boxOf, screen = 900) {
  let most = 2 * HALF;
  const walk = (n) => {
    const ax = axisOf(n), cs = kids(n);
    if (ax && cs.length >= 2) { const at = cs.map(boxOf).sort((a, b) => (ax === 'y' ? a.y - b.y : a.x - b.x)); for (let k = 1; k < at.length; k++) { const g = ax === 'y' ? at[k].y - (at[k - 1].y + at[k - 1].h) : at[k].x - (at[k - 1].x + at[k - 1].w); if (g > most && g < screen) most = g; } }
    cs.forEach(walk);
  };
  walk(tree);
  return most;
}

// `chosen(unit)`: the page's own pick (see `record`). By default a link to the page you are on, when the units say
// what they do (`does`, as the seen picture's units do): the current item of a list drawn in the accent is not drift.
export function copies(tree, units, boxOf, lookOf = () => undefined, used = () => 0, chosen = (i) => units[i]?.does === 'here', screen = undefined) {
  const sets = [];
  const walk = (n) => {
    const by = new Map();
    for (const c of kids(n)) if (c.type !== 'unit' && kids(c).length >= 2) { const s = shapeOf(c, units); (by.get(s) ?? by.set(s, []).get(s)).push(c); }
    // a copy that is turned has no edge to compare (see.js marks the unit): the set is left alone
    for (const nodes of by.values()) if (nodes.length >= LEAST && !nodes.some((c) => inside(c).some((i) => units[i].turned))) sets.push({ nodes, parts: partsOf(nodes[0]).length });
    kids(n).forEach(walk);
  };
  walk(tree);
  return { sets, strays: compare(sets.map((s) => s.nodes.map((c) => record(c, units, boxOf, lookOf, chosen))), { used, room: room(tree, boxOf, screen) }) };
}

// whether a space lies beside or inside a part of the copy that is in a state (`state` on the part)
const touches = (copy, path) => {
  const states = copy.parts.filter((p) => p.state).map((p) => p.path); if (!states.length) return false;
  const head = path.includes('.') ? path.slice(0, path.lastIndexOf('.') + 1) : '', ends = path.split('.').pop().split('|').map((x) => head + x);
  return states.some((s) => path.startsWith(`${s}.`) || ends.some((e) => e === s || e.startsWith(`${s}.`)));
};

export function compare(groups, { used = () => 0, room = 0, known = false } = {}) {
  const tries = [], strays = [], seen = seenAs();
  groups.forEach((all, s) => {
    if (all.length < LEAST) return;
    // the copies that some other measure of the same part already agrees on: `spare` is those measures. As for what
    // the copies share (below), only a place more than half of them keep: two that happen to agree excuse neither.
    // A value that is `undefined` is left out: that copy's part is in a state (the item picked, drawn apart on purpose)
    const live = (vs) => vs.map((_, i) => i).filter((i) => vs[i] !== undefined);
    // Of one component already known (`known`: the same thing on several pages), what the copies agree on is read to a
    // browser's rounding (half a pixel either way), not to the pixel: a window as wide as a step the eye can see takes
    // a copy 2px off into the agreement it drifted from (found by a plant: a menu's space 2px wider on one page of
    // five was read as the others' value). The difference is then judged by the eye's step for a length (`jnd`).
    const exact = known ? HALF : SAME;
    const held = (range, ...spare) => new Set(spare.flatMap((vs) => { const k = live(vs), v = k.map((i) => vs[i]); return v.every(Number.isFinite) ? shared(v, range, exact).filter((l) => l.members.length * 2 > v.length).flatMap((l) => l.members.map((m) => k[m])) : []; }));
    const ask = (what, part, all, range, where, kept = new Set()) => {
      const keep = live(all), values = keep.map((i) => all[i]);
      if (values.length < LEAST || values.some((v) => v === null || !Number.isFinite(v)) || !(range > 0)) return;
      const lines = shared(values, range, what === 'gap' || known ? HALF : SAME).map((l) => ({ ...l, members: l.members.map((m) => keep[m]) })); if (!lines.length) return;
      const on = new Set([...lines.flatMap((l) => l.members), ...kept]);
      keep.forEach((copy) => {
        const v = all[copy];
        if (on.has(copy)) return;
        const line = lines.reduce((a, c) => (Math.abs(v - c.at) < Math.abs(v - a.at) ? c : a)), by = v - line.at;
        // what the copies share is what more than half of them have. A space that two of nine agree on is not
        // the component's: in a row spread to both edges it is whatever the words left over.
        if (line.members.length * 2 <= values.length) return;
        // a size or a space is told from another by proportion (one part in sixty), wherever the two are
        // Of one component known across pages, a space, a size or a place inside it is a length from its corner, and is
        // told from the others' as lengths are: by 3% of it, never under a pixel (chance.js `jnd`)
        tries.push({ set: s, copy, part, what, by, at: where(copy), shared: line.at, of: line.members.length, range, lines: lines.length, visible: Math.abs(by) > (known ? jnd(line.at) : Math.max(SAME, Math.abs(line.at) * WEBER)) });
      });
    };
    const odd = []; let texts = 0;
    all[0].parts.forEach((p, k) => {
      // a part in a state has no look to hold the others to, nor a look to be held to
      const each = all.map((a) => ({ a, n: a.parts[k].node, b: a.parts[k].b, look: a.parts[k].state ? null : seen(unmarked(a.parts[k].look)), off: !!a.parts[k].state })), text = p.kind === 'text';
      const put = (f) => each.map((e) => (e.off ? undefined : f(e)));
      const here = (copy) => [each[copy].n];
      // A part is placed from the copy's left, from its middle or from its right. One that keeps its place by any
      // of the three is where it was put: an icon centred over a label moves with the label's words.
      if (p.free) { const wide = Math.max(...all.map((a) => a.box.w)); ask('in', p.path, put((e) => e.b.x - e.a.box.x), wide, here, held(wide, put((e) => e.b.x + e.b.w / 2 - e.a.box.x - e.a.box.w / 2), put((e) => e.a.box.x + e.a.box.w - e.b.x - e.b.w))); }
      if (k === 0) ask('down', p.path, put((e) => e.b.y - e.a.box.y), Math.max(...all.map((a) => a.box.h)), here);
      if (!text && p.leaf) { ask('wide', p.path, put((e) => e.b.w), Math.max(...all.map((a) => a.box.w)), here); ask('tall', p.path, put((e) => e.b.h), Math.max(...all.map((a) => a.box.h)), here); }
      if (text) {
        const looks = each.map((e) => e.look), count = new Map(); for (const l of looks) if (l) count.set(l, (count.get(l) ?? 0) + 1);
        const [most, n] = [...count].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
        // every copy but one drawn one way: the one is off. Two against two says nothing about which is meant. A copy
        // whose look is not known (the link to the page you are on, drawn apart on purpose) is left out of the count.
        const known = looks.filter(Boolean).length;
        if (most && known >= LEAST && n === known - 1) { const c = looks.findIndex((l) => l && l !== most); odd.push({ set: s, copy: c, part: p.path, what: 'look', by: looks[c], at: [each[c].n], shared: most, of: n }); }
        texts++;
      }
    });
    // A copy whose every piece of text is drawn differently is another kind of thing built the same way: the head
    // of a table over its rows, the item that is picked. Only a copy that is like the others in some of its text
    // and unlike them in the rest is one that has drifted.
    const perCopy = new Map(); for (const o of odd) perCopy.set(o.copy, (perCopy.get(o.copy) ?? 0) + 1);
    // And a look the page uses elsewhere is one of its own: the amber of a "medium" in a table of difficulties is
    // said by the data, three rows in four. Only a look found nowhere else on the page has drifted.
    for (const o of odd) if (texts >= 2 && perCopy.get(o.copy) < texts && used(o.by) < LEAST) strays.push(o);
    // A space in a row is what is left between where one part ends and where the next was put. When the next part
    // starts at the same place in every copy, that place is what was chosen and the space is what the words left.
    const widths = all.map((a) => a.box.w).sort((x, y) => x - y);
    all[0].gaps.forEach((g, k) => {
      // A space after a block of text that runs to more lines in one copy than another is what its words left: the
      // block's end is where the words ran out, not where anything was put (a column whose description wraps once
      // more than its neighbour's ends lower, and so does the row it sits in).
      const ends = all.map((a) => a.gaps[k]?.ends);
      if (ends.some((e) => e?.text) && ends.some((e) => e && ends[0] && Math.abs(e.run - ends[0].run) > SAME)) return;
      // a space beside the item a copy has picked, or inside it, is that state's, not the component's
      const values = all.map((a) => (touches(a, g.path) ? undefined : a.gaps[k]?.gap ?? null)), wide = Math.max(...all.map((a) => a.box.w));
      // Measured from the right, a place is a choice only in a copy whose right edge is where the others' is. Of one
      // component known on several pages, a box wider than on the rest grew with what it holds (a menu whose space
      // widened carries its right edge along with the space). Copies on one page differ in width by their words.
      const kept = (a) => !known || Math.abs(a.box.w - widths[widths.length >> 1]) <= SAME;
      const put = g.axis === 'x' && all.every((a) => a.gaps[k]) ? held(wide, all.map((a, c) => (values[c] === undefined ? undefined : a.gaps[k].next.x - a.box.x)), all.map((a, c) => (values[c] === undefined || !kept(a) ? undefined : a.box.x + a.box.w - a.gaps[k].next.x))) : new Set();
      ask('gap', g.path, values, Math.max(room, Math.max(HALF * 2, ...values.filter(Number.isFinite)) * 2), (copy) => all[copy].gaps[k].nodes, put);
    });
  });
  for (const t of tries) {
    if (!t.visible) continue;
    const nfa = near(Math.abs(t.by), t.range, t.lines, tries.length), saved = shorter(Math.abs(t.by), t.range, t.lines);
    // `known`: the copies are already one thing (one component, found on several pages by its build, its place and its
    // text), so the question is not whether chance left a part that near the others' value, only whether the
    // difference can be seen while the others agree. A larger drift is then never the one let pass (found by a test:
    // 2px of drift on one page was named, 6px was not).
    if (known ? t.of >= 2 : nfa < 1 && saved >= WORTH) strays.push({ set: t.set, copy: t.copy, part: t.part, what: t.what, at: t.at, by: Math.round(t.by * 10) / 10, shared: Math.round(t.shared * 10) / 10, of: t.of, saved: Math.round(Math.max(0, saved) * 10) / 10, nfa, adds: adds(Math.abs(t.by) / SAME) });
  }
  // a part that is off carries everything inside it off by the same amount: the outermost says it once
  const outer = strays.filter((x) => !strays.some((y) => y !== x && y.set === x.set && y.copy === x.copy && y.what === x.what && x.part.startsWith(`${y.part}.`) && (x.what === 'look' || Math.abs(x.by - y.by) <= SAME)));
  return outer.sort((a, b) => (b.saved ?? 99) - (a.saved ?? 99));
}
