// @tier browser
// `plumber shape --site`: the whole site tidied in one touch (src/shape-site.ts), through the real CLI, on a real app
// (Vite, React, Tailwind, the plumb plugin's stamps). The app is e2e/fixtures/shape-site: four routes, three named in
// a route table (src/routes.jsx, one of them linked from nowhere) and one found only by its link (/changelog); a nav
// drawn on every route; a settings label written text-[13px] among text-sm ones on the home page and a date written
// the same way on the changelog; a <Note> line drawn on the home page (a slip there) and on the pricing page (the
// only small text there); and the team's roles set small in capitals on purpose, the same for every person.
// Cases from 2026-12-02 (commits 8fb0c4d1, 40c2ea74):
//   - --dry finds the routes from the links and the router file and writes nothing
//   - --write writes the tidy as one change across files, leaves the line two routes ask different things of and the
//     deliberate look, changes nothing nobody asked for, and writes a self-contained proof page naming every route
//   - plumber fix --undo <id> puts every file back byte for byte
// What is held: exit codes, the JSON line, the files on disk, the proof page's structure. Wording is not pinned.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { plumber, repo, viteApp } from './helpers/shape.mjs';

const app = viteApp('shape-site');
const FILES = ['src/main.jsx', 'src/routes.jsx', 'src/Nav.jsx', 'src/Note.jsx', 'src/Home.jsx', 'src/Pricing.jsx', 'src/Team.jsx', 'src/Changelog.jsx', 'src/styles.css'];
const ROUTES = ['/', '/changelog', '/pricing', '/team'];
const original = (file) => readFile(join(repo, 'e2e/fixtures/shape-site', file), 'utf8');
const now = (root, file) => readFile(join(root, file), 'utf8');
const changed = async (root) => { const out = []; for (const f of FILES) if (await now(root, f) !== await original(f)) out.push(f); return out; };
const reset = async (root) => { for (const f of FILES) if (await now(root, f) !== await original(f)) await writeFile(join(root, f), await original(f)); };
// the site command, read at once; its JSON is the last line it prints
async function site(root, url, more) {
  const r = await plumber(['shape', '--site', ...more, '--no-open', '--json', '--wait', '0', '--url', url, '--root', root], { timeout: 240000 });
  assert.equal(r.code, 0, `${r.stderr}\n${r.stdout}`);
  return { ...r, json: JSON.parse(r.stdout.trim().split('\n').at(-1)) };
}
// the lines of a file that differ from the fixture's, as [before, after]
const lines = async (root, file) => { const a = (await original(file)).split('\n'), b = (await now(root, file)).split('\n'); assert.equal(b.length, a.length); return a.map((l, k) => [l, b[k]]).filter(([x, y]) => x !== y); };

test('--site --dry finds every route, from the router file and from the links, and writes nothing', { timeout: 300000 }, async (t) => {
  const { root, url } = await app();
  t.after(() => reset(root));
  const { json } = await site(root, url, ['--dry']);
  assert.deepEqual(json.routes.map((r) => r.path).sort(), ROUTES);
  const found = Object.fromEntries(json.routes.map((r) => [r.path, r.found]));
  // the team page is linked from nowhere: only the route table names it; the changelog is in no table: only a link
  assert.match(found['/team'], /src\/routes\.jsx/);
  assert.doesNotMatch(found['/changelog'], /src\/routes\.jsx/);
  // the plan is there, and nothing is written
  assert.equal(json.id, null);
  assert.ok(json.edits >= 1, JSON.stringify(json));
  assert.deepEqual(await changed(root), []);
});

test('--site --write writes one change across files, leaves what routes disagree on and the deliberate look, proves it on one page, and the undo puts it all back', { timeout: 300000 }, async (t) => {
  const { root, url } = await app();
  t.after(() => reset(root));
  const { json, stdout } = await site(root, url, ['--write']);
  assert.ok(json.id, stdout);
  assert.deepEqual(json.routes.map((r) => r.path).sort(), ROUTES);

  // one change across two files: the home page's odd label and the changelog's odd date, each a class swap on its line
  assert.deepEqual((await changed(root)).sort(), ['src/Changelog.jsx', 'src/Home.jsx']);
  assert.deepEqual([...json.files].sort(), ['src/Changelog.jsx', 'src/Home.jsx']);
  for (const [file, words] of [['src/Home.jsx', 'Week starts on'], ['src/Changelog.jsx', '3 November']]) {
    const diff = await lines(root, file);
    assert.equal(diff.length, 1, `${file}: ${JSON.stringify(diff)}`);
    assert.ok(diff[0][0].includes('text-[13px]') && diff[0][0].includes(words), diff[0][0]);
    assert.equal(diff[0][1], diff[0][0].replace('text-[13px]', 'text-sm'));
  }
  // the note is a slip on the home page and the only small text on the pricing page: its line is not written; the
  // team's roles, small in capitals for every person, are a look of their own and stay
  assert.equal(await now(root, 'src/Note.jsx'), await original('src/Note.jsx'));
  assert.equal(await now(root, 'src/Team.jsx'), await original('src/Team.jsx'));
  assert.ok(json.skipped >= 1, JSON.stringify(json));
  // every element that changed was asked for by a fold, and nothing is harder to read
  assert.equal(json.routes.reduce((n, r) => n + r.toLookAt, 0), 0, JSON.stringify(json.routes));
  assert.equal(json.routes.reduce((n, r) => n + r.changed, 0), 2, JSON.stringify(json.routes));

  // the proof: one HTML page in the project's cache folder, holding everything it shows, naming every route read
  assert.ok(json.proof && existsSync(json.proof), json.proof);
  const cache = process.env.PLUMBER_CACHE_DIR ?? process.env.PLUMB_CACHE_DIR ?? join(root, '.plumber/cache');
  assert.ok((await realpath(json.proof)).startsWith(await realpath(cache)), `${json.proof} is not in ${cache}`);
  const html = await readFile(json.proof, 'utf8');
  assert.match(html, /^<!doctype html>/i);
  assert.doesNotMatch(html, /<script[^>]+\bsrc=/i);
  assert.doesNotMatch(html, /<link[^>]+rel="?stylesheet/i);
  const images = [...html.matchAll(/<img[^>]*\bsrc="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(images.length >= 2, 'before and after pictures');
  assert.ok(images.every((src) => src.startsWith('data:image/')), images.filter((s) => !s.startsWith('data:')).join(', '));
  for (const path of ROUTES) assert.ok(html.includes(`>${path}<`), `the proof names ${path}`);
  assert.ok(html.includes(json.id));

  // taken back: every file as it was, byte for byte
  const u = await plumber(['fix', '--undo', json.id, '--root', root]);
  assert.equal(u.code, 0, `${u.stderr}\n${u.stdout}`);
  assert.deepEqual(await changed(root), []);
});
