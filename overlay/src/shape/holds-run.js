// What each component of a page does when things change (holds.js), read in a headless Chromium for the command
// (`plumber shape --changes`). The page is opened once; the browser's width and text size are lent to it (run.js
// `lend`), as the live view has them, so the command and the live view read the same thing with the same code.
//
//   shapeHolds(browser, { address, width, narrow, text, wait, timeout, pictures, most }) → holds.js's reading, with
//     each break's picture when `pictures` is a path prefix: <prefix>-<n>.png, the component under the condition
//     that broke it, the break ringed in red
//   formatHolds(reading)   the reading as text

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lend, still } from './run.js';
import { holdsLines } from './holds.js';

const here = dirname(fileURLToPath(import.meta.url));

export async function shapeHolds(browser, { address, width = 1440, narrow = 390, text = 24, wait = 1500, timeout = 60000, pictures = null, most = 40 }) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, bypassCSP: true });
  try {
    await page.route('**/__shape__/*.js', (route) => {
      const name = new URL(route.request().url()).pathname.split('/').pop();
      try { route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: readFileSync(join(here, name)) }); } catch { route.fulfill({ status: 404, body: '' }); }
    });
    // React hands a page's lists to other items only through a development hook (React DevTools installs one; so does
    // Fast Refresh). A page with neither gets a stand-in before it loads, the shape React looks for, so lists fed by
    // props can be tried at none, one and many (holds.js). It only keeps what React registers; it changes nothing.
    await page.addInitScript(() => {
      if (window.__REACT_DEVTOOLS_GLOBAL_HOOK__) return;
      const renderers = new Map();
      window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers, supportsFiber: true, isDisabled: false, inject(r) { const id = renderers.size + 1; renderers.set(id, r); return id; }, onCommitFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onScheduleFiberRoot() {}, checkDCE() {} };
    });
    await page.goto(address, { waitUntil: 'load', timeout });
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await still(page, wait);
    await lend(page);
    const t = Date.now();
    const reading = await page.evaluate(async (ask) => { const { changesOf } = await import('/__shape__/holds.js'); return changesOf(window, ask); }, { narrow, text, most });
    reading.ms = Date.now() - t;
    if (pictures) {
      // one picture a sentence: its first break
      const firsts = reading.components.flatMap((c) => (c.said ?? []).map((g) => g.of[0]));
      for (const b of firsts.map((i) => reading.breaks[i]).filter(Boolean).slice(0, 80)) {
        const at = await page.evaluate(async (i) => { const { showChange } = await import('/__shape__/holds.js'); return showChange(window, i); }, b.i).catch(() => null);
        if (!at) continue;
        // the component and a margin round it, inside the window, with the ring in it
        // (at least 600px wide, so what is round it shows too: on a phone, the whole width)
        let x0 = Math.max(0, Math.min(at.component.x, at.ring.x) - 24), x1 = Math.min(at.width, Math.max(at.component.x + at.component.w, at.ring.x + at.ring.w) + 24);
        if (x1 - x0 < 600) { const mid = (x0 + x1) / 2; x0 = Math.max(0, mid - 300); x1 = Math.min(at.width, x0 + 600); x0 = Math.max(0, x1 - 600); }
        const y0 = Math.max(0, Math.min(at.component.y, at.ring.y) - 24), y1 = Math.min(at.height, Math.max(at.component.y + at.component.h, at.ring.y + at.ring.h) + 24);
        const path = `${pictures}-${b.i}.png`;
        if (x1 - x0 > 8 && y1 - y0 > 8) { await page.screenshot({ path, clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } }); b.picture = path; }
        await page.evaluate(async () => { const { clearChange } = await import('/__shape__/holds.js'); await clearChange(window); });
      }
      for (const c of reading.components) { for (const b of c.breaks) b.picture = reading.breaks[b.i]?.picture ?? null; for (const g of c.said ?? []) g.picture = reading.breaks[g.of[0]]?.picture ?? null; }
    }
    return reading;
  } finally { await page.close(); }
}

export function formatHolds(r) {
  const out = [`WHAT EACH COMPONENT DOES WHEN THINGS CHANGE (${r.address})`, ...holdsLines(r)];
  if (r.breaks.some((b) => b.picture)) out.push('', `Pictures: ${r.breaks.filter((b) => b.picture).length}, beside the prefix given (${r.breaks.find((b) => b.picture).picture.replace(/-\d+\.png$/, '')}-<n>.png).`);
  return `${out.join('\n')}\n`;
}
