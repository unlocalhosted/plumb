/* ─────────────────────────────────────────────────────────
 * ONE PLUMBER · React Plumber overlay (docs/briefs/one-plumber.md)
 *
 * One bar at the foot of the page, three tabs, one open at a time: Fix (what is off in your code), Shape (what the page
 * looks like it means), Break it (what people and data do to it). The three are drawn by their own files; what makes
 * them one is here: the tabs, the frame they all wear, where the bar sits, how it changes from one to the next, and
 * the order things are said in.
 *
 *  tabs(id)       the tabs' markup, `id` the open one. A press asks for that tab (go); the widget opens it and closes
 *                 the others (widget.js #go), so two bars are never up
 *  go(id)         ask for a tab from anywhere: a tab, a key, a shortcut
 *  found(id, n)   how many things a tab has, once it knows; shown on it wherever the tabs are drawn
 *  leaving(el), arriving(el)   the bar that goes says where it was; the one that comes starts there and springs to its
 *                 own size, its words crossing over: one body, not two (interaction principle 29)
 *  worstFirst(groups)   the order to look at things in, by what they do to a person, never by how many there are
 * ───────────────────────────────────────────────────────── */
import { toyOf } from './toys.js';

export const TABS = [
  { id: 'fix', name: 'Fix', toy: 'checkbox', key: '1', does: 'What is off in your code, worst first' },
  { id: 'shape', name: 'Shape', toy: 'alignment', key: '2', does: 'The lines, roles and spaces your page keeps, and what misses them' },
  { id: 'break', name: 'Break it', toy: 'error', key: '3', does: 'What long words, missing data and failed requests do to this page' },
];
export const go = (id) => dispatchEvent(new CustomEvent('plumb:go', { detail: id }));
go.heard = false; // whether an overlay is there to open what is asked for (a page that only loads Break it has none)

const counts = new Map(); // tab → how many things it has, once it knows; for this address only
let path = null;
const here = () => { if (path !== location.pathname) { path = location.pathname; counts.clear(); } return counts; };
export function found(id, n) {
  if (here().get(id) === n) return;
  if (n == null) counts.delete(id); else counts.set(id, n);
  dispatchEvent(new CustomEvent('plumb:found', { detail: id }));
}
export const countOf = (id) => here().get(id) ?? null;

/** The tabs. The open one is raised; the others are pressed to go to. Buttons, not ARIA tabs: the arrows are each tab's own
 * (the next fix, the next miss). `keys`: whether 1 2 3 switch here (over a request they pick a request). */
export const tabs = (now, keys = true) => `<span class="ptabs" role="group" aria-label="React Plumber">${TABS.map((t) => { const n = countOf(t.id);
  return `<button type="button" class="ptab" data-go="${t.id}" aria-current="${t.id === now}"${keys ? ` aria-keyshortcuts="${t.key}"` : ''} title="${t.does}${keys ? ` · ${t.key}` : ''}"><i>${toyOf(t.toy)}</i><span>${t.name}</span>${n ? `<b>${n}</b>` : n === 0 ? '<b class="ok" aria-label="nothing found">✓</b>' : ''}</button>`; }).join('')}</span>`;
export const close = (cls = '') => `<button type="button" class="pclose ${cls}" aria-keyshortcuts="Escape" aria-label="Close"><span>Close</span><kbd aria-hidden="true">Esc</kbd></button>`;
/** A press on a tab, from any bar's click listener: true when it was one. */
export function tabPress(event) {
  const t = event.target.closest?.('.ptab');
  if (!t) return false;
  if (t.getAttribute('aria-current') !== 'true') { byTab = performance.now(); go(t.dataset.go); }
  return true;
}

/** Draws a bar again without dropping the keyboard: what had the focus is found again, by what it is, in the new one. */
export function keepFocus(el, draw) {
  const had = el.getRootNode().activeElement, d = had && el.contains(had) ? had.dataset : null;
  const again = d?.go ? `.ptab[data-go="${d.go}"]` : d && 'toy' in d ? `[data-toy="${d.toy}"]` : had && d && had.classList.contains('pclose') ? '.pclose' : null;
  // anything else is found by its kind and its place among them (the second line of Start here, the arrow to the next)
  const kind = had && d && !again ? `${had.localName}${had.classList[0] ? `.${CSS.escape(had.classList[0])}` : ''}` : null, nth = kind ? [...el.querySelectorAll(kind)].indexOf(had) : -1;
  draw();
  if (!had || had.isConnected) return;
  (again ? el.querySelector(again) : nth >= 0 ? el.querySelectorAll(kind)[nth] : null)?.focus({ preventScroll: true });
}

/** A tool closed: the keyboard goes back to the button it was opened from, or to ··· in the bar when that button isn't on
 * screen. Left alone when the person has already moved on: to the page, or to something else of plumber's. */
export function handBack(button, from) {
  const root = button?.getRootNode(), now = root?.activeElement, page = document.activeElement;
  if ((now && !from.contains(now)) || (page && page !== document.body && page !== root?.host)) return;
  (button?.checkVisibility() ? button : root?.querySelector('.fx[data-rest] .more'))?.focus({ preventScroll: true });
}

// Every bar's place and size, and the tabs. A bar's own file adds only what is its own.
export const BAR_WIDTH = 'min(720px, calc(100vw - 32px))', BAR_FOOT = 'max(var(--pl-space-6, 24px), var(--lift, 0px))';
export const TABS_CSS = `
  /* what every tab says is said the same way: a title, then a quieter line */
  .ptitle { margin: 0; font: 700 15px/20px var(--pl-round, var(--pl-sans)); color: var(--pl-text-primary, var(--pl-ink)); text-wrap: pretty; }
  .pdetail { margin: 0; font: 500 13px/18px var(--pl-sans); color: var(--pl-text-secondary, var(--pl-ink-2)); text-wrap: pretty; }
  .pclose { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; flex: none; height: 32px; padding: 0 10px; border-radius: 10px; cursor: pointer; font: 600 13px/1 var(--pl-sans); color: var(--pl-text-secondary, var(--pl-ink-2)); }
  .pclose kbd { font: 600 11px/1 var(--pl-mono); color: inherit; opacity: .75; }
  .pclose:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 1px; }
  @media (hover: hover) and (pointer: fine) { .pclose:hover { background: var(--pl-bg-surface-hover); color: var(--pl-text-primary, var(--pl-ink)); } }
  @media (max-width: 440px) { .pclose { padding: 0 6px; } .pclose span { display: none; } }
  .ptabs { display: inline-flex; flex: none; gap: 2px; padding: 3px; border-radius: 13px; background: var(--pl-bg-inset, var(--pl-paper-2)); }
  .ptabs .ptab { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px 0 7px; border-radius: 10px; cursor: pointer; white-space: nowrap;
    font: 600 13px/1 var(--pl-round, var(--pl-sans)); color: var(--pl-text-secondary, var(--pl-ink-2)); transition: background-color 160ms var(--pl-ease-out), color 160ms var(--pl-ease-out); }
  .ptabs .ptab i { display: block; width: 18px; height: 18px; flex: none; } .ptabs .ptab i svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .ptabs .ptab b { font: 600 11.5px/1 var(--pl-sans); font-variant-numeric: tabular-nums; color: var(--pl-text-secondary, var(--pl-ink-2)); }
  .ptabs .ptab b.ok { color: var(--pl-mint-ink, var(--pl-text-secondary)); }
  .ptabs .ptab[aria-current="true"] { background: var(--pl-paper); color: var(--pl-text-primary, var(--pl-ink)); box-shadow: var(--pl-shadow-tag); cursor: default; }
  .ptabs .ptab:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 1px; }
  @media (hover: hover) and (pointer: fine) { .ptabs .ptab:not([aria-current="true"]):hover { color: var(--pl-text-primary, var(--pl-ink)); } }
  /* a narrow window keeps every way in: the ones not open are their toys alone, their names said by a screen reader */
  @media (max-width: 620px) { .ptabs .ptab { padding: 0 5px; gap: 4px; } .ptabs .ptab:not([aria-current="true"]) span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
  @media (prefers-reduced-motion: reduce) { .ptabs .ptab { transition: none; } }
`;

// Break it's stops: its own bar has them, and the bar over a request, which is one of them (faults.js)
export const STOPS_CSS = `
.stops { display: inline-flex; gap: 1px; min-width: 0; margin-left: auto; }
.stop { all: unset; box-sizing: border-box; display: inline-grid; justify-items: center; gap: 3px; padding: 5px 5px 4px; border-radius: 10px; cursor: pointer; transition: background-color 160ms var(--pl-ease-out); }
.stop i { display: block; width: 18px; height: 18px; } .stop i svg { display: block; width: 100%; height: 100%; overflow: visible; }
.stop b { font: 600 10px/10px var(--pl-sans); font-variant-numeric: tabular-nums; min-height: 10px; color: var(--pl-text-secondary); }
.stop b.ok { color: var(--pl-mint-ink, var(--pl-text-secondary)); }
.stop[aria-pressed="true"] { background: var(--pl-bg-inset, var(--pl-paper-2)); box-shadow: inset 0 0 0 1.5px var(--pl-pink-block); }
.stop:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 1px; }
@media (hover: hover) and (pointer: fine) { .stop:not([aria-pressed="true"]):hover { background: var(--pl-bg-surface-hover); } }
`;

// ── one body ────────────────────────────────────────────────
let byTab = -1e9; // when a tab was pressed: the same tab of the bar that comes takes the focus, so the keyboard keeps its place
let last = null; // { rect, at }: where the bar that just left was
export const leaving = (el) => { const r = el?.getBoundingClientRect(); last = r?.width ? { rect: r, at: performance.now() } : null; };
export function arriving(el) {
  const from = last; last = null;
  const pressed = performance.now() - byTab < 1500; byTab = -1e9; // a press that led nowhere is not kept for later
  if (pressed) { el?.querySelector('.ptab[aria-current="true"]')?.focus({ preventScroll: true }); }
  if (!el || !from || performance.now() - from.at > 1200 || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const to = el.getBoundingClientRect(); if (!to.width) return false;
  // clipped to the old bar's size and let out to its own: nothing inside is stretched, and the words cross over
  const dx = (to.width - from.rect.width) / 2, dy = to.height - from.rect.height;
  el.animate([{ clipPath: `inset(${Math.max(0, dy)}px ${Math.max(0, dx)}px 0 ${Math.max(0, dx)}px round 22px)` }, { clipPath: 'inset(-60px -60px -60px -60px round 22px)' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  for (const part of el.children) part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  return true;
}

// ── what to look at first ───────────────────────────────────
// By what it does to the person using the page. Between two that are broken, or that shut someone out, the one they meet
// first: on screen before further down, a control or a heading before a line of small print, the larger before the
// smaller. How many places there are only matters where one edit moves them all (your system).
const BROKEN = /^(?:experience\/(?:broken-value|page-overflow-x|control-covered)|craft\/(?:clipped-label|text-collision|image-broken|box-overflow|content-size|tooltip-cut|words-on-layers|snap-unreachable)|existence\/|cascade\/|html\/quirks-mode|forms\/nested-form)/;
// someone can't use it at all, or not without help: not every rule about markup (a trail that isn't an ordered list is tidiness)
const SHUT_OUT = /^a11y\/(?:control-name|image-alt|svg-name|hidden-focusable|role-presentation-control|label-in-name|native-over-role|iframe-scroll)$|^forms\/(?:label-unbound|invalid-undescribed|control-hidden|submit-missing|submit-disabled|latin-only|required-unsaid|radio-group)$|^components\/(?:dialog-(?:close|name|native|fake-modal|display)|popup-expanded|checked-missing|expanded-out-of-sync|tab-selected|link-nested-control)$|^html\/(?:zoom-disabled|viewport-meta|page-lang|pointer-generic|link-as-button|pre-scroll-keyboard|summary-nested-control)$|^craft\/(?:contrast|disabled-contrast|hit-target|focus-unseen|text-fixed|text-clips|input-zoom|link-in-text|type-viewport)$|^experience\/(?:scroll-keyboard|button-name-reused|motion-no-opt-out)$/;
// someone meets it, though they can still use the page: before a hard-coded value, which nobody can see
const MET = /^a11y\/(?:tabindex-positive|role-on-structure|table-headers|iframe-title)$|^forms\/(?:password-no-form|get-sensitive|describedby-missing|visual-order)$|^security\/|^react\//;
export const STEP = { broken: 0, shutOut: 1, met: 2, system: 3, unmade: 4, advice: 5 };
export function stepOf(mark) {
  const rule = String(mark.rule ?? '');
  if (BROKEN.test(rule)) return STEP.broken;
  if ((mark.tier ?? 3) >= 4) return STEP.advice;
  if (SHUT_OUT.test(rule)) return STEP.shutOut;
  if (MET.test(rule)) return STEP.met;
  if (mark.family !== 'craft') return STEP.system;
  return /^tells\//.test(rule) ? STEP.advice : STEP.unmade;
}
const LOUD = 'button, a, input, select, textarea, h1, h2, h3, [role="button"], img';
function met(g) {
  let best = 0;
  for (const m of g.members.slice(0, 60)) {
    const r = m.el?.getBoundingClientRect?.(); if (!r?.width) continue;
    const seen = r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0;
    best = Math.max(best, (seen ? 1e7 : 0) + (m.el.closest(LOUD) ? 4e6 : 0) + Math.min(2e6, r.width * r.height));
  }
  return best;
}
export function worstFirst(groups, places = (g) => g.members.length) {
  const of = new Map(groups.map((g) => [g, stepOf(g.members[0].mark)])), first3 = new Map(groups.filter((g) => of.get(g) <= STEP.shutOut).map((g) => [g, met(g)]));
  const sorted = [...groups].sort((a, b) => of.get(a) - of.get(b) || (first3.get(b) ?? 0) - (first3.get(a) ?? 0) || places(b) - places(a) || a.text.localeCompare(b.text));
  // the first three are three different kinds of thing: the second of a kind waits its turn behind them
  const first = [], kinds = new Set();
  for (const g of sorted) { if (first.length === 3) break; const k = g.members[0].mark.rule; if (!kinds.has(k)) { kinds.add(k); first.push(g); } }
  return [...first, ...sorted.filter((g) => !first.includes(g))];
}
