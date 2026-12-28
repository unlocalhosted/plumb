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
// The order an item is built in (found when the names left 17 of 41 saved sites with no pair at all: on quiet
// portfolios the parts of a list row are named "Text", "Label" or "Link", since their words alone do not say what
// they are). Material 3's list item is the source: a headline first, then its supporting text under it, and an
// overline or trailing text for small facts, the headline the loudest of them. So inside an item drawn again and again
// (a card, a row) the first words are its title when they are short, are not a date, a number or a price, and
// other words sit under them; what sits under is a description when it runs to a sentence, meta when it is a run of
// small facts with a year or a date in it ("Product, 2025, San Francisco"), and supporting text when it is a few
// words of plain text (not a link, which acts) in a list stacked one under another (a name over a role). Small facts before the first words are its
// overline, meta too (a year over a project's name). Left out, each because its order cannot be told:
//   - an item with more than four blocks of words (a group of items, not an item)
//   - a first line whose words are the same in two copies: a key over its value ("Client" over "Acme"), drawn louder
//     on purpose
//   - a first line in small capitals (a label, 21.5), and a pair where what is under is a size step larger than the
//     first line: a small label over what it labels looks the same
//   - an item that holds a figure (a stat card: the figure is what it says, the words are its label)
//   - things that act on their own (nav links, buttons, chips, tabs), and the page's header, navigation and footer
// A term and its definition in a description list (<dl>) are an item too, when most definitions are a phrase of four
// words or more and not a run of facts: a <dl> of short values is a sheet of keys and values, read the other way round.
//
// Judged against chance, as every reading is (chance.js): the page's own odds that a pair is drawn the right way round,
// counted once per kind of component (copies are one decision), `base(right, pairs)` in bits. A wrong pair is a miss
// when the page draws its pairs the right way round at substantial odds or better (WORTH, Jeffreys' scale): then the
// page has a habit and this component breaks it. A page with no such habit says nothing; its order is no better than
// chance would make, and a miss there is not one.
//
//   hierarchy(win, reading) → { pairs, right, wrong, built, odds, weigh, misses: [{ high, low, component, copies,
//     wrongIn, of, how: ['size', 'weight', 'contrast'], at: { x, y, w, h }, high_text, low_text }] }
//     built: how many of the pairs the item's order (or a description list) gave, and the names alone did not

import { nearestComponent, componentFacts, componentName, contextOf, shownOf, isDate, isTime, isNumber, isPrice } from './names.js';
import { LENGTH, base, WORTH, weigh } from './chance.js';
import { WEIGHT_SAME, EMPHASIS_L, oklab } from './roles.js';

export const RANK = { 'Hero heading': 4, 'Page title': 4, 'Section heading': 4, Subheading: 4, Title: 4, Figure: 4, Price: 4, Lede: 3, 'Body text': 3, Description: 3, 'List item': 3, Quote: 3, Meta: 2, Date: 2, Time: 2, ID: 2, Caption: 2, 'Small print': 3, Delta: 2, 'Supporting text': 2 };

// the order an item is built in (see above)
const ITEM = /^(Card|Article card|Link card|List row|Table row|Item|Group|Panel|Promo|Accordion item|List group|Section header|Pricing)$/;
const LEAD = new Set(['Title', 'Text', 'Label', 'Link', 'Text button', 'Large text', 'Cell', 'List item']);
const UNDER = new Set(['Text', 'Label', 'Link', 'Text button', 'Cell', 'List item', 'Body text', 'Small print', 'Description', 'Meta', 'Date', 'Time', 'Caption']);
const SKIP = /^(?:Icon|Image|Avatar|Logo|Illustration|Chart|Thumbnail|Divider|Cover image|Hero image|Background|Icon button|Primary button|Secondary button|Toolbar button|Chip.*|Nav link.*|Tab.*|Segment.*|Checkbox|Radio|Switch|Select|Input|Text area|Search field|Slider|Separator|Page dot|Shortcut|Code|Badge|Count|Eyebrow|Group label|Section label|Field label|Column header)$/;
const textOf = (el) => (el?.innerText ?? el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wordsIn = (t) => t.split(/\s+/).filter(Boolean).length;
const sentence = (t) => /[.!?…](?:\s|$)/.test(t) && wordsIn(t) >= 3;
const aValue = (t) => !isDate(t) && isNumber(t) || isPrice(t) || /^[A-Z]{2,6}-\d{1,6}$/.test(t);
const factsOf = (t) => isDate(t) || isTime(t) || (/\b(?:19|20)\d{2}\b/.test(t) && wordsIn(t) <= 8 && /[,·•|–—-]/.test(t));
// what each part is in its item's own order: { el → { name, only? } }; `only`: the part it is held against alone
export function itemOrder(win, f, kind, body, parts) {
  const out = new Map(), some = parts.filter((p) => p.el?.nodeType === 1 && !SKIP.test(p.name) && textOf(p.el));
  // a part that wraps others (a button round a title and its year) is not a block of words of its own
  const texts = some.filter((p) => !some.some((q) => q !== p && p.el.contains(q.el)));
  if (!ITEM.test(kind) || f.figure || f.landmark === 'nav' || f.landmark === 'footer' || f.landmark === 'header' || (f.copies ?? 1) < 2 || texts.length < 2 || texts.length > 4) return out;
  // small facts before the first line are its overline (Material's list item: a date over the headline)
  const k = texts.findIndex((p) => !factsOf(textOf(p.el))), lead = texts[k], over = texts.slice(0, Math.max(0, k));
  if (!lead) return out;
  const t = textOf(lead.el), ls = shownOf(win, lead.el);
  if (!LEAD.has(lead.name) || wordsIn(t) > 8 || sentence(t) || isTime(t) || aValue(t) || (ls.caps && ls.size < body)) return out;
  const lr = lead.el.getBoundingClientRect();
  for (const p of over) { const ps = shownOf(win, p.el); if (UNDER.has(p.name) && !(ps.caps && ps.size < body) && !p.el.contains(lead.el)) out.set(p.el, { name: 'Meta', only: null }); }
  for (const p of texts.slice(k + 1, k + 4)) {
    const s = textOf(p.el), r = p.el.getBoundingClientRect(), ps = shownOf(win, p.el);
    // under the first line; or, for small facts, after it in its row (Material's trailing supporting text)
    const under = r.top >= lr.bottom - 2, trailing = r.left >= lr.right - 1 && r.top < lr.bottom && r.bottom > lr.top;
    if (!UNDER.has(p.name) || !(under || trailing) || aValue(s) || (ps.caps && ps.size < body) || lead.el.contains(p.el) || p.el.contains(lead.el)) continue;
    const name = factsOf(s) ? 'Meta' : !under ? null : wordsIn(s) >= 6 || sentence(s) ? 'Description' : wordsIn(s) <= 5 && f.stacked && !/Link|button/.test(p.name) ? 'Supporting text' : null;
    if (name) out.set(p.el, { name, only: name === 'Supporting text' ? lead.el : null, under: lead.el });
  }
  if (out.size) out.set(lead.el, { name: 'Title', lead: true, text: t });
  return out;
}

// a against b: 1 when a is louder, -1 when b is, 0 when neither (a trade, or no step the eye can tell)
export const loud = (p) => p.size * Math.sqrt(p.weight / 400);
// A hue drawn on purpose (a link's blue, an accent) is a loudness of its own that lightness does not measure: a blue
// link set beside black words is lighter and still the one the eye takes first (found on a saved site, where the
// terms of a description list are the browser's blue links). So lightness decides only between pieces drawn in greys:
// an OKLab chroma under 0.06, past the 0.04 that tinted greys reach (Tailwind's slate-500 is 0.04).
export const HUED = 0.06;
export function louder(a, b) {
  const r = Math.log(loud(a) / loud(b)) / Math.log(1 + LENGTH);
  if (r >= 1) return 1; if (r <= -1) return -1;
  if ((a.chroma ?? 0) >= HUED || (b.chroma ?? 0) >= HUED) return 0;
  const d = a.lift - b.lift; return d >= EMPHASIS_L ? 1 : d <= -EMPHASIS_L ? -1 : 0;
}
// how far a piece's words stand from grey: the chroma of their colour in OKLab
const sameLine = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), m = q.top + q.height / 2; return m >= p.top && m <= p.bottom; };
const hasWords = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
export const chromaOf = (win, el) => {
  const t = hasWords(el) ? el : [...el.querySelectorAll("*")].find(hasWords) ?? el, m = /rgba?\(([^)]+)\)/.exec(win.getComputedStyle(t).color);
  if (!m) return 0; const [r, g, b] = m[1].split(/[ ,/]+/).map(Number), [, A, B] = oklab([r / 255, g / 255, b / 255]); return Math.hypot(A, B);
};
const shownAt = (win, el) => ({ ...shownOf(win, el), chroma: chromaOf(win, el) });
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
  // one drawn once among its siblings but built with the same element and classes as others elsewhere on the page (the
  // cards of two columns, each column its own parent) is a copy of them too, when its build names a class: a bare
  // <div> is nobody's build
  const solo = (e) => e.hasAttribute('data-plumb-source') || [...e.classList].some((c) => !/active|current|selected|hover|focus/.test(c));
  for (const [root, copies] of roots) { const k = copies > 1 && root.parentElement ? `${pid(root.parentElement)}|${build(root)}` : solo(root) ? `solo|${build(root)}` : root; (kinds.get(k) ?? kinds.set(k, []).get(k)).push(root); }
  let right = 0, wrong = 0, built = 0; const found = [], compared = new Set(), paired = new Set();
  const ranked = (p, own) => {
    const o = own.get(p.el), shown = shownAt(win, p.el);
    // a part the names rank keeps its name; one they leave unranked takes its place in the item's order
    const name = o && (o.lead ? p.name !== 'Title' : !RANK[p.name]) ? o.name : p.name;
    const rank = (/heading|title/i.test(name) && name !== 'Title' && shown.size <= body * 1.1) || (shown.caps && shown.size < body) ? 0 : RANK[name] ?? 0;
    return { ...p, name, shown, rank, only: name === o?.name ? o.only ?? null : null, built: !!o?.lead && p.name !== 'Title', ordered: name !== p.name };
  };
  // each pair of ranked parts in one copy, told to the tally of its kind
  const count = (tally, root, parts) => {
    for (let i = 0; i < parts.length; i++) for (let j = 0; j < parts.length; j++) {
      const hi = parts[i], lo = parts[j]; if (hi.rank <= lo.rank) continue;
      // a part is never compared with one inside it, or with a piece of its own sentence
      if (hi.el.contains(lo.el) || lo.el.contains(hi.el)) continue;
      // supporting text is held against its own title alone; under a first line the item's order found, words a size
      // step larger may be what a small label labels, and are left out
      if (lo.only && lo.only !== hi.el) continue;
      if (hi.built && Math.log(lo.shown.size / hi.shown.size) / Math.log(1 + LENGTH) >= 1) continue;
      // two pieces are one pair once, in the largest component that holds them (a card and the row inside it both
      // hold its title and its date)
      const pair = `${pid(hi.el)}|${pid(lo.el)}`; if (paired.has(pair)) continue;
      // A time or a small fact on the same line as the words that name it is a value beside its key ("Design 12:06:18"), and
      // a sheet of keys and values draws the value louder on purpose, as a <dl> of short values does (below). Found
      // by use, 2026-12-29: a list of hours per project came out as "the time is louder than the title".
      if (factsOf(textOf(lo.el)) && sameLine(hi.el, lo.el)) continue;
      const v = louder(hi.shown, lo.shown); if (!v) continue;
      compared.add(hi.el); compared.add(lo.el); paired.add(pair);
      const t = `${hi.name}>${lo.name}`, x = tally.get(t) ?? tally.set(t, { hi, lo, right: 0, wrong: 0, how: new Set(), at: null, built: hi.built || hi.ordered || lo.ordered }).get(t);
      if (v > 0) x.right++; else { x.wrong++; for (const w of ways(hi.shown, lo.shown)) x.how.add(w); x.at ??= root.getBoundingClientRect(); x.hiText ??= (hi.el.innerText ?? '').trim().slice(0, 40); x.loText ??= (lo.el.innerText ?? '').trim().slice(0, 40); }
    }
  };
  // one decision a kind of component and pair of names: the way most of its copies draw it
  const decide = (tally, list, name, label = null) => {
    for (const x of tally.values()) {
      if (x.built) built++;
      // which way round a kind is drawn is a habit of its copies, held to the bar every habit is (base, WORTH): 9 of 16 is
      // no habit either way, and is counted for neither
      const way = Math.log2((x.wrong + 0.5) / (x.right + 0.5));
      if (x.wrong > x.right && way < WORTH && x.wrong + x.right > 1) continue;
      if (x.wrong > x.right) { wrong++; found.push({ x, list, name, label }); } else right++;
    }
  };
  // copies found across the page are held to also say the same number of things; the rest stay alone
  const blocks = (e) => [e, ...e.querySelectorAll('*')].filter((x) => [...x.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim()) && x.getBoundingClientRect().width > 0).length;
  const lists = [];
  for (const [key, all] of kinds) {
    if (typeof key !== 'string' || !key.startsWith('solo|') || all.length < 2) { lists.push(all); continue; }
    const by = new Map(); for (const r of all) { const b = blocks(r); (by.get(b) ?? by.set(b, []).get(b)).push(r); }
    for (const l of by.values()) if (l.length > 1) lists.push(l); else lists.push(...l.map((r) => [r]));
  }
  // the largest first: kinds drawn most often, then the one that covers most
  const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
  lists.sort((a, b) => b.length - a.length || area(b[0]) - area(a[0]));
  for (const list of lists) {
    // each copy's parts, and the order its item is built in
    const reads = []; let name = null; const n = list.length;
    for (const root of list) {
      let f; try { f = componentFacts(win, root, n, ctx); } catch { continue; }
      name ??= f; let kind = 'Group'; try { kind = componentName(f, ctx).name; } catch { /* a group */ }
      reads.push({ root, f, order: itemOrder(win, f, kind, body, f.parts) });
    }
    // the item's order holds for the kind when most copies are built that way, and their first lines differ (a first
    // line the same in two copies is a key, its value drawn louder on purpose)
    const leads = reads.map((r) => [...r.order.values()].find((v) => v.lead)?.text).filter(Boolean);
    const holds = leads.length * 2 >= reads.length && new Set(leads).size === leads.length, none = new Map();
    const tally = new Map();
    for (const { root, f, order } of reads) {
      const parts = f.parts.filter((p) => p.el?.nodeType === 1 && (allowed.has(p.el) || [...p.el.querySelectorAll('*')].some((x) => allowed.has(x)))).map((p) => ranked(p, holds ? order : none)).filter((p) => p.rank);
      count(tally, root, parts);
    }
    decide(tally, list, name);
  }
  // A description list: each term over its definition, when most definitions are phrases (a list of short values is a
  // sheet of keys and values). One decision a list. Terms already compared inside a component are not again.
  for (const dl of win.document.querySelectorAll('dl')) {
    const rows = []; let term = null;
    for (const c of dl.querySelectorAll(':scope > dt, :scope > dd, :scope > div > dt, :scope > div > dd')) {
      if (c.localName === 'dt') term = c; else if (term && textOf(c)) rows.push([term, c]);
    }
    const said = rows.filter(([t, d]) => !compared.has(t) && !compared.has(d) && textOf(t) && wordsIn(textOf(t)) <= 8 && !sentence(textOf(t)) && (wordsIn(textOf(d)) >= 4 || sentence(textOf(d))) && !factsOf(textOf(d)));
    if (rows.length < 2 || said.length * 2 < rows.length || new Set(said.map(([t]) => textOf(t))).size < said.length) continue;
    const tally = new Map();
    for (const [t, d] of said) {
      const r = (t.getBoundingClientRect()); if (r.width < 2 || r.height < 2 || d.getBoundingClientRect().width < 2) continue;
      count(tally, dl, [{ el: t, name: 'Term', shown: shownAt(win, t), rank: 4, built: true }, { el: d, name: 'Definition', shown: shownAt(win, d), rank: 3 }]);
    }
    decide(tally, [dl], null, 'Description list');
  }
  const pairs = right + wrong, odds = base(right, pairs);
  const all = found.map(({ x, list, name, label }) => {
    const C = name ? (() => { try { return componentFacts(win, list[0], list.length, ctx); } catch { return null; } })() : null;
    const at = x.at, sy = win.scrollY, sx = win.scrollX;
    return { high: x.hi.name, low: x.lo.name, component: label ?? (C ? nameOfComponent(C, ctx) : 'Group'), copies: list.length, wrongIn: x.wrong, of: x.wrong + x.right, how: [...x.how], at: { x: Math.round(at.left + sx), y: Math.round(at.top + sy), w: Math.round(at.width), h: Math.round(at.height) }, highText: x.hiText, lowText: x.loText };
  });
  // the wrong pairs are said as misses only where the page has the habit they break; else they are kept as `against`
  const misses = odds >= WORTH ? all : [];
  return { pairs, right, wrong, built, odds, weigh: weigh(odds), held: odds >= WORTH, misses, lines: misses.map(hierarchyLine), against: odds >= WORTH ? [] : all.map(hierarchyLine) };
}

const nameOfComponent = (facts, ctx) => componentName(facts, ctx).name;

// "the date is louder than the title in 4 of 4 cards" (used by run.js and story.js)
export function hierarchyLine(m) {
  const lc = (s) => s.toLowerCase(), many = m.of > 1 ? ` in ${m.wrongIn} of ${m.of} ${lc(m.component)}${m.of === 1 || /s$/.test(m.component) ? '' : 's'}` : ` in the ${lc(m.component)}`;
  const how = m.how.length ? ` (${m.how.join(' and ')})` : '';
  return `the ${lc(m.low)}${m.lowText ? ` "${m.lowText}"` : ''} is louder than the ${lc(m.high)}${m.highText ? ` "${m.highText}"` : ''}${many}${how}`;
}
