/* ─────────────────────────────────────────────────────────
 * BLUEPRINT MODE · React Plumber overlay
 *
 * The page as it is, held under the instrument: dimmed and without its colour, so the only colour left is drift.
 * Every drifted element in view is cut out of the dim and outlined where it lives, with one short label; nothing
 * else is drawn (docs/briefs/blueprint-v2.md, layer 2). Instead of Alt-hovering one element at a time, you see the
 * whole view's drift at once and act on any of it.
 *
 *  off → entering → on → leaving → off      Alt+B or the dock's button toggles; Esc leaves
 *
 *  one element  Alt+click reads only the element clicked and what's inside it (Reader scope), never the whole page:
 *            the page's code and the text styles are not asked, and a fix says which other places on the page the
 *            same line of code draws. A click outside it leaves; Alt+click elsewhere reads that element; Alt+B widens
 *
 *  entering  the dim fades in (--pl-dur-dim); the page goes inert under the glass (blueprint-glass.js) and the
 *            Reader starts reading what's in view; elements light up as their readings arrive
 *  on        the MarkLayer cuts each drifted element out of the dim, outlines it in its ink and labels it; a mark
 *            puts its cause in hand in the fix panel (fixpanel.js), the one place you act: it holds a cause at every
 *            place, tries its options, takes one, and applies them all
 *  leaving   the page is usable again at once; the dim fades out (--pl-dur-undim)
 *  reduced motion: no fade
 *
 * Host-page footprint: none. No stylesheet, attribute or inline style is written to the host page; everything is
 * drawn in the overlay's shadow root, so leaving has nothing to restore.
 * ───────────────────────────────────────────────────────── */
import { Reader } from './blueprint-reader.js';
import { Scope } from './scope.js';
import { MarkLayer, MARKS_CSS } from './blueprint-marks.js';
import { Glass, GLASS_CSS } from './blueprint-glass.js';
import { PANEL_CSS } from './blueprint-panel.js';
import { Craft, spec, asking } from './craft.js'; // craft: the mentor's rules, read on the page and joined to the reader's items
import { Selection, SELECT_CSS } from './select.js'; // the element is the target: a click anywhere on it selects it
import { Changes, CHANGES_CSS } from './changes.js'; // what was changed on the page, per element, until it is applied
import { activeVariants } from './variants.js';
import { onReleased } from './claims.js';
import { elementEdit, planOf, swapPlanOf } from './inplace.js';
import { FixPanel, FIX_CSS } from './fixpanel.js'; // the one place you act: a cause in hand, its options, Take, Apply
import { FIX } from './words.js';
import { hasText } from './texteditor.js';
import { errorIs, post, request } from './api.js';
import { hasUtilities, rolesAsRules, route as routeStyles, loadProperties, evidenceFor, cssRules } from './style-systems.js';
import { locate, classEditsOf, classSiteOf } from './locate.js';

const FADE_IN = 160, FADE_OUT = 120; // ms, the same as --pl-dur-dim and --pl-dur-undim

// Each part of the layer fades on its own, never the layer: an ancestor below full opacity would cut the dim's
// backdrop-filter off from the page, and the grey would arrive only when the fade ended.
const LAYER_CSS = `
  .bp > :is(.labels, svg) { opacity: 0; transition: opacity var(--pl-dur-undim) var(--pl-ease-out); }
  .bp[data-on] > :is(.labels, svg) { opacity: 1; transition-duration: var(--pl-dur-dim); }
  @media (prefers-reduced-motion: reduce) { .bp > :is(.labels, svg) { transition: none; } }
`;
// the server answered no (post() gives it a status); anything else is a request the page cut off (a reload it caused)
const answeredNo = (error) => Number.isInteger(error?.status);
// One person's action, one step of the timeline (docs/qa/timeline-crafting-ui.md, issue 3): every request a write makes
// carries the same group, with the step's name and the laws it serves, so History names the step and its Undo takes back
// exactly what the action wrote (POST undo-group)
const traceOf = ({ step = FIX.card.steps.edit, laws = [], group = null } = {}) => ({
  group: group ?? `${String(step).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'edit'}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  meta: { step, laws: [...new Map((laws ?? []).filter((l) => l?.id || typeof l === 'string').map((l) => (typeof l === 'string' ? [l, { id: l, name: l }] : [l.id, { id: l.id, name: l.name }]))).values()] },
});

export const BLUEPRINT_CSS = GLASS_CSS + MARKS_CSS + LAYER_CSS + PANEL_CSS + SELECT_CSS + CHANGES_CSS + FIX_CSS;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Blueprint's own mode: off, fading in, on, fading out. A refused start (the server failed) is said through onState
// and moves nothing.
/** @machine */
export const BLUEPRINT = {
  id: 'blueprint',
  owner: 'Blueprint',
  field: '#state',
  initial: 'off',
  token: '#write', // the write in progress (Apply from the fix panel): {} per write; its slots below are its own
  cancel: ['destroy'],
  states: {
    off:      { on: { enter: 'entering' }, ignores: ['destroy'] },
    entering: { on: { shown: 'on', leave: 'leaving', destroy: 'off' } },
    on:       { on: { leave: 'leaving', destroy: 'off' } },
    leaving:  { on: { enter: 'entering', faded: 'off', reset: 'off', destroy: 'off' } }, // enter: turned back on mid-fade; reset: for something else
  },
};

export class Blueprint {
  #host; #layer; #marks; #reader; #glass; #onState; #onProgress;
  #state = BLUEPRINT.initial;
  #send(event) {
    const next = BLUEPRINT.states[this.#state]?.on?.[event];
    if (next) this.#state = next;
    return !!next;
  }
  // onState with where it stands, after each move (as before: also when nothing moved, for destroy)
  #said() { this.#onState?.(this.#state); }
  #write = null;
  // what Blueprint starts for as long as it lives (the hold on the page, a wanted element's wait): destroy ends it
  #life = new Scope();
  #timer = 0;
  #craft; #items = []; #selection; #changes; #holding = false;
  #scope = null; // an Alt+click: the element read, with what's inside it; null is the whole page (Alt+B)

  // host: the overlay element (readMarks, pin, occluders); root: its shadow root;
  // theme: { decisions() } for the craft engine's scales (craft.js)
  constructor(host, root, { onState, onProgress, theme, onSelect } = {}) {
    this.#host = host;
    this.#onState = onState;
    this.#onProgress = onProgress;
    this.#craft = new Craft({ theme, again: () => this.#reader?.refresh() });
    this.#craft.onFacts = () => { if (this.active) this.#reader.refresh(); }; // an icon's ink landed
    onReleased((els) => this.#craft.again(els)); // a preview ended: what was judged under it is judged again, on the page's own values
    // A gesture held on the page (a slide dragged halfway, a hold held): plumber judges what is drawn while it is held,
    // moving parts included, and keeps judging as it changes; letting go hands the page back to judging things at rest.
    // Without this the marks came only after the hand let go, which is exactly when the fault is gone.
    let holdTimer = 0, holdTick = 0;
    const release = () => { clearTimeout(holdTimer); clearInterval(holdTick); holdTimer = holdTick = 0; if (this.#craft.now) { this.#craft.now = false; if (this.active) this.#reader?.refresh(); } };
    this.#life.listen(window, 'pointerdown', (e) => {
      if (!this.active || e.button !== 0 || e.composedPath().includes(this.#host)) return;
      release();
      holdTimer = setTimeout(() => { this.#craft.now = true; this.#reader?.refresh(); holdTick = setInterval(() => this.#reader?.refresh(), 250); }, 250);
    }, { capture: true });
    for (const type of ['pointerup', 'pointercancel', 'blur']) this.#life.listen(window, type, release, { capture: true });
    this.#life.onEnd(release);
    this.#layer = Object.assign(document.createElement('div'), { className: 'bp', hidden: true });
    root.appendChild(this.#layer);
    this.#glass = new Glass(root, host);
    this.#changes = new Changes(root, { wait: () => (this.#fix?.cleanupWriting ? 'cleanup' : null), onSettled: () => this.#fix?.render(), onAccept: (batch) => this.#apply(batch), onSelect: (el) => this.#selection.select(el, this.#itemOf(el)), onShow: () => queueMicrotask(() => this.#focus()), onDiscard: (el) => this.#selection.discarded(el), bar: () => this.#fix?.element ?? null });
    this.#selection = new Selection(root, { onFrame: () => this.#marks.invalidate(), tokenOf: (family, n) => this.#craft.theme.nearest(family, n, 0.5)?.short ?? null, health: () => host.health, onChange: (el) => { this.#marks.select(el); this.#focus(); onSelect?.(this.#holding ? null : el); },
      onDraw: () => this.#fix?.render(), changes: this.#changes, read: (el) => host.read(el), site: (el) => this.#siteOf(el), steps: (family) => this.#craft.theme.scale(family).filter((x) => Number.isFinite(x.px)).map((x) => ({ token: x.short, n: x.px })).sort((a, b) => a.n - b.n) });
    this.#glass.onPress = (e) => this.#selection.press(e);
    this.#glass.onClick = this.#click;
    this.#marks = new MarkLayer(this.#layer, { onPick: (el, mark, id) => host.choose(el, mark, id), occluders: () => host.occluders?.() ?? [], state: (el, mark) => host.fixState?.(el, mark) ?? null, onOrder: () => { host.ordered?.(); this.#focus(); } });
    // the fix panel drives the selection without drawing it: a cause in hand is its first place selected with every
    // other place as its group; the panel reads the plan, picks, takes, and applies through Changes' guarded writes
    this.#fix = new FixPanel(root, {
      claim: (kind) => this.#host.claim?.(kind),
      health: () => this.#host.health, // 'starting' while the project is read for the first time: the bar says so
      writing: () => this.#changes.render(), // a clean-up step started or landed: Apply waits, or is free again
      changesApplying: () => this.#changes.applying, // Apply in Changes is out: a clean-up step waits for it
      hold: (g, lead) => { this.#holding = true; this.#host.claim?.('task'); this.#host.xrayAside?.(); // the fix is the one job: the X-ray's card goes now, not on the next move
        const on = g.members.filter((m) => m.el), first = on.find((m) => m.el === lead) ?? on[0], rest = on.filter((m) => m !== first); this.#marks.prove(first?.el ?? null, first?.mark ?? null); if (!first) return; this.#selection.select(first.el, this.#itemOf(first.el), { key: first.mark.key, rule: first.mark.rule, mark: first.mark, group: rest.filter((m) => m.el !== first.el).map((m) => ({ el: m.el, item: this.#itemOf(m.el), key: m.mark.key })) }); },
      release: () => { this.#holding = false; this.#marks.prove(null, null); this.#selection.clear(); },
      // the bar's tools and setup notice are the widget's (docs/design/one-bar.md)
      tool: (name) => this.#host.tool?.(name), setupLeft: () => this.#host.setupLeft?.() ?? 0, openSetup: () => this.#host.openSetup?.(),
      // the last write, still undoable when Blueprint closes: History's toast keeps its Undo once the bar is gone
      handOff: (result, text) => this.#host.wrote?.(result, text),
      shapeFirst: () => this.#host.shapeFirst?.() ?? null,
      view: () => this.#selection.view,
      pick: (i) => this.#selection.pick(i),
      take: () => this.#selection.accept(),
      spotlight: (ids, lead) => this.#marks.spotlight(ids, lead),
      announce: (text) => this.#host.announce?.(text),
      applyAll: (tokens, keeps, total, swaps, said, at) => this.#applyAll(tokens, keeps, total, swaps, said, at),
      // an undo may reload the page as its write did: Blueprint comes back after it, saying it was undone
      // (a request cut off by the reload it caused is not a refusal: what was remembered stays for the page that comes back)
      // an undo leaves nothing to undo: remembered with no handles (left to be found after a reload, it found the undo's
      // own write and offered Undo again on 'Undone', U52)
      undo: async (handle) => { this.#host.remember?.(FIX.undone, []); try { await post('undo', { id: handle.id }); } catch (error) { if (answeredNo(error)) this.#host.forgetResume?.(); throw error; } this.invalidate({ file: handle.file }); },
      tokens: () => spec.value?.tokens ?? null,
      fromCode: (mark, places) => this.#fromCode(mark, places),
      applyStyles: (write, said, meta) => this.#applyStyles(write, said, meta),
      renameColours: (map, said, meta) => this.#renameColours(map, said, meta),
      darkRoles: (said, meta) => this.#darkRoles(said, meta),
      scope: () => this.#scope,
      set: (at, key, token, said) => this.#setProp(at, key, token, said),
      recipe: (at, body, said, meta) => this.#applyRecipe(at, body, said, meta),
      swaps: (writes, said, meta) => this.#swapsWrite(writes, said, meta),
      batch: (steps, said, meta) => this.#batchWrite(steps, said, meta),
      // a step's undo is History's to say (its toast carries the Undo). The sentence is still remembered for the page
      // that comes back, marked as History's: the panel says it only if the reload came before History heard the
      // answer (an undo across two files reloads at the first), and stays quiet when History has it
      undoGroup: async (group) => { this.#host.remember?.(FIX.undone, [], null, null, { history: true }); try { return await this.#undoGroup(group); } catch (error) { if (answeredNo(error)) this.#host.forgetResume?.(); throw error; } },
      unwant: () => { this.#want = null; },
      climb: (el) => this.climbTo(el),
      // why an element can't be placed in the source, as the panel says it
      why: async (el) => { const state = await this.#host.readMarks?.(el); return state?.status === 'unplaced' ? (state.outsideSource && state.file ? FIX.outside(state.file) : FIX.unreachable) : null; },
    });
    // the fix panel counts every place in the code the page renders, on the page or not; what is drawn, listed and
    // selected is what the page shows
    this.#reader = new Reader(host, { unrendered: true, onChange: (all) => { const items = all.filter((i) => i.el); this.#items = items; this.#marks.set(items); this.#fix.set(all); this.#selection.refresh(this.#itemOf(this.#selection.el)); if (this.#want) this.#holdWanted(this.#settled); }, onProgress: (p) => { this.#fix.progress(p); this.#onProgress?.(p); this.#clearAfterWrite(p); this.#settled = p.done ?? (!!p.total && p.read === p.total); if (this.#want && this.#settled) { const want = this.#want; this.#life.timeout(() => { if (this.#want === want) this.#holdWanted(true); }, 300); } }, enrich: (items) => this.#craft.enrich(items), busy: () => asking() || this.#craft.busy || !!this.#host.asking });
  }

  // A key while blueprint is on (the widget asks only when nothing is pinned or being typed): true when used.
  key(key) {
    if (!this.active) return false;
    if (this.#fix.key(key)) return true;
    if (this.#selection.key(key)) return true;
    // with an element selected, . and , step through its problems
    if (this.#selection.el && (key === '.' || key === ',')) return this.#selection.step(key === '.' ? 1 : -1) || true;
    // the old side panel is retired (the fix bar is the one panel): it takes no keys, so nothing hidden moves the page
    return false;
  }
  // The queue changed (the old side panel said what each cause becomes; the fix panel reads it when it draws)
  refresh() {}
  // Through the glass, for a hit test; and the glass's part while words are edited in place.
  through(fn) {
    return this.#glass.through(() => this.#marks.through(fn));
  }
  editing(on, rect) {
    if (this.active) this.#glass.editing(on, rect);
  }
  yieldInput(on) {
    this.#glass.yieldTo(on);
  }
  get state() {
    return this.#state;
  }
  get marks() {
    return this.#marks;
  }
  get active() {
    return this.#state === 'entering' || this.#state === 'on';
  }

  toggle(options) {
    this.active ? this.leave(options) : this.enter(options);
  }

  enter({ instant = false, scope = null, card = false, box = false } = {}) {
    if (this.active) return;
    if (this.#host.health === 'failed') return this.#onState?.('refused');
    clearTimeout(this.#timer);
    // turned on again mid-fade for something else (one element, or the whole page): read afresh
    if (this.#state === 'leaving' && scope !== this.#scope) { this.#teardown(); this.#send('reset'); this.#said(); }
    this.#scope = scope;
    if (this.#state === 'off') {
      const t0 = performance.now();
      this.#layer.hidden = false;
      this.#reader.start(scope);
      performance.measure('plumb:reader-start', { start: t0 });
      addEventListener('scroll', this.#scrolled, { passive: true, capture: true });
      addEventListener('resize', this.#invalidate);
      addEventListener('resize', this.#remeasure); // craft: a new layout is measured again
      addEventListener('pointermove', this.#point, { passive: true });
      document.addEventListener('pointerleave', this.#unpoint);
    } else this.#reader.refresh(); // turned back on while fading out: draw what's already read
    this.#glass.on();
    this.#fix.show(true);
    if (scope && hasText(scope) && !box) this.#fix.edit(scope);
    this.#send('enter'); this.#said();
    if (instant || still()) return this.#on();
    // one frame at opacity 0 before the fade, so the transition has somewhere to start
    this.#marks.dim('shown');
    this.#life.frame(() => { if (this.#state === 'entering') this.#layer.setAttribute('data-on', ''), this.#marks.dim('on'); });
    this.#timer = setTimeout(() => this.#on(), FADE_IN);
  }

  leave({ instant = false } = {}) {
    if (!this.active) return;
    this.#want = null;
    clearTimeout(this.#timer);
    this.#glass.off(); // the page is usable again the moment blueprint is let go, not after the fade
    this.#selection.clear();
    this.#changes.discardAll(); // nothing previewed is left on the page
    this.#layer.removeAttribute('data-on');
    this.#marks.dim('shown');
    this.#marks.clear();
    this.#fix.show(false);
    this.#send('leave'); this.#said();
    if (instant || still()) return this.#off();
    this.#timer = setTimeout(() => this.#off(), FADE_OUT);
  }

  // Remove everything at once, from any state (the overlay is going away).
  destroy() {
    clearTimeout(this.#timer);
    this.#life.end();
    this.#teardown();
    this.#send('destroy'); this.#said();
  }

  invalidate(change) {
    this.#craft.invalidate(); // craft: a written file changes what the page measures
    if (this.active) this.#reader.invalidate(change), this.#fix.changed();
  }

  // craft: measured again on the next hand-off (a resize moved everything)
  #remeasure = () => this.#craft.invalidate();
  // craft: what the source says of some elements arrived: the engine judges again only the elements that asked
  sourced(els) {
    this.#craft.sourced(els);
  }
  // craft: the theme's decisions arrived (or changed): suggestions name its tokens, so everything is judged again
  themeChanged() {
    this.#craft.invalidate();
    if (this.active) this.#reader.refresh();
  }
  get craft() {
    return this.#craft;
  }
  // everything read on the page, with its craft marks, and whether the reader has nothing left to read (the headless run)
  get items() {
    return this.#items;
  }
  get settled() {
    return this.active && this.#reader.settled && !this.#craft.busy; // nothing left to read, and nothing left to judge
  }
  waitingOn() { return !this.active ? 'inactive' : this.#reader.waitingOn() || (this.#craft.busy ? 'judging' : ''); }

  healthChanged(status) {
    if (this.active) this.#reader.healthChanged(status);
    // the bar's waiting words follow the server: "reading your project" turns into "checking this page" (after the
    // widget has stored the new status, hence the microtask)
    if (this.active) queueMicrotask(() => this.#fix?.render());
  }

  #invalidate = () => { this.#marks.invalidate(); this.#selection.draw(); this.#focus(); };
  // scrolling: the marks measure only what is lit until the page stops (blueprint-marks.js scrolled)
  #scrolled = () => { this.#marks.scrolled(); this.#selection.draw(); this.#focus(); };
  // what the person is working on (the selection): the chrome keeps clear of it
  #focus() {
    const el = this.#selection.el;
    const r = el?.isConnected ? el.getBoundingClientRect() : null;
    if (r) this.#changes.avoid(r);
  }
  // the page element under the pointer, looking through the glass and the overlay's own marks
  #under = (x, y) => document.elementsFromPoint(x, y).find((el) => !el.closest('plumb-overlay')) ?? null;
  #point = (e) => { this.#marks.point(this.#under(e.clientX, e.clientY)); this.#marks.near(e.clientX, e.clientY); this.#selection.point(e.clientX, e.clientY); this.#glass.cursor(this.#selection.cursor(e.clientX, e.clientY)); };
  // the reader's reading of an element, or of the nearest ancestor it read
  #itemOf(el) { return el ? this.#items.find((i) => i.el === el) ?? null : null; }
  // A click on the page: the innermost element under it that the reader read (else the element itself) is selected;
  // a click on nothing lets go.
  #click = (e) => {
    // magnetism: a pointer near a zone takes that zone's element
    const near = this.#marks.magnet;
    if (near && this.#fix.holdEl(near)) return;
    const hit = this.#under(e.clientX, e.clientY);
    // one element is read: a click outside it is done with it (Alt+click reads the element clicked instead)
    if (this.#scope && !(hit && this.#scope.contains(hit))) { e.altKey && hit && hit !== document.body && hit !== document.documentElement ? this.enterAt(hit) : this.leave(); return; }
    // Alt+click inside the element being read opens that element's card again (after Esc closed it), as it does anywhere
    if (e.altKey && this.#scope && hit) { this.enterAt(hit, { card: true }); return; }
    if (!hit || hit === document.body || hit === document.documentElement) { this.#fix.release(); this.#selection.clear(); return; }
    let el = hit;
    while (el && el !== document.body && !this.#itemOf(el)) el = el.parentElement;
    if (!el || el === document.body) {
      // nothing read up the chain: a quiet element is selected as it is, but a wrapper holding read elements (the app's
      // root, a page section) is the page's background, and a click there lets go
      if (this.#items.some((i) => hit.contains(i.el))) { this.#fix.release(); this.#selection.clear(); return; }
      el = hit;
    }
    // the fix panel: a click on an element with a problem puts its cause in hand; on anything else, lets go
    if (!this.#fix.holdEl(el)) this.#fix.release();
  };
  // Where an element is written: its line and its file's hash now.
  async #siteOf(el) {
    // where the element's classes are written (locate.js classSiteOf): its own line, or the usage that passes them in
    // when it is drawn by a wrapper (a Link, a Button). Its own line alone is the wrapper's, where a write is refused
    const written = await classSiteOf(el).catch(() => null);
    if (written?.file && written.hash && Number.isFinite(written.line)) return { file: written.file, line: written.line, column: written.column, hash: written.hash };
    const at = await locate(el);
    if (!at?.file) return null;
    const props = await request('props', { file: at.file, line: at.line, column: at.column });
    return props?.hash ? { file: at.file, line: props.line ?? at.line, column: props.column ?? at.column, hash: props.hash } : null;
  }
  // Apply in the Changes sidebar: every element's changes as one class edit on its own line, all of one file's in one
  // write (POST swaps) with the hash read when the first change was taken; the page reloads and is read again
  // The all-clear: problems were left before a write, and once the page is read again none are. The count before the
  // write is kept in the session, so a write that reloads the page still ends in its all-clear.
  #fix;
  #undos = []; #saying = null; #at = null; #trace = null; // the write in progress: its undo handles, and what it changed in words
  #lastDrift = 0;
  #clearAfterWrite(p) {
    if (p.read === p.total) {
      let wrote = null;
      try { wrote = JSON.parse(sessionStorage.getItem('plumb:wrote') ?? 'null'); } catch {}
      if (wrote && p.drift === 0 && wrote.drift > 0 && Date.now() - wrote.t < 20000) {
        try { sessionStorage.removeItem('plumb:wrote'); } catch {}
        this.#fix.celebrate();
      }
    }
    if (p.read === p.total) this.#lastDrift = p.drift;
  }
  // The text styles written (POST apply-all with the proposal's own write: the theme's tokens, one class per style,
  // every place swapped, each file guarded by its hash). A theme write may reload the page: it comes back saying so.
  async #applyStyles(write, said, meta = { step: FIX.card.steps.styles }) {
    const trace = traceOf(meta);
    this.#host.remember?.(said, undefined, null, trace.group);
    const heard = (e) => this.#host.remember?.(said, e.detail?.undo ?? [], null, trace.group);
    addEventListener('plumb:applied', heard, { once: true });
    try {
      // props first (a number passed to a component, changed where it is written: POST prop), one at a time; a file they
      // change has a new hash, which the swaps that follow in the same file are sent with
      const hashes = new Map(), propUndo = [], propLeft = [];
      for (const p of write.props ?? []) {
        try {
          const r = await post('prop', { file: p.file, hash: hashes.get(p.file) ?? p.hash, line: p.line, column: p.column, name: p.name, value: p.value, trace });
          if (r?.undo) propUndo.push(r.undo);
          if (r?.hash) hashes.set(p.file, r.hash);
          this.invalidate({ file: p.file });
        } catch (error) { propLeft.push({ file: p.file, reason: error?.message ?? FIX.couldNot }); }
      }
      let swapsNow = (write.swaps ?? []).map((x) => (hashes.has(x.file) ? { ...x, hash: hashes.get(x.file) } : x));
      // a page with no utility classes: the type roles go into each element's own rule, not as @utility and classes
      let styled = [];
      if (!hasUtilities() && ((write.css ?? []).length || swapsNow.length)) {
        const plain = await rolesAsRules(write.css, swapsNow, request);
        styled = plain.changes; swapsNow = plain.swaps; write = { ...write, css: [] };
      }
      const rest = (write.tokens ?? []).length || (write.css ?? []).length || swapsNow.length || styled.length;
      if (!rest) {
        if (!propUndo.length) { this.#host.forgetResume?.(); return { ok: false, undo: [], group: trace.group, why: propLeft[0]?.reason ?? FIX.couldNot }; }
        this.#host.remember?.(said, propUndo, null, trace.group);
        return { ok: true, undo: propUndo, group: trace.group, refused: propLeft };
      }
      const answer = (write.tokens ?? []).length || (write.css ?? []).length || swapsNow.length ? await post('apply-all', { tokens: write.tokens ?? [], css: write.css ?? [], swaps: swapsNow, trace }) : { results: {}, undo: [] };
      // the roles' values, in the rules that style each element (after the tokens they read are written)
      const styledAnswer = styled.length ? await post('style', { changes: styled, trace }).catch((error) => ({ results: [{ state: 'failed', why: error?.message }] })) : null;
      const results = { ...(answer?.results ?? {}), ...(styledAnswer ? { swaps: [...(answer?.results?.swaps ?? []), ...styledAnswer.results.map((r) => ({ ok: r.state === 'ok', file: r.file, applied: r.state === 'ok' ? [r.said] : [], ...(r.state === 'ok' ? {} : { error: r.why }) }))] } : {}) };
      const undo = [...propUndo, ...(answer?.undo ?? []), ...(styledAnswer?.undo ?? [])];
      const failed = [...(results.tokens ?? []), ...(results.css ?? []), ...(results.swaps ?? [])].filter((x) => !x.ok || x.refused?.length);
      for (const f of new Set([...(write.tokens ?? []), ...(write.css ?? []), ...(write.swaps ?? [])].map((x) => x.file))) this.invalidate({ file: f });
      // a write that partly lands is a step all the same: what it changed is kept, with its Undo, and what it left as it is
      // is said. Forgetting it would leave changed files behind a reload with no word and no Undo (found on crafting-ui:
      // one swap of seventeen refused, classes split across a template string)
      const wrote = [...(results.tokens ?? []), ...(results.css ?? []), ...(results.swaps ?? [])].some((x) => x.ok && (!Array.isArray(x.applied) || x.applied.length));
      const why = failed.length ? (errorIs(failed[0], 'stale-file') ? FIX.changedSince : failed[0].error ?? failed[0].refused?.[0]?.reason ?? FIX.couldNot) : null;
      if (failed.length && !wrote && !propUndo.length) { this.#host.forgetResume?.(); return { ok: false, undo, group: trace.group, why }; }
      this.#host.remember?.(said, undo, null, trace.group);
      const left = failed.flatMap((f) => (f.refused?.length ? f.refused.map((r) => ({ file: f.file, ...r })) : [{ file: f.file, reason: f.error ?? why }]));
      return { ok: true, undo, group: trace.group, refused: [...propLeft, ...left] };
    } catch (error) { this.#host.forgetResume?.(); return { ok: false, why: errorIs(error, 'stale-file') ? FIX.changedSince : error?.message ?? FIX.couldNot }; }
    finally { removeEventListener('plumb:applied', heard); }
  }
  // The colour tokens renamed by job across the project (POST rename): like the text styles, a theme write that may
  // reload the page, so the overlay is told to come back with its Undo before the write goes out
  // colours set light and dark by hand, written as one role each (POST dark-roles-apply): the theme and every file
  // that sets them, one Undo for all of it
  async #darkRoles(said, meta) {
    const trace = traceOf(meta);
    this.#host.remember?.(said, undefined, null, trace.group);
    try {
      const answer = await post('dark-roles-apply', { trace });
      this.invalidate({});
      this.#host.remember?.(said, answer.undo ?? [], null, trace.group);
      return { ok: true, undo: answer.undo ?? [], group: trace.group, roles: answer.roles ?? 0, places: answer.places ?? 0, files: answer.files ?? 0 };
    } catch (error) { this.#host.forgetResume?.(); return { ok: false, why: errorIs(error, 'stale-file') ? FIX.changedSince : error?.message ?? FIX.couldNot }; }
  }
  async #renameColours(map, said, meta) {
    const trace = traceOf(meta);
    this.#host.remember?.(said, undefined, null, trace.group);
    try {
      const answer = await post('rename', { map, trace });
      const files = (answer?.files ?? []).filter((f) => f.ok);
      for (const f of files) this.invalidate({ file: f.file });
      if (!files.length) { this.#host.forgetResume?.(); return { ok: false, why: answer?.files?.find((f) => f.error)?.error ?? FIX.couldNot }; }
      this.#host.remember?.(said, answer.undo ?? [], null, trace.group);
      return { ok: true, undo: answer.undo ?? [], group: trace.group, files: files.length };
    } catch (error) { this.#host.forgetResume?.(); return { ok: false, why: error?.message ?? FIX.couldNot }; }
  }
  // A cause no element renders right now: its theme choices, each with its exact edit at every place, read from the
  // code (GET edits per place). The plan is the one a drawn element gets (swapPlanOf); writes[i] is choice i's edits.
  async #fromCode(mark, places) {
    const read = await Promise.all(places.map((p) => request('edits', { file: p.file, line: p.line, column: p.column }, { throws: true }).then((r) => ({ ...p, hash: r.hash, edits: r.edits ?? [] }))));
    const here = (p, name) => p.edits.find((e) => e.token === name && e.line === p.line && e.column === p.column);
    const plan = swapPlanOf({ ...mark, choices: mark.choices.map((c) => ({ ...c, edit: here(read[0], c.name) ?? null })) });
    if (!plan) return null;
    const writes = mark.choices.map((c) => read.flatMap((p) => { const e = here(p, c.name); return e ? [{ file: p.file, hash: p.hash, id: e.id }] : []; }));
    return { plan, writes };
  }
  // Apply from the fix panel: each new token is written to the theme with its class swap (POST token), then every
  // class change Changes holds goes out in one guarded write per file
  // Apply: every token first (the theme), then each token's class at every place of its cause, one guarded write per
  // file; then the causes kept as intended into the ledger; then the panel's swaps (Changes). What did not land is said.
  // `said`: what the fix changed, in words, kept for a reload the write causes; every write's undo handle comes back
  // `at`: the fix's place in the panel's list, so a reload the write causes comes back on the fix after it
  async #applyAll(tokens, keeps = [], total = tokens.length + keeps.length, swaps = [], said = FIX.applied(total), at = null) {
    const write = (this.#write = {});
    const undo = (this.#undos = []);
    // one fix, one step: the panel's swaps, the edits by id and the theme's write all carry its group
    const trace = this.#trace = traceOf(at?.meta ?? { step: FIX.card.steps.fix });
    this.#saying = said; this.#at = at;
    this.#host.remember?.(said, undefined, at, trace.group); // pending: a reload before the answer finds its undo in the server's history
    // the panel's swaps first (Changes: source files, which hot-update without a reload)
    if (this.#changes.count) await this.#changes.accept();
    // then the causes taken from the code alone: their edits by id, per file (POST apply: the server derives each edit
    // again from the source as it is, and a file changed since it was read writes nothing)
    const refused = [];
    let why = null;
    const byFile = new Map(); // file → { hash, edits: [{ id }], of: [swap] }
    for (const s of swaps) for (const w of s.writes) {
      const f = byFile.get(w.file) ?? byFile.set(w.file, { hash: w.hash, edits: [], of: [] }).get(w.file);
      if (!f.edits.some((e) => e.id === w.id)) f.edits.push({ id: w.id });
      if (!f.of.includes(s)) f.of.push(s);
    }
    for (const [file, f] of byFile) {
      try {
        const result = await post('apply', { file, hash: f.hash, edits: f.edits, trace });
        if (result?.undo) undo.push(result.undo);
        this.invalidate({ file });
      } catch (error) {
        this.#host.forgetResume?.();
        for (const s of f.of) if (!refused.includes(s)) refused.push(s);
        why ??= errorIs(error, 'stale-file') ? FIX.changedSince : error?.message ?? FIX.couldNot;
      }
    }
    // then the rest in one request the server runs to the end (POST apply-all): new tokens' classes at every place,
    // the theme, the ledger. A reload the theme write causes can't cut it short.
    // a new step's class goes in only once the theme has it (the server's `then`), so a step the theme refuses never
    // leaves a class that means something else: at every place of its cause in the source, or, for a step a craft
    // check suggested (no source rule), at the places the panel holds
    const then = new Map();
    for (const t of tokens) {
      const s = t.suggest, rule = t.marks?.[0]?.rule;
      if (!s.then?.to) continue;
      if (s.then.from && rule) { then.set(t, { cause: { rule, text: s.then.from, choice: s.name } }); continue; }
      const files = new Map();
      for (const el of t.els) {
        const site = await this.#siteOf(el).catch(() => null);
        if (!site) continue;
        const f = files.get(site.file) ?? files.set(site.file, { file: site.file, hash: site.hash, edits: [] }).get(site.file);
        if (!f.edits.some((e) => e.line === site.line && e.column === site.column)) f.edits.push({ line: site.line, column: site.column, from: s.then.from ?? '', to: s.then.to });
      }
      if (files.size) then.set(t, { swaps: [...files.values()] });
    }
    if (tokens.length || keeps.length) {
      // what landed, from the server's results: the response, or the dev server's word before the reload it causes
      const outcome = (results) => {
        const refused = [];
        let said = null;
        const miss = (item, error) => { if (item && !refused.includes(item)) refused.push(item); said ??= errorIs(error ?? '', 'stale-file') ? FIX.changedSince : error ?? FIX.couldNot; };
        results.tokens.forEach((r, i) => { if (!r.ok) miss(tokens[i], r.error); });
        for (const r of results.swaps) if (!r.ok || r.refused?.length) miss(tokens.find((t) => t.suggest.name === r.token), r.error ?? r.refused?.[0]?.reason);
        results.accepts.forEach((r, i) => { if (!r.ok) miss(keeps[i], r.error); });
        return { refused, said };
      };
      // Vite tells the page the whole result before the reload that would cut the response short: the bar says
      // after it what did not land, not a count that was only hoped for
      // (with every undo handle, so Undo still works after it)
      const heard = (e) => { const o = e.detail?.results && outcome(e.detail.results); this.#host.remember?.(o?.refused.length ? FIX.appliedSome(total - o.refused.length, total, o.said) : said, [...undo, ...(e.detail?.undo ?? [])], at, trace.group); };
      addEventListener('plumb:applied', heard, { once: true });
      try {
        const { results, undo: handles } = await post('apply-all', {
          tokens: tokens.map((t) => ({ file: t.suggest.file, hash: t.suggest.hash, name: t.suggest.name, value: t.suggest.value, ...(t.suggest.why ? { why: t.suggest.why } : {}), ...(then.has(t) ? { then: then.get(t) } : {}) })),
          accepts: keeps.map((k) => ({ rule: k.rule, sites: k.sites, why: k.why })),
          trace,
        });
        const o = outcome(results);
        undo.push(...(handles ?? []));
        refused.push(...o.refused); why = o.said ?? why;
        for (const f of new Set([...tokens.map((t) => t.suggest.file), ...results.swaps.map((r) => r.file).filter(Boolean), ...keeps.flatMap((k) => k.sites.map((x) => x.file))])) this.invalidate({ file: f });
      } catch (error) { refused.push(...tokens, ...keeps); why = error?.message ?? FIX.couldNot; this.#host.forgetResume?.(); }
      finally { removeEventListener('plumb:applied', heard); }
    }
    // what did not land (a token, a swap or a keep refused, or a class change Changes couldn't write): say so. One fix
    // is written at a time, so a class change that didn't land is put back on the page, never left waiting
    const left = this.#changes.count, leftWhy = this.#changes.why;
    if (left) this.#changes.discardAll();
    if (write === this.#write) { this.#saying = null; this.#trace = null; this.#write = null; }
    if (!left && !refused.length && undo.length) this.#host.remember?.(said, undo, at, trace.group);
    return { count: left + refused.length, why: leftWhy ?? why, refused, undo, group: trace.group };
  }
  // one element's fix written as declarations in the rules that style it: one result for the element, ok when every
  // property landed; what couldn't be placed says why
  async #asRules(b, trace) {
    const changes = Object.entries(b.styles).map(([prop, value], id) => ({ id, prop, value, els: [b.el], scope: 'one', befores: [''] }));
    // the server's undo for each write joins the fix's own, so the bar's Undo takes the stylesheet edit back too
    const sent = async (method, body) => { const answer = await post(method, body); if (answer?.undo?.length) this.#undos.push(...answer.undo); return answer; };
    const ctx = { post: sent, request, group: () => trace.group, keep: () => {} };
    // where each value comes from, read with the fix's preview taken off (it is inline, and would be taken for yours).
    // A property nothing sets yet (a gap the row never had) goes into the rule that styles the element: one that sets
    // another of the fix's properties, else its layout or its box
    const saved = b.el.getAttribute('style');
    for (const c of changes) b.el.style.removeProperty(c.prop);
    const own = (e) => e.kind === 'rule' && (e.file || e.bundle);
    const found = changes.map((c) => evidenceFor(b.el, c.prop));
    const home = [...found, ...['display', 'justify-content', 'align-items', 'padding-top', 'padding-left', 'margin-top', 'background-color', 'color', 'font-size'].map((p) => evidenceFor(b.el, p))].find(own) ?? null;
    if (saved === null) b.el.removeAttribute('style'); else b.el.setAttribute('style', saved);
    const toRules = [], rest = [];
    for (const [i, c] of changes.entries()) {
      const e = found[i];
      if (own(e)) toRules.push({ ...c, claim: { system: 'rule', ...e } });
      else if (e.kind === 'none' && home) toRules.push({ ...c, claim: { system: 'rule', ...home } });
      else rest.push(c);
    }
    const results = [];
    try {
      if (toRules.length) results.push(...await cssRules.write(toRules, ctx));
      for (const [system, list] of routeStyles(rest)) results.push(...await system.write(list, ctx));
    } catch (error) { return { el: b.el, ok: false, why: error?.message ?? 'Couldn’t apply.' }; }
    const failed = results.find((r) => r.state !== 'ok');
    if (!failed) for (const file of new Set(results.map((r) => r.where?.split(' in ').pop()).filter(Boolean))) this.invalidate({ file });
    return failed ? { el: b.el, ok: false, why: failed.why ?? 'This change couldn’t be placed.' } : { el: b.el, ok: true };
  }
  async #apply(batch) {
    // Changes accepted as part of a fix are that fix's step; accepted on their own, one step of their own
    const trace = this.#trace ?? traceOf({ step: FIX.card.steps.fix });
    try { sessionStorage.setItem('plumb:wrote', JSON.stringify({ t: Date.now(), drift: this.#lastDrift })); } catch {}
    const out = [], files = new Map(); // file → { hash, edits: [{ line, column, from, to }], els: [] }
    // a page with no utility classes: a fix's class does nothing there (a `gap-6` on a plain-CSS page). What the fix
    // sets is written where the element gets it instead, the rule in your stylesheet, as the X-ray's Sync does
    // (style-systems.js). On our homepage five gap fixes were written as classes and never showed (journey 122)
    const plain = !hasUtilities();
    if (plain && batch.some((b) => Object.keys(b.styles ?? {}).length)) await loadProperties(request);
    for (const b of batch) {
      if (plain && Object.keys(b.styles ?? {}).length && !b.props.length) { out.push(await this.#asRules(b, trace)); continue; }
      // every change on the element as one class edit against its classes as written
      const edit = elementEdit(b.classes, b.writes ?? [], b.props, activeVariants(b.el)); // edited where it shows, the rest kept
      if (!edit) { out.push({ el: b.el, ok: false, why: 'This change can’t be written as classes here.' }); continue; }
      // where the classes are written (locate.js classEditsOf, as every card asks): the element's own string, or the
      // usage that passes them in when the element is drawn by a wrapper (a Link, a Button). Written at the element's
      // own line alone, a fix on anything drawn through a component was refused
      let edits;
      if (b.site) edits = [{ file: b.site.file, hash: b.site.hash, edit: { line: b.site.line, column: b.site.column, from: edit.from, to: edit.to } }];
      else {
        try { edits = await classEditsOf(b.el, edit.from, edit.to); }
        catch (error) { out.push({ el: b.el, ok: false, why: error?.message ?? 'Can’t reach this in your code.' }); continue; }
      }
      for (const e of edits) {
        const f = files.get(e.file) ?? files.set(e.file, { hash: e.hash, edits: [], els: [], seen: new Set() }).get(e.file);
        // rows drawn by one line share a place: the edit is sent once
        const key = JSON.stringify([e.edit.line, e.edit.column, e.edit.at ?? null, e.edit.from, e.edit.to]);
        if (!f.seen.has(key)) { f.seen.add(key); f.edits.push(e.edit); }
        if (!f.els.includes(b.el)) f.els.push(b.el);
      }
    }
    for (const [file, f] of files) {
      try {
        // the write reloads the page when the dev server can't hot-swap it: blueprint comes back on after it
        this.#host.remember?.(this.#saying ?? `Applied ${f.edits.length === 1 ? f.edits[0].to : `${f.edits.length} changes`} in ${file.split('/').pop()}`, [], this.#at, trace.group);
        const result = await post('swaps', { file, hash: f.hash, edits: f.edits, trace });
        // the fix panel says what was written, with Undo (not a second toast)
        if (result?.undo) this.#undos.push(result.undo);
        this.invalidate({ file });
        for (const el of f.els) out.push({ el, ok: true });
      } catch (error) {
        this.#host.forgetResume?.();
        const why = errorIs(error, 'stale-file') ? FIX.changedSince : error?.message ?? 'Couldn’t apply.';
        for (const el of f.els) out.push({ el, ok: false, why });
      }
    }
    return out;
  }
  // A pin, a label or a panel row chose a problem: its element is selected with that problem current, and the other
  // places of its cause go with it (a fix taken there is taken at every place that offers the same one).
  // Keep as is, from the X-ray card's note: its cause goes in hand, and the bar asks why (fixpanel keep)
  // the note an element's X-ray card leads with: its own, the picked concern's first (blueprint-marks noteOf)
  noteOf(el) { return this.#marks?.noteOf(el) ?? null; }
  zoneEl(id) { return this.#marks?.zoneEl(id) ?? null; }
  keepNote(el, rule) {
    const mark = this.#itemOf(el)?.marks.find((m) => m.rule === rule);
    if (mark && this.#fix.holdMark(el, mark)) this.#fix.keep();
  }
  choose(el, mark, group) {
    if (this.#fix.holdMark(el, mark)) { this.#fix.spaceHint(); return; }
    this.#selection.select(el, this.#itemOf(el), { key: mark?.key, rule: mark?.rule, group: (group ?? []).filter((g) => g.el !== el).map((g) => ({ el: g.el, item: this.#itemOf(g.el), key: g.mark?.key })) });
  }
  // Alt+click: blueprint opens on that element, and its own cause is put in hand as soon as one is read (not an
  // ancestor's: the page's wrappers are often read first). An element is read before its marks are settled, so only
  // a finished reading says it has nothing off; then it is selected as it is. The reader reports progress before it
  // hands on the items of the same wave, so the items decide, with the progress they came with.
  #want = null;
  // the page came back after a write reloaded it: the fix bar says what was applied
  resumed(text, undo, at, group = null) { this.#fix.resumed(text, undo, at, group); }
  // Alt+click: that element and what's inside it are read, never the whole page (Alt+B is the whole page). Another
  // element outside the one being read is read in its place.
  // `card`: an Alt+click on anything that isn't words, or a level climbed to: the X-ray's card is pinned on it. The card
  // owns the screen: no cause is put in hand while it is open (the panel is its one line; '.' hands over to the fixes).
  // Without a card (a script's pin, a pick from a list) the element's own cause is put in hand once it is read
  // `box`: the element as a box even when it holds words (a level climbed or walked up to); `trail`: a climb, which keeps
  // the way back down
  enterAt(el, { card = false, box = false, trail = false } = {}) {
    if (!trail) this.#trail = [];
    if (this.active && this.#scope && !this.#scope.contains(el)) this.leave({ instant: true });
    // words: their own values open in the fix panel (texteditor.js), problem or not
    if (hasText(el) && !box) { this.#want = null; return this.active ? this.#fix.edit(el) : this.enter({ scope: el }); }
    // an element's card is the X-ray's now (the element card is retired): Blueprint steps aside for it
    if (card) { if (this.active) this.leave({ instant: true }); this.#host.pinXray?.(el); return; }
    this.#want = el;
    if (this.active) this.#holdWanted(this.#settled); else this.enter({ scope: el, box });
  }
  // ⌥↑ ⌥↓ and the card's levels (docs/briefs/qa-fixes.md, cause 4): up from words is the element that holds them, up
  // from an element its parent (never <body>); down retraces the way up, one level at a time
  #trail = []; // [{ el, words }]: where each climb up started
  climb(dir) {
    const now = this.#fix.editing; if (!now) return;
    if (dir > 0) {
      const words = this.#fix.texting, up = words ? now : now.parentElement;
      if (!up || up === document.body || up === document.documentElement) return;
      this.#trail.push({ el: now, words });
      return this.enterAt(up, { card: true, box: true, trail: true });
    }
    let back = this.#trail.pop();
    while (back && !back.el.isConnected) back = this.#trail.pop();
    if (!back) return;
    if (back.words) this.enterAt(back.el, { trail: true }); else this.enterAt(back.el, { card: true, box: true, trail: true });
  }
  // a level named in the card's header: up to it, every level passed kept for the way back
  climbTo(el) {
    const now = this.#fix.editing; if (!now || !el?.contains(now) || el === now) return;
    this.#trail.push({ el: now, words: this.#fix.texting });
    for (let p = now.parentElement; p && p !== el; p = p.parentElement) this.#trail.push({ el: p, words: false });
    this.enterAt(el, { card: true, box: true, trail: true });
  }
  // One value of one element, set on its line of code (the text editor's pick): remembered first, as every write is,
  // so a page the write reloads comes back to the same element with the write said and its Undo. Every write below is
  // one step (traceOf): its requests share a group, and the answer carries it for the panel's Undo (POST undo-group)
  async #setProp(at, key, token, said, meta = { step: FIX.card.steps.text(key) }) {
    const trace = traceOf(meta);
    this.#host.remember?.(said, undefined, null, trace.group);
    let result;
    try { result = await post('set', { file: at.file, hash: at.hash, line: at.line, column: at.column, key, token, ...(at.at ? { at: at.at } : {}), trace }); }
    catch (error) { if (answeredNo(error)) this.#host.forgetResume?.(); throw error; }
    this.#host.remember?.(said, result?.undo ? [result.undo] : [], null, trace.group);
    this.invalidate({ file: at.file });
    return { ...result, group: trace.group };
  }
  // A recipe (a shadow, a motion) written for one element through the recipe engine: remembered first, as every write is;
  // every file it wrote is read again
  async #applyRecipe(at, body, said, meta) {
    const trace = traceOf(meta);
    this.#host.remember?.(said, undefined, null, trace.group);
    let result;
    try { result = await post('recipes/apply', { file: at.file, hash: at.hash, line: at.line, column: at.column, ...body, trace }); }
    catch (error) { if (answeredNo(error)) this.#host.forgetResume?.(); throw error; }
    this.#host.remember?.(said, result?.undo ?? [], null, trace.group);
    const files = new Set([at.file, ...(result?.undo ?? []).map((h) => h.file).filter(Boolean)]);
    for (const file of files) this.invalidate({ file });
    return { ...result, group: trace.group };
  }
  // A batch of class edits in several places (the element card's Tidy, layout and spacing): swaps on a line and string
  // props at a usage, each file's hash carried from one write to the next; all or nothing (what was written is taken
  // back if one fails); one said line, one step (every request in one group)
  async #batchWrite(steps, said, meta) {
    const trace = traceOf(meta);
    this.#host.remember?.(said, undefined, null, trace.group);
    const undo = [], hash = new Map(), files = new Set();
    const swaps = new Map(); // file → one swaps call for all of its lines
    for (const st of steps) if (st.kind === 'swap') { if (!swaps.has(st.file)) swaps.set(st.file, []); swaps.get(st.file).push({ line: st.line, column: st.column, from: st.from, to: st.to, ...(st.at ? { at: st.at } : {}) }); }
    try {
      // changes a rule of yours owns (style-systems.js): one style write for all of them, in the same step
      const styled = steps.filter((st) => st.kind === 'style').flatMap((st) => st.changes);
      if (styled.length) {
        const r = await post('style', { changes: styled, trace });
        const bad = r?.results?.find((x) => x.state !== 'ok');
        if (r?.undo?.length) undo.push(...r.undo);
        for (const f of Object.keys(r?.files ?? {})) files.add(f);
        if (bad) throw Object.assign(new Error(bad.why ?? "A change couldn't be written."), { partial: null });
      }
      steps = steps.filter((st) => st.kind !== 'style');
      const done = new Set();
      for (const st of steps) {
        const h = hash.get(st.file) ?? st.hash;
        let r;
        if (st.kind === 'swap') { if (done.has(st.file)) continue; done.add(st.file); r = await post('swaps', { file: st.file, hash: h, edits: swaps.get(st.file), trace }); if (r?.refused?.length) throw Object.assign(new Error(r.refused.map((x) => x.reason).join(' ')), { status: 400, partial: r }); }
        else r = await post('prop', { file: st.file, hash: h, line: st.line, column: st.column, name: st.name, value: st.value, trace });
        if (r?.undo) undo.push(r.undo);
        if (r?.hash) hash.set(st.file, r.hash);
        files.add(st.file);
      }
    } catch (error) {
      if (error?.partial?.undo) undo.push(error.partial.undo);
      // the step is taken back whole: what it wrote before the refusal, never a file's other changes
      if (undo.length) await post('undo-group', { group: trace.group }).catch(async () => { for (const h of [...undo].reverse()) await post('undo', { id: h.id }).catch(() => {}); });
      if (answeredNo(error)) this.#host.forgetResume?.();
      for (const f of files) this.invalidate({ file: f });
      throw error;
    }
    this.#host.remember?.(said, undo, null, trace.group);
    for (const f of files) this.invalidate({ file: f });
    return { undo, group: trace.group };
  }
  // Class swaps on one or more lines: one POST swaps per file, remembered first as every write is; each file's undo
  // handle goes with the said line. A place the server refuses is said in its words.
  async #swapsWrite(writes, said, meta) {
    const trace = traceOf(meta);
    this.#host.remember?.(said, undefined, null, trace.group);
    const undo = [], refused = [];
    try {
      for (const w of writes) {
        const r = await post('swaps', { file: w.file, hash: w.hash, edits: w.edits, trace });
        if (r?.undo) undo.push(r.undo);
        refused.push(...(r?.refused ?? []).map((x) => x.reason));
      }
    } catch (error) { if (answeredNo(error)) { if (undo.length) this.#host.remember?.(said, undo, null, trace.group); else this.#host.forgetResume?.(); } if (!undo.length) throw error; refused.push(error?.message ?? String(error)); }
    this.#host.remember?.(said, undo, null, trace.group);
    for (const w of writes) this.invalidate({ file: w.file });
    return { undo, refused, group: trace.group };
  }
  // The panel's Undo for a step: every change the step wrote, taken back where each is now (POST undo-group), never a
  // whole file put back; the answer goes to History, which says it with its own Undo (a step back again)
  async #undoGroup(group, said = FIX.undone) {
    const result = await post('undo-group', { group });
    for (const file of Object.keys(result?.files ?? {})) this.invalidate({ file });
    // said with nothing to undo: the undo's own handles would put an Undo on 'Undone', which redoes it (U52)
    this.#host.wrote?.({ ...result, undo: [], trace: null }, said);
    return result;
  }
  // an element card is open (it comes back open after a reload a write causes)
  get carding() { return this.#fix.carding; }
  // a card (an element's, or words') is open: it owns the screen (not `editing`: that is the glass's hole for words
  // edited in place, a method above)
  get cardOpen() { return !!this.#fix.editing; }
  // a fix in hand (Fix pressed, a cause in the bar): the one job now; the X-ray steps aside until it is put down
  get fixing() { return !!this.#fix.holding; }
  get cleaning() { return !!this.#fix.cleaning; }
  get menuOpen() { return !!this.#fix.menuOpen; }
  closeMenu() { this.#fix.closeMenu(); }
  /** Another tab learnt how many things it has, or Start here has something new. */
  retab() { if (this.active) this.#fix.render(); }
  // the element being read (an Alt+click), or null for the whole page
  get scope() { return this.#scope; }
  // from one element to the whole page (Alt+B while one element is read)
  widen() {
    if (!this.#scope) return;
    this.leave({ instant: true });
    this.enter();
  }
  #settled = false;
  #holdWanted(done = false) {
    const want = this.#want;
    if (!want?.isConnected) return void (this.#want = null);
    if (this.#fix.holdEl(want, 'uncover')) return void (this.#want = null);
    if (done) {
      this.#want = null;
      // one element read: nothing of its own, but something inside it has a problem, so that fix is put in hand
      if (this.#scope) { this.#fix.hold(0); if (this.#fix.holding) return; }
      this.#selection.select(want, this.#itemOf(want));
      // nothing to put in hand: the bar says why, so a pick never ends in silence (the element's own reading says
      // whether it could be checked at all)
      Promise.resolve(this.#host.readMarks?.(want)).catch(() => null).then((state) => {
        this.#fix.notice(state?.status === 'unplaced' ? (state.outsideSource && state.file ? FIX.outside(state.file) : FIX.unreachable) : FIX.elementClear);
      });
    }
  }
    // Esc lets go of the selection before it leaves blueprint; true when there was one
  deselect() { return this.#selection.clear(); }
  get selected() { return this.#selection.el; }
  #unpoint = () => this.#marks.point(null);

  #on() {
    if (this.#state !== 'entering') return;
    this.#layer.setAttribute('data-on', '');
    this.#marks.dim('on');
    this.#send('shown'); this.#said();
    this.#marks.invalidate();
  }

  #off() {
    if (this.#state !== 'leaving') return;
    this.#teardown();
    this.#send('faded'); this.#said();
  }

  // The fix panel's box, for marks that must not sit under it.
  panelRect() {
    return this.active ? this.#fix.rect : null;
  }

  #teardown() {
    this.#selection.clear();
    this.#glass.off();
    this.#reader.stop();
    this.#marks.clear();
    removeEventListener('scroll', this.#scrolled, { capture: true });
    removeEventListener('resize', this.#invalidate);
    removeEventListener('resize', this.#remeasure);
    this.#craft.invalidate();
    removeEventListener('pointermove', this.#point);
    document.removeEventListener('pointerleave', this.#unpoint);
    this.#layer.removeAttribute('data-on');
    this.#marks.dim('off');
    this.#layer.hidden = true;
    this.#scope = null;
  }
}
