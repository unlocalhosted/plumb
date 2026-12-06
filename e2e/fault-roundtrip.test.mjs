// Breaking one request on your own page, and recording a page's answers for `sm fault` (overlay/early.js,
// overlay/src/faults.js, src/fault-sink.ts; docs/research/plumber-intercept-server.md, phase 1). A small app with a
// backend of its own (fixtures/fault-roundtrip), on a real Vite dev server with plumber, in a real Chromium:
//  - Alt+R suggests what is worth breaking, beside the control that sends it; Enter arms the fault in hand
//  - each of the four faults, against what reached the backend, and the verdict the page is given: coral for the
//    button left stuck, mint for an app that tried again or said so, with the issue on the clipboard
//  - a fault is aimed: at one GraphQL operation and not its address, or at whatever the next press saves
//  - Break it's action toy still fails what a press sends, through the one interceptor
//  - with `__plumbInterceptOff` set, plumber replaces nothing
//  - the round trip: record, save, save a fault tried on the page, stop the backend, and `sm fault run` replays it
// sm is read from PLUMBER_SM, else the checkouts beside this repository; without one that has the scrubber the file skips.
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
const SM = [process.env.PLUMBER_SM, join(repo, '../sm')].filter(Boolean).find((dir) => existsSync(join(dir, 'src/fault/scrub.mjs')));
const skip = SM ? false : 'no copy of sm with the scrubber (src/fault/scrub.mjs): set PLUMBER_SM';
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
async function ready(t, init) {
  const { page, errors } = await open(t, 'about:blank');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  if (init) await page.addInitScript(init);
  await page.goto(app.url);
  await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__plumb.ready());
  await page.locator('li').first().waitFor();
  await page.waitForFunction(() => /open/.test(document.querySelector('.me').textContent));
  return { page, errors };
}
/** Every request, asked for on purpose: Alt+R, All, the request's row, the fault. */
async function arm(page, key, kind) {
  await page.keyboard.press('Alt+R');
  await bar(page).locator('[data-do="all"]').click();
  await o(page, `.fl-pop [data-row="${key}"]`).click();
  await o(page, `.fl-pop [data-kind="${kind}"]${key === '*' ? '[data-any]' : `[data-key="${key}"]`}`).click();
  await o(page, '.fl-bar[data-phase="armed"]').waitFor();
}
const says = (page, words) => page.waitForFunction((words) => document.querySelector('plumb-overlay')?.shadowRoot?.querySelector('.fl-bar:not([hidden])')?.textContent.includes(words), words, { timeout: 15000 });
/** The verdict, once the page has been watched: its colour and its words. */
async function verdict(page) {
  await o(page, '.fl-bar[data-phase="verdict"]').waitFor({ timeout: 20000 });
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
  await bar(page).locator('[data-do="copy"]').click();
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
  await bar(page).locator('[data-what="first"]').click();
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
  await bar(page).locator('[data-do="all"]').click();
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

test('Break it’s action toy fails what a press sends, through the one interceptor', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  // one place replaces the page's fetch: it is the same function before and after the toy is armed
  await page.evaluate(() => { window.__fetchBefore = window.fetch; window.__sendBefore = XMLHttpRequest.prototype.send; });
  const from = backend.hits.length;
  await page.keyboard.press('Alt+S');
  await page.locator('[data-plumb-layer="break-it"] [data-toy="action"]').click();
  await page.waitForFunction(() => typeof window.__plumbNet.action === 'function', null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => window.fetch === window.__fetchBefore && XMLHttpRequest.prototype.send === window.__sendBefore), true, 'the toy replaced fetch a second time');
  await page.locator('#add').click();
  await page.waitForFunction(() => window.__plumb.breakIt.read().some((n) => n.kind === 'stuck'), null, { timeout: 20000 });
  const notes = await page.evaluate(() => window.__plumb.breakIt.read());
  assert.match(notes.find((n) => n.kind === 'stuck').title, /stays disabled after the failure/);
  // (Break it reads the page ahead in a frame of its own, whose first requests do reach the backend)
  assert.deepEqual((await reached(from)).filter((hit) => hit.startsWith('POST /api')), [], 'the request the toy failed reached the backend');
  await page.keyboard.press('Alt+S');
  assert.equal(await page.evaluate(() => window.__plumbNet.action), null, 'the toy let go of the interceptor');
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
  await bar(page).locator('[data-do="record"]').click();
  await bar(page).locator('[data-do="rec-on"]').click();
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
  await bar(page).locator('[data-do="record"]').click();
  // every answer the page read: three as it opened, Like, Add, and Star with the count read again after it
  await says(page, 'Recording · 7 answers');
  // nothing is in the plan until Save plan; what waits is in plumber's cache, which git never sees
  assert.equal(existsSync(plan), false, 'a plan was written before Save plan');
  const draft = await readFile(join(root, '.plumber/cache/fault/session.json'), 'utf8');
  assert.match(await readFile(join(root, '.plumber/cache/.gitignore'), 'utf8'), /^\*$/m);
  await bar(page).locator('[data-do="keep"]').click();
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
  await bar(page).locator('[data-do="probe"]').click();
  await says(page, 'Saved to .state/fault/plan.json. Run npx sm fault run');
  const made = JSON.parse(await readFile(plan, 'utf8'));
  assert.equal(made.url, app.url);
  // the press is found the way a test finds it, by role and name, and placed by the button's own line
  assert.deepEqual(made.probes.map(({ kind, endpoint, trigger, line, file }) => ({ kind, endpoint, trigger, line: typeof line, file: file.endsWith('src/Errands.jsx') })),
    [{ kind: 'fail-once', endpoint: 'POST /api/errands', trigger: [{ click: 'role=button[name="Add “Buy milk”"]' }], line: 'number', file: true }]);
  assert.equal(made.routes.length, 7, 'saving a fault kept the answers');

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
