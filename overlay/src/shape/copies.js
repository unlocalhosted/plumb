// Repetition inside repetition (docs/briefs/shape-engine.md, section 21.13). Pure: the seen picture in, the sets of
// things built the same way out, and the copies that are not quite copies.
//
// Leyton's account of shape is that the best description of a thing reuses its building blocks as far as it can:
// a page is a row of cards, each card a column, each column a picture over two lines, and the card is described
// once. Here that is taken at its plainest. Neighbours built the same way are copies of one thing. Their parts
// answer to each other, part for part, so each part can be set against the same part of every other copy. A copy
// whose part differs a little from what the others share is where the reuse breaks: drift in a component.
//
//   copies(tree, boxOf, lookOf)
//     tree     the seen picture (seen.js), boxOf its box for a node, lookOf(unit) → how a block of text is drawn, as
//              one string, or undefined; used(look) → how many pieces of text on the page are drawn that way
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

import { shared, near, shorter, adds, SAME, WEBER, HALF, WORTH } from './chance.js';

const LEAST = 3;
const kids = (n) => n.children ?? [];
const axisOf = (n) => (n.type === 'box' ? n.how?.axis : n.axis) ?? '';

export function copies(tree, units, boxOf, lookOf = () => undefined, used = () => 0) {
  const inside = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); kids(n).forEach((c) => inside(c, out)); return out; };
  const kind = (n) => (n.type === 'unit' ? units[n.unit].kind : n.type === 'box' ? 'box' : 'set');
  // built the same way: the same kinds of thing, nested the same way, in the same direction. Whether a row counts
  // as one run or as groups is left out: that is about its gaps, which are what gets compared.
  const shape = (n) => (n.type === 'unit' ? units[n.unit].kind : `${kind(n)}${axisOf(n)}(${kids(n).map(shape).join(',')})`);
  // a copy's parts in a fixed order, each with the path that leads to it
  // `free` says whether where the part starts, from the copy's left, is the copy's own choice: it is not when the
  // part comes after another in a row, because then it starts wherever that one's words happened to end.
  const parts = (n, path = '', free = true, out = []) => { kids(n).forEach((c, k) => { const mine = free && (axisOf(n) !== 'x' || k === 0); out.push({ node: c, path: `${path}${k}`, free: mine }); if (c.type !== 'unit') parts(c, `${path}${k}.`, mine, out); }); return out; };
  const sets = [], tries = [], strays = [];
  const walk = (n) => {
    const by = new Map();
    for (const c of kids(n)) if (c.type !== 'unit' && kids(c).length >= 2) { const s = shape(c); (by.get(s) ?? by.set(s, []).get(s)).push(c); }
    // a copy that is turned has no edge to compare (see.js marks the unit): the set is left alone
    for (const nodes of by.values()) if (nodes.length >= LEAST && !nodes.some((c) => inside(c).some((i) => units[i].turned))) sets.push({ nodes, parts: parts(nodes[0]).length });
    kids(n).forEach(walk);
  };
  walk(tree);
  sets.forEach((set, s) => {
    const all = set.nodes.map((c) => ({ box: boxOf(c), parts: parts(c), node: c }));
    // the copies that some other measure of the same part already agrees on: `spare` is those measures
    const held = (range, ...spare) => new Set(spare.flatMap((vs) => (vs.every(Number.isFinite) ? shared(vs, range).flatMap((l) => l.members) : [])));
    const ask = (what, part, values, range, where, kept = new Set()) => {
      if (values.some((v) => v === null || !Number.isFinite(v)) || !(range > 0)) return;
      const lines = shared(values, range, what === 'gap' ? HALF : SAME); if (!lines.length) return;
      const on = new Set([...lines.flatMap((l) => l.members), ...kept]);
      values.forEach((v, copy) => {
        if (on.has(copy)) return;
        const line = lines.reduce((a, c) => (Math.abs(v - c.at) < Math.abs(v - a.at) ? c : a)), by = v - line.at;
        // what the copies share is what more than half of them have. A space that two of nine agree on is not
        // the component's: in a row spread to both edges it is whatever the words left over.
        if (line.members.length * 2 <= values.length) return;
        // a size or a space is told from another by proportion (one part in sixty), wherever the two are
        tries.push({ set: s, copy, part, what, by, at: where(copy), shared: line.at, of: line.members.length, range, lines: lines.length, visible: Math.abs(by) > Math.max(SAME, Math.abs(line.at) * WEBER) });
      });
    };
    const odd = []; let texts = 0;
    all[0].parts.forEach((p, k) => {
      const each = all.map((a) => ({ a, n: a.parts[k].node, b: boxOf(a.parts[k].node) })), text = p.node.type === 'unit' && units[p.node.unit].kind === 'text';
      const here = (copy) => [each[copy].n];
      // A part is placed from the copy's left, from its middle or from its right. One that keeps its place by any
      // of the three is where it was put: an icon centred over a label moves with the label's words.
      if (p.free) { const wide = Math.max(...all.map((a) => a.box.w)); ask('in', p.path, each.map((e) => e.b.x - e.a.box.x), wide, here, held(wide, each.map((e) => e.b.x + e.b.w / 2 - e.a.box.x - e.a.box.w / 2), each.map((e) => e.a.box.x + e.a.box.w - e.b.x - e.b.w))); }
      if (k === 0) ask('down', p.path, each.map((e) => e.b.y - e.a.box.y), Math.max(...all.map((a) => a.box.h)), here);
      if (!text && p.node.type === 'unit') { ask('wide', p.path, each.map((e) => e.b.w), Math.max(...all.map((a) => a.box.w)), here); ask('tall', p.path, each.map((e) => e.b.h), Math.max(...all.map((a) => a.box.h)), here); }
      if (text) {
        const looks = each.map((e) => lookOf(e.n.unit)), count = new Map(); for (const l of looks) if (l) count.set(l, (count.get(l) ?? 0) + 1);
        const [most, n] = [...count].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
        // every copy but one drawn one way: the one is off. Two against two says nothing about which is meant.
        if (most && n === looks.length - 1 && looks.every(Boolean)) odd.push({ set: s, copy: looks.findIndex((l) => l !== most), part: p.path, what: 'look', by: looks.find((l) => l !== most), at: [each[looks.findIndex((l) => l !== most)].n], shared: most, of: n });
        texts++;
      }
    });
    // the spaces between the parts of each row or column inside the copy
    // A copy whose every piece of text is drawn differently is another kind of thing built the same way: the head
    // of a table over its rows, the item that is picked. Only a copy that is like the others in some of its text
    // and unlike them in the rest is one that has drifted.
    const perCopy = new Map(); for (const o of odd) perCopy.set(o.copy, (perCopy.get(o.copy) ?? 0) + 1);
    // And a look the page uses elsewhere is one of its own: the amber of a "medium" in a table of difficulties is
    // said by the data, three rows in four. Only a look found nowhere else on the page has drifted.
    for (const o of odd) if (texts >= 2 && perCopy.get(o.copy) < texts && used(o.by) < LEAST) strays.push(o);
    const gapsOf = (n, path = '', out = []) => { const ax = axisOf(n), cs = kids(n); if (ax && cs.length >= 2) for (let k = 0; k + 1 < cs.length; k++) { const a = boxOf(cs[k]), b = boxOf(cs[k + 1]); out.push({ path: `${path}${k}|${k + 1}`, gap: ax === 'y' ? b.y - (a.y + a.h) : b.x - (a.x + a.w), nodes: [cs[k], cs[k + 1]], axis: ax }); } cs.forEach((c, k) => { if (c.type !== 'unit') gapsOf(c, `${path}${k}.`, out); }); return out; };
    const gaps = all.map((a) => gapsOf(a.node));
    // A space in a row is what is left between where one part ends and where the next was put. When the next part
    // starts at the same place in every copy, that place is what was chosen and the space is what the words left.
    gaps[0].forEach((g, k) => {
      const values = gaps.map((list) => list[k]?.gap ?? null), wide = Math.max(...all.map((a) => a.box.w));
      const put = g.axis === 'x' && gaps.every((list) => list[k]) ? held(wide, gaps.map((list, c) => boxOf(list[k].nodes[1]).x - all[c].box.x), gaps.map((list, c) => all[c].box.x + all[c].box.w - boxOf(list[k].nodes[1]).x)) : new Set();
      ask('gap', g.path, values, Math.max(HALF * 2, ...values.filter((v) => v !== null)) * 2, (copy) => gaps[copy][k].nodes, put);
    });
  });
  for (const t of tries) {
    if (!t.visible) continue;
    const nfa = near(Math.abs(t.by), t.range, t.lines, tries.length), saved = shorter(Math.abs(t.by), t.range, t.lines);
    if (nfa < 1 && saved >= WORTH) strays.push({ set: t.set, copy: t.copy, part: t.part, what: t.what, at: t.at, by: Math.round(t.by * 10) / 10, shared: Math.round(t.shared * 10) / 10, of: t.of, saved: Math.round(saved * 10) / 10, nfa, adds: adds(Math.abs(t.by) / SAME) });
  }
  // a part that is off carries everything inside it off by the same amount: the outermost says it once
  const outer = strays.filter((x) => !strays.some((y) => y !== x && y.set === x.set && y.copy === x.copy && y.what === x.what && x.part.startsWith(`${y.part}.`) && (x.what === 'look' || Math.abs(x.by - y.by) <= SAME)));
  return { sets, strays: outer.sort((a, b) => (b.saved ?? 99) - (a.saved ?? 99)) };
}

