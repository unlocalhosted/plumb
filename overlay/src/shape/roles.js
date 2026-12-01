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
    contrast: mid(list.map((t) => t.contrast)), faint: list.filter((t) => !t.inactive && t.contrast != null && t.contrast < needs(t)).length, inactive: list.every((t) => t.inactive), needs: needs(list[0]) }));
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
    return { name, kind, look: s.look, size: s.size, weight: s.weight, leading: s.leading, tracking: s.tracking, pieces: s.list.length, words: s.words, level: s.level, text: (s.list.filter(runs).reduce((a, t) => (!a || (t.words ?? 0) > (a.words ?? 0) ? t : a), null) ?? s.list[0]).text, ground: s.ground, contrast: s.contrast, faint: s.faint, needs: s.needs, inactive: s.inactive };
  });
  // a role is a name; several looks can carry one name, and that is said with it
  const byName = new Map(); for (const r of named) (byName.get(r.name) ?? byName.set(r.name, []).get(r.name)).push(r);
  const rank = (r) => (r.kind === 'heading' ? r.level : /^(Body|Main text)$/.test(r.name) ? 10 : r.kind === 'text' ? 11 : r.kind === 'link' ? 12 : 13);
  // A look of a role that the eye cannot tell from a look of it more pieces have is a slip of that look: `slip` is the
  // look it slipped from. It is not a style of its own however many pieces carry it (section 33, `folds`).
  const slips = (looks) => { looks.forEach((l, k) => { const from = looks.slice(0, k).find((m) => !m.slip && !differs(m, l).length); if (from) l.slip = from.look; }); return looks; };
  const out = [...byName].map(([name, list]) => { list.sort((a, b) => b.pieces - a.pieces); return { name, kind: list[0].kind, level: list[0].level, size: list[0].size, weight: list[0].weight, pieces: list.reduce((n, r) => n + r.pieces, 0), words: list.reduce((n, r) => n + r.words, 0), faint: list.reduce((n, r) => n + (r.faint ?? 0), 0), looks: slips(list.map((r) => ({ look: r.look, size: r.size, weight: r.weight, leading: r.leading, tracking: r.tracking, pieces: r.pieces, text: r.text, ground: r.ground, contrast: r.contrast, faint: r.faint, needs: r.needs, inactive: r.inactive }))) }; })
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

// A tidier sheet (section 33). A role's look carried by STYLE pieces or more is a style of the role; a look carried
// by fewer is held against the nearest style drawn on a ground like its own (two grounds are told apart at 3:1, the
// contrast WCAG 2, 1.4.11, asks of parts of an interface told apart). Plain text roles are named by their size
// against the body (smaller, larger), so a one-off plain look is held against the plain styles of all of them.
// Parts are counted as the eye tells them (`differs`): a size within 3% of the style's, a colour under one JND of it,
// is not a part that differs.
// Only a slip folds: a look the eye cannot tell from the style, which nobody chose (a size of 12.0004px beside 12px,
// #1e1e1e beside #1a1a1a). It folds however many pieces carry it (`slip` on the look, from `roles`). A look that
// differs from every style by a noticeable step is a choice, and it is left as drawn, with what differs said: a size
// or a weight a step apart is another level, an underline on a link, a typeface, a case, a slant or a hue says
// something, and a selected or current state is drawn apart on purpose. (Found by use: folds of one or two noticeable
// changes, written into a real app, turned a lede into a heading, took a link's underline, made a selected tab look
// unselected and an accent grey, and grew a card when a caption went from 12px to 14px. A count of changed parts
// cannot tell drift from choice; the noticeable step can.)
//   folds(list, STYLE) → [{ role, pieces, text, from, to, main, into, style, why, ground, slip, near, apart }]
//     from, to   the look now and the look it would take; `to` is null when it is left, and `why` says why:
//                'ground' (no style of its role on a ground like its own) or 'choice' (a noticeable step from
//                every style)
//     into       the role it goes to (its own, or for plain text another plain text role); style: which of that role's
//                styles, 0 its token, 1 its second, …
//     slip       true when it folds: the eye cannot tell the look from the style
//     near, apart  for a choice: the nearest style's look, and the parts the eye tells apart from it, by name
export const PARTS = ['typeface', 'size', 'weight', 'colour', 'underline', 'case', 'slant', 'box', 'strength', 'mark', 'gradient'];
export function folds(list, STYLE = 3) {
  const out = [], stylesOf = (r) => r.looks.map((l, k) => ({ l, k, role: r.name })).filter(({ l, k }) => !k || (l.pieces >= STYLE && !r.looks.slice(0, k).some((m) => m.look === l.slip)));
  const plainStyles = list.filter((r) => r.kind === 'text' && r.looks?.length).flatMap(stylesOf);
  for (const r of list) {
    if (!r.looks?.length || r.kind === 'box' || r.kind === 'picture') continue;
    const own = stylesOf(r), styles = r.kind === 'text' ? plainStyles : own;
    for (const [k, l] of r.looks.entries()) {
      if (!k) continue;
      const base = { role: r.name, pieces: l.pieces, text: (l.text ?? '').slice(0, 24), from: l.look, main: r.looks[0].look, ground: l.ground };
      // a slip of one of its role's styles folds into that style, however many pieces carry it
      const from = own.find((x) => x.l.look === l.slip);
      if (from) { out.push({ ...base, to: from.l.look, into: r.name, style: own.indexOf(from), why: null, slip: true }); continue; }
      if (l.pieces >= STYLE) continue;
      const alike = (a, b) => a === b || (contrast(a, b) ?? 1) < 3;
      const gap = (m) => Math.abs(Math.log((m.size || 1) / (l.size || 1)));
      const near = styles.filter(({ l: m }) => alike(m.ground, l.ground)).map(({ l: m, k: at, role }) => ({ k: at, m, role, apart: differs(m, l) })).sort((a, b) => a.apart.length - b.apart.length || gap(a.m) - gap(b.m))[0];
      if (!near) out.push({ ...base, to: null, why: 'ground' });
      else if (near.apart.length) out.push({ ...base, to: null, why: 'choice', near: near.m.look, into: near.role, apart: near.apart.map((j) => PARTS[j] ?? `part ${j}`) });
      else out.push({ ...base, to: near.m.look, into: near.role, style: styles.filter((x) => x.role === near.role).findIndex((x) => x.k === near.k), why: null, slip: true });
    }
  }
  return out.sort((a, b) => b.pieces - a.pieces);
}
