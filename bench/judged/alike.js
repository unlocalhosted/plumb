// Alike against same role (docs/briefs/shape-engine.md, section 14, first cut): pieces of text that look exactly the
// same and are not the same kind of thing. Pure: plain rows in, findings out.
//
//   judge(pieces)  pieces: [{ look, role, text, carrier, size, weight, contrast, unit, scope, row, group, heads }]
//                    heads  the rows and columns of the seen picture in which this piece is the first thing of a
//                           group of several (what a heading is to its section), as numbers
//                    look  everything drawn about the piece's letters, as one string (see.js builds it)
//                    role  what the page is built to do with it: 'plain' | 'page' (a link to another page of the site)
//                          | 'jump' (a link down this page) | 'leaves' (a link to another site) | 'control'
//                    carrier  the link or control the piece is inside, as a number, or -1
//                    size, weight, contrast  how loud its letters are, used only to order the pieces of one carrier
//                    unit, scope, row, group  where it sits in the seen picture (seen.js, places): the block of text
//                            it is part of, the kind of ground that block is on, the row it stands in, and the
//                            row or column it stands in, each a number or -1
//                    cousin  the set of things at one place in sister groups built the same way (seen.js), or -1
//                    whole   false when the piece is a link inside a longer block of text (a link in a sentence)
//                    named   on a link that leaves the site: true when its own words say where it goes (mail, or
//                            one word that is the name of the site it opens)
//                  → findings: [{ kind, odd: [row numbers], many: [row numbers], look, beside, scope, firm }]
//                    beside  true when the pieces sit side by side with others drawn the same, false when each is
//                            on a line of its own
//                    'looks-pressable'  text drawn exactly like the things that can be pressed, and it cannot
//                    'pressable-plain'  things that can be pressed, drawn exactly like the plain text of their kind
//                    'one-set-two-ways' one row of look-alike links that do different things
//                    'some-leave'       links drawn the same that stand together, where some leave the site and
//                                       some stay, and nothing drawn says which. `odd` are the ones that leave.
//                                       With `apart`, the ones that leave are a whole list of their own and the
//                                       ones that stay are drawn the same elsewhere on the page.
//                                       Never firm: two judged cases, and the first cut of it made three findings
//                                       on one page that no judge had marked.
//
// Two things decide which pieces are compared at all, both from the owner's judging of the first findings
// (2026-11-27, journey entry 160):
//   A link that holds several pieces drawn differently (a row with a year, a name and a description) is one thing
//   to press. Only its loudest piece stands for it. The rest are parts of it and are compared with nothing: grey
//   text inside a row is not how the page says "press here".
//   A look is compared only among pieces that sit the same way, and the seen picture says how each one sits: on
//   the page itself or inside boxes (and inside which set of boxes), and in a row beside others drawn the same or
//   not. A title is not mistaken for a tab because both are 14px medium, nor for the month inside a calendar.
// Both are ours and neither has a source. "Loudest" is an order (larger, then heavier, then further from what is
// behind it), a stand-in until the loud layer of the spec exists.
//
//   twins(pieces, units)  two drawn boxes that are lined up and drawn the same, each a list under a heading, where
//                    the two lists hold different kinds of thing: [{ kind: 'two-lists-one-look', odd, many, ... }]
//                    with `odd` the two boxes and `heads`, `kinds` their headings and what their rows do.
//                    units: [{ x, y, w, parent }] of the seen picture. Each piece also needs `at`: on a link
//                    that stays, the first part of the path it opens.
//
// Only exact likeness is judged here. "Nearly alike" (a step apart on one attribute) is the third outcome in the
// spec and is not built. No number in this file comes from a source: the least a look must be shared (3 pieces) and
// the least a set must hold (3 links) are conventions, taken from plumber's own check on siblings.

const LEAST = 3;
const pressable = (role) => role !== 'plain';
// not compared with anything: a part of a larger link, and a link to the page you are already on (it is drawn as
// "you are here", which is its own meaning)
const out = (role) => role === 'part' || role === 'here';

const push = (map, key, v) => (map.get(key) ?? map.set(key, []).get(key)).push(v);

// the pieces of a link that are not what stands for it
function parts(pieces) {
  const inside = new Map(), out = new Set();
  pieces.forEach((p, i) => { if (p.carrier >= 0) push(inside, p.carrier, i); });
  const louder = (a, b) => a.size - b.size || a.weight - b.weight || a.contrast - b.contrast;
  for (const members of inside.values()) {
    if (new Set(members.map((i) => pieces[i].look)).size < 2) continue;
    const lead = members.reduce((m, i) => (louder(pieces[i], pieces[m]) > 0 ? i : m));
    for (const i of members) if (louder(pieces[i], pieces[lead]) < 0) out.add(i);
  }
  return out;
}

// of pieces drawn the same, the ones that stand in one row of the seen picture with another of them
function beside(pieces, rows) {
  const out = new Set();
  for (const i of rows) for (const j of rows) {
    if (i >= j) continue;
    const a = pieces[i], b = pieces[j];
    if (a.row >= 0 && a.row === b.row && a.unit !== b.unit) { out.add(i); out.add(j); }
  }
  return out;
}

export function judge(pieces) {
  const findings = [], looks = new Map(), part = parts(pieces);
  pieces.forEach((p, i) => { if (!part.has(i) && !out(p.role)) push(looks, p.look, i); });
  // a link whose letters are set one by one is one thing to press, not nine
  const things = (rows) => { const seen = new Set(); return rows.filter((i) => { const c = pieces[i].carrier; if (c < 0) return true; if (seen.has(c)) return false; seen.add(c); return true; }); };
  // Firm only when the odd ones stand with the others. A name drawn like the project titles further down is the
  // same look in another place, and is only worth a look. Boxes are never firm: a frame alone says too little
  // about what is inside it. Two of the first three findings called firm on a looser rule were wrong when looked at.
  const firm = (odd, many) => {
    if (pieces[odd[0]].kind === 'box') return false;
    // side by side in one row or column of the seen picture: a button among plain facts in one footer line
    const together = odd.every((i) => pieces[i].group >= 0 && many.some((j) => pieces[j].group === pieces[i].group));
    // or each leading one of a set of sister groups: a heading that is not a link among headings that are
    const sisters = odd.every((i) => pieces[i].heads?.length && many.some((j) => pieces[j].heads?.some((r) => pieces[i].heads.includes(r))));
    return together || sisters;
  };
  const settings = [];
  for (const [look, every] of looks) {
    const scopes = new Map();
    for (const i of every) push(scopes, pieces[i].scope, i);
    for (const [scope, all] of scopes) {
      const row = beside(pieces, all);
      settings.push([look, all.filter((i) => row.has(i)), true, scope], [look, all.filter((i) => !row.has(i)), false, scope]);
    }
  }
  for (const [look, rows, side, scope] of settings) {
    if (rows.length < LEAST) continue;
    const press = things(rows.filter((i) => pressable(pieces[i].role))), plain = rows.filter((i) => !pressable(pieces[i].role));
    if (press.length + plain.length < LEAST) continue;
    // one look, two kinds of thing: the fewer are the odd ones. A tie is left alone: nothing says which is meant.
    if (press.length >= 2 && plain.length && plain.length < press.length) findings.push({ kind: 'looks-pressable', odd: plain, many: press, look, beside: side, scope, firm: firm(plain, press) });
    else if (plain.length >= 2 && press.length && press.length < plain.length) findings.push({ kind: 'pressable-plain', odd: press, many: plain, look, beside: side, scope, firm: firm(press, plain) });
    // one row of links that look the same and act differently
    const sets = new Map();
    // a set is what the seen picture shows as one row or one column: links in separate blocks, standing together
    for (const i of press) if (pieces[i].group >= 0 && pieces[i].role !== 'control') push(sets, pieces[i].group, i);
    for (const members of sets.values()) {
      if (new Set(members.map((i) => pieces[i].unit)).size < LEAST) continue;
      // judged here: a link that jumps down this page beside one that opens a page. A link that leaves the site
      // beside one that stays is not: on the first page tried it made three findings and no judge had marked one,
      // and the reviewer's own limit is that a link named after another service needs no mark.
      const way = (role) => (role === 'jump' ? 'jump' : 'page');
      const ways = new Map();
      for (const i of members) (ways.get(way(pieces[i].role)) ?? ways.set(way(pieces[i].role), []).get(way(pieces[i].role))).push(i);
      if (ways.size < 2) continue;
      const sorted = [...ways.values()].sort((a, b) => b.length - a.length);
      findings.push({ kind: 'one-set-two-ways', odd: sorted.slice(1).flat(), many: sorted[0], look, beside: side, scope, firm: true });
    }
  }
  // Links drawn the same that stand together, some leaving the site and some staying. Together is one row or
  // column of the seen picture, or one place in sister groups. A link that says where it goes is left out: the
  // reviewer's own limit is that a link named after another service needs no mark.
  for (const [look, every] of looks) {
    const sets = new Map(), done = new Set(), stays = things(every).filter((i) => ['page', 'jump'].includes(pieces[i].role));
    for (const i of things(every)) {
      const p = pieces[i];
      // a link inside a sentence is not one of a list: only a link that is the whole of its block is compared
      if (!['page', 'jump', 'leaves'].includes(p.role) || (p.role === 'leaves' && p.named) || p.whole === false) continue;
      if (p.group >= 0) push(sets, `g${p.group}`, i);
      if (p.cousin >= 0) push(sets, `c${p.cousin}`, i);
    }
    for (const members of sets.values()) {
      const key = members.join(',');
      if (done.has(key) || new Set(members.map((i) => pieces[i].unit)).size < LEAST) continue;
      done.add(key);
      const away = members.filter((i) => pieces[i].role === 'leaves'), stay = members.filter((i) => pieces[i].role !== 'leaves');
      if (away.length && stay.length) findings.push({ kind: 'some-leave', odd: away, many: stay, look, beside: members.every((i) => pieces[i].row >= 0), scope: pieces[members[0]].scope, firm: false });
      // a whole list that leaves, drawn exactly like links elsewhere on the page that stay (his point 17.3)
      // or with no link of that look that stays, when they are text and carry no mark of their own (the look of a
      // piece of text ends in "m" when a mark travels with it)
      else if (away.length && (stays.length || (pieces[away[0]].kind === 'text' && !look.endsWith('|m'))) && !done.has(`apart:${away.join(',')}`) && done.add(`apart:${away.join(',')}`)) findings.push({ kind: 'some-leave', apart: true, odd: away, many: stays, look, beside: members.every((i) => pieces[i].row >= 0), scope: pieces[members[0]].scope, firm: false });
    }
  }
  return findings;
}

// Two panels side by side, drawn the same inside and out, one a list of articles and one a list of tools: only the
// words tell them apart (section 14, note of 2026-11-29). A box counts as a list under a heading when its first
// text is drawn once and three or more blocks inside it share one type. Two such boxes are compared when their
// frames are drawn the same and they are lined up: one top edge and one width, or one left edge and one width.
// What a list holds is read from what its rows do: plain text, or links that leave the site, or links to one part
// of it (the first part of the path). Two lists that do the same thing are one kind in two boxes, and are left
// alone. Never firm: one judged case. The type of a row leaves out the mark that travels with it, because a small
// arrow at the far edge of a row does not change how the list reads at a glance.
const type = (look) => look.split('|').slice(0, -1).join('|');
export function twins(pieces, units) {
  const inside = (i, b) => { for (let p = units[i]?.parent ?? -1; p >= 0; p = units[p].parent) if (p === b) return true; return false; };
  const lists = [];
  pieces.forEach((box, i) => {
    if (box.kind !== 'box' || box.role === 'part') return;
    const mine = pieces.filter((t) => t.kind === 'text' && t.unit >= 0 && inside(t.unit, box.unit)).sort((a, b) => units[a.unit].y - units[b.unit].y || units[a.unit].x - units[b.unit].x);
    if (!mine.length) return;
    const blocks = new Map();
    for (const t of mine) (blocks.get(type(t.look)) ?? blocks.set(type(t.look), new Map()).get(type(t.look))).set(t.unit, t);
    const head = mine[0], rows = [...blocks].filter(([look, m]) => m.size >= LEAST && look !== type(head.look));
    if (blocks.get(type(head.look)).size > 1 || !rows.length) return;
    lists.push({ i, box, at: units[box.unit], head, rows: new Map(rows.map(([look, m]) => { const does = new Map(); for (const t of m.values()) { const k = t.role === 'page' ? `page ${t.at ?? ''}`.trim() : t.role; does.set(k, (does.get(k) ?? 0) + 1); } return [look, [...does].sort((a, b) => b[1] - a[1])[0][0]]; })) });
  });
  const out = [];
  for (let a = 0; a < lists.length; a++) for (let b = a + 1; b < lists.length; b++) {
    const A = lists[a], B = lists[b], near = (p, q) => Math.abs(p - q) <= 1;
    if (A.box.look !== B.box.look || inside(A.box.unit, B.box.unit) || inside(B.box.unit, A.box.unit) || !near(A.at.w, B.at.w) || !(near(A.at.y, B.at.y) || near(A.at.x, B.at.x))) continue;
    if (type(A.head.look) !== type(B.head.look) || A.head.text === B.head.text) continue;
    const shared = [...A.rows.keys()].filter((look) => B.rows.has(look) && A.rows.get(look) !== B.rows.get(look));
    if (!shared.length) continue;
    out.push({ kind: 'two-lists-one-look', odd: [A.i, B.i], many: [], look: A.box.look, beside: near(A.at.y, B.at.y), scope: A.box.scope, firm: false, heads: [A.head.text, B.head.text], kinds: [A.rows.get(shared[0]), B.rows.get(shared[0])] });
  }
  return out;
}
