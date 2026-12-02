// Editing words like a CMS (docs/briefs/text-editing.md): double-click any words on the page, type, Enter, and the
// source file has them; Esc puts them back; clicking away saves; Undo writes them back; words that can't be edited say
// why. Real Vite, real React 19, real Chromium, the overlay's own demo.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { plumb } from '@unlocalhosted/react-plumber/vite';

const repo = fileURLToPath(new URL('../', import.meta.url));

async function browser(t) {
  try {
    const launched = await chromium.launch({ headless: true, executablePath: (process.env.PLUMBER_CHROMIUM ?? process.env.PLUMB_CHROMIUM) || undefined });
    t.after(() => launched.close());
    return launched;
  } catch (error) {
    if (!/Executable doesn't exist/.test(error.message)) throw error;
    t.skip('Playwright Chromium missing. Install with: npx playwright install chromium');
    return null;
  }
}

async function demo(t) {
  const root = await mkdtemp(join(repo, 'fixtures/.text-edit-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(join(repo, 'overlay/demo/src'), join(root, 'src'), { recursive: true });
  await cp(join(repo, 'overlay/demo/index.html'), join(root, 'index.html'));
  const server = await createServer({ root, cacheDir: join(root, '.vite-cache'), configFile: false, plugins: [tailwindcss(), plumb({ watch: false })],
    oxc: { jsx: { runtime: 'automatic', development: true } }, logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.close());
  await server.listen();
  return { source: join(root, 'src/App.jsx'), url: `http://127.0.0.1:${server.httpServer.address().port}/?corners` };
}

async function open(t, launched, url) {
  const page = await launched.newPage({ reducedMotion: 'reduce', viewport: { width: 1200, height: 1500 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  return { page, errors, overlay: page.locator('plumb-overlay') };
}

// a double-click on the middle of an element's words
const dblclickWords = async (page, selector) => {
  const box = await page.locator(selector).evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el.firstChild); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await page.mouse.dblclick(box.x, box.y);
};
const editable = (page, selector) => page.waitForFunction((s) => document.querySelector(s).getAttribute('contenteditable') === 'plaintext-only', selector, { timeout: 10000 });
const fileHas = async (file, text, ms = 10000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if ((await readFile(file, 'utf8')).includes(text)) return true; return false; };

test('a double-click edits the words in place; Enter writes them to source; Undo puts them back', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url, source } = await demo(t);
  const { page, errors, overlay } = await open(t, launched, url);

  await dblclickWords(page, '#tiny');
  await editable(page, '#tiny');
  // the words are edited where they are, with a ring and a tag saying where they are written
  await overlay.locator('.tx-tag').filter({ hasText: /App\.jsx:\d+/ }).waitFor();
  assert.equal(await overlay.locator('.tx-ring').isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'tiny', 'the caret is in the words');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('small print');
  assert.equal(await page.locator('#tiny').textContent(), 'small print', 'the page shows the words as they are typed');
  await page.keyboard.press('Enter');
  assert.ok(await fileHas(source, '>small print</span>'), 'Enter wrote the words to source');
  assert.ok(!(await readFile(source, 'utf8')).includes('tiny print'));
  assert.equal(await page.locator('#tiny').getAttribute('contenteditable'), null, 'the element is put back');
  // the toast says what was written, even when the dev server reloads the page after the write
  const toast = overlay.locator('.wt');
  await toast.filter({ hasText: /Changed “tiny” to “small” in App\.jsx/ }).waitFor();
  // Undo writes the old words back
  await toast.getByRole('button', { name: 'Undo' }).click();
  assert.ok(await fileHas(source, '>tiny print</span>'), 'Undo wrote the old words back');
  assert.deepEqual(errors, []);
});

// The words editor's phases (text-edit.js): only `editing` owns the keys. While the words are saved, the page's keys
// work as ever: Alt+B, pressed while the write is out, turns Blueprint on (it used to be swallowed until the write answered).
test('while the words are being saved the keys are the page’s again: Alt+B turns Blueprint on', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url, source } = await demo(t);
  const { page, errors, overlay } = await open(t, launched, url);
  await dblclickWords(page, '#tiny');
  await editable(page, '#tiny');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('small print');
  // the write is held for a moment, as a slow disk or a busy dev server would
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route('**/apply-text*', async (route) => { await held; await route.continue(); });
  await page.keyboard.press('Enter');
  await overlay.locator('.tx-tag[data-kind="saving"]').waitFor({ timeout: 5000 });
  await page.keyboard.press('Alt+B');
  await page.waitForFunction(() => document.querySelector('plumb-overlay').shadowRoot.querySelector('.bp')?.hidden === false, null, { timeout: 5000 });
  release();
  assert.ok(await fileHas(source, '>small print</span>'), 'the write still lands');
  assert.deepEqual(errors, []);
});

test('Esc puts the words back and writes nothing; clicking away saves', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url, source } = await demo(t);
  const { page, errors } = await open(t, launched, url);
  const was = await readFile(source, 'utf8');

  await dblclickWords(page, '#tiny');
  await editable(page, '#tiny');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('never kept');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#tiny').textContent(), 'tiny print', 'Esc put the words back');
  await page.waitForTimeout(500);
  assert.equal(await readFile(source, 'utf8'), was, 'nothing was written');

  await dblclickWords(page, '#tiny');
  await editable(page, '#tiny');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('fine print');
  await page.mouse.click(1100, 1400); // somewhere else on the page
  assert.ok(await fileHas(source, '>fine print</span>'), 'clicking away saved');
  assert.deepEqual(errors, []);
});

test('words beside other elements are edited where they are; a prop is edited where it is passed; an expression says why it can\'t be', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url, source } = await demo(t);
  const { page, errors, overlay } = await open(t, launched, url);

  // "Plain words," sits beside a <b> and an <em>: edited in place, and only that run of the paragraph
  await dblclickWords(page, '#prose');
  await editable(page, '#prose');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Simple words,');
  assert.match(await page.locator('#prose').textContent(), /^Simple words, bold words/);
  await page.keyboard.press('Enter');
  assert.ok(await fileHas(source, '>Simple words, <b'), 'the run was written beside its siblings');
  assert.equal(await page.locator('#prose').getAttribute('contenteditable'), null, 'the paragraph is put back');

  // once the page has settled after the write: the sync row's title is a prop where the row is used, and is edited
  // there; a grid cell's number is an expression ({i + 1}), and says why it can't be
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  await page.evaluate(() => window.scrollTo(0, 0));
  await dblclickWords(page, '#sync-row > div > span:first-child');
  await editable(page, '#sync-row > div > span:first-child');
  await overlay.locator('.tx-tag').filter({ hasText: /App\.jsx:\d+/ }).waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Sync the calendar');
  await page.keyboard.press('Enter');
  assert.ok(await fileHas(source, 'title="Sync the calendar"'), 'the prop was written where the row is used');
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  await page.locator('#dense').scrollIntoViewIfNeeded();
  await dblclickWords(page, '#dense span:first-child');
  const tag = overlay.locator('.tx-tag[data-kind="refused"]');
  await tag.waitFor({ timeout: 10000 });
  assert.match(await tag.innerText(), /built when the page runs/i);
  assert.equal(await page.locator('#dense span').first().getAttribute('contenteditable'), null);
  assert.deepEqual(errors, []);
});

test('a note about words that can\'t be edited does not hide the tag of an edit started right after it', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url } = await demo(t);
  const { page, errors, overlay } = await open(t, launched, url);

  // a grid cell's number is an expression: a note says why it can't be edited, for four seconds
  await page.locator('#dense').scrollIntoViewIfNeeded();
  await dblclickWords(page, '#dense span:first-child');
  await overlay.locator('.tx-tag[data-kind="refused"]').waitFor({ timeout: 10000 });
  const noted = Date.now();
  // within those four seconds, other words are edited: the tag is the edit's now
  await page.locator('#prose').scrollIntoViewIfNeeded();
  await dblclickWords(page, '#prose');
  await editable(page, '#prose');
  const tag = overlay.locator('.tx-tag[data-kind="edit"]');
  await tag.waitFor({ timeout: 3000 });
  assert.ok(Date.now() - noted < 3500, 'the edit began while the note still had time left');
  // the note's time runs out: the edit's tag stays
  await page.waitForTimeout(4400 - (Date.now() - noted));
  assert.equal(await tag.isVisible(), true, 'the edit still says where it writes and how to leave');
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
});

test('in blueprint, a double-click edits words through the glass, and the keys reach them', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url, source } = await demo(t);
  const { page, errors, overlay } = await open(t, launched, url);
  await page.keyboard.press('Alt+B');
  await overlay.locator('.dock[data-in-view]').waitFor({ state: 'attached', timeout: 30000 });

  await dblclickWords(page, '#tiny');
  await editable(page, '#tiny');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('fine words'); // Space and letters reach the words, not the glass
  await page.keyboard.press('Enter');
  assert.ok(await fileHas(source, '>fine words</span>'), 'written from blueprint');
  // Enter saved, it did not leave blueprint; a dev server that reloads the page brings blueprint back with it
  await page.waitForFunction(() => document.querySelector('plumb-overlay')?.shadowRoot.querySelector('.bp-toggle')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
  assert.deepEqual(errors, []);
});

test('words in something clickable: a plain double-click leaves them be; Alt + double-click edits them and presses nothing', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url, source } = await demo(t);
  const { page, errors, overlay } = await open(t, launched, url);
  const button = '#sync-row button';
  await page.locator(button).evaluate((b) => { b.dataset.pressed = '0'; b.addEventListener('click', () => { b.dataset.pressed = String(+b.dataset.pressed + 1); }); });
  // plain: the button takes its clicks, as it would for anyone; nothing is edited
  await dblclickWords(page, button);
  await page.waitForTimeout(800);
  assert.equal(await page.locator(button).getAttribute('contenteditable'), null, 'a plain double-click does not edit a button');
  assert.equal(await page.locator(button).getAttribute('data-pressed'), '2');
  // Alt: the clicks stay off the page, no card is left open, the words are edited
  await page.keyboard.down('Alt');
  await dblclickWords(page, button);
  await page.keyboard.up('Alt');
  await editable(page, button);
  assert.equal(await page.locator(button).getAttribute('data-pressed'), '2', 'Alt kept the clicks off the button');
  assert.equal(await overlay.locator('.w:not([hidden]) .card').count(), 0, 'no reading card is left pinned');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Run it now');
  assert.equal(await page.locator(button).textContent(), 'Run it now');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(button).getAttribute('data-pressed'), '2', 'Space typed a space; it did not press the button');
  assert.ok(await fileHas(source, 'action="Run it now"'), 'the prop was written where the row is used');
  assert.deepEqual(errors, []);
});

test('every write is in the dock\'s history, which opens at the newest, and each can be undone from there', { timeout: 120000 }, async (t) => {
  const launched = await browser(t);
  if (!launched) return;
  const { url, source } = await demo(t);
  const { page, errors, overlay } = await open(t, launched, url);
  const was = await readFile(source, 'utf8');
  const write = async (words) => {
    await page.waitForFunction(() => window.__plumb?.overlay);
    await page.evaluate(() => window.__plumb.ready());
    await dblclickWords(page, '#tiny');
    await editable(page, '#tiny');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(words);
    await page.keyboard.press('Enter');
    assert.ok(await fileHas(source, `>${words}</span>`));
    await page.waitForTimeout(1500); // the demo's dev server reloads the page after a write
  };
  await write('first words');
  await write('second words');
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  await page.keyboard.down('Alt'); await overlay.locator('.dock').hover(); await page.waitForTimeout(300); // nothing on the page at rest: a person holds Alt to bring the dock, and points at it for its tools
  await overlay.getByRole('button', { name: 'History' }).click(); await page.keyboard.up('Alt');
  // the history is a strip with a tick for each change (docs/briefs/time-travel.md); the slider says the one it points at
  const strip = overlay.getByRole('dialog', { name: 'History' });
  const track = strip.getByRole('slider');
  await track.waitFor();
  await page.waitForFunction(() => document.querySelector('plumb-overlay').shadowRoot.querySelectorAll('.tt .tt-tick[data-i]').length >= 2);
  assert.match(await track.getAttribute('aria-valuetext'), /first to second/, 'it opens at Now: the newest write, named by its words');
  await page.keyboard.press('ArrowLeft');
  assert.match(await track.getAttribute('aria-valuetext'), /print to words/, '← points at the write before it: the older words are in the history too');
  // the newest is undone from the strip (⌫ on the pointed change), then the older one (Home, ⇧⌫): the file is as it was
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Backspace');
  for (let i = 0; i < 100 && !(await fileHas(source, '>first words</span>')); i++) await page.waitForTimeout(100);
  assert.ok(await fileHas(source, '>first words</span>'), 'the newest write was undone');
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.__plumb?.overlay);
  await page.evaluate(() => window.__plumb.ready());
  // the page reloads after a write: the strip is open again, or the dock is to open it from
  if (!(await track.isVisible())) {
    await page.keyboard.down('Alt'); await overlay.locator('.dock').hover(); await page.waitForTimeout(300); // nothing on the page at rest: a person holds Alt to bring the dock, and points at it for its tools
    await overlay.getByRole('button', { name: 'History' }).click(); await page.keyboard.up('Alt');
  }
  await track.waitFor();
  await page.keyboard.press('Home');
  assert.match(await track.getAttribute('aria-valuetext'), /tiny to first/, 'Home points at the first change: the original words');
  await page.keyboard.press('Shift+Backspace');
  for (let i = 0; i < 100 && (await readFile(source, 'utf8')) !== was; i++) await page.waitForTimeout(100);
  assert.equal(await readFile(source, 'utf8'), was, 'both undone: the file is exactly as it was');
  assert.deepEqual(errors, []);
});
