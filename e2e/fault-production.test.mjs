// The interceptor never ships (docs/research/plumber-intercept-server.md, 3.3): a production build of an app with
// plumber installed the way a person installs it holds none of it. `vite build` and `next build` of the packed
// package's test apps, every file of the output searched for the names only the interceptor, the recorder and the
// fault card use. The Vite dev server's page is searched too, and does hold them: the search can find what it looks for.
// @tier host
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { installApp, serve } from './helpers/hosts.mjs';

const exec = promisify(execFile);
// what only overlay/early.js, overlay/src/faults.js and src/fault-sink.ts say
const NAMES = ['__plumbNet', '__plumbInterceptOff', '__plumbOwn', '/__plumb/fault', 'fault/record', 'plumber_fault_injected', 'plumb:faults', 'plumb:rec', 'plumber failed this request', 'fl-mark', 'Which request should go wrong'];

async function filesIn(dir, skip = []) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (skip.includes(entry.name)) continue;
    if (entry.isDirectory()) out.push(...await filesIn(path, skip));
    else if (entry.isFile() && (await stat(path)).size < 30 * 1024 * 1024) out.push(path);
  }
  return out;
}
async function found(dir, skip) {
  const hits = [], files = await filesIn(dir, skip);
  for (const file of files) { const text = await readFile(file, 'latin1'); for (const name of NAMES) if (text.includes(name)) hits.push(`${name} in ${file.slice(dir.length + 1)}`); }
  return { hits, files: files.length };
}
const build = (app, ...args) => { const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }; delete env.NODE_ENV; return exec(process.execPath, args, { cwd: app.root, env, timeout: 400000, maxBuffer: 16 * 1024 * 1024 }); };

test('vite build: none of the interceptor is in the output, and the dev page has it', { timeout: 600000 }, async (t) => {
  const app = await installApp('vite8');
  const { url } = await serve(t, app);
  const dev = await (await fetch(url, { signal: AbortSignal.timeout(60000) })).text();
  assert.ok(dev.includes('__plumbNet') && dev.includes('__plumbInterceptOff'), 'the dev page does not carry the early script: the search below would prove nothing');
  await build(app, join(app.root, 'node_modules/vite/bin/vite.js'), 'build');
  const { hits, files } = await found(join(app.root, 'dist'));
  assert.ok(files >= 2, `the build wrote ${files} files`);
  assert.deepEqual(hits, []);
});

test('next build: none of the interceptor is in the output', { timeout: 600000 }, async () => {
  const app = await installApp('next16');
  await build(app, join(app.root, 'node_modules/next/dist/bin/next'), 'build');
  const { hits, files } = await found(join(app.root, '.next'), ['cache']);
  assert.ok(files >= 10, `the build wrote ${files} files`);
  assert.deepEqual(hits, []);
});
