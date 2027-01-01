// Breaking one request on your own page, and recording a page's answers for `sm fault` (overlay/early.js,
// overlay/src/faults.js, src/fault-sink.ts; docs/research/plumber-intercept-server.md, phase 1). A small app with a
// backend of its own (fixtures/fault-roundtrip), on a real Vite dev server with plumber, in a real Chromium:
//  - Alt+R suggests what is worth breaking, beside the control that sends it; Enter arms the fault in hand
//  - each of the four faults, against what reached the backend, and the verdict the page is given: coral for the
//    button left stuck, mint for an app that tried again or said so, with the issue on the clipboard
//  - a fault is aimed: at one GraphQL operation and not its address, or at whatever the next press saves
//  - Break it's "A request fails" opens this same tool, through the one interceptor
//  - with `__plumbInterceptOff` set, plumber replaces nothing
//  - the round trip: record, save, save a fault tried on the page, stop the backend, and `sm fault run` replays it
//  - what a second real app showed (fixtures/fault-roundtrip/src/Notes.jsx): one verdict, given when the page is quiet;
//    four failures in a row judged when the app gives up; a probe that carries its page; Esc that is the page's first;
//    a menu's row and a typed field caught by "whatever your next press saves"; suggestions on a page nobody has used
// sm is read from PLUMBER_SM, else the copy plumber installs as its dependency. (It was the checkout beside this
// repository, whose files moved on 2026-12-29: every test here was skipped from then on, and nothing said so.)
// PLUMBER_SHOTS=<folder> keeps a screenshot of the suggestions, the armed bar and the verdict.
// @tier browser
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { open } from './helpers/browser.mjs';
import { startApp } from '../fixtures/fault-roundtrip/app.mjs';
import { SECRETS, startBackend } from '../fixtures/fault-roundtrip/backend.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const SM = [process.env.PLUMBER_SM, join(repo, 'node_modules/@unlocalhosted/sm')].filter(Boolean).find((dir) => existsSync(join(dir, 'src/api/scrub.mjs')));
const skip = SM ? false : 'no copy of sm with the scrubber (src/api/scrub.mjs): set PLUMBER_SM';
const shots = process.env.PLUMBER_SHOTS;

let root, backend, app;
before(async () => {
  if (skip) return;
  process.env.PLUMBER_SM = SM; // the dev server runs in this process: its recorder loads sm's scrubber from here
  root = await mkdtemp(join(repo, 'fixtures/.fault-roundtrip-'));
  await cp(join(repo, 'fixtures/fault-roundtrip'), root, { recursive: true, filter: (from) => !/\/\.(?:state|plumber)(?:\/|$)/.test(from) });
  backend = await startBackend();
  app = await startApp({ root, api: backend.url, cacheDir: join(root, '.vite-cache') });
});
after(async () => {
  await app?.close();
  await backend?.close();
  if (root) await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const o = (page, sel) => page.locator(`plumb-overlay ${sel}`);
const bar = (page) => o(page, '.fl-bar');
// the bar's quieter actions come with the pointer, so press them as a person would: point at the bar, then press
const barPress = async (page, sel) => { await bar(page).hover(); await bar(page).locator(sel).click(); };
async function ready(t, init, path = '') {
  const { page, errors } = await open(t, 'about:blank');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  if (init) await page.addInitScript(init);
  await page.goto(app.url + path);
  await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__plumb.ready());
  await page.locator('li').first().waitFor();
  await page.waitForFunction(() => /open|notes/.test(document.querySelector('.me').textContent));
  return { page, errors };
}
/** The second page: an app that tries again by itself, a menu drawn with divs, a field that saves as you type. */
const notes = (t) => ready(t, null, 'notes.html');
const shown = (page, sel) => page.locator(sel).count();
const boxOf = (page, sel) => o(page, sel).boundingBox();
/** Every request, asked for on purpose: Alt+R, All, the request's row, the fault. */
async function arm(page, key, kind) {
  await page.keyboard.press('Alt+R');
  await barPress(page, '[data-do="all"]');
  await o(page, `.fl-pop [data-row="${key}"]`).click();
  await o(page, `.fl-pop [data-kind="${kind}"]${key === '*' ? '[data-any]' : `[data-key="${key}"]`}`).click();
  await o(page, '.fl-bar[data-phase="armed"]').waitFor();
}
const says = (page, words) => page.waitForFunction((words) => document.querySelector('plumb-overlay')?.shadowRoot?.querySelector('.fl-bar:not([hidden])')?.textContent.includes(words), words, { timeout: 15000 });
/** The verdict, once the page has been watched: its colour and its words. */
async function verdict(page) {
  await o(page, '.fl-bar[data-phase="verdict"]').waitFor({ timeout: 40000 });
  return { tone: await bar(page).getAttribute('data-tone'), head: await bar(page).locator('.head').textContent(), sub: await bar(page).locator('.sub').textContent() };
}
/** What reached the backend since `from`, once it has been quiet for a moment. */
const reached = async (from, quiet = 400) => { await delay(quiet); return backend.hits.slice(from); };
const shot = async (page, name) => { if (shots) { await mkdir(shots, { recursive: true }); await page.screenshot({ path: join(shots, name) }); } };

test('Alt+R suggests what to break beside its control; Enter arms it; the stuck button is a coral verdict, copied as an issue', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  await page.locator('#add').click(); // pressed once for real, as a person would have
  await page.waitForFunction(() => document.querySelector('#add').textContent.startsWith('Add “'));
  await page.mouse.move(900, 700);
  const from = backend.hits.length;
  await page.keyboard.press('Alt+R');
  await o(page, '.fl-strip').waitFor();
  // one suggestion in hand: the control that was just pressed, with the fault to try lit and its sentence under it
  assert.match(await bar(page).locator('.head').textContent(), /“Add ‘Buy milk’” turns off while it saves/);
  assert.equal(await bar(page).locator('.sub').textContent(), 'POST /api/errands');
  assert.match(await o(page, '.fl-strip [data-hand]').textContent(), /Fail next/);
  assert.match(await o(page, '.fl-why').textContent(), /The next POST \/api\/errands from “Add ‘Buy milk’” gets a 500\. It is not sent to your server\./);
  // the sentence is for the fault Enter arms; pointing at another shows that one, and leaving goes back
  await o(page, '.fl-strip [data-kind="slow"]').hover();
  assert.match(await o(page, '.fl-why').textContent(), /held for 3 seconds/);
  await page.mouse.move(900, 700);
  assert.match(await o(page, '.fl-why').textContent(), /gets a 500/);
  // the strip is beside its control, never on it
  const [strip, add] = [await o(page, '.fl-strip').boundingBox(), await page.locator('#add').boundingBox()];
  assert.ok(strip.y >= add.y + add.height || strip.y + strip.height <= add.y, 'the strip covers the control');
  await shot(page, 'suggestions.png');
  await page.keyboard.press('Enter');
  await o(page, '.fl-bar[data-phase="armed"]').waitFor();
  assert.equal(await o(page, '.fl-strip').isHidden(), true, 'the strip stays when a fault is armed');
  assert.match(await bar(page).textContent(), /The next press on “Add ‘Buy milk’” will fail \(500\)\./);
  await shot(page, 'armed.png');
  // another control's request is not the one: Refresh goes through and the fault still waits
  await page.locator('#refresh').click();
  assert.deepEqual(await reached(from), ['GET /api/errands']);
  assert.equal(await bar(page).getAttribute('data-phase'), 'armed');
  await page.locator('#add').click();
  await says(page, 'POST /api/errands failed with a 500');
  const v = await verdict(page);
  assert.deepEqual(await reached(from), ['GET /api/errands'], 'the failed request reached the backend');
  assert.equal(v.tone, 'wrong');
  assert.match(v.head, /“Add ‘Buy milk’” stayed disabled \(“Adding…”\)/);
  assert.match(v.sub, /After a 500 on POST \/api\/errands \(not sent\)\. No error showed\./);
  assert.equal(await o(page, '.fl-ring[data-tone="stuck"]').isVisible(), true, 'the stuck button is not marked');
  await shot(page, 'verdict-coral.png');
  // the issue: what happened, where, and how to see it again; found by role and name, placed by the button's own stamp
  await barPress(page, '[data-do="copy"]');
  await bar(page).locator('[data-do="copy"]', { hasText: 'Copied' }).waitFor();
  const issue = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(issue, /^### “Add ‘Buy milk’” stayed disabled/);
  assert.match(issue, /- \*\*Request:\*\* `POST \/api\/errands`/);
  assert.match(issue, /- \*\*Control:\*\* “Add ‘Buy milk’” \(`role=button\[name="Add “Buy milk”"\]`\)/);
  assert.match(issue, /- \*\*Component:\*\* `Errands` \(`[^`]*src\/Errands\.jsx:\d+`\)/);
  assert.match(issue, /- \*\*Rule:\*\* `sm\/runtime-stuck-busy`/);
  for (const [name, secret] of Object.entries(SECRETS)) assert.equal(issue.includes(secret), false, `${name} is in the issue`);
  await page.keyboard.press('Escape');
  await bar(page).waitFor({ state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => window.__plumbNet.faults.length), 0);
});

test('Esc before the press clears the fault: the request goes through as written', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  await page.locator('#like').click();
  await page.waitForFunction(() => !document.querySelector('#like').textContent.endsWith(' 0'));
  await arm(page, 'POST /api/likes', 'fail-once');
  await page.keyboard.press('Escape');
  await bar(page).waitFor({ state: 'hidden' });
  const from = backend.hits.length;
  await page.locator('#like').click();
  assert.deepEqual(await reached(from), ['POST /api/likes']);
});

test('slow: the request is held 3 s, then sent once; a button that shows nothing while it waits is said to', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  await page.locator('#like').click();
  await page.waitForFunction(() => !document.querySelector('#like').textContent.endsWith(' 0'));
  const from = backend.hits.length;
  await arm(page, 'POST /api/likes', 'slow');
  await page.locator('#like').click();
  const at = Date.now();
  await says(page, 'Holding POST /api/likes for 3 s.');
  assert.deepEqual(await reached(from, 1200), [], 'it was sent before the wait was over');
  const v = await verdict(page);
  assert.ok(Date.now() - at >= 2800, `sent after ${Date.now() - at} ms`);
  assert.deepEqual(await reached(from), ['POST /api/likes']);
  assert.equal(v.tone, 'advice');
  assert.match(v.head, /Nothing showed it was waiting for 3 s/);
});

test('out of order: only two requests of one name are paired; the first waits until the second has answered', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  const from = backend.hits.length;
  await arm(page, 'GET /api/errands', 'reverse-order');
  await page.locator('#refresh').click();
  await says(page, 'Holding the first GET /api/errands (1 of 2).');
  assert.deepEqual(await reached(from), [], 'the first was sent at once');
  // a request of another name is not the second one: it goes through and the first is still held
  await page.locator('#like').click();
  assert.deepEqual(await reached(from), ['POST /api/likes']);
  assert.equal(await bar(page).getAttribute('data-phase'), 'holding');
  await page.locator('#refresh').click();
  const v = await verdict(page);
  assert.deepEqual(await reached(from), ['POST /api/likes', 'GET /api/errands', 'GET /api/errands']);
  // the first's answer landed last: early.js noted it done after the second
  const order = await page.evaluate(() => window.__plumbNet.requests.filter((r) => r.key === 'GET /api/errands').slice(-2).map((r) => r.done));
  assert.ok(order[0] > order[1], `the first answered at ${order[0]}, the second at ${order[1]}`);
  // both answers carry the same list, so nothing on the page can tell them apart, and the verdict says so
  assert.equal(v.tone, 'advice');
  assert.match(v.head, /both answers had the same words/);
  // nothing to file when it could not be told: no issue to copy; the same fault once more instead
  assert.equal(await bar(page).locator('[data-do="copy"]').count(), 0, 'Copy issue is offered on a verdict that could not tell');
  assert.equal(await bar(page).locator('[data-do="agent"]').count(), 0);
  await barPress(page, '[data-do="retry"]');
  await says(page, 'The next two GET /api/errands will answer out of order (0 of 2).');
});

test('press twice: a second copy is never sent; Esc on the warning sends neither; a button that guards itself is mint', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  // Like has nothing to stop a second press
  await page.locator('#like').click();
  await page.waitForFunction(() => !document.querySelector('#like').textContent.endsWith(' 0'));
  const likes = Number((await page.locator('#like').textContent()).split('·')[1]);
  let from = backend.hits.length;
  await arm(page, 'POST /api/likes', 'double-trigger');
  await page.locator('#like').click();
  await o(page, '.fl-bar[data-phase="deciding"]').waitFor({ timeout: 15000 });
  assert.match(await bar(page).textContent(), /sent POST \/api\/likes twice\. Neither has reached your server\./);
  assert.deepEqual(await reached(from), [], 'a request left the page while both were held');
  await barPress(page, '[data-what="first"]');
  let v = await verdict(page);
  assert.equal(v.tone, 'wrong');
  assert.match(v.head, /sent POST \/api\/likes twice/);
  assert.deepEqual(await reached(from), ['POST /api/likes'], 'exactly one reached the backend');
  assert.equal(Number((await page.locator('#like').textContent()).split('·')[1]), likes + 1);
  await page.keyboard.press('Escape');
  // Esc on the warning lets go of both: nothing is written
  from = backend.hits.length;
  await arm(page, 'POST /api/likes', 'double-trigger');
  await page.locator('#like').click();
  await o(page, '.fl-bar[data-phase="deciding"]').waitFor({ timeout: 15000 });
  await page.keyboard.press('Escape');
  await bar(page).waitFor({ state: 'hidden' });
  assert.deepEqual(await reached(from), [], 'Esc on the warning sent a request');
  // Add turns itself off while it waits: the second press finds nothing to press
  await page.locator('#add').click();
  await page.waitForFunction(() => document.querySelector('#add').textContent.startsWith('Add “'));
  from = backend.hits.length;
  await arm(page, 'POST /api/errands', 'double-trigger');
  await page.locator('#add').click();
  v = await verdict(page);
  assert.equal(v.tone, 'ok');
  assert.match(v.head, /Guarded against a double press/);
  assert.deepEqual(await reached(from), ['POST /api/errands']);
});

test('GraphQL: requests are named by operation; a fault on one leaves the others of the address alone; an error shown is mint', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  const star = await page.locator('#star').textContent();
  await page.locator('#star').click();
  await page.waitForFunction((was) => document.querySelector('#star').textContent !== was, star);
  await delay(300);
  assert.deepEqual(await page.evaluate(() => [...window.__plumbNet.endpoints.values()].filter((e) => e.graphql).map((e) => [e.key, e.mutation]).sort()), [['POST /graphql ListStats', false], ['POST /graphql StarList', true]]);
  await page.keyboard.press('Alt+R');
  await barPress(page, '[data-do="all"]');
  // pressing twice is for what changes data: on the mutation, not on the query
  await o(page, '.fl-pop [data-row="POST /graphql ListStats"]').click();
  assert.deepEqual(await o(page, '.fl-pop .open [data-kind]').evaluateAll((els) => els.map((el) => el.dataset.kind)), ['fail-once', 'slow', 'reverse-order']);
  await o(page, '.fl-pop [data-row="POST /graphql StarList"]').click();
  assert.deepEqual(await o(page, '.fl-pop .open [data-kind]').evaluateAll((els) => els.map((el) => el.dataset.kind)), ['fail-once', 'slow', 'double-trigger']);
  const from = backend.hits.length;
  await o(page, '.fl-pop [data-kind="fail-once"][data-key="POST /graphql StarList"]').click();
  await says(page, 'The next POST /graphql StarList will fail (500).');
  // the page loaded again sends ListStats to the same address: it is not the one, and it is answered
  await page.reload();
  await page.waitForFunction(() => /open/.test(document.querySelector('.me')?.textContent ?? ''), null, { timeout: 60000 });
  await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 60000 });
  await o(page, '.fl-bar[data-phase="armed"]').waitFor({ timeout: 20000 });
  await page.locator('#star').click();
  await says(page, 'POST /graphql StarList failed with a 500');
  const v = await verdict(page);
  assert.deepEqual((await reached(from)).filter((hit) => hit.startsWith('POST /graphql')), ['POST /graphql ListStats'], 'the failed operation reached the backend, or the other one did not');
  assert.equal(v.tone, 'ok');
  assert.match(v.sub, /Showed “Couldn’t star this list\. Try again\.”/);
});

test('an app that tries again by itself handled it: mint, and one request reached the backend', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  const from = backend.hits.length;
  await arm(page, 'GET /api/errands', 'fail-once');
  await page.locator('#refresh').click();
  const v = await verdict(page);
  assert.equal(v.tone, 'ok');
  assert.match(v.head, /Handled: the app retried/);
  assert.match(v.sub, /GET \/api\/errands was sent again after 1 failure and answered 200\./);
  assert.deepEqual(await reached(from), ['GET /api/errands']);
  await shot(page, 'verdict-mint.png');
});

test('arm, then walk to it: a fault on whatever the next press saves waits through other presses', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t); // nothing pressed yet: Like has sent no request
  const from = backend.hits.length;
  await arm(page, '*', 'fail-once');
  await says(page, 'Your next press that changes data will fail (500).');
  // a press that only reads is not it
  await page.locator('#refresh').click();
  assert.deepEqual(await reached(from), ['GET /api/errands']);
  assert.equal(await bar(page).getAttribute('data-phase'), 'armed');
  await page.locator('#like').click();
  await says(page, 'POST /api/likes failed with a 500');
  await verdict(page);
  assert.deepEqual(await reached(from), ['GET /api/errands'], 'the press that was armed reached the backend');
  assert.deepEqual(await page.evaluate(() => { const f = window.__plumbNet.requests.filter((r) => r.fault).at(-1); return [f.key, f.by.sel]; }), ['POST /api/likes', 'role=button[name="Like · 0"]']);
});

test('one verdict, when the page is quiet: an app that waits 3.5 s and tries again is mint, never coral first', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  const from = backend.hits.length;
  // Save note has sent nothing yet: pointed at, it is armed for its next press
  await page.locator('#save').hover();
  await page.keyboard.press('Alt+R');
  await o(page, '.fl-strip').waitFor();
  await page.keyboard.press('Enter');
  await says(page, 'The next press on “Save note” will fail (500).');
  // every colour the bar shows from the press to the verdict
  await page.evaluate(() => { window.__tones = []; window.__subs = []; window.__look = setInterval(() => { const b = document.querySelector('plumb-overlay').shadowRoot.querySelector('.fl-bar'); window.__tones.push(`${b.dataset.phase}:${b.dataset.tone}`); window.__subs.push(b.querySelector('.sub')?.textContent ?? ''); }, 100); });
  await page.locator('#save').click();
  await says(page, 'Watching… (the app is retrying)');
  await shot(page, 'watching-retrying.png');
  const v = await verdict(page);
  await delay(1500); // what used to turn it over: nothing does
  const seen = await page.evaluate(() => { clearInterval(window.__look); return { tones: [...new Set(window.__tones)], subs: [...new Set(window.__subs)] }; });
  assert.deepEqual(seen.tones.filter((x) => x.startsWith('verdict')), ['verdict:ok'], `the verdict changed its mind: ${seen.tones}`);
  assert.ok(seen.subs.some((x) => /Something is still busy/.test(x)), 'the wait for the second try was not said');
  assert.equal(v.tone, 'ok');
  assert.match(v.head, /Handled: the app retried/);
  assert.deepEqual((await reached(from)).filter((hit) => hit.startsWith('POST /api/notes')), ['POST /api/notes'], 'the failed one reached the backend, or the second try did not');
  await shot(page, 'verdict-retried.png');
});

test('fail 4 in a row: judged when the app gives up; a toast with the button left off is still stuck, quoted, and saved with its page', { skip, timeout: 180000 }, async (t) => {
  const { page } = await notes(t);
  t.after(() => rm(join(root, '.state'), { recursive: true, force: true }));
  const from = backend.hits.length;
  await page.locator('#save').hover();
  await page.keyboard.press('Alt+R');
  await o(page, '.fl-strip').waitFor();
  await page.keyboard.press('Enter');
  await page.locator('#save').click();
  assert.equal((await verdict(page)).tone, 'ok');
  await barPress(page, '[data-do="again"]');
  await says(page, 'The next press on “Save note” will fail 4 times (500).');
  await page.locator('#save').click();
  // watched from the first failure, with the count; the app tries three times and gives up
  await says(page, 'failed with a 500, 2 of 4');
  await shot(page, 'watching-4-in-a-row.png');
  await page.locator('.notice').waitFor({ timeout: 20000 });
  const v = await verdict(page);
  assert.equal(v.tone, 'wrong');
  assert.match(v.head, /“Save note” stayed disabled \(“Saving…”\)/);
  assert.match(v.sub, /After 3 failures of POST \/api\/notes \(500 each, none sent\)\. The page said “Couldn’t save the note\. Try again later\.”, and the button never came back\./);
  assert.equal(await shown(page, '.notice'), 0, 'the toast is still up: the quote was not from one that had gone');
  assert.deepEqual((await reached(from)).filter((hit) => hit.startsWith('POST /api/notes')), ['POST /api/notes'], 'a failed request reached the backend');
  assert.equal(await page.evaluate(() => window.__plumbNet.faults.every((f) => f.spent)), true, 'what was left of the fault is still armed');
  await shot(page, 'verdict-gave-up.png');
  await barPress(page, '[data-do="copy"]');
  await bar(page).locator('[data-do="copy"]', { hasText: 'Copied' }).waitFor();
  const issue = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(issue, /3 times in a row/);
  // the step names the fault that was armed, not the one a single failure has
  assert.match(issue, /2\. Arm \*\*Fail 4 in a row\*\* on `POST \/api\/notes`/);
  assert.match(issue, /The app stopped trying after 3\./);
  assert.match(issue, /The page said "Couldn’t save the note\. Try again later\."/);
  // the button is drawn by a component with no tag of its own in the file, inside a measuring wrapper from another
  // file whose div is the nearest stamp: it is placed by the row its own makers wrote, never by the wrapper
  assert.equal(await page.locator('#save').evaluate((el) => el.closest('[data-plumb-source]').getAttribute('data-plumb-source').includes('Measure.jsx')), true, 'the nearest stamp is not the wrapper’s: the fixture no longer shows the case');
  assert.match(issue, /- \*\*Component:\*\* `Notes` \(`[^`]*src\/Notes\.jsx:\d+`\)/);
  // the probe carries its own page, what to wait for there, the control's name, its place, and the four failures
  await barPress(page, '[data-do="probe"]');
  await says(page, 'Saved to .state/fault/plan.json');
  const probe = JSON.parse(await readFile(join(root, '.state/fault/plan.json'), 'utf8')).probes.at(-1);
  assert.deepEqual({ ...probe, line: typeof probe.line, file: probe.file.endsWith('src/Notes.jsx') }, { kind: 'fail-once', name: 'fail 4 in a row: POST /api/notes', endpoint: 'POST /api/notes', url: `${app.url}notes.html`,
    ready: 'role=button[name="Save note"]', label: 'Save note', prep: [], trigger: [{ click: 'role=button[name="Save note"]' }], times: 4, file: true, line: 'number' });
});

test('answers the page read before Record was on are saved with the recording', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  t.after(() => rm(join(root, '.state'), { recursive: true, force: true }));
  // the page has opened and asked for its list, its count and who is signed in, once. Record is turned on after
  await page.keyboard.press('Alt+R');
  await barPress(page, '[data-do="record"]');
  await barPress(page, '[data-do="rec-on"]');
  await says(page, 'Recording');
  // what was remembered goes with the recording as soon as it is on (scrubbed, in plumber's cache; nowhere before)
  await says(page, 'Recording · 3 answers');
  await page.locator('#like').click();
  await says(page, 'Recording · 4 answers');
  assert.deepEqual(JSON.parse(await readFile(join(root, '.plumber/cache/fault/session.json'), 'utf8')).routes.map((r) => r.match).sort(), ['GET /api/errands', 'GET /api/me', 'POST /api/likes', 'POST /graphql']);
  await barPress(page, '[data-do="keep"]');
  await says(page, 'Saved 4 answers to .state/fault/plan.json, including 3 the page asked for before recording began');
  const saved = await readFile(join(root, '.state/fault/plan.json'), 'utf8');
  assert.deepEqual(JSON.parse(saved).routes.map((r) => (r.op ? `${r.match} ${r.op}` : r.match)).sort(), ['GET /api/errands', 'GET /api/me', 'POST /api/likes', 'POST /graphql ListStats']);
  for (const [name, secret] of Object.entries(SECRETS)) assert.equal(saved.includes(secret), false, `${name} is in the plan`);
});

test('Esc is the page’s first while a fault is armed; Let go is on the bar', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  await arm(page, '*', 'fail-once');
  await page.locator('#details').click();
  await page.locator('.panel').waitFor();
  // the page's own Esc: its panel closes and the fault is still armed
  await page.keyboard.press('Escape');
  await page.locator('.panel').waitFor({ state: 'detached' });
  await delay(500);
  assert.equal(await bar(page).getAttribute('data-phase'), 'armed', 'Esc meant for the page let go of the fault');
  // an Esc the page has no use for is plumber's
  await page.keyboard.press('Escape');
  await bar(page).waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => window.__plumbNet.faults.length), 0);
  // and the bar has its own way out
  await arm(page, '*', 'fail-once');
  await shot(page, 'armed-let-go.png');
  await barPress(page, '.fl-b[data-do="let-go"]');
  await bar(page).waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => window.__plumbNet.faults.length), 0);
});

test('whatever your next press saves: a menu’s row drawn with divs, and a field that saves after the typing stops; plumber’s presses never reach the page', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  let from = backend.hits.length;
  // a note is selected and the menu is open; a press outside either would close the menu and drop the selection
  await page.locator('li').first().click();
  await page.locator('#more').click();
  await page.locator('.menu .item').first().waitFor();
  await arm(page, '*', 'fail-once');
  assert.equal(await shown(page, '.menu .item'), 3, 'arming closed the page’s menu');
  assert.equal(await shown(page, 'li[data-picked]'), 1, 'arming dropped the page’s selection');
  await page.locator('.menu .item').first().click();
  await says(page, 'DELETE /api/notes/:id failed with a 500');
  let v = await verdict(page);
  assert.deepEqual((await reached(from)).filter((hit) => hit.startsWith('DELETE')), [], 'the delete reached the backend');
  assert.deepEqual(await page.evaluate(() => { const f = window.__plumbNet.requests.filter((r) => r.fault).at(-1); return [f.key, f.by.sel]; }), ['DELETE /api/notes/:id', 'text="Delete note"']);
  assert.equal(v.tone, 'ok');
  assert.match(v.sub, /Showed “Couldn’t delete the note\.”/);
  await barPress(page, '.pclose');
  await bar(page).waitFor({ state: 'hidden' });
  // typing: the save goes out 0.8 s after the last key, with no button pressed at all. The tracker's report on the
  // way is not what a press saves
  from = backend.hits.length;
  await arm(page, '*', 'fail-once');
  await page.locator('nav a').click();
  await page.locator('#title').click();
  await page.keyboard.type('Garden');
  await says(page, 'PATCH /api/notes/:id failed with a 500');
  v = await verdict(page);
  assert.deepEqual((await reached(from)).filter((hit) => !hit.startsWith('GET')), ['POST /api/track'], 'the rename reached the backend, or the tracker was the one failed');
  assert.equal(v.tone, 'ok');
  assert.match(v.sub, /Showed “Couldn’t rename the note\.”/);
});

test('a page nobody has used: its main buttons are suggested by name, one mark each, no tracker, no link; the strip keeps off the bar', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  await page.locator('nav a').click(); // a link pressed: what it sent is the tracker's
  await delay(300);
  await page.mouse.move(640, 700);
  await page.keyboard.press('Alt+R');
  await o(page, '.fl-strip').waitFor();
  // the page's own button leads; the side bar's New chat, first in the document, comes after it
  assert.match(await bar(page).locator('.head').textContent(), /No request seen from “Save note” yet\. Arm it, then press it\./);
  await shot(page, 'suggestions-fresh.png');
  // the strip is under the bar, clear of the bar's own controls, for a button at the top of the page
  const [strip, top] = [await boxOf(page, '.fl-strip'), await boxOf(page, '.fl-bar')];
  assert.ok(strip.y >= top.y + top.height || strip.y + strip.height <= top.y || strip.x >= top.x + top.width || strip.x + strip.width <= top.x, `the strip is on the bar: ${JSON.stringify([strip, top])}`);
  const heads = [await bar(page).locator('.head').textContent()];
  const count = Number((await bar(page).locator('.count').textContent()).split('/')[1]);
  for (let i = 1; i < count; i++) { await page.keyboard.press(']'); heads.push(`${await bar(page).locator('.head').textContent()} ${await bar(page).locator('.sub').count() ? await bar(page).locator('.sub').textContent() : ''}`); }
  assert.equal(heads.some((h) => /track|All notes/.test(h)), false, `a tracker or a link was suggested: ${heads}`);
  // one mark on one control
  const pins = await o(page, '.fl-pin:not([hidden])').evaluateAll((els) => els.filter((el) => el.style.visibility !== 'hidden').map((el) => `${el.style.left} ${el.style.top}`));
  assert.equal(new Set(pins).size, pins.length, `two marks on one control: ${pins}`);
  // the count on the bar is the count of marks, and the app's own button is the last of them
  assert.equal(pins.length, count, `the bar says ${count}, the page has ${pins.length} marks`);
  assert.match(heads.at(-1), /No request seen from “New chat” yet/);
  // in the list of every request the tracker is still there to choose on purpose
  await barPress(page, '[data-do="all"]');
  assert.equal(await o(page, '.fl-pop [data-row="POST /api/track"]').count(), 1);
});

test('a failure nobody was told about is butter, never handled well: the menu closed and no message came', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  const from = backend.hits.length;
  await page.locator('li').first().click();
  await page.locator('#more').click();
  await page.locator('.menu .item').first().waitFor();
  await arm(page, '*', 'fail-once');
  await page.locator('.menu .item', { hasText: 'Archive note' }).click();
  await says(page, 'POST /api/notes/:id/archive failed with a 500');
  const v = await verdict(page);
  // the page changed (its menu closed), which told nobody anything
  assert.equal(await shown(page, '.menu'), 0);
  assert.equal(v.tone, 'advice');
  assert.equal(v.head, 'Nothing told the person the archive failed');
  assert.match(v.sub, /The page changed, but no message said it failed, and the app did not try again\./);
  assert.deepEqual(await bar(page).locator('button[data-do]').evaluateAll((els) => els.map((el) => el.dataset.do).slice(0, 2)), ['retry', 'probe']);
  assert.deepEqual((await reached(from)).filter((hit) => /archive/.test(hit)), [], 'the archive reached the backend');
  await shot(page, 'verdict-untold.png');
});

test('a second try that comes seconds later, with nothing busy in between, is waited for: mint, never butter first', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  const from = backend.hits.length;
  await page.locator('li').first().click();
  await page.locator('#more').click();
  await page.locator('.menu .item').first().waitFor();
  await arm(page, '*', 'fail-once');
  await page.evaluate(() => { window.__tones = []; window.__subs = []; window.__look = setInterval(() => { const b = document.querySelector('plumb-overlay').shadowRoot.querySelector('.fl-bar'); window.__tones.push(`${b.dataset.phase}:${b.dataset.tone}`); window.__subs.push(b.querySelector('.sub')?.textContent ?? ''); }, 100); });
  const at = Date.now();
  await page.locator('.menu .item', { hasText: 'Pin note' }).click();
  await says(page, 'POST /api/notes/:id/pin failed with a 500');
  // quiet, nothing busy, nobody told: the bar says it is still watching, and Judge now is there for someone in a hurry
  await says(page, 'No message yet. Watching 6 s more, in case the app tries again…');
  assert.equal(await bar(page).locator('[data-do="judge"]').count(), 1);
  await shot(page, 'watching-quiet.png');
  const v = await verdict(page);
  const took = Date.now() - at;
  await delay(1500);
  const seen = await page.evaluate(() => { clearInterval(window.__look); return { tones: [...new Set(window.__tones)], subs: [...new Set(window.__subs)] }; });
  // the page's own second try came 4 s after the failure: before, the verdict was butter at about 1.8 s
  assert.deepEqual(seen.tones.filter((x) => x.startsWith('verdict')), ['verdict:ok'], `a verdict before the second try, or one that changed: ${seen.tones}`);
  assert.equal(v.tone, 'ok');
  assert.match(v.head, /Handled: the app retried/);
  assert.ok(took >= 4000, `judged ${took} ms after the press, before the second try`);
  assert.deepEqual((await reached(from)).filter((hit) => /pin/.test(hit)), ['POST /api/notes/1/pin'], 'the failed one reached the backend, or the second try did not');
  await shot(page, 'verdict-late-retry.png');
});

test('a failure nobody is told about and nobody tries again is butter 6 s after it, and Judge now gives it sooner', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  for (const hurry of [false, true]) {
    await page.locator('li').first().click();
    await page.locator('#more').click();
    await page.locator('.menu .item').first().waitFor();
    await arm(page, '*', 'fail-once');
    const at = Date.now();
    await page.locator('.menu .item', { hasText: 'Archive note' }).click();
    await says(page, 'No message yet. Watching 6 s more, in case the app tries again…');
    if (hurry) await barPress(page, '[data-do="judge"]');
    const v = await verdict(page);
    const took = Date.now() - at;
    assert.equal(v.head, 'Nothing told the person the archive failed');
    if (hurry) assert.ok(took < 5000, `Judge now took ${took} ms`); else assert.ok(took >= 6000 && took < 12000, `judged ${took} ms after the press: the wait for a second try is 6 s`);
    await page.keyboard.press('Escape');
    await o(page, '.fl-bar').waitFor({ state: 'hidden' });
  }
});

test('a page still loading when Alt+R is pressed: its main button is suggested when it is drawn, first and with its mark', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t, null, 'notes.html?late');
  assert.equal(await shown(page, '#save'), 0, 'the page drew its buttons at once: the fixture no longer shows the case');
  await page.mouse.move(640, 700);
  await page.keyboard.press('Alt+R');
  await o(page, '.fl-strip').waitFor();
  // only the app's own button is on the page yet
  assert.match(await bar(page).locator('.head').textContent(), /No request seen from “New chat” yet/);
  await page.evaluate(() => window.dispatchEvent(new Event('notes:late')));
  await page.locator('#save').waitFor();
  // read again: the page's own button leads, the strip is beside it, and each suggestion has its mark
  await says(page, 'No request seen from “Save note” yet. Arm it, then press it.');
  const [strip, save] = [await boxOf(page, '.fl-strip'), await page.locator('#save').boundingBox()];
  assert.ok(Math.abs(strip.x - save.x) < 200 && Math.abs(strip.y - save.y) < 120, `the strip is not beside Save note: ${JSON.stringify([strip, save])}`);
  const count = Number((await bar(page).locator('.count').textContent()).split('/')[1]);
  const pins = await o(page, '.fl-pin:not([hidden])').evaluateAll((els) => els.filter((el) => el.style.visibility !== 'hidden').length);
  assert.ok(count >= 2 && pins === count, `the bar says ${count}, the page has ${pins} marks`);
  await shot(page, 'suggestions-late.png');
  // the one the person has chosen stays in hand when the page changes again
  await page.keyboard.press(']');
  const mine = await bar(page).locator('.head').textContent();
  await page.evaluate(() => { const b = document.createElement('button'); b.textContent = 'Add folder'; document.querySelector('main .top').prepend(b); });
  await delay(1500);
  assert.equal(await bar(page).locator('.head').textContent(), mine, 'a re-read took the suggestion out of the person’s hand');
});

test('Record, then load the page again: the setup an app keeps for itself and does not ask for twice is in the plan', { skip, timeout: 120000 }, async (t) => {
  const { page } = await notes(t);
  t.after(() => rm(join(root, '.state'), { recursive: true, force: true }));
  await page.keyboard.press('Alt+R');
  await barPress(page, '[data-do="record"]');
  await barPress(page, '[data-do="rec-on"]');
  await says(page, 'Recording · 3 answers'); // the list, the setup and the visit's report, from before Record was on
  await shot(page, 'recording-with-early.png');
  const from = backend.hits.length;
  await page.reload();
  await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 60000 });
  await page.locator('li').first().waitFor();
  assert.equal((await reached(from)).includes('GET /api/setup'), false, 'the page asked for its setup again: the fixture no longer shows the case');
  await page.keyboard.press('Alt+R');
  if (!(await bar(page).locator('[data-do="keep"]').count())) await barPress(page, '[data-do="record"]');
  await barPress(page, '[data-do="keep"]');
  await says(page, 'Saved ');
  const routes = JSON.parse(await readFile(join(root, '.state/fault/plan.json'), 'utf8')).routes.map((r) => r.match);
  assert.ok(routes.includes('GET /api/setup'), `the setup is not in the plan: ${routes}`);
  assert.ok(routes.includes('GET /api/notes'));
});

test('Break it’s “A request fails” is this same tool: one bar, one interceptor, and Esc goes back to Break it', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  // one place replaces the page's fetch: it is the same function before and after a request is broken
  await page.evaluate(() => { window.__fetchBefore = window.fetch; window.__sendBefore = XMLHttpRequest.prototype.send; });
  await page.locator('#add').click(); // pressed once for real: it is the first suggestion
  await page.waitForFunction(() => document.querySelector('#add').textContent.startsWith('Add “'));
  const stop = page.locator('[data-plumb-layer="break-it"] .stop[data-toy="request"]');
  await page.keyboard.press('Alt+S');
  await stop.click();
  await o(page, '.fl-strip').waitFor();
  assert.equal(await stop.count(), 0, 'Break it’s own bar is still up beside this one');
  await page.keyboard.press('Escape');
  await stop.waitFor();
  assert.equal(await bar(page).isVisible(), false);
  await stop.click();
  await o(page, '.fl-strip').waitFor();
  const from = backend.hits.length;
  await page.keyboard.press('Enter');
  await o(page, '.fl-bar[data-phase="armed"]').waitFor();
  assert.equal(await page.evaluate(() => window.fetch === window.__fetchBefore && XMLHttpRequest.prototype.send === window.__sendBefore), true, 'fetch was replaced a second time');
  await page.locator('#add').click();
  assert.equal((await verdict(page)).tone, 'wrong');
  assert.deepEqual((await reached(from)).filter((hit) => hit.startsWith('POST /api')), [], 'the request that was broken reached the backend');
});

test('with __plumbInterceptOff set before the page’s scripts, plumber replaces nothing', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t, () => { window.__plumbInterceptOff = true; });
  const state = await page.evaluate(() => ({ fetch: /\[native code\]/.test(Function.prototype.toString.call(window.fetch)), open: /\[native code\]/.test(Function.prototype.toString.call(XMLHttpRequest.prototype.open)),
    send: /\[native code\]/.test(Function.prototype.toString.call(XMLHttpRequest.prototype.send)), off: window.__plumbNet.off, noted: window.__plumbNet.requests.length, armed: window.__plumbNet.arm({ kind: 'fail-once', endpoint: 'GET /api/errands' }) }));
  assert.deepEqual(state, { fetch: true, open: true, send: true, off: true, noted: 0, armed: null });
  await page.keyboard.press('Alt+R');
  assert.match(await bar(page).textContent(), /Something else is answering this page’s requests/);
});

test('the round trip: record, save, stop the backend, and sm fault run replays the page and the fault', { skip, timeout: 240000 }, async (t) => {
  const { page } = await ready(t);
  const plan = join(root, '.state/fault/plan.json');
  // recording is its own job of the bar, asked for; it holds across the reload that sends the page's first requests again
  await page.keyboard.press('Alt+R');
  await barPress(page, '[data-do="record"]');
  await barPress(page, '[data-do="rec-on"]');
  await says(page, 'Recording');
  await page.reload();
  await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__plumb.ready());
  await page.locator('li').first().waitFor();
  await page.waitForFunction(() => /open/.test(document.querySelector('.me').textContent));
  await page.locator('#like').click();
  await page.locator('#add').click();
  await page.waitForFunction(() => document.querySelector('#add').textContent.startsWith('Add “'));
  const star = await page.locator('#star').textContent();
  await page.locator('#star').click();
  await page.waitForFunction((was) => document.querySelector('#star').textContent !== was, star);
  await delay(300);
  await page.keyboard.press('Alt+R');
  await barPress(page, '[data-do="record"]');
  // every answer the page read: three as it opened, Like, Add, and Star with the count read again after it
  await says(page, 'Recording · 7 answers');
  // nothing is in the plan until Save plan; what waits is in plumber's cache, which git never sees
  assert.equal(existsSync(plan), false, 'a plan was written before Save plan');
  const draft = await readFile(join(root, '.plumber/cache/fault/session.json'), 'utf8');
  assert.match(await readFile(join(root, '.plumber/cache/.gitignore'), 'utf8'), /^\*$/m);
  await barPress(page, '[data-do="keep"]');
  await says(page, 'Saved 7 answers to .state/fault/plan.json');
  assert.match(await bar(page).locator('.sub').textContent(), /taken out\./);
  const saved = await readFile(plan, 'utf8');
  for (const [name, secret] of Object.entries(SECRETS)) for (const [where, text] of [['the plan', saved], ['the cache', draft]]) assert.equal(text.includes(secret), false, `${name} is in ${where}`);
  // one route per answer, named by its request: the GraphQL address has its operations apart, and the count read
  // twice is two answers in the order they came
  const routes = JSON.parse(saved).routes;
  assert.deepEqual(routes.map((r) => (r.op ? `${r.match} ${r.op}` : r.match)).sort(), ['GET /api/errands', 'GET /api/me', 'POST /api/errands', 'POST /api/likes', 'POST /graphql ListStats', 'POST /graphql ListStats', 'POST /graphql StarList']);
  const open = routes.filter((r) => r.op === 'ListStats').map((r) => r.json.data.stats.open);
  assert.equal(open[1], open[0] + 1, `the count before Add, then after it: ${open}`);
  assert.equal(routes.find((r) => r.match === 'GET /api/me').json.name, 'Priya');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // a fault tried on the page is saved beside the answers, as a probe sm fault can run
  await arm(page, 'POST /api/errands', 'fail-once');
  await page.locator('#add').click();
  assert.equal((await verdict(page)).tone, 'wrong');
  await barPress(page, '[data-do="probe"]');
  await says(page, 'Saved to .state/fault/plan.json. Run npx sm fault run');
  const made = JSON.parse(await readFile(plan, 'utf8'));
  assert.equal(made.url, app.url);
  // the press is found the way a test finds it, by role and name, and placed by the button's own line
  assert.deepEqual(made.probes.map(({ kind, endpoint, trigger, line, file }) => ({ kind, endpoint, trigger, line: typeof line, file: file.endsWith('src/Errands.jsx') })),
    [{ kind: 'fail-once', endpoint: 'POST /api/errands', trigger: [{ click: 'role=button[name="Add “Buy milk”"]' }], line: 'number', file: true }]);
  assert.equal(made.routes.length, 7, 'saving a fault kept the answers');
  // and it carries the page it was saved on, something to wait for there, and the control's name
  assert.deepEqual([made.probes[0].url, made.probes[0].ready, made.probes[0].label], [app.url, 'role=heading[name="Errands"]', 'Add “Buy milk”']);

  // the backend is gone; sm fault answers the page from the plan and breaks the same request
  await backend.close();
  backend = null;
  // sm fault runs the browser the tests run (PLUMBER_CHROMIUM), where one is named
  const chromium = process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM;
  // not spawnSync: the page sm fault opens is served by the dev server in this process
  const run = await new Promise((resolve) => {
    const child = spawn(process.execPath, [join(SM, 'src/bin.mjs'), 'fault', 'run'], { cwd: root, env: { ...process.env, ...(chromium ? { SM_CHROMIUM: chromium } : {}) } });
    let stdout = '', stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 170000);
    child.on('exit', (status) => { clearTimeout(timer); resolve({ status, stdout, stderr }); });
  });
  let answer;
  try { answer = JSON.parse(run.stdout); } catch { assert.fail(`sm fault run did not answer JSON (exit ${run.status}):\n${run.stdout}\n${run.stderr}`); }
  assert.deepEqual(answer.unmatched, [], 'a request of the page had no recorded answer');
  assert.equal(answer.probes.length, 1);
  const rules = answer.findings.map((f) => f.rule);
  assert.ok(rules.includes('sm/runtime-stuck-busy'), `sm fault did not find the stuck button: ${JSON.stringify(answer.findings.map((f) => [f.rule, f.message]))}`);
  assert.equal(run.status, 1);
});
