/* ─────────────────────────────────────────────────────────
 * CLEAN UP THIS PAGE · React Plumber overlay (docs/briefs/page-cleanup.md, mock: docs/briefs/page-cleanup/mock.html)
 *
 * The page worked through in passes (text, spacing, colour, icons, corners, controls, shadows, timings, disabled states), each read, previewed, then applied as one step
 * that History can undo whole. It lives in the fix panel: the panel's body is handed to it while a clean-up runs.
 *
 *  stepper   the four passes along the top, each with this page's count; the one in hand, the ones done (✓), the
 *            ones skipped (struck through); passes not built yet say so and are skipped
 *  text      the project's text styles (POST system, scope "project": one ladder from every page, `plumber system --url`),
 *            this page's places in each, the ones that change and by how much; distinct sizes before → after, on
 *            this page and on the site; Apply writes the theme's styles once and swaps only this page's places
 *  preview   the panel shrinks to one line, the page is drawn in the styles (typesystem.js StylePreview), held Space
 *            shows it as it was; Esc cancels and puts it back
 *  written   one step, tagged { step: "Text", laws } so History shows it as one step; the saved line keeps Undo
 *  no census the site hasn't been read yet: the panel says how, with the command to copy
 *  done      what changed, measured: distinct sizes before → after; then Next pass
 *  spacing   the second pass (spacing-pass.js): this page's stacks refined inside the app's own scale, the same show,
 *            written as class swaps, one step tagged { step: "Spacing" }
 *
 * Keys while it runs (from the fix panel): Enter apply · P preview · → skip the pass · Esc cancel the preview, then close;
 * held Space compares while previewing (its own listener, only then: Blueprint's keys never carry keyup)
 * ───────────────────────────────────────────────────────── */
import { answered, errorIs, post, request } from './api.js';
import { inControl } from './roles.js';
import { esc } from './choices.js';
import { glide } from './inplace.js';
import { namesOf, rolesInOrder, StylePreview } from './typesystem.js';
import { SHOW_CSS, chipsHtml, Marks, PageGuides, play, playAll, ease } from './show.js';
import { SpacingPass } from './spacing-pass.js';
import { ColourPass } from './colour-pass.js';
import { RadiusPass } from './radius-pass.js';
import { ControlSizePass } from './control-size-pass.js';
import { IconPass } from './icon-pass.js';
import { CLEANUP as W } from './words.js';
import { STAMPED, stampOf, sameStamp } from './stamp.js';
import { declaredColours, loadPalette, paletteOf } from './colours.js';
import { renameMap } from './colour-system.js';
import { Scope } from './scope.js';
import { button, SKIP_ICON } from './kit.js'; // the soft button, and Skip's picture (the fix bar's, 2026-11-20)
import { toyOf } from './toys.js'; // each pass's toy

const LAWS = [{ id: 'similarity', name: 'Law of similarity' }, { id: 'cognitive-load', name: 'Cognitive load' }];
// the passes written as class swaps (spacing-pass.js, colour-pass.js): one shape, so the panel runs them one way
const SWAP_LAWS = {
  spacing: [{ id: 'proximity', name: 'Law of proximity' }, { id: 'common-region', name: 'Law of common region' }],
  colour: [{ id: 'similarity', name: 'Law of similarity' }, { id: 'von-restorff', name: 'Von Restorff effect' }],
  icons: [{ id: 'similarity', name: 'Law of similarity' }, { id: 'aesthetic-usability', name: 'Aesthetic-usability effect' }],
  radius: [{ id: 'similarity', name: 'Law of similarity' }],
  sizes: [{ id: 'similarity', name: 'Law of similarity' }],
  shadows: [{ id: 'similarity', name: 'Law of similarity' }, { id: 'common-region', name: 'Law of common region' }],
  speeds: [{ id: 'similarity', name: 'Law of similarity' }],
  states: [{ id: 'similarity', name: 'Law of similarity' }, { id: 'jakob', name: 'Jakob’s law' }],
};
const PASSES = ['text', 'spacing', 'colour', 'icons', 'radius', 'sizes', 'shadows', 'speeds', 'states'];
// where a clean-up is, kept in the tab: a write (or its undo) can reload the page, and the clean-up comes back to it
const KEPT = 'plumb:cleanup', FRESH = 60000;
const keep = (v) => { try { v ? sessionStorage.setItem(KEPT, JSON.stringify({ ...v, at: Date.now(), path: location.pathname })) : sessionStorage.removeItem(KEPT); } catch {} };
const kept = () => { try { const v = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null'); return v && Date.now() - v.at < FRESH && v.path === location.pathname ? v : null; } catch { return null; } };

export const CLEANUP_CSS = `
  /* one column, the panel's width: a long unbroken line (a command) laid the body out 718px wide in a 520px panel (U25) */
  .cu { display: grid; grid-template-columns: minmax(0, 1fr); }
  .cu .steps { display: flex; gap: 2px; padding: 10px 10px 0; }
  .cu .pass { flex: 1; display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-radius: 8px; font: 600 11px/14px var(--pl-sans, system-ui); color: var(--pl-text-disabled); min-width: 0; }
  .cu .pass i { flex: none; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px currentColor; display: grid; place-items: center; font: 700 9px/1 var(--pl-sans, system-ui); font-style: normal; }
  .cu .pass span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cu .pass .n { margin-left: auto; font-weight: 500; }
  .cu .pass.now { color: var(--pl-text-primary); background: var(--pl-bg-inset); }
  /* nine passes don't fit by name: the one you're on is named, the others are their mark, named on hover (U25) */
  .cu .pass:not(.now) { flex: none; }
  .cu .pass.now i { box-shadow: inset 0 0 0 1.5px var(--pl-icon-primary); background: radial-gradient(circle, var(--pl-icon-primary) 0 3px, transparent 3.5px); }
  .cu .pass.done { color: var(--pl-state-written-text); } .cu .pass.done i { background: var(--pl-done-bg); box-shadow: none; color: var(--pl-done-text); }
  .cu .pass.skipped span { text-decoration: line-through; }
  .cu .saved { display: flex; align-items: center; gap: 8px; padding: 8px 10px 0 16px; color: var(--pl-text-secondary); font-size: 12px; }
  .cu .saved b { color: var(--pl-mint); font-weight: 600; }
  .cu .saved button { margin-left: auto; }
  .cu .body { padding: 12px 16px 4px; display: grid; gap: 4px; }
  .cu .head { font-weight: 600; font-size: 14px; line-height: 1.35; text-wrap: balance; }
  .cu .sub { color: var(--pl-text-secondary); font-size: 12px; }
  .cu .law { color: var(--pl-lilac); font-size: 12px; }
  .cu .ladder { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 1px; max-height: min(40vh, 330px); overflow-y: auto; overscroll-behavior: contain; }
  .cu .ladder li { display: grid; grid-template-columns: 44px 1fr auto; align-items: center; gap: 10px; min-height: 34px; padding: 2px 8px 2px 4px; border-radius: 9px; }
  .cu .ladder li.moves { background: rgb(255 31 143 / .05); }
  .cu .ladder .ag { text-align: center; line-height: 1; color: var(--pl-text-primary); }
  .cu .ladder .nm { font-weight: 550; } .cu .ladder .nm small { display: block; color: var(--pl-text-secondary); font-weight: 400; font-size: 12px; }
  .cu .ladder .here { font-size: 12px; color: var(--pl-text-secondary); text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cu .ladder .here b { color: var(--pl-heat); font-weight: 600; }
  .cu .measure { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 10px 0 2px; font-variant-numeric: tabular-nums; }
  .cu .measure b { font-size: 18px; font-weight: 600; } .cu .measure .to { color: var(--pl-icon-tick); margin: 0 4px; }
  .cu .measure small { display: block; color: var(--pl-text-secondary); font-size: 11px; }
  .cu .cmd { display: flex; align-items: center; gap: 8px; margin-top: 8px; padding: 8px 10px; border-radius: 9px; background: var(--pl-bg-inset); font: 500 12px/1.4 var(--pl-mono, ui-monospace, monospace); }
  .cu .cmd code { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cu .acts { display: flex; align-items: center; gap: 4px; padding: 10px; border-top: 1px solid var(--pl-border-default); margin-top: 12px; }
  .cu .acts .grow { flex: 1; }
  .cu button.cu-btn { all: unset; cursor: pointer; font: 600 13px/18px var(--pl-sans, system-ui); padding: 7px 12px; border-radius: 9px; color: var(--pl-text-primary); white-space: nowrap; }
  .cu button.cu-btn:hover { background: var(--pl-bg-surface-hover); }
  .cu button.cu-btn:focus-visible { outline: 2px solid var(--pl-border-focus); outline-offset: 1px; }
  .cu button.cu-btn:disabled { color: var(--pl-text-disabled); cursor: default; background: none; }
  .cu button.cu-btn kbd { font: 500 10px/1 var(--pl-mono, ui-monospace, monospace); color: var(--pl-text-secondary); margin-left: 6px; }
  .cu button.cu-btn.primary { background: var(--pl-text-primary); color: var(--pl-bg-surface); } .cu button.cu-btn.primary kbd { color: color-mix(in oklab, var(--pl-bg-surface) 60%, transparent); }
  .cu button.cu-btn.quiet { font-weight: 500; color: var(--pl-text-secondary); }
  .cu .bar { display: flex; align-items: center; gap: 10px; padding: 10px 10px 10px 16px; }
  .cu .bar .live { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--pl-instrument); animation: cu-live 1.6s ease-out infinite; }
  .cu .bar .msg { font-weight: 600; white-space: nowrap; }
  .cu .bar .hint { flex: none; color: var(--pl-text-secondary); font-size: 12px; white-space: nowrap; }
  .cu .bar .hint kbd { font: 500 11px/1 var(--pl-mono, ui-monospace, monospace); padding: 2px 5px; border-radius: 5px; background: var(--pl-bg-inset); color: var(--pl-text-primary); }
  .cu .bar .grow { flex: 1; }
  @media (max-width: 560px) { .cu .bar .hint { display: none; } .cu .pass .n { display: none; } }
  .cu .error { color: var(--pl-coral); font-size: 12px; padding: 0 16px; }
  @keyframes cu-live { 0% { box-shadow: 0 0 0 0 rgb(42 127 208 / .4); } 70% { box-shadow: 0 0 0 6px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
  @media (prefers-reduced-motion: reduce) { .cu .bar .live { animation: none; } }
  .cu .roles { padding: 12px 14px 0; }
  .cu .names { margin: 12px 0 0; padding: 12px 16px 0; border-top: 1px solid var(--pl-bg-surface-hover); display: grid; gap: 4px; }
  .cu .names.quiet { border-top: 0; margin-top: 4px; padding-top: 0; } .cu .names.quiet .nacts { margin: 0 0 0 -12px; }
  .cu .names .nhead { font-weight: 600; font-size: 13px; line-height: 1.35; text-wrap: balance; }
  .cu .names .nacts { display: flex; gap: 4px; margin: 8px 0 0; }
  .cu button.cu-btn.soft { background: var(--pl-bg-inset); } .cu button.cu-btn.soft:hover { background: var(--pl-bg-surface-hover); }
  .cu .names .nlist { margin: 4px 0; max-height: min(30vh, 240px); }
  .cu .names .nlist { gap: 2px; outline: none; }
  .cu .names .nlist li { grid-template-columns: 20px 1fr; min-height: 38px; padding: 4px 8px 4px 4px; }
  .cu .names .sw { width: 14px; height: 14px; border-radius: 4px; justify-self: center; box-shadow: inset 0 0 0 1px var(--pl-border-default); }
  .cu .names .nm { font: 550 12px/1.3 var(--pl-mono, ui-monospace, monospace); } .cu .names .nm small { font-family: var(--pl-sans, system-ui); }
  .cu .names .error { padding: 0; }
  /* a role's swatch: its light colour and its dark one, split corner to corner */
  .cu .names .sw.dk { width: 18px; height: 18px; border-radius: 5px; background: linear-gradient(135deg, var(--l) 50%, var(--d) 50%); }
  .cu > .body > .names:first-child { border-top: 0; margin-top: 0; }
  /* four roles in view, the rest a scroll away, so the button under the list stays on screen */
  .cu .names .nlist.dk { max-height: 168px; }
  .cu .ladder .sp-ic { display: inline-grid; place-items: center; width: 16px; height: 16px; color: var(--pl-text-secondary); } .cu .ladder .sp-ic svg { width: 16px; height: 16px; display: block; }
${SHOW_CSS}
`;

// the page's text, as Blueprint reads it (blueprint.js #system): every stamped element with words of its own
function pageCensus() {
  return [...document.body.querySelectorAll(STAMPED)].filter((el) => !el.closest('plumb-overlay') && [...el.childNodes].some((n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.nodeValue))).map((el) => {
    const cs = getComputedStyle(el);
    return { stamp: stampOf(el), tag: el.localName, list: !!el.closest('li, ul, ol, dl'), control: inControl(el), number: /^[\s$€£¥₹+\-−–.,:%()\d]*\d[\s$€£¥₹+\-−–.,:%()\d]*[a-z]{0,2}$/i.test([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').trim()), sentence: /\S\s+\S.*[.!?…]["'”’)]*\s*$/s.test([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').trim()), computed: { size: parseFloat(cs.fontSize), lineHeight: cs.lineHeight === 'normal' ? null : parseFloat(cs.lineHeight), letterSpacing: cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing), weight: parseInt(cs.fontWeight, 10), transform: cs.textTransform } };
  });
}
const sizeOf = (b) => (Number.isFinite(b?.size) ? b.size : null);
// a style's size at this width: its number, or its fluid clamp(min, preferred, max) worked out for this viewport
function fluidPx(b) {
  if (Number.isFinite(b?.size)) return b.size;
  const m = /clamp\(\s*([\d.]+)(rem|px)\s*,\s*([\d.]+)vw\s*,\s*([\d.]+)(rem|px)\s*\)/.exec(b?.sizeText ?? '');
  if (!m) return null;
  const u = (n, unit) => Number(n) * (unit === 'rem' ? 16 : 1);
  return Math.round(Math.min(u(m[4], m[5]), Math.max(u(m[1], m[2]), (Number(m[3]) * innerWidth) / 100)) * 10) / 10;
}
const shown = (n) => `${+Number(n).toFixed(1)}px`;
// a style's numbers as a person reads them
function nums(b) {
  const m = /clamp\(\s*([\d.]+)(rem|px)[^,]*,[^,]*,\s*([\d.]+)(rem|px)/.exec(b.sizeText ?? '');
  const size = m ? `${Math.round(m[1] * (m[2] === 'rem' ? 16 : 1))}–${Math.round(m[3] * (m[4] === 'rem' ? 16 : 1))}px, fluid` : shown(b.size);
  return `${size}${Number(b.lineHeight) > 0 ? ` · ${+Number(b.lineHeight).toFixed(2)} line height` : ''}${b.weight && b.weight !== 400 ? ` · weight ${b.weight}` : ''}`;
}

// The clean-up's one phase (docs/state-machines/cleanup-spec.md, read by `sm`: docs/briefs/state-oracle-spec.md). A pass
// is read, then shown (`preview`), then written as one step; `stop` (close, Esc with nothing to cancel) ends it from
// anywhere. After a reload its own write caused, the kept record brings it back writing (its trace asked) or done.
/** @machine */
export const CLEANUP = {
  id: 'cleanup',
  owner: 'Cleanup',
  field: '#state',
  token: '#run',
  initial: 'idle',
  cancel: ['stop'],
  states: {
    idle:     { on: { read: 'reading', resumeWriting: 'writing', resumeDone: 'done' }, ignores: ['stop'] },
    reading:  { flight: 'read', on: { ready: 'ready', nothing: 'nothing', failed: 'error', noCensus: 'noCensus', stop: 'idle' } },
    ready:    { on: { preview: 'preview', read: 'reading', finished: 'done', stop: 'idle' } }, // Apply shows first, then writes from `preview`
    nothing:  { on: { read: 'reading', finished: 'done', stop: 'idle' } },
    preview:  { on: { cancel: 'ready', write: 'writing', read: 'reading', stop: 'idle' } }, // read: on to the next pass, this one's preview kept on the page
    writing:  { flight: 'write', on: { landed: 'done', failed: 'error', notLanded: 'idle', stop: 'idle' } }, // notLanded: the page reloaded mid-write and the trace shows nothing
    done:     { on: { read: 'reading', failed: 'error', stop: 'idle' } }, // read: the next pass, or the page again after Undo; failed: the undo refused
    error:    { on: { read: 'reading', stop: 'idle' } },
    noCensus: { on: { read: 'reading', stop: 'idle' } },
  },
  flights: {
    read: { ifLeft: 'drop' },
    write: { ifLeft: 'handOff' }, // closed while it was written: the step goes to History, with its Undo
  },
  promises: {
    writeTaken: { answered: 'write', why: 'a clean-up step that was written always reaches the bar or History, with its Undo' },
    readTaken: { answered: 'read', why: 'a pass that was read is always shown' },
    waitsEnd: { settles: ['reading', 'writing'], why: 'the clean-up never stays on "Reading…" or "Writing…" once the answer is back' },
  },
};

// The whole site read from here (POST census, then its progress every second): null, or { running, read, route, error }.
// It runs on while the clean-up moves between passes; the clean-up's Scope ends it.
class SiteCensus {
  #life; #host; site = null;
  constructor(life, host) { this.#life = life; this.#host = host; }
  async start() {
    if (this.site?.running) return;
    this.site = { running: true, read: 0, route: null, error: null }; this.#host.render();
    try { this.site = { ...this.site, ...(await post('census', { url: this.#host.url() })) }; }
    catch (error) { this.site = { running: false, error: error?.message ?? 'The site could not be read.' }; this.#host.render(); return; }
    const poll = async () => {
      let st; try { st = await request('census-status', {}); } catch { st = null; }
      if (st) this.site = st;
      this.#host.render();
      if (st?.running) { this.#life.timeout(poll, 1000); return; }
      if (st && !st.error) this.#host.done(st);
    };
    this.#life.timeout(poll, 1000);
  }
}

// The colour tokens renamed by their job: closed (its entry, when there is a plan), open, being written, done (with its Undo), being undone. Reset
// when the clean-up starts or stops; an answer after that is no one's.
/** @machine */
export const CLEANUP_NAMES = {
  id: 'cleanup-names',
  owner: 'Cleanup',
  field: '#names',
  send: '#sendNames',
  token: '#run',
  initial: 'closed',
  cancel: ['reset'],
  states: {
    closed:  { on: { show: 'open', resumeDone: 'done' }, ignores: ['reset', 'hide'] },
    open:    { on: { hide: 'closed', go: 'going', reset: 'closed' } },
    going:   { flight: 'go', on: { wrote: 'done', failed: 'open', reset: 'closed' } },
    done:    { on: { undo: 'undoing', reset: 'closed' } },
    undoing: { flight: 'undo', on: { undone: 'closed', undoFailed: 'done', reset: 'closed' } },
  },
  flights: { go: { ifLeft: 'drop' }, undo: { ifLeft: 'drop' } },
  promises: {
    goTaken: { answered: 'go', why: 'a step that was written always says so, with its Undo' },
    waitsEnd: { settles: ['going', 'undoing'], why: 'the step never stays on its busy button once the answer is back' },
  },
};
// Light and dark colours made one role each: closed (its entry, when there is a plan), open, being written, done (with its Undo), being undone. Reset
// when the clean-up starts or stops; an answer after that is no one's.
/** @machine */
export const CLEANUP_ROLES = {
  id: 'cleanup-roles',
  owner: 'Cleanup',
  field: '#roles',
  send: '#sendRoles',
  token: '#run',
  initial: 'closed',
  cancel: ['reset'],
  states: {
    closed:  { on: { show: 'open', resumeDone: 'done' }, ignores: ['reset', 'hide'] },
    open:    { on: { hide: 'closed', go: 'going', reset: 'closed' } },
    going:   { flight: 'go', on: { wrote: 'done', failed: 'open', reset: 'closed' } },
    done:    { on: { undo: 'undoing', reset: 'closed' } },
    undoing: { flight: 'undo', on: { undone: 'closed', undoFailed: 'done', reset: 'closed' } },
  },
  flights: { go: { ifLeft: 'drop' }, undo: { ifLeft: 'drop' } },
  promises: {
    goTaken: { answered: 'go', why: 'a step that was written always says so, with its Undo' },
    waitsEnd: { settles: ['going', 'undoing'], why: 'the step never stays on its busy button once the answer is back' },
  },
};
export class Cleanup {
  #show = null; #marks = null; // the show playing: its stop, and the marks it draws on the page
  #host; #el = null; #pass = 0; #done = new Map(); #state = CLEANUP.initial; #p = null; #page = null; #err = null; #preview = new StylePreview(); #held = false; #saved = null;
  #swaps = { spacing: new SpacingPass(), colour: new ColourPass(), icons: new IconPass(), radius: new RadiusPass(), sizes: new ControlSizePass() };
  // The shadows pass is loaded on its own: a dev server that started before a pass's file existed does not hand it out
  // (the server lists the overlay's files when it starts), and one missing file must not take the whole overlay with it.
  // Until it arrives, or if it never does, the step shows as not there yet and is skipped
  #late = Promise.all([import('./elevation-pass.js').then((m) => { this.#swaps.shadows = new m.ElevationPass(); }, () => {}),
    import('./speeds-pass.js').then((m) => { this.#swaps.speeds = new m.SpeedsPass(); }, () => {}),
    import('./states-pass.js').then((m) => { this.#swaps.states = new m.StatesPass(); }, () => {})]);
  // renaming the colour tokens by job: null until the colour step reads a plan; then { plan, open, busy, done, err }
  #rn = null; // the renaming step's plan and result: { plan, done, err } (its phase is #names)
  #dk = null; // light and dark roles: { plan, done, err } (src/onboarding/dark-pairs.ts, read from the server once; its phase is #roles)
  #names = CLEANUP_NAMES.initial;
  #sendNames(event) {
    const next = CLEANUP_NAMES.states[this.#names]?.on?.[event];
    if (next) this.#names = next;
    return !!next;
  }
  #roles = CLEANUP_ROLES.initial;
  #sendRoles(event) {
    const next = CLEANUP_ROLES.states[this.#roles]?.on?.[event];
    if (next) this.#roles = next;
    return !!next;
  }
  // One run at a time (docs/state-machines/cleanup-spec.md): every move the person makes (start, a pass read, Esc out of
  // the preview, Apply, Undo, stop) is a new run; an answer that comes back for an older run changes nothing on screen
  #run = 0;
  // the clean-up's own, whatever state it is in: a frame asked for here still runs after the state moved on (letting
  // go of a preview the page no longer needs must happen), and is the clean-up's to cancel if it is ever removed
  #life = new Scope();
  #send(event) {
    const next = CLEANUP.states[this.#state]?.on?.[event];
    if (next) this.#state = next;
    return !!next;
  }
  get #sw() { return this.#swaps[PASSES[this.#pass]]; } // the pass in hand, when it is a class-swap pass
  get #words() { return this.#sw ? W[PASSES[this.#pass]] : W; }
  #hasNext() { return !!this.#swaps[PASSES[this.#pass + 1]]; }

  // host: { render(), announce(text), write(write, said, meta) → { ok, undo, group, why }, undo(group), wrote(result, text), close(), url() }
  constructor(host) { this.#host = host; }
  get running() { return this.#state !== 'idle'; }
  get writing() { return this.#state === 'writing'; } // a step is being written: nothing else writes until it lands
  // system fix-flow, promise noApplyWhileCleaning: a step is not written while Apply in Changes is out (both write the
  // same files); the bar says so, and Apply here works again once Changes lands
  #mayWrite() {
    if (!this.#host.otherWriting?.()) { if (this.#err === W.waitForChanges) this.#err = null; return true; }
    this.#err = W.waitForChanges; this.#host.announce?.(W.waitForChanges); this.#host.render();
    return false;
  }
  get previewing() { return this.#state === 'preview'; }

  async start() {
    this.#pass = 0; this.#done.clear(); this.#saved = null; this.#rn = null; this.#dk = null; this.#sendNames('reset'); this.#sendRoles('reset');
    await this.#read();
  }
  stop() { this.#run++; this.#sendNames('reset'); this.#sendRoles('reset'); this.#settle(); keep(null); this.#listen(false); this.#held = false; this.#preview.clear((el, f) => f()); for (const sw of Object.values(this.#swaps)) sw.clear(); this.#send('stop'); this.#p = null; this.#host.render(); }

  // back after a reload its own write or undo caused: the step written (with its Undo), or the page read again
  async resume() {
    let v = kept();
    if (!v || this.running) return;
    const run = this.#run;   // a move made while the trace is asked (start, stop) is the person's: this resume gives way
    const pass = v.pass ?? 0;
    // the colour names were being renamed when the page went: the trace says whether it landed
    if (v.state === 'renaming' && v.group) {
      let live = [];
      for (let i = 0; i < 6 && !live.length; i++) {
        if (i) await new Promise((r) => setTimeout(r, 1000));
        live = ((await request('trace', { group: v.group }).catch(() => null))?.changes ?? []).filter((c) => c.state === 'live');
      }
      const files = new Set(live.map((c) => c.file)).size;
      v = live.length ? { state: 'read', pass, names: { ...v.names, files }, done: v.done } : { state: 'read', pass, done: v.done, said: W.colour.names.failed };
      keep(v);
      if (live.length) { this.#host.wrote?.({ undo: live.map(({ id, file, label }) => ({ change: id, file, label })), trace: { group: v.names.group } }, W.colour.names.done(v.names.names, files)); this.#host.announce?.(W.colour.names.done(v.names.names, files)); }
    }
    if (run !== this.#run) return;
    if (v.names) { this.#rn = { plan: null, err: null, done: v.names }; this.#sendNames('resumeDone'); }
    if (v.state === 'writing' && v.group) return this.#resumeWriting(v, pass);
    this.#run++;
    if (v.state === 'done') { this.#send('resumeDone'); this.#resumeDone(v, pass); }
    else this.#resumeRead(v, pass);
  }
  // the page went while its write was saving: the server's trace says whether the step landed (it may still be
  // finishing, so it is asked a few times); landed, it comes back done with its Undo, else the page is read again
  async #resumeWriting(v, pass) {
    const run = ++this.#run;
    this.#page = v.page; if (this.#swaps[PASSES[pass]]) this.#swaps[PASSES[pass]].page = v.swap; this.#done = new Map(Object.entries(v.done ?? {}));
    this.#send('resumeWriting'); this.#pass = pass; this.#host.render();
    let changes = [];
    for (let i = 0; i < 6 && !changes.length; i++) {
      if (i) await new Promise((r) => setTimeout(r, 1000));
      changes = ((await request('trace', { group: v.group }).catch(() => null))?.changes ?? []).filter((c) => c.state === 'live');
    }
    if (run !== this.#run) return; // closed while the trace was asked
    if (changes.length) {
      const done = { ...(v.done ?? {}), [PASSES[pass]]: 'done' };
      const landed = { state: 'done', pass, saved: v.saved, page: v.page, swap: v.swap, done };
      keep(landed);
      this.#host.wrote?.({ undo: changes.map(({ id, file, label }) => ({ change: id, file, label })), trace: { group: landed.saved.group } }, v.said);
      this.#send('landed'); this.#resumeDone(landed, pass);
    } else { this.#send('notLanded'); this.#resumeRead({ ...v, state: 'read', said: W.reloaded }, pass); }
  }
  // the kept step, back on screen with its Undo (the phase is done already)
  #resumeDone(v, pass) { this.#saved = v.saved; this.#page = v.page; this.#done = new Map(Object.entries(v.done ?? {})); this.#pass = pass; if (this.#swaps[PASSES[pass]]) this.#swaps[PASSES[pass]].page = v.swap; this.#host.render(); this.#host.announce?.(`${W.pass[PASSES[pass]]}: ${this.#savedLine(v.saved)}`); }
  // the page read again where the clean-up was, and what the reload was for said once it is
  #resumeRead(v, pass) {
    if (pass > 0) { this.#done = new Map(Object.entries(v.done ?? {})); this.#readPass(pass).then(() => v.said && this.#host.announce?.(v.said)); }
    else this.start().then(() => v.said && this.#host.announce?.(v.said));
  }

  // the text pass: the project's ladder, this page's places in it
  async #read() {
    const run = ++this.#run;
    this.#send('read'); this.#err = null; this.#host.render();
    const census = pageCensus(), stamps = new Set(census.map((c) => c.stamp));
    try {
      // no census of the whole site yet: this page's own text styles, said in a line, instead of a dead end (owner,
      // 2026-11-20: "why its bugging out here"); the census still makes every page end up the same
      let said, pageOnly = false;
      try { said = await post('system', { census, scope: 'project', route: location.pathname }); }
      catch (error) { if (!errorIs(error, 'no-census')) throw error; said = await post('system', { census, scope: 'page' }); pageOnly = true; }
      if (run !== this.#run) return; // closed (or moved on) while the page was read
      this.#pageOnly = pageOnly;
      this.#p = said?.proposal ?? null;
      const roles = rolesInOrder(this.#p ?? { roles: [] }).map((r) => {
        const here = (r.members ?? []).filter((m) => m.stamp && stamps.has(m.stamp));
        const moves = here.filter((m) => Math.abs(m.delta?.size ?? 0) >= 0.5);
        return { role: r, here, moves };
      });
      const sizes = (list) => new Set(list.map((x) => x).filter((x) => x != null)).size;
      const before = sizes(census.map((c) => c.computed.size));
      const after = sizes(roles.filter((x) => x.here.length).map((x) => sizeOf(x.role.bundle) ?? x.role.bundle.sizeText));
      this.#page = { census, roles, before, after, moves: roles.reduce((n, x) => n + x.moves.length, 0), places: roles.reduce((n, x) => n + x.here.length, 0) };
      this.#send(this.#page.moves ? 'ready' : 'nothing');
    } catch (error) {
      if (run !== this.#run) return;
      this.#send(errorIs(error, 'no-census') ? 'noCensus' : 'failed');
      this.#err = error?.message ?? null;
    }
    this.#host.render();
  }

  // a class-swap pass (spacing, colour): this page against the site's, kept to what the app already has
  async #readPass(i) {
    const run = ++this.#run;
    this.#pass = i; this.#saved = null; this.#send('read'); this.#err = null; this.#host.render();
    try {
      const page = await this.#sw.read();
      if (run !== this.#run) return;
      this.#send(page.places ? 'ready' : 'nothing');
    } catch (error) {
      if (run !== this.#run) return;
      this.#send(errorIs(error, 'no-census') ? 'noCensus' : 'failed');
      this.#err = error?.message ?? null;
    }
    this.#host.render();
  }
  // on to the next pass; the one in hand is skipped unless it was written
  #next() {
    const k = PASSES[this.#pass];
    // from a preview: on to the next pass with this one still on the page, not written (owner, 2026-11-20: "dont stop me
    // from seeing other changes apart from typography"), so the whole clean-up can be seen before anything is written
    if (this.#state === 'preview') { this.#settle(); this.#listen(false); this.#held = false; this.#done.set(k, 'kept'); }
    if (!this.#done.has(k)) this.#done.set(k, 'skipped');
    if (this.#hasNext()) return this.#readPass(this.#pass + 1);
    this.#send('finished'); this.#host.render();
  }
  #savedLine(saved) { return (saved?.pass ? W[PASSES[saved.pass]] : W).saved(saved.places, saved.files); }
  // the passes previewed and kept on the page, not written, said before the next pass's own line
  #keptLine() { const kept = PASSES.filter((p) => this.#done.get(p) === 'kept').map((p) => W.pass[p]); return kept.length ? W.keptOnPage(kept) + ' ' : ''; }
  #pageOnly = false; // the text pass read this page alone: there is no census of the site yet
  // the whole site being read from here (POST census, then its progress every second): null, or { running, read, route, error }
  // reading the whole site runs on across passes and moves: its own, with its own progress (SiteCensus, below)
  #census = new SiteCensus(this.#life, {
    render: () => this.#host.render(),
    url: () => this.#host.url?.() ?? `${location.origin}/`,
    done: (st) => { this.#pageOnly = false; this.#host.announce?.(W.siteDone(st.routes)); if (this.#sw) this.#readPass(this.#pass); else this.#read(); },
  });
  get #site() { return this.#census.site; }
  #readSite() { this.#census.start(); }
  #moves() { return this.#sw ? this.#sw.page?.places ?? 0 : this.#page?.moves ?? 0; }

  html() {
    if (this.#state === 'preview') {
      return `<div class="cu"><div class="roles">${chipsHtml(this.#steps().map((x) => x.chip))}</div><div class="bar"><span class="live" aria-hidden="true"></span><span class="hint"${this.#err === W.waitForChanges ? ' role="status"' : ''}>${this.#err === W.waitForChanges ? esc(this.#err) : W.holdSpace}</span><span class="grow"></span>`
        + `<button type="button" class="cu-btn quiet" data-cu="cancel">${esc(W.cancel)}<kbd>esc</kbd></button><button type="button" class="cu-btn primary" data-cu="apply">${esc(W.apply)}<kbd>↵</kbd></button></div></div>`;
    }
    const steps = PASSES.map((k, i) => {
      const st = this.#done.get(k), now = i === this.#pass && !st;
      const n = k === 'text' ? this.#page?.moves ?? null : this.#swaps[k]?.page?.places ?? null;
      if (!now) return `<span class="pass ${st ?? ''}" title="${esc(W.pass[k])}${st === 'done' ? ' · done' : ''}" aria-label="${esc(W.pass[k])}${st === 'done' ? ', done' : ''}"><i>${st === 'done' ? '✓' : ''}</i></span>`;
      return `<span class="pass now"><i></i><span>${esc(W.pass[k])}</span>${n != null ? `<span class="n">${n}</span>` : ''}</span>`;
    }).join('');
    const saved = this.#saved ? `<div class="saved" role="status"><b>${esc(W.pass[PASSES[this.#saved.pass ?? 0]])}</b>${esc(this.#savedLine(this.#saved))}<button type="button" class="cu-btn quiet" data-cu="undo">${esc(W.undo)}</button></div>` : '';
    return `<div class="cu">${`<div class="steps" aria-label="${esc(W.passes)}">${steps}</div>`}${saved}${this.#bodyHtml()}</div>`;
  }

  // ── the clean-up in the bar (design site: Fix bar, "Both jobs"): one pass at a time, as one line ──
  // The pass's toy, what it does as a headline, its numbers as the detail, the passes as a strip of toys (now, done,
  // still to come), and what you can do, as soft buttons. What the pass changes is shown on the page, not in a list.
  // The two setup screens (the census command, renaming colour tokens) keep the panel's own body: null here.
  bar() {
    const s = this.#state, k = PASSES[this.#pass], S = this.#words, W2 = W;
    // the colour names and the light and dark roles open as a list: the bar steps aside for the panel's body
    if (s === 'noCensus' || (k === 'colour' && (['open', 'going', 'undoing'].includes(this.#names) || ['open', 'going', 'undoing'].includes(this.#roles)))) return null;
    const TOY = { text: 'type', spacing: 'gap', colour: 'fill', icons: 'icon', radius: 'corner', sizes: 'size', shadows: 'shadow', speeds: 'motion', states: 'opacity' };
    const strip = `<span class="passes" role="list" aria-label="${esc(W2.passes)}">${PASSES.map((p, i) => {
      const st = this.#done.get(p), kind = i === this.#pass ? 'now' : st === 'done' ? 'done' : st === 'kept' ? 'kept' : st ? 'skipped' : 'soon';
      return `<i role="listitem" class="ps ${kind}" title="${esc(W2.pass[p])}${st === 'done' ? ' · done' : st === 'kept' ? ' · on the page, not written' : ''}" aria-label="${esc(W2.pass[p])}${st === 'done' ? ', done' : st === 'kept' ? ', on the page, not written' : kind === 'now' ? ', now' : ''}">${toyOf(TOY[p])}</i>`;
    }).join('')}</span>`;
    const b = (label, cu, o = {}) => button(esc(label), { cls: `sm ${o.quiet ? 'quiet' : ''}`, key: o.key ?? '', attrs: `data-cu="${cu}"` });
    const sw = this.#sw, p = sw ? sw.page : this.#page;
    let say = W2.pass[k], more = '', acts = '', pop = false;
    if (s === 'reading') more = this.#words.reading ?? W2.reading;
    else if (s === 'error') { say = this.#words.couldNot; more = this.#err ?? ''; acts = b(W2.retry, 'retry') + b(W2.close, 'close', { quiet: true, key: 'Esc' }); }
    else if (s === 'writing') { say = W2.writing(this.#moves()); }
    else if (s === 'preview') {
      say = sw ? S.head(p.before, p.after, p.places) : W2.previewing(this.#page?.moves ?? 0);
      more = `This is a preview. ${W2.holdSpace}`;
      const n = this.#keptPasses().length;
      acts = (n > 1 ? b(W.applyAll(n), 'apply-all', { key: '↵' }) + b(W.applyThis, 'apply', { quiet: true }) : b('Apply', 'apply', { key: '↵' })) + (this.#hasNext() ? b('Next', 'next', { quiet: true, key: '→' }) : '') + b(W2.cancel, 'cancel', { quiet: true, key: 'Esc' });
    } else if (s === 'nothing') {
      say = sw ? S.nothing : W2.nothing(this.#p?.roles?.length ?? 0); more = sw ? S.sub(p) : W2.nothingWhy;
      acts = b(this.#hasNext() || !sw ? W2.next : W2.done, this.#hasNext() || !sw ? 'next' : 'close', { key: this.#hasNext() || !sw ? '→' : 'Esc' });
    } else if (s === 'done') {
      const did = this.#done.get(k) === 'done', more_ = sw ? this.#hasNext() : true;
      say = sw ? (did ? S.doneHead : S.doneSkipped) : (did ? W2.doneHead : W2.doneSkipped); pop = did;
      more = did && p ? `${p.before} → ${p.after} ${sw ? S.sizesPage : W2.sizesPage}.` : '';
      if (this.#saved) more += `${more ? ' ' : ''}${this.#savedLine(this.#saved)}`;
      acts = (more_ ? b(W2.next, 'next', { key: '→' }) : '') + (this.#saved ? b(W2.undo, 'undo', { quiet: true }) : '') + b(more_ ? W2.close : W2.done, 'close', { quiet: true, key: 'Esc' });
    } else if (s === 'ready') {
      say = sw ? S.head(p.before, p.after, p.places) : W2.head(this.#p?.cost?.sizesBefore ?? p.before, this.#p?.roles?.length ?? 0);
      more = this.#keptLine() + (sw ? S.sub(p) : this.#pageOnly ? (this.#site?.running ? W.siteReading(this.#site.read, this.#site.route) : this.#site?.error ? `${W.siteFailed} ${this.#site.error}` : W.pageOnly) : W2.why);
      const n = this.#keptPasses().length;
      // the same row as the fix bar (owner, 2026-11-26: "i already asked buttons to be changed to icon for skip"):
      // Preview and Apply are words, Skip is its picture with the name on hover, and reading the whole site is an
      // option in the line under the head, not a button beside Apply
      acts = b(W2.preview, 'preview', { quiet: true, key: 'P' })
        + (n > 1 ? b(W.applyAll(n), 'apply-all', { key: '↵' }) + b(W.applyThis, 'apply', { quiet: true }) : b('Apply', 'apply', { key: '↵' }))
        + button('', { cls: 'sm quiet only skip', icon: SKIP_ICON, attrs: `data-cu="skip" aria-label="${esc(W.skipPass)}" data-tip="${esc(W.skipPass)} · →"` });
    }
    // the colour pass offers the project's light and dark roles once the server has them (a quiet entry, never the action)
    // once made, the bar says so with its Undo, and the pass goes on
    const dk = k === 'colour' && ['nothing', 'done', 'ready'].includes(s) ? this.#rolesPlan() : null;
    if (dk?.done) { more = W.colour.roles.done(dk.done.roles, dk.done.places, dk.done.files); acts = b(W.colour.roles.undo, 'roles-undo', { quiet: true }) + acts; }
    else if (dk?.plan) acts = b(W.colour.roles.bar, 'roles-open', { quiet: true }) + acts;
    // the colour names, the same way: offered while there is a plan, said with its Undo once renamed
    const rn = dk ? this.#namesPlan() : null;
    if (rn?.done) { more = `${more ? `${more} ` : ''}${W.colour.names.done(rn.done.names, rn.done.files)}`; acts = b(W.colour.names.undo, 'names-undo', { quiet: true }) + acts; }
    else if (rn?.plan) acts = b(W.colour.names.bar, 'names-open', { quiet: true }) + acts;
    // in preview the detail is what changes: the styles as chips, rolling to their values, and how to compare
    const siteOpt = s === 'ready' && !sw && this.#pageOnly && !this.#site?.running && !this.#site?.error;
    const detail = s === 'preview' ? `<span class="roles">${chipsHtml(this.#steps().map((x) => x.chip))}</span><span class="cmp">${W2.holdSpace}</span>`
      : siteOpt ? `${esc(this.#keptLine())}${esc(W.pageOnlyShort)} <button type="button" class="cu-lk" data-cu="site">${esc(W.readSite)}</button>` : esc(more);
    return `<div class="one cu-one"><i class="ic big${pop ? ' pop' : ''}">${toyOf(s === 'done' && pop ? 'checkbox' : TOY[k])}</i><span class="lines"><span class="hl">${esc(say)}</span>`
      + `<span class="dt">${detail}</span></span><span class="sep"></span>${strip}${acts}</div>`;
  }

  #bodyHtml() {
    const s = this.#state, acts = (inner) => `<div class="acts">${inner}</div>`;
    const close = `<button type="button" class="cu-btn quiet" data-cu="close">${esc(W.close)}<kbd>esc</kbd></button>`;
    if (s === 'reading') return `<div class="body"><div class="sub" role="status">${esc(this.#words.reading)}</div></div>`;
    if (s === 'noCensus') return `<div class="body"><div class="head">${esc(W.noCensus)}</div><div class="sub">${esc(W.noCensusWhy)}</div>`
      + (this.#site?.running ? `<div class="sub" role="status">${esc(W.siteReading(this.#site.read, this.#site.route))}</div>` : this.#site?.error ? `<div class="sub">${esc(W.siteFailed)} ${esc(this.#site.error)}</div>` : '')
      + `<div class="cmd"><code>plumber system --url ${esc(this.#host.url?.() ?? location.origin + '/')}</code><button type="button" class="cu-btn quiet" data-cu="copy">${esc(W.copy)}</button></div></div>${acts(`<button type="button" class="cu-btn" data-cu="site"${this.#site?.running ? ' aria-busy="true"' : ''}>${esc(this.#site?.running ? W.siteBusy : W.readSite)}</button><button type="button" class="cu-btn quiet" data-cu="retry">${esc(W.retry)}</button><span class="grow"></span>${close}`)}`;
    if (s === 'error') return `<div class="body"><div class="head">${esc(this.#words.couldNot)}</div><div class="error">${esc(this.#err ?? '')}</div></div>${acts(`<button type="button" class="cu-btn" data-cu="retry">${esc(W.retry)}</button><span class="grow"></span>${close}`)}`;
    if (s === 'writing') return `<div class="body"><div class="sub" role="status">${esc(W.writing(this.#moves()))}</div></div>`;
    if (s === 'done' && this.#pass === 0) {
      const p = this.#page, text = this.#done.get('text') === 'done';
      return `<div class="body"><div class="head">${esc(text ? W.doneHead : W.doneSkipped)}</div><div class="sub">${esc(W.nextSpacing)}</div>`
        + (text ? `<div class="measure"><div><b>${p.before}</b><span class="to">→</span><b>${p.after}</b><small>${esc(W.sizesPage)}</small></div></div>` : '')
        + (this.#saved?.refused ? `<div class="sub">${esc(W.refused(this.#saved.refused))}</div>` : '') + `</div>`
        + acts(`<button type="button" class="cu-btn primary" data-cu="next">${esc(W.next)}<kbd>→</kbd></button><span class="grow"></span>${close}`);
    }
    if (this.#sw) return this.#swapHtml(acts, close);
    const p = this.#page, names = namesOf(this.#p.roles);
    if (s === 'nothing') return `<div class="body"><div class="head">${esc(W.nothing(this.#p.roles.length))}</div><div class="sub">${esc(W.nothingWhy)}</div></div>${acts(`<span class="grow"></span><button type="button" class="cu-btn primary" data-cu="skip">${esc(W.next)}<kbd>→</kbd></button>`)}`;
    const rows = p.roles.filter((x) => x.here.length).map(({ role, here, moves }) => {
      const b = role.bundle, sz = Math.min(26, sizeOf(b) ?? 26), caps = b.transform === 'uppercase';
      const from = moves.length ? moves.map((m) => m.current?.size).filter(Number.isFinite).sort((a, b2) => moves.filter((m) => m.current?.size === b2).length - moves.filter((m) => m.current?.size === a).length)[0] : null;
      const to = sizeOf(b);
      return `<li class="${moves.length ? 'moves' : ''}"><span class="ag" aria-hidden="true" style="font-size:${sz}px;font-weight:${b.weight ?? 400};text-transform:${caps ? 'uppercase' : 'none'}">${caps ? 'AG' : 'Ag'}</span>`
        + `<span class="nm">${esc(names.get(role.name))}<small>${esc(nums(b))}</small></span>`
        + `<span class="here">${esc(W.onPage(here.length))}${from != null && to != null ? ` · <b>${esc(`${shown(from)} → ${shown(to)}`)}</b>` : ''}</span></li>`;
    }).join('');
    const site = this.#p.cost ?? {};
    return `<div class="body"><div class="head">${esc(W.head(site.sizesBefore ?? p.before, this.#p.roles.length))}</div><div class="sub">${esc(W.why)}</div><div class="law">${esc(W.law)}</div>`
      + `<ol class="ladder" aria-label="${esc(W.ladder)}">${rows}</ol>`
      + `<div class="measure"><div><b>${p.before}</b><span class="to">→</span><b>${p.after}</b><small>${esc(W.sizesPage)}</small></div>`
      + `<div><b>${site.sizesBefore ?? '–'}</b><span class="to">→</span><b>${this.#p.roles.length}</b><small>${esc(W.sizesSite)}</small></div><div><b>${p.moves}</b><small>${esc(W.changes)}</small></div></div></div>`
      + acts(`<button type="button" class="cu-btn primary" data-cu="apply">${esc(W.apply)}<kbd>↵</kbd></button><button type="button" class="cu-btn" data-cu="preview">${esc(W.preview)}<kbd>P</kbd></button><span class="grow"></span><button type="button" class="cu-btn quiet" data-cu="skip">${esc(W.skip(W.pass.text.toLowerCase()))}<kbd>→</kbd></button>`);
  }

  #swapHtml(acts, close) {
    const html = this.#swapBody(acts, close);
    if (PASSES[this.#pass] !== 'colour' || this.#state === 'writing' || this.#state === 'reading') return html;
    // the roles list open is the panel's one job: the pass's own words step back, so its button stays in view
    if (['open', 'going', 'undoing'].includes(this.#roles)) return `<div class="body">${this.#rolesHtml()}</div>`;
    if (['open', 'going', 'undoing'].includes(this.#names)) return `<div class="body">${this.#namesHtml()}</div>`;
    const names = this.#namesHtml(), at = html.lastIndexOf('<div class="acts"');
    return names && at > 0 ? html.slice(0, at) + names + html.slice(at) : html + names;
  }
  #swapBody(acts, close) {
    const S = this.#words, s = this.#state, p = this.#sw.page, more = this.#hasNext();
    if (s === 'done') {
      const did = this.#done.get(PASSES[this.#pass]) === 'done';
      return `<div class="body"><div class="head">${esc(did ? S.doneHead : S.doneSkipped)}</div><div class="sub">${esc(more ? S.next : S.notYet)}</div>`
        + (did && p ? `<div class="measure"><div><b>${p.before}</b><span class="to">→</span><b>${p.after}</b><small>${esc(S.sizesPage)}</small></div></div>` : '')
        + (this.#saved?.refused ? `<div class="sub">${esc(S.refused(this.#saved.refused))}</div>` : '') + `</div>`
        + acts(more ? `<button type="button" class="cu-btn primary" data-cu="next">${esc(W.next)}<kbd>→</kbd></button><span class="grow"></span>${close}`
          : `<span class="grow"></span><button type="button" class="cu-btn primary" data-cu="close">${esc(W.done)}<kbd>esc</kbd></button>`);
    }
    if (s === 'nothing') return `<div class="body"><div class="head">${esc(S.nothing)}</div><div class="sub">${esc(S.sub(p))}</div></div>${acts(`<button type="button" class="cu-btn primary" data-cu="next">${esc(more ? W.next : W.done)}<kbd>→</kbd></button><span class="grow"></span>${close}`)}`;
    const rows = this.#sw.steps().map((x) => `<li class="moves"><span class="ag" aria-hidden="true"><i class="sp-ic">${x.chip.icon}</i></span><span class="nm">${esc(x.chip.name)}</span><span class="here">${esc(S.row(x.bands().length))}</span></li>`).join('');
    return `<div class="body"><div class="head">${esc(S.head(p.before, p.after, p.places))}</div><div class="sub">${esc(S.sub(p))}</div><div class="law">${esc(S.law)}</div>`
      + `<ol class="ladder" aria-label="${esc(S.list)}">${rows}</ol>`
      + `<div class="measure"><div><b>${p.before}</b><span class="to">→</span><b>${p.after}</b><small>${esc(S.sizesPage)}</small></div><div><b>${p.places}</b><small>${esc(S.changes(p.places))}</small></div></div></div>`
      + acts(`<button type="button" class="cu-btn primary" data-cu="apply">${esc(W.apply)}<kbd>↵</kbd></button><button type="button" class="cu-btn" data-cu="preview">${esc(W.preview)}<kbd>P</kbd></button><span class="grow"></span><button type="button" class="cu-btn quiet" data-cu="skip">${esc(W.skip(W.pass[PASSES[this.#pass]].toLowerCase()))}<kbd>→</kbd></button>`);
  }

  // the colour tokens renamed by their job: one plan for the project, read once from the theme's own tokens
  #namesPlan() {
    if (this.#rn) return this.#rn;
    let plan = null;
    try { const declared = declaredColours(), tokens = paletteOf().filter((t) => !declared || declared.has(t.short)); const r = renameMap(tokens.map((t) => ({ short: t.short, kind: t.kind, usage: t.usage }))); const css = new Map(tokens.map((t) => [t.short, t.css])); if (Object.keys(r.map).length) plan = { ...r, css }; } catch { plan = null; }
    this.#rn = { plan, done: null, err: null };
    return this.#rn;
  }
  #namesHtml() {
    const N = W.colour.names, rn = this.#namesPlan(), plan = rn.plan;
    if (!plan && !rn.done) return '';
    // an undo of many files takes a while: it says so while it runs, never the old result with a dead button
    if (this.#names === 'undoing' && rn.done) return `<div class="names"><div class="sub" role="status">${esc(N.undoing(rn.done.files))}</div></div>`;
    if (this.#names === 'done' && rn.done) return `<div class="names"><div class="sub">${esc(N.done(rn.done.names, rn.done.files))}</div><div class="nacts"><button type="button" class="cu-btn soft" data-cu="names-undo">${esc(N.undo)}</button></div></div>`;
    const ORDER = ['fg', 'muted', 'faint', 'on-accent', 'ground', 'surface', 'sunken', 'line', 'accent', 'success', 'warning', 'danger', 'info'], rank = (n) => { const i = ORDER.indexOf(n.replace(/-(hover|active|soft|strong|disabled|\d)$/, '')); return i < 0 ? ORDER.length : i; };
    const pairs = Object.entries(plan.map).sort((a, b) => rank(a[1]) - rank(b[1]) || a[1].localeCompare(b[1])), [from, to] = pairs.find(([k]) => k === 'fg' || k === 'foreground') ?? pairs[0];
    // only when asked (token-spec §5): one quiet entry, the plan behind it
    if (this.#names === 'closed') return `<div class="names quiet"><div class="nacts"><button type="button" class="cu-btn quiet" data-cu="names-open">${esc(N.open)}</button></div></div>`;
    const rows = pairs.map(([old, next]) => `<li><span class="sw" aria-hidden="true" style="background:${esc(plan.css.get(old) ?? 'transparent')}"></span><span class="nm">${esc(next)}<small>${esc(N.was(old))}</small></span></li>`).join('');
    const keptNames = plan.kept.map((k) => k.short);
    const kept = keptNames.length ? `<div class="sub">${esc(N.kept(keptNames.length > 1 ? `${keptNames.slice(0, -1).join(', ')} and ${keptNames.at(-1)}` : keptNames[0]))}</div>` : '';
    // the problem, then the action, then the detail: the panel has a fixed height, and the button must stay in view
    return `<div class="names"><div class="nhead">${esc(N.head(pairs.length))}</div><div class="sub">${esc(N.sub(from, to))}</div>${kept}<div class="sub">${esc(N.everywhere)}</div>`
      + (rn.err ? `<div class="error">${esc(rn.err)}</div>` : '')
      + `<div class="nacts"><button type="button" class="cu-btn soft" data-cu="names-go"${this.#names === 'going' ? ' disabled' : ''}>${esc(this.#names === 'going' ? N.renaming : rn.err ? N.retry : N.rename)}</button><button type="button" class="cu-btn quiet" data-cu="names-close"${this.#names === 'going' ? ' disabled' : ''}>${esc(N.notNow)}</button></div>`
      + `<ol class="ladder nlist dk" aria-label="${esc(N.list)}">${rows}</ol></div>`;
  }
  async #rename() {
    const rn = this.#rn; if (!rn?.plan || !this.#sendNames('go')) return;
    const run = this.#run;
    rn.err = null; this.#host.render();
    const N = W.colour.names, i = this.#pass, group = `cleanup-names-${Date.now().toString(36)}`, names = Object.keys(rn.plan.map).length;
    // the write may reload the page: kept first, so the panel comes back on this step with its Undo (resume)
    keep({ state: 'renaming', pass: i, group, names: { names, files: 0, group, to: Object.values(rn.plan.map) }, done: Object.fromEntries(this.#done) });
    const r = await answered(this.#host.rename(rn.plan.map, N.done(names, 0), { step: W.pass.colour, laws: ['similarity'], group }), group);
    const ok = !!(r?.ok || r?.landed);
    // what was written is said, with its Undo, whatever the clean-up does now
    if (ok) this.#host.wrote?.({ undo: r.undo ?? [], trace: { group } }, N.done(names, r.files ?? 0));
    if (ok) this.#host.announce?.(N.done(names, r.files ?? 0));
    if (run !== this.#run) return; // stopped or started again meanwhile: the step was reset, and is read again
    if (ok) { rn.done = { names, files: r.files ?? 0, group, to: Object.values(rn.plan.map) }; keep({ state: 'read', pass: i, names: rn.done, done: Object.fromEntries(this.#done) }); }
    else { keep(null); rn.err = r?.why || N.failed; }
    this.#sendNames(ok ? 'wrote' : 'failed'); this.#host.render();
  }
  // colours set twice at each place, light and dark, as one role each: the project's plan, asked for once; the step
  // shows only when there is one
  #rolesPlan() {
    if (this.#dk) return this.#dk;
    this.#dk = { plan: null, done: null, err: null };
    this.#life.wait(request('dark-roles', {}, { throws: true })).then((plan) => { if (this.#dk && plan?.roles?.length) { this.#dk.plan = plan; this.#host.render(); } }, () => {});
    return this.#dk;
  }
  #rolesHtml() {
    const N = W.colour.roles, dk = this.#rolesPlan(), plan = dk.plan;
    if (!plan && !dk.done) return '';
    if (this.#roles === 'undoing' && dk.done) return `<div class="names"><div class="sub" role="status">${esc(N.undoing(dk.done.files))}</div></div>`;
    if (this.#roles === 'done' && dk.done) return `<div class="names"><div class="sub">${esc(N.done(dk.done.roles, dk.done.places, dk.done.files))}</div><div class="nacts"><button type="button" class="cu-btn soft" data-cu="roles-undo">${esc(N.undo)}</button></div></div>`;
    if (this.#roles === 'closed') return `<div class="names quiet"><div class="nacts"><button type="button" class="cu-btn quiet" data-cu="roles-open">${esc(N.open)}</button></div></div>`;
    const roles = plan.roles, places = roles.reduce((n, r) => n + r.places.length, 0), first = roles[0], folds = roles.reduce((n, r) => n + (r.merged?.length ?? 0), 0);
    // each swatch is the role in both schemes: its light colour, then its dark one (interaction-principles 18c)
    const css = (c) => (/^[a-z]+(-\d{2,3})?(\/\d+)?$/.test(c) ? `var(--color-${c.replace(/\/\d+$/, '')})` : 'transparent');
    const rows = roles.map((r) => `<li><span class="sw dk" aria-hidden="true" style="--l:${esc(css(r.light))};--d:${esc(css(r.dark))}"></span><span class="nm">${esc(r.replacement)}<small>${esc(N.row(r.light, r.dark, r.places.length))}${r.merged?.length ? ` ${esc(N.near(r.merged.length))}` : ''}</small></span></li>`).join('');
    // the problem, then the action, then the detail: the panel has a fixed height, and the button must stay in view
    const acts = `<div class="nacts"><button type="button" class="cu-btn soft" data-cu="roles-go"${this.#roles === 'going' ? ' disabled' : ''}>${esc(this.#roles === 'going' ? N.going : dk.err ? N.retry : N.go)}</button><button type="button" class="cu-btn quiet" data-cu="roles-close"${this.#roles === 'going' ? ' disabled' : ''}>${esc(N.notNow)}</button></div>`;
    return `<div class="names"><div class="nhead">${esc(N.head(places, roles.length))}</div><div class="sub">${esc(N.sub(`${first.places[0].light} ${first.places[0].dark}`, first.places[0].light.replace(/(?:[a-z]+-\d{2,3}|white|black)(?:\/\d+)?$/, first.name)))}</div>`
      + `<div class="sub">${esc(folds ? `${N.moves(folds)} ${N.everywhere}` : N.everywhere)}</div>`
      + (dk.err ? `<div class="error">${esc(dk.err)}</div>` : '') + acts
      + `<ol class="ladder nlist dk" aria-label="${esc(N.list)}">${rows}</ol></div>`;
  }
  async #makeRoles() {
    const dk = this.#dk; if (!dk?.plan || !this.#sendRoles('go')) return;
    const run = this.#run;
    dk.err = null; this.#host.render();
    const N = W.colour.roles, group = `cleanup-roles-${Date.now().toString(36)}`, plan = dk.plan;
    const r = await answered(this.#host.darkRoles(N.done(plan.roles.length, 0, 0), { step: W.pass.colour, laws: ['similarity'], group }), group);
    const ok = !!(r?.ok || r?.landed);
    const done = ok ? { roles: r.roles ?? plan.roles.length, places: r.places ?? 0, files: r.files ?? 0, group } : null;
    // what was written is said, with its Undo, whatever the clean-up does now
    if (done) { const said = N.done(done.roles, done.places, done.files); this.#host.wrote?.({ undo: r.undo ?? [], trace: { group } }, said); this.#host.announce?.(said); }
    if (run !== this.#run) return; // stopped or started again meanwhile: the step was reset
    if (done) dk.done = done; else dk.err = r?.why || N.failed;
    this.#sendRoles(ok ? 'wrote' : 'failed'); this.#host.render();
  }
  async #rolesUndo() {
    const dk = this.#dk; if (!dk?.done || !this.#sendRoles('undo')) return;
    const run = this.#run;
    this.#host.render();
    try {
      await this.#host.undo(dk.done.group);
      this.#host.announce?.(W.colour.roles.undone);
      if (run !== this.#run) return; // the person moved on meanwhile: the undo is said, the step in hand is theirs
      this.#dk = null; this.#sendRoles('undone'); this.#host.render(); return;
    }
    catch (error) { if (run !== this.#run) return; dk.err = error?.message || W.colour.roles.failed; this.#sendRoles('undoFailed'); }
    this.#host.render();
  }
  // the server reads the theme again after an undo: ask until the names the undo took away are gone (about 5 seconds at most)
  async #settledTheme(gone) {
    for (let i = 0; i < 10; i++) {
      await loadPalette(true).catch(() => {});
      const declared = declaredColours();
      if (!declared || !gone.some((n) => declared.has(n))) return;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  async #renameUndo() {
    const rn = this.#rn; if (!rn?.done || !this.#sendNames('undo')) return;
    this.#host.render();
    const run = this.#run;
    try {
      await this.#host.undo(rn.done.group);
      this.#host.announce?.(W.colour.names.undone);
      if (run !== this.#run) return;
      this.#rn = null; this.#sendNames('undone'); keep({ state: 'read', pass: this.#pass, done: Object.fromEntries(this.#done) });
      await this.#settledTheme(rn.done.to ?? Object.values(rn.plan?.map ?? {}));
      if (run !== this.#run) return;
      this.#rn = null; await this.#readPass(this.#pass); return;
    }
    catch (error) { if (run !== this.#run) return; rn.err = error?.message || W.colour.names.failed; this.#sendNames('undoFailed'); }
    this.#host.render();
  }

  // a click inside the panel's body; true when it was ours
  click(target) {
    const act = target.closest?.('[data-cu]')?.dataset.cu;
    if (!act) return false;
    if (act === 'apply') this.#apply();
    else if (act === 'apply-all') this.#applyAll();
    else if (act === 'preview') this.#togglePreview(true);
    else if (act === 'cancel') this.#togglePreview(false);
    else if (act === 'skip' || act === 'next') this.#next();
    else if (act === 'undo') this.#undo();
    else if (act === 'names-open') { this.#sendNames('show'); this.#host.render(); }
    else if (act === 'names-close') { this.#sendNames('hide'); this.#rn.err = null; this.#host.render(); }
    else if (act === 'names-go') this.#rename();
    else if (act === 'names-undo') this.#renameUndo();
    else if (act === 'roles-open') { this.#sendRoles('show'); this.#host.render(); }
    else if (act === 'roles-close') { this.#sendRoles('hide'); this.#dk.err = null; this.#host.render(); }
    else if (act === 'roles-go') this.#makeRoles();
    else if (act === 'roles-undo') this.#rolesUndo();
    else if (act === 'site') this.#readSite();
    else if (act === 'retry') { if (this.#sw) this.#readPass(this.#pass); else this.#read(); }
    else if (act === 'copy') { const t = this.#el?.querySelector?.('.cmd code')?.textContent ?? ''; navigator.clipboard?.writeText(t).catch(() => {}); this.#host.announce?.(W.copied); }
    else if (act === 'close') this.#host.close();
    return true;
  }
  mount(el) { this.#el = el; }

  // this page's styles as the show's roles, largest first: each one's chip (its value: the size most of its places have
  // now, rolling to the style's), its places' line boxes, and setting it
  #steps() {
    if (this.#sw) return this.#sw.steps();
    const names = namesOf(this.#p.roles);
    // a size as the page draws it: the most common computed size among the places (a fluid style at this width)
    const drawn = (els) => { const n = els.map((el) => parseFloat(getComputedStyle(el).fontSize)).filter(Number.isFinite); return n.sort((a, b) => n.filter((v) => v === b).length - n.filter((v) => v === a).length)[0] ?? null; };
    return this.#page.roles.filter((x) => x.here.length).map(({ role, here }) => {
      const els = () => here.flatMap((m) => [...document.querySelectorAll(sameStamp(m.stamp))]);
      const from = drawn(els()), to = fluidPx(role.bundle) ?? from;
      return {
        // its icon: "Ag" in the style's own weight, sized by its rank (every text role is one property, so the drawing is the style)
        role, name: names.get(role.name), from, chip: { label: `${names.get(role.name)}: ${shown(from)} to ${shown(to)}`, icon: `<span class="ag" style="font-size:${Math.max(9, Math.min(15, 6 + (to ?? 14) / 4))}px;font-weight:${role.bundle.weight ?? 400};text-transform:${role.bundle.transform === 'uppercase' ? 'uppercase' : 'none'}">${role.bundle.transform === 'uppercase' ? 'AG' : 'Ag'}</span>`, from },
        to,
        bands: () => els().map((el) => ({ rect: () => el.getBoundingClientRect(), kind: 'line' })),
        morph: (animate) => this.#preview.setRole(role, animate ? (el, set) => ease(el, set, { blur: true }) : null, this.#p?.prose?.lineHeight),
      };
    });
  }
  // the show: the roles one at a time, marked, rolled and eased; resolves when every role is set
  async #play() {
    this.#show?.abort();
    const stop = (this.#show = new AbortController());
    const run = this.#run; // the show belongs to the move that started it; a later move settles it itself
    this.#marks ??= new Marks(this.#el.getRootNode());
    this.#guides ??= new PageGuides(this.#el.getRootNode());
    const chips = [...this.#el.querySelectorAll('.sh-chip')];
    // each step keeps its value before (the chip's) and the look of its pass: the guides it is drawn with (show-motion.js)
    const LOOK = { colour: 'ring', icons: 'square', radius: 'arc', sizes: 'height', shadows: 'ring', speeds: 'ring', states: 'ring' };
    const look = LOOK[PASSES[this.#pass]], unit = { states: '%', speeds: 'ms' }[PASSES[this.#pass]];
    const steps = this.#steps().map((x, i) => ({ ...x, from: x.from ?? x.chip?.from, ...(look && !x.look ? { look } : {}), ...(unit ? { unit } : {}), name: x.name ?? x.chip?.name?.split(' ')[0], chip: chips[i] }));
    await (this.#sw?.beat === 'all' ? playAll : play)(steps, { marks: this.#marks, guides: this.#guides, signal: stop.signal });
    if (run !== this.#run) return;
    if (this.#show === stop) this.#show = null;
  }
  #guides = null; // the motion module's guides on the page (show-motion.js)
  #settle() { this.#show?.abort(); this.#show = null; this.#marks?.clear(); this.#guides?.clear(); }
  #togglePreview(on) {
    if (on && this.#state === 'ready') {
      this.#send('preview'); this.#listen(true); this.#host.render(); this.#host.announce?.(W.previewing(this.#moves()));
      return this.#play();
    }
    if (!on && this.#state === 'preview') { this.#run++; this.#settle(); if (this.#sw) this.#sw.clear(); else this.#preview.clear(glide); this.#send('cancel'); this.#listen(false); this.#held = false; }
    this.#host.render();
  }

  // the styles written once (the theme's tokens and utilities), and only this page's places swapped, as one step
  async #apply() {
    if (!['ready', 'preview'].includes(this.#state)) return;
    if (this.#sw) return this.#applySwaps();
    const w = this.#p.write ?? {}, sites = new Set(this.#page.roles.flatMap((x) => x.here).map((m) => `${m.site.file}:${m.site.line}:${m.site.column}`));
    const swaps = (w.swaps ?? []).map((f) => ({ ...f, edits: (f.edits ?? []).filter((e) => sites.has(`${f.file}:${e.line}:${e.column}`)) })).filter((f) => f.edits.length);
    const run = ++this.#run;
    if (this.#state === 'ready') await this.#togglePreview(true); // Apply plays the show too
    // Esc during the show took it back, or a second Enter took over: this Apply is over
    if (run !== this.#run || this.#state !== 'preview') return;
    this.#settle(); this.#listen(false);
    if (this.#held) { this.#held = false; this.#preview.show(this.#p, null); }
    if (!this.#mayWrite()) return;
    this.#send('write'); this.#host.render();
    const group = `cleanup-text-${Date.now().toString(36)}`;
    const files = new Set(swaps.map((f) => f.file)).size, places = swaps.reduce((n, f) => n + f.edits.length, 0), said = W.saved(places, files);
    const landed = (undo = []) => {
      // closed while it was written: the step is History's to say (the host hands it on), nothing comes back on screen
      if (run === this.#run) {
        this.#saved = { group, places, files, refused: this.#saved?.group === group ? this.#saved.refused : 0 };
        this.#done.set('text', 'done'); this.#send('landed');
        keep({ state: 'done', pass: 0, saved: this.#saved, page: kept_, done: Object.fromEntries(this.#done) });
      }
      this.#host.wrote?.({ undo, trace: { group } }, said);
    };
    const { census: _c, roles: _r, ...kept_ } = this.#page;
    // the page hears the whole result before the reload the write may cause (hosts/vite.ts): kept, so it comes back done
    // landed when anything was written, refusals or not (blueprint.js #applyStyles)
    const heard = (e) => { const r = e.detail?.results; if (r && [...(r.tokens ?? []), ...(r.css ?? []), ...(r.swaps ?? [])].some((x) => x.ok && (!Array.isArray(x.applied) || x.applied.length))) landed(e.detail.undo); };
    // a reload before the answer (the dev server's, or the person's) comes back to this record: the trace says if it landed
    keep({ state: 'writing', pass: 0, group, said, saved: { group, places, files }, page: kept_, done: Object.fromEntries(this.#done) });
    addEventListener('plumb:applied', heard, { once: true });
    try {
      // answered: a dev server that restarts mid-write never answers; the change log says whether it landed
      const r = await answered(this.#host.write({ tokens: w.tokens ?? [], css: w.css ?? [], swaps }, said, { step: W.pass.text, laws: LAWS, group }), group);
      if (r?.lost && !r.landed) throw new Error(W.lost);
      if (!r?.lost && !r?.ok) throw new Error(r?.why ?? W.couldNot);
      if (run === this.#run) this.#saved = { group, refused: r.refused?.length ?? 0 };
      landed(r.undo);
      // the page now draws the styles from its own classes: the preview's inline values (the same) are let go
      this.#life.frame(() => this.#preview.clear((el, f) => f()));
      this.#host.announce?.(`${W.pass.text}: ${said}`);
    } catch (error) { if (run === this.#run) { keep(null); this.#preview.clear(glide); this.#send('failed'); this.#err = error?.message ?? W.couldNot; } }
    finally { removeEventListener('plumb:applied', heard); }
    this.#host.render();
  }
  // every step kept on the page, and the one in hand, written as one change with one Undo (owner, 2026-11-20: "Apply
  // all"). One write, not one per step: a write can reload the page, and the next step's would be lost with it
  #keptPasses() { return PASSES.filter((p, i) => this.#done.get(p) === 'kept' || (i === this.#pass && ['ready', 'preview'].includes(this.#state))); }
  async #applyAll() {
    if (!['ready', 'preview'].includes(this.#state)) return;
    const passes = this.#keptPasses();
    if (passes.length < 2) return this.#apply();
    const run = ++this.#run;
    if (this.#state === 'ready') await this.#togglePreview(true);
    if (run !== this.#run || this.#state !== 'preview') return;
    this.#settle(); this.#listen(false); this.#held = false;
    if (!this.#mayWrite()) return;
    this.#send('write'); this.#host.render();
    const group = `cleanup-all-${Date.now().toString(36)}`, i = this.#pass;
    try {
      const all = { tokens: [], css: [], swaps: [], props: [] }, refused = [];
      let places = 0;
      for (const k of passes) {
        if (k === 'text') {
          const w = this.#p?.write ?? {}, sites = new Set((this.#page?.roles ?? []).flatMap((x) => x.here).map((m) => `${m.site.file}:${m.site.line}:${m.site.column}`));
          const sw = (w.swaps ?? []).map((f) => ({ ...f, edits: (f.edits ?? []).filter((e) => sites.has(`${f.file}:${e.line}:${e.column}`)) })).filter((f) => f.edits.length);
          all.tokens.push(...(w.tokens ?? [])); all.css.push(...(w.css ?? [])); all.swaps.push(...sw); places += sw.reduce((n, f) => n + f.edits.length, 0);
        } else {
          const e = await this.#swaps[k].edits();
          all.swaps.push(...(e.swaps ?? [])); all.props.push(...(e.props ?? [])); refused.push(...(e.refused ?? [])); places += e.places ?? this.#swaps[k].page?.places ?? 0;
        }
      }
      // one list of edits per file: two steps' edits to one file sent as two lists had the second refused (the first
      // changed the file it was checked against), and the step said it had landed
      const byFile = new Map();
      for (const f of all.swaps) { const k = f.file; if (!byFile.has(k)) byFile.set(k, { ...f, edits: [] }); byFile.get(k).edits.push(...(f.edits ?? [])); }
      all.swaps = [...byFile.values()];
      if (!all.swaps.length && !all.props.length && !all.tokens.length && !all.css.length) throw new Error(refused[0]?.why ?? W.couldNot);
      const files = new Set([...all.swaps, ...all.props, ...all.css].map((x) => x.file).filter(Boolean)).size, said = W.savedAll(passes.map((k) => W.pass[k]), places, files);
      const landed = (undo = []) => {
        if (run === this.#run) {
          this.#saved = { group, places, files, pass: i, refused: refused.length };
          for (const k of passes) this.#done.set(k, 'done');
          this.#send('landed');
          keep({ state: 'done', pass: i, saved: this.#saved, done: Object.fromEntries(this.#done) });
        }
        this.#host.wrote?.({ undo, trace: { group } }, said);
      };
      keep({ state: 'writing', pass: i, group, said, saved: { group, places, files, pass: i, refused: refused.length }, done: Object.fromEntries(this.#done) });
      const r = await answered(this.#host.write(all, said, { step: W.pass[PASSES[i]], laws: LAWS, group }), group);
      if (r?.lost && !r.landed) throw new Error(W.lost);
      if (!r?.lost && !r?.ok) throw new Error(r?.why ?? W.couldNot);
      // what the write left as it was is said, not counted as landed
      const left = (r?.refused ?? []).length;
      if (left) { refused.push(...r.refused); if (run === this.#run) this.#err = W.partlyApplied(left); }
      landed(r.undo);
      // the page now draws every step from its own classes: the previews (the same values) are let go
      this.#life.frame(() => { this.#preview.clear((el, f) => f()); for (const k of passes) this.#swaps[k]?.clear(); });
      this.#host.announce?.(left ? `${said}. ${W.partlyApplied(left)}` : said);
    } catch (error) { if (run === this.#run) { keep(null); this.#send('failed'); this.#err = error?.message ?? W.couldNot; } }
    this.#host.render();
  }
  // a class-swap pass written: one class swap per write, through each class's site, as one step
  async #applySwaps() {
    const k = PASSES[this.#pass], i = this.#pass, sw = this.#sw, S = W[k];
    const run = ++this.#run;
    if (this.#state === 'ready') await this.#togglePreview(true); // Apply plays the show too
    if (run !== this.#run || this.#state !== 'preview') return; // taken back by Esc, or taken over by a second Enter
    this.#settle(); this.#listen(false);
    if (this.#held) { this.#held = false; sw.show(); }
    if (!this.#mayWrite()) return;
    this.#send('write'); this.#host.render();
    const group = `cleanup-${k}-${Date.now().toString(36)}`;
    try {
      const { swaps, refused, places: wrote, props = [] } = await sw.edits();
      if (!swaps.length && !props.length) throw new Error(refused[0]?.why ?? S.couldNot);
      // the places written when the pass counts them (a refused edit is not a place that now follows)
      const files = new Set([...swaps, ...props].map((x) => x.file)).size, places = wrote ?? sw.page.places, said = S.saved(places, files);
      const page = this.#page && (({ census: _c, roles: _r, ...rest }) => rest)(this.#page);
      const landed = (undo = []) => {
        if (run === this.#run) {
          this.#saved = { group, places, files, pass: i, refused: refused.length };
          this.#done.set(k, 'done'); this.#send('landed');
          keep({ state: 'done', pass: i, saved: this.#saved, page, swap: sw.page, done: Object.fromEntries(this.#done) });
        }
        this.#host.wrote?.({ undo, trace: { group } }, said);
      };
      keep({ state: 'writing', pass: i, group, said, saved: { group, places, files, pass: i, refused: refused.length }, page, swap: sw.page, done: Object.fromEntries(this.#done) });
      const r = await answered(this.#host.write({ tokens: [], css: [], swaps, props }, said, { step: W.pass[k], laws: SWAP_LAWS[k], group }), group);
      if (r?.lost && !r.landed) throw new Error(W.lost);
      if (!r?.lost && !r?.ok) throw new Error(r?.why ?? S.couldNot);
      refused.push(...(r?.refused ?? [])); // what the write itself left as it is (a partly landed step)
      landed(r.undo);
      // the page now draws the change from its own classes: the preview's inline values (the same) are let go
      this.#life.frame(() => sw.clear());
      this.#host.announce?.(`${W.pass[k]}: ${said}`);
    } catch (error) { if (run === this.#run) { keep(null); sw.clear(); this.#send('failed'); this.#err = error?.message ?? S.couldNot; } }
    this.#host.render();
  }
  async #undo() {
    if (!this.#saved) return;
    const i = this.#saved.pass ?? 0, k = PASSES[i], said = (i ? W[k] : W).undone;
    keep({ state: 'read', pass: i, said, done: Object.fromEntries(this.#done) });
    const run = ++this.#run;
    try {
      await this.#host.undo(this.#saved.group);
      if (run !== this.#run) return; // closed while it was taken back
      this.#saved = null;
      this.#done.delete(k);
      if (!i) this.#pass = 0;
      await (i ? this.#readPass(i) : this.#read());
      this.#host.announce?.(said);
    }
    catch (error) { if (run !== this.#run) return; keep(null); this.#err = error?.message ?? W.couldNot; this.#send('failed'); this.#host.render(); }
  }

  // keys while a clean-up runs (the fix panel passes the key's name): true when handled
  key(k) {
    if (this.#state === 'idle') return false;
    if (k === 'Enter' && ['ready', 'preview'].includes(this.#state)) { if (this.#keptPasses().length > 1) this.#applyAll(); else this.#apply(); return true; }
    if ((k === 'p' || k === 'P') && this.#state === 'ready') { this.#togglePreview(true); return true; }
    if (k === 'ArrowRight' && (['ready', 'nothing'].includes(this.#state) || (this.#state === 'preview' && this.#hasNext()) || (this.#state === 'done' && (this.#pass === 0 || this.#hasNext())))) { this.#next(); return true; }
    // Space is Blueprint's (hold to use the page) except while previewing, where held Space compares (#space)
    if (k === ' ') return this.#state === 'preview';
    return k !== 'Escape' && this.running; // nothing else reaches the fixes underneath while a clean-up runs
  }
  // held Space while previewing: the page as it was, back on release. Listened for only while previewing
  #space = (e) => {
    if (e.key !== ' ' || this.#state !== 'preview') return;
    const sw = this.#sw;
    if (e.type === 'keydown' && !this.#held) { this.#settle(); this.#held = true; if (sw) sw.clear(); else this.#preview.clear((el, f) => f()); }
    if (e.type === 'keyup' && this.#held) { this.#held = false; if (sw) sw.show(); else this.#preview.show(this.#p, null); }
  };
  #listen(on) { for (const t of ['keydown', 'keyup']) (on ? addEventListener : removeEventListener)(t, this.#space, true); }
  // Esc: the preview first, then the clean-up
  escape() {
    if (this.#state === 'preview') { this.#togglePreview(false); return true; }
    if (this.#state !== 'idle') { this.#host.close(); return true; }
    return false;
  }
}
