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
 *  fired                 the bar watches the page (fault-oracle.js, the rules `sm fault` uses) and says what it saw:
 *                        coral for a bug you can see, butter for worth a look, mint for handled. Copy issue puts it on
 *                        the clipboard as Markdown; Save probe keeps it in .state/fault/plan.json for `sm fault run`;
 *                        For agent leaves it as a note your agent reads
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
import { FAULT_LABEL, failedAs, issue, judge, snapshot } from './fault-oracle.js';

// The dock's glyph: a pipe with a piece out of it
export const FAULTS_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4.2h3.9L4.2 7.8H1zM7.8 4.2H11v3.6H7.1z" fill="currentColor"/></svg>';
// The toy: one tile, a pipe cut out of it with a clean snap through the middle. Whole again when a fault was handled.
// On butter the pipe is drawn in butter's own ink (white vanishes on yellow); on coral and mint it is a cut-out.
export const faultToy = (tone = 'butter') => `<svg class="fl-toy" data-hue="${tone}" viewBox="0 0 24 24" aria-hidden="true"><rect class="body" x="2.5" y="2.5" width="19" height="19" rx="5.5"/>${tone === 'mint'
  ? '<path class="cut" d="M4.5 8.2h15v7.6h-15z"/>' : '<path class="cut" d="M4.5 8.2h6.6l-2 7.6H4.5zM14.9 8.2h4.6v7.6h-6.6z"/>'}</svg>`;
// The four faults as glyphs: ink, the pen's 1px line (a row in a picker takes glyphs, not toys). Each acts its fault
// out when its chip is pointed at or in hand
const GLYPH = {
  'fail-once': '<svg class="g" viewBox="0 0 14 14" aria-hidden="true"><g class="a"><path d="M1.5 5h4.2L4.9 9H1.5z"/></g><g class="b"><path d="M8.3 5h4.2v4H7.5z"/></g></svg>',
  slow: '<svg class="g" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5.2"/><path class="a" d="M7 7V3.8"/><path d="M7 7h2.4"/></svg>',
  'reverse-order': '<svg class="g" viewBox="0 0 14 14" aria-hidden="true"><path class="a" d="M2 4.5h7"/><path class="b" d="M5 9.5h7"/><path d="M11 3 12.5 4.5 11 6M3 8 1.5 9.5 3 11"/></svg>',
  'double-trigger': '<svg class="g" viewBox="0 0 14 14" aria-hidden="true"><rect x="4" y="2" width="8.5" height="8" rx="2"/><rect class="a" x="1.5" y="4" width="8.5" height="8" rx="2"/></svg>',
};

export const FAULTS_CSS = `
  .fl-bar, .fl-strip, .fl-why, .fl-pin, .fl-pop, .fl-ring { position: fixed; z-index: 4; box-sizing: border-box; }
  :is(.fl-bar, .fl-strip, .fl-why, .fl-pin, .fl-pop, .fl-ring)[hidden] { display: none; }
  /* no hairline around any of it: a part is told apart by being a solid thing with a shadow under it */
  .fl-bar, .fl-strip, .fl-pop { --fl-shadow: 0 8px 28px -10px rgb(28 27 25 / 0.26), 0 2px 6px -2px rgb(28 27 25 / 0.16); box-shadow: var(--fl-shadow); pointer-events: auto; }
  :host([data-scheme="dark"]) :is(.fl-bar, .fl-strip, .fl-pop) { --fl-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.6), 0 2px 6px -2px rgb(0 0 0 / 0.4); }

  /* ── the bar: one place at the top of the page, through every state ── */
  .fl-bar { inset-block-start: 16px; inset-inline-start: 50%; translate: -50% 0; display: flex; align-items: center; gap: 10px; width: max-content; max-width: min(900px, calc(100vw - 32px)); min-height: 40px;
    padding: 6px 8px 6px 10px; border-radius: 18px; background: var(--pl-paper); color: var(--pl-ink); font: 500 13px/18px var(--pl-sans); animation: fl-pop 220ms var(--pl-spring-pop); }
  .fl-bar[data-at="bottom"] { inset-block-start: auto; inset-block-end: max(calc(var(--pl-space-6) + var(--pl-tag-h) + var(--pl-space-4)), var(--pl-floor, 0px)); }
  .fl-bar[data-tone="armed"], .fl-bar[data-tone="advice"] { background: var(--pl-butter-face); color: var(--pl-butter-ink); }
  .fl-bar[data-tone="wrong"] { background: var(--pl-coral-face); color: var(--pl-coral-ink); }
  .fl-bar[data-tone="ok"] { background: var(--pl-mint-face); color: var(--pl-mint-ink); }
  .fl-bar .fl-toy { width: 24px; height: 24px; flex: none; }
  .fl-toy .body { fill: var(--pl-butter); } .fl-toy .cut { fill: var(--pl-butter-on); }
  .fl-toy[data-hue="coral"] .body { fill: var(--pl-coral); } .fl-toy[data-hue="mint"] .body { fill: var(--pl-mint); }
  .fl-toy:is([data-hue="coral"], [data-hue="mint"]) .cut { fill: var(--pl-cut); }
  .fl-bar .say { display: grid; gap: 1px; min-width: 0; flex: 1; }
  .fl-bar .head { font: var(--pl-round-w, 700) 14px/19px var(--pl-round); text-wrap: balance; }
  .fl-bar .sub { font: 500 12.5px/17px var(--pl-sans); text-wrap: pretty; font-variant-numeric: tabular-nums; }
  .fl-bar[data-tone="paper"] .sub { color: var(--pl-ink-2); }
  .fl-bar .live { white-space: nowrap; margin-inline-start: 6px; padding: 0 6px; border-radius: 6px; background: color-mix(in oklab, currentColor 12%, transparent); font-weight: 600; }
  .fl-bar code { font: 600 12px/17px var(--pl-mono); }
  .fl-bar .acts { display: flex; align-items: center; gap: 4px; flex: none; }
  .fl-bar .dot { width: 8px; height: 8px; margin: 0 4px 0 6px; flex: none; border-radius: 50%; background: var(--pl-ink-3); }
  .fl-bar .dot[data-on] { background: var(--pl-coral); }
  .fl-bar .dot.live { background: var(--pl-butter-line); animation: fl-breathe 1.2s ease-in-out infinite alternate; }
  /* buttons on the bar: the one to press is paper on a coloured bar and pink on a paper one; the rest are words */
  .fl-b { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 11px; border-radius: 10px; color: inherit; font: var(--pl-round-w, 700) 13px/1 var(--pl-round);
    white-space: nowrap; cursor: pointer; transition: background-color 120ms var(--pl-ease-out), scale 120ms var(--pl-ease-out); }
  .fl-b:hover { background: color-mix(in oklab, currentColor 10%, transparent); }
  .fl-b:active { scale: .97; }
  .fl-b:focus-visible, .fl-pin:focus-visible, .fl-pop :is(input, button):focus-visible { outline: 2px solid var(--pl-sky); outline-offset: 2px; }
  .fl-b:disabled { cursor: default; opacity: .55; }
  .fl-b.main { background: var(--pl-paper); color: var(--pl-ink); box-shadow: 0 1px 2px rgb(28 27 25 / 0.18); }
  .fl-b.main:hover { background: var(--pl-paper-2); }
  .fl-bar[data-tone="paper"] .fl-b.main { height: 30px; font-size: 14px; background: var(--pl-pink-block); color: var(--pl-pink-block-on); }
  .fl-bar[data-tone="paper"] .fl-b.main:hover { background: var(--pl-action-bg-hover); }
  .fl-b.done { background: var(--pl-mint-soft); color: var(--pl-mint-ink); }
  .fl-b.step { padding: 0; width: 24px; justify-content: center; }
  .fl-bar .count { min-width: 30px; text-align: center; color: var(--pl-ink-2); font: 600 12.5px/1 var(--pl-sans); font-variant-numeric: tabular-nums; }
  .fl-k { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 5px; background: color-mix(in oklab, currentColor 13%, transparent);
    font: 600 10.5px/1 var(--pl-sans); }
  .fl-bar > .fl-k { margin-inline: 2px 4px; flex: none; }
  .fl-bar textarea { width: 280px; height: 54px; resize: none; border: 0; border-radius: 8px; padding: 6px; background: var(--pl-paper); color: var(--pl-ink); font: 11px/14px var(--pl-mono); }

  /* ── the strip: the choice, beside the control it is about ── */
  .fl-strip { display: flex; align-items: center; gap: 4px; height: 40px; padding: 4px 6px 4px 4px; border-radius: 14px; background: var(--pl-paper); color: var(--pl-ink); max-width: calc(100vw - 24px);
    animation: fl-pop 220ms var(--pl-spring-pop); }
  .fl-chip { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px; border-radius: 10px; color: var(--pl-ink); font: var(--pl-round-w, 700) 13px/1 var(--pl-round);
    white-space: nowrap; cursor: pointer; transition: background-color 120ms var(--pl-ease-out); }
  .fl-chip:hover { background: var(--pl-paper-2); }
  .fl-chip:focus-visible { outline: 2px solid var(--pl-sky); outline-offset: 1px; }
  /* the one in hand is the action: a small soft block, pink, that goes down under the finger. Enter arms it */
  .fl-chip[data-hand] { position: relative; height: 32px; padding: 0 12px; margin-block-start: -3px; border-radius: 11px; font-size: 14px; color: var(--pl-pink-block-on);
    background: linear-gradient(180deg, color-mix(in oklab, var(--pl-pink-block) 90%, #fff), var(--pl-pink-block));
    box-shadow: inset 0 1.5px 0 0 color-mix(in oklab, #fff 45%, transparent), 0 3px 0 0 color-mix(in oklab, var(--pl-pink-block) 70%, #000), 0 8px 10px -6px color-mix(in oklab, var(--pl-pink-block) 75%, transparent);
    transition: translate 140ms var(--pl-spring-pop), box-shadow 140ms var(--pl-ease-out); }
  .fl-chip[data-hand]:hover { background: linear-gradient(180deg, color-mix(in oklab, var(--pl-pink-block) 84%, #fff), var(--pl-pink-block)); }
  .fl-chip[data-hand]:active { translate: 0 2.5px; box-shadow: inset 0 1.5px 0 0 color-mix(in oklab, #fff 45%, transparent), 0 0.5px 0 0 color-mix(in oklab, var(--pl-pink-block) 70%, #000); }
  .fl-chip .g { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 1; stroke-linecap: round; stroke-linejoin: round; overflow: visible; }
  .fl-chip .g * { transition: translate 180ms var(--pl-ease-out), rotate 180ms var(--pl-ease-out); transform-box: fill-box; }
  .fl-chip:is(:hover, [data-hand])[data-kind="fail-once"] .a { translate: -1px 0; } .fl-chip:is(:hover, [data-hand])[data-kind="fail-once"] .b { translate: 1px 0; }
  .fl-chip:is(:hover, [data-hand])[data-kind="slow"] .a { rotate: -18deg; transform-origin: 50% 100%; }
  .fl-chip:is(:hover, [data-hand])[data-kind="reverse-order"] .a { translate: 0 5px; } .fl-chip:is(:hover, [data-hand])[data-kind="reverse-order"] .b { translate: 0 -5px; }
  .fl-chip:is(:hover, [data-hand])[data-kind="double-trigger"] .a { translate: 0 -1.5px; }
  /* the sentence for the fault in hand (or pointed at): never an empty gap, never the last one pointed at */
  .fl-why { max-width: 340px; padding: 5px 10px; border-radius: 9px; background: var(--pl-paper); color: var(--pl-ink-2); font: 500 12px/16px var(--pl-sans); text-wrap: pretty; pointer-events: none;
    box-shadow: 0 4px 14px -6px rgb(28 27 25 / 0.3); }
  .fl-why code { font: 600 11.5px/16px var(--pl-mono); color: var(--pl-ink); }

  /* ── marks on the page: 1 is where the strip is, 2 and 3 wait ── */
  .fl-pin { all: unset; position: fixed; z-index: 4; box-sizing: border-box; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 11px; background: var(--pl-butter-face); color: var(--pl-butter-ink);
    font: 700 12px/1 var(--pl-round); font-variant-numeric: tabular-nums; cursor: pointer; pointer-events: auto; box-shadow: 0 2px 4px -1px rgb(0 0 0 / 0.22); animation: fl-pop 220ms var(--pl-spring-pop) both;
    transition: scale 200ms var(--pl-spring-pop), rotate 200ms var(--pl-spring-pop); }
  .fl-pin:nth-of-type(2) { animation-delay: 40ms; } .fl-pin:nth-of-type(3) { animation-delay: 80ms; }
  .fl-pin:hover { scale: 1.14; rotate: -3deg; }
  .fl-pin[data-on] { width: 24px; height: 24px; border-radius: 12px; z-index: 5; background: var(--pl-pink-block); color: var(--pl-pink-block-on); font-size: 14px; box-shadow: 0 2px 6px -1px color-mix(in oklab, var(--pl-pink-block) 60%, transparent); }
  .fl-ring { z-index: 3; pointer-events: none; border: 2px solid var(--pl-butter-line); box-shadow: 0 0 0 1px var(--pl-halo), inset 0 0 0 1px var(--pl-halo); }
  .fl-ring[data-tone="stuck"] { border: 2px dashed var(--pl-coral); }

  /* ── every request, asked for on purpose ── */
  .fl-pop { inset-inline-start: 50%; translate: -50% 0; width: min(400px, calc(100vw - 24px)); max-height: min(380px, calc(100vh - 120px)); display: flex; flex-direction: column; border-radius: 16px; background: var(--pl-paper); color: var(--pl-ink);
    overflow: hidden; animation: fl-pop 220ms var(--pl-spring-pop); }
  .fl-pop input { all: unset; box-sizing: border-box; margin: 8px 8px 4px; padding: 0 10px; height: 32px; border-radius: 10px; background: var(--pl-paper-2); color: var(--pl-ink); font: 500 13px/1 var(--pl-sans); }
  .fl-pop input::placeholder { color: var(--pl-ink-2); }
  .fl-pop .rows { overflow-y: auto; overscroll-behavior: contain; padding: 0 8px 8px; }
  .fl-pop h3 { margin: 12px 6px 4px; font: 700 11.5px/16px var(--pl-round); letter-spacing: .02em; color: var(--pl-ink-2); }
  .fl-pop .row { all: unset; box-sizing: border-box; display: flex; align-items: baseline; gap: 8px; width: 100%; padding: 5px 6px; border-radius: 8px; cursor: pointer; font: 500 12.5px/18px var(--pl-sans); }
  .fl-pop .row:hover { background: var(--pl-paper-2); }
  .fl-pop .row code { font: 600 12px/18px var(--pl-mono); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fl-pop .row .from { margin-inline-start: auto; flex: none; color: var(--pl-ink-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .fl-pop .gql { flex: none; padding: 0 5px; border-radius: 5px; background: var(--pl-lilac-soft); color: var(--pl-lilac-ink); font: 600 11px/16px var(--pl-mono); }
  .fl-pop .open { margin: 2px 0; padding: 2px 0 6px; border-radius: 10px; background: var(--pl-paper-2); }
  .fl-pop .open .row:hover { background: none; }
  .fl-pop .open .kinds { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 6px; }
  .fl-pop .open .fl-chip:hover { background: var(--pl-paper); }
  .fl-pop .none { margin: 10px 6px; color: var(--pl-ink-2); font: 500 12.5px/18px var(--pl-sans); }
  .fl-pop .more { all: unset; margin: 2px 6px; color: var(--pl-ink-2); font: 600 12px/18px var(--pl-sans); cursor: pointer; }
  .fl-pop .more:hover { color: var(--pl-ink); }

  .dock .faults[data-on] { color: var(--pl-coral); }
  @keyframes fl-pop { from { scale: .92; opacity: 0; } }
  @keyframes fl-breathe { to { opacity: .35; } }
  @media (max-width: 640px) { .fl-bar { flex-wrap: wrap; border-radius: 16px; } .fl-k { display: none; } }
  @media (prefers-reduced-motion: reduce) { .fl-bar, .fl-strip, .fl-pop, .fl-pin, .fl-bar .dot.live { animation: none; } .fl-b, .fl-chip, .fl-chip .g *, .fl-pin { transition: none; } }
`;

export const FAULTS_WORDS = {
  button: 'Break a request',
  buttonTitle: 'Break a request: see what this page does when one fails, is slow, or is sent twice',
  none: 'No requests yet. Use the page, or point at a button with Alt held and press Alt+R.',
  away: 'Requests can be broken on this machine’s own address only (localhost), so live sites stay safe.',
  off: 'Something else is answering this page’s requests, so they are left alone.',
  all: 'All', record: 'Record', back: 'Back', reload: 'Reload page',
  startRec: 'Start recording', recSays: 'Keeps each answer this page reads, with secrets taken out, to replay it with no backend.',
  recording: 'Recording', stop: 'Stop', savePlan: 'Save plan',
  copy: 'Copy issue', copied: 'Copied', saveProbe: 'Save probe', agent: 'For agent', next: 'Next', again: 'Fail 4 in a row',
  sendFirst: 'Send first only', sendNeither: 'Send neither', sendNow: 'Send it now',
  anyPress: 'Whatever your next press saves',
};
// The four faults: the chip, the sentence under the strip, and the bar while it is armed and while it holds.
// `e` is the request's name in code; `who` the control's name in quotes, when the fault waits for its press
const KINDS = {
  'fail-once': { label: 'Fail next',
    why: (e, who) => (e ? `The next ${e}${who ? ` from ${who}` : ''} gets a 500. It is not sent to your server.` : `What ${who}’s next press sends gets a 500. It is not sent to your server.`),
    armed: (who, f) => `${who ? `The next press on ${who}` : `The next ${f.endpoint}`} will fail ${f.times > 1 ? `${f.times} times ` : ''}(${failedAs(f).replace(/^a /, '')}).` },
  slow: { label: 'Slow 3 s',
    why: (e, who) => (e ? `The next ${e}${who ? ` from ${who}` : ''} is held for 3 seconds, then sent.` : `What ${who}’s next press sends is held for 3 seconds, then sent.`),
    armed: (who, f) => `${who ? `What the next press on ${who} sends` : `The next ${f.endpoint}`} will answer 3 s late.`, holding: (f) => `Holding ${f.endpoint} for ${f.delayMs / 1000} s.` },
  'reverse-order': { label: 'Out of order',
    why: (e) => `The next ${e} is held until a second one has answered, so the older answer lands last.`,
    armed: (who, f) => `The next two ${f.endpoint ?? 'requests'}${who ? ` from ${who}` : ''} will answer out of order (0 of 2).`, holding: (f) => `Holding the first ${f.endpoint} (1 of 2). Ask for it again.` },
  'double-trigger': { label: 'Press twice',
    why: (e, who) => `${who ? `Your next press on ${who}` : `Your next press that sends ${e}`} is held, and the button is pressed again. A second copy is never sent.`,
    armed: (who, f) => `${who ? `The next press on ${who}` : `The next press that sends ${f.endpoint}`} will be pressed twice.`, holding: (f) => `Holding ${f.endpoint} and pressing again.` },
};
// what the scrubber took out of the answers, for the line after a save: ", with 2 secret fields and 1 email taken out"
const takenOut = (r) => {
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const parts = [r?.fieldsRedacted && many(r.fieldsRedacted, 'secret field'), ...Object.entries(r?.valuesRedacted ?? {}).map(([kind, n]) => many(n, kind)), r?.queryDropped && many(r.queryDropped, 'query value')].filter(Boolean);
  return parts.length ? `, with ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]} taken out` : '';
};
const code = (text) => `<code>${esc(text)}</code>`;
// The pieces as markup, the same for the page and for the design site's sheet of them (web/design/parts/faults.js)
const ESC_CAP = '<kbd class="fl-k" title="Esc takes this away">Esc</kbd>';
export const faultButton = (act, label, { main = false, title = '', off = false, cls = '', data = '' } = {}) => `<button class="fl-b${main ? ' main' : ''}${cls ? ` ${cls}` : ''}" type="button" data-do="${act}" ${data} ${title ? `title="${esc(title)}"` : ''} ${off ? 'disabled' : ''}>${label}</button>`;
export const faultBar = ({ hue = 'butter', head = '', sub = '', acts = '' }) => `${faultToy(hue)}<div class="say"><b class="head">${head}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}${ESC_CAP}`;
export const faultStrip = (kinds, hand) => kinds.map((k) => `<button class="fl-chip" type="button" data-kind="${k}" ${k === hand ? 'data-hand aria-current="true"' : ''}>${GLYPH[k]}${KINDS[k].label}${k === hand ? '<kbd class="fl-k">↵</kbd>' : ''}</button>`).join('');
export const faultWhy = (kind, key, who) => { const text = esc(KINDS[kind].why(key ?? '', who)); return key ? text.replace(esc(key), code(key)) : text; };
export const faultArmed = (kind, who, f) => KINDS[kind].armed(who, f);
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
    judged: { settles: ['judging'], why: 'watching ends when the page is at rest, at 8 s at the latest, plus 2.5 s for something left busy; Esc ends it sooner' },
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
  #filter = ''; #row = null; #more = false; // the list of every request: what is typed, the row opened, the reads shown in full
  #fault = null; // the fault armed or fired (overlay/early.js keeps it)
  #seen = null; // what was read of the page for the verdict: before the press, while held, errors, an app's own second try
  #verdict = null; // what the oracle said
  #note = null; // the bar's second line after a copy or a save: what was done, or why not
  #copy = null; // the issue's words, when the clipboard would not take them
  #saved = false; // the fault in hand is in the plan
  #tested = new Map(); // request name → how the page did, this visit
  #from = null; // where focus was before Alt+R
  #rec = new Recorder(this.#life, () => this.#paint()); // recorded answers on their way to the dev server
  #recNote = null;
  #listener = (event, fault, detail) => this.#heard(event, fault, detail);

  constructor(root, { button, host = {} } = {}) {
    this.#root = root; this.#button = button; this.#host = host;
    const piece = (tag, className, attrs = {}) => { const el = Object.assign(document.createElement(tag), { className, hidden: true }); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); root.append(el); return el; };
    this.#ring = piece('div', 'fl-ring');
    this.#bar = piece('div', 'fl-bar', { role: 'status' });
    this.#strip = piece('div', 'fl-strip', { role: 'toolbar', 'aria-label': 'What should go wrong' });
    this.#why = piece('div', 'fl-why');
    this.#pop = piece('section', 'fl-pop', { 'aria-label': 'Every request this page has sent' });
    for (let i = 0; i < 3; i++) this.#pins.push(Object.assign(piece('button', 'fl-pin', { type: 'button' }), { textContent: String(i + 1) }));
    this.#life.listen(button, 'click', () => this.toggle());
    for (const el of [this.#bar, this.#strip, this.#pop, ...this.#pins]) this.#life.listen(el, 'click', (e) => this.#pressed(e));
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
  escape({ layer = false } = {}) {
    if (this.#phase === 'browsing') { this.#send('back'); this.#paint(); this.#focus(); return true; }
    if (this.#phase === 'recording' && this.#picksWanted) { this.#send('back'); this.#suggest(null); return true; }
    if (this.open) { this.toggle(false); if (this.#from?.isConnected && this.#from !== document.body) this.#from.focus?.({ preventScroll: true }); else this.#button.focus({ preventScroll: true }); return true; }
    if (this.#phase === 'closed') return false;
    // armed, and the page has a menu open on the way to the control: this Esc closes the menu, the next lets go
    if (this.#phase === 'armed' && layer) return false;
    this.#flight = null;
    net()?.clear();
    if (this.#send('clear')) { this.#forget(); this.#paint(); } // a fault early.js no longer has (the page's own script cleared it)
    return true;
  }

  /** A key while something of the picker is up. True when it was the picker's. `typing`: the person is in a field of the page. */
  key(event, typing = false) {
    if (event.metaKey || event.ctrlKey || event.altKey) return false;
    const k = event.key, inOurs = event.composedPath().find((n) => n?.matches?.('.fl-b, .fl-pin, .row, .more'));
    if (this.#phase === 'suggesting') {
      const pick = this.#picks[this.#at];
      if (k === 'Enter') { if (inOurs) return false; if (pick) this.#arm(this.#hand); return !!pick; }
      if ((k === 'ArrowRight' || k === 'ArrowLeft') && pick) { const i = pick.kinds.indexOf(this.#hand); this.#hand = pick.kinds[(i + (k === 'ArrowRight' ? 1 : pick.kinds.length - 1)) % pick.kinds.length]; this.#over = null; this.#draw(); this.#focus(); return true; }
      if (typing) return false;
      if (k === 'ArrowDown' || k === ']' || k === 'j') return this.#step(1);
      if (k === 'ArrowUp' || k === '[' || k === 'k') return this.#step(-1);
      if (/^[1-3]$/.test(k) && this.#picks[Number(k) - 1] && !this.#pinned) return this.#step(Number(k) - 1 - this.#at);
      if (k === '/' || k === 'l') { this.#browse(); return true; }
      if (k === 'r') { this.#record(); return true; }
      return false;
    }
    if (this.#phase === 'verdict' && !typing && !inOurs) {
      if (k === 'c' && this.#verdict?.tone !== 'ok') { this.#copyIssue(); return true; }
      if (k === 's' && this.#fault?.trigger) { this.#saveProbe(); return true; }
      if (k === 'a' && this.#verdict?.tone !== 'ok') { this.#toAgent(); return true; }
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
    // a control is called what it says now, not what it said when it was last pressed ("Like · 3")
    for (const e of n.endpoints.values()) if (e.control?.el?.isConnected) { const now = n.controlOf(e.control.el); e.control.label = now.label; e.control.sel = now.sel; }
    const unseen = control ? [] : [...document.querySelectorAll(CONTROLS)].filter((el) => !el.closest('plumb-overlay') && onScreen(el) && !el.disabled).slice(0, 40).map((el) => n.controlOf(el));
    this.#picks = rank({ endpoints: [...n.endpoints.values()], pinned: control ? n.controlOf(control) : null, controls: unseen, tested: this.#tested });
    this.#hand = this.#picks[0]?.lead ?? null;
    this.#paint();
    this.#focus();
  }
  #step(by) {
    if (this.#pinned || this.#picks.length < 2) return false;
    this.#at = (this.#at + by + this.#picks.length) % this.#picks.length;
    this.#hand = this.#picks[this.#at].lead; this.#over = null;
    const el = this.#target(this.#picks[this.#at]);
    if (el && !onScreen(el)) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    this.#paint(); this.#focus();
    return true;
  }
  // focus goes to the fault in hand, so Enter is its and a screen reader says it. Not while the page has a menu or a
  // dialog open: taking focus from it would close it, and the control the person came for would be gone
  #focus() {
    if (this.#phase === 'browsing') { this.#pop.querySelector('input')?.focus({ preventScroll: true }); return; }
    if (this.#phase !== 'suggesting' || this.#layer()) return;
    (this.#strip.querySelector('[data-hand]') ?? this.#bar.querySelector('button'))?.focus({ preventScroll: true });
  }
  #layer() { return [...document.querySelectorAll('[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]')].some((e) => !e.closest('plumb-overlay') && e.getClientRects().length); }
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

  // ── what early.js says ───────────────────────────────────────────────────────────────────────────────────────

  #heard(event, fault, detail) {
    if (event === 'press') { if (this.#phase === 'armed' && this.#seen) this.#seen.t0 = snapshot(); return; } // before the app's own handler has run
    if (event === 'done') { this.#answered(detail); return; }
    if (event === 'mid') { if (this.#seen) this.#seen.mid = snapshot(); return; }
    if (event === 'record') { this.#paint(); return; }
    if (event === 'armed') {
      if (fault !== this.#fault) { this.#forget(); this.#seen = { t0: null, busyAt: null, mid: null, errors: [], rejections: [], retries: [], chose: null }; }
      this.#fault = fault;
      this.#send('armed');
    } else if (event === 'holding') {
      this.#fault = fault;
      if (this.#seen && (!this.#seen.t0 || !fault.trigger)) this.#seen.t0 = snapshot();
      // a request held on purpose: whether the page shows it is waiting is read a moment in
      if (this.#send('holding') && fault.kind === 'slow') this.#scope.timeout(() => { if (this.#seen) this.#seen.busyAt = snapshot(); }, 400);
    } else if (event === 'fired') {
      this.#fault = fault;
      this.#seen ??= { t0: null, busyAt: null, mid: null, errors: [], rejections: [], retries: [], chose: null };
      // a request the page sent by itself has no press to read the page at: it is read now, as the request is met
      if (!fault.trigger && fault.armedAt > 0 && document.readyState === 'complete' && !this.#seen.t0) this.#seen.t0 = snapshot();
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
  // a request of the page answered: an app that tries the failed request again, and gets through, handled it
  #answered(req) {
    const f = this.#fault;
    if (!f || !this.#seen || f.kind !== 'fail-once' || req.key !== f.endpoint || req.fault || !(req.at >= (f.failedAt ?? Infinity))) return;
    this.#seen.retries.push(req.status);
    // it came after the verdict (an app that waits seconds before its second try): the verdict is read again
    if (this.#phase === 'verdict' && this.#verdict?.tone !== 'ok' && req.status >= 200 && req.status < 400) this.#scope.timeout(() => { this.#conclude(judge(f, { ...this.#seen, end: snapshot(), settled: true, held: true })); this.#paint(); }, 300);
  }

  // The page is watched until it comes to rest: no request of its own left out, nothing changing for a quarter of a
  // second. Something left busy that was free before the press is looked at again 2.5 s later (sm's busy hold)
  async #watch() {
    const flight = (this.#flight = {}), f = this.#fault, seen = this.#seen, n = net(), scope = this.#scope;
    let changed = performance.now();
    const observer = new MutationObserver(() => { changed = performance.now(); });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    scope.onEnd(() => observer.disconnect());
    const rest = (ms) => scope.wait(new Promise((done) => scope.timeout(done, ms)));
    const out = () => [...n.pending].filter((r) => r.at >= f.armedAt && !r.endpoint.noise).length;
    const started = performance.now();
    let settled = false;
    for (;;) {
      await rest(100);
      const now = performance.now(), waited = now - started;
      if (out() === 0 && now - changed >= 250 && waited >= 400) { settled = true; break; }
      // a second try that is out is waited for; otherwise 4.5 s is long enough to call the page restless
      if (waited >= ((n.endpoints.get(f.endpoint)?.out ?? 0) > 0 ? 8000 : 4500)) break;
    }
    if (this.#flight !== flight) return;
    let end = snapshot(), held = false;
    const trigger = f.control?.isConnected ? f.control : null;
    const busy = () => [...end.busy.keys()].some((el) => !seen.t0?.busy.has(el)) || (trigger && /(?:…|\.\.\.)$/.test(trigger.innerText.trim()) && trigger.innerText.trim() !== String(f.label ?? '').trim());
    if (f.kind === 'fail-once' && seen.t0 && busy() && !seen.retries.some((s) => s >= 200 && s < 400)) {
      seen.busy = true; this.#paint();
      await rest(2500);
      end = snapshot(); held = (n.endpoints.get(f.endpoint)?.out ?? 0) === 0;
    }
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#conclude(judge(f, { ...seen, end, settled, held }));
    this.#send('judged');
    this.#paint();
  }
  #conclude(verdict) {
    this.#verdict = verdict;
    if (verdict.endpoint) this.#tested.set(verdict.endpoint, verdict.tone);
    this.#host.announce?.(`${verdict.tone === 'wrong' ? 'A bug, seen once: ' : ''}${verdict.title}. ${verdict.detail}${verdict.tone === 'ok' ? '' : ' Press C to copy it as an issue.'}`);
  }

  // ── presses ──────────────────────────────────────────────────────────────────────────────────────────────────

  #pressed(e) {
    const b = e.target.closest?.('button');
    if (!b || b.disabled) return;
    const n = net(), d = b.dataset;
    if (b.classList.contains('fl-pin')) { this.#step(this.#pins.indexOf(b) - this.#at); return; }
    if (d.kind) { this.#arm(d.kind, { key: d.key || undefined, anyPress: d.any === '1' }); return; }
    if (d.row !== undefined) { this.#row = this.#row === d.row ? null : d.row; this.#list(); this.#pop.querySelector('.open .fl-chip')?.focus({ preventScroll: true }); return; }
    switch (d.do) {
      case 'prev': this.#step(-1); break;
      case 'next-pick': this.#step(1); break;
      case 'all': if (this.#phase === 'browsing') { this.#send('back'); this.#paint(); this.#focus(); } else this.#browse(); break;
      case 'page': this.#suggest(null); break;
      case 'more': this.#more = true; this.#list(); break;
      case 'record': this.#record(); break;
      case 'back': if (this.#send('back')) this.#suggest(null); break;
      case 'rec-on': this.#rec.fresh(); n?.record(true); this.#recNote = null; this.#paint(); break;
      case 'rec-off': n?.record(false); this.#paint(); break;
      case 'keep': this.#keep(); break;
      case 'reload': location.reload(); break;
      case 'send-now': n?.clear(); break;
      case 'choose': n?.choose(this.#fault.id, d.what); break;
      case 'copy': this.#copyIssue(); break;
      case 'probe': this.#saveProbe(); break;
      case 'agent': this.#toAgent(); break;
      case 'next': this.#next(); break;
      case 'again': { const f = this.#fault; n?.arm({ kind: 'fail-once', endpoint: f.endpoint, press: f.press, left: 4 }); break; }
      default:
    }
  }
  #listKey(e) {
    if (this.#phase !== 'browsing') return;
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
    const result = await this.#scope.wait(this.#rec.flush().then(() => post('fault/save', { url: location.origin + location.pathname })).then((r) => ({ r }), (error) => ({ error })));
    if (this.#flight !== flight) return;
    this.#flight = null;
    this.#recNote = result.error ? result.error.message : `Saved ${many(result.r.answers, 'answer')} to ${result.r.file}${takenOut(result.r.receipt)}.`;
    this.#send('kept');
    this.#host.announce?.(this.#recNote);
    this.#paint();
  }

  // ── a verdict kept: as an issue, as a probe, as a note ───────────────────────────────────────────────────────

  // where the pressed control is in the code (its own stamp: file:line:column), and the component it is in
  #place() {
    const at = /^(.*?):(\d+)(?::\d+)?(?:#.*)?$/.exec(this.#fault?.source ?? '');
    return at ? { file: at[1], line: Number(at[2]), component: at[1].split('/').at(-1).replace(/\.\w+$/, '') } : null;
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
    const probe = { kind: f.kind, name: `${FAULT_LABEL[f.kind].toLowerCase()}: ${f.endpoint}`, endpoint: f.endpoint, prep: [], trigger: [{ click: f.trigger }],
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
    this.#bar.hidden = !up; this.#pop.hidden = phase !== 'browsing';
    this.#follow?.end(); this.#follow = null;
    if (!up) { this.#strip.hidden = this.#why.hidden = this.#ring.hidden = true; for (const p of this.#pins) p.hidden = true; return; }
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
      sub = [key, f.kind === 'fail-once' ? 'Not sent to your server' : f.kind === 'double-trigger' ? 'A second copy is never sent' : '', f.times > 1 && f.left < f.times ? `${f.times - f.left} of ${f.times} failed` : ''].filter(Boolean).join(' · ');
      // a request the page sends as it opens: loading the page again is the press
      const e = f.endpoint ? n?.endpoints.get(f.endpoint) : null;
      if (e?.onLoad && !f.press) acts = btn('reload', W.reload, { main: true });
    } else if (phase === 'holding') {
      tone = 'armed'; head = esc(KINDS[f.kind].holding(f));
      if (f.kind === 'reverse-order') acts = btn('send-now', W.sendNow, { title: 'Send the held request as the page sent it, and let the fault go' });
    } else if (phase === 'deciding') {
      tone = 'wrong'; hue = 'coral';
      head = `${esc(who ?? 'A second press')} sent ${code(f.endpoint)} twice. Neither has reached your server.`;
      acts = btn('choose', W.sendFirst, { main: true, data: 'data-what="first"' }) + btn('choose', W.sendNeither, { data: 'data-what="drop"' });
    } else if (phase === 'judging') {
      const what = f.kind === 'fail-once' ? `${code(f.endpoint)} failed with ${failedAs(f)}` : f.kind === 'slow' ? `${code(f.endpoint)} was sent ${f.delayMs / 1000} s late` : f.kind === 'reverse-order' ? `The second ${code(f.endpoint)} answered before the first` : `${code(f.endpoint)} was sent once`;
      head = `<i class="dot live"></i>${what}.`;
      sub = this.#seen?.busy ? 'Something is still busy. Looking again in 2.5 s…' : 'Watching the page…';
    } else if (this.#verdict) {
      const v = this.#verdict;
      tone = v.tone; hue = v.tone === 'wrong' ? 'coral' : v.tone === 'ok' ? 'mint' : 'butter';
      head = esc(v.title);
      sub = this.#copy ? `<textarea readonly aria-label="The issue, to copy">${esc(this.#copy)}</textarea>` : this.#note && this.#note !== 'copied' ? esc(this.#note) : `${esc(v.detail)} <span class="live">${v.live}</span>`;
      const busy = phase === 'saving', more = this.#picks.length > 1 || this.#tested.size > 0;
      const save = f.trigger && !this.#saved ? btn('probe', W.saveProbe, { off: busy, title: 'Keep it in .state/fault/plan.json, for sm fault run to try again (S)' }) : '';
      if (v.tone === 'ok') acts = (more ? btn('next', `${W.next} →`, { main: true, title: 'The next request worth trying (N)' }) : '') + (v.retried ? btn('again', W.again, { title: 'Fail it four times in a row, past the app’s own second tries' }) : '') + save;
      else acts = btn('copy', this.#note === 'copied' ? `${W.copied} ✓` : W.copy, { main: true, cls: this.#note === 'copied' ? 'done' : '', title: 'The verdict as Markdown, on your clipboard (C)' }) + save + btn('agent', W.agent, { off: busy, title: 'Leave it as a note your agent reads with plumber fix --notes (A)' });
    }
    this.#bar.dataset.tone = tone; this.#bar.dataset.phase = phase;
    this.#bar.setAttribute('role', tone === 'wrong' ? 'alert' : 'status');
    this.#bar.innerHTML = faultBar({ hue, head, sub, acts });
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
    const phase = this.#phase, bar = this.#bar.getBoundingClientRect();
    const put = (el, x, y) => { const v = `${Math.round(x)}px ${Math.round(y)}px`; if (el.dataset.at !== v) { el.dataset.at = v; el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`; } };
    if (phase === 'suggesting') {
      const pick = this.#picks[this.#at], box = onScreen(this.#target(pick));
      if (pick) {
        const w = this.#strip.offsetWidth, h = this.#strip.offsetHeight;
        // beside the control, 8px under it (over it when there is no room), never on it; with no control on screen, under the bar
        let x = box ? box.left : bar.left + bar.width / 2 - w / 2, y = box ? box.bottom + 8 : bar.bottom + 8, flipped = false;
        if (box && y + h + 30 > innerHeight) { y = box.top - h - 8; flipped = true; }
        x = Math.max(12, Math.min(x, innerWidth - w - 12));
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
    if (phase === 'browsing') put(this.#pop, innerWidth / 2, this.#bar.dataset.at === 'bottom' ? Math.max(12, bar.top - 8 - this.#pop.offsetHeight) : bar.bottom + 8);
  }
  // the bar never sits on the page's own controls: with something to press under it, it goes to the bottom
  #dodge() {
    if (this.#bar.dataset.dodged === this.#phase) return;
    if (this.#phase !== 'suggesting' && this.#phase !== 'armed') return;
    this.#bar.dataset.dodged = this.#phase;
    const was = this.#bar.dataset.at; delete this.#bar.dataset.at;
    const b = this.#bar.getBoundingClientRect();
    const under = [0.2, 0.5, 0.8].flatMap((t) => document.elementsFromPoint(b.left + b.width * t, b.top + b.height / 2)).some((el) => !el.closest('plumb-overlay') && el.matches('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="menuitem"]'));
    if (under || (was === 'bottom' && this.#phase !== 'suggesting')) this.#bar.dataset.at = 'bottom';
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
