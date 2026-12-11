// What the headless craft run does to a page: open it with the overlay, let it settle, ask its craft engine a question.
import { fileURLToPath } from 'node:url';
import { UsageError } from './errors.js';

export type Page = import('playwright').Page;
export type Browser = import('playwright').Browser;
export type BrowserContextOptions = import('playwright').BrowserContextOptions;

/** The recorder every pair page starts with (overlay/src/craft-record.js, shipped beside dist/). */
export const RECORDER = fileURLToPath(new URL('../overlay/src/craft-record.js', import.meta.url));
export const sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
export const desktop = { width: 1280, height: 800 };

// PLUMBER_TIME=1: each step's time on stderr (`time <page> <step> <ms> @<since start>`), to see where a page check goes
const TIMING = !!process.env.PLUMBER_TIME, START = Date.now(), tags = new WeakMap<Page, string>();
/** Elapsed time for waits: the monotonic clock, which stops while the computer sleeps. Date.now() jumps ahead across a
 *  sleep, and every wait running then ended at once on waking, before the page had come back (MetalUI, 2026-12-12). */
const now = () => performance.now();
let pages = 0;
export const tag = (page: Page, name: string) => { tags.set(page, name); };
export async function timed<T>(page: Page | null, what: string, work: () => Promise<T>): Promise<T> {
  if (!TIMING) return work();
  const from = Date.now();
  try { return await work(); }
  finally { process.stderr.write(`time ${(page && tags.get(page)) ?? '-'} ${what} ${Date.now() - from} @${((Date.now() - START) / 1000).toFixed(1)}\n`); }
}

/** The page reloaded under a question (a file saved, a dev server's watcher): its context went, or the new page was
 *  asked before plumber's script was back on it ("reading 'craft'", U66). A closed page is not a reload. */
export const reloaded = (error: unknown) => /Execution context was destroyed|navigation|plumb-not-ready|reading 'craft'/i.test(String((error as Error)?.message ?? error));

/** After a reload: the page loaded again, plumber's script back on it, and the overlay's first read done (bounded). */
export async function back(page: Page, timeout = 15000): Promise<void> {
  await page.waitForLoadState('load', { timeout }).catch(() => {});
  await page.waitForFunction(() => { const p = (window as unknown as { __plumb?: { craft?: unknown; overlay?: unknown } }).__plumb; return !!(p?.craft && p.overlay); }, undefined, { timeout });
  await page.evaluate((limit) => Promise.race([(window as unknown as { __plumb: { ready?(): Promise<unknown> } }).__plumb.ready?.(),
    new Promise((done) => setTimeout(done, limit))]), timeout).catch(() => {});
  await settle(page, Math.min(timeout, 5000));
}

/** How long a page may keep reloading under a question before it is said: a burst of saves is waited out. */
export const RELOADING = 30000;

/** A question for the page's craft engine (overlay/src/craft-run.js, `op`). A page that reloads under it is waited
 *  for and asked again while the reloads last, up to RELOADING ms; then the last reload's error is thrown for the
 *  caller to say (U66: touched once a second for 12 s, a count of 4 tries gave up while the saves still came). */
export async function ask<T>(page: Page, args: Record<string, unknown>, within = RELOADING): Promise<T> {
  return timed(page, `ask:${args.op ?? 'read'}`, () => asking<T>(page, args, within));
}
async function asking<T>(page: Page, args: Record<string, unknown>, within: number): Promise<T> {
  const until = now() + within;
  for (;;) {
    try {
      return await page.evaluate((a) => {
        const p = (window as unknown as { __plumb?: { craft?(o: unknown): Promise<unknown> } }).__plumb;
        if (!p?.craft) throw new Error('plumb-not-ready');
        return p.craft(a);
      }, args) as T;
    } catch (error) {
      if (!reloaded(error) || now() >= until) throw error;
      await back(page);
    }
  }
}

/** The page's own requests in flight, counted from the moment it is opened (plumber's own left out), so a wait that
 *  starts later still sees a file asked for before it: a route whose code was still on its way looked still, and was
 *  judged as its loading screen (e2e/packs "arrives late", 2026-11-28). */
type Flight = { out: Set<import('playwright').Request>; last: number };
const flights = new WeakMap<Page, Flight>();
const mine = (r: import('playwright').Request) => !r.url().includes('/__plumb/') && ['fetch', 'xhr', 'script', 'document', 'stylesheet'].includes(r.resourceType());
function track(page: Page): Flight {
  let flight = flights.get(page);
  if (flight) return flight;
  const f: Flight = { out: new Set(), last: now() };
  page.on('request', r => { if (mine(r)) { f.out.add(r); f.last = now(); } });
  const done = (r: import('playwright').Request) => { if (f.out.delete(r)) f.last = now(); };
  page.on('requestfinished', done); page.on('requestfailed', done);
  // a stream stays open by design (server-sent events, a GraphQL subscription or incremental answer): it counts as
  // done once its headers say so, or every wait ran its whole limit (Twenty's /metadata held 35 s a page, 2026-11-30)
  page.on('response', r => { if (/text\/event-stream|multipart\/mixed/i.test(r.headers()['content-type'] ?? '')) done(r.request()); });
  flights.set(page, f);
  return f;
}

/** Open a route and wait for the overlay. `ready` also waits for the server's first read of the project. */
export async function open(page: Page, url: string, timeout: number, ready: boolean): Promise<void> {
  const loads = { script: 0, other: 0 }, count = (r: import('playwright').Request) => { loads[r.resourceType() === 'script' ? 'script' : 'other']++; };
  track(page);
  if (TIMING) page.on('request', count);
  try { await timed(page, 'goto', () => page.goto(url, { waitUntil: 'load', timeout })); }
  catch (error) { throw new UsageError(`Could not open ${url}: ${(error as Error).message.split('\n')[0]}\n  → start your dev server, then: plumber check --url <its address>`); }
  // a dev server that reloads once (dependency optimizing) destroys the first context: try again
  for (let attempt = 0; ; attempt++) {
    try {
      await timed(page, 'overlay', () => page.waitForFunction(() => (window as unknown as { __plumb?: { overlay?: unknown } }).__plumb?.overlay, undefined, { timeout: Math.min(timeout, 15000) }));
      if (TIMING) { page.off('request', count); process.stderr.write(`time ${tags.get(page) ?? '-'} loaded scripts=${loads.script} other=${loads.other}\n`); }
      if (!ready) return;
      // ready() waits while the server reads; a server that never finishes is a timeout, not a hang
      await timed(page, 'ready', () => page.evaluate((limit) => Promise.race([(window as unknown as { __plumb: { ready(): Promise<unknown> } }).__plumb.ready(),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`the overlay was not ready after ${limit}ms`)), limit))]), timeout));
      return;
    } catch (error) {
      const message = (error as Error).message;
      if (attempt < 3 && /context was destroyed|navigation/i.test(message)) { await page.waitForLoadState('load'); continue; }
      throw new UsageError(`${url} has no React Plumber overlay (${message.split('\n')[0]}).\n  → add plumb() to the Vite plugins and run the dev server: plumber install --overlay`);
    }
  }
}

/** The page has drawn what it will draw: no request out, nothing added to the page and no loading placeholder, all for
 * STILL ms at once (for up to `network` ms in all), then fonts in.
 *
 * "Network quiet" alone was read too early on a big app: cal.com's event types went quiet while its scripts started up,
 * then asked for its list, and one run read 151 elements where the next read 42 (2026-11-26). Quiet has to hold while
 * the page itself stops changing. */
const STILL = 800;
const PLACEHOLDER = '[aria-busy="true"], .animate-pulse, [data-loading="true"], [class*="skeleton" i]';
export async function settle(page: Page, network = 5000): Promise<boolean> {
  return timed(page, `settle(${network})`, () => settling(page, network)).then(v => { if (TIMING) process.stderr.write(`time ${tags.get(page) ?? '-'} settled=${v}\n`); return v; });
}
async function settling(page: Page, network: number): Promise<boolean> {
  const end = now() + network;
  // not the browser's own "network idle": the overlay keeps one request open to its server (news of the project,
  // /__plumb/readiness), so on any app with plumber installed that never came and every wait ran its whole limit
  // (Twenty: 50 s of a 167 s page, 2026-11-28). The page's own requests are counted instead, from when it was opened.
  const flight = track(page);
  let settled = false, why = '', idled = false;
  const began = now();
  while (now() < end) {
    // the page's own changes for one window: elements added or removed, words changed, a placeholder still up
    const left = Math.max(0, end - now());
    // after the first 1.5 s, words that keep changing (a clock, a price ticker, a demo that cycles its text) are the
    // page at rest: only elements coming or going still count. Read as loading, one ticking demo held every route and
    // every width for the whole 30 s limit (a first-run review: 15 minutes for 10 routes). Words that come with data
    // are still waited for: a request out, or answered under 0.8 s ago, keeps the page unsettled whatever it shows
    const words = now() - began < 1500;
    const still = await page.evaluate(({ window: ms, placeholder, words }) => new Promise<boolean>((resolve) => {
      let changed = false;
      // a placeholder stands in for content, so it has some size: a pulsing status dot (8px, "Live") is the page
      // at rest, and reading it as loading held every run of that page for the full limit (ledger example, 53 s)
      const waiting = () => [...document.querySelectorAll(placeholder)].some((el) => { const box = el.getBoundingClientRect(); return box.width > 16 || box.height > 16; });
      const elements = (nodes: NodeList) => [...nodes].some((n) => n.nodeType === 1);
      const watch = new MutationObserver((list) => { if (list.some((m) => words ? m.type === 'characterData' || m.addedNodes.length || m.removedNodes.length : elements(m.addedNodes) || elements(m.removedNodes))) changed = true; });
      watch.observe(document.body, { subtree: true, childList: true, characterData: true });
      setTimeout(() => { watch.disconnect(); resolve(!changed && !waiting()); }, ms);
    }), { window: Math.min(STILL, left), placeholder: PLACEHOLDER, words }).catch(() => true);
    if (still && flight.out.size === 0 && now() - flight.last >= STILL) {
      // the page's first settling (a long limit): what it does when idle gets its turn, then it is looked at once more.
      // cal.com's event setup loads its editor and selects lazily; one read in ten came 0.8 s too early and read 88
      // elements of 101 (2026-12-02)
      if (network >= 10000 && !idled) {
        idled = true;
        const moved = await page.evaluate(() => new Promise<boolean>((resolve) => {
          let changed = false;
          const watch = new MutationObserver((list) => { if (list.some((m) => m.addedNodes.length || m.removedNodes.length)) changed = true; });
          watch.observe(document.body, { subtree: true, childList: true });
          const idle = (globalThis as unknown as { requestIdleCallback?: (fn: () => void, o: { timeout: number }) => void }).requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 200));
          idle(() => setTimeout(() => { watch.disconnect(); resolve(changed); }, 400), { timeout: 1500 });
        })).catch(() => false);
        if (moved || flight.out.size > 0) continue;
      }
      settled = true; break;
    }
    if (TIMING) why = !still ? await page.evaluate((placeholder) => [...document.querySelectorAll(placeholder)].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 16 || b.height > 16; }).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`).join(' ') || 'changing', PLACEHOLDER).catch(() => '?') : `requests out=${flight.out.size} ${[...flight.out].slice(0, 2).map((r) => r.url().slice(-60)).join(' ')}`;
    if (!left) break;
  }
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  if (TIMING && !settled) process.stderr.write(`time ${tags.get(page) ?? '-'} unsettled: ${why}\n`);
  return settled;
}

/** The same route in a page of its own, with the recorder in before the app's first script. */
export async function inside<T>(browser: Browser, url: string, contextOptions: BrowserContextOptions, timeout: number, work: (page: Page) => Promise<T>, before?: (page: Page) => Promise<void>): Promise<T> {
  const context = await browser.newContext(contextOptions);
  try {
    const page = await context.newPage();
    tag(page, `ctx${++pages}`);
    await page.addInitScript({ path: RECORDER });
    await before?.(page);
    return await timed(page, 'whole', () => work(page));
  } finally { await context.close(); }
}

/**
 * One download of the app's code per run: every page the run opens (the main read, each reopening, each width) gets
 * the scripts and stylesheets an earlier page already loaded, from memory. A fresh browser has an empty cache, and a
 * dev server serves its source as one file per module: Twenty's settings page is 4,884 files, 9 to 35 s each time it
 * was opened, six or more times a page (2026-11-28). The page itself, its data and plumber's own requests still go out.
 */
export function shareFiles(browser: Browser): void {
  type File = { status: number; headers: Record<string, string>; body: Buffer };
  const files = new Map<string, File>();
  const code = (request: import('playwright').Request) => request.method() === 'GET' && ['script', 'stylesheet'].includes(request.resourceType()) && !request.url().includes('/__plumb/');
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options = {}) => {
    const context = await newContext(options);
    context.on('response', response => {
      const request = response.request();
      if (response.status() !== 200 || !code(request) || files.has(request.url())) return;
      response.body().then(body => {
        const headers = { ...response.headers() };
        delete headers['content-encoding']; delete headers['content-length'];
        files.set(request.url(), { status: 200, headers, body });
      }, () => {});
    });
    await context.route('**/*', route => {
      const file = code(route.request()) ? files.get(route.request().url()) : undefined;
      return file ? route.fulfill(file) : route.fallback();
    });
    return context;
  };
  browser.newPage = async (options = {}) => { const context = await browser.newContext(options), page = await context.newPage(); page.once('close', () => { context.close().catch(() => {}); }); return page; };
}

/** Responses of the app (not of Plumb) held back by `delay` ms. Returns when the first and last were let through. */
export async function hold(page: Page, delay: number): Promise<{ first(): number | null; last(): number | null }> {
  let first: number | null = null, last: number | null = null;
  await page.route('**/*', async route => {
    const request = route.request();
    if (!['fetch', 'xhr'].includes(request.resourceType()) || request.url().includes('/__plumb/')) return route.fallback();
    first ??= now();
    await sleep(delay);
    last = now();
    await route.continue().catch(() => {});
  });
  return { first: () => first, last: () => last };
}

