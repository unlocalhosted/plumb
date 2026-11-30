// Preloaded into every Node process of a recorded test run (scripts/test.mjs adds it to NODE_OPTIONS when
// PLUMBER_SM_TRACE is set): each file of this repository the process imports or reads is written once, with the test
// that made it, to <PLUMBER_SM_TRACE>/loads.jsonl. With the overlay modules the server sends to pages (hosts/client.ts),
// that is every way a test reaches a file, so `sm affected` (sm spec 19.2) can say which tests a change needs.
// node_modules is left out: a dependency changes with the lockfile, and a lockfile change runs every test.
import fs from 'node:fs';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.env.PLUMBER_SM_TRACE;
const test = process.env.PLUMBER_SM_TEST;
if (dir && test) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const out = join(dir, 'loads.jsonl');
  const seen = new Set();
  const { appendFileSync, mkdirSync } = fs;
  const note = (path) => {
    if (!path.startsWith(root)) return;
    const rel = path.slice(root.length).split(sep).join('/');
    if (!rel || rel.startsWith('node_modules/') || rel.includes('/node_modules/') || rel.startsWith('.git/') || seen.has(rel)) return;
    seen.add(rel);
    try { mkdirSync(dir, { recursive: true }); appendFileSync(out, JSON.stringify({ file: rel, test }) + '\n'); } catch { /* a hint for test selection, never a failure */ }
  };
  const pathOf = (p) => { try { return typeof p === 'string' ? resolve(p) : p instanceof URL ? fileURLToPath(p) : null; } catch { return null; } };
  registerHooks({ load(url, context, next) { if (url.startsWith('file:')) note(fileURLToPath(url)); return next(url, context); } });
  for (const [obj, name] of [[fs, 'readFileSync'], [fs, 'readFile'], [fs, 'createReadStream'], [fs.promises, 'readFile']]) {
    const orig = obj[name];
    obj[name] = function (p, ...rest) { const s = pathOf(p); if (s) note(s); return orig.call(this, p, ...rest); };
  }
  syncBuiltinESMExports();
}
