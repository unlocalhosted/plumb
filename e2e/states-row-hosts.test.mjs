// The states row's network states on every host, installed the way a person installs plumber (docs/briefs/every-state.md):
// a component that loads its data on mount is pointed at with Alt held, and its row puts the real component in Loading
// and Couldn't load, on the person's own page; Esc puts the data back. The request goes out before the overlay has
// loaded, so this is the early script's job on each host: noting the request with the code that asked for it, and
// holding or failing it from the page's start. On Next with Turbopack the code that asked is a bundled chunk, read
// through its source map. A state played once is shown in place after that, with no reload. Slow is played each time:
// the request answered 3 s late, the component read a second into the wait.
// @tier host
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { open } from './helpers/browser.mjs';
import { installApp, serve } from './helpers/hosts.mjs';

const exec = promisify(execFile);
const LIST = `import { useEffect, useState } from 'react';
export function Notes() {
  const [notes, setNotes] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { fetch('/notes.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(setNotes, () => setFailed(true)); }, []);
  return <section className="notes"><h2>Notes</h2>{failed ? <p className="state">Couldn't load the notes.</p> : !notes ? <p className="state">Loading notes…</p> : notes.length === 0 ? <p className="state">No notes yet.</p> : <ul>{notes.map((n) => <li key={n}>{n}</li>)}</ul>}</section>;
}
`;

async function withNotes(app) {
  const files = app.next
    ? { 'app/Notes.jsx': `'use client';\n${LIST}`, 'public/notes.json': '["Water the plants","Call the bank"]\n' }
    : { 'src/Notes.jsx': LIST, 'public/notes.json': '["Water the plants","Call the bank"]\n' };
  for (const [path, text] of Object.entries(files)) { await mkdir(dirname(join(app.root, path)), { recursive: true }); await writeFile(join(app.root, path), text); }
  const page = await app.read();
  if (!page.includes('<Notes />')) {
    const into = app.next ? page.replace("import { Counter } from './Counter';", "import { Counter } from './Counter';\nimport { Notes } from './Notes';") : page.replace("import { useState } from 'react';", "import { useState } from 'react';\nimport { Notes } from './Notes.jsx';");
    await writeFile(join(app.root, app.page), into.replace('</main>', '<Notes /></main>'));
  }
  await exec('git', ['add', '-A'], { cwd: app.root });
}

async function playNotes(t, name, bundler) {
  const app = await installApp(name);
  await withNotes(app);
  const server = await serve(t, app, bundler);
  const { page, errors } = await open(t, server.url);
  const ready = async () => { await page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 90000 }); await page.evaluate(() => window.__plumb.ready()); };
  await ready();
  const notes = page.locator('.notes');
  await notes.locator('li').first().waitFor({ timeout: 60000 });
  // the early script ran before the app: the request is noted
  assert.ok(await page.evaluate(() => window.__plumbNet?.requests.some((r) => r.path === '/notes.json')), 'the notes request was not noted');
  const row = page.locator('plumb-overlay .st-row'), line = page.locator('plumb-overlay .st-line');
  const box = await notes.locator('h2').boundingBox();
  await page.keyboard.down('Alt');
  await page.mouse.move(box.x + 4, box.y + box.height / 2, { steps: 2 });
  await page.mouse.move(box.x + 12, box.y + box.height / 2, { steps: 2 });
  await row.waitFor({ timeout: 30000 });
  await page.keyboard.up('Alt');
  assert.deepEqual(await row.locator('button').allTextContents(), ['Loaded', 'Loading', 'Nothing yet', 'Couldn’t load', 'Slow']);
  const play = async (chip, words) => {
    await row.locator('button', { hasText: chip }).click();
    await page.waitForFunction((chip) => {
      const r = document.querySelector('plumb-overlay')?.shadowRoot?.querySelector('.st-row');
      return r && !r.hidden && !r.hasAttribute('aria-busy') && r.querySelector('[aria-current="true"]')?.textContent === chip;
    }, chip, { timeout: 90000 });
    assert.equal((await notes.locator('.state').textContent()).trim(), words, `${chip} on ${name} ${bundler ?? ''}`);
  };
  await play('Loading', 'Loading notes…');
  await play('Couldn’t load', "Couldn't load the notes.");
  await play('Nothing yet', 'No notes yet.');
  assert.equal(await line.isHidden(), true, 'a component that says its failure is not flagged');
  // played once, a state is shown in place from then on: its values were kept, the page is not loaded again
  await page.evaluate(() => { window.__stillHere = true; });
  await play('Loading', 'Loading notes…');
  await play('Couldn’t load', "Couldn't load the notes.");
  assert.equal(await page.evaluate(() => window.__stillHere), true, `the page was loaded again on ${name} ${bundler ?? ''}`);
  // Slow: a second into the wait the component still says it is loading; the answer lands at 3 s and the notes show,
  // and the row's line says when it landed and whether it moved the page
  await play('Slow', 'Loading notes…');
  await notes.locator('li').first().waitFor({ timeout: 15000 });
  await page.waitForFunction(() => /Answered after|jumps/.test(document.querySelector('plumb-overlay')?.shadowRoot?.querySelector('.st-line')?.textContent ?? ''), null, { timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.waitForLoadState('load');
  await ready();
  await notes.locator('li').first().waitFor({ timeout: 60000 });
  assert.equal(await page.evaluate(() => sessionStorage.getItem('plumb:states')), null);
  assert.deepEqual(errors, []);
}

test('Next 16 turbopack: a component that loads on mount plays Loading, Couldn’t load, Nothing yet and Slow', { timeout: 420000 }, (t) => playNotes(t, 'next16', 'turbopack'));
test('Next 16 webpack: the same', { timeout: 420000 }, (t) => playNotes(t, 'next16', 'webpack'));
test('Vite 8: the same', { timeout: 300000 }, (t) => playNotes(t, 'vite8'));
