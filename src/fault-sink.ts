// What the overlay records of a page's real answers, kept and saved (docs/research/plumber-intercept-server.md, phase 1).
//
// The page sends each answer it read (address, status, type, body) to /__plumb/fault/record. Every one goes through
// sm's scrubber (sm spec 23.8) before it touches the disk: auth and cookie headers dropped, secret-named fields
// blanked, values that look like tokens, keys or emails replaced. Without the scrubber nothing is kept. The scrubbed
// answers sit in plumber's cache folder, which is never committed, until the person saves: then they are written as
// the `routes` of an `sm fault` plan (.state/fault/plan.json, sm spec 23.1), which `sm fault run` answers a page from
// with no backend. A fault the person tried on the page is saved beside them as a probe.
//
// These endpoints are answered here, in the dev server's own process, never through the session's queue: recording
// goes on while the project is still being read.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { atomicWrite } from './atomic-write.js';
import { cacheDirectory, ignoreCache } from './paths.js';

export const faultEndpoints: Record<string, 'GET' | 'POST'> = { 'fault/record': 'POST', 'fault/save': 'POST', 'fault/status': 'GET', 'fault/clear': 'POST' };
export const PLAN = '.state/fault/plan.json';

// `op`: the GraphQL operation the answer is to. One address answers many operations, and sm fault tells them apart by it.
interface Route { match: string; op?: string; query?: Record<string, string>; status?: number; json?: unknown; body?: string; headers?: Record<string, string> }
/** How many answers are kept for one request name, in the order they came (a list read again after a save is its second answer). */
const PER_KEY = 5;
interface Receipt { routes: number; headersDropped: number; fieldsRedacted: number; valuesRedacted: Record<string, number>; queryDropped: number }
interface Probe { kind: string; name: string; [key: string]: unknown }
interface Scrubber {
  scrubRoute(route: Route, receipt: Receipt): Route;
  scrubPlan(plan: Record<string, unknown>): { plan: Record<string, unknown>; receipt: Receipt };
  leaksIn(value: unknown): string[];
  emptyReceipt(): Receipt;
  receiptText(receipt: Receipt): string;
}
interface Draft { routes: Route[]; receipt: Receipt }
export interface FaultAnswer { status: number; body: unknown }

// sm is plumber's dependency (@unlocalhosted/sm); PLUMBER_SM names another copy (a checkout being worked on), and the
// checkout beside this repository is used when neither has the scrubber: the same order hosts/client.ts loads sm's
// trace in. A copy of sm from before the scrubber does not have the file, and the next place is tried.
let scrubber: Promise<Scrubber | null> | undefined;
function loadScrubber(): Promise<Scrubber | null> {
  return scrubber ??= (async () => {
    const from = [
      ...(process.env.PLUMBER_SM ? [pathToFileURL(join(process.env.PLUMBER_SM, 'src', 'fault', 'scrub.mjs')).href] : []),
      '@unlocalhosted/sm/src/fault/scrub.mjs',
      pathToFileURL(join(new URL('../../sm', import.meta.url).pathname, 'src', 'fault', 'scrub.mjs')).href,
    ];
    for (const at of from) {
      try { const loaded = await import(at) as Partial<Scrubber>; if (loaded.scrubRoute && loaded.scrubPlan && loaded.leaksIn) return loaded as Scrubber; } catch { /* the next place */ }
    }
    console.warn(`[plumber] sm's scrubber could not be loaded (${from.join(', ')}): recorded answers are not kept. Update @unlocalhosted/sm, or point PLUMBER_SM at a checkout of it.`);
    return null;
  })();
}

const draftPath = (root: string) => join(cacheDirectory(root), 'fault', 'session.json');
async function readJson<T>(path: string): Promise<T | null> {
  try { return JSON.parse(await readFile(path, 'utf8')) as T; } catch { return null; }
}
async function write(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await atomicWrite(path, `${JSON.stringify(value, null, 2)}\n`);
}
// one name for the answers to one request: its method and path, its GraphQL operation, and its query
const keyOf = (route: Route) => `${route.match} ${route.op ?? ''}?${JSON.stringify(Object.entries(route.query ?? {}).sort())}`;
const same = (a: Route, b: Route) => JSON.stringify([a.status ?? 200, a.json, a.body]) === JSON.stringify([b.status ?? 200, b.json, b.body]);
const text = (value: unknown, max: number): string | null => (typeof value === 'string' && value.length <= max ? value : null);
const add = (into: Receipt, more: Receipt): void => {
  into.headersDropped += more.headersDropped; into.fieldsRedacted += more.fieldsRedacted; into.queryDropped += more.queryDropped;
  for (const [kind, n] of Object.entries(more.valuesRedacted)) into.valuesRedacted[kind] = (into.valuesRedacted[kind] ?? 0) + n;
};

/** One answer the page read, as a route of an sm fault plan; null when it is not one a plan can hold. */
function routeOf(entry: unknown): Route | null {
  if (!entry || typeof entry !== 'object') return null;
  const e = entry as Record<string, unknown>;
  const method = text(e.method, 10), url = text(e.url, 4096), body = text(e.body, 600 * 1024);
  if (!method || !/^[A-Z]+$/.test(method) || !url || body === null || typeof e.status !== 'number') return null;
  let at: URL;
  try { at = new URL(url); } catch { return null; }
  const route: Route = { match: `${method} ${at.pathname}` };
  const op = text(e.op, 200);
  if (op && /^[A-Za-z_]\w*$/.test(op)) route.op = op;
  if (at.search) route.query = Object.fromEntries(at.searchParams);
  if (e.status !== 200) route.status = e.status;
  const type = text(e.type, 200) ?? '';
  let json: unknown, isJson = false;
  if (/json/i.test(type) || /^\s*[[{]/.test(body)) { try { json = JSON.parse(body); isJson = true; } catch { /* its words, as text */ } }
  if (isJson) route.json = json;
  else { route.body = body; if (type) route.headers = { 'content-type': type }; }
  return route;
}

// one write at a time for a project: two batches that land together must not each read the draft the other is writing
const lines = new Map<string, Promise<unknown>>();
function inLine<T>(root: string, run: () => Promise<T>): Promise<T> {
  const next = (lines.get(root) ?? Promise.resolve()).then(run, run);
  lines.set(root, next.catch(() => {}));
  return next;
}

/** Answers `/__plumb/fault/*` for the project at `root`. `params` is the request's JSON body, or its query. */
export async function faultSink(root: string, endpoint: string, params: unknown): Promise<FaultAnswer> {
  const input = (params && typeof params === 'object' ? params : {}) as Record<string, unknown>;
  const scrub = await loadScrubber();
  if (endpoint === 'fault/status') {
    const draft = await readJson<Draft>(draftPath(root));
    return { status: 200, body: { answers: draft?.routes.length ?? 0, endpoints: [...new Set(draft?.routes.map(r => (r.op ? `${r.match} ${r.op}` : r.match)) ?? [])], scrubber: !!scrub, plan: existsSync(join(root, PLAN)) ? PLAN : null } };
  }
  if (endpoint === 'fault/clear') {
    await inLine(root, () => rm(draftPath(root), { force: true }));
    return { status: 200, body: { answers: 0 } };
  }
  if (!scrub) return { status: 501, body: { error: 'sm’s scrubber could not be loaded, so nothing was kept. Update @unlocalhosted/sm.', code: 'no-scrubber' } };
  if (endpoint === 'fault/record') {
    const entries = Array.isArray(input.entries) ? input.entries.slice(0, 200) : null;
    if (!entries) return { status: 400, body: { error: 'Answers are sent as `entries`, a JSON array.', code: 'bad-request' } };
    return inLine(root, async () => {
      ignoreCache(root);
      const draft = await readJson<Draft>(draftPath(root)) ?? { routes: [], receipt: scrub.emptyReceipt() };
      const receipt = scrub.emptyReceipt();
      for (const entry of entries) {
        const raw = routeOf(entry);
        if (!raw) continue;
        const route = scrub.scrubRoute(raw, receipt);
        // an answer still holding something secret-like after the scrub is not kept at all
        if (scrub.leaksIn(route).length) continue;
        // up to five answers for one name, in order; the same answer twice in a row is one answer
        const mine = draft.routes.filter(r => keyOf(r) === keyOf(route));
        if (mine.length && same(mine[mine.length - 1]!, route)) continue;
        if (mine.length < PER_KEY && draft.routes.length < 1000) draft.routes.push(route);
      }
      add(draft.receipt, receipt);
      draft.receipt.routes = draft.routes.length;
      await write(draftPath(root), draft);
      return { status: 200, body: { answers: draft.routes.length } };
    });
  }
  // save: the draft's answers, and the fault tried on the page, into the plan sm fault reads
  return inLine(root, async () => {
    const draft = await readJson<Draft>(draftPath(root)) ?? { routes: [], receipt: scrub.emptyReceipt() };
    const file = join(root, PLAN);
    const old = await readJson<Record<string, unknown>>(file) ?? {};
    const probes = (Array.isArray(input.probes) ? input.probes : []).filter((p): p is Probe => !!p && typeof p === 'object' && typeof (p as Probe).kind === 'string' && typeof (p as Probe).name === 'string' && Array.isArray((p as Probe).trigger));
    if (!draft.routes.length && !probes.length) return { status: 400, body: { error: 'Nothing to save yet: no answer has been recorded.', code: 'bad-request' } };
    // the answers recorded now replace the plan's answers to the same request; the rest of the plan is kept as written
    const routes = [...draft.routes];
    for (const r of (Array.isArray(old.routes) ? old.routes as Route[] : [])) if (typeof r?.match === 'string' && !draft.routes.some(n => keyOf(n) === keyOf(r))) routes.push(r);
    // sm tries routes in order: one narrowed by its operation or its query goes before the one of the same address
    // that takes any. The sort is stable, so the answers to one request stay in the order they came
    routes.sort((a, b) => (Number(!!b.op) + Number(!!b.query)) - (Number(!!a.op) + Number(!!a.query)));
    const kept = (Array.isArray(old.probes) ? old.probes as Probe[] : []).filter(p => !probes.some(n => n.name === p?.name));
    const url = text(input.url, 2048);
    const made: Record<string, unknown> = { ...old, ...(old.dir || old.url || !url ? {} : { url }), routes, probes: [...kept, ...probes] };
    const { plan } = scrub.scrubPlan(made);
    const leaks = scrub.leaksIn(plan.routes);
    if (leaks.length) return { status: 422, body: { error: `Not saved: ${leaks.length} value${leaks.length > 1 ? 's' : ''} in the answers still look${leaks.length > 1 ? '' : 's'} like a secret (${leaks.slice(0, 3).join('; ')}).`, code: 'not-scrubbed' } };
    await write(file, plan);
    const count = (plan.probes as Probe[]).length;
    return { status: 200, body: { file: PLAN, answers: routes.length, probes: count, receipt: draft.receipt, scrubbed: scrub.receiptText({ ...draft.receipt, routes: routes.length }), run: count ? 'npx sm fault run' : null } };
  });
}
