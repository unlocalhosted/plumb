// The design site's page for breaking a request (overlay/src/faults.js; docs/research/plumber-fault-ux.md). The question
// the part answers: "what breaks on this page when a request goes wrong?" It is drawn with the overlay's own pieces: the
// bar, the strip, the marks and the list are the markup and the styles the product uses, laid out on a sheet instead
// of over a page. Each state is on a realistic piece of someone's app, by day and by night.
import { LANGUAGE_CSS } from '../../../overlay/src/language.js';
import { TABS_CSS, close, tabs } from '../../../overlay/src/surface.js';
import { FAULTS_CSS, faultArmed, faultBar, faultButton, faultStrip, faultToy, faultWhy } from '../../../overlay/src/fault-pieces.js';

const code = (t) => `<code>${t}</code>`;
// someone's tasks screen, in its own look: what plumber is held over
const app = ({ add = 'New task', addState = '', error = '', rows = ['Renew the domain', 'Send the Q3 invoice', 'Book the venue'], marks = '' }) => `
  <div class="site">
    <div class="top"><h3>Tasks</h3><span class="who">Priya · 3 open</span></div>
    <ul>${rows.map((r) => `<li><i></i>${r}</li>`).join('')}</ul>
    ${error ? `<p class="err">${error}</p>` : ''}
    <div class="acts"><span class="hold"><button class="go ${addState}" type="button" tabindex="-1">${add}</button>${marks}</span><button class="quiet" type="button" tabindex="-1">Refresh</button><button class="quiet" type="button" tabindex="-1">Archive done</button></div>
  </div>`;
// while a request is chosen the bar is Break it's, tabs and all; from armed on it is the one thing in hand
const bar = (tone, parts) => `<div class="fl-bar" data-tone="${tone}">${faultBar({ ...parts, line: `${tabs('break')}${close()}` })}</div>`;
const hand = (tone, parts) => `<div class="fl-bar" data-hand data-tone="${tone}">${faultBar({ ...parts, end: /let-go/.test(parts.acts ?? '') ? '' : close() })}</div>`;
const live = '<span class="live">Live, 1 run</span>';
const KEY = 'POST /graphql CreateOneTask';

// each state: its name, what it is for, and the pieces as the product draws them
const STATES = [
  ['Suggested', 'Alt+R. Up to three requests worth breaking, each marked on the control that sends it. The strip sits beside the first, with the fault to try lit. Enter arms it. It is one of Break it’s stops, so the bar is the one every tab has.',
    () => bar('paper', { head: '“New task” turns off while it saves. Check it comes back when the save fails.', sub: code(KEY),
      acts: `${faultButton('prev', '‹', { cls: 'step' })}<span class="count">1/3</span>${faultButton('next', '›', { cls: 'step' })}${faultButton('all', 'All (38)')}${faultButton('record', 'Record')}` }),
    () => app({ marks: `<span class="fl-pin" data-on>1</span><div class="fl-strip">${faultStrip(['fail-once', 'slow', 'double-trigger'], 'fail-once')}</div><div class="fl-why">${faultWhy('fail-once', KEY, '“New task”')}</div>` }), 'tall'],
  ['Armed', 'The strip and the marks go. The control gets a ring and the bar says what will happen, for as long as it will. It stays while you walk to the control: open a menu, change a view. Esc is your page’s key first (it closes your menu, not the fault), so the way out is on the bar: Let go.',
    () => hand('armed', { head: faultArmed('fail-once', '“New task”', { times: 1, status: 500, endpoint: KEY }), sub: `${code(KEY)} · Not sent to your server`, acts: faultButton('let-go', 'Let go') }),
    () => app({ marks: '<span class="fl-ring"></span>' })],
  ['Watching', 'The fault has fired. The bar names the request and what it was given, and watches until the page is quiet: nothing out, nothing new for a second and a half. An app that waits and tries again is given the time to; the verdict comes once and does not change.',
    () => hand('paper', { head: `<i class="dot live"></i>${code(KEY)} failed with a 500.`, sub: 'Watching… (the app is retrying)', acts: faultButton('judge', 'Judge now') }),
    () => app({ add: 'Saving…', addState: 'busy' })],
  ['A bug you can see', 'Coral is only ever "this is wrong": the button never came back. A toast that said so and left the button off is the same bug, with the toast quoted. Copy issue is the one thing to press, and only coral has it.',
    () => hand('wrong', { hue: 'coral', head: '“New task” stayed disabled (“Saving…”)', sub: `After a 500 on ${KEY} (not sent). No error showed. ${live}`,
      acts: `${faultButton('copy', 'Copy issue', { main: true })}${faultButton('probe', 'Save probe')}${faultButton('agent', 'For agent')}` }),
    () => app({ add: 'Saving…', addState: 'busy', marks: '<span class="fl-ring" data-tone="stuck"></span>' })],
  ['Worth a look', 'Butter: nothing is stuck, and nothing on screen said the save failed either. There is nothing to file yet, so the one thing to press is the same fault once more.',
    () => hand('advice', { head: 'Nothing on screen said it failed', sub: `${KEY} got a 500. “New task” came back with no message. ${live}`,
      acts: `${faultButton('retry', 'Try again', { main: true })}${faultButton('probe', 'Save probe')}` }),
    () => app({})],
  ['Handled', 'Mint: the app tried again by itself and got through, or it said so on the page. Not a bug, and the next suggestion is one press away.',
    () => hand('ok', { hue: 'mint', head: 'Handled: the app retried', sub: `${KEY} was sent again after 1 failure and answered 200. ${live}`,
      acts: `${faultButton('next', 'Next →', { main: true })}${faultButton('again', 'Fail 4 in a row')}${faultButton('probe', 'Save probe')}` }),
    () => app({ rows: ['Renew the domain', 'Send the Q3 invoice', 'Book the venue', 'Untitled'] })],
  ['Sent twice', 'A button pressed twice sent its request twice. Neither has left the page until you say which; Esc sends neither.',
    () => hand('wrong', { hue: 'coral', head: `“Archive done” sent ${code('POST /graphql ArchiveTasks')} twice. Neither has reached your server.`,
      acts: `${faultButton('choose', 'Send first only', { main: true })}${faultButton('choose', 'Send neither')}` }),
    () => app({})],
  ['Recording', 'A second job of the same bar, entered on purpose: each answer the page reads is kept, with secrets taken out, for sm fault to replay with no backend.',
    () => bar('paper', { head: '<i class="dot" data-on></i>Recording · 24 answers', sub: 'Use the page. Up to five answers are kept for each request.',
      acts: `${faultButton('keep', 'Save plan', { main: true })}${faultButton('stop', 'Stop')}${faultButton('back', 'Back')}` }),
    () => app({})],
];

// a GraphQL app's requests, as the list shows them: by operation, in three groups, a row opened in place
const OPS = { changes: [['CreateOneTask', 'from “New task” · 180 ms'], ['UpdateOneTask', 'from “Title” · ×2 · 95 ms'], ['DeleteManyTasks', 'from “Delete” · 120 ms']],
  twice: [['FindManyTasks', '×6 · 210 ms'], ['AggregateTasks', '×9 · 64 ms']], reads: [['FindOneWorkspaceMember', '62 ms'], ['FindManyAttachments', '88 ms'], ['FindOneTask', '71 ms']] };
const list = () => {
  const row = ([op, from], open) => {
    const line = `<button class="row" type="button" tabindex="-1"><span class="gql">GQL</span><code>${op}</code><span class="from">${from}</span></button>`;
    return open ? `<div class="open">${line}<div class="kinds">${faultStrip(['fail-once', 'slow', 'double-trigger'], null)}</div></div>` : line;
  };
  return `<section class="fl-pop"><input type="text" tabindex="-1" placeholder="Filter 38 requests by name, path or button…"><div class="rows">
    <button class="row" type="button" tabindex="-1"><span>Whatever your next press saves</span><span class="from">arm, then walk to it</span></button>
    <h3>Changes data (3)</h3>${OPS.changes.map((o, i) => row(o, i === 1)).join('')}
    <h3>Asked for more than once (2)</h3>${OPS.twice.map((o) => row(o)).join('')}
    <h3>Other reads (33)</h3>${OPS.reads.map((o) => row(o)).join('')}<button class="more" type="button" tabindex="-1">Show 30 more</button></div></section>`;
};

export function mount(host, root, css) {
  const desk = (scheme, body, cls = '') => `<div class="desk pl-${scheme} ${cls}" data-scheme="${scheme}">${body}</div>`;
  const both = (body, cls) => `<div class="pair">${desk('light', body, cls)}${desk('dark', body, cls)}</div>`;
  root.innerHTML = `<style>${css}${LANGUAGE_CSS}${TABS_CSS}${FAULTS_CSS}
    :host { display: block; font-family: var(--pl-sans); color: var(--pl-ink); }
    .scene { margin: 0 0 56px; } .scene > h2 { margin: 0 0 4px; } .scene > p { margin: 0 0 16px; max-width: 680px; }
    .pair { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .desk { display: grid; justify-items: center; align-content: start; gap: 22px; padding: 22px 16px 28px; border-radius: 22px; background: #f3f2ee; min-width: 0; }
    .desk.pl-dark { background: #121214; }
    .desk.tall { padding-bottom: 124px; }
    .desk { overflow: clip; }
    /* on the sheet the pieces sit in the flow, where over a page they are held above it */
    .desk :is(.fl-bar, .fl-strip, .fl-why, .fl-pop, .fl-pin, .fl-ring) { animation: none; }
    .desk .fl-bar, .desk .fl-pop { position: static; translate: none; max-width: 100%; min-width: 0; }
    .desk .fl-bar { width: min(720px, 100%); } .desk .fl-bar .say { flex: 1 1 220px; }
    .desk .fl-bar :is(.words, .line) { flex-wrap: wrap; }
    .desk .fl-pop { max-height: none; }
    .desk .hold { position: relative; display: inline-flex; }
    .desk .fl-strip { position: absolute; inset: calc(100% + 8px) auto auto 0; width: max-content; max-width: min(440px, 70vw); height: auto; flex-wrap: wrap; }
    .desk .fl-why { position: absolute; inset: calc(100% + 54px) auto auto 0; width: min(300px, 78vw); }
    .desk .fl-pin { position: absolute; inset: -11px -11px auto auto; cursor: default; }
    .desk .fl-ring { position: absolute; inset: -4px; border-radius: 12px; }
    .pl-dark :is(.fl-bar, .fl-strip, .fl-pop) { --fl-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.6), 0 2px 6px -2px rgb(0 0 0 / 0.4); }

    /* ── someone's app, its own look ── */
    .site { width: 380px; max-width: 100%; box-sizing: border-box; padding: 20px 20px 18px; min-width: 0; border-radius: 14px; background: #fff; color: #101828; font: 400 15px/1.5 system-ui, -apple-system, sans-serif;
      box-shadow: 0 1px 2px rgb(16 24 40 / .06), 0 10px 30px -16px rgb(16 24 40 / .25); }
    .site .top { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 8px; }
    .desk .site h3 { margin: 0; font: 650 18px/1.3 system-ui, sans-serif; color: inherit; }
    .site .who { font-size: 13px; color: #667085; }
    .site ul { list-style: none; margin: 0 0 14px; padding: 0; }
    .site li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid #f2f4f7; font-size: 14.5px; }
    .site li i { width: 15px; height: 15px; border-radius: 5px; box-shadow: inset 0 0 0 1.5px #d0d5dd; flex: none; }
    .site .err { margin: 0 0 12px; font-size: 13.5px; color: #b42318; }
    .site .acts { display: flex; flex-wrap: wrap; gap: 8px; }
    .site button { height: 34px; padding: 0 13px; border: 0; border-radius: 8px; font: 600 13.5px/1 system-ui, sans-serif; }
    .site .go { background: #4f46e5; color: #fff; } .site .go.busy { opacity: .5; }
    .site .quiet { background: #f2f4f7; color: #344054; }
    .pl-dark .site { background: #1c1c21; color: #f2f4f7; box-shadow: 0 10px 30px -16px rgb(0 0 0 / .7); }
    .pl-dark .site .who { color: #98a2b3; } .pl-dark .site li { border-color: #2a2a31; } .pl-dark .site li i { box-shadow: inset 0 0 0 1.5px #475467; }
    .pl-dark .site .quiet { background: #2a2a31; color: #e4e7ec; } .pl-dark .site .go { background: #6366f1; } .pl-dark .site .err { color: #fda29b; }

    .sizes { display: flex; flex-wrap: wrap; align-items: end; gap: 28px; padding: 26px; border-radius: 22px; background: var(--pl-paper-2); }
    .sizes figure { display: grid; justify-items: center; gap: 8px; margin: 0; } .sizes figcaption { font: 600 12.5px/1 var(--pl-sans); color: var(--pl-ink-2); }
    .sizes .trio { display: flex; align-items: end; gap: 14px; }
    .ways { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 16px; }
    .way { padding: 18px; border-radius: 20px; background: var(--pl-paper-2); }
    .way b { display: block; font: var(--pl-round-w, 700) 17px/22px var(--pl-round); } .way p { margin: 6px 0 0; font: 500 14px/21px var(--pl-sans); color: var(--pl-ink-2); }
    .way[data-picked] { background: var(--pl-pink-face); color: var(--pl-pink-ink); } .way[data-picked] p { color: var(--pl-pink-ink); }
    .rules { margin: 0; padding: 0 0 0 20px; max-width: 680px; font: 500 15.5px/25px var(--pl-sans); color: var(--pl-ink-2); } .rules b { color: var(--pl-ink); font-weight: 650; }
  </style>
  <section class="scene"><h2>One question</h2><p>What breaks on this page when a request goes wrong? Everything on these pieces is about that. Recording a page’s answers is a second job, and it is a second state of the same bar, never stacked under the first.</p>
    <ol class="rules">
      <li><b>Plumber picks; you don’t search a list.</b> Up to three requests, each with the fault most likely to show something and one sentence saying why. Every request is one click away, behind All.</li>
      <li><b>The choice is beside the control.</b> A small strip under the button that sends the request, never over it. The bar says what and why; the control is where you decide.</li>
      <li><b>A fault is aimed.</b> At one request by name (a GraphQL operation, not its address), at what one control’s next press sends, or both. Press twice is only offered where a request changes data.</li>
      <li><b>The verdict is a colour and a sentence.</b> Coral is a bug you can see. Butter is worth a look. Mint is handled, which includes an app that tried again and got through. It is one run in a live page, and it says so.</li>
      <li><b>One loud thing.</b> The fault in hand is the only pink. The bar is paper like the fix bar; the toy’s colour says what happened, and the one pink button is what to do next.</li>
    </ol></section>
  <section class="scene"><h2>The toy</h2><p>A pipe with a drop falling from it. Butter while it waits, coral when it found a bug, mint and dry again when the page handled it. One body; the drop is the only second thing. Checked at 44, 24 and 16.</p>
    <div class="sizes">${['butter', 'coral', 'mint'].map((h) => `<figure><div class="trio">${[44, 24, 16].map((s) => faultToy(h).replace('<svg ', `<svg width="${s}" height="${s}" `)).join('')}</div><figcaption>${h === 'butter' ? 'waiting, or worth a look' : h === 'coral' ? 'a bug' : 'handled'}</figcaption></figure>`).join('')}</div></section>
  <section class="scene"><h2>Three ways it could have gone</h2><p>They differ in kind: where you choose, and where the answer comes back.</p>
    <div class="ways">
      <div class="way"><b>A · A card in the corner</b><p>Suggestions in a card at the bottom right, the answer in a pill at the top. The choice is far from the button, and the eye jumps corner to corner when a fault is armed.</p></div>
      <div class="way"><b>B · In the states row</b><p>Fault chips inside the row that shows a component’s states. That row answers another question (what can this look like?), and two jobs in one row is how a surface turns to noise.</p></div>
      <div class="way" data-picked><b>C · A strip on the control, one bar</b><p>Picked. It is how the fix bar and the token pickers already work: the bar says what, the element is where you decide, and the same bar carries every state after it.</p></div>
    </div></section>
  ${STATES.map(([name, note, top, page, cls]) => `<section class="scene"><h2>${name}</h2><p>${note}</p>${both(`${top()}${page()}`, cls)}</section>`).join('')}
  <section class="scene"><h2>Every request, on purpose</h2><p>A page that sends forty requests does not get a list of forty. All opens it: by operation, in three groups, and a row opens in place to its faults. The first row is for a control you have not pressed yet, or one inside a menu: arm it, then walk to it.</p>${both(list())}</section>`;
}
