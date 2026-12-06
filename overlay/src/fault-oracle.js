/* ─────────────────────────────────────────────────────────
 * FAULT ORACLE · React Plumber (docs/research/plumber-fault-ux.md, sections 7 and 8)
 *
 * After a fault has fired, was what the page did a bug? The mark used to say only what plumber had done ("failed with
 * a 500") while a button sat stuck beside it. This reads the page the way `sm fault` does (its detectors, ../sm
 * src/fault/probe.mjs and oracle.mjs) and gives one verdict in plain words:
 *
 *   wrong    a bug the person can see: a control left stuck, nothing said, an older answer over a newer one
 *   advice   worth a look, or not possible to tell: a failure the page changed after and told nobody about
 *   ok       handled: the person was told (an alert, a status, a toast, words that say it failed), the app tried
 *            again and got through, the newer answer stayed. A page that only changed has not handled anything
 *
 * It is one run on a page that has been used, with no clean run beside it to compare with, so every verdict is a
 * sighting ("Live, 1 run"); `sm fault run` is what confirms one.
 *
 *   snapshot()                 what a person would see and could press right now
 *   alertsNow()                only what the page is saying in an alert, a status or a toast right now
 *   failureWords(node)         a piece the page just added, when its words say something failed
 *   judge(fault, seen)         the verdict: { tone, id, rule, title, detail, happened, expected, symptom, stuck }
 *   issue(verdict, about)      the verdict as Markdown for an issue, with nothing secret in it
 * ───────────────────────────────────────────────────────── */
import { said } from './fault-rank.js';

const BUSY_WORDS = /^(?:loading|saving|adding|deleting|removing|submitting|updating|creating|sending|uploading|processing|working|please wait)\b|(?:…|\.\.\.)$/i;
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const visible = (el) => { const box = el.getBoundingClientRect(), style = getComputedStyle(el); return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.opacity !== '0'; };
const mine = (el) => !!el.closest('plumb-overlay');

/** What a person would see and could press right now. The overlay's own pieces are in a shadow root and are not read. */
export function snapshot() {
  const busy = new Map();
  const add = (selector, why) => { for (const el of document.querySelectorAll(selector)) if (!busy.has(el) && !mine(el) && visible(el)) busy.set(el, { el, why, text: flat(el.textContent).slice(0, 60) }); };
  add('[aria-busy="true"]', 'aria-busy');
  add('[role="progressbar"], progress', 'progress');
  add('[data-loading="true"], [data-state="loading"], .animate-spin, .spinner, svg[class*="spin"]', 'spinner');
  add('button:disabled, input[type="submit"]:disabled, fieldset:disabled, [role="button"][aria-disabled="true"], button[aria-disabled="true"]', 'disabled');
  return { text: document.body ? flat(document.body.innerText) : '', busy, alerts: alertsNow(), at: performance.now() };
}
const ALERTS = '[role="alert"], [role="status"], [aria-live="assertive"], [aria-live="polite"], [data-sonner-toast], [class*="toast" i], [class*="snackbar" i]';
/** What the page is saying right now in an alert, a status or a toast. Cheap enough to ask ten times a second. */
export function alertsNow() {
  return [...new Set([...document.querySelectorAll(ALERTS)].filter((el) => !mine(el) && visible(el)).map((el) => flat(el.textContent)).filter((text) => text && text.length <= 300))];
}
const FAILED = /\b(?:fail(?:ed|ure)?|errors?|couldn[’']t|could not|unable to|not successful|went wrong|try again|status code|timed out|not saved|offline)\b/i;
/**
 * A piece the page just added, when it is short and its words say something failed: a toast drawn with no role and
 * no class to know it by. Its words, or null. Plumber's own pieces are never read.
 * @param {Node} node
 */
export function failureWords(node) {
  if (!(node instanceof HTMLElement) || mine(node) || node.localName === 'script' || node.localName === 'style') return null;
  const text = flat(node.textContent);
  return text.length >= 4 && text.length <= 200 && FAILED.test(text) ? text : null;
}

/**
 * Words on the page now that say something failed and were not there before: an error written into a piece the page
 * already had (no new node, no role). The words around the first one, cut at whole words; null when there are none.
 * @param {string | undefined} before @param {string | undefined} after
 */
export function newlySaid(before, after) {
  if (typeof before !== 'string' || typeof after !== 'string' || before === after) return null;
  for (const m of after.matchAll(new RegExp(FAILED.source, 'gi'))) {
    const from = Math.max(0, m.index - 30), bit = after.slice(from, m.index + m[0].length + 30);
    if (before.includes(bit)) continue;
    return bit.replace(from > 0 ? /^\S*\s/ : /^/, '').replace(m.index + m[0].length + 30 < after.length ? /\s\S*$/ : /$/, '').trim();
  }
  return null;
}

/** Every word or number an answer carries, as the page would print it (sm's `leaves`). */
function leaves(value, into = new Set()) {
  if (typeof value === 'string' || typeof value === 'number') { const text = String(value); if (text.length >= 3 && text.length <= 120 && !/^(?:https?:|[0-9a-f-]{20,}$|\d{4}-\d\d-\d\dT)/i.test(text)) into.add(text); }
  else if (Array.isArray(value)) for (const v of value) leaves(v, into);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) leaves(v, into);
  return into;
}
const wordsIn = (text) => { if (typeof text !== 'string') return null; try { return leaves(JSON.parse(text)); } catch { return leaves(text.split(/\n+/).map(flat)); } };

const HOW = { 'fail-once': 'failed', slow: 'answered late', 'reverse-order': 'answered out of order', 'double-trigger': 'pressed twice' };
const RULE = { crash: 'sm/runtime-crash', duplicate: 'sm/runtime-duplicate-mutation', stale: 'sm/runtime-stale-view', stuck: 'sm/runtime-stuck-busy', unheard: 'sm/runtime-unhandled-failure', uncaught: 'sm/runtime-unhandled-failure' };
/** How the request was failed, in a few words: "a 500", "a dead connection", "a GraphQL error (200)". */
export const failedAs = (f) => (f.transport === 'abort' || f.xhr ? 'a dead connection' : f.format === 'graphql' ? 'a GraphQL error (200)' : `a ${f.status}`);

/**
 * @param {object} fault what overlay/early.js fired: { kind, endpoint, label, result: { code }, status, transport, delayMs, times, answers }
 * @param {{ t0: object, end: object, busyAt?: object | null, mid?: object | null, errors: string[], rejections: string[], retries: number[], settled: boolean, chose?: string | null }} seen
 */
export function judge(fault, seen) {
  const who = said(fault.label), key = fault.endpoint, how = failedAs(fault), code = fault.result?.code;
  const make = (tone, id, title, detail, more = {}) => ({ tone, id, rule: RULE[id] ?? null, title, detail, kind: fault.kind, endpoint: key, live: 'Live, 1 run', ...more });
  // what the page said about it: an alert still up at the end, or one shown while the page was watched and gone again
  const newAlerts = [...new Set([...(seen.end?.alerts ?? []).filter((a) => !(seen.t0?.alerts ?? []).includes(a)), ...(seen.said ?? [])])];
  if (seen.errors.length) {
    return make('wrong', 'crash', 'The page threw an error nothing caught', `With ${key} ${HOW[fault.kind]}: ${seen.errors[0].slice(0, 120)}`,
      { happened: `With \`${key}\` ${HOW[fault.kind]}, the page threw an error nothing caught: \`${seen.errors[0].slice(0, 120)}\`.`, expected: 'The page handles this case where the answer is read, and shows a failed or still-loading state.', symptom: 'an uncaught error in the console', console: seen.errors[0] });
  }

  if (fault.kind === 'double-trigger') {
    if (code === 'twice') {
      const did = seen.chose === 'drop' ? 'Neither was sent' : 'The first was sent, the second was stopped';
      return make('wrong', 'duplicate', `${who} sent ${key} twice`, `${did}.`, { happened: `With the first \`${key}\` held before it left the page, a second press 50 ms later went through (${who} was still on) and sent the same request again. ${did} by React Plumber.`,
        expected: `${who} turns off while its request is out, or ignores a second press until the first has answered, so one request is sent.`, symptom: `the control stays on while it waits and sends \`${key}\` a second time` });
    }
    if (code === 'blocked') return make('ok', 'guarded', 'Guarded against a double press', `${who} turned itself off while it waited. ${key} was sent once.`);
    return make('ok', 'once', 'Pressed twice, sent once', `${who} took the second press and sent ${key} once.`);
  }

  if (fault.kind === 'reverse-order') {
    const older = wordsIn(fault.answers?.first), newer = wordsIn(fault.answers?.second);
    const onlyNew = older && newer ? [...newer].filter((t) => !older.has(t)) : [], onlyOld = older && newer ? [...older].filter((t) => !newer.has(t)) : [];
    if (!onlyNew.length || !onlyOld.length) return make('advice', 'same-words', 'Can’t tell: both answers had the same words', 'Try it where the two requests ask for different things: another filter, tab or item.');
    const mid = seen.mid?.text ?? '', end = seen.end?.text ?? '';
    const shown = onlyNew.filter((t) => mid.includes(t)), back = onlyOld.find((t) => end.includes(t) && !mid.includes(t));
    if (shown.length && shown.every((t) => !end.includes(t)) && back) {
      return make('wrong', 'stale', 'An older answer replaced newer data', `The page showed “${shown[0].slice(0, 40)}”, then went back to “${back.slice(0, 40)}”.`,
        { happened: `Two \`${key}\` requests were out at once. The newer one answered first and the page showed "${shown[0].slice(0, 40)}"; when the older answer arrived the page went back to "${back.slice(0, 40)}".`,
          expected: 'An answer that is no longer the latest is ignored.', symptom: 'the older answer is on screen after the newer one' });
    }
    if (shown.length && onlyOld.some((t) => end.includes(t))) return make('ok', 'both', 'Kept both answers', `Both answers to ${key} stayed on screen.`);
    return make('ok', 'newer', 'Kept the newer answer', shown.length ? `The late answer was ignored. “${shown[0].slice(0, 40)}” stayed on screen.` : `The late answer to ${key} changed nothing on screen.`);
  }

  if (fault.kind === 'slow') {
    const secs = `${fault.delayMs / 1000} s`;
    const before = seen.t0, during = seen.busyAt;
    const waited = !!during && ([...during.busy.keys()].some((el) => !before?.busy.has(el)) || during.text !== before?.text || during.alerts.some((a) => !before?.alerts.includes(a)));
    if (!waited) {
      return make('advice', 'no-loading', `Nothing showed it was waiting for ${secs}`, fault.label ? `${who} stayed on and nothing on the page changed while ${key} was out.` : `Nothing on the page changed while ${key} was out.`,
        { happened: `With \`${key}\` answered ${secs} late, nothing on the page showed it was waiting${fault.label ? `: ${who} stayed on and its words did not change` : ''}.`, expected: 'The page shows that it is waiting (the control turns off, or a spinner shows) until the answer arrives.', symptom: 'no loading state while the request is out' });
    }
    const busyNow = during ? [...during.busy.values()].find((b) => !before?.busy.has(b.el)) : null;
    return make('ok', 'waited', `Handled the ${secs} wait`, busyNow?.text ? `Showed “${busyNow.text.slice(0, 40)}” until the answer arrived.` : 'The page showed it was waiting until the answer arrived.');
  }

  // fail-once
  const failed = fault.failed ?? fault.times ?? 1, tries = failed > 1 ? `${failed} failures` : '1 failure';
  // an app that stopped trying before the fault was used up: it gave up, which is the thing to judge
  const gaveUp = fault.times > 1 && failed < fault.times ? ` The app stopped trying after ${failed}.` : '';
  const after = failed > 1 ? `${failed} failures of ${key} (${how.replace(/^a /, '')} each, none sent)` : `${how} on ${key} (not sent)`;
  const secs = Math.max(2.5, Math.round((seen.heldMs ?? 2500) / 500) / 2);
  if (seen.retries.some((s) => s >= 200 && s < 400)) {
    return make('ok', 'retried', 'Handled: the app retried', `${key} was sent again after ${tries} and answered ${seen.retries.find((s) => s >= 200 && s < 400)}.`, { retried: true });
  }
  const stuck = seen.end ? [...seen.end.busy.values()].find((b) => !seen.t0?.busy.has(b.el)) : null;
  const trigger = fault.control?.isConnected ? fault.control : null;
  const label = trigger ? flat(trigger.getAttribute('aria-label') || trigger.innerText) : '';
  const wordStuck = !stuck && trigger && BUSY_WORDS.test(label) && label !== flat(fault.label) ? { el: trigger, why: 'words', text: label } : null;
  const held = stuck ?? wordStuck;
  if (held && seen.held) {
    const isTrigger = held.el === trigger, name = isTrigger || !held.text ? who : said(held.text);
    const state = held.why === 'disabled' ? 'stayed disabled' : held.why === 'words' ? 'still says it is working' : 'kept spinning';
    const shown = held.text && (isTrigger || held.why === 'words') ? ` (“${held.text.replace(/[“”]/g, '’').slice(0, 30)}”)` : '';
    return make('wrong', 'stuck', held.why === 'disabled' || held.why === 'words' ? `${name} ${state}${shown}` : 'A spinner kept spinning after the failure',
      `After ${after}. ${newAlerts.length ? `The page said “${newAlerts[0].slice(0, 60)}”, and ${isTrigger ? 'the button' : 'it'} never came back.` : 'No error showed.'}`,
      { stuck: held.el, said: newAlerts[0] ?? null, happened: `After \`${key}\` was answered with ${how}${failed > 1 ? ` ${failed} times in a row` : ''} (it was not sent to the server), ${name} ${state}${shown ? ` on ${shown.trim().slice(1, -1)}` : ''} for ${secs} s with no request left to wait for.${gaveUp} ${newAlerts.length ? `The page said "${newAlerts[0].slice(0, 120)}", and the control was still off after it.` : 'No error message or alert appeared on the page.'}`,
        expected: `${name} comes back when the request fails, ${newAlerts.length ? 'so the person can try again' : 'and the page says the request failed'}.`, symptom: `${name} ${state} and ${newAlerts.length ? 'cannot be pressed again' : 'nothing explains the failure'}`, console: seen.rejections[0] ?? null });
  }
  const same = seen.end && seen.t0 && seen.end.text === seen.t0.text;
  if (seen.rejections.length && same && !newAlerts.length) {
    return make('wrong', 'unheard', 'Nothing told you it failed', `${key} got ${how}. The page looks as it did before, and the failure was caught by nothing.`,
      { happened: `After \`${key}\` was answered with ${how}, the rejection was caught by nothing and the page looks exactly as it did before${fault.label ? ` ${who} was pressed` : ''}.`, expected: 'The failure is caught where the request is awaited and shown: an error message, a toast, or the form left open with the reason.', symptom: 'the page looks unchanged and nothing says the request failed', console: seen.rejections[0] });
  }
  if (seen.rejections.length) {
    return make('advice', 'uncaught', 'An error showed, but the failure was caught by nothing', newAlerts.length ? `The page showed “${newAlerts[0].slice(0, 50)}”. The rejection still reached the console.` : `The page changed, and the rejection still reached the console: ${seen.rejections[0].slice(0, 60)}`,
      { happened: `After \`${key}\` was answered with ${how}, the page changed, but the rejected promise was caught by nothing.`, expected: 'The failure is caught where the request is awaited.', symptom: 'an unhandled rejection in the console', console: seen.rejections[0] });
  }
  if (!seen.settled) return make('advice', 'unsettled', 'The page kept changing. Check it yourself', `${key} got ${how}, and the page had not come to rest ${Math.round(secs)} s later.`);
  if (same && !newAlerts.length) {
    return make('advice', 'silent', 'Nothing on screen said it failed', `${key} got ${how}. ${fault.label ? `${who} came back with no message.` : 'The page looks as it did before.'}`,
      { happened: `After \`${key}\` was answered with ${how} (it was not sent to the server), the page looks exactly as it did before. Nothing on screen says the request failed.`, expected: 'The page tells the person the request failed, and what they can do about it.', symptom: 'no message, and the page unchanged' });
  }
  // Handled well is for a page that told the person: an alert, a status or a toast, words it added that say it
  // failed, or words now on the page that do. A page that only changed (a menu closed, a row redrawn) told nobody
  const told = newAlerts[0] ?? newlySaid(seen.t0?.text, seen.end?.text);
  if (!told) {
    const act = /^[^a-z]*(delete|remove|save|add|create|update|rename|archive|send|invite|submit|publish|pay)\b/i.exec(flat(fault.label))?.[1]?.toLowerCase();
    return make('advice', 'untold', `Nothing told the person the ${act ?? 'request'} failed`, `${key} got ${how}. The page changed, but no message said it failed, and the app did not try again.${gaveUp}`,
      { happened: `After \`${key}\` was answered with ${how} (it was not sent to the server), the page changed, but no alert, toast or message said the request failed, and it was not sent again.${gaveUp}`, expected: 'The page tells the person the request failed, and what they can do about it.', symptom: 'no message says the request failed' });
  }
  return make('ok', 'handled', 'Handled well', `Showed “${told.slice(0, 50)}”${fault.label ? ` and ${who} is ready again` : ''}.${gaveUp}`);
}

// ── the issue ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Words from the page before they go on a clipboard: anything that reads as an email, a token or a key is replaced. */
export function redact(text) {
  return String(text ?? '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>')
    .replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}\b/g, '<token>')
    .replace(/\b(?:sk|pk|rk|ghp|gho|xox[abp])[_-][\w-]{12,}\b/g, '<key>')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '<token>');
}
const FAULT_SAYS = {
  'fail-once': (f) => `\`fail-once\` (${f.transport === 'abort' || f.xhr ? 'a dead connection' : f.format === 'graphql' ? 'HTTP 200 with GraphQL `errors`' : `HTTP ${f.status}`}${f.times > 1 ? `, ${f.times} times in a row` : ''}; not sent to the server)`,
  slow: (f) => `\`slow\` (held ${f.delayMs / 1000} s, then sent)`,
  'reverse-order': () => '`reverse-order` (the first request held until the second had answered)',
  'double-trigger': () => '`double-trigger` (a second press 50 ms after the first; the second copy never sent)',
};
export const FAULT_LABEL = { 'fail-once': 'Fail next', slow: 'Slow 3 s', 'reverse-order': 'Out of order', 'double-trigger': 'Press twice' };
/** The fault that was armed, by the name its button has: "Fail next", and "Fail 4 in a row" when it fails more than once. */
export const faultName = (f) => (f.kind === 'fail-once' && f.times > 1 ? `Fail ${f.times} in a row` : FAULT_LABEL[f.kind]);

/**
 * The verdict as an issue: what happened, what was expected, where, and how to see it again. Only the page's path,
 * the request's name, short quotes from the page (redacted) and a place in the code go in; no header, body or query.
 * @param {object} verdict from `judge` @param {{ fault: object, page: string, component?: string | null, source?: string | null, saved?: boolean }} about
 */
export function issue(verdict, { fault, page, component = null, source = null, saved = false }) {
  const who = fault.label ? said(fault.label) : null;
  const title = verdict.tone === 'ok' ? `${verdict.title}: ${verdict.endpoint}` : `${verdict.title} (${verdict.endpoint} ${HOW[fault.kind]})`;
  const place = source ? source.replace(/#.*$/, '').replace(/:(\d+):\d+$/, ':$1') : null;
  const press = fault.label ? `Press **${who}**.` : `Load the page again, so it sends \`${verdict.endpoint}\`.`;
  const lines = [
    `### ${title}`, '',
    `**What happened:** ${verdict.happened ?? verdict.detail}`,
    ...(verdict.expected ? [`**Expected:** ${verdict.expected}`] : []), '',
    `- **Page:** \`${page}\``,
    ...(component || place ? [`- **Component:** ${component ? `\`${component}\`` : ''}${place ? `${component ? ' (' : ''}\`${place}\`${component ? ')' : ''}` : ''}`] : []),
    ...(fault.label ? [`- **Control:** ${who}${fault.trigger ? ` (\`${fault.trigger}\`)` : ''}`] : []),
    `- **Request:** \`${verdict.endpoint}\``,
    `- **Fault:** ${FAULT_SAYS[fault.kind](fault)}`,
    ...(verdict.rule ? [`- **Rule:** \`${verdict.rule}\` *(seen once in a live browser; confirm it with \`sm fault\`)*`] : ['- **Seen:** once, in a live browser']),
    ...(verdict.console ? [`- **Console:** \`${String(verdict.console).slice(0, 120)}\``] : []), '',
    '#### Steps to reproduce',
    `1. Open \`${page}\`.`,
    `2. Arm **${faultName(fault)}** on \`${verdict.endpoint}\` (\`Alt+R\` in React Plumber).`,
    `3. ${press}`,
    `4. See: ${verdict.symptom ?? verdict.detail}.`, '',
    '#### Replay (no backend)',
    ...(saved ? ['```bash', 'npx sm fault run --plan .state/fault/plan.json', '```'] : ['Not saved as a probe yet: press "Save probe" in React Plumber to write `.state/fault/plan.json`, then `npx sm fault run`.']),
  ];
  return redact(lines.join('\n'));
}
