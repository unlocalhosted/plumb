// Breaking one request on your own page, and recording a page's answers for `sm fault` (overlay/early.js,
// overlay/src/faults.js, src/fault-sink.ts; docs/research/plumber-intercept-server.md, phase 1). A small app with a
// backend of its own (fixtures/fault-roundtrip), on a real Vite dev server with plumber, in a real Chromium:
//  - the overlay arms each of the four faults on a request the person picks, and the backend shows what reached it
//  - Break it's action toy still fails what a press sends, through the one interceptor
//  - with `__plumbInterceptOff` set, plumber replaces nothing
//  - the round trip: record, save, save a fault tried on the page, stop the backend, and `sm fault run` replays it
// sm is read from PLUMBER_SM, else the checkouts beside this repository; without one that has the scrubber the file skips.
// PLUMBER_SHOTS=<folder> keeps a screenshot of the armed mark and of the saved plan's card.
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
const SM = [process.env.PLUMBER_SM, join(repo, '../sm-wt-scrub'), join(repo, '../sm')].filter(Boolean).find((dir) => existsSync(join(dir, 'src/fault/scrub.mjs')));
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

const mark = (page) => page.locator('plumb-overlay .fl-mark');
const card = (page) => page.locator('plumb-overlay .fl');
async function ready(t, init) {
  const { page, errors } = await open(t, 'about:blank');
  if (init) await page.addInitScript(init);
  await page.goto(app.url);
  await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__plumb.ready());
  await page.locator('li').first().waitFor();
  return { page, errors };
}
/** The person's way: Alt+R, the request, the fault. */
async function arm(page, endpoint, label) {
  await page.keyboard.press('Alt+R');
  await card(page).locator(`[data-endpoint="${endpoint}"]`).click();
  await card(page).locator('.kinds button', { hasText: label }).click();
  await mark(page).waitFor();
}
const says = (page, words) => page.waitForFunction((words) => document.querySelector('plumb-overlay')?.shadowRoot?.querySelector('.fl-mark:not([hidden])')?.textContent.includes(words), words, { timeout: 15000 });
/** What reached the backend since `from`, once it has been quiet for a moment. */
const reached = async (from, quiet = 400) => { await delay(quiet); return backend.hits.slice(from); };
const shot = async (page, name) => { if (shots) { await mkdir(shots, { recursive: true }); await page.screenshot({ path: join(shots, name) }); } };

test('fail the next one: the request is answered 500 and never sent; Esc takes the mark away', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  await page.locator('#add').click(); // sent once for real, so the page's requests include it
  await page.waitForFunction(() => document.querySelector('#add').textContent.startsWith('Add'));
  const from = backend.hits.length;
  await arm(page, 'POST /api/errands', 'Fail the next one');
  assert.equal(await card(page).isHidden(), true, 'the card goes when a fault is armed');
  assert.match(await mark(page).textContent(), /The next POST \/api\/errands will fail\./);
  await shot(page, 'armed-fault.png');
  await page.locator('#add').click();
  await says(page, 'POST /api/errands failed with a 500. It was not sent.');
  assert.deepEqual(await reached(from), [], 'the failed request reached the backend');
  // the fixture's bug, met on the person's own page: the button is never given back
  assert.equal(await page.locator('#add').textContent(), 'Adding…');
  await shot(page, 'fired-fault.png');
  await page.keyboard.press('Escape');
  await mark(page).waitFor({ state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => window.__plumbNet.faults.length), 0);
});

test('Esc before the press clears the fault: the request goes through as written', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  await page.locator('#like').click();
  await page.waitForFunction(() => !document.querySelector('#like').textContent.endsWith(' 0'));
  await arm(page, 'POST /api/likes', 'Fail the next one');
  await page.keyboard.press('Escape');
  await mark(page).waitFor({ state: 'hidden' });
  const from = backend.hits.length;
  await page.locator('#like').click();
  assert.deepEqual(await reached(from), ['POST /api/likes']);
});

test('answer it late: the request is held 3 s, then sent once', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  await page.locator('#like').click();
  await page.waitForFunction(() => !document.querySelector('#like').textContent.endsWith(' 0'));
  const from = backend.hits.length;
  await arm(page, 'POST /api/likes', 'Answer it late');
  await page.locator('#like').click();
  const at = Date.now();
  await says(page, 'Holding POST /api/likes for 3 s.');
  assert.deepEqual(await reached(from, 1200), [], 'it was sent before the wait was over');
  await says(page, 'POST /api/likes was sent 3 s late.');
  assert.ok(Date.now() - at >= 2800, `sent after ${Date.now() - at} ms`);
  assert.deepEqual(await reached(from), ['POST /api/likes']);
});

test('answer two out of order: the first waits until the second has answered', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  const from = backend.hits.length;
  await arm(page, 'GET /api/errands', 'Answer two out of order');
  await page.locator('#refresh').click();
  await says(page, 'Holding the first GET /api/errands until a second one answers.');
  assert.deepEqual(await reached(from), [], 'the first was sent at once');
  await page.locator('#refresh').click();
  await says(page, 'The second GET /api/errands answered before the first.');
  assert.deepEqual(await reached(from), ['GET /api/errands', 'GET /api/errands']);
  // the first's answer landed last: early.js noted it done after the second
  const order = await page.evaluate(() => window.__plumbNet.requests.filter((r) => r.fault === 'reverse-order' || r.path === '/api/errands').slice(-2).map((r) => r.done));
  assert.ok(order[0] > order[1], `the first answered at ${order[0]}, the second at ${order[1]}`);
});

test('press twice: a second copy is never sent, and a button that guards itself is said to', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t);
  // Like has nothing to stop a second press
  await page.locator('#like').click();
  await page.waitForFunction(() => !document.querySelector('#like').textContent.endsWith(' 0'));
  const likes = Number((await page.locator('#like').textContent()).split('·')[1]);
  let from = backend.hits.length;
  await arm(page, 'POST /api/likes', 'Press twice');
  await page.locator('#like').click();
  await says(page, 'A second press sent POST /api/likes again. Neither has been sent.');
  assert.deepEqual(await reached(from), [], 'a request left the page while both were held');
  await mark(page).locator('button', { hasText: 'Send the first' }).click();
  await says(page, 'The first POST /api/likes was sent.');
  assert.deepEqual(await reached(from), ['POST /api/likes'], 'exactly one reached the backend');
  assert.equal(Number((await page.locator('#like').textContent()).split('·')[1]), likes + 1);
  await page.keyboard.press('Escape');
  // Add turns itself off while it waits: the second press finds nothing to press
  await page.locator('#add').click();
  await page.waitForFunction(() => document.querySelector('#add').textContent.startsWith('Add'));
  from = backend.hits.length;
  await arm(page, 'POST /api/errands', 'Press twice');
  await page.locator('#add').click();
  await says(page, 'The button could not be pressed a second time. POST /api/errands was sent once.');
  assert.deepEqual(await reached(from), ['POST /api/errands']);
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
  assert.deepEqual((await reached(from)).filter((hit) => hit.startsWith('POST')), [], 'the request the toy failed reached the backend');
  await page.keyboard.press('Alt+S');
  assert.equal(await page.evaluate(() => window.__plumbNet.action), null, 'the toy let go of the interceptor');
});

test('with __plumbInterceptOff set before the page’s scripts, plumber replaces nothing', { skip, timeout: 120000 }, async (t) => {
  const { page } = await ready(t, () => { window.__plumbInterceptOff = true; });
  const state = await page.evaluate(() => ({ fetch: /\[native code\]/.test(Function.prototype.toString.call(window.fetch)), open: /\[native code\]/.test(Function.prototype.toString.call(XMLHttpRequest.prototype.open)),
    send: /\[native code\]/.test(Function.prototype.toString.call(XMLHttpRequest.prototype.send)), off: window.__plumbNet.off, noted: window.__plumbNet.requests.length, armed: window.__plumbNet.arm({ kind: 'fail-once', endpoint: 'GET /api/errands' }) }));
  assert.deepEqual(state, { fetch: true, open: true, send: true, off: true, noted: 0, armed: null });
  await page.keyboard.press('Alt+R');
  assert.match(await card(page).textContent(), /Something else is answering this page’s requests/);
});

test('the round trip: record, save, stop the backend, and sm fault run replays the page and the fault', { skip, timeout: 240000 }, async (t) => {
  const { page } = await ready(t);
  const plan = join(root, '.state/fault/plan.json');
  // recording is asked for, and holds across the reload that sends the page's first requests again
  await page.keyboard.press('Alt+R');
  await card(page).locator('.record').click();
  await page.reload();
  await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__plumb.ready());
  await page.locator('li').first().waitFor();
  await page.locator('#like').click();
  await page.locator('#add').click();
  await page.waitForFunction(() => document.querySelector('#add').textContent.startsWith('Add'));
  await page.keyboard.press('Alt+R');
  await card(page).locator('.record', { hasText: '4 answers' }).waitFor({ timeout: 15000 });
  // nothing is in the plan until Save; what waits is in plumber's cache, which git never sees
  assert.equal(existsSync(plan), false, 'a plan was written before Save');
  const draft = await readFile(join(root, '.plumber/cache/fault/session.json'), 'utf8');
  assert.match(await readFile(join(root, '.plumber/cache/.gitignore'), 'utf8'), /^\*$/m);
  await card(page).locator('.save').click();
  await card(page).locator('.why', { hasText: 'Saved 4 answers to .state/fault/plan.json' }).waitFor({ timeout: 15000 });
  assert.match(await card(page).locator('.why').textContent(), /with 2 secret fields and 1 email taken out\./);
  await shot(page, 'saved-plan.png');
  const saved = await readFile(plan, 'utf8');
  for (const [name, secret] of Object.entries(SECRETS)) for (const [where, text] of [['the plan', saved], ['the cache', draft]]) assert.equal(text.includes(secret), false, `${name} is in ${where}`);
  const routes = JSON.parse(saved).routes;
  assert.deepEqual(routes.map((r) => r.match).sort(), ['GET /api/errands', 'GET /api/me', 'POST /api/errands', 'POST /api/likes']);
  assert.equal(routes.find((r) => r.match === 'GET /api/me').json.name, 'Priya');
  await page.keyboard.press('Escape');

  // a fault tried on the page is saved beside the answers, as a probe sm fault can run
  await arm(page, 'POST /api/errands', 'Fail the next one');
  await page.locator('#add').click();
  await says(page, 'POST /api/errands failed with a 500.');
  await mark(page).locator('.save-fault').click();
  await says(page, 'Saved to .state/fault/plan.json. Run npx sm fault run');
  const made = JSON.parse(await readFile(plan, 'utf8'));
  assert.equal(made.url, app.url);
  assert.deepEqual(made.probes.map(({ kind, endpoint, trigger, line, file }) => ({ kind, endpoint, trigger, line: typeof line, file: file.endsWith('src/Errands.jsx') })),
    [{ kind: 'fail-once', endpoint: 'POST /api/errands', trigger: [{ click: '#add' }], line: 'number', file: true }]);
  assert.equal(made.routes.length, 4, 'saving a fault kept the answers');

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
