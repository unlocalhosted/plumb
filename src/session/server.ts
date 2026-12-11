import type { Runtime, ReadinessOptions } from '../readiness/index.js';
import { statePath, stateDirectory } from '../paths.js';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { Session, writeDeadline } from './index.js';
import type { ReadArgs, ReadMethod, SessionOptions } from './index.js';
import { faultEndpoints, faultSink } from '../fault-sink.js';
import { answersSerialized, isEndpoint, isRpcMethod, isWriteEndpoint, tracedWrites, verbOf } from './methods.js';
import type { CheckOptions } from '../index.js';
import { BusyError, errorCode, errorDiagnostic, errorMessage, UsageError } from '../errors.js';
import type { ErrorCode } from '../errors.js';
import { validateRequest } from './schema.js';
import { judgePairs } from '../meaning.js';
import { isIP } from 'node:net';
import { isOverlayModule, overlayClient } from '../hosts/client.js';

import { atomicWrite } from '../atomic-write.js';
import { pageShell } from '../project-page/shell.js';
import { readDiscovery } from './discovery.js';
import { runnerOf } from '../runner.js';
import type { ServeInfo } from './discovery.js';
// What /__plumb/system says to a browser: what this address is, and how the page it feeds is opened.
// The commands are written the way this project runs them: a bare `npx plumber` fetches an unrelated npm package.
const systemPage = (runner: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>React Plumber · your design system</title>
<style>:root{color-scheme:light dark}body{margin:0;font:16px/1.55 system-ui,sans-serif;background:Canvas;color:CanvasText}
main{max-width:34rem;margin:12vh auto;padding:0 20px}h1{font-size:1.5rem;line-height:1.25;margin:0 0 .75rem}
p{margin:.5rem 0}code{font:.95em ui-monospace,monospace;padding:.15em .4em;border-radius:6px;background:color-mix(in srgb,CanvasText 8%,Canvas)}</style></head>
<body><main><h1>This is React Plumber's reading of your design system.</h1>
<p>It is the data behind the project page, which shows your spacing, colours, text and corners and helps you set your rules.</p>
<p>That page is still being finished. To open it now, run this in your app's folder:</p>
<p><code>PLUMBER_ONBOARDING=1 ${runner} plumber</code></p>
<p>To read the same findings in your terminal, run <code>${runner} plumber check</code>.</p></main></body></html>`;

export type { ServeInfo } from './discovery.js';
export interface HandlerOptions {
  readiness?: Runtime;
  /** Host root remains available when analysis startup fails. */
  readinessProject?: Pick<ReadinessOptions, 'root' | 'config' | 'rootOverride'>;
  token?: string; prefix?: string;
  /** Absolute directory the host serves browser source paths from. */ servedRoot?: string;
  /** Additional trusted Host authorities, including port when present. */ allowedHosts?: string[];
  /** Serve the public overlay module alongside the authenticated API. */ client?: boolean;
  /** Exact browser origin allowed to use token-authenticated routes and CORS. */ origin?: string;
  /** The source files the host has served the browser so far (Vite's module graph): what the open pages use, for a
   * page-first session's working set (engine.ts focusOn). */ servedFiles?: () => string[];
}
export interface WebHandlerOptions extends HandlerOptions {
  /** Trusted socket peer from the hosting framework. Omit when using token authentication. */
  peerAddress?: string | ((request: Request) => string | undefined);
}
export const tokenHeader = 'x-plumb-token';
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
function text(params: Record<string, unknown>, name: string, optional = false): string | undefined {
  const value = params[name];
  if (value === undefined && optional) return;
  if (typeof value !== 'string' || (!optional && !value.trim())) throw new UsageError(`${name} must be a non-empty string.`);
  return value;
}
function position(params: Record<string, unknown>, name: string, optional = false): number | undefined {
  const value = params[name];
  if (value === undefined && optional) return;
  const n = typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1) throw new UsageError(`${name} must be a positive integer.`);
  return n;
}
export async function dispatch(session: Session, method: string, raw: unknown = {}, options: Pick<HandlerOptions, 'servedRoot' | 'readiness' | 'readinessProject' | 'servedFiles'> = {}): Promise<unknown> {
  return dispatchRequest(session, method, raw, options, false);
}
// A write may carry an idempotency key in the Idempotency-Key header: a retry after a dropped response (the same key,
// the same body) returns the first answer, success or refusal, and never applies twice. A different body under a used
// key is refused. The last 256 keys per session are kept; the overlay sends a fresh key for every write. The header,
// not the body: `key` in a body is the endpoint's own (set's prop key), and means what it always meant.
export const idempotencyHeader = 'idempotency-key';
const answered = new WeakMap<Session, Map<string, { body: string; result: Promise<unknown> }>>();
function idempotent(session: Session, method: string, params: Record<string, unknown>, key: string, run: () => Promise<unknown>): Promise<unknown> {
  if (!key.trim() || key.length > 128) throw new UsageError('Idempotency-Key must be at most 128 characters.');
  let keys = answered.get(session);
  if (!keys) { keys = new Map(); answered.set(session, keys); }
  const body = JSON.stringify([method, params]);
  const seen = keys.get(key);
  if (seen) {
    if (seen.body !== body) throw new UsageError('That key was already used for a different write. Send a new key.');
    return seen.result;
  }
  const result = run();
  keys.set(key, { body, result });
  // a refusal for want of time or room is not an answer to keep: the same write sent again, once the server is idle,
  // is tried again (neon's review of 6230b36d)
  result.catch(error => { if (error instanceof BusyError || error instanceof UsageError && error.code === 'timed-out') keys!.delete(key); });
  if (keys.size > 256) keys.delete(keys.keys().next().value!);
  return result;
}
// The writes a request's `trace` tag follows (engine traced): every change they record carries its group and meta (methods.ts).
function tracing(session: Session, tag: unknown): Session {
  if (tag !== undefined && !object(tag)) throw new UsageError('trace must be an object: { group, meta }.');
  return new Proxy(session, { get(target, key) {
    if (typeof key === 'string' && tracedWrites.has(key)) return (...args: unknown[]) => target.traced(tag as Parameters<Session['traced']>[0], key, args);
    const value = Reflect.get(target, key, target) as unknown;
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
  } });
}
/** The usages above an element, nearest first (class-site's chain): [{ file, line, column }], as JSON in a query or a list in a body. */
function chainOf(value: unknown): { file: string; line: number; column: number }[] {
  let chain = value;
  if (typeof chain === 'string') { try { chain = JSON.parse(chain); } catch { throw new UsageError('chain must be a JSON list of { file, line, column }.'); } }
  if (chain !== undefined && !Array.isArray(chain)) throw new UsageError('chain must be a list of { file, line, column }.');
  return ((chain ?? []) as unknown[]).map(link => { if (!object(link)) throw new UsageError('chain must be a list of { file, line, column }.'); return { file: text(link, 'file')!, line: position(link, 'line')!, column: position(link, 'column')! }; });
}
/** A swap's pinned string (`at`) and, when it was reached through the element's usages, the element and chain it was asked with (`of`). */
function pinOf(edit: Record<string, unknown>): { at?: { line: number; column: number }; of?: { file: string; line: number; column: number; chain: { file: string; line: number; column: number }[] } } {
  const at = edit?.at, of = edit?.of;
  if (of !== undefined && !object(of)) throw new UsageError('of is { file, line, column, chain }.');
  return { ...(object(at) ? { at: { line: Number(at.line), column: Number(at.column) } } : {}),
    ...(object(of) ? { of: { file: text(of, 'file')!, line: position(of, 'line')!, column: position(of, 'column')!, chain: chainOf(of.chain) } } : {}) };
}
async function dispatchRequest(session: Session, method: string, raw: unknown, options: Pick<HandlerOptions, 'servedRoot' | 'readiness' | 'readinessProject' | 'servedFiles'>, json: boolean, idempotencyKey?: string): Promise<unknown> {
  // the endpoint's shape first (schema.ts): a malformed request is refused with `bad-request` before any handler runs
  const params = validateRequest(method, raw);
  if (idempotencyKey !== undefined && isWriteEndpoint(method)) return idempotent(session, method, params, idempotencyKey, () => dispatchOnce(session, method, params, options, json));
  return dispatchOnce(session, method, params, options, json);
}

// one census at a time for the whole server: the overlay starts it and asks how far it has got
interface CensusRun { running: boolean; read: number; route: string | null; routes: number; elements: number; left: number; error: string | null }
let censusRun: CensusRun | null = null;

async function dispatchOnce(session: Session, method: string, params: Record<string, unknown>, options: Pick<HandlerOptions, 'servedRoot' | 'readiness' | 'readinessProject' | 'servedFiles'>, json: boolean): Promise<unknown> {
  // one request, one group: every write it makes is traced, under the caller's tag when it sends one
  // the session under the request's tracing (a new wrapper per request): what is kept for a session is kept on it
  const base = session;
  session = tracing(session, params.trace);
  const read = <M extends ReadMethod>(method: M, args: ReadArgs<M>): Promise<unknown> =>
    json ? session.readJSON(method, args) : Reflect.apply(session[method], session, args);
  if (method === 'readiness' || method === 'readiness/fix') {
    const ask = async () => dispatchReadiness({
      root: session.root, ...(session.config === undefined ? {} : { config: session.config }),
      ...(options.readinessProject?.rootOverride ? { rootOverride: true } : {}),
      ...(options.readiness === undefined ? {} : { runtime: options.readiness }), report: () => session.setupReport(), // the theme's rows: a page-first session's working set is enough
      known: () => session.knownFiles(),
      ...(params.stamps === '0' || params.stamps === '1' ? { observed: { stamps: params.stamps === '1' } } : {}),
      sourceEvidence: async () => (await session.health()).outsideSource ?? [],
      ...(method === 'readiness' ? await readinessMemo(base).then(memo => memo ? { memo } : {}) : {}),
    }, method, params);
    // a setup fix changes the answer: the panel reads it again right after, and must see the new one
    if (method === 'readiness/fix') { readinessKept.delete(base); readinessMemos.delete(base); return ask(); }
    return keptReadiness(base, String(params.stamps ?? ''), ask);
  }
  if (method === 'report') {
    const options: Pick<CheckOptions, 'base' | 'changed' | 'strictLedger' | 'verbose' | 'ledger'> = {};
    if (params.base !== undefined) options.base = text(params, 'base')!;
    for (const key of ['changed', 'strictLedger', 'verbose', 'ledger'] as const) if (params[key] !== undefined) {
      const value = params[key];
      if (typeof value !== 'boolean') throw new UsageError(`${key} must be a boolean.`);
      options[key] = value;
    }
    return read('report', [options]);
  }
  const siteArgs = (p: Record<string, unknown>) => [text(p, 'file')!, position(p, 'line')!, position(p, 'column', true)] as const;
  const resolveArgs = (p: Record<string, unknown>) => [text(p, 'source')!, position(p, 'line', true), position(p, 'column', true), { ...(options.servedRoot === undefined ? {} : { servedRoot: options.servedRoot }), ...(p.tag === undefined ? {} : { tag: text(p, 'tag')! }), component: p.component === '1', ...(p.hash === undefined ? {} : { hash: text(p, 'hash')! }), snapshot: p.snapshot === '1', owner: p.owner === '1', stamp: p.stamp === '1' }] as const;
  if (method === 'site') return read('site', [...siteArgs(params)]);
  // Several resolve, site, structure, classes and index questions, answered in one read: the overlay's blueprint asks about a view at once.
  if (method === 'batch') {
    if (!Array.isArray(params.calls) || !params.calls.length || params.calls.length > 256) throw new UsageError('calls must be an array of 1 to 256 calls.');
    const calls = params.calls.map(call => {
      if (!object(call) || !object(call.params)) throw new UsageError('Each call needs a method and params.');
      if (call.method === 'site') return { method: 'site' as const, args: [...siteArgs(call.params)] as [string, number, number | undefined] };
      if (call.method === 'resolve') return { method: 'resolveSource' as const, args: [...resolveArgs(call.params)] as [string, number | undefined, number | undefined, Record<string, unknown>] };
      if (call.method === 'structure') return { method: 'structure' as const, args: [text(call.params, 'file')!, position(call.params, 'line')!, position(call.params, 'column')!] as [string, number, number] };
      // a file's JSX index (locate's usage answers): a page's files asked together, not one round trip each
      if (call.method === 'index') return { method: 'sourceIndex' as const, args: [text(call.params, 'source')!, { ...(options.servedRoot === undefined ? {} : { servedRoot: options.servedRoot }) }] as [string, { servedRoot?: string }] };
      // the trace of classes built in code: asked by the elements of a wave together, not one round trip each
      if (call.method === 'classes') {
        if (typeof call.params.classes !== 'string') throw new UsageError('classes must be a string.');
        return { method: 'classes' as const, args: [text(call.params, 'file')!, position(call.params, 'line')!, position(call.params, 'column')!, call.params.classes] as [string, number, number, string] };
      }
      throw new UsageError('A batched call must be resolve, site, structure, classes or index.');
    });
    // PLUMBER_TIME=1: what each batch held, by method (a read's round trips, and which questions keep them coming)
    if (timing) { const by: Record<string, number> = {}; for (const call of calls) by[call.method] = (by[call.method] ?? 0) + 1; process.stderr.write(`time batch ${Object.entries(by).map(([k, n]) => `${k}:${n}`).join(' ')} @${(performance.now() / 1000).toFixed(2)}\n`); }
    return read('many', [calls as Parameters<Session['many']>[0]]);
  }
  if (method === 'classes') {
    if (typeof params.classes !== 'string') throw new UsageError('classes must be a string.');
    return read('classes', [text(params, 'file')!, position(params, 'line')!, position(params, 'column')!, params.classes]);
  }
  if (method === 'resolve') return read('resolveSource', [...resolveArgs(params)]);
  if (method === 'index') return read('sourceIndex', [text(params, 'source')!, { ...(options.servedRoot === undefined ? {} : { servedRoot: options.servedRoot }) }]);
  if (method === 'states') return read('states', [text(params, 'source')!, { ...(options.servedRoot === undefined ? {} : { servedRoot: options.servedRoot }) }]);
  if (method === 'text') return read('text', [text(params, 'file')!, position(params, 'line')!, position(params, 'column')!]);
  if (method === 'text-at') return read('textAt', [text(params, 'file')!, position(params, 'line')!, position(params, 'column')!, text(params, 'text')!, text(params, 'owners', true)]);
  if (method === 'edits') return read('edits', [text(params, 'file')!, position(params, 'line')!, position(params, 'column', true)]);
  if (method === 'apply-text-at') return session.applyTextAt(params as unknown as Parameters<Session['applyTextAt']>[0]);
  if (method === 'apply-text') return session.applyText(params as unknown as Parameters<Session['applyText']>[0]);
  if (method === 'props') {
    // the page's computed values for what nothing sets, as JSON in the query or an object in a body
    let computed = (params as { computed?: unknown }).computed;
    if (typeof computed === 'string') { try { computed = JSON.parse(computed); } catch { throw new UsageError('computed must be a JSON object.'); } }
    return session.props(text(params, 'file')!, position(params, 'line')!, position(params, 'column')!, ...(object(computed) ? [computed as Record<string, string>] : []));
  }
  if (method === 'recipes') return session.recipes(text(params, 'file')!, position(params, 'line')!, position(params, 'column')!, chainOf(params.chain));
  if (method === 'recipes/preview' || method === 'recipes/apply') {
    const body = { ...params, file: text(params, 'file')!, line: position(params, 'line')!, column: position(params, 'column')!, chain: chainOf(params.chain) } as Parameters<Session['recipesPreview']>[0];
    return method === 'recipes/preview' ? session.recipesPreview(body) : session.recipesApply(body);
  }
  if (method === 'swaps') {
    const edits = (params as { edits?: unknown }).edits;
    if (!Array.isArray(edits)) throw new UsageError('Swaps requires edits.');
    return session.swaps({ file: text(params, 'file')!, hash: text(params, 'hash')!, edits: edits.map((e: Record<string, unknown>) => ({ line: Number(e?.line), column: Number(e?.column), from: typeof e?.from === 'string' ? e.from : '', to: typeof e?.to === 'string' ? e.to : '', ...pinOf(e) })) });
  }
  if (method === 'class-site') return read('classSite', [text(params, 'file')!, position(params, 'line')!, position(params, 'column')!, text(params, 'classes', true), chainOf(params.chain)]);
  if (method === 'structure') return read('structure', [text(params, 'file')!, position(params, 'line')!, position(params, 'column')!]);
  if (method === 'prop') {
    // a JSON body carries the value as itself; a query carries it as JSON text
    let value: unknown = params.value;
    if (typeof value === 'string' && /^(?:-?\d|true$|false$|")/.test(value)) { try { value = JSON.parse(value); } catch { /* a plain string */ } }
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') throw new UsageError('value must be a JSON string, number or boolean.');
    return session.propEdit({ file: text(params, 'file')!, hash: text(params, 'hash')!, line: position(params, 'line')!, column: position(params, 'column')!, name: text(params, 'name')!, value });
  }
  if (method === 'setup') {
    const decisions = (params as { decisions?: unknown }).decisions;
    if (!object(decisions)) throw new UsageError('decisions must be { family: { from: [...] } }.');
    for (const [family, source] of Object.entries(decisions)) {
      const from = (source as { from?: unknown })?.from;
      if (!Array.isArray(from) || !from.length || from.some(f => typeof f !== 'string' || !/^(?:css|theme):/.test(f))) throw new UsageError(`decisions.${family}.from must list css: or theme: sources.`);
    }
    const { initProject } = await import('../adoption/init.js');
    const lines: string[] = [];
    const done = await initProject(session.root, { unattended: true, quiet: true, decisions: decisions as never, ...(session.config === undefined ? {} : { config: session.config }) }, (text) => lines.push(text));
    await session.refresh?.();
    // what was already wrong in the code, remembered so only new problems are flagged (the accepted tokens aren't counted)
    return { message: done.message, recorded: done.entries.filter(entry => entry.kind === 'debt').length };
  }
  if (method === 'system-apply') {
    const files = (params as { files?: unknown }).files;
    if (!Array.isArray(files)) throw new UsageError('files must be a list of { file, set, add }.');
    return session.systemApply({ files: files.map(f => ({ file: text(f, 'file')!, set: Array.isArray((f as { set?: unknown }).set) ? (f as { set: { name: string; value: string }[] }).set : [], add: Array.isArray((f as { add?: unknown }).add) ? (f as { add: { after: string; name: string; value: string }[] }).add : [] })),
      ...(typeof params.label === 'string' ? { label: params.label } : {}) });
  }
  if (method === 'token') {
    const then = (params as { then?: unknown }).then;
    if (then !== undefined && !object(then)) throw new UsageError('then must be a swap: { file, hash, line, column, from, to }.');
    return session.token({ file: text(params, 'file')!, hash: text(params, 'hash')!, name: text(params, 'name')!, value: text(params, 'value')!, ...(params.why === undefined ? {} : { why: text(params, 'why')! }),
      ...(then ? { then: { file: text(then, 'file')!, hash: text(then, 'hash')!, line: position(then, 'line')!, column: position(then, 'column')!, from: text(then, 'from', true) ?? '', to: text(then, 'to')! } } : {}) });
  }
  if (method === 'swap') return session.swap({ file: text(params, 'file')!, hash: text(params, 'hash')!, line: position(params, 'line')!, column: position(params, 'column')!, from: text(params, 'from', true) ?? '', to: text(params, 'to')!, ...pinOf(params), ...(text(params, 'surface', true) ? { surface: text(params, 'surface', true)! } : {}) });
  if (method === 'styled') return session.styledWrite({ file: text(params, 'file')!, hash: text(params, 'hash')!, line: position(params, 'line')!, column: position(params, 'column')!, to: text(params, 'to')!, ...(text(params, 'surface', true) ? { surface: text(params, 'surface', true)! } : {}) });
  if (method === 'style-properties') return read('styleProperties', []);
  if (method === 'style-place') return session.stylePlace({ prop: text(params, 'prop')!, evidence: (params as { evidence: Parameters<Session['stylePlace']>[0]['evidence'] }).evidence });
  if (method === 'style') return session.styleWrite({ changes: (params as { changes: Parameters<Session['styleWrite']>[0]['changes'] }).changes });
  if (method === 'set') return session.set({ file: text(params, 'file')!, hash: text(params, 'hash')!, line: position(params, 'line')!, column: position(params, 'column')!, key: text(params, 'key')!, token: text(params, 'token')!, ...(object(params.at) ? { at: { line: Number(params.at.line), column: Number(params.at.column) } } : {}) });
  if (method === 'system') {
    const body = params as { files?: unknown; census?: unknown; scope?: unknown; exclude?: unknown; roles?: unknown };
    const system: NonNullable<Parameters<Session['system']>[0]> = {};
    if (Array.isArray(body.files)) system.files = body.files.map(String);
    if (Array.isArray(body.census)) system.census = body.census as NonNullable<typeof system.census>;
    if (body.scope !== undefined) system.scope = body.scope as NonNullable<typeof system.scope>;
    if (typeof (body as { route?: unknown }).route === 'string') system.route = (body as { route: string }).route;
    if (Array.isArray(body.exclude)) system.exclude = body.exclude.map(String);
    if (object(body.roles)) system.roles = body.roles as NonNullable<typeof system.roles>;
    return session.system(system);
  }
  // what the open page uses, before its questions: the host's served files, the module addresses the page loaded and the
  // files its stamps name (engine.ts focusOn)
  if (method === 'focus') {
    const list = (key: string) => { const value = (params as Record<string, unknown>)[key]; return Array.isArray(value) ? value.map(item => String(item)) : []; };
    const served = options.servedFiles?.() ?? [];
    const fromUrls = list('urls').flatMap(url => { try { const path = decodeURIComponent(new URL(url).pathname); return path.startsWith('/@fs/') ? [path.slice(4)] : options.servedRoot ? [join(options.servedRoot, path)] : []; } catch { return []; } });
    return session.focusOn([...served, ...fromUrls], list('sources'), options.servedRoot);
  }
  if (method === 'places') {
    const files = (params as { files?: unknown }).files;
    if (!Array.isArray(files)) throw new UsageError('places is { files: [path…] }.');
    return session.places(files.map(file => String(file)));
  }
  if (method === 'page') {
    const items = (params as { items?: unknown }).items;
    if (!Array.isArray(items)) throw new UsageError('A page is { items: [{ stamp, tag, classes? }] }.');
    return session.page(items.map((item: Record<string, unknown>) => ({ stamp: text(item, 'stamp')!, tag: text(item, 'tag')!, ...(item?.classes === undefined ? {} : { classes: text(item, 'classes', true) ?? '' }) })));
  }
  if (method === 'rename') {
    const map = (params as { map?: unknown }).map;
    if (!object(map)) throw new UsageError('A rename is { map: { old: new } }.');
    return session.rename({ map: Object.fromEntries(Object.entries(map).map(([k, v]) => [k, String(v)])) });
  }
  if (method === 'apply-all') {
    const cause = (item: Record<string, unknown>) => { const c = item.cause as Record<string, unknown>; return { cause: { rule: text(c, 'rule')!, text: text(c, 'text')!, choice: text(c, 'choice')! }, ...(item.file === undefined ? {} : { file: text(item, 'file')! }) }; };
    const body = params as { tokens?: unknown; css?: unknown; swaps?: unknown; accepts?: unknown };
    const list = (value: unknown) => Array.isArray(value) ? value as Record<string, unknown>[] : [];
    if (![body.tokens, body.css, body.swaps, body.accepts].some(Array.isArray)) throw new UsageError('Apply needs tokens, css, swaps or accepts.');
    return session.applyAll({
      tokens: list(body.tokens).map(t => ({ file: text(t, 'file')!, hash: text(t, 'hash')!, name: text(t, 'name')!, value: text(t, 'value')!, ...(t.why === undefined ? {} : { why: text(t, 'why')! }), ...(object(t.then) && object(t.then.cause) ? { then: cause(t.then) } : object(t.then) && Array.isArray(t.then.swaps) ? { then: { swaps: list(t.then.swaps).map(s => ({ file: text(s, 'file')!, hash: text(s, 'hash')!, edits: list(s.edits).map(e => ({ line: Number(e?.line), column: Number(e?.column), from: typeof e?.from === 'string' ? e.from : '', to: typeof e?.to === 'string' ? e.to : '' })) })) } } : {}) })),
      css: list(body.css).map(c => ({ file: text(c, 'file')!, hash: text(c, 'hash')!, css: text(c, 'css')! })),
      swaps: list(body.swaps).map(s => object(s.cause) ? cause(s) : ({ file: text(s, 'file')!, hash: text(s, 'hash')!, edits: list(s.edits).map(e => ({ line: Number(e?.line), column: Number(e?.column), from: typeof e?.from === 'string' ? e.from : '', to: typeof e?.to === 'string' ? e.to : '' })) })),
      accepts: list(body.accepts).map(a => ({ rule: text(a, 'rule')!, why: text(a, 'why')!, sites: list(a.sites).map(st => ({ file: typeof st?.file === 'string' ? st.file : '', line: Number(st?.line), column: Number(st?.column), text: typeof st?.text === 'string' ? st.text : '' })) })),
    });
  }
  if (method === 'accept') {
    const sites = (params as { sites?: unknown }).sites;
    if (!Array.isArray(sites)) throw new UsageError('Accept requires sites.');
    return session.accept({ rule: text(params, 'rule')!, why: text(params, 'why')!, sites: sites.map((s: Record<string, unknown>) => ({ file: typeof s?.file === 'string' ? s.file : '', line: Number(s?.line), column: Number(s?.column), text: typeof s?.text === 'string' ? s.text : '' })) });
  }
  if (method === 'undo') return session.undo(text(params, 'id')!);
  if (method === 'history') return session.history();
  if (method === 'trace') return session.trace(text(params, 'group', true));
  if (method === 'rhythm') return session.rhythm();
  if (method === 'palette') return session.palette();
  if (method === 'dark-roles') return session.darkRoles();
  if (method === 'dark-roles-apply') return session.darkRolesApply();
  if (method === 'icons') return session.icons();
  if (method === 'undo-change') return session.undoChange(text(params, 'id')!);
  if (method === 'undo-group') return session.undoGroup(text(params, 'group')!);
  if (method === 'undo-changes') {
    if (!Array.isArray(params.ids) || !params.ids.length || params.ids.length > 500 || params.ids.some(id => typeof id !== 'string' || !id.trim())) throw new UsageError('ids must be a list of 1 to 500 change ids.');
    return session.undoChanges(params.ids as string[]);
  }
  if (method === 'apply') {
    if (!Array.isArray(params.edits) || !params.edits.length || params.edits.some(edit => !object(edit) || typeof edit.id !== 'string' || !edit.id.trim())) throw new UsageError('edits must be a non-empty array of edit ids.');
    return session.apply({ file: text(params, 'file')!, hash: text(params, 'hash')!, edits: params.edits.map(edit => ({ id: edit.id as string })) });
  }
  if (method === 'why') return read('why', [text(params, 'file')!, position(params, 'line')!]);
  if (method === 'decisions') return read('decisions', []);
  if (method === 'spec') return read('spec', []);
  if (method === 'causes') return session.causes();
  if (method === 'meaning') {
    const pairs = params.pairs;
    if (!Array.isArray(pairs) || pairs.length > 64 || pairs.some(p => !object(p) || typeof p.heading !== 'string' || typeof p.line !== 'string' || p.heading.length > 200 || p.line.length > 400))
      throw new UsageError('pairs must be a list of up to 64 { heading, line } strings.');
    return judgePairs(pairs as { heading: string; line: string }[]);
  }
  if (method === 'census') {
    const url = text(params, 'url');
    try { if (!/^https?:$/.test(new URL(url!).protocol)) throw new Error(); } catch { throw new UsageError('url must be the dev server address, like http://localhost:5173/.'); }
    if (censusRun?.running) return censusRun;
    const run: CensusRun = { running: true, read: 0, route: null, routes: 0, elements: 0, left: 0, error: null };
    censusRun = run;
    void import('../census.js').then(({ takeCensus }) => takeCensus({ url: url!, root: session.root, max: 60, onRoute: (route, read) => { run.route = route; run.read = read; } }))
      .then((c) => { run.routes = c.routes.length; run.elements = c.entries.length; run.left = c.left; }, (error) => { run.error = error instanceof Error ? error.message : String(error); })
      .finally(() => { run.running = false; });
    return run;
  }
  if (method === 'census-status') return censusRun ?? { running: false, read: 0, route: null, routes: 0, elements: 0, left: 0, error: null };
  if (method === 'system-page') return session.projectSystem();
  if (method === 'health') return session.health();
  if (method === 'refresh') return session.refresh();
  if (method === 'heal') return session.healNow();
  if (method === 'note') return (await import('../notes.js')).addNote(session.root, params);
  if (method === 'try') {
    if (typeof params.code !== 'string') throw new UsageError('code must be a string.');
    const lang = text(params, 'lang', true), as = text(params, 'as', true);
    if (lang !== undefined && lang !== 'tsx' && lang !== 'css') throw new UsageError('lang must be tsx or css.');
    if (as !== undefined && !as.trim()) throw new UsageError('as must be a non-empty source path.');
    if (params.verbose !== undefined && typeof params.verbose !== 'boolean') throw new UsageError('verbose must be a boolean.');
    return session.try(params.code, { ...(lang === undefined ? {} : { lang }), ...(as === undefined ? {} : { as }), ...(params.verbose === undefined ? {} : { verbose: params.verbose as boolean }) });
  }
  throw new UsageError(`Unknown method: ${method}.`);
}

// The dock's readiness answer, kept per session. Its answer lists every source file twice and reads the report: 22-24 s
// on Twenty, and the dock asked it on every page load, holding the page's own questions behind it (2026-12-01). It is
// reused only while nothing it reads has changed: the session's revision (its source files) and the setup files
// (setupPrint), and only for a session that watches, whose revision moves with every edit. Anything else asks afresh
// and waits, so an answer is never older than the project it describes.
const READINESS_FRESH_MS = 5 * 60_000;
type KeptReadiness = { revision: number; setup: string; at: number; answer: Promise<unknown>; settings: number; renewing?: boolean };
// Edits that only touched scripts (a component, a hook) since an answer was made: that answer is given at once and a
// new one is made behind it, for the next ask. The rows such an edit can move are the report's counts; working them
// out again took 3.6-7.3 s of every page load after a fix on Twenty and cal.com (2026-12-02). A stylesheet, a config,
// a package or any other file waits for a fresh answer, as before.
const SCRIPT = /\.[cm]?[jt]sx?$/;
const settingsChanges = new WeakMap<object, { count: number }>();
function settingsChanged(session: Session): number {
  let seen = settingsChanges.get(session);
  if (!seen) {
    const counter = { count: 0 };
    settingsChanges.set(session, seen = counter);
    session.on('change', (paths: unknown) => { if (!Array.isArray(paths) || paths.some(path => typeof path !== 'string' || !SCRIPT.test(path))) counter.count++; });
  }
  return seen.count;
}
const readinessKept = new WeakMap<object, Map<string, KeptReadiness>>();
// the heavy reads behind an answer, shared by the asks of one revision (readiness's `memo`): the two asks of one page
// load differ only in what the page showed
const readinessMemos = new WeakMap<object, { revision: number; setup: string; memo: Map<string, Promise<unknown>> }>();
async function readinessState(session: Session): Promise<{ revision: number; setup: string } | null> {
  if (!session.watching) return null;
  return { revision: (await session.health()).revision ?? 0, setup: await setupPrint(session.root) };
}
async function readinessMemo(session: Session): Promise<Map<string, Promise<unknown>> | undefined> {
  const state = await readinessState(session);
  if (!state) return undefined;
  const kept = readinessMemos.get(session);
  if (kept?.revision === state.revision && kept.setup === state.setup) return kept.memo;
  const memo = new Map<string, Promise<unknown>>();
  readinessMemos.set(session, { ...state, memo });
  return memo;
}
// What the setup rows read besides the source files: the project's top-level files (every config, package.json, the
// lockfile), plumber's own state (the ledger) and the installed packages the rows name, by time and size. A change
// there is not in the session's revision (a config is not a source file).
const SETUP_PACKAGES = ['react', 'react-dom', 'tailwindcss', 'vite', 'next', '@unlocalhosted/react-plumber'];
async function setupPrint(root: string): Promise<string> {
  const print: string[] = [];
  for (const dir of [root, stateDirectory(root)]) {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) if (entry.isFile()) {
      const at = await stat(join(dir, entry.name)).catch(() => null);
      if (at) print.push(`${dir === root ? '' : '.state/'}${entry.name}:${at.mtimeMs}:${at.size}`);
    }
  }
  for (const name of SETUP_PACKAGES) {
    const at = await stat(join(root, 'node_modules', name, 'package.json')).catch(() => null);
    print.push(`${name}:${at ? `${at.mtimeMs}:${at.size}` : '-'}`);
  }
  return print.sort().join('\n');
}
async function keptReadiness(session: Session, key: string, ask: () => Promise<unknown>): Promise<unknown> {
  const state = await readinessState(session);
  if (!state) return ask();
  let kept = readinessKept.get(session);
  if (!kept) readinessKept.set(session, kept = new Map());
  const hit = kept.get(key), settings = settingsChanged(session);
  if (hit && hit.revision === state.revision && hit.setup === state.setup && Date.now() - hit.at <= READINESS_FRESH_MS) return hit.answer;
  if (hit && hit.setup === state.setup && hit.settings === settings && Date.now() - hit.at <= READINESS_FRESH_MS) {
    if (!hit.renewing) {
      hit.renewing = true;
      const next: KeptReadiness = { ...state, settings, at: Date.now(), answer: ask() };
      next.answer.then(() => { if (kept.get(key) === hit) kept.set(key, next); }, () => { hit.renewing = false; });
    }
    return hit.answer;
  }
  const entry: KeptReadiness = { ...state, settings, at: Date.now(), answer: ask() };
  kept.set(key, entry);
  entry.answer.catch(() => { if (kept.get(key) === entry) kept.delete(key); });
  return entry.answer;
}

async function dispatchReadiness(context: ReadinessOptions, method: string, params: Record<string, unknown>): Promise<unknown> {
  // Keep analysis modules off the existing Session host's startup/hot routes.
  const { readiness, applyReadinessFix } = await import('../readiness/index.js');
  if (method === 'readiness') return readiness(context);
  if (params.confirm !== true || params.allowDirty !== undefined && typeof params.allowDirty !== 'boolean') throw new UsageError('confirm must be true; allowDirty must be a boolean.', 'bad-request');
  return applyReadinessFix(context, { id: text(params, 'id')!, hash: text(params, 'hash')!, confirm: true,
    ...(params.allowDirty === undefined ? {} : { allowDirty: params.allowDirty as boolean }) });
}

interface TransportRequest {
  url: URL;
  method: string;
  header(name: string): string | undefined;
  peerAddress: string | undefined;
  body: AsyncIterable<Uint8Array>;
}
interface TransportResponse { status: number; headers: Record<string, string>; body: string }

function trustedOrigin(value: string): string {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash && value === value.trim()) return url.origin;
  } catch {}
  throw new UsageError('Origin must be an http or https origin without credentials, path, query or fragment.');
}

/** One route/auth/body-validation core for both transports. Undefined belongs to the host app. */
function createRoute(session: Session | Promise<Session>, options: HandlerOptions) {
  let current: Session | undefined, diagnostic: string | undefined;
  if ('then' in session) void session.then(value => { current = value; }, error => { diagnostic = errorDiagnostic(error); });
  else current = session;
  const token = options.token, prefix = options.prefix ?? '/__plumb/';
  if (!prefix.startsWith('/') || !prefix.endsWith('/') || /[?#]/.test(prefix)) throw new UsageError('Handler prefix must start and end with /.');
  if (token !== undefined && !token.trim()) throw new UsageError('Handler token must be non-empty.');
  const allowedHosts = new Set(options.allowedHosts?.map(host => host.toLowerCase()));
  const origin = options.origin === undefined ? undefined : trustedOrigin(options.origin);
  return async (request: TransportRequest): Promise<TransportResponse | undefined> => {
    const url = request.url;
    if (!url.pathname.startsWith(prefix)) return;

    const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin' };
    const respond = (status: number, value: unknown): TransportResponse => ({ status, headers, body: JSON.stringify(value) });
    const refuse = (status: number, error: string, code: ErrorCode) => respond(status, { error, code });
    // GET system is the project page's data; the POST of that name is the engine's proposal (methods.ts)
    const named = url.pathname.slice(prefix.length);
    const method = named === 'system' && request.method === 'GET' ? 'system-page' : named;
    // a person who opens this address in a browser gets a short page saying what it is, not a wall of JSON; the project
    // page and scripts ask for JSON and get it (owner, 2026-11-20, U38)
    const accept = request.header('accept') ?? '';
    if (method === 'system-page' && /text\/html/.test(accept) && !/application\/json/.test(accept)) {
      return { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body: systemPage(runnerOf(current?.root ?? process.cwd())) };
    }
    // the overlay's recorded steps (PLUMBER_SM_TRACE, hosts/client.ts), appended for `sm conform`; from this machine only
    if (method === 'sm-trace' && process.env.PLUMBER_SM_TRACE && request.method === 'POST') {
      // a host's own route (Next) hands the request on in-process, with no socket: then the Host must name this machine
      const address = request.peerAddress === undefined ? null : request.peerAddress.replace(/^::ffff:/i, '');
      const local = address === null ? /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/i.test(request.header('host') ?? '') : address === '::1' || address.startsWith('127.');
      if (!local) return refuse(403, 'Steps are taken from this machine only.', 'forbidden');
      const chunks: Buffer[] = [];
      for await (const chunk of request.body) chunks.push(Buffer.from(chunk));
      const steps = (() => { try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; } })();
      if (!Array.isArray(steps)) return refuse(400, 'Steps are a JSON array.', 'bad-request');
      await mkdir(process.env.PLUMBER_SM_TRACE, { recursive: true });
      // the test file that made the run (scripts/test.mjs sets PLUMBER_SM_TEST), so `sm affected` can pick tests by machine
      const test = process.env.PLUMBER_SM_TEST;
      const lines = steps.map((x) => JSON.stringify(test && x && typeof x === 'object' ? { ...x, test } : x));
      await appendFile(join(process.env.PLUMBER_SM_TRACE, 'runs.jsonl'), lines.join('\n') + '\n');
      return { status: 204, headers, body: '' };
    }
    const client = options.client === true && isOverlayModule(method);
    if (client) headers['Cross-Origin-Embedder-Policy'] = 'require-corp';
    // the overlay's recording of the page's answers (fault-sink.ts): answered here, never through the session's queue
    const faultVerb = faultEndpoints[method];
    const expected = faultVerb ?? verbOf(method);
    const known = client || isEndpoint(method) || faultVerb !== undefined;
    if (origin !== undefined) {
      headers.Vary = 'Origin';
      const supplied = request.header('origin');
      if (supplied !== undefined && supplied !== origin) return refuse(403, 'Origin is not allowed.', 'forbidden');
      if (supplied === origin) headers['Access-Control-Allow-Origin'] = origin;
      if (request.method === 'OPTIONS') {
        if (supplied !== origin) return refuse(403, 'Origin is not allowed.', 'forbidden');
        if (!known) return refuse(404, 'Endpoint not found.', 'not-found');
        if (request.header('access-control-request-method') !== expected) { headers.Allow = expected; return refuse(405, `Use ${expected} for this endpoint.`, 'method-not-allowed'); }
        const requested = request.header('access-control-request-headers')?.split(',').map(header => header.trim().toLowerCase()) ?? [];
        if (requested.some(header => !['content-type', tokenHeader, idempotencyHeader, 'x-plumb-deadline'].includes(header))) return refuse(403, 'Request headers are not allowed.', 'forbidden');
        headers['Access-Control-Allow-Methods'] = expected;
        headers['Access-Control-Allow-Headers'] = `Content-Type, ${tokenHeader}, Idempotency-Key, x-plumb-deadline`;
        headers['Access-Control-Max-Age'] = '600'; // one preflight per endpoint, not one per question
        return { status: 204, headers, body: '' };
      }
    }
    // Module script loads cannot supply a custom header. The module contains no secrets.
    if (token !== undefined && !client) {
      const supplied = request.header(tokenHeader);
      if (supplied === undefined || Buffer.byteLength(supplied) !== Buffer.byteLength(token) || !timingSafeEqual(Buffer.from(supplied), Buffer.from(token)))
        return refuse(401, 'A valid x-plumb-token header is required.', 'unauthorized');
    } else if (token === undefined) {
      const address = request.peerAddress ?? '', ipv4 = address.replace(/^::ffff:/i, '');
      const loopback = address === '::1' || isIP(ipv4) === 4 && ipv4.startsWith('127.');
      const host = request.header('host') ?? '';
      const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/i.test(host);
      let trusted = loopback && (localHost || allowedHosts.has(host.toLowerCase()));
      try {
        const authority = new URL(`${url.protocol}//${host}`);
        trusted &&= ['http:', 'https:'].includes(url.protocol) && !/[\s/@?#\\]/.test(host) && !authority.username && !authority.password;
        const origin = request.header('origin');
        // Every write needs browser origin proof. GETs may be used by local tools.
        if (origin !== undefined || request.method === 'POST') trusted &&= origin === authority.origin;
      } catch { trusted = false; }
      if (['cross-site', 'same-site'].includes(request.header('sec-fetch-site') ?? '')) trusted = false;
      if (!trusted) return refuse(403, 'A same-origin request from a trusted loopback host is required.', 'forbidden');
    }
    if (faultVerb !== undefined) {
      // never on a production server, whatever started it
      if (process.env.NODE_ENV === 'production') return refuse(404, 'Endpoint not found.', 'not-found');
      if (request.method !== faultVerb) { headers.Allow = faultVerb; return refuse(405, `Use ${faultVerb} for this endpoint.`, 'method-not-allowed'); }
      let params: unknown = Object.fromEntries(url.searchParams);
      if (faultVerb === 'POST') {
        let size = 0; const chunks: Buffer[] = [];
        for await (const chunk of request.body) {
          size += chunk.byteLength;
          if (size > 1024 * 1024) return refuse(400, 'Request exceeds the 1 MiB request limit.', 'bad-request');
          chunks.push(Buffer.from(chunk));
        }
        try { params = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return refuse(400, 'Request body must be valid JSON.', 'bad-request'); }
      }
      try {
        const answer = await faultSink(current?.root ?? options.readinessProject?.root ?? process.cwd(), method, params);
        return respond(answer.status, answer.body);
      } catch (error) { return refuse(500, errorMessage(error), errorCode(error)); }
    }
    try {
      if (!known && (current || method.startsWith('readiness'))) return refuse(404, 'Endpoint not found.', 'not-found');
      if (request.method !== expected) { headers.Allow = expected; return refuse(405, `Use ${expected} for this endpoint.`, 'method-not-allowed'); }
      if (client) { headers['Content-Type'] = method === 'THIRD_PARTY_NOTICES' ? 'text/plain; charset=utf-8' : method.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8'; return { status: 200, headers, body: await overlayClient(method) }; }
      if (!current && !(diagnostic !== undefined && options.readinessProject && ['readiness', 'readiness/fix'].includes(method))) {
        const state = diagnostic === undefined ? { status: 'starting' } : { status: 'failed', diagnostic };
        if (method !== 'health') headers['Retry-After'] = '1';
        return respond(method === 'health' ? 200 : 503, state);
      }
      let params: unknown = Object.fromEntries(url.searchParams);
      if (expected === 'POST') {
        let size = 0; const chunks: Buffer[] = [];
        for await (const chunk of request.body) {
          size += chunk.byteLength;
          if (size > 1024 * 1024) throw new UsageError(`${method === 'try' ? 'Snippet' : 'Request'} exceeds the 1 MiB request limit.`, 'bad-request');
          chunks.push(Buffer.from(chunk));
        }
        try { params = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new UsageError('Request body must be valid JSON.', 'bad-request'); }
      }
      const json = answersSerialized(method);
      let result: unknown;
      // a caller that stops waiting at a set time says when (the fix command): nothing is written after it
      const until = Number(request.header('x-plumb-deadline'));
      const run = () => dispatchRequest(current!, method, params, options, json, request.header(idempotencyHeader));
      if (current) result = await (Number.isFinite(until) && until > 0 ? writeDeadline.run(until, run) : run());
      else {
        const context = { ...options.readinessProject!, ...(options.readiness ? { runtime: options.readiness } : {}) };
        result = await dispatchReadiness(context, method, validateRequest(method, params));
      }
      return json ? { status: 200, headers, body: result as string } : respond(200, result);
    } catch (error) { if (error instanceof BusyError) { headers['Retry-After'] = '1'; return respond(503, { status: 'busy', code: 'busy' }); } return refuse(error instanceof UsageError ? 400 : 500, errorMessage(error), errorCode(error)); }
  };
}

/** Framework-free Node middleware. Requests outside its prefix belong to the host app. */
export function createHandler(session: Session | Promise<Session>, options: HandlerOptions = {}): (request: IncomingMessage, response: ServerResponse, next?: () => void) => void {
  const route = createRoute(session, options);
  return (request, response, next) => {
    let url: URL;
    const protocol = 'encrypted' in request.socket && request.socket.encrypted ? 'https:' : 'http:';
    try { url = new URL(request.url ?? '/', protocol + '//127.0.0.1'); url.protocol = protocol; }
    catch { response.writeHead(400); response.end(JSON.stringify({ error: 'Request URL must be valid.', code: 'bad-request' })); return; }
    const arrived = performance.now();
    void route({ url, method: request.method ?? 'GET', peerAddress: request.socket.remoteAddress,
      header: name => { const value = request.headers[name]; return typeof value === 'string' ? value : undefined; }, body: request,
    }).then(result => {
      if (!result) { if (next) next(); else { response.writeHead(404); response.end(); } return; }
      response.writeHead(result.status, result.headers); response.end(result.body);
      // PLUMBER_TIME=1: each question's time in this server, from its arrival to its answer (how a page's wait splits
      // between the server and everything before it: the browser's queue, the host's own middleware)
      if (timing) process.stderr.write(`time serve ${url.pathname.replace(/^.*\/__plumb\//, '')} ${Math.round(performance.now() - arrived)} @${(arrived / 1000).toFixed(1)}\n`);
    });
  };
}
const timing = !!process.env.PLUMBER_TIME;

/** Web Request/Response adapter for App Router and other Fetch-compatible hosts. */
export function createWebHandler(session: Session | Promise<Session>, options: WebHandlerOptions = {}): (request: Request) => Promise<Response> {
  const route = createRoute(session, options);
  return async request => {
    async function* body(): AsyncIterable<Uint8Array> {
      const reader = request.body?.getReader();
      if (!reader) return;
      try { while (true) { const chunk = await reader.read(); if (chunk.done) break; yield chunk.value; } }
      finally { await reader.cancel(); reader.releaseLock(); }
    }
    const url = new URL(request.url);
    const result = await route({ url, method: request.method,
      header: name => request.headers.get(name) ?? (name === 'host' ? url.host : undefined),
      peerAddress: typeof options.peerAddress === 'function' ? options.peerAddress(request) : options.peerAddress, body: body(),
    });
    return result ? new Response(result.status === 204 ? null : result.body, { status: result.status, headers: result.headers }) : new Response(null, { status: 404 });
  };
}

/** Does this request come from this machine's own browser tab, typed or followed into the page, and not from another site? */
function ownTab(request: IncomingMessage): boolean {
  const address = (request.socket.remoteAddress ?? '').replace(/^::ffff:/i, '');
  const loopback = address === '::1' || isIP(address) === 4 && address.startsWith('127.');
  // the Host header is what stops a rebound DNS name from reading the page's token
  const host = /^(?:localhost|127\.0\.0\.1|\[::1\]):[0-9]+$/i.test(request.headers.host ?? '');
  const site = request.headers['sec-fetch-site'];
  return loopback && host && (site === undefined || site === 'none' || site === 'same-origin') && request.headers.origin === undefined;
}

/** `page`: also answer GET / with the project page and serve the page's modules; no discovery file is written (nothing is left in the project). */
export async function serve(options: SessionOptions & { port?: number; overlay?: boolean; origin?: string; servedRoot?: string; page?: boolean; portSearch?: number } = {}): Promise<{ session: Session; server: Server; info: ServeInfo; close(): Promise<void> }> {
  const port = options.port ?? 0;
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535) throw new UsageError('Port must be an integer from 0 to 65535.');
  if (options.overlay && options.origin === undefined) throw new UsageError('Serve --overlay requires --origin <url>.');
  if (options.servedRoot !== undefined && !options.overlay) throw new UsageError('--served-root requires serve --overlay.');
  if (options.servedRoot?.trim() === '') throw new UsageError('Provide a non-empty path for --served-root.');
  if (options.origin !== undefined && !options.overlay) throw new UsageError('--origin requires serve --overlay.');
  const origin = options.origin === undefined ? undefined : trustedOrigin(options.origin);
  const root = resolve(options.root ?? process.cwd()), path = statePath(root, 'serve.json');
  // A live PID owns its discovery file. Never overwrite another daemon.
  if (!options.page) try {
    const old = await readDiscovery(root);
    if (old) {
      let alive = false;
      try { process.kill(old.pid, 0); alive = true; } catch (error) { alive = (error as NodeJS.ErrnoException).code === 'EPERM'; }
      if (alive) throw new UsageError(`A server is already running for this project. Use its ${statePath(root, 'serve.json')} connection.`);
      await rm(path);
    }
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const { port: _port, overlay: _overlay, origin: _origin, servedRoot: _servedRoot, page: _page, portSearch: _search, ...sessionOptions } = options;
  const session = await Session.create({ ...sessionOptions, root });
  const token = randomBytes(32).toString('hex');
  const handlerOptions: HandlerOptions = { token, ...(options.servedRoot === undefined ? {} : { servedRoot: resolve(options.servedRoot) }), client: options.overlay || options.page || false, ...(origin === undefined ? {} : { origin }) };
  const handler = createHandler(session, handlerOptions), legacy = createHandler(session, { ...handlerOptions, client: false, prefix: '/' });
  const server = createServer((request, response) => {
    if (options.page && request.url === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
      // The shell carries the session's token in its own body, so only the person's own tab may read it
      if (!ownTab(request)) { response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Open this page from the address the command printed.'); return; }
      void pageShell(root, token).then(html => { response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' }); response.end(request.method === 'HEAD' ? undefined : html); },
        () => { response.writeHead(500); response.end(); });
      return;
    }
    handler(request, response, () => legacy(request, response));
  });
  server.requestTimeout = 10_000; server.headersTimeout = 10_000;
  try {
    // `portSearch`: the page asks for 7331 and takes the next free port when it's busy
    for (let at = port, last = port + (options.portSearch ?? 0); ; at++) {
      try { await new Promise<void>((ready, reject) => { server.once('error', reject); server.listen(at, '127.0.0.1', () => { server.off('error', reject); ready(); }); }); break; }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE' || at >= last) throw error; }
    }
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Server has no TCP address.');
    const info: ServeInfo = { port: address.port, pid: process.pid, token, root, config: options.config === undefined ? null : resolve(root, options.config), protocol: 1,
      ...(options.overlay ? { overlay: true, origin: origin! } : {}) };
    if (!options.page) {
      await mkdir(stateDirectory(root), { recursive: true, mode: 0o700 });
      await atomicWrite(path, JSON.stringify(info) + '\n', { exclusive: true, mode: 0o600 });
    }
    let closed = false;
    return { session, server, info, async close() {
      if (closed) return; closed = true;
      server.closeAllConnections(); await new Promise<void>(done => server.close(() => done())); await session.close();
      if (!options.page) try { const current = await readDiscovery(root); if (current?.token === token) await rm(path); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    } };
  } catch (error) { server.close(); await session.close(); throw error; }
}

/** JSON-RPC 2.0, one JSON object per line. stdout contains responses only. */
export async function serveStdio(options: SessionOptions = {}, input: Readable = process.stdin, output: Writable = process.stdout): Promise<void> {
  const session = await Session.create(options);
  const lines = createInterface({ input, crlfDelay: Infinity });
  const write = (value: object) => new Promise<void>((done, reject) => output.write(JSON.stringify(value) + '\n', error => error ? reject(error) : done()));
  try {
    for await (const line of lines) {
      let request: unknown;
      try { request = JSON.parse(line); } catch { await write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Request must be valid JSON.' } }); continue; }
      if (!object(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string' || request.id !== undefined && request.id !== null && typeof request.id !== 'string' && typeof request.id !== 'number') {
        await write({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request must be a JSON-RPC 2.0 object with a method.' } }); continue;
      }
      try {
        const method = request.method.replace(/^plumb\./, '');
        if (!isRpcMethod(method)) {
          if (request.id !== undefined) await write({ jsonrpc: '2.0', id: request.id, error: { code: -32601, message: `Unknown method: ${request.method}.` } }); continue;
        }
        const result = await dispatch(session, method, request.params ?? {});
        if (request.id !== undefined) await write({ jsonrpc: '2.0', id: request.id, result });
      } catch (error) { if (request.id !== undefined) await write({ jsonrpc: '2.0', id: request.id, error: { code: -32602, message: errorMessage(error), data: { code: errorCode(error) } } }); }
    }
  } finally { lines.close(); await session.close(); }
}
