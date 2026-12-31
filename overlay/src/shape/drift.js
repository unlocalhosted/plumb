// The page's drift, apart from the rest of story.js so the page's own reading (survey.js) can ask for it without the
// story's pixels: values one step from one the page uses, and values nobody can tell apart. Pure.

import { bits as whole, slip, told, WORTH } from './chance.js';
import { jnds, rgb, oklab, greyish } from './roles.js';
import { roleName, plural } from './names.js';

const round = (v) => Math.round(v * 10) / 10;
const hull = (bs) => { const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)); return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y }; };

// A role said as a designer says it (names.js `roleName`): "labels", not "text smaller than body"
const calledBy = new WeakMap();
export const called = (d, role) => {
  let m = calledBy.get(d);
  if (!m) { const list = d?.roles?.list ?? [], body = list.find((r) => /^(Body|Main text)$/.test(r.name))?.size ?? 16; m = new Map(list.map((r) => [r.name, r.called?.name ?? roleName(r, body).name])); calledBy.set(d, m); }
  return m.get(role) ?? role;
};

// The page's drift: what its recipe carries that it does not need. A page's looks are its recipe's largest part, and
// where a model writes a page, most of them are the same few looks drawn a step apart (docs/PRINCIPLES.md: twenty
// text styles that fold into nine). So the looks are written down the way busy.js writes them, and every fold of the
// recipe is priced by what it takes off that length.
//   The looks: every look of every role (roles.js), with how many pieces wear it. Each kind (text, boxes) is written
//   as busy.js writes it: each piece names its look by how common the look is (the entropy), and each look names one
//   value from each of the page's palettes (a typeface, a size, a weight, a colour; a fill, an outline, a corner).
//   *Counted by the piece here, where busy.js counts a block of text once; the folds are priced the same way both
//   sides, so the difference is what counts.*
//   Two kinds of fold, and what each saves is the length before less the length after, the per-use bits and the
//   recipe's bits together:
//     a value of a palette the eye cannot tell from another (under one noticeable step), however many pieces carry
//       it; or one that one or two pieces carry, a few noticeable steps from a value the page uses a lot (three
//       pieces or more, the tidier sheet's own bar for a style, roles.js). A size or a corner in steps of 3%
//       (chance.js `told`), a colour or a fill in just-noticeable differences of OKLab (roles.js `jnds`), a weight in
//       the hundreds CSS writes (ours). It is a slip, and so said, when writing it as "that value, so many steps
//       off" is shorter by Jeffreys' 1.66 bits than writing it as a value of its own, one of as many steps as the
//       page's own range of that palette holds: the three tests every miss passes, on a palette.
//     a look of a role that the tidier sheet folds into one of its styles (roles.js `folds`, taken as it comes),
//       once the values above are folded: priced part by part as above, and said where it is a slip or where the
//       sheet marks it as one.
//   The folds are said in families, as a designer would say them: one finding for the sizes, one for the colours of
//   text, one for the fills of boxes, one for each role drawn too many ways. A family's bits are what its folds save
//   together; its chance of a slip is that of its folds, weighed by what each saves.
const PALETTE = { text: { 1: 'size', 2: 'weight', 3: 'colour' }, box: { 1: 'fill', 2: 'outline', 3: 'corner' } };
const ROUND = 1000; // a corner this large is a round end, not a radius anybody chose (the reader writes 33554400)
const px = (v) => parseFloat(v);
const valid = (name, v) => (name === 'size' ? px(v) > 0 : name === 'weight' ? px(v) > 0 : name === 'corner' ? px(v) >= 0 && px(v) < ROUND : name === 'outline' ? /^[\d.]+px #/.test(v ?? '') : /^#[0-9a-f]{6,8}$/i.test(v ?? ''));
function apart(name, a, b, ga, gb = ga) {
  if (name === 'size' || name === 'corner') return Math.abs(told(px(a)) - told(px(b)));
  if (name === 'weight') return Math.abs(px(a) - px(b)) / 100;
  if (name === 'outline') { const [wa, ca] = a.split(' '), [wb, cb] = b.split(' '); return Math.max(Math.abs(told(px(wa)) - told(px(wb))), jnds(ca, cb, ga, gb) ?? Infinity); }
  return jnds(a, b, ga, gb) ?? Infinity;
}
const grey = (hex) => { const c = rgb(hex); return !!c && greyish(oklab(c)); }; // under 0.05 of OKLab chroma reads as a grey
// A hue says something a grey does not (a red count, a pink tag), so a colour folds only into its own kind: a grey
// into a grey, a hue into a hue within a twelfth of the circle. *Both bounds are ours.*
const hue = (hex) => { const c = rgb(hex); if (!c) return null; const [, a, b] = oklab(c); return Math.atan2(b, a); };
const kin = (x, y) => { if (!/^#/.test(x ?? '') || !/^#/.test(y ?? '')) return true; if (grey(x) || grey(y)) return grey(x) && grey(y); const d = Math.abs(hue(x) - hue(y)); return Math.min(d, 2 * Math.PI - d) <= Math.PI / 6; };
const entropyOf = (counts) => { const n = counts.reduce((x, c) => x + c, 0); return counts.reduce((x, c) => (c ? x - c * Math.log2(c / n) : x), 0); };
// the length of the looks: per kind, the pieces naming their looks and the looks naming their values
function lookBits(rows) {
  let total = 0;
  for (const kind of ['text', 'box']) {
    const mine = rows.filter((r) => r.kind === kind); if (!mine.length) continue;
    const by = new Map(); for (const r of mine) { const k = r.parts.join('|'); by.set(k, (by.get(k) ?? 0) + r.n); }
    const looks = [...by.keys()].map((k) => k.split('|')), wide = Math.max(...looks.map((l) => l.length));
    const values = Array.from({ length: wide }, (_, j) => new Set(looks.map((l) => l[j] ?? '')).size);
    total += entropyOf([...by.values()]) + looks.length * values.reduce((x, v) => x + Math.log2(v), 0);
  }
  return total;
}
const folded = (rows, folds) => rows.map((r) => { let parts = r.parts; for (const f of folds) { if (f.kind !== r.kind) continue; if (f.look ? parts.join('|') === f.from : parts[f.j] === f.from) parts = f.look ? f.to.split('|') : parts.map((v, j) => (j === f.j ? f.to : v)); } return { ...r, parts }; });
const ways = (rows, kind) => new Set(rows.filter((r) => r.kind === kind).map((r) => r.parts.join('|'))).size;

export function drift(d, where = () => null) {
  const rows = [], ground = d.ground ?? '#ffffff';
  for (const r of d.roles?.list ?? []) {
    if (r.kind === 'picture') continue;
    for (const l of r.looks ?? []) if (l.look && l.pieces) rows.push({ kind: r.kind === 'box' ? 'box' : 'text', parts: l.look.split('|'), n: l.pieces, role: r.name, text: l.text, ground: l.ground ?? d.ground ?? '#ffffff' });
  }
  if (!rows.length) return { families: [], before: 0, after: 0, ways: {} };
  const before = lookBits(rows), families = [], all = [];
  // values one or two pieces carry, a step or a few from a value the page uses a lot
  for (const [kind, parts] of Object.entries(PALETTE)) for (const [j, name] of Object.entries(parts).map(([j, n]) => [Number(j), n])) {
    const count = new Map(), grounds = new Map(); for (const r of rows) if (r.kind === kind && valid(name, r.parts[j])) { count.set(r.parts[j], (count.get(r.parts[j]) ?? 0) + r.n); const g = grounds.get(r.parts[j]) ?? grounds.set(r.parts[j], new Map()).get(r.parts[j]); g.set(r.ground, (g.get(r.ground) ?? 0) + r.n); }
    // a colour is judged as it shows: over the ground most of its pieces sit on (a white at half strength on a dark
    // card is a grey, not a white), and folds only into a colour that sits on the same ground, where the one can
    // be written for the other
    const on = (v) => [...(grounds.get(v) ?? new Map([[ground, 1]]))].reduce((a, b) => (b[1] > a[1] ? b : a))[0], dist = (a, b) => apart(name, a, b, on(a), on(b));
    const vals = [...count.keys()]; if (vals.length < 3) continue;
    // the page's own range of this palette, in noticeable steps: a value of its own is one of these
    let range = 1; for (const a of vals) for (const b of vals) range = Math.max(range, dist(a, b));
    const own = Math.log2(Math.max(2, range)), folds = [];
    // Two values the eye cannot tell apart (under one noticeable step) are one value written twice, however many
    // pieces carry each: the less used folds into the more used. A value a step or a few away folds only where one
    // or two pieces carry it and the other is a value the page uses a lot, and where calling it a slip is shorter.
    // (a fill laid straight on the other is the step between a surface and the page: folding one into the other would
    // rub the card out; found by use on linear.app and shadcn, 2026-12-29)
    const like = (x, y) => name === 'size' || name === 'weight' || name === 'corner' || kin(x.split(' ').pop(), y.split(' ').pop());
    const more = (x, y) => count.get(y) > count.get(x) || (count.get(y) === count.get(x) && vals.indexOf(y) < vals.indexOf(x));
    const into = new Set();
    for (const x of [...vals].sort((a, b) => count.get(a) - count.get(b))) {
      const near = vals.filter((y) => y !== x && more(x, y) && like(x, y) && (name === 'size' || name === 'weight' || name === 'corner' || on(x) === on(y)) && !(name === 'fill' && (on(x) === y || on(y) === x)) && !folds.some((f) => f.from === y)).map((y) => ({ y, steps: dist(x, y) })).filter((o) => Number.isFinite(o.steps) && (o.steps < 1 || (count.get(x) <= 2 && count.get(o.y) >= 3))).sort((a, b) => a.steps - b.steps || count.get(b.y) - count.get(a.y))[0];
      if (!near) continue;
      // One answer for a value. Where a look that wears it is already moved somewhere else by the tidier sheet, which
      // knows the look's job, that is the answer, and the palette says nothing: the messy dashboard was told 16px → 15px
      // here and 16px → 17px there, for one heading (found by use, 2026-12-29).
      if ((d.folds ?? []).some((f) => (f.kind === 'box') === (kind === 'box') && f.from.split('|')[j] === x && ![x, near.y].includes(f.to.split('|')[j]))) continue;
      into.add(near.y);
      // under one step the eye takes them for one value: nothing is left to say but which
      const slipped = near.steps < 1 ? 0 : 1 + whole(Math.max(1, Math.round(near.steps))), evidence = own - slipped;
      if (evidence < WORTH) continue;
      folds.push({ kind, j, from: x, to: near.y, steps: near.steps, evidence, pieces: count.get(x), onto: count.get(near.y) });
    }
    // a value that was folded into and folds on itself: what folded into it goes where it goes
    for (const f of folds) for (let g = folds.find((h) => h.from === f.to), k = 0; g && k < folds.length; g = folds.find((h) => h.from === f.to), k++) { f.to = g.to; f.onto = count.get(g.to); f.steps = dist(f.from, f.to); }
    if (!folds.length) continue;
    const sizes = vals.map(px).filter((v) => v > 0), greys = name === 'colour' && folds.every((f) => grey(f.from) && grey(f.to));
    const label = name === 'size' ? `text is set in ${vals.length} sizes, from ${Math.min(...sizes)} to ${Math.max(...sizes)}px` : name === 'colour' ? `text is drawn in ${vals.length} colours` : name === 'weight' ? `text is set in ${vals.length} weights` : name === 'fill' ? `boxes are filled ${vals.length} ways` : name === 'outline' ? `boxes are outlined ${vals.length} ways` : `corners are rounded ${vals.length} ways`;
    const noun = { size: 'sizes', weight: 'weights', colour: greys ? 'greys' : 'colours', fill: 'fills', outline: 'outlines', corner: 'corners' }[name];
    const most = vals.reduce((a, b) => (count.get(b) > count.get(a) ? b : a));
    families.push({ name: noun, kind, label, folds, said: `${label}, and ${name === 'corner' ? `${most}px` : most} carries ${count.get(most)} pieces; ${folds.length} of them ${folds.length === 1 ? 'is' : 'are'} not told apart from another, or carried by one or two pieces a step from one the page uses a lot` });
    all.push(...folds);
  }
  // looks of a role that the tidier sheet folds into one of its styles, once the values are folded
  const byLook = new Map(); for (const r of rows) if (r.kind === 'text') byLook.set(r.parts.join('|'), r);
  const lookFolds = new Map();
  for (const f of d.folds ?? []) {
    const from = byLook.get(f.from), to = byLook.get(f.to) ?? (f.model && byLook.get(f.model)); if (!from || !to) continue;
    const [p] = folded([from], all), [q] = folded([{ ...to, parts: f.to.split('|') }], all), j0 = p.parts.map((v, j) => (v !== q.parts[j] ? j : -1)).filter((j) => j >= 0);
    if (!j0.length) continue; // the values above already fold it
    let evidence = 0, unknown = false;
    for (const j of j0) {
      const name = PALETTE.text[j];
      if (!name || !valid(name, p.parts[j]) || !valid(name, q.parts[j])) { unknown = true; continue; }
      const vals = new Set(rows.filter((r) => r.kind === 'text' && valid(name, r.parts[j])).map((r) => r.parts[j]));
      let range = 1; for (const a of vals) for (const b of vals) range = Math.max(range, apart(name, a, b, ground));
      if ((name === 'colour') && !kin(p.parts[j], q.parts[j])) { unknown = true; continue; }
      const steps = apart(name, p.parts[j], q.parts[j], from.ground, to.ground); evidence += Math.log2(Math.max(2, range)) - (steps < 1 ? 0 : 1 + whole(Math.max(1, Math.round(steps))));
    }
    // a part with no step anybody has measured (a typeface, a case, an underline) says nothing for a slip
    if (unknown) evidence = Math.min(evidence, 0);
    // A look folded because the page draws more levels than its jobs need (roles.js `levelFolds`) is not a slip of
    // one style: its evidence is what naming one of the kept levels saves over one of all the levels the page uses,
    // log2(levels / kept), and Jeffreys' 1.66 bits more where the level it takes is the page's own token. Those folds
    // are one family, said as the page's levels against its jobs. *Ours.*
    if (f.level) evidence = f.level.evidence;
    else if (!(f.slip || evidence >= WORTH)) continue;
    const key = f.level ? `\u0000${f.level.family}` : from.role, list = lookFolds.get(key) ?? lookFolds.set(key, []).get(key);
    list.push({ kind: 'text', look: true, from: f.from, to: f.to, evidence: f.slip ? Math.max(evidence, WORTH) : evidence, pieces: from.n, onto: byLook.get(f.to)?.n ?? 0, text: from.text, changes: f.changes, on: f.on, plan: f.level?.plan, plural: !!f.level?.plural });
  }
  for (const [key, folds] of lookFolds) {
    if (key.startsWith('\u0000')) {
      // a family of several menus (links) says each menu's plan once
      const name = key.slice(1), moved = folds.reduce((t, f) => t + f.pieces, 0), said = `${name} ${folds[0].plural ? 'are' : 'is'} drawn at more levels than ${folds[0].plural ? 'their' : 'its'} jobs need`;
      families.push({ name, kind: 'text', label: said, folds, said: `${said}: ${[...new Set(folds.map((f) => f.plan))].join('; ')}; ${folds.length} ${folds.length === 1 ? 'look' : 'looks'} (${moved} ${moved === 1 ? 'piece' : 'pieces'}) take the levels kept` });
      all.push(...folds); continue;
    }
    const role = key, n = new Set(rows.filter((r) => r.role === role).map((r) => r.parts.join('|'))).size;
    const say = called(d, role), many = plural(say), Many = `${many[0].toUpperCase()}${many.slice(1)}`, one = many === say.toLowerCase();
    families.push({ name: role, kind: 'text', label: `${Many} ${one ? 'is' : 'are'} drawn ${n} ways`, folds, said: `${Many} ${one ? 'is' : 'are'} drawn ${n} ways; ${folds.length} of them ${folds.length === 1 ? 'is' : 'are'} one or two pieces a step off one of its styles` });
    all.push(...folds);
  }
  // each family's saving alone, and all of them together
  // the page's own odds for each family: sizes by its type levels, boxes by its box styles, the rest of text by its
  // text styles (survey.js `prior`)
  const priorOf = (fam) => (fam.name === 'sizes' ? d.prior?.type?.bits : fam.kind === 'box' ? d.prior?.box?.bits : d.prior?.style?.bits) ?? 0;
  for (const fam of families) {
    const alone = before - lookBits(folded(rows, fam.folds)), each = fam.folds.map((f) => Math.max(0, before - lookBits(folded(rows, [f])))), sum = each.reduce((x, v) => x + v, 0);
    fam.adds = round(alone);
    const prior = priorOf(fam);
    fam.likely = sum > 0 ? fam.folds.reduce((x, f, k) => x + each[k] * slip(f.evidence, prior), 0) / sum : slip(Math.max(...fam.folds.map((f) => f.evidence)), prior);
    fam.evidence = round(Math.max(...fam.folds.map((f) => f.evidence)));
    const pc = (k) => `${k} ${k === 1 ? 'piece' : 'pieces'}`;
    const unit = (v) => (fam.name === 'corners' ? `${v}px` : v);
    fam.changes = fam.folds.map((f) => (f.look ? `${f.changes.map((c) => `${c.property} ${c.from} → ${c.to}`).join(', ')} on ${f.on}` : `${unit(f.from)} (${pc(f.pieces)}) → ${unit(f.to)} (${pc(f.onto)})`));
    const boxes = fam.folds.map((f) => where(f.text ?? rows.find((r) => r.kind === f.kind && r.parts[f.j] === f.from)?.text)).filter(Boolean);
    fam.at = boxes.length ? hull(boxes) : null;
  }
  const after = lookBits(folded(rows, all));
  return { families, before: round(before), after: round(after), ways: { text: ways(rows, 'text'), box: ways(rows, 'box') }, waysAfter: { text: ways(folded(rows, all), 'text'), box: ways(folded(rows, all), 'box') } };
}
