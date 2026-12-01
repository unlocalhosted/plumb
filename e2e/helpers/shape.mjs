// What the `plumber shape` specs share: pages drawn by a small server, the real CLI run with its whole process tree
// tied to the test, and a small Vite + React + Tailwind app with the plumb plugin (so its elements carry their
// stamps). One server or app per file where the tests can share it; every process and folder is gone when the file
// ends, on a time-out too (the test-setup skill's rules).
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import { join } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

export const repo = fileURLToPath(new URL('../../', import.meta.url));
// PLUMBER_CLI runs the specs against another build of the CLI (a release, or a fix tried in a scratch copy)
const cliPath = process.env.PLUMBER_CLI || join(repo, 'dist/cli.js');

// every pid under `top`, however deep: Playwright starts Chromium in a process group of its own, so killing the
// CLI's group is not enough
function tree(top) {
  let text = '';
  try { text = execFileSync('ps', ['-eo', 'pid=,ppid='], { encoding: 'utf8' }); } catch { return []; }
  const kids = new Map();
  for (const line of text.trim().split('\n')) { const [pid, up] = line.trim().split(/\s+/).map(Number); (kids.get(up) ?? kids.set(up, []).get(up)).push(pid); }
  const out = [], walk = (p) => { for (const k of kids.get(p) ?? []) { out.push(k); walk(k); } };
  walk(top);
  return out;
}
const live = new Set();
function kill(child) {
  for (const pid of [...tree(child.pid), child.pid]) try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ }
  try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ }
}
// what the file started, put away when it ends, the last started first (registered when the file imports this)
const ends = [];
after(async () => {
  for (const child of live) kill(child);
  for (const end of ends.reverse()) await end().catch(() => {});
});

/** The real CLI from dist/cli.js, in its own process group; past `timeout` its whole tree is killed. */
export function plumber(args, { cwd = repo, timeout = 150000 } = {}) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [cliPath, ...args], { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    live.add(child);
    let stdout = '', stderr = '', timedOut = false;
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    const timer = setTimeout(() => { timedOut = true; kill(child); }, timeout);
    child.once('close', (code) => { clearTimeout(timer); live.delete(child); for (const pid of tree(child.pid)) try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } done({ code: timedOut ? 'timeout' : code, stdout, stderr }); });
  });
}

/** `plumber shape … --json`, read at once (--wait 0): the parsed JSON, or the run's own words when it failed. */
export async function shapeJson(args) {
  const r = await plumber(['shape', ...args, '--json', '--wait', '0']);
  if (r.code !== 0) throw new Error(`plumber shape ${args.join(' ')} exited ${r.code}\n${r.stderr}`);
  return JSON.parse(r.stdout);
}

/** A server that draws `pages` (path → HTML) for the whole file; its address. */
export function servePages(pages) {
  let started;
  return () => (started ??= (async () => {
    const server = http.createServer((req, res) => { const body = pages[new URL(req.url, 'http://x').pathname]; res.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); res.end(body ?? ''); });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    ends.push(() => new Promise((ok) => { server.closeAllConnections?.(); server.close(ok); }));
    return `http://127.0.0.1:${server.address().port}/`;
  })());
}

/**
 * The app in e2e/fixtures/<name>, copied to a folder of its own inside the repository (so react and tailwind resolve
 * from its node_modules) and served by Vite with Tailwind and the plumb plugin, on a free port, for the whole file.
 * `refresh`: React Fast Refresh (@vitejs/plugin-react), as an app made from Vite's React template runs, so a write
 * updates the page in place instead of reloading it.
 * → { root, url }
 */
export function viteApp(name, { refresh = false } = {}) {
  let started;
  return () => (started ??= (async () => {
    const [{ createServer }, { default: tailwindcss }, { plumb }, react] = await Promise.all([import('vite'), import('@tailwindcss/vite'), import(join(repo, 'dist/hosts/vite.js')), refresh ? import('@vitejs/plugin-react').then((m) => m.default) : null]);
    const root = await mkdtemp(join(repo, `fixtures/.${name}-`));
    ends.push(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
    await cp(join(repo, 'e2e/fixtures', name), root, { recursive: true });
    const server = await createServer({ root, cacheDir: join(root, '.vite-cache'), configFile: false, plugins: [tailwindcss(), plumb({ watch: false }), ...(react ? [react()] : [])],
      optimizeDeps: { noDiscovery: true, include: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client'] },
      ...(react ? {} : { oxc: { jsx: { runtime: 'automatic', development: true } } }), logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } });
    ends.push(() => server.close());
    await server.listen();
    return { root, url: `http://127.0.0.1:${server.httpServer.address().port}/` };
  })());
}
