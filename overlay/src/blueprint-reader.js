/* ─────────────────────────────────────────────────────────
 * BLUEPRINT READER · Plumb overlay
 *
 * What Plumb says about the page's code, computed from source, once, the same way every time
 * (docs/briefs/deterministic-detection.md, docs/briefs/count-from-code.md). The unit is a place in the source (a
 * class site, file:line:column:text), not an element: a component rendered forty times is one place with forty
 * elements, which is what one Apply fixes. The page only says where each place shows.
 *
 *  code       the page's code is the files the page renders: every file a stamp on the page names, and the files
 *             pass-through components' classes are written in (their callers' readings). Every finding at the places
 *             in those files counts, rendered or not (host.readCode). No import walk: a file that appears later (a
 *             section in its own file mounting on scroll, a lazy chunk) joins the count when it appears, and a file
 *             that leaves (a route change) drops out. Where there is no server for it (the docs replay), the places
 *             are those of the rendered elements alone
 *  pool       every element under <body>, from one querySelectorAll in document order: inside an <svg> only what
 *             is stamped (authored JSX: a <text> with a type class; a library's paths are drawing), never the overlay.
 *             No IntersectionObserver, no visibility check, no cap: a hidden tab reads the same page as a shown one
 *  page       stamped elements go to the server as one whole-page request (host.readPage, POST page): where each
 *             stamp resolves and the reading there, cached by file content. Elements that share a stamp and classes
 *             share one answer
 *  element    what the page answer cannot settle is read per element, the way the Alt card reads it (host.readMarks):
 *             elements with no stamp (shared source, located through the owner stack) and pass-through components
 *             whose classes are passed in by the code that uses them (the caller's reading). Every such element is
 *             read, in document order, WAVE at a time; never only those in view
 *  starting   a server still reading the project parks the whole read; it goes again when the server says ready
 *  changes    a class change or new elements, outside the overlay and not on the pinned element (whose inline
 *             previews are the card's own), re-read what changed; a write re-reads every element from that file and
 *             the places of the page's code again; a file that appears on the page joins the code's places
 *  progress   whole-page: { read, total, drift, on, checked, notChecked, outsideSource, notes, places, unrendered,
 *             done }. `total` is the pool, `read` what has landed, `places` the places with something to show,
 *             `drift` the distinct (place, cause) pairs with a new problem (one per place and cause, however many
 *             elements render it; in-code notes and craft notes excluded), `unrendered` the
 *             places no element renders right now, `notes` what the craft rules measured on the page (computed style,
 *             contrast, census: per element, never counted as problems), `done` once the code and every element have
 *             their answer, nothing is in flight, and the page has stopped changing: no rescan pending and no relevant
 *             mutation for QUIET ms (FIRST ms after the reader starts: an app mounting right after a reload must not
 *             be counted as an empty page). Reported only when it changes
 *  scope      start(el) reads one element and what's inside it (an Alt+click): the pool is that subtree, the page's
 *             code is not asked and no unrendered place is handed on; progress counts only it
 *  order      the items handed on (onChange) are every element with something to show, in document order; a place no
 *             element renders is handed on as { el: null, site, marks } only when the reader was made with
 *             { unrendered: true } (the panel must know how to hold one). Where a mark is drawn is the layer's business
 * ───────────────────────────────────────────────────────── */

import { quiet, startLive, handsBusy, whenIdle } from './live.js'; // what is moving, and whether the person is scrolling
import { inCode, isNote, placeKey } from './blueprint-panel.js';
import { STAMP_ATTRIBUTE, stampOf, parseStamp } from './stamp.js';
// what is read inside an <svg>: words set in type (#scan_)
const SVG_WORDS = /^(?:text|tspan|textPath|foreignObject)$/;


const WAVE = 128; // per-element readings in flight at once (each is batched by api.js into one round trip per tick)
const PAGE = 1024; // stamped elements per page request; every chunk is sent at once
// One line of code can draw several elements whose classes differ by a condition (`status.id === 'review' &&
// 'rounded-[10px]'`, a red date only on late cards). The server answers for the line, so every element it draws hears
// of that class. A mark about one class belongs to the elements that carry it: on one that doesn't, while another
// element from the same line does, the mark is that one's, not this one's (it was drawn on the first column, and its
// fix refused there, since that column's classes don't hold it).
const classesOf = (el) => (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
function siblingsClass(item, mark) {
  const text = mark.text;
  if (!text || /\s/.test(text) || !item.stamp || classesOf(item.el).includes(text)) return false;
  for (const other of document.querySelectorAll(`[${STAMP_ATTRIBUTE}="${CSS.escape(item.stamp)}"]`)) if (other !== item.el && classesOf(other).includes(text)) return true;
  return false;
}
const THROTTLE = 150;
const RETRY = 5000; // a server that answered starting is asked again at most this often, if it never says ready
const QUIET = 300; // the page must have stopped changing for this long before it is done
const FIRST = 1000; // and for this long after the reader starts (the app may still be mounting)

// The page's reading: idle, reading, or parked (the server was not answering yet: it waits for ready, or asks again
// on its own after a while). Stop ends any of them; a stopped reading's answers count against nothing (#run).
/** @machine */
export const READER = {
  id: 'reader',
  owner: 'Reader',
  field: '#state',
  token: '#run',
  initial: 'idle',
  cancel: ['stop'],
  states: {
    idle:    { on: { start: 'reading' }, ignores: ['stop', 'park', 'resume'] },
    reading: { on: { park: 'parked', stop: 'idle' }, ignores: ['start', 'resume'] },
    parked:  { on: { resume: 'reading', stop: 'idle' }, ignores: ['start', 'park'] },
  },
};

export class Reader {
  #state = READER.initial;
  #send(event) {
    const next = READER.states[this.#state]?.on?.[event];
    if (next) this.#state = next;
    return !!next;
  }
  get #running() { return this.#state !== 'idle'; }
  get #pending() { return this.#state === 'parked'; }
  #host; #onChange; #onProgress; #unrendered; #busy;
  #scope = null; // one element and what's inside it (an Alt+click): only it is read, and the page's code is not asked
  #items = new Map(); // id → { id, el, stamp, tag, classes, sig, state, marks, dims, file, checked, outsideSource }
  #ids = new WeakMap(); // element → id
  #next = 1;
  #mo = null; #throttle = 0; #retry = 0; #progress = '';
  #inflight = 0; // readings in flight: page requests and per-element readings alike
  #run = 0; // which reading this is: an answer from a reading that was stopped counts against nothing
  // an answer counts only for the reading that asked: a reading stopped and started again (widen, leave and enter) is a
  // new one, so an old answer, or an old failure, never lands on it or parks it (docs/state-machines/overlay.md #4)
  #noPage = false; // a server without POST page (older, or the docs' replay): every element is read on its own
  #startedAt = 0; #changedAt = 0; #quiet = 0; // when the reader started, the last relevant mutation, the timer for the quiet window
  // the page's code: the files it renders (their key), and each file's marks
  #codeKey = ''; #codeInflight = 0; #noCode = false; #code = new Map(); // file → { hash, marks }

  // craft: enrich(items) → items, appends each read element's craft findings (craft.js) before the hand-off
  #enrich;
  constructor(host, { onChange, onProgress, enrich, busy, unrendered = false }) {
    this.#busy = busy;
    this.#host = host;
    this.#onChange = onChange;
    this.#onProgress = onProgress;
    this.#enrich = enrich ?? null;
    this.#unrendered = unrendered;
  }

  start(scope = null) {
    startLive();
    this.#send('start');
    this.#scope = scope;
    this.#mo = new MutationObserver((all) => {
      // a change inside something moving (an animation, a part the page redraws every frame) is not a reason to read
      // the page again: it will change again in a moment, and it is not judged while it moves (live.js)
      const records = quiet(all);
      if (!records.length) return;
      const relevant = records.some((r) => !r.target.closest?.('plumb-overlay') && (!this.#scope || this.#scope.contains(r.target)) && (r.type === 'childList' || r.attributeName === 'class' || r.attributeName === STAMP_ATTRIBUTE));
      if (relevant) { this.#changed(); if (handsBusy()) whenIdle(this.#scanLater); else this.#throttled(() => this.#scan(true)); }
    });
    this.#mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'open', 'hidden', STAMP_ATTRIBUTE] });
    this.#startedAt = performance.now();
    this.#changed();
    this.#scan(false);
  }

  // The page changed: done waits for the quiet window, then reports again.
  #changed() {
    this.#changedAt = performance.now();
    clearTimeout(this.#quiet);
    this.#quiet = setTimeout(() => { this.#quiet = 0; this.#report(); }, Math.max(1, this.#quietUntil() - performance.now() + 1));
  }
  #quietUntil() { return Math.max(this.#startedAt + FIRST, this.#changedAt + QUIET); }

  stop() {
    this.#send('stop');
    this.#run++;
    this.#line = []; this.#at = 0; this.#lined.clear(); // a stopped reading's line is not the next one's
    this.#mo?.disconnect();
    clearTimeout(this.#throttle); this.#throttle = 0;
    clearTimeout(this.#retry); this.#retry = 0;
    clearTimeout(this.#quiet); this.#quiet = 0;
    this.#items.clear();
    this.#ids = new WeakMap(); // the next start registers every element again
    this.#progress = '';
    this.#inflight = 0;
    this.#codeKey = ''; this.#codeInflight = 0; this.#code.clear();
    this.#scope = null;
  }

  // Nothing left to read: the code and every element answered, nothing in flight, nothing parked behind a starting
  // server, and the page quiet (the headless run asks; the readers on screen never need to)
  get settled() {
    if (this.#inflight || this.#codeInflight || !this.#running || this.#pending || this.#throttle) return false;
    if (performance.now() < this.#quietUntil()) return false;
    if (this.#busy?.()) return false; // a rule's question still out: its answer can add or drop a note
    for (const item of this.#items.values()) if (item.state !== 'ready') return false;
    return true;
  }

  // What a read still waits on, by name (the headless run's wait-* marks): the first condition `settled` stops at
  waitingOn() {
    if (this.#inflight) return 'elements-asked'; if (this.#codeInflight) return 'code-asked'; if (!this.#running) return 'not-running';
    if (this.#pending) return 'parked'; if (this.#throttle) return 'throttle';
    if (performance.now() < this.#quietUntil()) return 'page-not-quiet';
    if (this.#busy?.()) return 'rule-question';
    for (const item of this.#items.values()) if (item.state !== 'ready') return `item-${item.state}`;
    return '';
  }

  // Draw again from what's already read (the mode turned back on mid-sweep).
  refresh() {
    this.#progress = '';
    this.#report();
  }

  // A write changed a file: everything read from it is read again, fresh, and the code's places with it.
  invalidate({ file }) {
    for (const item of this.#items.values()) if (item.file === file) (item.state = 'queued'), (item.fresh = true);
    this.#codeKey = '';
    this.#read();
  }

  // The server became ready: the read that was parked goes again.
  healthChanged(status) {
    if (status !== 'ready' || !this.#send('resume')) return;
    clearTimeout(this.#retry); this.#retry = 0;
    this.#codeKey = '';
    this.#read();
  }

  #reportLater = () => this.#report();
  #scanLater = () => this.#scan(true);
  #throttled(fn) {
    if (this.#throttle) return;
    fn();
    this.#throttle = setTimeout(() => {
      this.#throttle = 0;
      fn();
    }, THROTTLE);
  }

  // The pool: every element on the page, in document order; the ones that left the document are forgotten.
  #scan(changed) {
    if (!this.#running) return;
    const t0 = performance.now();
    try { this.#scan_(changed); } finally { performance.measure('plumb:reader-scan', { start: t0 }); }
  }
  #scan_(changed) {
    const pool = this.#scope ? (this.#scope.isConnected ? [this.#scope, ...this.#scope.querySelectorAll('*')] : []) : document.body.querySelectorAll('*');
    for (const el of pool) {
      // inside an <svg>, only authored words are read: a <text> with a type class is a decision. Shapes are the drawing,
      // a library's or the app's own: an icon gallery drawn in its own JSX read every path and group of 90 icons as
      // elements, and no check has a finding on a shape on four apps' pages (crafting-ui, 2026-11-29). The <svg> itself
      // is read: its size and colour are decisions
      const stamp = stampOf(el) ?? null;
      if ((el.ownerSVGElement && (!stamp || !SVG_WORDS.test(el.localName))) || el.closest('plumb-overlay') || el.localName === 'script' || el.localName === 'style') continue;
      const classes = el.getAttribute('class')?.trim() ?? '';
      const sig = `${stamp}|${classes}`;
      let id = this.#ids.get(el);
      if (!id) {
        id = this.#next++;
        this.#ids.set(el, id);
        this.#items.set(id, { id, el, stamp, tag: el.localName, classes, sig, state: 'queued', marks: [], dims: [], file: null, checked: false, outsideSource: false, fresh: false });
      } else if (changed) {
        const item = this.#items.get(id);
        if (item && item.sig !== sig) Object.assign(item, { stamp, classes, sig, state: 'queued', fresh: true });
      }
    }
    for (const [id, item] of this.#items) if (!item.el.isConnected) this.#items.delete(id);
    this.#read();
  }

  // One read of everything queued: the page's code, the stamped elements as whole-page requests, the rest per element.
  #read() {
    if (!this.#running || this.#pending) return;
    this.#readCode();
    this.#readElements();
  }
  #readElements() {
    const queued = [...this.#items.values()].filter((item) => item.state === 'queued');
    if (!queued.length) { this.#report(); return; }
    const t0 = performance.now();
    const paged = this.#noPage ? [] : queued.filter((item) => item.stamp && !item.caller);
    for (const item of queued) item.state = 'reading';
    for (let at = 0; at < paged.length; at += PAGE) this.#page(paged.slice(at, at + PAGE));
    this.#elements(queued.filter((item) => !paged.includes(item)));
    performance.measure('plumb:reader-read', { start: t0 });
  }

  // The files the page renders: every file a stamp names, and every file an element's reading landed in (a
  // pass-through component's caller). Relative to the project, as stamps and readings spell them.
  #files() {
    const files = new Set();
    for (const item of this.#items.values()) {
      const named = parseStamp(item.stamp)?.source;
      if (named) files.add(named);
      if (item.state === 'ready' && item.checked && item.file) files.add(item.file);
    }
    return [...files].sort();
  }

  // The page's code, asked once per set of rendered files: every finding at the places in them. One question out at a
  // time: the set grows as elements land, and asking again on each growth sent the whole list a dozen times over (15
  // asks on cal.com's event setup, each answered in turn and all but the last thrown away). A growth while one is out
  // is asked once, when it lands.
  #readCode() {
    if (this.#noCode || this.#scope || this.#codeInflight) return;
    const files = this.#files(), key = files.join('\n');
    if (key === this.#codeKey) return;
    this.#codeKey = key;
    this.#codeInflight++;
    const run = this.#run;
    let failed = false;
    this.#host.readCode(files)
      .then((answer) => {
        if (run !== this.#run || key !== this.#codeKey) return;
        if (answer === null) { this.#noCode = true; return; }
        this.#code = new Map(answer.map((file) => [file.file, file]));
      })
      .catch((error) => { failed = true; if (run === this.#run && key === this.#codeKey) { this.#codeKey = ''; this.#parked([], error); } })
      // the set grew, or a write asked for it afresh, while this one was out: ask now (a failure waits for the park)
      .finally(() => { if (run !== this.#run) return; this.#codeInflight--; if (!failed) this.#readCode(); this.#settle(); });
  }

  // A whole-page request: one answer per (stamp, tag, classes), handed to every element that carries them.
  #page(items) {
    this.#inflight++;
    const run = this.#run;
    this.#host.readPage(items.map((item) => ({ el: item.el, stamp: item.stamp, tag: item.tag, classes: item.classes })))
      .then((states) => {
        if (run !== this.#run) return;
        items.forEach((item, i) => this.#landed(item, states[i]));
      })
      .catch((error) => {
        if (run !== this.#run) return;
        // no whole-page answer here: each of these elements is read on its own, now and from here on
        if (error?.status === 404) { this.#noPage = true; for (const item of items) if (item.state === 'reading') item.state = 'queued'; this.#elements(items.filter((item) => item.state === 'queued')); return; }
        this.#parked(items, error);
      })
      .finally(() => { if (run === this.#run) this.#inflight--, this.#pump(), this.#settle(); });
  }

  // Per-element readings, WAVE in flight at once, in document order. One line for the whole reader, pumped again when
  // any reading lands (a whole-page one too): a line of its own per call was pumped only by its own readings, so one
  // started while WAVE were already in flight (a pass-through element asked again) never started and never ended
  // (six elements on algorecall's problems page, and the page never counted as read through).
  // Each read pass hands over every element still queued: one already in the line is not added again (the line grew by
  // thousands a pass, and walking it took longer than reading).
  #line = []; #at = 0; #lined = new Set();
  #elements(items) { for (const item of items) if (!this.#lined.has(item)) { this.#lined.add(item); this.#line.push(item); } this.#pump(); }
  #pump() {
    while (this.#running && this.#at < this.#line.length && this.#inflight < WAVE) {
      const item = this.#line[this.#at++]; this.#lined.delete(item);
      if (this.#at > 4096) { this.#line = this.#line.slice(this.#at); this.#at = 0; }
      if (item.state === 'ready' || !this.#items.has(item.id)) continue; // read already, or gone (one handed over waits as 'reading')
      const fresh = item.fresh; item.fresh = false;
      item.state = 'reading';
      this.#inflight++;
      const run = this.#run;
      this.#host.readMarks(item.el, fresh || item.caller === true, { computed: true })
        .then((state) => { if (run === this.#run) this.#landed(item, state); })
        .catch((error) => { if (run === this.#run) this.#parked([item], error); })
        .finally(() => { if (run === this.#run) this.#inflight--, this.#pump(), this.#settle(); });
    }
  }

  #landed(item, state) {
    if (!this.#items.has(item.id) || item.state !== 'reading') return;
    if (state?.status === 'caller') {
      // a pass-through component: its classes are passed in by the code that uses it; that code is read per element
      item.caller = true; item.state = 'queued';
      this.#elements([item]);
    } else if (state?.status === 'ready') {
      item.state = 'ready';
      item.checked = true; item.outsideSource = false;
      item.file = state.file; item.line = state.line; item.column = state.column; // where its JSX opens: a craft mark's place
      if (item.file && !this.#code.has(item.file) && !this.#noCode && !this.#scope) this.#readCode();
      item.marks = state.marks.filter((m) => m.ledger !== 'exception' && !siblingsClass(item, m));
      item.dims = state.dims ?? [];
    } else if (state?.status === 'unplaced') {
      item.state = 'ready'; // nothing to draw, and nothing to retry: Plumb can't place this element
      item.checked = false; item.outsideSource = state.outsideSource === true; item.file = state.file ?? null;
      item.marks = []; item.dims = [];
    } else if (state?.status === 'pending') {
      // a trace still being read by the server: asked again with the next read
      item.state = 'queued';
      clearTimeout(this.#retry);
      this.#retry = setTimeout(() => { this.#retry = 0; this.#read(); }, 250);
    } else this.#parked([item], state);
  }

  // The server is not answering yet (starting) or failed: the read waits for it to say ready, and asks again on its
  // own at most every RETRY ms. Nothing is counted meanwhile.
  #parked(items, why) {
    for (const item of items) if (item.state === 'reading') item.state = 'queued';
    this.#send('park');
    if (!this.#retry) this.#retry = setTimeout(() => { this.#retry = 0; this.#send('resume'); this.#read(); }, RETRY);
    void why;
  }

  // Everything in flight has landed: report once for the whole page (not once per wave).
  #settle() {
    if (this.#inflight || this.#codeInflight) return;
    this.#report();
  }

  // The places: one per class site, from the page's code and from the rendered elements, each with the elements that
  // render it. A place from the code and the same place rendered are one place. A mark with no place in the code (a
  // craft reading of the page, placeKey null) is not one: it stays on its element as a note.
  #places(enriched) {
    const places = new Map();
    // a mark's key is its line and column within its file: the place is the file and that key, so two files' marks
    // at the same line and column are two places, each joined to its own elements
    const add = (mark, file) => {
      const at = mark.file ?? file, id = `${at}:${mark.line}:${mark.column}`;
      let place = places.get(id);
      if (!place) places.set(id, (place = { key: mark.key, file: at, site: { file: at, line: mark.line, column: mark.column, text: mark.text }, mark, elements: [] }));
      return place;
    };
    for (const file of this.#code.values()) for (const mark of file.marks) if (placeKey(mark, file.file)) add(mark, file.file);
    for (const item of enriched) for (const mark of item.marks) if (placeKey(mark, item.file)) add(mark, item.file).elements.push(item.el);
    return places;
  }

  #report() {
    if (!this.#running) return;
    // judging the whole page never competes with the person scrolling it: while they scroll or type, it waits
    if (handsBusy()) { whenIdle(this.#reportLater); return; }
    const t0 = performance.now();
    // craft: every read element goes through the craft engine first, so the counts below and the items handed on
    // agree on what is drawn (its marks are appended to the element's own), once over the whole page
    const all = [...this.#items.values()];
    const ready = all.filter((i) => i.state === 'ready').map(({ id, el, marks, dims, file, line, column, checked }) => ({ id, el, marks, dims, file, line, column, checked }));
    const enriched = this.#enrich ? this.#enrich(ready) : ready;
    const read = ready.length;
    const checked = all.filter((i) => i.state === 'ready' && i.checked).length;
    const notChecked = read - checked;
    const outsideSource = all.filter((i) => i.state === 'ready' && i.outsideSource).length;
    // problems are places in the code, one each however many elements render it; what the craft rules measured on
    // the page are notes, per element, never problems
    const places = this.#places(enriched);
    // drift: distinct (place, cause) pairs, place = file:line:column (placeKey: the same rule the places above are
    // made by, so a problem is counted where it can be placed and never with a hole in its key) and cause = rule +
    // class text (what the fix panel groups by), over new marks that are not in-code notes, so the dock and the
    // panel's "N problems" agree (inCode, isNote and placeKey are the fix panel's own, so its line and the dock say
    // one number)
    const problems = new Set();
    let unrendered = 0, notes = 0;
    const count = (m, file) => { const at = placeKey(m, file); if (at && m.ledger === 'new' && !inCode(m) && !isNote(m, file)) problems.add(`${at}|${m.rule}|${m.text}`); };
    for (const file of this.#code.values()) for (const m of file.marks) count(m, file.file);
    for (const i of enriched) for (const m of i.marks) { if (isNote(m, i.file)) notes++; else count(m, i.file); }
    for (const place of places.values()) if (!place.elements.length) unrendered++;
    const drift = problems.size;
    const on = all.reduce((n, i) => n + i.dims.length, 0);
    // the places themselves, for whoever asks the host (the headless run, a test): one row per place
    this.#host.placesRead?.([...places.values()].map((p) => ({ key: p.key, file: p.file, line: p.mark.line, column: p.mark.column, text: p.mark.text, rule: p.mark.rule, ledger: p.mark.ledger, elements: p.elements.length })), [...problems]);
    const done = this.settled;
    const key = `${read}/${all.length}/${drift}/${on}/${notChecked}/${outsideSource}/${notes}/${places.size}/${unrendered}/${done}`;
    if (key !== this.#progress) {
      this.#progress = key;
      this.#onProgress?.({ read, total: all.length, drift, on, checked, notChecked, outsideSource, notes, places: places.size, unrendered, done });
    }
    // what to hand on: every element with something to show, in document order; then, when the panel can hold them,
    // the places no element renders, in source order
    const shown = enriched.filter((i) => i.marks.length || i.dims.length).sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    if (this.#unrendered && !this.#scope) {
      const absent = [...places.values()].filter((p) => !p.elements.length).sort((a, b) => a.file.localeCompare(b.file) || a.mark.line - b.mark.line || a.mark.column - b.mark.column);
      for (const p of absent) shown.push({ id: `place:${p.key}`, el: null, site: p.site, file: p.file, marks: [p.mark], dims: [], checked: true });
    }
    this.#onChange?.(shown);
    performance.measure('plumb:reader-report', { start: t0 });
  }
}
