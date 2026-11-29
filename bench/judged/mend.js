// The misses of a page put right together (docs/briefs/shape-engine.md, section 21.17). Pure: the seen picture in,
// the fewest changes that clear the most misses out.
//
// A list of misses is not a list of things to do. A space that is two pixels too wide pushes everything under it
// down, so one cause can show as three misses, and moving a thing onto one line can take it off another that more
// things share. So each fix is tried on a copy of the page: the thing is moved as the page would move it, the
// whole page is read again, and what counts is how many misses are left. The fix that clears the most is kept,
// and the rest are tried again on the page as it now stands, until no fix clears more than it makes.
//
//   mend(tree, units, face)   as for seen.js's `sided`
//     → { before, after, moves, bound }
//       before, after  how many misses (edges and spaces, chance.js) the page has, and has once the moves are made
//       moves   [{ kind, run, item | gap, axis, by, clears, nodes }] in the order they were kept
//               kind    'move' the thing sideways onto the line, 'stretch' its one edge onto it, 'close' a space
//                       to the step (everything after it in the row or column follows, and what holds them shrinks)
//               by      how far, in pixels, along `axis` ('x' or 'y'); clears: how many misses fewer it leaves
//               nodes   the thing moved, or the two things the space lies between, as nodes of the given tree
//       bound   [{ kind: 'edge' | 'space', run, item | gap, by, costs, nodes }] the misses left: putting one right
//               alone leaves as many misses as before or more. `costs` is how many more (0: it trades one for
//               another). These are where two of the page's own habits disagree, and a person has to choose.
// The moves are a model of a page that lays things out one after another: a thing moved sideways moves nothing
// else; a space closed pulls along what follows it, up through every row or column that runs the same way, and
// shrinks a box only as far as that thing was what held the box open. Nothing here reads CSS.

import { aligned, stepped } from './chance.js';
import { boxOf, sided } from './seen.js';

const kids = (n) => n.children ?? [];
const axisOf = (n) => (n.type === 'box' ? n.how?.axis : n.axis) ?? '';

export function mend(tree, units, face = () => '', most = 24) {
  const copy = (n) => ({ ...n, bounds: undefined, rect: n.rect && { ...n.rect }, children: n.children && n.children.map(copy) });
  // the same node in a copy of the tree, by the path that leads to it
  const paths = (root) => { const at = new Map(); const walk = (n, p) => { at.set(n, p); kids(n).forEach((c, k) => walk(c, [...p, k])); }; walk(root, []); return at; };
  const follow = (root, p) => p.reduce((n, k) => n.children[k], root);
  const fresh = (root) => { const walk = (n) => { n.bounds = undefined; kids(n).forEach(walk); }; walk(root); };
  const shift = (n, d, ax) => { if (n.rect) n.rect[ax] += d; kids(n).forEach((c) => shift(c, d, ax)); };
  const read = (root) => { fresh(root); const sides = sided(root, units, face), a = aligned(sides), s = stepped(sides); return { sides, edges: a.strays, spaces: s.strays, n: a.strays.length + s.strays.length, held: a.lines.reduce((t, l) => t + l.members.length, 0) + s.steps.reduce((t, l) => t + l.members.length, 0) }; };

  // close (or open) the space before `from` by d: everything from there on in its row or column follows, and so
  // does what comes after that row or column wherever the page runs the same way
  const close = (root, parent, items, from, d, ax) => {
    const size = ax === 'y' ? 'h' : 'w', end = (n) => { const b = boxOf(n); return b[ax] + b[size]; };
    fresh(root); const start = boxOf(items[from])[ax];
    for (const it of items) if (boxOf(it)[ax] >= start - 0.01) shift(it, d, ax);
    // the row or column is now `by` longer (shorter, when negative) at its far end; so is each holder above it,
    // as far as this was what held it open
    let child = follow(root, parent), path = parent, by = d;
    for (;;) {
      if (child.type === 'box' && child.rect) child.rect[size] += by;
      if (!path.length) break;
      fresh(root);
      const up = follow(root, path.slice(0, -1)), sibs = kids(up).filter((c) => c !== child), mine = end(child);
      if (axisOf(up) === ax) { for (const s of sibs) if (boxOf(s)[ax] >= mine - by - 0.01) shift(s, by, ax); }
      else { // side by side with others: the holder changes only by what this one alone held open
        const others = sibs.length ? Math.max(...sibs.map(end)) : -Infinity;
        by = Math.max(mine, others) - Math.max(mine - by, others);
        if (Math.abs(by) < 0.01) break;
      }
      child = up; path = path.slice(0, -1);
    }
  };

  let now = copy(tree); const first = read(now), moves = [];
  let cur = first;
  for (let round = 0; round < most && cur.n; round++) {
    const at = paths(now), tries = [];
    const parentOf = (items) => { const ps = items.map((it) => at.get(it)); let k = 0; while (ps.every((p) => p.length > k && p[k] === ps[0][k])) k++; return ps[0].slice(0, k); };
    for (const s of cur.edges) {
      const run = cur.sides[s.run], col = run.axis === 'y', ax = col ? 'x' : 'y', size = col ? 'w' : 'h', p = at.get(run.items[s.item]);
      tries.push({ kind: 'move', run: s.run, item: s.item, axis: ax, by: -s.by, p, go: (root) => shift(follow(root, p), -s.by, ax) });
      // one edge only: a thing that keeps its other edge where it is
      if (s.type !== 'middle') tries.push({ kind: 'stretch', run: s.run, item: s.item, axis: ax, by: -s.by, p, go: (root) => { const n = follow(root, p); if (!n.rect) return shift(n, -s.by, ax); if (s.type === 'start') { n.rect[ax] -= s.by; n.rect[size] += s.by; } else n.rect[size] -= s.by; } });
    }
    for (const s of cur.spaces) {
      const run = cur.sides[s.run], ps = run.items.map((it) => at.get(it)), parent = parentOf(run.items);
      tries.push({ kind: 'close', run: s.run, gap: s.gap, axis: run.axis, by: -s.by, p: ps[s.gap], q: ps[s.gap + 1], go: (root) => close(root, parent, ps.map((p) => follow(root, p)), s.gap + 1, -s.by, run.axis) });
    }
    let best = null;
    for (const t of tries) {
      const next = copy(now); t.go(next); const got = read(next);
      t.left = got.n; t.held = got.held;
      if (got.n < cur.n && (!best || got.n < best.t.left || (got.n === best.t.left && got.held > best.t.held))) best = { t, next, got };
    }
    if (!best) { cur.tries = tries; break; }
    const t = best.t; moves.push({ kind: t.kind, run: t.run, item: t.item, gap: t.gap, axis: t.axis, by: Math.round(t.by * 10) / 10, clears: cur.n - best.got.n, nodes: (t.q ? [t.p, t.q] : [t.p]).map((p) => follow(tree, p)) });
    now = best.next; cur = best.got;
  }
  // what is left: for each miss, the best that putting it right alone would do
  const at = paths(now), left = cur.tries ?? [];
  const bound = [
    ...cur.edges.map((s) => { const run = cur.sides[s.run], mine = left.filter((t) => t.kind !== 'close' && t.run === s.run && t.item === s.item); return { kind: 'edge', run: s.run, item: s.item, by: s.by, costs: mine.length ? Math.min(...mine.map((t) => t.left)) - cur.n : 0, nodes: [follow(tree, at.get(run.items[s.item]))] }; }),
    ...cur.spaces.map((s) => { const run = cur.sides[s.run], mine = left.filter((t) => t.kind === 'close' && t.run === s.run && t.gap === s.gap); return { kind: 'space', run: s.run, gap: s.gap, by: s.by, costs: mine.length ? Math.min(...mine.map((t) => t.left)) - cur.n : 0, nodes: [s.gap, s.gap + 1].map((k) => follow(tree, at.get(run.items[k]))) }; }),
  ];
  return { before: first.n, after: cur.n, moves, bound };
}
