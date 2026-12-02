// Hierarchy as a count (docs/briefs/shape-engine.md, section 21.5, retried). Of every two pieces of words in one
// component where one is meant to say more than the other, is the one meant to say more drawn louder? Read in the page
// (it needs names.js, which reads the live page).
//
// Section 21.5 tried this on 40 first screens and dropped it: the meant side, "says the most, supports it, minor",
// read from the words, had three ranks and no place for a thing whose work is to label, so every tab, menu item and
// small heading drawn heavier than a sentence came out wrong. Two things are new. The meant order now comes from
// structure and names (names.js): a component's Title over its Description and its Date, a Figure over its Label, a
// Section heading over the Body under it. And things whose work is to label or to act (links, buttons, tabs, chips,
// badges, eyebrows, group labels) are not in the order at all: their loudness is a job of its own, not a rank.
//
// The meant order, loudest first (the ranks a design system's type scale gives these jobs: Material 3's display,
// headline, title, body and label roles, in that order; Primer's and Atlassian's headings over body over small text):
//   4  Hero heading, Page title, Section heading, Subheading, Title, Figure, Price
//   3  Lede, Body text, Description, List item, Quote
//   2  Meta, Date, Time, ID, Caption, Delta
// A Label and a Number are left out with the things that label or act: names.js gives "Label" to short words of many
// jobs (a list row's name among them, found on crafting-ui's register), and a small number may be an index or a
// count, each drawn to its own job. Small print is running text, ranked with the body.
// Only pairs inside one component (a card, a row, a section) are compared: across components a caption may outsize a
// title elsewhere, and nobody reads them as a pair.
//
// Louder: what names.js already calls the loudest words of a component, size times the square root of weight over
// 400 (so a Title is never quieter than its parts by the measure that made it the title), by a step the eye tells in
// a size, 3% (LENGTH). Where two pieces are within that step, the one drawn a whole level of emphasis darker against
// its ground is louder: as far apart in OKLab lightness as two text levels a design system documents in one band
// (roles.js EMPHASIS_L, 0.153). So hierarchy is read the way type scales build it, by size and weight first, and a
// colour decides only between pieces drawn alike. (Weighing all three as ink, size squared times weight times
// contrast, was tried: an index number "01" set dark beside a larger grey description came out louder on two
// saved sites, a marker drawn dark on purpose.)
// A pair drawn the right way round: the higher one louder. The wrong way: the lower one louder. Neither: not counted.
// A heading set at the body's size or under is left out: it may label what follows (21.5: "a small label over larger
// titles is often drawn this way on purpose") or be the name on a card, louder than its line; its size does not say
// which, and a rank either way made misses of both on saved sites (montek's "Posts", griep's "Coder").
// Small words in capitals are left out for the same reason: set in capitals, a date or a meta line is drawn as a
// label, heavier and smaller (an eyebrow), whatever its words say (found on a saved site: "AUGUST 2026" set heavier
// than the description under it). Running text against running text is not a pair (Body text,
// Small print, Lede, Description: one rank), and words inside a picture of an interface are left out, as every
// reading leaves them out (section 21.26).
//
// Judged against chance, as every reading is (chance.js): the page's own odds that a pair is drawn the right way round,
// counted once per kind of component (copies are one decision), `base(right, pairs)` in bits. A wrong pair is a miss
// when the page draws its pairs the right way round at substantial odds or better (WORTH, Jeffreys' scale): then the
// page has a habit and this component breaks it. A page with no such habit says nothing; its order is no better than
// chance would make, and a miss there is not one.
//
//   hierarchy(win, reading) → { pairs, right, wrong, odds, weigh, misses: [{ high, low, component, copies, wrongIn,
//     of, how: ['size', 'weight', 'contrast'], at: { x, y, w, h }, high_text, low_text }] }

import { nearestComponent, componentFacts, componentName, contextOf, shownOf } from './names.js';
import { LENGTH, base, WORTH, weigh } from './chance.js';
import { WEIGHT_SAME, EMPHASIS_L } from './roles.js';

export const RANK = { 'Hero heading': 4, 'Page title': 4, 'Section heading': 4, Subheading: 4, Title: 4, Figure: 4, Price: 4, Lede: 3, 'Body text': 3, Description: 3, 'List item': 3, Quote: 3, Meta: 2, Date: 2, Time: 2, ID: 2, Caption: 2, 'Small print': 3, Delta: 2 };

// a against b: 1 when a is louder, -1 when b is, 0 when neither (a trade, or no step the eye can tell)
export const loud = (p) => p.size * Math.sqrt(p.weight / 400);
export function louder(a, b) {
  const r = Math.log(loud(a) / loud(b)) / Math.log(1 + LENGTH);
  if (r >= 1) return 1; if (r <= -1) return -1;
  const d = a.lift - b.lift; return d >= EMPHASIS_L ? 1 : d <= -EMPHASIS_L ? -1 : 0;
}
// the ways the lower piece outweighs the higher, each by a step the eye tells
const ways = (hi, lo) => [Math.log(lo.size / hi.size) / Math.log(1 + LENGTH) >= 1 && 'larger', (lo.weight - hi.weight) / WEIGHT_SAME >= 1 && 'heavier', lo.lift - hi.lift >= EMPHASIS_L && 'darker against its ground'].filter(Boolean);

export function hierarchy(win, reading) {
  const ctx = contextOf(reading);
  // every component a piece of words sits in, once, with how many the page draws alike
  const roots = new Map();
  const els = (reading?.roleEls ?? []).map((x) => x.el).filter((e) => e?.nodeType === 1), allowed = new Set(els), body = ctx.body ?? 16;
  for (const el of els) {
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const c = nearestComponent(win, el); if (!c?.root || roots.has(c.root)) continue;
    roots.set(c.root, c.copies ?? 1);
  }
  // copies of one component are one decision: copies are siblings built the same way (nearestComponent's own key)
  const ids = new Map(), pid = (e) => ids.get(e) ?? ids.set(e, ids.size).get(e);
  const build = (e) => e.getAttribute('data-plumb-source') ?? `${e.localName}.${[...e.classList].filter((c) => !/active|current|selected|hover|focus/.test(c)).sort().join('.')}`;
  const kinds = new Map();
  for (const [root, copies] of roots) { const k = copies > 1 && root.parentElement ? `${pid(root.parentElement)}|${build(root)}` : root; (kinds.get(k) ?? kinds.set(k, []).get(k)).push(root); }
  let right = 0, wrong = 0; const found = [];
  for (const list of kinds.values()) {
    // each pair of named parts, by name, across the copies: how many copies draw it each way
    const tally = new Map(); let name = null;
    for (const root of list) {
      let f; try { f = componentFacts(win, root, list.length, ctx); } catch { continue; }
      name ??= f; const parts = f.parts.filter((p) => RANK[p.name] && p.el?.nodeType === 1 && (allowed.has(p.el) || [...p.el.querySelectorAll('*')].some((x) => allowed.has(x)))).map((p) => { const shown = shownOf(win, p.el); return { ...p, shown, rank: (/heading|title/i.test(p.name) && p.name !== 'Title' && shown.size <= body * 1.1) || (shown.caps && shown.size < body) ? 0 : RANK[p.name] }; }).filter((p) => p.rank);
      for (let i = 0; i < parts.length; i++) for (let j = 0; j < parts.length; j++) {
        const hi = parts[i], lo = parts[j]; if (hi.rank <= lo.rank) continue;
        // a part is never compared with one inside it, or with a piece of its own sentence
        if (hi.el.contains(lo.el) || lo.el.contains(hi.el)) continue;
        const v = louder(hi.shown, lo.shown); if (!v) continue;
        const t = `${hi.name}>${lo.name}`, x = tally.get(t) ?? tally.set(t, { hi, lo, right: 0, wrong: 0, how: new Set(), at: null }).get(t);
        if (v > 0) x.right++; else { x.wrong++; for (const w of ways(hi.shown, lo.shown)) x.how.add(w); x.at ??= root.getBoundingClientRect(); x.hiText ??= (hi.el.innerText ?? '').trim().slice(0, 40); x.loText ??= (lo.el.innerText ?? '').trim().slice(0, 40); }
      }
    }
    // one decision a kind of component and pair of names: the way most of its copies draw it
    for (const x of tally.values()) {
      if (x.wrong > x.right) { wrong++; found.push({ x, list, name }); } else right++;
    }
  }
  const pairs = right + wrong, odds = base(right, pairs);
  const all = found.map(({ x, list, name }) => {
    const C = name ? (() => { try { return componentFacts(win, list[0], list.length, ctx); } catch { return null; } })() : null;
    const at = x.at, sy = win.scrollY, sx = win.scrollX;
    return { high: x.hi.name, low: x.lo.name, component: C ? nameOfComponent(C, ctx) : 'Group', copies: list.length, wrongIn: x.wrong, of: x.wrong + x.right, how: [...x.how], at: { x: Math.round(at.left + sx), y: Math.round(at.top + sy), w: Math.round(at.width), h: Math.round(at.height) }, highText: x.hiText, lowText: x.loText };
  });
  // the wrong pairs are said as misses only where the page has the habit they break; else they are kept as `against`
  const misses = odds >= WORTH ? all : [];
  return { pairs, right, wrong, odds, weigh: weigh(odds), held: odds >= WORTH, misses, lines: misses.map(hierarchyLine), against: odds >= WORTH ? [] : all.map(hierarchyLine) };
}

const nameOfComponent = (facts, ctx) => componentName(facts, ctx).name;

// "the date is louder than the title in 4 of 4 cards" (used by run.js and story.js)
export function hierarchyLine(m) {
  const lc = (s) => s.toLowerCase(), many = m.of > 1 ? ` in ${m.wrongIn} of ${m.of} ${lc(m.component)}${m.of === 1 || /s$/.test(m.component) ? '' : 's'}` : ` in the ${lc(m.component)}`;
  const how = m.how.length ? ` (${m.how.join(' and ')})` : '';
  return `the ${lc(m.low)}${m.lowText ? ` "${m.lowText}"` : ''} is louder than the ${lc(m.high)}${m.highText ? ` "${m.highText}"` : ''}${many}${how}`;
}
