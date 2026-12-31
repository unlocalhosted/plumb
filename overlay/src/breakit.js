/* ─────────────────────────────────────────────────────────
 * BREAK IT · React Plumber overlay (toys: longer words, narrower, extreme content, typing, lists, action, bigger text)
 *
 * Break your own screen before a user does (a post the owner shared on 2026-11-15, docs/references.md: "double the
 * length of every label, turn the system text size all the way up, make the main action fail"). A page never shows
 * these states by itself, so plumber puts it into them, on the live page, and marks what broke.
 *
 *  kinds    stress only text that can change. Each run of words is traced to where it is written (locate, then
 *           text-at over the owner chain), and sorted (owner, 2026-11-15: "this is hardcoded text on single use
 *           components … stress testing would work better on something reusable, something user would interact with"):
 *             fixed  written in the component that draws it: copy the author typed once. Never stretched; its
 *                    stress is the space round it (narrow widths, bigger text: later toys)
 *             prop   written at a use site and passed in: a reusable part's label or title. Stretched
 *             list   one line of source drawn several times with different words (a list's items, cards, tabs) whose
 *                    items mostly come from props or data. A list typed into its own component stays fixed
 *             data   not one string in source, or a string kept elsewhere and looked up (a list, a record, what the
 *                    user typed). Stretched
 *  toggle   Longer words: every run of words that is a prop or data grows to about twice its length, in accented letters, the
 *           way a German or Finnish translation does ("Save changes" → "Šàvé çhàñgéš šàvé çhàñgéš"). Placeholders
 *           too. The page stays usable: it is not frozen, and words React draws while it is on grow as they arrive
 *  grow     the words grow over a moment, so you watch the screen give way. Reduced motion: at once
 *  narrower a copy of the page (an iframe of this URL, so the app's own breakpoints fire) squeezed a step a frame from
 *           the window's width down to 320px; each break is caught at the width it starts, and stepping to it puts the
 *           copy at that width with the break ringed. Things of one row or list that break at one width are one note
 *  bigger   the reader's text size at 200%: the root size doubles, as a browser's setting does, so text in rem grows.
 *           Text that stays the same size is set in pixels: one note per class that does it (text-[11px] → its rem
 *           twin), every place it is used ringed. Layout breaks under the bigger text are noted too
 *  breaks   only what broke because of the toy (each check runs before and after; what was already broken is
 *           not this toggle's news):
 *             cut      the words no longer fit a box that hides what overflows. Not when it ends them in an ellipsis
 *                      or clamps their lines: that cut is designed
 *             spill    the words run past the edge of the box drawn around them, or off the screen
 *             overlap  the words now run into other words
 *             sideways the whole page now scrolls sideways
 *  draw     a coral ring round each break; the one in hand is filled with a coral hatch. One note at a time in the bar
 *  off      every word goes back exactly as it was, unless the app has changed it since (then the app's is kept)
 *  extreme  the places that can change (the same sort as Longer words) get, in turn: no words, one letter, 60 letters,
 *           one unbroken word (a link, an ID) and, where there is a number, a nine-digit one. Each break says which
 *           content did it; stepping to it puts that content back on the page. A drawn box (a button, a badge) that
 *           shrinks to a sliver when it is empty is a break of its own
 *  typing   every field gets, in turn, a long line, a pasted link, pasted lines (a textarea) and nothing, entered so
 *           the app reacts. Then: new breaks, a field that grows and moves its row, lines a box hides with no scroll,
 *           words running under an icon drawn inside the field, a list a search empties with nothing saying why.
 *           Each value is taken back
 *  action   you press the button you care about (plumber does not guess which is the main one). Its requests (fetch, XHR)
 *           get a server error, or are held 4 seconds in Slow. Then plumber watches and says what a person meets: no
 *           words saying it failed, a button left disabled or still saying "Creating…", a spinner that never stops;
 *           in Slow, nothing showing it is working, and a button that can be pressed twice
 *  values   Missing values: each number, date and field a person sees is taken away (nothing, not a number, not a date) in
 *           a hidden copy of the page, through React's own override. Then: a crash, "NaN" or "Invalid Date" on the page or
 *           in a label only a screen reader gets, 1 January 1970, a drawing with no size. A crash is told, never shown
 *  pictures every picture fails, in a copy of the page: a button that was only a picture, room that closes up, the
 *           browser's broken mark. Lists also tries two items alike in everything but their id (React's keys)
 *  dial     the toys are stops on a dial in the bar (docs/briefs/realities.md, option A, picked by the owner on
 *           2026-11-26): the page as it is, then one stop per toy. A stop is its toy and, once it has been tried, how
 *           many things did not hold up there. One at a time; the bar opens on the page as it is
 *  ahead    when the bar opens, a hidden copy of the page (an iframe of this URL, as Narrower uses) is taken through
 *           every stop that needs no press from you, one after another, and each count lands on its stop as it is
 *           known: the dial says where the trouble is before you go there. A visit to a stop replaces its count with
 *           what the live page shows. Action fails waits for your press, so it has no count ahead
 *  press    a ringed thing on the page is pressed on its ring to read what is wrong with it; the page inside stays usable
 *  keys     Alt+S opens and closes. ← → between stops, ↑ ↓ between breaks, Esc back to the page as it is, then closes
 * Nothing here writes to source.
 * ───────────────────────────────────────────────────────── */

import { send } from './net.js';
import { locate } from './locate.js';
import { mapFrame } from './sourcemap.js';
import { request } from './api.js';
import { BUTTON_CSS, button } from './kit.js';
import { TOY_DEFS, toyOf } from './toys.js';
import { soften } from './soft.js';
import { Scope } from './scope.js';
import { groundIsDark } from './geometry.js';
import { STOPS_CSS, TABS_CSS, arriving, close as closeButton, found, keepFocus, go as goTo, tabPress, tabs } from './surface.js'; // the one bar

const tokensCss = await send(new URL('./tokens.css', import.meta.url)).then((response) => response.text()).catch((error) => {
  console.warn('[plumb] React Plumber could not load its styles, so it stays hidden. Your app is not affected; reload to try again.', error);
  return ':host { display: none !important; }'; // a failed top-level await would be the app’s uncaught error
});

const OURS = 'plumb-overlay, [data-plumb-layer]';
const SKIP = 'script, style, noscript, template, textarea, code, pre, svg, [contenteditable=""], [contenteditable="true"]';
const GROW_MS = 420;

// ── the longer words ────────────────────────────────────────

const ACCENT = { a: 'à', e: 'é', i: 'ï', o: 'ö', u: 'ü', c: 'ç', n: 'ñ', s: 'š', y: 'ý', z: 'ž', A: 'Å', E: 'É', I: 'Ï', O: 'Ö', U: 'Ü', C: 'Ç', N: 'Ñ', S: 'Š', Y: 'Ý', Z: 'Ž' };
const accent = (s) => s.replace(/[aeioucnsyzAEIOUCNSYZ]/g, (c) => ACCENT[c]);

/** "Save changes" → the accented words, and the extra words that double its length. */
function longer(core) {
  const base = accent(core), words = base.toLowerCase().split(/\s+/).filter(Boolean);
  let extra = '';
  for (let i = 0; extra.length < base.length; i++) extra += ' ' + words[i % words.length];
  return { base, extra };
}
const LETTER = /\p{L}/u, LETTERS = /\p{L}/gu;

// ── state ───────────────────────────────────────────────────

// What the toy on is doing, one thing at a time: Longer on (sorting the page's words first when they are not sorted
// yet), Extreme sorting then probing, Typing typing. Turning a toy off stops it from any of them.
/** @machine */
export const BREAK_WORK = {
  id: 'break-work',
  owner: 'module',
  field: 'work',
  send: 'sendWork',
  token: 'runs',
  initial: 'idle',
  cancel: ['stop'],
  states: {
    idle:           { on: { grow: 'longer', sortExtreme: 'sortingExtreme', probe: 'probing', type: 'typing', value: 'valuing' }, ignores: ['stop', 'sort', 'sorted', 'probed', 'typed', 'valued'] },
    longer:         { on: { sort: 'sortingLonger', stop: 'idle' }, ignores: ['grow', 'sorted'] },
    sortingLonger:  { on: { sorted: 'longer', stop: 'idle' } },
    sortingExtreme: { on: { sorted: 'idle', stop: 'idle' } },
    probing:        { on: { probed: 'idle', stop: 'idle' } },
    typing:         { on: { typed: 'idle', stop: 'idle' } },
    valuing:        { on: { valued: 'idle', stop: 'idle' } },
  },
};
// The Lists toy can crash the page (React takes it down): it stops there, and turning it off reloads the page.
/** @machine */
export const BREAK_CRASH = {
  id: 'break-crash',
  owner: 'module',
  field: 'crashed',
  send: 'sendCrash',
  token: 'runs',
  initial: 'clean',
  states: {
    clean:   { on: { wreck: 'wrecked' }, ignores: ['clear'] },
    wrecked: { on: { clear: 'clean' }, ignores: ['wreck'] },
  },
};
let work = BREAK_WORK.initial;
function sendWork(event) {
  const next = BREAK_WORK.states[work]?.on?.[event];
  if (next) work = next;
  return !!next;
}
let crashed = BREAK_CRASH.initial;
function sendCrash(event) {
  const next = BREAK_CRASH.states[crashed]?.on?.[event];
  if (next) crashed = next;
  return !!next;
}
const isOn = () => work === 'longer' || work === 'sortingLonger';             // Longer is on
const isSorting = () => work === 'sortingLonger' || work === 'sortingExtreme';
const isWrecked = () => crashed === 'wrecked';

// what Break it starts while it is shown (its frames and timers): hiding it ends them
let life = new Scope();
let kinds = new Map(), tally = null;   // text node → 'fixed' | 'prop' | 'list' | 'data'
let host = null, frame = 0, growing = 0, notes = [], index = 0, before = null, observer = null;
const held = new Map();   // text node or input → { orig, base, extra, now }

function eligible(node) {
  const el = node.parentElement;
  // fewer than three letters is a glyph drawn as art (a hero split letter by letter), a unit or an initial, not a label
  return el && (node.data.match(LETTERS) ?? []).length >= 3 && !el.closest(SKIP) && !el.closest(OURS);
}

function take(node, f) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(node.data);
  const { base, extra } = longer(m[2]);
  const rec = { orig: node.data, base, extra, lead: m[1], tail: m[3], now: '' };
  held.set(node, rec);
  put(node, rec, f);
}
function put(node, rec, f) {
  const text = rec.lead + rec.base + rec.extra.slice(0, Math.round(rec.extra.length * f)) + rec.tail;
  rec.now = text;
  if (node.nodeType === 3) node.data = text; else node.placeholder = text.trim();
}
function takeField(el, f) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(el.placeholder);
  const { base, extra } = longer(m[2]);
  const rec = { orig: el.placeholder, base, extra, lead: '', tail: '', now: '' };
  held.set(el, rec);
  put(el, rec, f);
}

const current = (node) => (node.nodeType === 3 ? node.data : node.placeholder);

function stretchUnder(root, f) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!held.has(n) && eligible(n) && kinds.has(n) && stressed(n)) take(n, f);
  const fields = root.querySelectorAll ? root.querySelectorAll('input[placeholder], textarea[placeholder]') : [];
  for (const el of fields) if (stressed(el) && !held.has(el) && el.placeholder && LETTER.test(el.placeholder) && !el.closest(OURS)) takeField(el, f);
}

/** Write without hearing our own writes. */
function quietly(fn) { observer?.disconnect(); fn(); observer?.observe(document.body, WATCH); }
const WATCH = { childList: true, subtree: true, characterData: true };

function heard(records) {
  if (!isOn()) return;
  quietly(() => {
    for (const r of records) {
      if (r.type === 'characterData') {
        const rec = held.get(r.target);
        if (rec && r.target.data === rec.now) continue;
        held.delete(r.target);
        if (eligible(r.target) && stressed(r.target)) take(r.target, 1);
      } else for (const n of r.addedNodes) {
        if (n.nodeType === 3) { if (!held.has(n) && eligible(n)) { kinds.set(n, 'data'); take(n, 1); } } else if (n.nodeType === 1 && !n.closest?.(OURS)) { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) if (!kinds.has(t)) kinds.set(t, 'data'); stretchUnder(n, 1); }
      }
    }
  });
  later();
}

async function grow() {
  const run = runs;
  if (!tally) { sendWork('sort'); paint(); await sortAll(); if (run !== runs) return; sendWork('sorted'); if (!isOn()) return; }
  if (run !== runs) return;
  before = measure(); lined = lineup();
  observer = new MutationObserver(heard);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  quietly(() => stretchUnder(document.body, still ? 1 : 0));
  if (still) { later(); return; }
  const t0 = performance.now();
  const step = (t) => {
    const f = Math.min(1, (t - t0) / GROW_MS), e = 1 - (1 - f) ** 3;
    quietly(() => { for (const [node, rec] of held) if (node.isConnected && current(node) === (node.nodeType === 3 ? rec.now : rec.now.trim())) put(node, rec, e); });
    growing = f < 1 ? requestAnimationFrame(step) : 0;
    if (!growing) later();
  };
  growing = requestAnimationFrame(step);
}

function shrink() {
  cancelAnimationFrame(growing); growing = 0;
  observer?.disconnect(); observer = null;
  for (const [node, rec] of held) {
    if (node.nodeType === 3) { if (node.data === rec.now) node.data = rec.orig; }
    else if (node.placeholder === rec.now.trim()) node.placeholder = rec.orig;
  }
  held.clear(); notes = []; index = 0; before = null; lined = null;
}

// ── where words come from ───────────────────────────────

const norm = (t) => t.replace(/\s+/g, ' ').trim();
const tail = (f) => f.replace(/^.*?\b(src|app|components|pages)\//, '$1/');
const same = (a, b) => tail(a) === tail(b);
// words written as a string in source, on an element: an author typed them (a tab's name, a menu item), not a person
const literal = new WeakSet();
// a control's label: the author's vocabulary for the screen, not content that grows
const LABELLED = 'button, [role=tab], [role=radio], [role=menuitem], [role=menuitemradio], [role=option], select, nav a';
async function kindOf(node) {
  const el = node.parentElement, words = norm(node.data);
  const found = await locate(el, { chain: true }).catch(() => null);
  if (!found?.file) return 'data';
  const owners = (found.chain ?? []).filter((c) => c?.file && !(c.file === found.file && c.line === found.line));
  const r = await request('text-at', { file: found.file, line: found.line, column: found.column, text: words, owners: owners.map((c) => `${c.file}:${c.line}:${c.column}`).join(',') }).catch(() => null);
  if (r?.file || /places in your code say/.test(r?.reason ?? '')) literal.add(el);
  // several strings in source say these words: still words someone typed (a label repeated across a list or a file)
  if (!r?.file && /places in your code say/.test(r?.reason ?? '')) return r.where?.file && owners.some((o) => same(o.file, r.where.file) && !same(o.file, found.file)) ? 'prop' : 'fixed';
  if (!r?.file) return 'data';                                   // not written in source as one string: built at runtime
  // the string sits nearer a use site of the part than the part's own element: passed in. Same file counts too
  const own = same(r.file, found.file) ? Math.abs(found.line - r.line) : Infinity;
  const used = owners.filter((o) => same(o.file, r.file));
  if (used.length && Math.min(...used.map((o) => Math.abs(o.line - r.line))) < own) return 'prop';
  if (own < Infinity) return 'fixed';                             // typed in the component that draws it
  return 'data';                                                  // a string kept elsewhere and looked up
}

/** A field set inside running text ("Make a reel about ___"), not a form field on its own line. */
function inSentence(f) {
  let b = f.parentElement, inline = false;
  while (b && /^inline/.test(cssOf(b).display)) { inline = true; b = b.parentElement; }
  if (!inline || !b) return false;
  const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) if (norm(t.data) && !t.parentElement.closest('[aria-hidden="true"]') && !(f.parentElement.contains(t))) return true;
  return false;
}

/** Sort every eligible run of words on the page, a few at a time. */
async function sortAll() {
  const run = runs;
  const nodes = [], seen = new Set();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (eligible(n) && !kinds.has(n)) nodes.push(n);
  // one line of source drawn several times with different words is a repeated part (a list's items, cards, tabs):
  // its words are content, whatever the strings are written as
  const bySite = new Map();
  for (const n of nodes) { const at = n.parentElement.getAttribute('data-plumb-source'); if (at) (bySite.get(at) ?? bySite.set(at, []).get(at)).push(n); }
  const memo = new Map();                                          // one lookup per element and words
  let next = 0;
  const worker = async () => {
    while (next < nodes.length) {
      const n = nodes[next++], key = n.parentElement;
      const k = `${norm(n.data)}`;
      let byEl = memo.get(key); if (!byEl) memo.set(key, byEl = new Map());
      if (!byEl.has(k)) byEl.set(k, kindOf(n));
      kinds.set(n, await byEl.get(k));
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  if (run !== runs) return; // the toy was turned off: the next one sorts again
  // a list is one thing: its items take the kind most of them have (an array typed into the component stays fixed;
  // items fed from a catalogue elsewhere are content). Its stretched items say so as 'list'
  for (const group of bySite.values()) {
    if (new Set(group.map((n) => norm(n.data))).size < 2) continue;
    const votes = new Map(); for (const n of group) votes.set(kinds.get(n), (votes.get(kinds.get(n)) ?? 0) + 1);
    const top = [...votes].sort((a, b) => b[1] - a[1])[0][0];
    // tabs, options, menu items from a list the author typed (even one kept in another file): fixed copy
    const authored = group.every((n) => literal.has(n.parentElement) && n.parentElement.closest(LABELLED));
    for (const n of group) kinds.set(n, top === 'fixed' || (top === 'data' && authored) ? 'fixed' : 'list');
  }
  for (const n of nodes) if (kinds.get(n) === 'data' && literal.has(n.parentElement) && n.parentElement.closest(LABELLED)) kinds.set(n, 'fixed');
  tally = { fixed: 0, prop: 0, data: 0, list: 0 };
  for (const n of nodes) tally[kinds.get(n)]++;
  void seen;
}
const stressed = (node) => node.nodeType === 3 && kinds.has(node) && kinds.get(node) !== 'fixed';   // placeholders are copy too; typing into fields is its own toy

// ── what broke ──────────────────────────────────────────────

const inView = (r, win = window) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < win.innerHeight && r.left < win.innerWidth;
const cssOf = (el) => el.ownerDocument.defaultView.getComputedStyle(el);
const hides = (cs, axis) => /hidden|clip|auto|scroll/.test(axis === 'x' ? cs.overflowX : cs.overflowY);
const drawn = (cs) => { const bg = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor); const a = bg ? (bg[1].split(/[,/]/)[3] ?? 1) : 0; return parseFloat(a) > 0.05 || parseFloat(cs.borderLeftWidth) > 0 || cs.boxShadow !== 'none' || cs.backgroundImage !== 'none'; };

function wordsRect(el) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const n of el.childNodes) {
    if (n.nodeType !== 3 || !n.data.trim()) continue;
    const range = el.ownerDocument.createRange(); range.selectNodeContents(n);
    for (const q of range.getClientRects()) { if (!q.width) continue; l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); }
  }
  return r > l ? { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t } : null;
}

/** Every text-holding element in view, and what is wrong with it now: Map(el → { kind, box, ... }). */
function measure(win = window, { all = false } = {}) {
  const doc = win.document, innerWidth = win.innerWidth, getComputedStyle = cssOf;
  const found = new Map(), boxes = [], touching = new Set();
  found.touching = touching;
  const els = new Set();
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (eligible(n)) els.add(n.parentElement);
  for (const el of els) {
    const w = wordsRect(el);
    if (!w || !(all ? w.width > 0 && w.height > 0 : inView(w, win))) continue;
    // words the browser lays out but does not show (a label a narrow layout hides with opacity or visibility)
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    // words for screen readers only: a box of a pixel or so, clipped, whatever width the words would take
    { const bx = el.getBoundingClientRect(); if (cssOf(el).display !== 'inline' && (bx.width < 4 || bx.height < 4)) continue; }
    boxes.push({ el, w });
    // cut: this element or a close ancestor hides what overflows, and the words need more room than it has
    // (and its own words are what goes past the box's edge, so a wide section clipping something else says nothing)
    let cut = null;
    for (let a = el; a && a !== doc.body && !cut; a = a.parentElement) {   // any box up the chain that clips: a row pushed out of its frame is cut by the frame
      const cs = getComputedStyle(a), r = a.getBoundingClientRect();
      const fixed = (o) => o !== 'auto' && o !== 'scroll';
      if (hides(cs, 'x') && fixed(cs.overflowX) && a.scrollWidth > a.clientWidth + 1 && (w.right > r.right + 1 || w.left < r.left - 1 || cs.textOverflow === 'ellipsis' && a === el)) cut = { box: a, need: a.scrollWidth, have: a.clientWidth, axis: 'x' };
      // words pushed out past the start (a row packed to its end): the browser counts no overflow on that side, so the
      // box says it fits. Part of the words has to be in sight, and nothing slid there (a carousel's last slide)
      else if (hides(cs, 'x') && fixed(cs.overflowX) && w.left < r.left - 2 && w.right > r.left + 4 && w.right <= r.right + 1 && !slid(el, a)) cut = { box: a, need: a.clientWidth + r.left - w.left, have: a.clientWidth, axis: 'x' };
      else if (hides(cs, 'y') && fixed(cs.overflowY) && a.scrollHeight > a.clientHeight + 2 && w.bottom > r.bottom + 1) cut = { box: a, need: a.scrollHeight, have: a.clientHeight, axis: 'y' };
    }
    if (cut && (cut.box.clientWidth < 4 || cut.box.clientHeight < 4)) continue;   // hidden on purpose: words for screen readers only
    // cut on purpose: an ellipsis or a line clamp is the design saying "this may not fit" (owner, 2026-11-15: skip it)
    if (cut) { const c = cssOf(cut.box); if (dots(cut.box, el) || (c.webkitLineClamp && c.webkitLineClamp !== 'none')) continue; cut.lost = c.textOverflow === 'ellipsis'; }
    if (cut) { found.set(el, { kind: 'cut', el, ...cut, rect: cut.box.getBoundingClientRect() }); continue; }
    // spill: the words cross the edge of the nearest box drawn around them, or the screen's
    if ((w.right > innerWidth + 1 || w.left < -1) && !inScroller(el)) { found.set(el, { kind: 'spill', el, rect: w, edge: 'screen', by: Math.round(Math.max(w.right - innerWidth, -w.left)) }); continue; }
    for (let a = el, i = 0; a && a !== doc.body && i < 6; a = a.parentElement, i++) {
      const cs = getComputedStyle(a);
      if (!drawn(cs)) continue;
      const r = a.getBoundingClientRect();
      const by = Math.max(w.right - r.right, r.left - w.left, w.bottom - r.bottom);
      if (by > 1) found.set(el, { kind: 'spill', el, rect: w, edge: a, by: Math.round(by) });
      break;
    }
  }
  // overlap: words that run into other words (a pair, said once, by the first)
  boxes.sort((a, b) => a.w.top - b.w.top);
  for (let i = 0; i < boxes.length; i++) {
    const A = boxes[i]; if (found.has(A.el) || [...found.values()].some((f) => f.other === A.el)) continue;
    for (let j = i + 1; j < boxes.length && boxes[j].w.top < A.w.bottom; j++) {
      const B = boxes[j]; if (A.el.contains(B.el) || B.el.contains(A.el) || pinnedOf(A.el) !== pinnedOf(B.el) || faded(A.el) || faded(B.el)) continue;   // a crossfade passes two words through each other on purpose   // a sticky bar over scrolled content is not words running into words
      const x = Math.min(A.w.right, B.w.right) - Math.max(A.w.left, B.w.left), y = Math.min(A.w.bottom, B.w.bottom) - Math.max(A.w.top, B.w.top);
      if (x > -3 && y > -3) { touching.add(A.el); touching.add(B.el); }   // within a few pixels: a hair of relayout tips it
      if (x > 2 && y > 2) { found.set(A.el, { kind: 'overlap', el: A.el, other: B.el, rect: union(A.w, B.w) }); break; }
    }
  }
  const page = doc.scrollingElement;
  if (page.scrollWidth > innerWidth + 1) {
    // what pushes it: the deepest thing whose right edge passes the screen's by the most (not inside a row that scrolls)
    let cause = null, far = innerWidth + 1;
    for (const e of doc.body.querySelectorAll('*')) {
      if (e.closest(OURS)) continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.right > far - 0.5 && !inScroller(e)) { far = r.right; cause = e; }
    }
    found.set(doc.documentElement, { kind: 'sideways', el: cause ?? doc.documentElement, cause, by: page.scrollWidth - innerWidth, rect: null });
  }
  return found;
}
// The browser draws the "…" only for words that run in the line of the box that asks for it. In a flex or grid box, or
// round a part with a box of its own, text-overflow says ellipsis and the words are simply chopped.
function dots(box, el) {
  const cs = cssOf(box);
  if (cs.textOverflow !== 'ellipsis' || /flex|grid/.test(cs.display)) return false;
  for (let a = el; a && a !== box; a = a.parentElement) if (!/^(?:inline|contents)$/.test(cssOf(a).display) && !(cssOf(a).textOverflow === 'ellipsis' && dots(a, a))) return a.scrollWidth <= a.clientWidth + 1;
  return true;
}
const slid = (el, box) => { for (let a = el; a && a !== box; a = a.parentElement) { const cs = cssOf(a); if (cs.transform !== 'none' || cs.translate !== 'none' || cs.position === 'absolute') return true; } return false; };
// a row that scrolls sideways (a carousel) is meant to run past the screen
const inScroller = (el) => { for (let a = el.parentElement; a && a !== el.ownerDocument.body; a = a.parentElement) if (/hidden|clip|auto|scroll/.test(cssOf(a).overflowX)) return true; return false; };
const faded = (el) => { let o = 1; for (let a = el; a && a !== el.ownerDocument.body; a = a.parentElement) o *= parseFloat(cssOf(a).opacity); return o < 0.98; };
const pinnedOf = (el) => { for (let a = el; a && a !== el.ownerDocument.body; a = a.parentElement) if (/fixed|sticky/.test(cssOf(a).position)) return a; return null; };
const union = (a, b) => { const l = Math.min(a.left, b.left), t = Math.min(a.top, b.top), r = Math.max(a.right, b.right), bo = Math.max(a.bottom, b.bottom); return { left: l, top: t, right: r, bottom: bo, width: r - l, height: bo - t }; };

const nameOf = (el) => { const rec = [...el.childNodes].map((n) => held.get(n) ?? swapped.get(n)).find(Boolean); const s = (rec ? rec.orig : el.textContent ?? '').trim().replace(/\s+/g, ' '); return s.length > 26 ? s.slice(0, 25) + '…' : s; };
const sourceOf = (el) => { const s = el?.closest?.('[data-plumb-source]')?.getAttribute('data-plumb-source')?.split('#')[0]; if (!s) return null; const m = /([^/]+?):(\d+)(?::\d+)?$/.exec(s); return m ? `${m[1]}:${m[2]}` : s; };

function say(b) {
  const name = `“${nameOf(b.el)}”`;
  if (b.kind === 'cut') return { title: `${name} gets cut off.`, why: `Its box is ${Math.round(b.have)}px ${b.axis === 'x' ? 'wide' : 'tall'} and hides the rest; the words need ${Math.round(b.need)}px.${b.lost ? ' It asks for a “…”, but a flex or grid box never draws one: put truncate on the element that holds the words.' : ''}` };
  if (b.kind === 'collapse') return { title: `the box round “${b.name.slice(0, 25)}” shrinks to ${b.w}×${b.h}px.`, why: 'With nothing in it, it reads as a stray dot or line. Give it a minimum size, or leave it out when there is nothing to show.' };
  if (b.kind === 'locked') {
    const rem = `${+(b.px / 16).toFixed(4)}rem`;
    return b.cls
      ? { title: `${b.count > 1 ? `${name} and ${b.count - 1} more stay` : `${name} stays`} ${b.px}px when the reader asks for bigger text.`, why: `${b.count > 1 ? 'They all use' : 'It uses'} ${b.cls}, a size in pixels. ${b.cls.replace(/\[[\d.]+px\]/, `[${rem}]`)} looks the same and grows with the reader's setting.` }
      : { title: `${name} stays ${b.px}px when the reader asks for bigger text.`, why: `Its size is set in pixels${b.count > 1 ? `, here and in ${b.count - 1} more place${b.count > 2 ? 's' : ''} drawn by the same line` : ''}. In rem (${rem}) it would grow with the reader's setting.` };
  }
  if (b.kind === 'moved') return { title: `${name} and its column move ${b.by}px.`, why: 'The table sizes each column by what is in it, so a longer name pushes the others. The next page of rows will not line up with this one. A fixed table layout keeps each column where it is.' };
  if (b.kind === 'uneven') return { title: `${name} drops ${b.by}px below the others.`, why: 'These cards ended on one line only because their titles were alike. Pin each card’s last part to its bottom.' };
  if (b.kind === 'squeezed') return { title: `${name} gets squeezed.`, why: `It was ${b.was}px wide and is ${b.now}px beside the longer words. Stop it shrinking, and it keeps its width.` };
  if (b.kind === 'spill') return { title: `${name} runs out of its box.`, why: b.edge === 'screen' ? `It runs ${b.by}px off the screen.` : `It crosses the box's edge by ${b.by}px.` };
  if (b.kind === 'overlap') return { title: `${name} runs into “${nameOf(b.other)}”.`, why: 'The two sets of words now sit on top of each other.' };
  const what = b.cause ? `“${nameOf(b.cause) || b.cause.localName}”` : 'Something';
  return { title: 'the whole page scrolls sideways.', why: `${what} reaches ${Math.round(b.by)}px past the screen's edge.` };
}

// words that already touched before the toy are not its news when they now run into each other
const old = (b, base) => b.kind === 'overlap' && !!base?.touching && (base.touching.has(b.el) && base.touching.has(b.other));
const cap = (t) => t.replace(/^[a-z]/, (c) => c.toUpperCase());
function judge() {
  const now = measure();
  const fresh = [...now.values()].filter((b) => (!before?.has(b.el) || before.get(b.el).kind !== b.kind) && !old(b, before));
  // what lost its place without being cut or covered: read only where longer words are on the page
  if (toy === 'longer' && lined) for (const d of drifted(lined)) if (!fresh.some((b) => b.el === d.el)) fresh.push(d);
  const order = { sideways: 0, cut: 1, overlap: 2, spill: 3, moved: 4, uneven: 5, squeezed: 6 };
  return fresh.sort((a, b) => order[a.kind] - order[b.kind] || (a.rect?.top ?? 0) - (b.rect?.top ?? 0)).map((b) => { const t = say(b); return { ...b, ...t, title: cap(t.title), source: sourceOf(b.el) }; });
}

// ── other data: what lined up before the words grew ─────────
// A longer name does more than cut and cover. A table laid out by its contents moves its other columns; cards whose
// buttons were level go ragged; a badge beside a name gives up its width. None of these is a cut or an overlap, so
// they are read against how things lined up before (the page check's other-data checks: craft/columns-jump,
// craft/foot-drifts, craft/trail-squeezed; docs/briefs/realities.md). Data is what repeats: three or more siblings
// built the same way.
let lined = null;
const boxOf = (e) => e.getBoundingClientRect();
const flow = (e) => e.getClientRects().length > 0 && !/absolute|fixed/.test(cssOf(e).position);
const flexRow = (e) => cssOf(e).display.includes('flex') && !cssOf(e).flexDirection.startsWith('column') && cssOf(e).flexWrap === 'nowrap';
function lineup() {
  const tables = [], cards = [], rows = [];
  for (const t of document.querySelectorAll('table')) {
    const row = t.tBodies[0]?.rows[0];
    if (!row || t.closest(OURS) || t.tBodies[0].rows.length < 2 || cssOf(t).tableLayout === 'fixed') continue;
    const x = boxOf(t).left;
    tables.push({ t, cols: [...row.cells].map((c) => ({ c, left: boxOf(c).left - x })) });
  }
  let groups = 0;
  for (const parent of document.querySelectorAll('body *')) {
    if (groups >= 40) break;
    if (parent.children.length < 3 || parent.children.length > 60 || parent.closest(`${OURS}, table, svg`)) continue;
    const kids = [...parent.children].filter(flow);
    if (kids.length < 3 || kids.slice(0, 3).some((k) => k.localName !== kids[0].localName || k.className !== kids[0].className || k.children.length !== kids[0].children.length)) continue;
    const b = kids.map(boxOf);
    if (b.slice(0, 3).every((r) => Math.abs(r.top - b[0].top) <= 2) && b[1].left > b[0].left && kids[0].children.length >= 2 && b[0].height >= 60) {
      const row = kids.filter((k, i) => Math.abs(b[i].top - b[0].top) <= 2), feet = row.map((k) => k.lastElementChild);
      const y = feet.map((f) => boxOf(f).bottom);
      if (Math.max(...y) - Math.min(...y) <= 1) { cards.push({ row, feet }); groups++; }
    } else if (b.every((r, i) => !i || r.top >= b[i - 1].bottom - 1)) {
      let any = false;
      for (const k of kids.slice(0, 12)) {
        const row = flexRow(k) ? k : k.children.length === 1 && flexRow(k.firstElementChild) ? k.firstElementChild : null;
        const parts = row ? [...row.children].filter(flow) : [];
        if (parts.length >= 2) { rows.push({ trail: parts.at(-1), w: boxOf(parts.at(-1)).width }); any = true; }
      }
      if (any) groups++;
    }
  }
  return { tables, cards, rows };
}
function drifted(was) {
  const out = [], said = new Set();
  const once = (el, note) => { const k = `${note.kind}|${sourceOf(el) ?? ''}`; if (sourceOf(el) && said.has(k)) return; said.add(k); out.push({ el, rect: boxOf(el), ...note }); };
  for (const { t, cols } of was.tables) {
    if (!t.isConnected) continue;
    const x = boxOf(t).left;
    const far = cols.slice(1).map((c) => ({ c: c.c, by: Math.round(Math.abs(boxOf(c.c).left - x - c.left)) })).sort((a, b) => b.by - a.by)[0];
    if (far && far.by >= 16) once(far.c, { kind: 'moved', box: t, by: far.by });
  }
  for (const { row, feet } of was.cards) {
    if (row.some((k) => !k.isConnected) || feet.some((f) => !f.isConnected)) continue;
    const ends = row.map((k) => boxOf(k).bottom), y = feet.map((f) => boxOf(f).bottom);
    const drift = Math.round(Math.max(...y) - Math.min(...y));
    if (Math.max(...ends) - Math.min(...ends) <= 1 && drift > 4) once(feet[y.indexOf(Math.max(...y))], { kind: 'uneven', card: row[y.indexOf(Math.max(...y))], cards: row, by: drift });
  }
  for (const { trail, w } of was.rows) {
    if (!trail.isConnected) continue;
    const now = boxOf(trail).width;
    if (w - now > 2) once(trail, { kind: 'squeezed', was: Math.round(w), now: Math.round(now) });
  }
  return out;
}

// ── drawing ─────────────────────────────────────────────────

const CSS_TEXT = `
:host { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; display: block; }
svg.page { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.stage { position: absolute; inset: 0; display: none; pointer-events: auto; background: color-mix(in oklab, var(--pl-ink) 72%, var(--pl-paper)); }
.stage.on { display: block; animation: fade 200ms var(--pl-ease-out) both; }
.stage iframe { position: absolute; top: 40px; left: 50%; translate: -50% 0; height: calc(100% - 40px - 176px); border: 0; border-radius: 10px;
  background: var(--pl-paper); box-shadow: var(--pl-shadow-card); }
.wpx { position: absolute; top: 10px; left: 50%; translate: -50% 0; padding: 2px 10px; border-radius: var(--pl-radius-pill);
  background: var(--pl-paper); color: var(--pl-ink); font: var(--pl-card-code); font-variant-numeric: tabular-nums; }
@keyframes fade { from { opacity: 0; } }
.ring { fill: none; stroke: var(--pl-off); stroke-width: 1.5; }
.halo { fill: none; stroke: var(--pl-halo); stroke-width: 3.5; }
.hand { fill: url(#hatch); }
.hatch { stroke: var(--pl-off); stroke-width: 1.5; opacity: .55; }
.mark { animation: pop 240ms var(--pl-spring-pop) both; transform-box: fill-box; transform-origin: center; }

.bar { position: absolute; left: 50%; bottom: var(--pl-space-6, 24px); translate: -50% 0; width: min(720px, calc(100vw - 32px)); box-sizing: border-box;
  display: grid; gap: 8px; padding: 13px 8px 8px; background: var(--pl-paper); color: var(--pl-ink);
  border-radius: 22px; box-shadow: var(--pl-shadow-card); pointer-events: auto; font: var(--pl-card-body); }
.words { display: grid; gap: 8px; padding: 0 10px; }
.heard { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.line { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dial { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.dial .say { display: grid; gap: 2px; min-width: 0; }
.dial .head { margin: 0; font: var(--pl-round-w2, 700) 14px/18px var(--pl-round); color: var(--pl-ink); }
${STOPS_CSS}@media (max-width: 720px) { .line { flex-wrap: wrap; } .stops { order: 3; margin: 0; flex-basis: 100%; justify-content: space-between; } .pclose { margin-left: auto; } }
.stop .ic { display: block; width: 18px; height: 18px; } .stop .ic svg { display: block; width: 100%; height: 100%; overflow: visible; }
.stop .top { padding: 0 9px; gap: 5px; }
.stop .n { font: 600 11px/1 var(--pl-mono); opacity: .8; }
.tb.quiet.stop[aria-pressed="true"] { --hue: var(--pl-pink-block); --base: color-mix(in oklab, var(--pl-pink-block) 70%, #000); --on: var(--pl-pink-block-on); color: var(--pl-pink-block-on); }
.tb.quiet.stop[aria-pressed="true"] .top { background: linear-gradient(180deg, color-mix(in oklab, var(--pl-pink-block) 88%, #fff), var(--pl-pink-block)); color: var(--pl-pink-block-on); box-shadow: inset 0 1.5px 0 0 color-mix(in oklab, #fff 45%, transparent), inset 0 -2px 0 0 color-mix(in oklab, #000 12%, transparent); }
.hit { fill: transparent; pointer-events: fill; cursor: pointer; }
.note .title { color: var(--pl-coral-ink, var(--pl-ink)); }
.toys { display: flex; gap: 6px; align-items: center; }
.toy { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px 0 6px; border: 0; border-radius: var(--pl-radius-pill);
  background: var(--pl-paper-2); color: var(--pl-ink-2); font: var(--pl-text-label); font-size: 12px; cursor: pointer;
  transition: scale 120ms var(--pl-ease-out), background-color 160ms var(--pl-ease-out), color 160ms var(--pl-ease-out); }
.toy .face { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--pl-paper); color: var(--pl-ink-2); transition: inherit; }
.toy svg { width: 14px; height: 14px; }
.toy:hover { color: var(--pl-ink); }
.toy:active { scale: 0.96; }
.toy[aria-pressed="true"] { background: var(--pl-off-bg); color: var(--pl-ink); }
.toy[aria-pressed="true"] .face { background: var(--pl-off); color: var(--pl-coral-ink, #fff); }
.toy:focus-visible, .step button:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 2px; }
.toys .grow { flex: 1; }
.toys { flex-wrap: wrap; }
.modes { display: inline-flex; gap: 2px; padding: 2px; border-radius: var(--pl-radius-pill); background: var(--pl-paper-2); justify-self: start; }
.modes button { height: 24px; padding: 0 10px; border: 0; border-radius: var(--pl-radius-pill); background: none; color: var(--pl-ink-2); font: var(--pl-text-label); font-size: 12px; cursor: pointer; }
.modes button[aria-pressed="true"] { background: var(--pl-paper); color: var(--pl-ink); box-shadow: var(--pl-shadow-tag); }
.modes button:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 2px; }
.modes.fix { align-self: start; }
.note.is-fixed .title { color: var(--pl-ink); }
.ring.ok { stroke: var(--pl-on); }
.note { display: grid; grid-template-columns: 1fr auto auto; gap: 12px; align-items: start; }
.say { min-width: 0; display: grid; gap: 2px; }
.title { margin: 0; font: var(--pl-card-title); text-wrap: pretty; }
.why { margin: 0; color: var(--pl-ink-2); text-wrap: pretty; }
.src { font: var(--pl-card-code); color: var(--pl-ink-2); }
.step { display: flex; align-items: center; gap: 2px; font: var(--pl-card-meta); color: var(--pl-ink-2); font-variant-numeric: tabular-nums; }
.step button { width: 24px; height: 24px; border: 0; border-radius: 6px; background: none; color: var(--pl-ink-2); cursor: pointer; font: inherit; font-size: 15px; line-height: 1; }
.step button:hover { background: var(--pl-paper-2); color: var(--pl-ink); }
.step button[disabled] { opacity: 0.35; cursor: default; background: none; }
:host([data-arrive]) .bar { animation: pop 260ms var(--pl-spring-pop) both; transform-origin: 50% 100%; }
@keyframes pop { from { scale: 0.92; opacity: 0; } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
`;

// the toy's face: a word with its stretch marks
const LONGER = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 8h7"/><path d="M11.5 5.5 14 8l-2.5 2.5"/><path d="M2 5v6" opacity=".6"/></svg>';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ── narrower: a copy of the page, squeezed ──────────────────

let stage = null, ground = '#fff';   // { frame, from, width, sweeping }
// a frame, or 50ms when the tab is in the background and frames stop: the sweep never stalls
const frames = (n = 1) => new Promise((r) => { let left = n, done = false, raf = 0, to = 0; const tick = () => { if (done) return; if (--left <= 0) { done = true; cancelAnimationFrame(raf); clearTimeout(to); r(); } else wait(); }; const wait = () => { raf = requestAnimationFrame(tick); to = setTimeout(tick, 50); }; wait(); });
const STEP = 16, NARROWEST = 320;

function setWidth(w) { if (!stage) return; stage.width = w; stage.frame.style.width = `${w}px`; const pill = host?.shadowRoot.querySelector('.wpx'); if (pill) pill.textContent = `${w}px`; }

async function narrower() {
  const run = runs;
  // the hidden copy that counts ahead squeezes itself: a browser will not load a page inside a copy of itself inside another copy
  if (window.name === 'plumb-ahead' && frameElement) {
    stage = { frame: frameElement, from: Math.min(innerWidth, 1440), width: 0, sweeping: true, self: frameElement.style.width };
    setWidth(stage.from);
    return squeeze(stage);
  }
  const root = host.shadowRoot, box = root.querySelector('.stage');
  box.innerHTML = '<span class="wpx"></span><iframe name="plumb-stage" title="This page, narrower"></iframe>';
  stage = { frame: box.querySelector('iframe'), from: Math.min(innerWidth - 32, 1440), width: 0, sweeping: true };
  box.classList.add('on');
  setWidth(stage.from);
  const loaded = new Promise((r) => stage.frame.addEventListener('load', r, { once: true }));
  stage.frame.style.background = ground;   // the page's own ground: an app with a transparent body is not see-through
  stage.frame.src = location.href;
  await loaded; await new Promise((r) => setTimeout(r, 900));   // the app's first render, its fonts
  const mine = stage; if (run !== runs || !mine || toy !== 'narrower') return;
  return squeeze(mine);
}
async function squeeze(mine) {
  const run = runs;
  const win = mine.frame.contentWindow, base = measure(win, { all: true }), first = new Map();
  // squeeze a step a frame: you watch the page give way, and each break is caught at the width it starts
  for (let w = mine.from - STEP; ; w = Math.max(NARROWEST, w - STEP)) {
    if (stage !== mine) return;
    setWidth(w); await frames(1);
    if (run !== runs || stage !== mine) return;
    for (const b of measure(win, { all: true }).values()) {
      if (base.get(b.el)?.kind === b.kind || first.has(b.el) || old(b, base)) continue;
      first.set(b.el, { ...b, width: w });
    }
    if (w === NARROWEST) break;
  }
  if (run !== runs || stage !== mine) return;
  mine.sweeping = false;
  // one row or list giving way breaks several of its things at the same width: said once, by its first
  const seen = new Map();
  // the page itself (<html>) has no parent: it is its own row
  for (const b of first.values()) { const k = `${b.kind}|${b.width}|${sourceOf(b.el.parentElement ?? b.el) ?? ''}`; if (seen.has(k)) seen.get(k).more++; else seen.set(k, Object.assign(b, { more: 0 })); }
  notes = [...seen.values()].sort((x, y) => y.width - x.width).map((n) => { const t = say(n); return { ...n, ...t, title: cap(t.title).replace(/\.$/, ` at ${n.width}px${n.more ? `, and ${n.more} more like it` : ''}.`).replace(' scrolls sideways at', ' scrolls sideways from'), source: sourceOf(n.el), live: true }; });
  index = 0;
  if (notes.length) showAt(0); else { setWidth(NARROWEST); paint(); }
}
function showAt(i) {
  index = i; const n = notes[i];
  setWidth(n.width);
  if (n.el !== n.el.ownerDocument.documentElement) n.el.scrollIntoView({ block: 'center' });
  paint();
}
function unstage() {
  if (stage?.self != null) stage.frame.style.width = stage.self;
  stage = null;
  const box = host?.shadowRoot.querySelector('.stage');
  if (box) { box.classList.remove('on'); box.innerHTML = ''; }
}

// ── bigger text: the reader's setting at 200% ───────────────

let saved = null, locked = [];
function bigger() {
  const html = document.documentElement, sizes = new Map();
  before = measure();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (eligible(n) && !sizes.has(n.parentElement)) sizes.set(n.parentElement, parseFloat(cssOf(n.parentElement).fontSize));
  saved = html.style.fontSize;
  // what a browser's text-size setting does: the root size doubles, and everything set in rem or em follows it
  html.style.fontSize = `${parseFloat(cssOf(html).fontSize) * 2}px`;
  const bySite = new Map();
  for (const [el, px] of sizes) {
    if (parseFloat(cssOf(el).fontSize) / px > 1.25) continue;
    // one cause, one note: the class that sets the size in pixels (text-[11px]), else the line of source that draws it
    let cls = null; for (let a = el, i = 0; a && i < 4 && !cls; a = a.parentElement, i++) cls = (a.getAttribute('class') ?? '').split(/\s+/).find((c) => /^(?:[\w-]+:)*text-\[[\d.]+px\]$/.test(c)) ?? null;
    const site = cls ?? el.closest('[data-plumb-source]')?.getAttribute('data-plumb-source') ?? el;
    (bySite.get(site) ?? bySite.set(site, []).get(site)).push({ el, px, cls });
  }
  locked = [...bySite.values()].sort((a, b) => b.length - a.length).map((g) => ({ kind: 'locked', el: g[0].el, els: g.map((x) => x.el), px: Math.round(g[0].px), count: g.length, cls: g[0].cls, live: true }));
  later();
}
function unbig() { document.documentElement.style.fontSize = saved ?? ''; saved = null; locked = []; before = null; }

// ── extreme content: what a slot that can change might really hold ──

// each kind, and what it does to one run of words. A kind that has nothing to say about a run (a number for words
// with no digits) leaves it as it is
const KINDS = [
  { id: 'empty', as: 'With no words', make: () => '' },
  { id: 'one', as: 'As one letter', make: (t) => t.trim()[0] ?? '' },
  { id: 'long', as: 'At 60 letters', make: (t) => { const w = t.trim().split(/\s+/); let o = t.trim(); for (let i = 0; o.length < 60; i++) o += ' ' + w[i % w.length]; return o.slice(0, 60); } },
  { id: 'unbroken', as: 'As one unbroken word, like a link or an ID,', make: (t) => { const c = t.replace(/\s+/g, '').toLowerCase() || 'x'; let o = ''; while (o.length < 48) o += c; return o.slice(0, 48); } },
  { id: 'number', as: 'With a nine-digit number', make: (t) => (/\d/.test(t) ? t.replace(/\d[\d,.]*/g, '123,456,789') : null) },
];
const swapped = new Map();   // text node → { orig, now }
let tried = 0;

function swapTo(kind) {
  unswap();
  for (const [node, k] of kinds) {
    if (k === 'fixed' || !node.isConnected) continue;
    const to = kind.make(node.data);
    if (to === null || to === node.data) continue;
    const m = /^(\s*)[\s\S]*?(\s*)$/.exec(node.data), now = to ? m[1] + to + m[2] : '';
    swapped.set(node, { orig: node.data, now });
    node.data = now;
  }
}
function unswap() { for (const [node, r] of swapped) if (node.data === r.now) node.data = r.orig; swapped.clear(); }

/** The drawn box round each run of words that can change (a button, a badge, a chip): its size, to see it collapse. */
function boxesOf() {
  const out = new Map();
  for (const [node, k] of kinds) {
    if (k === 'fixed' || !node.isConnected) continue;
    for (let a = node.parentElement, i = 0; a && a !== document.body && i < 3; a = a.parentElement, i++) {
      if (!drawn(cssOf(a))) continue;
      const r = a.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) out.set(a, { node, w: r.width, h: r.height });
      break;
    }
  }
  return out;
}

async function extreme() {
  const run = runs;
  if (!tally) { sendWork('sortExtreme'); paint(); await sortAll(); if (run !== runs) return; sendWork('sorted'); if (toy !== 'extreme') return; }
  if (run !== runs) return;
  sendWork('probe'); tried = 0; paint();
  const base = measure(window, { all: true }), sized = boxesOf(), found = new Map();   // the whole page: a person scrolls
  for (const kind of KINDS) {
    if (toy !== 'extreme') { unswap(); return; }
    const wide = innerWidth;
    swapTo(kind); await frames(2);
    if (run !== runs) return; // turned off (its words already put back) or on again: this run is over
    tried++;
    if (innerWidth !== wide) continue;   // the window changed size mid-step: not the content's doing
    for (const b of measure(window, { all: true }).values()) {
      const k = `${b.kind}|${sourceOf(b.el) ?? ''}|${kind.id}`;
      if (base.get(b.el)?.kind === b.kind || found.has(k) || old(b, base)) continue;
      found.set(k, { ...b, variant: kind, live: true, name: nameOf(b.el) });
    }
    // a box that held words and now holds none, or one letter, shrinks to a sliver: a button or a badge with nothing in it
    if (kind.id === 'empty' || kind.id === 'one') for (const [a, was] of sized) {
      const r = a.getBoundingClientRect();
      if ((r.width < 16 && was.w >= 24) || (r.height < 8 && was.h >= 16)) {
        const k = `collapse|${sourceOf(a) ?? ''}|${kind.id}`;
        if (!found.has(k)) found.set(k, { kind: 'collapse', el: a, box: a, w: Math.round(r.width), h: Math.round(r.height), variant: kind, live: true, name: swapped.get(was.node)?.orig.trim() ?? '' });
      }
    }
  }
  unswap(); await frames(1);
  if (run !== runs) return;
  sendWork('probed');
  notes = [...found.values()].map((n) => { const t = say(n); return { ...n, ...t, title: `${n.variant.as}${n.variant.as.endsWith(',') ? '' : ','} ${t.title}`, source: sourceOf(n.el) }; });
  index = 0;
  if (notes.length) showVariant(0); else paint();
}
function showVariant(i) {
  index = i; const n = notes[i];
  swapTo(n.variant);
  life.frame(() => { const r = rectOf(n); if (r && (r.top < 0 || r.top + r.height > innerHeight - 160)) n.el.scrollIntoView({ block: 'center' }); later(); });
  paint();
}

// ── the action fails, or is slow ──────────────────────────────

// You press the button you care about; plumber answers the requests that press sends (fetch and XHR, never its own
// or the dev server's) with a server error, or holds them for SLOW_MS and then lets them through. Then it watches
// WATCH_MS and says what a person would meet. A WebSocket (Convex, Firebase) is not reached: said when nothing was sent
const SLOW_MS = 4000, WATCH_MS = 5000, CATCH_MS = 1500;
const MINE = /\/__plumb|\/@vite|\/@fs\/|\/node_modules\/|hot-update|\/@react-refresh/;
let act = null;   // { mode, phase: 'armed' | 'watching' | 'done', control, label, sent, before, said, t0, timer }
let mode = 'fail';
function caught(url) { return act && act.phase === 'watching' && performance.now() - act.t0 < CATCH_MS && !MINE.test(String(url)); }

// The page's fetch and XMLHttpRequest are replaced in one place, the early script (overlay/early.js). While the toy is
// armed it asks here what to do with each request: fail it, hold it and then send it, or leave it alone
const takes = (url) => {
  if (!caught(url)) return null;
  act.sent.push(url);
  if (act.mode === 'slow') return 'slow';
  act.failedAt = performance.now();
  return 'fail';
};
async function hook() {
  if (!window.__plumbNet) await import('../early.js').catch(() => {});
  const net = window.__plumbNet;
  if (!net || net.off || !act) return;
  net.actionSlow = SLOW_MS; net.action = takes;
}
function unhook() { if (window.__plumbNet?.action === takes) window.__plumbNet.action = null; }

const CONTROL = 'button, [role="button"], a[href], input[type="submit"], input[type="button"], summary';
const stateOf = (c) => ({ disabled: !!c.disabled || c.getAttribute('aria-disabled') === 'true', busy: c.getAttribute('aria-busy') === 'true', text: norm(c.textContent ?? c.value ?? '') });
const spinners = () => new Set(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity && a.effect.target && !a.effect.target.closest?.(OURS) && a.effect.target.isConnected && a.effect.target.checkVisibility?.()).map((a) => a.effect.target));

function pressed(event) {
  if (!act || act.phase === 'watching' || event.button !== 0 || event.composedPath().includes(host)) return;   // a press in plumber's own bar is not the app's
  if (act.phase === 'done') { notes = []; Object.assign(act, { phase: 'armed', said: null, failedAt: null, during: null }); }
  const c = event.composedPath().find((n) => n instanceof Element && n.matches?.(CONTROL));
  if (!c || c.closest(OURS)) return;
  const words = [];
  const seen = new MutationObserver((records) => {
    for (const r of records) {
      const nodes = r.type === 'characterData' ? [r.target] : [...r.addedNodes].flatMap((n) => (n.nodeType === 3 ? [n] : n.nodeType === 1 ? [...walkText(n)] : []));
      for (const n of nodes) {
        const el = n.parentElement, t = norm(n.data ?? '');
        if (!el || el.closest(OURS) || !LETTER.test(t)) continue;
        words.push({ t, el, at: performance.now() });
      }
    }
  });
  seen.observe(document.body, { childList: true, subtree: true, characterData: true });
  Object.assign(act, { phase: 'watching', control: c, label: norm(c.textContent || c.value || c.getAttribute('aria-label') || 'it').slice(0, 30), before: stateOf(c), spinBefore: spinners(), t0: performance.now(), sent: [], words, seen });
  life.timeout(() => { if (act?.control === c) act.during = { ...stateOf(c), spin: spinners() }; }, 600);
  act.timer = setTimeout(() => judgeAction(), act.mode === 'slow' ? SLOW_MS + 1500 : WATCH_MS);
  paint();
}
function* walkText(root) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) yield n; }

function judgeAction() {
  if (!act || act.phase !== 'watching') return;
  act.seen.disconnect(); act.phase = 'done';
  const c = act.control, now = stateOf(c), out = [], label = `“${act.label}”`;
  const stillSpinning = [...spinners()].filter((el) => !act.spinBefore.has(el));
  if (!act.sent.length) {
    out.push({ kind: 'nothing', el: c, live: true, title: `${label} sent nothing plumber could fail.`, why: 'No request went out in the 1.5 seconds after the press. It may work without the network, send over a WebSocket (Convex, Firebase) or reload the page, which this toy does not reach yet.' });
  } else if (act.mode === 'fail') {
    // what changed on the page after the failure, other than the button's own words
    const said = act.words.filter((w) => w.at >= (act.failedAt ?? act.t0) && !c.contains(w.el) && w.el.checkVisibility?.());
    if (!said.length) out.push({ kind: 'silent', el: c, live: true, title: 'Nothing tells the person it failed.', why: `The request ${label} sent got a server error, and for ${WATCH_MS / 1000} seconds no words appeared anywhere on the page. Say what went wrong and what to do next, near the button.` });
    else act.said = said[said.length - 1].t;
    if (now.disabled && !act.before.disabled) out.push({ kind: 'stuck', el: c, live: true, title: `${label} stays disabled after the failure.`, why: 'It turned off when pressed and never came back, so the person cannot try again without reloading.' });
    else if (now.text !== act.before.text) out.push({ kind: 'stuck', el: c, live: true, title: `${label} still says “${now.text.slice(0, 30)}”.`, why: 'It changed its words for the wait and never changed them back after the failure.' });
    for (const el of stillSpinning) out.push({ kind: 'spinning', el, live: true, title: 'A spinner keeps spinning.', why: `It started with the press and is still going ${WATCH_MS / 1000} seconds after the request failed: it promises progress that will never come.` });
  } else {
    const d = act.during ?? {};
    const shows = d.disabled || d.busy || d.text !== act.before.text || [...(d.spin ?? [])].some((el) => !act.spinBefore.has(el));
    if (!shows) out.push({ kind: 'still', el: c, live: true, title: `Nothing shows ${label} is working.`, why: `The request takes ${SLOW_MS / 1000} seconds, and for that time the page looks exactly as it did before the press. Show it is working within a moment of the press.` });
    if (!d.disabled && !d.busy) out.push({ kind: 'twice', el: c, live: true, title: `${label} can be pressed again while it waits.`, why: 'Nothing stops a second press while the first request is still out, and a second press sends it again: two projects, two payments.' });
  }
  notes = out.map((n) => ({ ...n, source: sourceOf(n.el) })); index = 0;
  paint();
}

function arm() { act = { mode, phase: 'armed' }; hook(); addEventListener('pointerdown', pressed, true); }
function disarm() { if (act?.timer) clearTimeout(act.timer); act?.seen?.disconnect(); act = null; unhook(); removeEventListener('pointerdown', pressed, true); }
export function setMode(next) { mode = next; if (toy === 'action') { disarm(); arm(); notes = []; paint(); } }

// ── typing into fields ───────────────────────────────────────

// each field gets, in turn, what people really put there. Entered the way typing is (the value set, then an input
// event), so the app reacts: a search filters, a counter counts. Put back after each one
const TYPED = [
  { id: 'long', as: 'a long line', value: (f) => (f.type === 'email' ? 'a.very.long.name.with.several.parts@a-company-with-a-rather-long-name.example.com' : 'A long thing someone might really type here, the way people do when they explain themselves properly') },
  { id: 'link', as: 'a pasted link', value: () => 'https://example.com/a/very/long/link/someone/pasted/without/a/single/space?ref=0123456789abcdef' },
  { id: 'lines', as: 'several pasted lines', value: (f) => (f.localName === 'textarea' ? 'First line\nSecond line\nThird line\nFourth line\nFifth line\nSixth line' : null) },
  { id: 'empty', as: 'nothing', value: () => '' },
];
const FIELD = 'input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"], input[type="password"], textarea';
let typedIn = 0, shown = null;   // shown: { f, orig } while a note's value sits in its field

function enter(f, v) {
  const proto = f.localName === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(f, v);
  f.dispatchEvent(new Event('input', { bubbles: true }));
}
const fieldName = (f) => norm(f.getAttribute('aria-label') || (f.id && document.querySelector(`label[for="${CSS.escape(f.id)}"]`)?.textContent) || f.closest('label')?.textContent || f.placeholder || f.name || 'this field').slice(0, 30);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** What a person can read on the page: every visible run of words. */
function visibleWords() {
  const out = new Set(); const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const el = n.parentElement; if (el && !el.closest(OURS) && LETTER.test(n.data) && el.checkVisibility?.()) out.add(norm(n.data)); }
  return out;
}
/** Lines of source drawn two or more times and visible: the page's lists, by the line that draws their items. */
function lists() {
  const by = new Map();
  for (const el of document.querySelectorAll('[data-plumb-source]')) { if (el.closest(OURS) || !el.checkVisibility?.()) continue; const k = el.getAttribute('data-plumb-source').split('#')[0]; (by.get(k) ?? by.set(k, []).get(k)).push(el); }
  return new Map([...by].filter(([, els]) => els.length >= 2));
}

async function typeAll() {
  const run = runs;
  sendWork('type'); typedIn = 0; paint();
  const fields = [...document.querySelectorAll(FIELD)].filter((f) => !f.closest(OURS) && !f.disabled && !f.readOnly && f.checkVisibility?.());
  const found = new Map();
  for (const f of fields) {
    if (toy !== 'typing') break;
    typedIn++; paint();
    const orig = f.value, name = `“${fieldName(f)}”`;
    for (const t of TYPED) {
      const v = t.value(f);
      if (v === null || v === orig) continue;
      const base = measure(window, { all: true }), box = f.getBoundingClientRect(), words = visibleWords(), had = lists(), wide = innerWidth;
      enter(f, v); await frames(2); await pause(350);   // a search that waits for typing to stop (300ms is common)
      if (run !== runs) { enter(f, orig); return; }   // turned off: the field gets its own value back, and this run is over
      if (innerWidth !== wide) { enter(f, orig); await frames(2); if (run !== runs) return; continue; }   // the window changed size, not the content: nothing to judge
      const into = `Typing ${t.as} into ${name}`, add = (k, n) => { if (!found.has(k)) found.set(k, { live: true, ...n, field: f, typed: t, title: `${into}, ${n.title}` }); };
      for (const b of measure(window, { all: true }).values()) {
        if (base.get(b.el)?.kind === b.kind || old(b, base) || b.el === f) continue;
        const said = say(b); add(`${b.kind}|${sourceOf(b.el) ?? ''}|${t.id}`, { ...b, ...said, title: said.title.replace(/^[A-Z]/, (c) => c.toLowerCase()).replace(/^the whole/, 'the whole') });
      }
      const now = f.getBoundingClientRect();
      if (Math.abs(now.width - box.width) > 4 && t.id !== 'empty') add(`grows|${t.id}|${sourceOf(f)}`, { kind: 'grows', el: f, px: Math.round(now.width - box.width), title: `the field grows ${Math.round(now.width - box.width)}px wider and moves what is beside it.`, why: 'A field that changes size as you type makes the row jump under your eyes. Give it a fixed width and let the text scroll inside it.' });
      const cs = cssOf(f);
      if (f.localName === 'textarea' && /hidden|clip/.test(cs.overflowY) && f.scrollHeight > f.clientHeight + 2) add(`clipped|${sourceOf(f)}`, { kind: 'clipped', el: f, title: 'the lines past the box’s height vanish.', why: 'The box hides what overflows and cannot scroll, so the person cannot see or check what they wrote. Let it scroll, or grow.' });
      if (f.scrollWidth > f.clientWidth + 1) {
        // something drawn inside the field's box (an icon, a shortcut hint, a clear button) that the text now runs under
        for (const el of f.parentElement?.querySelectorAll(':scope > *:not(input):not(textarea), :scope > * > svg') ?? []) {
          const r = el.getBoundingClientRect();
          if (r.width && r.left < now.right - 2 && r.right > now.left + 2 && r.top < now.bottom && r.bottom > now.top && !el.contains(f)) add(`under|${sourceOf(f)}|${t.id}`, { kind: 'under', el: f, other: el, title: `the words run under ${el.textContent.trim() ? `“${norm(el.textContent).slice(0, 12)}”` : 'the icon inside it'}.`, why: 'The text box reaches under something drawn on top of it. Pad the field on that side by the width of what sits there.' });
        }
      }
      // a search that matches nothing: a list emptied, and no new words to say so
      const nowLists = lists(), newWords = [...visibleWords()].filter((x) => !words.has(x) && x !== norm(v));
      for (const [k, els] of had) if (!nowLists.has(k) && els.length >= 3 && !newWords.length) {
        add(`emptied|${k}|${t.id}`, { kind: 'emptied', el: f, title: `the list of ${els.length} it filters disappears, and nothing says why.`, why: `With nothing matching, the page shows a blank space. Say that nothing matches “${norm(v).slice(0, 24)}…”, and how to get back.` });
        break;
      }
      enter(f, orig); await frames(2); await pause(200);
      if (run !== runs) return;
    }
  }
  if (run !== runs) return;
  sendWork('typed');
  // a field that grows is the cause; what it pushes off the screen is its consequence, said in the same note
  const all = [...found.values()], out = [];
  for (const f of new Set(all.map((n) => n.field))) {
    const mine = all.filter((n) => n.field === f), grows = mine.filter((n) => n.kind === 'grows');
    if (!grows.length) { out.push(...mine); continue; }
    const rest = mine.filter((n) => n.kind !== 'grows'), by = Math.max(...grows.map((g) => g.px));
    const ways = [...new Set(grows.map((g) => g.typed.as))].join(' or '), sideways = rest.some((n) => n.kind === 'sideways');
    const pushed = new Set(rest.filter((n) => n.kind !== 'sideways').map((n) => sourceOf(n.el))).size;
    const why = inSentence(f)
      ? 'This field sits inside a sentence. Scrolling would hide most of what was typed, so it could not be read back. Let the words wrap onto the next line inside the sentence: a box that grows down, not across.'
      : 'A field that changes size as you type moves everything after it. Give it a width (or a maximum) and let the text scroll inside it.';
    out.push({ ...grows[0], why, title: `Typing ${ways} into “${fieldName(f)}”, the field grows up to ${by}px wider${pushed ? ` and pushes ${count(pushed, 'thing', 'things')} off the screen` : ''}${sideways ? '; the page scrolls sideways' : ''}.` });
    out.push(...rest.filter((n) => !['sideways', 'spill', 'cut', 'overlap'].includes(n.kind)));
  }
  notes = out.map((n) => ({ ...n, source: sourceOf(n.el) })); index = 0;
  typedIn = fields.length;
  if (notes.length) showTyped(0); else paint();
}
// put the note's value back in its field, so the break is on screen; the field's own value comes back after
function showTyped(i) {
  unshow(); index = i; const n = notes[i];
  if (n?.field && n.typed) { shown = { f: n.field, orig: n.field.value }; enter(n.field, n.typed.value(n.field)); }
  life.frame(() => { if (n) scrollToNote(n.el); later(); });
  paint();
}
// up and down only: a field that grew past the screen must not drag the page sideways into empty space
function scrollToNote(el) { const r = el.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight - 160) scrollTo({ top: scrollY + r.top - innerHeight / 3, left: scrollX }); }
function unshow() { if (shown) { enter(shown.f, shown.orig); shown = null; }
}

// ── lists at none, one and a hundred ─────────────────────────

// A list on the page is a line of source drawn several times side by side. Plumber walks from one item up through
// React to the part that holds the array it is drawn from: a prop passed in (a reusable part's `items`, `steps`) or
// the part's own state (data it fetched or keeps). Then it hands the part, through React's own override (what React
// DevTools edits props with), no items, one item and a hundred, so the app draws its real empty state and its real
// crowd. A list built inside a part from a constant is the author's copy, not data: left alone, and counted
const SIZES = [
  { id: 'none', as: 'With no', make: () => [] },
  { id: 'one', as: 'With one of the', make: (a) => a.slice(0, 1) },
  { id: 'alike', as: 'With two of the', make: (a) => (a[0] && typeof a[0] === 'object' && !Array.isArray(a[0]) ? [a[0], alikeOf(a[0]), ...a.slice(1)] : a) },
  { id: 'many', as: 'With a hundred', make: (a) => Array.from({ length: 100 }, (_, i) => copyItem(a[i % a.length], Math.floor(i / a.length))) },
];
// another record with the same words and an id of its own: two files called "Report", two people called Sam
const OWN_ID = ['id', 'key', 'uuid', '_id', 'slug', 'href', 'to', 'url', 'email'];
function alikeOf(item) {
  const out = { ...item };
  for (const k of OWN_ID) if (typeof out[k] === 'string' || typeof out[k] === 'number') out[k] = typeof out[k] === 'number' ? out[k] + 900719 : `${out[k]}-alike`;
  return out;
}
// the copies of a round after the first get their own id, so React's keys stay apart
function copyItem(item, round) {
  if (!round) return item;
  if (typeof item === 'string') return `${item} ${round + 1}`;
  if (typeof item === 'number') return item + round * 1000;
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  const out = { ...item };
  for (const k of ['id', 'key', 'slug', 'value', 'uuid', '_id', 'name', 'href', 'to']) if (typeof out[k] === 'string' || typeof out[k] === 'number') out[k] = `${out[k]}-${round + 1}`;
  return out;
}
const renderer = () => [...(window.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers?.values?.() ?? [])].find((r) => r.overrideProps);
const fiberOf = (el) => { const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$')); return k ? el[k] : null; };
// React keeps two copies of each part and swaps them as it draws. A value handed to the copy that is not on screen is
// lost, so the one in use is found from the root down before anything is handed over (or put back)
function inUse(fiber) {
  let top = fiber; while (top.return) top = top.return;
  const stack = [top.stateNode?.current?.child];
  while (stack.length) { const f = stack.pop(); if (!f) continue; if (f === fiber || f === fiber.alternate) return f; stack.push(f.sibling, f.child); }
  return fiber;
}
const partName = (f) => f.type?.displayName || f.type?.name || f.type?.render?.name || 'a part';
let listing = false, listed = 0, sizedLists = [], unreached = 0, sized = null;   // sized: { list, size } on screen now

/** The page's lists and the array each is drawn from: [{ fiber, how: 'prop' | 'state', key | hook, orig, items, noun }]. */
function findLists() {
  const out = [], seen = new Set();
  unreached = 0;
  for (const [, els] of lists()) {
    const sib = els.filter((e) => e.parentElement === els[0].parentElement);
    if (sib.length < 2 || els.some((e) => els.some((o) => o !== e && o.contains(e)))) continue;
    if (out.some((l) => l.items.some((i) => i.contains(sib[0])))) continue;   // a list inside another list's item: the outer one is the list
    let hit = null;
    for (let f = fiberOf(sib[0]), i = 0; f && i < 40 && !hit; f = f.return, i++) {
      if (typeof f.type !== 'function' && typeof f.type?.render !== 'function') continue;
      for (const [k, v] of Object.entries(f.memoizedProps ?? {})) if (k !== 'children' && Array.isArray(v) && v.length >= sib.length && v.length <= sib.length * 3) { hit = { fiber: f, how: 'prop', key: k, orig: v }; break; }
      if (hit) break;
      let s = f.memoizedState, j = 0;
      for (; s && j < 60; s = s.next, j++) if (s.queue && Array.isArray(s.memoizedState) && s.memoizedState.length >= sib.length && s.memoizedState.length <= sib.length * 3) { hit = { fiber: f, how: 'state', hook: j, orig: s.memoizedState }; break; }
    }
    if (!hit) { unreached++; continue; }
    const id = hit.orig;
    if (seen.has(id)) continue;
    seen.add(id);
    const noun = hit.key && hit.key !== 'items' && /^[a-z]+s$/i.test(hit.key) ? hit.key.toLowerCase() : 'items';
    out.push({ ...hit, at: sib[0].getAttribute('data-plumb-source').split('#')[0], items: sib, box: sib[0].parentElement, noun, name: partName(hit.fiber), source: sourceOf(sib[0]) });
  }
  return out;
}
function feed(list, arr) {
  const r = renderer(); if (!r) return false;
  try {
    if (list.how === 'prop') r.overrideProps(inUse(list.fiber), [list.key], arr);
    else r.overrideHookState(inUse(list.fiber), list.hook, [], arr);
    return true;
  } catch { return false; }   // the part is gone (the page crashed and React took it down)
}
// a part that throws while drawing: React reports it on the window (nothing caught it) or on the console (a boundary did)
let crash = null, doubled = false;   // doubled: React said two items share a key
const realError = console.error;
// the first line of the app's own code in the stack: where it throws
const thrownAt = (err) => { const m = /(https?:\/\/[^\s()]*\/src\/(?:[^\s?:()]*\/)?([^/\s?:()]+\.[jt]sx?)(?:\?[^:\s)]*)?):(\d+):(\d+)/.exec(String(err?.stack ?? '')); return m ? { url: m[1], file: m[2], line: +m[3], column: +m[4] } : null; };
// the stack counts lines in the file as served; the note names the line as written, or says nothing rather than a wrong one
const writtenAt = async (at) => { if (!at) return null; try { const to = await mapFrame(at.url, at.line, at.column); return to?.line ? `${at.file}:${to.line}` : null; } catch { return null; } };
function onCrash(e) { const err = e.error ?? e.reason; crash ??= { message: String(err?.message ?? e.message ?? 'an error').slice(0, 90), at: thrownAt(err) }; }
function listenCrash() {
  crash = null; doubled = false; addEventListener('error', onCrash); addEventListener('unhandledrejection', onCrash);
  console.error = function (...a) { if (/two children with the same key/.test(String(a[0]))) doubled = true; const m = /error occurred in the <(\w+)> component/.exec(String(a[0])); if (m) crash ??= { part: m[1], message: String(a[1]?.message ?? '').slice(0, 90), at: thrownAt(a[1]) }; return realError.apply(this, a); };
}
function unlistenCrash() { removeEventListener('error', onCrash); removeEventListener('unhandledrejection', onCrash); console.error = realError; }
const settle = async () => { await frames(2); await pause(120); };
// React draws new elements after each size: find the list's items and box again by the line that draws them
function refresh(list) {
  const items = [...document.querySelectorAll('[data-plumb-source]')].filter((e) => e.getAttribute('data-plumb-source').split('#')[0] === list.at && !e.closest(OURS) && e.checkVisibility?.());
  if (items.length) { list.items = items; list.box = items[0].parentElement; }
}

async function sizeAll() {
  const run = runs;
  listing = true; listed = 0; paint();
  if (!renderer()) { listing = false; sizedLists = []; notes = []; paint(); return; }
  await settle();   // a list the last run put back is drawn again first
  if (run !== runs) return;
  sizedLists = findLists();
  const found = [];
  sendCrash('clear');
  for (const list of sizedLists) {
    if (toy !== 'lists' || isWrecked()) break;
    listed++; paint();
    const label = list.noun === 'items' ? `items in ${list.name}` : list.noun;
    for (const size of SIZES) {
      refresh(list);
      const base = measure(window, { all: true }), words = visibleWords(), wide = innerWidth, area = list.box.getBoundingClientRect();
      const one = list.items[0].getBoundingClientRect();
      const t0 = performance.now();
      listenCrash();
      feed(list, size.make(list.orig)); await frames(1);
      if (run !== runs) return;   // turned off: Lists put the list back as it left
      const took = performance.now() - t0;   // React draws before the next frame: how long the screen was frozen
      await settle();
      if (run !== runs) return;
      unlistenCrash();
      if (crash) {
        // the page threw: say so, and stop here. If React took the page down, turning the toy off reloads it
        found.push({ live: true, list, size, kind: 'crash', el: list.box, at: await writtenAt(crash.at), title: `${size.as} ${label}, the page crashes.`, why: `${crash.part ?? list.name} throws “${crash.message}”. Code that reads the ${list.noun} must expect ${size.id === 'none' ? 'none' : size.id === 'one' ? 'only one' : size.id === 'alike' ? 'two alike' : 'a hundred'}.` });
        if (!feed(list, list.orig) || !document.body.innerText.trim()) sendCrash('wreck');
        await settle();
        if (run !== runs) return;
        if (!list.box.isConnected && !document.querySelector(`[data-plumb-source^="${CSS.escape(list.at)}"]`)) sendCrash('wreck');
        break;
      }
      if (toy !== 'lists') break;
      if (innerWidth === wide) {
        const add = (n) => found.push({ live: true, list, size, ...n, title: `${size.as} ${label}, ${n.title}` });
        for (const b of measure(window, { all: true }).values()) {
          if (base.get(b.el)?.kind === b.kind || old(b, base)) continue;
          const said = say(b); add({ ...b, ...said, title: said.title.replace(/^[A-Z]/, (c) => c.toLowerCase()) });
        }
        const fresh = [...visibleWords()].filter((x) => !words.has(x));
        // passed in: the part decides what an empty list looks like. Its own state: the page owes the person a word
        if (size.id === 'none' && !fresh.length) add({ kind: 'blank', el: list.box, ...(list.how === 'prop'
          ? { title: `${list.noun === 'items' ? 'it' : list.name} leaves an empty space.`, why: `It can be handed an empty list, and then draws its frame with nothing in it. Leave the part out when there are no ${list.noun}, or have it say so.` }
          : { title: 'the space goes blank and nothing says why.', why: `With nothing to show, the page should say there are no ${list.noun} yet, and how to add one. Today they just vanish.` }) });
        if (size.id === 'alike' && doubled) found.push({ live: true, list, size, kind: 'alike', el: list.box, title: `Two ${list.noun} with the same words, and React can’t tell them apart.`, why: 'Their key is made from words that two of them can share. Rows can double or vanish when the list changes. Use the record’s own id as the key.' });
        if (size.id === 'one') {
          refresh(list);
          const solo = list.items.length === 1 ? list.items[0] : null, r = solo?.getBoundingClientRect();
          if (r && r.width > one.width * 1.8 && r.width - one.width > 160) add({ kind: 'stretch', el: solo, keep: Math.round(one.width), title: `the one left stretches to ${Math.round(r.width)}px wide.`, why: norm(solo.innerText ?? '')
            ? `Each one was ${Math.round(one.width)}px; alone it fills the row and reads as a different thing. Keep its width when it is on its own.`
            : `These are markers with no words, there to step through. With one there is nothing to step through: leave the part out when there is only one.` });
          const plural = fresh.find((x) => /(^|\s)1\s+\p{L}+s\b/u.test(x));
          if (plural) add({ kind: 'plural', el: list.box, title: `the page says “${plural.slice(0, 30)}”.`, why: 'One of something is singular. Pick the word by the count.' });
        }
        if (size.id === 'many') {
          refresh(list);
          const now = list.box.isConnected ? list.box.getBoundingClientRect() : area;
          if (took > 200) add({ kind: 'slow', el: list.box, title: `the page takes ${Math.round(took)}ms to draw them.`, why: 'The screen freezes while a hundred are drawn. Draw only what is on screen (a virtual list), or draw them a page at a time.' });
          // a hundred items and no way to reach most of them: a box that clips its list and cannot scroll
          for (let a = list.box; a && a !== document.body; a = a.parentElement) {
            const cs = cssOf(a);
            if (/hidden|clip/.test(cs.overflowY) && a.scrollHeight > a.clientHeight + 40 || /hidden|clip/.test(cs.overflowX) && a.scrollWidth > a.clientWidth + 40) {
              add({ kind: 'hidden', el: a, title: `most of them are hidden, with no way to scroll to them.`, why: `The box is ${Math.round(a.clientWidth)}×${Math.round(a.clientHeight)}px and hides the rest. Let it scroll, or show how many more there are.` });
              break;
            }
          }
          void now;
        }
      }
      feed(list, list.orig); await settle();
      if (run !== runs) return;
    }
  }
  if (run !== runs) return;
  listing = false;
  // one note per break and list and size: the same break said once
  const keyed = new Map();
  for (const n of found) { const k = `${n.kind}|${n.list.source}|${n.size.id}|${n.kind === 'sideways' ? '' : sourceOf(n.el) ?? ''}`; if (!keyed.has(k)) keyed.set(k, n); }
  notes = [...keyed.values()].map((n) => ({ ...n, title: cap(n.title), source: n.at ?? n.list.source })); index = 0;
  if (notes.length) showSized(0); else paint();
}
// put the note's size back on its list, so the break is on screen; the list's own items come back after
async function showSized(i) {
  const run = runs;
  unsize(); index = i; const n = notes[i];
  if (n && (n.kind === 'crash' || isWrecked())) { paint(); return; }   // never crash the page again to show it
  if (n) {
    sized = n.list; feed(n.list, n.size.make(n.list.orig)); await settle();
    if (run !== runs) return;
    refresh(n.list);
    // React drew new elements for this size: point the note at the ones now on screen
    if (!n.el?.isConnected) {
      if (n.kind === 'stretch') n.el = n.list.items[0];
      else if (['blank', 'plural', 'slow', 'hidden', 'alike'].includes(n.kind)) n.el = n.list.box;
      else { const again = [...measure(window, { all: true }).values()].find((b) => b.kind === n.kind && (n.kind === 'sideways' || sourceOf(b.el) === sourceOf(n.el))); if (again) Object.assign(n, { el: again.el, other: again.other, box: again.box, cause: again.cause }); }
    }
    if (n.el?.isConnected) scrollToNote(n.el);
  }
  if (run !== runs) return;
  paint();
}
function unsize() { if (sized) { feed(sized, sized.orig); sized = null; } }

// ── missing values: no number, no date, a field left out ─────

// Longer words and Extreme change the words already drawn, so the code that made them never runs. Here a part is handed
// the value a real record can lack, through the same React override Lists uses, and the page draws what its code makes
// of it: a crash, "NaN", "Invalid Date", 1 January 1970, or a drawing with no size.
// Only values a person sees are tried: a record's fields (from the part's own state, or passed in) and a part's own
// props, when what they hold is on the page inside that part. A size or a delay is the author's setting, not data.
// A crash takes the app down, so all of it is tried in a hidden copy of the page, reloaded after each crash. The live
// page is handed a value only to show a break that is not a crash.
const GAPS = {
  number: [['missing', () => null], ['nan', () => NaN]],
  date: [['missing', () => null], ['bad', (v) => (v instanceof Date ? new Date(NaN) : '')]],
  text: [['missing', () => null], ['emoji', (v) => `👩‍💻 ${v}`]],
};
const SETTING = /^(?:id|key|_id|uuid|slug|size|width|height|w|h|x|y|r|cols?|columns|rows|index|level|depth|tabIndex|delay|duration|min|max|step|gap|padding|radius|strokeWidth|className|href|src|to|url|type|kind|variant|role|locale|color|colour|icon)$|(?:Id|Url|Key|Class|ClassName)$/;
const ISO = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}|$)/;
const digitsOf = (v) => String(Math.abs(v)).replace(/\D/g, '').replace(/^0+/, '').slice(0, 2);
const plain = (v) => !!v && typeof v === 'object' && !v.$$typeof && Object.getPrototypeOf(v) === Object.prototype;
/** What sort of value it is when a person can see it among these words, or null. */
function sortOf(name, v, words, digits) {
  if (SETTING.test(name)) return null;
  if (v instanceof Date) return Number.isNaN(+v) ? null : 'date';
  if (typeof v === 'number') return Number.isFinite(v) && v && digits.includes(digitsOf(v)) ? 'number' : null;
  if (typeof v !== 'string') return null;
  if (ISO.test(v)) return 'date';
  return v.trim().length > 1 && words.toLowerCase().includes(norm(v).toLowerCase()) ? 'text' : null;
}
/** The elements a part draws first: one, or a fragment's. */
function hostsOf(fiber) {
  const out = [], stack = [fiber.child];
  while (stack.length && out.length < 8) { const f = stack.pop(); if (!f) continue; if (typeof f.type === 'string' && f.stateNode instanceof Element) out.push(f.stateNode); else stack.push(f.child); stack.push(f.sibling); }
  return out;
}
/** The smallest thing in the part that shows the value, or the part's first element. */
function showing(hosts, v, sort) {
  const has = (e) => { const t = norm(e.textContent ?? ''); return sort === 'number' ? t.replace(/(\d)[,. ](?=\d)/g, '$1').includes(digitsOf(v)) : sort === 'text' && t.toLowerCase().includes(norm(v).toLowerCase()); };
  let el = hosts.find(has); if (!el) return hosts[0];
  for (let next = el; next; next = [...el.children].find((c) => c instanceof HTMLElement && !c.closest(OURS) && has(c))) el = next;
  return el;
}
/** Every value plumber can take away: [{ key, fiber, how: 'prop' | 'state', hook, path, orig, sort, name, part, record, source }]. */
function findValues() {
  const app = [...document.querySelectorAll('[data-plumb-source]')].find((e) => !e.closest(OURS) && fiberOf(e));
  if (!app) return [];
  let top = fiberOf(app); while (top.return) top = top.return;
  const out = [], seen = new Set(), keys = new Set(), stack = [top.child];
  for (let n = 0; stack.length && n < 20000 && out.length < 60; n++) {
    const f = stack.pop(); if (!f) continue;
    stack.push(f.sibling, f.child);
    const fn = typeof f.type === 'function' ? f.type : f.type?.render ?? (typeof f.type?.type === 'function' ? f.type.type : null);
    if (typeof fn !== 'function') continue;
    const hosts = hostsOf(f).filter((e) => !e.closest(OURS) && e.hasAttribute('data-plumb-source') && e.checkVisibility?.());
    if (!hosts.length) continue;
    const words = norm(hosts.map((e) => `${e.innerText ?? e.textContent ?? ''} ${e.getAttribute('aria-valuenow') ?? ''} ${[...e.querySelectorAll('[aria-valuenow]')].map((x) => x.getAttribute('aria-valuenow')).join(' ')}`).join(' ')), digits = words.replace(/(\d)[,. ](?=\d)/g, '$1');
    const part = partName(f), source = sourceOf(hosts[0]);
    const add = (at, path, name, v, record) => {
      const sort = sortOf(name, v, words, digits); if (!sort) return;
      const key = `${part}|${at.how}|${at.how === 'state' ? at.hook : ''}|${path.join('.')}`; if (keys.has(key)) return;   // forty rows of one part: tried once
      keys.add(key); const el = showing(hosts, v, sort); out.push({ key, fiber: f, ...at, path, orig: v, sort, name, part, record, el, source: sourceOf(el) ?? source });
    };
    const read = (at, path, name, v) => {
      if (Array.isArray(v)) { const one = v[0]; if (plain(one) && !seen.has(one)) { seen.add(one); for (const [k, x] of Object.entries(one)) add(at, [...path, 0, k], k, x, name); } for (const x of v.slice(1, 200)) if (plain(x)) seen.add(x); }
      else if (plain(v)) { if (seen.has(v)) return; seen.add(v); for (const [k, x] of Object.entries(v)) add(at, [...path, k], k, x, name); }
      else if (path.length) add(at, path, name, v, null);
    };
    let s = f.memoizedState;
    for (let j = 0; s && typeof s === 'object' && 'next' in s && j < 60; s = s.next, j++) if (s.queue && typeof s.memoizedState === 'object') read({ how: 'state', hook: j }, [], 'state', s.memoizedState);
    // a prop typed at its use site is still a value the part must survive when it is a number or a date; words are copy
    for (const [k, v] of Object.entries(f.memoizedProps ?? {})) if (k !== 'children' && (typeof v !== 'string' || ISO.test(v))) read({ how: 'prop' }, [k], k, v);
  }
  return out;
}
function handOver(p, v) {
  const r = renderer(); if (!r) return false;
  try { if (p.how === 'prop') r.overrideProps(inUse(p.fiber), p.path, v); else r.overrideHookState(inUse(p.fiber), p.hook, p.path, v); return true; } catch { return false; }
}
// what a person reads, hears or sees go wrong. "Invalid Date" is JavaScript's own word; Luxon says "Invalid DateTime"
const NO_VALUE = /(?:^|[^\p{L}\p{N}_])(NaN|\[object Object\]|Invalid Date(?:Time)?|undefined|null|-?Infinity)(?![\p{L}\p{N}_])/u;
// half of a character: one side of a pair with no other, or the mark a browser draws for it
const HALF = /\p{Cs}|\uFFFD/u;
function readBad() {
  const out = new Map(), put = (kind, el, said) => { const k = `${kind}|${sourceOf(el) ?? ''}|${said}`; if (!out.has(k)) out.set(k, { kind, el, said }); };
  for (const n of walkText(document.body)) {
    const el = n.parentElement; if (!el || el.closest(`${OURS}, ${SKIP}`) || !el.checkVisibility?.()) continue;
    // React writes "$" and "NaN" as two runs of text side by side: read them as the person does
    const t = norm([...el.childNodes].map((c) => (c.nodeType === 3 ? c.data : ' ')).join('')), m = NO_VALUE.exec(t);
    if (HALF.test(t)) put('half', el, '�');
    if (m) put('value', el, `${t.slice(0, m.index).split(' ').slice(-2).join(' ')}${m[0]}${t.slice(m.index + m[0].length).split(' ').slice(0, 2).join(' ')}`.trim().slice(0, 44));
    else if (/\b(?:1970|Dec(?:ember)? 31,? 1969|31 Dec(?:ember)? 1969)\b/.test(t)) put('epoch', el, t.slice(0, 30));
  }
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest(OURS)) continue;
    for (const a of el.attributes) {
      if (/^(?:aria-(?:label|valuenow|valuetext|description)|title|alt)$/.test(a.name)) { if (NO_VALUE.test(a.value)) put('spoken', el, a.value.slice(0, 30)); }
      else if (/^(?:d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|transform|stroke-dashoffset|stroke-dasharray)$/.test(a.name) && /NaN/.test(a.value)) put('drawing', el, a.name);
    }
  }
  return out;
}
/** Run inside the hidden copy: take each value away in turn, from `from` on. Stops at a crash and says where it was. */
export async function tryValues(from, progress) {
  const all = findValues(), found = [];
  for (let i = from; i < all.length; i++) {
    const p = all[i]; progress(i, all.length);
    for (const [gap, make] of GAPS[p.sort]) {
      const base = readBad();
      listenCrash(); const took = handOver(p, make(p.orig)); await settle(); unlistenCrash();
      if (!took) break;
      const about = { key: p.key, gap, sort: p.sort, name: p.name, part: p.part, record: p.record, source: p.source };
      if (crash) { const { part, message, at } = crash; found.push({ ...about, kind: 'crash', at: await writtenAt(at), thrower: part ?? null, message }); return { found, next: i + 1, total: all.length, wrecked: true }; }
      for (const [k, b] of readBad()) if (!base.has(k)) found.push({ ...about, kind: b.kind, said: b.said, where: sourceOf(b.el) });
      handOver(p, p.orig); await settle();
    }
  }
  return { found, next: all.length, total: all.length, wrecked: false };
}
const spaced = (s) => s.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
function sayValue(n) {
  // a record's field is said as a person would; a part's own prop is quoted as it is written, since only code knows it
  const of = n.record && n.record !== 'state' && n.record.length > 2 ? `${spaced(n.record)}’s ` : '';
  const what = n.record ? `${of}${spaced(n.name)}` : `${n.part}’s “${n.name}”`;
  const lead = `When ${what} ${{ missing: 'is missing', nan: 'isn’t a number', bad: 'isn’t a date', emoji: 'starts with an emoji' }[n.gap]}`;
  const how = n.sort === 'text' ? 'leave the line out, or say it is missing' : 'show a dash, or leave the line out';
  if (n.kind === 'crash') return { title: `${lead}, the page goes blank.`, why: `${n.thrower ?? n.part} throws “${n.message}”, and React takes the page down with it. One record without it is enough. Check for it first, then ${how}.` };
  if (n.kind === 'value') return { title: `${lead}, the page says “${n.said}”.`, why: `The code’s own word for “no value” reached the screen. Check for it first, then ${how}.` };
  if (n.kind === 'half') return { title: `${lead}, half a character shows.`, why: 'Initials were cut from the middle of it. Take whole characters: Intl.Segmenter, or [...name][0] at the least.' };
  if (n.kind === 'spoken') return { title: `${lead}, a screen reader says “${n.said}”.`, why: 'It looks fine and is read out wrong. Leave the attribute off when there is no value, or say so in words.' };
  if (n.kind === 'epoch') return { title: `${lead}, the page says “${n.said}”.`, why: 'A date made from nothing is the first day of 1970. It looks real, so nobody questions it. Check for it first, then show a dash.' };
  return { title: `${lead}, part of a drawing disappears.`, why: `Its ${n.said} comes out as NaN, which the browser can’t draw. Draw nothing on purpose, or draw it empty.` };
}
let copy = null, valued = 0, values = 0, handed = null, copyFailed = false;   // the hidden copy; how far along; the live value on show
async function openCopy(mine) {
  const f = document.createElement('iframe');
  f.name = COPY; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
  f.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;visibility:hidden;pointer-events:none`;
  const loaded = new Promise((r) => f.addEventListener('load', r, { once: true }));
  f.src = location.href; mine.frame?.remove(); mine.frame = f; host.shadowRoot.append(f);
  await loaded; await pause(900);   // the app's first render, its fonts
  return new f.contentWindow.Function('u', 'return import(u)')(import.meta.url);
}
async function valueAll() {
  const run = runs, mine = copy = { frame: null }, found = [];
  valued = values = 0; copyFailed = false; sendWork('value'); paint();
  try {
    if (renderer()) for (let from = 0, tries = 0; tries < 30; tries++) {
      const there = await openCopy(mine); if (run !== runs) return;
      const r = await there.tryValues(from, (i, total) => { if (run === runs) { valued = i + 1; values = total; later(); } });
      if (run !== runs) return;
      found.push(...r.found); values = r.total; from = r.next;
      if (!r.wrecked || from >= r.total) break;
    }
  } catch (error) { if (run === runs) { copyFailed = true; console.debug('[plumb] Break it could not open a copy of this page to try missing values on.', error); } }
  finally { mine.frame?.remove(); if (copy === mine) copy = null; }
  if (run !== runs) return;
  // one note per place: a crash first, then what is read; the same words from the same line said once
  const order = { crash: 0, value: 1, half: 2, epoch: 3, spoken: 4, drawing: 5 }, keyed = new Map();
  for (const n of found.sort((a, b) => order[a.kind] - order[b.kind])) { const k = n.kind === 'crash' ? `crash|${n.at ?? n.key}|${n.message}` : `${n.kind}|${n.where}|${n.said}`; if (!keyed.has(k)) keyed.set(k, n); }
  const here = new Map(findValues().map((p) => [p.key, p]));
  notes = [...keyed.values()].map((n) => { const p = here.get(n.key); return { live: true, ...n, place: p, el: p?.el ?? document.body, ...sayValue(n), source: n.at ?? n.where ?? n.source }; }); index = 0;
  sendWork('valued');
  if (notes.length) showValue(0); else paint();
}
// the break put on the live page; a crash is only told, never shown
async function showValue(i) {
  const run = runs;
  index = i; const n = notes[i];
  // put back, and drawn, before the next is taken: React builds each change on what it last drew
  if (handed) { takeBack(); await settle(); if (run !== runs) return; }
  if (n?.place && n.kind !== 'crash') {
    handed = n.place; handOver(n.place, GAPS[n.sort].find(([id]) => id === n.gap)[1](n.place.orig)); await settle();
    if (run !== runs) return;
    const now = [...readBad().values()].find((b) => b.kind === n.kind && b.said === n.said); if (now) n.el = now.el;
  }
  if (n?.el?.isConnected) scrollToNote(n.el);
  paint();
}
function takeBack() { if (handed) { handOver(handed, handed.orig); handed = null; } }

// ── pictures fail ───────────────────────────────────────────

// A picture can be deleted, blocked or slow. In a copy of the page (an app that answers a failed picture changes its own
// state, which could not be put back on yours) every picture's address is made to fail, and plumber looks at what is
// left: a control that was only a picture, a page that closes up, a picture with something to say that now shows the
// browser's broken mark.
async function picturesFail() {
  const run = runs, root = host.shadowRoot, box = root.querySelector('.stage');
  box.innerHTML = '<span class="wpx">Pictures fail</span><iframe name="plumb-stage" title="This page, with its pictures failing"></iframe>';
  const mine = stage = { frame: box.querySelector('iframe'), from: innerWidth - 32, width: innerWidth - 32, sweeping: true };
  box.classList.add('on'); mine.frame.style.width = `${mine.width}px`; paint();
  mine.frame.style.background = ground;
  const loaded = new Promise((r) => mine.frame.addEventListener('load', r, { once: true }));
  mine.frame.src = location.href;
  await loaded; await pause(1200);
  if (run !== runs || stage !== mine) return;
  const doc = mine.frame.contentDocument;
  const pics = [...doc.images].filter((i) => !i.closest(OURS) && i.checkVisibility?.() && i.naturalWidth > 1 && i.getBoundingClientRect().width >= 12);
  pictures = pics.length;
  const was = pics.map((i) => { const r = i.getBoundingClientRect(), control = i.closest('a, button, [role="button"]'); return { img: i, h: r.height, w: r.width, alt: norm(i.alt), source: sourceOf(i), parent: i.parentElement, control: control && !norm(control.innerText ?? '') ? control : null }; });
  for (const { img } of was) { img.closest('picture')?.querySelectorAll('source').forEach((s) => s.remove()); img.removeAttribute('srcset'); img.src = 'data:image/png,'; }
  await pause(500);
  if (run !== runs || stage !== mine) return;
  const keyed = new Map();
  const add = (p, kind, el, title, why) => { const k = `${kind}|${p.source ?? title}`, had = keyed.get(k); if (had) had.more++; else keyed.set(k, { live: true, kind, el, title, why, source: p.source, more: 0 }); };
  for (const p of was) {
    const stays = p.img.isConnected && p.img.checkVisibility?.(), r = stays ? p.img.getBoundingClientRect() : null, name = p.alt ? `“${p.alt.slice(0, 25)}”` : 'a picture';
    if (p.control?.isConnected && !p.alt && !norm(p.control.innerText ?? '') && !p.control.getAttribute('aria-label')) { add(p, 'mute', p.control, 'A button that was only a picture has nothing left on it.', 'The picture carried all of its meaning. Give the picture an alt that says what the button does, or a label beside it.'); continue; }
    if (stays && p.h - r.height > 24) { add(p, 'shut', p.img, `The space for ${name} closes up by ${Math.round(p.h - r.height)}px.`, 'Everything below it jumps. Give the picture a width and height, or an aspect ratio, and its room is held whether it arrives or not.'); continue; }
    if (stays && p.alt && p.img.naturalWidth === 0) add(p, 'gone', p.img, `${cap(name)} shows the browser’s broken-picture mark.`, 'Swap in something of your own when it fails: initials, an icon, or a plain ground with the name on it.');
  }
  mine.sweeping = false;
  notes = [...keyed.values()].map((n) => ({ ...n, title: n.more ? n.title.replace(/\.$/, `, and ${n.more} more from the same line.`) : n.title })); index = 0;
  if (notes.length) showPicture(0); else paint();
}
let pictures = 0;
async function showPicture(i) {
  const run = runs;
  index = i; notes[i].el.scrollIntoView({ block: 'center' });
  await frames(2); if (run === runs) paint();   // the copy has scrolled: the ring lands where the thing now is
}

// ── the fix, shown: the note's advice applied on the page, under the same stress ─────

let fixed = null;   // { n, undo } while the note in hand shows its fix
const restyle = (el, css) => { const was = el.getAttribute('style'); Object.assign(el.style, css); return () => (was == null ? el.removeAttribute('style') : el.setAttribute('style', was)); };
/** What "leave the part out" leaves out: the list and the controls that only serve it (a Pause beside a step rail),
 *  stopping before anything that carries words of its own (the step's title and text). */
function partRoot(list) {
  let top = null;
  for (let f = list.fiber.child; f; f = f.child) if (f.stateNode instanceof Element) { top = f.stateNode; break; }
  const bare = (el) => !norm([...el.querySelectorAll('*')].reduce((t, c) => (c.closest('button, [role=button]') ? t : t + [...c.childNodes].filter((x) => x.nodeType === 3).map((x) => x.data).join(' ')), ''));
  let el = list.box;
  while (el.parentElement && el !== top && bare(el.parentElement)) el = el.parentElement;
  return el;
}
/** How to show a note's advice on the page, or null when plumber has no fix to show for it. Returns undo. */
function fixFor(n) {
  // other data: the same edits the page check writes (table-fixed; flex flex-col with the last part at the bottom; shrink-0)
  // columns that hold their width need words that can wrap, or a longer name runs into the next column
  if (n?.kind === 'moved') return () => {
    const undos = [restyle(n.box, { tableLayout: 'fixed', whiteSpace: 'normal', ...(n.box.getBoundingClientRect().width >= (n.box.parentElement?.clientWidth ?? 0) - 2 ? {} : { width: '100%' }) })];
    for (const c of n.box.querySelectorAll('td, th')) if (/nowrap/.test(cssOf(c).whiteSpace)) undos.push(restyle(c, { whiteSpace: 'normal' }));
    return () => undos.reverse().forEach((u) => u());
  };
  if (n?.kind === 'squeezed') return () => restyle(n.el, { flexShrink: '0' });
  if (n?.kind === 'uneven') return () => {
    const undos = n.cards.flatMap((card) => { const last = card.lastElementChild, own = /^inline/.test(cssOf(last).display); return [restyle(card, { display: 'flex', flexDirection: 'column' }), restyle(last, { marginTop: 'auto', ...(own ? { alignSelf: 'flex-start' } : {}) })]; });
    return () => undos.reverse().forEach((u) => u());
  };
  if (!n?.live && n?.kind !== 'locked') return null;
  if (n.kind === 'locked') return () => {
    const rem = `${+(n.px / 16).toFixed(4)}rem`;
    if (n.cls) { const st = document.createElement('style'); st.textContent = `.${CSS.escape(n.cls)} { font-size: ${rem} !important; }`; document.head.append(st); return () => st.remove(); }
    const undos = (n.els ?? [n.el]).map((el) => restyle(el, { fontSize: rem })); return () => undos.forEach((u) => u());
  };
  if (n.kind === 'grows' && n.field) return () => {
    const f = n.field;
    n.sentence ??= inSentence(f);   // asked before the fix changes the page
    if (n.sentence) {
      // a box that grows down, not across: the words wrap inside the sentence and can all be read back
      const at = /^inline/.test(cssOf(f.parentElement).display) ? f.parentElement : null;
      const ta = document.createElement('textarea');
      ta.className = f.className; ta.setAttribute('style', f.getAttribute('style') ?? ''); ta.value = f.value; ta.rows = 1; ta.setAttribute('data-plumb-fix', '');
      Object.assign(ta.style, { fieldSizing: 'content', resize: 'none', overflowWrap: 'anywhere', display: 'block', width: '100%', maxWidth: '100%', minWidth: '0', boxSizing: 'border-box' });
      const undos = at ? [restyle(at, { display: 'block', maxWidth: '100%' }), ...[...at.children].map((c) => restyle(c, { display: 'none' }))] : [restyle(f, { display: 'none' })];
      (at ?? f.parentElement).insertBefore(ta, at ? null : f.nextSibling);
      return () => { ta.remove(); undos.reverse().forEach((u) => u()); };
    }
    // a form field: it keeps the width it has and the text scrolls inside it
    const undos = [restyle(f, { maxWidth: '100%', minWidth: '0' })];
    for (let a = f.parentElement, i = 0; a && i < 3; a = a.parentElement, i++) undos.push(restyle(a, /grid/.test(cssOf(a).display) ? { minWidth: '0', maxWidth: '100%', gridTemplateColumns: 'minmax(0, auto)' } : { minWidth: '0', maxWidth: '100%' }));
    return () => undos.reverse().forEach((u) => u());
  };
  if ((n.kind === 'blank' && n.list?.how === 'prop') || (n.kind === 'stretch' && !norm(n.el?.innerText ?? ''))) return () => restyle(partRoot(n.list), { display: 'none' });
  if (n.kind === 'stretch' && n.keep) return () => {
    refresh(n.list); const st = document.createElement('style'); const at = n.list.items[0]; at.setAttribute('data-plumb-keep', '');
    st.textContent = `[data-plumb-keep] { max-width: ${n.keep}px !important; }`; document.head.append(st);
    return () => { st.remove(); at.removeAttribute('data-plumb-keep'); };
  };
  return null;
}
function unfix() { if (fixed) { fixed.undo(); fixed = null; } }
async function toggleFix() {
  const n = notes[index], make = fixFor(n);
  if (!make) return;
  if (fixed) { unfix(); paint(); return; }
  // the fix is judged like the stress was: what it breaks that was not broken a moment ago is said, not hidden
  const was = measure(window, { all: true });
  fixed = { n, undo: make(), after: null };
  const run = runs;
  paint(); await frames(2); await pause(400);   // let transitions the fix set off finish before judging it
  if (run !== runs || !fixed || fixed.n !== n) return;
  const now = [...measure(window, { all: true }).values()].filter((b) => (!was.has(b.el) || was.get(b.el).kind !== b.kind) && b.kind !== 'sideways' ? true : b.kind === 'sideways' && ![...was.values()].some((w) => w.kind === 'sideways'));
  const rank = { sideways: 0, cut: 1, overlap: 2, spill: 3 }; now.sort((x, y) => (rank[x.kind] ?? 9) - (rank[y.kind] ?? 9));
  fixed.moved = now.map((b) => `${b.kind}: ${nameOf(b.el)}${b.other ? ' / ' + nameOf(b.other) : ''}`);
  if (now.length) fixed.after = { ...now[0], ...say(now[0]), live: false, rect: rectOf({ ...now[0], live: false, rect: now[0].rect }) };
  paint();
}

// ── the toys ────────────────────────────────────────────────

let toy = null;
export function setToy(next) {
  unfix();
  if (next === toy) next = null;
  if (!waiting) {   // a toy still waiting for a still page never started: there is nothing of its to put back
    if (toy === 'longer') { sendWork('stop'); shrink(); }
    if (toy === 'narrower' || toy === 'pictures') unstage();
    if (toy === 'values') { takeBack(); copy = null; sendWork('stop'); }
    if (toy === 'bigger') unbig();
    if (toy === 'extreme') { unswap(); sendWork('stop'); }
    if (toy === 'action') disarm();
    if (toy === 'typing') { unshow(); sendWork('stop'); }
    if (toy === 'lists') { unsize(); listing = false; unlistenCrash(); if (isWrecked()) { sendCrash('clear'); location.reload(); } }
  }
  toy = next; notes = []; index = 0;
  const run = ++runs;
  waiting = !!toy;
  paint();
  if (!toy) return;
  // every toy measures the page first and blames itself for what is new after. A page still playing its opening, or
  // still putting back the last toy, would have its own movement counted as breaks: so the page is still first
  still().then(() => {
    if (run !== runs || !host) return;
    waiting = false;
    if (toy === 'longer') { sendWork('grow'); grow(); }
    if (toy === 'narrower') narrower();
    if (toy === 'bigger') bigger();
    if (toy === 'extreme') extreme();
    if (toy === 'action') arm();
    if (toy === 'typing') typeAll();
    if (toy === 'lists') sizeAll();
    if (toy === 'values') valueAll();
    if (toy === 'pictures') picturesFail();
    paint();
  });
}
let runs = 0, waiting = false;
const STILL_MS = 3000;   // a page that never stops moving (a ticker) is not waited for longer than this
/** Resolves when the page has stopped changing: the same words, boxes and height twice running, 120ms apart. */
async function still() {
  const sig = () => `${document.body.innerText.length}|${document.documentElement.scrollHeight}|${document.body.getElementsByTagName('*').length}`;
  let last = sig();
  for (const until = performance.now() + STILL_MS; performance.now() < until;) {
    await new Promise((r) => setTimeout(r, 120));
    const now = sig();
    if (now === last) return;
    last = now;
  }
}
export const setLonger = (yes) => setToy(yes ? 'longer' : null);

// ── drawing ─────────────────────────────────────────────────

function rectOf(n) {
  if (!n.live) return n.rect;
  if (n.kind === 'sideways') { if (!n.cause) return null; const r = n.cause.getBoundingClientRect(); const off = stage ? stage.frame.getBoundingClientRect() : { left: 0, top: 0 }; return { left: r.left + off.left, top: r.top + off.top, width: r.width, height: r.height }; }
  const r = ['nothing', 'silent', 'stuck', 'still', 'twice', 'spinning', 'grows', 'clipped', 'under', 'emptied', 'blank', 'stretch', 'plural', 'slow', 'hidden', 'crash', 'alike', 'value', 'half', 'spoken', 'drawing', 'epoch', 'gone', 'shut', 'mute'].includes(n.kind) ? n.el.getBoundingClientRect() : n.kind === 'cut' || n.kind === 'collapse' ? n.box.getBoundingClientRect() : n.kind === 'overlap' ? (() => { const a = wordsRect(n.el), b = wordsRect(n.other); return a && b ? union(a, b) : a ?? b; })() : wordsRect(n.el);
  if (!r) return null;
  const off = stage ? stage.frame.getBoundingClientRect() : { left: 0, top: 0 };
  return { left: r.left + off.left, top: r.top + off.top, width: r.width, height: r.height };
}

function marks() {
  // narrower: only the break in hand, at its own width; the others are not broken at this width yet
  const moved = fixed?.after ? (() => { const r = fixed.after.kind === 'overlap' ? (() => { const a = wordsRect(fixed.after.el), b = wordsRect(fixed.after.other); return a && b ? union(a, b) : a ?? b; })() : wordsRect(fixed.after.el) ?? fixed.after.el.getBoundingClientRect(); return ring(r, true); })() : '';
  return moved + notes.map((n, i) => {
    if ((toy === 'narrower' || toy === 'lists' || toy === 'values' || toy === 'pictures') && i !== index) return '';   // lists: the other notes are other sizes, not on screen
    // one cause in many places: the one in hand rings every place, the others are not drawn
    if (n.els) return i !== index ? '' : n.els.map((el) => ring(wordsRect(el), false, !!fixed)).join('');
    const r = rectOf(n);
    if (!r || r.width <= 0) return '';
    const x = r.left - 3, y = r.top - 3, w = r.width + 6, h = r.height + 6;
    // the one in hand: a hatched band round the box, never over the words in it
    const B = 6, band = `M${x - B} ${y - B}h${w + 2 * B}v${h + 2 * B}h${-(w + 2 * B)}z M${x} ${y}v${h}h${w}v${-h}z`;
    const ok = i === index && fixed;
    const fill = i === index && !ok ? `<path class="hand" fill-rule="evenodd" d="${band}"/>` : '';
    const hit = i !== index ? `<path class="hit" data-i="${i}" fill-rule="evenodd" d="${band}"/>` : '';
    return `<g class="mark">${fill}${hit}<rect class="halo" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/><rect class="ring${ok ? ' ok' : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"${i === index ? '' : ' opacity=".55"'}/></g>`;
  }).join('');
}

function ring(r, hand, ok = false) {
  if (!r || r.width <= 0 || r.bottom < 0 || r.top > innerHeight) return '';
  const x = r.left - 3, y = r.top - 3, w = r.width + 6, h = r.height + 6, B = 6;
  const band = `M${x - B} ${y - B}h${w + 2 * B}v${h + 2 * B}h${-(w + 2 * B)}z M${x} ${y}v${h}h${w}v${-h}z`;
  return `<g class="mark">${hand ? `<path class="hand" fill-rule="evenodd" d="${band}"/>` : ''}<rect class="halo" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/><rect class="ring${ok ? ' ok' : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/></g>`;
}
const listOf = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const count = (n, one, many) => (n === 1 ? `one ${one}` : `${n} ${many}`);
function verdict() {
  if (!toy) { const bad = STOPS.filter(([id]) => seen.get(id)); return bad.length ? `It gives way under ${listOf(bad.map(([id]) => UNDER[id]))}. Press one to see how.` : ahead.counting ? 'Trying it on a hidden copy of your page. What gives way shows up below.' : 'Pick a way to break it, or step with ← →. Your page stays usable.'; }
  if (waiting) return 'Waiting for your page to stop moving, so its own motion is not counted…';
  if (toy === 'narrower') {
    if (!stage || stage.sweeping) return `Squeezing a copy of this page from ${stage?.from ?? innerWidth}px down to ${NARROWEST}px…`;
    if (!notes.length) return `From ${stage.from}px down to ${NARROWEST}px, nothing breaks.`;
    return `From ${stage.from}px down to ${NARROWEST}px, ${count(notes.length, 'thing breaks', 'things break')}. The first at ${notes[0].width}px.`;
  }
  if (toy === 'typing') {
    if (work === 'typing') return `Typing a long line, a pasted link, pasted lines and nothing into each field… (field ${typedIn})`;
    if (!typedIn) return 'There is no field on this page to type into.';
    return `Typed four kinds of value into ${count(typedIn, 'field', 'fields')}: ${notes.length ? count(notes.length, 'thing breaks', 'things break') : 'nothing breaks'}. Each field is back as it was.`;
  }
  if (toy === 'lists') {
    const missed = unreached ? ` ${count(unreached, 'list is', 'lists are')} drawn from words written into the part itself, left alone.` : '';
    if (!renderer()) return 'This page’s React does not let plumber hand a list other items. It needs your dev server’s React plugin, or the React DevTools extension.';
    if (listing) return `Giving each list no items, one, two alike and a hundred… (list ${listed} of ${sizedLists.length})`;
    if (isWrecked()) return `The page crashed and React took it down, so plumber stopped there. Turning Lists off reloads the page.`;
    if (!sizedLists.length) return `No list on this page is fed from data or passed in.${missed}`;
    return `Gave ${count(sizedLists.length, 'list', 'lists')} no items, one, two alike and a hundred: ${notes.length ? count(notes.length, 'thing breaks', 'things break') : 'nothing breaks'}. Each is back as it was.${missed}`;
  }
  if (toy === 'values') {
    if (!renderer()) return 'This page’s React does not let plumber take a value away. It needs your dev server’s React plugin, or the React DevTools extension.';
    if (work === 'valuing') return values ? `Taking away each number, date and field a person sees, in a hidden copy of this page… (${valued} of ${values})` : 'Opening a hidden copy of this page to try it on…';
    if (copyFailed) return 'This page won’t open inside a copy of itself, so plumber could not try it safely.';
    if (!values) return 'No part of this page draws a number, a date or a record plumber can reach.';
    return `Took away ${count(values, 'value', 'values')}, one at a time: ${notes.length ? count(notes.length, 'thing breaks', 'things break') : 'nothing breaks'}.${notes[index]?.kind === 'crash' ? ' A crash is only told here, not shown.' : ''}`;
  }
  if (toy === 'pictures') {
    if (!stage || stage.sweeping) return 'Opening a copy of this page and making its pictures fail…';
    if (!pictures) return 'There is no picture on this page.';
    return `Made ${count(pictures, 'picture', 'pictures')} fail: ${notes.length ? count(notes.length, 'thing doesn’t', 'things don’t') + ' hold up' : 'the page still makes sense'}.`;
  }
  if (toy === 'action') {
    const what = mode === 'fail' ? 'its request will fail with a server error' : `its request will take ${SLOW_MS / 1000} seconds`;
    if (!act || act.phase === 'armed') return `Press the button you want to test: ${what}. Your page stays usable.`;
    if (act.phase === 'watching') return mode === 'fail' ? `“${act.label}” was pressed and its request failed. Watching what a person would see…` : `“${act.label}” was pressed; its request is held for ${SLOW_MS / 1000} seconds. Watching…`;
    const good = mode === 'fail'
      ? [act.said && `it said “${act.said.slice(0, 40)}”`, !notes.some((n) => n.kind === 'stuck') && act.sent.length && 'the button came back'].filter(Boolean)
      : act.sent.length ? [!notes.some((n) => n.kind === 'still') && 'it showed it was working', !notes.some((n) => n.kind === 'twice') && 'it could not be pressed twice'].filter(Boolean) : [];
    return notes.length ? `${count(notes.length, 'thing a person would trip on', 'things a person would trip on')}${good.length ? ` (${good.join(', and ')})` : ''}. Press it again to test once more.`
      : `It handled it${good.length ? `: ${good.join(', and ')}` : ''}. Press it again to test once more.`;
  }
  if (toy === 'extreme') {
    if (isSorting()) return 'Finding the words that can change: the ones passed into reusable parts, and the ones from data…';
    const where = tally ? `${tally.prop + tally.list + tally.data} places that can change` : 'the places that can change';
    if (work === 'probing') return `Trying no words, one letter, 60 letters, one unbroken word and a nine-digit number in ${where}… (${tried} of ${KINDS.length})`;
    return `Tried five kinds of content in ${where}: ${notes.length ? count(notes.length, 'thing breaks', 'things break') : 'nothing breaks'}.`;
  }
  if (toy === 'bigger') {
    const lay = notes.filter((n) => n.kind !== 'locked').length;
    const stuck = locked.reduce((t, g) => t + g.count, 0);
    return `Text at 200%: ${count(lay, 'thing breaks', 'things break')}, and ${count(stuck, 'run of words stays', 'runs of words stay')} the same size, from ${count(locked.length, 'cause', 'causes')}.`;
  }
  if (isSorting()) return 'Finding the words that can change: the ones passed into reusable parts, and the ones from data…';
  const of = tally ? `${tally.prop + tally.list + tally.data} runs of words can change (${tally.list} in repeated parts, ${tally.prop} passed into reusable parts, ${tally.data} from data); ${tally.fixed} are fixed copy, left alone. ` : '';
  if (growing) return of + 'Growing them to twice their length…';
  if (!notes.length) return of + 'At twice the length, nothing breaks.';
  return of + `At twice the length, ${count(notes.length, 'thing breaks', 'things break')}.`;
}

// the dial's stops: the page as it is, then each toy. [toy id, name, its toy, who meets this page]
const STOPS = [
  [null, 'As it is', 'card'],
  ['longer', 'Longer words', 'text'],
  ['narrower', 'Narrower', 'width'],
  ['extreme', 'Extreme content', 'badge'],
  ['typing', 'Typing', 'input'],
  ['lists', 'Lists', 'list'],
  ['values', 'Missing values', 'empty'],
  ['pictures', 'Pictures fail', 'image'],
  ['bigger', 'Larger text', 'type'],
  // a request that fails, is slow, or answers out of order is broken on the control that sends it (faults.js)
  ['request', 'A request fails', 'loading'],
];
const UNDER = { longer: 'longer words', narrower: 'a narrower window', extreme: 'extreme content', typing: 'typing', lists: 'other lists', values: 'missing values', pictures: 'missing pictures', bigger: 'larger text' };
const DOES = { '': 'puts the page back', longer: 'every label twice as long, as another language makes it', narrower: 'the window squeezed down to a phone', extreme: 'no words, one letter, sixty letters, one long word, a big number', typing: 'a long line, a link, several lines and nothing in every field', lists: 'no items, one, two alike and a hundred', values: 'each number, date and field left out in turn', pictures: 'every picture that never arrives', bigger: 'the reader’s text at twice the size', request: 'a request that fails, is slow, or answers out of order' };
function peekStop(b) {
  const root = host?.shadowRoot; if (!root) return;
  const head = root.querySelector('.head'), line = root.querySelector('.verdict');
  if (!b) { head.textContent = headline(isBusy()); line.textContent = verdict(); return; }
  const id = b.dataset.toy, k = seen.get(id || null) ?? seen.get(id);
  head.textContent = STOPS.find(([x]) => (x ?? '') === id)?.[1] ?? '';
  line.textContent = `${cap(DOES[id] ?? '')}.${id && k ? ` ${count(k, 'thing breaks', 'things break')}.` : id && k === 0 ? ' Everything holds up.' : ''}`;
}
const seen = new Map();   // toy id → how many things did not hold up there, once it has been tried
const turn = (dir) => { const i = STOPS.findIndex(([id]) => id === toy); pick(STOPS[(i + dir + STOPS.length) % STOPS.length][0]); };
// a stop picked: a failing request is broken by its own tool, on the control that sends it
const pick = (id) => { if (id === 'request') { if (!goTo.heard) { setToy(null); return; } goTo('request'); return; } setToy(id); };
const isBusy = () => !!(waiting || growing || isSorting() || stage?.sweeping || work === 'probing' || work === 'typing' || work === 'valuing' || listing || act?.phase === 'watching');
/** For the copy that counts ahead: how many things do not hold up at the stop it is on, or null while it is still trying. */
export const readAhead = () => { if (!toy || isBusy()) return null; paint(); return isBusy() ? null : untried() ? -1 : notes.length; };

// ── counting ahead: a hidden copy of the page, taken through the stops ──
const COPY = 'plumb-copy';
const AHEAD = 'plumb-ahead', AHEAD_ORDER = ['narrower', 'bigger', 'longer', 'extreme', 'typing', 'lists'];   // narrower first, on a copy nothing has touched (after Typing it counted breaks that were not there); lists last: it may have to reload its page
const LOOKS = new Set(['narrower', 'bigger', 'longer', 'extreme']);   // they draw the page another way, and hand the app nothing
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
// Its own process: it runs across the toys you turn on and off, so it has its own run (#mine), not the toys'.
class AheadCount {
  #mine = null;   // { frame } while a copy is counting; stop() lets it go
  stop() { this.#mine?.hold?.remove(); this.#mine = null; this.#all = false; }
  get counting() { return !!this.#mine; }
  // `all`: every stop, for when Break it is open. Without it only the ones that look: Typing and Lists put things into the
  // app, and an app that saves as you type would save them. Nobody asked for that by opening Fix
  start(all = false) {
    if (window.name === AHEAD || window.name === COPY) return null;   // a copy never makes a copy
    if (all) this.#all = true;
    if (this.#mine) return this.#mine.done;
    forget();
    if (!this.#next()) return null;
    const mine = this.#mine = { of: location.pathname };
    return (mine.done = this.#run(mine));
  }
  #all = false;
  #next(tried = new Set()) { return AHEAD_ORDER.find((id) => !seen.has(id) && !tried.has(id) && (this.#all || LOOKS.has(id))); }
  async #run(mine) {
    // the copy sits in a place of its own, not in the bar: the Fix tab counts too, with no bar of Break it's open
    const frame = document.createElement('iframe'), hold = mine.hold = document.createElement('div'), tried = new Set();
    const on = () => this.#mine === mine && location.pathname === mine.of;   // stopped, or gone to another page of the app: it ends
    hold.setAttribute('data-plumb-layer', 'ahead'); hold.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none';
    frame.name = AHEAD; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;visibility:hidden;pointer-events:none`;
    try {
      const loaded = new Promise((r) => frame.addEventListener('load', r, { once: true }));
      frame.src = location.href; hold.attachShadow({ mode: 'open' }).append(frame); document.documentElement.append(hold);
      await Promise.race([loaded, nap(20000)]); await nap(900);   // the app's first render, its fonts
      if (!on()) return;
      const copy = await new frame.contentWindow.Function('u', 'return import(u)')(import.meta.url);
      copy.showBreakIt();
      for (let id; (id = this.#next(tried));) {
        tried.add(id); copy.setToy(id); await nap(400);
        let n = null;
        for (const until = performance.now() + 25000; performance.now() < until && on(); await nap(150)) { n = copy.readAhead(); if (n != null) { await nap(150); n = copy.readAhead(); if (n != null) break; } }
        if (!on()) return;
        if (n != null && n >= 0 && !seen.has(id)) { seen.set(id, n); tell(); if (toy !== id) later(); }   // the bar shows the new count on its next frame
        copy.setToy(null); await nap(500);   // the copy back as it was, and settled, before the next stop is measured against it
      }
    } catch (error) { console.debug('[plumb] Break it could not count ahead on a copy of this page; each stop still counts when you visit it.', error); }
    finally { hold.remove(); if (this.#mine === mine) { this.#mine = null; later(); } }
  }
}
const ahead = new AheadCount();
/** How the page holds up, tried on a hidden copy with no bar open (ahead.js); ends when every stop has been. */
export const countBreaks = () => ahead.start();
export const stopCounting = () => ahead.stop();
// the counts are this address's: another page of the app starts without any
let seenAt = location.pathname, codeMoved = false;
function forget() { if (codeMoved || seenAt !== location.pathname) { codeMoved = false; seenAt = location.pathname; seen.clear(); } }
/** The code changed under the page: what was counted was the page before it. */
export function outdated() { codeMoved = true; if (host) return; ahead.stop(); forget(); tell(); }
// how many ways of breaking it found something. None is only said once every way has been tried: a tick is a promise
const tell = () => found('break', [...seen.values()].filter(Boolean).length || (STOPS.every(([id]) => !id || id === 'request' || seen.has(id)) ? 0 : null));

// a stop that needs React's development hook, on a page without it, or a copy that would not open: nothing was tried
const untried = () => (toy === 'lists' || toy === 'values') && !renderer() || toy === 'values' && copyFailed;
function headline(busy) {
  if (!toy) return 'What would break this page?';
  const name = STOPS.find(([id]) => id === toy)[1];
  if (busy || (toy === 'action' && act?.phase !== 'done' && !notes.length)) return name;
  if (untried()) return `${name}: can’t be tried here`;
  return notes.length ? `${name}: ${notes.length === 1 ? '1 thing doesn’t' : `${notes.length} things don’t`} hold up` : `${name}: everything holds up`;
}

/** The stops as markup, `now` the one that is on. */
export const stopsHtml = (now) => `<span class="stops" role="toolbar" aria-label="Ways to break this page">${STOPS.map(([id, name, face]) => { const k = seen.get(id); return `<button type="button" class="stop" data-toy="${id ?? ''}" aria-pressed="${now === id}" aria-label="${name}${k ? `, ${k} to look at` : k === 0 ? ', everything holds up' : ''}" title="${name}"><i>${toyOf(face)}</i><b${k === 0 ? ' class="ok"' : ''}>${k ? k : k === 0 ? '✓' : ''}</b></button>`;  }).join('')}</span>`;
/** What a stop is called and what it does, for pointing at it. */
export const stopSays = (id) => ({ name: STOPS.find(([x]) => (x ?? '') === id)?.[1] ?? '', does: `${cap(DOES[id] ?? '')}.` });

function skeleton() {
  host.shadowRoot.innerHTML = `<style>${tokensCss}${BUTTON_CSS}${CSS_TEXT}${TABS_CSS}</style>${TOY_DEFS}<div class="stage"></div>
    <svg class="page"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hatch" x1="0" y1="0" x2="0" y2="6"/></pattern></defs><g class="marks"></g></svg>
    <div class="bar" role="region" aria-label="Break it"></div><p class="heard" aria-live="polite"></p>`;
  host.shadowRoot.querySelector('.bar').addEventListener('click', (e) => {
    if (tabPress(e)) return;
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('pclose')) { hideBreakIt(); return; }
    if (b.dataset.fix) { if ((b.dataset.fix === 'fixed') !== !!fixed) toggleFix(); } else if (b.dataset.mode) setMode(b.dataset.mode); else if ('toy' in b.dataset) { if ((b.dataset.toy || null) !== toy) pick(b.dataset.toy || null); } else if (b.classList.contains('prev')) go(-1); else if (b.classList.contains('next')) go(1);
  });
  soften(host.shadowRoot.querySelector('.bar'));
  // a way to break it, pointed at, says what it does in the words above: the toys alone do not
  host.shadowRoot.querySelector('.bar').addEventListener('pointerover', (e) => peekStop(e.target.closest?.('.stop')));
  host.shadowRoot.querySelector('.bar').addEventListener('pointerout', (e) => { if (e.target.closest?.('.stop') && !e.relatedTarget?.closest?.('.stop')) peekStop(null); });
  host.shadowRoot.querySelector('.bar').addEventListener('focusin', (e) => peekStop(e.target.closest?.('.stop')));
  host.shadowRoot.querySelector('.bar').addEventListener('focusout', (e) => { if (e.target.closest?.('.stop') && !e.relatedTarget?.closest?.('.stop')) peekStop(null); });
  host.shadowRoot.querySelector('.marks').addEventListener('click', (e) => { const i = e.target.closest('.hit')?.dataset.i; if (i != null) go(Number(i) - index); });
}

function paint() {
  frame = 0;
  if (!host) return;
  if (!fixed && (toy === 'longer' && isOn() && !growing && !isSorting() && tally || toy === 'bigger')) {
    const keep = notes[index]?.el;
    notes = [...judge(), ...(toy === 'bigger' ? locked.map((n) => ({ ...n, ...say(n), source: sourceOf(n.el) })) : [])];
    const again = keep ? notes.findIndex((n) => n.el === keep) : -1;
    index = again >= 0 ? again : Math.min(index, Math.max(0, notes.length - 1));
  }
  const busy = isBusy();
  const n = toy && !busy ? notes[index] : null;
  const step = notes.length > 1 && n ? `<span class="step"><button class="prev" aria-label="Previous break" ${index ? '' : 'disabled'}>‹</button>${index + 1} of ${notes.length}<button class="next" aria-label="Next break" ${index < notes.length - 1 ? '' : 'disabled'}>›</button></span>` : '<span></span>';
  const sw = n && fixFor(n) ? `<div class="modes fix" role="group" aria-label="Show this broken or fixed (F)">${[['broken', 'Broken'], ['fixed', 'Fixed']].map(([id, l]) => `<button data-fix="${id}" aria-pressed="${!!fixed === (id === 'fixed')}">${l}</button>`).join('')}</div>` : '<span></span>';
  const more = (fixed?.moved?.length ?? 0) - 1;
  const after = fixed?.after ? ` It moves the problem: ${fixed.after.title.replace(/^[A-Z“]/, (c) => (c === '“' ? c : c.toLowerCase()))}${more > 0 ? ` (and ${count(more, 'more thing', 'more things')})` : ''}` : '';
  const note = n ? `<div class="note${fixed ? ' is-fixed' : ''}"><div class="say"><p class="title">${esc(fixed ? fixedTitle(n) + after : n.title)}</p><p class="why">${esc(n.why)}${n.source ? ` <span class="src">${esc(n.source)}</span>` : ''}</p></div>${sw}${step}</div>` : '';
  const root = host.shadowRoot;
  root.querySelector('.marks').innerHTML = toy && !busy ? marks() : '';
  if (toy && !busy) { if (untried()) seen.delete(toy); else seen.set(toy, notes.length); }   // what could not be tried is not a pass
  tell();
  // said once when it changes, on its own: the whole bar was read out again at every redraw
  const heard = root.querySelector('.heard'), words = busy ? '' : `${headline(busy)}. ${n ? n.title : verdict()}`; if (words && heard.textContent !== words) heard.textContent = words;
  const bar = root.querySelector('.bar'); keepFocus(bar, () => { bar.innerHTML = `<div class="words"><div class="say"><p class="ptitle head">${esc(headline(busy))}</p><p class="pdetail verdict">${esc(verdict())}</p></div>
      ${toy === 'action' ? `<div class="modes" role="group" aria-label="How it goes wrong">${[['fail', 'Fails'], ['slow', 'Slow']].map(([id, l]) => `<button data-mode="${id}" aria-pressed="${mode === id}">${l}</button>`).join('')}</div>` : ''}
      ${note}</div><div class="line">${tabs('break')}${stopsHtml(toy)}${closeButton()}</div>`; });
}
const later = () => { if (host && !frame) frame = requestAnimationFrame(paint); };

/** What the note says while its fix is shown: the same stress, and what the fix does about it. */
function fixedTitle(n) {
  if (n.kind === 'locked') return `With rem, ${n.count > 1 ? 'these grow' : 'it grows'} with the reader's setting.`;
  if (n.kind === 'moved') return 'With a fixed table layout, each column stays where it is.';
  if (n.kind === 'uneven') return 'With each card’s last part pinned to its bottom, they line up again.';
  if (n.kind === 'squeezed') return 'With shrinking stopped, it keeps its width.';
  if (n.kind === 'grows') return (n.sentence ?? inSentence(n.field)) ? 'With the fix, the words wrap inside the sentence and can all be read back.' : 'With the fix, the field keeps its width and the text scrolls inside it.';
  if (n.kind === 'stretch' && norm(n.el?.innerText ?? '')) return `With the fix, the one left keeps its ${n.keep}px.`;
  return 'With the fix, the part leaves itself out.';
}

function go(dir) {
  const to = Math.max(0, Math.min(notes.length - 1, index + dir));
  if (to === index) return;
  unfix();
  if (toy === 'narrower') { showAt(to); return; }
  if (toy === 'extreme') { showVariant(to); return; }
  if (toy === 'typing') { showTyped(to); return; }
  if (toy === 'lists') { showSized(to); return; }
  if (toy === 'values') { showValue(to); return; }
  if (toy === 'pictures') { showPicture(to); return; }
  index = to;
  const r = rectOf(notes[index]);
  if (r && (r.top < 0 || r.top + r.height > innerHeight - 160)) notes[index].el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  paint();
}

export function showBreakIt() {
  if (host) return;
  forget();
  host = document.createElement('div');
  host.setAttribute('data-plumb-layer', 'break-it');
  host.attachShadow({ mode: 'open' });
  // the page's own ground, in whatever colour its code is written (rgb, oklch, a wide-gamut one), as the other tabs read it
  const dark = groundIsDark();
  ground = [document.body, document.documentElement].map((e) => getComputedStyle(e).backgroundColor).find((c) => c !== 'transparent' && !/(?:,|\/)\s*0\s*\)$/.test(c)) ?? (dark ? '#121214' : '#fff');
  host.setAttribute('data-scheme', dark ? 'dark' : 'light');
  host.setAttribute('data-arrive', '');
  if (!life.open) life = new Scope();
  life.timeout(() => host?.removeAttribute('data-arrive'), 600);
  document.documentElement.append(host);
  skeleton();
  document.querySelector('plumb-overlay')?.toggleAttribute('data-break', window.name !== AHEAD && window.name !== COPY);   // the dock steps aside, as for the other tabs
  addEventListener('plumb:found', later);
  addEventListener('scroll', later, { capture: true, passive: true });
  addEventListener('resize', later, { passive: true });
  paint();
  arriving(host.shadowRoot.querySelector('.bar'));
  ahead.start(true);
}
/** The bar's element while it is open, for the bar that takes its place. */
export const breakBar = () => host?.shadowRoot.querySelector('.bar') ?? null;
export function hideBreakIt() {
  if (!host) return;
  setToy(null);
  ahead.stop();
  life.end();
  document.querySelector('plumb-overlay')?.removeAttribute('data-break');
  removeEventListener('plumb:found', later);
  removeEventListener('scroll', later, { capture: true });
  removeEventListener('resize', later);
  cancelAnimationFrame(frame); frame = 0;
  host.remove(); host = null;
}
export const toggleBreakIt = () => (host ? hideBreakIt() : showBreakIt());
export const readFixed = () => fixed && { title: fixedTitle(fixed.n), moved: fixed.moved ?? [] };
export const readBreaks = () => notes.map(({ kind, title, why, source }) => ({ kind, title, why, source }));

function onKey(event) {
  const at = event.composedPath()[0];
  if (at?.isContentEditable || at?.matches?.('input, textarea, select')) return;
  if (event.altKey && event.code === 'KeyS' && !event.repeat && !event.metaKey && !event.ctrlKey) { event.preventDefault(); event.stopPropagation(); if (!host && goTo.heard) goTo('break'); else toggleBreakIt(); return; }
  if (!host || event.altKey || event.metaKey || event.ctrlKey) return;
  const k = { ArrowLeft: () => turn(-1), ArrowRight: () => turn(1), ArrowUp: () => go(-1), ArrowDown: () => go(1), Escape: () => (toy ? setToy(null) : hideBreakIt()), f: toggleFix, F: toggleFix }[event.key];
  if (k) { event.preventDefault(); event.stopPropagation(); k(); }
}
addEventListener('keydown', onKey, true);
// a hot update loads this module again: the old copy's shortcut goes with it, or Alt+S would toggle twice
import.meta.hot?.dispose(() => removeEventListener('keydown', onKey, true));
/** Where each run of words on the page comes from, as sorted for Longer words. */
export const readKinds = () => [...kinds].filter(([n]) => n.isConnected).map(([n, kind]) => ({ words: (held.get(n)?.orig ?? n.data).trim().slice(0, 40), kind }));
/** Put one kind of extreme content into every place that can change (or none, to put the words back). */
export const tryContent = (id) => { const k = KINDS.find((x) => x.id === id); if (k) swapTo(k); else unswap(); };
/** The page's lists plumber can hand other items: the part that holds each, and where its array comes from. */
export const readLists = () => (renderer() ? findLists() : []).map((l) => ({ part: l.name, how: l.how, key: l.key, items: l.orig.length, source: l.source }));
