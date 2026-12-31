/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD · Plumb overlay
 *
 *  idle        nothing listens but the Alt key
 *  Alt down    armed: the pointer reads the page; the reticle settles on the element under it
 *    90ms      the element is read; its tag hangs below it: "div · SyncRow · 6 off"
 *  click       pinned: the tag becomes the reading's header in place, the body fades up 4px into it
 *   120ms      the first mark's place lights on the real element
 *  pick a row  the element changes on the page at once (a preview), the mark turns on-system
 *  Write       edits go to source; the preview is lifted as the dev server reloads the real classes
 *  Esc         the reading closes; any unwritten preview is lifted
 *  starting    while Plumb reads the project for the first time, the tag and reading say so and ask again each second
 *  dock        bottom right, always: the mark and one line say what Plumb is doing; Select arms the reticle without Alt
 *    enter     fades up 4px over the card duration once the page has drawn
 *    starting  the mark breathes (opacity only); after 3s the line counts the seconds
 *    ready     "Plumb · Alt to inspect", said once to assistive tech; after 4s the line folds away, back on hover or focus
 *    select    Select pressed or Alt held: the mark takes the instrument colour and the line says how to leave
 *  reduced motion: every step is instant (durations come from tokens that collapse to 0)
 * ───────────────────────────────────────────────────────── */
// a level per 30px of two-finger travel, kept for 450ms between strokes: 48px and 260ms felt like pushing against
// something, then snapping (owner, 2026-11-20)
const WALK = { step: 30, pause: 450 };
// what a pointer reaches: an icon's <path> or <text> is its <svg> (a box-shadow or a layout is the svg's, never a part's)
const reachable = (el) => { while (el?.ownerSVGElement) el = el.ownerSVGElement; return el; }; // px of scroll per level; ms of stillness that resets the travel
// Why plumber stopped, in a person's words: the server's own message stays in the dock's tooltip. Its known causes are
// named for what they mean to you; anything else is its first sentence, short.
function plainReason(message = '') {
  const m = String(message);
  if (/Cannot find module .*(react-plumber|plumb)\/dist|ERR_MODULE_NOT_FOUND/.test(m)) return 'Its own files went missing for a moment, likely a reinstall or rebuild.';
  if (/worker exited|Session is closed/i.test(m)) return 'Its reading thread stopped.';
  if (/heap out of memory|ERR_WORKER_OUT_OF_MEMORY|out of memory/i.test(m)) return 'It ran out of memory reading your app.';
  const first = m.split(/\n|(?<=\.)\s/)[0].replace(/[.\s]+$/, '');
  return first ? `${first.length > 90 ? `${first.slice(0, 88)}…` : first}.` : 'It didn’t say why.';
}
const TIMING = { hoverRead: 90, healthStarting: 1000, healthReady: 10000, dockFold: 4000, dockCount: 3000, startLong: 45, startStuck: 180, lostLong: 30, side: 3000 };

import { STOPS_CSS, TABS, TABS_CSS, arriving, close as closeButton, countOf, found, go as goTo, keepFocus, leaving, tabPress, tabs } from './surface.js'; // the one bar's tabs (docs/briefs/one-plumber.md)
import { breakBar, hideBreakIt, outdated, setToy, showBreakIt, stopSays, stopsHtml } from './breakit.js';
import { Ahead } from './ahead.js'; // what Shape and Break it would find, before they are opened
import { send } from './net.js';
import { pageHydrated } from './hydration.js';
import { markR } from './mark.js';
import { DOCK, TAG, FIX } from './words.js'; // the dock's and the hover tag's words
import { NAME_TAG_CSS } from './nametag.js'; // the hover tag's look, shared with the design site
import { locate, componentOf } from './locate.js';
import { request, post, forgetResolved, decisions as projectDecisions } from './api.js';
import { reading, offCount } from './model.js';
import { GLYPH_CSS } from './glyphs.js';
import { LANGUAGE_CSS } from './language.js';
import { groundIsDark } from './geometry.js';
import { Blueprint, BLUEPRINT_CSS } from './blueprint.js';
import { Readiness, READY_CSS } from './readiness.js';
import { TextEditor, TEXT_EDIT_CSS } from './text-edit.js';
import { StatesRow, STATES_ROW_CSS } from './states-row.js';
import { Faults, FAULTS_CSS, FAULTS_ICON, FAULTS_WORDS } from './faults.js';
import { Help, HELP_CSS, HELP_ICON } from './help.js';
import { History, HISTORY_CSS, HISTORY_ICON } from './history.js';
import { Craft } from './craft.js';
import { setSource } from './craft-headless.js';
import { esc, CHOICES_CSS } from './choices.js';
import { placeOf, atPlace } from './stamp.js';
import { XRAY_CSS } from './xray.js'; // the X-ray (Alt+B): the element under the pointer, drawn on and said beside it
import { XRAY_LIVE_CSS, mountXray } from './xray-live.js';
import { CONCERNS, concernOf } from './concerns.js';
import { noteOfMark } from './blueprint-marks.js';
import { PICKER_CSS } from './picker.js';
import { TOY_DEFS, toyOf } from './toys.js';
import { classSiteOf, siteMatesOf } from './locate.js';
import { route as routeStyles, loadProperties, evidenceFor, fileOfBundled, placeRead } from './style-systems.js';
import { utility } from './craft-read.js';
import { Scope } from './scope.js';
import { readShadow, readMotion, readLayout, showLayout, layoutLines, layoutHost, stepColumns, columnsName, writeRecipe } from './xray-recipes.js';

// One place's reading, shared by every element drawn from it (a list's rows come from one line): asked once, kept 2 s
// so a file saved under a running page is read again, and for the whole read on a page check's page, which edits
// nothing (Twenty's people page asked 311 batches for 139 places, 2026-11-30)
const sites = new Map();
function siteAt(params, batch) {
  const key = `${params.file}:${params.line}:${params.column}`;
  let pending = sites.get(key);
  if (!pending) {
    pending = request('site', params, { batch });
    sites.set(key, pending);
    const drop = () => { if (sites.get(key) === pending) sites.delete(key); };
    pending.then((answer) => { if (!answer) drop(); else if (!globalThis.__plumbCheck) setTimeout(drop, 2000); }, drop);
  }
  return pending;
}

const tokensCss = await send(new URL('./tokens.css', import.meta.url)).then((response) => response.text()).catch((error) => {
  console.warn('[plumb] React Plumber could not load its styles, so it stays hidden. Your app is not affected; reload to try again.', error);
  return ':host { display: none !important; }'; // a failed top-level await would be the app’s uncaught error
});
// the element an Alt+click read, kept across a reload: where it is written (its stamp without the file's hash, which a
// write changes) and which of the elements written there it was
const stampedAt = (at) => document.querySelectorAll(atPlace(at));
const scopeKey = (el) => { const at = placeOf(el); return at ? { at, nth: [...stampedAt(at)].indexOf(el) } : null; };
const scopeOf = (key) => key?.at ? stampedAt(key.at)[key.nth] ?? null : null;
const RESUME = 'plumb:resume';

// One status line for a ready reading, shared by the hover tag and the pinned header.
function status(state, element) {
  const off = offCount(state);
  // nothing declared: a component styles it, its classes are built in code, or it has no style of its own at all
  const bare = element && !element.getAttribute?.('class') && !element.getAttribute?.('style');
  if (!state.marks.length && !state.declared) return { text: state.via === 'owner' ? TAG.styledBy(state.component ?? 'a component') : bare ? TAG.unstyled : TAG.computed, tone: 'quiet' };
  return off ? { text: TAG.off(off), tone: '' } : { text: TAG.clean, tone: 'ok' };
}

// Why an element has no source line, in the person's terms. Plumb never guesses one.
function unplaced(found) {
  const detail = found?.detail ?? {}, response = String(detail.response ?? '');
  if (found?.reason === 'resolve-refusal' && /not a tracked project source/.test(response)) {
    let file = String(detail.file ?? detail.source ?? '');
    if (!detail.file) try { file = decodeURIComponent(new URL(file, location.href).pathname).replace(/^\/@fs/, ''); } catch {}
    return { short: TAG.outside, message: `Written in \`${file}\`, outside this project's source. Add it to \`source\` to check it.` };
  }
  if (found?.reason === 'not-hydrated') return { short: TAG.notHydrated, message: 'The page is still loading. Try again in a moment.' };
  if (found?.reason === 'no-fiber') return { short: TAG.notReact, message: 'Not drawn by React, so it isn’t in your code.' };
  if (found?.reason === 'runtime-only-frames' || found?.reason === 'owner-unproven')
    return { short: TAG.library, message: 'A library drew this, and the line of your code that used it can’t be proven. Point at the component around it.' };
  if (found?.reason === 'map') return { short: TAG.noMap, message: 'Your dev server’s source map doesn’t point back to your code for this.' };
  return { short: TAG.notPlaced, message: 'Can’t reach this in your code.' };
}
const css = `
  :host { all: initial; position: fixed; inset: 0; pointer-events: none; z-index: var(--pl-z); font: var(--pl-card-body); color: var(--pl-text-primary); }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  code { font: var(--pl-card-code); }

  /* the dock: what Plumb is doing, and Select, bottom right; text cross-fades, size snaps, nothing animates width */
  /* the dock never sits on the page's own controls: when something to press is under its corner it, and everything
     that rises from it (the punch list, the setup callout and card), moves to the other bottom corner (#side) */
  :host([data-side="start"]) :is(.dock, .pl, .rd, .rd-callout, .hp, .tip, .wt, .hl) { inset-inline-end: auto; inset-inline-start: var(--pl-space-6); }
  :host([data-side="center"]) .dock { inset-inline-end: auto; inset-inline-start: 50%; translate: -50% 0; }
  /* tools stay out of sight until asked for (docs/design/one-bar.md): at rest the dock is its mark alone, and its tools
     slide out while it is pointed at or focused, or while one of them is open; in Blueprint the bar carries them */
  /* folded, not removed: a folded tool keeps its place in the tab order (focus comes back to History when it closes), and
     a focused one unfolds the dock */
  :host(:not([data-blueprint])) .dock:not(:hover):not(:focus-within):not(:has(button[aria-pressed="true"])) > button:not(.retry) {
    max-width: 0; min-width: 0; padding-inline: 0; margin-inline-start: calc(-1 * var(--pl-space-3)); border: 0; opacity: 0; overflow: hidden; pointer-events: none; }
  .dock > button { transition: opacity 160ms var(--pl-ease-out); }
  :host([data-blueprint]) .dock, :host([data-shape]) .dock, :host([data-break]) .dock, :host([data-request]) .dock { display: none; }
  /* Nothing on the page at rest (docs/briefs/one-surface.md, layer 3; owner, 2026-10-29): while plumber is ready, or
     reading in the background, the dock is out of sight. It comes for Alt held (select), while starting, stopped,
     failed or reconnecting, when it has just come back, and while one of its tools is open or it has keyboard focus.
     The setup callout comes with it, on Alt, never as a toast of its own. */
  .dock:is([data-state="ready"], [data-state="reading"]):not(:focus-within):not(:has(button[aria-pressed="true"])) { opacity: 0; transform: translateY(4px); pointer-events: none; }
  :host(:not([data-armed])) .rd-callout { visibility: hidden; }
  @media (prefers-reduced-motion: reduce) { .dock > button { transition: none; } }
  /* one owner of the screen (F3-05, timeline 10): the setup callout steps aside for Blueprint (a callout that arrives
     after Blueprint is on too), and while a card is open no tip shows: the card is what to work in */
  :host([data-blueprint]) .rd-callout, :host([data-card]) .tip, :host([data-shape]) .rd-callout, :host([data-shape]) .tip { visibility: hidden; }
  :host([data-side="start"]) .pl .card { transform-origin: 0 100%; }
  .dock { position: fixed; inset-inline-end: var(--pl-space-6); inset-block-end: var(--pl-space-6); pointer-events: auto;
          display: flex; align-items: center; gap: var(--pl-space-3); height: var(--pl-tag-h); padding-inline: var(--pl-space-4) var(--pl-space-1);
          background: var(--pl-bg-surface); color: var(--pl-text-secondary); border-radius: var(--pl-radius-card); box-shadow: var(--pl-shadow-tag);
          font: var(--pl-card-label); letter-spacing: var(--pl-tracking-label); white-space: nowrap;
          transition: opacity var(--pl-dur-card) var(--pl-ease-out), transform var(--pl-dur-card) var(--pl-ease-out); }
  .dock[data-enter] { opacity: 0; transform: translateY(4px); }
  .dock .bob { display: grid; place-items: center; width: 12px; height: 14px; color: var(--pl-icon-secondary); transition: color var(--pl-dur-feedback) var(--pl-ease-out); }
  .dock .bob svg { width: 12px; height: 14px; }
  .dock .say { transition: opacity var(--pl-dur-feedback) var(--pl-ease-out); }
  .dock .say .count { font: var(--pl-card-code); font-variant-numeric: tabular-nums; color: var(--pl-text-secondary); }
  .dock[data-fold] .say { display: none; }
  @media (hover: hover) and (pointer: fine) { .dock[data-fold]:hover .say { display: inline; } }
  .dock[data-fold]:focus-within .say { display: inline; }
  .dock :is(.pick, .bp-toggle, .list, .help, .history, .faults) { all: unset; display: grid; place-items: center; width: 18px; height: 18px; border-radius: var(--pl-radius-tag); color: var(--pl-icon-secondary); cursor: pointer; }
  .dock :is(.pick, .bp-toggle, .list, .help, .history, .faults) svg { width: 12px; height: 12px; }
  .dock :is(.pick, .bp-toggle, .list, .help, .history, .faults):focus-visible { outline: 1px solid var(--pl-instrument); outline-offset: 1px; }
  @media (hover: hover) and (pointer: fine) { .dock :is(.pick, .bp-toggle, .list, .help, .history, .faults):not(:disabled):hover { color: var(--pl-icon-hover); background: var(--pl-bg-surface-hover); } }
  .dock :is(.pick, .bp-toggle, .list, .help, .history, .faults)[aria-pressed="true"] { color: var(--pl-instrument); background: var(--pl-bg-inset); }
  .dock :is(.pick, .bp-toggle, .list, .help, .history, .faults):disabled { color: var(--pl-icon-disabled); cursor: default; }
  /* one way in, said in words: what the dock's other tools did is behind ··· in the bar it opens */
  .dock > :is(.pick, .faults), .dock > :is(.history, .help, .ready):not([aria-pressed="true"]) { display: none; }
  .dock:has(.faults[aria-pressed="true"]) { opacity: 0 !important; pointer-events: none; } /* breaking a request has a bar of its own */
  :host(:not([data-blueprint])) .dock > button.bp-toggle.bp-toggle { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 9px; max-width: none; opacity: 1; pointer-events: auto; border-radius: 9px; cursor: pointer;
    background: var(--pl-pink-block); color: var(--pl-pink-block-on); font: var(--pl-round-w2, 700) 12.5px/1 var(--pl-round); }
  .dock .bp-toggle kbd { font: 600 11px/1 var(--pl-mono); opacity: .8; }
  :host([data-armed]) .dock { height: 38px; padding-inline: 12px 6px; gap: 12px; border-radius: 14px; font: 500 12.5px/1 var(--pl-sans); color: var(--pl-text-primary); }
  .dock .act { all: unset; display: inline-flex; align-items: center; height: 18px; padding: 0 7px; border-radius: var(--pl-radius-tag); font: var(--pl-card-label); letter-spacing: var(--pl-tracking-label); color: var(--pl-text-secondary); cursor: pointer;
               transition: background var(--pl-dur-feedback), color var(--pl-dur-feedback); }
  .dock .act.write { color: var(--pl-on-action); background: var(--pl-action-soft); }
  @media (hover: hover) and (pointer: fine) { .dock .act.undo:not(:disabled):hover { color: var(--pl-text-primary); background: var(--pl-bg-surface-hover); } .dock .act.write:not(:disabled):hover { background: color-mix(in oklab, var(--pl-action-soft) 85%, var(--pl-action)); } }
  .dock .act:focus-visible { outline: 1px solid var(--pl-instrument); outline-offset: 1px; }
  .dock .act:disabled { opacity: .55; cursor: default; }
  .dock .act[aria-busy="true"]::before { content: ""; width: 9px; height: 9px; margin-inline-end: 5px; border-radius: 50%; border: 1.5px solid currentColor; border-right-color: transparent; animation: pl-spin .7s linear infinite; }
  .dock[data-refused] .say { color: var(--pl-off); }
  .dock:is([data-state="starting"], [data-state="reading"]) .bob { animation: pl-breathe 1.6s ease-in-out infinite; }
  .dock[data-state="select"] .bob { color: var(--pl-instrument); }
  .dock:is([data-state="failed"], [data-state="stopped"], [data-state="broken"]) .bob, .dock:is([data-state="failed"], [data-state="stopped"], [data-state="broken"]) .say { color: var(--pl-off); }
  /* stopped: the one-line pill opens into a small card, so the cause and what happens next can be read whole */
  .dock:is([data-state="stopped"], [data-state="broken"]) { height: auto; min-height: var(--pl-tag-h); padding-block: var(--pl-space-2); white-space: normal; max-width: min(380px, calc(100vw - 2 * var(--pl-space-6))); }
  .dock:is([data-state="stopped"], [data-state="broken"]) .say { display: grid; gap: 2px; min-width: 0; text-wrap: pretty; }
  .dock:is([data-state="stopped"], [data-state="broken"]) .say b { font-weight: 600; }
  .dock:is([data-state="stopped"], [data-state="broken"]) .say .why { color: var(--pl-text-secondary); }
  .dock[data-state="stopped"] .say .count { font: inherit; letter-spacing: inherit; white-space: nowrap; }
  .dock:is([data-state="stopped"], [data-state="broken"]) .bob { align-self: start; margin-block-start: 2px; }
  .dock .act.retry { flex: none; align-self: center; }
  .dock[data-state="back"] .bob { color: var(--pl-instrument); }
  .dock .act.retry { color: var(--pl-text-primary); background: var(--pl-bg-inset); }
  @media (hover: hover) and (pointer: fine) { .dock .act.retry:not(:disabled):hover { background: var(--pl-bg-surface-hover); } }
  .dock[data-state="lost"] { opacity: 0.72; }
  @keyframes pl-breathe { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .dock:is([data-state="starting"], [data-state="reading"]) .bob { animation: none; } }

  /* the reticle: four corner arms that travel to the element under the pointer */
  .tick { position: fixed; left: 0; top: 0; width: var(--pl-tick); height: var(--pl-tick); transition: transform var(--pl-dur-travel) var(--pl-spring); }
  .tick::before, .tick::after { content: ""; position: absolute; background: var(--pl-instrument); box-shadow: 0 0 0 1px var(--pl-halo); }
  .tick::before { width: var(--pl-tick); height: 1px; } .tick::after { width: 1px; height: var(--pl-tick); }

  ${NAME_TAG_CSS}

  /* shared by the overlay's cards (the setup card among them): a card, its head row, its close, its foot and its buttons */
  .card { overflow: clip;
          transform-origin: 24px 0; transition: opacity var(--pl-dur-card) var(--pl-ease-out), transform var(--pl-dur-card) var(--pl-ease-out); }
  .card:focus { outline: none; } /* the dialog takes focus so keys reach it; its controls show focus, the card does not */
  button { font: inherit; color: inherit; }
  .card :focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 2px; }

  div.top { display: flex; align-items: center; gap: 6px; height: 32px; padding-inline: 12px 6px; border-bottom: 1px solid var(--pl-border-default); font: var(--pl-card-label); white-space: nowrap; }
  .close { all: unset; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 5px; color: var(--pl-icon-secondary); cursor: pointer; }
  .close svg { width: 10px; height: 10px; }
  @media (hover: hover) and (pointer: fine) { .close:hover { background: var(--pl-bg-surface-hover); color: var(--pl-icon-hover); } }
  .foot { display: flex; align-items: center; gap: 4px; padding: 6px 6px 6px 8px; }
  .btn { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border: 0; border-radius: 6px; background: transparent; color: var(--pl-text-secondary);
         font: 500 12.5px/1 var(--pl-sans); cursor: pointer; white-space: nowrap; transition: background var(--pl-dur-feedback), color var(--pl-dur-feedback), box-shadow var(--pl-dur-feedback); }
  @media (hover: hover) and (pointer: fine) { .btn.plain:not(:disabled):hover { background: var(--pl-bg-surface-hover); color: var(--pl-text-primary); } }
  .btn[aria-pressed="true"] { background: var(--pl-text-primary); color: var(--pl-bg-surface); }
  .btn:disabled { opacity: .4; cursor: default; }
  .btn.primary { color: var(--pl-on-action); background: var(--pl-action-soft); box-shadow: 0 1px 0 rgb(0 0 0 / .08); }
  @media (hover: hover) and (pointer: fine) { .btn.primary:not(:disabled):hover { background: color-mix(in oklab, var(--pl-action-soft) 85%, var(--pl-action)); } }
  .btn.primary:active:not(:disabled) { transform: translateY(1px); }
  .btn.primary:disabled { opacity: 1; color: var(--pl-text-secondary); background: transparent; box-shadow: inset 0 0 0 1px var(--pl-border-strong); cursor: default; }
  .btn.primary.done { color: var(--pl-on); background: color-mix(in oklab, var(--pl-on) 12%, transparent); box-shadow: none; }
  .btn[aria-busy="true"]::before { content: ""; width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid currentColor; border-right-color: transparent; animation: pl-spin .7s linear infinite; }
  @keyframes pl-spin { to { transform: rotate(1turn); } }
  @media (prefers-reduced-motion: reduce) { .pill.won, .btn[aria-busy="true"]::before { animation: none; } .opt .check { transition: none; } }
`;

const ICON = {
  bob: markR({ h: 14, mono: true, id: 'pl-bob' }), // React Plumber's mark, in the dock's state colour (overlay/src/mark.js)
  pick: '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="3.25" stroke="currentColor" stroke-width="1.2" fill="none"/><path d="M6 .5v2.25M6 9.25v2.25M.5 6h2.25M9.25 6h2.25" stroke="currentColor" stroke-width="1.2"/></svg>',
  blueprint: '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="1" y="1" width="10" height="10" rx="1" stroke="currentColor" stroke-width="1.2" fill="none"/><path d="M1 4.5h10M1 7.5h10M4.5 1v10M7.5 1v10" stroke="currentColor" stroke-width="0.8" opacity="0.7"/></svg>',
};

// a layer the page opened over itself and is showing: a menu, a dialog, a listbox (not the overlay's own)
const pageLayerOpen = () => [...document.querySelectorAll('[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]')]
  .some((e) => !e.closest('plumb-overlay') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');

// What the server last said about itself: every report can follow every other; the dock shows it.
/** @machine */
// A CSS module's class as written in its file: the browser's selector holds the name the build made of it
// (Turbopack `retro-module__7pq_PG__navLink`, Vite `_navLink_1a2b3`, Next's webpack `retro_navLink__a1B2c`), and the
// person wrote `.navLink`. Any other stylesheet's selector is said as it is
const authored = (selector, file) => !/\.module\.(css|scss|sass|less)$/.test(file) ? selector : String(selector).replace(/\.([\w-]+)/g, (all, c) => {
  const local = /^[\w-]+-module__[\w-]+__([A-Za-z][\w-]*)$/.exec(c)?.[1] ?? /^_([A-Za-z][\w-]*?)_[a-z0-9]{5}(?:_\d+)?$/.exec(c)?.[1] ?? /^[A-Za-z][\w-]*?_([A-Za-z][\w-]*)__[\w-]{5}$/.exec(c)?.[1];
  return local ? `.${local}` : all;
});

export const DOCK_HEALTH = {
  id: 'dock-health',
  owner: 'PlumbOverlay',
  field: '#health',
  token: '#era',
  initial: 'starting',
  states: {
    starting: { on: { ready: 'ready', stopped: 'stopped', broken: 'broken', failed: 'failed', lost: 'lost' }, ignores: ['starting'] },
    ready:    { on: { starting: 'starting', stopped: 'stopped', broken: 'broken', failed: 'failed', lost: 'lost' }, ignores: ['ready'] },
    stopped:  { on: { starting: 'starting', ready: 'ready', broken: 'broken', failed: 'failed', lost: 'lost' }, ignores: ['stopped'] },
    broken:   { on: { starting: 'starting', ready: 'ready', stopped: 'stopped', failed: 'failed', lost: 'lost' }, ignores: ['broken'] },
    failed:   { on: { starting: 'starting', ready: 'ready', stopped: 'stopped', broken: 'broken', lost: 'lost' }, ignores: ['failed'] },
    lost:     { on: { starting: 'starting', ready: 'ready', stopped: 'stopped', broken: 'broken', failed: 'failed' }, ignores: ['lost'] },
  },
};
// Alt: let go, held on the keyboard, seen held on a pointer event (the keyboard didn't say), or kept on by the pick
// button until an element is picked or Esc.
/** @machine */
export const ALT_MODE = {
  id: 'alt-mode',
  owner: 'PlumbOverlay',
  field: '#alt',
  send: '#sendAlt',
  token: '#era',
  initial: 'idle',
  cancel: ['let'],
  states: {
    idle:    { on: { hold: 'held', point: 'pointer', stick: 'sticky' }, ignores: ['let'] },
    held:    { on: { stick: 'sticky', let: 'idle' }, ignores: ['hold', 'point'] },
    pointer: { on: { stick: 'sticky', let: 'idle' }, ignores: ['hold', 'point'] },
    sticky:  { on: { let: 'idle' }, ignores: ['hold', 'point', 'stick'] },
  },
};
// Who opened the X-ray: Alt (it leaves when Alt is let go) or anything else (it stays).
/** @machine */
export const XRAY_BY = {
  id: 'xray-by',
  owner: 'PlumbOverlay',
  field: '#xrayBy',
  send: '#sendXray',
  token: '#era',
  initial: 'other',
  states: {
    other: { on: { byAlt: 'alt' }, ignores: ['taken'] },
    alt:   { on: { taken: 'other' }, ignores: ['byAlt'] }, // taken: Blueprint, a pin or Alt let go took it over
  },
};
// "Try now": the server is asked to start its reading again; the dock says it is trying until it answers.
/** @machine */
export const RETRY = {
  id: 'dock-retry',
  owner: 'PlumbOverlay',
  field: '#retry',
  send: '#sendRetry',
  token: '#era',
  initial: 'idle',
  states: {
    idle:   { on: { retry: 'trying' } },
    trying: { flight: 'heal', on: { answered: 'idle' } },
  },
  flights: { heal: { ifLeft: 'drop' } },
  promises: {
    retryEnds: { settles: 'trying', why: 'the dock never stays on "Trying…" once the server answers' },
  },
};

class PlumbOverlay extends HTMLElement {
  #send(event) {
    const next = DOCK_HEALTH.states[this.#health]?.on?.[event];
    if (next) this.#health = next;
    return !!next;
  }
  // a report, said by name (the table reads literals)
  #heard(next) {
    switch (next) {
      case 'starting': return this.#send('starting');
      case 'ready': return this.#send('ready');
      case 'stopped': return this.#send('stopped');
      case 'broken': return this.#send('broken');
      case 'failed': return this.#send('failed');
      case 'lost': return this.#send('lost');
      default: return false;
    }
  }
  #alt = ALT_MODE.initial;
  #sendAlt(event) {
    const next = ALT_MODE.states[this.#alt]?.on?.[event];
    if (next) this.#alt = next;
    return !!next;
  }
  get #armed() { return this.#alt !== 'idle'; }
  get #sticky() { return this.#alt === 'sticky'; }
  get #byPointer() { return this.#alt === 'pointer'; }
  #xrayBy = XRAY_BY.initial;
  #sendXray(event) {
    const next = XRAY_BY.states[this.#xrayBy]?.on?.[event];
    if (next) this.#xrayBy = next;
    return !!next;
  }
  get #xrayByAlt() { return this.#xrayBy === 'alt'; }
  #retry = RETRY.initial;
  // the overlay's time on the page: +1 when it is taken off. An answer that lands after that is no one's
  #era = 0;
  // what the overlay starts while it is on the page (its frames and timers): taken off, they end
  #life = new Scope();
  #sendRetry(event) {
    const next = RETRY.states[this.#retry]?.on?.[event];
    if (next) this.#retry = next;
    return !!next;
  }
  #blueprint; #bp = { state: 'off', progress: null }; #marksCache = new WeakMap(); #traces = new Map();
  #root; #cache = new WeakMap(); #health = DOCK_HEALTH.initial; #healthTimer = 0; #foldTimer = 0; #startedAt = performance.now(); #readyAt = 0; #hover = null; #hoverTimer = 0; #frame = 0; #decisions = null; #decisionsLoading = null; #scales = new Map(); #ready = null;

  connectedCallback() {
    if (!this.#life.open) this.#life = new Scope();
    addEventListener('plumb:updated', this.#updated);
    // connected again after a move (a page that re-parents <html>'s children): the root it already has is drawn afresh;
    // attachShadow a second time throws (docs/invariants/overlay.md #5)
    this.#root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    this.#root.innerHTML = `<style>${tokensCss}${LANGUAGE_CSS}${GLYPH_CSS}${CHOICES_CSS}${css}${BLUEPRINT_CSS}${READY_CSS}${TEXT_EDIT_CSS}${STATES_ROW_CSS}${STOPS_CSS}${FAULTS_CSS}${HELP_CSS}${HISTORY_CSS}</style>
      <i class="tick" data-c="tl" hidden></i><i class="tick" data-c="tr" hidden></i><i class="tick" data-c="bl" hidden></i><i class="tick" data-c="br" hidden></i>
      <div class="tag" hidden aria-hidden="true"></div>
      <div class="dock" role="toolbar" aria-label="React Plumber" data-state="starting" data-enter>
        <span class="bob">${ICON.bob}</span><span class="say" aria-live="polite"></span>
        <button class="act retry" type="button" hidden title="${DOCK.retryTitle}">${DOCK.retryNow}</button>
        <button class="faults" type="button" aria-pressed="false" aria-label="${FAULTS_WORDS.button}" title="${FAULTS_WORDS.buttonTitle}">${FAULTS_ICON}</button>
        <button class="history" type="button" aria-pressed="false" aria-label="${DOCK.history}" title="${DOCK.historyTitle}">${HISTORY_ICON}</button>
        <button class="help" type="button" aria-pressed="false" aria-label="${DOCK.help}" title="${DOCK.helpTitle}">${HELP_ICON}</button>
        <button class="bp-toggle" type="button" aria-pressed="false" aria-label="Blueprint" title="${DOCK.blueprintTitle}">${DOCK.open}<kbd aria-hidden="true">B</kbd></button>
        <button class="pick" type="button" aria-pressed="false" aria-label="${DOCK.pick}" title="${DOCK.pickTitle}">${ICON.pick}</button>
      </div>
      <span class="announce" aria-live="polite" style="position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></span>`;
    this.#$('.pick').addEventListener('click', () => this.#armed && this.#sticky ? this.#disarm() : this.#arm('stick'));
    this.#$('.retry').addEventListener('click', () => this.#retryNow());
    this.#blueprint = new Blueprint(this, this.#root, {
      onState: state => this.#blueprintState(state),
      // the list (or a click blueprint took) picked an element: the X-ray shows it and holds it
      onSelect: el => { if (el) this.#xray?.hold(el); else this.#xray?.release(); },
      // a page read through proves the server is ready: the dock says so now, not at the next health poll
      onProgress: progress => { this.#bp.progress = progress; if (progress.total && progress.read === progress.total && this.#health === 'starting') this.#send('ready'); this.#dock(); if (progress.total && progress.read === progress.total) this.#announce(this.#blueprintSays()); },
      // craft: the engine measures the theme's tokens from the same decisions the choosers use (asked for on first use)
      theme: { decisions: () => { if (!this.#decisions) this.#scaleOf('spacing'); return this.#decisions; } },
    });
    this.#$('.bp-toggle').addEventListener('click', () => this.#toggleBlueprint());
    // What this setup costs the person, and its fixes (docs/briefs/readiness.md); shares the punch list's place above the dock.
    // Every gesture, and a word the first time each mode is used.
    this.#help = new Help(this.#root, { button: this.#$('.dock .help'), avoid: () => [this.#blueprint?.panelRect?.(), ...(this.#history?.occluders() ?? [])].filter(Boolean), quiet: () => this.hasAttribute('data-card') || this.hasAttribute('data-blueprint') || this.hasAttribute('data-shape'), opened: () => this.claim('help') }); // no tip over Blueprint's bar: Alt+B holds Alt, and the bar shows its own keys
    // Every write, undoable: a toast after each one, and the recent ones from the dock.
    this.#history = new History(this.#root, { button: this.#$('.dock .history'), host: { opened: () => this.claim('history'), announce: text => this.#announce(text), changed: () => this.#dock() } });
    // Words on the page, edited like a CMS: double-click, type, Enter (docs/briefs/text-editing.md).
    this.#states = new StatesRow(this.#root);
    // One request broken on purpose, and the page's answers recorded for sm fault (faults.js).
    this.#faults = new Faults(this.#root, { button: this.#$('.dock .faults'), host: { opened: () => this.claim('faults'), announce: text => this.#announce(text), shown: (up) => { this.toggleAttribute('data-request', up); if (!up) this.#fromBreak = false; },
      // it is one of Break it's stops: the tabs, the stops and the way out are the ones every tab has
      line: () => `${tabs('break', false)}${stopsHtml('request')}${closeButton()}`, says: stopSays,
      press: (e) => { const s = e.target.closest?.('.stop'); if (!s) return tabPress(e); if (s.dataset.toy !== 'request') { this.#fromBreak = false; this.#open('break'); if (s.dataset.toy) setToy(s.dataset.toy); } return true; } } });
    this.#ahead = new Ahead({ free: () => this.#tab === 'fix' && countOf('fix') != null && this.#owner() === 'idle', told: () => this.#blueprint?.retab() });
    this.#text = new TextEditor(this.#root, { editing: (on, rect) => { if (on) { this.claim('task'); this.#help.hint('words'); } this.#blueprint?.editing(on, rect); }, wrote: (result, text) => this.#history.wrote(result, text), heard: () => this.#history.resumed, announce: text => this.#announce(text), changed: () => this.#dock(),
      inBlueprint: () => !!this.#blueprint?.active, blueprint: () => setTimeout(() => this.#blueprint?.enter({ instant: true }), 120) });
    this.#ready = new Readiness(this.#root, { dock: this.#$('.dock'), onOpen: () => this.changed?.() });
    this.#life.frame(() => this.#life.frame(() => this.#$('.dock').removeAttribute('data-enter')));
    this.#poll();
    // which bottom corner the dock takes: checked when the view or the route changes, and every few seconds, since a
    // page can render a control into the corner at any time
    addEventListener('resize', this.#sideSoon);
    addEventListener('hashchange', this.#sideSoon);
    addEventListener('popstate', this.#sideSoon);
    this.#sideTimer = setInterval(this.#side, TIMING.side);
    this.#sideSoon();
    addEventListener('plumb:go', this.#go); addEventListener('plumb:found', this.#found); goTo.heard = true;
    addEventListener('keydown', this.#onKeyDown, true);
    addEventListener('keyup', this.#onKeyUp, true);
    addEventListener('blur', this.#disarm);
    addEventListener('dblclick', this.#onDblClick, true);
    addEventListener('pointerdown', this.#onDown, { capture: true, passive: true });
    // Alt on a pointer event is an Alt+click, keydown or not (Alt held since before the page loaded, a synthetic click)
    for (const type of ['pointermove', 'pointerdown', 'click']) addEventListener(type, this.#altSeen, true);
    this.#resume();
  }

  // A write can make the dev server reload the whole page (no fast refresh). The reading picks up where it was: the
  // same element, found by its place in the document and confirmed by its source file, with the write reported.
  async #resume() {
    if (/^plumb-/.test(window.name)) return; // a copy of the page Break it opened: what was saved is the page's own to take up
    // the X-ray, with what its Sync wrote, comes back after the write's reload (one written 30 s ago or less)
    try {
      const x = JSON.parse(sessionStorage.getItem('plumb:xray') ?? 'null');
      if (x && Date.now() - x.at < 30000) { sessionStorage.removeItem('plumb:xray'); this.#xrayResults = x.results ?? null; await new Promise(r => setTimeout(r, 120)); if (!this.#blueprint?.active) this.#wholePage(); }
    } catch {}
    // an undo the page went away in the middle of (a write the dev server reloads for, sometimes twice): Blueprint comes
    // back, and the fix panel goes on with what's left (fixpanel.js)
    try { const u = JSON.parse(sessionStorage.getItem('plumb:undoing') ?? 'null'); if ((u?.undo?.length || u?.group) && Date.now() - u.at < 30000) { await new Promise(r => setTimeout(r, 120)); if (!this.#blueprint?.active) this.#blueprint?.enter({ instant: true }); } } catch {}
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(RESUME) ?? 'null'); } catch { return; }
    if (!saved || Date.now() - saved.at > 15000) { this.forgetResume(); return; }
    // kept until this page has settled: a write the dev server reloads for twice (two files, or a write and its theme)
    // comes back said on the second page too, with its Undo
    this.#forgetWhenSettled(saved.at);
    await new Promise(r => setTimeout(r, 120)); // let the app render first
    // an element card that was open comes back open on its element
    if (saved.blueprint) this.#blueprint?.enter({ instant: true, scope: scopeOf(saved.scope), card: !!saved.card });
    // the page went before the write's answer came back (the dev server reloaded for it first): its undo handles are the
    // server's writes since it was remembered
    // a traced write knows its own step: what it wrote is that group's changes in the trace, never the writes that
    // happened to land near the same time (a theme write's reload can arrive after the next action is remembered)
    if (saved.fix && !saved.undo?.length && saved.group) {
      const t = await request('trace', { group: saved.group }).catch(() => null);
      saved.undo = (t?.changes ?? []).filter((c) => c.state === 'live').map(({ id, file, label }) => ({ change: id, file, label }));
      saved.pending = false;
      try { sessionStorage.setItem(RESUME, JSON.stringify(saved)); } catch {}
    }
    if (saved.fix && saved.pending && !saved.undo?.length) {
      const since = saved.at - 250, h = await request('history', {}).catch(() => null);
      const writes = (h?.writes ?? []).filter((w) => Date.parse(w.at) >= since && !w.stale).reverse().map(({ id, file, label }) => ({ id, file, label }));
      if (writes.length) { saved.undo = writes; saved.pending = false; try { sessionStorage.setItem(RESUME, JSON.stringify(saved)); } catch {} }
    }
    // back in Blueprint, the panel says it; left before the write landed, History does, with its Undo
    // One voice after a reload. A sentence that is History's to say (a step's undo) is said by the panel only when
    // the reload cut the server's answer off before History heard it; when History has it, the panel stays quiet
    if (saved.fix && saved.blueprint && !(saved.history && this.#history?.resumed)) this.#blueprint?.resumed?.(saved.fix, saved.undo ?? [], saved.place ?? null, saved.group ?? null);
    // said either way; with nothing to undo (an undo itself) it is said with no Undo button (U52)
    else if (saved.fix && (saved.undo?.length || saved.group || !saved.pending)) this.#history?.wrote({ undo: saved.undo ?? [], trace: { group: saved.group ?? null } }, saved.fix);
    // the old reading card is retired: a write never comes back as a card pinned to its element
  }

  // The resume record is let go once the page it came back to is read and has stayed for a moment (another reload in that
  // time finds it still there). A newer write's record is never this one's to drop.
  #forgetWhenSettled(at) {
    const QUIET = 2500, since = performance.now();
    let readAt = 0;
    const check = () => {
      if (!this.isConnected) return;
      let now = null;
      try { now = JSON.parse(sessionStorage.getItem(RESUME) ?? 'null'); } catch {}
      if (now?.at !== at) return;
      const p = this.#bp.progress, read = !this.#blueprint?.active || !!p && (p.done ?? (!!p.total && p.read === p.total));
      if (read && !readAt) readAt = performance.now();
      if (!read) readAt = 0;
      if (readAt && performance.now() - readAt >= QUIET && performance.now() - since >= QUIET) return this.forgetResume();
      if (Date.now() - at > 15000) return this.forgetResume();
      this.#life.timeout(check, 250);
    };
    this.#life.timeout(check, 250);
  }

  disconnectedCallback() {
    this.#era++;
    removeEventListener('plumb:updated', this.#updated);
    this.#blueprint?.destroy();
    this.#ready?.destroy();
    this.#text?.destroy();
    this.#states?.destroy();
    this.#faults?.destroy();
    this.#history?.destroy();
    this.#disarm();
    removeEventListener('plumb:go', this.#go); removeEventListener('plumb:found', this.#found); goTo.heard = false; this.#ahead?.destroy(); this.#ahead = null;
    removeEventListener('keydown', this.#onKeyDown, true);
    removeEventListener('keyup', this.#onKeyUp, true);
    removeEventListener('blur', this.#disarm);
    removeEventListener('dblclick', this.#onDblClick, true);
    removeEventListener('pointerdown', this.#onDown, { capture: true });
    for (const type of ['pointermove', 'pointerdown', 'click']) removeEventListener(type, this.#altSeen, true);
    clearTimeout(this.#healthTimer); clearTimeout(this.#foldTimer);
    removeEventListener('resize', this.#sideSoon);
    removeEventListener('hashchange', this.#sideSoon);
    removeEventListener('popstate', this.#sideSoon);
    clearInterval(this.#sideTimer); clearTimeout(this.#sideSoonTimer);
    this.#life.end();
  }

  // Where along the bottom the dock sits: the end corner, unless the page has something to press under it; then the
  // start corner, then the middle, whichever has nothing to press under it, else whichever has least. Read only: a
  // 3×2 grid of points over the dock's box at each place, through the overlay.
  #sideTimer = 0; #sideSoonTimer = 0;
  #sideSoon = () => { clearTimeout(this.#sideSoonTimer); this.#sideSoonTimer = setTimeout(this.#side, 200); };
  #side = () => {
    const dock = this.#$('.dock');
    if (!dock?.isConnected) return;
    const r = dock.getBoundingClientRect(), inset = 16, pad = 4;
    if (!r.width) return;
    const press = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"], [role="switch"], [contenteditable=""], [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
    const hits = (left) => {
      let n = 0;
      for (const fx of [0, 0.5, 1]) for (const fy of [0, 1]) {
        const x = left - pad + (r.width + 2 * pad) * fx, y = innerHeight - inset - r.height - pad + (r.height + 2 * pad) * fy;
        const under = document.elementsFromPoint(Math.min(innerWidth - 1, Math.max(0, x)), Math.min(innerHeight - 1, Math.max(0, y))).find(e => !e.closest('plumb-overlay'));
        if (under?.closest(press)) n++;
      }
      return n;
    };
    const places = [[null, innerWidth - inset - r.width], ['start', inset], ['center', (innerWidth - r.width) / 2]].map(([side, left]) => [side, hits(left)]);
    const want = (places.find(([, n]) => n === 0) ?? places.reduce((best, p) => (p[1] < best[1] ? p : best)))[0];
    if (want !== this.getAttribute('data-side')) want ? this.setAttribute('data-side', want) : this.removeAttribute('data-side');
  };

  #toggleBlueprint(options) {
    this.#ready?.dismiss();
    this.#blueprint.toggle(options);
  }
  // ── THE X-RAY (Alt+B) ─────────────────────────────────────
  // The element under the pointer, drawn on and said beside it, changed in place (xray-live.js, the same piece the
  // design site's X-ray page runs). This adapter tells it what your page is: names from your components, places from
  // the stamps, your theme's steps, and writes through the engine (the class showing now, variants.js; located in your
  // code, locate.js; written by the server's swaps, one Undo group per change).
  #xray = null; #xrayResults = null;
  // the X-ray pinned by an Alt-click outside Blueprint: up until a plain click on the page (not on plumber) or Esc
  #xrayPinOff = null;
  #xrayGone = null; // ends what the X-ray listens for while it is up
  #pinXray() {
    this.#xrayPinOff?.();
    const done = () => { this.#xrayPinOff?.(); if (this.#xray && !this.#blueprint?.active && !this.#armed) this.#toggleXray(); };
    const down = (e) => { if (e.altKey || this.#ours(e) || this.#xray?.pending) return; done(); };
    // an Esc already taken (Put back, a list closing) is that one's: the first Esc puts the changes back, a second one
    // closes the card. Both used to happen on one press, whichever listener heard it first
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !this.#xray?.pending && !this.#typing(e)) done(); };
    addEventListener('pointerdown', down, true); addEventListener('keydown', key, true);
    this.#xrayPinOff = () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); this.#xrayPinOff = null; };
  } // results said again after a write's reload
  #barSeen = null; // the bar the X-ray card keeps clear of, watched while the X-ray is on
  #toggleXray() {
    if (this.#xray) { this.#xrayPinOff?.(); this.#xrayGone?.abort(); this.#barSeen?.disconnect(); this.#barSeen = null; this.#xray.destroy(); this.#xray = null; this.#root.querySelector('.xr-host')?.remove(); this.removeAttribute('data-xray'); return; }
    this.#ready?.dismiss();
    this.setAttribute('data-xray', '');
    if (!this.#root.querySelector('style[data-xray]')) {
      const t = document.createElement('template');
      t.innerHTML = `<style data-xray>${XRAY_CSS}${PICKER_CSS}${XRAY_LIVE_CSS}
      .xr-host { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; font-family: var(--pl-sans); color: var(--pl-text-primary); }
      .xr-host :is(.xr-list, .xr-note, .xr-card[data-reach]) { pointer-events: auto; }
      /* the X-ray in place of the heat: blueprint's marks keep their places (a click still picks), drawn no more; the
         selection's old box drawing gives way to the X-ray's */
      :host([data-xray]) .bp .heat { opacity: 0 !important; }
      :host([data-xray]) .sel .bm { display: none; }
      /* held Alt: the X-ray's card says the element, so the old name tag and corner ticks step aside */
      :host([data-xray][data-armed]:not([data-walking])) :is(.tag, .tick[data-c]) { display: none !important; }
      /* walking the tree: the card steps aside; the corners glide level to level and the tag says the path */
      .wbox { position: fixed; left: 0; top: 0; z-index: 2147482999; pointer-events: none; box-sizing: border-box; border: 1.5px solid var(--pl-sky); background: color-mix(in oklab, var(--pl-sky) 7%, transparent);
        box-shadow: 0 0 0 4px color-mix(in oklab, var(--pl-sky) 14%, transparent); opacity: 0; transition: transform 380ms var(--pl-spring), width 380ms var(--pl-spring), height 380ms var(--pl-spring), border-radius 380ms var(--pl-spring), opacity 160ms ease-out; }
      .wbox[data-on] { opacity: 1; }
      @media (prefers-reduced-motion: reduce) { .wbox { transition: opacity 120ms linear; } }
      /* one pill by the pointer: a note's pill (blueprint-marks) outranks the part's */
      :host([data-hinting]) .xr-say { display: none; }
      /* the card grown from the pill: the pill is inside it now */
      :host([data-grown]) :is(.bp-hint, .xr-say), :host([data-noting]) :is(.bp-hint, .xr-say) { opacity: 0 !important; transition: opacity 120ms; }</style>${TOY_DEFS}`;
      this.#root.append(t.content);
    }
    const host = document.createElement('div'); host.className = 'xr-host';
    this.#root.append(host);
    // your theme's steps; where it names none, Tailwind's own (its spacing multiplier, its type and corner steps), as a
    // page on Tailwind's defaults is written in them
    const rootPx = (v) => { const n = parseFloat(v); return /rem$/.test(v.trim()) ? n * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) : n; };
    const BUILT = { type: [[12, 'xs'], [14, 'sm'], [16, 'base'], [18, 'lg'], [20, 'xl'], [24, '2xl'], [30, '3xl'], [36, '4xl'], [48, '5xl']],
      radius: [[2, 'xs'], [4, 'sm'], [6, 'md'], [8, 'lg'], [12, 'xl'], [16, '2xl'], [24, '3xl'], [32, '4xl'], [9999, 'full']] };
    const MULTIPLES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96];
    const steps = (f) => {
      const own = this.#scaleOf(f === 'size' ? 'spacing' : f).map((t) => [t.px, t.short]);
      if (own.length) return own;
      if (f === 'spacing' || f === 'size') { const base = rootPx(getComputedStyle(document.documentElement).getPropertyValue('--spacing') || '0.25rem') || 4; return MULTIPLES.map((n) => [n * base, String(n)]); }
      return BUILT[f] ?? [];
    };
    // An element with no stamp (React 17/18 drawing through styled components, a library's element) still has a line:
    // the one plumber finds for a click. Asked once per element, then the card is drawn again with it. Twenty's cards
    // said "not tied to a line yet" for good, though every element on the page had its line (2026-11-29). An edit
    // plumber applies can move lines, so the answers are dropped then.
    let located = new WeakMap();
    this.#xrayGone = new AbortController();
    addEventListener('plumb:applied', () => { located = new WeakMap(); }, { signal: this.#xrayGone.signal });
    const where = (el) => {
      const p = placeOf(el);
      if (p) { const m = /^(.*):(\d+):\d+$/.exec(p); return m ? `${m[1]}:${m[2]}` : p; }
      if (!el?.isConnected) return null;
      if (!located.has(el)) {
        const asked = located; asked.set(el, null);
        locate(el).then((at) => { if (at?.file && at.line && located === asked) { asked.set(el, `${at.file}:${at.line}`); this.#xray?.redraw?.(el); } }, () => {});
      }
      return located.get(el);
    };
    const nameOf = (el) => componentOf(el) ?? el.localName;
    const self = this;
    this.#xray = mountXray({
      container: host, events: window, root: this.#root, contextStop: document.body, watch: document.body,
      clicks: false, keys: false, dropPreviewOnWrite: true, cursorOn: document.documentElement,
      // a note's actions in the card: its words edited in place (text-edit.js), or kept as they are (the bar asks why)
      editWords: (el) => { const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.data.trim()); if (node) this.#blueprint?.through(() => this.#text.start(node, node.data.length)) ?? this.#text.start(node, node.data.length); },
      keepNote: (el, rule) => this.#blueprint?.keepNote(el, rule),
      // a note for the person's agent, kept in the project for `plumber fix --notes`
      saveNote: (note) => post('note', note),
      noteOf: (el) => this.#blueprint?.noteOf(el) ?? null,
      // every note on an element, for the pinned card: its reading's marks (your tokens, the craft rules), by concern
      notesOf: async (el) => {
        const state = await this.read(el);
        const seen = new Set(), order = [...CONCERNS.map((c) => c.id).filter((c) => c !== 'system'), 'system']; // what you can act on first; your-theme notes last
        return (state?.marks ?? []).map((m) => ({ ...noteOfMark(m), concern: concernOf(m) }))
          .filter((n) => n.name && !seen.has(n.rule + n.name) && seen.add(n.rule + n.name))
          .map((n) => ({ ...n, concernName: CONCERNS.find((c) => c.id === n.concern)?.short ?? '' }))
          .sort((a, b) => order.indexOf(a.concern) - order.indexOf(b.concern));
      },
      // a card open in blueprint (an Alt+click, an element read alone, words being edited) is what's in hand: the X-ray steps aside
      // one owner of the screen (#owner): the X-ray shows only when nothing else is open or running
      paused: () => self.#owner() !== 'idle' || self.hasAttribute('data-walking'),
      // the card's room is the page above Plumber's own bar: it never sits on the fix panel or the dock (a card placed
      // over the panel took the click meant for its Undo)
      // The bar can change after the card is placed (the fix panel is rebuilt when a write lands, and comes back taller):
      // whatever the room was measured against is watched, and the card is placed again when it changes size
      room: () => {
        let bottom = innerHeight - 12;
        self.#barSeen ??= new ResizeObserver(() => self.#xray?.follow());
        for (const el of self.#root.querySelectorAll('.fx, .dock')) { self.#barSeen.observe(el); const r = el.getBoundingClientRect(); if (r.height && r.top > 220 && el.checkVisibility?.() !== false) bottom = Math.min(bottom, r.top - 8); }
        return { left: 12, top: 12, right: innerWidth - 12, bottom };
      },
      // the page's element under the pointer: through blueprint's glass and marks, never the overlay's own panels
      // plumber's own pieces: the bar, its lists, the choice beside a fix, the dock, the pills and cards. Blueprint's bar
      // lives inside its layer, which the page is read through, so the X-ray looked through the bar to the page under it
      ours: (e) => e.composedPath().some((n) => n.matches?.('.fx, .fx-pop, .dock, .bp-hint, .xr-note, .xr-list, .tx-toast, .rd, .rd-callout, .lay-h, .st-row, .fl-bar, .fl-strip, .fl-pop, .fl-pin, .fl-why')),
      // the component the X-ray is on: its states, in a row beside it (states-row.js)
      shown: (el) => this.#states?.follow(el),
      partAt: (e) => {
        const first = e.composedPath()[0];
        if (e.composedPath().includes(self) && !first?.closest?.('.glass, .bp')) return null;
        // a pin stands for its element: pointing at it reads that element, not what lies under the pin (U8)
        const pin = first?.closest?.('.cpin');
        if (pin) return self.#blueprint?.zoneEl(pin.dataset.id) ?? null;
        const hit = () => document.elementFromPoint(e.clientX, e.clientY);
        const el = reachable(self.#blueprint?.active ? self.#blueprint.through(hit) : hit());
        return el && el !== self && el !== document.documentElement && el !== document.body ? el : null;
      },
      name: (el) => [nameOf(el), where(el)],
      key: (el) => placeOf(el),
      all: (k) => [...document.querySelectorAll(atPlace(k))],
      component: () => null,
      // where the part's class is written (the class showing now, else where one would be added), and every element on
      // the page that one written line draws. Several from one line change together: one of them alone would need a
      // condition in your code, so 'just this one' is offered only when the line draws one element
      scopeInfo: async (el, prop) => {
        // where the value comes from, proven on the page (style-systems.js): a rule in your stylesheet reaches every
        // element it styles, so that is the scope, said with the rule and its file
        await loadProperties(request);
        const e = evidenceFor(el, prop);
        if ([...routeStyles([{ id: 0, prop, value: '', els: [el] }]).keys()][0]?.id === 'rule') {
          const file = e.file ?? (e.bundle ? await fileOfBundled(e).catch(() => null) : null);
          if (file) {
            let mates = [el]; try { mates = [...new Set([el, ...document.querySelectorAll(e.selector)])]; } catch { /* the selector the browser gave is one it matches */ }
            const short = file.split('/').pop();
            // the server's read of the place: the value as written, and the hash a Sync sends back
            const place = await post('style-place', { prop, evidence: { file, selector: e.selector, ...(e.media ? { media: e.media } : {}) } }).catch(() => null);
            if (place) placeRead(el, prop, place);
            return { scopes: mates.length > 1 ? ['page'] : ['one'], mates, where: `${authored(e.selector, short)} in ${short}${e.media ? ` under ${e.media}` : ''}`, rule: true };
          }
        }
        const side = /^(padding|margin)-(\w)/.exec(prop), L = side?.[1][0];
        const PRE = side ? [`${L}${side[2]}`, `${L}${/^[tb]/.test(side[2]) ? 'y' : 'x'}`, L] : { gap: ['gap'], 'border-radius': ['rounded'], width: ['w'], height: ['h'], 'font-size': ['text'] }[prop] ?? [];
        const cls = PRE.map((p) => utility(el, p)).find(Boolean);
        const site = await classSiteOf(el, cls ? [cls] : []);
        if (!site || site.refused || !site.file) return null;
        const mates = [el, ...siteMatesOf(el, site)];
        return { scopes: mates.length > 1 ? ['page'] : ['one'], mates, where: `${site.file}:${site.at ?? site.line}` };
      },
      tokenOf: (f, n) => steps(f).find(([px]) => Math.abs(px - n) <= 0.5)?.[1] ?? null,
      scale: steps,
      // your shadow tokens and the moves on offer, read and written by the recipe engine, the route the element card used
      recipes: { shadow: { read: readShadow }, motion: { read: readMotion }, layout: { read: readLayout, show: showLayout, lines: layoutLines, step: stepColumns, name: columnsName,
        words: { columns: FIX.card.columns, next: FIX.card.nextTrack, add: FIX.card.addColumn, remove: FIX.card.removeColumn },
        dragged: (fn) => layoutHost(this.#root, fn) } },
      isPage: (r) => !r.target.closest?.('plumb-overlay'),
      // Sync: each change written where the element's value comes from, by the style system that owns it
      // (style-systems.js: a utility class on the element, a rule in your stylesheet, else a class added); one Undo
      // group per change
      write: async (groups) => {
        const group = () => `xray.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        // a write may reload the page: what it wrote is kept so the X-ray can say it when the page is back
        const keepFor = (list) => (state) => { try { const x = JSON.parse(sessionStorage.getItem('plumb:xray') ?? 'null') ?? { results: [] }; x.at = Date.now(); x.results = [...(x.results ?? []).filter((r) => !list.some((g) => g.id === r.id)), ...list.map((g) => ({ id: g.id, name: g.name, prop: g.prop, keys: g.keys, ...state }))]; sessionStorage.setItem('plumb:xray', JSON.stringify(x)); } catch { /* storage may be off */ } };
        // one write per element and scope, per system: two writes to one line would trip over each other
        await loadProperties(request);
        const byPart = new Map();
        for (const g of groups.filter((g) => !g.pick)) { const k = `${g.part}|${g.scope}`; (byPart.get(k) ?? byPart.set(k, []).get(k)).push(g); }
        const out = [];
        for (const list of byPart.values()) {
          for (const [system, changes] of routeStyles(list)) {
            out.push(...await system.write(changes, { post, request, group, keep: keepFor(changes) }));
          }
        }
        // a shadow or a motion goes through the recipe engine, after the classes: it reads the file as they left it
        for (const g of groups.filter((g) => g.pick)) out.push(await writeRecipe(g, { group, keep: keepFor([g]) }));
        return out;
      },
      undo: (r) => post('undo-group', { group: r.group }),
    });
    if (this.#xrayResults?.length) { this.#xray.showResults(this.#xrayResults); this.#xrayResults = null; }
  }
  // Alt+B: the whole page; while one element is read (an Alt+click), the reading widens to the page
  // The shape view (shape/onpage.js), opened in this window. The view keeps its own state; the widget only holds it and
  // steps the dock aside while it is open. A second Alt+D while it is opening closes it.
  // The view's code is fetched the first time it is asked for, so an app whose dev server serves only the overlay's
  // own folder still gets a working overlay; only the view would be missing there.
  #shape = null;
  // ── ONE BAR, THREE TABS (surface.js) ──────────────────────
  // Which tab is open is worked out from the pieces themselves, never kept beside them. Opening one closes the others
  // first; the bar that comes starts where the one that went was, so a person sees one bar change
  get #tab() { return this.#faults?.open ? 'request' : breakBar() ? 'break' : this.#shape ? 'shape' : this.#blueprint?.active ? 'fix' : null; }
  get #bar() { return breakBar() ?? this.#shape?.bar ?? this.#faults?.bar ?? (this.#blueprint?.active ? this.#root.querySelector('.fx:not(.fx-on)') : null); }
  #go = (event) => this.#open(typeof event === 'string' ? event : event.detail);
  #open(id) {
    const now = this.#tab;
    this.#asked = null;
    if (now === id) return;
    leaving(this.#bar);
    this.#disarm(); this.#closePanels();
    if (now === 'break') hideBreakIt();
    if (now === 'shape') this.#closeShape();
    if (id && id !== 'request') this.#faults?.leave(); // a fault that waits is let go: one bar
    if (now === 'fix') this.#toggleBlueprint(); // leaves by its own way out; what comes does not wait for it
    if (id === 'fix') { this.#wholePage(); this.#life.frame(() => this.#life.frame(() => { if (this.#tab === 'fix') arriving(this.#bar); })); }
    else if (id === 'shape') this.#toggleShape();
    else if (id === 'break') { this.claim('break'); showBreakIt(); }
    else if (id === 'request') { this.#fromBreak = now === 'break'; this.#faults.toggle(true); arriving(this.#faults.bar); }
  }
  #fromBreak = false; // breaking a request was opened from Break it: Esc goes back there
  // another tab learnt how many things it has: the tabs on show say so
  #found = (event) => {
    this.#shape?.retab(); this.#faults?.retab();
    this.#blueprint?.retab();
    if (event.detail === 'fix') this.#ahead?.wake();
  };
  #ahead = null;
  shapeFirst() { return this.#ahead?.first ?? null; }
  #asked = null; // the last tab asked for: Shape's code takes a moment to come, and another may be asked for meanwhile
  async #toggleShape() {
    if (this.#shape) { this.#closeShape(); return; }
    const era = this.#era, asked = (this.#asked = {});
    let made; try { made = await import('./shape/onpage.js'); } catch { made = null; }
    if (era !== this.#era || this.#shape || asked !== this.#asked) return;
    if (!made) { this.#announce('The page’s shape needs plumber’s dev server restarted after this update.'); return; }
    if (this.#blueprint?.active) this.#toggleBlueprint();
    this.claim('shape'); // one owner of the screen: the other panels close and the X-ray goes
    const view = made.shapeViewWith(window, { tokensCss, surface: { tabs, keep: keepFocus, css: TABS_CSS, toy: toyOf, press: tabPress, scheme: () => (groundIsDark() ? 'dark' : 'light'), found: (n) => found('shape', n) }, onClose: () => { if (this.#shape === view) { this.#shape = null; this.removeAttribute('data-shape'); } } });
    this.#shape = view; this.setAttribute('data-shape', '');
    view.open().then(() => { if (this.#shape === view) arriving(view.bar); });
  }
  #closeShape() { const view = this.#shape; if (!view) return; this.#shape = null; this.removeAttribute('data-shape'); view.close(); }

  #wholePage() {
    if (!this.#blueprint?.scope) return this.#toggleBlueprint();
    this.#ready?.dismiss();
    this.#blueprint.widen();
  }

  // What blueprint mode needs from the widget: Plumb's findings for an element (not the card's edits and text, and
  // never in the card's cache), the server's health, the pinned element, and where the card and dock sit.
  // how many times each stamped site was read: the tests prove a list's rows share one reading
  #readCounts = new Map();
  readsFor(stamp) { return this.#readCounts.get(stamp) ?? 0; }
  readMarks(element, fresh = false, { computed = true } = {}) {
    if (!fresh && this.#marksCache.has(element)) return this.#marksCache.get(element);
    const stamp = placeOf(element);
    if (stamp) this.#readCounts.set(stamp, this.#readCounts.get(stamp) + 1 || 1);
    const era = this.#era;
    const promise = (async () => {
      const found = await locate(element, { explain: true, batch: true });
      if (!found?.file) return { status: 'unplaced', outsideSource: found?.reason === 'resolve-refusal' && !!found.detail?.file, file: found?.detail?.file };
      if (era !== this.#era) return { status: 'error' };
      this.#learnSource(element, found);
      return this.#readAt(found, element, { want: 'marks', computed, batch: true });
    })().catch(error => ({ status: error?.starting ? 'starting' : 'error' }));
    // an answer that still needs its classes traced is not the element's reading yet
    promise.then(state => { if (state?.computed && this.#marksCache.get(element) === promise) this.#marksCache.delete(element); });
    this.#marksCache.set(element, promise);
    promise.then(state => { if (state.status !== 'ready' && this.#marksCache.get(element) === promise) this.#marksCache.delete(element); });
    return promise;
  }
  // The page's code (blueprint-reader.js, docs/briefs/count-from-code.md): every finding at the places in the files
  // the page renders (POST places), each file's marks built the way an element's are. A file may be asked for by its
  // stamp's name (from the repository root) or by the name the page answers gave (from the project root); the server
  // answers each file once, by the project name, and that name is kept: it is the one every element's `file` carries,
  // so a place from the code and the same place rendered are one place. null where there is no server for it (the
  // docs replay): the reader counts from the rendered elements alone there.
  async readCode(files) {
    if (!files.length) return [];
    let answer;
    try { answer = await post('places', { files }); }
    catch (error) { if (error?.status === 404 || error?.status === 405) return null; throw error?.status === 503 ? Object.assign(error, { starting: true }) : error; }
    return (answer?.files ?? []).map((entry) => {
      const file = entry.file;
      const location = { file, line: 1, column: 1, tag: null, via: 'code', chain: [], index: 0 };
      const r = reading(location, { findings: entry.findings ?? [], declarations: entry.declarations ?? [] }, undefined);
      return { file, hash: entry.hash, marks: r.marks.filter((m) => m.ledger !== 'exception') };
    });
  }
  // The whole page at once (blueprint-reader.js): every stamped element's reading from one POST page, the same reading
  // readMarks builds element by element. Elements that share a stamp and classes share one answer. An element whose
  // classes are passed in by the code that uses its component comes back `caller`: the reader reads it per element.
  async readPage(entries) {
    const keyOf = (e) => `${e.stamp}\0${e.tag}\0${e.classes ?? ''}`;
    const unique = new Map();
    for (const e of entries) if (!unique.has(keyOf(e))) unique.set(keyOf(e), { stamp: e.stamp, tag: e.tag, ...(e.classes ? { classes: e.classes } : {}) });
    let answer;
    try { answer = await post('page', { items: [...unique.values()] }); }
    catch (error) { throw error?.status === 503 ? Object.assign(error, { starting: true }) : error; }
    const keys = [...unique.keys()];
    const byKey = new Map(keys.map((key, i) => [key, answer?.items?.[i]]));
    return entries.map((e) => this.#pageState(e.el, byKey.get(keyOf(e))));
  }
  #pageState(element, entry) {
    if (!entry || entry.status !== 'ready') return { status: 'unplaced', outsideSource: entry?.outsideSource === true, file: entry?.file };
    const at = { file: entry.file, line: entry.line, column: entry.column, component: entry.component ?? null, ...(entry.usage ? { usage: true } : {}) };
    const location = { ...at, tag: element.localName, via: entry.usage ? 'stamp-usage' : 'stamp', chain: [at], index: 0, partial: !entry.usage };
    this.#learnSource(element, location);
    if (entry.traced?.classes) {
      const r = this.#computedReading(location, entry.traced);
      if (!r.traced.attributed && r.traced.unattributed) return { status: 'caller' };
      return { status: 'ready', ...r, perElement: true };
    }
    if (entry.traced?.status === 'pending') return { status: 'pending' };
    return { status: 'ready', ...reading(location, entry.site, undefined) };
  }
  // craft: what the source says about an element (its component, library, handlers), for the rules that judge by it
  // (touch handling, a tooltip provider's delays). Asked only for the elements those rules can judge; when answers
  // land, the elements whose rules asked about them are judged again (not the page).
  // One structure read per source position per file revision (#structures, dropped with the other caches on a hot
  // update): a list's rows and every re-render of an element share it; each element still gets the answer applied.
  #sourced = new WeakSet(); #structures = new Map(); #resourced = 0; #landed = new Set(); #asking = 0;
  // told once for everything that landed, when nothing is still being asked: a page's questions go out together and
  // come back in a few answers, and each telling reports and redraws the page
  #tellSourced() {
    clearTimeout(this.#resourced);
    if (this.#asking || !this.#landed.size) return;
    this.#resourced = setTimeout(() => { if (this.#asking) return; const els = [...this.#landed]; this.#landed.clear(); this.#blueprint?.sourced(els); }, 120);
  }
  #learnSource(element, found) {
    if (this.#sourced.has(element) || !Number.isFinite(found.line)) return;
    const candidate = element.matches?.('[role="button"], [data-state], [aria-haspopup]')
      || (!element.matches?.('button, a[href], input, select, textarea, summary, label, option') && getComputedStyle(element).cursor === 'pointer');
    if (!candidate) return;
    this.#sourced.add(element);
    const era = this.#era;
    const key = `${found.file}:${found.line}:${found.column}`;
    let structure = this.#structures.get(key);
    if (!structure) {
      this.#asking++;
      structure = request('structure', { file: found.file, line: found.line, column: found.column }, { batch: true }).catch(() => null).finally(() => { if (era !== this.#era) return; this.#asking--; this.#tellSourced(); });
      this.#structures.set(key, structure);
      structure.then((s) => { if (!s || s.error) this.#structures.delete(key); });
    }
    structure.then((s) => {
      if (era !== this.#era || !s || s.error) return;
      setSource(element, s);
      this.#landed.add(element);
      this.#tellSourced();
    });
  }
  // a source question still out, or landed and not yet told (Blueprint's reader waits for it before a page is read)
  get asking() { return this.#asking + this.#landed.size; }
  get health() { return this.#health; }
  get blueprintReader() { return this.#blueprint; } // the headless craft run (craft-run.js)
  get progress() { return this.#bp.progress; }
  // the places Blueprint counted last (blueprint-reader.js): one row per class site in the page's code, with how many elements render it
  #places = []; #problems = [];
  placesRead(places, problems = []) { this.#places = places; this.#problems = problems; }
  get places() { return this.#places; }
  // the problems it counted: one key per (place, cause), the number the dock and the fix panel's line say
  get problems() { return this.#problems; }
  occluders() {
    return [...['.w:not([hidden]) .card', '.dock'].map(sel => this.#root.querySelector(sel)).filter(Boolean).map(el => el.getBoundingClientRect()), ...[this.#blueprint?.panelRect?.()].filter(Boolean), ...(this.#help?.occluders() ?? []), ...(this.#history?.occluders() ?? []), ...(this.#faults?.occluders() ?? []), ...[this.#ready?.rect()].filter(Boolean)];
  }
  // What the blueprint needs: a mark puts its cause in hand; the dock redrawn; caches dropped after a write.
  // a pin, a label or a panel row: with blueprint on, the element is selected and the fix is taken on it (select.js)
  choose(element, mark, id, options) { if (this.#blueprint?.active) return this.#blueprint.choose(element, mark, options?.group); this.#blueprint?.enterAt(element); }
  fixState() { return null; }
  changed() { this.#dock(); this.#blueprint?.refresh(); }
  wrote(result, text) { this.#history?.wrote(result, text); }
  ordered() {}
  #updated = () => { this.forget(); outdated(); this.#ahead?.wake(); };
  forget() { this.#cache = new WeakMap(); this.#marksCache = new WeakMap(); this.#traces = new Map(); this.#structures = new Map(); forgetResolved(); }
  announce(text) { this.#announce(text); }
  // A write can make the dev server reload the whole page: blueprint comes back on, with the write reported.
  // Remembered before it is written (no undo given: pending) and again once it is (its undo handles).
  // the Blueprint bar's tools are the dock's (the dock steps aside while Blueprint is on): pressed through it, so each keeps
  // its one behaviour; and the setup steps left, with the card that fixes them
  tool(name) { this.#$(`.dock .${name}`)?.click(); }
  setupLeft() { return this.#ready?.left ?? 0; }
  // a fix put in hand: the X-ray's card and drawing go at once (it would otherwise wait for the next pointer move)
  xrayAside() { this.#xray?.hide(); }

  // ── ONE OWNER OF THE SCREEN ───────────────────────────────
  // (owner, 2026-11-20: "when the clean up is running why the xray keep hindering… the help pop up remaining open")
  // What has the screen now, worked out from the pieces themselves, never kept apart from them:
  //   task   Fix holding a place, Clean up running, words being edited, an element's card open or read alone
  //   panel  Help, History, Blueprint's menus (the concern list, ···)
  //   idle   nothing: the X-ray may show (Alt held; in Blueprint, hover too)
  // A task starting closes every pop-up; a pop-up opening closes the others. The X-ray steps aside for both.
  #owner() {
    const bp = this.#blueprint;
    if (bp?.fixing || bp?.cleaning || bp?.scope || bp?.cardOpen || this.#text?.editing) return 'task';
    if (this.#help?.open || this.#history?.open || this.#faults?.open || bp?.menuOpen) return 'panel';
    return 'idle';
  }
  #closePanels(keep = null) {
    if (keep !== 'help' && this.#help?.open) this.#help.toggle(false);
    if (keep !== 'history' && this.#history?.open) this.#history.toggle(false);
    if (keep !== 'faults' && this.#faults?.open) this.#faults.toggle(false);
    if (keep !== 'menu') this.#blueprint?.closeMenu?.();
  }
  // a task began: pop-ups close and the X-ray goes; a pop-up opened: the others close and the X-ray goes
  claim(kind) { if (kind === 'task') this.#closePanels(); else this.#closePanels(kind); this.#xray?.hide(); }
  openSetup() { this.#ready?.toggle(true); }
  remember(text, undo, place = null, group = null, extra = {}) { try { sessionStorage.setItem(RESUME, JSON.stringify({ ...extra, at: Date.now(), blueprint: !!this.#blueprint?.active, fix: text, undo: undo ?? [], group, pending: undo === undefined, place, scope: scopeKey(this.#blueprint?.scope), card: !!this.#blueprint?.carding })); } catch {} }
  forgetResume() { try { sessionStorage.removeItem(RESUME); } catch {} }
  #resumeOutside() { try { const saved = JSON.parse(sessionStorage.getItem(RESUME) ?? 'null'); if (saved?.blueprint) sessionStorage.setItem(RESUME, JSON.stringify({ ...saved, blueprint: false, card: false, scope: null })); } catch {} }

  #blueprintState(state) {
    if (state === 'refused') return this.#announce('Blueprint waits until React Plumber is running.');
    this.#bp.state = state;
    // left by the person while a write is out: the page a reload brings back stays out of Blueprint, and the write is
    // History's to say (fixpanel-spec.md, rule 4)
    if (state === 'leaving') this.#resumeOutside();
    // the X-ray is blueprint's way of showing an element (Alt+B), for the whole page; it leaves with it
    if ((state === 'leaving' || state === 'off') && this.#xray) this.#toggleXray();
    if (state === 'on' && !this.#xray && !this.#blueprint?.scope) this.#toggleXray();
    if (state === 'on') this.#sendXray('taken');
    if (state === 'entering') this.#bp.progress = null;
    // blueprint is the person's own page, dimmed: the overlay's cards keep the scheme they have everywhere else
    // one owner of the screen: the setup callout steps aside for Blueprint; the hint only when no card is open (the card
    // is what to work in)
    if (state === 'entering') this.#ready?.dismiss();
    // no first-use hint in Blueprint: the bar shows each key on the action it presses (docs/design/one-bar.md)
    const on = state === 'entering' || state === 'on';
    if (this.hasAttribute('data-blueprint') !== on) this.toggleAttribute('data-blueprint', on);
    this.#$('.bp-toggle').setAttribute('aria-pressed', String(on));
    // the dock line stays quiet while readings arrive; the mode is announced once, and so is the count when it's in
    this.#$('.say').setAttribute('aria-live', on ? 'off' : 'polite');
    // the other tabs are counted while Fix is open; a fault that waited is let go when Fix comes by any road
    if (state === 'on') this.#ahead?.wake(); else if (!on) this.#ahead?.stop();
    if (state === 'entering') this.#faults?.leave();
    if (state === 'entering') this.#announce('Blueprint on. Reading this view.');
    if (state === 'off') this.#announce('Blueprint off.'), this.#tidyHtml(), requestAnimationFrame(() => this.#tidyHtml());
    this.#dock();
  }

  #announced = '';
  #announce(text) {
    if (text === this.#announced) return;
    this.#announced = text;
    const live = this.#$('.announce');
    if (live) live.textContent = text;
  }

  // ── the dock: what Plumb is doing ─────────────────────────
  // Health never queues behind reads, so asking is cheap: every second while starting or unreachable, then every ten.
  async #poll() {
    const era = this.#era;
    let next = this.#health;
    let h = null, failure = null;
    try { h = await request('health', {}); } catch (error) { failure = error ?? {}; }
    if (era !== this.#era) return; // taken off the page while it asked
    if (failure) { next = failure.failed ? 'failed' : failure.starting ? 'starting' : 'lost'; this.#reason = failure.message ?? ''; }
    else {
      // 'invalid': it was running and stopped. It says whether it is trying again on its own or waits for your fix
      next = h?.status === 'ready' ? 'ready' : h?.status === 'invalid' ? (h.needs === 'edit' ? 'broken' : 'stopped') : h?.status === 'failed' ? 'failed' : 'starting';
      this.#reason = h?.diagnostic ?? h?.error ?? ''; this.#reading = h?.wholeApp === 'building'; this.#heal = h?.healing ?? null;
    }
    if (next === 'lost' && this.#health !== 'lost') this.#lostSince = performance.now();
    // back from a stop: said once, then the dock folds as usual
    if (next === 'ready' && (this.#health === 'stopped' || this.#health === 'broken')) { this.#backAt = performance.now(); this.#readyAt = 0; }
    if (!this.isConnected) return;
    // the engine is ready before the page is: until React has hydrated it there is nothing to read (bounded: a page
    // without React, or one that takes longer than half a minute, is shown ready as it is)
    if (next === 'ready' && !pageHydrated() && performance.now() - this.#startedAt < 30000) next = 'starting';
    if (next !== this.#health) this.#blueprint?.healthChanged(next);
    if (next === 'ready' && this.#health !== 'ready') {
      this.#ready?.read();
      // the project's decisions, read before anything is pointed at: the first card of a page waited 0.7-0.8 s for
      // them on Twenty, with its other questions behind them (shared by every row that asks, api.js decisions)
      if (!globalThis.__plumbCheck) projectDecisions()?.catch(() => {});
    }
    this.#heard(next); this.#dock();
    this.#healthTimer = setTimeout(() => this.#poll(), next === 'failed' || next === 'broken' || next === 'ready' && !this.#reading ? TIMING.healthReady : TIMING.healthStarting);
  }
  #reason = ''; #heal = null; #lostSince = 0; #backAt = 0;
  /** "Try now": the server starts its reading again at once; the dock says it is trying until health answers. */
  async #retryNow() {
    if (!this.#sendRetry('retry')) return;
    const era = this.#era;
    this.#dock();
    try { await post('heal', {}); } catch { /* health says how it went */ }
    if (era !== this.#era) return;
    this.#sendRetry('answered');
    clearTimeout(this.#healthTimer); this.#poll();
  }
  // ready for pages while the whole-app list is still being read (the worker's `wholeApp`): the line says so until it is done
  #reading = false; #readingSince = 0;
  // the fix bar has the count while Blueprint is on: one number, one place
  #blueprintSays() { return this.#blueprint?.scope ? DOCK.blueprintScoped : DOCK.blueprint; }
  #dock() {
    const dock = this.#$('.dock'); if (!dock) return;
    // how many problems the view holds once it is read: not said (the fix bar has the count), but kept on the dock for
    // scripts and tests that watch the reader read the view first
    const p = this.#blueprint?.active ? this.#bp.progress : null;
    if (p?.total && p.read === p.total) dock.dataset.inView = String(p.drift ?? 0); else delete dock.dataset.inView;
    const say = dock.querySelector('.say'), pick = dock.querySelector('.pick');
    const selecting = this.#armed && !['failed', 'stopped', 'broken'].includes(this.#health);
    const reading = this.#health === 'ready' && this.#reading && !this.#blueprint?.active;
    if (reading && !this.#readingSince) this.#readingSince = performance.now(); else if (!reading) this.#readingSince = 0;
    const back = this.#health === 'ready' && this.#backAt && performance.now() - this.#backAt < TIMING.dockFold && !this.#blueprint?.active;
    const state = selecting ? 'select' : back ? 'back' : reading ? 'reading' : this.#health;
    const now = performance.now(), seconds = Math.round((now - this.#startedAt) / 1000);
    const count = (s) => ` <span class="count">${s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`}</span>`;
    // a start that runs long says why it may, then where to look; the count keeps going
    const startWords = seconds >= TIMING.startStuck ? DOCK.startingStuck : seconds >= TIMING.startLong ? DOCK.startingLong : DOCK.starting;
    const retryIn = this.#heal?.at ? Math.max(0, Math.ceil((this.#heal.at - Date.now()) / 1000)) : null;
    const trying = this.#retry === 'trying' || this.#heal?.now || retryIn === 0;
    const lostFor = Math.round((now - this.#lostSince) / 1000);
    const text = {
      select: this.#firstWords && now < this.#firstUntil ? esc(this.#firstWords) : DOCK.select,
      starting: `${startWords}${now - this.#startedAt > TIMING.dockCount ? count(seconds) : ''}`,
      failed: DOCK.failed,
      // the problem first, then why in plain words, then what happens next
      stopped: `<b>${DOCK.stopped}</b> <span class="why">${esc(plainReason(this.#reason))} <span class="count">${trying ? DOCK.retrying : retryIn !== null ? DOCK.retryIn(retryIn) : DOCK.retrying}</span></span>`,
      broken: `<b>${DOCK.needsEdit}</b> <span class="why">${esc(plainReason(this.#reason))} ${DOCK.needsEditNext}</span>`,
      back: DOCK.back,
      lost: lostFor >= TIMING.lostLong ? DOCK.lostLong : `Reconnecting…${lostFor * 1000 > TIMING.dockCount ? count(lostFor) : ''}`,
      reading: `${DOCK.reading}${performance.now() - this.#readingSince > TIMING.dockCount ? ` <span class="count">${Math.round((performance.now() - this.#readingSince) / 1000)}s</span>` : ''}`,
      ready: this.#blueprint?.active ? this.#blueprintSays() : DOCK.idle,
    }[state];
    if (dock.dataset.state !== state || say.innerHTML !== text) { dock.dataset.state = state; say.innerHTML = text; }
    // the server's own words stay one hover away, for the terminal-minded and for a bug report
    dock.title = state === 'failed' || state === 'stopped' || state === 'broken' ? this.#reason : state === 'reading' ? DOCK.readingTitle : '';
    const retry = dock.querySelector('.retry');
    retry.hidden = !(state === 'stopped' || state === 'broken');
    retry.disabled = trying; retry.setAttribute('aria-busy', String(trying));
    pick.disabled = state === 'failed' || state === 'lost' || state === 'stopped' || state === 'broken';
    pick.setAttribute('aria-pressed', String(selecting));
    // Ready is said once, then the line folds away so the dock stays small; hover or focus brings it back. A pinned
    // reading keeps its file on show.
    if (state === 'ready' && !this.#readyAt) { this.#readyAt = performance.now(); this.#foldTimer = setTimeout(() => this.#dock(), TIMING.dockFold); }
    dock.toggleAttribute('data-fold', state === 'ready' && !this.#blueprint?.active && performance.now() - this.#readyAt >= TIMING.dockFold);
    if (state === 'starting' || state === 'reading' || state === 'stopped' || state === 'lost' || state === 'back') { clearTimeout(this.#countTimer); this.#countTimer = setTimeout(() => this.#dock(), 1000); }
  }
  #countTimer = 0;

  // ── reading an element ────────────────────────────────────
  // One read per element until something is written; the hover tag and the pinned reading share it.
  #craft = null;
  #craftFor(element, marks) {
    this.#craft ??= new Craft({ theme: { decisions: () => { if (!this.#decisions) this.#scaleOf('spacing'); return this.#decisions; } } });
    const [item] = this.#craft.enrich([{ el: element, marks: marks ?? [] }]);
    return item?.marks ?? marks;
  }
  read(element, fresh = false, signal) {
    if (!signal && !fresh && this.#cache.has(element)) return this.#cache.get(element);
    const era = this.#era;
    const promise = (async () => {
      const found = await locate(element, { explain: true, signal });
      if (!found?.file) return { status: 'unplaced', tag: element.localName, ...unplaced(found) };
      const state = await this.#readAt(found, element);
      if (era !== this.#era) return state;
      // craft: the mentor's rules read on the element itself join its reading, so the Alt card shows them too. They
      // carry their suggestion in words here; picking and writing one is the blueprint chooser's (POST swap)
      if (state?.status === 'ready') state.marks = this.#craftFor(element, state.marks);
      return state;
    })().catch(error => error?.starting
      ? { status: 'starting', tag: element.localName, message: 'React Plumber is still reading your project…' }
      : error?.failed ? { status: 'error', tag: element.localName, short: 'React Plumber couldn’t start', message: `React Plumber couldn’t start: ${error.message}` }
      : { status: 'error', tag: element.localName, message: error?.message ?? "React Plumber isn't answering." });
    // A pin must not inherit cancellation from an in-flight hover reading.
    if (!signal) this.#cache.set(element, promise);
    // Only a reading is worth keeping. A refusal can be transient (a dev server still pre-bundling, a map mid-reload),
    // so anything else is asked again on the next hover instead of sticking to the element.
    promise.then(state => { if (state.status !== 'ready' && this.#cache.get(element) === promise) this.#cache.delete(element); });
    return promise;
  }

  // The reading of one link in the chain: the JSX at that position, its declarations, findings and edits.
  async #readAt(location, element, { want = 'full', computed = true, batch = false } = {}) {
    const params = { file: location.file, line: location.line, column: location.column };
    // Its text is read alongside: which runs are plain literals Plumb can write, or why it can't (an older server
    // without the endpoint answers nothing, and the card simply has no text row). Blueprint mode wants the findings
    // only; the edits and text are fetched when a reading is opened.
    const marksOnly = want === 'marks';
    const [site, edits, text] = await Promise.all([siteAt(params, batch), marksOnly ? null : request('edits', params), marksOnly ? null : request('text', params).catch(() => null)]);
    if (!site) return { status: 'error', tag: location.tag, location, message: "React Plumber couldn't read this element." };
    const rendered = element?.getAttribute('class')?.trim();
    // Nothing written here, but the element has classes: they are built in code. Read them where they are written.
    if (!site.declarations.length && rendered) {
      // Blueprint's first pass does not wait for a trace: it says so, and the reader comes back for it.
      if (!computed) return { status: 'ready', ...reading(location, site, edits), computed: true, text };
      // The server answers 'pending' while it is still reading the modules a class helper lives in; ask again.
      // One trace per JSX line and class list: a list's rows (every Link from one line) share it, in flight too
      const key = `${params.file}:${params.line}:${params.column}:${rendered}`;
      let trace = this.#traces.get(key);
      if (!trace) {
        trace = (async () => {
          let out = null;
          for (let attempt = 0; attempt < 12; attempt++) {
            // batched: every element of a wave whose classes are built in code asks in one round trip (api.js)
            out = await request('classes', { ...params, classes: rendered }, { batch }).catch(() => null);
            if (out?.status !== 'pending') break;
            await new Promise(r => setTimeout(r, 250));
          }
          return out;
        })();
        this.#traces.set(key, trace);
        trace.then((out) => { if (!out?.classes) this.#traces.delete(key); });
      }
      const traced = await trace;
      if (traced?.classes) {
        const r = this.#computedReading(location, traced);
        // Nothing is written at this level: every class is passed in by the code that uses the component (a Link, a
        // Button wrapper). That code is where they are written and where a fix lands, so its level is the reading,
        // as Alt+↑ would read it.
        if (!r.traced.attributed && r.traced.unattributed && element) {
          const full = location.chain?.length > 1 ? location : await locate(element, { chain: true, batch }).catch(() => null);
          // the chain couldn't be read yet (a cold source map): not "nothing here", so the reader asks again later
          if (!full?.chain) return { status: 'pending', tag: location.tag, message: 'Still finding where this is written.' };
          const at = full.chain.findIndex(link => link.file === location.file && link.line === location.line && link.column === location.column);
          const up = at >= 0 ? full.chain[at + 1] : null;
          if (up) {
            const caller = await this.#readAt({ ...up, tag: location.tag, via: location.via, chain: full.chain, index: at + 1 }, element, { want, computed, batch });
            // the caller's reading is this element's alone: two Links share their component's stamp, not their callers
            if (caller?.status === 'ready' && (caller.marks.length || caller.declared)) return { ...caller, perElement: true };
          }
        }
        // traced from this element's own rendered classes: two elements with one stamp can carry different ones
        return { status: 'ready', ...r, text, perElement: true };
      }
    }
    return { status: 'ready', ...reading(location, site, edits), text };
  }

  // Classes traced to one literal in this level's file become ordinary marks (their edits write to that file). A class
  // that could come from several literals (a branch Plumb cannot decide) is counted, never guessed; classes from other
  // files, or passed in by the code that uses this component, are pointed at.
  #computedReading(location, traced) {
    const same = site => site.file === location.file || site.file?.endsWith('/' + location.file);
    const findings = new Map(), declarations = [], edits = [];
    let hash, ambiguous = 0;
    const elsewhere = new Set();
    for (const entry of traced.classes) {
      if (entry.ambiguous) { ambiguous++; continue; }
      for (const site of entry.sites) {
        if (!same(site)) { elsewhere.add(site.file.split('/').pop() + ':' + site.line); continue; }
        hash ??= site.hash;
        for (const finding of site.findings ?? []) findings.set(finding.key + '@' + site.line + ':' + site.column, finding);
        declarations.push(...(site.declarations ?? []));
        edits.push(...(site.edits ?? []));
      }
    }
    const r = reading(location, { findings: [...findings.values()], declarations }, { hash, edits });
    const notes = [...r.notes];
    const unattributed = traced.unattributed ?? [];
    if (unattributed.length) notes.push({ title: `\`${unattributed.join(' ')}\` ${unattributed.length === 1 ? 'is' : 'are'} passed in by the code that uses this component. Alt+↑ reads it there.` });
    if (ambiguous) notes.push({ title: `${ambiguous} class${ambiguous === 1 ? '' : 'es'} could come from more than one line, depending on props; React Plumber won’t guess which.` });
    const limited = Array.isArray(traced.limited) ? traced.limited : [];
    if (limited.length) notes.push({ title: `${limited.length} class${limited.length === 1 ? ' is' : 'es are'} built deeper than React Plumber follows (helpers inside helpers); they are not judged here.` });
    if (elsewhere.size) notes.push({ title: `Some classes are written in ${[...elsewhere].slice(0, 3).join(', ')}${elsewhere.size > 3 ? '…' : ''}.` });
    return { ...r, notes, declared: declarations.length || traced.classes.length, traced: { attributed: traced.classes.length, unattributed: unattributed.length, ambiguous } };
  }

  // ── armed: Alt held ──────────────────────────────────────
  #text = null; #help = null; #history = null; #states = null; #faults = null;
  #firstWords = null; #firstUntil = 0; // the first Alt's words, said in the dock's line until then
  #onKeyDown = event => {
    if (this.#text?.editing) return; // the words being edited take the keys: Enter saves, Esc cancels
    // a field of the overlay's own (a new token's name, why a cause is kept, a note for your agent) takes its keys:
    // Enter and Esc are its (U13, 2026-11-20: Esc in the agent note, a textarea, closed all of Blueprint)
    if (/^(input|textarea)$/.test(event.composedPath()[0]?.localName ?? '') && this.#root.contains(event.composedPath()[0])) return;
    // ?: every gesture; Esc closes the sheet or a hint before anything else
    if (event.key === '?' && !event.altKey && !event.metaKey && !event.ctrlKey && !this.#typing(event)) { event.preventDefault(); event.stopPropagation(); this.#help.toggle(); return; }
    // (a fault that is armed or judged leaves Esc to the page first: its menu, its panel, its field. Plumber takes it when
    // focus is on its own bar, or a moment later when the page did nothing with the key; faults.js)
    if (event.key === 'Escape' && (this.#help?.escape() || this.#history?.escape())) { event.preventDefault(); event.stopPropagation(); return; }
    // breaking a request that was opened from Break it goes back there; a sheet closed over it does not
    const back = this.#fromBreak;
    if (event.key === 'Escape' && this.#faults?.escape({ layer: pageLayerOpen(), event })) { event.preventDefault(); event.stopPropagation(); if (back && this.#faults.phase === 'closed') this.#open('break'); return; }
    // the fault picker's own keys while it is up: Enter arms, the arrows step, C copies a verdict as an issue
    if (this.#faults?.key(event, this.#typing(event))) { event.preventDefault(); event.stopPropagation(); return; }
    // ⌥↑ ⌥↓ with a card open (an element's or words'): the card moves to the level above, or back down the way it came
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && this.#blueprint?.cardOpen) {
      event.preventDefault(); event.stopPropagation();
      this.#disarm();
      this.#blueprint.climb(event.key === 'ArrowUp' ? 1 : -1);
      return;
    }
    // Alt+B: the whole view as its blueprint, every drift drawn where it lives
    // Alt+B: blueprint, with the X-ray of the element under the pointer in place of the heat (owner, 2026-11-13); its
    // list of causes, the fix bar and the clean-up are as they were. The X-ray comes and goes with it (#blueprintState)
    if (event.altKey && event.code === 'KeyB' && !event.repeat) { event.preventDefault(); event.stopPropagation(); this.#disarm(); if (this.#tab === 'fix') this.#wholePage(); else this.#open('fix'); return; }
    // Alt+D: the page's shape (docs/briefs/one-surface.md, layer 2): its lines, its roles, its system, in the one bar.
    // Never on with Blueprint: each closes the other, and the dock steps aside for either.
    if (event.altKey && event.code === 'KeyR' && !event.repeat && !event.metaKey && !event.ctrlKey) { event.preventDefault(); event.stopPropagation(); const target = this.#hover?.element ?? (pageLayerOpen() ? [...document.querySelectorAll(':hover')].at(-1) : null) ?? null; this.#disarm(); if (['break', 'shape', 'fix'].includes(this.#tab)) this.#open(null); this.#asked = null; this.#faults?.toggle(undefined, { target }); if (this.#faults?.open) arriving(this.#faults.bar); return; }
    if (event.altKey && event.code === 'KeyD' && !event.repeat) { event.preventDefault(); event.stopPropagation(); this.#disarm(); if (this.#shape) this.#closeShape(); else this.#open('shape'); return; }
    // 1 2 3: the tabs, while one is open and nothing is in hand or being typed
    if (/^[123]$/.test(event.key) && !event.altKey && !event.metaKey && !event.ctrlKey && this.#tab && this.#tab !== 'request' && this.#owner() !== 'task' && !this.#typing(event)) { event.preventDefault(); event.stopPropagation(); this.#open(TABS[event.key - 1].id); return; }
    // an open list is on top of the card: its Esc and Enter reach neither the pin nor Sync
    if (this.#xray?.listing && (event.key === 'Enter' || event.key === 'Escape')) {
      event.preventDefault(); event.stopImmediatePropagation(); this.#xray.listKey(event.key); return;
    }
    // changes the X-ray has collected take Enter (Sync) and Esc (put back) before blueprint's own keys, while the X-ray
    // owns the screen. A fix in hand owns it after them: Enter takes the fix the bar shows, and the changes wait for the
    // card to come back (they synced instead, on another line, while the bar offered its fix with ↵; journey 106)
    // a pinned X-ray card with nothing changed: Enter writes a note for your agent about its element
    if (event.key === 'Enter' && this.#xray?.pinned && !this.#xray.pending && !this.#blueprint?.active && !event.altKey && !event.metaKey && !event.ctrlKey && !this.#typing(event)) {
      event.preventDefault(); event.stopPropagation(); this.#xray.note(); return;
    }
    if (this.#xray?.pending && this.#owner() === 'idle' && (event.key === 'Enter' || event.key === 'Escape') && !event.altKey && !event.metaKey && !event.ctrlKey && !this.#typing(event)) {
      event.preventDefault(); event.stopPropagation();
      if (event.key === 'Enter') this.#xray.sync(); else this.#xray.putBack();
      return;
    }
    if (event.key === 'Alt' && !event.repeat) this.#arm();
    else if (event.key === 'Escape' && this.#armed && this.#sticky) { event.preventDefault(); event.stopPropagation(); this.#disarm(); }
    // J/K, the arrows, N and Enter: the panel's causes, while blueprint is on and nothing is open or being typed
    // (Enter or Space on a focused control of the overlay, Apply in Changes, presses that control)
    else if (this.#blueprint?.active && !event.altKey && !event.metaKey && !event.ctrlKey && !this.#typing(event)
      && !((event.key === 'Enter' || event.key === ' ') && event.composedPath()[0]?.closest?.('.cg button, .cg [role="listitem"]')) && this.#blueprint.key(event.key)) { event.preventDefault(); event.stopPropagation(); }
    // L: the punch list, when nothing on the page is being typed into
    // L (the old list) is retired: the fix bar is the one panel
    // a menu, dialog or list the page opened over itself is on top of blueprint: its Esc is the page's to hear
    else if (event.key === 'Escape' && this.#blueprint?.active && pageLayerOpen()) return;
    else if (event.key === 'Escape' && this.#blueprint?.active && this.#blueprint.deselect()) { event.preventDefault(); event.stopPropagation(); }
    else if (event.key === 'Escape' && this.#blueprint?.active) { event.preventDefault(); event.stopPropagation(); this.#toggleBlueprint(); }
  };
  #typing(event) {
    const t = event.composedPath()[0];
    return !!t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.localName ?? ''));
  }
  // Select stays on until an element is picked or Esc; Alt is held, so letting go ends it.
  #onKeyUp = event => { if (event.key === 'Alt' && !this.#sticky) this.#disarm(); };
  // The pointer says Alt is held when the keyboard didn't: armed now, and this very event is handled as armed (the
  // listeners arming adds don't hear the event that added them). Armed this way, a pointer event without Alt lets go.
  #altSeen = event => {
    if (!event.altKey) { if (this.#armed && this.#byPointer && !this.#sticky) this.#disarm(); return; }
    if (this.#armed || this.#ours(event) || event.metaKey || event.ctrlKey) return;
    this.#arm('point');
    if (event.type === 'pointermove') this.#onMove(event);
    else if (event.type === 'pointerdown') this.#swallow(event);
    else this.#onClick(event);
  };

  // how: 'hold' (the Alt key), 'point' (a pointer event with Alt held), 'stick' (the pick button)
  #arm(how = 'hold') {
    this.#ready?.dismiss();
    if (this.#armed) { if (how === 'stick' && this.#sendAlt('stick')) this.#dock(); return; }
    this.#sendAlt(how === 'stick' ? 'stick' : how === 'point' ? 'point' : 'hold');
    // Alt is the X-ray outside Blueprint too: held, the element under the pointer is drawn on and said, the same card
    // Blueprint shows; let go, it leaves (Blueprint's own X-ray stays)
    if (!this.#xray && !this.#blueprint?.active) { this.#toggleXray(); this.#sendXray('byAlt'); }
    else if (this.#xrayPinOff) { this.#xrayPinOff(); this.#xray?.release(); this.#sendXray('byAlt'); } // Alt again: hover leads
    this.toggleAttribute('data-armed', true); // the drawings on the page step out of the pointer's way
    // the first Alt: what it does, said in the dock's own line for a while, never a card of its own beside it
    const first = this.#help?.once('inspect'); if (first) { this.#firstWords = first; this.#firstUntil = performance.now() + 6000; this.#dock(); }
    this.#blueprint?.yieldInput(true);
    addEventListener('pointermove', this.#onMove, true);
    addEventListener('click', this.#onClick, true);
    addEventListener('pointerdown', this.#swallow, true);
    addEventListener('wheel', this.#onWheel, { capture: true, passive: false });
    this.#htmlStyled = !!document.documentElement.getAttribute('style')?.trim(); // an empty style attribute is no style
    document.documentElement.style.setProperty('cursor', 'crosshair', 'important');
    this.#dock();
  }
  #htmlStyled = false;
  #tidyHtml() {
    const html = document.documentElement;
    if (!this.#htmlStyled && !this.#armed && html.hasAttribute('style') && !html.style.length) html.removeAttribute('style');
  }
  #disarm = () => {
    if (!this.#armed) return;
    this.#sendAlt('let'); clearTimeout(this.#hoverTimer); this.removeAttribute('data-walking'); this.#walkBox(null);
    // an X-ray Alt opened goes with Alt, unless changes are waiting in it: then it stays, pinned, for Sync or Put back (a
    // drag made with Alt held lost its change the moment Alt was let go, seen on Relay 2026-11-22)
    if (this.#xrayByAlt) { this.#sendXray('taken'); if (this.#xray && !this.#blueprint?.active) { if (this.#xray.pending) this.#pinXray(); else this.#toggleXray(); } }
    this.removeAttribute('data-armed');
    this.#blueprint?.yieldInput(false);
    this.#hover?.controller.abort();
    removeEventListener('pointermove', this.#onMove, true);
    removeEventListener('click', this.#onClick, true);
    removeEventListener('pointerdown', this.#swallow, true);
    removeEventListener('wheel', this.#onWheel, { capture: true });
    this.#walk = null;
    document.documentElement.style.removeProperty('cursor');
    // leave no residue: a page whose <html> had no style attribute gets none back, now and once events settle
    this.#tidyHtml();
    this.#life.frame(() => this.#tidyHtml());
    this.#hover = null;
    this.#showReticle(null);
    this.#$('.tag').hidden = true;
    this.#follow();
    this.#dock();
  };
  #swallow = event => { if (this.#armed && !this.#ours(event)) { event.preventDefault(); event.stopPropagation(); } };
  #ours = event => event.composedPath().includes(this);

  #onMove = event => {
    if (this.#ours(event)) return;
    const under = reachable(document.elementFromPoint(event.clientX, event.clientY));
    // Walking the tree (two-finger scroll) holds its level while the pointer stays on the element it started from.
    this.#pt = { x: event.clientX, y: event.clientY };
    if (this.#walk && (under === this.#walk.anchor || this.#walk.chain.includes(under))) return;
    this.#walk = null; this.removeAttribute('data-walking'); // the hand moved on: the X-ray takes the pointer back
    this.#walkBox(null);
    this.#hoverOn(under);
  };
  #hoverOn(element) {
    if (element !== this.#hover?.element) this.#hover?.controller.abort();
    if (element === this.#hover?.element) return;
    if (!element || element === document.documentElement || element === document.body) {
      clearTimeout(this.#hoverTimer); this.#hover = null; return;
    }
    const controller = new AbortController();
    this.#hover = { element, state: null, controller };
    this.#showReticle(element);
    this.#renderTag(element, null);
    clearTimeout(this.#hoverTimer);
    this.#hoverTimer = setTimeout(async () => {
      const state = await this.read(element, false, controller.signal);
      if (this.#hover?.element === element) { this.#hover.state = state; this.#renderTag(element, state); }
    }, TIMING.hoverRead);
    this.#follow();
  }

  /* ── WALKING THE TREE ──────────────────────────────────────
   * With Alt held, two-finger scroll moves the reading up and down the DOM: fingers up widen to the parent, then the
   * grandparent, up to the last element under <body>; fingers down retrace the path back to the element under the
   * pointer. The path names an element by the component it is the outermost element of, where there is one.
   * The page doesn't scroll meanwhile. Scroll adds up and moves one level per STEP of travel, so one swipe of a
   * trackpad doesn't fly ten levels; a pause resets the travel. The tag shows the path while walked. A click pins
   * the walked level. */
  #walk = null; // { chain: [element under the pointer, parent, …], at, travel, last, anchor }
  #pt = null; // where the pointer is, for the child a walk goes into
  #onWheel = event => {
    if (!this.#armed || this.#ours(event) || event.ctrlKey) return; // ctrl+wheel is the page's pinch zoom
    const base = this.#walk?.chain[0] ?? this.#hover?.element;
    if (!base) return;
    event.preventDefault(); event.stopPropagation();
    if (!this.#walk) {
      const chain = [];
      for (let el = base; el && el !== document.body && el !== document.documentElement; el = el.parentElement) chain.push(el);
      // anchor: the element under the pointer when the walk began; the walk lasts while the pointer stays on it
      this.#walk = { chain, at: 0, travel: 0, last: 0, anchor: base };
      // the walk is the job from its first stroke: the X-ray's card and drawing step aside at once, not a level later
      this.toggleAttribute('data-walking', true); this.#xray?.hide(); this.#walkBox(base);
    }
    const w = this.#walk, now = performance.now();
    if (now - w.last > WALK.pause) w.travel = 0;
    w.last = now;
    // a mouse wheel reports lines or pages; a trackpad reports pixels
    const dy = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * innerHeight : event.deltaY;
    if (Math.sign(dy) !== Math.sign(w.travel)) w.travel = 0; // turning round starts fresh: what was left going one way doesn't hold back the other
    w.travel += dy;
    let moved = false;
    while (Math.abs(w.travel) >= WALK.step) {
      const up = w.travel > 0, next = w.at + (up ? 1 : -1); // fingers up on a trackpad (natural scrolling) = parent
      w.travel -= Math.sign(w.travel) * WALK.step;
      if (next >= w.chain.length) { w.travel = 0; break; }
      // in, past where the walk began (owner, 2026-11-20: "you can jump out but you can't go in"): into the child under
      // the pointer, else the first one, one level at a time, until there is nothing inside
      if (next < 0) {
        const at = w.chain[0], p = this.#pt, kids = [...at.children].filter((k) => k.getClientRects().length);
        const kid = (p && kids.find((k) => { const r = k.getBoundingClientRect(); return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom; })) ?? kids[0];
        if (!kid) { w.travel = 0; break; }
        w.chain.unshift(kid); w.at = 0; moved = true; continue;
      }
      w.at = next; moved = true;
    }
    // walking: the X-ray's card and drawing stay aside; the outline, the corners and the path lead
    if (moved) { this.#hover?.controller.abort(); this.#hover = null; this.#xray?.hide(); this.#hoverOn(w.chain[w.at]); this.#walkBox(w.chain[w.at]); }
  };

  // where the walk is: a soft outline round the level in hand, gliding to the next on the overlay's spring (owner,
  // 2026-11-20: "give me better feedback on where i am going"); the corners and the path go with it
  #walkBox(el) {
    let box = this.#root.querySelector('.wbox');
    if (!el) { box?.removeAttribute('data-on'); return; }
    if (!box) { box = Object.assign(document.createElement('div'), { className: 'wbox' }); box.setAttribute('aria-hidden', 'true'); this.#root.append(box); }
    const r = el.getBoundingClientRect(), rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    box.style.transform = `translate(${r.left - 4}px, ${r.top - 4}px)`; box.style.width = `${r.width + 8}px`; box.style.height = `${r.height + 8}px`; box.style.borderRadius = `${Math.min(rad + 4, 24)}px`;
    box.setAttribute('data-on', '');
  }
  #crumbs() {
    const w = this.#walk;
    if (!w || w.chain.length < 2) return ''; // the path shows at every level of a walk, the one it began on and below it too
    const tag = el => el.localName + (el.id ? `#${el.id}` : '');
    // two levels above the current one, the current one, and one back toward the element under the pointer
    const from = Math.min(w.chain.length - 1, w.at + 2), to = Math.max(0, w.at - 1), parts = [];
    if (from < w.chain.length - 1) parts.push('<span class="more">…</span>');
    for (let i = from; i >= to; i--) { const c = componentOf(w.chain[i]); parts.push(`<span class="${[i === w.at ? 'here' : '', c ? 'cmp' : ''].join(' ').trim()}" title="${esc(tag(w.chain[i]))}">${esc(c ?? tag(w.chain[i]))}</span>`); }
    if (to > 0) parts.push('<span class="more">…</span>');
    return `<span class="path" title="Two-finger scroll walks up and down the tree">${parts.join('<span class="sep">›</span>')}</span>`;
  }

  // an element's card, asked for by Blueprint (an Alt+click inside an element read alone, ⌥↑): the X-ray's, pinned
  pinXray(element) {
    if (!element?.isConnected) return;
    // the X-ray steps aside while Blueprint reads one element: Blueprint steps aside for the card instead
    if (this.#blueprint?.active) this.#blueprint.leave({ instant: true });
    if (!this.#xray) this.#toggleXray();
    this.#sendXray('taken'); this.#disarm();
    this.#xray?.hold(element);
    if (!this.#blueprint?.active) this.#pinXray();
  }
  #onClick = event => {
    if (this.#ours(event)) return;
    event.preventDefault(); event.stopPropagation();
    // The click's own point decides, not the last hover: a pointer can arrive without moving first.
    const under = reachable(document.elementFromPoint(event.clientX, event.clientY));
    // a level walked up to is a box chosen on purpose: its card, even when it holds words of its own
    const walked = !!this.#walk?.at && under === this.#walk.chain[0];
    const element = walked ? this.#walk.chain[this.#walk.at] : under ?? this.#hover?.element;
    this.#walk = null;
    if (element && element !== document.documentElement && element !== document.body) {
      // One view for one element (docs/briefs/concerns-and-two-views.md): the click pins the X-ray's card on it, the
      // card Alt has been showing; the old element card, its heat and its drag handles are not opened. Alt is let go
      // with it, and the X-ray stays while the card is pinned: a click elsewhere on the page or Esc puts it away.
      this.#ready?.dismiss();
      if (this.#xray) {
        this.#sendXray('taken'); this.#disarm();
        this.#xray.hold(element);
        if (!this.#blueprint?.active) this.#pinXray();
        return;
      }
      this.pinXray(element);
    }
  };

  #renderTag(element, state) {
    const tag = this.#$('.tag');
    if (!this.#blueprint?.active) this.dataset.scheme = groundIsDark(element) ? 'dark' : 'light';
    tag.innerHTML = this.#label(element, state);
    tag.hidden = false;
    this.#placeTag(element);
  }

  #label(element, state) {
    const crumbs = this.#crumbs();
    // One naming rule everywhere (tag, card, path): an element that is a component's outermost element is named by
    // the component, its tag quiet beside it; any other element is its tag and where it's written ("div in App").
    const tag = state?.tag ?? element.localName, root = componentOf(element);
    const name = crumbs || (root ? `<span class="el">${esc(root)}</span><span class="who">${esc(tag)}</span>` : `<span class="el">${esc(tag)}</span>`);
    const owner = state?.component && state.component !== root ? state.component : null;
    const who = owner ? `<span class="who" title="${state.via === 'owner' ? 'Rendered by a library inside this component' : `Written in ${esc(owner)}`}">in ${esc(owner)}</span>` : '';
    if (!state) return `${name}${who}<span class="n quiet">${TAG.checking}</span>`;
    if (state.status === 'unplaced') return `${name}<span class="n quiet">${esc(state.short)}</span>`;
    if (state.status === 'starting') return `${name}<span class="n quiet">${esc(state.message)}</span>`;
    if (state.status === 'error') return `${name}${who}<span class="n">${esc(state.short ?? state.message)}</span>`;
    const st = status(state, element);
    return `${name}${who}<span class="n ${st.tone}">${esc(st.text)}</span>`;
  }

  // ── geometry that follows the page ───────────────────────
  #showReticle(element) {
    const ticks = this.#root.querySelectorAll('.tick[data-c]'); // the reticle's four corners (the said line's tick is an svg.tick too)
    if (!element) { ticks.forEach(t => t.hidden = true); return; }
    const b = element.getBoundingClientRect(), s = 8;
    const at = { tl: [b.left, b.top, 1, 1], tr: [b.right - s, b.top, -1, 1], bl: [b.left, b.bottom - s, 1, -1], br: [b.right - s, b.bottom - s, -1, -1] };
    ticks.forEach(t => { const [x, y, a, d] = at[t.dataset.c]; t.hidden = false; t.style.transform = `translate(${x}px, ${y}px) scale(${a}, ${d})`; });
  }

  #placeTag(element) {
    const tag = this.#$('.tag'), b = element.getBoundingClientRect(), w = tag.offsetWidth, h = tag.offsetHeight;
    const below = b.bottom + 6 + h < innerHeight;
    const x = Math.min(Math.max(8, b.left), innerWidth - w - 8), y = below ? b.bottom + 6 : Math.max(8, b.top - h - 6);
    tag.style.transform = `translate(${x}px, ${y}px)`;
  }

  // Scroll and resize move the page under the overlay; follow it for as long as something is shown, then stop.
  #follow() {
    if (this.#armed && !this.#frame) {
      this.#frame = -1;
      const tick = () => {
        if (!this.#armed) { this.#frame = 0; return; }
        if (this.#hover?.element) { this.#showReticle(this.#hover.element); if (!this.#$('.tag').hidden) this.#placeTag(this.#hover.element); }
        this.#frame = requestAnimationFrame(tick);
      };
      this.#frame = requestAnimationFrame(tick);
    }
  }

  // ── pinned ───────────────────────────────────────────────
  // An element asked for from outside (a script, a test): Blueprint opens on it with its own cause in hand, as Alt+click
  // does.
  pin(element) {
    this.#ready?.dismiss();
    this.#blueprint?.enterAt(element);
  }
  // The theme's decisions, asked for now and waited on (never longer than `ms`). A read that starts before they
  // arrive judges the whole page, then judges it all again when they do; a read that waits judges it once.
  themeReady(ms = 2000) {
    if (this.#decisions) return Promise.resolve();
    this.#scaleOf('radius');
    return Promise.race([this.#decisionsLoading ?? Promise.resolve(), new Promise((r) => setTimeout(r, ms))]).catch(() => {});
  }

  // Your theme's whole scale for this family, read once from Plumb's decisions and measured on the page (so a token
  // written as calc(var(--radius) + 4px) is known in px). Fetched lazily; Blueprint is told when it arrives.
  #scaleOf(family) {
    if (!this.#decisions) {
      // Plumb may still be starting: a failed or empty answer is asked again on the next call, never cached as "no scale".
      const era = this.#era;
      this.#decisionsLoading ??= projectDecisions().then(d => {
        if (era !== this.#era) return;
        if (!Array.isArray(d)) throw new Error('no decisions yet');
        this.#decisions = d; this.#scales.clear();
        this.#blueprint?.themeChanged(); // craft: suggestions can now name the theme's tokens
      }).catch(() => { if (era === this.#era) this.#decisionsLoading = null; });
      return [];
    }
    if (this.#scales.has(family)) return this.#scales.get(family);
    const prop = { radius: 'border-top-left-radius', spacing: 'padding-left', type: 'font-size' }[family];
    const keep = { radius: n => /^--radius-/.test(n), spacing: n => /^--spacing-[\d.]+$/.test(n), type: n => /^--text-[a-z0-9]+$/.test(n) }[family];
    if (!prop) return [];
    const probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;';
    document.body.append(probe);
    // Measure the token's own definition (calc(var(--spacing) * 3)): an inline theme defines no variable per step.
    // Failing that, the variable itself. A definition the browser can't parse is left off the ladder.
    const measure = expr => { probe.style.removeProperty(prop); probe.style.setProperty(prop, expr); return probe.style.getPropertyValue(prop) ? parseFloat(getComputedStyle(probe).getPropertyValue(prop)) : NaN; };
    const steps = this.#decisions.filter(d => d.family === family && keep(d.name)).map(d => {
      let px = measure(d.value);
      if (!Number.isFinite(px)) px = measure(`var(${d.name})`);
      return { name: d.name, short: d.name.replace(/^--(radius|spacing|text)-/, ''), px };
    }).filter(t => Number.isFinite(t.px));
    probe.remove();
    this.#scales.set(family, steps);
    return steps;
  }


  // A double-click on words edits them (text-edit.js). Plain, only where it can't have done anything else: both clicks
  // on the same element, and nothing clickable around the words (a card, a button, a link would have opened on the
  // first click). Alt + double-click edits any words: Alt keeps the clicks off the page. In blueprint the page is inert, so a plain double-click edits any words there.
  #downs = [];
  #onDown = event => { this.#downs = [this.#downs.at(-1), event.composedPath()[0]]; };
  #onDblClick = event => {
    const path = event.composedPath();
    if (path.some(n => n === this) && !this.#blueprint?.active) return;
    if (path[0]?.closest?.('.dock, .ch, .pl, .bpp, .rd, .rd-callout, .tx-toast')) return;
    const free = event.altKey || this.#blueprint?.active;
    if (!free) {
      const [a, b] = this.#downs;
      if (!a || a !== b || a !== path[0]) return;
      if (path[0]?.closest?.('a[href], button, summary, label, select, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], [role="checkbox"]')) {
        // the control's own double-click is the page's; how to edit its words is said beside them, a few times a session
        let told = 0; try { told = Number(sessionStorage.getItem('plumb:hint:alt-dblclick') ?? 0); } catch {}
        if (told < 3 && this.#text?.hint(event, FIX.altToEdit ?? 'To change these words, hold Alt and double-click.')) { try { sessionStorage.setItem('plumb:hint:alt-dblclick', String(told + 1)); } catch {} }
        return;
      }
    } else if (event.altKey) {
      this.#disarm();
    }
    this.#blueprint?.through(() => this.#text.dblclick(event)) ?? this.#text.dblclick(event);
  };

  #$(selector) { return this.#root.querySelector(selector); }
}

customElements.define('plumb-overlay', PlumbOverlay);

export function mountOverlay() {
  const existing = document.querySelector('plumb-overlay');
  if (existing) return existing;
  const overlay = document.createElement('plumb-overlay');
  document.documentElement.append(overlay);
  return overlay;
}
