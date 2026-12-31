/* ─────────────────────────────────────────────────────────
 * FAULTS · React Plumber overlay (docs/research/plumber-fault-ux.md; phase 1 was docs/research/plumber-intercept-server.md)
 *
 * The question it answers: what breaks on this page when a request goes wrong?
 *
 *  Alt+R, or the dock    plumber picks up to three requests worth breaking (fault-rank.js) and marks the controls that
 *                        send them 1, 2, 3. Beside the first sits one small strip: the fault to try, lit, and the
 *                        others after it. Enter or a click arms it. One bar at the top of the page says why this one,
 *                        and has the way to every request (All) and to recording. Nothing else is on screen
 *  pointed at a control  (Alt held, or a control in a menu the page has open) the strip is for that control alone. A
 *                        control that has sent nothing yet is armed for its next press
 *  armed                 the strip and the marks go; the control gets a ring and the same bar says what will happen,
 *                        for as long as it will. It stays while you walk to the control: open a menu, change a view
 *  fired                 the bar watches the page until it is quiet (no request out, none new for 1.5 s; something
 *                        left busy is given 6 s more, as `sm fault` gives it) and then says what it saw, once
 *                        (fault-oracle.js, the rules `sm fault` uses): coral for a bug you can see, butter for worth a
 *                        look, mint for handled. On coral, Copy issue puts it on the clipboard as Markdown and For
 *                        agent leaves it as a note your agent reads; on butter, Try again arms the same fault. Save
 *                        probe keeps it in .state/fault/plan.json for `sm fault run`, with the page it was on
 *  Esc                   while a fault is armed or its verdict is up, Esc is the page's first: plumber takes it only
 *                        when focus is on its own bar, or when the page did nothing with the key. Let go is on the bar
 *  record                a second job of the same bar, entered on purpose: each answer the page reads goes to the dev
 *                        server, which scrubs it; Save plan writes them as the routes `sm fault` answers from
 *
 * A fault is aimed: at one request name (`POST /graphql CreateOneTask`, never all of `/graphql`), at what one control's
 * next press sends, or both. The requests themselves are held, failed and read in overlay/early.js (`__plumbNet`).
 * Words are only on hover and focus, or while something is happening.
 * ───────────────────────────────────────────────────────── */
import { Scope } from './scope.js';
import { esc } from './choices.js';
import { post } from './api.js';
import { grouped, kindsFor, rank, said, shortName } from './fault-rank.js';
import { FAULT_LABEL, alertsNow, failedAs, failureWords, issue, judge, snapshot } from './fault-oracle.js';
import { FAULTS_WORDS, GLYPH, KINDS, code, faultBar, faultButton, faultStrip, faultWhy } from './fault-pieces.js';
import { close as closeButton, keepFocus } from './surface.js';

export { FAULTS_CSS, FAULTS_ICON, FAULTS_WORDS } from './fault-pieces.js';
// what the scrubber took out of the answers, for the line after a save: ", with 2 secret fields and 1 email taken out"
const takenOut = (r) => {
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const parts = [r?.fieldsRedacted && many(r.fieldsRedacted, 'secret field'), ...Object.entries(r?.valuesRedacted ?? {}).map(([kind, n]) => many(n, kind)), r?.queryDropped && many(r.queryDropped, 'query value')].filter(Boolean);
  return parts.length ? `, with ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]} taken out` : '';
};
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** @machine */
export const FAULTS = {
  id: 'faults',
  owner: 'Faults',
  field: '#phase',
  token: '#flight',
  initial: 'closed',
  cancel: ['close', 'clear'],
  states: {
    closed:     { on: { open: 'suggesting', armed: 'armed' }, ignores: ['close', 'clear', 'fired', 'twice', 'holding'] }, // armed: a fault kept across a reload
    suggesting: { on: { browse: 'browsing', record: 'recording', armed: 'armed', close: 'closed' }, ignores: ['clear', 'fired', 'twice', 'holding'] },
    browsing:   { on: { back: 'suggesting', record: 'recording', armed: 'armed', close: 'closed' }, ignores: ['clear', 'fired', 'twice', 'holding'] },
    recording:  { on: { back: 'suggesting', keep: 'keeping', armed: 'armed', close: 'closed' }, ignores: ['clear', 'fired', 'twice', 'holding'] },
    keeping:    { flight: 'keep', on: { kept: 'recording', close: 'closed' }, ignores: ['clear', 'fired', 'twice', 'holding', 'armed'] }, // the recorded answers are being written
    armed:      { on: { holding: 'holding', twice: 'deciding', fired: 'judging', clear: 'closed', open: 'suggesting' }, ignores: ['armed', 'close'] }, // waiting for its request: the bar says which
    holding:    { on: { twice: 'deciding', fired: 'judging', clear: 'closed' }, ignores: ['holding', 'armed', 'close'] }, // a request is held before it leaves
    deciding:   { on: { chosen: 'verdict', clear: 'closed' }, ignores: ['fired', 'twice', 'holding', 'armed', 'close'] }, // a button sent its request twice; neither has gone
    judging:    { flight: 'judge', on: { judged: 'verdict', clear: 'closed' }, ignores: ['fired', 'twice', 'holding', 'armed', 'close'] }, // the page is watched until it comes to rest
    verdict:    { on: { save: 'saving', open: 'suggesting', armed: 'armed', clear: 'closed' }, ignores: ['fired', 'twice', 'holding', 'close'] },
    saving:     { flight: 'save', on: { saved: 'verdict', clear: 'closed' }, ignores: ['fired', 'twice', 'holding', 'armed', 'close'] },
  },
  flights: {
    keep: { ifLeft: 'drop' },
    judge: { ifLeft: 'drop' },
    save: { ifLeft: 'drop' },
  },
  promises: {
    kept: { settles: ['keeping'], why: 'Save plan ends with the answers in the plan or with the reason they are not; the bar never waits for good' },
    judged: { settles: ['judging'], why: 'watching ends when the page is quiet (no request out, none new for 1.5 s) and has said it failed or tried again, 6 s after a failure nobody was told about, 6 s later when something stays busy, 15 s after the last failure or second try at the latest and 60 s in all; Judge now and Let go end it sooner' },
    saved: { settles: ['saving'], why: 'a probe or a note saved or not, the bar says so and Esc still clears it' },
  },
};

const net = () => window.__plumbNet ?? null;

// The answers early.js has queued go to the dev server, one batch after another: at once when ten wait, else two
// seconds after the first. `kept` is how many the dev server holds, once it has said; `error` is why a batch was refused
class Recorder {
  kept = null; error = null;
  #line = Promise.resolve(); #life; #changed;
  constructor(life, changed) { this.#life = life; this.#changed = changed; }
  wake = () => {
    const n = net();
    if (!n) return;
    if (n.rec.queue.length >= 10) this.flush(); else if (n.rec.queue.length === 1) this.#life.timeout(() => this.flush(), 2000);
  };
  /** A recording begun: what the dev server held from the last one is let go first. */
  fresh() { this.kept = null; this.#line = this.#line.then(() => post('fault/clear', {})).then(() => {}, () => {}); }
  /** Sends what is queued; resolves when the dev server has answered for all of it. */
  flush() {
    const n = net();
    while (n?.rec.queue.length) {
      // a batch stays under 256 KB, well inside the dev server's limit for one request
      const batch = []; let size = 0;
      while (n.rec.queue.length && (batch.length === 0 || size + n.rec.queue[0].body.length < 256 * 1024) && batch.length < 50) { const entry = n.rec.queue.shift(); size += entry.body.length; batch.push(entry); }
      this.#line = this.#line.then(() => post('fault/record', { entries: batch })).then((r) => { this.kept = r.answers; this.error = null; this.#changed(); }, (error) => { this.error = error.message; this.#changed(); });
    }
    return this.#line;
  }
}

const CONTROLS = 'button, [role="button"], input[type="submit"], [role="menuitem"]';
// the page is quiet: no request of its own out and none new for this long; and how long a page that never comes to
// rest is watched after the last failure or second try before it is judged as it stands
// The same times `sm fault` judges by (sm spec 23): quiet for 1.5 s, and something left busy has to stay busy 6 s
// more with nothing sent, so an app that tries again within about 7.5 s has handled it
// A failure nobody was told about, with nothing left busy, is watched the same 6 s after the failure before it is
// judged: an app's own second try often waits seconds (Apollo's retry on Twenty: up to 6 s), and a verdict given
// before it would say the app did not try again
const QUIET = 1500, BUSY_HOLD = 6000, RETRY_HOLD = 6000, CEILING = 15000, LONGEST = 60000;
// how often the suggestions are read again while they are up: a page still loading draws its main button late
const REREAD = 600;
const LAYER = '[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]';
// The app's own furniture, not this page's: a side bar, a top bar, a navigation. By what it is called (nav, aside,
// banner), by being outside the page's `main` when there is one, and for an app drawn with plain divs by its shape:
// a narrow column the height of the window, at one of its sides. A dialog or a menu is never furniture
const CHROME = 'nav, aside, [role="navigation"], [role="complementary"], [role="banner"], [role="search"]';
function isChrome(el) {
  if (el.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) return false;
  if (el.closest(CHROME)) return true;
  const main = document.querySelector('main, [role="main"]');
  // a header outside `main` that holds the page's heading is the page's own header
  if (main) return !main.contains(el) && !el.closest('header')?.querySelector('h1, h2, [role="heading"]');
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const b = n.getBoundingClientRect();
    if (b.height >= innerHeight * 0.7 && b.width <= Math.min(360, innerWidth * 0.3) && (b.left <= 8 || b.right >= innerWidth - 8)) return true;
  }
  return false;
}
const quoted = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const onScreen = (el) => { if (!el?.isConnected) return null; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth ? b : null; };

export class Faults {
  #phase = FAULTS.initial;
  #flight = null; // the watch or the save out: {} per run
  #scope = new Scope(); // what the phase started
  #follow = null; // inside it: the frames that keep the strip, the marks and the ring on their controls
  #life = new Scope(); // the pieces' own listeners, and the recorder's timer: as long as the overlay
  #root; #bar; #strip; #why; #pop; #ring; #pins = []; #button; #host;
  #picks = []; // up to three suggestions (fault-rank.js)
  #at = 0; // the one the strip is beside
  #hand = null; // the fault Enter arms: the lead until an arrow or a pointer moves it
  #over = null; // the fault the pointer is on, while it is on one
  #pinned = false; // the strip is for one control the person pointed at
  #moved = false; // the person chose among the suggestions: a re-read keeps the one in hand
  #filter = ''; #row = null; #more = false; // the list of every request: what is typed, the row opened, the reads shown in full
  #fault = null; // the fault armed or fired (overlay/early.js keeps it)
  #seen = null; // what was read of the page for the verdict: before the press, while held, errors, an app's own second try
  #verdict = null; // what the oracle said
  #note = null; // the bar's second line after a copy or a save: what was done, or why not
  #copy = null; // the issue's words, when the clipboard would not take them
  #saved = false; // the fault in hand is in the plan
  #tested = new Map(); // request name → how the page did, this visit
  #from = null; // where focus was before Alt+R
  #esc = null; // an Esc the page was given first: {} until it is known whether the page used it
  #rec = new Recorder(this.#life, () => this.#paint()); // recorded answers on their way to the dev server
  #recNote = null;
  #early = 0; // how many answers from before Record was on went into this recording
  #listener = (event, fault, detail) => this.#heard(event, fault, detail);

  constructor(root, { button, host = {} } = {}) {
    this.#root = root; this.#button = button; this.#host = host;
    const piece = (tag, className, attrs = {}) => { const el = Object.assign(document.createElement(tag), { className, hidden: true }); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); root.append(el); return el; };
    this.#ring = piece('div', 'fl-ring');
    this.#bar = piece('div', 'fl-bar', { role: 'region', 'aria-label': FAULTS_WORDS.button });
    this.#strip = piece('div', 'fl-strip', { role: 'toolbar', 'aria-label': 'What should go wrong' });
    this.#why = piece('div', 'fl-why');
    this.#pop = piece('section', 'fl-pop', { 'aria-label': 'Every request this page has sent' });
    for (let i = 0; i < 3; i++) this.#pins.push(Object.assign(piece('button', 'fl-pin', { type: 'button' }), { textContent: String(i + 1) }));
    this.#life.listen(button, 'click', () => this.toggle());
    for (const el of [this.#bar, this.#strip, this.#pop, ...this.#pins]) {
      this.#life.listen(el, 'click', (e) => this.#pressed(e));
      // a press on plumber's own pieces leaves the page's focus where it was (a selected row, an open menu's item);
      // only a field of ours takes it
      this.#life.listen(el, 'mousedown', (e) => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });
    }
    // another way to break the page, pointed at, says what it does in the bar's words, as it does in Break it
    let was = null;
    this.#life.listen(this.#bar, 'pointerover', (e) => { const s = e.target.closest?.('.stop'); if (!s || !this.#host.says) return; const say = this.#bar.querySelector('.say'), w = this.#host.says(s.dataset.toy); if (!was?.say.isConnected) was = { say, html: say.innerHTML }; say.innerHTML = `<b class="head">${esc(w.name)}</b><span class="sub">${esc(w.does)}</span>`; });
    this.#life.listen(this.#bar, 'pointerout', (e) => { if (!was || e.relatedTarget?.closest?.('.stop')) return; if (was.say.isConnected) was.say.innerHTML = was.html; was = null; });
    // the sentence is for the fault in hand; while the pointer is on another it is for that one, and goes back after
    this.#life.listen(this.#strip, 'pointerover', (e) => { const k = e.target.closest?.('[data-kind]')?.dataset.kind ?? null; if (k !== this.#over) { this.#over = k; this.#say(); } });
    this.#life.listen(this.#strip, 'pointerleave', () => { this.#over = null; this.#say(); });
    this.#life.listen(this.#strip, 'focusin', (e) => { const k = e.target.closest?.('[data-kind]')?.dataset.kind; if (k && k !== this.#hand) { this.#hand = k; this.#draw(); } });
    this.#life.listen(this.#pop, 'input', (e) => { this.#filter = e.target.value; this.#row = null; this.#list(); });
    this.#life.listen(this.#pop, 'keydown', (e) => this.#listKey(e));
    // an error nothing caught while a fault is armed or being judged is part of what the page did
    this.#life.listen(window, 'error', (e) => { if (this.#seen && !this.#verdict) this.#seen.errors.push(String(e.message)); });
    this.#life.listen(window, 'unhandledrejection', (e) => { if (this.#seen && !this.#verdict) this.#seen.rejections.push(String(e.reason?.message ?? e.reason)); });
    const n = net();
    if (n && !n.off) {
      n.listeners.add(this.#listener);
      this.#life.onEnd(() => { n.listeners.delete(this.#listener); if (n.rec.wake === this.#rec.wake) n.rec.wake = null; });
      n.rec.wake = this.#rec.wake;
      // a fault armed before the page loaded again (still waiting, or met while the page opened), and answers
      // recorded before the overlay did
      const armed = n.faults.find((f) => !f.spent);
      const met = n.faults.find((f) => f.spent && f.result && !f.held.length);
      if (armed) this.#heard('armed', armed);
      else if (met) { this.#heard('armed', met); this.#heard('fired', met); }
      if (n.rec.queue.length) this.#rec.flush();
    }
    this.#paint();
  }

  /** Something of the fault picker is open and wants the keys and the screen: the suggestions, the list, the recorder. */
  get open() { return this.#phase === 'suggesting' || this.#phase === 'browsing' || this.#phase === 'recording' || this.#phase === 'keeping'; }
  get phase() { return this.#phase; }
  /** The bar's element while it is up. */
  get bar() { return this.#phase === 'closed' ? null : this.#bar; }
  #saidPhase = null;
  /** Another tab is opened: what is up goes, and a fault that waits is let go. Two bars are never up. */
  leave() { if (this.open) this.toggle(false); else if (this.#phase !== 'closed') { if (this.#phase === 'armed') this.#host.announce?.('The fault is let go.'); this.#letGo(); } }
  /** The tabs drawn again (one learnt how many things it has). */
  retab() { if (!this.open || this.#bar.contains(this.#root.activeElement)) return; const ours = this.#strip.contains(this.#root.activeElement); this.#paint(); if (ours) this.#focus(); }
  /** Where its pieces are, for what must not sit on them. */
  occluders() { return [this.#bar, this.#strip, this.#pop].filter((el) => !el.hidden).map((el) => el.getBoundingClientRect()); }
  destroy() { this.#flight = null; this.#send('close'); this.#scope.end(); this.#life.end(); for (const el of [this.#bar, this.#strip, this.#why, this.#pop, this.#ring, ...this.#pins]) el.remove(); }

  #send(event) {
    const next = FAULTS.states[this.#phase]?.on?.[event];
    if (next) { this.#phase = next; this.#scope.end(); this.#scope = new Scope(); }
    return !!next;
  }

  /**
   * The dock's button, or Alt+R: the suggestions open, or close. `target` is the control the person was pointing at;
   * the strip is then for it alone. With a fault armed it is let go first.
   */
  toggle(on = !this.open, { target = null } = {}) {
    if (!on) { if (this.open) { this.#flight = null; this.#send('close'); this.#paint(); } return; }
    if (this.#phase !== 'closed' && !this.open) { net()?.clear(); this.#forget(); }
    const control = target?.closest?.(CONTROLS) ?? null;
    this.#from = document.activeElement;
    if (this.open ? false : !this.#send('open')) return;
    this.#host.opened?.();
    this.#suggest(control && !control.closest('plumb-overlay') ? control : null);
  }

  /** Esc. True when it did something. `layer`: the page has a menu or dialog of its own open, whose Esc this is. */
  escape({ layer = false, event = null } = {}) {
    if (this.#phase === 'browsing') { this.#send('back'); this.#paint(); this.#focus(); return true; }
    if (this.#phase === 'recording' && this.#picksWanted) { this.#send('back'); this.#suggest(null); return true; }
    if (this.open) { this.toggle(false); if (this.#from?.isConnected && this.#from !== document.body) this.#from.focus?.({ preventScroll: true }); else this.#button.focus({ preventScroll: true }); return true; }
    if (this.#phase === 'closed') return false;
    // A fault is armed, held or judged, and the person is using their page: Esc is the page's first (its menu, its
    // side panel, its field). It is plumber's at once only when focus is on plumber's own bar
    const ours = [this.#bar, this.#strip, this.#pop].some((el) => el.contains(this.#root.activeElement));
    if (ours || !event) { this.#letGo(); return true; }
    if (!layer) this.#pageFirst(event);
    return false;
  }
  // Let go: every held request is sent as the page sent it, nothing more is failed, and the bar goes
  #letGo() {
    this.#flight = null; this.#esc = null;
    net()?.clear();
    if (this.#send('clear')) { this.#forget(); this.#paint(); } // a fault early.js no longer has (the page's own script cleared it)
  }
  // The page gets the key. If it did nothing with it (did not stop it or prevent it, changed nothing on the page,
  // moved no focus) by a moment later, it was meant for plumber: the fault is let go
  #pageFirst(event) {
    const token = (this.#esc = {}), phase = this.#phase, focus = document.activeElement, look = this.#life.child();
    let reached = false, moved = false;
    const observer = new MutationObserver(() => { moved = true; });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    look.onEnd(() => observer.disconnect());
    look.listen(window, 'keydown', (e) => { if (e === event) reached = true; });
    look.timeout(() => {
      look.end();
      if (this.#esc !== token || this.#phase !== phase) return;
      this.#esc = null;
      if (event.defaultPrevented || !reached || moved || document.activeElement !== focus) return;
      this.#letGo();
    }, 150);
  }

  /** A key while something of the picker is up. True when it was the picker's. `typing`: the person is in a field of the page. */
  key(event, typing = false) {
    if (event.metaKey || event.ctrlKey || event.altKey) return false;
    const k = event.key, inOurs = event.composedPath().find((n) => n?.matches?.('.fl-b, .fl-pin, .row, .more'));
    if (this.#phase === 'suggesting') {
      const pick = this.#picks[this.#at];
      if (k === 'Enter') { if (inOurs) return false; if (pick) this.#arm(this.#hand); return !!pick; }
      if ((k === 'ArrowRight' || k === 'ArrowLeft') && pick) { const i = pick.kinds.indexOf(this.#hand); this.#hand = pick.kinds[(i + (k === 'ArrowRight' ? 1 : pick.kinds.length - 1)) % pick.kinds.length]; this.#over = null; this.#moved = true; this.#draw(); this.#focus(); return true; }
      if (typing) return false;
      if (k === 'ArrowDown' || k === ']' || k === 'j') return this.#step(1);
      if (k === 'ArrowUp' || k === '[' || k === 'k') return this.#step(-1);
      if (/^[1-3]$/.test(k) && this.#picks[Number(k) - 1] && !this.#pinned) return this.#step(Number(k) - 1 - this.#at);
      if (k === '/' || k === 'l') { this.#browse(); return true; }
      if (k === 'r') { this.#record(); return true; }
      return false;
    }
    if (this.#phase === 'verdict' && !typing && !inOurs) {
      if (k === 'c' && this.#verdict?.tone === 'wrong') { this.#copyIssue(); return true; }
      if (k === 's' && this.#fault?.trigger) { this.#saveProbe(); return true; }
      if (k === 'a' && this.#verdict?.tone === 'wrong') { this.#toAgent(); return true; }
      if (k === 't' && this.#verdict?.tone === 'advice') { this.#rearm(); return true; }
      if (k === 'n' || k === 'ArrowRight') { this.#next(); return true; }
    }
    return false;
  }

  // ── choosing ─────────────────────────────────────────────────────────────────────────────────────────────────

  get #picksWanted() { const n = net(); return !!n && !n.off && n.local; }
  // up to three worth trying, or the one control pointed at
  #suggest(control) {
    const n = net();
    this.#pinned = !!control; this.#at = 0; this.#over = null; this.#row = null; this.#filter = ''; this.#more = false;
    if (!this.#picksWanted) { this.#picks = []; this.#paint(); return; }
    this.#picks = this.#read(control);
    this.#hand = this.#picks[0]?.lead ?? null;
    this.#moved = false;
    this.#paint();
    this.#focus();
    if (!control) { const scope = this.#scope; scope.timeout(() => this.#reread(scope), REREAD); }
  }
  // what is worth breaking on the page as it is now (fault-rank.js)
  #read(control) {
    const n = net();
    // a control is called what it says now, not what it said when it was last pressed ("Like · 3")
    for (const e of n.endpoints.values()) if (e.control) { const el = e.control.el?.isConnected ? e.control.el : n.find(e.control.sel); if (el) { const now = n.controlOf(el); e.control.label = now.label; e.control.sel = now.sel; } e.control.shown = !!onScreen(el); }
    const unseen = control ? [] : [...document.querySelectorAll(CONTROLS)].filter((el) => !el.closest('plumb-overlay') && onScreen(el) && !el.disabled).slice(0, 40).map((el) => ({ ...n.controlOf(el), chrome: isChrome(el) }));
    return rank({ endpoints: [...n.endpoints.values()], pinned: control ? n.controlOf(control) : null, controls: unseen, tested: this.#tested });
  }
  // The suggestions were read once, when Alt+R was pressed. On a page still loading that is before its main button
  // is drawn (Twenty's "New Task" comes after its first requests), and the bar kept saying "New chat" beside a page
  // that had moved on. They are read again while they are up. Until the person has chosen one (an arrow, a number,
  // a pointer on a fault) the new first is taken; after that the one in hand is kept and the rest change around it
  #reread(scope) {
    if (!scope.open || this.#phase !== 'suggesting' || this.#pinned || !this.#picksWanted) return;
    scope.timeout(() => this.#reread(scope), REREAD);
    if (this.#over || this.#layer()) return;
    const name = (p) => `${p.key ?? ''}|${p.control?.sel ?? ''}|${p.lead}|${p.tier}`;
    const next = this.#read(null), was = this.#picks[this.#at];
    if (next.map(name).join('\n') === this.#picks.map(name).join('\n')) return;
    const kept = this.#moved && was ? next.findIndex((p) => p.key === was.key && p.control?.sel === was.control?.sel) : 0;
    if (kept < 0) return; // the one in hand is no longer suggested: it stays until the person moves on
    const ours = document.activeElement?.localName === 'plumb-overlay';
    this.#picks = next; this.#at = Math.min(kept, Math.max(0, next.length - 1));
    if (!this.#moved) this.#hand = next[0]?.lead ?? null;
    this.#paint();
    if (ours) this.#focus();
  }
  #step(by) {
    if (this.#pinned || this.#picks.length < 2) return false;
    this.#at = (this.#at + by + this.#picks.length) % this.#picks.length;
    this.#hand = this.#picks[this.#at].lead; this.#over = null; this.#moved = true;
    const el = this.#target(this.#picks[this.#at]);
    if (el && !onScreen(el)) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    delete this.#bar.dataset.dodged; // the bar makes way for the control now in hand
    this.#paint(); this.#focus();
    return true;
  }
  // focus goes to the fault in hand, so Enter is its and a screen reader says it. Not while the page has a menu or a
  // dialog open: taking focus from it would close it, and the control the person came for would be gone
  #focus() {
    if (this.#phase !== 'suggesting' && this.#phase !== 'browsing') return;
    if (this.#layer()) return;
    if (this.#phase === 'browsing') { this.#pop.querySelector('input')?.focus({ preventScroll: true }); return; }
    (this.#strip.querySelector('[data-hand]') ?? this.#bar.querySelector('button'))?.focus({ preventScroll: true });
  }
  #layer() { return [...document.querySelectorAll(LAYER)].some((e) => !e.closest('plumb-overlay') && e.getClientRects().length); }
  #target(pick) { const c = pick?.control; return c ? (c.el?.isConnected ? c.el : net()?.find(c.sel)) ?? null : null; }

  #arm(kind, { key, anyPress = false, left = 1 } = {}) {
    const n = net(), pick = this.#picks[this.#at];
    if (!n || !kind) return;
    if (anyPress) { n.arm({ kind, press: { any: true, label: null }, mutating: true }); return; }
    if (key) { n.arm({ kind, endpoint: key, left }); return; } // from the list of every request: the next one, whoever sends it
    if (!pick) return;
    const c = pick.control, el = this.#target(pick);
    // aimed at the request's name, and at the control whose press sends it when there is one; a control that has
    // sent nothing yet is armed for its next press alone
    n.arm({ kind, endpoint: pick.key, press: c ? { el, sel: c.sel, label: c.label, source: c.source } : null, left });
  }
  #browse() { if (this.#send('browse')) { this.#row = null; this.#paint(); this.#focus(); } }
  #record() { if (this.#send('record')) { this.#recNote = null; this.#paint(); this.#bar.querySelector('button')?.focus({ preventScroll: true }); } }
  #next() { if (this.#send('open')) { this.#forget(); this.#host.opened?.(); this.#suggest(null); } }
  #forget() { this.#fault = null; this.#seen = null; this.#verdict = null; this.#note = null; this.#copy = null; this.#saved = false; }
  // the same fault once more (Try again), or four failures in a row past an app's own second tries. A fault that
  // waited for "whatever the next press saves" has its request and its control by now, and is aimed at them
  #rearm(left) {
    const f = this.#fault, n = net();
    if (!f || !n) return;
    const el = f.control?.isConnected ? f.control : null;
    const press = f.press?.any ? (f.trigger ? { el, sel: f.trigger, label: f.label, source: f.source } : null) : f.press;
    n.arm({ kind: f.kind, endpoint: f.endpoint, press, left: left ?? f.times, delayMs: f.delayMs, status: f.status, transport: f.transport, format: f.format });
  }
  // What a saved probe waits for before it starts: something that was drawn on this page when the fault was armed.
  // The control itself when it is on the page from the start (not in a menu), else the page's heading, else the first
  // control on screen
  #readyOf(fault) {
    const n = net(), free = (el) => !el.closest('plumb-overlay') && !el.closest(LAYER) && onScreen(el);
    const control = fault.press?.el?.isConnected ? fault.press.el : null;
    if (control && free(control)) return n.controlOf(control).sel;
    const words = (el) => String(el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim();
    const heading = [...document.querySelectorAll('h1, h2, [role="heading"]')].find((el) => free(el) && words(el) && words(el).length <= 60);
    if (heading) return `role=heading[name=${quoted(words(heading))}]`;
    const first = [...document.querySelectorAll('nav a[href], button, [role="button"], a[href]')].find((el) => free(el) && words(el) && words(el).length <= 40);
    return first ? n.controlOf(first).sel : null;
  }
  #begin(fault) {
    this.#forget();
    this.#seen = { t0: document.readyState === 'complete' ? snapshot() : null, busyAt: null, mid: null, errors: [], rejections: [], retries: [], said: [], chose: null, last: performance.now(), since: performance.now(), retrying: false,
      url: location.origin + location.pathname + location.search, ready: document.readyState === 'complete' ? this.#readyOf(fault) : null };
  }

  // ── what early.js says ───────────────────────────────────────────────────────────────────────────────────────

  #heard(event, fault, detail) {
    if (event === 'press') { if (this.#phase === 'armed' && this.#seen) this.#seen.t0 = snapshot(); return; } // before the app's own handler has run
    if (event === 'sent') { this.#asked(detail); return; }
    if (event === 'done') { this.#answered(detail); return; }
    if (event === 'mid') { if (this.#seen) this.#seen.mid = snapshot(); return; }
    if (event === 'record') { this.#paint(); return; }
    if (event === 'armed') {
      if (fault !== this.#fault) this.#begin(fault);
      this.#fault = fault;
      this.#send('armed');
    } else if (event === 'holding') {
      this.#fault = fault;
      if (this.#seen && (!this.#seen.t0 || !fault.trigger)) this.#seen.t0 = snapshot();
      // a request held on purpose: whether the page shows it is waiting is read a moment in
      if (this.#send('holding') && fault.kind === 'slow') this.#scope.timeout(() => { if (this.#seen) this.#seen.busyAt = snapshot(); }, 400);
    } else if (event === 'fired') {
      if (!this.#seen) this.#begin(fault);
      this.#fault = fault;
      // a request the page sent by itself has no press to read the page at: it is read now, as the request is met
      if (!fault.trigger && fault.armedAt > 0 && document.readyState === 'complete' && !this.#seen.t0) this.#seen.t0 = snapshot();
      this.#seen.ready ??= document.readyState === 'complete' ? this.#readyOf(fault) : null;
      // each failure of a fault that fails more than once: the watch goes on from here
      this.#seen.since = this.#seen.last = performance.now();
      if (fault.failed > 1) this.#seen.retrying = true;
      if (fault.result.code === 'twice') { if (this.#send('twice')) this.#host.announce?.(`${said(fault.label)} sent ${fault.endpoint} twice. Neither has reached your server.`); }
      else if (this.#send('fired')) this.#watch();
    } else if (event === 'chosen') {
      if (this.#seen) this.#seen.chose = detail;
      this.#conclude(judge(fault, { ...this.#seen, end: snapshot(), settled: true }));
      this.#send('chosen');
    } else if (event === 'cleared') { this.#flight = null; this.#send('clear'); this.#forget(); }
    this.#paint();
    if (this.#phase === 'deciding') this.#bar.querySelector('button')?.focus({ preventScroll: true });
  }
  // a request of the page sent: the page is not quiet. The failed request sent again is the app trying again
  #asked(req) {
    const f = this.#fault, seen = this.#seen;
    if (!f || !seen || this.#verdict || req.endpoint.noise || req.endpoint.telemetry) return;
    seen.last = performance.now();
    if (f.kind !== 'fail-once' || req.key !== f.endpoint || !(req.at >= (f.failedAt ?? Infinity))) return;
    seen.since = seen.last;
    if (!seen.retrying) { seen.retrying = true; if (this.#phase === 'judging') this.#paint(); }
  }
  // a request of the page answered: an app that tries the failed request again, and gets through, handled it. The
  // verdict is given once, when the page is quiet, so a second try is always in it and never changes it afterwards
  #answered(req) {
    const f = this.#fault, seen = this.#seen;
    if (!f || !seen || this.#verdict || req.endpoint.noise || req.endpoint.telemetry) return;
    seen.last = performance.now();
    if (f.kind !== 'fail-once' || req.key !== f.endpoint || req.fault || !(req.at >= (f.failedAt ?? Infinity))) return;
    seen.retries.push(req.status);
  }

  // The page is watched until it is quiet: no request of its own out, none new for 1.5 s, nothing changing, and
  // nothing left busy that was free before the press. An app that waits seconds before it tries again is still
  // busy while it waits, so it is watched on: busy for 6 s more with nothing sent is stuck. A page that never comes
  // to rest is judged 15 s after the last failure or second try, as it stands. The verdict is given once
  async #watch() {
    const flight = (this.#flight = {}), f = this.#fault, seen = this.#seen, n = net(), scope = this.#scope;
    let changed = performance.now();
    // words the page adds while it is watched that say something failed: a toast that has gone again by the time
    // the page is quiet was still shown, and is quoted
    const observer = new MutationObserver((records) => {
      changed = performance.now();
      for (const r of records) for (const node of r.addedNodes) { const words = failureWords(node); if (words && seen.said.length < 5 && !seen.said.includes(words)) seen.said.push(words); }
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    scope.onEnd(() => observer.disconnect());
    const rest = (ms) => scope.wait(new Promise((done) => scope.timeout(done, ms)));
    const out = () => [...n.pending].filter((r) => r.at >= f.armedAt && !r.endpoint.noise && !r.endpoint.telemetry).length;
    const retried = () => seen.retries.some((s) => s >= 200 && s < 400);
    const started = performance.now();
    const before = seen.t0?.alerts ?? [];
    let settled = false, held = false, end = null, busySince = null;
    for (;;) {
      await rest(100);
      if (this.#flight !== flight) return;
      const now = performance.now();
      let calm = false; // quiet with nothing busy: only a second try is waited for
      for (const a of alertsNow()) if (!before.includes(a) && seen.said.length < 5 && !seen.said.includes(a)) seen.said.push(a);
      if (out() === 0 && now - seen.last >= QUIET && now - changed >= 250) {
        end = snapshot();
        const trigger = f.control?.isConnected ? f.control : null;
        const busy = f.kind === 'fail-once' && !!seen.t0 && !retried() && ([...end.busy.keys()].some((el) => !seen.t0.busy.has(el)) || (!!trigger && /(?:…|\.\.\.)$/.test(trigger.innerText.trim()) && trigger.innerText.trim() !== String(f.label ?? '').trim()));
        if (!busy) {
          // quiet, nothing busy, and nobody told: the app may still try again by itself. Watched until 6 s have
          // passed since the failure with nothing sent. A page that said it failed, threw, or got through on a
          // second try is judged now
          const told = seen.errors.length > 0 || seen.said.length > 0 || end.alerts.some((a) => !before.includes(a));
          if (f.kind !== 'fail-once' || retried() || told || now - Math.max(seen.since, seen.last) >= RETRY_HOLD) { settled = true; break; }
          calm = true;
          if (!seen.waiting) { seen.waiting = true; this.#paint(); }
        } else {
          // left busy with the page quiet: stuck once it has stayed so for 6 s with nothing sent
          busySince ??= now;
          if (now - Math.max(busySince, seen.last) >= BUSY_HOLD) { held = true; break; }
          if (!seen.busy) { seen.busy = true; this.#paint(); }
        }
      } else if (out() > 0 || now - seen.last < QUIET) busySince = null;
      if (seen.hurry || now - seen.since >= CEILING || now - started >= LONGEST) { held = out() === 0; settled = calm; break; }
    }
    if (this.#flight !== flight) return;
    this.#flight = null;
    // a fault that fails more than once and was not used up (the app stopped trying): what is left is let go
    n.spend(f);
    end = snapshot();
    this.#conclude(judge(f, { ...seen, end, settled, held, heldMs: performance.now() - (f.failedAt ?? started) }));
    this.#send('judged');
    this.#paint();
  }
  #conclude(verdict) {
    this.#verdict = verdict;
    if (verdict.endpoint) this.#tested.set(verdict.endpoint, verdict.tone);
    this.#host.announce?.(`${verdict.tone === 'wrong' ? 'A bug, seen once: ' : ''}${verdict.title}. ${verdict.detail}${verdict.tone === 'wrong' ? ' Press C to copy it as an issue.' : verdict.tone === 'advice' ? ' Press T to try it again.' : ''}`);
  }

  // ── presses ──────────────────────────────────────────────────────────────────────────────────────────────────

  #pressed(e) {
    const b = e.target.closest?.('button');
    if (!b || b.disabled) return;
    if (this.#host.press?.(e)) return; // a tab, or another way to break the page
    if (b.classList.contains('pclose')) { if (this.open) this.escape(); else this.#letGo(); return; }
    const n = net(), d = b.dataset;
    if (b.classList.contains('fl-pin')) { this.#step(this.#pins.indexOf(b) - this.#at); return; }
    if (d.kind) { this.#arm(d.kind, { key: d.key || undefined, anyPress: d.any === '1' }); return; }
    if (d.row !== undefined) { this.#row = this.#row === d.row ? null : d.row; this.#list(); if (!this.#layer()) this.#pop.querySelector('.open .fl-chip')?.focus({ preventScroll: true }); return; }
    switch (d.do) {
      case 'prev': this.#step(-1); break;
      case 'next-pick': this.#step(1); break;
      case 'all': if (this.#phase === 'browsing') { this.#send('back'); this.#paint(); this.#focus(); } else this.#browse(); break;
      case 'page': this.#suggest(null); break;
      case 'more': this.#more = true; this.#list(); break;
      case 'record': this.#record(); break;
      case 'back': if (this.#send('back')) this.#suggest(null); break;
      // what the page asked for before Record was on (its setup, asked for once as it opened) goes with the recording
      // from the start: an app that keeps its setup for itself does not ask again when the page is loaded again
      case 'rec-on': this.#rec.fresh(); n?.record(true); this.#early = n?.addEarly() ?? 0; this.#rec.flush(); this.#recNote = null; this.#paint(); break;
      case 'rec-off': n?.record(false); this.#paint(); break;
      case 'keep': this.#keep(); break;
      case 'reload': location.reload(); break;
      case 'send-now': n?.clear(); break;
      case 'choose': n?.choose(this.#fault.id, d.what); break;
      case 'copy': this.#copyIssue(); break;
      case 'probe': this.#saveProbe(); break;
      case 'agent': this.#toAgent(); break;
      case 'next': this.#next(); break;
      case 'again': this.#rearm(4); break;
      case 'retry': this.#rearm(); break;
      case 'judge': if (this.#seen) this.#seen.hurry = true; break;
      case 'let-go': if (this.open) this.escape(); else this.#letGo(); break;
      default:
    }
  }
  #listKey(e) {
    if (this.#phase !== 'browsing' || e.isComposing || e.keyCode === 229) return; // Return and the arrows pick a word still being typed
    const rows = [...this.#pop.querySelectorAll('.row, .open .fl-chip')], i = rows.indexOf(this.#root.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (this.#row !== null) { this.#row = null; this.#list(); this.#focus(); } else this.escape(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); rows[Math.min(rows.length - 1, i + 1)]?.focus({ preventScroll: false }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) this.#focus(); else rows[i - 1].focus(); }
    else if (e.key === 'Enter' && e.target.localName === 'input') { e.preventDefault(); rows[0]?.click(); }
  }

  // ── recording ────────────────────────────────────────────────────────────────────────────────────────────────

  // Save plan: what is still queued is sent, then the dev server writes the plan
  async #keep() {
    if (!this.#send('keep')) return;
    const flight = (this.#flight = {});
    this.#paint();
    // what the page asked for before Record was on (its setup, asked for once as it opened) is saved with the rest
    const early = this.#early + (net()?.addEarly() ?? 0);
    const result = await this.#scope.wait(this.#rec.flush().then(() => post('fault/save', { url: location.origin + location.pathname })).then((r) => ({ r }), (error) => ({ error })));
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#recNote = result.error ? result.error.message : `Saved ${many(result.r.answers, 'answer')} to ${result.r.file}${early ? `, including ${early} the page asked for before recording began` : ''}${takenOut(result.r.receipt)}.`;
    this.#send('kept');
    this.#host.announce?.(this.#recNote);
    this.#paint();
  }

  // ── a verdict kept: as an issue, as a probe, as a note ───────────────────────────────────────────────────────

  // where the pressed control is in the code (its own stamp: file:line:column), and the component it is in
  #place() {
    const at = /^(.*?):(\d+)(?::\d+)?(?:#.*)?$/.exec(this.#fault?.source ?? '');
    // the component that wrote that line, by its own name when React said which; else by its file's
    return at ? { file: at[1], line: Number(at[2]), component: this.#fault.component ?? at[1].split('/').at(-1).replace(/\.\w+$/, '') } : null;
  }
  #issue() { const p = this.#place(); return issue(this.#verdict, { fault: this.#fault, page: location.pathname, component: p?.component, source: p ? `${p.file}:${p.line}` : null, saved: this.#saved }); }
  async #copyIssue() {
    if (this.#phase !== 'verdict' || !this.#verdict) return;
    const text = this.#issue(), scope = this.#scope, flight = (this.#flight = {});
    const ok = await scope.wait(Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => true, () => false));
    if (this.#flight !== flight) return;
    this.#flight = null;
    // the clipboard would not take it (the page is not in front, or not a secure address): the words, selected, to copy by hand
    this.#copy = ok ? null : text;
    this.#note = ok ? 'copied' : null;
    this.#host.announce?.(ok ? 'Issue copied to the clipboard.' : 'Select the issue and copy it.');
    this.#paint();
    if (ok) scope.timeout(() => { this.#note = null; this.#paint(); }, 2000); else this.#bar.querySelector('textarea')?.select();
  }
  async #saveProbe() {
    const f = this.#fault;
    if (!f?.trigger || !this.#send('save')) return;
    const flight = (this.#flight = {});
    this.#paint();
    const p = this.#place();
    // the probe carries its own page, something to wait for on it, the control's name and its place in the code: a
    // plan holds probes from many pages, and each opens the one it was saved on
    const seen = this.#seen;
    const probe = { kind: f.kind, name: `${f.times > 1 ? `fail ${f.times} in a row` : FAULT_LABEL[f.kind].toLowerCase()}: ${f.endpoint}`, endpoint: f.endpoint, ...(seen?.url ? { url: seen.url } : {}), ...(seen?.ready ? { ready: seen.ready } : {}),
      ...(f.label ? { label: String(f.label).replace(/\s+/g, ' ').trim().slice(0, 80) } : {}), prep: [], trigger: [{ click: f.trigger }], ...(f.times > 1 ? { times: f.times } : {}),
      ...(f.kind === 'slow' ? { delayMs: f.delayMs } : {}), ...(f.transport === 'abort' ? { transport: 'abort' } : {}), ...(p ? { file: p.file, line: p.line } : {}) };
    const result = await this.#scope.wait(this.#rec.flush().then(() => post('fault/save', { url: location.origin + location.pathname, probes: [probe] })).then((r) => ({ r }), (error) => ({ error })));
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#saved = !result.error;
    this.#note = result.error ? result.error.message : `Saved to ${result.r.file}. ${result.r.answers ? 'Run npx sm fault run to try it again with no backend.' : 'Turn on Record and load the page again, so sm fault can replay it with no backend.'}`;
    this.#send('saved');
    this.#host.announce?.(this.#note);
    this.#paint();
  }
  async #toAgent() {
    const f = this.#fault;
    if (!this.#verdict || !this.#send('save')) return;
    const flight = (this.#flight = {});
    this.#paint();
    const p = this.#place();
    const result = await this.#scope.wait(post('note', { text: this.#issue().slice(0, 3900), element: `${p?.component ? `${p.component} · ` : ''}${f.label ? said(f.label) : f.endpoint}`, source: p ? `${p.file}:${p.line}` : null, page: location.pathname }).then((r) => ({ r }), (error) => ({ error })));
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#note = result.error ? result.error.message : `Saved as a note${result.r?.id ? ` (${result.r.id})` : ''}. Your agent reads it with plumber fix --notes.`;
    this.#send('saved');
    this.#host.announce?.(this.#note);
    this.#paint();
  }

  // ── what is drawn ────────────────────────────────────────────────────────────────────────────────────────────

  #paint() {
    const n = net(), W = FAULTS_WORDS, phase = this.#phase;
    this.#button.setAttribute('aria-pressed', String(this.open));
    this.#button.toggleAttribute('data-on', !!n?.rec.on);
    const up = phase !== 'closed';
    this.#host.shown?.(up); // the dock steps aside, as for every tab
    this.#bar.hidden = !up; this.#pop.hidden = phase !== 'browsing';
    this.#follow?.end(); this.#follow = null;
    if (!up) { this.#saidPhase = null; delete this.#bar.dataset.at; delete this.#bar.dataset.dodged; this.#strip.hidden = this.#why.hidden = this.#ring.hidden = true; for (const p of this.#pins) p.hidden = true; return; }
    const btn = faultButton;
    let tone = 'paper', hue = 'butter', head = '', sub = '', acts = '';
    const f = this.#fault, who = f?.label ? said(f.label) : null;
    if (phase === 'suggesting' || phase === 'browsing') {
      const pick = this.#picks[this.#at], count = n ? [...n.endpoints.values()].filter((e) => !e.noise).length : 0;
      if (!this.#picksWanted) head = !n || n.off ? W.off : W.away;
      else if (!pick) head = W.none;
      else { head = esc(pick.why); if (pick.key) sub = code(pick.key); }
      if (this.#picksWanted) {
        acts = (this.#pinned ? btn('page', 'This page') : this.#picks.length > 1 ? `${btn('prev', '‹', { cls: 'step', title: 'The one before' })}<span class="count">${this.#at + 1}/${this.#picks.length}</span>${btn('next-pick', '›', { cls: 'step', title: 'The next one' })}` : '')
          + (count ? btn('all', `${W.all} (${count})`, { title: 'Every request this page has sent', data: `aria-pressed="${phase === 'browsing'}"` }) : '') + btn('record', W.record, { title: W.recSays });
      }
    } else if (phase === 'recording' || phase === 'keeping') {
      const kept = this.#rec.kept ?? 0, waiting = n?.rec.queue.length ?? 0;
      if (n?.rec.on) { head = `<i class="dot" data-on></i>${W.recording} · ${many(kept, 'answer')}`; sub = esc(this.#recNote ?? this.#rec.error ?? (n.rec.full ? 'Full: nothing more is kept. Save the plan.' : 'Use the page. Up to five answers are kept for each request.')); }
      else { head = kept ? `${many(kept, 'answer')} kept` : W.startRec; sub = esc(this.#recNote ?? this.#rec.error ?? W.recSays); }
      acts = (n?.rec.on ? '' : btn('rec-on', W.startRec, { main: !kept })) + (kept || waiting ? btn('keep', W.savePlan, { main: true, off: phase === 'keeping', title: 'Write the recorded answers into .state/fault/plan.json' }) : '')
        + (n?.rec.on ? btn('rec-off', W.stop) : '') + btn('back', W.back);
    } else if (phase === 'armed') {
      tone = 'armed';
      const any = f.press?.any;
      head = any ? `Your next press that changes data will ${f.kind === 'fail-once' ? 'fail (500)' : f.kind === 'slow' ? 'answer 3 s late' : 'be pressed twice'}.` : esc(KINDS[f.kind].armed(who ?? (f.press?.label ? said(f.press.label) : null), f));
      const key = f.endpoint && (who || f.press) ? code(f.endpoint) : '';
      sub = [key, f.kind === 'fail-once' ? 'Not sent to your server' : f.kind === 'double-trigger' ? 'A second copy is never sent' : ''].filter(Boolean).join(' · ');
      // a request the page sends as it opens: loading the page again is the press
      const e = f.endpoint ? n?.endpoints.get(f.endpoint) : null;
      acts = (e?.onLoad && !f.press ? btn('reload', W.reload, { main: true }) : '') + btn('let-go', W.letGo, { title: W.letGoSays });
    } else if (phase === 'holding') {
      tone = 'armed'; head = esc(KINDS[f.kind].holding(f));
      acts = f.kind === 'reverse-order' ? btn('send-now', W.sendNow, { title: 'Send the held request as the page sent it, and let the fault go' }) : btn('let-go', W.letGo, { title: W.letGoSays });
    } else if (phase === 'deciding') {
      tone = 'wrong'; hue = 'coral';
      head = `${esc(who ?? 'A second press')} sent ${code(f.endpoint)} twice. Neither has reached your server.`;
      acts = btn('choose', W.sendFirst, { main: true, data: 'data-what="first"' }) + btn('choose', W.sendNeither, { data: 'data-what="drop"' });
    } else if (phase === 'judging') {
      const what = f.kind === 'fail-once' ? `${code(f.endpoint)} failed with ${failedAs(f)}${f.times > 1 ? `, ${f.failed} of ${f.times}` : ''}` : f.kind === 'slow' ? `${code(f.endpoint)} was sent ${f.delayMs / 1000} s late` : f.kind === 'reverse-order' ? `The second ${code(f.endpoint)} answered before the first` : `${code(f.endpoint)} was sent once`;
      head = `<i class="dot live"></i>${what}.`;
      const seen = this.#seen;
      sub = seen?.retrying ? W.retrying : seen?.busy ? W.stillBusy : seen?.waiting ? W.quietWait : W.watching;
      if (seen?.busy || seen?.retrying || seen?.waiting) acts = btn('judge', W.judgeNow, { title: 'Say what the page looks like now, without waiting for it to come to rest' });
    } else if (this.#verdict) {
      const v = this.#verdict;
      tone = v.tone; hue = v.tone === 'wrong' ? 'coral' : v.tone === 'ok' ? 'mint' : 'butter';
      head = esc(v.title);
      sub = this.#copy ? `<textarea readonly aria-label="The issue, to copy">${esc(this.#copy)}</textarea>` : this.#note && this.#note !== 'copied' ? esc(this.#note) : `${esc(v.detail)} <span class="live">${v.live}</span>`;
      const busy = phase === 'saving', more = this.#picks.length > 1 || this.#tested.size > 0;
      const save = f.trigger && !this.#saved ? btn('probe', W.saveProbe, { off: busy, title: 'Keep it in .state/fault/plan.json, for sm fault run to try again (S)' }) : '';
      if (v.tone === 'ok') acts = (more ? btn('next', `${W.next} →`, { main: true, title: 'The next request worth trying (N)' }) : '') + (v.retried && f.times === 1 ? btn('again', W.again, { title: 'Fail it four times in a row, past the app’s own second tries' }) : '') + save;
      // worth a look, or not possible to tell: nothing to file yet. The same fault once more, or kept for sm fault
      else if (v.tone === 'advice') acts = btn('retry', W.tryAgain, { main: true, off: busy, title: 'Arm the same fault once more (T)' }) + save;
      else acts = btn('copy', this.#note === 'copied' ? `${W.copied} ✓` : W.copy, { main: true, cls: this.#note === 'copied' ? 'done' : '', title: 'The verdict as Markdown, on your clipboard (C)' }) + save + btn('agent', W.agent, { off: busy, title: 'Leave it as a note your agent reads with plumber fix --notes (A)' });
    }
    this.#bar.dataset.tone = tone; this.#bar.dataset.phase = phase;
    // being chosen, it is a stop of Break it's bar; armed and after, the one thing in hand, with one way out
    const choosing = this.open;
    this.#bar.toggleAttribute('data-hand', !choosing);
    keepFocus(this.#bar, () => { this.#bar.innerHTML = faultBar({ hue, head, sub, acts, line: choosing ? this.#host.line?.() ?? closeButton() : '', end: choosing || acts.includes('data-do="let-go"') ? '' : closeButton() }); });
    // each new state is said once, by the overlay's own live line; the whole bar was read again at every redraw
    if (phase !== this.#saidPhase) { this.#saidPhase = phase; if (phase !== 'verdict' && phase !== 'saving' && phase !== 'browsing') this.#host.announce?.(this.#bar.querySelector('.head').textContent); }
    if (phase === 'browsing') this.#list(true);
    this.#draw();
    this.#dodge();
    // the strip, the marks and the ring stay on their controls while the page scrolls and moves
    if (phase === 'suggesting' || phase === 'armed' || phase === 'verdict' || phase === 'saving' || phase === 'holding' || phase === 'judging') { this.#follow = this.#scope.child(); this.#follow.frames(() => this.#place_()); }
  }
  // the strip beside the control in hand, the marks on the others
  #draw() {
    const suggesting = this.#phase === 'suggesting', pick = suggesting ? this.#picks[this.#at] : null;
    this.#strip.hidden = !pick;
    if (pick) {
      this.#strip.innerHTML = faultStrip(pick.kinds, this.#hand);
    }
    this.#pins.forEach((p, i) => { p.hidden = !suggesting || this.#pinned || this.#picks.length < 2 || !this.#target(this.#picks[i]); p.toggleAttribute('data-on', i === this.#at); if (this.#picks[i]) p.setAttribute('aria-label', `${i + 1}: ${this.#picks[i].why}`); });
    this.#say();
    this.#place_();
  }
  // the one sentence under the strip: the fault the pointer is on, else the one Enter arms
  #say() {
    const pick = this.#phase === 'suggesting' ? this.#picks[this.#at] : null, k = this.#over ?? this.#hand;
    this.#why.hidden = !pick || !k;
    if (pick && k) this.#why.innerHTML = faultWhy(k, pick.key, pick.control ? said(pick.control.label) : null);
    this.#place_();
  }
  #placed = '';
  #place_() {
    const phase = this.#phase, bar = this.#bar.getBoundingClientRect(), low = this.#bar.dataset.at !== 'top';
    const put = (el, x, y) => { const v = `${Math.round(x)}px ${Math.round(y)}px`; if (el.dataset.at !== v) { el.dataset.at = v; el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`; } };
    if (phase === 'suggesting') {
      const pick = this.#picks[this.#at], box = onScreen(this.#target(pick));
      if (pick) {
        const w = this.#strip.offsetWidth, h = this.#strip.offsetHeight;
        // beside the control, 8px under it (over it when there is no room), never on it; with no control on screen, beside the bar
        let x = box ? box.left : bar.left + bar.width / 2 - w / 2, y = box ? box.bottom + 8 : low ? bar.top - h - 8 : bar.bottom + 8, flipped = !box && low;
        if (box && y + h + 30 > (low ? bar.top : innerHeight)) { y = box.top - h - 8; flipped = true; }
        x = Math.max(12, Math.min(x, innerWidth - w - 12));
        // never on the bar when it is at the top: the strip of a control up there is under the bar
        if (!low && x < bar.right + 8 && x + w > bar.left - 8 && y < bar.bottom + 8 && y + h > bar.top - 8) { y = bar.bottom + 8; flipped = false; }
        put(this.#strip, x, y);
        if (!this.#why.hidden) put(this.#why, x, flipped ? y - this.#why.offsetHeight - 6 : y + h + 6);
      }
      this.#picks.forEach((p, i) => { const b = onScreen(this.#target(p)), pin = this.#pins[i]; if (!pin || pin.hidden) return; if (!b) { pin.style.visibility = 'hidden'; return; } pin.style.visibility = ''; const s = i === this.#at ? 24 : 22; put(pin, b.right - s / 2 + 2, b.top - s / 2 - 2); });
    }
    // the ring: on the control a fault waits for, and on what was left stuck
    const el = phase === 'armed' || phase === 'holding' || phase === 'judging' ? (this.#fault?.control?.isConnected ? this.#fault.control : this.#fault?.press?.sel ? net()?.find(this.#fault.press.sel) : null)
      : (phase === 'verdict' || phase === 'saving') && this.#verdict?.stuck?.isConnected ? this.#verdict.stuck : null;
    const box = onScreen(el);
    this.#ring.hidden = !box;
    if (box) {
      const key = `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)},${Math.round(box.height)},${phase}`;
      if (key !== this.#placed) {
        this.#placed = key;
        const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        Object.assign(this.#ring.style, { left: `${box.left - 4}px`, top: `${box.top - 4}px`, width: `${box.width + 8}px`, height: `${box.height + 8}px`, borderRadius: `${Math.min(r + 4, 20)}px` });
        this.#ring.dataset.tone = phase === 'verdict' || phase === 'saving' ? 'stuck' : 'armed';
      }
    }
    if (phase === 'browsing') put(this.#pop, innerWidth / 2, low ? Math.max(12, bar.top - 8 - this.#pop.offsetHeight) : bar.bottom + 8);
  }
  // the bar is at the foot of the window, where every tab is. It goes to the top for one reason: what it is about (the
  // control suggested, armed or left stuck) is under it, or, once a fault waits for the page to be used, something else
  // to press is. There it stays until it closes: a bar that comes and goes is two bars
  #dodge() {
    const phase = this.#phase;
    if (this.#bar.dataset.dodged === phase || this.#bar.dataset.at === 'top' && phase !== 'suggesting') return;
    if (phase !== 'suggesting' && phase !== 'armed' && phase !== 'judging' && phase !== 'verdict') return;
    this.#bar.dataset.dodged = phase; delete this.#bar.dataset.at;
    const b = this.#bar.getBoundingClientRect();
    const under = phase !== 'suggesting' && [0.04, 0.2, 0.5, 0.8, 0.96].flatMap((t) => document.elementsFromPoint(b.left + b.width * t, b.top + b.height / 2)).some((el) => !el.closest('plumb-overlay') && el.matches('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="menuitem"]'));
    const about = phase === 'suggesting' ? [this.#target(this.#picks[this.#at])] : [this.#verdict?.stuck, this.#fault?.control];
    const on = about.some((el) => { const c = onScreen(el); return !!c && c.left < b.right && c.right > b.left && c.top < b.bottom && c.bottom > b.top; });
    if (under || on) this.#bar.dataset.at = 'top';
  }
  // every request, in three groups; a row opens in place to its faults
  #list(fresh = false) {
    const n = net(), W = FAULTS_WORDS;
    const all = n ? [...n.endpoints.values()] : [], g = grouped(all, this.#filter), total = all.filter((e) => !e.noise).length;
    const row = (e) => {
      const from = [e.control ? `from ${said(e.control.label)}` : '', e.count > 1 ? `×${e.count}` : '', e.lastMs !== null ? `${e.lastMs} ms` : ''].filter(Boolean).join(' · ');
      const line = `<button class="row" type="button" data-row="${esc(e.key)}" aria-expanded="${this.#row === e.key}">${e.graphql ? '<span class="gql">GQL</span>' : ''}<code title="${esc(e.key)}">${esc(e.op ?? e.key)}</code><span class="from">${esc(from)}</span></button>`;
      if (this.#row !== e.key) return line;
      return `<div class="open">${line}<div class="kinds">${kindsFor(e).map((k) => `<button class="fl-chip" type="button" data-kind="${k}" data-key="${esc(e.key)}" title="${esc(KINDS[k].why(e.key, null))}">${GLYPH[k]}${KINDS[k].label}</button>`).join('')}</div></div>`;
    };
    const group = (title, list, cap = Infinity) => (list.length ? `<h3>${title} (${list.length})</h3>${list.slice(0, cap).map(row).join('')}${list.length > cap ? `<button class="more" type="button" data-do="more">Show ${list.length - cap} more</button>` : ''}` : '');
    const anyRow = this.#filter ? '' : (this.#row === '*'
      ? `<div class="open"><button class="row" type="button" data-row="*" aria-expanded="true"><span>${W.anyPress}</span></button><div class="kinds">${['fail-once', 'slow', 'double-trigger'].map((k) => `<button class="fl-chip" type="button" data-kind="${k}" data-any="1">${GLYPH[k]}${KINDS[k].label}</button>`).join('')}</div></div>`
      : `<button class="row" type="button" data-row="*" aria-expanded="false" title="For a control you have not pressed yet, or one inside a menu: arm it, then walk to it"><span>${W.anyPress}</span><span class="from">arm, then walk to it</span></button>`);
    const rows = `${anyRow}${group('Changes data', g.changes)}${group('Asked for more than once', g.twice)}${group('Other reads', g.reads, this.#more || this.#filter ? Infinity : 6)}`
      + (!g.changes.length && !g.twice.length && !g.reads.length ? `<p class="none">${this.#filter ? 'No request has that in its name.' : W.none}</p>` : '') + (g.skipped && !this.#filter ? `<p class="none">${many(g.skipped, 'file')} and tracker${g.skipped === 1 ? '' : 's'} left out.</p>` : '');
    if (fresh || !this.#pop.querySelector('input')) { this.#pop.innerHTML = `<input type="text" spellcheck="false" autocomplete="off" aria-label="Filter the requests" placeholder="Filter ${many(total, 'request')} by name, path or button…"><div class="rows"></div>`; this.#pop.querySelector('input').value = this.#filter; }
    this.#pop.querySelector('.rows').innerHTML = rows;
    this.#place_();
  }
}
