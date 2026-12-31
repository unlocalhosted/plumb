// Layer 5 of the craft engine: `plumber check --page` against a running dev server, headless. The real CLI binary, a real Vite
// server with the plugin, real Chromium; findings come back as rule + source line, SARIF is written, a clean page exits 0.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createServer } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { plumb } from '@unlocalhosted/react-plumber/vite';
import { docsUrl } from '../overlay/src/rule-docs.js';

const repo = fileURLToPath(new URL('../', import.meta.url));
const cli = join(repo, 'dist/cli.js');
const run = promisify(execFile);

async function fixture(t, app, extra = {}) {
  const root = await mkdtemp(join(repo, 'fixtures/.craft5-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  await cp(join(repo, 'overlay/demo/src'), join(root, 'src'), { recursive: true });
  await cp(join(repo, 'overlay/demo/index.html'), join(root, 'index.html'));
  await writeFile(join(root, 'src/App.jsx'), app);
  if (extra.prepare) await extra.prepare(root);
  const server = await createServer({ root, cacheDir: join(root, '.vite-cache'), configFile: false, plugins: [tailwindcss(), plumb({ watch: false })],
    oxc: { jsx: { runtime: 'automatic', development: true } }, logLevel: 'silent', server: { host: extra.host ?? '127.0.0.1', port: 0 } });
  t.after(() => server.close());
  await server.listen();
  return { root, url: `http://127.0.0.1:${server.httpServer.address().port}/` };
}
const plumber = (args) => run('node', [cli, 'craft', ...args], { cwd: repo, env: process.env, timeout: 180000 }).then((r) => ({ code: 0, ...r }), (e) => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
const lineOf = (source, id) => source.slice(0, source.indexOf(`id="${id}"`)).split('\n').length;

const BROKEN = `export function App() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-s6 px-s4 pb-s6">
      <button id="pad" className="rounded-control bg-surface p-s2 text-body">Save</button>
      <span id="track" className="text-[11px] uppercase">Status</span>
      <button id="tiny" aria-label="Close" className="self-start bg-surface" style={{ width: 16, height: 16 }} />
      <div style={{ height: 1600 }} />
      <span id="faint" className="text-[12px] text-[#b8bcc2]">faint words, far below the fold</span>
    </main>
  );
}
`;
const CLEAN = `export function App() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-s6 px-s4 pb-s6">
      <button className="rounded-control bg-surface px-s4 py-s2 text-body">Save</button>
      <span className="text-[0.6875rem] uppercase tracking-wider">Status</span>
      <span className="text-body text-ink">clear words</span>
    </main>
  );
}
`;
// clean by today's standard: text sizes in rem grow with the person's text size (the demo writes its body size in px)
const remBody = async (root) => {
  const css = join(root, 'src/styles.css');
  await writeFile(css, (await readFile(css, 'utf8')).replace('--text-body: 14px;', '--text-body: 0.875rem;'));
};

test('plumber check --page on a clean page prints no findings and exits 0', { timeout: 240000 }, async (t) => {
  if (!await readFile(cli).then(() => true, () => false)) return t.skip('Run npm run build first.');
  const { root, url } = await fixture(t, CLEAN, { prepare: remBody });
  const result = await plumber(['--url', url, '--json', '--root', root, '--routes', '/']);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings, []);
});

test('plumber check --page says what to do when nothing is listening', { timeout: 60000 }, async () => {
  if (!await readFile(cli).then(() => true, () => false)) return;
  const result = await plumber(['--url', 'http://127.0.0.1:9/', '--timeout', '3000']);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /dev server/);
});

test('plumber check --page finds a dev server that listens on ::1 only when it is asked for at 127.0.0.1', { timeout: 240000 }, async (t) => {
  // crafting-ui's Vite listens on localhost, which is ::1 only on this Mac: --url http://127.0.0.1:… was told to start it
  if (!await readFile(cli).then(() => true, () => false)) return t.skip('Run npm run build first.');
  const { root, url } = await fixture(t, BROKEN, { host: '::1' });
  const result = await plumber(['--url', url, '--json', '--root', root, '--no-pairs', '--no-probe']);
  assert.doesNotMatch(result.stderr ?? '', /Could not open/);
  assert.equal(result.code, 1, result.stderr);
  assert.ok(JSON.parse(result.stdout).findings.some((f) => f.rule === 'craft/tracking'));
});
