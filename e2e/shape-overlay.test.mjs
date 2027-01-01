// @tier browser
// The page's shape in the installed overlay (docs/briefs/one-surface.md, layer 2): Alt+D opens it in the one bar,
// the dock steps aside, Blueprint and the shape view are never on together, and Esc closes it and brings the dock
// back. At rest nothing of plumber shows until Alt is held (layer 3). Real Vite with the plugin, real Chromium, the
// overlay's demo app.
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { plumb } from '../dist/hosts/vite.js';
const repo = fileURLToPath(new URL('../', import.meta.url));

test('Alt+D opens the page\'s shape in the one bar, never beside Blueprint, and Esc brings the dock back', { timeout: 150000 }, async t => {
  let browser;
  try { browser = await chromium.launch({ headless: true, executablePath: (process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM) || undefined }); }
  catch (error) { if (!/Executable doesn't exist/.test(error.message)) throw error; t.skip('Playwright Chromium missing'); return; }
  t.after(() => browser.close());
  const root = await mkdtemp(join(repo, 'fixtures/.shape-overlay-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  await cp(join(repo, 'overlay/demo/src'), join(root, 'src'), { recursive: true });
  await cp(join(repo, 'overlay/demo/index.html'), join(root, 'index.html'));
  const server = await createServer({ root, cacheDir: join(root, '.vite-cache'), configFile: false, plugins: [tailwindcss(), plumb({ watch: false })],
    optimizeDeps: { noDiscovery: true, include: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client'] },
    oxc: { jsx: { runtime: 'automatic', development: true } }, logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.close()); await server.listen();
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  // what is on screen: the shape view's bar, the widget stepping its dock aside, Blueprint on or off
  const state = () => page.evaluate(() => {
    const view = document.querySelector('[data-plumber-shape]')?.shadowRoot, widget = window.__plumb.overlay;
    const dock = widget.shadowRoot?.querySelector('.dock');
    return { bar: !!view?.querySelector('.bar'), aside: widget.hasAttribute('data-shape'), dock: !!dock && getComputedStyle(dock).display !== 'none', blueprint: widget.hasAttribute('data-blueprint') };
  });
  await page.keyboard.press('Alt+KeyD');
  await page.waitForFunction(() => !!document.querySelector('[data-plumber-shape]')?.shadowRoot?.querySelector('.bar'), null, { timeout: 30000 });
  assert.deepEqual(await state(), { bar: true, aside: true, dock: false, blueprint: false });
  // Blueprint takes the screen: the shape view goes
  await page.keyboard.press('Alt+KeyB');
  await page.waitForFunction(() => window.__plumb.overlay.hasAttribute('data-blueprint'), null, { timeout: 30000 });
  assert.equal((await state()).bar, false);
  // and the shape view takes it back
  await page.keyboard.press('Alt+KeyD');
  await page.waitForFunction(() => !!document.querySelector('[data-plumber-shape]')?.shadowRoot?.querySelector('.bar'), null, { timeout: 30000 });
  assert.equal((await state()).blueprint, false);
  // 1, 2 and 3 go between the tabs, and there is one bar at every step, never two and never none
  const bars = () => page.evaluate(() => {
    const roots = { fix: [window.__plumb.overlay, '.fx[data-rest]'], shape: [document.querySelector('[data-plumber-shape]'), '.bar'], break: [document.querySelector('[data-plumb-layer="break-it"]'), '.bar'] };
    return Object.entries(roots).filter(([, [host, bar]]) => host?.shadowRoot?.querySelector(bar)?.checkVisibility()).map(([tab]) => tab);
  });
  const only = async (tab) => { for (let i = 0; i < 100 && (await bars()).join() !== tab; i++) await page.waitForTimeout(100); assert.deepEqual(await bars(), [tab]); };
  for (const [key, tab] of [['1', 'fix'], ['3', 'break'], ['2', 'shape'], ['3', 'break'], ['1', 'fix'], ['2', 'shape']]) { await page.keyboard.press(key); await only(tab); }
  // Esc closes it, and the dock comes back
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[data-plumber-shape]'), null, { timeout: 10000 });
  assert.deepEqual(await state(), { bar: false, aside: false, dock: true, blueprint: false });
  // Nothing at rest (layer 3): the ready dock is out of sight until Alt is held, and comes back for it
  const seen = () => page.evaluate(() => { const d = window.__plumb.overlay.shadowRoot.querySelector('.dock'); return Number(getComputedStyle(d).opacity) > 0.5; });
  await page.waitForFunction(() => Number(getComputedStyle(window.__plumb.overlay.shadowRoot.querySelector('.dock')).opacity) < 0.5, null, { timeout: 10000 });
  assert.equal(await seen(), false);
  await page.keyboard.down('Alt');
  await page.waitForFunction(() => Number(getComputedStyle(window.__plumb.overlay.shadowRoot.querySelector('.dock')).opacity) > 0.5, null, { timeout: 10000 });
  assert.equal(await seen(), true);
  await page.keyboard.up('Alt');
});
