/* ─────────────────────────────────────────────────────────
 * CHANGES · React Plumber overlay
 *
 * What you have changed on the page, collected per element, in a bar docked on the right: you keep editing (drag a
 * margin, step a gap) and the bar keeps the list; you step through it, drop what you don't want, and accept the rest
 * into source in one go.
 *
 *  row       one per element: its name, and each property changed on it (the block's icon, from → to, as steps)
 *  select    J/K or ↑↓ (or a click) moves between elements; the page scrolls to the selected one and outlines it
 *  discard   × on a row puts that element back as it was (every property) and drops the row; Discard all, all of them
 *  accept    Accept writes every change through onAccept, element by element; a row that is refused stays, with why
 *  states    hidden when nothing is changed; writing (Accept busy, rows quiet); refused (the row's reason in coral)
 *  preview   the changes live on the page as inline styles the overlay owns until they are written or dropped
 * ───────────────────────────────────────────────────────── */
import { esc } from './choices.js';
import { errorIs } from './api.js';
import { BLOCK_ICONS } from './boxmodel.js';
import { glide, TAKEN } from './inplace.js';

// a property as a person says it: padding-right → right padding
const said = (prop) => { const [k, side] = prop.split('-'); return side && !/gap/.test(prop) ? `${side} ${k}` : prop.replace('-', ' '); };

export const CHANGES_CSS = `
  /* A tab on the one bar (docs/briefs/one-surface.md, layer 4; owner, 2026-10-29: "a tab for changes, a shrink control
     to go back"): it sits on the bar's top edge, joined to it, never a card of its own in a corner. Folded, it is one
     line, its count; pressed, it opens upward to the bar's width with its rows, Discard all and Apply; pressed again,
     it folds. Where the bar is comes from Blueprint (--cg-left, --cg-bottom, --cg-w). */
  .cg { position: fixed; left: var(--cg-left, 50%); translate: var(--cg-x, -50%) 0; bottom: var(--cg-bottom, 126px); width: max-content; max-width: var(--cg-w, min(520px, calc(100vw - 32px)));
    display: flex; flex-direction: column; box-sizing: border-box; pointer-events: auto; border-radius: 14px 14px 0 0 !important; box-shadow: 0 -6px 16px -10px rgb(0 0 0 / .16), 0 0 0 .5px rgb(0 0 0 / .08);
    transition: width 260ms var(--pl-spring-pop), max-height 260ms var(--pl-spring-pop); }
  .cg[hidden] { display: none; }
  .cg:not([data-open]) :is(.rows, .foot) { display: none; }
  .cg[data-open] { width: var(--cg-w, min(520px, calc(100vw - 32px))); max-height: min(56vh, 480px); }
  .cg .top { cursor: pointer; user-select: none; }
  .cg .top::after { content: ""; width: 7px; height: 7px; margin-left: auto; align-self: center; border: solid var(--pl-icon-secondary); border-width: 0 1.5px 1.5px 0; rotate: -135deg; translate: 0 2px; transition: rotate 200ms var(--pl-ease-out); }
  .cg[data-open] .top::after { rotate: 45deg; translate: 0 -2px; }
  @media (prefers-reduced-motion: reduce) { .cg, .cg .top::after { transition: none; } }
  .cg .top { display: flex; align-items: baseline; gap: var(--pl-space-3); padding: var(--pl-space-5) var(--pl-space-5) var(--pl-space-3); }
  .cg .top b { font: var(--pl-card-title); }
  .cg .top span { font: var(--pl-card-meta); color: var(--pl-text-secondary); }
  .cg .rows { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 0 var(--pl-space-3) var(--pl-space-3); }
  .cg .el { position: relative; padding: var(--pl-space-3) var(--pl-space-4); border-radius: var(--pl-radius-row); cursor: pointer; }
  .cg .el + .el { margin-top: 2px; }
  @media (hover: hover) and (pointer: fine) { .cg .el:hover { background: var(--pl-bg-surface-hover); } }
  .cg .el[aria-current="true"] { background: var(--pl-bg-inset); box-shadow: inset 2px 0 0 var(--pl-sky); }
  .cg .el:focus-visible { outline: 2px solid var(--pl-sky); outline-offset: -2px; }
  .cg .el .name { display: flex; align-items: center; gap: var(--pl-space-3); }
  .cg .el .x { all: unset; margin-inline-start: auto; width: 20px; height: 20px; display: grid; place-items: center; border-radius: 6px; color: var(--pl-text-secondary); cursor: pointer; }
  @media (hover: hover) and (pointer: fine) { .cg .el .x:hover { background: var(--pl-coral-soft); color: var(--pl-coral-ink); } }
  .cg .el .x:focus-visible { outline: 2px solid var(--pl-sky); }
  .cg .chg { display: flex; align-items: center; gap: var(--pl-space-3); margin-top: var(--pl-space-2); font: var(--pl-card-meta); color: var(--pl-text-secondary); }
  .cg .chg i { width: 13px; height: 13px; color: var(--pl-sky); flex: none; }
  .cg .chg i svg { display: block; width: 100%; height: 100%; }
  .cg .chg .from { font: var(--pl-card-code); color: var(--pl-text-secondary); text-decoration: line-through; text-decoration-color: color-mix(in oklab, var(--pl-icon-secondary) 60%, transparent); }
  .cg .chg .to { font: var(--pl-card-code); color: var(--pl-text-primary); }
  .cg .chg .prop { min-width: 92px; }
  .cg .el .why { margin-top: var(--pl-space-2); font: var(--pl-card-meta); color: var(--pl-coral); }
  .cg .foot { display: flex; align-items: center; gap: var(--pl-space-3); padding: var(--pl-space-4) var(--pl-space-5); border-top: 1px solid var(--pl-border-default); }
  .cg .foot button { all: unset; cursor: pointer; padding: 5px 10px; border-radius: 7px; font: var(--pl-card-label); }
  .cg .foot .all { color: var(--pl-text-secondary); }
  @media (hover: hover) and (pointer: fine) { .cg .foot .all:hover { background: var(--pl-bg-surface-hover); color: var(--pl-text-primary); } }
  .cg .foot .ok { margin-inline-start: auto; background: var(--pl-action-soft); color: var(--pl-on-action); }
  .cg .foot button:focus-visible { outline: 2px solid var(--pl-sky); outline-offset: 1px; }
  .cg .foot button:disabled { opacity: 0.5; cursor: default; }
  .cg[aria-busy="true"] .rows { opacity: 0.6; }
  .cg .keys { font: var(--pl-card-meta); color: var(--pl-text-secondary); }
  @media (prefers-reduced-motion: reduce) { .cg { animation: none; } }
`;

const KIND = (prop) => (/^margin/.test(prop) ? 'm' : /^padding/.test(prop) ? 'p' : /gap$/.test(prop) ? 'g' : /radius/.test(prop) ? 'r' : /border/.test(prop) ? 'b' : 'c');
const X = '<svg viewBox="0 0 12 12" width="11" height="11"><path d="M3 3l6 6M9 3 3 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

/** @machine */
export const CHANGES = {
  id: 'changes',
  owner: 'Changes',
  field: '#phase',
  token: '#run',
  initial: 'idle',
  states: {
    idle:     { on: { apply: 'applying' } },
    applying: { flight: 'apply', on: { applied: 'idle' } }, // Apply's answer: what was written leaves the list, what failed says why
  },
  flights: { apply: { ifLeft: 'drop' } },
  promises: {
    applyTaken: { answered: 'apply', why: 'what Apply wrote always leaves the list, and what it could not says why' },
    applyEnds: { settles: 'applying', why: 'Apply never stays on "Applying…" once the answer is back' },
  },
};

/** @machine */
// The tab on the one bar (docs/briefs/one-surface.md, layer 4): folded to its count, or open to its rows. Its header
// switches between them; a list that empties folds.
export const CHANGES_TAB = {
  id: 'changes-tab',
  owner: 'Changes',
  field: '#tab',
  send: '#sendTab',
  initial: 'folded',
  states: {
    folded: { on: { toggle: 'open' }, ignores: ['empty'] },
    open:   { on: { toggle: 'folded', empty: 'folded' } },
  },
};

export class Changes {
  #el; #items = new Map(); // element → { name, props: Map<prop, { from, to }>, why }
  #phase = CHANGES.initial; #run = 0;
  #tab = CHANGES_TAB.initial;
  #sendTab(event) {
    const next = CHANGES_TAB.states[this.#tab]?.on?.[event];
    if (next) this.#tab = next;
    return !!next;
  }
  #bar = null; // the one bar: a function giving its element, from Blueprint
  #watching = null; #watch = null; // the bar being watched for its size, and the watcher
  #send(event) {
    const next = CHANGES.states[this.#phase]?.on?.[event];
    if (next) this.#phase = next;
    return !!next;
  }
  get #busy() { return this.#phase === 'applying'; }
  get applying() { return this.#busy; }
  #at = null; #sending = new Map(); // el → { props: Map<prop, to>, swaps: Map<key, change> }: what Apply sent and is writing now
  #unused = null; #onAccept; #onSelect; #onShow; #onDiscard; #onPut; #rows = [];
  #wait; // () → what Apply waits for ('cleanup': a clean-up step is being written), or null
  #onSettled;

  // onAccept([{ el, name, props: [{ prop, from, to }] }]) → Promise<[{ el, ok, why? }]>; onSelect(el) lights it
  // onShow(shown): the sidebar appears or goes (what sits where it opens makes room, then takes it back)
  // wait() → a reason Apply must wait (another write is out), or null
  // onSettled(): Apply's answer is in (what waited for it, the clean-up's Apply, can go again)
  constructor(root, { onAccept, onSelect, onShow, onDiscard, onPut, wait, onSettled, bar } = {}) {
    this.#bar = bar;
    this.#wait = wait;
    this.#onSettled = onSettled;
    this.#onShow = onShow;
    this.#onPut = onPut;
    this.#onDiscard = onDiscard;
    this.#onAccept = onAccept;
    this.#onSelect = onSelect;
    this.#el = Object.assign(document.createElement('aside'), { className: 'cg pl-card', hidden: true });
    this.#el.setAttribute('aria-label', 'Changes on this page');
    root.append(this.#el);
    this.#el.addEventListener('click', (e) => {
      const row = e.target.closest('.el'), els = row ? this.#rows[+row.dataset.i]?.els ?? [] : [];
      if (e.target.closest('.x') && row) { for (const el of els) this.discard(el); return; }
      if (row && els[0]) return this.select(els[0]);
      if (e.target.closest('.all')) return this.discardAll();
      if (e.target.closest('.ok')) return this.accept();
      if (e.target.closest('.top')) { this.#sendTab('toggle'); this.#el.toggleAttribute('data-open', this.#tab === 'open'); this.#dock(); }
    });
  }

  has(el) { return this.#items.has(el); }
  // Keeps clear of an element's box: the side of the screen it is not on.
  avoid(rect) {
    const side = rect && rect.left + rect.width / 2 > innerWidth * 0.55 ? 'start' : 'end';
    if (this.#el.dataset.side !== side) this.#el.dataset.side = side;
  }
  // where an element's changes will be written, and its file's hash when its first change was taken: Apply sends
  // that hash, so an edit made to the file in between is refused as stale rather than written over
  site(el, site) { const item = this.#items.get(el); if (item && !item.site) item.site = site; }
  siteOf(el) { return this.#items.get(el)?.site ?? null; }
  // why the last write left something unwritten (the first element's reason), else null
  get why() { for (const i of this.#items.values()) if (i.why) return i.why; return null; }
  get count() { return [...this.#items.values()].reduce((n, i) => n + i.props.size + i.swaps.size, 0); }
  get rect() { return this.#el.hidden ? null : this.#el.getBoundingClientRect(); }
  #byIndex(i) { return [...this.#items.keys()][i]; }

  #item(el, name) {
    let item = this.#items.get(el);
    // the classes as written, before any preview: every change on the element is written against them
    if (!item) this.#items.set(el, (item = { name, props: new Map(), swaps: new Map(), classes: (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean), why: null }));
    return item;
  }
  // A class edit taken from a problem's fix (a craft fix, a theme token): { label, from, to, write: { from, to }, undo }
  put(el, name, key, change) {
    const item = this.#item(el, name);
    item.swaps.get(key)?.undo?.();
    item.swaps.set(key, change);
    this.#onPut?.(el);
    this.render();
    this.#at = el;
    this.render();
  }
  // A property of an element took a new step (from a drag). Back at where it started, the change is dropped.
  set(el, name, prop, from, to) {
    const item = this.#item(el, name);
    const had = item.props.get(prop);
    // the page shows the taken step as this list's claim (claims.js); back where it started, the claim goes
    if (had && had.from.token === to.token) { item.props.delete(prop); TAKEN.unset(el, prop); }
    else { item.props.set(prop, { from: had?.from ?? from, to }); TAKEN.set(el, prop, `${to.n}px`); }
    if (!item.props.size && !item.swaps.size) this.#items.delete(el);
    else this.#onPut?.(el);
    this.#at = this.#items.has(el) ? el : this.#at;
    this.render();
  }

  select(el) {
    if (!this.#items.has(el)) return;
    this.#at = el;
    el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    this.#onSelect?.(el);
    this.render();
  }
  move(dir) {
    const els = [...this.#items.keys()];
    if (!els.length) return false;
    const i = els.indexOf(this.#at);
    this.select(els[Math.max(0, Math.min(els.length - 1, (i < 0 ? 0 : i + dir)))]);
    return true;
  }

  // An element back as it was: every property it changed, its inline styles as they were.
  // An element whose changes are being written can't be put back: the write is already sent and will land. Its Undo is
  // History's once it has (docs/invariants/overlay.md, row 1). False when nothing was put back.
  discard(el) {
    const item = this.#items.get(el);
    if (!item || this.#sending.has(el)) return false;
    // back as it was, gliding (a change put back moves the page the way taking it did)
    glide(el, () => { for (const prop of item.props.keys()) TAKEN.unset(el, prop); });
    for (const c of item.swaps.values()) c.undo?.();
    this.#onDiscard?.(el);
    if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
    this.#items.delete(el);
    if (this.#at === el) this.#at = [...this.#items.keys()][0] ?? null;
    this.render();
    return true;
  }
  // every element not being written; what is being written lands, and Apply's own landing lifts its preview
  discardAll() { for (const el of [...this.#items.keys()]) this.discard(el); }

  async accept() {
    if (!this.#items.size || this.#wait?.() || !this.#send('apply')) return;
    const run = ++this.#run;
    this.render();
    // what is sent, exactly: a change made while it is written (a new step, another fix) is not part of it, and stays
    for (const [el, i] of this.#items) this.#sending.set(el, { props: new Map([...i.props].map(([prop, c]) => [prop, c.to])), swaps: new Map(i.swaps) });
    const batch = [...this.#items].map(([el, i]) => ({ el, name: i.name, classes: i.classes, props: [...i.props].map(([prop, c]) => ({ prop, from: c.from, to: c.to })), writes: [...i.swaps.values()].map((c) => c.write), styles: Object.assign({}, ...[...i.swaps.values()].map((c) => c.styles ?? {})), site: i.site ?? null }));
    const results = (await this.#onAccept?.(batch).catch((error) => batch.map((b) => ({ el: b.el, ok: false, why: error?.message })))) ?? [];
    if (run !== this.#run) return;
    for (const r of results) {
      const item = this.#items.get(r.el);
      if (!item) continue;
      if (r.ok) {
        // the source carries what was sent: its preview's inline styles go, the page shows what was written. A change
        // made while it was written stays in Changes, to be applied (or discarded) on its own
        const sent = this.#sending.get(r.el);
        for (const [prop, c] of [...item.props]) {
          if (sent && sent.props.get(prop) !== c.to) continue;
          TAKEN.unset(r.el, prop);
          item.props.delete(prop);
        }
        for (const [key, c] of [...item.swaps]) { if (sent && sent.swaps.get(key) !== c) continue; c.release?.(); item.swaps.delete(key); }
        if (!r.el.getAttribute('style')?.trim()) r.el.removeAttribute('style');
        if (!item.props.size && !item.swaps.size) this.#items.delete(r.el);
        else { item.classes = (r.el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean); item.site = null; }
      } else {
        item.why = r.why ?? 'Couldn’t apply.';
        // the file moved on: the next Apply reads it again (the edit is still checked against the element's classes)
        if (errorIs(item.why, 'stale-file')) item.site = null;
      }
    }
    this.#sending.clear();
    this.#send('applied');
    this.#onSettled?.();
    if (!this.#items.has(this.#at)) this.#at = [...this.#items.keys()][0] ?? null;
    this.render();
  }

  // The tab sits on the bar's top edge: its left at the bar's left plus the bar's corner, its foot on the bar's top, as
  // wide as the bar when open. Read again on every render, since the bar grows and shrinks with what it holds.
  #dock() {
    const bar = this.#bar?.(); if (!bar || bar.hidden) return;
    // the bar grows with what it holds (a cause in hand): the tab moves with it
    if (bar !== this.#watching) { this.#watch?.disconnect(); this.#watching = bar; this.#watch = new ResizeObserver(() => { if (!this.#el.hidden) this.#dock(); }); this.#watch.observe(bar); }
    const r = bar.getBoundingClientRect();
    const s = this.#el.style; s.setProperty('--cg-left', `${Math.round(r.left + 22)}px`); s.setProperty('--cg-x', '0px'); s.setProperty('--cg-bottom', `${Math.round(innerHeight - r.top)}px`); s.setProperty('--cg-w', `${Math.round(r.width - 44)}px`);
  }
  render() {
    const n = this.count;
    const waiting = !this.#busy && !!this.#wait?.(); // another write is out: Apply waits for it (it lights up again when it lands)
    const was = !this.#el.hidden;
    this.#el.hidden = !n;
    if (was !== !!n) this.#onShow?.(!!n);
    if (!n) { if (this.#sendTab('empty')) this.#el.removeAttribute('data-open'); return; }
    this.#dock();
    this.#el.setAttribute('aria-busy', String(this.#busy));
    // elements with the same changes (the rows of one list, the places of one cause) are one row: ×12
    const rows = [];
    for (const [el, i] of this.#items) {
      const lines = [...i.swaps.values()].map((c) => `<div class="chg"><i></i><span class="prop">${esc(c.label)}</span><span class="from">${esc(c.from)}</span>→<span class="to">${esc(c.to)}</span></div>`)
        .concat([...i.props].map(([prop, c]) => `<div class="chg"><i>${BLOCK_ICONS[KIND(prop)] ?? ''}</i><span class="prop">${esc(said(prop))}</span><span class="from">${esc(Math.round(c.from.n))}</span>→<span class="to">${esc(`${Math.round(c.to.n)}${c.to.token ? ` (${c.to.token})` : ''}`)}</span></div>`)).join('');
      const sig = `${i.name}|${lines}|${i.why ?? ''}`;
      const row = rows.find((r) => r.sig === sig);
      if (row) row.els.push(el); else rows.push({ sig, els: [el], name: i.name, lines, why: i.why });
    }
    this.#rows = rows;
    const elements = this.#items.size;
    this.#el.innerHTML = `<div class="top"><b>Changes</b><span>${elements} element${elements === 1 ? '' : 's'} · ${n} change${n === 1 ? '' : 's'}</span></div>
      <div class="rows" role="list">${rows.map((r, k) => `<div class="el" role="listitem" tabindex="0" data-i="${k}"${r.els.includes(this.#at) ? ' aria-current="true"' : ''}>
        <div class="name"><span class="pl-tag">${esc(r.name)}${r.els.length > 1 ? ` ×${r.els.length}` : ''}</span><button type="button" class="x" aria-label="Discard the changes to ${esc(r.name)}" title="Discard"${r.els.some((el) => this.#sending.has(el)) ? ' disabled' : ''}>${X}</button></div>
        ${r.lines}
        ${r.why ? `<div class="why">${esc(r.why)}</div>` : ''}</div>`).join('')}</div>
      <div class="foot"><button type="button" class="all">Discard all</button><button type="button" class="ok"${this.#busy || waiting ? ' disabled' : ''}>${this.#busy ? 'Applying…' : waiting ? 'Waiting for the clean-up…' : `Apply ${n} change${n === 1 ? '' : 's'}`}</button></div>`;
  }

}
