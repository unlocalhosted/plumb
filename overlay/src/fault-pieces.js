/* ─────────────────────────────────────────────────────────
 * FAULT PIECES · React Plumber (overlay/src/faults.js draws with these; so does the design site's page, /design/faults)
 *
 * What breaking a request looks like and says: the styles, the toy, the four faults' glyphs and words, and the bar and
 * the strip as markup. Nothing here touches a page or the dev server, so the design site can draw every state with the
 * product's own pieces.
 * ───────────────────────────────────────────────────────── */
import { esc } from './choices.js';
import { failedAs } from './fault-oracle.js';

// The dock's glyph: a pipe with a piece out of it
export const FAULTS_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4.2h3.9L4.2 7.8H1zM7.8 4.2H11v3.6H7.1z" fill="currentColor"/></svg>';
// The toy: one pipe, solid, with a flange at each end. A drop falls from it while a fault waits or found something;
// handled, the pipe is whole and dry. One body in one hue: the drop is the only second thing.
const PIPE = 'M2 6a1.5 1.5 0 0 1 1.5-1.5h1.8A1.5 1.5 0 0 1 6.8 6v.5h10.4V6a1.5 1.5 0 0 1 1.5-1.5h1.8A1.5 1.5 0 0 1 22 6v8.5a1.5 1.5 0 0 1-1.5 1.5h-1.8a1.5 1.5 0 0 1-1.5-1.5V14H6.8v.5A1.5 1.5 0 0 1 5.3 16H3.5A1.5 1.5 0 0 1 2 14.5z';
const DROP = 'M12 16.4c1.3 1.7 2 2.8 2 3.6a2 2 0 0 1-4 0c0-.8.7-1.9 2-3.6z';
export const faultToy = (tone = 'butter') => `<svg class="fl-toy" data-hue="${tone}" viewBox="0 0 24 24" aria-hidden="true"><path class="body" d="${PIPE}"/>${tone === 'mint' ? '' : `<path class="body drop" d="${DROP}"/>`}</svg>`;
// The four faults as glyphs: ink, the pen's 1px line (a row in a picker takes glyphs, not toys). Each acts its fault
// out when its chip is pointed at or in hand
export const GLYPH = {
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
  /* like the fix bar: paper in every state. What happened is told by the toy's hue (butter armed or unsure, coral wrong,
     mint handled), not by painting the bar; the sentence with the evidence is one hover away (visual-language, "Words
     with pictures") */
  .fl-bar .say .sub { display: none; }
  .fl-bar:is(:hover, :focus-within) .say .sub { display: block; }
  /* the sentence for a fault in the strip comes with the pointer, like every other word */
  .fl-strip:not(:hover) + .fl-why { display: none; }
  /* at rest: the toy, one sentence, the one action. The quieter actions and the key cap come with the pointer */
  .fl-bar .acts > .fl-b:not(.main), .fl-bar > .fl-k, .fl-bar .acts > .fl-k { display: none; }
  .fl-bar:is(:hover, :focus-within) .acts > .fl-b:not(.main), .fl-bar:is(:hover, :focus-within) > .fl-k, .fl-bar:is(:hover, :focus-within) .acts > .fl-k { display: inline-flex; }
  .fl-bar .fl-toy { width: 24px; height: 24px; flex: none; }
  .fl-toy .body { fill: var(--pl-butter); }
  .fl-toy[data-hue="coral"] .body { fill: var(--pl-coral); } .fl-toy[data-hue="mint"] .body { fill: var(--pl-mint); }
  .fl-bar .say { display: grid; gap: 1px; min-width: 0; flex: 1; }
  .fl-bar .head { font: var(--pl-round-w, 700) 14px/19px var(--pl-round); text-wrap: balance; }
  .fl-bar .sub { font: 500 12.5px/17px var(--pl-sans); text-wrap: pretty; font-variant-numeric: tabular-nums; }
  .fl-bar .sub { color: var(--pl-ink-2); }
  .fl-bar .live { white-space: nowrap; margin-inline-start: 6px; padding: 0 6px; border-radius: 6px; background: var(--pl-paper-2); color: var(--pl-ink-2); font-weight: 600; }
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
  .fl-b.main { height: 30px; font-size: 14px; background: var(--pl-pink-block); color: var(--pl-pink-block-on); }
  .fl-b.main:hover { background: var(--pl-action-bg-hover); }
  .fl-b.done { background: var(--pl-mint-soft); color: var(--pl-mint-ink); }
  .fl-b.step { padding: 0; width: 24px; justify-content: center; }
  .fl-bar .count { min-width: 30px; text-align: center; color: var(--pl-ink-2); font: 600 12.5px/1 var(--pl-sans); font-variant-numeric: tabular-nums; }
  .fl-k { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 5px; background: color-mix(in oklab, currentColor 13%, transparent);
    font: 600 10.5px/1 var(--pl-sans); }
  .fl-bar > .fl-k { margin-inline: 2px 4px; flex: none; }
  button.fl-k { all: unset; position: relative; display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 5px; background: color-mix(in oklab, currentColor 13%, transparent);
    font: 600 10.5px/1 var(--pl-sans); cursor: pointer; transition: background-color 120ms var(--pl-ease-out); }
  button.fl-k::after { content: ''; position: absolute; inset: -7px -5px; }
  button.fl-k:hover { background: color-mix(in oklab, currentColor 24%, transparent); }
  button.fl-k:focus-visible { outline: 2px solid var(--pl-sky); outline-offset: 2px; }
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
  /* in the strip only the fault in hand carries its word; the others are their toy, and say their word when pointed at */
  .fl-strip .fl-chip:not([data-hand]) { width: 30px; padding: 0; justify-content: center; font-size: 0; gap: 0; }
  .fl-strip .fl-chip:not([data-hand]):is(:hover, :focus-visible) { width: auto; padding: 0 9px; font-size: 13px; gap: 6px; }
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
  copy: 'Copy issue', copied: 'Copied', saveProbe: 'Save probe', agent: 'For agent', next: 'Next', again: 'Fail 4 in a row', tryAgain: 'Try again',
  letGo: 'Let go', letGoSays: 'Take the fault away: nothing is failed, and anything held is sent as the page sent it',
  watching: 'Watching the page…', retrying: 'Watching… (the app is retrying)', stillBusy: 'Something is still busy. Watching 6 s more, in case the app tries again…', quietWait: 'No message yet. Watching 6 s more, in case the app tries again…', judgeNow: 'Judge now',
  sendFirst: 'Send first only', sendNeither: 'Send neither', sendNow: 'Send it now',
  anyPress: 'Whatever your next press saves',
};
// The four faults: the chip, the sentence under the strip, and the bar while it is armed and while it holds.
// `e` is the request's name in code; `who` the control's name in quotes, when the fault waits for its press
export const KINDS = {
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
export const code = (text) => `<code>${esc(text)}</code>`;
// The pieces as markup, the same for the page and for the design site's sheet of them (web/design/parts/faults.js)
// The way out, on the bar itself: Esc belongs to the page first while a fault is armed, so the bar never depends on it
const ESC_CAP = '<button class="fl-k" type="button" data-do="let-go" title="Take this away (Esc, when focus is here or the page has no use for it)" aria-label="Take this away">Esc</button>';
export const faultButton = (act, label, { main = false, title = '', off = false, cls = '', data = '' } = {}) => `<button class="fl-b${main ? ' main' : ''}${cls ? ` ${cls}` : ''}" type="button" data-do="${act}" ${data} ${title ? `title="${esc(title)}"` : ''} ${off ? 'disabled' : ''}>${label}</button>`;
export const faultBar = ({ hue = 'butter', head = '', sub = '', acts = '' }) => `${faultToy(hue)}<div class="say"><b class="head">${head}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}${ESC_CAP}`;
export const faultStrip = (kinds, hand) => kinds.map((k) => `<button class="fl-chip" type="button" data-kind="${k}" ${k === hand ? 'data-hand aria-current="true"' : ''}>${GLYPH[k]}${KINDS[k].label}${k === hand ? '<kbd class="fl-k">↵</kbd>' : ''}</button>`).join('');
export const faultWhy = (kind, key, who) => { const text = esc(KINDS[kind].why(key ?? '', who)); return key ? text.replace(esc(key), code(key)) : text; };
export const faultArmed = (kind, who, f) => KINDS[kind].armed(who, f);
