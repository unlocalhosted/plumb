// One description, one decision (docs/briefs/shape-engine.md, section 21, instruments 8 and 10). Pure: the reading's
// plain data in, the page as one description and one list of what to fix first out.
//
// The page as one shortest description. The simplicity principle (section 21.23, Chater and Vitányi 2003): the length
// of the shortest description of what is seen measures how much structure was found in it. Rissanen's two-part code
// (minimum description length, 1978 and 1983) splits that length in two: the model, and the data written with the
// model. Here the model is the page's recipe: its lines and steps, the looks it draws with (each a value from each of
// its palettes of typefaces, sizes, weights, colours, fills, corners) and the deed each look stands for. The data is
// every thing written with the recipe: on a line, or a little off it and by how much, or at a place of its own; which
// look it wears; what it does given that look; and where the code groups it differently from the eye.
// Most of the length is already counted by the readings it is made of: how busy the page is (busy.js, section 21.24)
// writes where each thing sits, each space and each look, recipe included; what the looks leave unsaid (maps.js,
// 21.12) is what things do given how they are drawn. Two parts are added here, each said where it is made: the
// deed each look stands for, in the recipe, and the code's groups given the eye's, in the data.
//
// Every exception priced in the same bits. What a thing adds is the bits it costs beyond a thing that keeps the
// recipe (21.23): an edge, a space, a size or a shape "so many steps off" adds 1 + R(d); a thing doing what few
// things drawn like it do adds log2(n / k). The same price is given here to the two readings that had none:
//   a look nearly one of the page's styles (roles.js `folds`): only the parts where it differs are written, each the
//     shorter of two ways, as an edge is (21.3): "the style's value, so many steps off" (1 + R(d)), or "a value of
//     its own". A size is counted in steps of one part in sixty of itself (Weber, as 21.23 counts type sizes), out
//     of every size a person can tell up to the page's largest (busy.js `tell`); a weight in the hundreds CSS
//     writes, out of nine; how strongly it is drawn in twentieths, out of twenty-one. A typeface, a colour, a case
//     or an underline has no step anybody has measured (21.29): as a slip it is "this part differs" (a bit) and which
//     of the palette's other values it takes, and as a look of its own it is which of the palette's values, so a
//     part of that kind is a little evidence against a slip, never for one. What it adds is the shorter way, for
//     each piece drawn so; the evidence is what the slip's way saves over the other, part by part. A size has no
//     pixel floor, as 21.23 counts sizes. So 13px beside 14px is a slip, 112px beside 50px is a choice, and a
//     colour alone says nothing either way. *Ours: the hundreds and the twentieths as steps.*
//   a group the eye makes that the code does not (21.14): to write the code's group given the eye's, say which of
//     the eye's group the code puts with something else: one of the 2^n - 2 ways to split n things in two.
//     *Ours.* It says the two pictures disagree, never which is meant: the eye's group may be right and the code's
//     too (a card's title is built with its label and read with its line below). So its evidence is even odds, and
//     it never makes a finding alone (below).
//   a heading nearer what comes before it than what it heads (section 28): written as "the space under it is the
//     space over it, so many steps off", 1 + R(d), d in steps of one part in sixty of the space under it. Its
//     evidence: past a ratio of 1.5 the farther grouping is almost never seen (the pure distance law, section 13),
//     taken as "strong" on Jeffreys' scale (3.32 bits); under it, even odds. *The mapping to "strong" is ours.*
//
// Cues added up into one decision. Each exception sits on an element of the page. Where several readings point at
// the same element they become one finding. Two numbers are added:
//   adds      the bits mending the element saves. Pieces of one description add, so the readings' bits add when
//             they describe different parts of it (where it sits, how it is drawn, what it does, how it is grouped).
//             Two readings of one part (an edge and a space, a type size and a look) may be one fact seen twice, so
//             within a part the larger is taken, never the sum. *Ours.*
//   evidence  the bits saved by calling it a slip, which are log odds (21.23). Log odds from independent tests add
//             (Good's weight of evidence, 1950; it is naive Bayes, and assumes the readings are independent given the
//             truth: they read different things, the boxes, the styles, the code, the pixels). Within a part the
//             strongest is taken, for the same reason as above.
// What it weighs is what it adds times the chance it is a slip, 1 / (1 + 2^-evidence) (chance.js `slip`, even odds
// before looking, which are ours).
//
// Where the eye goes, as a weight on the order only, never on the bits: a thing on the first screen is taken to be
// worth up to twice a thing below it, by how much of the first screen's pull falls on it against an average place
// there (pull.js `within`, and the count of places that compete for the eye, 21.28). *The weight is ours: no source
// was found that prices a slip by where it is.*
//
//   story(d)   d: a reading (run.js) while it still has `shape` (units, says) and `eye.map` (pull.js), or without them
//     → { bits, recipeBits, dataBits, perThing, perScreen, saved, likely, after, cues, findings, changes, first }
//       bits        the page's whole description, in bits; recipeBits the recipe's part; dataBits the rest
//       perThing    bits for each thing drawn (inside pictures of interfaces too, as busy.js counts them)
//       saved       the bits every exception named would save if mended; likely: of those, the bits probably not
//                   meant (each times the chance it is a slip); after: the length with every exception mended
//       cues        how many exceptions are named (heard: how many cues the readings gave, standing or not);
//                   findings: how many elements they fall on
//       changes     how many changes put every finding right (mend.js `together`)
//       first       the findings in the order to fix them: [{ what, at, parts, cues, says, change, adds, evidence,
//                   likely, weighs, eye, rank }]
//   storyLines(story, cut) → the "What to fix first" section, as lines of words

import { bits as whole, slip, WORTH, WEBER, SAME } from './chance.js';
import { within } from './pull.js';
import { tell } from './busy.js';
import { together } from './mend.js';

const TEN = 2 * WORTH; // Jeffreys' "strong": odds of ten to one, 3.32 bits (chance.js)
const RATIO = 1.5; // the pure distance law: past this ratio the farther grouping is almost never seen (seen.js, section 13)
const DEEDS = 6; // what a thing can do, as read.js names it: plain, heading, page, jump, leaves, control
const round = (v) => Math.round(v * 10) / 10;
const area = (b) => Math.max(1, b.w) * Math.max(1, b.h);
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const hull = (bs) => { const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)); return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y }; };
// Two exceptions are on one element when the smaller box lies mostly inside the larger (four fifths) and the larger
// is no more than four times its size: a label and the label with its icon are one element, a label and the card
// round it are two. *Both numbers are ours.*
const same = (a, b) => { const s = Math.min(area(a), area(b)), l = Math.max(area(a), area(b)); return overlap(a, b) >= 0.8 * s && l <= 4 * s; };

// The parts of the description an exception belongs to. Readings of one part may be one fact seen twice.
const PART = { edge: 'place', space: 'place', copy: 'place', shape: 'drawing', type: 'drawing', style: 'drawing', deed: 'deed', group: 'grouping', heading: 'grouping' };

// where a piece of text is, from its words: the drawn block whose words are these, or begin with them
function finder(d) {
  const S = d.shape; if (!S?.units) return () => null;
  const norm = (t) => (t ?? '').replace(/…$/, '').trim().toLowerCase();
  const said = S.units.map((u, i) => ({ u, a: norm(S.says?.[i]), b: norm(S.texts?.[i]) })).filter((x) => x.a || x.b);
  return (text) => {
    const t = norm(text); if (!t) return null;
    const hit = said.find((x) => x.a === t || x.b === t) ?? said.find((x) => (x.a && (x.a.startsWith(t) || t.startsWith(x.a))) || (x.b && x.b.startsWith(t)));
    return hit ? { x: hit.u.x, y: hit.u.y, w: hit.u.w, h: hit.u.h } : null;
  };
}

// every exception the readings name, priced in bits: [{ kind, part, what, at, adds, evidence, says, fix }]
export function cues(d) {
  const out = [], where = finder(d), m = d.misses ?? {}, B = d.busy;
  const ev = (saved) => (saved == null ? 0 : saved);
  for (const e of m.edges ?? []) out.push({ kind: 'edge', what: e.what, at: e.at, adds: e.adds, evidence: ev(e.saved), says: `${Math.abs(e.by)}px off the ${e.edge} that ${e.keep} of the ${e.of} things in its ${e.in} share`,
    fix: e.code?.found ? `${e.code.property} ${e.code.from} → ${e.code.to} on ${e.code.on}` : `line its ${e.edge} up with the others in its ${e.in} (${Math.abs(e.by)}px)` });
  for (const s of m.spaces ?? []) out.push({ kind: 'space', what: `${s.between[0]}" and "${s.between[1]}`, at: s.at, adds: s.adds, evidence: ev(s.saved), says: `the space between them is ${s.is}px where ${s.keep} of ${s.of} spaces are ${s.step}px`, fix: `make the space ${s.step}px` });
  for (const f of m.sizes ?? []) out.push({ kind: 'type', what: f.what, at: f.at, adds: f.adds, evidence: ev(f.saved), says: `${f.pieces > 1 ? `${f.pieces} pieces` : 'set'} at ${f.size}px where ${f.kept} drawn the same are ${f.near}px`, fix: `font-size ${f.code?.from ?? `${f.size}px`} → ${f.code?.to ?? `${f.near}px`} on ${f.code?.on ?? 'it'}` });
  for (const s of m.shapes ?? []) out.push({ kind: 'shape', what: `a picture ${s.wide} by ${s.tall}`, at: s.at, adds: s.adds, evidence: ev(s.saved), says: `${Math.abs(s.by)}% off the shape the page's other pictures keep`, fix: 'crop it to the shape the others keep' });
  for (const c of m.copies ?? []) out.push({ kind: 'copy', what: c.what, at: c.at, adds: c.adds ?? 1, evidence: ev(c.saved), says: c.part === 'look' ? `one of ${c.of} copies, with text drawn differently (${c.by})` : `one of ${c.of} copies, off by ${c.by}px in its ${{ in: 'start', down: 'top', wide: 'width', tall: 'height', gap: 'spacing' }[c.part] ?? c.part}`, fix: 'build it as its copies are built' });
  // a deed few things drawn like it do: only where the look is a rule (`saved` above nothing, maps.js); a look that
  // was never tied to one deed has nothing to break
  for (const s of d.looks?.sets ?? []) {
    if (!(s.saved > 0)) continue;
    const [most, , ] = s.does[0];
    for (const [role, k, eg] of s.does.slice(1)) {
      // a link to another site drawn like the links within it (or the other way round) is how pages draw links: the
      // deed is the same to a reader, a link, and only where it goes differs (ours)
      if (LINK.has(role) && LINK.has(most)) continue;
      const at = where(eg); if (!at) continue;
      out.push({ kind: 'deed', what: eg, at, adds: round(k * Math.log2(s.things / k)), evidence: s.saved, says: `${k > 1 ? `${k} things drawn` : 'drawn'} like the ${s.does[0][1]} things that ${DID[most]}, and ${k > 1 ? 'they' : 'it'} ${DOES[role][k > 1 ? 1 : 0]}`, fix: `draw it as the things that ${DID[role]} are drawn elsewhere on the page, or make it ${MAKE[most]}` });
    }
  }
  // a look nearly one of the page's styles (a fold of the tidier sheet, section 35)
  const made = B?.drawn?.made?.text?.values ?? [], looks = new Map(); for (const r of d.roles?.list ?? []) for (const l of r.looks ?? []) looks.set(l.look, { ...l, role: r.name });
  const largest = Math.max(16, ...[...looks.values()].map((l) => l.size ?? 0)), palette = (j) => Math.log2(Math.max(2, made[j] ?? 2));
  // for one part that differs: [the style's value, so many steps off; a value of its own], in bits
  const ways = (j, a, b) => {
    const num = (v) => parseFloat(String(v).replace(/^s/, '')), x = num(a), y = num(b), off = (steps) => 1 + whole(Math.max(1, Math.round(steps)));
    if (j === 1 && x > 0 && y > 0) return [off(Math.abs(x - y) / (WEBER * Math.max(x, y))), Math.log2(tell(largest))];
    if (j === 2 && x > 0 && y > 0) return [off(Math.abs(x - y) / 100), Math.log2(9)];
    if (j === 8 && Number.isFinite(x) && Number.isFinite(y)) return [off(Math.abs(x - y)), Math.log2(21)];
    return [1 + Math.log2(Math.max(1, (made[j] ?? 2) - 1)), palette(j)];
  };
  for (const f of d.folds ?? []) {
    const l = looks.get(f.from), to = looks.get(f.to); if (!l || !to) continue;
    const p = f.from.split('|'), q = f.to.split('|'), apart = p.map((v, j) => (v !== q[j] ? j : -1)).filter((j) => j >= 0); if (!apart.length) continue;
    // a part that differs by less than a step a person can tell is the same to the eye (a size 12px against
    // 12.0004px): it is not drawn differently, and is left out; a look that differs only so is no exception
    const seen = apart.filter((j) => j !== 1 || Math.abs(parseFloat(p[j]) - parseFloat(q[j])) >= WEBER * Math.max(parseFloat(p[j]), parseFloat(q[j])));
    if (!seen.length) continue;
    apart.splice(0, apart.length, ...seen);
    const k = l.pieces, w = apart.map((j) => ways(j, p[j], q[j])), each = w.reduce((s, [a, b]) => s + Math.min(a, b), 0), saved = w.reduce((s, [a, b]) => s + (b - a), 0);
    const at = where(l.text); if (!at) continue;
    const changes = f.changes.filter((c) => c.property !== 'font-size' || apart.includes(1));
    out.push({ kind: 'style', what: l.text, at, adds: round(k * each), evidence: round(saved), says: `${k > 1 ? `${k} pieces drawn ` : 'drawn '}${apart.length === 1 ? 'one part' : `${apart.length} parts`} off the look ${to.pieces} other pieces of ${f.into.toLowerCase()} have (${changes.map((c) => `${c.property} ${c.from} against ${c.to}`).join(', ')})`,
      fix: `${changes.map((c) => `${c.property} ${c.from} → ${c.to}`).join(', ')} on ${f.on}` });
  }
  // a group the eye makes that the code does not
  for (const c of d.crossings ?? []) {
    const boxes = c.drawn.map(where).filter(Boolean); if (boxes.length < 2) continue;
    const n = c.drawn.length;
    out.push({ kind: 'group', what: c.drawn.join('" + "'), at: hull(boxes), adds: round(Math.log2(2 ** n - 2)), evidence: 0, sure: c.sure, says: `one group to the eye, built apart: part of it is built with "${c.builtWith.join('", "')}"`, fix: `build "${c.drawn.join('" and "')}" in one element, or set them apart as the code groups them` });
  }
  // a heading nearer to what is before it than to what it heads
  for (const t of d.roles?.torn ?? []) {
    const steps = Math.abs(t.below - t.above) / Math.max(SAME, WEBER * t.below);
    out.push({ kind: 'heading', what: t.what, at: t.at, adds: round(1 + whole(Math.max(1, Math.round(steps)))), evidence: t.kind === 'nearer-before' && t.ratio >= RATIO ? TEN : 0, says: `${t.above}px from what is above it and ${t.below}px from what it heads, so it reads with what is above`, fix: `swap the spaces: less under it than over it (now ${t.below}px under, ${t.above}px over)` });
  }
  // Which cues can stand as a finding on their own. A miss of an edge, a space, a size, a shape or a copy, and a
  // heading set nearer what is above it, are already said by their own readings, which test them. A deed is said
  // where its look is a rule (maps.js). A look nearly a style is said from "substantial" up on Jeffreys' scale
  // (1.66 bits), the bar every miss passes (chance.js `WORTH`). A group the eye makes that the code does not never
  // stands alone: it says the two pictures disagree, not that either is a slip. A cue that does not stand can still
  // add to a finding on its element, and is otherwise left out of what mending saves.
  for (const c of out) { c.part = PART[c.kind]; c.stands = c.kind === 'group' ? false : c.kind === 'style' ? c.evidence >= WORTH : true; }
  return out;
}

const DID = { plain: 'do nothing', heading: 'are headings', page: 'open a page', jump: 'jump within the page', leaves: 'leave the site', control: 'do something here' };
const DOES = { plain: ['does nothing', 'do nothing'], heading: ['is a heading', 'are headings'], page: ['opens a page', 'open a page'], jump: ['jumps within the page', 'jump within the page'], leaves: ['leaves the site', 'leave the site'], control: ['does something here', 'do something here'] };
const LINK = new Set(['page', 'jump', 'leaves']);
const MAKE = { plain: 'plain text', heading: 'a heading', page: 'a link', jump: 'a link', leaves: 'a link', control: 'a control' };

// the cues that fall on one element, as one finding
function join(list) {
  const parts = new Map(); for (const c of list) { const p = parts.get(c.part); if (!p || c.adds * slip(c.evidence) > p.adds * slip(p.evidence)) parts.set(c.part, c); }
  const best = [...parts.values()], adds = best.reduce((s, c) => s + c.adds, 0), evidence = best.reduce((s, c) => s + c.evidence, 0);
  const lead = best.reduce((a, c) => (c.adds * slip(c.evidence) > a.adds * slip(a.evidence) ? c : a));
  return { what: lead.what, at: hull(list.map((c) => c.at)), parts: best.map((c) => c.part), kinds: [...new Set(list.map((c) => c.kind))], cues: list.length, says: list.map((c) => ({ kind: c.kind, says: c.says })), fixes: best.map((c) => ({ part: c.part, fix: c.fix })), agree: best.filter((c) => c.evidence > 0).length, adds: round(adds), evidence: round(evidence), likely: slip(evidence) };
}

export function story(d) {
  const B = d.busy; if (!B || !d.things) return null;
  const every = (d.things ?? 0) + (d.shown ?? []).reduce((n, x) => n + x.things, 0), screens = Math.max(1, (d.reach ?? 0) / Math.max(1, d.screen ?? 900));
  // The recipe: lines, steps and looks as busy.js counts them, and the deed each look stands for: one of the six
  // deeds for each look (ours: every look is taken to stand for one). The data: the rest of busy.js's count, what
  // things do given their looks (maps.js), and the code's groups given the eye's (below).
  const deedRecipe = (B.drawn?.ways ?? 0) * Math.log2(DEEDS), recipeBits = (B.where?.recipe ?? 0) + (B.spaces?.recipe ?? 0) + (B.drawn?.recipe ?? 0) + deedRecipe;
  const all = cues(d), grouping = all.filter((c) => c.part === 'grouping').reduce((s, c) => s + c.adds, 0);
  const bits = B.bits + (d.looks?.bits ?? 0) + deedRecipe + grouping;
  // one element, one finding: cues joined wherever their boxes say they are on the same element
  const up = all.map((_, i) => i), top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (same(all[i].at, all[j].at)) up[top(i)] = top(j);
  const sets = new Map(); all.forEach((c, i) => (sets.get(top(i)) ?? sets.set(top(i), []).get(top(i))).push(c));
  const named = [...sets.values()].filter((list) => list.some((c) => c.stands)), used = named.flat();
  let findings = named.map(join);
  // the fewest changes: the moves mend.js found, each given to the findings it puts right; findings one move puts
  // right are one cause, and one finding
  const mended = together(findings, d.mend ?? {}, same);
  findings = mended.findings;
  // where the eye goes: the share of the first screen's pull on each finding, against an average place there
  const shot = d.eye?.map?.map ? d.eye.map : null, places = d.eye?.spread?.places ?? null, tall = d.tall ?? d.screen ?? 900;
  const pulled = shot ? within(shot, findings.map((f) => f.at)) : findings.map(() => 0);
  findings.forEach((f, k) => {
    const first = f.at.y < tall, share = first ? pulled[k] : 0;
    // up to twice as much for a thing that holds at least an average place's share of the pull (ours)
    f.eye = first && places ? round(1 + Math.min(1, share * places)) : 1;
    f.pull = Math.round(share * 1000) / 1000; f.first = first;
    f.stop = (d.eye?.stops ?? []).findIndex((s) => same(s.box, f.at) || overlap(s.box, f.at) >= 0.8 * area(f.at)) + 1;
    f.weighs = round(f.adds * f.likely); f.order = f.weighs * f.eye; f.likely = Math.round(f.likely * 100) / 100;
  });
  findings.sort((a, b) => b.order - a.order);
  findings.forEach((f, k) => { f.rank = k + 1; delete f.order; });
  const saved = used.reduce((s, c) => s + c.adds, 0), likely = used.reduce((s, c) => s + c.adds * slip(c.evidence), 0);
  return { bits: round(bits), recipeBits: round(recipeBits), dataBits: round(bits - recipeBits), perThing: Math.round((bits / Math.max(1, every)) * 100) / 100, perScreen: round(bits / screens), things: every,
    saved: round(saved), likely: round(likely), after: round(bits - saved), cues: used.length, heard: all.length, findings: findings.length, changes: mended.changes, first: findings };
}

const KIND = { edge: 'off its line', space: 'a space off its step', type: 'a type size off its level', shape: 'a shape off the page\'s', copy: 'a copy that differs', deed: 'drawn like things that do something else', style: 'nearly one of the page\'s styles', group: 'grouped by the eye, not the code', heading: 'a heading that reads with what is above' };
export function storyLines(s, cut = (t) => t, most = 5) {
  if (!s) return [];
  const pct = (v) => `${Math.round(v * 100)}%`, num = (v) => Math.round(v).toLocaleString('en-US');
  const out = ['WHAT TO FIX FIRST  (the page as one description, every exception in the bits mending it saves)'];
  out.push(`  Written down with its own recipe, the page takes ${num(s.bits)} bits: ${num(s.recipeBits)} for the recipe (${pct(s.recipeBits / Math.max(1, s.bits))}) and the rest for its ${s.things} things, ${s.perThing.toFixed(1)} bits a thing.`);
  if (!s.cues) { out.push('  Nothing on it is an exception to its own recipe that a reading can name.', ''); return out; }
  out.push(`  ${s.cues} ${s.cues === 1 ? 'exception falls' : 'exceptions fall'} on ${s.findings} ${s.findings === 1 ? 'element' : 'elements'}. Mended, they would save ${s.saved.toFixed(1)} bits (${s.likely.toFixed(1)} of them probably not meant), and ${s.changes} ${s.changes === 1 ? 'change does' : 'changes do'} it.`);
  for (const f of s.first.slice(0, most)) {
    const eye = f.first ? (f.stop ? `, stop ${f.stop} of the eye` : f.eye > 1 ? `, on the first screen (the eye's weight ×${f.eye.toFixed(1)})` : ', on the first screen') : '';
    out.push(`  ${String(f.rank).padStart(2)}. "${cut(f.what, 44)}"  ${f.weighs.toFixed(1)} bits, a slip ${pct(f.likely)} likely${eye}`);
    for (const c of f.says.slice(0, 4)) out.push(`        ${KIND[c.kind]}: ${c.says}`);
    if (f.agree > 1) out.push(`        ${f.agree} readings of different parts each say it is a slip, so their evidence adds: ${f.evidence.toFixed(1)} bits.`);
    out.push(`        Change: ${f.change ?? f.fixes.map((x) => x.fix).join('; ')}${f.clears > 1 ? ` (one change clears ${f.clears} misses)` : ''}.`);
  }
  if (s.first.length > most) out.push(`  and ${s.first.length - most} more.`);
  out.push('  (Mending saves what each exception adds to the description; the chance of a slip comes from the bits calling it one saves. The eye\'s weight orders, and never adds bits; it is ours.)', '');
  return out;
}
