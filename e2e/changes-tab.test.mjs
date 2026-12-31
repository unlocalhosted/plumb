// @tier browser
// Changes as a tab on the one bar (docs/briefs/one-surface.md, layer 4): folded to its count on the bar's top edge,
// opened by its header to the bar's width with its rows, folded again by the header. Its place follows the bar.
// A page on a real Vite dev server with the plugin draws a bar and three changes through the Changes model itself.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { plumb } from '../dist/hosts/vite.js';
const repo = fileURLToPath(new URL('../', import.meta.url));
const HTML = "<!doctype html><meta charset=\"utf-8\"><body style=\"margin:0;background:#f2f3f5;font:14px system-ui\"><main style=\"max-width:560px;margin:40px auto\"><div id=\"a\" style=\"padding:13px;background:#fff;border-radius:12px;margin:0 0 12px\">Sync calendar</div><div id=\"b\" style=\"padding:13px;background:#fff;border-radius:12px\">Import contacts</div></main><div id=\"host\"></div>\n<script type=\"module\" src=\"/main.js\"></script>\n";
const MAIN = "\ntry {\nconst tokens = await fetch('/__plumb/src/tokens.css').then((r) => { console.log('tokens', r.status); return r.text(); });\nconst { LANGUAGE_CSS } = await import(/* @vite-ignore */ ['/__plumb', 'src', 'language.js'].join('/'));\nconst { CHANGES_CSS, Changes } = await import(/* @vite-ignore */ ['/__plumb', 'src', 'changes.js'].join('/'));\nconst root = document.getElementById('host').attachShadow({ mode: 'open' });\nroot.innerHTML = '<style>' + tokens + LANGUAGE_CSS + CHANGES_CSS + '.fx{position:fixed;left:50%;bottom:72px;translate:-50% 0;width:520px;height:54px;border-radius:25px;background:var(--pl-paper);box-shadow:var(--pl-shadow-card);display:flex;align-items:center;padding:0 18px;box-sizing:border-box;font:600 13.5px var(--pl-sans);color:var(--pl-ink)}</style><div class=\"fx\">12 problems \u00b7 Clean up C \u00b7 Fix \u21b5</div>';\nconst bar = root.querySelector('.fx');\nconst changes = new Changes(root, { bar: () => bar, onAccept: async (b) => b.map((x) => ({ el: x.el, ok: true })) });\nconst a = document.getElementById('a'), b = document.getElementById('b');\nchanges.set(a, 'Card', 'padding-left', { n: 13 }, { n: 12, token: 'p-3' }, null);\nchanges.set(b, 'Card', 'padding-left', { n: 13 }, { n: 12, token: 'p-3' }, null);\nchanges.set(b, 'Card', 'margin-bottom', { n: 12 }, { n: 16, token: 'mb-4' }, null);\nwindow.__tab = root;\n} catch (e) { console.log('ERR', String(e)); }\n";

test('changes are a tab on the bar: folded to a count, opened upward to its width, folded again', { timeout: 120000 }, async t => {
  let browser;
  try { browser = await chromium.launch({ headless: true, executablePath: (process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM) || undefined }); }
  catch (error) { if (!/Executable doesn't exist/.test(error.message)) throw error; t.skip('Playwright Chromium missing'); return; }
  t.after(() => browser.close());
  const root = await mkdtemp(join(repo, 'fixtures/.changes-tab-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  await writeFile(join(root, 'index.html'), HTML); await writeFile(join(root, 'main.js'), MAIN);
  const server = await createServer({ root, cacheDir: join(root, '.vite-cache'), configFile: false, plugins: [plumb({ watch: false })], logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.close()); await server.listen();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
  await page.waitForFunction(() => window.__tab, null, { timeout: 30000 });
  const look = () => page.evaluate(() => { const r = window.__tab, cg = r.querySelector('.cg').getBoundingClientRect(), bar = r.querySelector('.fx').getBoundingClientRect(), rows = r.querySelector('.cg .rows');
    return { onBar: Math.abs(cg.bottom - bar.top) <= 1, inside: cg.left >= bar.left && cg.right <= bar.right, rows: !!rows && getComputedStyle(rows).display !== 'none', wide: cg.width / bar.width }; });
  const folded = await look();
  assert.equal(folded.onBar, true); assert.equal(folded.inside, true); assert.equal(folded.rows, false);
  await page.evaluate(() => window.__tab.querySelector('.cg .top').click()); await page.waitForTimeout(400);
  const open = await look();
  assert.equal(open.onBar, true); assert.equal(open.rows, true); assert.ok(open.wide > 0.8, String(open.wide));
  await page.evaluate(() => window.__tab.querySelector('.cg .top').click()); await page.waitForTimeout(400);
  assert.equal((await look()).rows, false);
});
