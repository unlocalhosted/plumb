// Regularity in two directions, and kind across the pages of a site (docs/briefs/shape-engine.md, section 21: the
// second instrument, regularity as a count of sameness, and the eleventh, a component as its kind). Pure: the seen
// picture in (seen.js), what it keeps and what misses it out. Every judgement is one chance.js already makes: a
// regularity is said when chance would make it less than once on the page (the Helmholtz principle as Desolneux,
// Moisan and Morel state it), and a thing that nearly keeps it is a miss only when it can be seen, chance would not
// leave it that close, and "kept, off by so much" is shorter to write than "its own" by Jeffreys' 1.66 bits.
//
//   grids(tree, units, boxOf, skip, room)   a column of rows (or a row of columns) whose things also line up the
//       other way: a card grid is read as rows and columns together. → [{ axis, box, rows, cols, cells, columns,
//       strays: [{ kind: 'cell' | 'line' | 'gap', ... }], sets: [[node]] }]. A cell off the columns the other rows
//       keep is a miss of the grid, and so is a cell off the edge the rest of its row keeps; both are judged as a
//       known structure is (seen, and agreed on by the rest), not by chance. A whole row off the columns is said
//       once, as the row. The spaces of the grid, between
//       its rows and inside its rows, are one set: a grid is mostly made with one space, and a space between two
//       rows that the rest of the grid does not keep is a miss of the grid, not of one row.
//   mirrors(tree, units, boxOf, width, skip) the rows that are symmetric about the middle of what holds them: the
//       two outer things the same distance in from either side, and each pair inside them, and a thing in the
//       middle on the middle. → { rows: [...], strays: [...] }. A row whose sides differ by a length that can be
//       seen, inside something that keeps its rows symmetric (another row in it is, or another pair in the row
//       is), is a miss.
//   alternations(tree, units, boxOf, lookOf) the columns whose parts alternate between two builds, A B A B (zig-zag
//       feature sections, striped rows). → { runs: [...], breaks: [...] }. A part that breaks an alternation the
//       column keeps on both sides of it is a miss.
//   say(stray, records, names)  one copy's drift (copies.js) in a designer's words: "the third card's title sits
//       4px lower than in the other five".
//   components(tree, units, boxOf, lookOf, says) and across(pages): the same component on several pages of one
//       site, recognised by how it is built (copies.js's shape), and compared part for part. The way most pages
//       draw it is the system; a page whose copy differs (a gap, a size, a look, a part more or less) has drifted.
//
// *Ours:* reading a grid from a column of rows; the spaces of a grid as one set; a mirror's sides compared as two
// lengths (3%, chance.js's LENGTH) rather than as two places; "kept" meaning another row of the same box or another
// pair of the same row; an alternation as two builds in turn, with one break allowed inside it; a component on
// three pages or more, since two that differ say nothing about which is meant; the page's own widest space as the
// range a space of its own could take.

import { shared, near, shorter, adds, alike, jnd, tails, aligned, SAME, HALF, WORTH, bits } from './chance.js';
import { shapeOf, record, compare, axisOf, copies as findCopies, seenAs, sameLook, apart, room as roomOf } from './copies.js';
import { isNumber, isDelta, isPrice, isDate } from './names.js';
import { withHidden } from './alike.js';

const kids = (n) => n.children ?? [];
const structural = (n) => n.type !== 'unit' && n.type !== 'box';
const flat = (n, axis) => kids(n).flatMap((c) => (structural(c) && axisOf(c) === axis ? flat(c, axis) : [c]));
export const unitsIn = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); kids(n).forEach((c) => unitsIn(c, out)); return out; };
const tenth = (v) => Math.round(v * 10) / 10;
const lo = (axis) => (axis === 'y' ? (b) => b.y : (b) => b.x), hi = (axis) => (axis === 'y' ? (b) => b.y + b.h : (b) => b.x + b.w);

// every row ('x') or column ('y') of the seen picture, read once from its outermost split, with the box that holds it
function lines(tree, boxOf, width) {
  const out = [];
  const walk = (n, above, holder) => {
    const A = axisOf(n), mine = n.type === 'box' ? boxOf(n) : holder;
    if (A && !(structural(n) && A === above)) { const items = flat(n, A).sort((a, b) => lo(A)(boxOf(a)) - lo(A)(boxOf(b))); if (items.length >= 2) out.push({ node: n, axis: A, items, holder: mine, page: mine === holder && holder.page }); }
    kids(n).forEach((c) => walk(c, A, mine));
  };
  walk(tree, undefined, { x: 0, y: 0, w: width, h: Infinity, page: true });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Grids
export function grids(tree, units, boxOf, skip = (i) => !!units[i].turned, width = 1440, lookOf = () => undefined, screen = undefined) {
  const out = [], wide = roomOf(tree, boxOf, screen);
  for (const l of lines(tree, boxOf, width)) {
    const A = l.axis, B = A === 'y' ? 'x' : 'y';
    const every = l.items.map((it) => (structural(it) && axisOf(it) === B ? flat(it, B) : [it]).sort((a, b) => lo(B)(boxOf(a)) - lo(B)(boxOf(b))));
    // Each line holds one kind of thing, built one way (all but one of four or more: a card picked out). A row of
    // cards read the other way, each card a column of a picture and two lines, is not a grid; nor is a section's
    // heading set beside the table it heads. The grid is the longest stretch of such lines.
    const one = (r) => { const c = new Map(); for (const n of r) { const k = shapeOf(n, units); c.set(k, (c.get(k) ?? 0) + 1); } return Math.max(...c.values()) >= r.length - (r.length >= 4 ? 1 : 0); };
    // A line of one thing is in the grid only as its last, holding what the lines before hold (the card left over
    // when nine do not fill the rows): a heading over a grid is not a row of it.
    const ok = (r) => r.length >= 2 && one(r), tail = (r, before) => r.length === 1 && shapeOf(r[0], units) === shapeOf(before[0], units);
    let best = [0, -1];
    for (let i = 0, j = 0; i < every.length; i = j + 1) { j = i; if (!ok(every[i])) continue; while (j + 1 < every.length && ok(every[j + 1])) j++; if (j + 1 < every.length && tail(every[j + 1], every[j])) j++; if (j - i > best[1] - best[0]) best = [i, j]; }
    const rows = every.slice(best[0], best[1] + 1), first = best[0];
    if (rows.length < 2 || rows.filter((r) => r.length >= 2).length < 2) continue;
    const cells = rows.flatMap((r, row) => r.map((node, col) => ({ node, row, col, b: boxOf(node) }))).filter((c) => !unitsIn(c.node).some(skip));
    if (cells.length < 4) continue;
    // the lines the cells keep across the rows: one run of all of them, read the other way (chance.js `aligned`)
    const read = aligned([{ axis: A, boxes: cells.map((c) => c.b) }]);
    const across = read.lines.filter((x) => new Set(x.members.map((m) => cells[m].row)).size >= 2);
    const byType = new Map(); for (const x of across) byType.set(x.type, (byType.get(x.type) ?? 0) + 1);
    const columns = Math.max(0, ...byType.values());
    // two columns at least, each kept by two rows at least: then it is read both ways
    if (columns < 2) continue;
    const strays = [];
    // A cell off a column the other rows keep; a whole row off by one amount is the row that is off.
    // A grid is a known structure: its columns are witnessed by every row that keeps them, so a cell near one is
    // judged as a copy of a known component is (copies.js `known`), not by chance and "shorter to write": it is off
    // when the difference can be seen and the other rows agree. (Found by use: a card 6px off the column eight
    // others keep, across a 24px gap, was let pass as a place of its own, while 2px was named.) What still has to
    // hold, so that a choice is never taken for a slip:
    //   - only a column most of the rows keep: two rows of nine that happen to start a word at one place are not one
    //   - the cell is built as the column's cells are (its shape, and for one thing its look): a header row, a
    //     picture among cards, is another kind of thing
    //   - it is as wide (or tall) as they are, within the space beside the column: a cell spanning two is not off
    //   - it is off by less than halfway across that space: further, it was put somewhere else on purpose (a last
    //     row centred, an indented row)
    //   - a block of words is placed by one edge: on a line as strong as this one, its other edges are its words
    // *Ours:* the space beside the column as the bound, and halfway across it as "near".
    const solid = (n) => n.type === 'box' || (n.type === 'unit' && units[n.unit].kind !== 'text') || (structural(n) && unitsIn(n).every((i) => units[i].kind !== 'text'));
    const median = (xs) => { const v = xs.filter((g) => g > HALF).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 0; };
    // the space beside a column (between two cells of a row) and the space between two rows
    const gutter = median(rows.flatMap((r) => r.slice(1).map((n, c) => lo(B)(boxOf(n)) - hi(B)(boxOf(r[c])))));
    const between = median(rows.slice(1).map((r, k) => Math.min(...r.map((n) => lo(A)(boxOf(n)))) - Math.max(...rows[k].map((n) => hi(A)(boxOf(n))))));
    const buildOf = (c) => (c.node.type === 'unit' ? `${units[c.node.unit].kind}|${lookOf(c.node.unit) ?? ''}` : shapeOf(c.node, units));
    // list: the cells judged (indices into `cells`), read: their lines (chance.js `aligned`, members are positions in
    // list), P: the axis the places are read on, kept(line, k): whether the others keep it, room: the space beside
    const judge = (list, read, P, kept, room) => {
      const Q = P === 'x' ? 'y' : 'x', size = (b) => (P === 'x' ? b.w : b.h), out = [];
      const AT = { start: (b) => lo(P)(b), middle: (b) => lo(P)(b) + size(b) / 2, end: (b) => hi(P)(b) };
      if (!(room > 0)) return out;
      const at = (k) => cells[list[k]].b, range = Math.max(...list.map((i) => AT.end(cells[i].b))) - Math.min(...list.map((i) => AT.start(cells[i].b)));
      list.forEach((i, k) => {
        const c = cells[i], mine = read.lines.filter((x) => x.members.includes(k)); let best = null;
        for (const type of ['start', 'middle', 'end']) {
          const of = read.lines.filter((x) => x.type === type && kept(x, k)); if (!of.length) continue;
          const v = AT[type](c.b), line = of.reduce((a, x) => (Math.abs(v - x.at) < Math.abs(v - a.at) ? x : a)), by = v - line.at;
          if (line.members.includes(k) || Math.abs(by) * 2 >= room) continue;
          // placed by a line as strong as this one: its other edges are where its words or its content end
          if (mine.some((x) => x.members.length >= line.members.length)) continue;
          const peers = line.members.filter((m) => m !== k), builds = new Map(); for (const m of peers) builds.set(buildOf(cells[list[m]]), (builds.get(buildOf(cells[list[m]])) ?? 0) + 1);
          if ((builds.get(buildOf(c)) ?? 0) * 2 <= peers.length) continue;
          if (solid(c.node) && Math.abs(size(c.b) - median(peers.map((m) => size(at(m))))) >= room) continue;
          const apart = Math.min(...peers.map((m) => { const p = at(m); return Math.max(0, lo(Q)(p) - hi(Q)(c.b), lo(Q)(c.b) - hi(Q)(p)); }));
          if (Math.abs(by) <= jnd(apart)) continue;
          const t = { item: i, type, by: tenth(by), line, keep: peers.length, nfa: near(Math.abs(by), range, of.length, list.length), saved: tenth(Math.max(0, shorter(Math.abs(by), range, of.length))), adds: adds(Math.abs(by) / jnd(apart)) };
          // one edge said per cell: the one the most keep, then the nearest
          if (!best || t.keep > best.keep || (t.keep === best.keep && Math.abs(t.by) < Math.abs(best.by))) best = t;
        }
        if (best) out.push(best);
      });
      return out;
    };
    // across the rows: the columns, kept by most of the other rows
    const all = cells.map((_, i) => i), keptBy = (line, k) => { const rs = new Set(line.members.map((m) => cells[m].row)); rs.delete(cells[k].row); return rs.size * 2 > rows.length - 1 && rs.size >= 2; };
    // cells that touch have no space beside their columns to bound "near": they are judged by chance, as before
    const offs = gutter > 0 ? judge(all, read, B, keptBy, gutter) : read.strays.filter((s) => keptBy(s.line, s.item)).map((s) => ({ ...s, keep: s.line.members.length - 1 }));
    // along each row: the edge its cells share, kept by most of the others in it
    const along = [];
    rows.forEach((r, row) => {
      const list = all.filter((i) => cells[i].row === row); if (list.length < 3) return;
      const own = aligned([{ axis: B, boxes: list.map((i) => cells[i].b) }]), others = list.length - 1;
      along.push(...judge(list, own, A, (line, k) => { const n = line.members.filter((m) => m !== k).length; return n >= 2 && n * 2 > others; }, between));
    });
    const byRow = new Map(); for (const s of offs) (byRow.get(cells[s.item].row) ?? byRow.set(cells[s.item].row, []).get(cells[s.item].row)).push(s);
    for (const [row, ss] of byRow) {
      const all = cells.filter((c) => c.row === row);
      if (all.length >= 2 && ss.length === all.length && ss.every((s) => Math.abs(s.by - ss[0].by) <= SAME)) strays.push({ kind: 'line', row, of: rows.length, cells: all.length, by: ss[0].by, edge: ss[0].type, keep: Math.min(...ss.map((s) => s.line.members.length)), saved: Math.min(...ss.map((s) => s.saved)), nfa: Math.max(...ss.map((s) => s.nfa)), adds: ss[0].adds, at: all.map((c) => c.node) });
      else for (const s of ss) strays.push({ kind: 'cell', row, col: cells[s.item].col, of: rows.length, by: s.by, edge: s.type, keep: s.keep, saved: s.saved, nfa: s.nfa, adds: s.adds, at: [cells[s.item].node] });
    }
    for (const s of along) if (!strays.some((t) => t.at.includes(cells[s.item].node))) strays.push({ kind: 'cell', within: true, row: cells[s.item].row, col: cells[s.item].col, of: rows.length, by: s.by, edge: s.type, keep: s.keep, saved: s.saved, nfa: s.nfa, adds: s.adds, at: [cells[s.item].node] });
    // The spaces: between each two rows (from the end of the one to the start of the next) and between each two
    // cells of one row. A space that the others keep by more than chance is the grid's; one near it and off by a
    // length that can be seen is off the grid. Spaces between things whose edges are their letters are left out:
    // where text ends inside its box depends on its font (section 21.17, cause 2). (`solid`, above.)
    const spaces = [];
    for (let r = 1; r < rows.length; r++) if (rows[r].every(solid) && rows[r - 1].every(solid)) spaces.push({ between: 'rows', at: r, gap: Math.min(...rows[r].map((n) => lo(A)(boxOf(n)))) - Math.max(...rows[r - 1].map((n) => hi(A)(boxOf(n)))), nodes: [rows[r - 1], rows[r]] });
    rows.forEach((row, r) => { for (let c = 1; c < row.length; c++) if (solid(row[c]) && solid(row[c - 1])) spaces.push({ between: 'cells', row: r, at: c, gap: lo(B)(boxOf(row[c])) - hi(B)(boxOf(row[c - 1])), nodes: [[row[c - 1]], [row[c]]] }); });
    const live = spaces.filter((s) => s.gap > HALF);
    if (live.length >= 3 && live.some((s) => s.between === 'rows')) {
      const steps = shared(live.map((s) => s.gap), Math.max(...live.map((s) => s.gap)), HALF), on = new Set(steps.flatMap((s) => s.members));
      const most = steps.find((s) => s.members.length * 2 > live.length);
      if (most) live.forEach((s, k) => {
        if (on.has(k) || alike(s.gap, most.at)) return;
        const d = Math.abs(s.gap - most.at), nfa = near(d, wide, steps.length, live.length), saved = Math.log2(Math.max(1, wide / HALF)) - (Math.log2(steps.length) + 1 + bits(Math.max(1, Math.round(d / HALF))));
        if (nfa < 1 && saved >= WORTH) strays.push({ kind: 'gap', between: s.between, row: s.between === 'rows' ? s.at : s.row, at2: s.at, of: rows.length, is: tenth(s.gap), step: tenth(most.at), keep: most.members.length, spaces: live.length, by: tenth(s.gap - most.at), saved: tenth(saved), nfa, adds: adds(d / jnd(most.at)), at: [...s.nodes[0], ...s.nodes[1]] });
      });
    }
    // the cells built the same way, across all the rows, as one set of copies (copies.js compares them part for part)
    const byShape = new Map(); for (const c of cells) if (c.node.type !== 'unit' && kids(c.node).length >= 2) { const k = shapeOf(c.node, units); (byShape.get(k) ?? byShape.set(k, []).get(k)).push(c); }
    const sets = [...byShape.values()].filter((cs) => cs.length >= 4 && new Set(cs.map((c) => c.row)).size >= 2).map((cs) => cs.map((c) => c.node));
    const box = boxOf(l.node);
    // one kind of thing in every line is a grid of it; a kind for each line is a table, its lines its columns
    const table = new Set(rows.map((r) => shapeOf(r[0], units))).size > 1;
    out.push({ axis: A, node: l.node, box: rows.length === every.length ? box : round(rows.flat().map(boxOf)), table, first, rows: rows.length, cols: Math.max(...rows.map((r) => r.length)), cells: cells.length, columns, strays, sets, where: cells.map((c) => ({ node: c.node, row: c.row, col: c.col })) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Mirrors
export function mirrors(tree, units, boxOf, width = 1440, skip = (i) => !!units[i].turned) {
  const rows = lines(tree, boxOf, width).filter((l) => l.axis === 'x' && !l.items.some((it) => unitsIn(it).some(skip)));
  const read = [];
  for (const l of rows) {
    const C = l.holder, bs = l.items.map(boxOf), n = bs.length;
    // A row spaced evenly is said by its first and last things and its step: that its inner pairs mirror each other
    // follows, and is no more evidence. Only a row of uneven spaces is asked about its inner pairs.
    const even = l.node.type === 'run' || l.node.how?.type === 'run';
    if (!(C.w > 0) || bs.some((b) => b.x < C.x - SAME || b.x + b.w > C.x + C.w + SAME)) continue;
    const tests = [];
    // the outer two by their edges (the margins on either side); a pair inside them by their middles, which is where
    // a thing of words is put (its edges are where its words end)
    // The right edge of a block of words set from the left is where its words ran out, not where it was put: two
    // titles side by side do not make a row's sides uneven. So a pair whose right thing ends in text is not asked.
    const ends = (it) => { const us = unitsIn(it).filter((i) => units[i].kind !== 'line'); return us.length ? units[us.reduce((a, i) => (units[i].x + units[i].w > units[a].x + units[a].w ? i : a))].kind : null; };
    for (let k = 0; k < (even ? Math.min(1, Math.floor(n / 2)) : Math.floor(n / 2)); k++) { if (k === 0 && ends(l.items[n - 1]) === 'text') continue; const a = bs[k], b = bs[n - 1 - k], L = k ? a.x + a.w / 2 - C.x : a.x - C.x, R = k ? C.x + C.w - b.x - b.w / 2 : C.x + C.w - (b.x + b.w); tests.push({ k, L, R, kept: alike(L, R), p: Math.min(1, (2 * jnd(Math.max(L, R))) / C.w) }); }
    if (n % 2 && !even) { const m = bs[(n - 1) / 2], d = m.x + m.w / 2 - (C.x + C.w / 2); tests.push({ k: (n - 1) / 2, middle: true, d, kept: Math.abs(d) <= SAME, p: Math.min(1, (2 * SAME) / C.w) }); }
    read.push({ l, C, tests, key: l.page ? 'page' : `${Math.round(C.x)},${Math.round(C.y)},${Math.round(C.w)}` });
  }
  const T = Math.max(1, read.reduce((s, r) => s + r.tests.length, 0));
  // a row is symmetric when its pairs that keep the mirror are more than chance would give, over every pair asked
  for (const r of read) { const hit = r.tests.filter((t) => t.kept).length; r.nfa = T * tails(r.tests.map((t) => t.p), hit); r.mirrored = hit > 0 && r.nfa < 1; }
  const keeps = new Map(); for (const r of read) if (r.mirrored) keeps.set(r.key, (keeps.get(r.key) ?? 0) + 1);
  const tries = [];
  for (const r of read) for (const t of r.tests) {
    if (t.kept || t.middle) continue;
    // kept by another row of the same box, or by another pair of this row
    if (!((keeps.get(r.key) ?? 0) - (r.mirrored ? 1 : 0) >= 1 || r.tests.some((u) => u !== t && u.kept && !u.middle))) continue;
    if (Math.min(t.L, t.R) < 0) continue;
    tries.push({ r, t, d: Math.abs(t.L - t.R) });
  }
  const strays = [];
  for (const { r, t, d } of tries) {
    const nfa = near(d, r.C.w, 1, tries.length), saved = shorter(d, r.C.w, 1);
    if (nfa < 1 && saved >= WORTH) strays.push({ row: r.l.node, items: r.l.items, pair: t.k, left: tenth(t.L), right: tenth(t.R), by: tenth(t.R - t.L), page: !!r.l.page, holder: r.C, saved: tenth(saved), nfa, adds: adds(d / jnd(Math.max(t.L, t.R))), at: [r.l.items[t.k], r.l.items[r.l.items.length - 1 - t.k]] });
  }
  const worst = new Map(); for (const x of strays) if (!worst.has(x.row) || worst.get(x.row).saved < x.saved) worst.set(x.row, { ...x, pairs: strays.filter((y) => y.row === x.row).length });
  strays.length = 0; strays.push(...worst.values());
  return { rows: read.filter((r) => r.mirrored).map((r) => ({ row: r.l.node, items: r.l.items.length, page: !!r.l.page, nfa: r.nfa })), strays: strays.sort((a, b) => b.saved - a.saved) };
}

// ---------------------------------------------------------------------------------------------------------------
// Alternations
export function alternations(tree, units, boxOf, lookOf = () => undefined, width = 1440, skip = (i) => !!units[i].turned) {
  const cols = lines(tree, boxOf, width).filter((l) => l.axis === 'y' && l.items.length >= 4);
  // what a part is built as: its shape, and for a drawn box its look (striped rows differ only in their fill)
  // (the kinds of its things in reading order, not how they group: which two of three labels sit closer is the
  // words', and flips from row to row)
  const order = (n) => unitsIn(n).filter((i) => units[i].kind !== 'line').map((i) => ({ i, b: units[i] })).sort((a, b) => a.b.y + a.b.h / 2 < b.b.y || b.b.y + b.b.h / 2 < a.b.y ? a.b.y - b.b.y : a.b.x - b.b.x).map(({ i }) => units[i].kind).join(',');
  const sig = (n) => (n.type === 'unit' ? null : `${n.type}:${order(n)}${n.type === 'box' ? `|${lookOf(n.unit) ?? ''}` : ''}`);
  const tests = Math.max(1, cols.reduce((s, l) => s + l.items.length - 1, 0)), runs = [], breaks = [];
  for (const l of cols) {
    const s = l.items.map(sig), n = s.length, freq = new Map(); for (const x of s) freq.set(x, (freq.get(x) ?? 0) + 1);
    let i = 0;
    while (i + 3 < n) {
      const P = [s[i], s[i + 1]];
      if (!P[0] || !P[1] || P[0] === P[1] || l.items.slice(i, i + 2).some((it) => unitsIn(it).some(skip))) { i++; continue; }
      // the stretch that keeps A B in turn from here, with one break allowed where the turn goes on after it
      let j = i + 2; const odd = [];
      for (; j < n; j++) { if (s[j] === P[(j - i) % 2]) continue; if (!odd.length && j + 1 < n && s[j + 1] === P[(j + 1 - i) % 2]) { odd.push(j); continue; } break; }
      const end = j - 1, kept = [];
      for (let k = i + 2; k <= end; k++) if (!odd.includes(k)) kept.push(k);
      const a = [], b = []; for (let k = i; k <= end; k++) if (!odd.includes(k)) ((k - i) % 2 ? b : a).push(l.items[k]);
      // how likely the turn is by chance: each part after the first two lands on the build its place calls for as
      // often as that build is found in the column
      const nfa = tests * tails(kept.map((k) => freq.get(P[(k - i) % 2]) / n), kept.length);
      if (a.length >= 2 && b.length >= 2 && nfa < 1) {
        runs.push({ node: l.node, items: l.items.slice(i, end + 1), a, b, from: i, to: end, of: n, nfa });
        // a break is a part built as its neighbour where the turn calls for the other build (a picture on the same
        // side twice); a part built a third way is a part of another kind, and says nothing about the turn
        for (const k of odd) if (s[k] && (s[k] === s[k - 1] || s[k] === s[k + 1])) breaks.push({ node: l.node, item: l.items[k], index: k - i, length: end - i + 1, like: s[k] === s[k - 1] ? 'before' : s[k] === s[k + 1] ? 'after' : 'other', nfa, at: [l.items[k]], among: l.items.slice(i, end + 1) });
        i = end + 1;
      } else i++;
    }
  }
  return { runs, breaks };
}

// ---------------------------------------------------------------------------------------------------------------
// Words
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
export const ordinal = (k) => ORD[k] ?? `${k + 1}th`;
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const count = (n) => NUM[n] ?? String(n);
const sizeOf = (look) => parseFloat((look ?? '').split('|')[1]) || 0;
const PRESS = new Set(['page', 'jump', 'leaves', 'control', 'here']);

// How a drawn box differs from the copies built the same way beside it (or on the other pages): its fill, its
// outline, its corners, its shadow. read.js writes a box's look as box|fill|outline|corner|shadow|picture. Among
// three copies or more, a part of the look that all but one share is the component's, and the one without it (or
// with it alone) has drifted: a card with no shadow among cards that have one. Two against two says nothing.
// Fills are told apart as colours are (copies.js `sameLook`, one just-noticeable difference); the rest exactly.
const FIELDS = { 1: 'fill', 2: 'outline', 3: 'corner', 4: 'shadow' };
export function boxDrift(looks) {
  const known = looks.map((l, i) => [l, i]).filter(([l]) => l && l.startsWith('box|')), out = [];
  if (known.length < 3) return out;
  for (const k of Object.keys(FIELDS).map(Number)) {
    const v = known.map(([l]) => l.split('|')[k] ?? ''), same = (a, b) => a === b || (k === 1 && sameLook(`|||${a}`, `|||${b}`));
    const most = v.find((x) => v.filter((y) => same(x, y)).length === v.length - 1); if (most === undefined) continue;
    const j = v.findIndex((x) => !same(x, most)); if (j < 0) continue;
    // A fill of another hue is a state (red for "at risk"), said on purpose; a fill that is there or not, or one a
    // few noticeable steps from the others' (under five, 0.1 ΔEOK: ours), is the slip
    if (k === 1 && v[j] && most && (apart(v[j].split('/')[0], most.split('/')[0]) ?? 1) >= 0.1) continue;
    out.push({ copy: known[j][1], field: FIELDS[k], has: v[j], others: most, of: v.length - 1 });
  }
  return out;
}
export function boxWords(d, who, n) {
  const others = `the other ${count(n)}`;
  if (d.field === 'shadow') return d.has ? `${who} has a shadow ${others} do not: take it off, or give it to them` : `${who} has no shadow where ${others} have one: add the shadow ${others} have`;
  if (d.field === 'outline') return !d.has ? `${who} has no outline where ${others} have one (${d.others}): add it` : !d.others ? `${who} has an outline (${d.has}) ${others} do not: take it off` : `${who}'s outline is ${d.has} where ${others} have ${d.others}: draw it as theirs`;
  if (d.field === 'corner') return `${who}'s corners are ${parseFloat(d.has) || 0}px where ${others} have ${parseFloat(d.others) || 0}px: set its radius to ${parseFloat(d.others) || 0}px`;
  return !d.has ? `${who} has no fill where ${others} are filled ${d.others}: fill it as they are` : !d.others ? `${who} is filled ${d.has} where ${others} have no fill: take the fill off` : `${who} is filled ${d.has} where ${others} are filled ${d.others}: fill it as they are`;
}

// The surfaces of a page: the drawn boxes, filled, that hold three things or more set one above another and sit in no
// other such box (its cards and panels). They are one role whatever each holds, and a page keeps their corners, shadow
// and outline. A value two surfaces in three have or more ("most", as regular.js counts it), built at least two ways
// (so that one component repeated is not the page's habit), is the page's; a surface without it has drifted.
// What a surface is comes from the page's own boxes, with no size of ours: a box that holds its things in one row only
// (a button with its icon, a chip with its count, a bar) is a control or a bar, and a card holds a title over what it
// says, so its things stack; a box that touches an edge of the window (a sidebar, a top bar, a band across the page) is
// a region of the page, not a card. *Ours:* the role read from fill and what is held.
//   surfaces(units, lookOf, shapeOf, skip, width) → [{ unit, field, has, others, keep, of }]
export function surfaces(units, lookOf, shapeAt, skip = () => false, width = 1440) {
  const ins = (a, b) => a.x + a.w / 2 >= b.x && a.x + a.w / 2 <= b.x + b.w && a.y + a.h / 2 >= b.y && a.y + a.h / 2 <= b.y + b.h;
  const fill = (i) => (lookOf[i] ?? '').split('|')[1] ?? '';
  let cands = units.map((u, i) => i).filter((i) => units[i].kind === 'box' && fill(i) && !skip(i) && units[i].x > 1 && units[i].y > 1 && units[i].x + units[i].w < width - 1);
  // three things or more, and two of them one above the other (no overlap down the page)
  const stacked = (held) => held.some((a) => held.some((b) => b.y >= a.y + a.h));
  cands = cands.filter((i) => { const held = units.filter((u, j) => j !== i && u.kind !== 'line' && ins(u, units[i])); return held.length >= 3 && stacked(held); });
  cands = cands.filter((i) => !cands.some((j) => j !== i && units[j].w * units[j].h > units[i].w * units[i].h && ins(units[i], units[j])));
  // one role per fill the eye takes for one
  const groups = []; for (const i of cands) { const g = groups.find((x) => (apart(fill(x[0]).split('/')[0], fill(i).split('/')[0]) ?? 1) < 0.02); if (g) g.push(i); else groups.push([i]); }
  const out = [];
  for (const g of groups) {
    if (g.length < 4) continue;
    for (const k of [2, 3, 4]) {
      const v = g.map((i) => (lookOf[i] ?? '').split('|')[k] ?? ''), c = new Map(); v.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1));
      const [most, n] = [...c].sort((a, b) => b[1] - a[1])[0];
      if (n * 3 < g.length * 2 || n === g.length) continue;
      if (new Set(g.filter((_, j) => v[j] === most).map(shapeAt)).size < 2) continue;
      g.forEach((i, j) => { if (v[j] !== most) out.push({ unit: i, field: FIELDS[k], has: v[j], others: most, keep: n, of: g.length }); });
    }
  }
  return out;
}

// How two looks of text differ, in words (read.js builds a look as typeface|size|weight|colour|underline|case|slant|
// box|strength|mark)
export function lookWords(from, to) {
  const p = (from ?? '').split('|'), q = (to ?? '').split('|'), said = [];
  if (p[0] !== q[0]) said.push(`in ${q[0]} where the others are in ${p[0]}`);
  if (p[1] !== q[1]) said.push(`at ${q[1]} where the others are ${p[1]}`);
  if (p[2] !== q[2]) said.push(`at weight ${q[2]} where the others are ${p[2]}`);
  if (p[3] !== q[3]) said.push(`in ${q[3]} where the others are ${p[3]}`);
  if (p[4] !== q[4]) said.push(q[4] ? 'underlined' : 'not underlined');
  if (p[5] !== q[5]) said.push(q[5] === 'uppercase' ? 'in capitals' : `in ${q[5]} case`);
  if (p[6] !== q[6]) said.push(q[6]);
  if (p[7] !== q[7]) said.push(q[7] ? 'on a box' : 'off its box');
  if (p[8] !== q[8]) said.push('fainter or stronger');
  if (p[9] !== q[9]) said.push(q[9] ? 'with a mark' : 'without a mark');
  return said.join(', ') || 'another way';
}

// What a part of a copy is, as a designer calls it. `names`: { kind(unit), words(unit), does(unit) }.
export function partName(rec, path, names) {
  const p = rec.parts.find((q) => q.path === path); if (!p) return 'part';
  // (a part in a state, the item picked, has no look to set against the others: its size says nothing)
  const texts = rec.parts.filter((q) => q.kind === 'text' && (q.look || q === p));
  if (p.kind === 'text') {
    // what its words are, as a designer reads them (names.js): a figure, a change, a price, a date
    const said = names.words(p.node?.unit) ?? '';
    const top = texts.reduce((a, q) => (sizeOf(q.look) > sizeOf(a.look) ? q : a), texts[0]);
    if (texts.length > 1 && p === top && sizeOf(p.look) > Math.min(...texts.map((q) => sizeOf(q.look)))) return isNumber(said) ? 'figure' : 'title';
    if (isDelta(said) && said.split(/\s+/).length <= 6) return 'delta';
    if (isPrice(said)) return 'price';
    if (isDate(said)) return 'date';
    if (texts.length === 1) return 'text';
    const n = (names.words(p.node?.unit) ?? '').split(/\s+/).filter(Boolean).length;
    return n <= 3 ? 'label' : 'text';
  }
  if (p.kind === 'picture') return Math.min(p.b.w, p.b.h) <= 32 ? 'icon' : 'picture';
  if (p.kind === 'line') return 'rule';
  if (p.leaf) return Math.max(p.b.w, p.b.h) <= 16 ? 'dot' : 'box';
  const inner = rec.parts.filter((q) => q.path.startsWith(`${p.path}.`) && q.leaf);
  if (p.kind === 'box' && inner.length <= 2 && inner.some((q) => q.kind === 'text')) return PRESS.has(names.does(p.node?.unit)) ? 'button' : 'tag';
  // a group of parts is named by what leads it: the block with the title, the picture, an icon and its label
  const named = inner.map((q) => partName(rec, q.path, names));
  if (named.length === 2 && named[0] === 'icon') return `icon and ${named[1]}`;
  const lead = ['title', 'picture', 'button'].find((x) => named.includes(x)) ?? named[0] ?? 'part';
  return `${lead} block`;
}

// What a copy is: a card, a row, an item, a button
export function copyName(recs, names) {
  const r = recs[0], node = r.node, big = r.parts.some((q) => q.kind === 'picture' && Math.min(q.b.w, q.b.h) > 32);
  const across = recs.every((x) => x.box.y < recs[0].box.y + recs[0].box.h && x.box.y + x.box.h > recs[0].box.y);
  const leaves = r.parts.filter((q) => q.leaf).length;
  if (node?.type === 'box' && leaves <= 2 && PRESS.has(names.does(node.unit))) return 'button';
  if (node?.type === 'box' && (big || leaves >= 3)) return 'card';
  if (!across && axisOf(node ?? {}) === 'x') return 'row';
  if (node?.type === 'box') return 'card';
  return 'item';
}

// one copy's drift, in a designer's words
export function say(t, recs, names, noun = copyName(recs, names)) {
  const order = recs.map((r, k) => k).sort((a, b) => recs[a].box.y - recs[b].box.y || recs[a].box.x - recs[b].box.x), rank = order.indexOf(t.copy);
  const n = recs.length, who = `the ${ordinal(rank)} ${noun}`, others = t.of >= n - 1 ? `the other ${count(n - 1)}` : `${count(t.of)} of the other ${count(n - 1)}`, px = `${Math.abs(t.by)}px`;
  const rec = recs[t.copy];
  if (t.what === 'gap') {
    const [head, pair] = [t.part.includes('.') ? t.part.slice(0, t.part.lastIndexOf('.') + 1) : '', t.part.split('.').pop()], [a, b] = pair.split('|');
    return `${who} has ${px} ${t.by > 0 ? 'more' : 'less'} space between ${between(partName(rec, head + a, names), partName(rec, head + b, names))} than ${others} (${t.shared}px)`;
  }
  const part = partName(rec, t.part, names);
  if (t.what === 'look') return `${who}'s ${part} is drawn ${lookWords(t.shared, t.by)}`;
  const DIR = { down: ['sits', 'lower', 'higher'], in: ['starts', 'further right', 'further left'], wide: ['is', 'wider', 'narrower'], tall: ['is', 'taller', 'shorter'] }[t.what];
  return `${who}'s ${part} ${DIR[0]} ${px} ${t.by > 0 ? DIR[1] : DIR[2]} than in ${others}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Components across the pages of a site
// The component candidates on one page: every split or box of three to sixty things, as a record that no longer
// needs the page: its shape, its box, and each part's box (from the component's own corner), look and words.
// A component in a state (a menu with the current page's tab boxed, a sidebar with its open item lit) is built a
// little differently on each page, since the item picked moves. So the part that marks the state is found and taken
// out of the build: a box round one item of a row of three or more, where the item unboxed is built as one of its
// neighbours is (or the page says it is picked: `chosen(unit)`, a current-page link or a selected choice), is read
// as that item, and the component's shape is the shape it has with no item picked. That part is drawn apart on
// purpose, so it is marked `state` and left out of what the pages are held to; so is a boxed item whose box alone
// is drawn unlike its neighbours' (a segmented control's picked segment), and anything `chosen` marks. The box's
// padding moves the spaces round it, and the seen picture groups the row by its spaces, so the row is first laid
// flat (`flatten`): its things in order. (Found by use: a site's contents tabs, the current one boxed, were one
// component on three or four of eight pages; laid flat with the pick taken off, on all eight.)
// *Ours:* one picked item per component; a row of three or more as the place an item is picked from.
export function components(tree, units, boxOf, lookOf, says, skip = () => false, chosen = (i) => units[i]?.does === 'here') {
  const lookAt = (i) => (chosen(i) ? null : lookOf[i] ?? undefined);
  // a picked item is part of what it is picked from, never a component of its own (it moves from page to page)
  const out = [], items = new Set(), mark = (n) => { const p = picks(n, units, lookOf, chosen); [...p.found, ...p.looks].forEach((c) => items.add(c.unit)); kids(n).forEach(mark); };
  mark(tree);
  const walk = (n) => {
    if (n.type === 'box' && items.has(n.unit)) return;
    if (n.type !== 'unit' && kids(n).length >= 2) {
      const leaves = unitsIn(n);
      if (leaves.length >= 3 && leaves.length <= 60 && !leaves.some(skip)) {
        const pick = picked(n, units, lookOf, chosen), state = pick.state;
        const inState = (p) => { const us = unitsIn(p.node); return state.some((x) => p.node === x || (us.length && us.every((i) => unitsIn(x).includes(i)))) || (p.leaf && chosen(p.node.unit)); };
        const built = (node) => {
          const r = record(node, units, boxOf, lookAt), at = r.box, tints = tinted(node, units, lookOf, chosen).map((t) => ({ path: r.parts.find((p) => p.node === t.node)?.path, look: t.look })).filter((t) => t.path !== undefined);
          return { sig: shapeOf(node, units), box: at, variants: variants(node, units), ...(tints.length ? { tints } : {}),
            // `was`: how a picked piece of text is drawn, so that another page's item drawn that way is known as its pick
            parts: r.parts.map((p) => { const on = inState(p); return { box: on ? null : p.node.type === 'box' || (p.leaf && units[p.node.unit].kind === 'box') ? lookOf[p.node.unit] ?? null : undefined, path: p.path, free: p.free, kind: p.kind, leaf: p.leaf, unit: p.leaf ? p.node.unit : undefined, does: p.leaf ? units[p.node.unit].does : undefined, look: on ? null : p.look, state: on || undefined, ...(on && p.leaf && p.kind === 'text' ? { was: lookOf[p.node.unit] ?? null } : {}), words: p.leaf ? says[p.node.unit] ?? null : null, at: p.b, b: { x: p.b.x - at.x, y: p.b.y - at.y, w: p.b.w, h: p.b.h } }; }),
            gaps: r.gaps.map((g) => ({ path: g.path, gap: g.gap, axis: g.axis, ends: g.ends, next: { x: g.next.x - at.x, y: g.next.y - at.y, w: g.next.w, h: g.next.h }, at: g.nodes.map(boxOf) })) };
        };
        const c = built(pick.node);
        if (c.parts.filter((p) => p.kind === 'text').length >= 2) out.push({ ...c, look: n.type === 'box' ? lookOf[n.unit] ?? '' : '', picked: !!pick.picked, ...(pick.flat ? { flat: built(pick.flat) } : {}) });
      }
    }
    kids(n).forEach(walk);
  };
  walk(tree);
  return out;
}

// A row (or column) as the eye reads it across pages: the things in it in order. How its spaces group them (a run
// inside a run along the same line) is about its spaces, which are compared, so it is laid flat (as `lines` does);
// otherwise a space that drifts, or a box round one item that moves, regroups the row and hides the component.
const flatKids = (m) => kids(m).flatMap((c) => (structural(c) && axisOf(c) && axisOf(c) === axisOf(m) ? flatKids(c) : [c]));
function flatten(m) {
  if (!kids(m).length) return m;
  const cs = (axisOf(m) ? flatKids(m) : kids(m)).map(flatten);
  return cs.length === kids(m).length && cs.every((c, k) => c === kids(m)[k]) ? m : { ...m, children: cs, bounds: undefined };
}

// The item a component has picked, if it has one: → { node, state } where `node` is the component laid flat, with
// the box that marks the pick taken off, and `state` the nodes drawn apart for it
function picked(n, units, lookOf, chosen) {
  const f = flatten(n), found = [], looks = [];
  const walk = (m) => { const p = picks(m, units, lookOf, chosen); found.push(...p.found); looks.push(...p.looks); kids(m).forEach(walk); };
  walk(f);
  // with no item picked the component keeps its build; laid flat, it is what a page with an item picked is held to
  if (found.length + looks.length !== 1) return { node: n, state: [], flat: f === n ? null : f };
  if (looks.length) return { node: f, state: looks, picked: true };
  const box = found[0], open = kids(box).length === 1 ? kids(box)[0] : { type: 'groups', axis: axisOf(box), children: kids(box) };
  const swap = (m) => { if (m === box) return open; if (!kids(m).length) return m; const cs = kids(m).map(swap); return cs.every((c, k) => c === kids(m)[k]) ? m : { ...m, children: cs, bounds: undefined }; };
  return { node: flatten(swap(f)), state: [open], picked: true };
}
// the items of one row or column that are picked out: `found` boxed among items that are not, `looks` boxed among
// boxed items and drawn unlike them (the row as `flatten` lays it)
function picks(m, units, lookOf, chosen) {
  const cs = axisOf(m) ? flatKids(m) : [], found = [], looks = [];
  if (cs.length >= 2) cs.forEach((c, k) => {
    if (c.type !== 'box') return;
    const leaves = unitsIn(c), others = cs.filter((_, j) => j !== k); if (!leaves.length || leaves.length > 4) return;
    const marked = chosen(c.unit) || leaves.some(chosen);
    if (others.every((o) => o.type !== 'box')) {
      // one item boxed among items that are not, built as they are once the box is off
      const shapes = new Set(others.map((o) => shapeOf(o, units)));
      if (marked || (cs.length >= 3 && (shapes.has(bare(c, units)) || kids(c).every((x) => shapes.has(shapeOf(x, units)))))) found.push(c);
    } else if (cs.length >= 3 && others.every((o) => o.type === 'box')) {
      // every item boxed, and this box alone drawn unlike the rest, which agree
      const l = (o) => lookOf[o.unit] ?? '';
      if (marked || (others.every((o) => l(o) === l(others[0])) && l(c) !== l(others[0]))) looks.push(c);
    }
  });
  return { found, looks };
}
// The item a row picks by colour alone: among three items or more built alike, whose text is drawn alike, one drawn
// apart in its colour (by a noticeable step or more: ΔEOK 0.02, CSS Color 4 as roles.js reads it) or its weight, and
// in nothing else. Whether that is the pick or a slip one page cannot say: across a site's pages it is the pick when
// the pick moves (`across`). A row that holds the link to the page you are on has its pick already, and is not asked.
// The row is read as the items in it drawn alike but for such a colour (a wordmark at the head of a menu is not one
// of its items). → [{ node, look }] (the look of its first piece of text drawn apart), one for each row that has one:
// a page can mark where you are twice, in its menu and in its sidebar.
// *Ours:* colour and weight (and the strength they make) as the only ways a pick by colour may differ.
const TINT = new Set([2, 3, 8]);
const tintOnly = (a, b) => { const p = (a ?? '').split('|'), q = (b ?? '').split('|'); if (!a || !b || p.length !== q.length || p.some((v, k) => !TINT.has(k) && v !== q[k])) return false; return p[2] !== q[2] || (apart(p[3], q[3]) ?? 0) >= 0.02; };
function tinted(n, units, lookOf, chosen) {
  const found = [];
  const walk = (m, above) => {
    const A = axisOf(m);
    if (A && !(structural(m) && A === above)) {
      const row = flatKids(m), all = row.map((c) => unitsIn(c).filter((i) => units[i].kind === 'text'));
      const near = (j, k) => shapeOf(row[j], units) === shapeOf(row[k], units) && all[j].length > 0 && all[j].every((i, t) => sameLook(lookOf[i], lookOf[all[k][t]]) || tintOnly(lookOf[i], lookOf[all[k][t]]));
      // the items of the row: the most things in it drawn alike but for a colour
      const items = row.map((_, k) => row.map((__, j) => j).filter((j) => near(j, k))).sort((a, b) => b.length - a.length)[0] ?? [];
      const cs = items.map((j) => row[j]), texts = items.map((j) => all[j]);
      if (cs.length >= 3 && !row.some((c) => unitsIn(c).some(chosen))) {
        const alike = (j, k) => texts[j].every((i, t) => sameLook(lookOf[i], lookOf[texts[k][t]]));
        cs.forEach((c, k) => {
          const others = cs.map((_, j) => j).filter((j) => j !== k);
          if (alike(k, others[0]) || !others.every((j) => alike(j, others[0]))) return;
          if (!texts[k].every((i, t) => sameLook(lookOf[i], lookOf[texts[others[0]][t]]) || tintOnly(lookOf[i], lookOf[texts[others[0]][t]]))) return;
          found.push({ node: c, look: lookOf[texts[k].find((i, t) => !sameLook(lookOf[i], lookOf[texts[others[0]][t]]))] });
        });
      }
    }
    kids(m).forEach((c) => walk(c, A));
  };
  walk(n, undefined);
  return found;
}

// the shape an item has with its box taken off
const bare = (box, units) => (kids(box).length === 1 ? shapeOf(kids(box)[0], units) : `set${axisOf(box)}(${kids(box).map((c) => shapeOf(c, units)).join(',')})`);

// the shapes the node would have with one of its things left out, each with the thing left out: a copy with a part
// more or a part less than its kind
function variants(n, units) {
  const leaves = unitsIn(n); if (leaves.length > 30) return [];
  const without = (m, drop) => {
    if (m.type === 'unit') return m.unit === drop ? null : units[m.unit].kind;
    const cs = kids(m).map((c) => without(c, drop)).filter((x) => x !== null);
    if (!cs.length) return null;
    if (structural(m) && cs.length === 1) return cs[0];
    return `${m.type === 'box' ? 'box' : 'set'}${axisOf(m)}(${cs.join(',')})`;
  };
  const own = shapeOf(n, units);
  // a split left with one thing is that thing (a smaller component), not this one with a part less
  const one = (drop) => structural(n) && kids(n).filter((c) => without(c, drop) !== null).length === 1;
  return leaves.map((drop) => ({ sig: one(drop) ? null : without(n, drop), drop: units[drop].kind, unit: drop })).filter((v) => v.sig && v.sig !== own);
}

const textLooks = (c) => c.parts.filter((p) => p.kind === 'text').map((p) => p.look);
// the share of one component's text looks that another's has too, as a multiset
const agree = (a, b) => { const m = new Map(); for (const l of b) m.set(l, (m.get(l) ?? 0) + 1); let hit = 0; for (const l of a) if (m.get(l)) { hit++; m.set(l, m.get(l) - 1); } return hit / Math.max(a.length, b.length, 1); };
const mid = (xs) => { const v = [...xs].sort((a, b) => a - b); return v[v.length >> 1]; };
const most = (xs) => { const c = new Map(); for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0]; };

// pages: [{ address, comps, reach }]
//   → { kinds: [{ sig, name, words, pages: [address], instances }], drift: [{ kind, page, said, what, by, shared, of, saved, at }] }
export function across(pages) {
  // looks the eye takes for one are one look, on every page
  const seen = seenAs(); for (const p of pages) for (const c of p.comps) for (const q of [...c.parts, ...(c.flat?.parts ?? [])]) q.look = seen(q.look);
  const kinds = [], drift = [];
  // where a component sits on its page: at its head, at its foot, or between
  const placeOf = (c, reach) => (c.box.y < 200 ? 'head' : reach && c.box.y + c.box.h > reach - 300 ? 'foot' : 'between');
  // the share of its text parts drawn as the other's same part is
  const posAgree = (a, b) => { const x = textLooks(a), y = textLooks(b); let hit = 0; x.forEach((l, k) => { if (l && l === y[k]) hit++; }); return hit / Math.max(1, x.filter(Boolean).length); };
  // A component with an item picked is laid flat (`picked`). The same component on a page where nothing is picked is
  // laid flat too, to be held to it: one built so once flat, in the same place, its text drawn as the picked one's.
  const lit = pages.flatMap((p) => p.comps.filter((c) => c.picked).map((c) => ({ c, at: placeOf(c, p.reach) })));
  for (const p of pages) p.comps = p.comps.map((c) => (c.flat && lit.some((x) => x.c.sig === c.flat.sig && x.at === placeOf(c, p.reach) && posAgree(c.flat, x.c) >= 0.5) ? { ...c, ...c.flat, flat: undefined } : c));
  const bySig = new Map();
  pages.forEach((p, k) => { for (const c of p.comps) { const m = bySig.get(c.sig) ?? bySig.set(c.sig, new Map()).get(c.sig); (m.get(k) ?? m.set(k, []).get(k)).push(c); } });
  for (const [sig, on] of bySig) {
    if (on.size < 3) continue;
    // each page's own version: where its copies agree, part by part (a page's copies among themselves are a matter
    // for that page)
    const version = (cs) => ({ ...cs[0], box: { x: 0, y: 0, w: mid(cs.map((c) => c.box.w)), h: mid(cs.map((c) => c.box.h)) },
      parts: cs[0].parts.map((p, k) => ({ ...p, b: { x: mid(cs.map((c) => c.parts[k].b.x)), y: mid(cs.map((c) => c.parts[k].b.y)), w: mid(cs.map((c) => c.parts[k].b.w)), h: mid(cs.map((c) => c.parts[k].b.h)) }, look: most(cs.map((c) => c.parts[k].look)) })),
      gaps: cs[0].gaps.map((g, k) => ({ ...g, gap: mid(cs.map((c) => c.gaps[k].gap)), next: { ...g.next, x: mid(cs.map((c) => c.gaps[k].next.x)) } })), count: cs.length });
    // The things of one shape are sorted into components, and not taken for one because they are built alike: one
    // component sits in the same place on its pages (the head, the foot, between) and has its text drawn the same
    // way in half of its parts or more. A page's menu at its head and the row of links at its foot are two.
    const all = [...on].flatMap(([page, cs]) => cs.map((c) => ({ page, c, at: placeOf(c, pages[page].reach) })));
    // A build of words alone (lines of text one under another, no box, no picture) is the most common build a page
    // has: three paragraphs, a list, a label over two lines. Two of them on two pages are the same component only when
    // they also say the same things (a footer's column of links, a menu): half of their words in the same places. Found
    // by use: with the page read as what is drawn, a bulleted list on one page, a stat column on another and a
    // caption stack on a third were taken for one component, and the list's indent was called drift.
    const plain = !/box|picture/.test(sig);
    const said = (a, b) => { const x = a.parts.filter((q) => q.kind === 'text').map((q) => q.words), y = b.parts.filter((q) => q.kind === 'text').map((q) => q.words); let hit = 0; x.forEach((w, k) => { if (w && w === y[k]) hit++; }); return hit / Math.max(1, x.length); };
    const one = (a, b) => posAgree(a, b) >= 0.5 && (!plain || said(a, b) >= 0.5);
    const score = all.map((x) => all.filter((y) => y.page !== x.page && y.at === x.at && one(x.c, y.c)).length);
    const taken = new Set(), clusters = [];
    for (const i of all.map((_, i) => i).sort((a, b) => score[b] - score[a])) {
      if (taken.has(i)) continue;
      const seed = all[i], mine = all.map((y, j) => j).filter((j) => !taken.has(j) && all[j].at === seed.at && (j === i || one(seed.c, all[j].c)));
      mine.forEach((j) => taken.add(j)); clusters.push({ seed, mine: mine.map((j) => all[j]) });
    }
    for (const cl of clusters) {
      const byPage = new Map(); for (const y of cl.mine) (byPage.get(y.page) ?? byPage.set(y.page, []).get(y.page)).push(y.c);
      if (byPage.size < 3) continue;
      // An item drawn apart by colour alone (`tinted`) is the pick when the pick moves: another page draws another of
      // its items apart the same way, by colour alone too. A menu whose current link is only drawn in the accent is
      // the same menu on every page, and that link is not drift. An item drawn apart that no other page draws so,
      // elsewhere in the row, is a slip, and is compared.
      // A tinted item carries no mark of its own (a row with a marked item is not asked: `tinted`), so what excuses it is
      // the pick moving: another page drawing another of its items apart the same way by colour alone. A page whose
      // current link is marked (a link to itself, aria-current, the section it is in) says how that site marks where
      // you are, and an unmarked item on another page that only happens to share its accent is not thereby current
      // (found by a plant: a lone accent link on a page outside the menu was excused as "current" by the other pages'
      // marked links, and its drift was never said).
      const marks = [...byPage].flatMap(([page, cs]) => cs.flatMap((c) => (c.tints ?? []).map((t) => ({ page, path: t.path, look: t.look }))));
      const elsewhere = (a, b) => !(a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`));
      for (const [page, cs] of byPage) for (const c of cs) for (const t of c.tints ?? []) {
        if (!marks.some((m) => m.page !== page && elsewhere(m.path, t.path) && sameLook(m.look, t.look))) continue;
        const under = (path) => path === t.path || path.startsWith(`${t.path}.`);
        c.parts = c.parts.map((q) => (under(q.path) ? { ...q, look: null, box: q.box === undefined ? undefined : null, state: true } : q));
      }
      const members = [...byPage].map(([page, cs]) => ({ page, v: version(cs), cs })), typical = textLooks(cl.seed.c).filter(Boolean);
      // a part that does something else on one page than on most (a link where the others have plain words: the crumb
      // of the page you are on) is another thing that sits there, not the same part drawn apart: its look is not held
      members[0].v.parts.forEach((p, k) => { const d = most(members.map((x) => x.v.parts[k].does)); for (const x of members) if (x.v.parts[k].does !== d) x.v.parts[k] = { ...x.v.parts[k], look: null }; });
      const words = members[0].v.parts.find((p) => p.kind === 'text')?.words ?? '';
      const kind = { sig, words, place: cl.seed.at, pages: members.map((x) => pages[x.page].address), instances: members.reduce((s, x) => s + x.cs.length, 0), parts: members[0].v.parts.filter((p) => p.leaf).length, at: new Map(members.map((x) => [pages[x.page].address, x.cs[0].box])) };
      kind.base = kindName(members.map((x) => ({ c: x.cs[0], reach: pages[x.page].reach })));
      kind.name = cl.seed.at === 'head' ? 'header' : cl.seed.at === 'foot' ? 'footer' : kind.base;
      kinds.push(kind);
      // its boxes, page against page: the box itself, and each box inside it
      const boxAt = (x, path) => most(x.cs.map((c) => (path === null ? c.look : c.parts.find((q) => q.path === path)?.box) || null));
      for (const path of [null, ...members[0].v.parts.filter((q) => q.box !== undefined).map((q) => q.path)]) {
        for (const d of boxDrift(members.map((x) => boxAt(x, path)))) {
          const m = members[d.copy], part = path === null ? null : partName({ parts: m.v.parts.map((q) => ({ ...q, node: { unit: q.path } })) }, path, { words: (pp) => m.v.parts.find((q) => q.path === pp)?.words, does: () => 'plain' });
          drift.push({ kind: kinds.length - 1, page: pages[m.page].address, what: 'box', box: d, partName: part, of: d.of, pages: members.length, saved: null, at: path === null ? m.cs[0].box : m.cs[0].parts.find((q) => q.path === path)?.at ?? m.cs[0].box });
        }
      }
      const strays = compare([members.map((x) => ({ node: null, box: x.v.box, parts: x.v.parts.map((p) => ({ ...p, node: { unit: -1 } })), gaps: x.v.gaps.map((g) => ({ ...g, nodes: [] })) }))], { room: Math.max(...members.map((x) => pages[x.page].room ?? 0)), known: true });
      for (const t of strays) {
        const m = members[t.copy], rec = { parts: m.v.parts.map((p) => ({ ...p, node: { unit: p.path } })) }, said = new Map(m.v.parts.map((p) => [p.path, p.words]));
        const names = { words: (path) => said.get(path), does: () => 'plain' };
        const part = t.what === 'gap' ? null : partName(rec, t.part, names), inst = m.cs[0], p = inst.parts.find((q) => q.path === t.part), g = inst.gaps.find((q) => q.path === t.part);
        drift.push({ kind: kinds.length - 1, page: pages[m.page].address, what: t.what, part: t.part, partName: part, gapNames: t.what === 'gap' ? gapNames(rec, t.part, names) : null, by: t.by, shared: t.shared, of: t.of, pages: members.length, saved: t.saved ?? null, nfa: t.nfa ?? null, at: p?.at ?? (g ? g.at[0] : inst.box), around: g ? g.at : null, words: p?.words ?? null });
      }
      // a page that builds it with a part more or a part less: with one of its things left out it is the component,
      // in the component's place, with its text drawn the way the component's is
      pages.forEach((p, k) => {
        if (byPage.has(k)) return;
        for (const c of p.comps) {
          const more = c.variants.find((v) => v.sig === sig), less = cl.seed.c.variants.find((v) => v.sig === c.sig);
          if ((!more && !less) || placeOf(c, p.reach) !== cl.seed.at || agree(textLooks(c).filter(Boolean), typical) < 0.6) continue;
          // the part it has that the others do not, or the part the others have that it does not
          const odd = more ? c.parts.find((q) => q.unit === more.unit) : cl.seed.c.parts.find((q) => q.unit === less.unit);
          drift.push({ kind: kinds.length - 1, page: p.address, what: more ? 'extra' : 'missing', thing: more ? more.drop : less.drop, words: odd?.words ?? null, of: members.length, pages: members.length + 1, at: more ? odd?.at ?? c.box : c.box });
          break;
        }
      });
    }
  }
  // A component inside another on every page that has it is a part of that one: it is named by it ("the footer's
  // row"), and listed under it, not beside it
  const inside = (a, b) => a.x >= b.x - SAME && a.y >= b.y - SAME && a.x + a.w <= b.x + b.w + SAME && a.y + a.h <= b.y + b.h + SAME;
  for (const k of kinds) {
    const outer = kinds.filter((o) => o !== k && k.pages.every((pg) => o.at.has(pg) && inside(k.at.get(pg), o.at.get(pg))) && o.parts > k.parts).sort((a, b) => a.parts - b.parts);
    if (!outer.length) continue;
    k.within = kinds.indexOf(outer[0]);
    const top = outer[outer.length - 1]; if (/^(header|footer)$/.test(top.name)) k.name = `${top.name}'s ${/^(header|footer)$/.test(k.base) ? 'row' : k.base}`;
  }
  // One difference said once, by the smallest component that holds it. A header that spans the page holds its menu,
  // and a menu whose spaces grew on one page moves inside the header too: the header's own reading then says its
  // menu sits further left, its spaces round the menu are smaller, its menu is wider. Each is the menu's one drift
  // seen from outside. So a drift of a larger component that lies on or beside a smaller one inside it (on that
  // page), where the smaller one has drifted too, is the smaller one's: in where things are and how large, any of
  // them; in a look, a box, or a part more or less, the same kind of difference on a thing inside the smaller one.
  const GEO = new Set(['in', 'down', 'wide', 'tall', 'gap']);
  const meets = (a, b) => a && b && a.x < b.x + b.w + SAME && b.x < a.x + a.w + SAME && a.y < b.y + b.h + SAME && b.y < a.y + a.h + SAME;
  const holds = (outerK, innerK, page) => { const o = outerK.at.get(page), i = innerK.at.get(page); return !!o && !!i && outerK !== innerK && innerK.parts < outerK.parts && inside(i, o); };
  const theirs = (d) => drift.some((e) => {
    if (e === d || e.page !== d.page || !holds(kinds[d.kind], kinds[e.kind], d.page)) return false;
    const box = kinds[e.kind].at.get(d.page), region = d.around ?? [d.at];
    if (GEO.has(d.what)) return GEO.has(e.what) && region.some((b) => meets(b, box));
    return e.what === d.what && region.every((b) => b && inside(b, box));
  });
  const kept = [];
  // and the spaces of one component on one page that all grew or shrank by one amount from one value are one change
  // (a menu set with a wider gap): said once, with how many spaces it reaches
  // (and so are its parts that all moved, or grew, by one amount: a block of three lines set further in on one page)
  for (const d of drift.filter((x) => !theirs(x))) {
    const same = GEO.has(d.what) && kept.find((e) => e.what === d.what && e.kind === d.kind && e.page === d.page && Math.abs(e.by - d.by) <= SAME && (d.what !== 'gap' || Math.abs(e.shared - d.shared) <= SAME));
    if (!same) { kept.push(d); continue; }
    if (d.what === 'gap') { same.spaces = (same.spaces ?? 1) + 1; if (same.gapNames && d.gapNames && same.gapNames.join() !== d.gapNames.join()) same.mixed = true; } else { same.more = (same.more ?? 0) + 1; if (d.partName !== same.partName) same.mixed = true; }
  }
  for (const k of kinds) { k.at = Object.fromEntries(k.at); }
  for (const d of kept) delete d.around;
  return { kinds, drift: kept };
}
const near2 = (a, b) => a && b && Math.abs(a.x - b.x) <= SAME && Math.abs(a.y - b.y) <= SAME && Math.abs(a.w - b.w) <= SAME && Math.abs(a.h - b.h) <= SAME;
// two parts named alike are said once: "its two labels", never "its label and its label"
const between = (a, b) => (a === b ? `its two ${/s$/.test(a) ? a : `${a}s`}` : `its ${a} and its ${b}`);
function gapNames(rec, path, names) { const head = path.includes('.') ? path.slice(0, path.lastIndexOf('.') + 1) : '', [a, b] = path.split('.').pop().split('|'); return [partName(rec, head + a, names), partName(rec, head + b, names)]; }

// a component named by where it sits on every page that has it: at the top, at the foot, or by how it is built
function kindName(list) {
  if (list.every(({ c }) => c.box.y < 120)) return 'header';
  if (list.every(({ c, reach }) => reach && c.box.y + c.box.h >= reach - 120)) return 'footer';
  const r = list[0].c, big = r.parts.some((q) => q.kind === 'picture' && Math.min(q.b.w, q.b.h) > 32);
  if (r.sig.startsWith('box') && big) return 'card';
  if (r.sig.startsWith('box') && r.parts.filter((p) => p.leaf).length <= 3) return 'button';
  if (r.sig.startsWith('box')) return 'card';
  if (/^setx/.test(r.sig)) return 'row';
  return 'block';
}

// ---------------------------------------------------------------------------------------------------------------
// The readings above on one page's reading (run.js `shapeRun`, after the page is read): `data.shape` holds the seen
// picture, its units, how each is drawn and its words. What sits inside a picture of an interface the page builds
// out of HTML (`data.shown`) is left out, as the other judges leave it out (section 21.26).
const spot = (b) => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
const round = (bs) => { const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)); return spot({ x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y }); };

function page(data, boxOf) {
  const s = data.shape, units = s.units, inShown = (u) => (data.shown ?? []).some(({ at }) => u.x + u.w / 2 >= at.x && u.x + u.w / 2 <= at.x + at.w && u.y + u.h / 2 >= at.y && u.y + u.h / 2 <= at.y + at.h);
  // `turned`: the units read.js marks as turned, slanted or inside a picture of an interface (run.js reads them)
  const turned = new Set(s.turned ?? []), out = new Set(units.map((u, i) => (u.turned || turned.has(i) || inShown(u) ? i : -1)).filter((i) => i >= 0));
  const names = { words: (i) => s.says?.[i] ?? s.texts?.[i] ?? null, does: (i) => units[i]?.does ?? 'plain' };
  const wordsOf = (n) => { const u = unitsIn(n).find((i) => units[i].kind === 'text'); return u === undefined ? null : names.words(u); };
  // `chosen`: the page's own pick, drawn apart on purpose: a link to the page you are on, or a choice the page says is selected
  const chosen = (i) => units[i]?.does === 'here' || s.roleOf?.[i] === 'Choice, selected';
  return { s, units, skip: (i) => out.has(i), names, wordsOf, chosen, look: (i) => s.lookOf?.[i] ?? undefined, textLook: (i) => (units[i].kind === 'text' ? s.lookOf?.[i] ?? undefined : undefined), W: data.width ?? 1440, H: data.screen, boxOf };
}

// The page's units, looks and words with the things past a strip's edge after them (survey.js `shape.hidden`), and
// the seen picture of each strip, or null when no strip hides anything
function hiddenOf(s) {
  const h = s.hidden; if (!h?.trees?.length) return null;
  const units = [...s.units.map((u, i) => (h.whole?.[i] ? { ...u, ...h.whole[i] } : u)), ...h.units];
  return { units, lookOf: [...(s.lookOf ?? s.units.map(() => null)), ...h.lookOf], says: [...(s.says ?? s.units.map(() => null)), ...h.says], trees: h.trees };
}

export function regularOf(data, boxOf) {
  if (!data.shape?.tree) return null;
  const P = page(data, boxOf), { s, units, skip, names, wordsOf, W } = P, tree = s.tree;
  const misses = [];
  // the copies of one page, again, to say their drift in a designer's words (survey.js finds them in the page)
  const used = new Map(); units.forEach((u, i) => { const l = P.textLook(i); if (l) used.set(l, (used.get(l) ?? 0) + 1); });
  // with the copies past the edge of a marquee, a carousel or a row that scrolls (survey.js `hidden`): `U` and `LK`
  // are the page's units and looks with those after them, used only for the copies
  const H = hiddenOf(s), U = H?.units ?? units, LK = H?.lookOf ?? s.lookOf ?? [], TL = (i) => (U[i]?.kind === 'text' ? LK[i] ?? undefined : undefined);
  const named = H ? { ...names, words: (i) => H.says[i] ?? null, does: (i) => U[i]?.does ?? 'plain' } : names;
  const seenSame = findCopies(tree, units, boxOf, P.textLook, (l) => used.get(l) ?? 0, P.chosen, P.H);
  const same = H ? withHidden(seenSame, H.trees.map((t) => findCopies(t, U, boxOf, TL, (l) => used.get(l) ?? 0, P.chosen, P.H)), units.length) : seenSame;
  const recsOf = same.sets.map((set) => set.nodes.map((n) => record(n, U, boxOf, TL, P.chosen)));
  const said = same.strays.map((t) => ({ said: say(t, recsOf[t.set], named), at: round(t.at.map(boxOf)), what: t.what }));
  for (const c of data.misses?.copies ?? []) { const m = said.find((x) => near2(x.at, c.at)); if (m) c.said = m.said; }
  const seenAt = new Set(same.strays.flatMap((t) => t.at.flatMap((n) => unitsIn(n))));
  // the boxes of copies against each other: the copy itself, and each box inside it, part for part. A copy that holds
  // the link to the page you are on is drawn apart on purpose (the item that is picked) and is left out.
  const boxUse = new Map(); units.forEach((u, i) => { if (u.kind === 'box') { const l = s.lookOf?.[i]; if (l) boxUse.set(l, (boxUse.get(l) ?? 0) + 1); } });
  const boxesOf = (nodes, recs, noun, name = (k) => `the ${ordinal(k)} ${noun}`) => {
    // A copy whose text is drawn apart too is in another state, not adrift: a load bar drawn red beside an "At risk"
    // drawn red says the data. Only a box that differs alone has drifted.
    const texts = recs[0].parts.map((p, k) => (p.kind === 'text' ? k : -1)).filter((k) => k >= 0), usual = texts.map((k) => { const c = new Map(); for (const r of recs) { const l = r.parts[k]?.look; if (l) c.set(l, (c.get(l) ?? 0) + 1); } return [...c].sort((x, y) => y[1] - x[1])[0]?.[0]; });
    const state = recs.map((r) => texts.some((k, j) => r.parts[k]?.look && usual[j] && !sameLook(r.parts[k].look, usual[j])));
    const order = nodes.map((_, k) => k).sort((a, b) => recs[a].box.y - recs[b].box.y || recs[a].box.x - recs[b].box.x), here = nodes.map((n, k) => state[k] || unitsIn(n).some((i) => U[i]?.does === 'here'));
    // a look the page gives three boxes or more elsewhere is one of its own: the grey of the ticks a meter has not
    // reached is said by the data, as the amber of a "medium" is for text (copies.js)
    const ask = (looks, who, at) => { for (const d of boxDrift(looks.map((l, k) => (here[k] ? null : l)))) if ((boxUse.get(looks[d.copy]) ?? 0) - 1 < 3 && !misses.some((m) => m.at && near2(m.at, round([boxOf(at(d.copy))])) && m.kind === 'copy')) misses.push({ kind: 'copy', adds: Math.round(Math.log2(nodes.length) * 10) / 10, saved: null, nfa: null, at: round([boxOf(at(d.copy))]), among: round(nodes.map(boxOf)), said: boxWords(d, who(d.copy), d.of) }); };
    if (nodes[0].type === 'box') ask(nodes.map((n) => LK[n.unit]), (c) => name(order.indexOf(c)), (c) => nodes[c]);
    recs[0].parts.forEach((p, k) => { if (p.node.type !== 'unit' && p.node.type !== 'box') return; if (U[p.node.unit].kind !== 'box') return; const part = partName(recs[0], p.path, named); ask(recs.map((r) => LK[r.parts[k].node.unit]), (c) => `${name(order.indexOf(c))}'s ${part}`, (c) => recs[c].parts[k].node); });
  };
  // a row of a grid is said with the whole grid, below: nine cards are better evidence than three
  const G = grids(tree, units, boxOf, skip, W, P.look, P.H), inGrid = new Set(G.flatMap((g) => g.sets.flat()));
  same.sets.forEach((set, k) => { if (!set.nodes.every((n) => inGrid.has(n))) boxesOf(set.nodes, recsOf[k], copyName(recsOf[k], names)); });

  const EDGE = { y: { start: 'left edges', middle: 'middles', end: 'right edges' }, x: { start: 'tops', middle: 'middles', end: 'bottoms' } };
  const DIR = { y: ['right', 'left'], x: ['lower', 'higher'] };
  const grid = G.map((g) => {
    const cellsOf = g.where, shapes = new Map(); for (const c of cellsOf) { const k = shapeOf(c.node, units); (shapes.get(k) ?? shapes.set(k, []).get(k)).push(c.node); }
    const common = [...shapes.values()].sort((a, b) => b.length - a.length)[0];
    const noun = g.table ? 'entry' : common[0].type === 'unit' ? { picture: 'picture', text: 'label', box: 'box' }[units[common[0].unit].kind] ?? 'thing' : copyName(common.map((n) => record(n, units, boxOf, P.textLook)), names);
    const line = g.axis === 'y' ? 'row' : 'column', where = (row, col) => `the ${ordinal(col)} ${noun} in the ${ordinal(row)} ${line}`;
    const head = g.table ? `the table of ${count(g.rows)} ${line}s ("${wordsOf(g.node) ?? ''}")` : `the grid of ${g.cells} ${noun}s (${count(g.rows)} ${line}s of up to ${count(g.cols)})`;
    for (const t of g.strays) {
      const at = round(t.at.map(boxOf)), base = { kind: 'grid', adds: t.adds, saved: t.saved, nfa: t.nfa, at, among: spot(g.box) };
      if (t.kind === 'line') misses.push({ ...base, said: `in ${head}, the ${ordinal(t.row)} ${line} sits ${Math.abs(t.by)}px ${DIR[g.axis][t.by > 0 ? 0 : 1]} of the ${EDGE[g.axis][t.edge]} the other ${line}s keep` });
      else if (t.kind === 'cell' && t.within) { const k = g.axis === 'y' ? 'x' : 'y'; misses.push({ ...base, said: `in ${head}, ${where(t.row, t.col)} sits ${Math.abs(t.by)}px ${DIR[k][t.by > 0 ? 0 : 1]} of the ${EDGE[k][t.edge].replace(/s$/, '')} the other ${t.keep} ${noun}s in its ${line} share` }); }
      else if (t.kind === 'cell') misses.push({ ...base, said: `in ${head}, ${where(t.row, t.col)} sits ${Math.abs(t.by)}px ${DIR[g.axis][t.by > 0 ? 0 : 1]} of the ${EDGE[g.axis][t.edge].replace(/s$/, '')} ${t.keep} ${noun}s in other ${line}s share` });
      else misses.push({ ...base, said: t.between === 'rows' ? `in ${head}, the space between the ${ordinal(t.row - 1)} and ${ordinal(t.row)} ${line}s is ${t.is}px where ${t.keep} of its ${t.spaces} spaces are ${t.step}px` : `in ${head}, the space between the ${ordinal(t.at2 - 1)} and ${ordinal(t.at2)} ${noun}s of the ${ordinal(t.row)} ${line} is ${t.is}px where ${t.keep} of its ${t.spaces} spaces are ${t.step}px` });
    }
    // the cells built alike, compared part for part across every row; what the copies of one row already said is
    // not said again
    for (const set of g.sets) {
      const rs = set.map((n) => record(n, units, boxOf, P.textLook, P.chosen)), pos = set.map((n) => cellsOf.find((c) => c.node === n));
      for (const t of compare([rs], { used: (l) => used.get(l) ?? 0, room: roomOf(tree, boxOf, P.H) })) {
        if (t.at.some((n) => unitsIn(n).some((i) => seenAt.has(i)))) continue;
        const text = say(t, rs, names, noun).replace(/^the \w+ \w+/, where(pos[t.copy].row, pos[t.copy].col));
        misses.push({ kind: 'copy', adds: t.adds ?? Math.round(Math.log2(rs.length) * 10) / 10, saved: t.saved ?? null, nfa: t.nfa ?? null, at: round(t.at.map(boxOf)), among: spot(g.box), said: `in ${head}, ${text}` });
      }
    }
    // and their boxes, when no row of them is a set of copies on its own (then the copies above have said it)
    for (const set of g.sets) { const pos = set.map((n) => cellsOf.find((c) => c.node === n)); boxesOf(set, set.map((n) => record(n, units, boxOf, P.textLook)), noun, (k) => { const c = pos[set.map((_, j) => j).sort((a, b) => boxOf(set[a]).y - boxOf(set[b]).y || boxOf(set[a]).x - boxOf(set[b]).x)[k]]; return `in ${head}, ${where(c.row, c.col)}`; }); }
    return { rows: g.rows, cols: g.cols, cells: g.cells, noun, line, table: g.table, at: spot(g.box), words: wordsOf(g.node) };
  });

  const M = mirrors(tree, units, boxOf, W, skip);
  for (const t of M.strays) {
    const pair = t.pair === 0 ? '' : ` its ${ordinal(t.pair)} things in from either side are`, holder = t.page ? 'the page' : 'its box';
    misses.push({ kind: 'mirror', adds: t.adds, saved: t.saved, nfa: t.nfa, at: round(t.at.map(boxOf)), among: round([boxOf(t.row)]),
      said: `the row "${wordsOf(t.row) ?? 'without words'}" is not even:${pair || ''} ${t.left}px in from the left of ${holder} and ${t.right}px from the right, where ${holder === 'the page' ? 'the page keeps' : 'it keeps'} its rows symmetric` });
  }
  const A = alternations(tree, units, boxOf, P.look, W, skip);
  for (const b of A.breaks) misses.push({ kind: 'turn', adds: Math.round(Math.log2(b.length) * 10) / 10, saved: null, nfa: b.nfa, at: round([boxOf(b.item)]), among: round(b.among.map(boxOf)),
    said: `of ${count(b.length)} parts that alternate between two builds, the ${ordinal(b.index)} ("${wordsOf(b.item) ?? 'without words'}") ${b.like === 'before' ? 'is built like the one before it' : b.like === 'after' ? 'is built like the one after it' : 'is built a third way'}, where the turn goes on round it` });

  // the page's cards and panels against each other, as one role
  const nodeOf = new Map(); const index = (n) => { if (n.type === 'box') nodeOf.set(n.unit, n); kids(n).forEach(index); }; index(tree);
  const odd = surfaces(units, s.lookOf ?? [], (i) => (nodeOf.has(i) ? shapeOf(nodeOf.get(i), units) : `unit${i}`), skip, W);
  const WHAT = { shadow: (d) => (d.has ? 'a shadow' : 'no shadow'), outline: (d) => (d.has ? `an outline (${d.has})` : 'no outline'), corner: (d) => `${parseFloat(d.has) || 0}px corners` };
  const HAVE = { shadow: (d) => (d.others ? 'a shadow' : 'none'), outline: (d) => (d.others ? `an outline (${d.others})` : 'none'), corner: (d) => `${parseFloat(d.others) || 0}px corners` };
  for (const i of new Set(odd.map((d) => d.unit))) {
    const ds = odd.filter((d) => d.unit === i), u = units[i], noun = u.w >= 500 ? 'panel' : 'card', node = nodeOf.get(i);
    misses.push({ kind: 'role', adds: Math.round(Math.log2(ds[0].of) * 10) / 10, saved: null, nfa: null, at: spot(u), among: null,
      said: `the ${noun} "${(node && wordsOf(node)) ?? 'without words'}" has ${ds.map((d) => WHAT[d.field](d)).join(' and ')}, where of the page's ${ds[0].of} cards and panels ${ds.map((d) => `${d.keep} have ${HAVE[d.field](d)}`).join(' and ')}: ${ds.map((d) => (d.field === 'corner' ? `set its radius to ${parseFloat(d.others) || 0}px` : d.others ? `give it the ${d.field} the others have` : `take its ${d.field} off`)).join(', ')}` });
  }

  return {
    grids: grid, mirrored: { rows: M.rows.length, page: M.rows.filter((r) => r.page).length },
    alternations: A.runs.map((r) => ({ parts: r.items.length, a: r.a.length, b: r.b.length, words: wordsOf(r.items[0]), at: round(r.items.map(boxOf)) })),
    misses: misses.sort((a, b) => (b.saved ?? 0) - (a.saved ?? 0)),
  };
}

// what shapeSite needs of a page to set its components against the other pages'
export function kindsOf(data, boxOf) {
  if (!data.shape?.tree) return null;
  const P = page(data, boxOf);
  // the components a strip shows only part of are read as its whole row too (survey.js `hidden`): those that reach
  // past its edge are added, the ones wholly in view are already among the page's own
  const H = hiddenOf(P.s), n = P.units.length;
  const more = H ? H.trees.flatMap((t) => components(t, H.units, boxOf, H.lookOf, H.says, (i) => P.skip(i) || !!H.units[i]?.turned, P.chosen).filter((c) => c.parts.some((q) => q.unit >= n))) : [];
  return { address: data.address, reach: data.reach, room: roomOf(P.s.tree, boxOf, P.H), comps: [...components(P.s.tree, P.units, boxOf, P.s.lookOf ?? [], P.s.says ?? [], P.skip, P.chosen), ...more] };
}

// The lines formatShape prints for a page
export function regularLines(reg, cut = (t) => t) {
  if (!reg) return [];
  const out = ['IN TWO DIRECTIONS  (grids read as rows and columns together, rows symmetric about what holds them, parts that alternate)'];
  const g = reg.grids;
  const grid = g.filter((x) => !x.table), table = g.filter((x) => x.table), some = (xs, f) => (xs.length > 4 ? `${xs.slice(0, 4).map(f).join('; ')}; and ${xs.length - 4} more` : xs.map(f).join('; '));
  out.push(`  Grids: ${grid.length ? `${grid.length} (${some(grid, (x) => `${x.cells} ${x.noun}s in ${count(x.rows)} ${x.line}s`)})` : 'none that chance could not have made'}. Tables (a kind of thing in each line, lined up across): ${table.length ? `${table.length} (${some(table, (x) => `${count(x.rows)} ${x.line}s, ${x.cells} entries`)})` : 'none'}.`);
  out.push(`  Symmetric rows: ${reg.mirrored.rows ? `${reg.mirrored.rows}, ${reg.mirrored.page} of them about the page's middle and the rest about the middle of their box` : 'none that chance could not have made'}.`);
  out.push(`  Alternations: ${reg.alternations.length ? reg.alternations.map((a) => `${count(a.parts)} parts in two builds, in turn, from "${cut(a.words ?? '', 30)}"`).join('; ') : 'none that chance could not have made'}.`);
  // a grid's cell is held to its columns as a known structure is: seen and agreed on, whatever chance says (`grids`)
  for (const m of reg.misses) out.push(`  ${String(m.kind === 'grid' && m.saved != null && m.saved < WORTH ? 'seen' : m.saved != null ? `${m.saved.toFixed(1)} bits` : m.kind === 'turn' ? 'a break' : 'a look').padStart(9)}  ${m.kind.padEnd(6)}  ${cut(m.said, 220)}.`);
  if (!reg.misses.length) out.push('  Nothing misses them.');
  out.push('');
  return out;
}

// The lines formatSite prints: the components several pages build, and where one page's copy has drifted
export function siteLines(found, path = (a) => a, cut = (t) => t) {
  if (!found) return [];
  const { kinds, drift } = found, out = [];
  const named = (k) => `the ${k.name} ("${cut(k.words ?? '', 28)}")`;
  const tops = kinds.filter((k) => k.within === undefined).sort((a, b) => b.pages.length - a.pages.length || b.parts - a.parts);
  out.push(`  Components built the same way on three pages or more: ${kinds.length ? `${tops.length}${kinds.length > tops.length ? ` (and ${kinds.length - tops.length} inside them)` : ''}: ${tops.slice(0, 6).map((k) => `${named(k)} on ${count(k.pages.length)}`).join(', ')}${tops.length > 6 ? ', …' : ''}` : 'none'}.`);
  for (const d of drift.slice().sort((a, b) => (b.saved ?? 9) - (a.saved ?? 9))) {
    const k = kinds[d.kind], on = `on ${path(d.page)}`, others = `the other ${count(d.of)} pages`;
    let text;
    if (d.what === 'extra') text = `${named(k)} has a ${d.thing} more ${on}${d.words ? ` ("${cut(d.words, 30)}")` : ''} than on ${others}`;
    else if (d.what === 'missing') text = `${named(k)} lacks a ${d.thing} ${on}${d.words ? ` (the others have "${cut(d.words, 30)}")` : ''} that ${others} have`;
    else if (d.what === 'gap' && d.spaces > 1) text = `${named(k)} has ${Math.abs(d.by)}px ${d.by > 0 ? 'more' : 'less'} space at each of ${count(d.spaces)} of its spaces${d.mixed ? '' : ` (between ${between(d.gapNames[0], d.gapNames[1])})`} ${on} than on ${others} (${d.shared}px)`;
    else if (d.what === 'gap') text = `${named(k)} has ${Math.abs(d.by)}px ${d.by > 0 ? 'more' : 'less'} space between ${between(d.gapNames[0], d.gapNames[1])} ${on} than on ${others} (${d.shared}px)`;
    else if (d.what === 'box') text = `${boxWords(d.box, `${named(k)}${d.partName ? `'s ${d.partName}` : ''} ${on}`, d.of).replace(/the other (\w+)( |:|$)/, `the other $1 pages$2`)}`;
    else if (d.what === 'look') text = `${named(k)}: its ${d.partName}${d.words ? ` "${cut(d.words, 24)}"` : ''} is drawn ${lookWords(d.shared, d.by)} ${on}`;
    else if (d.more) { const W = { down: ['sit', 'lower', 'higher'], in: ['start', 'further right', 'further left'], wide: ['are', 'wider', 'narrower'], tall: ['are', 'taller', 'shorter'] }[d.what]; text = `${named(k)}: ${d.mixed ? `${count(d.more + 1)} of its parts` : `its ${count(d.more + 1)} ${/s$/.test(d.partName) ? d.partName : `${d.partName}s`}`} ${W[0]} ${Math.abs(d.by)}px ${d.by > 0 ? W[1] : W[2]} ${on} than on ${d.of >= d.pages - 1 ? others : `${count(d.of)} of the other ${count(d.pages - 1)} pages`}`; }
    else { const W = { down: ['sits', 'lower', 'higher'], in: ['starts', 'further right', 'further left'], wide: ['is', 'wider', 'narrower'], tall: ['is', 'taller', 'shorter'] }[d.what]; text = `${named(k)}: its ${d.partName} ${W[0]} ${Math.abs(d.by)}px ${d.by > 0 ? W[1] : W[2]} ${on} than on ${d.of >= d.pages - 1 ? others : `${count(d.of)} of the other ${count(d.pages - 1)} pages`}`; }
    out.push(`  Drift: ${text}.`);
  }
  if (kinds.length && !drift.length) out.push('  Each is drawn the same way on every page that has it.');
  return out;
}
