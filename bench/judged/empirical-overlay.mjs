// The one surface, tried in a real app with the overlay installed (docs/qa/empirical-2026-11-30.md, checks 13, 14):
// at rest nothing of plumber shows; Alt brings the dock; Alt+D opens the page's shape in the one bar and the dock steps
// aside; Blueprint and the shape view each close the other; Esc puts the page back.
//
//   node bench/judged/empirical-overlay.mjs <address>...      one JSON line per page on stdout
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  for (const address of process.argv.slice(2)) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), row = { address };
    try {
      await page.goto(address, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__plumb?.overlay, null, { timeout: 30000 });
      // ready, or 60 seconds: a project still being read is still a page with an overlay
      row.ready = await Promise.race([page.evaluate(() => window.__plumb.ready()).then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), 60000))]);
      await page.waitForTimeout(2500);
      // what of plumber can be seen: any of its surfaces showing, and the shape view's bar
      const seen = () => page.evaluate(() => {
        const r = window.__plumb.overlay.shadowRoot, vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.5 && e.getBoundingClientRect().width > 0;
        return { dock: vis(r.querySelector('.dock')), tip: [...r.querySelectorAll('.tip')].some(vis), callout: [...r.querySelectorAll('.rd-callout')].some(vis), fix: vis(r.querySelector('.fx')),
          shape: !!document.querySelector('[data-plumber-shape]')?.shadowRoot?.querySelector('.bar'), blueprint: window.__plumb.overlay.hasAttribute('data-blueprint') };
      });
      const count = (s) => ['dock', 'tip', 'callout', 'fix', 'shape'].filter((k) => s[k]).length;
      row.rest = await seen();
      await page.keyboard.down('Alt'); await page.waitForTimeout(600); row.alt = await seen(); await page.keyboard.up('Alt'); await page.waitForTimeout(600);
      await page.keyboard.press('Alt+KeyD'); await page.waitForTimeout(4000); row.d = await seen();
      await page.keyboard.press('Alt+KeyB'); await page.waitForTimeout(4000); row.b = await seen();
      await page.keyboard.press('Alt+KeyD'); await page.waitForTimeout(4000); row.d2 = await seen();
      await page.keyboard.press('Escape'); await page.waitForTimeout(1200); row.esc = await seen();
      row.pass = {
        restEmpty: count(row.rest) === 0,
        altShowsDock: row.alt.dock,
        dOneSurface: row.d.shape && count(row.d) === 1,
        bClosesShape: !row.b.shape && row.b.blueprint,
        dClosesBlueprint: row.d2.shape && !row.d2.blueprint,
        escRestores: count(row.esc) === 0 && !row.esc.blueprint,
      };
    } catch (e) { row.error = String(e?.message ?? e).slice(0, 200); }
    console.log(JSON.stringify(row)); process.stderr.write(`${address} done\n`);
    await page.close();
  }
} finally { await browser.close(); }
