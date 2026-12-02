// @tier browser
// M in the live view of a page's shape (overlay/src/shape/edit.js, onpage.js): point at a part, click it, drag its
// padding or a gap, or step a heading's size and weight with the arrows; every value lands on the page's own steps
// unless Alt is held. W writes the changes into the code as the page's own classes (src/shape-edit-write.ts), U takes
// them back. On a real app: Vite with React Fast Refresh, Tailwind and the plumb plugin's stamps
// (e2e/fixtures/shape-edit: a theme with four spacing tokens and four text sizes, a heading, four count cards drawn
// from one line, in a grid with a gap). The view is lent the writer `plumber shape --live` lends it, made of the same
// modules; the command's own window needs a screen, so the view opens in the file's headless browser.
// Cases from 2026-12-02 (commits 2868e78c, a051b6e6, da822124, 75b50964):
//   - a click on a card takes all four copies; its top padding dragged to a value between two steps lands on one of
//     them, on all four; with Alt held it lands where the hand is
//   - the gap between the cards dragged the same way lands on a step, and the grid's gap is that value
//   - ↑ on the heading takes it to the next text size the page uses, ⇧↑ to the next weight
//   - Esc before writing puts the page back: its markup is the app's own, to the letter
//   - W writes class swaps into the two files that draw what changed; after the hot update the page draws what the
//     preview showed; U puts the files back byte for byte
// What is held: values on the page, the page's markup, the files on disk. Wording is not pinned.
// Known red (2026-12-02): with reduced motion, as these tests run, every value lands on the page but no change is
// kept, so W has nothing to write. edit.js sets the preview (#set) before it reads what the page drew (#record), and
// with no transition in flight that read is already the new value. With motion on, all five pass.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { browser, open } from './helpers/browser.mjs';
import { repo, viteApp } from './helpers/shape.mjs';

const app = viteApp('shape-edit', { refresh: true });
const FILES = ['src/Card.jsx', 'src/Page.jsx', 'src/Footer.jsx', 'src/main.jsx', 'src/styles.css'];
const original = (file) => readFile(join(repo, 'e2e/fixtures/shape-edit', file), 'utf8');
const changed = async (root) => { const out = []; for (const f of FILES) if (await readFile(join(root, f), 'utf8') !== await original(f)) out.push(f); return out; };
const reset = async (root) => { for (const f of FILES) if (await readFile(join(root, f), 'utf8') !== await original(f)) await writeFile(join(root, f), await original(f)); };
// the fixture's theme: its spacing tokens, the only spaces the page writes
const STEPS = [8, 16, 24, 40];

// The view on the page, opened as `plumber shape --live` opens it, with the command's writer lent to it
async function live(t) {
  const { root, url } = await app(), b = await browser();
  t.after(() => reset(root));
  const [{ shapeLive }, { planEditWrite, applyEditWrite }, { undoApplied }] = await Promise.all([
    import(join(repo, 'overlay/src/shape/run.js')), import(join(repo, 'dist/shape-edit-write.js')), import(join(repo, 'dist/cli-apply.js'))]);
  const writer = {
    write: async () => ({ error: 'only edits are written here' }),
    undo: async (id) => ({ said: await undoApplied(root, id) }),
    edit: async (want) => {
      const plan = await planEditWrite(root, want);
      const done = plan.files.length ? await applyEditWrite(root, plan) : { id: '', files: [] };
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
const editing = (page) => page.evaluate(() => window.__plumberShape?.editing ?? null);
const key = async (page, k, wait = 300) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };
const markup = (page) => page.evaluate(() => document.body.innerHTML);

// M, and the edit ready once it has read the page's theme
async function edit(page) {
  await key(page, 'm');
  await page.waitForFunction(() => window.__plumberShape?.editing?.phase === 'pointing', null, { timeout: 10000 });
}
// a click at (x, y) on the page takes the part there
async function take(page, x, y) {
  await page.mouse.move(x, y); await page.waitForTimeout(150);
  await page.mouse.click(x, y); await page.waitForTimeout(300);
  return editing(page);
}
const cardBoxes = (page) => page.evaluate(() => [...document.querySelector('.grid').children].map((c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }));
// A handle's middle, pressed and moved by (dx, dy) as a hand moves; `alt`: Alt held while it moves. → where the drag
// stood just before the drop, as the view says it
async function drag(page, id, dx, dy, { alt = false } = {}) {
  const r = await page.evaluate(shadow(`(s) => { const h = s.querySelector('[data-handle="${id}"]'); if (!h) return null; const b = h.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }`));
  assert.ok(r, `the ${id} handle is drawn`);
  await page.mouse.move(r.x, r.y); await page.waitForTimeout(150);
  await page.mouse.down();
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.move(r.x + dx, r.y + dy, { steps: 8 });
  await page.waitForTimeout(150);
  const during = (await editing(page))?.drag ?? null;
  await page.mouse.up();
  if (alt) await page.keyboard.up('Alt');
  await page.waitForTimeout(400);
  return during;
}
const cardPads = (page) => page.evaluate(() => [...document.querySelector('.grid').children].map((c) => { const s = getComputedStyle(c); return [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat); }));
const heading = (page) => page.evaluate(() => { const s = getComputedStyle(document.querySelector('h1')); return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight), leading: parseFloat(s.lineHeight) }; });
const gridGap = (page) => page.evaluate(() => { const s = getComputedStyle(document.querySelector('.grid')); return { row: parseFloat(s.rowGap), column: parseFloat(s.columnGap) }; });
// every value the test changes, as the page draws it now
const drawnNow = async (page) => ({ pads: await cardPads(page), gap: await gridGap(page), heading: await heading(page) });

test('a click on a card takes all four copies; its top padding lands on one of the page\'s steps on all four, and off them with Alt held', { timeout: 200000 }, async (t) => {
  const { page } = await live(t);
  const base = await cardPads(page);
  assert.ok(base.every((p) => p.every((v) => v === 16)), JSON.stringify(base));
  await edit(page);
  // the card's own padding, not its words, is clicked: the card is the part taken
  const [c] = await cardBoxes(page);
  const got = await take(page, c.x + 6, c.y + 6);
  assert.equal(got.phase, 'chosen', JSON.stringify(got));
  assert.equal(got.selected.copies, 4, JSON.stringify(got.selected));
  assert.equal(await page.evaluate(shadow((s) => s.querySelectorAll('.ed-copy').length)), 3, 'the other three copies are outlined');

  // the hand moves 13px down from 16: to 29, between the steps 24 and 40; the value lands on one of them
  const during = await drag(page, 'pad-0', 0, 13);
  assert.ok(during && !during.off, JSON.stringify(during));
  assert.ok([24, 40].includes(during.value), `landed on ${during.value}, the hand at 29`);
  let now = await cardPads(page);
  assert.deepEqual(now.map((p) => p[0]), [during.value, during.value, during.value, during.value], 'all four cards take it');
  assert.ok(now.every((p) => p[1] === 16 && p[2] === 16 && p[3] === 16), `only the top changed: ${JSON.stringify(now)}`);
  const landed = during.value;

  // again with Alt held: the value is the hand's, off the steps
  const free = await drag(page, 'pad-0', 0, 13, { alt: true });
  assert.ok(free?.off, JSON.stringify(free));
  assert.equal(free.value, landed + 13);
  assert.ok(!STEPS.includes(free.value));
  now = await cardPads(page);
  assert.deepEqual(now.map((p) => p[0]), [landed + 13, landed + 13, landed + 13, landed + 13]);
  assert.equal((await editing(page)).changes.length, 1, 'a second drag of the same side is the same change');
});

test('the gap between the cards dragged between two steps lands on one, and the grid\'s gap is that value', { timeout: 200000 }, async (t) => {
  const { page } = await live(t);
  assert.deepEqual(await gridGap(page), { row: 16, column: 16 });
  await edit(page);
  // a click in the gap between the first two cards takes the grid that holds them
  const [a, b] = await cardBoxes(page);
  const got = await take(page, (a.x + a.w + b.x) / 2, a.y + a.h / 2);
  assert.equal(got.phase, 'chosen', JSON.stringify(got));
  const during = await drag(page, 'gap-own-x-0', 13, 0);
  assert.ok(during && !during.off, JSON.stringify(during));
  assert.ok([24, 40].includes(during.value), `landed on ${during.value}, the hand at 29`);
  // the gap is written once for both ways (gap-s4), so both ways move, as the class would
  assert.deepEqual(await gridGap(page), { row: during.value, column: during.value });
  const [a2, b2] = await cardBoxes(page);
  assert.ok(Math.abs(b2.x - (a2.x + a2.w) - during.value) < 0.5, 'the cards stand that far apart');
});

test('↑ on the heading takes it to the next text size the page uses, and ⇧↑ to the next weight', { timeout: 200000 }, async (t) => {
  const { page } = await live(t);
  assert.deepEqual(await heading(page), { size: 20, weight: 600, leading: 28 });
  await edit(page);
  const h = await page.locator('h1').boundingBox();
  const got = await take(page, h.x + 20, h.y + h.height / 2);
  assert.equal(got.phase, 'chosen', JSON.stringify(got));
  // the page's sizes are 13, 15, 20 and 32 (its four text tokens): the next above 20 is 32
  await key(page, 'ArrowUp', 600);
  assert.equal((await heading(page)).size, 32);
  // the weights its text is set in are 400, 600 and 700: the next above 600 is 700
  await key(page, 'Shift+ArrowUp', 600);
  const now = await heading(page);
  assert.equal(now.weight, 700);
  assert.equal(now.size, 32, 'the weight step leaves the size');
  assert.equal((await editing(page)).changes.length, 2);
});

test('Esc before writing puts the page back: its markup is the app\'s own, to the letter', { timeout: 200000 }, async (t) => {
  const { page, url } = await live(t);
  const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const plain = await open(t, url, size);
  await plain.page.waitForSelector('main');
  const drawn = await markup(plain.page);
  assert.equal(await markup(page), drawn, 'the view adds nothing to the page itself');
  const before = await drawnNow(page);

  await edit(page);
  const [c] = await cardBoxes(page);
  await take(page, c.x + 6, c.y + 6);
  await drag(page, 'pad-0', 0, 13);
  // the space after the card in hand: the grid's gap
  await drag(page, 'gap-after', 13, 0);
  const h = await page.locator('h1').boundingBox();
  await take(page, h.x + 20, h.y + h.height / 2);
  await key(page, 'ArrowUp', 600);
  await key(page, 'Shift+ArrowUp', 600);
  assert.equal((await editing(page)).changes.length, 4);
  assert.notDeepEqual(await drawnNow(page), before, 'the edits are on the page');

  await key(page, 'Escape', 600);
  assert.notEqual((await editing(page)).phase, 'chosen');
  assert.deepEqual(await drawnNow(page), before);
  assert.equal(await markup(page), drawn, 'the page\'s markup is as the app draws it, to the letter');
});

test('W writes class swaps into the files that draw what changed, the page then draws the preview from the code, and U puts the files back byte for byte', { timeout: 200000 }, async (t) => {
  const { page, root } = await live(t);
  const before = await drawnNow(page);
  await edit(page);
  const [c] = await cardBoxes(page);
  await take(page, c.x + 6, c.y + 6);
  await drag(page, 'pad-0', 0, 13);
  // the space after the card in hand: the grid's gap
  await drag(page, 'gap-after', 13, 0);
  const h = await page.locator('h1').boundingBox();
  await take(page, h.x + 20, h.y + h.height / 2);
  await key(page, 'ArrowUp', 600);
  await key(page, 'Shift+ArrowUp', 600);
  assert.equal((await editing(page)).changes.length, 4);
  const preview = await drawnNow(page);
  assert.notDeepEqual(preview, before);
  assert.deepEqual(await changed(root), []);

  await key(page, 'w', 100);
  await page.waitForFunction(shadow((s) => s.querySelector('.layer')?.getAttribute('data-mode') === 'written'), null, { timeout: 60000 });
  // only the files that draw the card, the grid and the heading are written
  assert.deepEqual(await changed(root), ['src/Card.jsx', 'src/Page.jsx']);
  for (const f of ['src/Card.jsx', 'src/Page.jsx']) {
    const was = (await original(f)).split('\n'), now = (await readFile(join(root, f), 'utf8')).split('\n');
    assert.equal(now.length, was.length, `${f}: no line added or taken`);
    const classless = (l) => l.replace(/className="[^"]*"/g, 'className=""');
    for (const [k, line] of now.entries()) assert.equal(classless(line), classless(was[k]), `${f}:${k + 1} changes only its classes:\n- ${was[k]}\n+ ${line}`);
    assert.doesNotMatch(now.join('\n'), /style=/, `${f}: no style attribute is written`);
  }
  // once the dev server's update has landed, the preview is taken off and the page draws what it showed, from its code
  await page.waitForFunction(() => [document.querySelector('h1'), document.querySelector('.grid'), ...document.querySelector('.grid').children].every((e) => e && !e.getAttribute('style')), null, { timeout: 20000 });
  await page.waitForTimeout(400);
  const written = await drawnNow(page);
  const near = (a, b, at) => assert.ok(Math.abs(a - b) <= 0.5, `${at}: drawn ${a}, previewed ${b}`);
  written.pads.forEach((p, k) => p.forEach((v, j) => near(v, preview.pads[k][j], `card ${k + 1} padding ${['top', 'right', 'bottom', 'left'][j]}`)));
  near(written.gap.row, preview.gap.row, 'grid row gap'); near(written.gap.column, preview.gap.column, 'grid column gap');
  for (const p of ['size', 'weight', 'leading']) near(written.heading[p], preview.heading[p], `heading ${p}`);

  // U takes it back: the files as they were, byte for byte, and the page as it was
  await key(page, 'u', 100);
  await page.waitForFunction(shadow((s) => !['writing', 'written'].includes(s.querySelector('.layer')?.getAttribute('data-mode'))), null, { timeout: 60000 });
  assert.deepEqual(await changed(root), []);
  let now = null;
  for (const end = Date.now() + 20000; Date.now() < end; await page.waitForTimeout(250)) { now = await drawnNow(page); if (JSON.stringify(now) === JSON.stringify(before)) break; }
  assert.deepEqual(now, before);
});
