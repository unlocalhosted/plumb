// Photographs the README's pictures (app/readme-art/page.jsx) into docs/readme/, at twice their size so they stay sharp.
// Run with the dev server up:   node scripts/readme-art.mjs [http://localhost:4330]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const { chromium } = createRequire(at('../../package.json'))('playwright');
const base = process.argv[2] ?? 'http://localhost:4330';
const out = at('../../docs/readme/');
mkdirSync(out, { recursive: true });

// the README's features, each a toy on its hue's plate (README.md names them in the same order)
export const PLATES = [['cursor', 'pink'], ['code', 'mint'], ['type', 'sky'], ['text', 'lilac']];

const b = await chromium.launch();
try {
  const shoot = async (scheme, url, file, width, height, transparent = false) => {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await p.addInitScript((s) => localStorage.setItem('plumber:scheme', s), scheme);
    await p.goto(`${base}${url}`, { waitUntil: 'networkidle', timeout: 120000 });
    await p.evaluate(() => document.fonts.ready);
    // only the picture: the bar, the foot and the dev server's own badges stay out of it
    await p.evaluate((transparent) => {
      for (const el of [...document.body.children, ...document.documentElement.children]) {
        if (el !== document.body && el.tagName !== 'HEAD' && !el.matches('.art') && !el.querySelector('pattern')) el.style.setProperty('display', 'none', 'important');
      }
      if (transparent) for (const el of [document.documentElement, document.body]) el.style.setProperty('background', 'transparent', 'important');
    }, transparent);
    await p.waitForTimeout(600);
    await p.screenshot({ path: out + file, clip: { x: 0, y: 0, width, height }, omitBackground: transparent });
    await p.close();
    console.log('docs/readme/' + file);
  };
  for (const scheme of ['light', 'dark']) await shoot(scheme, '/readme-art?part=head', `head-${scheme}.png`, 1280, 400);
  for (const [toy, hue] of PLATES) await shoot('light', `/readme-art?part=plate&toy=${toy}&hue=${hue}`, `plate-${toy}.png`, 96, 96, true);
} finally { await b.close(); }
