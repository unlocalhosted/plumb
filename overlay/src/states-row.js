/* ─────────────────────────────────────────────────────────
 * STATES ROW · React Plumber overlay (docs/briefs/every-state.md, design A on /design/every-state)
 *
 * Point at a component and a small row of its states sits beside it, the one it is in lit. Click one (or ← →) and the
 * real component goes there, on your page, with your data: every-state.js plays the way in. Esc puts it back.
 *
 *  follow(el)  the element the X-ray is on (Alt held): the row asks for the states of the component it is in, and
 *              sits above that component, never over it. It stays while the pointer is on the component or on the row,
 *              Alt held or not, so it can be clicked; the pointer away from both for a moment, it goes
 *  go          a chip: the component goes to that state. In place and at once where its values are known (a state
 *              held as one named value, or one played before: its values were kept); else played, here from the start,
 *              or after loading the page again, the row coming back with it while the steps play
 *  scrub       press on the row and drag across it: each state shown in place passes under the pointer, as it is passed
 *  looking     when the row opens, each state that can be shown in place is shown for a moment and how it looks read,
 *              then the component put back: plumber's marks are on the row before anything is clicked
 *  holding     the component is in a state you chose: the row stays on it, whatever you point at, until Esc
 *  network     a component whose files asked for data (overlay/early.js notes every request and the code that asked)
 *              also gets Loading, Nothing yet, Couldn't load and Slow: its requests held, answered empty, failed or
 *              answered 3 s late from the page's start (Slow is the component a second into the wait; the line says
 *              when the answer lands and whether it pushed the page). A component with no table of its own starts at
 *              Loaded, the page as it is
 *  words       only names at rest. The one line under the row is said only while something happens (playing) or
 *              went wrong (couldn't get there, a failure that looks like the answer, a component that vanishes)
 * ───────────────────────────────────────────────────────── */
import { Scope } from './scope.js';
import { esc } from './choices.js';
import { statesOf, requestsOf, requestsIn, sendsOf, sendsIn, playSend, go, goNet, back, forget, resuming, wanted, machinesIn, versionOf, shown, drawnBy, instant, setState, snapshot, learn, learned, lookAll, restore, fiberOf, heldNow, rootOf } from './every-state.js';

export const STATES_ROW_CSS = `
  .st-row { position: fixed; z-index: 3; display: inline-flex; align-items: center; gap: 2px; padding: 4px; border-radius: 16px;
    background: var(--pl-bg-surface); box-shadow: var(--pl-shadow-tag); touch-action: none; user-select: none; pointer-events: auto;
    animation: st-pop 220ms var(--pl-spring-pop); }
  .st-row[hidden] { display: none; }
  .st-row[data-small] { gap: 0; padding: 2px; border-radius: 13px; }
  .st-row[data-small] button { height: 20px; padding: 0 7px; gap: 4px; border-radius: 10px; font-size: 12px; }
  .st-row button { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border: 0; border-radius: 12px;
    background: transparent; color: var(--pl-ink-2); font: var(--pl-round-w, 600) 13px/1 var(--pl-round); white-space: nowrap; cursor: pointer;
    transition: background 160ms, color 160ms; }
  .st-row button:hover { color: var(--pl-ink); }
  .st-row button:focus-visible { outline: 2px solid var(--pl-pink); outline-offset: 1px; }
  .st-row button[aria-current="true"] { background: var(--pl-pink-block); color: var(--pl-pink-block-on); }
  .st-row button[data-wrong] i { width: 6px; height: 6px; border-radius: 50%; background: var(--pl-coral); }
  .st-row button[aria-current="true"][data-wrong] i { box-shadow: 0 0 0 1.5px var(--pl-pink-block-on); }
  .st-row button[data-net-first]:not(:first-child) { margin-left: 7px; }
  .st-row button[data-net-first]:not(:first-child)::before { content: ''; position: absolute; translate: -12px 0; width: 1px; height: 14px; background: var(--pl-rule); }
  .st-row button { position: relative; }
  .st-line { position: fixed; z-index: 3; padding: 3px 8px; border-radius: 9px; background: var(--pl-bg-surface); box-shadow: var(--pl-shadow-tag);
    font: 500 12px/16px var(--pl-sans); color: var(--pl-ink-2); max-width: min(340px, calc(100vw - 16px)); text-wrap: pretty; pointer-events: none; }
  .st-line[hidden] { display: none; }
  .st-line[data-wrong] { color: var(--pl-coral-block-on); background: var(--pl-coral-block); box-shadow: none; }
  @keyframes st-pop { from { scale: .92; opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .st-row { animation: none; } .st-row button { transition: none; } }
`;

// A state's name as a person says it: camelCase and snake_case split, the first letter up (notCopied → Not copied)
const said = (state) => {
  const w = String(state).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
};
// How a state looks where it shows: the colours of its words, borders and fills, and whether it draws an icon. Two states
// that look the same differ only in their words.
const lookOf = (el) => {
  const seen = new Set();
  for (const e of [el, ...el.querySelectorAll('*')]) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (!r.width || !r.height || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) continue;
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) seen.add(`text ${cs.color}`);
    if (cs.borderTopStyle !== 'none' && parseFloat(cs.borderTopWidth)) seen.add(`border ${cs.borderTopColor}`);
    if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)') seen.add(`fill ${cs.backgroundColor}`);
    if (/^(svg|img)$/i.test(e.tagName)) seen.add(`icon ${e.tagName.toLowerCase()}`);
  }
  return [...seen].sort().join('|');
};
// the looks of the states played in this tab, kept across the reloads that playing asks for
const SEEN = 'plumb:states-seen';
const seenOf = (key) => { try { return JSON.parse(sessionStorage.getItem(SEEN) ?? '{}')[key] ?? {}; } catch { return {}; } };
const keep = (key, state, look) => { try { const all = JSON.parse(sessionStorage.getItem(SEEN) ?? '{}'); all[key] = { ...all[key], [state]: look }; sessionStorage.setItem(SEEN, JSON.stringify(all)); } catch { /* not kept */ } };
// the last step into a state: what it waits on decides whether the state is an answer or a failure
const lastStep = (s) => s?.path?.at(-1) ?? null;
const outcome = (s) => lastStep(s)?.how?.wait?.outcome ?? null;
const triggerOf = (s) => { const t = lastStep(s)?.how?.triggers?.[0]?.element; return t ? `${t.file}:${t.line}:${t.column}` : null; };

// the machine of the component the element sits in most tightly: the one whose root is nearest above it
const nearest = (el, machines) => {
  let best = null, depth = Infinity;
  for (const m of machines) {
    const root = rootOf(m);
    if (!root) continue;
    let d = 0; for (let n = el; n && n !== root; n = n.parentElement) d++;
    const inside = root.contains(el) ? d : root === el ? 0 : 1000;
    if (inside < depth) { depth = inside; best = m; }
  }
  return best ?? machines[0] ?? null;
};

// One phase. hidden → asking (the states of the component pointed at) → shown → playing → holding, Esc → gone (the page
// loads again). `point` is the X-ray on another component, `leave` the pointer gone from it and from the row; while a
// state is held the row stays where it is, whatever is pointed at. `gone` lasts until the page has loaded again.
/** @machine */
export const STATES_ROW = {
  id: 'states-row',
  owner: 'StatesRow',
  field: '#phase',
  token: '#flight',
  initial: 'hidden',
  cancel: ['unmount'],
  states: {
    hidden:  { on: { point: 'asking', resume: 'playing' }, ignores: ['leave', 'unmount'] },
    asking:  { flight: 'ask', on: { found: 'looking', none: 'hidden', leave: 'hidden', unmount: 'hidden' }, ignores: ['point'] }, // a newer point is asked by the same flight
    looking: { flight: 'look', on: { looked: 'shown', point: 'asking', leave: 'hidden', unmount: 'hidden' }, ignores: ['go'] }, // its states shown in turn and read; the component is always put back
    shown:   { on: { point: 'asking', leave: 'hidden', go: 'playing', unmount: 'hidden' } },
    playing: { flight: 'play', on: { played: 'holding', reload: 'gone', lost: 'hidden', back: 'gone', unmount: 'hidden' }, ignores: ['point', 'leave'] }, // Esc while it plays: the way out is never closed
    holding: { on: { go: 'playing', back: 'gone', restored: 'shown', unmount: 'hidden' }, ignores: ['point', 'leave'] }, // Esc: in place when nothing was loaded again for it
    gone:    { final: true, ignores: ['point', 'leave', 'unmount'] }, // the page is loading again
  },
  flights: {
    ask: { ifLeft: 'drop' },
    look: { ifLeft: 'drop' },
    play: { ifLeft: 'drop' },
  },
  promises: {
    looked: { settles: ['looking'], why: 'the row opens whether or not every state could be looked at' },
    asked: { settles: ['asking'], why: 'a component pointed at either shows its states or shows nothing; the row never waits for good' },
    played: { settles: ['playing'], why: 'a chip clicked always ends with the component in that state, or the row saying it could not get there' },
  },
};

// the network states, named for what a person sees, in the order a load goes
const NET = [['hold', 'Loading'], ['empty', 'Nothing yet'], ['fail', 'Couldn’t load'], ['slow', 'Slow']];
// what the component says, for comparing a wait with an empty answer
// where the row can sit by a component, in the order they are tried: above or below it lined up with its left edge
// or with its right edge, or beside it, lined up with its top
const SIDES = ['above', 'above end', 'right', 'below', 'below end', 'left'];
// the room a spot keeps clear round it when it can: under the gap to the component (8), so the component itself never
// makes a spot tight
const MARGIN = 6;
const grow = (b, m) => ({ left: b.left - m, top: b.top - m, right: b.right + m, bottom: b.bottom + m });
// the space the row and its line take on one side of the component (r), the room they need being { w, h }
const boxOf = (s, r, room, gap = 8) => {
  const [y, end] = s.split(' ');
  const left = y === 'right' ? r.right + gap : y === 'left' ? r.left - gap - room.w : end ? r.right - room.w : r.left;
  const top = y === 'above' ? r.top - gap - room.h : y === 'below' ? r.bottom + gap : r.top;
  return { left, top, right: left + room.w, bottom: top + room.h };
};
// where the sentence can sit by the row, in the order they are tried: the row's far side from the component, after
// the row on its line, before it, then the near side (which over the component itself counts as covering a lot)
const LINE_SPOTS = ['far', 'after', 'before', 'near'];
const lineBox = (spot, row, line, far, end, gap = 4) => {
  const v = spot === 'near' ? (far === 'above' ? 'below' : 'above') : far;
  const left = spot === 'after' ? row.right + 2 * gap : spot === 'before' ? row.left - 2 * gap - line.w : end ? row.right - line.w : row.left;
  const top = spot === 'after' || spot === 'before' ? row.top + (row.bottom - row.top - line.h) / 2 : v === 'above' ? row.top - gap - line.h : row.bottom + gap;
  return { left, top, right: left + line.w, bottom: top + line.h };
};
// the last part of an address, as a person names it: `/api/price.json` is price
const lastOf = (p) => (String(p).split('/').filter(Boolean).pop() ?? String(p)).replace(/\.\w+$/, '');
const wordsOf = (file) => drawnBy(file).map((e) => (e.innerText ?? '').replace(/\s+/g, ' ').trim()).join(' | ');

export class StatesRow {
  #phase = STATES_ROW.initial;
  #flight = null; // the ask or the play out: {} per run
  #scope = new Scope(); // what the phase started (listeners, the hide timer, the frame that places the row)
  #row; #line;
  #el = null; // the element pointed at
  #c = null; // the component on show: { file, name, m (its machine, or null), paths (the data it asked for, or null) }
  #at = null; // the chip it is in: `m:<state>` or `net:<mode>`
  #where = null; // where it was on the page (document coordinates), for a state in which it is not drawn
  #wrong = new Set(); // chips it could not be put in
  #problems = new Map(); // chip → what is wrong with it, in words
  #away = 0; // when the pointer left the component and the row, else 0
  #want = null; // the chip under a scrubbing pointer, played once the one before it has landed
  #press = null; // a press on the row: { id, x }, until it lets go
  #side = null; // where the row sits by the component (SIDES), picked when it opens
  #gap = 8; // how far the row sits from the component: 8, closer only to share a tight spot with what is beyond it
  #lineAt = null; // where the sentence sits by the row: { spot (LINE_SPOTS), words it was picked for }

  #send(event) {
    const next = STATES_ROW.states[this.#phase]?.on?.[event];
    if (next) { this.#phase = next; this.#scope.end(); this.#scope = new Scope(); }
    return !!next;
  }

  constructor(root) {
    this.#row = Object.assign(document.createElement('div'), { className: 'st-row', hidden: true });
    this.#row.setAttribute('role', 'toolbar');
    this.#line = Object.assign(document.createElement('div'), { className: 'st-line', hidden: true });
    this.#line.setAttribute('role', 'status');
    root.append(this.#row, this.#line);
    this.#row.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.#go(b.dataset.chip); });
    // scrub: pressed and dragged along the row, each state that can be shown in place follows the pointer
    // the row takes the pointer only once it has moved a few pixels pressed: a click stays the chip's
    this.#row.addEventListener('pointerdown', (e) => { if (e.button === 0) this.#press = { id: e.pointerId, x: e.clientX }; });
    this.#row.addEventListener('pointerup', () => { this.#press = null; });
    this.#row.addEventListener('pointercancel', () => { this.#press = null; });
    this.#row.addEventListener('pointermove', (e) => {
      if (this.#press?.id === e.pointerId && !this.#row.hasPointerCapture(e.pointerId) && Math.abs(e.clientX - this.#press.x) > 3) this.#row.setPointerCapture(e.pointerId);
      if (!this.#row.hasPointerCapture(e.pointerId) || !this.#c) return;
      const b = [...this.#row.querySelectorAll('button')].find((x) => { const r = x.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right; });
      if (!b || !instant(this.#c, this.#seen, b.dataset.chip)) return;
      this.#want = b.dataset.chip;
      if (this.#phase === 'shown' || this.#phase === 'holding') this.#go(this.#want);
    });
    this.#row.addEventListener('keydown', (e) => this.#key(e));
    const want = wanted();
    if (want && this.#send('resume')) this.#comeBack(want);
  }

  get phase() { return this.#phase; }

  /** The element the X-ray is on, or null. */
  follow(el) {
    if (!el) return; // the X-ray let go (Alt up): the row stays while the pointer is on it or its component
    this.#el = el;
    if ((this.#phase === 'shown' || this.#phase === 'looking') && this.#inside(el)) return; // the X-ray drawn again over the same component
    if (!this.#send('point')) { if (this.#phase === 'asking') this.#ask(el); return; }
    this.#ask(el);
  }

  destroy() { this.#flight = null; this.#send('unmount'); this.#scope.end(); this.#row.remove(); this.#line.remove(); }

  // the component on the page: its machine's root, else the outermost element its file draws
  #anchor() {
    const c = this.#c;
    return (c?.m ? rootOf(c.m) : null) ?? (c ? drawnBy(c.file)[0] : null) ?? null;
  }

  // the element is the shown component's own: inside it, and drawn by its file (a component nested inside it is its own)
  #inside(el) {
    const root = this.#anchor();
    const file = (el.closest('[data-plumb-source]')?.getAttribute('data-plumb-source') ?? '').replace(/:\d+:\d+(#.*)?$/, '');
    return !!root && (root === el || root.contains(el)) && file === this.#c?.file;
  }

  // the pointer on the component (a little round it) or on the row keeps the row; away from both for 400ms, it goes
  #watch() {
    const near = (r, x, y, m) => x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
    this.#away = 0;
    this.#scope.listen(window, 'pointermove', (e) => {
      const root = this.#anchor() ?? this.#el;
      const on = near(this.#row.getBoundingClientRect(), e.clientX, e.clientY, 4) || (root && near(root.getBoundingClientRect(), e.clientX, e.clientY, 12));
      if (on) { this.#away = 0; return; }
      if (this.#away) return;
      const at = (this.#away = performance.now());
      this.#scope.timeout(() => { if (this.#away === at && this.#send('leave')) { this.#flight = null; this.#hide(); } }, 400);
    }, { capture: true, passive: true });
  }

  async #ask(el) {
    const flight = (this.#flight = {});
    let machines = [], data = null, sends = [];
    let version = '';
    try {
      [machines, data, sends] = await this.#scope.wait(Promise.all([statesOf(el).catch(() => []), requestsOf(el).catch(() => null), sendsOf(el).catch(() => [])]));
      version = await this.#scope.wait(versionOf(machines[0]?.file ?? data?.file ?? ''));
    } catch { /* nothing */ }
    if (this.#flight !== flight) return;
    this.#flight = null;
    const m = nearest(el, machines.filter((x) => x.states?.filter((s) => s.reachable).length >= 2));
    if (!m && !data && !sends.length) { if (this.#send('none')) this.#hide(); return; }
    const file = m?.file ?? data?.file ?? el.closest('[data-plumb-source]').getAttribute('data-plumb-source').replace(/:\d+:\d+(#.*)?$/, '');
    this.#c = { file, name: data?.name ?? m?.function ?? file.split('/').pop().replace(/\.[jt]sx?$/, ''), m, paths: data?.paths ?? null, sends, version };
    if (m) this.#c.start = `m:${heldNow(m) ?? m.initial}`;
    this.#at = this.#start(); this.#wrong.clear();
    // the page is at its start: its values kept, for Esc and for scrubbing back to it
    const root = this.#anchor();
    if (!wanted()) { learn(this.#seen, this.#at, snapshot(this.#c)); if (root) keep(this.#seen, this.#at, lookOf(root)); }
    this.#judge();
    if (this.#send('found')) this.#lookAround();
  }

  // each state that can be shown in place and has not been seen yet: shown for a moment, how it looks read, then put back
  async #lookAround() {
    const c = this.#c, seen = seenOf(this.#seen);
    const chips = this.#chips().map((x) => x.id).filter((id) => id !== this.#at && !seen[id] && instant(c, this.#seen, id));
    const flight = (this.#flight = {});
    if (chips.length) {
      this.#draw('Looking at each state…');
      const looks = await this.#scope.wait(lookAll(c, this.#seen, chips, lookOf).catch(() => ({})));
      if (this.#flight !== flight) return;
      for (const [id, look] of Object.entries(looks)) keep(this.#seen, id, look);
      this.#judge();
    }
    if (this.#flight !== flight) return;
    this.#flight = null;
    if (this.#send('looked')) { this.#draw(); this.#watch(); }
  }

  // where the component was when the row opened: the phase it held (a theme read from storage), else its table's
  // start. Read once and kept, so Esc puts back that, whatever has been played since
  #start() { return this.#c?.start ?? (this.#c?.m ? `m:${this.#c.m.initial}` : 'net:through'); }

  async #go(id) {
    const c = this.#c;
    if (!c || id === this.#at) return;
    if (!this.#send('go')) return;
    const flight = (this.#flight = {});
    const from = this.#at;
    this.#at = id; this.#draw('Playing…'); this.#escape();
    let r;
    try {
      const a = this.#anchor()?.getBoundingClientRect();
      const at = a ? { x: a.left + scrollX, y: a.top + scrollY, w: a.width, h: a.height } : this.#where;
      if (instant(c, this.#seen, id)) r = await this.#scope.wait(setState(c, this.#seen, id));
      else if (id.startsWith('send:')) {
        // its button pressed with the request held or failed: nothing leaves the page, and Esc loads it again
        const [, mode, i] = id.split(':');
        r = await this.#scope.wait(playSend(c, c.sends[Number(i)], mode));
      } else if (id.startsWith('net:')) {
        fiberOf(c); // its component's name, kept with what is asked for: in a state where it draws nothing it is found by it
        // `net:fail:<i>`: one of its requests failing alone, the others answered
        const [, mode, i] = id.split(':');
        r = goNet({ file: c.file, name: c.name, fn: c.fn ?? null, path: c.path ?? null, machine: c.m?.machine ?? null, paths: i === undefined ? c.paths : [c.paths[Number(i)]], all: c.paths, chip: id }, mode, at);
      } else {
        // from a network state, the machine's own states start from a page that loads as it is: loaded again
        r = await this.#scope.wait(go(c.m, id.slice(2), { fresh: from.startsWith('net:') && from !== 'net:through', at }));
        // missed after an answer: played again on a fresh page with that answer an error (the page loads again)
        if (r?.retry === 'error-answer') r = await this.#scope.wait(go(c.m, id.slice(2), { fresh: true, at, errorAnswer: true }));
      }
    } catch (e) { r = { state: id, reached: false, error: e }; }
    if (this.#flight !== flight) return;
    this.#flight = null;
    if (r === null) { this.#send('reload'); this.#draw('Playing…'); return; } // the page loads again; the row comes back with it
    this.#landed({ ...r, chip: id });
    // a scrub that moved on while this one played: the chip under the pointer now
    if (this.#want && this.#want !== this.#at && instant(c, this.#seen, this.#want)) { const next = this.#want; this.#scope.frame(() => this.#go(next)); }
  }

  // after the page loaded again for a state: the row on the same component while its steps play
  async #comeBack(want) {
    const flight = (this.#flight = {});
    this.#at = want.net ? want.net.chip ?? `net:${want.net.mode}` : `m:${want.state}`;
    this.#where = want.at ?? null;
    const machines = want.machine ? await machinesIn(want.file).catch(() => []) : [];
    if (this.#flight !== flight) return;
    const version = await versionOf(want.file);
    if (this.#flight !== flight) return;
    const m = machines.find((x) => x.machine === want.machine) ?? null;
    // the component it named is gone from the code (or the page): nothing is asked for any more
    if (want.machine && !m) { this.#flight = null; forget(); if (this.#send('lost')) this.#hide(); return; }
    this.#c = { file: want.file, name: want.name ?? m?.function ?? want.file.split('/').pop(), fn: want.fn ?? null, path: want.path ?? null, m, paths: want.net?.all ?? want.net?.paths ?? null, version };
    this.#judge();
    this.#draw('Playing…'); this.#escape();
    let r;
    try { r = await this.#scope.wait(resuming()); } catch (e) { r = { state: want.state, reached: false, error: e }; }
    // missed after an answer: once more on a fresh page, with that answer an error
    if (r?.retry === 'error-answer' && m && this.#flight === flight) {
      this.#flight = null;
      if (this.#send('reload')) void go(m, want.state, { fresh: true, at: want.at ?? null, errorAnswer: true });
      return;
    }
    // the data the component asked for this time, for its network chips (a machine's state was played on a page that
    // loaded as it is)
    const data = this.#c.paths ? null : await this.#scope.wait(requestsIn(want.file).catch(() => null));
    const sends = await this.#scope.wait(sendsIn(want.file).catch(() => []));
    if (this.#flight !== flight) return;
    this.#flight = null;
    if (data) this.#c.paths = data.paths;
    this.#c.sends = sends;
    this.#landed({ ...(r ?? { state: want.state, reached: false }), chip: this.#at });
  }

  #landed(r) {
    if (!this.#send('played')) return;
    const chip = r.chip;
    const missed = r.reached === false || r.steps?.some((s) => s && s.done === false);
    if (missed) this.#wrong.add(chip); else this.#wrong.delete(chip);
    const root = this.#anchor();
    if (!missed) keep(this.#seen, chip, root ? lookOf(root) : 'gone');
    if (!missed && chip.startsWith('net:')) keep(this.#seen, `words:${chip}`, wordsOf(this.#c.file));
    // played the honest way: its values kept, so it is shown in place from now on. Not Slow: it is a wait and an
    // answer, played each time
    if (!missed && !r.instant && !r.landing && !chip.startsWith('send:')) learn(this.#seen, chip, snapshot(this.#c)); // drawn or not: found by its name when it draws nothing
    // a press played: what the person saw (anything change? could it be pressed again?), for the judging
    if (!missed && r.send) keep(this.#seen, `sent:${chip}`, r.send);
    this.#judge();
    if (r.landing && !missed) this.#slow(chip, r.landing);
    else this.#draw(missed ? `Couldn’t put it in ${this.#nameOf(chip)}` : this.#problems.get(chip) ?? null);
    this.#scope.listen(window, 'keydown', (e) => {
      if (e.key === 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); this.#back(); }
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && this.#row.matches(':hover')) this.#key(e);
    }, true);
  }

  // Slow, a second in: the line says the answer is on its way, then whether its landing pushed the page
  #slow(chip, landing) {
    this.#draw(this.#problems.get(chip) ?? 'Its answer comes at 3 s…', { calm: !this.#problems.has(chip) });
    this.#scope.wait(landing).then((l) => {
      if (this.#at !== chip) return;
      keep(this.#seen, `moved:${chip}`, l.moved);
      this.#judge();
      this.#draw(this.#problems.get(chip) ?? `Answered after ${(l.ms / 1000).toFixed(1)} s. Nothing on the page moved.`, { calm: !this.#problems.has(chip) });
    }, () => {});
  }

  // Esc while a state plays: the page as it was, at once
  #escape() {
    this.#scope.listen(window, 'keydown', (e) => {
      if (e.key === 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); this.#flight = null; this.#back(); }
    }, true);
  }

  #back() {
    // nothing loaded again for it: the start's values set back in place, the row stays
    const start = learned(this.#seen)[this.#start()];
    // after a press, the app is wherever the press took it: only loading the page again puts it back
    if (this.#phase === 'holding' && !wanted() && start && !this.#at?.startsWith('send:') && this.#send('restored')) {
      this.#want = null;
      const flight = (this.#flight = {});
      this.#scope.wait(restore(this.#c, start)).then(() => { if (this.#flight !== flight) return; this.#flight = null; this.#at = this.#start(); this.#draw(); this.#watch(); });
      return;
    }
    if (!this.#send('back')) return;
    this.#draw('Putting it back…');
    back();
  }

  #key(e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const list = this.#chips(), i = list.findIndex((s) => s.id === this.#at);
    const next = list[i + (e.key === 'ArrowRight' ? 1 : -1)];
    e.preventDefault(); e.stopPropagation();
    if (next) this.#go(next.id);
  }

  // looks are kept for the file's contents as they are: after a change to the code, they are seen again
  get #seen() { return `${this.#c?.file}@${this.#c?.version ?? ''}#${this.#c?.m?.machine ?? 'data'}`; }

  // What looks wrong in the states played in this tab, judged once each side has been seen:
  // - a failure that looks like the answer from the same element: the same colours, only the words differ. An error is
  //   to be seen at a glance, not read for (NN/g's error-message guidelines: visible and distinct)
  // - a component that is not drawn at all when its data fails: nothing on the page says what went wrong
  #judge() {
    this.#problems.clear();
    const looks = seenOf(this.#seen), states = this.#c?.m?.states ?? [];
    for (const bad of states.filter((s) => outcome(s) === 'failure' && looks[`m:${s.state}`])) {
      const good = states.find((s) => outcome(s) === 'answer' && triggerOf(s) === triggerOf(bad) && looks[`m:${s.state}`] === looks[`m:${bad.state}`]);
      if (good) this.#problems.set(`m:${bad.state}`, `When it fails, it looks like it worked: the same colour as ${said(good.state)}, only the words change.`);
    }
    if (looks['net:fail'] === 'gone') this.#problems.set('net:fail', `When its data can’t load, ${this.#c.name} vanishes and nothing on the page says so.`);
    // - one of its requests failing alone, the others answered: the same, for the part that failed
    (this.#c?.paths ?? []).forEach((p, i) => { if (looks[`net:fail:${i}`] === 'gone') this.#problems.set(`net:fail:${i}`, `When only ${lastOf(p)} can’t load, ${this.#c.name} vanishes and nothing on the page says so.`); });
    // - a wait that says there is nothing: the same words as an empty answer, so a person waiting is told it's empty
    const empty = looks['words:net:empty'];
    for (const wait of ['net:hold', 'net:slow']) if (empty && looks[`words:${wait}`] === empty) this.#problems.set(wait, `While its data is on the way, it says there’s nothing: the same words as Nothing yet.`);
    // - an answer that lands late and pushes what's below it: the page jumps under the reader (web.dev/articles/cls).
    //   Under 4 px is rounding, not a jump
    if (looks['moved:net:slow'] >= 4) this.#problems.set('net:slow', `When its data comes late, what’s below ${this.#c.name} jumps ${looks['moved:net:slow']} px as it lands. Keep its space while it loads.`);
    // - a press whose request is on its way: it can be pressed again (a second press sends it twice; NN/g, "Response
    //   Times": a wait with no sign leaves the person pressing again), or nothing shows it is working
    // - a press whose request failed with nothing on the page changed: the person believes it went through
    for (const [key, s] of Object.entries(looks)) {
      const chip = key.startsWith('sent:') ? key.slice(5) : null;
      if (!chip || !s) continue;
      if (chip.startsWith('send:hold:')) {
        if (s.again) this.#problems.set(chip, 'While it sends, it can be pressed again: a second press sends it twice.');
        else if (!s.shows) this.#problems.set(chip, 'While it sends, nothing shows it’s working.');
      } else if (chip.startsWith('send:fail:') && !s.shows) this.#problems.set(chip, 'When sending fails, nothing on the page says so. The person thinks it went through.');
    }
  }

  // the machine's states, the start first, then each by how far in it is; then the data's, in the order a load goes
  #chips() {
    const c = this.#c;
    if (!c) return [];
    const out = [];
    if (c.m) {
      const steps = (s) => (s.state === c.m.initial ? -1 : (s.path ?? []).length);
      const all = c.m.states.filter((s) => s.reachable).map((s, i) => [s, i]).sort((a, b) => steps(a[0]) - steps(b[0]) || a[1] - b[1]);
      for (const [s] of all) out.push({ id: `m:${s.state}`, name: said(s.state) });
    } else out.push({ id: 'net:through', name: c.paths?.length ? 'Loaded' : 'Ready' });
    if (c.paths?.length) NET.forEach(([mode, name], i) => out.push({ id: `net:${mode}`, name, first: i === 0 && !!c.m }));
    // more than one request: each failing alone, the others answered (a page most often breaks on a part, not all)
    if (c.paths?.length > 1) c.paths.forEach((p, i) => out.push({ id: `net:fail:${i}`, name: `Only ${lastOf(p)} fails` }));
    // what a press sends: while it is on its way, and when it fails. More than one: each named by where it goes
    // named by where it sends when there are several, or when the component has a state of the same name
    const taken = new Set(out.map((x) => x.name));
    (c.sends ?? []).forEach((x, i) => {
      const to = c.sends.length > 1 || taken.has('Sending') || taken.has('Couldn’t send') ? ` · ${lastOf(x.path)}` : '';
      out.push({ id: `send:hold:${i}`, name: `Sending${to}`, first: true }, { id: `send:fail:${i}`, name: `Couldn’t send${to}` });
    });
    return out;
  }

  #nameOf(id) { return this.#chips().find((x) => x.id === id)?.name ?? said(id.replace(/^\w+:/, '')); }

  #flagged(id) { return this.#wrong.has(id) || this.#problems.has(id); }

  #hide() { this.#row.hidden = true; this.#line.hidden = true; this.#c = null; this.#side = null; this.#lineAt = null; }

  #draw(line = null, { calm = false } = {}) {
    const busy = this.#phase === 'playing' || this.#phase === 'gone';
    this.#row.setAttribute('aria-label', `States of ${this.#c?.name ?? 'this component'}`);
    this.#row.toggleAttribute('aria-busy', busy);
    this.#row.innerHTML = this.#chips().map((x) => {
      const why = this.#flagged(x.id) ? this.#problems.get(x.id) ?? `Couldn’t put it in ${x.name}` : null;
      return `<button type="button" data-chip="${esc(x.id)}" aria-current="${x.id === this.#at}"${x.first ? ' data-net-first' : ''}${why ? ` data-wrong title="${esc(why)}"` : ''}>${why ? '<i aria-hidden="true"></i>' : ''}${esc(x.name)}</button>`;
    }).join('');
    this.#row.hidden = false;
    this.#line.textContent = line ?? '';
    this.#line.hidden = !line;
    this.#line.toggleAttribute('data-wrong', !!line && !busy && !calm);
    this.#recheck();
    this.#place();
    // the component moves as it changes state and as the page scrolls: the row goes with it, once a frame at most
    const again = () => this.#scope.frame(() => this.#place());
    this.#scope.listen(window, 'scroll', again, { capture: true, passive: true });
    this.#scope.listen(window, 'resize', again);
  }

  // the component has changed (a state landed, a sentence came): if the row's spot now covers something, it moves.
  // Never from under the pointer: while the pointer is on the row it waits until the pointer leaves it
  #recheck() {
    if (!this.#side) return;
    if (this.#row.matches(':hover')) { this.#scope.listen(this.#row, 'pointerleave', () => this.#recheck(), { once: true }); return; }
    const r = this.#box(), size = { w: this.#row.offsetWidth, h: this.#row.offsetHeight };
    if (!r || !this.#covers(boxOf(this.#side, r, size, this.#gap))) return;
    const was = this.#row.getBoundingClientRect();
    this.#side = null;
    this.#place();
    // one body gliding to its new spot, not a jump
    const now = this.#row.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top;
    if ((dx || dy) && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.#row.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }

  // the component's box in the window; one not drawn in this state (its data failed) is where it was
  #box() {
    const a = this.#anchor()?.getBoundingClientRect() ?? this.#el?.getBoundingClientRect?.();
    if (a?.width) return a;
    const at = this.#where;
    return at ? { left: at.x - scrollX, right: at.x - scrollX + (at.w ?? 0), top: at.y - scrollY, bottom: at.y - scrollY + (at.h ?? 0) } : null;
  }

  // beside the component, never over it, and on the first side (SIDES) that covers nothing else on the page: over what
  // holds the component (its section, the page) is fine, over what sits next to it (another component, its words) is
  // not. Picked when the row opens, again when the spot leaves the window or comes to cover something (#recheck).
  // The sentence then takes its own spot by the row, the same way (LINE_SPOTS), so it never decides where the row goes
  // and the row never jumps because words came or went
  #place() {
    const r = this.#box();
    if (!r) return;
    const measure = () => ({ w: this.#row.offsetWidth, h: this.#row.offsetHeight });
    let size = measure();
    const inside = (b) => b.left >= 8 && b.top >= 8 && b.right <= innerWidth - 8 && b.bottom <= innerHeight - 8;
    if (!this.#side || !inside(boxOf(this.#side, r, size, this.#gap))) {
      // full size first; where no spot has room round it, the row draws small (its chips shorter, its words smaller)
      // and looks again: a small row with room reads better than a full one squeezed between two lines of words
      if (this.#row.hasAttribute('data-small')) { this.#row.removeAttribute('data-small'); size = measure(); }
      let side = this.#least(SIDES, (s) => boxOf(s, r, size), inside) ?? 'above';
      if (this.#covers(grow(boxOf(side, r, size), MARGIN))) {
        this.#row.setAttribute('data-small', ''); size = measure();
        side = this.#least(SIDES, (s) => boxOf(s, r, size), inside) ?? 'above';
      }
      this.#side = side;
      this.#gap = this.#share(this.#side, r, size);
      this.#lineAt = null;
    }
    const b = boxOf(this.#side, r, size, this.#gap);
    const x = Math.max(8, Math.min(b.left, innerWidth - size.w - 8)), y = Math.max(8, Math.min(b.top, innerHeight - size.h - 8));
    this.#row.style.left = `${x}px`; this.#row.style.top = `${y}px`;
    if (this.#line.hidden) return;
    const row = { left: x, top: y, right: x + size.w, bottom: y + size.h };
    const line = { w: this.#line.offsetWidth, h: this.#line.offsetHeight };
    // its first choice is the far side of the row from the component, lined up with the row's edge
    const far = this.#side.startsWith('above') && this.#anchor() ? 'above' : 'below';
    const at = (spot) => lineBox(spot, row, line, far, this.#side.endsWith('end') || this.#side === 'left');
    const words = this.#line.textContent;
    if (this.#lineAt?.words !== words || !inside(at(this.#lineAt.spot))) this.#lineAt = { spot: this.#least(LINE_SPOTS, at, inside) ?? 'far', words };
    const l = at(this.#lineAt.spot);
    this.#line.style.left = `${Math.max(8, Math.min(l.left, innerWidth - line.w - 8))}px`;
    this.#line.style.top = `${Math.max(8, Math.min(l.top, innerHeight - line.h - 8))}px`;
  }

  // of the spots that fit the window, the first with room to spare round it (nothing within MARGIN), else the first
  // that covers nothing however tight, else the one that covers least
  #least(spots, boxAt, inside) {
    let tight = null, best = null, least = Infinity;
    for (const s of spots) {
      const b = boxAt(s);
      if (!inside(b)) continue;
      if (!this.#covers(grow(b, MARGIN))) return s;
      if (tight) continue;
      const n = this.#covers(b);
      if (!n) tight = s;
      else if (n < least) { least = n; best = s; }
    }
    return tight ?? best;
  }

  // a spot with no room to spare: the row comes closer to its own component, so the space it has is shared between the
  // component and what lies beyond the row instead of all of it going to the component
  #share(s, r, size) {
    if (!this.#covers(grow(boxOf(s, r, size), MARGIN))) return 8;
    const clear = (b, most) => { for (let m = most; m > 0; m--) if (!this.#covers(grow(b, m))) return m; return 0; };
    let gap = 8, best = -1;
    for (const g of [8, 6, 4, 3]) {
      const b = boxOf(s, r, size, g);
      if (this.#covers(b)) continue;
      const room = Math.min(g, clear(b, g - 1));
      if (room > best) { best = room; gap = g; }
    }
    return gap;
  }

  // how much of the page beside the component a box covers, read off the page under a grid of points the way a click
  // finds its target: nothing for what holds the component, 1 a point for anything else, 10 for the component itself
  #covers(b) {
    const own = this.#anchor(), host = this.#row.getRootNode().host;
    const under = (x, y) => {
      const e = document.elementFromPoint(x, y);
      return e && host && (e === host || host.contains(e)) ? document.elementsFromPoint(x, y).find((t) => t !== host && !host.contains(t)) ?? null : e;
    };
    // every 10 px, and along each edge, so a box that touches its neighbour is caught
    const along = (from, to) => { const at = []; for (let v = from + 1; v < to - 1; v += 10) at.push(v); at.push(to - 1); return at; };
    let n = 0;
    for (const y of along(b.top, b.bottom)) for (const x of along(b.left, b.right)) {
      const e = under(x, y);
      if (!e || e === document.documentElement || e === document.body || (own && e.contains(own))) continue;
      n += own && own.contains(e) ? 10 : 1;
    }
    return n;
  }
}
