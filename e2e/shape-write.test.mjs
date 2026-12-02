// @tier browser
// `plumber shape --write`: the folds written into the code of a real app (Vite, React, Tailwind, the plumb plugin's
// stamps), through the real CLI, and `plumber fix --undo` taking them back. The app is e2e/fixtures/shape-write: a
// settings page whose labels are text-sm but one written text-[13px], and a <Note> line drawn on the settings page
// (where it is one small label among 14px ones) and on the about page (where it is the only small text).
// Cases from 2026-12-01 (src/shape-write.ts, commit d7a58741):
//   - the fold is written as a class swap, the diff is printed, and what is not written says why
//   - a line drawn on several pages is changed only when every page read asks the same of it
//   - the undo puts every file back byte for byte; --tokens writes the role tokens into the theme stylesheet
// What is held: the exit codes, the files on disk, the diff's structure. Wording is not pinned.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { plumber, repo, viteApp } from './helpers/shape.mjs';

const app = viteApp('shape-write');
const FILES = ['src/Settings.jsx', 'src/Note.jsx', 'src/About.jsx', 'src/main.jsx', 'src/styles.css'];
const original = (file) => readFile(join(repo, 'e2e/fixtures/shape-write', file), 'utf8');
const now = (root, file) => readFile(join(root, file), 'utf8');
// whatever a test leaves, the next starts from the fixture as it is in the repository
const reset = async (root) => { for (const f of FILES) if (await now(root, f) !== await original(f)) await writeFile(join(root, f), await original(f)); };
const changed = async (root) => { const out = []; for (const f of FILES) if (await now(root, f) !== await original(f)) out.push(f); return out; };
const write = async (root, url, routes, more = []) => plumber(['shape', '--write', '--url', url, ...routes, ...more, '--root', root, '--wait', '0']);
const undoId = (out) => /plumber fix --undo ([0-9a-f]+)/.exec(out)?.[1];

test('--write over both pages swaps the one label\'s class, leaves the line both pages draw, and the undo puts it all back', { timeout: 200000 }, async (t) => {
  const { root, url } = await app();
  t.after(() => reset(root));
  const r = await write(root, url, ['settings', 'about']);
  assert.equal(r.code, 0, `${r.stderr}\n${r.stdout}`);
  // only the settings page's own line changed, and only its class: text-[13px] → text-sm
  assert.deepEqual(await changed(root), ['src/Settings.jsx']);
  const before = (await original('src/Settings.jsx')).split('\n'), after = (await now(root, 'src/Settings.jsx')).split('\n');
  const diff = before.map((l, k) => [l, after[k]]).filter(([a, b]) => a !== b);
  assert.equal(after.length, before.length);
  assert.equal(diff.length, 1, JSON.stringify(diff));
  assert.ok(diff[0][0].includes('Week starts on') && diff[0][0].includes('text-[13px]'), diff[0][0]);
  assert.equal(diff[0][1], diff[0][0].replace('text-[13px]', 'text-sm'));
  // the diff printed is that change, as a unified diff of the file
  assert.match(r.stdout, /^--- a\/src\/Settings\.jsx$/m); assert.match(r.stdout, /^\+\+\+ b\/src\/Settings\.jsx$/m);
  const out = r.stdout.split('\n');
  assert.deepEqual(out.filter((l) => /^-(?!--)/.test(l)), [`-${diff[0][0]}`]);
  assert.deepEqual(out.filter((l) => /^\+(?!\+\+)/.test(l)), [`+${diff[0][1]}`]);
  assert.doesNotMatch(r.stdout, /^--- a\/src\/Note\.jsx$/m);
  // the note, drawn on /about too where it is no fold, is said as not written, with a reason beside its words
  const note = r.stdout.split('\n').find((l) => l.includes('"Saved automatically"'));
  assert.ok(note && note.replace('"Saved automatically"', '').replace(/<\w+>/g, '').trim().length > 20, r.stdout);
  // taken back: every file as it was, byte for byte
  const id = undoId(r.stdout);
  assert.ok(id, r.stdout);
  const u = await plumber(['fix', '--undo', id, '--root', root]);
  assert.equal(u.code, 0, `${u.stderr}\n${u.stdout}`);
  assert.deepEqual(await changed(root), []);
});

test('--write over the settings page alone writes the shared line too, since no page read draws it another way', { timeout: 200000 }, async (t) => {
  const { root, url } = await app();
  t.after(() => reset(root));
  const r = await write(root, url, ['settings']);
  assert.equal(r.code, 0, `${r.stderr}\n${r.stdout}`);
  assert.deepEqual(await changed(root), ['src/Settings.jsx', 'src/Note.jsx']);
  assert.equal(await now(root, 'src/Note.jsx'), (await original('src/Note.jsx')).replace('text-[13px]', 'text-sm'));
  const u = await plumber(['fix', '--undo', undoId(r.stdout), '--root', root]);
  assert.equal(u.code, 0, `${u.stderr}\n${u.stdout}`);
  assert.deepEqual(await changed(root), []);
});

test('--write --tokens adds the role tokens to the theme stylesheet, and the undo takes them out again', { timeout: 200000 }, async (t) => {
  const { root, url } = await app();
  t.after(() => reset(root));
  const r = await write(root, url, ['settings', 'about'], ['--tokens']);
  assert.equal(r.code, 0, `${r.stderr}\n${r.stdout}`);
  assert.deepEqual(await changed(root), ['src/Settings.jsx', 'src/styles.css']);
  const css = await now(root, 'src/styles.css'), was = await original('src/styles.css');
  // what was there stays first, untouched; a :root block of custom properties follows
  assert.ok(css.startsWith(was), css);
  const block = /:root\s*\{([\s\S]*)\}/.exec(css.slice(was.length))?.[1] ?? '';
  const tokens = block.split('\n').filter((l) => /^\s*--[\w-]+:\s*[^;]+;/.test(l));
  assert.ok(tokens.length >= 6, block);
  assert.ok(tokens.some((l) => /--body-size:/.test(l)), block);
  const u = await plumber(['fix', '--undo', undoId(r.stdout), '--root', root]);
  assert.equal(u.code, 0, `${u.stderr}\n${u.stdout}`);
  assert.deepEqual(await changed(root), []);
});
