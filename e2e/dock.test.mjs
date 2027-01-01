// The dock as a person meets it: bottom right, it says what React Plumber is doing; Select picks an element without Alt.
// Real Vite, real React, real Chromium, the overlay's own demo app.
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { plumb } from '@unlocalhosted/react-plumber/vite';
import { openTool } from './helpers/bar.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));

async function browser(t) {
  try {
    const launched = await chromium.launch({ headless: true, executablePath: (process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM) || undefined });
    t.after(() => launched.close()); return launched;
  } catch (error) {
    if (!/Executable doesn't exist/.test(error.message)) throw error;
    t.skip('Playwright Chromium missing. Install with: npx playwright install chromium'); return null;
  }
}

async function demo(t) {
  const root = await mkdtemp(join(repo, 'fixtures/.dock-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  await cp(join(repo, 'overlay/demo/src'), join(root, 'src'), { recursive: true });
  await cp(join(repo, 'overlay/demo/index.html'), join(root, 'index.html'));
  const server = await createServer({ root, cacheDir: join(root, '.vite-cache'), configFile: false, plugins: [plumb({ watch: false }), tailwindcss()],
    oxc: { jsx: { runtime: 'automatic', development: true } }, logLevel: 'silent', server: { watch: null, host: '127.0.0.1', port: 0 } });
  t.after(() => server.close()); await server.listen();
  return `http://127.0.0.1:${server.httpServer.address().port}/`;
}

const dockOf = page => page.locator('plumb-overlay').getByRole('toolbar', { name: 'Plumb' });
const read = page => page.evaluate(() => {
  const dock = document.querySelector('plumb-overlay').shadowRoot.querySelector('.dock');
  const pick = dock.querySelector('.pick'), box = dock.getBoundingClientRect();
  return { state: dock.dataset.state, folded: dock.hasAttribute('data-fold'), say: dock.querySelector('.say').textContent,
    pressed: pick.getAttribute('aria-pressed'), cursor: document.documentElement.style.cursor,
    right: innerWidth - box.right, bottom: innerHeight - box.bottom, background: getComputedStyle(dock).backgroundColor };
});

test('the dock reads on dark pages and is still under reduced motion', { timeout: 60000 }, async t => {
  const launched = await browser(t); if (!launched) return;
  const url = await demo(t);
  const backgrounds = {};
  for (const scheme of ['light', 'dark']) {
    const page = await launched.newPage({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto(url);
    await page.waitForFunction(() => window.__plumb?.overlay);
    await dockOf(page).waitFor();
    backgrounds[scheme] = (await read(page)).background;
    // While starting, the mark breathes; with reduced motion it is still.
    const animation = await page.evaluate(() => {
      const dock = document.querySelector('plumb-overlay').shadowRoot.querySelector('.dock');
      dock.dataset.state = 'starting';
      return getComputedStyle(dock.querySelector('.bob')).animationName;
    });
    assert.equal(animation, 'none', `${scheme}: no breathing under reduced motion`);
    await page.close();
  }
  assert.notEqual(backgrounds.light, backgrounds.dark, 'the dock takes the dark paper on dark pages');
  const page = await launched.newPage({ reducedMotion: 'no-preference' });
  await page.goto(url);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await dockOf(page).waitFor();
  assert.equal(await page.evaluate(() => {
    const dock = document.querySelector('plumb-overlay').shadowRoot.querySelector('.dock');
    dock.dataset.state = 'starting';
    return getComputedStyle(dock.querySelector('.bob')).animationName;
  }), 'pl-breathe', 'the mark breathes while React Plumber reads the project');
});

test('the dock never sits on the page\'s own controls: a button in its corner sends it to the other one, and back', { timeout: 60000 }, async t => {
  const launched = await browser(t); if (!launched) return;
  const url = await demo(t);
  const page = await launched.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  await page.waitForFunction(() => document.querySelector('plumb-overlay').shadowRoot.querySelector('.dock').dataset.state === 'ready');
  const side = () => page.evaluate(() => { const b = document.querySelector('plumb-overlay').shadowRoot.querySelector('.dock').getBoundingClientRect(); return b.left < innerWidth / 2 ? 'start' : 'end'; });
  assert.equal(await side(), 'end');
  // the app puts a button in the bottom-right corner
  await page.evaluate(() => { const b = document.createElement('button'); b.id = 'corner'; b.textContent = 'Send feedback'; b.onclick = () => { b.dataset.pressed = 'yes'; }; b.style.cssText = 'position:fixed;right:16px;bottom:16px;width:200px;height:36px;z-index:5'; document.body.append(b); dispatchEvent(new Event('resize')); });
  await page.waitForFunction(() => document.querySelector('plumb-overlay').getAttribute('data-side') === 'start', null, { timeout: 5000 });
  assert.equal(await side(), 'start', 'the dock moved to the other corner');
  await page.locator('#corner').click();
  assert.equal(await page.locator('#corner').getAttribute('data-pressed'), 'yes', 'the page\'s button is reachable');
  // one panel: with Blueprint on there is no second list to open, by button or by L
  await page.keyboard.press('Alt+B');
  assert.equal(await page.locator('plumb-overlay').locator('.dock .list').isVisible(), false);
  await page.keyboard.press('l');
  assert.equal(await page.evaluate(() => !!document.querySelector('plumb-overlay').shadowRoot.querySelector('.pl')?.getClientRects().length), false);
  await page.keyboard.press('Alt+B');
  // the button goes: the dock returns to its corner
  await page.evaluate(() => { document.getElementById('corner').remove(); dispatchEvent(new Event('resize')); });
  await page.waitForFunction(() => !document.querySelector('plumb-overlay').hasAttribute('data-side'), null, { timeout: 5000 });
  assert.equal(await side(), 'end');
  assert.deepEqual(errors, []);
});

test('with something to press in both bottom corners, the dock sits in the middle', { timeout: 60000 }, async t => {
  const launched = await browser(t); if (!launched) return;
  const url = await demo(t);
  const page = await launched.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(url);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  await page.waitForFunction(() => document.querySelector('plumb-overlay').shadowRoot.querySelector('.dock').dataset.state === 'ready');
  await page.evaluate(() => { for (const side of ['left', 'right']) { const b = document.createElement('button'); b.textContent = side; b.style.cssText = `position:fixed;${side}:16px;bottom:16px;width:260px;height:36px`; document.body.append(b); } dispatchEvent(new Event('resize')); });
  await page.waitForFunction(() => document.querySelector('plumb-overlay').getAttribute('data-side') === 'center', null, { timeout: 5000 });
  const box = await page.evaluate(() => document.querySelector('plumb-overlay').shadowRoot.querySelector('.dock').getBoundingClientRect().toJSON());
  assert.ok(Math.abs(box.left + box.width / 2 - 600) < 2, `centred: ${JSON.stringify(box)}`);
});

test('the keys that work where you are are one ? away, and holding Alt says one thing', { timeout: 60000 }, async t => {
  const launched = await browser(t); if (!launched) return;
  const url = await demo(t);
  const page = await launched.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  const overlay = page.locator('plumb-overlay');
  // ? opens the sheet with the keys that work here, Esc closes it
  await page.keyboard.press('?');
  const sheet = overlay.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await sheet.waitFor();
  const text = await sheet.innerText();
  for (const gesture of [/Alt \+ double-click/, /1\s+2\s+3/, /Alt \+ B/, /Alt \+ click/]) assert.match(text, gesture);
  assert.doesNotMatch(text, /Keep as is/, 'a tab’s own keys wait until it is open');
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  // holding Alt says the one thing to do, in the dock's own line and never as a card beside it (one surface,
  // docs/briefs/one-surface.md, layer 5)
  const hint = overlay.locator('.tip:not([hidden])');
  await page.keyboard.down('Alt');
  await overlay.locator('.dock .say').filter({ hasText: 'Click anything to change it' }).waitFor();
  assert.equal(await hint.count(), 0, 'no tip card beside the dock');
  await page.keyboard.up('Alt');
  // Blueprint says no tip: its bar shows each key on the action it presses (docs/design/one-bar.md)
  await page.keyboard.press('Alt+B');
  await overlay.locator('.fx .bar').waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  assert.equal(await hint.count(), 0, 'no tip over Blueprint');
  // with Fix open the sheet is behind ··· too, and says Fix's own keys; closed, it hands the keyboard back to ···
  await openTool(page, 'help');
  await sheet.waitFor();
  const fixKeys = await sheet.innerText();
  for (const gesture of [/←\s+→/, /Space/, /Keep as is/]) assert.match(fixKeys, gesture);
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.querySelector('plumb-overlay').shadowRoot.activeElement?.classList.contains('more')), true);
  await page.keyboard.press('Escape');
  // the same after a reload, and never a card
  await page.reload();
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  await page.keyboard.down('Alt'); await page.waitForTimeout(500);
  assert.match(await overlay.locator('.dock .say').textContent(), /Click anything to change it/);
  assert.equal(await overlay.locator('.tip:not([hidden])').count(), 0, 'no tip card');
  await page.keyboard.up('Alt');
  assert.deepEqual(errors, []);
});
