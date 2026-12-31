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

import { LENGTH, WORTH, repeats, slip as chanceSlip } from './chance.js';

// How sure a fold is (docs/PRINCIPLES.md: decide from many signals; where they do not agree, do not write it). Said in
// bits, the log odds that the look it leaves was meant to be the one it takes: the currency story.js prices every
// finding in (section 21.23). For it:
//   majority  log2((N + 1) / (n + 1)), N the pieces the page draws with what it takes and n with what it leaves:
//             Laplace's rule of succession, as chance.js `base` reads a page's own odds
//   own       + WORTH (Jeffreys' "substantial", 1.66 bits) when everything it takes is the page's own (a value its root
//             declares as a token, or its body's level, which is kept declared or not) and what it leaves is not
//   unseen    + 2 WORTH (Jeffreys' "strong") when the eye cannot tell the two apart: nothing a person sees is lost
// Against it, each said in words: what it leaves is the page's own and what it takes is not; it sits between two
// levels as near one as the other and nothing says which; and any other doubt the decision raised.
//   odds({ n, N, takes, leaves, unseen, against }) → { bits, sure, for: [words], against: [words] }
// `sure` is chance.js `slip` of the bits. The site's write (src/shape-site.ts) writes a fold only when its bits reach
// SURE and nothing speaks against it; the rest it proposes on its proof page, not written. *The bar is Jeffreys'
// "substantial" odds of about three to one, with every doubt a veto: ours, set so that fewer, surer writes win.*
export const SURE = WORTH;
export const odds = ({ n, N, takes = false, leaves = false, unseen = false, against = [] }) => {
  const r = (v) => Math.round(v * 100) / 100, why = [], no = [...against];
  const majority = Math.log2(((N ?? 0) + 1) / ((n ?? 1) + 1));
  why.push(`${N} ${N === 1 ? 'piece carries' : 'pieces carry'} what it takes, ${n} what it leaves: ${r(majority)} bits`);
  let bits = majority;
  if (takes && !leaves) { bits += WORTH; why.push(`it takes the page's own level, and leaves one the page does not declare: ${r(WORTH)} bits`); }
  if (leaves && !takes) no.push('what it leaves is the page\'s own token, and what it takes is not');
  if (unseen) { bits += 2 * WORTH; why.push(`the eye cannot tell the two apart: ${r(2 * WORTH)} bits`); }
  return { bits: r(bits), sure: r(chanceSlip(bits)), for: why, against: no };
};
// is the fold sure enough to write: its odds at the bar, and nothing against it
export const sure = (o) => !!o && o.bits >= SURE && !o.against.length;

const LINKS = new Set(['page', 'jump', 'leaves']);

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
// Running text: a piece long enough to be a sentence, or one that runs to three lines, so a page of short one-line
// paragraphs still has a body and a page of titles and labels does not. Wrapping once is not enough: a six-word
// tagline in a narrow column wraps once (found by the empirical run, on two portfolios).
// Long enough to be a sentence: longer than the longest heading a style guide allows. Adobe's Commerce admin style
// guide (headings and organization, read 2026-12-02): "stay within 50 characters, maximum"; KDE's HIG (text and
// labels, read) puts a control's limit at "Configure Keyboard Shortcuts", 29 characters. Words in English average 4.79
// letters (Norvig's count over the Google Books 1-grams, 743 billion words, norvig.com/mayzner.html, read), so 50
// characters hold 50 / 5.79 = 8.6 words with their spaces, and a piece of 9 words or more is longer than any heading
// or label those guides allow: it is a sentence. (It was eight, ours. Plain-language guides give averages of 15 to 20
// words a sentence and no floor, Flesch's "How to Write Plain English" among them, re-read: its scores combine sentence
// and word length and draw no line between a label and a sentence.) The page's own split was tried (2026-12-02): its
// blocks of plain text by word count, in logs, cut in two by Fisher's natural breaks (`breaks`). On 20 pages it put
// the bar at 3 words on two, and at 21 and 24 on two others: a page's word counts have three modes (labels, one-line
// sentences, paragraphs), and a cut in two lands in either gap.
export const SENTENCE = Math.ceil(50 / (4.79 + 1));
const RUNS = 3;
// Running text is read at reading size. Butterick's Practical Typography (point size): body text on the web is 15 to
// 25px. A browser draws its top heading at 2em, 32px; text that large or larger is display text, however many words
// it has (found by the empirical run: a ten-word statement at 75px was named the body)
const DISPLAY = 32;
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
// size of the words beside it: Material Symbols come in optical sizes of 20 to 48dp beside body text of 14 and 16
// (Google's Material Symbols guide, read), so a picture up to three times the body's size is an Icon. A square picture
// with round ends larger than twice the body is an Avatar first, the way people's faces are shown (a 40px face beside
// 16px text). Any other is a Picture.
//   pictures: [{ w, h, round, press }]  round: its corners are at least half its side; press: it can be pressed
const pictureName = (p, body) => (p.round && Math.abs(Math.log(p.w / p.h)) < Math.log(1 + 1 / 60) && Math.max(p.w, p.h) > 2 * body ? 'Avatar' : Math.max(p.w, p.h) <= 3 * body ? 'Icon' : 'Picture');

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
  const runs = (t) => t.size < DISPLAY && ((t.lines ?? 1) >= RUNS || (t.words ?? 0) >= SENTENCE);
  const looks = new Map();
  for (const t of texts) { if (!t.look) continue; (looks.get(t.look) ?? looks.set(t.look, []).get(t.look)).push(t); }
  const most = (list, key) => { const c = new Map(); for (const x of list) c.set(key(x), (c.get(key(x)) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const mid = (xs) => { const v = xs.filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
  const sets = [...looks].map(([look, list]) => ({ look, list, role: most(list, (t) => t.role), level: most(list.filter((t) => t.level), (t) => t.level) ?? 0, size: list[0].size, weight: list[0].weight, leading: mid(list.map((t) => t.leading)), tracking: mid(list.map((t) => t.tracking)), ground: most(list, (t) => t.ground),
    words: list.reduce((n, t) => n + (t.words ?? 0), 0), read: list.reduce((n, t) => n + (runs(t) ? t.words ?? 0 : 0), 0),
    contrast: mid(list.map((t) => t.contrast)), faint: list.filter((t) => !t.inactive && t.contrast != null && t.contrast < needs(t)).length, inactive: list.every((t) => t.inactive), chosen: list.some((t) => t.chosen), inline: list.filter((t) => t.inline).length * 2 > list.length, heads: list.filter((t) => t.heads).length * 2 > list.length, lede: list.filter((t) => t.lede).length * 2 > list.length, brand: list.every((t) => t.brand), pill: list.every((t) => t.pill), menu: most(list, (t) => t.menu ?? null) ?? null, running: list.filter(runs).length * 2 > list.length, sentences: list.filter(runs).length, needs: needs(list[0]) }));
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
    return { name, kind, look: s.look, size: s.size, weight: s.weight, leading: s.leading, tracking: s.tracking, pieces: s.list.length, words: s.words, level: s.level, text: (s.list.filter(runs).reduce((a, t) => (!a || (t.words ?? 0) > (a.words ?? 0) ? t : a), null) ?? s.list[0]).text, ground: s.ground, contrast: s.contrast, faint: s.faint, needs: s.needs, inactive: s.inactive, chosen: s.chosen, running: s.running, sentences: s.sentences, inline: s.inline, heads: s.heads, lede: s.lede, brand: s.brand, pill: s.pill, menu: s.menu };
  });
  // a role is a name; several looks can carry one name, and that is said with it
  const byName = new Map(); for (const r of named) (byName.get(r.name) ?? byName.set(r.name, []).get(r.name)).push(r);
  const rank = (r) => (r.kind === 'heading' ? r.level : /^(Body|Main text)$/.test(r.name) ? 10 : r.kind === 'text' ? 11 : r.kind === 'link' ? 12 : 13);
  // A look of a role that the eye cannot tell from a look of it more pieces have is a slip of that look: `slip` is the
  // look it slipped from. It is not a style of its own however many pieces carry it (section 33, `folds`).
  const slips = (looks) => { looks.forEach((l, k) => { const from = looks.slice(0, k).find((m) => !m.slip && !differs(m, l).length); if (from) l.slip = from.look; }); return styled(looks, textRate); };
  // Which looks are styles of the role, each to be a token: its first (the look most pieces have), and any other that
  // more pieces carry than the page's own slips would make (chance.js `repeats`, the Helmholtz test: a look a page
  // draws three times out of seventy-five, on a page that draws one piece in eight a way of its own, is drift that
  // happens to repeat, as a model writes it; three times out of nine on a tidy page is a style). The page's slip rate
  // is the share of its pieces drawn a way no other piece is, off the look their role is mostly drawn in (`rate`): a
  // role's only look is the role, not a slip (a page's one heading, its wordmark). Counting every one-off look, a small
  // page of one-off titles read as one that slips one piece in five, and a label repeated in each of seven rows of an
  // issue list was no style (found by the empirical run, on crafting-ui's sloppy issues page). A slip is never a style. `style` on each look
  // says it, and `held` whether the look repeats past the page's slips at all (a first look can be the role's only
  // one and still be drawn once); run.js and `folds` read them.
  // roles: [[pieces of each look]] → the chance one piece slips, by the rule of succession
  const rate = (roles) => { const n = roles.flat().reduce((t, k) => t + k, 0), off = roles.reduce((t, r) => t + [...r].sort((a, b) => b - a).slice(1).filter((k) => k === 1).length, 0); return (off + 1) / (n + 2); };
  const textRate = rate([...byName.values()].map((list) => list.map((r) => r.pieces)));
  const styled = (looks, r) => { const all = looks.reduce((n, l) => n + l.pieces, 0); looks.forEach((l, k) => { l.held = repeats(l.pieces, all, r, Math.max(1, looks.length - 1)); l.style = !k || (!l.slip && l.held); }); return looks; };
  const out = [...byName].map(([name, list]) => { list.sort((a, b) => b.pieces - a.pieces); return { name, kind: list[0].kind, level: list[0].level, size: list[0].size, weight: list[0].weight, pieces: list.reduce((n, r) => n + r.pieces, 0), words: list.reduce((n, r) => n + r.words, 0), faint: list.reduce((n, r) => n + (r.faint ?? 0), 0), looks: slips(list.map((r) => ({ look: r.look, size: r.size, weight: r.weight, leading: r.leading, tracking: r.tracking, pieces: r.pieces, text: r.text, ground: r.ground, contrast: r.contrast, faint: r.faint, needs: r.needs, inactive: r.inactive, chosen: r.chosen, running: r.running, sentences: r.sentences, inline: r.inline, heads: r.heads, lede: r.lede, brand: r.brand, pill: r.pill, menu: r.menu }))) }; })
    .sort((a, b) => rank(a) - rank(b) || louder(a, b));
  // the boxes, by look, each look named
  const boxLooks = new Map(); for (const b of boxes) { if (!b.look || b.role === 'part') continue; (boxLooks.get(b.look) ?? boxLooks.set(b.look, []).get(b.look)).push(b); }
  const boxRoles = new Map();
  for (const [look, list] of boxLooks) { const name = boxName({ look, field: most(list, (b) => !!b.field), chosen: most(list, (b) => !!b.chosen), choice: most(list, (b) => !!b.choice), role: most(list, (b) => b.role), inner: most(list, (b) => Math.min(b.inner, 2)) }); (boxRoles.get(name) ?? boxRoles.set(name, []).get(name)).push({ look, pieces: list.length, words: list[0].words }); }
  const boxRate = rate([...boxRoles.values()].map((list) => list.map((x) => x.pieces)));
  for (const [name, list] of boxRoles) { list.sort((a, b) => b.pieces - a.pieces); out.push({ name, kind: 'box', level: 0, size: 0, weight: 0, pieces: list.reduce((n, x) => n + x.pieces, 0), words: 0, drawn: list[0].words, looks: styled(list.map((x) => ({ look: x.look, pieces: x.pieces, words: x.words })), boxRate) }); }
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

// A tidier sheet (section 33). A role's look that more pieces carry than the page's own slips would make is a style of
// the role (`styled` in `roles`, chance.js `repeats`); a look carried by fewer is held against the styles, and either folds into one (it drifted)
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
//   a style    more pieces carry it the same way than the page's slips would make: it repeats, so it was meant
//   no ground  no style of its role is drawn on a ground like its own
// (Found by use, twice. Folds of any one or two changes, written into a real app, turned a lede into a heading, took a
// link's underline, greyed an accent and made a selected tab look unselected. Folding only slips then folded nothing
// on any page, where an app written by a model draws its small text 24 ways.)
//   folds(list) → [{ role, pieces, text, from, to, main, into, style, why, ground, slip, signals, reason, near }]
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
// A grey is an ink whose OKLab chroma is under 0.05: the greys of Tailwind v4's theme reach 0.046 (slate), gray, mauve
// and olive 0.031 to 0.034 (tailwindcss v4 theme.css, read), and the nearest hues sit well above it.
export const GREY_C = 0.05;
// Two greys in one WCAG band are two levels of emphasis when they sit as far apart in OKLab lightness as the nearest
// two text levels a design system documents in one band; a fold never moves a grey that far. The text levels, read
// first-hand on 2026-12-02 from each system's token source:
//   Primer       fgColor.default #1f2328 ("primary content and headings"), fgColor.muted #59636e ("secondary content")
//                (primer/primitives, src/tokens/functional/color/fgColor.json5 and base/color/light/light.json5)
//   Atlassian    color.text #292A2E, color.text.subtle #505258 (secondary text), color.text.subtlest #6B6E76
//                (tertiary text) (@atlaskit/tokens, dist/esm/artifacts/themes/atlassian-light.js)
//   Radix        slate-12 #1c2024 "high-contrast text", slate-11 #60646c "low-contrast text"; gray-12 #202020,
//                gray-11 #646464 (@radix-ui/colors slate.css, gray.css)
//   Material 3   on-surface = neutral10 #1d1b20, on-surface-variant = neutral-variant30 #49454f (@material/web tokens
//                v0_192, _md-sys-color.scss and _md-ref-palette.scss)
// On white, the pairs that share a band (7:1 and over, as `tier` below draws them) are Atlassian's text and subtle
// (14.3:1 and 7.8:1, 0.153 apart in OKLab L) and Material's on-surface and its variant (17.1:1 and 9.3:1, 0.172 apart);
// every other neighbouring pair crosses a band, which the band rule already keeps apart (Primer's 15.8:1 and 6.1:1,
// Atlassian's subtle and subtlest at 7.8:1 and 5.1:1). So the line is the nearer of the two, computed here from the
// hex values (0.153). It was 0.2, ours, from Tailwind's ramp: that let a fold merge Atlassian's primary and secondary
// text. Found by use: on a dark page a 7.7:1 grey and 21:1 white were one band of WCAG's.
export const EMPHASIS_L = (() => {
  const L = (hex) => oklab(rgb(hex))[0], band = (hex) => { const c = contrast(hex, '#ffffff'); return c >= 7 ? 3 : c >= 4.5 ? 2 : c >= 3 ? 1 : 0; };
  const systems = [['#1f2328', '#59636e'], ['#292a2e', '#505258', '#6b6e76'], ['#1c2024', '#60646c'], ['#202020', '#646464'], ['#1d1b20', '#49454f']];
  return Math.min(...systems.flatMap((s) => s.slice(1).map((h, k) => (band(h) === band(s[k]) ? Math.abs(L(h) - L(s[k])) : Infinity))));
})();
// Near white the eye has little chroma to go on and a tint has little to give: a badge's #ffe2e2 is under 0.05 and is
// plainly red. So past a lightness of 0.8 chroma is held against what is left up to white, a quarter of it: the slate and
// zinc greys sit under 0.2 there, red, blue and amber tints over 0.35. *Ours, from Tailwind's ramps.* Found by use,
// 2026-12-29: the red badge was told to turn grey. `c` is an OKLab colour, [L, a, b].
export const greyish = (c) => { const C = Math.hypot(c[1], c[2]); return C < GREY_C && !(c[0] > 0.8 && c[0] < 0.995 && C / (1 - c[0]) > 0.25); };
const grey = greyish;
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function folds(list) {
  // a look's `style` and `held` are set by `roles`; a list made elsewhere without them takes its first look only
  const out = [], stylesOf = (r) => r.looks.map((l, k) => ({ l, k, role: r.name })).filter(({ l, k }) => !k || l.style);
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
  // the page's own values (`odds`): a value its root declares as a token, or its body's level, kept declared or not
  const bodyL = texts.find((r) => /^(Body|Main text)$/.test(r.name))?.looks[0];
  const ownSize = (l) => !!l.sizeToken || (!!bodyL && Math.abs(Math.log(l.size / bodyL.size)) <= Math.log(1 + LENGTH));
  const ownWeight = (l) => !!l.weightToken;
  const ownInk = (l) => { if (l.inkToken) return true; if (!bodyL) return false; const a = seenInk(l), b = seenInk(bodyL); return !!a && !!b && dE(a, b) < JND_OK; };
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
    if (grey(a) && grey(b) && Math.abs(a[0] - b[0]) >= EMPHASIS_L) return `a grey ${Math.round(Math.abs(a[0] - b[0]) * 100)} points of lightness from its style's: a muted ink and a primary one are two levels of emphasis`;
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
      if (from) { out.push({ ...base, to: from.l.look, into: r.name, style: own.indexOf(from), why: null, slip: true, signals: ['the eye cannot tell it from its style'], odds: odds({ n: l.pieces, N: from.l.pieces, unseen: true }) }); continue; }
      if (l.style) continue;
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
      // a style the page uses (more pieces than its slips would make: `held`), or its own role's look most pieces have
      // (the majority it drifted from, in a role no look of which repeats so), so that a look is never folded into another one-off
      // running text (sentences a person reads) and labels are two kinds of text, and one never folds into the other: a
      // lede is not a heading drawn smaller (found by use)
      const near = styles.filter(({ l: m, k: at, role }) => alike(m.ground, l.ground) && !!m.running === !!l.running && !m.heads && (m.held || (role === r.name && !at && m.pieces > l.pieces))).map(({ l: m, k: at, role }) => { const apart = differs(m, l); return { k: at, m, role, apart, ...judge(m, l, apart, L, role === r.name) }; })
        .sort((a, b) => Number(!a.signals) - Number(!b.signals) || (a.signals ? a.apart.length - b.apart.length || (dE(seenInk(a.m) ?? [0, 0, 0], seenInk(l) ?? [0, 0, 0]) - dE(seenInk(b.m) ?? [0, 0, 0], seenInk(l) ?? [0, 0, 0])) : 0) || Math.abs(Math.log((a.m.size || 1) / (l.size || 1))) - Math.abs(Math.log((b.m.size || 1) / (l.size || 1))) || a.apart.length - b.apart.length || b.m.pieces - a.m.pieces)[0];
      // running text among labels (or a label among running text) is kept for that, not for its ground
      if (!near && styles.some(({ l: m }) => alike(m.ground, l.ground) && !m.heads && m.held && !!m.running !== !!l.running)) { out.push({ ...base, to: null, why: 'choice', reason: l.running ? 'running text, where the styles of its role are labels' : 'a label, where the styles of its role are running text' }); continue; }
      if (!near) { out.push({ ...base, to: null, why: 'ground', reason: styles.some(({ l: m }) => alike(m.ground, l.ground)) ? 'no style of its role is drawn more often than the page\'s slips would make, on a ground like its own' : `drawn on ${l.ground}, where no style of its role is` }); continue; }
      const style = styles.filter((x) => x.role === near.role).findIndex((x) => x.k === near.k);
      if (!near.signals) { out.push({ ...base, to: null, why: 'choice', into: near.role, near: near.m.look, reason: near.reason }); continue; }
      const slip = !near.apart.length, m = near.m, sized = near.apart.includes(1);
      // Running text at its own size beside the body is a second reading size when it says so: a note or a caption a
      // minor second or more under the body (`NOTE`; a type scale keeps more than one size for reading: Material 3 has
      // three body sizes, and Tailwind Typography sets a figure's caption smaller than its prose, both from memory and
      // not re-read), and a lede, the sentence that opens what a heading heads, set above it. Folded into the body, either stops saying what it is (found by use,
      // on crafting-ui: a panel of eye tests at 15px beside 16px prose, and a lede at 17px under its heading).
      if (sized && noted(l, bodyL?.size) && m.size > l.size) { out.push({ ...base, to: null, why: 'choice', into: near.role, near: m.look, reason: 'running text a minor second or more under the body: a note or a caption, a second size for reading' }); continue; }
      if (sized && l.running && l.lede && bodyL && l.size > bodyL.size * (1 + LENGTH)) { out.push({ ...base, to: null, why: 'choice', into: near.role, near: m.look, reason: 'running text that opens what a heading heads, set larger than the body: a lede' }); continue; }
      const parts = near.apart.filter((j) => j === 1 || j === 2 || j === 3 || j === 8);
      const takes = parts.length > 0 && parts.every((j) => (j === 1 ? ownSize(m) : j === 2 ? ownWeight(m) : ownInk(m)));
      const leaves = parts.some((j) => (j === 1 ? !!l.sizeToken : j === 2 ? !!l.weightToken : !!l.inkToken));
      // a size as near another of the page's levels as the one it takes, by what the eye can tell, was aimed at neither
      const between = sized ? hier.sizes.filter((x) => Math.abs(Math.log(x / m.size)) > Math.log(1 + LENGTH) && Math.abs(Math.log(l.size / x)) <= Math.abs(Math.log(l.size / m.size)) + Math.log(1 + LENGTH)) : [];
      out.push({ ...base, to: m.look, into: near.role, style, why: null, slip, signals: slip ? ['the eye cannot tell it from its style'] : [`drawn ${l.pieces === 1 ? 'once' : l.pieces === 2 ? 'twice' : `${l.pieces} times of the ${r.pieces} its role is drawn`} beside ${m.held ? `a style of ${m.pieces}` : `its role's look most pieces have (${m.pieces})`}`, ...near.signals],
        odds: odds({ n: l.pieces, N: m.pieces, takes, leaves, unseen: slip, against: between.length ? [`${px(l.size)} sits between the page's ${px(between[0])} and ${px(m.size)}, as near one as the eye can tell`] : [] }) });
    }
  }
  // The page's levels against the jobs its small text does (below, `levelFolds`): a look it moves takes that decision
  // in place of the one above; a look it leaves on its levels is never moved off them by a fold above
  const { moves, still } = levelFolds(texts);
  for (const d of moves) { const k = out.findIndex((o) => o.from === d.from); if (k >= 0) out[k] = d; else out.push(d); }
  for (const [look, x] of still) {
    const k = out.findIndex((o) => o.from === look && o.to); if (k < 0) continue;
    const p = look.split('|'), q = out[k].to.split('|'), sa = parseFloat(p[1]), sb = parseFloat(q[1]);
    const moved = (x.size && sa > 0 && sb > 0 && Math.abs(Math.log(sa / sb)) > Math.log(1 + LENGTH)) || (x.weight && p[2] !== q[2]) || (x.ink && (jnds(p[3], q[3], x.ground ?? '#ffffff') ?? 0) >= 1);
    if (moved) out[k] = { ...out[k], to: null, why: 'choice', slip: false, signals: [], reason: `it is drawn at the levels its job takes on this page (${x.said}); the style it is nearest would move it off them` };
  }
  // Boxes, part by part (section 33's boxes). A box look's parts are read.js's: 1 fill, 2 outline (width and colour),
  // 3 corner, 4 shadow, 5 a picture. Some parts drift and some say something, and a box folds the parts that drift
  // while the others stay as drawn:
  //   drift     a corner (not round ends); a fill colour or an outline colour that stays a grey in the same WCAG band
  //             against white (3, 4.5 or 7 to 1), or that the eye cannot tell from the style's
  //   kept      having a fill or an outline or not (filled against outlined), an outline's width, a shadow (lifted or
  //             not), round ends, a picture; and a fill of another hue or band (a dark primary, an accent, a tonal
  //             light are three levels of emphasis, never one)
  // The style a box folds toward: its role's first look, or a look of its role that is a style (more boxes than the
  // page's slips would make), with a fill and an outline where it has them; or, in a role every look of which is drawn
  // once (a page's buttons, each drawn its own way: nothing repeats, so no look is the role's), the role's
  // consensus, part by part: the corner, fill and outline most of its boxes are drawn with (ties go to the look most
  // pieces have). A corner folds into a style's only when it falls on that style's level among the role's corners
  // (as a size does, within half the page's step between the corners its box roles are mostly drawn with); into a
  // consensus, always, as the role agrees on one. `parts` on a box fold says which parts change, `kept` which do not
  // and why; `to` is a look of the role drawn with every changed part's new value, so the code can be read off it.
  const corner = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; }, ROUND = 999;
  // A corner the page declares for this kind of box is its own for it: the token's name says the job (a button's
  // `--radius-control`). A token named for another job (`--radius-tag` on a button) is the page's, but not this box's.
  const CORNER_JOB = [[/^Button|^Card you can press/, /control|button|btn|action/], [/^Field/, /field|input|control/], [/^Choice/, /chip|tag|pill|badge|choice|toggle|control/], [/^Panel|^Card/, /card|panel|surface|container|sheet/]];
  const forJob = (role, token) => !!token && CORNER_JOB.some(([r, t]) => r.test(role) && t.test(token));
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
    const looks = r.looks.map((l, k) => ({ l, k, q: (l.look ?? '').split('|') })), styled = looks.some(({ l }) => l.pieces >= 2);
    const corners = [...new Set(looks.filter(({ l, k }) => !k || l.style).map(({ q }) => corner(q[3])).filter((v) => v != null && v > 0 && v < ROUND))];
    // the consensus, part by part: the value most pieces are drawn with
    // (a consensus is a value two boxes or more share: one box drawn one way is no agreement)
    const mode = (j, any) => { const n = new Map(); for (const { l, q } of looks) n.set(q[j], (n.get(q[j]) ?? 0) + l.pieces); const best = Math.max(...n.values()); return best < 2 && !any ? undefined : [...n].filter(([, c]) => c === best).map(([v]) => v).sort((x, y) => (x === looks[0].q[j] ? -1 : y === looks[0].q[j] ? 1 : 0))[0]; };
    const consensus = styled ? null : [null, mode(1), mode(2), mode(3)], filled = styled ? null : [!!mode(1, true), !!mode(2, true)];
    for (const { l, k, q } of looks) {
      if (!k && styled) continue;
      if (styled && l.style) continue;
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
        const tries = looks.filter(({ l: m, k: at }) => (!at || m.style) && m !== l && !!(m.look ?? '').split('|')[1] === !!q[1] && !!(m.look ?? '').split('|')[2] === !!q[2]).map(({ l: m, k: at, q: p }) => ({ m, at, ...wants(p) }))
          .sort((x, y) => y.parts.length - x.parts.length || x.kept.length - y.kept.length || y.m.pieces - x.m.pieces);
        if (!tries.length) { out.push({ ...base, to: null, why: 'choice', into: r.name, reason: q[1] ? (q[2] ? 'filled and outlined, where no style of its role is both' : 'filled, where its role\'s styles are outlined or bare') : 'not filled, where its role\'s styles are' }); continue; }
        pick = tries[0];
      }
      if (!pick || !pick.parts.length) { out.push({ ...base, to: null, why: 'choice', into: r.name, reason: pick?.kept.join('; ') || 'nothing that drifts' }); continue; }
      // how many boxes carry what it takes: the style's, or those of its role drawn with each changed part's new value
      // (a corner is one of the page's palette of corners, counted on every box; a fill or an outline within its role)
      const want = (j) => (pick.consensus ? consensus[j] : (pick.m.look ?? '').split('|')[j]);
      const carry = Math.min(...pick.parts.map((j) => (j === 3 ? boxRoles.flatMap((x) => x.looks).filter((x) => Math.abs((corner((x.look ?? '').split('|')[3]) ?? -9) - corner(want(3))) < 0.5) : looks.filter(({ q: m }) => m[j] === want(j)).map(({ l: x }) => x)).reduce((t, x) => t + x.pieces, 0)));
      const boxOdds = odds({ n: l.pieces, N: carry, takes: pick.parts.every((j) => j === 3) && forJob(r.name, pick.m.cornerToken), leaves: pick.parts.includes(3) && forJob(r.name, l.cornerToken),
        // a fill or an outline under one noticeable step from the one it takes: nothing a person sees is lost
        unseen: pick.parts.every((j) => { if (j === 3) return false; const a = lab(q[j].split(' ').pop()), b = lab((want(j) ?? '').split(' ').pop()); return !!a && !!b && dE(a, b) < JND_OK; }) });
      out.push({ ...base, to: pick.m.look, into: r.name, style: pick.at, why: null, slip: false, parts: pick.parts, kept: pick.kept, odds: boxOdds, signals: [`drawn ${l.pieces === 1 ? 'once' : l.pieces === 2 ? 'twice' : `${l.pieces} times`} ${pick.consensus ? 'in a role every look of which is drawn once; its consensus' : `beside a style of ${pick.m.pieces}`}`, ...pick.signals, ...(pick.kept.length ? [`kept: ${pick.kept.join('; ')}`] : [])] });
    }
  }
  // One set, coloured apart: a tag set in the size and weight that other tags carry in other colours ("Low" in grey beside
  // "High" in red and "Medium" in amber) belongs to that set, however few carry its own colour. Changing its size or
  // weight would take it out of the set. (Found by use on the messy dashboard, 2026-12-29.) A level the page's
  // jobs do not need is another matter: the whole set moves then, and `level` says so.
  const every = texts.flatMap((r) => r.looks), cut = (look) => (look ?? '').split('|'), set = (p) => [p[0], p[1], p[2], p[4], p[5], p[6], p[7]].join('|');
  for (const f of out) {
    if (!f.to || f.kind === 'box' || f.level) continue;
    const p = cut(f.from), q = cut(f.to); if (p[1] === q[1] && p[2] === q[2]) continue;
    const others = every.filter((l) => { const o = cut(l.look); return set(o) === set(p) && o[3] !== p[3]; }), n = others.reduce((t, l) => t + l.pieces, 0);
    if (new Set(others.map((l) => cut(l.look)[3])).size >= 2) Object.assign(f, { to: null, why: 'choice', slip: false, signals: [], reason: `set in the size and weight of ${n} pieces in other colours: one of a set, coloured apart` });
  }
  // An edit is asked for when it is sure enough to write (`sure`, above: Jeffreys' 1.66 bits, and nothing against it), so
  // the report, `--write` and the whole site's write all hold to one bar; under it the look is kept. And a corner moves by a few pixels: 28px beside
  // 20px is the larger corner of a larger box, however few wear it. *The 4px is ours.* (Both judged by eye on live
  // pages, 2026-12-29.)
  for (const f of out) {
    if (!f.to) continue;
    const far = f.kind === 'box' && f.parts?.includes(3) && Math.abs(parseFloat(cut(f.from)[3]) - parseFloat(cut(f.to)[3])) >= 4;
    // (a box that drifts in its fill too still takes the fill)
    if (far && f.parts.length > 1) f.parts = f.parts.filter((j) => j !== 3);
    // (what it would have been is kept with it, for the proof page to propose and the full reading to name)
    else if (far || (f.odds && !sure(f.odds))) Object.assign(f, { ...(far ? {} : { would: { to: f.to, into: f.into, style: f.style, odds: f.odds, ...(f.model ? { model: f.model } : {}), ...(f.parts ? { parts: f.parts } : {}) } }), to: null, why: 'choice', slip: false, signals: [], reason: far ? 'a corner of another size, not a step off one' : f.odds.against.length ? f.odds.against.join('; ') : 'as likely chosen as slipped' });
  }
  // Never both ways at once: where more pieces are moved from one value to a second, none is moved from the second back
  // to the first (resend.com's two greys, each a style of another role, 2026-12-29)
  const shifts = (f) => { const p = cut(f.from), q = cut(f.to); return p.flatMap((v, j) => (v !== q[j] && [1, 2, 3].includes(j) && (!f.parts || f.parts.includes(j)) ? [`${f.kind === 'box'}|${j}|${v}|${q[j]}`] : [])); };
  const reverse = (s) => { const [k, j, a, b] = s.split('|'); return `${k}|${j}|${b}|${a}`; }, shifted = new Map();
  for (const f of out) if (f.to) for (const s of shifts(f)) shifted.set(s, (shifted.get(s) ?? 0) + f.pieces);
  for (const f of out) if (f.to && shifts(f).some((s) => { const mine = shifted.get(s), theirs = shifted.get(reverse(s)) ?? 0; return theirs > mine || (theirs === mine && reverse(s) < s); })) Object.assign(f, { to: null, why: 'choice', slip: false, signals: [], reason: 'more of the page moves the other way' });
  return out.sort((a, b) => Number(!a.to) - Number(!b.to) || b.pieces - a.pieces);
}


// A page uses more levels than the jobs its text does need (docs/PRINCIPLES.md: "if the spec has 9 text styles and the
// LLM produced 20, the 20 fold into the 9"). The folds above judge one look against one style, and a look several
// noticeable steps from every style, carried by four pieces, is kept: so a page that sets its small text at 11, 12, 13
// and 13.5px in six greys and three weights keeps all of them, where a designer sees three jobs (a caption, a label, a
// name) and merges the rest. This reads the page the way the designer does: the levels each family of text is drawn
// at, against the jobs it does, and the surplus levels folded into the kept ones.
//   Families     each judged on its own, since each does jobs of its own:
//                  small text  plain text no larger than the body (3% over, LENGTH), on the page's main ground
//                              (grounds told apart at 3:1, as above), with no box, fill or underline of its own
//                  links       links no larger than the body, one family for each menu they sit in (the nearest
//                              element round a link that holds another link or control: a nav, a footer's list, a
//                              card's own links), and apart by underline and ground. A link in a box or on a tight
//                              fill of its own (a current item, a count) is left as drawn
//                  controls    buttons and the like no larger than the body, one family for each way their words
//                              are carried: bare, in an outline, or on a fill (and each fill colour apart: a
//                              primary's and a secondary's are two jobs), on a tight fill or not, underlined or not
//                All of them in the page's main typeface, and none of: words inside a sentence (they follow their
//                sentence), a gradient, the site's own name, a selected or current state, inactive text. A label that
//                heads a group keeps its own size, weight and grey; they still count as levels the family keeps.
//   Its jobs     each piece's job, from the signals the reading has: running text (a sentence a person reads), a
//                label in capitals or one that heads a group (an eyebrow), text in a hue (a status, an accent), text
//                at weight 500 or more (a name, a value), or a plain label. *Ours, and coarse: a date and a caption
//                are both labels.*
//   The levels   sizes the eye tells apart (3%), greys one JND apart in OKLab, as everywhere in this file, and
//                weights (below).
//   Kept         the page's own design system first: a size, a weight or a grey the page declares as a token of
//                its own (a custom property on :root named for a job, `--color-muted`, `--text-caption`,
//                `--font-weight-label`; survey.js marks the looks drawn with one) is a level, and where the page
//                declares any, the levels it declares are the levels. Where it declares none, the levels are as
//                many as the jobs: the levels split into that many runs, in the order of their values, by Fisher's
//                natural breaks (the split with the least spread, weighed by pieces; Fisher 1958, as Jenks 1967 gave
//                it to cartography), and each run keeps the level most pieces have. In small text the body's size and
//                grey are always kept, and so is a label that heads a group.
//   Greys        within a band WCAG 2.2 draws for the text (1.4.3: 4.5:1 for small text; and 3:1), never across one: a
//                grey that passes stays passing, one that fails is not made to pass (that is a level of emphasis
//                the page chose, or a contrast finding of its own). A grey never folds into a hue, and a hue's
//                colour is never changed: text in a hue folds only its size and weight.
//   Weights      a weight is a level of its own job, and the jobs a weight can carry are two: plain, and set bolder
//                than plain (500 and over) to pick out a name, a value, an eyebrow. A name drawn bolder than its
//                label is two jobs and both stay, and so does a lighter weight than plain (a lede set in 300 is a
//                voice, not a slip). Two bolder weights for one job at one size (500 beside 600, as a model writes
//                font-medium and font-semibold at random) are one job said twice. A weight is judged only among text
//                of its own size: small text set a little heavier than larger text of the same job is the optical
//                compensation type designers make, not drift (found by use: 8px chart numbers at 500 outvoted a
//                16px name at 600). Each job keeps one weight at each size (the page's token, or the one most of its
//                looks are set in, then the one the page sets most text in). How far apart two
//                weights must be for the eye to tell them is from Bäuerle, Brath and El-Assady 2022 ("How Effective
//                are Uni- and Multivariate Typographic Encodings?", EuroVis short papers, read 2026-12-01): people
//                sorted snippets of a variable font by weight with steps of 300, 160, 100 and 70 in font-weight, at
//                12, 20 and 28px; 70 was error-prone at every size, 100 was told at 28px, and for text under 20px
//                they recommend four levels across 1 to 1000 (their step of 300), ten at 20px and over. So weights
//                under 100 apart are one level (`WEIGHT_SAME`), and a fold never moves a weight by a step the eye
//                tells reliably at its size (300 under 20px, 100 from 20px: `WEIGHT_LEVEL`): that far off, the
//                weight is a level of its own and is kept. *Applying a sorting task's steps to a page's text is ours.*
//   The fold     each surplus level takes the nearest kept level (sizes by ratio, greys by ΔEOK, weights in their
//                job); running text takes the body's size. A fold takes its values from a piece the page draws:
//                drawn whole when one is (so the preview can copy it), else the parts that change, from a piece that
//                carries them (`model`, `parts`). Where no piece carries every part, it takes the parts that move
//                furthest, in noticeable steps, and says why the others stay.
//   levelFolds(texts) → { moves, still }  moves: folds in `folds`' shape, with `level: { family, plural, plan,
//     evidence }`; still: Map look → { ground, size, weight, ink, said } of the looks it leaves on their levels
// Among links and controls (`apart`), text in a hue that is also set bolder is a job of its own: a project's title
// over its description in one card, both links in the accent (found by use on a portfolio). Among small text a hue is
// one job, as it was found to read on the messy dashboard (its statuses and counts).
// A second size for reading (a note, a caption) sits at least a minor second under the body, 15:16, the smallest step
// of the modular scales (Tim Brown's "More Meaningful Typography", A List Apart 2011, and type-scale.com's list, which
// starts there; from memory, not re-read). Nearer than that it is no step any scale draws: the body set a little small (found by use: a model's
// 13.5px activity line beside a 14px body is drift; crafting-ui's 15px notes beside its 16px prose are a choice).
export const NOTE = 16 / 15;
// The furthest a level fold may move a size: the widest step between neighbouring sizes of small text (the body's
// size and under) in the type scales people build with, read first-hand on 2026-12-02. Tailwind v4 (theme.css:
// --text-xs 0.75rem, --text-sm 0.875rem, --text-base 1rem) and Material 3 (@material/web tokens v0_192,
// _md-sys-typescale.scss: label-small 0.6875rem, body-small and label-medium 0.75rem, body-medium, label-large and
// title-small 0.875rem, body-large and title-medium 1rem). Both step widest from 12 to 14px, 1.167; nearer steps are
// 1.143 (14 to 16) and 1.091 (11 to 12). A size that far from every kept size is a whole level away. (It was 1.2,
// said to be the same reading; 1.2 is Tailwind's 20 to 24px, a step of display sizes, not of small text.)
const SMALL_SCALES = [[12, 14, 16], [11, 12, 14, 16]];
export const LEVEL_STEP = Math.max(...SMALL_SCALES.flatMap((s) => s.slice(1).map((v, k) => v / s[k])));
// A look any piece of which is such a sentence is a note's look: moved, the note moves with it (found by use: a 15px
// grey look on crafting-ui's template pages carries a definition list's terms, a video's caption and a note under a
// button; folding it to 16px moved the caption and the note into the prose)
const noted = (l, body) => !!body && (l.running || l.sentences > 0) && body / l.size >= NOTE - 1e-3;
const JOB = (l, apart = false) => { const p = (l.look ?? '').split('|'), c = seenInk(l); return l.running ? 'reading' : p[5] === 'uppercase' || l.heads ? 'eyebrow' : c && !grey(c) ? (apart && l.weight >= 500 ? 'hueName' : 'hue') : l.weight >= 500 ? 'name' : 'label'; };
const JOBS = { reading: 'running text', eyebrow: 'labels in capitals', hue: 'text in a hue', hueName: 'names in a hue', name: 'names and values', label: 'labels' };
// a weight's job is its piece's job with the weight left out, plain or bolder
const WJOB = (l) => { const j = JOB(l); return j === 'name' ? 'label' : j === 'hueName' ? 'hue' : j; };
const WJOBS = { reading: 'running text', eyebrow: 'labels in capitals', hue: 'text in a hue', label: 'labels' };
export const WEIGHT_SAME = 100;
export const WEIGHT_LEVEL = (size) => (size < 20 ? 300 : 100);
// the three things a weight says: lighter than plain (a quiet lede, an aside), plain, and bolder than plain
const CLASS = (w) => (w < 400 ? 'lighter' : w < 500 ? 'plain' : 'bolder');
// two grounds one family stands on: within one JND, or both neutral and in one WCAG band against white (a white page
// and a grey-50 card are one ground for text; a primary's blue and a secondary's grey are two)
const groundLab = (hex) => { const c = shows(hex); return c ? oklab(c) : null; };
const whiteBand = (hex) => { const c = contrast(hex, '#ffffff'); return c == null ? null : c >= 7 ? 3 : c >= 4.5 ? 2 : c >= 3 ? 1 : 0; };
const sameGround = (x, y) => { if (x === y) return true; const a = groundLab(x), b = groundLab(y); if (!a || !b) return false; return dE(a, b) < JND_OK || (Math.hypot(a[1], a[2]) < JND_OK && Math.hypot(b[1], b[2]) < JND_OK && whiteBand(x) === whiteBand(y)); };
// Fisher's natural breaks: n levels in order, into k runs with the least weighted spread → the run of each level
function breaks(levels, k, at) {
  const n = levels.length; if (k >= n) return levels.map((_, i) => i);
  const cost = (i, j) => { let w = 0, s = 0, q = 0; for (let t = i; t <= j; t++) { const x = at(levels[t]), c = levels[t].n; w += c; s += c * x; q += c * x * x; } return q - (s * s) / w; };
  const D = Array.from({ length: k + 1 }, () => Array(n).fill(Infinity)), B = Array.from({ length: k + 1 }, () => Array(n).fill(0));
  for (let j = 0; j < n; j++) D[1][j] = cost(0, j);
  for (let g = 2; g <= k; g++) for (let j = g - 1; j < n; j++) for (let i = g - 1; i <= j; i++) { const c = D[g - 1][i - 1] + cost(i, j); if (c < D[g][j]) { D[g][j] = c; B[g][j] = i; } }
  const run = Array(n); for (let g = k, j = n - 1; g >= 1; g--) { const i = g === 1 ? 0 : B[g][j]; for (let t = i; t <= j; t++) run[t] = g - 1; j = i - 1; }
  return run;
}
function levelFolds(texts) {
  const none = { moves: [], still: new Map() }, parts = (l) => (l.look ?? '').split('|');
  const plain = texts.filter((r) => r.kind === 'text'), body = plain.find((r) => /^(Body|Main text)$/.test(r.name));
  if (!body?.size) return none;
  const most = (list, key) => { const m = new Map(); for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + x.l.pieces); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const looksOf = (kind) => texts.filter((r) => r.kind === kind).flatMap((r) => r.looks.map((l) => ({ l, r })));
  const looks = looksOf('text'), every = texts.flatMap((r) => r.looks.map((l) => ({ l, r })));
  // Each typeface is read on its own: a page's mono labels are levels among its mono labels, whatever face its body
  // is set in. A face is a voice (section 21.25: mono against sans is another voice), so a 13px mono index number is
  // never folded toward a 12px sans caption, and is judged among the 12px mono labels the same way on every kind of
  // page. (Before, only the page's most used face was read, so a mono label shared by two kinds of page was judged on
  // the page where mono was the main face and left out on the other, and the site's write refused it: crafting-ui's
  // 01–05 index numbers.) The body's size and grey are levels of the body's own face only.
  const ground = most(looks, (x) => x.l.ground) ?? '#ffffff', bodyFace = parts(body.looks?.[0] ?? {})[0] ?? most(looks, (x) => parts(x.l)[0]), band = body.size * (1 + LENGTH);
  const base = ({ l }) => { const p = parts(l); return l.size > 0 && l.size <= band && !p[10] && !l.inline && !l.brand && !l.chosen && !l.inactive; };
  const faceName = (f) => (f ?? '').split(',')[0].replace(/["']/g, '').trim() || 'another face', faceOf = (x) => parts(x.l)[0];
  const named = (name, f) => (f === bodyFace ? name : `${name} in ${faceName(f)}`);
  const grounds = [], groundOf = (hex) => { let k = grounds.findIndex((g) => sameGround(g, hex)); if (k < 0) k = grounds.push(hex) - 1; return k; };
  const families = [];
  // text in a box of its own (a chip, a badge, a pill) does a job of its own, and is never one of the levels here
  { const small = looks.filter((x) => { const p = parts(x.l); return base(x) && !p[4] && !p[7] && !x.l.pill && (contrast(x.l.ground ?? ground, ground) ?? 1) < 3; }), m = new Map();
    for (const x of small) (m.get(faceOf(x)) ?? m.set(faceOf(x), []).get(faceOf(x))).push(x);
    for (const [f, census] of m) families.push({ name: named('small text', f), plural: false, body: f === bodyFace ? body : null, ground, census }); }
  const split = (list, key, name) => { const m = new Map(); for (const x of list) { const k = `${faceOf(x)}|${key(x)}`; (m.get(k) ?? m.set(k, []).get(k)).push(x); } for (const census of m.values()) families.push({ name: named(name, faceOf(census[0])), plural: true, body: null, ground: most(census, (x) => x.l.ground) ?? ground, census }); };
  split(looksOf('link').filter((x) => base(x) && !parts(x.l)[7] && !x.l.pill), (x) => `${x.l.menu ?? ''}|${parts(x.l)[4]}|${groundOf(x.l.ground ?? ground)}`, 'links');
  // how a control carries its words: bare, in an outline (its fill is see-through, so its words stand on what is
  // behind it), or on a fill of its own (its words stand on that fill)
  const carried = (l) => { const p = parts(l); return !p[7] ? 'bare' : sameGround(p[7].slice(3), l.ground ?? ground) ? 'fill' : 'edge'; };
  split(looksOf('control').filter(base), (x) => `${carried(x.l)}|${!!x.l.pill}|${parts(x.l)[4]}|${groundOf(x.l.ground ?? ground)}`, 'controls');

  const sizeTokens = new Map(); for (const { l } of every) if (l.sizeToken && l.size > 0 && l.size <= band && !sizeTokens.has(l.size)) sizeTokens.set(l.size, l.sizeToken);
  const weightTokens = new Map(); for (const { l } of every) if (l.weightToken && l.weight > 0 && !weightTokens.has(l.weight)) weightTokens.set(l.weight, l.weightToken);
  // an ink token with the grounds the page draws text in it on: a token is a level only for text on a ground like
  // those (found by use: crafting-ui's near-white ink for words on its dark accent was a level for faint grey labels on
  // its paper, and 22 of them were folded into it)
  const inkTokens = []; for (const { l } of every) { const c = seenInk(l), hex = parts(l)[3]; if (!l.inkToken || !c || !grey(c)) continue; let t = inkTokens.find((x) => x.hex === hex); if (!t) inkTokens.push(t = { hex, c, name: l.inkToken, grounds: [] }); t.grounds.push(l.ground ?? ground); }
  // two grounds of one kind of surface, as `folds` tells them: one colour, or under 3:1 apart (WCAG 2, 1.4.11)
  const likeGround = (a, b) => a === b || (contrast(a ?? ground, b ?? ground) ?? 1) < 3;
  const sizeCount = (v) => every.filter(({ l }) => Math.abs(Math.log(l.size / v)) <= Math.log(1 + LENGTH) + 1e-9).reduce((t, { l }) => t + l.pieces, 0);
  const weightCount = (v) => every.filter(({ l }) => l.weight === v).reduce((t, { l }) => t + l.pieces, 0), weightLooks = (v) => every.filter(({ l }) => l.weight === v).length;
  const inkCount = (hex) => every.filter(({ l }) => parts(l)[3] === hex).reduce((t, { l }) => t + l.pieces, 0);
  const moves = [], still = new Map();
  for (const fam of families) if (fam.census.length >= 2) judge(fam);
  // The code is asked for a fold's values by the look it takes (code.js `foldSources`), so folds that take one look
  // take their values from one piece: one that carries every part any of them changes (found by use: a title that
  // took weight 500 read it off the site's wordmark at 600, the piece another fold to the same look had chosen for its
  // colour). Where no piece carries them all, a fold the shared piece cannot give its values is kept.
  const ofLook = new Map(every.map((x) => [x.l.look, x])), carries = (x, look, js) => { const q = parts({ look }); return !!x && js.every((j) => (j === 1 ? Math.abs(x.l.size - parseFloat(q[1])) < 0.01 : j === 2 ? String(x.l.weight) === q[2] : parts(x.l)[3] === q[3])); };
  const byTo = new Map(); for (const d of moves) if (d.model) (byTo.get(d.to) ?? byTo.set(d.to, []).get(d.to)).push(d);
  for (const [to, list] of byTo) {
    const all = [...new Set(list.flatMap((d) => d.parts))].sort();
    if (list.every((d) => carries(ofLook.get(d.model), to, all))) continue;
    const m = every.filter((x) => x.l.look !== to && !list.some((d) => d.from === x.l.look) && carries(x, to, all) && (!all.includes(3) || list.every((d) => likeGround(x.l.ground, d.ground)))).sort((a, b) => b.l.pieces - a.l.pieces)[0];
    if (m) { for (const d of list) d.model = m.l.look; continue; }
    const shared = list.reduce((a, d) => (d.parts.length > a.parts.length ? d : a)).model;
    for (const d of list) if (!carries(ofLook.get(shared), to, d.parts)) { d.model = shared; Object.assign(d, { to: null, why: 'choice', slip: false, signals: [], reason: `no one piece on the page carries every value its level takes together with another fold to the same look (${to.split('|').slice(1, 4).join(', ')})` }); delete d.parts; delete d.model; }
    else d.model = shared;
  }
  return { moves, still };

  function judge({ name: family, plural, body: B, ground: G, census }) {
    const pc = (n) => `${n} ${n === 1 ? 'piece' : 'pieces'}`, px = (v) => `${Math.round(v * 100) / 100}px`, near = (a, b) => Math.abs(Math.log(a / b)) <= Math.log(1 + LENGTH) + 1e-9;
    const job = (l) => JOB(l, plural), jobs = (list) => [...new Set(list.map((x) => job(x.l)))], mine = [];

    // Sizes: the levels, the kept ones, and where each surplus level goes
    const sizes = []; for (const x of [...census].sort((a, b) => a.l.size - b.l.size)) { const s = sizes[sizes.length - 1]; if (s && x.l.size / s.lo - 1 <= LENGTH) s.members.push(x); else sizes.push({ lo: x.l.size, members: [x] }); }
    for (const s of sizes) { s.n = s.members.reduce((t, x) => t + x.l.pieces, 0); s.v = s.members.reduce((a, x) => (x.l.pieces > a.l.pieces ? x : a)).l.size; }
    const sizeJobs = jobs(census), keptSizes = new Map(B ? [[B.size, B.name === 'Body' ? "the body's size" : "the main text's size"]] : []);
    for (const x of census) if (x.l.heads) keptSizes.set(x.l.size, 'the size of a label that heads a group');
    if (sizeTokens.size) for (const [v, name] of sizeTokens) keptSizes.set(v, `the page's own ${name}`);
    else { const run = breaks(sizes, sizeJobs.length, (s) => Math.log(s.v)); for (let g = 0; g <= Math.max(...run); g++) { const best = sizes.filter((_, i) => run[i] === g).reduce((a, s) => (s.n > a.n ? s : a)); if (![...keptSizes.keys()].some((v) => near(v, best.v))) keptSizes.set(best.v, 'the size most of its run is set at'); } }
    const sizeSaid = `${sizes.length} sizes of ${family} (${sizes.map((s) => px(s.v)).join(', ')}), where ${sizeTokens.size ? `the page's own system has ${sizeTokens.size} (${[...sizeTokens].sort((a, b) => a[0] - b[0]).map(([v, n]) => `${n} ${px(v)}`).join(', ')})` : `${plural ? 'they do' : 'its pieces do'} ${sizeJobs.length} ${sizeJobs.length === 1 ? 'job' : 'jobs'} (${sizeJobs.map((j) => JOBS[j]).join(', ')})`}`;
    // Where the page declares its sizes, a size on none of them (nor the body's, nor a group label's) is off its system
    // and folds, however many jobs the family does: the declared levels are the levels, on every page of the site
    // alike. (Counting levels against jobs here made one page keep a 13px mono index number, where its family did as
    // many jobs as it had sizes, and another fold it, where it had more: crafting-ui's 01–05, refused by the site's
    // write because its pages disagreed.) Where the page declares none, only where the levels outnumber the jobs: a
    // family set at two sizes for two jobs keeps both.
    const sizeSurplus = sizeTokens.size ? sizes.some((z) => ![...keptSizes.keys()].some((v) => near(v, z.v))) : sizes.length > sizeJobs.length;
    const sizeOf = (x) => {
      // a note or a caption a minor second or more under the body is a second size for reading, and stays where it is
      // (`NOTE`); its size is no level for other text, which may share it by chance (found by use: 13px notes kept a
      // column of 13px index numbers off the page's 12px labels)
      if (!sizeSurplus || [...keptSizes.keys()].some((v) => near(v, x.l.size)) || x.l.heads || noted(x.l, B?.size)) return null;
      // running text takes the body's size
      if (x.l.running && B) return { v: B.size, why: keptSizes.get(B.size) };
      // the nearest kept size; where two are as near as the eye can tell (within a noticeable step of each other's
      // distance, 3%), the one more pieces doing its job are set at: a label between a 12px caption and a 14px body is
      // a caption
      const d = (v) => Math.abs(Math.log(v / x.l.size)), its = job(x.l), byJob = (v) => census.filter((y) => job(y.l) === its && near(y.l.size, v)).reduce((t, y) => t + y.l.pieces, 0);
      const best = Math.min(...[...keptSizes.keys()].map(d)), ties = [...keptSizes.keys()].filter((v) => d(v) - best <= Math.log(1 + LENGTH));
      // never across a whole level: a size a whole step of a type scale from every kept size is another level, not
      // drift (found by use: 14.5px links folded to 8.12px). `LEVEL_STEP`, below.
      if (best >= Math.log(LEVEL_STEP) - 1e-9) return null;
      // then the level its own family draws (a 13px mono index number between the page's 12 and 14px takes 12, where the
      // page's mono labels are; on a page whose 14px is only in its sans text, 14 is no level of the mono family's)
      const byFamily = (v) => census.filter((y) => near(y.l.size, v)).reduce((t, y) => t + y.l.pieces, 0);
      const v = ties.sort((a, b) => byJob(b) - byJob(a) || byFamily(b) - byFamily(a) || d(a) - d(b) || sizeCount(b) - sizeCount(a))[0];
      // two levels as near as each other are told apart only by its job, where clearly more of it is set at one: by
      // substantial odds (WORTH), else nothing says which it was aimed at (`odds` says so, and the site does not write it)
      // Where its job only leans one way, the page's own count of each level may settle it: a near miss is likelier of
      // the level the page sets far more of (by the same odds), when that is the level its job leans to
      const other = ties.find((u) => u !== v), clear = (a, b) => Math.log2((a + 1) / (b + 1)) >= WORTH;
      const tie = other !== undefined && !clear(byJob(v), byJob(other)) && !clear(byFamily(v), byFamily(other)) && !(byJob(v) > byJob(other) && clear(sizeCount(v), sizeCount(other))) ? other : undefined;
      return { v, why: keptSizes.get(v), ...(tie !== undefined ? { tie, jobAt: [byJob(v), byJob(tie)], its } : {}) };
    };

    // Weights: in each job, plain or bolder, the levels, the one kept, and where each surplus weight goes
    const sizeAt = new Map(); sizes.forEach((s, k) => s.members.forEach((x) => sizeAt.set(x.l.look, k)));
    const wkey = (l) => `${WJOB(l)}|${CLASS(l.weight)}|${sizeAt.get(l.look)}`, wplans = new Map();
    for (const k of new Set(census.map((x) => wkey(x.l)))) {
      const list = census.filter((x) => wkey(x.l) === k), levels = [];
      for (const x of [...list].sort((a, b) => a.l.weight - b.l.weight)) { const v = levels.find((g) => Math.abs(g.lo - x.l.weight) < WEIGHT_SAME); if (v) v.members.push(x); else levels.push({ lo: x.l.weight, members: [x] }); }
      if (levels.length < 2) continue;
      // counted by looks, not pieces: a component repeated fifty times is one decision, as busy.js counts a block once
      for (const v of levels) { v.n = v.members.length; v.v = v.members.reduce((a, x) => (x.l.pieces > a.l.pieces ? x : a)).l.weight; }
      const cls = CLASS(list[0].l.weight), tokens = [...weightTokens].filter(([w]) => CLASS(w) === cls);
      const kept = [];
      for (const x of list) if (x.l.heads && !kept.some((w) => Math.abs(w.v - x.l.weight) < WEIGHT_SAME)) kept.push({ v: x.l.weight, why: 'the weight of a label that heads a group' });
      if (tokens.length) for (const [w, name] of tokens) kept.push({ v: w, why: `the page's own ${name}` });
      else { const best = levels.reduce((a, v) => (v.n > a.n || (v.n === a.n && weightLooks(v.v) > weightLooks(a.v)) ? v : a)); if (!kept.some((w) => Math.abs(w.v - best.v) < WEIGHT_SAME)) kept.push({ v: best.v, why: best.n > Math.min(...levels.map((v) => v.n)) ? 'the weight most of its looks are set in' : 'the weight the page sets most of its looks in' }); }
      wplans.set(k, { kept, n: levels.length, said: `${levels.length} weights for the ${WJOBS[WJOB(list[0].l)]} of ${family} at ${px(list[0].l.size)}${cls === 'plain' ? '' : ` set ${cls} than plain`} (${levels.map((v) => v.v).join(', ')}), where they do one job${tokens.length ? ` and the page's own system has ${tokens.map(([w, n]) => `${n} ${w}`).join(', ')}` : ''}` });
    }
    const weightOf = (x) => {
      const plan = wplans.get(wkey(x.l)); if (!plan || x.l.heads) return null;
      if (plan.kept.some((w) => Math.abs(w.v - x.l.weight) < WEIGHT_SAME)) return null;
      const k = [...plan.kept].sort((a, b) => Math.abs(a.v - x.l.weight) - Math.abs(b.v - x.l.weight) || weightCount(b.v) - weightCount(a.v))[0];
      // a weight the eye tells reliably from the kept one at its size is a level of its own
      if (Math.abs(k.v - x.l.weight) >= WEIGHT_LEVEL(x.l.size)) return null;
      return { v: k.v, why: k.why, plan };
    };

    // Greys: in each band, the levels, the kept ones, and where each surplus grey goes
    // the bands a grey never leaves: under 3:1, 3 to 4.5, 4.5 to 7 (secondary text that passes AA) and 7 and over (WCAG
    // 1.4.6, AAA: the ink of primary text). A muted grey folded into a near-black loses its job (found by use: a
    // gallery's "1 / 6" at 4.7:1 was folded to 10:1)
    const tier = (l, c = l.contrast) => (c == null ? null : c >= 7 ? 3 : c >= needs(l) ? 2 : c >= 3 ? 1 : 0), BAND = ['under 3:1', 'between 3 and 4.5 to 1', 'that pass 4.5:1 (WCAG AA)', 'that pass 7:1 (WCAG AAA)'];
    const inked = census.map((x) => ({ ...x, c: seenInk(x.l) })).filter((x) => x.c && grey(x.c) && tier(x.l) != null);
    const plans = new Map();
    for (const T of [0, 1, 2, 3]) {
      const these = inked.filter((x) => tier(x.l) === T); if (!these.length) continue;
      const levels = []; for (const x of [...these].sort((a, b) => a.c[0] - b.c[0])) { const v = levels.find((g) => dE(g.c, x.c) < JND_OK); if (v) v.members.push(x); else levels.push({ c: x.c, members: [x] }); }
      for (const v of levels) { v.n = v.members.reduce((t, x) => t + x.l.pieces, 0); const top = v.members.reduce((a, x) => (x.l.pieces > a.l.pieces ? x : a)); v.hex = parts(top.l)[3]; v.c = top.c; }
      levels.sort((a, b) => a.c[0] - b.c[0]);
      const did = jobs(these), tokens = inkTokens.filter((t) => tier({ size: 14, weight: 400 }, contrast(t.hex, G)) === T && t.grounds.some((g) => likeGround(g, G)));
      const kept = tokens.map((t) => ({ hex: t.hex, c: t.c, why: `the page's own ${t.name}` }));
      for (const x of these) if (x.l.heads && !kept.some((k) => dE(k.c, x.c) < JND_OK)) kept.push({ hex: parts(x.l)[3], c: x.c, why: 'the grey of a label that heads a group' });
      // the body's grey is the page's reading level: kept, declared or not (found by use: a page that declares only
      // its darkest ink folded its body, 108 pieces, into it)
      const bodyInk = B?.looks[0] && seenInk(B.looks[0]);
      if (bodyInk && grey(bodyInk) && tier(B.looks[0]) === T && !kept.some((k) => dE(k.c, bodyInk) < JND_OK)) kept.push({ hex: parts(B.looks[0])[3], c: bodyInk, why: `the ${B.name === 'Body' ? "body's" : "main text's"} grey` });
      // only where the levels outnumber the jobs: two greys for two jobs are both kept
      const surplus = levels.length > did.length;
      if (!surplus) kept.splice(0, kept.length, ...levels.map((v) => ({ hex: v.hex, c: v.c, why: 'a level of its own' })));
      if (!tokens.length) { const run = breaks(levels, did.length, (v) => v.c[0]); for (let g = 0; g <= Math.max(...run); g++) { const best = levels.filter((_, i) => run[i] === g).reduce((a, v) => (v.n > a.n ? v : a)); if (!kept.some((k) => dE(k.c, best.c) < JND_OK)) kept.push({ hex: best.hex, c: best.c, why: 'the grey most of its run is drawn in' }); } }
      plans.set(T, { kept, said: `${levels.length} ${levels.length === 1 ? 'grey' : 'greys'} of ${family} ${BAND[T]}, where ${tokens.length ? `the page's own system has ${tokens.length} (${tokens.map((t) => `${t.name} ${t.hex}`).join(', ')})` : `${plural ? 'they do' : 'its pieces do'} ${did.length} ${did.length === 1 ? 'job' : 'jobs'} (${did.map((j) => JOBS[j]).join(', ')})`}`, n: levels.length, k: kept.length, surplus });
    }
    const inkOf = (x) => {
      if (x.l.heads) return null;
      const c = seenInk(x.l); if (!c || !grey(c)) return null;
      const T = tier(x.l), plan = plans.get(T); if (!plan?.kept.length) return null;
      const k = [...plan.kept].sort((a, b) => dE(a.c, c) - dE(b.c, c) || inkCount(b.hex) - inkCount(a.hex))[0];
      if (dE(k.c, c) < JND_OK) return null;
      // never across a line: the grey it takes, on its own ground, stays in its band
      if (tier(x.l, contrast(k.hex, x.l.ground ?? G)) !== T) return null;
      // nor two shades of a grey ramp apart: a muted ink and the primary ink are two emphases even above 7:1
      if (Math.abs(k.c[0] - c[0]) >= EMPHASIS_L) return null;
      return { hex: k.hex, c: k.c, why: k.why, plan };
    };

    // each look: the values it takes, from a piece the page draws
    for (const x of census) {
      const s = sizeOf(x), w = weightOf(x), g = inkOf(x), p = parts(x.l);
      // a look this reading judged and left where it is: kept from moving off its levels, in the parts it judged
      if (!s && !w && !g) {
        const inks = plans.get(tier(x.l))?.surplus && grey(seenInk(x.l) ?? [0, 1, 1]), weights = wplans.has(wkey(x.l));
        if (sizeSurplus || inks || weights) still.set(x.l.look, { ground: x.l.ground, size: sizeSurplus, weight: weights, ink: !!inks, said: [sizeSurplus && `${px(x.l.size)} is a size`, weights && `weight ${x.l.weight} is a weight`, inks && `${p[3]} is a grey`].filter(Boolean).join(' and ') + ` its ${family} keeps` });
        continue;
      }
      // the parts that move, each with how far, in noticeable steps
      const want = [s && { j: 1, v: s.v, steps: Math.abs(Math.log(s.v / x.l.size)) / Math.log(1 + LENGTH), say: px(s.v) }, w && { j: 2, v: w.v, steps: Math.abs(w.v - x.l.weight) / WEIGHT_SAME, say: `weight ${w.v}` }, g && { j: 3, v: g.hex, steps: dE(seenInk(x.l), g.c) / JND_OK, say: g.hex }].filter(Boolean);
      const holds = (m, t) => t.every(({ j, v }) => (j === 1 ? Math.abs(m.l.size - v) < 0.01 : j === 2 ? m.l.weight === v : parts(m.l)[3] === v));
      const whole = (m, t) => { const q = parts(m.l), moved = new Set(t.map(({ j }) => j)); return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].every((j) => moved.has(j) || (q[j] ?? '') === (p[j] ?? '')); };
      // a colour is taken only from a piece drawn on a ground like its own: an ink is chosen for what it stands on
      const pick = (t) => { const c = every.filter((m) => m.l.look !== x.l.look && holds(m, t) && (!t.some(({ j }) => j === 3) || likeGround(m.l.ground, x.l.ground))); const marks = (m) => Number(!!m.l.inkToken) + Number(!!m.l.sizeToken) + Number(!!m.l.weightToken); return c.find((m) => whole(m, t)) ?? c.sort((a, b) => Number(b.r.kind === x.r.kind) - Number(a.r.kind === x.r.kind) || marks(b) - marks(a) || b.l.pieces - a.l.pieces)[0]; };
      // every part a piece on the page carries together: all of them, else the most, the ones that move furthest
      const subsets = [];
      for (let mask = (1 << want.length) - 1; mask > 0; mask--) subsets.push(want.filter((_, i) => mask & (1 << i)));
      subsets.sort((a, b) => b.length - a.length || b.reduce((t, x) => t + x.steps, 0) - a.reduce((t, x) => t + x.steps, 0));
      let take = null, m = null;
      for (const t of subsets) { m = pick(t); if (m) { take = t; break; } }
      if (!m) { moves.push({ role: x.r.name, pieces: x.l.pieces, text: (x.l.text ?? '').slice(0, 24), from: x.l.look, main: x.r.looks[0].look, ground: x.l.ground, to: null, why: 'choice', reason: `no piece on the page is drawn at the level it would take (${want.map((x) => x.say).join(', ')}) to take it from` }); continue; }
      const left = want.filter((x) => !take.includes(x)).map((y) => `its ${y.j === 1 ? `size stays ${px(x.l.size)}` : y.j === 2 ? `weight stays ${x.l.weight}` : `grey stays ${p[3]}`}: no piece is drawn at ${want.map((z) => z.say).join(' and ')}`);
      const has = (j) => take.some((t) => t.j === j), full = whole(m, take), q = parts(m.l);
      const to = full ? m.l.look : p.map((v, j) => (has(j) ? q[j] : v)).join('|');
      const signals = [], evidence = [];
      if (has(1)) { const k = Math.max(1, keptSizes.size); signals.push(`one of ${sizeSaid}; it takes ${s.why}, ${px(s.v)}, which ${pc(sizeCount(s.v))} have`); evidence.push(Math.log2(Math.max(1, sizes.length / k)) + (sizeTokens.has(s.v) ? WORTH : 0)); }
      if (has(2)) { signals.push(`one of ${w.plan.said}; it takes ${w.why}, ${w.v}, which ${pc(weightCount(w.v))} have`); evidence.push(Math.log2(Math.max(1, w.plan.n / w.plan.kept.length)) + (/own/.test(w.why) ? WORTH : 0)); }
      if (has(3)) { signals.push(`one of ${g.plan.said}; it takes ${g.why}, ${g.hex}, which ${pc(inkCount(g.hex))} have`); evidence.push(Math.log2(Math.max(1, g.plan.n / g.plan.k)) + (/own/.test(g.why) ? WORTH : 0)); }
      signals.push(...left);
      // drawn whole, it takes that look and its role; taking some parts, it stays a look of its own role
      const into = full ? m.r.name : x.r.name, style = full ? m.r.looks.indexOf(m.l) : 0;
      // how sure: the pieces carrying what it takes, whether all of it is the page's own, and a tie between two sizes
      const whyOf = (j) => (j === 1 ? s.why : j === 2 ? w.why : g.why) ?? '';
      const carry = Math.min(...take.map(({ j, v }) => (j === 1 ? sizeCount(v) : j === 2 ? weightCount(v) : inkCount(v))));
      const levelOdds = odds({ n: x.l.pieces, N: carry, takes: take.every(({ j }) => /page's own|body's|main text's/.test(whyOf(j))), leaves: take.some(({ j }) => (j === 1 ? !!x.l.sizeToken : j === 2 ? !!x.l.weightToken : !!x.l.inkToken)),
        against: has(1) && s.tie !== undefined ? [`${px(x.l.size)} sits between the page's ${px(Math.min(s.v, s.tie))} and ${px(Math.max(s.v, s.tie))}, as near one as the other, and its job does not say which (${JOBS[s.its] ?? s.its}: ${pc(s.jobAt[0])} at ${px(s.v)}, ${pc(s.jobAt[1])} at ${px(s.tie)})`] : [] });
      mine.push({ role: x.r.name, pieces: x.l.pieces, text: (x.l.text ?? '').slice(0, 24), from: x.l.look, main: x.r.looks[0].look, ground: x.l.ground, to, into, style, why: null, slip: false, odds: levelOdds,
        ...(full ? {} : { model: m.l.look, parts: take.map((t) => t.j).sort() }), signals, said: [has(1) && sizeSaid, has(2) && w.plan.said, has(3) && g.plan.said].filter(Boolean), level: { family, plural, evidence: Math.round(evidence.reduce((t, e) => t + e, 0) * 100) / 100 } });
    }
    // the plan, said once for the family: only the levels that fold
    const plan = [...new Set(mine.flatMap((d) => d.said))].join('; ');
    for (const d of mine) { d.level.plan = plan; delete d.said; }
    moves.push(...mine);
  }
}
