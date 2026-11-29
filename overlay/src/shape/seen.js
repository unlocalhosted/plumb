// The seen picture (docs/briefs/shape-engine.md, sections 12, 13 and 15): what a page looks like it says, before a
// word is read. Pure: it takes plain rows and gives back a tree. It never touches the page.
//
//   grow(units)  units: [{ parent, kind, x, y, w, h }], where parent is the row number of the drawn box a unit lies
//                in (or -1) and kind is 'text' | 'picture' | 'box' | 'line'
//                → a tree of nodes: { type, unit?, children?, axis?, ratio?, gap? }
//                  'unit'    one drawn area with nothing inside it
//                  'box'     a drawn box (enclosure: yes or no). Its children are the parts its content splits
//                            into, and `how` says how: the type, axis, ratio or gap of that split
//                  'groups'  things set apart from each other by a gap at least 1.5 times the gaps inside them
//                            (`ratio` is how many times)
//                  'run'     things in a row or a column with even gaps (`gap` is the usual one)
//                  'pile'    things that overlap, so no gap separates them
//
// Nearness is read as a ratio of gaps and never as a distance: the pure distance law (Kubovy and Wagemans 1995, as
// reported in Wagemans and others 2012), measured on dots, where a ratio past about 1.5 read one way. Lines (a rule
// between two things) are left out of the grouping: a divider is a cue of its own, for a later layer.

import { chances, grouped } from './group.js';

export const RATIO = 1.5; // where a gap starts to read as "between groups". Published, on dots.
const TOUCH = 0.5;        // gaps under half a pixel are no gap

const far = (axis) => (axis === 'y' ? (u) => [u.y, u.y + u.h] : (u) => [u.x, u.x + u.w]);

// what is drawn under a node, as one box
export function boxOf(node) {
  if (node.bounds) return node.bounds;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (r) => { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); };
  if (node.rect) take(node.rect);
  else for (const c of node.children) take(boxOf(c));
  return (node.bounds = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
}

// the things in a row along one axis, cut wherever nothing is drawn: bands, and the gap before each band but the first
function bands(nodes, axis) {
  const span = far(axis), sorted = [...nodes].sort((a, b) => span(boxOf(a))[0] - span(boxOf(b))[0]);
  const out = [[sorted[0]]], gaps = [];
  let end = span(boxOf(sorted[0]))[1];
  for (const n of sorted.slice(1)) {
    const [from, to] = span(boxOf(n));
    if (from - end > TOUCH) { gaps.push(from - end); out.push([n]); } else out.at(-1).push(n);
    end = Math.max(end, to);
  }
  return { axis, bands: out, gaps, widest: gaps.length ? Math.max(...gaps) : 0 };
}

// The same cut, with the groups found by chance and not by the ratio (section 21.11, group.js): a run is things whose
// gaps the eye takes for alike, and groups are set apart with a chance that says how sure the break is.
function byChance(t, depth) {
  const odds = chances(t.gaps), nest = grouped(t.gaps), next = (band) => cut(band, depth + 1, 'chance');
  const run = (a, b) => {
    if (a === b) return next(t.bands[a]);
    const inner = t.gaps.slice(a, b).sort((x, y) => x - y);
    return { type: 'run', axis: t.axis, gap: Math.round(inner[Math.floor(inner.length / 2)]), breaks: odds ? odds.breaks.slice(a, b) : null, children: t.bands.slice(a, b + 1).map(next) };
  };
  if (!nest) return run(0, t.bands.length - 1); // two things and one gap: nothing to set the gap against
  const within = (n) => (n.things ? t.gaps.slice(n.things[0], n.things[1]) : n.parts.flatMap(within));
  const make = (n) => {
    if (n.things) return run(n.things[0], n.things[1]);
    const inside = n.parts.flatMap(within), most = inside.length ? Math.max(...inside) : 0;
    return { type: 'groups', axis: t.axis, ratio: most ? Math.round((n.gap / most) * 10) / 10 : null, sure: n.sure, children: n.parts.map(make) };
  };
  return make(nest);
}

function cut(nodes, depth = 0, by = 'ratio') {
  if (nodes.length === 1) return nodes[0];
  const tries = depth > 24 ? [] : [bands(nodes, 'y'), bands(nodes, 'x')].filter((t) => t.gaps.length);
  if (!tries.length) return { type: 'pile', children: nodes };
  // the direction with the widest empty strip is the one the eye cuts along first
  const t = tries.sort((a, b) => b.widest - a.widest)[0];
  if (by === 'chance') return byChance(t, depth);
  const sizes = [...new Set(t.gaps.map((g) => Math.max(1, Math.round(g))))].sort((a, b) => a - b), odds = chances(t.gaps);
  let at = -1, ratio = 0;
  for (let j = 0; j < sizes.length - 1; j++) { const r = sizes[j + 1] / sizes[j]; if (r >= RATIO && r > ratio) { ratio = r; at = j; } }
  if (at < 0) {
    const mid = [...t.gaps].sort((a, b) => a - b)[Math.floor(t.gaps.length / 2)];
    // `breaks`: for each gap of the run, the chance that it is a break between two groups (group.js). The split
    // itself is still made by the ratio; the chance says how sure it is and where the two disagree.
    return { type: 'run', axis: t.axis, gap: Math.round(mid), breaks: odds?.breaks ?? null, children: t.bands.map((b) => cut(b, depth + 1, by)) };
  }
  const big = sizes[at + 1] - 0.5, clusters = [[...t.bands[0]]];
  t.gaps.forEach((g, k) => { if (g >= big) clusters.push([...t.bands[k + 1]]); else clusters.at(-1).push(...t.bands[k + 1]); });
  // `breaks`: the chance of each gap the ratio split at; `joined`: the highest chance among the gaps it did not
  const split = t.gaps.map((g, k) => (g >= big ? k : -1)).filter((k) => k >= 0), kept = t.gaps.map((g, k) => (g >= big ? -1 : k)).filter((k) => k >= 0);
  return { type: 'groups', axis: t.axis, ratio: Math.round(ratio * 10) / 10, breaks: odds ? split.map((k) => odds.breaks[k]) : null, joined: odds && kept.length ? Math.max(...kept.map((k) => odds.breaks[k])) : null, children: clusters.map((c) => cut(c, depth + 1, by)) };
}

// What lies on a drawn box is in it, however the page is built. A shape set behind a row of links is their box
// though the page's code makes it their neighbour, and read as a neighbour it overlaps them all and makes a pile.
// Gives new rows, with each one's parent moved to the smallest box beside it that it lies wholly on.
export function settle(units) {
  const out = units.map((u) => ({ ...u })), beside = new Map();
  out.forEach((u, i) => (beside.get(u.parent) ?? beside.set(u.parent, []).get(u.parent)).push(i));
  const area = (u) => u.w * u.h, on = (b, u) => u.x >= b.x - 1 && u.y >= b.y - 1 && u.x + u.w <= b.x + b.w + 1 && u.y + u.h <= b.y + b.h + 1;
  for (const all of beside.values()) {
    const boxes = all.filter((i) => units[i].kind === 'box');
    for (const i of all) {
      let best = -1;
      for (const b of boxes) if (b !== i && area(units[b]) > area(units[i]) && on(units[b], units[i]) && (best < 0 || area(units[b]) < area(units[best]))) best = b;
      if (best >= 0) out[i].parent = best;
    }
  }
  return out;
}

export function grow(units, by = 'ratio') {
  const kids = new Map();
  units.forEach((u, i) => { if (u.kind !== 'line') (kids.get(u.parent) ?? kids.set(u.parent, []).get(u.parent)).push(i); });
  const node = (i) => {
    const u = units[i], rect = { x: u.x, y: u.y, w: u.w, h: u.h }, inside = (kids.get(i) ?? []).map(node);
    if (u.kind !== 'box' || !inside.length) return { type: 'unit', unit: i, rect };
    // a box holds the parts its content splits into, and says how it splits
    const inner = cut(inside, 0, by);
    if (inner.type === 'unit' || inner.type === 'box') return { type: 'box', unit: i, rect, children: [inner] };
    return { type: 'box', unit: i, rect, how: { type: inner.type, axis: inner.axis, ratio: inner.ratio, gap: inner.gap, sure: inner.sure, breaks: inner.breaks }, children: inner.children };
  };
  const top = (kids.get(-1) ?? []).map(node);
  return top.length ? cut(top, 0, by) : { type: 'pile', children: [] };
}

// where each single thing and each drawn box sits, for a layer that must only compare things that sit alike:
//   scope  'ground' when no drawn box is round it, else 'in:' and the row number of whatever holds its box (so the
//          things inside the cards of one grid share a scope, and differ from the things on the page itself)
//   row    a number when the first split above it is a row (things side by side), the same number for everything
//          in that row; -1 when it stands in a column, in a pile or alone
//   group  the same, for a row or a column: the number of the first split above it, or -1 in a pile or alone
//   place  the kind of place it has there: the direction of that split, and whether it leads it, ends it or
//          sits in the middle ("y:lead" is what a heading over its section has)
//   up     the number of the whole column or row that split is part of: two things that each lead a group, with
//          one `up`, lead sister groups of one column
//   cousin a number shared by the things that sit at one place in sister groups built the same way: three or more
//          neighbours that each hold the same kinds of thing in the same order (a label over a sheet, five times
//          over; the title in each card of a grid). -1 when it has no such sisters. Ours, with no source.
export function places(tree, units) {
  const out = new Map(), cousin = new Map(); let id = 0, sets = 0;
  const kindOf = (c) => (c.type === 'unit' ? units[c.unit].kind : c.type);
  const put = (i, split, pos) => { const b = units[i].parent; out.set(i, { scope: b < 0 ? 'ground' : `in:${units[b].parent}`, row: split?.axis === 'x' ? split.id : -1, group: split?.axis ? split.id : -1, place: `${split?.axis ?? '-'}:${pos}`, up: split?.up ?? -1, cousin: cousin.get(i) ?? -1 }); };
  const walk = (n, split, pos) => {
    if (n.type === 'unit') return put(n.unit, split, pos);
    // a drawn box has a place of its own, as well as the things inside it
    if (n.type === 'box') put(n.unit, split, pos);
    const cut = n.type !== 'box' || n.how, axis = n.type !== 'box' ? n.axis : n.how?.axis;
    // a split inside a split along the same direction is one column (or row): `up` is the number of the outermost
    const next = !cut ? split : { id: id, axis, up: n.type !== 'box' && split && split.axis === axis ? split.up : id++ };
    if (cut && next.up !== next.id) id++;
    const kids = n.children ?? [], shapes = new Map();
    for (const c of kids) if (c.type !== 'unit' && c.children?.length) { const key = `${c.type}|${(c.type === 'box' ? c.how?.axis : c.axis) ?? ''}|${c.children.map(kindOf).join(',')}`; (shapes.get(key) ?? shapes.set(key, []).get(key)).push(c); }
    for (const same of shapes.values()) if (same.length >= 3) same[0].children.forEach((_, k) => { for (const c of same) { const kid = c.children[k]; if (kid.type === 'unit' || kid.type === 'box') cousin.set(kid.unit, sets); } sets++; });
    // a box round one thing passes its own place down to it
    kids.forEach((c, k) => walk(c, next, cut ? (k === 0 ? 'lead' : k === kids.length - 1 ? 'end' : 'mid') : pos));
  };
  walk(tree, null, 'lead');
  return out;
}

// The rows and columns of the seen picture as the judges of chance.js take them: each thing's box, which things are
// turned (`skip`: the box round a turned thing is not its edge), and for each space the kinds of edge it lies
// between (`faces`). `face(unit)` names a unit's edge: every box and picture has the same exact edge, and a block
// of text has the edge its font, size and line height give it. Across a row the edges of text are its letters, so
// every space there is of one kind.
export function sided(tree, units, face = () => '') {
  const inside = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); for (const c of n.children ?? []) inside(c, out); return out; };
  return runs(tree, units).map((r) => {
    const us = r.items.map((it) => inside(it)), y = r.axis === 'y';
    // the unit of each neighbour that reaches furthest towards the space
    const last = (l) => l.reduce((a, i) => (units[i].y + units[i].h > units[a].y + units[a].h ? i : a)), first = (l) => l.reduce((a, i) => (units[i].y < units[a].y ? i : a));
    return { axis: r.axis, items: r.items, gaps: r.gaps, ruled: r.ruled, boxes: r.items.map(boxOf), units: us, skip: us.map((l) => l.some((i) => units[i].turned)),
      faces: r.gaps.map((_, k) => (y && us[k].length && us[k + 1].length ? `${face(last(us[k]))} > ${face(first(us[k + 1]))}` : '')) };
  });
}

// every row and column of the seen picture as one sequence: the things in order along it, and the gap between each
// two neighbours, and whether a drawn line lies in that gap. A split inside a split along the same direction is
// the same row, so it is laid flat into it.
export function runs(tree, units = []) {
  const out = [], lines = units.filter((u) => u.kind === 'line');
  // a drawn line lying in the gap between two neighbours, across at least half of the narrower one
  const ruled = (axis, a, b) => {
    const along = far(axis), across = far(axis === 'y' ? 'x' : 'y'), from = along(a)[1] - 1, to = along(b)[0] + 1;
    const [a0, a1] = across(a), [b0, b1] = across(b), need = Math.min(a1 - a0, b1 - b0) / 2, lo = Math.min(a0, b0), hi = Math.max(a1, b1);
    return lines.some((l) => { const [s, e] = along(l), [c0, c1] = across(l); return s >= from && e <= to && Math.min(c1, hi) - Math.max(c0, lo) >= need; });
  };
  const axisOf = (n) => (n.type === 'box' ? n.how?.axis : n.type === 'run' || n.type === 'groups' ? n.axis : undefined);
  const flat = (n, axis) => (n.children ?? []).flatMap((c) => (c.type !== 'box' && axisOf(c) === axis ? flat(c, axis) : [c]));
  const walk = (n, above) => {
    const axis = axisOf(n);
    if (axis && !(n.type !== 'box' && axis === above)) {
      const span = far(axis), items = flat(n, axis).sort((a, b) => span(boxOf(a))[0] - span(boxOf(b))[0]);
      const gaps = items.slice(1).map((it, k) => span(boxOf(it))[0] - span(boxOf(items[k]))[1]);
      if (items.length >= 2) out.push({ axis, items, gaps, ruled: items.slice(1).map((it, k) => ruled(axis, boxOf(items[k]), boxOf(it))) });
    }
    for (const c of n.children ?? []) walk(c, axis);
  };
  walk(tree, undefined);
  return out;
}

// every node with its level: 1 for the parts the page first splits into, 2 for what each part splits into, and so
// on. A part may be a single unit.
export function levels(tree) {
  const out = [];
  const walk = (n, level) => { out.push({ node: n, level }); for (const c of n.children ?? []) walk(c, level + 1); };
  // the root is the page itself, and so is a box that holds everything on it: their parts are level 1
  let page = tree;
  while (page.type === 'box' && !page.how && page.children[0].type === 'box') page = page.children[0];
  if (page.type === 'unit' || (page.type === 'box' && !page.how)) walk(page, 1); else for (const c of page.children) walk(c, 1);
  return out;
}
