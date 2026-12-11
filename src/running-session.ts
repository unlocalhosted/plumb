import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { UsageError, type ErrorCode } from './errors.js';
import type { Session } from './session/index.js';

/** What `plumber fix` asks of a session: the same five questions, from its own session or from one already running. */
export type FixSession = Pick<Session, 'report' | 'edits' | 'apply' | 'swap' | 'styledWrite' | 'classSite' | 'close'>;

/**
 * A plumber already running for this project, asked over HTTP. A session of its own reads the whole project before it
 * can answer (43-45 s on Twenty and cal.com, 2026-12-01); the dev server's plumber, or the page check's kept server,
 * already holds it, and a write it makes reaches the page as a hot update at once.
 */
class RunningSession implements FixSession {
  constructor(private readonly base: string, private readonly token: string | undefined) {}
  private async call<T>(method: string, params: Record<string, unknown>, post = false): Promise<T> {
    const url = new URL(`__plumb/${method}`, this.base);
    if (!post) for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    // a server with a token checks only the token; one without needs the request's origin to be its own
    const headers: Record<string, string> = this.token ? { 'x-plumb-token': this.token } : { origin: new URL(this.base).origin };
    // a write says when this command stops waiting, and the server writes nothing after it: a fix reported as failed
    // never lands later. Under fetch's own 300s wait for an answer, which ended rc.11's fixes as a bare "fetch failed".
    const wait = 240_000;
    // the server stops starting writes 30s before this command stops waiting: a write that began in time has room to
    // finish and answer (a busy project's re-read after the write can take seconds)
    if (post) Object.assign(headers, { 'content-type': 'application/json', 'idempotency-key': randomUUID(), 'x-plumb-deadline': String(Date.now() + wait - 30_000) });
    let response: Response;
    try { response = await fetch(url, { method: post ? 'POST' : 'GET', headers, ...(post ? { body: JSON.stringify(params) } : {}), signal: AbortSignal.timeout(wait) }); }
    catch (error) {
      const late = (error as Error).name === 'TimeoutError';
      // out of time here proves nothing about the file: the server says "nothing was written" itself when it refuses
      throw new UsageError(late ? `Plumber in your dev server didn't answer within ${wait / 60_000} minutes.${post ? ` It writes nothing it hadn't started by ${(wait - 30_000) / 60_000} minutes; check your diff for a change it began before then.` : ''} Run it again once the dev server is idle.`
        : `Couldn't reach Plumber in your dev server at ${new URL(this.base).origin} (${(error as Error).message}).`, late ? 'timed-out' : 'busy');
    }
    const body = await response.json().catch(() => ({})) as { error?: string; code?: ErrorCode };
    if (!response.ok) throw new UsageError(body.error ?? `Plumber's server answered ${response.status}.`, body.code);
    return body as T;
  }
  report(...args: Parameters<Session['report']>) { return this.call('report', { ...args[0] }) as ReturnType<Session['report']>; }
  edits(...[file, line, column]: Parameters<Session['edits']>) { return this.call('edits', { file, line, column }) as ReturnType<Session['edits']>; }
  apply(...[options]: Parameters<Session['apply']>) { return this.call('apply', { ...options }, true) as ReturnType<Session['apply']>; }
  swap(...[options]: Parameters<Session['swap']>) { return this.call('swap', { ...options }, true) as ReturnType<Session['swap']>; }
  styledWrite(...[options]: Parameters<Session['styledWrite']>) { return this.call('styled', { ...options }, true) as ReturnType<Session['styledWrite']>; }
  classSite(...[file, line, column, classes, chain]: Parameters<Session['classSite']>) { return this.call('class-site', { file, line, column, classes, ...(chain?.length ? { chain } : {}) }) as ReturnType<Session['classSite']>; }
  async close(): Promise<void> { /* it is the dev server's, or the page check's: it stays */ }
}

/** Ready and serving this project: its health says so, asked with its token. */
async function serves(base: string, token: string | undefined, root: string): Promise<boolean> {
  try {
    const reply = await fetch(new URL('__plumb/health', base), { headers: token ? { 'x-plumb-token': token } : {}, signal: AbortSignal.timeout(3000) });
    const health = await reply.json() as { status?: string; root?: string };
    return reply.ok && health.status === 'ready' && typeof health.root === 'string' && resolve(health.root) === resolve(root);
  } catch { return false; }
}

/**
 * The plumber already running for this project, if one answers: the page check's kept server, then the dev server of a
 * page the last check read (its page carries the token the overlay uses, as the browser sees it). None: undefined, and
 * the caller reads the project itself.
 */
export async function runningSession(root: string, pages: readonly (string | undefined)[] = []): Promise<FixSession | undefined> {
  const { keptRunning } = await import('./page-server.js');
  const kept = await keptRunning(root);
  if (kept && await serves(`http://127.0.0.1:${kept.port}/`, kept.token, root)) return new RunningSession(`http://127.0.0.1:${kept.port}/`, kept.token);
  for (const origin of new Set(pages.flatMap(page => { try { return page ? [new URL(page).origin] : []; } catch { return []; } }))) {
    if (!/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)) continue; // only this machine's own servers
    let token: string | undefined;
    try { token = /data-plumb-token="([^"]+)"/.exec(await (await fetch(`${origin}/`, { signal: AbortSignal.timeout(15_000) })).text())?.[1]; } catch { continue; }
    if (await serves(`${origin}/`, token, root)) return new RunningSession(`${origin}/`, token);
  }
  return undefined;
}
