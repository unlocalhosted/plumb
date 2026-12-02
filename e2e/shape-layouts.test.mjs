// @tier browser
// G in the live view of a page's shape (overlay/src/shape/onpage.js, layouts.js): point at a component, click it, and
// up to three layouts built from the page's own spaces and lines play on every copy of it; W writes the chosen one
// into the code (src/shape-layout-write.ts) and U takes it back. On a real app: Vite with React Fast Refresh, Tailwind
// and the plumb plugin's stamps (e2e/fixtures/shape-layouts, a dashboard with four stat cards drawn from one line, and
// a row of three chips too narrow to be laid out another way). The view is lent the writer `plumber shape --live`
// lends it, made of the same modules; the command's own window needs a screen, so the view opens in the file's
// headless browser.
// Cases from 2026-12-02 (commits 0b84bafd, d3f6fc6a, 0a8f0ff9):
//   - pointing at one card outlines all four; a click offers layouts that differ, each set on every copy; ← → walks
//     them; Esc puts the page back to the letter
//   - W writes the chosen layout into the card's JSX and the page, after the hot update, draws it from the code; U
//     puts the file back byte for byte
//   - a component with nothing better to offer says so, and nothing is set on the page or written
// What is held: the page's markup and where each card's parts sit, the files on disk. Wording is not pinned.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { browser, open } from './helpers/browser.mjs';
import { repo, viteApp } from './helpers/shape.mjs';

const app = viteApp('shape-layouts', { refresh: true });
const FILES = ['src/StatCard.jsx', 'src/Dashboard.jsx', 'src/main.jsx', 'src/styles.css'];
const original = (file) => readFile(join(repo, 'e2e/fixtures/shape-layouts', file), 'utf8');
const changed = async (root) => { const out = []; for (const f of FILES) if (await readFile(join(root, f), 'utf8') !== await original(f)) out.push(f); return out; };
const reset = async (root) => { for (const f of FILES) if (await readFile(join(root, f), 'utf8') !== await original(f)) await writeFile(join(root, f), await original(f)); };

// The view on the dashboard, opened as `plumber shape --live` opens it, with the command's writer lent to it
async function live(t) {
  const { root, url } = await app(), b = await browser();
  t.after(() => reset(root));
  const [{ shapeLive }, { readShapeWrite, planShapeWrite, applyShapeWrite }, { planLayoutWrite, applyLayoutWrite }, { undoApplied }] = await Promise.all([
    import(join(repo, 'overlay/src/shape/run.js')), import(join(repo, 'dist/shape-write.js')), import(join(repo, 'dist/shape-layout-write.js')), import(join(repo, 'dist/cli-apply.js'))]);
  const writer = {
    write: async (at) => {
      const reading = await readShapeWrite(b, { address: at.address, width: at.width ?? 1440, wait: 0, timeout: 60000 });
      const plan = await planShapeWrite(root, reading);
      const done = plan.files.length ? await applyShapeWrite(root, plan) : { id: '', files: [] };
      return { edits: plan.edits.length, files: done.files.length, skipped: plan.skipped.map((s) => s.reason), id: done.id };
    },
    undo: async (id) => ({ said: await undoApplied(root, id) }),
    layout: async (want) => {
      const plan = await planLayoutWrite(root, want);
      const done = plan.files.length ? await applyLayoutWrite(root, plan) : { id: '', files: [] };
      return { edits: plan.edits.length, files: done.files.length, skipped: plan.skipped.map((x) => `${x.piece}: ${x.reason}`), id: done.id };
    },
  };
  const had = new Set(b.contexts());
  let ready; const opened = new Promise((ok) => { ready = ok; });
  const closed = shapeLive(b, { address: url, wait: 0, writer, said: ready });
  await opened;
  const page = b.contexts().find((c) => !had.has(c)).pages()[0];
  t.after(async () => { await page.close().catch(() => {}); await closed; });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  return { page, root, url };
}

const shadow = (f) => `(() => { const s = document.querySelector('[data-plumber-shape]')?.shadowRoot; return s ? (${f})(s) : null; })()`;
const mode = (page) => page.evaluate(shadow((s) => s.querySelector('.layer')?.getAttribute('data-mode') ?? null));
const phase = (page) => page.evaluate(() => window.__plumberShape?.layout?.phase ?? null);
const key = async (page, k, wait = 300) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };
// the page's own markup (the view draws in a host of its own, outside the body)
const markup = (page) => page.evaluate(() => document.body.innerHTML);

// Where each card's parts sit, as a designer would tell layouts apart: the parts in reading order (by their words),
// each at the card's start or centred in it, and how many cards share a row. `at`: each part's place in its card, to
// the pixel, for telling a written layout from its preview.
const cards = (page) => page.evaluate(() => {
  const grid = [...document.querySelectorAll('main > div')].find((d) => d.children.length === 4 && [...d.children].every((c) => c.children.length === 3));
  const list = [...grid.children].map((card) => {
    const r = card.getBoundingClientRect(), pad = parseFloat(getComputedStyle(card).paddingLeft);
    const parts = [...card.children].map((p, k) => {
      const ink = document.createRange(); ink.selectNodeContents(p); const b = ink.getBoundingClientRect();
      const mid = Math.abs(b.left + b.width / 2 - (r.left + r.width / 2)) <= 1.5, start = Math.abs(b.left - (r.left + pad)) <= 1.5;
      return { k, top: b.top - r.top, left: b.left - r.left, place: mid && !start ? 'centre' : start ? 'start' : 'other' };
    });
    const order = [...parts].sort((a, b) => a.top - b.top || a.left - b.left);
    return { top: Math.round(r.top), shape: order.map((p) => `${p.k}:${p.place}`).join(' '), at: parts.map((p) => [Math.round(p.left), Math.round(p.top)]), styled: [card, ...card.children].some((e) => !!e.getAttribute('style')) };
  });
  return { perRow: list.filter((c) => c.top === list[0].top).length, list };
});
// the whole arrangement in one string, for telling layouts apart
const look = (c) => `${c.perRow}|${c.list[0].shape}`;

// G, then the pointer on the element whose words are `words`; → how many copies are outlined
async function point(page, words) {
  await key(page, 'g');
  assert.equal(await phase(page), 'picking');
  const box = await page.getByText(words, { exact: true }).first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(300);
  return { box, outlined: await page.evaluate(shadow((s) => s.querySelectorAll('.pick').length)) };
}
async function pick(page, box) {
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForFunction(() => ['laid', 'picking', 'shown'].includes(window.__plumberShape?.layout?.phase), null, { timeout: 60000 });
  return page.evaluate(() => window.__plumberShape.layout);
}

test('G outlines every copy of a card; the layouts differ, each set on every copy, ← → walks them, and Esc puts the page back to the letter', { timeout: 200000 }, async (t) => {
  const { page, url } = await live(t);
  const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const plain = await open(t, url, size);
  await plain.page.waitForSelector('main');
  const drawn = await markup(plain.page), rest = await markup(page), base = await cards(page);
  assert.equal(rest, drawn, 'the view adds nothing to the page itself');
  assert.equal(base.perRow, 4);
  assert.ok(base.list.every((c) => c.shape === base.list[0].shape && !c.styled), JSON.stringify(base));

  // pointing at one card's figure outlines the four cards drawn from its line
  const { box, outlined } = await point(page, '18');
  assert.equal(outlined, 4);
  const got = await pick(page, box);
  assert.equal(got.phase, 'laid', JSON.stringify(got));
  assert.equal(got.copies, 4);
  assert.ok(got.of >= 2 && got.of <= 3, `${got.of} layouts offered`);

  // each layout is set on every copy alike, is not the page as it was, and differs from the others; → walks them
  // round, so the walk ends where it began
  const seen = [];
  for (let k = 0; k <= got.of; k++) {
    if (k) await key(page, 'ArrowRight');
    const now = await cards(page);
    assert.ok(now.list.every((c) => c.shape === now.list[0].shape), `layout ${k + 1} is set alike on every card: ${JSON.stringify(now.list.map((c) => c.shape))}`);
    assert.notEqual(look(now), look(base), `layout ${k + 1} changes the cards`);
    seen.push(look(now));
  }
  assert.equal(new Set(seen.slice(0, got.of)).size, got.of, `the layouts differ: ${JSON.stringify(seen)}`);
  assert.equal(seen[got.of], seen[0]);
  // ← walks back
  await key(page, 'ArrowLeft');
  assert.equal(look(await cards(page)), seen[got.of - 1]);

  // Esc: the layouts go, and the page is exactly as the app draws it
  await key(page, 'Escape');
  assert.notEqual(await phase(page), 'laid');
  assert.equal(look(await cards(page)), look(base));
  assert.equal(await markup(page), drawn, 'the page\'s markup is as the app draws it, to the letter');
});

test('W writes the chosen layout into the card\'s code and the page draws it from there; U puts the file back byte for byte', { timeout: 200000 }, async (t) => {
  const { page, root } = await live(t);
  const base = await cards(page);
  const { box, outlined } = await point(page, '142');
  assert.equal(outlined, 4);
  const got = await pick(page, box);
  assert.equal(got.phase, 'laid', JSON.stringify(got));
  // the second layout offered, as a person walking to it would choose it
  await key(page, 'ArrowRight');
  const preview = await cards(page);
  assert.ok(preview.list.every((c) => c.styled), 'the preview is set on the page, not yet in the code');
  assert.deepEqual(await changed(root), []);

  await key(page, 'w', 100);
  await page.waitForFunction(shadow((s) => s.querySelector('.layer')?.getAttribute('data-mode') === 'written'), null, { timeout: 60000 });
  // only the card's own file is written: its four copies are drawn from one line
  assert.deepEqual(await changed(root), ['src/StatCard.jsx']);
  // once the dev server's update has landed, the preview is taken off and the cards are drawn as it showed them, from
  // the classes now in the code
  await page.waitForFunction(`(() => { const g = [...document.querySelectorAll('main > div')].find((d) => d.children.length === 4); return !!g && [g, ...g.querySelectorAll('*')].every((e) => !e.getAttribute('style')); })()`, null, { timeout: 20000 });
  await page.waitForTimeout(300);
  const written = await cards(page);
  assert.equal(look(written), look(preview), `${JSON.stringify(written.list[0])} vs ${JSON.stringify(preview.list[0])}`);
  for (const [k, c] of written.list.entries()) for (const [j, [x, y]] of c.at.entries()) {
    const [px, py] = preview.list[k].at[j];
    assert.ok(Math.abs(x - px) <= 1 && Math.abs(y - py) <= 1, `card ${k + 1}, part ${j + 1}: written at ${x},${y}, previewed at ${px},${py}`);
  }

  // U takes it back: the file as it was, byte for byte, and the cards as they were
  await key(page, 'u', 100);
  await page.waitForFunction(shadow((s) => !['writing', 'written'].includes(s.querySelector('.layer')?.getAttribute('data-mode'))), null, { timeout: 60000 });
  assert.deepEqual(await changed(root), []);
  let now = null;
  for (const end = Date.now() + 20000; Date.now() < end; await page.waitForTimeout(250)) { now = await cards(page); if (look(now) === look(base)) break; }
  assert.equal(look(now), look(base));
});

test('a component with nothing better to offer says so: nothing is set on the page, and W writes nothing', { timeout: 200000 }, async (t) => {
  const { page, root } = await live(t);
  const rest = await markup(page);
  // three chips in a row, too narrow to stack or to split over two lines without a copy too narrow to read
  const { box, outlined } = await point(page, 'Depot');
  assert.equal(outlined, 1);
  const got = await pick(page, box);
  assert.equal(got.phase, 'laid', JSON.stringify(got));
  assert.equal(got.of, 0, JSON.stringify(got.picks));
  assert.ok(got.tried > 0, 'layouts were tried, and each lost for a reason');
  // the bar offers nothing to write, and W writes nothing
  assert.equal(await page.evaluate(shadow((s) => { const d = s.querySelector('.bar .do'); return !d || d.hidden; })), true);
  await key(page, 'w', 1500);
  assert.deepEqual(await changed(root), []);
  assert.notEqual(await mode(page), 'written');
  // nothing is set on the page: its markup is as it was, to the letter
  assert.equal(await page.evaluate(() => [...document.body.querySelectorAll('[style]')].filter((e) => e.getAttribute('style')).length), 0);
  assert.equal(await markup(page), rest, 'the page\'s markup is as it was, to the letter');
});
