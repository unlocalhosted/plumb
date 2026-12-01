// Nearly regular (docs/briefs/shape-engine.md, section 16): a set of like things that almost share an edge, a size or
// a gap. The seen picture compared with itself: no meant side is needed. Pure: numbers in, a verdict out.
//
//   judge(values, least, kind)  values: one number per member (a left edge, a width, a gap), in pixels
//                         least: the smallest value this attribute may have and still be judged (gaps only)
//                         kind:  'place' for an edge, 'length' for a width, a height or a gap. Left out, a set given
//                                `least` is a set of gaps (only gaps are given one) and any other a set of places
//                       → null when the set is regular, is not a regular set at all, or only differs by choice;
//                         else { common, count, w, slips: [{ at, by }], firm }
//                         common  the value most members share
//                         count   how many share it (the eye cannot tell them apart)
//                         w       (count less one) over the number of members: how strongly the set reads as
//                                 regular on this attribute (structural information theory, as the 2012 review
//                                 reports it)
//                         slips   the members a little off it, each with how far
//                         firm    true when every slip is small enough to be nobody's intention
//
// No pixel is chosen here any more (section 21.1 replaced the 1, 4 and 8 of this file's first version). Each test is
// one of chance.js's:
//   the same     two values the eye cannot tell apart. A place is told at a pixel: Weber's law for position (1/60 of
//                the distance between the two things) only passes a pixel past 60px apart, and the members of one
//                row or column are neighbours (*ours*: the separation is not passed in, so the pixel stands). A
//                length is told at 3% of it, or a pixel (LENGTH, Harrison, Rensink and van de Panne 2004).
//   a slip       seen (past the same), and "the common value, off by so much" is shorter to write than "a value of
//                its own" by Jeffreys' 1.66 bits (WORTH), as the author writes them: Rissanen's code for how far
//                against the values a value of its own could take, as chance.js's `shorter` and `stepped` count
//                them. Past that the difference is a choice and nothing is said. A place of its own is one of the
//                pixels between the page's edge and the furthest member; a length of its own one of the half pixels
//                up to the longest member (`stepped`'s range for a run). *Ours:* the page's edge as where a place
//                is counted from, since the row's own span is not passed in.
//   firm         strong by Jeffreys' scale: 3.32 bits shorter, ten to one that it was not meant.

import { SAME, HALF, WORTH, bits, alike } from './chance.js';

const STRONG = Math.log2(10);

export function judge(values, least = -Infinity, kind = Number.isFinite(least) ? 'length' : 'place') {
  const n = values.length;
  if (n < 4) return null;
  const same = (a, b) => (kind === 'length' ? alike(a, b) : Math.abs(a - b) <= SAME);
  let common = 0, count = 0;
  for (const c of values) { const m = values.filter((v) => same(v, c)).length; if (m > count) { count = m; common = c; } }
  // "most": at least three, and at least two in three
  if (count === n || count < 3 || count < Math.ceil((n * 2) / 3) || common < least) return null;
  const grain = kind === 'length' ? HALF : SAME, own = Math.max(...values.map(Math.abs)) / grain;
  const saved = (v) => Math.log2(Math.max(1, own)) - (1 + bits(Math.max(1, Math.round(Math.abs(v - common) / grain))));
  const off = values.map((v, at) => ({ at, by: Math.round((v - common) * 10) / 10, saved: saved(v) })).filter((o, at) => !same(values[at], common));
  const slips = off.filter((o) => o.saved >= WORTH);
  if (!slips.length) return null;
  return { common: Math.round(common * 10) / 10, count, w: Math.round(((count - 1) / n) * 100) / 100, slips: slips.map(({ at, by }) => ({ at, by })), firm: slips.every((o) => o.saved >= STRONG) };
}

// A list's numbers or bullets against the left edge the text round it keeps (section 16, note of 2026-11-29).
//   mark(line, at, text)  line: the left edge the paragraphs round the list share
//                         at:   where the ink of the first number or bullet starts
//                         text: where the item's own words start
//                       → null when the words or the mark sit on the line, or the mark is so far from it that "on
//                         the line, off by so much" is no shorter to write than "a place of its own" (an indent,
//                         which is a choice; the same test as `judge`, a place of its own being one between the
//                         page's edge and the words); else { by }: how far the mark starts from the line, in pixels,
//                         positive to the right
// "On the line" is two pixels here and not one: the place of a mark is worked out from how the browser draws it and
// was within a pixel of the drawn ink where that was measured, so one more pixel is allowed for.
export function mark(line, at, text) {
  if (Math.abs(text - line) <= SAME) return null;
  const by = Math.round((at - line) * 10) / 10, saved = Math.log2(Math.max(1, Math.max(text, line) / SAME)) - (1 + bits(Math.max(1, Math.round(Math.abs(by) / SAME))));
  return Math.abs(by) <= SAME + 1 || saved < WORTH ? null : { by };
}
