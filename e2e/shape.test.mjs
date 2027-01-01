// @tier browser
// `plumber shape`: the shape of one page, read by the real CLI in real Chromium from pages a small server draws.
// It needs no overlay and no project, so the pages are plain HTML. What is guarded is what was agreed
// (docs/briefs/shape-engine.md, section 21), through what another tool reads: the JSON and the exit code.
//   - it judges nothing: a page with a miss still exits 0
//   - a type size is held only against text drawn the same: a paragraph that drifted is said, a wordmark in another
//     typeface and a deliberate second size are not (21.25)
//   - what is inside a picture the page builds out of HTML is not marked, and the picture is counted (21.26)
//   - a page that draws nothing is an error, never an empty report (21.21)
//   - a second width gives what the page keeps (21.10)
//   - a thing off its line by a declaration is given that declaration and the rule that wrote it (section 23)
//   - text plays roles read from its drawing and its markup, and a heading set in pixels over body set in rem ends
//     up smaller than the body when a person sets a larger text size (section 24)
//   - pages of one site read together say where they draw a heading level or their shared header differently (25)
//   - type sizes that are whole steps of a fraction of the root are found as that step; a step of a pixel is not (26)
//   - a heading as near to what is before it as to what it heads is said; one set apart over its section is not (28)
//   - --system writes the page's roles as CSS custom properties, in rem of the page's root (29), and over several
//     pages one sheet for the site, naming the page that departs from it (32)
//   - the main action is the labelled filled button the first screen draws once; a field, a toggle switched on and a
//     button with no words are roles of their own (27, 30)
//   - the live view's tidy preview restyles a one-off look like its role and puts the page back exactly, and its eye
//     view outlines the main action (34); at a larger text size it rings the headings that fall under the body, and
//     a phone's width goes back to the window's own (36)
//   - each screen down a page says its main action; the sheet writes the spaces, shadows and motion the code
//     declares (37, 38); a page that says it is loading is waited for; --tokens writes it as W3C Design Tokens (43)
// Wording is not pinned anywhere.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const repo = fileURLToPath(new URL('../', import.meta.url));
const cli = join(repo, 'dist/cli.js');
const run = promisify(execFile);

const para = (words, style = '') => `<p style="margin:0 0 16px;${style}">${words}</p>`;
const BODY = ['Every order gets a route the moment it is placed, and the route changes when the weather does.', 'Drivers see one list. Dispatch sees the same list, with the reasons beside each stop.',
  'Customers get a window of an hour, and a message when the van is two stops away.', 'Returns go on the same van. Nobody books them twice.',
  'Reports are a page, not a project: what was late, why, and what it cost.', 'It runs on the phones your drivers already have.'];
const page = (inner) => `<!doctype html><meta charset="utf-8"><title>shape</title>
<body style="margin:0;font:16px/24px system-ui;color:#1c1f24;background:#fff"><main style="max-width:680px;margin:48px auto;padding:0 24px">
<div style="font:700 17.6px/24px Georgia,serif;margin:0 0 40px">Northwind</div>
<h1 style="font:600 40px/48px system-ui;margin:0 0 16px">Shipping, without the spreadsheet</h1>
${inner}
<h2 style="font:600 24px/32px system-ui;margin:0 0 12px">Pricing</h2>
${['Billed by the van, by the month.', 'Cancel any time.', 'The first van is free for a month.'].map((w) => para(w, 'font-size:14px;color:#5b6370')).join('\n')}
${para('Prices exclude tax.', 'font-size:13px;color:#5b6370')}
</main></body>`;
const PAGES = {
  // one paragraph at 16.5px among five at 16px; a wordmark at 17.6px in another typeface; one line at 13px among three at 14px
  '/drift': page(BODY.map((w, k) => para(w, k === 2 ? 'font-size:16.5px' : '')).join('\n')),
  '/clean': page(BODY.map((w) => para(w)).join('\n')),
  // the same drifted paragraph, inside a part the page marks as not there to be used
  '/mock': page(`${BODY.slice(3).map((w) => para(w)).join('\n')}\n<div aria-hidden="true" inert style="margin:0 0 16px;padding:16px;border-radius:12px;background:#f2f4f7">${BODY.slice(0, 3).map((w, k) => para(w, k === 2 ? 'font-size:16.5px' : '')).join('\n')}</div>`),
  // seven full-width paragraphs, each in a row padded 24px a side; one row's left padding is 29px
  '/pad': `<!doctype html><meta charset="utf-8"><title>pad</title>
<style>body{margin:0;font:16px/24px system-ui;color:#1c1f24;background:#fff} main{width:760px;margin:48px auto} h1{font:600 32px/40px system-ui;margin:0 0 24px} p{margin:0} .row{padding:0 24px;margin:0 0 14px} .row.odd{padding-left:29px}</style>
<main><h1>Shipping, without the spreadsheet</h1>
${[...BODY, 'Setup takes a morning. Your first routes are planned before lunch on the very same day, we promise.'].map((w, k) => `<div class="row${k === 3 ? ' odd' : ''}"><p>${w} It is written out long enough to fill the line it sits on.</p></div>`).join('\n')}
</main>`,
  // the body in rem, which follows a person's text size; the section headings in px, which do not
  '/rem': `<!doctype html><meta charset="utf-8"><title>rem</title>
<style>body{margin:0;font-family:system-ui;color:#1c1f24;background:#fff} main{max-width:680px;margin:48px auto;padding:0 24px} h1{font:600 2.25rem/1.2 system-ui;margin:0 0 1rem} h2{font:600 18px/24px system-ui;margin:2rem 0 .5rem} p{font-size:1rem;line-height:1.5;margin:0 0 1rem}</style>
<main><h1>Shipping, without the spreadsheet</h1>${['Routes', 'Drivers', 'Returns'].map((h, k) => `<h2>${h}</h2>${BODY.slice(k * 2, k * 2 + 2).map((w) => `<p>${w}</p>`).join('')}`).join('')}</main>`,
  // two pages of one site with one header; on the second, a header link and the section headings have drifted
  ...Object.fromEntries(['a', 'b'].map((k) => [`/site-${k}`, `<!doctype html><meta charset="utf-8"><title>${k}</title>
<style>body{margin:0;font:16px/24px system-ui;color:#1c1f24;background:#fff} header{display:flex;gap:24px;padding:16px 24px} header a{color:#1c1f24;text-decoration:none;font-size:15px} main{max-width:680px;margin:32px auto;padding:0 24px} h1{font:600 32px/40px system-ui;margin:0 0 16px} h2{font:600 ${k === 'a' ? 20 : 24}px/28px system-ui;margin:24px 0 8px} p{margin:0 0 12px}${k === 'b' ? ' header a.pricing{font-size:14px}' : ''}</style>
<header><a href="/site-a">Home</a><a href="/docs">Docs</a><a class="pricing" href="/pricing">Pricing</a><a href="/blog">Blog</a></header>
<main><h1>${k === 'a' ? 'Shipping, without the spreadsheet' : 'Routes, explained'}</h1>${['Routes', 'Drivers', 'Returns'].map((h, n) => `<h2>${h}</h2>${BODY.slice(n * 2, n * 2 + 2).map((w) => `<p>${w}</p>`).join('')}`).join('')}</main>`])),
  // every size an eighth of a 17.6px root, and one size off it
  '/scale': `<!doctype html><meta charset="utf-8"><title>scale</title>
<style>html{font-size:17.6px} body{margin:0;font-family:system-ui;color:#1c1f24;background:#fff} main{max-width:680px;margin:48px auto;padding:0 24px} h1{font:600 3rem/1.2 system-ui;margin:0 0 1rem} h2{font:600 1.125rem/1.4 system-ui;margin:2rem 0 .5rem} p{font-size:.875rem;line-height:1.5;margin:0 0 1rem} small{display:block;font-size:.75rem;margin:0 0 1rem} .odd{font-size:15px}</style>
<main><h1>Shipping, without the spreadsheet</h1>${['Routes', 'Drivers', 'Returns'].map((h, k) => `<h2>${h}</h2>${BODY.slice(k * 2, k * 2 + 2).map((w) => `<p>${w}</p>`).join('')}<small>Updated this week.</small>`).join('')}<p class="odd">A note set in pixels, apart from the rest.</p></main>`,
  // two sections; on /even everything is spaced alike, on /apart each heading has more room above than below
  ...Object.fromEntries([['even', 12, 12], ['apart', 40, 8]].map(([k, top, under]) => [`/${k}`, `<!doctype html><meta charset="utf-8"><title>${k}</title>
<style>body{margin:0;font:16px/24px system-ui;color:#1c1f24;background:#fff} main{max-width:680px;margin:48px auto;padding:0 24px} h2{font:600 20px/28px system-ui;margin:${top}px 0 ${under}px} ul{list-style:none;margin:0;padding:0} li{margin:0 0 4px}</style>
<main>${['Routes', 'Drivers', 'Returns'].map((h) => `<h2>${h}</h2><ul>${BODY.slice(0, 3).map((w) => `<li>${w.split('.')[0]}</li>`).join('')}</ul>`).join('')}</main>`])),
  // a first screen with one labelled filled button, a search field, a toggle switched on and a filled icon button
  '/action': `<!doctype html><meta charset="utf-8"><title>action</title>
<style>body{margin:0;font:16px/24px system-ui;color:#1c1f24;background:#fff} header{display:flex;gap:16px;align-items:center;padding:16px 24px} input{font:inherit;padding:8px 12px;border:1px solid #c9cfd6;border-radius:8px;background:#fff;width:240px} .chip{font:inherit;padding:6px 12px;border-radius:999px;border:0;background:#1c1f24;color:#fff} .icon{width:36px;height:36px;border:0;border-radius:999px;background:#2453d6} .go{font:600 18px/24px system-ui;padding:14px 28px;border:0;border-radius:10px;background:#2453d6;color:#fff} main{max-width:680px;margin:48px auto;padding:0 24px} h1{font:600 40px/48px system-ui;margin:0 0 16px}</style>
<header><input type="search" placeholder="Search routes"><button class="chip" aria-pressed="true">All</button><button class="chip" aria-pressed="false" style="background:#eef0f3;color:#1c1f24">Late</button><button class="icon" aria-label="Copy link"></button></header>
<main><h1>Shipping, without the spreadsheet</h1>${BODY.slice(0, 2).map((w) => para(w)).join('')}<button class="go">Start a route</button></main>`,
  // three screens: a main action on the first, none on the second, two on the third; buttons that move and lift
  '/long': `<!doctype html><meta charset="utf-8"><title>long</title>
<style>body{margin:0;font:16px/24px system-ui;color:#1c1f24;background:#fff} section{height:900px;box-sizing:border-box;padding:48px 24px;max-width:680px;margin:0 auto} h2{font:600 24px/32px system-ui;margin:0 0 16px} p{margin:0 0 16px} .go{font:600 16px/24px system-ui;padding:12px 24px;margin:0 16px 0 0;border:0;border-radius:10px;background:#2453d6;color:#fff;transition:background-color 200ms ease-out;box-shadow:0 4px 12px rgba(0,0,0,.2)} .two{background:#1c1f24}</style>
<section><h2>Routes</h2>${para(BODY[0])}<button class="go">Start a route</button></section>
<section><h2>Drivers</h2>${para(BODY[1])}${para(BODY[2])}</section>
<section><h2>Returns</h2>${para(BODY[3])}<button class="go">Book a return</button><button class="go two">Talk to us</button></section>`,
  // a loading screen that holds still for longer than the reading's wait, then the page
  '/loading': `<!doctype html><meta charset="utf-8"><title>loading</title><body style="margin:0;font:16px/24px system-ui">
<div role="status" id="wait">Loading…</div>
<script>setTimeout(() => { document.getElementById('wait').remove(); document.body.insertAdjacentHTML('beforeend', '<main style="max-width:680px;margin:48px auto;padding:0 24px"><h1>Shipping, without the spreadsheet</h1>${BODY.map((w) => `<p>${w}</p>`).join('')}</main>'); }, 2500);</script></body>`,
  // notes drawn too faint to read, and a switched-off button drawn as faint, which WCAG exempts
  '/faint': `<!doctype html><meta charset="utf-8"><title>faint</title>
<style>body{margin:0;font:16px/24px system-ui;color:#1c1f24;background:#fff} main{max-width:680px;margin:48px auto;padding:0 24px} small{display:block;font-size:13px;color:#aaa;margin:0 0 16px} button{font:14px system-ui;color:#aaa;background:none;border:0;padding:0;margin:0 0 8px;display:block}</style>
<main><h1>Shipping, without the spreadsheet</h1>${BODY.slice(0, 3).map((w) => `${para(w)}<small>Updated this week.</small>`).join('')}${['Export', 'Archive', 'Share'].map((w) => `<button disabled>${w}</button>`).join('')}<div style="padding:32px 40px 56px 64px;margin:0 0 72px">A box padded on the step.</div><div style="padding:80px 88px 96px 104px">Another.</div><div class="odd" style="padding:13px;margin:16px 0 0">A box padded off the page's step.</div></main>`,
  '/empty': '<!doctype html><meta charset="utf-8"><title>empty</title><body></body>',
};

async function serve(t) {
  const server = http.createServer((req, res) => { const body = PAGES[new URL(req.url, 'http://x').pathname]; res.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); res.end(body ?? ''); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => server.close(done)));
  return `http://127.0.0.1:${server.address().port}/`;
}
const shape = (args) => run('node', [cli, 'shape', ...args, '--wait', '0'], { cwd: repo, env: process.env, timeout: 150000 }).then((r) => ({ code: 0, ...r }), (e) => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
const read = async (args) => { const r = await shape([...args, '--json']); assert.equal(r.code, 0, r.stderr); return JSON.parse(r.stdout); };

test('a drifted size is said among text drawn the same, the run still exits 0, and a second width says what the page keeps', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  // the route is given after the command, as a person would
  const d = await read(['--url', url, 'drift', '--narrow', '390']);
  assert.equal(d.schemaVersion, 1);
  assert.ok(d.things > 10, `the page was read: ${d.things} things`);
  assert.equal(d.misses.sizes.length, 1, JSON.stringify(d.misses.sizes));
  const [odd] = d.misses.sizes;
  assert.equal(odd.size, 16.5); assert.equal(odd.near, 16); assert.equal(odd.pieces, 1); assert.equal(odd.kept, 5);
  // both numbers of the one scale: what it adds, and the evidence that it is a slip
  assert.ok(odd.adds > 0 && odd.saved > 0, JSON.stringify(odd));
  // the reading of the whole page is there for another tool: how busy it is, and where the eye is pulled
  assert.ok(d.busy.bits > 0 && d.busy.saves >= 0 && d.busy.saves <= 1, JSON.stringify(d.busy).slice(0, 200));
  assert.ok(Array.isArray(d.eye.stops) && d.eye.stops.length > 0);
  assert.equal(d.narrow.width, 390);
  assert.ok(d.narrow.kept.both > 0, 'text is followed from the wide page to the narrow one');
});

test('a page with nothing off says so', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const d = await read(['--url', `${url}clean`]);
  assert.deepEqual(d.misses.sizes, []);
});

test('what is inside a picture the page builds out of HTML is not marked, and the picture is counted', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const d = await read(['--url', `${url}mock`]);
  assert.deepEqual(d.misses.sizes, [], 'the drifted paragraph is inside the part the page marks as not there to be used');
  assert.equal(d.shown.length, 1); assert.equal(d.shown[0].why, 'said'); assert.ok(d.shown[0].things >= 3);
});

test('a thing off its line is given the declaration that puts it right, and the rule that wrote it', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const d = await read(['--url', `${url}pad`]);
  assert.equal(d.misses.edges.length, 1, JSON.stringify(d.misses.edges).slice(0, 300));
  const { code } = d.misses.edges[0];
  assert.equal(code.found, true, JSON.stringify(code));
  // a value the page already has: the row's other side, and every other row
  assert.equal(code.property, 'padding-left'); assert.equal(code.from, '29px'); assert.equal(code.to, '24px');
  assert.equal(code.written.selector, '.row.odd');
});

test('roles come from the drawing and the markup, and a heading in pixels falls under body in rem at a larger text size', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const d = await read(['--url', `${url}rem`, '--text-size', '24']);
  const names = d.roles.list.map((r) => r.name);
  assert.ok(names.includes('Heading 1') && names.includes('Heading 2') && names.includes('Body'), names.join(', '));
  assert.equal(d.roles.order.wrong, 0);
  assert.equal(d.larger.size, 24);
  assert.deepEqual(d.larger.under.map((u) => u.name), ['Heading 2'], JSON.stringify(d.larger));
  // the heading in rem grows with the rest and keeps its place
  assert.ok(!d.larger.swapped.length);
});

test('pages of one site read together say where they draw a heading level or their shared header differently', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const d = await read(['--url', url, 'site-a', 'site-b']);
  assert.equal(d.pages.length, 2);
  const h2 = d.across.roles.find((r) => r.name === 'Heading 2');
  assert.ok(h2 && h2.ways.length === 2, JSON.stringify(d.across.roles));
  assert.deepEqual(d.across.shared.map((x) => x.text), ['Pricing'], JSON.stringify(d.across.shared));
});

test('type sizes that are whole steps of a fraction of the root are found as that step, and a size off it is named', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const d = await read(['--url', `${url}scale`]);
  const sc = d.recipe.scale;
  assert.ok(sc, 'a scale is found');
  assert.equal(sc.kind, 'steps'); assert.equal(sc.step, 2.2); assert.equal(d.recipe.root, 17.6);
  assert.deepEqual(sc.off, [15]);
  // a page of whole-pixel sizes in no pattern has none: a step of a pixel tells nothing there
  const plain = await read(['--url', `${url}drift`]);
  assert.equal(plain.recipe.scale, null, JSON.stringify(plain.recipe.scale));
});

test('a heading as near to what is before it as to what it heads is said, and one set apart over its section is not', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const even = await read(['--url', `${url}even`]);
  assert.deepEqual(even.roles.torn.map((x) => [x.what, x.kind]), [['Drivers', 'even'], ['Returns', 'even']], JSON.stringify(even.roles.torn));
  const apart = await read(['--url', `${url}apart`]);
  assert.deepEqual(apart.roles.torn, []);
});

test('--system writes the roles as CSS custom properties, in rem of the page root', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', `${url}scale`, '--system']);
  assert.equal(r.code, 0, r.stderr);
  // CSS is output another tool reads, so its declarations are what is held here
  for (const line of ['--heading-1-size: 3rem;', '--heading-2-size: 1.125rem;', '--body-size: 0.875rem;', '--body-line-height: 1.5;']) assert.ok(r.stdout.includes(line), `${line}\n${r.stdout}`);
  // roles that share a colour point at one colour token
  assert.match(r.stdout, /--heading-2-color: var\(--color-[a-z0-9-]+\);/);
  // and a colour is named by its job: the text most words are set in is the text colour
  assert.ok(r.stdout.includes('--body-color: var(--color-text);'), r.stdout);
  // typefaces by their job and weights by number, which every role points at
  assert.ok(r.stdout.includes('--font-body: "system-ui";') && r.stdout.includes('--body-font: var(--font-body);'), r.stdout);
  assert.match(r.stdout, /--heading-2-weight: var\(--weight-600\);/);
  assert.match(r.stdout, /^:root \{$/m);
});

test('the main action is the labelled filled button, not a field, a toggle switched on or an icon button', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', `${url}action`, '--json']);
  assert.equal(r.code, 0, r.stderr);
  const d = JSON.parse(r.stdout), names = d.roles.list.map((x) => x.name);
  for (const n of ['Field', 'Choice, selected', 'Button with no words']) assert.ok(names.includes(n), names.join(', '));
  assert.equal(d.eye.action?.what, 'Start a route', JSON.stringify(d.eye.action));
  assert.equal(d.eye.action.filled, 1);
});

test('--system over several pages writes one sheet for the site and names the page that departs from it', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', url, 'site-a', 'site-b', '--system']);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^:root \{$/m);
  assert.equal((r.stdout.match(/^:root \{$/gm) ?? []).length, 1, 'one sheet, not one a page');
  assert.match(r.stdout, /--heading-2-size: [0-9.]+rem;/);
  // the heading level drawn another way on the second page is named with that page
  assert.ok(/Heading 2[^*]*\/site-b/.test(r.stdout), r.stdout);
});

test('the live view tidies a one-off look into its role and puts it back exactly, and lights the main action', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const { chromium } = await import('playwright');
  const { seenAt } = await import(join(repo, 'overlay/src/shape/run.js'));
  const browser = await chromium.launch({ executablePath: (process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM) || undefined }); t.after(() => browser.close());
  const open = async (path) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route('**/__plumber__/**', (r) => { const f = join(repo, 'overlay/src', decodeURIComponent(new URL(r.request().url()).pathname.split('/__plumber__/')[1])); r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) }); });
    await page.goto(`${url}${path}`);
    const shot = await page.screenshot(), read = await page.evaluate(async () => { const { survey } = await import('/__plumber__/shape/survey.js'); return { ...survey(window, location.host), tall: innerHeight }; });
    const eye = seenAt({ ...read, shot, again: shot }); if (eye) delete eye.map;
    await page.evaluate(async (eye) => { const { shapeView } = await import('/__plumber__/shape/onpage.js'); window.v = await shapeView(window, { eye }); await window.v.open(); }, eye);
    return page;
  };
  // the paragraph set in pixels, apart from the rest, takes the body's size; T again leaves its style as it was
  const page = await open('scale'), odd = page.locator('.odd'), size = () => odd.evaluate((e) => getComputedStyle(e).fontSize);
  const was = await odd.evaluate((e) => e.getAttribute('style'));
  assert.equal(await size(), '15px');
  await page.keyboard.press('t'); await page.waitForTimeout(600);
  assert.equal(await size(), await page.locator('p').first().evaluate((e) => getComputedStyle(e).fontSize));
  await page.keyboard.press('t'); await page.waitForTimeout(600);
  assert.equal(await size(), '15px');
  assert.equal(await odd.evaluate((e) => e.getAttribute('style')), was);
  // E numbers where the eye goes and outlines the main action, the labelled filled button
  const act = await open('action');
  await act.keyboard.press('e'); await act.waitForTimeout(600);
  const drawn = await act.evaluate(() => { const r = document.querySelector('[data-plumber-shape]').shadowRoot, o = r.querySelector('.act')?.getBoundingClientRect(), b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Start a route').getBoundingClientRect(); return { stops: r.querySelectorAll('.stop').length, around: !!o && o.left < b.left && o.right > b.right && o.top < b.top && o.bottom > b.bottom }; });
  assert.ok(drawn.stops >= 3, JSON.stringify(drawn));
  assert.ok(drawn.around, JSON.stringify(drawn));
});

test('the live view rings headings that fall under the body at a larger text size, and shows a phone width, then puts both back', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const { chromium } = await import('playwright');
  const { lend } = await import(join(repo, 'overlay/src/shape/run.js'));
  const browser = await chromium.launch({ executablePath: (process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM) || undefined }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('**/__plumber__/**', (r) => { const f = join(repo, 'overlay/src', decodeURIComponent(new URL(r.request().url()).pathname.split('/__plumber__/')[1])); r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) }); });
  await page.goto(`${url}rem`); await lend(page);
  await page.evaluate(async () => { const { shapeView } = await import('/__plumber__/shape/onpage.js'); window.v = await shapeView(window); await window.v.open(); });
  const state = () => page.evaluate(() => { const r = document.querySelector('[data-plumber-shape]').shadowRoot; const rings = [...r.querySelectorAll('.left')].map((e) => e.getBoundingClientRect()); const h2 = [...document.querySelectorAll('h2')].map((e) => e.getBoundingClientRect());
    return { rings: rings.length, round: rings.every((o) => h2.some((b) => o.left <= b.left && o.right >= b.right && o.top <= b.top && o.bottom >= b.bottom)), body: getComputedStyle(document.querySelector('p')).fontSize, wide: innerWidth }; });
  const rest = await state();
  // L: the section headings, set in pixels, are no larger than the body set in rem, and only they are ringed
  await page.keyboard.press('l'); await page.waitForTimeout(1500);
  const big = await state();
  assert.ok(big.rings >= 1 && big.round, JSON.stringify(big));
  assert.notEqual(big.body, rest.body);
  await page.keyboard.press('l'); await page.waitForTimeout(1200);
  assert.deepEqual(await state(), rest);
  // N: the window is as wide as a phone, and back
  await page.keyboard.press('n'); await page.waitForTimeout(1500);
  assert.equal((await state()).wide, 390);
  await page.keyboard.press('n'); await page.waitForTimeout(1200);
  assert.equal((await state()).wide, 1440);
});

test('each screen down the page says its main action, and the sheet writes the code\'s spaces, shadows and motion', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', `${url}long`, '--json']);
  assert.equal(r.code, 0, r.stderr);
  const d = JSON.parse(r.stdout);
  assert.deepEqual(d.actions.map((a) => [a.what, a.filled]), [['Start a route', 1], [null, 0], [d.actions[2].what, 2]]);
  assert.ok(['Book a return', 'Talk to us'].includes(d.actions[2].what));
  const s = await shape(['--url', `${url}long`, '--system']);
  assert.match(s.stdout, /--space-[0-9_]+: [0-9.]+rem;/);
  assert.match(s.stdout, /--shadow-1: .*12px/);
  assert.ok(s.stdout.includes('--duration-200: 200ms;'), s.stdout);
});

test('a page that says it is still loading is waited for, not read as the page', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  // the test runs with --wait 0 elsewhere; here the reading's own default hold, shorter than the loading screen
  const r = await run('node', [cli, 'shape', '--url', `${url}loading`, '--json'], { cwd: repo, env: process.env, timeout: 150000 });
  const d = JSON.parse(r.stdout);
  assert.ok(d.roles.list.some((x) => x.name === 'Heading 1'), JSON.stringify(d.roles.list.map((x) => x.name)));
});

test('text drawn under the contrast WCAG asks is said by role, and switched-off parts are not counted', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', `${url}faint`, '--system']);
  assert.equal(r.code, 0, r.stderr);
  // the three notes, #aaa on white, are 2.3:1 where 13px text needs 4.5:1; the buttons are as faint and disabled
  assert.match(r.stdout, /Under the contrast text needs[^*]*3 of 3 pieces/);
  assert.match(r.stdout, /switched off/);
  assert.doesNotMatch(r.stdout, /Under the contrast text needs[^*]*control/i);
});

test('the live view rings faint text and the spaces written off the step, and puts them away', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ executablePath: (process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM) || undefined }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('**/__plumber__/**', (r) => { const f = join(repo, 'overlay/src', decodeURIComponent(new URL(r.request().url()).pathname.split('/__plumber__/')[1])); r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) }); });
  await page.goto(`${url}faint`);
  await page.evaluate(async () => { const { shapeView } = await import('/__plumber__/shape/onpage.js'); window.v = await shapeView(window); await window.v.open(); });
  const marks = () => page.evaluate(() => { const r = document.querySelector('[data-plumber-shape]').shadowRoot; return { left: r.querySelectorAll('.left').length, off: r.querySelectorAll('.off').length }; });
  // C: the three faint notes are ringed, the three disabled buttons are marked apart
  await page.keyboard.press('c'); await page.waitForTimeout(500);
  assert.deepEqual(await marks(), { left: 3, off: 3 });
  // the one bar says which mode is on: its Contrast action is pressed, and the others are not
  assert.deepEqual(await page.evaluate(() => [...document.querySelector('[data-plumber-shape]').shadowRoot.querySelectorAll('.bar [data-mode][aria-pressed="true"]')].map((b) => b.dataset.mode)), ['contrast']);
  await page.keyboard.press('c'); await page.waitForTimeout(300);
  assert.deepEqual(await marks(), { left: 0, off: 0 });
  // S: the box padded 13px on a page that steps by 8px is ringed
  await page.keyboard.press('s'); await page.waitForTimeout(500);
  const ring = await page.evaluate(() => { const r = document.querySelector('[data-plumber-shape]').shadowRoot, o = [...r.querySelectorAll('.left')].map((e) => e.getBoundingClientRect()), b = document.querySelector('.odd').getBoundingClientRect(); return o.some((x) => x.left <= b.left && x.right >= b.right && x.top <= b.top && x.bottom >= b.bottom); });
  assert.ok(ring, await page.evaluate(() => document.querySelector('[data-plumber-shape]').shadowRoot.querySelector('.say')?.textContent));
  await page.keyboard.press('s'); await page.waitForTimeout(300);
  assert.equal((await marks()).left, 0);
  // the bar's actions do what their keys do: clicking Roles outlines the text, as R does
  await page.evaluate(() => document.querySelector('[data-plumber-shape]').shadowRoot.querySelector('.bar [data-mode="roles"]').click()); await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => document.querySelector('[data-plumber-shape]').shadowRoot.querySelectorAll('.rl').length) > 0);
});

test('--tokens writes the system as a W3C Design Tokens file, with roles pointing at shared tokens', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', `${url}scale`, '--tokens']);
  assert.equal(r.code, 0, r.stderr);
  // a format another tool reads: its $type and $value, and references in braces
  const d = JSON.parse(r.stdout);
  assert.deepEqual(d.font.body, { $type: 'fontFamily', $value: 'system-ui' });
  assert.equal(d.typography.body.$type, 'typography');
  assert.deepEqual(d.typography.body.$value.fontSize, { value: 0.875, unit: 'rem' });
  assert.equal(d.typography.body.$value.fontFamily, '{font.body}');
  assert.equal(d.typography['heading-2'].$value.fontWeight, '{fontWeight.600}');
  assert.equal(d.textColor.body.$value, '{color.text}');
  assert.deepEqual(d.color.text.$value, { colorSpace: 'srgb', components: [0.11, 0.122, 0.141], hex: '#1c1f24' });
});

test('the site sheet names pages whose root size differs, since a rem is not the same length on each', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', url, 'site-a', 'scale', '--system']);
  assert.equal(r.code, 0, r.stderr);
  // the departure names each root with its page (the words round it are not held)
  const dep = r.stdout.split('\n').find((l) => l.includes('Departures')) ?? '';
  assert.match(dep, /16px on \/site-a/); assert.match(dep, /17\.6px on \/scale/);
});

test('a page that draws nothing is an error, not an empty report', { timeout: 170000 }, async (t) => {
  const url = await serve(t);
  const r = await shape(['--url', `${url}empty`]);
  assert.equal(r.code, 2, r.stderr);
  assert.equal(r.stdout, '');
});
