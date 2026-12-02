// @tier browser
// The live view of a page's shape (overlay/src/shape/run.js `shapeLive`, what `plumber shape --live` opens), on a real
// app: Vite with React Fast Refresh, Tailwind and the plumb plugin's stamps (e2e/fixtures/shape-write). The view is
// lent a writer as the command lends it, made of the same modules the command uses (src/shape-write.ts, and
// cli-apply's undo). The command's own window needs a screen, so the view is opened here in the file's headless browser.
// Cases from 2026-12-01 (commits d7a58741, 3b35c5a4):
//   - each mode key switches straight to its mode from another one, and its own key goes back to the page
//   - F walks what to fix first, each finding's change played on the page; Esc puts the page back exactly
//   - W writes the tidy into the code and the page updates; U takes it back, the files byte for byte
// What is held: which mode the bar says is on, the page's own elements, the files on disk. Wording is not pinned.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { browser, open } from './helpers/browser.mjs';
import { repo, viteApp } from './helpers/shape.mjs';

const app = viteApp('shape-write', { refresh: true });
const FILES = ['src/Settings.jsx', 'src/Note.jsx', 'src/About.jsx', 'src/main.jsx', 'src/styles.css'];
const changed = async (root) => { const out = []; for (const f of FILES) if (await readFile(join(root, f), 'utf8') !== await readFile(join(repo, 'e2e/fixtures/shape-write', f), 'utf8')) out.push(f); return out; };

// The view on `path`, opened as `plumber shape --live` opens it, with the command's writer lent to it
async function live(t, path) {
  const { root, url } = await app(), b = await browser();
  const [{ shapeLive }, { readShapeWrite, planShapeWrite, applyShapeWrite }, { undoApplied }] = await Promise.all([
    import(join(repo, 'overlay/src/shape/run.js')), import(join(repo, 'dist/shape-write.js')), import(join(repo, 'dist/cli-apply.js'))]);
  const writer = {
    write: async (at) => {
      const reading = await readShapeWrite(b, { address: at.address, width: at.width ?? 1440, wait: 0, timeout: 60000 });
      const plan = await planShapeWrite(root, reading);
      const done = plan.files.length ? await applyShapeWrite(root, plan) : { id: '', files: [] };
      return { edits: plan.edits.length, files: done.files.length, skipped: plan.skipped.map((s) => s.reason), id: done.id };
    },
    undo: async (id) => ({ said: await undoApplied(root, id) }),
  };
  const had = new Set(b.contexts());
  let ready; const opened = new Promise((ok) => { ready = ok; });
  const closed = shapeLive(b, { address: `${url}${path}`, wait: 0, writer, said: ready });
  await opened;
  const page = b.contexts().find((c) => !had.has(c)).pages()[0];
  t.after(async () => { await page.close().catch(() => {}); await closed; });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  return { page, root };
}
const view = (page, f) => page.evaluate(f);
// the modes the bar says are on
const pressed = (page) => view(page, () => [...(document.querySelector('[data-plumber-shape]')?.shadowRoot?.querySelectorAll('.bar [data-mode][aria-pressed="true"]') ?? [])].map((b) => b.dataset.mode));
const mode = (page) => view(page, () => document.querySelector('[data-plumber-shape]')?.shadowRoot?.querySelector('.layer')?.getAttribute('data-mode') ?? null);
const key = async (page, k, wait = 400) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };
// the page itself: its markup (the view draws in a host of its own, outside the body) and where its lede and odd label are
// (the lede's words, not its box: its fix is a padding, which moves the words inside the box)
const ledeAt = () => { const r = document.createRange(); r.selectNodeContents([...document.querySelectorAll('p')].find((p) => p.textContent.startsWith('Choose how'))); return Math.round(r.getBoundingClientRect().left); };
const pageNow = (page) => view(page, `(() => {
  const odd = [...document.querySelectorAll('span')].find((s) => s.textContent === 'Week starts on');
  return { html: document.body.innerHTML, lede: (${ledeAt})(), odd: getComputedStyle(odd).fontSize };
})()`);
const ledeMoved = (page, x, timeout = 2500) => page.waitForFunction(`(${ledeAt})() === ${x}`, null, { timeout });

test('mode keys switch straight from one mode to another; F walks what to fix first and Esc puts the page back exactly', { timeout: 200000 }, async (t) => {
  const { page } = await live(t, 'settings');
  const rest = await pageNow(page), size = await view(page, () => ({ width: innerWidth, height: innerHeight }));
  // the page as the app draws it, with no view on it: Esc is held to the page as it was before the view
  const plain = await open(t, `${(await app()).url}settings`, size);
  await plain.page.waitForSelector('main');
  const drawn = await pageNow(plain.page);
  assert.equal(rest.odd, '13px'); assert.equal(rest.lede, drawn.lede);
  // R, then S and C straight from it: each key is its mode, never a stop on the page between
  await key(page, 'r'); assert.deepEqual(await pressed(page), ['roles']);
  await key(page, 's'); assert.deepEqual(await pressed(page), ['spaces']);
  await key(page, 'c'); assert.deepEqual(await pressed(page), ['contrast']);
  await key(page, 'c'); assert.deepEqual(await pressed(page), []);
  // F: one of the findings is the lede set 5px in from the column (which rank it takes is the page's odds, not held
  // here); → walks to it, and its change plays on the page
  await key(page, 'f'); assert.deepEqual(await pressed(page), ['first']);
  let found = false;
  for (let k = 0; k < 8 && !found; k++) { found = await ledeMoved(page, rest.lede - 5).then(() => true, () => false); if (!found) await key(page, 'ArrowRight'); }
  assert.ok(found, 'the lede\'s finding is walked to');
  // → walks to the next finding: the lede's change is put back
  await key(page, 'ArrowRight');
  assert.equal((await pageNow(page)).lede, rest.lede);
  assert.equal(await mode(page), 'first');
  // ← walks back, and the change plays again
  await key(page, 'ArrowLeft');
  await ledeMoved(page, rest.lede - 5, 5000);
  // Esc: the view goes and the page is exactly as it was, markup and all
  await key(page, 'Escape');
  await page.waitForFunction(() => !document.querySelector('[data-plumber-shape]'), null, { timeout: 5000 });
  assert.deepEqual(await pageNow(page), drawn);
});

test('W writes the tidy into the code and the page updates with it; U takes it back, the files byte for byte', { timeout: 200000 }, async (t) => {
  const { page, root } = await live(t, 'settings');
  assert.deepEqual(await changed(root), []);
  // T shows the tidy; W writes it: the page read is the only page, so the note it draws is written too
  await key(page, 't'); assert.deepEqual(await pressed(page), ['tidy']);
  await key(page, 'w', 100);
  await page.waitForFunction(() => document.querySelector('[data-plumber-shape]')?.shadowRoot?.querySelector('.layer')?.getAttribute('data-mode') === 'written', null, { timeout: 60000 });
  assert.deepEqual(await changed(root), ['src/Settings.jsx', 'src/Note.jsx']);
  assert.match(await readFile(join(root, 'src/Settings.jsx'), 'utf8'), /<span className="text-sm">Week starts on<\/span>/);
  // the dev server's update reaches the page: the label is drawn as the others are (while the update lands, the label
  // may be gone for a moment, so its absence is waited through)
  await page.waitForFunction(() => { const s = [...document.querySelectorAll('span')].find((x) => x.textContent === 'Week starts on'); return !!s && getComputedStyle(s).fontSize === '14px'; }, null, { timeout: 20000 });
  // U takes it back: the files are as they were, and so is the page
  await key(page, 'u', 100);
  await page.waitForFunction(() => document.querySelector('[data-plumber-shape]')?.shadowRoot?.querySelector('.layer')?.getAttribute('data-mode') !== 'writing', null, { timeout: 60000 });
  assert.deepEqual(await changed(root), []);
  await page.waitForFunction(() => { const s = [...document.querySelectorAll('span')].find((x) => x.textContent === 'Week starts on'); return !!s && getComputedStyle(s).fontSize === '13px'; }, null, { timeout: 20000 });
});
