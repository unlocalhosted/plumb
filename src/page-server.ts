/**
 * The page check's own server, kept between checks.
 *
 * An app whose dev server doesn't load plumber gets the overlay from plumber's own server (craft-run.ts carryOverlay).
 * Starting that server reads the whole project first: about 24 s on cal.com, on every check, while the page itself took
 * 3 s to load. So the server outlives the check: it runs as its own process, watches the project's files so what it
 * knows stays current, and leaves by itself once no check has used it for a while (PLUMBER_KEEP_MS, 5 minutes by
 * default; 0 keeps the old way, a server inside the check that ends with it).
 *
 * One kept server per project, found through `.plumber/cache/page-server.json`. It is not `serve.json`: a server the
 * person runs (`plumber serve`) is never refused because of it.
 */
import { spawn } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { mkdir, open, readFile, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildId, cacheDirectory, environment, ignoreCache } from './paths.js';

export interface KeptServer { pid: number; port: number; token: string; root: string; origin: string; build: string }

export const keepFor = (): number => { const value = Number(environment('KEEP_MS') ?? 300_000); return Number.isFinite(value) && value >= 0 ? value : 300_000; };
const infoPath = (root: string) => join(cacheDirectory(root), 'page-server.json');
const lockPath = (root: string) => join(cacheDirectory(root), 'page-server.lock');
export const logPath = (root: string) => join(cacheDirectory(root), 'page-server.log');

const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM'; } };

async function readInfo(root: string): Promise<KeptServer | undefined> {
  try { const info = JSON.parse(await readFile(infoPath(root), 'utf8')) as KeptServer; return Number.isSafeInteger(info.pid) && Number.isSafeInteger(info.port) ? info : undefined; }
  catch { return undefined; }
}

/** The kept server answers: its process is there and its port serves the overlay. */
async function answers(info: KeptServer): Promise<boolean> {
  if (!alive(info.pid)) return false;
  // GET: the server answers HEAD with 405, and a check that took that for a dead server replaced it every time
  try { const reply = await fetch(`http://127.0.0.1:${info.port}/__plumb/client.js`, { signal: AbortSignal.timeout(3000) }); await reply.arrayBuffer(); return reply.ok; }
  catch { return false; }
}

/** This project's kept server, when it is running this build and answers (plumber fix asks it instead of reading the
 * whole project again). */
export async function keptRunning(root: string): Promise<KeptServer | undefined> {
  const info = await readInfo(root);
  return info && info.build === buildId() && info.root === resolve(root) && await answers(info) ? info : undefined;
}

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
/** `base` under the loopback name this project's kept server was started for, when it serves the same port and answers. */
export async function keptAlias(root: string, base: string): Promise<string> {
  const given = new URL(base);
  if (!loopback.has(given.hostname) || keepFor() === 0) return base;
  const info = await readInfo(resolve(root));
  if (!info || info.build !== buildId() || info.root !== resolve(root)) return base;
  const kept = new URL(info.origin);
  if (kept.hostname === given.hostname || !loopback.has(kept.hostname) || kept.port !== given.port || kept.protocol !== given.protocol || !await answers(info)) return base;
  try { await fetch(kept.origin, { method: 'HEAD', signal: AbortSignal.timeout(10_000) }); } catch { return base; }
  const url = new URL(base); url.hostname = kept.hostname; return url.href;
}

/** A kept server for this project, this build and this app address: the running one, or a new one once it is ready. */
export async function keptServer(root: string, origin: string, waitMs = 300_000): Promise<{ server: KeptServer; started: boolean }> {
  root = resolve(root);
  const build = buildId(), fits = (info: KeptServer | undefined): info is KeptServer => !!info && info.root === root && info.origin === origin && info.build === build;
  const current = await readInfo(root);
  if (fits(current) && await answers(current)) return { server: current, started: false };
  ignoreCache(root); await mkdir(cacheDirectory(root), { recursive: true });
  // One check starts the server; another arriving meanwhile waits for it. A lock older than the wait is a crashed start.
  let lock: Awaited<ReturnType<typeof open>> | undefined;
  for (;;) {
    try { lock = await open(lockPath(root), 'wx'); break; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      const age = Date.now() - (await stat(lockPath(root)).then(s => s.mtimeMs, () => Date.now()));
      if (age > waitMs) { await rm(lockPath(root), { force: true }); continue; }
      const other = await readInfo(root);
      if (fits(other) && await answers(other)) return { server: other, started: false };
      await new Promise(done => setTimeout(done, 250));
    }
  }
  try {
    const again = await readInfo(root);
    if (fits(again) && await answers(again)) return { server: again, started: false };
    // a kept server for another build or address of this project goes: one per project, never piling up
    if (again && alive(again.pid)) { try { process.kill(again.pid, 'SIGTERM'); } catch { /* gone already */ } }
    await rm(infoPath(root), { force: true });
    const log = openSync(logPath(root), 'a');
    const child = spawn(process.execPath, [fileURLToPath(new URL('./page-server-main.js', import.meta.url)), root, origin], { detached: true, stdio: ['ignore', log, log], env: process.env });
    closeSync(log);
    let exited: number | null | undefined;
    child.once('exit', code => { exited = code; });
    child.unref();
    for (const until = Date.now() + waitMs; Date.now() < until; await new Promise(done => setTimeout(done, 200))) {
      if (exited !== undefined) {
        const tail = (await readFile(logPath(root), 'utf8').catch(() => '')).trim().split('\n').slice(-5).join('\n');
        throw new Error(`Plumber's page server stopped while it started (exit ${exited}).${tail ? `\n${tail}` : ''}`);
      }
      const info = await readInfo(root);
      if (info?.pid === child.pid && fits(info)) return { server: info, started: true };
    }
    try { process.kill(child.pid!, 'SIGTERM'); } catch { /* gone already */ }
    throw new Error(`Plumber's page server didn't start within ${Math.round(waitMs / 1000)} s; its log is ${logPath(root)}.`);
  } finally { await lock.close(); await rm(lockPath(root), { force: true }); }
}

/** Runs in the kept server's own process (page-server-main.ts): serve, say where, leave when no check has used it. */
export async function runKeptServer(root: string, origin: string): Promise<void> {
  process.stderr.write(`${new Date().toISOString()} page server ${process.pid} starting for ${origin}\n`);
  const { serve } = await import('./session/server.js');
  const daemon = await serve({ root, overlay: true, origin, port: 0, page: true, pageFirst: true });
  let last = Date.now();
  daemon.server.on('request', () => { last = Date.now(); });
  const info: KeptServer = { pid: process.pid, port: daemon.info.port, token: daemon.info.token, root, origin, build: buildId() };
  const { atomicWrite } = await import('./atomic-write.js');
  await atomicWrite(infoPath(root), JSON.stringify(info) + '\n', { mode: 0o600 });
  let leaving = false;
  const leave = async () => {
    if (leaving) return; leaving = true; clearInterval(idle);
    process.stderr.write(`${new Date().toISOString()} page server ${process.pid} leaving\n`);
    try { const now = await readInfo(root); if (now?.pid === process.pid) await rm(infoPath(root), { force: true }); } catch { /* best effort */ }
    await daemon.close().catch(() => {}); process.exit(0);
  };
  const keep = keepFor();
  const idle = setInterval(() => { if (Date.now() - last > keep) void leave(); }, Math.min(10_000, Math.max(1000, keep / 4)));
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.on(signal, () => void leave());
}
