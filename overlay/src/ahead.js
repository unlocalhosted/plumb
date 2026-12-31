/* ─────────────────────────────────────────────────────────
 * AHEAD · React Plumber overlay (docs/briefs/one-plumber.md)
 *
 * What Shape and Break it would find, known before they are opened, so the tabs say where to look and Start here can
 * hold the page's worst misalignment beside its worst code. Read only while the Fix tab is open and has finished: a
 * page nobody opened plumber on is never read, and never opened twice.
 *
 *  1. the page has been left alone for a moment (no key, press, wheel or scroll), nothing is in hand
 *  2. Shape reads the page, once, in one go (about 0.1 s on a page of a thousand elements)
 *  3. Break it tries the stops that only look (narrower, larger, longer words, other words) on its hidden copy of the page.
 *     Never Typing or Lists: they put things into the app, and wait until Break it is opened. Not for a page that saves
 *     something as it opens: a second copy would save it again, and nobody asked for that
 *
 * A change on the page that moves Fix's own count is read again. Leaving Fix ends it.
 * ───────────────────────────────────────────────────────── */
import { Scope } from './scope.js';
import { countOf, found } from './surface.js';
import { breakBar, countBreaks, stopCounting } from './breakit.js';

const STILL = 1200, LOOK = 300; // how long the page is left alone before it is read, and how often that is asked

/** @machine */
export const AHEAD = {
  id: 'ahead',
  owner: 'Ahead',
  field: '#phase',
  token: '#flight',
  initial: 'resting',
  cancel: ['stop'],
  states: {
    resting: { on: { wake: 'waiting' }, ignores: ['stop', 'still', 'read'] },
    waiting: { on: { still: 'reading', stop: 'resting' }, ignores: ['wake', 'read'] },
    reading: { flight: 'read', on: { read: 'resting', wake: 'waiting', stop: 'resting' }, ignores: ['still'] },
  },
  flights: { read: { ifLeft: 'drop' } },
  promises: {
    read: { settles: ['reading'], why: 'both counts end: each stop tried on the copy has its own limit, and leaving Fix ends the rest' },
  },
};

/** Whether the page changed something on a server as it opened: opened again, it would do it again. */
const savesOnOpening = () => [...(window.__plumbNet?.endpoints?.values() ?? [])].some((e) => e.mutation && e.onLoad && !e.noise);

export class Ahead {
  #phase = AHEAD.initial;
  #flight = null;
  #scope = new Scope(); // what the phase started
  #life = new Scope();
  #host; #touched = 0;
  #first = null; // { path, say, value, at }: the shape's worst miss
  /** `host.free()`: Fix is open and settled with nothing in hand; `host.told()`: something new to show. */
  constructor(host) {
    this.#host = host;
    const touch = () => { this.#touched = performance.now(); };
    for (const type of ['keydown', 'pointerdown', 'wheel', 'scroll', 'touchmove']) this.#life.listen(window, type, touch, { capture: true, passive: true });
  }
  #send(event) {
    const next = AHEAD.states[this.#phase].on[event];
    if (next) { this.#phase = next; this.#scope.end(); this.#scope = new Scope(); }
    return !!next;
  }

  /** The shape's worst miss on this page, for Start here; null while it isn't known, or there is none. */
  get first() { return this.#first?.path === location.pathname ? this.#first : null; }

  /** Fix has finished reading, or its count moved. */
  wake() {
    if (!this.#send('wake')) return;
    this.#flight = null;
    const scope = this.#scope;
    const look = () => { if (this.#host.free() && document.visibilityState === 'visible' && performance.now() - this.#touched > STILL) this.#idle(scope); else scope.timeout(look, LOOK); };
    scope.timeout(look, LOOK);
  }
  #idle(scope) {
    const go = () => { if (scope.open && this.#send('still')) this.#read(); };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1000 }); else go();
  }
  async #read() {
    const flight = (this.#flight = {}), scope = this.#scope;
    const made = await scope.wait(import('./shape/onpage.js').catch(() => null));
    if (this.#flight !== flight) return;
    // a fix may have been picked up while the reading's code was fetched: a reading never lands under a hand
    if (!this.#host.free()) { this.wake(); return; }
    if (made) this.#shape(made);
    if (!savesOnOpening()) await scope.wait(countBreaks());
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#send('read');
  }
  #shape(made) {
    let misses; try { misses = made.missesOf(window); } catch (error) { console.debug('[plumb] The page’s shape could not be read ahead; its tab reads it when you open it.', error); return; }
    const sure = misses[0]?.likely >= 0.5 ? misses[0] : null; // the one Shape opens on, when it is likelier a slip than meant: a guess stays in its own tab
    this.#first = sure ? { path: location.pathname, say: sure.brief, at: sure.at, els: sure.els ?? [] } : null;
    if (countOf('shape') === misses.length) this.#host.told(); else found('shape', misses.length);
  }
  /** Fix is left. A count Break it has taken over, by being opened, is its own to end. */
  stop() { this.#flight = null; this.#send('stop'); if (!breakBar()) stopCounting(); }
  destroy() { this.stop(); this.#life.end(); }
}
