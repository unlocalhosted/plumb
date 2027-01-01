/* ─────────────────────────────────────────────────────────
 * HELP · React Plumber overlay
 *
 * Every gesture in one place, and a word the first time each mode is used, so nobody has to read a brief to find
 * Alt + double-click or J/K (docs/briefs/editor-roadmap.md, DX).
 *
 *  sheet   the dock's ? button, or ? anywhere the page isn't being typed in: a card above the dock listing the gestures
 *          by what you're doing (inspect, edit text, blueprint). Esc or ? again closes it; it rises from the
 *          dock's corner
 *  hint    the first time blueprint is turned on, the first time Alt is held, and the first time words are edited, one
 *          line above the dock says what to do next. Each is said once per browser (localStorage; when storage is
 *          unavailable it is said once per page load) and goes after a few seconds or at the next key or click
 *          anywhere: a tip never stands in the way of what the person does next, so it takes no key, Esc included
 * ───────────────────────────────────────────────────────── */
import { esc } from './choices.js';
import { Scope } from './scope.js';
import { handBack } from './surface.js';

export const HELP_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5" stroke="currentColor" stroke-width="1.2" fill="none"/><path d="M4.6 4.6a1.45 1.45 0 1 1 2 1.35c-.4.18-.6.48-.6.9v.35" stroke="currentColor" stroke-width="1.2" fill="none" stroke-linecap="round"/><circle cx="6" cy="8.85" r=".7" fill="currentColor"/></svg>';

// What works everywhere, then the open tab's own keys: a person reads the few that matter where they are, never all of them
const KEYS = [
  ['Anywhere', [
    ['Alt + B', 'Check this page'],
    ['1  2  3', 'Fix, Shape, Break it'],
    ['Alt + click', 'Change what you click'],
    ['Double-click', 'Edit text in place'],
    ['Esc', 'Back a step, then close'],
  ]],
  ['Inspect', [
    ['Alt', 'Hold to inspect what’s under the pointer'],
    ['Alt + two-finger scroll', 'Up to the parent, down to the child'],
  ]],
  ['Edit text', [
    ['Alt + double-click', 'Edit text in a button, card or link'],
    ['↵ or click away', 'Apply the edit'],
    ['Esc', 'Undo the edit'],
  ]],
  ['Fix', [
    ['↵', 'Start, then fix it in your code'],
    ['←  →', 'Previous or next fix'],
    ['↑  ↓', 'Try another option'],
    ['K', 'Keep as is'],
    ['Space', 'Hold to use the page'],
  ]],
  ['Break it', [
    ['Alt + S', 'Open it here'],
    ['←  →', 'Another way to break it'],
    ['↑  ↓', 'Another thing that broke'],
    ['F', 'Broken, then fixed'],
  ]],
  ['Shape', [
    ['Alt + D', 'Open it here'],
    ['R  T  S', 'Its text roles, a tidier system, its spaces'],
    ['←  →', 'Previous or next miss'],
  ]],
  ['Break a request', [
    ['Alt + R', 'Up to three requests worth breaking, each beside the control that sends it'],
    ['↵', 'Arm the fault in hand: fail, slow, out of order, or press twice'],
    ['←  →', 'Another fault'],
    ['↑  ↓', 'Another request'],
    ['C', 'Copy what the page did as an issue'],
    ['Esc', 'Let go of what is held'],
  ]],
];

const HINTS = {
  blueprint: 'Click anything to fix it · ← → next fix · hold Space to use the page',
  inspect: 'Click anything to change it',
  words: '↵ or click away to apply · Esc to undo',
};
const HOLD = 6000;

export const HELP_CSS = `
  .hp { position: fixed; inset-inline-end: var(--pl-space-6); inset-block-end: max(calc(var(--pl-space-6) + var(--pl-tag-h) + var(--pl-space-4)), var(--pl-floor, 0px)); width: 340px;
    max-width: calc(100vw - 2 * var(--pl-space-6)); max-height: calc(100vh - var(--pl-space-6) - max(calc(var(--pl-space-6) + var(--pl-tag-h) + var(--pl-space-4)), var(--pl-floor, 0px))); overflow-y: auto; overscroll-behavior: contain;
    pointer-events: auto;
    padding: var(--pl-space-5) var(--pl-space-5) var(--pl-space-4); box-sizing: border-box; opacity: 0; translate: 0 4px;
    transition: opacity var(--pl-dur-feedback) var(--pl-ease-out), translate var(--pl-dur-feedback) var(--pl-ease-out); }
  .hp[data-on] { opacity: 1; translate: 0 0; }
  .hp .title { font: var(--pl-card-title); margin-bottom: var(--pl-space-3); }
  .hp[data-tab="Fix"] [data-for]:not([data-for="Anywhere"], [data-for="Fix"]), .hp[data-tab="none"] :is([data-for="Fix"], [data-for="Shape"], [data-for="Break it"], [data-for="Break a request"]) { display: none; }
  .hp h3 { margin: var(--pl-space-4) 0 var(--pl-space-2); font: var(--pl-card-label); letter-spacing: var(--pl-tracking-caps); text-transform: uppercase; color: var(--pl-text-secondary); }
  .hp dl { display: grid; grid-template-columns: 11.5em 1fr; column-gap: var(--pl-space-5); row-gap: var(--pl-space-2); margin: 0; }
  .hp dt { font: var(--pl-card-code); color: var(--pl-text-primary); overflow-wrap: break-word; } /* a long key wraps in its column, never runs into its words (U29) */
  .hp dd { margin: 0; font: var(--pl-card-meta); color: var(--pl-text-secondary); }
  .tip { position: fixed; inset-inline-end: var(--pl-space-6); inset-block-end: max(calc(var(--pl-space-6) + var(--pl-tag-h) + var(--pl-space-4)), var(--pl-floor, 0px)); max-width: min(440px, calc(100vw - 2 * var(--pl-space-6)));
    display: flex; align-items: center; gap: var(--pl-space-4); padding: var(--pl-space-3) var(--pl-space-3) var(--pl-space-3) var(--pl-space-5); box-sizing: border-box; pointer-events: auto;
    font: var(--pl-card-meta);
    opacity: 0; translate: 0 4px; transition: opacity var(--pl-dur-feedback) var(--pl-ease-out), translate var(--pl-dur-feedback) var(--pl-ease-out); }
  .tip[data-on] { opacity: 1; translate: 0 0; }
  .tip button { all: unset; cursor: pointer; padding: 3px var(--pl-space-4); border-radius: var(--pl-radius-tag); font: var(--pl-card-label); color: var(--pl-text-secondary); }
  .tip button:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 1px; }
  @media (hover: hover) and (pointer: fine) { .tip button:hover { background: var(--pl-bg-surface-hover); color: var(--pl-text-primary); } }
  @media (prefers-reduced-motion: reduce) { .hp, .tip { transition: none; translate: 0 0; } }
`;

const store = {
  seen(key) { try { return localStorage.getItem(`plumb:hint:${key}`) === '1'; } catch { return false; } },
  mark(key) { try { localStorage.setItem(`plumb:hint:${key}`, '1'); } catch {} },
};

// The help sheet (the dock's ? button): closed or open.
/** @machine */
export const HELP_SHEET = {
  id: 'help-sheet',
  owner: 'Help',
  field: '#sheetState',
  initial: 'closed',
  cancel: ['close'],
  states: {
    closed: { on: { open: 'open' }, ignores: ['close'] },
    open:   { on: { close: 'closed' }, ignores: ['open'] },
  },
};
// The one line about a mode, the first time it is used: hidden, or shown until the next thing the person does.
/** @machine */
export const HELP_HINT = {
  id: 'help-hint',
  owner: 'Help',
  field: '#hintState',
  send: '#sendHint',
  initial: 'hidden',
  cancel: ['dismiss'],
  states: {
    hidden: { on: { show: 'shown' }, ignores: ['dismiss'] },
    shown:  { on: { dismiss: 'hidden' }, ignores: ['show'] },
  },
};

export class Help {
  #sheet; #hint; #button; #avoid; #quiet; #said = new Set();
  #sheetState = HELP_SHEET.initial;
  #send(event) {
    const next = HELP_SHEET.states[this.#sheetState]?.on?.[event];
    if (next) this.#sheetState = next;
    return !!next;
  }
  #hintState = HELP_HINT.initial;
  #sendHint(event) {
    const next = HELP_HINT.states[this.#hintState]?.on?.[event];
    if (next) this.#hintState = next;
    return !!next;
  }
  // what a shown hint starts (its timers, its placing, the listeners that take it away): dismissing it ends them all
  #hintScope = new Scope();
  #sheetScope = new Scope(); // the open sheet's frame: closing it ends it

  // button: the dock's ? button
  // avoid() → the rects the hint never covers (the fix bar): it sits above them, as they are now (a bar that appears or
  // grows after the hint is said moves it up); quiet() → true while something else owns the screen (a card): the tip goes
  #opened = null;
  constructor(root, { button, avoid, quiet, opened }) {
    this.#button = button; this.#avoid = avoid; this.#quiet = quiet; this.#opened = opened;
    this.#sheet = Object.assign(document.createElement('section'), { className: 'hp pl-card', hidden: true });
    this.#sheet.setAttribute('role', 'dialog');
    this.#sheet.setAttribute('aria-label', 'Keyboard shortcuts');
    this.#sheet.tabIndex = -1;
    this.#sheet.innerHTML = `<div class="title">Keyboard shortcuts</div>${KEYS.map(([head, rows]) => `<h3 data-for="${esc(head)}">${esc(head)}</h3><dl data-for="${esc(head)}">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`).join('')}`;
    this.#hint = Object.assign(document.createElement('div'), { className: 'tip pl-card', hidden: true });
    this.#hint.setAttribute('role', 'status');
    root.append(this.#sheet, this.#hint);
    button.addEventListener('click', () => this.toggle());
    this.#hint.addEventListener('click', (e) => { if (e.target.closest('button')) this.#unhint(); });
  }

  get open() { return this.#sheetState === 'open'; }
  occluders() { return [this.#sheet, this.#hint].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()); }

  toggle(on = !this.open) {
    this.#button.setAttribute('aria-pressed', String(on));
    if (!on) { this.#sheetScope.end(); this.#send('close'); this.#sheet.removeAttribute('data-on'); this.#sheet.hidden = true; return; }
    this.#opened?.(); // one pop-up at a time (widget.js #owner)
    this.#unhint();
    this.#send('open');
    this.#sheet.dataset.tab = this.#button.getRootNode().host?.hasAttribute('data-blueprint') ? 'Fix' : 'none';
    this.#sheet.hidden = false;
    this.#sheetScope.end(); this.#sheetScope = new Scope();
    this.#sheetScope.frame(() => this.#sheet.setAttribute('data-on', ''));
    this.#sheet.focus({ preventScroll: true });
  }

  // The first time a mode is used, its words, once, for a surface that says them itself (the dock's line: one surface,
  // docs/briefs/one-surface.md, layer 5); null when they have been said
  once(key) { if (this.#said.has(key) || store.seen(key)) return null; this.#said.add(key); store.mark(key); return HINTS[key]; }

  // The first time a mode is used: one line about what to do next.
  hint(key) {
    if (this.#said.has(key) || store.seen(key) || this.open || this.#quiet?.()) return;
    this.#said.add(key);
    store.mark(key);
    this.#hintScope.end(); this.#hintScope = new Scope();
    const scope = this.#hintScope;
    this.#sendHint('show');
    this.#hint.innerHTML = `<span>${esc(HINTS[key])}</span><button type="button" aria-label="Dismiss">Got it</button>`;
    this.#hint.hidden = false;
    this.#place();
    // the surfaces it keeps clear of come and go while it shows (Blueprint's bar arrives after the Alt that said it)
    const fit = () => { this.#place(); scope.timeout(fit, 120); };
    scope.timeout(fit, 120);
    scope.frame(() => this.#hint.setAttribute('data-on', ''));
    scope.timeout(() => this.#unhint(), HOLD);
    // the next thing the person does takes the tip away (after this task, so the key that opened the mode doesn't); a
    // hint dismissed before then adds nothing (its scope has ended)
    scope.timeout(() => { scope.listen(window, 'keydown', this.#unhint, true); scope.listen(window, 'pointerdown', this.#unhint, true); }, 0);
  }
  #place() {
    if (this.#hintState !== 'shown') return;
    if (this.#quiet?.()) return this.#unhint();
    this.#hint.style.removeProperty('inset-block-end');
    const r = this.#hint.getBoundingClientRect(), over = (this.#avoid?.() ?? []).filter((a) => a?.width && r.left < a.right && a.left < r.right && r.top < a.bottom && a.top < r.bottom);
    if (over.length) this.#hint.style.insetBlockEnd = `${innerHeight - Math.min(...over.map((a) => a.top)) + 8}px`;
  }
  #unhint = () => {
    this.#hintScope.end();
    this.#sendHint('dismiss');
    this.#hint.removeAttribute('data-on');
    this.#hint.hidden = true;
  };

  // Esc closes the sheet first. True when used.
  escape() {
    if (this.open) { this.toggle(false); handBack(this.#button, this.#sheet); return true; }
    return false;
  }
}
