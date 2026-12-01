// The roles text plays on a page, and where the views of it disagree (docs/briefs/shape-engine.md, section 24).
// Pure: the page's pieces of text in, roles and findings out.
//
// Every primitive is a view of the same things: how a thing is drawn (its look), what it does (a link, a control),
// what the page's markup says it is (a heading, at a level), how loud it is to the eye. Alone each gives numbers.
// Two views of one set of things should agree, and where they do not is what a designer would point at. Two
// partitions of one set are compared by the information each leaves unsaid about the other, the two conditional
// entropies whose sum is the variation of information (Meilă 2007, as Wikipedia gives it: VI = H(X|Y) + H(Y|X)).
// The looks reading (maps.js) is one such pair. This file adds the roles that make the others readable, and one
// order against another.
//
//   roles(texts)   texts: [{ look, role, level, size, weight, words, text, at }] for every piece of text
//                    look    everything drawn about it, as one string      role  what it does, or 'heading'
//                    level   the heading level the markup gives it, or 0   words how many words it has
//   → { roles, order }   roles also holds the boxes' roles (kind 'box') and the pictures' (kind 'picture'), after the text's
//     roles   [{ name, kind, size, weight, pieces, words, level, looks }]  the roles, most important first. A role is
//             one look and what it is for: a heading (by the level most of its pieces have), the body (the look that
//             carries the most words), other text named by its size against the body's, a link, a control
//     order   headings against their levels: { pairs, wrong, worst: [{ high, low }] }. Of every two headings at two
//             levels, `wrong` is how many are drawn the wrong way round: the one the markup ranks higher is drawn
//             smaller (or as large and lighter). Kendall's count of discordant pairs, with the meant order taken from
//             the markup, which is what section 21.5 said the count was waiting for
//     byLook  Map look → role name, so another reading can say what role a thing plays

import { LENGTH } from './chance.js';

const LINKS = new Set(['page', 'jump', 'leaves']);
// the fewest pieces drawn one way that make a run, and so can be a style (ours)
const STYLE = 3;

// Colours are told apart in OKLab, by its colour difference ΔEOK, the Euclidean distance between two colours there,
// and one just-noticeable difference is 0.02 of it. Both from CSS Color 4 (W3C Editor's Draft, read on
// drafts.csswg.org, 2026-12-01): section 20.3, "ΔEOK is simply the Euclidean distance in Oklab color space", and its
// gamut mapping (section 14): "For the OkLCh color space, one JND is an OkLCh difference of 0.02", with the note that
// in CIE Lab with ΔE2000 one JND is 2 and Oklab's lightness runs 0 to 1, a hundredth of Lab's. The conversion from
// sRGB is Björn Ottosson's published matrices (the same as run.js's `srgb`, the other way).
export const JND_OK = 0.02;
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const rgb = (hex) => { const m = /^#([0-9a-f]{3,8})$/i.exec(hex ?? ''); if (!m) return null; const h = m[1].length <= 4 ? m[1].split('').map((c) => c + c).join('') : m[1]; return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).concat(h.length >= 8 ? [parseInt(h.slice(6, 8), 16) / 255] : [1]); };
export const oklab = ([r, g, b]) => {
  const [R, G, B] = [r, g, b].map(linear);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
// a colour as it shows: laid over its ground at its own alpha and at `strength` (the opacity it is drawn at), in sRGB
const shows = (hex, ground = '#ffffff', strength = 1) => { const c = rgb(hex), g = rgb(ground) ?? [1, 1, 1, 1]; if (!c) return null; const a = c[3] * strength; return [0, 1, 2].map((k) => c[k] * a + g[k] * (1 - a)); };
// how many just-noticeable differences apart two colours show, each over its own ground; null if one is unreadable
export const jnds = (a, b, ga, gb = ga, sa = 1, sb = 1) => { const x = shows(a, ga, sa), y = shows(b, gb, sb); if (!x || !y) return null; const p = oklab(x), q = oklab(y); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / JND_OK; };
// two colours the eye takes for one: under one just-noticeable difference apart
export const sameColour = (a, b, ground) => a === b || (jnds(a, b, ground) ?? Infinity) < 1;

// How light a look's text shows, as OKLab lightness, from the contrast it was measured at against its ground. The
// colour written in a look leaves out its alpha (read.js keeps three channels), and the contrast does not: a date set
// at 45% of the body's colour has the body's colour in its look and a third of its contrast. For a grey, OKLab's
// lightness is the cube root of the relative luminance (each row of Ottosson's second matrix sums to one), and WCAG's
// ratio gives that luminance back from the ground's: (Y + 0.05) / (ground + 0.05), or its inverse for dark text.
const shownL = (l) => { const g = lum(l.ground), t = lum((l.look ?? '').split('|')[3]); if (g == null || t == null || !(l.contrast > 0)) return null; const y = t >= g ? l.contrast * (g + 0.05) - 0.05 : (g + 0.05) / l.contrast - 0.05; return Math.cbrt(Math.min(1, Math.max(0, y))); };

// Where two looks of text differ, part by part, in what the eye can tell (the parts of a look are read.js's: 0
// typeface, 1 size, 2 weight, 3 colour, 4 underline, 5 case, 6 slant, 7 a box of its own, 8 strength, 9 a mark,
// 10 a gradient). A size is told at 3% (LENGTH, chance.js). The colour and the strength are told together, as the
// colour shows over the look's ground at that strength, at one JND, and so is how light each shows by its measured
// contrast (`shownL`), which holds what the written colour leaves out; when neither can be told, neither part differs. A
// box's fill is told the same way. Every other part differs when it is written differently (a typeface, a weight, a
// case are choices of another kind; no measurement read says when two weights look the same).
//   differs(a, b)  a, b: { look, ground } → [index of each part the eye can tell apart]
export function differs(a, b) {
  const p = (a.look ?? '').split('|'), q = (b.look ?? '').split('|'), out = [];
  const strength = (v) => (/^s\d+$/.test(v ?? '') ? Number(v.slice(1)) / 20 : 1);
  const la = shownL(a), lb = shownL(b), light = la == null || lb == null ? 0 : Math.abs(la - lb) / JND_OK;
  const colour = Math.max(jnds(p[3], q[3], a.ground ?? '#ffffff', b.ground ?? '#ffffff', strength(p[8]), strength(q[8])) ?? Infinity, light);
  for (let j = 0; j < Math.max(p.length, q.length); j++) {
    if (p[j] === q[j]) continue;
    if (j === 1) { const x = parseFloat(p[1]), y = parseFloat(q[1]); if (x > 0 && y > 0 && Math.max(x, y) / Math.min(x, y) - 1 <= LENGTH) continue; }
    if ((j === 3 || j === 8) && colour < 1) continue;
    if (j === 7 && p[7]?.startsWith('box') && q[7]?.startsWith('box') && (jnds(p[7].slice(3), q[7].slice(3), '#ffffff') ?? Infinity) < 1) continue;
    out.push(j);
  }
  // a selected or current state is drawn apart on purpose: it is never the same look as its unselected siblings
  if (!!a.chosen !== !!b.chosen) out.push(11);
  return out;
}
// Running text: a piece long enough to be a sentence (eight words; ours), or one that runs to three lines, so a page
// of short one-line paragraphs still has a body and a page of titles and labels does not. Wrapping once is not
// enough: a six-word tagline in a narrow column wraps once (found by the empirical run, on two portfolios)
const SENTENCE = 8, RUNS = 3;
// Running text is read at reading size. Butterick's Practical Typography (point size): body text on the web is 15 to
// 25px. A browser draws its top heading at 2em, 32px; text that large or larger is display text, however many words
// it has (found by the empirical run: a ten-word statement at 75px was named the body)
const DISPLAY = 32;
const runs = (t) => t.size < DISPLAY && ((t.lines ?? 1) >= RUNS || (t.words ?? 0) >= SENTENCE);
// WCAG 2.2, 1.4.3 Contrast (Minimum), read on W3C's Understanding page: text at least 4.5:1, large-scale text 3:1,
// large meaning 18 point or 14 point bold (24px, or 18.67px at weight 700). Text in an inactive part (disabled, inert)
// is exempt, as WCAG says. Logotypes are exempt too; the reading cannot tell one, so a wordmark is said with the rest.
const needs = (t) => (t.size >= 24 || (t.size >= 18.66 && t.weight >= 700) ? 3 : 4.5);
const louder = (a, b) => b.size - a.size || b.weight - a.weight; // seen: larger, then heavier

// Boxes play roles too (section 27). A box someone can press that holds at most one line of words is a button, and
// it is named by how it is drawn (filled, outlined); one that holds more is a card someone can press. A box that
// cannot be pressed and holds something is a panel. Read from what it does, what it holds and how it is drawn.
//   boxes: [{ look, role, inner, words }]  inner: how many blocks of text sit inside it; words: its look in words
const boxName = (b) => {
  if (b.field) return 'Field';
  if (b.chosen) return 'Choice, selected';
  if (b.choice) return 'Choice';
  const [, fill, edge] = b.look.split('|'), press = LINKS.has(b.role) || b.role === 'control';
  // one that holds no words at all (an icon, a picture) is a button with no words: an icon button, not a labelled one
  if (press) return b.inner === 0 ? 'Button with no words' : b.inner <= 1 ? (fill ? 'Button, filled' : edge ? 'Button, outlined' : 'Button') : 'Card you can press';
  return b.inner ? 'Panel' : 'Shape';
};

// Pictures play roles too, read from their size against the text and their shape. An icon is drawn at about the
// size of the words beside it, so a picture no larger than twice the body's size is an Icon (ours: twice). A square
// picture with round ends, larger than that, is an Avatar, the way people's faces are shown. Any other is a Picture.
//   pictures: [{ w, h, round, press }]  round: its corners are at least half its side; press: it can be pressed
const pictureName = (p, body) => (Math.max(p.w, p.h) <= 2 * body ? 'Icon' : p.round && Math.abs(Math.log(p.w / p.h)) < Math.log(1 + 1 / 60) ? 'Avatar' : 'Picture');

// Two views of the same things, compared (section 31). For two ways of sorting one set, Wikipedia's page on the
// variation of information gives VI = H(X|Y) + H(Y|X) = H(X,Y) − I(X;Y). Each side is said as a count a person can
// picture: 2^H(drawn|deed) is how many ways one deed is drawn, as if each were drawn that many ways equally;
// 2^H(deed|drawn) is how many deeds one look leaves open. `shared` is I/H(X,Y), the part of what the two views say
// together that each says of the other: 1 when one is the other renamed, 0 when they are unrelated. *Ours:* that
// share, which follows from the identity above; the page gives no normalised form.
export function agree(xs, a, b) {
  const n = xs.length; if (n < 2) return null;
  const count = (f) => { const m = new Map(); for (const x of xs) { const k = f(x); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const H = (m) => [...m.values()].reduce((h, c) => h - (c / n) * Math.log2(c / n), 0);
  const ha = H(count(a)), hb = H(count(b)), hab = H(count((x) => `${a(x)}\u0000${b(x)}`)), I = ha + hb - hab;
  const r = (v) => Math.round(v * 100) / 100;
  return { n, vi: r(hab - I), aGivenB: r(hab - hb), bGivenA: r(hab - ha), ways: r(2 ** (hab - hb)), open: r(2 ** (hab - ha)), shared: hab > 0 ? r(I / hab) : 1, kinds: [count(a).size, count(b).size] };
}

export function roles(texts, boxes = [], pictures = []) {
  const looks = new Map();
  for (const t of texts) { if (!t.look) continue; (looks.get(t.look) ?? looks.set(t.look, []).get(t.look)).push(t); }
  const most = (list, key) => { const c = new Map(); for (const x of list) c.set(key(x), (c.get(key(x)) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const mid = (xs) => { const v = xs.filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
  const sets = [...looks].map(([look, list]) => ({ look, list, role: most(list, (t) => t.role), level: most(list.filter((t) => t.level), (t) => t.level) ?? 0, size: list[0].size, weight: list[0].weight, leading: mid(list.map((t) => t.leading)), tracking: mid(list.map((t) => t.tracking)), ground: most(list, (t) => t.ground),
    words: list.reduce((n, t) => n + (t.words ?? 0), 0), read: list.reduce((n, t) => n + (runs(t) ? t.words ?? 0 : 0), 0),
    contrast: mid(list.map((t) => t.contrast)), faint: list.filter((t) => !t.inactive && t.contrast != null && t.contrast < needs(t)).length, inactive: list.every((t) => t.inactive), chosen: list.some((t) => t.chosen), inline: list.filter((t) => t.inline).length * 2 > list.length, heads: list.filter((t) => t.heads).length * 2 > list.length, brand: list.every((t) => t.brand), running: list.filter(runs).length * 2 > list.length, needs: needs(list[0]) }));
  // The body is the text a person reads: of the plain looks, the one carrying the most words of running text (pieces
  // that wrap, or are sentences). A page with none has no body; its main text is the plain look with the most words.
  const plain = sets.filter((s) => s.role === 'plain'), reads = plain.filter((s) => s.read > 0), body = (reads.length ? reads : plain).reduce((a, s) => (!a || (reads.length ? s.read > a.read : s.words > a.words) ? s : a), null);
  const named = sets.map((s) => {
    const kind = s.role === 'heading' ? 'heading' : LINKS.has(s.role) ? 'link' : s.role === 'control' ? 'control' : 'text';
    // A page with no running text has no body, as a designer would say of it: its plain look with
    // the most words is its main text, and other text is said against that (found by the empirical run: on portfolio
    // pages of short lines the body was a subtitle)
    const B = reads.length ? 'body' : 'main text';
    // A plain look the eye cannot tell from the body's is the body, drawn with a slip; and a size within a noticeable
    // step of the body's (3%, LENGTH) is the size of the body, not larger or smaller
    const asBody = kind === 'text' && body && s !== body && !differs(s, body).length;
    const larger = body && s.size > body.size * (1 + LENGTH), smaller = body && s.size * (1 + LENGTH) < body.size;
    const name = kind === 'heading' ? `Heading ${s.level || 2}` : kind === 'link' ? 'Link' : kind === 'control' ? 'Control' : s === body || asBody ? (reads.length ? 'Body' : 'Main text') : larger ? `Text larger than ${B}` : smaller ? `Text smaller than ${B}` : `Text the size of ${B}`;
    return { name, kind, look: s.look, size: s.size, weight: s.weight, leading: s.leading, tracking: s.tracking, pieces: s.list.length, words: s.words, level: s.level, text: (s.list.filter(runs).reduce((a, t) => (!a || (t.words ?? 0) > (a.words ?? 0) ? t : a), null) ?? s.list[0]).text, ground: s.ground, contrast: s.contrast, faint: s.faint, needs: s.needs, inactive: s.inactive, chosen: s.chosen, running: s.running, inline: s.inline, heads: s.heads, brand: s.brand };
  });
  // a role is a name; several looks can carry one name, and that is said with it
  const byName = new Map(); for (const r of named) (byName.get(r.name) ?? byName.set(r.name, []).get(r.name)).push(r);
  const rank = (r) => (r.kind === 'heading' ? r.level : /^(Body|Main text)$/.test(r.name) ? 10 : r.kind === 'text' ? 11 : r.kind === 'link' ? 12 : 13);
  // A look of a role that the eye cannot tell from a look of it more pieces have is a slip of that look: `slip` is the
  // look it slipped from. It is not a style of its own however many pieces carry it (section 33, `folds`).
  const slips = (looks) => { looks.forEach((l, k) => { const from = looks.slice(0, k).find((m) => !m.slip && !differs(m, l).length); if (from) l.slip = from.look; }); return styled(looks); };
  // Which looks are styles of the role, each to be a token: its first (the look most pieces have), and any other that
  // STYLE pieces or more carry and that carries a tenth of the role or more (ours: a look a page uses three times out
  // of seventy-five is drift that happens to repeat, as a model writes it; three times out of nine is a style). A slip
  // is never a style. `style` on each look says it; run.js and `folds` read it.
  const styled = (looks) => { const all = looks.reduce((n, l) => n + l.pieces, 0); looks.forEach((l, k) => { l.style = !k || (!l.slip && l.pieces >= STYLE && l.pieces * 10 >= all); }); return looks; };
  const out = [...byName].map(([name, list]) => { list.sort((a, b) => b.pieces - a.pieces); return { name, kind: list[0].kind, level: list[0].level, size: list[0].size, weight: list[0].weight, pieces: list.reduce((n, r) => n + r.pieces, 0), words: list.reduce((n, r) => n + r.words, 0), faint: list.reduce((n, r) => n + (r.faint ?? 0), 0), looks: slips(list.map((r) => ({ look: r.look, size: r.size, weight: r.weight, leading: r.leading, tracking: r.tracking, pieces: r.pieces, text: r.text, ground: r.ground, contrast: r.contrast, faint: r.faint, needs: r.needs, inactive: r.inactive, chosen: r.chosen, running: r.running, inline: r.inline, heads: r.heads, brand: r.brand }))) }; })
    .sort((a, b) => rank(a) - rank(b) || louder(a, b));
  // the boxes, by look, each look named
  const boxLooks = new Map(); for (const b of boxes) { if (!b.look || b.role === 'part') continue; (boxLooks.get(b.look) ?? boxLooks.set(b.look, []).get(b.look)).push(b); }
  const boxRoles = new Map();
  for (const [look, list] of boxLooks) { const name = boxName({ look, field: most(list, (b) => !!b.field), chosen: most(list, (b) => !!b.chosen), choice: most(list, (b) => !!b.choice), role: most(list, (b) => b.role), inner: most(list, (b) => Math.min(b.inner, 2)) }); (boxRoles.get(name) ?? boxRoles.set(name, []).get(name)).push({ look, pieces: list.length, words: list[0].words }); }
  for (const [name, list] of boxRoles) { list.sort((a, b) => b.pieces - a.pieces); out.push({ name, kind: 'box', level: 0, size: 0, weight: 0, pieces: list.reduce((n, x) => n + x.pieces, 0), words: 0, drawn: list[0].words, looks: list.map((x) => ({ look: x.look, pieces: x.pieces, words: x.words })) }); }
  // the pictures, by size: one look is one size and shape. Two sizes the eye cannot tell apart (width and height each
  // within a noticeable step: 3%, LENGTH, and never finer than half a pixel, which a screen of two device pixels to
  // the pixel draws) are one size, said by the size most of them are drawn at. Sizes are compared as drawn, not as
  // rounded: 11px and 12px icons are 9% apart and stay two
  const bodySize = named.find((r) => /^(Body|Main text)$/.test(r.name))?.size ?? 16, picLooks = new Map(), bySize = new Map();
  for (const p of pictures) { const look = `pic|${Math.round(p.w)}x${Math.round(p.h)}|${p.round ? 'round' : ''}`; (bySize.get(look) ?? bySize.set(look, []).get(look)).push(p); }
  const tell = (a, b) => Math.abs(a - b) > Math.max(0.5, Math.max(a, b) * LENGTH), mean = (list, k) => list.reduce((t, p) => t + p[k], 0) / list.length;
  for (const [look, list] of [...bySize].sort((a, b) => b[1].length - a[1].length)) {
    const round = look.split('|')[2], w = mean(list, 'w'), h = mean(list, 'h');
    const into = [...picLooks].find(([k, l2]) => k.split('|')[2] === round && !tell(w, mean(l2, 'w')) && !tell(h, mean(l2, 'h')))?.[0];
    (picLooks.get(into ?? look) ?? picLooks.set(look, []).get(look)).push(...list);
  }
  const picRoles = new Map();
  for (const [look, list] of picLooks) { const p = list[0], name = pictureName(p, bodySize); (picRoles.get(name) ?? picRoles.set(name, []).get(name)).push({ look, pieces: list.length, w: Math.round(p.w), h: Math.round(p.h), words: `${Math.round(p.w)} by ${Math.round(p.h)}px${p.round ? ', round' : ''}` }); }
  for (const [name, list] of picRoles) { list.sort((a, b) => b.pieces - a.pieces); out.push({ name, kind: 'picture', level: 0, size: Math.max(list[0].w, list[0].h), weight: 0, pieces: list.reduce((n, x) => n + x.pieces, 0), words: 0, drawn: list[0].words, w: list[0].w, h: list[0].h, looks: list.map((x) => ({ look: x.look, pieces: x.pieces, words: x.words, w: x.w, h: x.h })) }); }
  const BOXES = ['Field', 'Choice, selected', 'Choice', 'Button, filled', 'Button, outlined', 'Button', 'Button with no words', 'Card you can press', 'Panel', 'Shape', 'Icon', 'Avatar', 'Picture'];
  const apart = (r) => (r.kind === 'box' ? 1 : r.kind === 'picture' ? 2 : 0);
  out.sort((a, b) => apart(a) - apart(b) || (apart(a) ? BOXES.indexOf(a.name) - BOXES.indexOf(b.name) : 0));
  const byLook = new Map([...named.map((r) => [r.look, r.name]), ...[...boxRoles, ...picRoles].flatMap(([name, list]) => list.map((x) => [x.look, name]))]);

  // headings against their levels: every two headings whose levels differ, the higher-ranked should not be drawn
  // smaller. Counted once for each two looks, since a look's pieces are drawn alike.
  const heads = texts.filter((t) => t.role === 'heading' && t.level && t.look), kinds = new Map();
  for (const t of heads) { const k = `${t.level}|${t.look}`; if (!kinds.has(k)) kinds.set(k, { ...t, n: 0 }); kinds.get(k).n++; }
  const hs = [...kinds.values()]; let pairs = 0, wrong = 0; const worst = [];
  for (const a of hs) for (const b of hs) {
    if (a.level >= b.level) continue; // a is ranked higher by the markup
    const w = a.n * b.n; pairs += w;
    if (louder(a, b) > 0) { wrong += w; worst.push({ high: { level: a.level, size: a.size, weight: a.weight, text: a.text, at: a.at, n: a.n }, low: { level: b.level, size: b.size, weight: b.weight, text: b.text, at: b.at, n: b.n } }); }
  }
  worst.sort((x, y) => (y.low.size - y.high.size) - (x.low.size - x.high.size));
  // the views set against each other, pair by pair: drawing and deed for text and for boxes, drawing and level for
  // headings. A deed here is what a person can do with it, or that the markup calls it a heading.
  const deed = (x) => (x.field ? 'field' : x.chosen ? 'chosen' : x.choice ? 'choice' : LINKS.has(x.role) ? 'link' : x.role === 'control' ? 'control' : x.role === 'heading' ? 'heading' : 'plain');
  // a look is compared as the eye sees it: a slip is the look it slipped from
  const seenAs = new Map(out.flatMap((r) => (r.looks ?? []).filter((l) => l.slip).map((l) => [l.look, l.slip]))), eyed = (t) => seenAs.get(t.look) ?? t.look;
  const views = {
    text: agree(texts.filter((t) => t.look), eyed, deed),
    headings: agree(texts.filter((t) => t.look && t.level), eyed, (t) => t.level),
    boxes: agree(boxes.filter((x) => x.look && x.role !== 'part'), (x) => x.look, deed),
  };
  return { roles: out, order: { pairs, wrong, worst: worst.slice(0, 6) }, byLook, views };
}

// How far apart two colours stand, by WCAG 2's relative luminance: the contrast ratio, 1 to 21. null for a colour
// that is not written as #rgb, #rrggbb or #rrggbbaa.
export const lum = (hex) => {
  const m = /^#([0-9a-f]{3,8})$/i.exec(hex ?? ''); if (!m) return null;
  const h = m[1].length <= 4 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const ch = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return x == null || y == null ? null : (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// A tidier sheet (section 33). A role's look carried by STYLE pieces or more is a style of the role (three is ours: the
// fewest that make a run); a look carried by fewer is held against the styles, and either folds into one (it drifted)
// or is kept (it was chosen). One signal cannot tell the two apart; several together can (docs/PRINCIPLES.md: plumber
// decides like an expert, from many signals, and a weak decision gets more signals, never a shrug). Each fold and each
// keep says which signals decided it.
//
// It folds when every part that differs is a drift, and it is then a slip or a drift:
//   a slip     the eye cannot tell it from the style at all (`differs` finds nothing: a size within 3%, a colour
//              under one JND); it folds however many pieces carry it (`slip` on the look, from `roles`)
//   a drift    drawn once or twice, beside a style of its role (for plain text, of any plain role) on a ground like
//              its own (grounds are told apart at 3:1, WCAG 2, 1.4.11), and every difference is one of size, weight or
//              colour that falls on the style's level of the page: of the levels the page's own styles keep, the
//              style's is the nearest, and the look is nearer it than half the page's step from it to the next
//              level. A colour also stays in its class: a grey drifts among greys and a hue among hues. A grey within
//              the span of the page's greys falls on the nearest. (The levels: sizes the eye tells apart, at 3%;
//              weights as written; colours one JND apart, in OKLab.)
// It is kept when any of these holds:
//   meaning    it differs in a part that says something: a typeface (mono against sans is another voice), an
//              underline (on a link, what makes it a link), capitals, a slant, a box or a mark of its own, a
//              gradient, or a selected or current state (drawn apart on purpose)
//   a level    its size, weight or colour is nearer another level the page keeps than the style's, or as near, or
//              past every level by more than half a step: a level of its own, not a drift. A grey against a hue
//              (an accent, a status) is another class, and is kept
//   a style    STYLE pieces or more carry it the same way: it repeats, so it was meant
//   no ground  no style of its role is drawn on a ground like its own
// (Found by use, twice. Folds of any one or two changes, written into a real app, turned a lede into a heading, took a
// link's underline, greyed an accent and made a selected tab look unselected. Folding only slips then folded nothing
// on any page, where an app written by a model draws its small text 24 ways.)
//   folds(list, STYLE) → [{ role, pieces, text, from, to, main, into, style, why, ground, slip, signals, reason, near }]
//     to         the look it would take, or null when it is kept; `why`: null (it folds), 'choice' or 'ground'
//     into       the role it goes to (its own, or for plain text another plain text role); style: which of that role's
//                styles, 0 its token, 1 its second, …
//     signals    for a fold, the signals that decided it, in words; `reason` for a keep
//     slip       true when the eye cannot tell the look from the style
export const PARTS = ['typeface', 'size', 'weight', 'colour', 'underline', 'case', 'slant', 'box', 'strength', 'mark', 'gradient', 'state'];
const MEANING = { 0: 'another typeface', 4: 'an underline', 5: 'another case', 6: 'a slant', 7: 'a box of its own', 9: 'a mark beside it', 10: 'a gradient', 11: 'a selected or current state' };
// a colour as it shows, in OKLab, and whether it is a grey: under two JNDs from the grey of its lightness (ours: twice
// the smallest difference a person can tell, so that a grey a hair warm is still a grey)
const seenInk = (l) => { const p = (l.look ?? '').split('|'), st = /^s\d+$/.test(p[8] ?? '') ? Number(p[8].slice(1)) / 20 : 1, c = shows(p[3], l.ground ?? '#ffffff', st); return c ? oklab(c) : null; };
const grey = (c) => Math.hypot(c[1], c[2]) < 2 * JND_OK;
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function folds(list, STYLE = 3) {
  const out = [], stylesOf = (r) => r.looks.map((l, k) => ({ l, k, role: r.name })).filter(({ l, k }) => !k || (l.style ?? (l.pieces >= STYLE && !r.looks.slice(0, k).some((m) => m.look === l.slip))));
  const texts = list.filter((r) => r.looks?.length && r.kind !== 'box' && r.kind !== 'picture'), plainStyles = texts.filter((r) => r.kind === 'text').flatMap(stylesOf);
  // The levels a look is held against: those of the styles it could fold into (its role's, or every plain role's for
  // plain text), so that a size another role keeps for its own job is no rival. Where those styles keep one level
  // only, the page's step from it (to any style of any role) bounds how far a drift may go. Sizes the eye tells
  // apart, weights as written, colours one JND apart. The span of the page's greys is read from every look of text.
  const px = (v) => `${Math.round(v * 100) / 100}px`;
  const levelsOf = (looks) => {
    const sizes = []; for (const v of looks.map((l) => l.size).filter((v) => v > 0).sort((a, b) => a - b)) if (!sizes.length || v / sizes[sizes.length - 1] - 1 > LENGTH) sizes.push(v);
    const inks = []; for (const l of looks) { const c = seenInk(l); if (c && !inks.some((x) => dE(x.c, c) < JND_OK)) inks.push({ c, hex: (l.look ?? '').split('|')[3] }); }
    return { sizes, weights: [...new Set(looks.map((l) => l.weight).filter((v) => v > 0))].sort((a, b) => a - b), inks };
  };
  // the page's step is read from its main levels, the look each role is drawn with most: the levels it was built on,
  // not every look that happens to repeat
  // and the page's hierarchy: the levels that do distinct jobs, its headings and its body. A size or weight another of
  // these keeps is a level; one only the page's other text uses is not, since a page drawn many ways (as a model
  // draws it) makes levels of its own drift
  const page = levelsOf(texts.map((r) => r.looks[0])), hier = levelsOf(texts.filter((r) => r.kind === 'heading' || /^(Body|Main text)$/.test(r.name)).map((r) => r.looks[0])), greys = texts.flatMap((r) => r.looks).map(seenInk).filter((c) => c && grey(c)).map((c) => c[0]);
  // does `v` fall on the style's level `t`, among the `levels` of its styles (and the page's, for the step), by the
  // distance `d`? → null when it does, else why not, in words
  const onLevel = (v, t, levels, pageLevels, d, say) => {
    const others = levels.filter((x) => d(x, t) > 1e-9), rival = others.filter((x) => d(v, x) <= d(v, t)).sort((a, b) => d(v, a) - d(v, b))[0];
    if (rival !== undefined) return `${say(v)} is ${d(v, rival) < d(v, t) ? 'nearer' : 'as near'} the page's ${say(rival)} ${d(v, rival) < d(v, t) ? 'than' : 'as'} its style's ${say(t)}: another level`;
    // the page's step: the middle of the steps between its main levels, side by side (the median, so that two levels
    // a model set a pixel apart do not make every step look small)
    const sorted = [...new Set(pageLevels)].sort((x, y) => x - y), gaps = sorted.slice(1).map((x, k) => d(x, sorted[k])).sort((x, y) => x - y), step = gaps.length ? gaps[gaps.length >> 1] : null;
    if (step === null) return `the page keeps no other ${say === px ? 'size' : 'weight'}, so nothing tells a drift from a level`;
    return d(v, t) < step / 2 ? null : `${say(v)} is more than half the page's step from its style's ${say(t)}: a level of its own`;
  };
  const steps = (h, p) => (h.length > 1 ? h : p);
  // rivals are the hierarchy's levels; the step is the page's own, between the levels its roles are mainly drawn at
  const sizeOff = (v, t) => onLevel(v, t, [...hier.sizes.filter((x) => Math.abs(Math.log(x / t)) > Math.log(1 + LENGTH)), t], steps(page.sizes, hier.sizes), (a, b) => Math.abs(Math.log(a / b)), px);
  // Within one role, a weight one step from the role's own (500 beside 600, as a model writes font-medium beside
  // font-semibold) is drift toward the role's look; across roles a weight is a level the hierarchy keeps or not
  const weightOff = (v, t, same) => (same && Math.abs(v - t) <= 100 ? null : onLevel(v, t, [...hier.weights.filter((x) => x !== t), t], steps(hier.weights, page.weights), (a, b) => Math.abs(a - b), (w) => `weight ${w}`));
  const inkOff = (m, l, L) => {
    const a = seenInk(l), b = seenInk(m); if (!a || !b) return 'a colour that cannot be read';
    if (grey(a) !== grey(b)) return grey(b) ? 'a hue where its style is grey: an accent or a status, not a drift' : 'grey where its style has a hue';
    // Text greys are levels of emphasis, and WCAG 2.2 draws three lines between them: 3:1 (large text, and parts of an
    // interface, 1.4.3 and 1.4.11), 4.5:1 (text, 1.4.3) and 7:1 (enhanced, 1.4.6). Without the last, a secondary grey at
    // 6:1 would fold into black at 19:1 (found by use). A grey across a line from its style's is another level
    // (faint against muted); folding within a band also never takes text under a line it met. Two greys in one band
    // are one level of emphasis said twice; which grey it takes is the nearest of its styles (the order of `near`).
    const band = (c) => (c == null ? null : c >= 7 ? 3 : c >= 4.5 ? 2 : c >= 3 ? 1 : 0);
    if (band(l.contrast) != null && band(m.contrast) != null && band(l.contrast) !== band(m.contrast)) return `${grey(a) ? 'a grey' : 'a hue'} at ${l.contrast}:1 where its style is at ${m.contrast}:1, across a line WCAG draws (3, 4.5 or 7 to 1): another level of emphasis`;
    if (grey(a) && band(l.contrast) != null) return null;
    const rival = L.inks.filter((x) => dE(x.c, b) >= JND_OK && grey(x.c) === grey(a) && dE(a, x.c) < dE(a, b))[0];
    if (rival) return `its colour is nearer its role's ${rival.hex} than its style's`;
    if (grey(a) && greys.length > 1 && a[0] >= Math.min(...greys) - JND_OK && a[0] <= Math.max(...greys) + JND_OK) return null; // a grey inside the page's greys
    const step = (L.inks.length > 1 ? L.inks : page.inks).filter((x) => dE(x.c, b) >= JND_OK).map((x) => dE(x.c, b));
    return step.length && dE(a, b) < Math.min(...step) / 2 ? null : 'its colour is more than half the page\'s step from its style\'s: a colour of its own';
  };
  // every part that differs is a drift on the style's level; or the first reason it is not
  const judge = (m, l, apart, L, same) => {
    for (const j of apart) if (MEANING[j]) return { reason: MEANING[j] };
    const signals = [];
    for (const j of apart) {
      const off = j === 1 ? sizeOff(l.size, m.size) : j === 2 ? weightOff(l.weight, m.weight, same) : j === 3 || j === 8 ? inkOff(m, l, L) : `its ${PARTS[j]}`;
      if (off) return { reason: off };
      signals.push(j === 1 ? `${px(l.size)} falls on its style's ${px(m.size)}` : j === 2 ? `weight ${l.weight} is one step from its role's ${m.weight}` : `a ${grey(seenInk(l)) ? 'grey' : 'hue'} of the same emphasis as its style's ${(m.look ?? '').split('|')[3]}${l.contrast && m.contrast ? ` (${l.contrast} and ${m.contrast} to 1)` : ''}`);
    }
    return { signals: [...new Set(signals)] };
  };
  for (const r of texts) {
    const own = stylesOf(r), styles = r.kind === 'text' ? plainStyles : own, L = levelsOf(styles.map((x) => x.l));
    for (const [k, l] of r.looks.entries()) {
      if (!k) continue;
      const base = { role: r.name, pieces: l.pieces, text: (l.text ?? '').slice(0, 24), from: l.look, main: r.looks[0].look, ground: l.ground };
      // a slip of one of its role's styles folds into that style, however many pieces carry it
      const from = own.find((x) => x.l.look === l.slip);
      if (from) { out.push({ ...base, to: from.l.look, into: r.name, style: own.indexOf(from), why: null, slip: true, signals: ['the eye cannot tell it from its style'] }); continue; }
      if (l.style ?? l.pieces >= STYLE) continue;
      // words inside a sentence are drawn against the sentence round them, not against the page's styles: set at
      // another size or typeface than their line, they would stand out of it (found by use: a bold name in a 13.5px
      // line was folded to 14px)
      if (l.inline) { out.push({ ...base, to: null, why: 'choice', reason: 'words inside a sentence, drawn against the sentence round them' }); continue; }
      // a label that heads a group of the things it names is a role of its own: folded into the items, it no longer
      // reads as their label (found by use: a section label over a sidebar's nav items took their size)
      if (l.heads) { out.push({ ...base, to: null, why: 'choice', reason: 'a label that heads the group of things below it' }); continue; }
      // the site's own name is its wordmark, a mark drawn its own way on purpose
      if (l.brand) { out.push({ ...base, to: null, why: 'choice', reason: "the site's name, drawn as its own mark" }); continue; }
      const alike = (a, b) => a === b || (contrast(a, b) ?? 1) < 3;
      // a style the page uses (STYLE pieces or more), or its own role's look most pieces have (the majority it drifted
      // from, in a role no look of which is drawn STYLE times), so that a look is never folded into another one-off
      // running text (sentences a person reads) and labels are two kinds of text, and one never folds into the other: a
      // lede is not a heading drawn smaller (found by use)
      const near = styles.filter(({ l: m, k: at, role }) => alike(m.ground, l.ground) && !!m.running === !!l.running && !m.heads && (m.pieces >= STYLE || (role === r.name && !at && m.pieces > l.pieces))).map(({ l: m, k: at, role }) => { const apart = differs(m, l); return { k: at, m, role, apart, ...judge(m, l, apart, L, role === r.name) }; })
        .sort((a, b) => Number(!a.signals) - Number(!b.signals) || (a.signals ? a.apart.length - b.apart.length || (dE(seenInk(a.m) ?? [0, 0, 0], seenInk(l) ?? [0, 0, 0]) - dE(seenInk(b.m) ?? [0, 0, 0], seenInk(l) ?? [0, 0, 0])) : 0) || Math.abs(Math.log((a.m.size || 1) / (l.size || 1))) - Math.abs(Math.log((b.m.size || 1) / (l.size || 1))) || a.apart.length - b.apart.length || b.m.pieces - a.m.pieces)[0];
      // running text among labels (or a label among running text) is kept for that, not for its ground
      if (!near && styles.some(({ l: m }) => alike(m.ground, l.ground) && !m.heads && m.pieces >= STYLE && !!m.running !== !!l.running)) { out.push({ ...base, to: null, why: 'choice', reason: l.running ? 'running text, where the styles of its role are labels' : 'a label, where the styles of its role are running text' }); continue; }
      if (!near) { out.push({ ...base, to: null, why: 'ground', reason: styles.some(({ l: m }) => alike(m.ground, l.ground)) ? `no style of its role is drawn ${STYLE} times or more on a ground like its own` : `drawn on ${l.ground}, where no style of its role is` }); continue; }
      const style = styles.filter((x) => x.role === near.role).findIndex((x) => x.k === near.k);
      if (!near.signals) { out.push({ ...base, to: null, why: 'choice', into: near.role, near: near.m.look, reason: near.reason }); continue; }
      const slip = !near.apart.length;
      out.push({ ...base, to: near.m.look, into: near.role, style, why: null, slip, signals: slip ? ['the eye cannot tell it from its style'] : [`drawn ${l.pieces === 1 ? 'once' : l.pieces === 2 ? 'twice' : `${l.pieces} times of the ${r.pieces} its role is drawn`} beside ${near.m.pieces >= STYLE ? `a style of ${near.m.pieces}` : `its role's look most pieces have (${near.m.pieces})`}`, ...near.signals] });
    }
  }
  // Boxes, part by part (section 33's boxes). A box look's parts are read.js's: 1 fill, 2 outline (width and colour),
  // 3 corner, 4 shadow, 5 a picture. Some parts drift and some say something, and a box folds the parts that drift
  // while the others stay as drawn:
  //   drift     a corner (not round ends); a fill colour or an outline colour that stays a grey in the same WCAG band
  //             against white (3, 4.5 or 7 to 1), or that the eye cannot tell from the style's
  //   kept      having a fill or an outline or not (filled against outlined), an outline's width, a shadow (lifted or
  //             not), round ends, a picture; and a fill of another hue or band (a dark primary, an accent, a tonal
  //             light are three levels of emphasis, never one)
  // The style a box folds toward: a look of its role carried STYLE times or more, with a fill and an outline where it
  // has them; or, in a role no look of which is drawn STYLE times (a page's buttons, each drawn once), the role's
  // consensus, part by part: the corner, fill and outline most of its boxes are drawn with (ties go to the look most
  // pieces have). A corner folds into a style's only when it falls on that style's level among the role's corners
  // (as a size does, within half the page's step between the corners its box roles are mostly drawn with); into a
  // consensus, always, as the role agrees on one. `parts` on a box fold says which parts change, `kept` which do not
  // and why; `to` is a look of the role drawn with every changed part's new value, so the code can be read off it.
  const corner = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; }, ROUND = 999;
  const boxRoles = list.filter((r) => r.kind === 'box' && r.looks?.length), boxMains = [...new Set(boxRoles.map((r) => corner((r.looks[0].look ?? '').split('|')[3])).filter((v) => v != null && v > 0 && v < ROUND))];
  const lab = (hex) => { const c = shows(hex); return c ? oklab(c) : null; };
  const bandOf = (hex) => { const c = contrast((/#[0-9a-f]{6}/i.exec(hex ?? '') ?? [''])[0], '#ffffff'); return c == null ? null : c >= 7 ? 3 : c >= 4.5 ? 2 : c >= 3 ? 1 : 0; };
  // a surface is neutral only when its chroma is under one JND: tinted fills a page uses for status or tone (an
  // indigo-100, a red-100) sit at two or three, the same chroma as a grey text a model writes, so the text's
  // two-JND grey would call them grey (found by use: a light red badge folded into a light indigo one)
  const neutral = (c) => Math.hypot(c[1], c[2]) < JND_OK;
  // Light surfaces (under 3:1 against white) are tones, not ink: a grey-50 card on a white page is a tone chosen to
  // set it apart, so one only folds into another the eye cannot tell from it. A darker neutral fill folds within its band.
  const sameInk = (x, y) => { const a = lab(x), b = lab(y); if (!a || !b) return false; return dE(a, b) < JND_OK || (neutral(a) && neutral(b) && bandOf(x) === bandOf(y) && bandOf(x) > 0); };
  for (const r of boxRoles) {
    const looks = r.looks.map((l, k) => ({ l, k, q: (l.look ?? '').split('|') })), styled = looks.filter(({ l, k }) => k && l.pieces >= STYLE).length || r.looks[0].pieces >= STYLE;
    const corners = [...new Set(looks.filter(({ l, k }) => !k || l.pieces >= STYLE).map(({ q }) => corner(q[3])).filter((v) => v != null && v > 0 && v < ROUND))];
    // the consensus, part by part: the value most pieces are drawn with
    // (a consensus is a value two boxes or more share: one box drawn one way is no agreement)
    const mode = (j, any) => { const n = new Map(); for (const { l, q } of looks) n.set(q[j], (n.get(q[j]) ?? 0) + l.pieces); const best = Math.max(...n.values()); return best < 2 && !any ? undefined : [...n].filter(([, c]) => c === best).map(([v]) => v).sort((x, y) => (x === looks[0].q[j] ? -1 : y === looks[0].q[j] ? 1 : 0))[0]; };
    const consensus = styled ? null : [null, mode(1), mode(2), mode(3)], filled = styled ? null : [!!mode(1, true), !!mode(2, true)];
    for (const { l, k, q } of looks) {
      if (!k && styled) continue;
      if (styled && l.pieces >= STYLE) continue;
      const base = { role: r.name, pieces: l.pieces, text: l.words ?? '', from: l.look, main: r.looks[0].look, ground: null, kind: 'box' };
      // what it is held against: a style with its fill and outline (or none), or the consensus
      const wants = (p) => {
        const parts = [], kept = [], signals = [];
        if (p[4] !== q[4] && p[4] != null) kept.push(q[4] ? 'its shadow, which lifts it' : 'no shadow, where its style has one');
        if (q[5]) kept.push('a picture');
        if (p[1] && q[1] && p[1] !== q[1]) { if (sameInk(q[1], p[1])) { parts.push(1); signals.push(`its fill ${q[1]} is the same emphasis as ${p[1]}`); } else kept.push(`its fill ${q[1]}, another emphasis than ${p[1]}`); }
        if (p[2] && q[2] && p[2] !== q[2]) { const [wa, ca] = q[2].split(' '), [wb, cb] = p[2].split(' '); if (wa === wb && sameInk(ca, cb)) { parts.push(2); signals.push(`its outline ${ca} is the same grey as ${cb}`); } else kept.push(wa !== wb ? `an outline ${wa} wide, not ${wb}` : `an outline of another colour`); }
        if (p[3] !== undefined && p[3] !== q[3]) {
          const a = corner(q[3]), b = corner(p[3]), ends = (look) => /round ends/.test(looks.find((x) => x.l.look === look)?.l.words ?? '');
          // round ends and square corners are shapes, not corners of some size: a pill, a full-bleed band
          if (a == null || b == null || a >= ROUND || b >= ROUND || ends(l.look) || ends(p.join('|'))) kept.push('round ends, or corners where its style has round ends');
          else if (!a !== !b) kept.push(a ? 'rounded corners where its style is square' : 'square corners where its style is rounded');
          else if (Math.abs(a - b) > Math.max(0.5, Math.max(a, b) * LENGTH)) {
            const off = consensus ? null : onLevel(Math.max(a, 0.5), Math.max(b, 0.5), corners.map((x) => Math.max(x, 0.5)), boxMains.map((x) => Math.max(x, 0.5)), (x, y) => Math.abs(Math.log(x / y)), (v) => `a ${Math.round(v * 10) / 10}px corner`);
            if (off) kept.push(off); else { parts.push(3); signals.push(`a ${a}px corner ${consensus ? `where most of its role is drawn at ${b}px` : `falls on its style's ${b}px`}`); }
          }
        }
        return { parts, kept, signals };
      };
      let pick = null;
      if (consensus) {
        if (filled[0] !== !!q[1] || filled[1] !== !!q[2]) { out.push({ ...base, to: null, why: 'choice', into: r.name, reason: q[1] ? (q[2] ? 'filled and outlined, where most of its role is not' : 'filled, where most of its role is outlined or bare') : 'not filled, where most of its role is' }); continue; }
        const w = wants(consensus);
        // the look whose code carries every changed part's new value: a look of the role drawn with it
        const model = (parts) => looks.find(({ q: m }) => m !== q && parts.every((j) => consensus[j] !== undefined && m[j] === consensus[j]));
        let parts = w.parts, m = model(parts);
        if (!m && parts.includes(3)) { parts = [3]; m = model(parts); }
        if (m) pick = { m: m.l, at: m.k, ...w, parts, consensus: true };
        else if (!w.parts.length) { out.push({ ...base, to: null, why: 'choice', into: r.name, reason: w.kept.join('; ') || 'drawn as most of its role is' }); continue; }
      } else {
        const tries = looks.filter(({ l: m, k: at }) => (!at || m.pieces >= STYLE) && m !== l && !!(m.look ?? '').split('|')[1] === !!q[1] && !!(m.look ?? '').split('|')[2] === !!q[2]).map(({ l: m, k: at, q: p }) => ({ m, at, ...wants(p) }))
          .sort((x, y) => y.parts.length - x.parts.length || x.kept.length - y.kept.length || y.m.pieces - x.m.pieces);
        if (!tries.length) { out.push({ ...base, to: null, why: 'choice', into: r.name, reason: q[1] ? (q[2] ? 'filled and outlined, where no style of its role is both' : 'filled, where its role\'s styles are outlined or bare') : 'not filled, where its role\'s styles are' }); continue; }
        pick = tries[0];
      }
      if (!pick || !pick.parts.length) { out.push({ ...base, to: null, why: 'choice', into: r.name, reason: pick?.kept.join('; ') || 'nothing that drifts' }); continue; }
      out.push({ ...base, to: pick.m.look, into: r.name, style: pick.at, why: null, slip: false, parts: pick.parts, kept: pick.kept, signals: [`drawn ${l.pieces === 1 ? 'once' : l.pieces === 2 ? 'twice' : `${l.pieces} times`} ${pick.consensus ? `in a role no look of which is drawn ${STYLE} times; its consensus` : `beside a style of ${pick.m.pieces}`}`, ...pick.signals, ...(pick.kept.length ? [`kept: ${pick.kept.join('; ')}`] : [])] });
    }
  }
  return out.sort((a, b) => Number(!a.to) - Number(!b.to) || b.pieces - a.pieces);
}
