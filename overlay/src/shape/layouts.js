// Three layouts for this (G in the live view, onpage.js). Runs in the page, on its own elements.
//
// The owner's ask (2026-11-13): "pick one card and say show me 3 different layouts", without making the person's app
// dull. A senior designer asked the same thing does three things in order: sees what the card is made of (a picture,
// a title, a line under it, a link), moves those parts into arrangements the rest of the page would recognise, and
// throws away the ones that break the page's own habits. This file does the same, built only from what the page
// already keeps: the spaces it uses again and again, the lines its things start on, the columns its copies sit in.
// Type, colour and corners are never changed: a layout moves parts, it does not restyle them.
//
//   componentAt(win, el)     → the component a pointed element belongs to: { root, box, copies, container, slots,
//                               kind, axis } or null. A component is a thing the page draws more than once from one
//                               line of code (its stamp, src/stamp.ts; or, on a page with no stamps, the same tag,
//                               classes and children), climbed to the largest element still drawn that many times;
//                               with no copies, the nearest box of two or more parts
//   systemOf(win, reading)   → the page's own steps (spaces used at least three times) and lines (left edges three
//                               or more things keep), from a survey reading (survey.js)
//   threeLayouts(win, comp, sys, reading) → { base, all, picks }: every arrangement the moves below make, each judged
//                               on the page itself, and the best three that differ from each other and from today.
//                               Each pick: { key, sets: [[el, prop, value]], words, fits, score, measured }; every
//                               arrangement that lost says why (`lost`)
//   snapshot(els) / putBack(snap)   an element's style attribute kept to the letter and put back
//   writeAsk(win, comp, pick, sys)  → { drawn, els: [{ n, at, text, ops }], skipped }: the layout as class changes on
//                               the lines that draw it, for src/shape-layout-write.ts. Called with the page as it was
//
// The moves, a small grammar over the component's parts:
//   stack        the parts one under another (a card), in an order
//   side         the picture beside the words, at the start or the end; the words in the column beside it
//   line         words at the start, the loudest part (a figure, a title) at the end of the same line
//   order        the loudest text first, or a short label over it; spaces stay with their places, not their parts
//   align        start, or centred (stacks only)
//   density      the page's own next tighter or looser step for the spaces inside
//   columns      the copies two, three or four to a row on the page's own column gap; with the picture beside the
//                words, half as many, so each picture keeps the column it had
//   over         the picture as the card's ground and its words over it at its foot: offered only when the words read
//                on the picture's own pixels under them (pixels.js; a picture the page cannot read, from the screen),
//                as they are, or on a veil of one of the page's own colours at a strength it lays colour at elsewhere
//                (light under dark words, dark under light ones: the weakest that makes them read), or on a fade the
//                page lays over a picture somewhere; never a colour or a strength the page does not use
//   dense        a long list (a feed, a register) as it is, its spaces one step tighter or looser on the page's own
//                steps: what a list read down one column can change and still be itself
//   compact      each row of a list on one line, the title taking the room and its details a column at the end
// The judge, on every arrangement, with it set on every copy and the page read again: nothing cut or overlapping,
// nothing out of its card, no column of words too narrow to read, the title not broken into a tower, the eye's groups
// still the component's parts (the parts of one copy nearer each other than to the next copy, by the ratio past which
// the farther grouping is not seen, seen.js), its edges on the page's own lines, and the page as one description
// (story.js): an arrangement that makes it longer to write down asks the page to keep a habit it did not have.
// *The weights between the judge's terms are ours*, tuned on crafting-ui and the messy dashboard; each reason a
// layout loses is a principle above.

import { survey } from './survey.js';
import { story } from './story.js';
import { declaredBy, drawn as drawnEls } from './code.js';
import { read } from './read.js';
import { settle, grow, boxOf as nodeBox } from './seen.js';
import { copies as copySets, shapeOf } from './copies.js';
import { underWords, judge, readAhead, pageVeils, chooseVeil, veilOf, inkNow, short } from './pixels.js';
import { plural } from './names.js';
import { copiesAt } from './alike.js';

const STAMP = 'data-plumb-source';
const VEIL = 'rgba(0, 0, 0, 0)'; // the veil's place, held while the page's own veil is chosen under the words
const RATIO = 1.5; // seen.js: past this ratio of gaps the farther grouping is almost never seen (Kubovy and Wagemans)
const MEDIA = 'img,video,canvas,picture,svg,iframe';
const px = (v) => parseFloat(v) || 0;
const r1 = (v) => Math.round(v * 10) / 10;

const shown = (win, el) => {
  if (!el || el.nodeType !== 1) return false;
  const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
  const s = win.getComputedStyle(el);
  return s.display !== 'none' && s.visibility !== 'hidden' && px(s.opacity) > 0.01 && s.position !== 'absolute' && s.position !== 'fixed';
};
// drawn at all, wherever it is placed: a site builder (Framer) sets a card's parts by absolute position, and they are
// its parts all the same (a part fixed to the window is the window's, not the component's)
const drawnAt = (win, el) => {
  if (!el || el.nodeType !== 1) return false;
  const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
  const s = win.getComputedStyle(el);
  return s.display !== 'none' && s.visibility !== 'hidden' && px(s.opacity) > 0.01 && s.position !== 'fixed';
};
// the parts of a box: what flows in it; where nothing does but its parts are each placed by position, those
const kids = (win, el) => { const flowing = [...el.children].filter((c) => shown(win, c)); if (flowing.length >= 1) return flowing; return [...el.children].filter((c) => drawnAt(win, c)); };
const placed = (win, el) => /absolute/.test(win.getComputedStyle(el).position);
const boxOf = (win, el) => { const r = el.getBoundingClientRect(); return { x: r.left + win.scrollX, y: r.top + win.scrollY, w: r.width, h: r.height }; };
const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
const words = (el) => (el.textContent ?? '').trim().replace(/\s+/g, ' ');

// What a page with no stamps draws as one thing: the tag, its steady classes, and the tags of what it holds
// (a site builder writes a class of its own on every instance, so a page with no stamps is matched by what an element
// holds, two levels down)
const tree3 = (el, d = 0) => `${el.localName}${d < 2 && el.children.length ? `(${[...el.children].map((c) => tree3(c, d + 1)).join(',')})` : ''}`;
const shapeKey = (el) => tree3(el);
const keyOf = (el) => el.getAttribute(STAMP) ?? shapeKey(el);

function copiesOf(win, el, cache) {
  if (cache.has(el)) return cache.get(el);
  const k = keyOf(el), stamped = el.hasAttribute(STAMP);
  const all = [...win.document.querySelectorAll(stamped ? `[${STAMP}="${CSS.escape(k)}"]` : el.localName)].filter((e) => (stamped || shapeKey(e) === k) && shown(win, e));
  // one copy inside another is a list drawn inside itself, not two copies side by side
  // (the element itself always stays: of two alike nested in each other, the one at its level is the copy)
  const level = all.filter((e) => e === el || (!e.contains(el) && !el.contains(e)));
  const out = level.filter((e) => e === el || !level.some((o) => o !== e && o.contains(e))).slice(0, 80);
  if (!out.includes(el)) out.unshift(el);
  cache.set(el, out);
  return out;
}

// the leaves a person reads or looks at inside an element: blocks of text and pictures
function leavesOf(win, el) {
  const out = [];
  const walk = (e) => {
    if (!drawnAt(win, e) && e !== el) return;
    if (e.matches(MEDIA)) { const b = e.getBoundingClientRect(); if (b.width >= 8 && b.height >= 8) out.push({ el: e, kind: 'media', w: b.width, h: b.height }); return; }
    if (ownText(e) && words(e)) { const s = win.getComputedStyle(e); out.push({ el: e, kind: 'text', size: px(s.fontSize), weight: Number(s.fontWeight) || 400, chars: words(e).length }); }
    for (const c of e.children) walk(c);
  };
  walk(el);
  // a picture drawn as a background is a picture too
  if (!out.some((l) => l.kind === 'media')) for (const e of [el, ...el.querySelectorAll('*')].slice(0, 60)) { if (/url\(/.test(win.getComputedStyle(e).backgroundImage) && shown(win, e)) { const b = e.getBoundingClientRect(); out.push({ el: e, kind: 'media', w: b.width, h: b.height }); break; } }
  return out;
}
// how loud a block of text is: its size, weighted a little by how heavy it is (bold 700 reads as a step up)
const loudness = (l) => l.size * Math.sqrt(l.weight / 400);

// On a page with no stamps, the copies are the ones the seen picture finds (copies.js): neighbours in a row or a column
// built the same way. A grid's cards are found as the cells of its alike rows. Each copy is the element that holds all
// its units. The pointed element's copy set is the smallest that holds it.
let seenCache = null;
function seenCopies(win, target) {
  if (!seenCache || seenCache.at !== win.document.querySelectorAll('body *').length) {
    const got = read(win); got.units = settle(got.units);
    const tree = grow(got.units, 'chance'), units = got.units, { sets } = copySets(tree, units, nodeBox);
    const unitsIn = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); for (const c of n.children ?? []) unitsIn(c, out); return out; };
    const elOf = (n) => { const els = unitsIn(n).map((i) => { const e = got.els[i].el; return e.nodeType === 1 ? e : e.parentElement; }).filter(Boolean); if (!els.length) return null; let a = els[0]; while (a && !els.every((e) => a.contains(e))) a = a.parentElement; return a; };
    const groups = [];
    for (const set of sets) {
      groups.push(set.nodes.map(elOf));
      // the cells of alike rows: each row's children, when they are built alike too
      const cells = set.nodes.flatMap((n) => n.children ?? []);
      if (cells.length >= 4 && cells.every((c) => c.type !== 'unit' && shapeOf(c, units) === shapeOf(cells[0], units))) groups.push(cells.map(elOf));
    }
    seenCache = { at: win.document.querySelectorAll('body *').length, groups: groups.map((g) => [...new Set(g.filter(Boolean))]).filter((g) => g.length >= 2) };
  }
  const hits = seenCache.groups.filter((g) => g.some((e) => e.contains(target))).map((g) => ({ g, root: g.find((e) => e.contains(target)) })).filter(({ root }) => leavesOf(win, root).length >= 2);
  if (!hits.length) return null;
  const best = hits.reduce((a, b) => (b.root.getBoundingClientRect().width * b.root.getBoundingClientRect().height < a.root.getBoundingClientRect().width * a.root.getBoundingClientRect().height ? b : a));
  // the largest of the alike sets that hold it at one element per copy: a card, not its caption
  const big = hits.filter((h) => h.g.length >= 2).reduce((a, b) => (b.root.contains(a.root) && b.root.getBoundingClientRect().height <= win.innerHeight * 1.4 ? b : a), best);
  return { root: big.root, copies: [big.root, ...big.g.filter((e) => e !== big.root)] };
}

/** The component a pointed element belongs to, or null. */
export function componentAt(win, target) {
  const doc = win.document, cache = new Map(), chain = [];
  const el0 = target?.nodeType === 1 ? target : target?.parentElement;
  // a page with no stamps: its copies as they are drawn (alike.js: the same parts in the same arrangement, set out as a
  // series, wherever each part is placed), else as the seen picture groups them
  if (el0 && !doc.querySelector(`[${STAMP}]`)) { let got = null; try { got = copiesAt(win, el0); } catch { got = null; } got ??= seenCopies(win, el0); if (got) return ahead(win, describe(win, got.root, got.copies)); }
  for (let e = target?.nodeType === 1 ? target : target?.parentElement; e && e !== doc.body && e !== doc.documentElement; e = e.parentElement) chain.push(e);
  const tall = win.innerHeight * 1.4, wide = win.innerWidth * 0.97;
  const fits = (e) => { const r = e.getBoundingClientRect(); return r.height <= tall && r.width <= wide; };
  const parts = (e) => leavesOf(win, e).length;
  let low = -1;
  for (let i = 0; i < chain.length; i++) { const e = chain[i]; if (!fits(e)) break; if (copiesOf(win, e, cache).length >= 2 && parts(e) >= 2 && kids(win, e).length >= 1) { low = i; break; } }
  let root = null, copies = [];
  if (low >= 0) {
    // climbed to the largest element still drawn as many times: a title's block is drawn seven times, and so is the
    // card round it; the grid round the cards once
    // (or fewer times, when the element round it is drawn only for some of them: a list whose live rows are links
    // and the rest are not; never to an element that holds two of them, which is their list)
    const low0 = copiesOf(win, chain[low], cache); let top = low;
    for (let j = low + 1; j < chain.length && fits(chain[j]); j++) { const up = copiesOf(win, chain[j], cache); if (up.length < 2 || up.some((u) => low0.filter((c) => u.contains(c)).length > 1)) break; top = j; }
    root = chain[top]; copies = copiesOf(win, root, cache);
  } else {
    // drawn once: the nearest element of two or more parts that is drawn as a box, or holds two blocks side by side
    // (a box drawn round it first: a hero's panel, a card; else the nearest element holding two blocks)
    const can = (e) => fits(e) && kids(win, e).length >= 2 && parts(e) >= 2 && e.getBoundingClientRect().width < win.innerWidth * 0.9;
    root = chain.find((e) => can(e) && drawnBox(win, e)) ?? chain.find(can) ?? null;
    if (!root) return null;
    copies = [root];
  }
  return ahead(win, describe(win, root, copies));
}

// The copies whose pictures a layout over them is judged on: the one pointed at first, then those on the screen, then
// the rest, eight at most (a picture read from its own bytes needs no screen; one read from the screen does)
const judgedCopies = (win, comp, m) => {
  const on = (c) => { const b = c.slots[m]?.getBoundingClientRect(); return !!b && b.bottom > 0 && b.top < win.innerHeight && b.right > 0 && b.left < win.innerWidth; };
  const first = comp.copies.find((c) => c.root === comp.root) ?? comp.copies[0], rest = comp.copies.filter((c) => c !== first);
  return [first, ...rest.filter(on), ...rest.filter((c) => !on(c))].filter(Boolean).slice(0, 8);
};
// A component pointed at: the pictures of its copies the page cannot read itself start being read (pixels.js: fetched
// again by the window, or taken from the screen), so that by the time it is chosen they can be judged
function ahead(win, comp) {
  try { const m = comp?.slots.findIndex((x) => x.kind === 'media') ?? -1; if (m >= 0 && comp.axis === 'y') for (const c of judgedCopies(win, comp, m)) readAhead(win, c.slots[m]); } catch { /* reading ahead never stops pointing */ }
  return comp;
}

function describe(win, root, copies) {
  // the element whose children are the parts: through a wrapper that holds everything (a card that is one link)
  const inner = (r) => { let b = r; for (let k = 0; k < 4; k++) { const c = kids(win, b); if (c.length === 1 && !ownText(b) && !c[0].matches(MEDIA)) b = c[0]; else break; } return b; };
  const box = inner(root), slotEls = kids(win, box);
  if (slotEls.length < 2 && !ownText(box)) return null;
  // parts built alike, each a picture or a block of its own, are copies of one thing and not the parts of one: a
  // carousel's slides, a gallery's tiles (a swiper read as one card of five parts, 2026-12-03). Its layout is theirs
  const alike = new Map(); for (const e of slotEls) { const k = shapeKey(e); alike.set(k, (alike.get(k) ?? 0) + 1); }
  const most = Math.max(0, ...alike.values());
  if (most >= 3 && most * 3 >= slotEls.length * 2 && slotEls.every((e) => e.querySelector(MEDIA) || e.matches(MEDIA) || leavesOf(win, e).length >= 2)) return null;
  const leaves = leavesOf(win, root), texts = leaves.filter((l) => l.kind === 'text');
  const loudest = texts.length ? texts.reduce((a, l) => (loudness(l) > loudness(a) ? l : a)) : null;
  const rb = box.getBoundingClientRect();
  const slots = slotEls.map((el) => {
    const ls = leaves.filter((l) => el === l.el || el.contains(l.el)), b = el.getBoundingClientRect(), media = ls.filter((l) => l.kind === 'media'), chars = ls.filter((l) => l.kind === 'text').reduce((n, l) => n + l.chars, 0);
    const big = media.some((m) => m.w * m.h >= 0.35 * b.width * b.height && Math.max(m.w, m.h) > 48);
    const press = el.matches('a[href],button,[role="button"]') || (ls.length === 1 && !!ls[0].el.closest('a[href],button,[role="button"]') && el.contains(ls[0].el.closest('a[href],button,[role="button"]')));
    // a part with no words and no picture is a drawn shape (a check circle, a dot, a bar): a mark
    const kind = big && chars < 4 ? 'media' : !chars ? 'mark' : loudest && ls.includes(loudest) ? 'title' : press && chars < 40 ? 'action' : 'text';
    return { el, kind, box: { w: b.width, h: b.height, x: b.left - rb.left, y: b.top - rb.top }, leaves: ls.length, chars };
  });
  const s = win.getComputedStyle(box);
  // which way its parts run now: side by side when two of them share a row
  const across = slots.some((a, i) => slots.some((b, j) => j > i && a.box.y < b.box.y + b.box.h - 2 && b.box.y < a.box.y + a.box.h - 2));
  const parent = copies.length >= 2 && copies.every((c) => c.parentElement === copies[0].parentElement) ? copies[0].parentElement : null;
  // the same parts in every copy, by place: a copy built differently is left as it is
  const twins = copies.map((c) => { const b = inner(c), k = kids(win, b); return k.length === slotEls.length ? { root: c, box: b, slots: k } : null; }).filter(Boolean);
  const kind = slots.some((x) => x.kind === 'media') ? 'media' : across ? 'row' : 'text';
  return { root, box, boxed: drawnBox(win, root), copies: twins, container: parent, slots, kind, axis: across ? 'x' : 'y', display: s.display, title: loudest?.el ?? null, words: words(loudest?.el ?? root).slice(0, 40) };
}

/** The page's own steps and lines, from a survey reading. */
export function systemOf(win, reading) {
  // a space the page uses three times or more, and that is on its own spacing scale when it keeps one (survey.js)
  const off = new Set(reading?.spacing?.scale?.off ?? []);
  const steps = (reading?.spacing?.values ?? []).filter(([v, n]) => n >= 3 && v >= 2 && v <= 96 && !off.has(v)).map(([v]) => v);
  const lines = (reading?.recipe?.lines?.at ?? []).filter((l) => l.type === 'start' && l.things >= 3).map((l) => l.x);
  const spacing = px(win.getComputedStyle(win.document.documentElement).getPropertyValue('--spacing')) * (/rem/.test(win.getComputedStyle(win.document.documentElement).getPropertyValue('--spacing')) ? 16 : 1);
  return { steps: [...new Set(steps)].sort((a, b) => a - b), lines, unit: spacing || 4 };
}
// the page's step nearest a value, or the next one up or down
const nearest = (steps, v) => (steps.length ? steps.reduce((a, s) => (Math.abs(s - v) < Math.abs(a - v) ? s : a)) : v);
const nextStep = (steps, v, dir) => { const s = dir > 0 ? steps.find((x) => x > v + 0.5) : [...steps].reverse().find((x) => x < v - 0.5); return s ?? null; };

/** An element's style attribute, to put back to the letter. */
export function snapshot(els) { return [...new Set(els)].map((el) => [el, el.getAttribute('style')]); }
// Chromium keeps an inline style changed through el.style apart from the attribute and writes it back lazily; an
// attribute removed while that is pending comes back as style="" when the markup is next read. Reading the attribute
// first settles it, so the removal holds (found by a test: 17 elements kept style="" after Esc).
export function putBack(snap) { for (const [el, was] of snap) { void el.getAttribute('style'); if (was == null) el.removeAttribute('style'); else el.setAttribute('style', was); } }
const setAll = (sets) => { for (const [el, p, v] of sets) el.style.setProperty(p, v); };

// ── the moves ────────────────────────────────────────────────────────────────

// The spaces between the parts as the copy has them now, by place: the space above the second part, the third...
function gapsNow(win, comp) {
  const box = comp.box, s = win.getComputedStyle(box), flow = /flex|grid/.test(s.display);
  const own = comp.axis === 'y' ? px(s.rowGap) : px(s.columnGap);
  return { own: flow ? own : 0, flow, display: s.display, margins: kids(win, box).map((c) => px(win.getComputedStyle(c).marginTop)), pad: px(s.paddingTop) };
}

function plans(win, comp, sys) {
  const out = [], slots = comp.slots, n = slots.length, media = slots.findIndex((x) => x.kind === 'media'), title = slots.findIndex((x) => x.kind === 'title');
  const g = gapsNow(win, comp), rb = comp.root.getBoundingClientRect();
  // the space between parts today: a flex or grid gap, else the space the margins make. Parts of a row stacked one
  // under another are held apart by more than the largest space inside any of them, by the ratio past which the eye
  // reads two groups (seen.js), on the page's own step
  const within = Math.max(0, ...slots.map((x) => innerGap(win, x.el)));
  const inner = comp.axis === 'x' ? sys.steps.find((v) => v >= within * RATIO && v >= (g.own || 0)) ?? nearest(sys.steps, within * RATIO) : g.own || nearest(sys.steps, Math.max(4, ...g.margins.slice(1)));
  const C = comp.container, cs = C && win.getComputedStyle(C), cols = C ? new Set(comp.copies.map((c) => Math.round(c.root.getBoundingClientRect().left))).size : 1;
  const colGap = C ? (/grid|flex/.test(cs.display) ? px(cs.columnGap) || px(cs.rowGap) : 0) : 0, wideC = C ? C.getBoundingClientRect().width - px(cs.paddingLeft) - px(cs.paddingRight) : rb.width;
  const between = C ? (colGap || nearest(sys.steps, 24)) : 0;
  const densities = [0, -1, 1].map((d) => (d ? nextStep(sys.steps, inner, d) : inner)).map((v, k) => (v == null || (k && (v < 4 || v > 48)) ? null : { d: [0, -1, 1][k], v })).filter(Boolean);
  const colsTo = (k) => (C && comp.copies.length >= 2 && k !== cols && k >= 1 && k <= comp.copies.length ? k : null);
  const add = (p) => out.push(p);
  const orders = [slots.map((_, i) => i)];
  // the loudest text first (a figure over its label), when it is not first already and the component has no picture
  if (title > 0 && media < 0 && !slots.slice(0, title).every((x) => x.kind === 'mark')) orders.push([title, ...slots.map((_, i) => i).filter((i) => i !== title)]);
  // a picture after its words (a title over its picture), for a card whose picture leads
  if (media === 0 && n >= 2) orders.push([...slots.map((_, i) => i).filter((i) => i !== media), media]);
  // (a small mark, an icon, leads what it marks and never trails it: only a bar may close a card)
  // a drawn mark (a progress bar, a rule) moved to the card's top edge or its foot, where a mark closes or opens a card
  if (comp.axis !== 'x') slots.forEach((x, i) => { if (x.kind !== 'mark') return; if (i !== 0) orders.push([i, ...slots.map((_, j) => j).filter((j) => j !== i)]); if (i !== n - 1 && markName(x) === 'bar') orders.push([...slots.map((_, j) => j).filter((j) => j !== i), i]); });
  // a row of many parts is not stacked into a tower: its details go under its title instead (`two`, below)
  // A row in a list stacked as a card only pays as a grid of cards: one card to a row only makes the list longer
  const many = comp.copies.length >= 2 && comp.container;
  if (comp.axis !== 'x' || n <= 3) for (const order of orders) for (const dn of densities) {
    if (comp.axis !== 'x' || !many) add({ flow: 'stack', order, gap: dn.v, density: dn.d, cols: null, align: 'start' });
    // centred only when every part centres whole: a part that is itself a row (a title with its date at the far end)
    // would stay spread while the rest centre, and the card would hold two alignments
    if (media < 0 && comp.kind !== 'row' && slots.every((x) => x.kind === 'mark' || x.leaves === 1)) add({ flow: 'stack', order, gap: dn.v, density: dn.d, cols: null, align: 'center' });
    for (const k of [cols - 1, cols + 1, comp.axis === 'x' ? 2 : null, comp.axis === 'x' ? 3 : null]) if (colsTo(k)) add({ flow: 'stack', order, gap: dn.v, density: dn.d, cols: k, align: 'start' });
  }
  if (media >= 0 && n >= 2) {
    // the picture beside the words. In a grid of copies, half as many to a row, and the picture as wide as a column
    // was, so it keeps the column it had; alone, a third of the card, on the page's step
    const half = colsTo(Math.max(1, Math.round(cols / 2)));
    // in a grid of an even number of columns, each copy spans two of them: the picture keeps the column it had, the
    // words take the next, and whatever else shares the grid keeps its own single column
    const tracks = C && /grid/.test(cs.display) ? cs.gridTemplateColumns.split(' ').filter(Boolean).length : 0;
    const track = tracks ? r1((wideC - (tracks - 1) * between) / tracks) : 0;
    for (const end of [false, true]) for (const dn of densities) if (tracks >= 2 && tracks % 2 === 0 && track - dn.v >= 180 - track) add({ flow: 'side', end, gap: dn.v, density: dn.d, cols: null, span: 2, pic: track, align: 'start' });
    for (const end of [false, true]) for (const dn of densities) {
      if (half) { const w = (wideC - (half - 1) * between); const card = w / half, pic = r1((wideC - (cols - 1) * between) / cols); if (card - pic - dn.v >= 180) add({ flow: 'side', end, gap: dn.v, density: dn.d, cols: half, pic, align: 'start' }); }
      const pic = Math.round(rb.width / 3 / sys.unit) * sys.unit;
      if (rb.width - pic - dn.v >= 180) add({ flow: 'side', end, gap: dn.v, density: dn.d, cols: null, pic, align: 'start' });
    }
  }
  // two parts side by side, the other way round: a hero's figure at the start and its words after it
  if (comp.axis === 'x' && n === 2 && /flex|grid/.test(g.display)) add({ flow: 'swap', gap: inner, density: 0, cols: null, align: 'start' });
  if (comp.axis === 'x' && title >= 0 && n >= 3) {
    // a row of many parts on two lines: what comes before the title (a mark) and a last action at the end each take
    // both lines; the title on the first, the details after it on the second, under the title, each as wide as it is
    const lead = slots.slice(0, title).every((x) => x.kind === 'mark' || x.kind === 'media') ? title : 0, tail = slots.at(-1).kind === 'action' || slots.at(-1).kind === 'mark' ? 1 : 0;
    const under = n - lead - 1 - tail;
    if (under >= 2) for (const dn of densities) for (const k of [null, comp.container ? 2 : null]) if (k === null || colsTo(k)) add({ flow: 'two', lead, tail, gap: dn.v, density: dn.d, cols: k, align: 'start' });
  }
  // the picture as the card's ground, its words over it at its foot: a picture across the card, words in their own
  // parts; with the page's own veil or fade when it lays one over a picture somewhere (and the words sit in one part,
  // the one the veil is laid on)
  if (media >= 0 && n >= 2 && comp.axis === 'y' && slots[media].box.w >= 0.6 * comp.box.getBoundingClientRect().width && slots.every((x, i) => i === media || x.kind !== 'media')) {
    add({ flow: 'over', gap: 0, density: 0, cols: null, align: 'start' });
    // under the words, a veil of one of the page's own colours at a strength it lays elsewhere (the weakest that makes
    // them read, chosen as they are judged), a fade of one of its colours from solid at the words' foot to clear above
    // them, or a fade it lays over a picture somewhere. A veil is one band under the whole block of words: words in
    // several parts (a title, a line, a link) each lay it, with the spaces between them moved into their own padding so
    // the band runs unbroken (laid with the spaces as margins it fell into stripes, on a blog card, 2026-12-03). A fade
    // only under words in one part: across several it would need a stop that moves with each copy's words
    const veils = sys.veils ??= pageVeils(win, comp.copies.map((c) => c.root));
    // (tried even on a page with no strength of its own, so it says why none is laid)
    add({ flow: 'over', scrim: 'choose', gap: 0, density: 0, cols: null, align: 'start' });
    if (n === 2) {
      add({ flow: 'over', scrim: 'choose', ramp: true, gap: 0, density: 0, cols: null, align: 'start' });
      veils.fades.slice(0, 2).forEach((f, k) => add({ flow: 'over', scrim: f, fade: k + 1, gap: 0, density: 0, cols: null, align: 'start' }));
    }
  }
  // a list read down one column (a feed, a register): it stays as it is, its spaces one step tighter or looser on the
  // page's own steps; and, where each row stacks a title over a few short details, each row on one line
  const column = comp.copies.length >= 4 && comp.copies.every((c) => Math.abs(c.root.getBoundingClientRect().left - rb.left) < 2);
  if (column) for (const d of [-1, 1]) { const dn = denseSets(win, comp, sys, d, true); if (dn.length) add({ flow: 'dense', gap: 0, density: d, cols: null, align: 'start' }); }
  if (column && comp.axis === 'y' && n >= 2 && n <= 4 && media < 0 && title >= 0 && !/table/.test(g.display) && slots.every((x, i) => (i === title ? x.chars <= 90 : x.chars <= 40) && x.kind !== 'media')) add({ flow: 'compact', gap: nearest(sys.steps, 16), density: 0, cols: null, align: 'start' });
  // (only a title that is one short piece of text: a figure, a name; a heading with its own row of parts is not)
  if (comp.axis !== 'x' && title >= 0 && n >= 2 && media < 0 && slots[title].leaves === 1 && slots[title].chars <= 24) {
    // the words at the start of one line, the loudest part at its end: a figure beside its label
    for (const dn of densities) { add({ flow: 'line', gap: dn.v, density: dn.d, cols: null, align: 'start' }); for (const k of [1, 2]) if (colsTo(k)) add({ flow: 'line', gap: dn.v, density: dn.d, cols: k, align: 'start' }); }
  }
  return out.map((p) => ({ ...p, key: keyFor(p) }));
}
const keyFor = (p) => `${p.flow}${p.end ? '-end' : ''}${p.span ? `-span${p.span}` : ''}${p.scrim ? `-veil${p.fade ?? ''}${p.ramp ? '-fade' : ''}` : ''}|${p.order?.join('') ?? ''}|${p.align}|${p.cols ?? '-'}|${p.density}`;

// A list's spaces one step tighter (-1) or looser (+1) on the page's own steps: the padding at the top and bottom of
// each row (of its cells, in a table), the space between its parts, and the gap between the rows. `probe`: only
// whether anything would change.
function denseSets(win, comp, sys, d, probe = false) {
  const out = [], step = (v) => (v >= 2 ? nextStep(sys.steps, v, d) : null), put = (el, p, v) => out.push([el, p, `${v}px`]);
  for (const c of (probe ? comp.copies.slice(0, 1) : comp.copies)) {
    const B = c.box, s = win.getComputedStyle(B), row = /table-row/.test(s.display);
    for (const el of row ? c.slots : [B]) { const es = win.getComputedStyle(el); for (const side of ['padding-top', 'padding-bottom']) { const v = step(px(es.getPropertyValue(side))); if (v != null) put(el, side, v); } }
    // (only the spaces down the list: a row's parts keep the spaces between them across)
    if (!row && /flex|grid/.test(s.display) && comp.axis === 'y') { const v = step(px(s.rowGap)); if (v != null) put(B, 'row-gap', v); }
    if (!/flex|grid/.test(s.display)) c.slots.slice(1).forEach((el) => { const v = step(px(win.getComputedStyle(el).marginTop)); if (v != null) put(el, 'margin-top', v); });
  }
  const C = comp.container; if (C) { const cs = win.getComputedStyle(C); if (/flex|grid/.test(cs.display)) { const v = step(px(cs.rowGap)); if (v != null) put(C, 'row-gap', v); } }
  return out;
}

// One arrangement as declarations on every copy (and the grid round them). Spaces belong to places: the part that
// comes second takes the space the second part had, whatever it is.
function setsFor(win, comp, p, sys) {
  const sets = [], g = gapsNow(win, comp), n = comp.slots.length;
  if (p.flow === 'dense') return denseSets(win, comp, sys, p.density);
  const varies = (i) => { const ws = comp.copies.map((c) => c.slots[i].getBoundingClientRect().width); return Math.max(...ws) - Math.min(...ws) > 1 ? 1 : 0; };
  for (const c of comp.copies) {
    const B = c.box, S = c.slots, put = (el, prop, v) => sets.push([el, prop, String(v)]);
    if (p.flow === 'stack') {
      put(B, 'display', 'grid'); put(B, 'grid-template-columns', 'minmax(0, 1fr)'); put(B, 'align-content', 'start');
      // each part keeps its own width: a badge or a round mark is never stretched across the card
      put(B, 'row-gap', `${g.flow || comp.axis === 'x' ? p.gap : 0}px`); put(B, 'column-gap', '0px'); put(B, 'justify-items', p.align === 'center' ? 'center' : 'start'); put(B, 'align-items', 'start');
      // one part moved to the front or the back: only it takes an order (the first, or the last), the rest keep theirs
      const moved = p.order[0] !== 0 ? p.order[0] : p.order.at(-1) !== n - 1 ? p.order.at(-1) : -1;
      const inner = B.getBoundingClientRect().width - px(win.getComputedStyle(B).paddingLeft) - px(win.getComputedStyle(B).paddingRight);
      p.order.forEach((i, k) => {
        if (i === moved) put(S[i], 'order', k === 0 ? '-9999' : '9999');
        // a part that ran the card's whole width (a progress bar, a rule, a row of its own) still does
        if (S[i].getBoundingClientRect().width >= inner * 0.9 && comp.axis !== 'x') put(S[i], 'justify-self', 'stretch');
        put(S[i], 'grid-column', 'auto');
        // the margin of the place, not of the part: the part that comes second takes the space the second part had,
        // one step tighter or looser for a denser or a looser card
        const m = k === 0 || g.flow || comp.axis === 'x' ? 0 : p.density ? nextStep(sys.steps, g.margins[k], p.density) ?? g.margins[k] : g.margins[k];
        put(S[i], 'margin-top', `${m}px`);
        if (comp.axis === 'x') { put(S[i], 'margin-left', '0px'); put(S[i], 'margin-right', '0px'); }
      });
      if (p.align === 'center') { put(B, 'justify-items', 'center'); put(B, 'text-align', 'center'); }
    } else if (p.flow === 'side') {
      const m = comp.slots.findIndex((x) => x.kind === 'media'), rest = S.map((_, i) => i).filter((i) => i !== m);
      if (p.span) put(c.root, 'grid-column', `span ${p.span} / span ${p.span}`);
      put(B, 'display', 'grid'); put(B, 'grid-template-columns', p.end ? `minmax(0, 1fr) ${p.pic}px` : `${p.pic}px minmax(0, 1fr)`);
      put(B, 'grid-template-rows', rest.length > 1 ? `${'auto '.repeat(rest.length)}1fr` : 'auto');
      put(B, 'column-gap', `${p.gap}px`); put(B, 'row-gap', g.flow ? `${g.own}px` : '0px'); put(B, 'align-items', 'start'); put(B, 'align-content', 'start');
      put(S[m], 'grid-column', p.end ? '2' : '1'); put(S[m], 'grid-row', `1 / span ${rest.length > 1 ? rest.length + 1 : 1}`); put(S[m], 'margin-top', '0px');
      rest.forEach((i, k) => { put(S[i], 'grid-column', p.end ? '1' : '2'); put(S[i], 'grid-row', 'auto'); if (k === 0) put(S[i], 'margin-top', '0px'); });
    } else if (p.flow === 'swap') {
      put(S[S.length - 1], 'order', '-9999');
    } else if (p.flow === 'two') {
      const t = comp.slots.findIndex((x) => x.kind === 'title'), lead = S.slice(0, p.lead), tail = p.tail ? [S.at(-1)] : [], cols = Math.max(1, S.length - p.tail - t - 1);
      // on the second line, the parts as wide in every copy come first and the ones whose width changes (a badge that
      // says High or Medium) last, so nothing after them moves from row to row: the rows keep one column for each part
      const under = S.slice(t + 1, S.length - p.tail).map((el, k) => ({ el, k, varies: varies(t + 1 + k) })).sort((a, b) => a.varies - b.varies || a.k - b.k).map((x) => x.el);
      const s = win.getComputedStyle(B), across = px(s.columnGap) || p.gap;
      put(B, 'display', 'grid'); put(B, 'grid-template-columns', `${lead.length ? 'auto ' : ''}${'auto '.repeat(cols - 1)}minmax(0, 1fr)${tail.length ? ' auto' : ''}`);
      put(B, 'column-gap', `${across}px`); put(B, 'row-gap', `${p.density ? p.gap / 2 : 2}px`); put(B, 'align-items', 'center'); put(B, 'justify-items', 'start');
      const first = lead.length ? 2 : 1;
      lead.forEach((el) => { put(el, 'grid-column', '1'); put(el, 'grid-row', '1 / span 2'); put(el, 'align-self', 'start'); });
      put(S[t], 'grid-column', `${first} / span ${cols}`); put(S[t], 'grid-row', '1');
      under.forEach((el, k) => { put(el, 'grid-column', String(first + k)); put(el, 'grid-row', '2'); put(el, 'margin-left', '0px'); });
      tail.forEach((el) => { put(el, 'grid-column', String(first + cols)); put(el, 'grid-row', '1 / span 2'); });
    } else if (p.flow === 'over') {
      // one cell: the picture fills it, the words in rows at its foot, over it
      const m = comp.slots.findIndex((x) => x.kind === 'media'), rest = S.map((_, i) => i).filter((i) => i !== m), pic = S[m].matches('img,video,canvas') ? S[m] : S[m].querySelector('img,video,canvas');
      const inset = nearest(sys.steps, 16);
      // the words in one part, after a picture that leads: they share the picture's own cell, at its foot, and the
      // picture keeps its shape (it is only held in that cell: a grid places what has no place of its own after what
      // has one); words in several parts take rows of their own at its foot, and the picture is stretched behind them
      const cell = rest.length === 1 && m === 0;
      if (cell) { put(B, 'display', 'grid'); put(B, 'grid-template-columns', 'minmax(0, 1fr)'); put(B, 'row-gap', '0px'); put(B, 'column-gap', '0px'); put(S[m], 'grid-column', '1'); put(S[m], 'grid-row', '1'); put(S[m], 'margin-top', '0px'); }
      else {
        put(B, 'display', 'grid'); put(B, 'grid-template-columns', 'minmax(0, 1fr)'); put(B, 'grid-template-rows', `minmax(0, 1fr)${' auto'.repeat(rest.length)}`); put(B, 'row-gap', '0px'); put(B, 'column-gap', '0px'); put(B, 'align-content', 'stretch');
        put(S[m], 'grid-column', '1'); put(S[m], 'grid-row', '1 / -1'); put(S[m], 'align-self', 'stretch'); put(S[m], 'justify-self', 'stretch'); put(S[m], 'margin-top', '0px');
        if (pic) { put(pic, 'width', '100%'); put(pic, 'height', '100%'); put(pic, 'object-fit', 'cover'); }
      }
      rest.forEach((i, k) => {
        const es = win.getComputedStyle(S[i]);
        put(S[i], 'grid-column', '1'); put(S[i], 'grid-row', cell ? '1' : String(k + 2)); put(S[i], 'z-index', '1'); put(S[i], 'margin-top', '0px');
        if (cell) put(S[i], 'align-self', 'end');
        // words never touch the picture's edge: a part without padding of its own takes the page's step inside it
        if (px(es.paddingLeft) < 8) { put(S[i], 'padding-left', `${inset}px`); put(S[i], 'padding-right', `${inset}px`); }
        if (k === rest.length - 1 && px(es.paddingBottom) < 8) put(S[i], 'padding-bottom', `${inset}px`);
        // the veil under the words, on the one part that holds them; a fade needs room above the words to fade in, a
        // veil only the inset
        if (p.scrim) {
          const fade = p.ramp || (p.scrim !== 'choose' && !!p.scrim.image && p.scrim.image !== 'none');
          put(S[i], 'background-image', p.scrim === 'choose' ? 'none' : fade ? p.scrim.image : 'none'); put(S[i], 'background-color', p.scrim === 'choose' ? VEIL : p.scrim.color);
          if (k === 0 && px(es.paddingTop) < 8) put(S[i], 'padding-top', `${fade ? inset * 2 : inset}px`);
          // the band reaches across the picture: a part with margins of its own, or centred in its own width, is drawn
          // from edge to edge, its words still inset by its padding
          put(S[i], 'justify-self', 'stretch'); put(S[i], 'margin-left', '0px'); put(S[i], 'margin-right', '0px');
          // several parts: one band, the space before each part now inside it, as the page had it
          if (rest.length > 1) {
            if (k > 0) { const before = win.getComputedStyle(S[rest[k - 1]]); put(S[i], 'padding-top', `${px(es.paddingTop) + px(before.marginBottom) + px(es.marginTop) + (g.flow ? g.own : 0)}px`); }
            put(S[i], 'margin-bottom', '0px');
          }
        }
      });
    } else if (p.flow === 'compact') {
      const t = comp.slots.findIndex((x) => x.kind === 'title');
      put(B, 'display', 'grid'); put(B, 'grid-template-columns', S.map((_, i) => (i === t ? 'minmax(0, 1fr)' : 'auto')).join(' ')); put(B, 'column-gap', `${p.gap}px`); put(B, 'row-gap', '0px'); put(B, 'align-items', 'baseline'); put(B, 'justify-items', 'start');
      S.forEach((el, i) => { put(el, 'grid-column', String(i + 1)); put(el, 'grid-row', '1'); put(el, 'margin-top', '0px'); });
    } else if (p.flow === 'line') {
      const t = comp.slots.findIndex((x) => x.kind === 'title'), rest = S.map((_, i) => i).filter((i) => i !== t);
      put(B, 'display', 'grid'); put(B, 'grid-template-columns', 'minmax(0, 1fr) auto'); put(B, 'column-gap', `${p.gap}px`); put(B, 'row-gap', '0px'); put(B, 'align-items', 'center'); put(B, 'align-content', 'start');
      put(S[t], 'grid-column', '2'); put(S[t], 'grid-row', `1 / span ${rest.length}`); put(S[t], 'margin-top', '0px'); put(S[t], 'order', '0');
      rest.forEach((i, k) => { put(S[i], 'grid-column', '1'); put(S[i], 'grid-row', 'auto'); put(S[i], 'order', '0'); put(S[i], 'margin-top', k === 0 ? '0px' : `${g.flow ? 0 : g.margins[i]}px`); });
      if (g.flow) put(B, 'row-gap', `${g.own}px`);
    }
  }
  if (p.flow === 'dense') sets.push(...denseSets(win, comp, sys, p.density));
  if (p.cols && comp.container) {
    const C = comp.container, s = win.getComputedStyle(C), gap = px(s.columnGap) || px(s.rowGap) || nearest(sys.steps, 16);
    if (!/grid/.test(s.display)) { sets.push([C, 'display', 'grid']); sets.push([C, 'column-gap', `${gap}px`]); if (!px(s.rowGap)) sets.push([C, 'row-gap', `${gap}px`]); }
    sets.push([C, 'grid-template-columns', `repeat(${p.cols}, minmax(0, 1fr))`]);
  }
  void n;
  return sets;
}

// ── the judge ────────────────────────────────────────────────────────────────

// What a person would see of one arrangement, measured on the page as it stands.
function measure(win, comp, lines, p = null) {
  const ground = p?.flow === 'over' ? comp.slots.findIndex((x) => x.kind === 'media') : -1;
  const out = { overlap: 0, outside: 0, cut: 0, narrow: 0, titleLines: 0, onLines: 0, edges: 0, inside: 0, apart: Infinity, tall: 0, wide: Infinity, height: 0, rows: 0, neighbour: 0 };
  const tops = [];
  for (const [k, c] of comp.copies.entries()) {
    const R = c.root.getBoundingClientRect();
    const boxes = c.slots.map((el) => el.getBoundingClientRect()), inks = c.slots.map((el) => inkOf(win, el));
    // how tall its content is, not the box a grid row may stretch it to
    const content = Math.max(...boxes.map((b) => b.bottom)) - R.top;
    out.tall = Math.max(out.tall, content); out.wide = Math.min(out.wide, R.width); out.height += content;
    // (words laid over a picture at its foot line up by their foot: their tops follow how many lines each copy has)
    tops.push({ top: R.top, parts: boxes.map((b, i) => (ground >= 0 && i !== ground ? b.bottom - R.bottom : b.top - R.top)) });
    // (by how many, and by how much: a card that spills a little already and spills a picture's height once stacked
    // keeps the same count, on a portfolio of fixed-height cards, 2026-12-03)
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { if (i === ground || j === ground) continue; const a = boxes[i], b = boxes[j], o = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); if (o > 4) { out.overlap++; out.overArea = (out.overArea ?? 0) + o; } }
    for (const b of boxes) if (b.width < 2 || b.height < 1) out.gone = (out.gone ?? 0) + 1;
    for (const b of boxes) if (b.left < R.left - 1.5 || b.right > R.right + 1.5 || b.top < R.top - 1.5 || b.bottom > R.bottom + 1.5) { out.outside++; out.spill = (out.spill ?? 0) + Math.max(0, R.left - b.left) + Math.max(0, b.right - R.right) + Math.max(0, R.top - b.top) + Math.max(0, b.bottom - R.bottom); }
    // the largest space between a part and its nearest part, measured between what is drawn (the words' own ink, not
    // the box a grid stretches them in)
    // (an action or a mark at the end of a row sits at its end on purpose: it is the row's, not a part's)
    const ends = (i) => (i === 0 || i === inks.length - 1) && /action|mark/.test(comp.slots[i]?.kind ?? '');
    for (let i = 0; i < inks.length; i++) { if (ends(i) || i === ground) continue; let best = Infinity; for (let j = 0; j < inks.length; j++) if (j !== i && !ends(j)) best = Math.min(best, gapBetween(inks[i], inks[j])); if (Number.isFinite(best)) out.inside = Math.max(out.inside, best); }
    out.self = Math.max(out.self ?? 0, R.height);
    const ls = leavesOf(win, c.root), texts = ls.filter((l) => l.kind === 'text'), loud = texts.length ? texts.reduce((a, l) => (loudness(l) > loudness(a) ? l : a)) : null;
    for (const l of ls) {
      const e = l.el, b = e.getBoundingClientRect();
      // (words laid over a picture keep to its edge, inset; the picture keeps to the page's lines for them)
      if (k < 2 && !(ground >= 0 && l.kind === 'text')) { out.edges++; const x = b.left + win.scrollX; if (lines.some((v) => Math.abs(v - x) <= 1.01)) out.onLines++; }
      if (l.kind !== 'text') continue;
      const s = win.getComputedStyle(e);
      if (s.overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 && s.textOverflow !== 'ellipsis') out.cut++;
      if (b.width < Math.min(l.chars, 12) * l.size * 0.45) out.narrow++;
      if (l === loud) out.titleLines = Math.max(out.titleLines, Math.round(b.height / (px(s.lineHeight) || l.size * 1.3)));
    }
  }
  // copies side by side in one row keep each part at one height: a picture that starts lower in one card than in the
  // next breaks the row (interaction-principles 40, rows of boxes share a sub-grid)
  for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) if (Math.abs(tops[i].top - tops[j].top) < 2) tops[i].parts.forEach((t, k) => { if (Math.abs(t - tops[j].parts[k]) > 2) out.rows++; });
  // and copies one under another keep each part at one place across: a list's columns (only parts that sit at the
  // start of their own column count: a part after words of changing length moves with them)
  // (a part may keep its start, its middle or its end: centred words of different lengths share a middle)
  const lefts = comp.copies.map((c) => { const R = c.root.getBoundingClientRect(); return { left: R.left, parts: c.slots.map((el) => { const b = el.getBoundingClientRect(); return [b.left - R.left, b.left + b.width / 2 - R.left, b.right - R.left]; }) }; });
  for (let i = 0; i + 1 < lefts.length; i++) { const a = lefts[i], b = lefts[i + 1]; if (Math.abs(a.left - b.left) < 2) a.parts.forEach((x, k) => { if (!x.some((v, j) => Math.abs(v - b.parts[k][j]) <= 2)) out.cols = (out.cols ?? 0) + 1; }); }
  // how far one copy is from its nearest neighbour copy: the copies must read apart more than their parts do
  // (a copy drawn as a box reads as one by its box; one that is not, by its ink)
  const rs = comp.copies.map((c) => (drawnBox(win, c.root) ? c.root.getBoundingClientRect() : inkOf(win, c.root)));
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) out.apart = Math.min(out.apart, gapBetween(rs[i], rs[j]));
  // how many copies to a row, and how many on the last row
  const rowsAt = new Map(); for (const r of comp.copies.map((c) => c.root.getBoundingClientRect())) { const k = Math.round(r.top / 4); rowsAt.set(k, (rowsAt.get(k) ?? 0) + 1); }
  const counts = [...rowsAt].sort((a, b) => a[0] - b[0]).map(([, n]) => n); out.perRow = Math.max(...counts); out.lastRow = counts.at(-1) + (comp.container ? kids(win, comp.container).length - comp.copies.length : 0);
  // how far one copy is from the next down a column: how many a screen shows
  const ys = comp.copies.map((c) => c.root.getBoundingClientRect().top).sort((a, b) => a - b), steps = ys.slice(1).map((y, i) => y - ys[i]).filter((v) => v > 1).sort((a, b) => a - b);
  out.pitch = steps.length ? steps[Math.floor(steps.length / 2)] : 0;
  // what else sits in the grid with them, and how tall it is now
  if (comp.container) for (const e of kids(win, comp.container)) if (!comp.copies.some((c) => c.root === e)) out.neighbour = Math.max(out.neighbour, e.getBoundingClientRect().height);
  return out;
}
// The lines the rest of the page keeps: left edges that three or more blocks of words or pictures outside the
// component start on. An arrangement is held to these, never to the component's own edges, which would only ever
// vote for the layout it has.
function pageLines(win, comp) {
  const own = comp.copies.map((c) => c.root), at = new Map();
  for (const e of win.document.body.querySelectorAll('*')) {
    if (own.some((o) => o.contains(e)) || !(e.matches(MEDIA) || (ownText(e) && words(e))) || !shown(win, e)) continue;
    const x = Math.round(e.getBoundingClientRect().left + win.scrollX); at.set(x, (at.get(x) ?? 0) + 1);
    if (at.size > 4000) break;
  }
  return [...at].filter(([, n]) => n >= 3).map(([x]) => x);
}
// the largest space down an element between two of its blocks of words or pictures, one under the other
function innerGap(win, el) {
  const bs = leavesOf(win, el).map((l) => (l.kind === 'text' ? inkOf(win, l.el) : l.el.getBoundingClientRect())).sort((a, b) => a.top - b.top);
  let most = 0; for (let i = 1; i < bs.length; i++) { const g = bs[i].top - Math.max(...bs.slice(0, i).map((b) => b.bottom)); if (g > most) most = g; }
  return most;
}
// what is drawn of an element: the ink of its words and its pictures, one box round all of it
function inkOf(win, el) {
  const rs = [];
  for (const l of leavesOf(win, el)) {
    if (l.kind === 'media') { rs.push(l.el.getBoundingClientRect()); continue; }
    const r = win.document.createRange(); r.selectNodeContents(l.el); const b = r.getBoundingClientRect(); if (b.width && b.height) rs.push(b);
  }
  if (!rs.length) return el.getBoundingClientRect();
  const left = Math.min(...rs.map((b) => b.left)), top = Math.min(...rs.map((b) => b.top)), right = Math.max(...rs.map((b) => b.right)), bottom = Math.max(...rs.map((b) => b.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
const drawnBox = (win, el) => { const s = win.getComputedStyle(el); return !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) || s.backgroundImage !== 'none' || s.boxShadow !== 'none' || px(s.borderTopWidth) > 0 && px(s.borderLeftWidth) > 0; };
function gapBetween(a, b) {
  const dx = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), dy = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
  return dx && dy ? Math.hypot(dx, dy) : dx || dy;
}
// the page as one description, read again as it stands (story.js), in bits a thing
function bitsNow(win) {
  const was = [win.scrollX, win.scrollY]; win.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  try { const s = story(survey(win, win.location.host)); return s ? { per: s.perThing, bits: s.bits } : null; } catch { return null; } finally { win.scrollTo({ left: was[0], top: was[1], behavior: 'instant' }); }
}

function verdict(m, base, bits, baseBits, win, comp) {
  const why = [];
  // (more of them, or the same ones further: a part a few pixels past its card's edge is the page's own; one a picture's
  // height past it is the layout's. The slack is two pixels a copy, the edge test's own 1.5 and a rounding)
  const slack = 2 * comp.copies.length;
  if (m.overlap > base.overlap || (m.overArea ?? 0) > (base.overArea ?? 0) * 1.1 + slack * slack) why.push('parts land on each other');
  if ((m.gone ?? 0) > (base.gone ?? 0)) why.push('a part shrinks to nothing');
  if (m.outside > base.outside || (m.spill ?? 0) > (base.spill ?? 0) * 1.1 + slack) why.push('a part spills out of its card');
  if (m.cut > base.cut) why.push('words are cut');
  if (m.narrow > base.narrow) why.push('a column of words too narrow to read');
  if (m.titleLines > Math.max(3, base.titleLines + 1)) why.push(`the title breaks into ${m.titleLines} lines`);
  if (m.tall > win.innerHeight * 1.25 && m.tall > base.tall * 1.2) why.push('a copy taller than the screen');
  if ((m.cols ?? 0) > (base.cols ?? 0)) why.push('a part of the copies one under another no longer starts at one place');
  if (m.rows > base.rows) why.push('the parts of copies side by side no longer start at one height');
  if (m.neighbour > Math.max(base.neighbour * 1.3, base.neighbour + 48) && m.neighbour > m.tall * 1.3) why.push(`what shares their grid grows to ${Math.round(m.neighbour)}px tall`);
  if (m.wide < Math.min(160, base.wide - 1)) why.push('a copy too narrow');
  // a last row holding one copy alone, where the rows above hold several: a widow, which reads as left over
  if (m.perRow > 1 && m.lastRow === 1 && !(base.perRow > 1 && base.lastRow === 1)) why.push('one copy is left alone on the last row');
  // the parts of one copy stay within a glance of each other: a figure a screen's width from its label is not read
  // with it. *Four times the copy's own height, ours.*
  if (m.inside > Math.max(4 * m.self, base.inside * 1.5, 64)) why.push('its parts end up far apart');
  // the copies read as separate things only when they are further from each other than their parts are
  // (copies drawn as boxes are held together by their boxes, which the eye takes before nearness: Palmer's common region)
  if (comp.copies.length >= 2 && !comp.boxed && Number.isFinite(m.apart) && m.inside > 0 && m.apart < m.inside * RATIO && !(base.apart < base.inside * RATIO)) why.push('the copies sit as close to each other as their own parts do');
  const lines = m.edges ? m.onLines / m.edges : 0, baseLines = base.edges ? base.onLines / base.edges : 0;
  const longer = bits && baseBits ? (bits.per - baseBits.per) / baseBits.per : 0;
  // a description more than a twentieth longer asks the page for habits it does not have (ours)
  if (longer > 0.05) why.push('the page would keep fewer of its own habits');
  const score = 2 * (lines - baseLines) - 20 * Math.max(0, longer) + 4 * Math.max(0, -longer) - 0.3 * Math.max(0, m.height / Math.max(1, base.height) - 1.6);
  return { ok: !why.length, lost: why, score: Math.round(score * 1000) / 1000, lines: Math.round(lines * 100) / 100, longer: Math.round(longer * 1000) / 1000 };
}

/** Every arrangement the moves make, judged, and the best three that differ. */
export function threeLayouts(win, comp, sys) {
  const els = [...comp.copies.flatMap((c) => [c.box, ...c.slots]), ...(comp.container ? [comp.container] : [])];
  const snap = snapshot(els);
  // the page's lines, without the component's own: an arrangement is held to the lines the rest of the page keeps
  const lines = pageLines(win, comp); comp.lines = lines;
  const base = measure(win, comp, lines), baseBits = bitsNow(win), baseSig = seenNow(win, comp);
  comp.pitch = base.pitch;
  const all = [];
  let bare = false;
  // how the words read where they sit now, for words over the picture: never asked to read better than the page has them
  const m0 = comp.slots.findIndex((x) => x.kind === 'media');
  if (m0 >= 0) { comp.inkNow = new Map(); for (const c of judgedCopies(win, comp, m0)) for (const el of c.slots.filter((_, i) => i !== m0)) for (const l of leavesOf(win, el)) if (l.kind === 'text') { const r = inkNow(win, l.el); if (r != null) comp.inkNow.set(l.el, r); } }
  // parts each placed by position take no part in a flow: an arrangement of them changes the box and not what is seen
  // ("picture beside the words" on a tile whose tag stays on its picture, 2026-12-03). Only the spaces are tried, and
  // whyNone says why the rest are not
  const byHand = comp.slots.filter((x) => placed(win, x.el)).length * 2 >= comp.slots.length;
  for (const p of plans(win, comp, sys).filter((x) => !byHand || x.flow === 'dense')) {
    const sets = setsFor(win, comp, p, sys);
    let m, bits;
    let sig;
    let ground = null;
    try {
      setAll(sets); sig = seenNow(win, comp); m = measure(win, comp, lines, p); bits = bitsNow(win);
      if (p.flow === 'over') ground = groundOf(win, comp, p, sys);
    } finally { putBack(snap); }
    // the arrangement it already has is not a new one
    if (sig === baseSig) continue;
    const v = verdict(m, base, bits, baseBits, win, comp);
    let scrim = p.scrim, set = sets;
    if (p.scrim === 'choose') {
      // the veil chosen under the words takes its place in what is set on the page
      scrim = ground?.veil ?? null;
      if (scrim) set = sets.map(([el, prop, value]) => (prop === 'background-color' && value === VEIL ? [el, prop, scrim.color] : prop === 'background-image' ? [el, prop, scrim.image] : [el, prop, value]));
    }
    if (p.flow === 'over' && p.scrim && bare) { v.ok = false; v.lost.push('the words read on the picture without a veil'); }
    else if (ground?.why && ground.veiled) { v.ok = false; v.lost.push(`the words would not read on the picture under a veil of the page's own: ${ground.why}`); }
    else if (ground?.why) { v.ok = false; v.lost.push(`the words' contrast on the picture cannot be judged: ${ground.why}`); }
    else if (ground && !ground.ok) { v.ok = false; v.lost.push(`the words would not read on the picture: ${short(ground.worst)}`); }
    else if (ground?.cover) { v.ok = false; v.lost.push('the words would cover most of the picture'); }
    else if (ground?.spill) { v.ok = false; v.lost.push('the words would run past the edge of the picture'); }
    else if (ground?.narrow) { v.ok = false; v.lost.push('the veil would not reach across the picture, and would show as a box on it'); }
    // (words that read on the picture as it is need no veil: the bare one is judged first)
    if (p.flow === 'over' && !p.scrim && v.ok) bare = true;
    if (scrim === 'choose') scrim = null;
    all.push({ ...p, scrim, sets: set, measured: m, bits, ground, ...v });
  }
  // keep the best of each family, then the best of what is left that differs in more than its spaces
  // an arrangement that only changes the spaces of the one the component already has is not another layout
  const today = (x) => x.flow === 'stack' && !x.cols && x.align === 'start' && comp.axis === 'y' && x.order.every((i, k) => i === k);
  const good = all.filter((x) => x.ok && !today(x)).sort((a, b) => b.score - a.score), picks = [];
  const family = (x) => `${x.flow}${x.end ? '-end' : ''}|${x.order?.join('') ?? ''}|${x.align}`;
  // how unlike two arrangements are, as a designer would count it: another flow is a new layout, another order or
  // another number to a row nearly one, centring a little, the spaces hardly (ours)
  const apart = (a, b) => 3 * (a.flow !== b.flow || !!a.end !== !!b.end) + 2 * ((a.order?.join('') ?? '') !== (b.order?.join('') ?? '')) + 2 * ((a.cols ?? a.span ?? 0) !== (b.cols ?? b.span ?? 0)) + (a.align !== b.align) + 0.5 * (a.density !== b.density);
  // the best first; then, of those far enough from every one taken, the one whose score and difference weigh most
  // together, so three that differ are shown before three that are nearly one (the weight of a difference is ours)
  if (good.length) picks.push(good[0]);
  for (const need of [2, 1]) while (picks.length < 3) {
    const far = good.filter((x) => !picks.includes(x)).map((x) => ({ x, d: Math.min(...picks.map((p) => apart(p, x))) })).filter(({ d }) => d >= need);
    if (!far.length) break;
    picks.push(far.reduce((a, b) => (b.x.score + 0.15 * b.d > a.x.score + 0.15 * a.d ? b : a)).x);
  }
  for (const p of picks) { prune(win, comp, p); Object.assign(p, wordsFor(win, comp, p, sys)); }
  return { base: { measured: base, bits: baseBits }, all, picks };
}
// The fewest declarations that draw the arrangement: each one is taken off in turn (on every copy at once), and stays
// off when nothing a person sees moves (each part's words and pictures, and any part drawn as a box, to half a pixel).
// What is written into the code is then only what the layout needs.
// what a person sees of the component, to half a pixel: each copy's box, and each part's words and pictures (a part
// drawn as a box, by its box)
function seenNow(win, comp) {
  const q = (b) => [b.left, b.top, b.width, b.height].map((v) => Math.round(v * 2) / 2).join(',');
  return comp.copies.map((c) => [q(c.root.getBoundingClientRect()), ...c.slots.map((el) => q(drawnBox(win, el) || el.matches(MEDIA) ? el.getBoundingClientRect() : inkOf(win, el)))].join(';')).join('|');
}
function prune(win, comp, pick) {
  const role = new Map(); comp.copies.forEach((c) => { role.set(c.root, 'root'); role.set(c.box, 'box'); c.slots.forEach((el, i) => role.set(el, `part ${i}`)); }); if (comp.container) role.set(comp.container, 'grid');
  const key = ([el, p]) => `${role.get(el)}|${p}`, snap = snapshot(pick.sets.map((x) => x[0]));
  const seen = () => seenNow(win, comp);
  let sets = pick.sets;
  try {
    setAll(sets); const target = seen();
    // (a veil's colour and which part is drawn on top move nothing a box shows, and are the layout all the same: words
    // over a picture with their z-index taken away were drawn under it, 2026-12-03)
    // (nor does the inset of words laid on a veil, which is a box of its own: the words never touch the picture's edge)
    for (const k of [...new Set(sets.map(key))]) { if (/\|(background-|z-index)/.test(k) || (pick.flow === 'over' && /\|padding-/.test(k))) continue; const trial = sets.filter((x) => key(x) !== k); putBack(snap); setAll(trial); if (seen() === target) sets = trial; }
  } finally { putBack(snap); }
  pick.sets = sets;
}
// The words of an "over" arrangement on its picture, judged on its pixels under them (pixels.js), on the copy pointed at
// and up to seven others (the weakest of them decides); a veil of the page's own chosen under them when asked
// (`scrim: 'choose'`); and whether the words leave the picture to be seen
function groundOf(win, comp, p, sys) {
  const m = comp.slots.findIndex((x) => x.kind === 'media'), copies = judgedCopies(win, comp, m), read = [];
  let why = null, cover = false, spill = false, narrow = false;
  for (const c of copies) {
    const parts = c.slots.filter((_, i) => i !== m), texts = parts.flatMap((el) => leavesOf(win, el).filter((l) => l.kind === 'text').map((l) => l.el));
    const u = underWords(win, c.slots[m], texts, p.scrim ? parts : [], comp.inkNow);
    if (u.why) { why ??= u.why; continue; }
    read.push(u);
    const pic = c.slots[m].getBoundingClientRect(), inks = parts.map((el) => inkOf(win, el)), top = Math.min(...inks.map((b) => b.top));
    if (pic.height && (pic.bottom - top) / pic.height > 0.7) cover = true;
    // words over a picture stay on it: none runs past its edge (a row of tags hanging below a card's rounded foot)
    if (inks.some((b) => b.width && (b.left < pic.left - 1 || b.right > pic.right + 1 || b.top < pic.top - 1 || b.bottom > pic.bottom + 1))) spill = true;
    // and a veil reaches across it: a band narrower than the picture shows as a box on it
    if (p.scrim) { const l = Math.min(...parts.map((el) => el.getBoundingClientRect().left)), r = Math.max(...parts.map((el) => el.getBoundingClientRect().right)); if (r - l < pic.width - 2) narrow = true; }
  }
  // a copy that could not be read is left out when another was: the pointed one, read from the screen, says it
  if (!read.length) return { why: why ?? 'no words sit over the picture' };
  const tops = read.map((u) => u.top).filter((t) => t != null), under = { lines: read.flatMap((u) => u.lines), top: tops.length ? Math.min(...tops) : null }, from = read.some((u) => u.read === 'screen') ? 'screen' : 'picture', note = { from, judged: read.length, of: copies.length, cover, spill, narrow };
  if (p.scrim === 'choose') { const got = chooseVeil(under, sys.veils, !!p.ramp); return got.why ? { why: got.why, veiled: true } : { ...got.got, ...note, veil: got.veil }; }
  return { ...judge(under, p.scrim ? veilOf(win, p.scrim) : null), ...note };
}
const same = (m, b) => ['tall', 'height', 'wide', 'inside', 'onLines', 'titleLines'].every((k) => Math.abs((m[k] ?? 0) - (b[k] ?? 0)) < 0.5 || (!Number.isFinite(m[k]) && !Number.isFinite(b[k])));

// ── the words ────────────────────────────────────────────────────────────────

// a drawn mark by its shape: long and thin is a bar, anything else an icon
const markName = (x) => (x.box.h <= 12 && x.box.w > 3 * x.box.h ? 'bar' : 'icon');
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
function wordsFor(win, comp, p, sys) {
  // a figure: the loudest words are a number (142, 3.2d, 78%)
  const FIG = /^[\d.,%$€£+−-]+\w{0,2}$/, loud = (slot) => { const t = slot && leavesOf(win, slot.el).filter((l) => l.kind === 'text'); return t?.length ? words(t.reduce((a, l) => (loudness(l) > loudness(a) ? l : a)).el) : ''; };
  const title = comp.slots.find((x) => x.kind === 'title'), first = p.order ? comp.slots[p.order[0]] : null, figure = !!first && FIG.test(loud(first)), one = comp.copies.length < 2;
  // the component by its designer's name (names.js, given by the view): "each stat card", "tighter issue rows"
  const it = (comp.called ?? '').toLowerCase().replace(/, .*$/, '') || (comp.axis === 'x' ? 'row' : 'card'), them = plural(it);
  // how many a screen shows now and with this arrangement, for a list read down one column
  const screen = () => { const a = comp.pitch, b = p.measured?.pitch; if (!a || !b || comp.copies.length < 4) return null; const now = Math.floor(win.innerHeight / a), then = Math.floor(win.innerHeight / b); return now === then ? null : `${then} to a screen, ${now} now`; };
  // what it does, then why it suits this page, as a designer would say it to the person whose page it is
  let head, why;
  if (p.flow === 'over') {
    const g = p.ground?.worst, seen = p.ground?.from === 'screen' ? 'on the picture as the screen shows it' : 'on the picture\'s own pixels';
    head = p.scrim ? `Words over the picture, on a ${p.fade || p.ramp ? 'fade' : 'veil'}` : 'Words over the picture';
    why = `${comp.slots.length === 2 && comp.slots[0].kind === 'media' ? `the words of each ${it} sit over the foot of its picture, which keeps its shape` : `the picture fills each ${it} and its words sit at its foot, over it`}${p.scrim ? `, on ${p.scrim.words}` : ''}: they read there, ${g ? `${Number(g.ratio).toFixed(1)} : 1 ${seen}, ${g.asNow ? `as well as they read on your page now (${g.need} : 1)` : `${g.need} : 1 needed`}` : `judged ${seen}`}`;
    if (p.ground && p.ground.judged < p.ground.of) why += ` · judged on the ${p.ground.judged} of its ${p.ground.of} ${them} whose pictures could be read`;
  }
  else if (p.flow === 'dense') {
    // the values, as the page has them now and as they would be: "12px → 8px at the top and bottom of each row"
    const pad = p.sets.find((x) => x[1] === 'padding-top'), was = pad ? Math.round(px(win.getComputedStyle(pad[0]).paddingTop)) : null;
    head = `${p.density < 0 ? 'Tighter' : 'Looser'} ${them}`;
    why = `a list is read down one column, so it stays one; ${pad ? `${was}px → ${Math.round(px(pad[2]))}px at the top and bottom of each ${it}` : `the spaces in each ${it} one step ${p.density < 0 ? 'tighter' : 'looser'}`}, a space the page already uses`;
    const sc = screen(); if (sc) why += ` · ${sc}`;
  }
  else if (p.flow === 'compact') { head = `Each ${it} on one line`; why = 'the title takes the room and its details keep a column at the end of the line'; const sc = screen(); if (sc) why += ` · ${sc}`; }
  else if (p.flow === 'swap') { head = 'The other way round'; why = `${FIG.test(loud(comp.slots[1])) ? 'the figure' : 'the second part'} leads from the start of the line, and the words follow it`; }
  else if (p.flow === 'two') { head = 'Details under the title'; why = 'the title gets the whole line, and each detail keeps its own column from row to row'; }
  else if (p.flow === 'side') { head = `Picture ${p.end ? 'after' : 'beside'} the words`; why = p.span ? 'each card spans two of the grid\'s columns: the picture keeps the column it sat in, the words take the next' : p.cols && comp.container ? 'each picture keeps the column it sat in, so the pictures still stand on the page\'s columns' : 'the picture takes a third of the card and the words read beside it'; }
  else if (p.flow === 'line') { head = `${FIG.test(loud(title)) ? 'Label and figure' : 'Words and title'} on one line`; why = 'read across like a list of totals: the label names it, the figure ends the line at full size'; }
  else if (p.order && comp.slots[p.order[0]]?.kind === 'mark' && p.order[0] !== 0 && comp.axis !== 'x') { const m = markName(comp.slots[p.order[0]]); head = `The ${m} on top`; why = `the ${m} opens each card, and the words read as one block under it`; }
  else if (p.order && comp.slots[p.order.at(-1)]?.kind === 'mark' && p.order.at(-1) !== comp.slots.length - 1) { const m = markName(comp.slots[p.order.at(-1)]); head = `The ${m} at the foot`; why = `the words read as one block, and the ${m} closes each card`; }
  else if (p.order && p.order[0] !== 0 && comp.slots[p.order.at(-1)]?.kind === 'media') { head = 'Title over the picture'; why = 'the words are read first and the picture closes each card, as an editorial list runs'; }
  else if (p.order && p.order[0] !== 0 && first?.kind === 'title') { head = `${figure ? 'The figure first' : 'The title first'}${p.align === 'center' ? ', centred' : ''}`; why = figure ? 'the figure is what a glance looks for, so it leads and its label names it from below' : 'the title leads and the rest follows it'; }
  else if (p.align === 'center') { head = 'Centred'; why = one ? 'balanced on its middle' : `each ${it} balanced on its middle`; }
  else { head = comp.axis === 'x' && !one ? `Each ${it} as a card` : 'Stacked'; why = comp.axis === 'x' ? 'one part under another, read top to bottom' : 'one part under another'; }
  const said = [why];
  if (p.cols) said.push(`${COUNT[p.cols] ?? p.cols} to a row`);
  if (p.density && p.flow !== 'dense') said.push(`spaces one step ${p.density < 0 ? 'tighter' : 'looser'}, ${Math.round(p.gap)}px, a space the page already uses`);
  // why it fits: a part that now starts on a line something else on the page keeps, named by its words
  const fit = lineFriend(win, comp, p);
  if (fit) said.push(`lines up with "${fit}"`);
  return { words: head, fits: said.join(' · ') };
}
// a line the arrangement's parts land on that something outside the component keeps, said by that thing's words
function lineFriend(win, comp, p) {
  const snap = snapshot(p.sets.map((s) => s[0]));
  try {
    setAll(p.sets);
    const own = comp.copies.map((c) => c.root), xs = new Set();
    if (p.align === 'center') return null;
    // where the words of the first copies start: their ink, set at the start of their line
    for (const c of comp.copies.slice(0, 2)) for (const l of leavesOf(win, c.root)) { if (l.kind !== 'text' || !/start|left/.test(win.getComputedStyle(l.el).textAlign)) continue; xs.add(Math.round(inkOf(win, l.el).left + win.scrollX)); }
    const outside = [...win.document.querySelectorAll('h1,h2,h3,h4,p,a,span,li,button,img,video')].filter((e) => !own.some((o) => o.contains(e)) && shown(win, e) && ownText(e) && words(e).length > 2).slice(0, 600);
    // the thing nearest above the component whose own edge it now shares, beyond the component's own first edge
    const top = Math.min(...own.map((o) => o.getBoundingClientRect().top));
    // a line the rest of the page keeps (three things or more), and a block of words that starts on it
    const kept = comp.lines ?? [];
    const hit = outside.map((e) => ({ e, b: inkOf(win, e) })).filter(({ b }) => [...xs].some((x) => Math.abs(b.left + win.scrollX - x) <= 1 && kept.some((v) => Math.abs(v - x) <= 1.5)) && b.bottom <= top + 1).sort((a, b) => b.b.bottom - a.b.bottom)[0];
    return hit ? words(hit.e).slice(0, 28) : null;
  } finally { putBack(snap); }
}

/**
 * When no arrangement keeps to the page: why, as a designer would say it, and the commonest reasons with how many of
 * the arrangements tried each stopped. → { head, notes }
 */
export function whyNone(win, comp, all) {
  const n = comp.copies.length, it = (comp.called ?? '').toLowerCase().replace(/, .*$/, '') || 'part';
  const left = comp.copies.map((c) => Math.round(c.root.getBoundingClientRect().left)), column = n >= 4 && new Set(left).size === 1;
  const count = new Map(); for (const x of all) for (const r of x.lost ?? []) count.set(r, (count.get(r) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, k]) => `${r[0].toUpperCase()}${r.slice(1)}${all.length > 1 ? `: ${k} of ${all.length} tried` : ''}`);
  // parts each placed by position (a site builder's way): no arrangement moves them, and that is the reason
  const byHand = comp.slots.filter((x) => placed(win, x.el)).length;
  if (byHand && byHand * 2 >= comp.slots.length && !all.some((x) => x.ok)) return { head: `This ${it}'s parts are each placed by position: no layout moves them`, notes: [`${byHand} of its ${comp.slots.length} parts are set where they are by absolute position (a site builder's way), not by the flow a layout changes; a layout for it would be made in the builder`] };
  if (!all.length) return { head: comp.slots.length < 2 ? `This ${it} has no parts to move` : `Nothing to try on this ${it}`, notes: [] };
  // the picture's own reason, when its words were tried over it: the one a person would ask about first
  const ground = all.filter((x) => x.flow === 'over').flatMap((x) => (x.lost ?? []).filter((r) => /picture/.test(r)))[0];
  if (ground) top.unshift(`Words over the picture: ${ground}`);
  if (column) {
    // a list's own move is its spaces: say what stopped that, or that the page keeps no step to move them to
    const dense = all.filter((x) => x.flow === 'dense'), stop = dense.flatMap((x) => x.lost ?? [])[0];
    // a habit, named: the space the rows have now, and how many other parts of the page keep it
    let why = stop ? `fails: ${stop}` : 'is no change a person would see';
    const pad = dense[0]?.sets.find((x) => x[1] === 'padding-top');
    if (pad && /habits/.test(stop ?? '')) {
      const was = win.getComputedStyle(pad[0]).paddingTop, own = comp.copies.map((c) => c.root);
      const k = [...win.document.body.querySelectorAll('*')].slice(0, 4000).filter((e) => !own.some((o) => o.contains(e)) && e.getClientRects().length && win.getComputedStyle(e).paddingTop === was).length;
      if (k >= 2) why = `fails: ${Math.round(px(was))}px at the top and bottom of each is the space ${k} other parts of the page keep, and the next step would set these apart from them`;
    }
    return { head: `${n} ${plural(it)} in one column, a list`, notes: [`A list is read top to bottom, so it stays one. Only its spaces could change, and ${dense.length ? `a step tighter or looser ${why}` : 'the page keeps no tighter or looser step for them'}`, ...top.filter((t) => !stop || !t.startsWith(`${stop[0].toUpperCase()}${stop.slice(1)}`)).slice(0, 2)] };
  }
  return { head: 'No other layout keeps to this page\'s own habits', notes: top };
}

// ── the write ────────────────────────────────────────────────────────────────

/** The chosen layout as class changes, read with the page as it was (nothing of the layout on it). */
export function writeAsk(win, comp, pick) {
  const by = new Map();
  for (const [el, prop, value] of pick.sets) (by.get(el) ?? by.set(el, new Map()).get(el)).set(prop, value);
  const list = drawnEls(win), stamped = [...win.document.querySelectorAll(`[${STAMP}]`)].filter((e) => e.getClientRects().length > 0), index = new Map(stamped.map((e, k) => [e, k]));
  const probe = prober(win), out = [], skipped = [];
  for (const [el, props] of by) {
    const ops = [], text = words(el).slice(0, 30), at = el.getAttribute(STAMP);
    if (!at) { skipped.push({ piece: `<${el.localName}> "${text}"`, reason: 'it carries no stamp, so the line of code that draws it is not known' }); continue; }
    let why = null;
    for (const [prop, value] of props) {
      // the page's own veil or fade, written with the classes the page lays it with
      if (prop === 'background-image' || prop === 'background-color') {
        if (!pick.scrim?.classes?.length) { why = 'the veil under its words has no class of the page\'s to write it with'; break; }
        if (!ops.some((x) => x.kind === 'add' && x.veil)) ops.push({ kind: 'add', to: [...pick.scrim.classes], veil: true });
        continue;
      }
      const now = win.getComputedStyle(el).getPropertyValue(prop), want = probe.value(prop, value);
      if (probe.same(prop, now, want, el)) continue;
      const w = declaredBy(win, el, prop);
      if (w?.inline) { why = `${prop} is set in its style attribute`; break; }
      const prefix = w?.cls && /^(.*:)[^:]+$/.exec(w.cls)?.[1] || '';
      const to = probe.classFor(prop, value, prefix);
      if (!to) { why = `there is no class for ${prop}: ${value}`; break; }
      if (w?.cls) {
        const o = ops.find((x) => x.kind === 'swap' && x.from === w.cls);
        if (to === w.cls) continue;
        // the class only holds the value away from the one wanted (mt-1 where 0 is wanted): it goes, and nothing takes
        // its place
        const had = el.getAttribute('class'); el.classList.remove(w.cls); const bare = win.getComputedStyle(el).getPropertyValue(prop); el.setAttribute('class', had);
        if (bare === want && !(w.sets ?? []).some((x) => !x.startsWith('--') && x !== prop && !props.has(x))) { if (!ops.some((x) => x.kind === 'swap' && x.from === w.cls)) ops.push({ kind: 'swap', from: w.cls, to: [] }); continue; }
        if (o) { if (!o.to.includes(to)) o.to.push(to); } else ops.push({ kind: 'swap', from: w.cls, to: [to], sets: (w.sets ?? []).filter((x) => !x.startsWith('--')), prefix });
      }
      // a page's base rules (a reset's `*`, a tag's own rule) are under every class: a class added wins over them
      else if (w && !w.cls && /[.#[]/.test(w.selector ?? '')) { why = `${prop} is written by ${w.selector ?? 'a rule'}, not a class on the element`; break; }
      else if (!ops.some((x) => x.kind === 'add' && x.to.includes(to))) ops.push({ kind: 'add', to: [to] });
    }
    // a class swapped out may set more than the layout changes (`gap-4` sets both gaps): what it set and the layout
    // leaves alone is kept, with the page's class for the value it has now
    for (const o of ops) if (o.kind === 'swap') {
      for (const q of o.sets ?? []) {
        if (props.has(q) || !probe.known(q)) continue;
        const keep = probe.classFor(q, win.getComputedStyle(el).getPropertyValue(q), o.prefix);
        if (!keep) { why = `${o.from} also sets ${q}, and there is no class to keep it`; break; }
        if (!o.to.includes(keep)) o.to.push(keep);
      }
      delete o.sets; delete o.prefix;
      if (why) break;
    }
    for (const o of ops) delete o.veil;
    if (why) { skipped.push({ piece: `<${el.localName}> "${text}"`, reason: why }); continue; }
    if (ops.length) out.push({ n: index.get(el), at, text, tag: el.localName, ops });
  }
  return { drawn: list, els: out, skipped, words: pick.words };
}

// The page's own classes, each tried once on a bare element to see what it sets, and the class a declaration takes:
// one the page already has, set to exactly that value; else Tailwind's spelling of it, when the page is Tailwind's.
function prober(win) {
  const doc = win.document, host = doc.createElement('div'); host.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;display:grid';
  const el = doc.createElement('div'); host.append(el); doc.body.append(host);
  const base = new Map(), PROPS = ['display', 'grid-template-columns', 'grid-template-rows', 'grid-column', 'grid-row', 'row-gap', 'column-gap', 'align-items', 'align-content', 'justify-items', 'text-align', 'order', 'margin-top', 'margin-left', 'margin-right', 'width', 'height', 'align-self', 'justify-self', 'z-index', 'object-fit', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right'];
  const read = () => { const s = win.getComputedStyle(el); return new Map(PROPS.map((p) => [p, s.getPropertyValue(p)])); };
  const blank = read(); for (const [k, v] of blank) base.set(k, v);
  const tw = !!win.getComputedStyle(doc.documentElement).getPropertyValue('--tw-border-style') || [...doc.styleSheets].some((s) => { try { return /tailwindcss/.test(s.ownerNode?.textContent?.slice(0, 200) ?? ''); } catch { return false; } }) || !!doc.querySelector('[class*="grid-cols-"],[class*="gap-"]');
  const classes = new Set(); for (const e of doc.querySelectorAll('[class]')) for (const c of e.classList) if (!c.includes(':')) classes.add(c);
  const sets = new Map();
  for (const c of [...classes].slice(0, 3000)) {
    el.className = c; const now = read(), changed = PROPS.filter((p) => now.get(p) !== blank.get(p));
    if (changed.length) sets.set(c, new Map(changed.map((p) => [p, now.get(p)])));
  }
  el.className = '';
  // a value tried to read what it computes to leaves no trace: an element that had no style attribute has none again
  const value = (prop, v) => { const bare = !el.hasAttribute('style'); el.style.setProperty(prop, v); const out = win.getComputedStyle(el).getPropertyValue(prop); el.style.removeProperty(prop); if (bare && el.getAttribute('style') === '') el.removeAttribute('style'); return out; };
  const GROUPS = { 'row-gap': ['row-gap', 'column-gap'], 'column-gap': ['row-gap', 'column-gap'], 'margin-top': ['margin-top', 'margin-bottom'], 'margin-left': ['margin-left', 'margin-right'], 'margin-right': ['margin-left', 'margin-right'] };
  const api = {
    value,
    known: (prop) => PROPS.includes(prop),
    same: (prop, now, want, node) => { if (now === want) return true; if (prop === 'grid-template-columns' || prop === 'grid-template-rows') { const s = node.style.getPropertyValue(prop); return false && s; } return false; },
    classFor(prop, v, prefix = '') {
      const want = value(prop, v);
      // a page class that sets this and nothing else this list knows of, besides the other half of its pair
      for (const [c, m] of sets) if (m.get(prop) === want && [...m.keys()].every((k) => k === prop || (GROUPS[prop] ?? []).includes(k) && m.get(k) === want)) {
        if ([...m.keys()].length > 1 && !(GROUPS[prop] ?? []).length) continue;
        if ([...m.keys()].length > 1 && prop.endsWith('gap')) continue; // `gap-4` sets both; a row or column gap alone is wanted
        if ([...m.keys()].length > 1 && prop.startsWith('margin')) continue;
        return prefix + c;
      }
      return tw ? prefix + tailwind(prop, v) : null;
    },
  };
  host.remove();
  return api;
}
const sp = (v) => { const n = px(v); return n === 0 ? '0' : Number.isInteger(n / 4) ? String(n / 4) : Number.isInteger(n / 2) ? String(n / 4) : `[${n}px]`; };
const arb = (v) => `[${String(v).replace(/\s*\/\s*/g, '/').replace(/,\s+/g, ',').replace(/\s+/g, '_')}]`;
function tailwind(prop, v) {
  const s = String(v).trim(), m = /^repeat\((\d+), minmax\(0(?:px)?, 1fr\)\)$/.exec(s);
  switch (prop) {
    case 'display': return s;
    case 'grid-template-columns': return m ? `grid-cols-${m[1]}` : s === 'minmax(0, 1fr)' ? 'grid-cols-1' : `grid-cols-${arb(s)}`;
    case 'grid-template-rows': return `grid-rows-${arb(s)}`;
    case 'grid-column': { const sp = /^span (\d+)(?: \/ span \1)?$/.exec(s); return s === 'auto' ? 'col-auto' : sp ? `col-span-${sp[1]}` : /^\d+$/.test(s) ? `col-${s}` : `col-${arb(s)}`; }
    case 'grid-row': return s === 'auto' ? 'row-auto' : /^\d+$/.test(s) ? `row-${s}` : `row-${arb(s)}`;
    case 'row-gap': return `gap-y-${sp(s)}`;
    case 'column-gap': return `gap-x-${sp(s)}`;
    case 'align-items': return `items-${s.replace(/^fl(?:ex|ow)-/, '')}`;
    case 'align-content': return `content-${s.replace(/^fl(?:ex|ow)-/, '')}`;
    case 'justify-items': return `justify-items-${s}`;
    case 'text-align': return `text-${s}`;
    case 'order': return s === '-9999' ? 'order-first' : s === '9999' ? 'order-last' : `order-${s}`;
    case 'margin-top': return `mt-${sp(s)}`;
    case 'margin-left': return `ml-${sp(s)}`;
    case 'margin-right': return `mr-${sp(s)}`;
    case 'width': return s === 'auto' ? 'w-auto' : s === '100%' ? 'w-full' : `w-${arb(s)}`;
    case 'height': return s === 'auto' ? 'h-auto' : s === '100%' ? 'h-full' : `h-${arb(s)}`;
    case 'z-index': return /^-?\d+$/.test(s) ? `z-${s}` : null;
    case 'object-fit': return `object-${s}`;
    case 'padding-top': return `pt-${sp(s)}`;
    case 'padding-bottom': return `pb-${sp(s)}`;
    case 'padding-left': return `pl-${sp(s)}`;
    case 'padding-right': return `pr-${sp(s)}`;
    case 'align-self': return `self-${s.replace(/^fl(?:ex|ow)-/, '')}`;
    case 'justify-self': return `justify-self-${s}`;
    default: return null;
  }
}
