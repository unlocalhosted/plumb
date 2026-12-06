/* ─────────────────────────────────────────────────────────
 * FAULTS · React Plumber overlay (docs/research/plumber-intercept-server.md, phase 1)
 *
 * The question it answers: what does this page do when a request goes wrong? One request, one fault, on your own
 * page, with your own data.
 *
 *  the dock's button   opens a small card: the requests this page has sent. Nothing else is on it
 *  pick one            the card becomes that request and the four things that can go wrong with it: the next one
 *                      fails, answers late, answers after the one that follows it, or is sent by a button pressed
 *                      twice (the first is held before it leaves, the button pressed again, a second copy never sent)
 *  armed               the card goes; a mark at the top of the page says what will happen, for as long as it will.
 *                      When it has happened the mark says what the page was given. Esc lets go of everything held
 *                      and takes the mark away
 *  save this fault     a fault that a press set off can be kept as a probe of an `sm fault` plan
 *                      (.state/fault/plan.json): `sm fault run` tries it again, with no backend
 *  record answers      the quiet end of the card. While it is on, each answer the page reads is sent to the dev
 *                      server, which scrubs it (sm's scrubber) and keeps it out of git; Save writes them into the same
 *                      plan as the routes sm fault answers from
 *
 * The requests themselves are held, failed and read in one place, overlay/early.js (`window.__plumbNet`); this file is
 * what the person sees and presses. Words are only on hover and focus, or while something is happening.
 * ───────────────────────────────────────────────────────── */
import { Scope } from './scope.js';
import { esc } from './choices.js';
import { post } from './api.js';

// The dock's glyph, and the toy on the card and the mark: a pipe with a piece out of it, and what comes out
export const FAULTS_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4.2h3.4v3.6H1zM7.6 4.2H11v3.6H7.6z" fill="currentColor"/><path d="M6 3v1.4M6 7.6V9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
const TOY = '<svg class="fl-toy" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="8" width="7.5" height="8" rx="2" fill="var(--pl-butter)"/><rect x="14.5" y="8" width="7.5" height="8" rx="2" fill="var(--pl-butter)"/><path d="M12 5.5v3M12 15.5v3" stroke="var(--pl-butter-line)" stroke-width="2.2" stroke-linecap="round"/></svg>';

export const FAULTS_CSS = `
  .fl { position: fixed; inset-inline-end: var(--pl-space-6); inset-block-end: max(calc(var(--pl-space-6) + var(--pl-tag-h) + var(--pl-space-4)), var(--pl-floor, 0px)); width: 320px;
    max-width: calc(100vw - 2 * var(--pl-space-6)); box-sizing: border-box; padding: var(--pl-space-5) var(--pl-space-5) var(--pl-space-4); pointer-events: auto;
    animation: fl-pop 220ms var(--pl-spring-pop); }
  .fl[hidden], .fl-mark[hidden] { display: none; }
  .fl .title { display: flex; align-items: center; gap: var(--pl-space-3); margin: 0 0 var(--pl-space-3); font: var(--pl-card-title); color: var(--pl-text-primary); }
  .fl .title code { font: var(--pl-card-code); }
  .fl .fl-toy { width: 20px; height: 20px; flex: none; }
  .fl .none { margin: 0; font: var(--pl-card-meta); color: var(--pl-text-secondary); text-wrap: pretty; }
  .fl ul { list-style: none; margin: 0 calc(-1 * var(--pl-space-3)); padding: 0; max-height: 216px; overflow-y: auto; overscroll-behavior: contain; }
  .fl li button { all: unset; display: block; box-sizing: border-box; width: 100%; padding: 5px var(--pl-space-3); border-radius: var(--pl-radius-tag); font: var(--pl-card-code); color: var(--pl-text-primary);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
  .fl li button:hover { background: var(--pl-bg-surface-hover); }
  .fl button:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 1px; }
  .fl li button:focus-visible { outline-offset: -2px; }
  .fl .back { all: unset; display: grid; place-items: center; width: 20px; height: 20px; margin-inline-start: -4px; border-radius: var(--pl-radius-tag); color: var(--pl-icon-secondary); cursor: pointer; }
  .fl .back:hover { color: var(--pl-icon-hover); background: var(--pl-bg-surface-hover); }
  .fl .kinds { display: flex; flex-wrap: wrap; gap: var(--pl-space-2); }
  .fl .kinds button { all: unset; display: inline-flex; align-items: center; height: 26px; padding: 0 11px; border-radius: 13px; background: var(--pl-bg-inset); color: var(--pl-text-primary);
    font: var(--pl-round-w, 600) 13px/1 var(--pl-round); white-space: nowrap; cursor: pointer; transition: background 160ms, color 160ms; }
  .fl .kinds button:hover, .fl .kinds button:focus-visible { background: var(--pl-pink-block); color: var(--pl-pink-block-on); }
  .fl .why { min-height: 32px; margin: var(--pl-space-3) 0 0; font: var(--pl-card-meta); color: var(--pl-text-secondary); text-wrap: pretty; }
  .fl .rec { display: flex; align-items: center; gap: var(--pl-space-3); margin-top: var(--pl-space-4); padding-top: var(--pl-space-3); border-top: 1px solid var(--pl-border-default);
    font: var(--pl-card-meta); color: var(--pl-text-secondary); }
  .fl .rec button { all: unset; display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 8px; border-radius: var(--pl-radius-tag); font: var(--pl-card-label); letter-spacing: var(--pl-tracking-label);
    color: var(--pl-text-secondary); cursor: pointer; }
  .fl .rec button:hover { color: var(--pl-text-primary); background: var(--pl-bg-surface-hover); }
  .fl .rec button:disabled { color: var(--pl-icon-disabled); cursor: default; background: none; }
  .fl .rec .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--pl-icon-tick); }
  .fl .rec [aria-pressed="true"] .dot { background: var(--pl-coral); }
  .fl .rec .said { flex: 1; min-width: 0; text-wrap: pretty; }
  .fl .rec .save { margin-inline-start: auto; color: var(--pl-text-primary); box-shadow: inset 0 0 0 1px var(--pl-border-default); }
  .fl-mark { position: fixed; z-index: 4; inset-block-start: var(--pl-space-5); inset-inline-start: 50%; translate: -50% 0; display: flex; align-items: center; gap: var(--pl-space-3);
    max-width: min(640px, calc(100vw - 2 * var(--pl-space-6))); box-sizing: border-box; min-height: 34px; padding: 5px 8px 5px 12px; border-radius: 17px; pointer-events: auto;
    background: var(--pl-butter); color: var(--pl-butter-on); font: 700 14px/18px var(--pl-sans); text-wrap: pretty; box-shadow: 0 2px 8px -2px rgb(28 27 25 / 0.28);
    animation: fl-pop 220ms var(--pl-spring-pop); }
  .fl-mark code { font: 700 13px/18px var(--pl-mono); }
  .fl-mark[data-tone="wrong"] { background: var(--pl-coral-block); color: var(--pl-coral-block-on); }
  .fl-mark[data-tone="said"] { background: var(--pl-bg-surface); color: var(--pl-text-primary); box-shadow: var(--pl-shadow-tag); }
  .fl-mark button { all: unset; display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 12px; background: var(--pl-bg-surface); color: var(--pl-text-primary);
    font: var(--pl-round-w, 600) 12.5px/1 var(--pl-round); white-space: nowrap; cursor: pointer; }
  .fl-mark[data-tone="said"] button { background: var(--pl-bg-inset); }
  .fl-mark button:focus-visible { outline: 2px solid var(--pl-instrument); outline-offset: 1px; }
  .fl-mark kbd { display: inline-grid; place-items: center; height: 20px; padding: 0 6px; border-radius: 6px; box-shadow: inset 0 0 0 1.5px currentColor; font: 600 11px/1 var(--pl-sans); opacity: .8; }
  .dock .faults[data-on] { color: var(--pl-coral); }
  @keyframes fl-pop { from { scale: .96; opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .fl, .fl-mark { animation: none; } .fl .kinds button { transition: none; } }
`;

export const FAULTS_WORDS = {
  button: 'Break a request',
  buttonTitle: 'Break a request: see what this page does when one fails, is slow, or is sent twice',
  title: 'Which request should go wrong?',
  none: 'This page hasn’t sent a request yet. Use the page, then open this again.',
  away: 'Requests can be broken on this machine’s own address only (localhost).',
  off: 'Something else is answering this page’s requests, so they are left alone.',
  record: 'Record answers', recordTitle: 'Keep each answer this page reads, with secrets taken out, to replay it later with no backend',
  recording: 'Recording', save: 'Save', saveTitle: 'Write the recorded answers into .state/fault/plan.json',
  back: 'Back to the requests', saveFault: 'Save this fault', sendFirst: 'Send the first', sendNeither: 'Send neither',
};
// the four faults: what the button says, the sentence under it, and the mark while it is armed
const KINDS = [
  { kind: 'fail-once', label: 'Fail the next one', why: (e) => `The next ${e} gets a 500. It is not sent to your server.`, armed: (e) => `The next ${e} will fail.`, holding: () => '' },
  { kind: 'slow', label: 'Answer it late', why: (e) => `The next ${e} is held for 3 seconds, then sent.`, armed: (e) => `The next ${e} will answer 3 s late.`, holding: (e) => `Holding ${e} for 3 s.` },
  { kind: 'reverse-order', label: 'Answer two out of order', why: (e) => `The next ${e} is held until the one after it has answered, so the older answer lands last.`, armed: (e) => `The next two ${e} will answer out of order.`, holding: (e) => `Holding the first ${e} until a second one answers.` },
  { kind: 'double-trigger', label: 'Press twice', mutation: true, why: (e) => `Your next press that sends ${e} is held, and the button is pressed again. A second copy is never sent.`, armed: (e) => `The next press that sends ${e} will be pressed twice.`, holding: (e) => `Holding ${e} and pressing again.` },
];
// what the scrubber took out of the answers, for the line after a save: ", with 2 secret fields and 1 email taken out"
const takenOut = (r) => {
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const parts = [r?.fieldsRedacted && many(r.fieldsRedacted, 'secret field'), ...Object.entries(r?.valuesRedacted ?? {}).map(([kind, n]) => many(n, kind)), r?.queryDropped && many(r.queryDropped, 'query value')].filter(Boolean);
  return parts.length ? `, with ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]} taken out` : '';
};
const code = (endpoint) => `<code>${esc(endpoint)}</code>`;
const FIRED = {
  failed: (e, f) => `${e} failed ${f.transport === 'abort' ? 'as a dead connection' : `with a ${f.status}`}. It was not sent.`,
  late: (e, f) => `${e} was sent ${f.delayMs / 1000} s late.`,
  reversed: (e) => `The second ${e} answered before the first.`,
  twice: (e) => `A second press sent ${e} again. Neither has been sent.`,
  once: (e) => `Pressed twice. ${e} was sent once.`,
  blocked: (e) => `The button could not be pressed a second time. ${e} was sent once.`,
};

/** @machine */
export const FAULTS = {
  id: 'faults',
  owner: 'Faults',
  field: '#phase',
  token: '#flight',
  initial: 'closed',
  cancel: ['close', 'clear'],
  states: {
    closed:   { on: { open: 'listing', armed: 'armed' }, ignores: ['close', 'clear', 'fired'] }, // armed: a fault kept across a reload
    listing:  { on: { pick: 'choosing', keep: 'keeping', close: 'closed', armed: 'armed' }, ignores: ['clear', 'fired'] },
    keeping:  { flight: 'keep', on: { kept: 'listing', close: 'closed' }, ignores: ['clear', 'fired', 'armed'] }, // the recorded answers are being written
    choosing: { on: { armed: 'armed', back: 'listing', close: 'closed' }, ignores: ['clear', 'fired'] },
    armed:    { on: { fired: 'fired', clear: 'closed' }, ignores: ['armed', 'close'] }, // one more to fail, or one held: the mark says which
    fired:    { on: { save: 'saving', clear: 'closed', armed: 'armed' }, ignores: ['fired', 'close'] },
    saving:   { flight: 'save', on: { saved: 'fired', clear: 'closed' }, ignores: ['fired', 'close', 'armed'] },
  },
  flights: {
    keep: { ifLeft: 'drop' },
    save: { ifLeft: 'drop' },
  },
  promises: {
    kept: { settles: ['keeping'], why: 'Save ends with the answers in the plan or with the reason they are not; the card never waits for good' },
    saved: { settles: ['saving'], why: 'a fault saved or not, the mark says so and Esc still clears it' },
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

export class Faults {
  #phase = FAULTS.initial;
  #flight = null; // the save out: {} per run
  #scope = new Scope(); // what the phase started
  #life = new Scope(); // the card's and the mark's own listeners, and the recorder's timer: as long as the overlay
  #card; #mark; #button; #host;
  #endpoint = null; // the request picked
  #fault = null; // the fault armed or fired (overlay/early.js keeps it)
  #said = null; // the mark's last line once a fault was saved, or why it was not
  #rec = new Recorder(this.#life, () => this.#paint()); // recorded answers on their way to the dev server
  #note = null; // the card's line about a save: what was written, or why not
  #listener = (event, fault, detail) => this.#heard(event, fault, detail);

  constructor(root, { button, host = {} } = {}) {
    this.#button = button; this.#host = host;
    this.#card = Object.assign(document.createElement('section'), { className: 'fl pl-card', hidden: true });
    this.#card.setAttribute('aria-label', FAULTS_WORDS.button);
    this.#mark = Object.assign(document.createElement('div'), { className: 'fl-mark', hidden: true });
    this.#mark.setAttribute('role', 'status');
    root.append(this.#card, this.#mark);
    this.#life.listen(button, 'click', () => this.toggle());
    this.#life.listen(this.#card, 'click', (e) => this.#pressed(e));
    this.#life.listen(this.#mark, 'click', (e) => this.#pressed(e));
    // the sentence for a fault shows when it is pointed at or focused, never at rest
    for (const type of ['pointerover', 'focusin']) this.#life.listen(this.#card, type, (e) => { const k = KINDS.find((x) => x.kind === e.target.closest?.('[data-kind]')?.dataset.kind); if (k) this.#card.querySelector('.why').textContent = k.why(this.#endpoint); });
    const n = net();
    if (n && !n.off) {
      n.listeners.add(this.#listener);
      this.#life.onEnd(() => { n.listeners.delete(this.#listener); if (n.rec.wake === this.#rec.wake) n.rec.wake = null; });
      n.rec.wake = this.#rec.wake;
      // a fault armed before the page loaded again, and answers recorded before the overlay did
      const armed = n.faults.find((f) => !f.spent);
      if (armed) this.#heard('armed', armed);
      if (n.rec.queue.length) this.#rec.flush();
    }
    this.#paint();
  }

  get open() { return this.#phase === 'listing' || this.#phase === 'choosing' || this.#phase === 'keeping'; }
  destroy() { this.#flight = null; this.#send('close'); this.#scope.end(); this.#life.end(); this.#card.remove(); this.#mark.remove(); }

  #send(event) {
    const next = FAULTS.states[this.#phase]?.on?.[event];
    if (next) { this.#phase = next; this.#scope.end(); this.#scope = new Scope(); }
    return !!next;
  }

  /** The dock's button: the card opens, or closes. With a fault armed it is let go first. */
  toggle(on = !this.open) {
    if (!on) { if (this.open) { this.#flight = null; this.#send('close'); this.#paint(); } return; }
    if (this.#phase === 'armed' || this.#phase === 'fired' || this.#phase === 'saving') net()?.clear();
    this.#note = null;
    if (this.#send('open')) { this.#host.opened?.(); this.#paint(); this.#card.querySelector('button')?.focus({ preventScroll: true }); }
  }

  /** Esc: the card closes, or everything a fault holds is let go and the mark goes. True when it did something. */
  escape() {
    if (this.open) { this.toggle(false); this.#button.focus({ preventScroll: true }); return true; }
    if (this.#phase === 'closed') return false;
    this.#flight = null;
    net()?.clear();
    if (this.#send('clear')) this.#paint(); // a fault early.js no longer has (the page's own script cleared it)
    return true;
  }

  // what early.js says: a fault armed, holding a request, fired, cleared, or the recording switched
  #heard(event, fault, detail) {
    if (event === 'armed') { this.#fault = fault; this.#said = null; this.#send('armed'); }
    else if (event === 'fired') { this.#fault = fault; this.#send('fired'); this.#host.announce?.(this.#firedWords(fault, true)); }
    else if (event === 'cleared') { this.#flight = null; this.#fault = null; this.#said = null; this.#send('clear'); }
    else if (event === 'chosen') this.#said = detail === 'drop' ? `Neither ${this.#fault?.endpoint} was sent.` : `The first ${this.#fault?.endpoint} was sent. The second was answered with its answer.`;
    this.#paint();
  }

  #pressed(e) {
    const b = e.target.closest?.('button');
    if (!b || b.disabled) return;
    const n = net();
    if (b.dataset.endpoint) { this.#endpoint = b.dataset.endpoint; if (this.#send('pick')) { this.#paint(); this.#card.querySelector('.kinds button')?.focus({ preventScroll: true }); } }
    else if (b.dataset.kind) { n?.arm({ kind: b.dataset.kind, endpoint: this.#endpoint }); }
    else if (b.classList.contains('back')) { if (this.#send('back')) this.#paint(); }
    else if (b.classList.contains('record')) { n?.record(!n.rec.on); this.#note = null; this.#paint(); }
    else if (b.classList.contains('save')) this.#keep();
    else if (b.dataset.choose) n?.choose(this.#fault.id, b.dataset.choose);
    else if (b.classList.contains('save-fault')) this.#saveFault();
  }

  // ── recording ────────────────────────────────────────────────────────────────────────────────────────────────

  // Save: what is still queued is sent, then the dev server writes the plan
  async #keep() {
    if (!this.#send('keep')) return;
    const flight = (this.#flight = {});
    this.#paint();
    const result = await this.#scope.wait(this.#rec.flush().then(() => post('fault/save', { url: location.origin + location.pathname })).then((r) => ({ r }), (error) => ({ error })));
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#note = result.error ? result.error.message : `Saved ${result.r.answers} answer${result.r.answers === 1 ? '' : 's'} to ${result.r.file}${takenOut(result.r.receipt)}.`;
    this.#send('kept');
    this.#host.announce?.(this.#note);
    this.#paint();
  }

  // ── a fault kept as a probe ──────────────────────────────────────────────────────────────────────────────────

  async #saveFault() {
    const f = this.#fault;
    if (!f?.trigger || !this.#send('save')) return;
    const flight = (this.#flight = {});
    this.#paint();
    const k = KINDS.find((x) => x.kind === f.kind);
    // where the pressed control is in the code (its stamp: file:line:column), for sm's findings to point at
    const at = /^(.*?):(\d+)(?::\d+)?(?:#.*)?$/.exec(f.source ?? '');
    const probe = { kind: f.kind, name: `${k.label.toLowerCase()}: ${f.endpoint}`, endpoint: f.endpoint, prep: [], trigger: [{ click: f.trigger }],
      ...(f.kind === 'slow' ? { delayMs: f.delayMs } : {}), ...(f.transport === 'abort' ? { transport: 'abort' } : {}), ...(at ? { file: at[1], line: Number(at[2]) } : {}) };
    const result = await this.#scope.wait(this.#rec.flush().then(() => post('fault/save', { url: location.origin + location.pathname, probes: [probe] })).then((r) => ({ r }), (error) => ({ error })));
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#said = result.error ? result.error.message : `Saved to ${result.r.file}. ${result.r.run ? `Run ${result.r.run} to try it again with no backend.` : ''}`;
    this.#send('saved');
    this.#host.announce?.(this.#said);
    this.#paint();
  }

  // ── what is drawn ────────────────────────────────────────────────────────────────────────────────────────────

  // the requests this page has sent, newest first, each endpoint once (sm's name for it: numbers and ids are :id)
  #endpoints() {
    const n = net(), seen = new Set();
    for (let i = (n?.requests.length ?? 0) - 1; i >= 0 && seen.size < 12; i--) { const r = n.requests[i]; if (!/\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|css|m?[jt]sx?|map)$/i.test(r.path)) seen.add(n.keyOf(r.method, r.path)); }
    return [...seen];
  }
  #firedWords(f, plain = false) {
    const e = plain ? f.endpoint : code(f.endpoint);
    return (FIRED[f.result?.code] ?? (() => ''))(e, f);
  }
  #paint() {
    const n = net(), W = FAULTS_WORDS, rec = n?.rec;
    this.#button.setAttribute('aria-pressed', String(this.open));
    this.#button.toggleAttribute('data-on', !!rec?.on);
    this.#card.hidden = !this.open;
    if (this.open) {
      const recorder = `<div class="rec">${rec?.on
        ? `<button class="record" type="button" aria-pressed="true" title="Stop recording"><i class="dot"></i>${W.recording}${this.#rec.kept === null ? '' : ` · ${this.#rec.kept} answer${this.#rec.kept === 1 ? '' : 's'}`}</button>`
        : `<button class="record" type="button" aria-pressed="false" title="${esc(W.recordTitle)}"><i class="dot"></i>${W.record}</button>`}
        ${this.#rec.kept || rec?.queue.length ? `<button class="save" type="button" title="${esc(W.saveTitle)}" ${this.#phase === 'keeping' ? 'disabled' : ''}>${W.save}</button>` : ''}</div>
        ${this.#note ?? this.#rec.error ? `<p class="why">${esc(this.#note ?? this.#rec.error)}</p>` : ''}`;
      if (this.#phase === 'choosing') {
        const mutation = !this.#endpoint.startsWith('GET ');
        this.#card.innerHTML = `<h2 class="title"><button class="back" type="button" aria-label="${esc(W.back)}" title="${esc(W.back)}"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>${code(this.#endpoint)}</h2>
          <div class="kinds">${KINDS.filter((k) => !k.mutation || mutation).map((k) => `<button type="button" data-kind="${k.kind}">${k.label}</button>`).join('')}</div><p class="why"></p>`;
      } else {
        const list = !n || n.off ? null : this.#endpoints();
        this.#card.innerHTML = `<h2 class="title">${TOY}${W.title}</h2>${!list ? `<p class="none">${W.off}</p>` : !n.local ? `<p class="none">${W.away}</p>` : list.length
          ? `<ul>${list.map((e) => `<li><button type="button" data-endpoint="${esc(e)}" title="${esc(e)}">${esc(e)}</button></li>`).join('')}</ul>` : `<p class="none">${W.none}</p>`}${n?.local ? recorder : ''}`;
      }
    }
    const f = this.#fault, marked = !!f && (this.#phase === 'armed' || this.#phase === 'fired' || this.#phase === 'saving');
    this.#mark.hidden = !marked;
    if (!marked) return;
    const k = KINDS.find((x) => x.kind === f.kind), e = code(f.endpoint);
    if (this.#phase === 'armed') {
      this.#mark.dataset.tone = 'armed';
      this.#mark.innerHTML = `<span>${f.held.length ? k.holding(e) : k.armed(e)}</span><kbd title="Esc lets it go">Esc</kbd>`;
      return;
    }
    const waiting = f.result?.code === 'twice' && f.held.length > 0;
    this.#mark.dataset.tone = f.result?.code === 'twice' ? 'wrong' : 'said';
    this.#mark.innerHTML = `<span>${this.#said ? esc(this.#said) : this.#firedWords(f)}</span>${waiting
      ? `<button type="button" data-choose="first">${FAULTS_WORDS.sendFirst}</button><button type="button" data-choose="drop">${FAULTS_WORDS.sendNeither}</button>`
      : f.trigger && !this.#said?.startsWith('Saved') ? `<button class="save-fault" type="button" title="Keep it in .state/fault/plan.json, for sm fault to try again" ${this.#phase === 'saving' ? 'disabled' : ''}>${FAULTS_WORDS.saveFault}</button>` : ''}<kbd title="Esc takes this away">Esc</kbd>`;
  }
}
