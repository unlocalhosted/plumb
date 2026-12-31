/**
 * `plumber shape --site --write`: the whole site tidied in one touch, with before and after pictures as proof.
 *
 * The routes are found without being told: the links the home page leads to (followed breadth first within the
 * origin, up to a cap the person can raise with --max), and the routes the project's router files name (Next's app/
 * and pages/ folders, SvelteKit's and Astro's file routes, Remix's flat routes, a route table or <Route> written in
 * code). A route a router writes with a part to fill in (`/patterns/:slug`) is a template: a few of its pages are read,
 * not every one, unless the cap leaves room.
 *
 * Every route is read in one headless browser, each in a context of its own, several at once within the memory the
 * machine has free. The readings go to the writer together (src/shape-write.ts, planShapeWrite), which changes a line
 * of code only when every route that draws it asks the same change of it. The plan is written as one transaction,
 * taken back whole by one `plumber fix --undo <id>`.
 *
 * Then every route is read again from the dev server, and each element's style is set against its style before: what
 * changed is outlined, and anything that changed though no fold asked it is said in the alarm colour. The proof is one
 * self-contained HTML page in the project's plumber cache folder: the site's numbers at the top, then each route's
 * before and after side by side with the changed parts outlined, the edits that touched it, and its numbers.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpus, freemem } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser } from 'playwright';
import { glob } from 'tinyglobby';
import { cacheDirectory, ignoreCache } from './paths.js';
import { parseStamp, stampedFile } from './stamp.js';
import { applyShapeWrite, describeShapeWrite, groupReasons, planShapeWrite, reasonLine } from './shape-write.js';
import type { Drawn, FoldCode, ShapeWritePlan, ShapeWriteReading } from './shape-write.js';

// ── the routes the project's code names ─────────────────────────────────────

export interface RouterRoutes {
  /** routes with nothing to fill in, and the file that names each */
  statics: { path: string; file: string }[];
  /** routes with a part to fill in (`/patterns/:slug`), as templates */
  patterns: { pattern: string; file: string }[];
  /** how they were read, one line each */
  how: string[];
}

const SOURCES = '**/*.{tsx,jsx,ts,js,mjs,mts}';
const IGNORE = ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.next/**', '**/.git/**', '**/*.d.ts', '**/*.{test,spec,stories}.*', '**/{test,tests,e2e,__tests__}/**', '**/.plumb*/**'];

/** The routes the project's router files name, read from the files (the project's code is never run). */
export async function routerRoutes(root: string): Promise<RouterRoutes> {
  const statics = new Map<string, string>(), patterns = new Map<string, string>(), how: string[] = [];
  let deps: Record<string, string> = {};
  try { const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>; deps = { ...pkg.dependencies, ...pkg.devDependencies }; } catch { /* no package.json */ }
  const add = (segments: string[], file: string) => {
    // a part worked out in a template literal (`/patterns/${p.slug}`) is a part to fill in too
    const path = `/${segments.filter(Boolean).join('/')}`.replace(/\$\{[^}]*\}/g, m => `:${/(\w+)\s*\}$/.exec(m)?.[1] ?? 'part'}`).replace(/\/+$/, '') || '/';
    // one template however its part is named (`/patterns/:slug` and `/patterns/:p.slug`)
    if (/[:*]/.test(path)) { const shape = path.replace(/:[\w.]+/g, ':'); if (![...patterns.keys()].some(k => k.replace(/:[\w.]+/g, ':') === shape)) patterns.set(path, file); } else if (!statics.has(path)) statics.set(path, file);
  };
  const said = (what: string, before: number) => { const n = statics.size + patterns.size - before; if (n) how.push(`${what}: ${n} ${n === 1 ? 'route' : 'routes'}`); };
  // a folder segment of a file router: (group) and _private go, [x] and $x are parts to fill in
  const segment = (s: string) => (/^\(.*\)$/.test(s) ? '' : /^\[\[?\.\.\./.test(s) ? '*' : /^\[(.+)\]$/.test(s) ? `:${s.slice(1, -1)}` : s);
  const files = async (pattern: string | string[]) => (await glob(pattern, { cwd: root, ignore: ['**/node_modules/**'] }).catch(() => [] as string[])).sort();

  if (deps.next) for (const base of ['app', 'src/app']) {
    const before = statics.size + patterns.size;
    for (const f of await files(`${base}/**/page.{tsx,jsx,ts,js,mdx}`)) {
      const parts = f.slice(base.length + 1).split('/').slice(0, -1);
      if (parts.some(p => p.startsWith('@') || p.startsWith('_'))) continue;
      add(parts.map(segment), f);
    }
    said(`Next's ${base}/ folder`, before);
  }
  if (deps.next) for (const base of ['pages', 'src/pages']) {
    const before = statics.size + patterns.size;
    for (const f of await files(`${base}/**/*.{tsx,jsx,ts,js,mdx}`)) {
      const parts = f.slice(base.length + 1).replace(/\.\w+$/, '').split('/');
      if (parts[0] === 'api' || /^(_app|_document|_error|404|500)$/.test(parts.at(-1)!)) continue;
      if (parts.at(-1) === 'index') parts.pop();
      add(parts.map(segment), f);
    }
    said(`Next's ${base}/ folder`, before);
  }
  if (deps['@sveltejs/kit']) {
    const before = statics.size + patterns.size;
    for (const f of await files('src/routes/**/+page.{svelte,ts,js}')) add(f.slice('src/routes/'.length).split('/').slice(0, -1).map(segment), f);
    said('SvelteKit\'s src/routes/ folder', before);
  }
  if (deps.astro) {
    const before = statics.size + patterns.size;
    for (const f of await files('src/pages/**/*.{astro,md,mdx}')) { const parts = f.slice('src/pages/'.length).replace(/\.\w+$/, '').split('/'); if (parts.at(-1) === 'index') parts.pop(); add(parts.map(segment), f); }
    said('Astro\'s src/pages/ folder', before);
  }
  if (Object.keys(deps).some(d => d.startsWith('@remix-run/') || d === '@react-router/dev')) {
    const before = statics.size + patterns.size;
    for (const f of await files(['app/routes/*.{tsx,jsx,ts,js}', 'app/routes/*/route.{tsx,jsx,ts,js}'])) {
      const name = f.slice('app/routes/'.length).replace(/\/route\.\w+$/, '').replace(/\.\w+$/, '');
      const parts = name.split('.').filter(p => p !== '_index' && !p.startsWith('_')).map(p => p.replace(/_$/, '')).map(p => (p === '$' ? '*' : p.startsWith('$') ? `:${p.slice(1)}` : p));
      add(parts, f);
    }
    said('the app/routes/ folder', before);
  }
  // route tables and <Route> written in code: a path that starts at the root, in a file that reads as a router (it
  // draws <Route>, makes a router, or names three or more such paths)
  {
    const before = statics.size + patterns.size, byFile = new Map<string, number>();
    // in the order of their paths, so a route named in two files is said the same way on every run
    for (const f of (await glob([SOURCES], { cwd: root, ignore: IGNORE }).catch(() => [] as string[])).sort()) {
      let text: string;
      try { text = readFileSync(join(root, f), 'utf8'); } catch { continue; }
      if (text.length > 400_000) continue;
      const found = [...text.matchAll(/\bpath\s*[:=]\s*\{?\s*(["'`])(\/[^"'`\s]*)\1/g), ...text.matchAll(/\bcreateFileRoute\(\s*(["'`])(\/[^"'`]*)\1/g)].map(m => m[2]!);
      if (!found.length || !(found.length >= 3 || /<Route\b|create\w*Router\(|useRoutes\(|createFileRoute\(/.test(text))) continue;
      let n = 0;
      for (const raw of found) {
        const path = raw.split(/[#?]/)[0]!.replace(/\$([A-Za-z_]\w*)/g, ':$1').replace(/\/\$$/, '/*');
        if (!path.startsWith('/') || /\.[a-z0-9]{2,5}$/i.test(path) || /^\/api(\/|$)/.test(path)) continue;
        const had = statics.size + patterns.size;
        add(path.split('/'), f);
        n += statics.size + patterns.size - had;
      }
      if (n) byFile.set(f, n);
    }
    for (const [f, n] of byFile) how.push(`${f}: ${n} ${n === 1 ? 'route' : 'routes'}`);
    void before;
  }
  return { statics: [...statics].map(([path, file]) => ({ path, file })), patterns: [...patterns].map(([pattern, file]) => ({ pattern, file })), how };
}

/** A template a path is a page of: the router's pattern it fills in, else null. */
function templateOf(path: string, patterns: { pattern: string; re: RegExp }[]): string | null {
  for (const p of patterns) if (p.re.test(path)) return p.pattern;
  return null;
}
const patternRe = (pattern: string) => new RegExp(`^${pattern.split('/').map(s => (s === '*' ? '.*' : s.startsWith(':') ? '[^/]+' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/')}/?$`);

// ── one route, read ─────────────────────────────────────────────────────────

/** One stamped element as the page draws it: where its line is, which of that line's elements it is, and its style. */
export interface Look {
  at: string; k: number; text: string; cls: string; box: [number, number, number, number]; s: string[]; moving?: true;
  /** its ink as sRGB 0–255 with alpha, and the colour of the ground behind it (every fill under it laid on white) */
  ink: [number, number, number, number]; ground: [number, number, number];
}
// the parts of an element's style that are set against each other before and after (not its place: that follows
// from a neighbour's size, and is not a change of its own)
const KEYS = ['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'line-height', 'letter-spacing', 'text-transform', 'text-decoration-line', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'box-shadow', 'opacity'];
const INHERITED = new Set(['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'line-height', 'letter-spacing', 'text-transform']);

/** What a route's reading keeps of the page's survey: what the site's numbers and pooled sheet need. */
interface Survey { address: string; things?: number; roles?: { list?: Role[] }; recipe?: unknown; spacing?: unknown; shadows?: unknown; motion?: unknown; folds?: unknown; doubts?: Doubt[] }
/** An edit the reading was not sure enough to ask for (roles.js `sure`). */
interface Doubt { from: string; to: string; into: string; on: string; pieces: number; odds?: FoldOdds; changes: { property: string; from: string; to: string }[] }
interface Role { name: string; kind: string; pieces: number; size?: number; looks: { look: string; pieces: number; style?: boolean }[] }

/** How sure a fold is (overlay/src/shape/roles.js, `odds`): the log odds in bits that the look it leaves was meant to be
 *  the one it takes, the chance that says, and the signals for and against it in words. */
export interface FoldOdds { bits: number; sure: number; for: string[]; against: string[] }

export interface RouteRead {
  path: string; address: string; status: number;
  reading: ShapeWriteReading; survey: Survey; links: string[]; looks: Look[];
  /** how sure each of `reading.folds` is, in its order; null where the reading said nothing */
  odds: (FoldOdds | null)[];
  /** the colours the folds name, as the browser paints them */
  colours: Record<string, [number, number, number, number]>;
  tall: number; image: Buffer | null; fingerprint: string;
}

const shapeDir = fileURLToPath(new URL('../overlay/src/shape/', import.meta.url));
const runUrl = new URL('../overlay/src/shape/run.js', import.meta.url).href;
const MAX_TALL = 12000;

/** One route read in a context of its own: the reading the writer needs, the page's survey, its links, every
 *  element's style, and (when asked) a picture of the whole page. Throws when the route does not answer. */
async function readRoute(browser: Browser, address: string, ask: { width: number; wait: number; timeout: number; picture: boolean; fold: boolean }, tries = 0): Promise<RouteRead> {
  const run = await import(runUrl) as { still: (page: unknown, hold: number) => Promise<void>; formatSystem: (reading: unknown) => string };
  const context = await browser.newContext({ viewport: { width: ask.width, height: 900 }, deviceScaleFactor: 1, bypassCSP: true });
  try {
    const page = await context.newPage();
    await page.route('**/__shape__/*.js', route => {
      const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
      try { void route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: readFileSync(join(shapeDir, name)) }); } catch { void route.fulfill({ status: 404, body: '' }); }
    });
    // a page that loads itself again while it is read (a dev server preparing what it needs on the first visit, then
    // reloading: Vite's "optimized dependencies changed") is read once it has come back, as shapeRun does (run.js);
    // a home page read in that reload counted no looks, and the site's total rose by the whole page, 2026-12-03
    let loads = 0; page.on('framenavigated', f => { if (f === page.mainFrame()) loads++; });
    const response = await page.goto(address, { waitUntil: 'load', timeout: ask.timeout });
    const came = loads;
    const status = response?.status() ?? 0;
    if (status >= 400) throw new Error(`answers ${status}`);
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await run.still(page, ask.wait);
    const moving = () => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)).length).catch(() => 0);
    for (let k = 0; k < 40 && await moving(); k++) await page.waitForTimeout(500);
    for (let k = 0, seen = came; k < 3 && loads > seen; k++) { seen = loads; await page.waitForLoadState('load', { timeout: ask.timeout }).catch(() => {}); await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); await run.still(page, ask.wait); }
    const before = loads;
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {}); await page.waitForTimeout(200);
    // as readShapeWrite reads a page (src/shape-write.ts), and every stamped element's style beside it
    const got = await page.evaluate(`(async (site, keys, fold) => {
      const { survey } = await import('/__shape__/survey.js'), { foldSources, drawn } = await import('/__shape__/code.js');
      const reading = survey(window, site);
      let folds = [];
      if (fold) { const live = survey(window, site, { live: true }); folds = foldSources(window, { ...live, roleEls: [...(live.roleEls ?? []), ...(live.boxEls ?? [])] }); }
      const root = getComputedStyle(document.documentElement), defined = [];
      for (let k = 0; k < root.length; k++) if (root[k].startsWith('--')) defined.push(root[k]);
      const lines = {};
      for (const el of document.querySelectorAll('[data-plumb-source]')) if (el.getClientRects().length) { const at = el.getAttribute('data-plumb-source'); lines[at] = (lines[at] ?? 0) + 1; }
      // what never stops moving (a spinner, a ticker) is not set against itself
      const moving = new Set(document.getAnimations().filter(a => a.playState === 'running').map(a => a.effect && a.effect.target).filter(Boolean));
      // colours as the browser paints them, whatever they are written in (oklch, a token, a name)
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const g2 = cv.getContext('2d', { willReadFrequently: true });
      const rgba = (c) => { g2.clearRect(0, 0, 1, 1); g2.fillStyle = '#000'; g2.fillStyle = c; g2.fillRect(0, 0, 1, 1); const d = g2.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], Math.round(d[3] / 255 * 1000) / 1000]; };
      const grounds = new Map();
      const groundOf = (el) => {
        if (!el) return [255, 255, 255];
        if (grounds.has(el)) return grounds.get(el);
        const c = rgba(getComputedStyle(el).backgroundColor), under = c[3] >= 1 ? null : groundOf(el.parentElement);
        const out = under ? under.map((v, i) => Math.round(c[i] * c[3] + v * (1 - c[3]))) : c.slice(0, 3);
        grounds.set(el, out); return out;
      };
      const colours = {};
      for (const f of folds) for (const x of [...(f.model ? f.model.changes : []), ...f.pieces.flatMap(p => p.changes)]) for (const v of [x.value, x.from, x.to]) if (typeof v === 'string' && !(v in colours) && /^(rgb|oklch|oklab|lab|lch|color|hsl|#)/.test(v)) colours[v] = rgba(v);
      const count = new Map();
      const looks = [...document.querySelectorAll('[data-plumb-source]')].filter(el => el.getClientRects().length > 0).map(el => {
        const at = el.getAttribute('data-plumb-source'), k = count.get(at) ?? 0; count.set(at, k + 1);
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        let still = true; for (const t of moving) if (t === el || (t.contains && t.contains(el))) { still = false; break; }
        return { at, k, text: (el.textContent ?? '').trim().replace(/\\s+/g, ' ').slice(0, 40), cls: el.getAttribute('class') ?? '', box: [r.x + scrollX, r.y + scrollY, r.width, r.height].map(Math.round), s: keys.map(p => cs.getPropertyValue(p)), ink: rgba(cs.color), ground: groundOf(el), ...(still ? {} : { moving: true }) };
      });
      const links = [...document.querySelectorAll('a[href]')].map(a => a.href);
      // a page that says it is not there (an app that draws its own "not found" with a 200)
      const missing = /(^|\\W)(404|not found|page not found|no such page)(\\W|$)/i.test(document.title + ' | ' + ((document.querySelector('h1') || {}).textContent || ''));
      return { reading, folds, defined, lines, drawn: drawn(window), looks, links, missing, colours, final: location.href, tall: Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0) };
    })(${JSON.stringify(new URL(address).host)}, ${JSON.stringify(KEYS)}, ${ask.fold})`).catch((err: unknown) => { if (loads === before) throw err; return null; }) as null | { reading: Survey & Record<string, unknown>; folds: FoldCode[]; defined: string[]; lines: Record<string, number>; drawn: Drawn[]; looks: Look[]; links: string[]; missing: boolean; colours: Record<string, [number, number, number, number]>; final: string; tall: number };
    // (one that reloaded while it was read is read again from the start, twice at most)
    if (loads > before || !got) { await context.close(); if (tries < 2) return readRoute(browser, address, ask, tries + 1); throw new Error('kept loading itself again while it was read'); }
    // a page that drew nothing at all is read once more in a fresh window: on a cold dev server, pages already loading
    // when it swaps what it has prepared never draw (five of six opened together stayed blank, 2026-12-03), and the
    // tidy counted the home page as having no looks before and sixteen after. A page that is truly empty stays empty
    if (!got.reading?.things && tries < 2) { await context.close(); await new Promise(done => setTimeout(done, 1500)); return readRoute(browser, address, ask, tries + 1); }
    if (got.missing) throw new Error('shows a page that says it is not there');
    const final = new URL(got.final); final.hash = ''; final.search = '';
    let system: string | undefined;
    if (ask.fold) { try { system = run.formatSystem({ ...got.reading, address: final.href }); } catch { /* the folds are written without the tokens */ } }
    const tall = Math.min(got.tall, MAX_TALL);
    const image = ask.picture ? await page.screenshot({ type: 'jpeg', quality: 80, fullPage: true, clip: { x: 0, y: 0, width: ask.width, height: Math.max(1, tall) } }).catch(() => null) : null;
    const r = got.reading;
    // each fold's odds, from the reading's own folds (the code's folds are read from the same page, in the same order)
    const said = (r.folds as { from: string; to: string; odds?: FoldOdds }[] | undefined) ?? [];
    const odds = got.folds.map((f, k) => (said[k]?.from === f.from && said[k]?.to === f.to ? said[k] : said.find(x => x.from === f.from && x.to === f.to))?.odds ?? null);
    const survey: Survey = { address: final.href, ...(r.things === undefined ? {} : { things: r.things }), ...(r.roles ? { roles: r.roles } : {}), recipe: r.recipe, spacing: r.spacing, shadows: r.shadows, motion: r.motion, folds: r.folds, ...(r.doubts ? { doubts: r.doubts as Doubt[] } : {}) };
    const fingerprint = createHash('sha1').update(got.drawn.slice(0, 400).map(d => `${d.at}|${d.text}`).join('\n')).digest('hex');
    return { path: final.pathname, address: final.href, status, odds, reading: { address: final.href, folds: got.folds, defined: got.defined, lines: got.lines, drawn: got.drawn, rows: (r.rows as ShapeWriteReading['rows']) ?? [], ...(system === undefined ? {} : { system }) }, survey, links: got.links, looks: got.looks, colours: got.colours, tall, image, fingerprint };
  } finally { await context.close().catch(() => {}); }
}

// ── how many at once ────────────────────────────────────────────────────────

/** How many routes are read at once: what the machine has free, less 1.5 GB, at about 400 MB a page; at most six. */
export function readersFor(): { jobs: number; free: number } {
  let free = freemem();
  if (process.platform === 'darwin') {
    try {
      const out = execFileSync('vm_stat', { encoding: 'utf8', timeout: 3000 }), size = Number(/page size of (\d+)/.exec(out)?.[1] ?? 4096);
      const n = (k: string) => Number(new RegExp(`${k}:\\s+(\\d+)`).exec(out)?.[1] ?? 0);
      free = (n('Pages free') + n('Pages inactive') + n('Pages speculative') + n('Pages purgeable')) * size;
    } catch { /* freemem, which counts less than is free */ }
  } else if (process.platform === 'linux') {
    try { free = Number(/MemAvailable:\s+(\d+)/.exec(readFileSync('/proc/meminfo', 'utf8'))?.[1] ?? 0) * 1024 || free; } catch { /* freemem */ }
  }
  return { jobs: Math.max(1, Math.min(6, cpus().length - 1, Math.floor((free - 1.5e9) / 4e8))), free };
}

// ── the site, read ──────────────────────────────────────────────────────────

export interface SiteRoutes {
  read: RouteRead[];
  /** how each route read was found */
  found: Map<string, string>;
  /** found and not read: the cap, and the routes past it */
  unread: { path: string; why: string }[];
  /** read and set aside: a route that went to another, drew the same page as another, or did not answer */
  dropped: { path: string; why: string }[];
  router: RouterRoutes;
}

/**
 * The site's routes, found and read: the home page and the routes the router files name first, then the links each
 * page read leads to, breadth first, within the origin. `max` routes at most, chosen in a fixed order (how far from
 * the home page, then how the route was found, then its path), so the same site gives the same routes on every run
 * however its pages list their links and however the reads interleave. A template's pages (a router's
 * `/patterns/:slug`, or the children of a folder with no router) are read until they show nothing new: two first,
 * then one more at a time while the last one read drew a line of code the others did not.
 */
export async function readSite(browser: Browser, ask: { root: string; origin: string; seeds: string[]; max: number; width: number; wait: number; timeout: number; jobs: number; said?: (line: string) => void }): Promise<SiteRoutes> {
  const router = await routerRoutes(ask.root);
  const patterns = router.patterns.map(p => ({ pattern: p.pattern, re: patternRe(p.pattern) }));
  const staticSet = new Set(router.statics.map(s => s.path));
  const origin = new URL(ask.origin).origin;
  // rank: the home page, a route named on the command, one the router files name, a link
  type Candidate = { path: string; how: string; template: string | null; depth: number; rank: number };
  const queue: Candidate[] = [], known = new Set<string>(), found = new Map<string, string>();
  const tmpl = (path: string) => (staticSet.has(path) ? null : templateOf(path, patterns) ?? (path.split('/').length > 2 ? `${path.replace(/\/[^/]+\/?$/, '')}/*` : null));
  const offer = (path: string, how: string, depth: number, rank: number) => { if (known.has(path)) return; known.add(path); queue.push({ path, how, template: tmpl(path), depth, rank }); };
  const order = (a: Candidate, b: Candidate) => a.depth - b.depth || a.rank - b.rank || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  offer('/', 'the home page', 0, 0);
  for (const s of ask.seeds) offer(s, 'named on the command', 0, 1);
  for (const s of router.statics) offer(s.path, `named in ${s.file}`, 0, 2);
  const read: RouteRead[] = [], dropped: SiteRoutes['dropped'] = [], prints = new Map<string, string>(), finals = new Set<string>();
  // each template: pages taken and read, every line of code its pages drew, and whether the last read drew a new one
  const MIN = 2, templates = new Map<string, { taken: number; read: number; seen: Set<string>; grew: boolean }>();
  const state = (t: string) => templates.get(t) ?? templates.set(t, { taken: 0, read: 0, seen: new Set(), grew: true }).get(t)!;
  // how many more of a template's pages may be read now: two to begin, then one at a time while its pages show more
  const room = (t: string) => { const s = state(t); return s.taken < MIN ? MIN - s.taken : s.grew && s.read === s.taken ? 1 : 0; };
  let total = 0, closed = false;
  // Breadth first, a level at a time: the routes of one level are read side by side, then taken in their order, and
  // their links make the next level. A template's pages wait while it has as many in hand as it may; once every other
  // route found is read, the templates that still show more go on, a page each, while the cap allows.
  const take = (loose: boolean) => {
    queue.sort(order);
    const batch: Candidate[] = [], held = new Map<string, number>();
    for (let k = 0; k < queue.length && total + batch.length < ask.max;) {
      const c = queue[k]!;
      if (!loose && batch.length && c.depth > batch[0]!.depth) break;
      if (c.template && (held.get(c.template) ?? 0) >= room(c.template)) { k++; continue; }
      if (c.template) held.set(c.template, (held.get(c.template) ?? 0) + 1);
      batch.push(c); queue.splice(k, 1);
    }
    for (const [t, n] of held) state(t).taken += n;
    return batch;
  };
  // what a page of a template draws: each line of code (its classes left out: a page's data picks those, an icon's
  // name, a status, and they would never stop being new)
  const drawsOf = (r: RouteRead) => new Set(r.reading.drawn?.map(d => (d.at ?? '').replace(/#[a-f0-9]{12}$/, '')).filter(Boolean) ?? []);
  for (let loose = false; total < ask.max;) {
    const batch = take(loose);
    if (!batch.length) { if (loose || !queue.length) break; loose = true; continue; }
    total += batch.length;
    ask.said?.(`  ${loose ? 'more pages of templates' : batch[0]!.depth ? `${batch[0]!.depth === 1 ? 'one link' : `${batch[0]!.depth} links`} from the first routes` : 'the home page and the routes the code names'}: ${plural(batch.length, 'route')}`);
    const got: (RouteRead | { error: string })[] = new Array(batch.length), list = batch.map((c, i) => ({ c, i }));
    await Promise.all(Array.from({ length: Math.min(ask.jobs, list.length) }, async () => {
      for (let x = list.shift(); x; x = list.shift()) {
        try { got[x.i] = await readRoute(browser, new URL(x.c.path, origin).href, { width: ask.width, wait: ask.wait, timeout: ask.timeout, picture: true, fold: true }); }
        catch (error) { got[x.i] = { error: browser.isConnected() ? String((error as Error)?.message ?? error).split('\n')[0]! : 'closed' }; }
      }
    }));
    // A browser that closed under the reading (out of memory) reads nothing more: what it did not read is said as
    // not read, and not as routes that failed, so a crash does not pass for the site
    if (!browser.isConnected()) {
      for (const [i, c] of batch.entries()) if ('error' in got[i]! && got[i]!.error === 'closed') queue.push(c);
      for (const [i, c] of batch.entries()) if (!('error' in got[i]! && got[i]!.error === 'closed')) done(c, got[i]!, batch);
      closed = true; break;
    }
    for (const [i, c] of batch.entries()) done(c, got[i]!, batch);
  }
  function done(c: Candidate, r: RouteRead | { error: string }, batch: Candidate[]) {
    {
      // a template's page read: whether it drew anything its pages read before did not (one that did not load says
      // nothing either way)
      if (c.template) {
        const s = state(c.template); s.read++;
        if (!('error' in r)) { const before = s.seen.size; for (const d of drawsOf(r)) s.seen.add(d); s.grew = s.read === 1 || s.seen.size > before; }
      }
      if ('error' in r) { dropped.push({ path: c.path, why: /^(shows|answers) /.test(r.error) ? r.error : `did not load (${r.error})` }); return; }
      if (r.path !== c.path && (finals.has(r.path) || batch.some(x => x.path === r.path))) { dropped.push({ path: c.path, why: `goes to ${r.path}` }); return; }
      const same = prints.get(r.fingerprint);
      if (same) { dropped.push({ path: c.path, why: `draws the same page as ${same}` }); return; }
      if (r.path !== c.path) { known.add(r.path); const q = queue.findIndex(x => x.path === r.path); if (q >= 0) queue.splice(q, 1); }
      prints.set(r.fingerprint, r.path); finals.add(r.path); found.set(r.path, r.path === c.path ? c.how : `${c.how}, as ${c.path}`);
      read.push(r);
      ask.said?.(`  ${r.path}  ${r.reading.folds.length} ${r.reading.folds.length === 1 ? 'fold' : 'folds'}`);
      for (const link of r.links) {
        let u: URL; try { u = new URL(link); } catch { continue; }
        if (u.origin !== origin || /\.[a-z0-9]{2,5}$/i.test(u.pathname) && !/\.html?$/i.test(u.pathname)) continue;
        offer(u.pathname.replace(/(.)\/$/, '$1'), `linked from ${r.path}`, c.depth + 1, 3);
      }
    }
  }
  queue.sort(order);
  const unread = queue.map(c => ({ path: c.path, why: closed ? 'not read: the browser closed while the site was read (out of memory?)' : c.template && !room(c.template) && total < ask.max ? `a page of ${c.template}, of which ${state(c.template).read} were read and the last drew nothing new` : 'past the cap' }));
  read.sort((a, b) => (a.path === '/' ? -1 : b.path === '/' ? 1 : a.path.localeCompare(b.path)));
  return { read, found, unread, dropped, router };
}

/** The routes read again after the write, as they were found. */
async function readAgain(browser: Browser, routes: RouteRead[], ask: { width: number; wait: number; timeout: number; jobs: number }): Promise<Map<string, RouteRead | { error: string }>> {
  const out = new Map<string, RouteRead | { error: string }>(), list = [...routes];
  await Promise.all(Array.from({ length: Math.min(ask.jobs, list.length) }, async () => {
    for (let r = list.shift(); r; r = list.shift()) {
      try { out.set(r.path, await readRoute(browser, r.address, { width: ask.width, wait: ask.wait, timeout: ask.timeout, picture: true, fold: false })); }
      catch (error) { out.set(r.path, { error: String((error as Error)?.message ?? error).split('\n')[0]! }); }
    }
  }));
  return out;
}

// ── what changed ────────────────────────────────────────────────────────────

export interface Change {
  at: string; text: string; before: Look['box']; after: Look['box'];
  props: { p: string; from: string; to: string }[]; classes: { gone: string[]; added: string[] };
  /** a fold on this route asked it (or it takes the change from an element one did) */
  asked: boolean;
  /** its words stand out from their ground less than they did, and under 4.5:1: before and after */
  harder?: [number, number];
  /** where its line is, relative to the project */
  where: string | null;
}

/** Each element's style before and after, matched by its line and which of that line's elements it is. */
function changesOn(before: RouteRead, after: RouteRead, root: string): { changes: Change[]; compared: number; moving: number } {
  // a stamp ends in its file's hash, which a write changes: an element is known by its file, line, column and which
  // of that place's elements it is
  const key = (l: Look) => `${l.at.replace(/#[a-f0-9]{12}$/, '')}@${l.k}`, then = new Map(after.looks.map(l => [key(l), l]));
  // the elements a fold on this route asked of, and the elements round them that hand a value down
  const asked = new Set<string>();
  for (const fold of before.reading.folds) for (const piece of fold.pieces) {
    const mark = (n: number | undefined) => { const l = n === undefined ? undefined : before.looks[n]; if (l) asked.add(key(l)); };
    mark(piece.n);
    for (const c of piece.changes) { mark(c.written?.fromN); for (const r of c.written?.reached ?? []) mark(r); }
  }
  // and a list's label whose icon is resized: what is drawn round it moves with it
  for (const row of before.reading.rows ?? []) if (row.icon) for (const l of before.looks) if (l.text.includes(row.what)) asked.add(key(l));
  const changes: Change[] = []; let compared = 0, moving = 0;
  for (const b of before.looks) {
    const a = then.get(key(b));
    if (!a || a.text !== b.text) continue;
    if (a.moving || b.moving) { moving++; continue; }
    compared++;
    const props = KEYS.flatMap((p, i) => (b.s[i] !== a.s[i] ? [{ p, from: b.s[i] ?? '', to: a.s[i] ?? '' }] : []));
    const was = new Set(b.cls.split(/\s+/).filter(Boolean)), now = new Set(a.cls.split(/\s+/).filter(Boolean));
    const classes = { gone: [...was].filter(c => !now.has(c)), added: [...now].filter(c => !was.has(c)) };
    if (!props.length && !classes.gone.length && !classes.added.length) continue;
    // only its opacity, and no class of its own changed: a fade a script is playing (a reveal on scroll), not the write
    if (!classes.gone.length && !classes.added.length && props.every(p => p.p === 'opacity')) { moving++; compared--; continue; }
    const stamp = parseStamp(b.at);
    let where: string | null = null;
    if (stamp) { try { where = `${relative(root, stampedFile(root, stamp.source))}:${stamp.line}`; } catch { where = null; } }
    const read0 = b.text ? contrastOn(b.ink, b.ground) : 0, read1 = a.text ? contrastOn(a.ink, a.ground) : 0;
    changes.push({ at: b.at, text: b.text, before: b.box, after: a.box, props, classes, asked: asked.has(key(b)), where, ...(b.text && read1 < READ && read1 < read0 - 0.05 ? { harder: [Math.round(read0 * 10) / 10, Math.round(read1 * 10) / 10] as [number, number] } : {}) });
  }
  // an element inside one that was asked, whose only changes are ones it takes from that element, was asked too
  const inside = (x: Look['box'], y: Look['box']) => x[0] >= y[0] - 1 && x[1] >= y[1] - 1 && x[0] + x[2] <= y[0] + y[2] + 1 && x[1] + x[3] <= y[1] + y[3] + 1;
  for (const c of changes) if (!c.asked && !c.classes.gone.length && !c.classes.added.length && c.props.every(p => INHERITED.has(p.p)) && changes.some(o => o.asked && o !== c && inside(c.before, o.before) && c.props.every(p => o.props.some(q => q.p === p.p && q.to === p.to)))) c.asked = true;
  return { changes, compared, moving };
}

/** A change a person should look at first: no fold asked it, or its words are harder to read than before. */
const wrong = (c: Change) => !c.asked || !!c.harder;

// ── the numbers ─────────────────────────────────────────────────────────────

/** Text looks, and the share of text pieces drawn in a look the system names as a token (a role's first look, or a
 *  second look that more pieces carry than slips would make: roles.js `styled`). */
function numbers(roles: Role[] | undefined): { looks: number; pieces: number; tokened: number } {
  const text = (roles ?? []).filter(r => r.kind !== 'box' && r.kind !== 'picture');
  let looks = 0, pieces = 0, tokened = 0;
  for (const r of text) r.looks.forEach((l, k) => { looks++; pieces += l.pieces; if (!k || l.style) tokened += l.pieces; });
  return { looks, pieces, tokened };
}
const share = (n: { pieces: number; tokened: number }) => (n.pieces ? Math.round((100 * n.tokened) / n.pieces) : 0);

/** A fold's name as the writer says it (src/shape-write.ts, planShapeWrite). */
const foldName = (fold: FoldCode, reading: ShapeWriteReading, many: boolean) => `${fold.on}${many ? ` on ${new URL(reading.address).pathname}` : ''} into ${fold.into}${fold.style ? `, style ${fold.style + 1}` : ''}`;

/**
 * A tidy never trades a token for a hard-coded value: a piece drawn with a theme class (`text-muted`) or a value read
 * from a token (`var(--muted)`) is not folded into a style that is drawn with a literal (`text-[#666666]`), however
 * many pieces carry that literal. The other way round (a literal into a token) is what a tidy is for.
 * Returns the folds that would, each with the piece and why.
 */
export function tradesTokens(readings: ShapeWriteReading[]): ShapeWritePlan['skipped'] {
  const skipped: ShapeWritePlan['skipped'] = [];
  // a value written by hand in the class (`text-[#666666]`), or a colour of Tailwind's own palette (`bg-gray-100`):
  // neither is one of the project's tokens
  const PALETTE = /(?:^|:)(?:bg|text|border(?:-[trblxy])?|ring|outline|decoration|fill|stroke|from|via|to|divide|placeholder|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d+)?$/;
  const literal = (cls: string | undefined) => !!cls && ((/\[(?!var\()[^\]]*\]/.test(cls) && !/\[(?:length:|color:)?var\(/.test(cls)) || PALETTE.test(cls));
  const token = (cls: string | undefined) => !!cls && !literal(cls) && !/^(?:bg|text|border)-(?:white|black|transparent|current|inherit)$/.test(cls);
  for (const reading of readings) for (const fold of reading.folds) {
    if (!fold.model) continue;
    const model = new Map(fold.model.changes.map(c => [c.property, c.written]));
    for (const piece of fold.pieces) {
      const bad = piece.changes.find((c) => {
        const m = model.get(c.property), w = c.written;
        if (token(w?.cls) && literal(m?.cls)) return true;
        return !!w?.value && /var\(--/.test(w.value) && !!m && !m.cls && !!m.value && !/var\(--/.test(m.value);
      });
      if (bad) skipped.push({ fold: foldName(fold, reading, readings.length > 1), piece: `<${piece.tag}> "${piece.text}"`, reason: `${bad.property} ${bad.from} → ${bad.to}: it is drawn with a token (${bad.written?.cls ?? bad.written?.value}), and the style it would take is not one of the project's tokens (${model.get(bad.property)?.cls ?? model.get(bad.property)?.value}); a tidy never trades a token for a hard-coded value` });
    }
  }
  return skipped;
}

// WCAG 2's contrast of an ink (with its alpha, laid on the ground) against its ground
const lum = (c: readonly number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!); };
export const contrastOn = (ink: readonly number[], ground: readonly number[]) => {
  const a = ink[3] ?? 1, top = [0, 1, 2].map(i => ink[i]! * a + ground[i]! * (1 - a)), x = lum(top), y = lum(ground);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
// the line under which text is not read comfortably (WCAG 2, 1.4.3)
const READ = 4.5;

/**
 * A tidy never makes words harder to read: a fold that gives a piece an ink that stands out from the piece's own ground
 * less than 4.5:1, and less than it does now, is not written. (The fold's style may be drawn on another ground: a
 * white label on a dark chip is no style for a grey label on paper.)
 */
export function hurtsReading(routes: RouteRead[]): ShapeWritePlan['skipped'] {
  const skipped: ShapeWritePlan['skipped'] = [];
  for (const r of routes) for (const fold of r.reading.folds) for (const piece of fold.pieces) {
    const look = piece.n === undefined ? undefined : r.looks[piece.n];
    const ink = piece.changes.find(c => c.property === 'color');
    if (!look || !ink?.to) continue;
    const to = r.colours[ink.to];
    if (!to) continue;
    const now = contrastOn(look.ink, look.ground), then = contrastOn(to, look.ground);
    if (then < READ && then < now - 0.05) skipped.push({ fold: foldName(fold, r.reading, routes.length > 1), piece: `<${piece.tag}> "${piece.text}"`, reason: `color ${ink.from} → ${ink.to}: on its ground it would stand out ${then.toFixed(1)}:1, from ${now.toFixed(1)}:1 now; a tidy never makes words harder to read` });
  }
  return skipped;
}

/** A fold proposed and not written, because it is not sure enough: where, what it would change, and why not. */
export interface Proposed { route: string; fold: string; piece: string; change: string; odds: FoldOdds | null; why: string; /** the style it would take, as a designer names that role (names.js) */ into?: string }

const rolesUrl = new URL('../overlay/src/shape/roles.js', import.meta.url).href;
const namesUrl = new URL('../overlay/src/shape/names.js', import.meta.url).href;
/** Odds in bits, said as a person says them: "2 to 1", "even". */
const oddsWords = (bits: number) => { const r = 2 ** bits; return r >= 1.05 ? `${r >= 10 ? Math.round(r) : Math.round(r * 10) / 10} to 1` : r > 0.95 ? 'even odds' : `1 to ${Math.round((1 / r) * 10) / 10}`; };

/**
 * Only sure folds are written (docs/PRINCIPLES.md: where the signals do not agree, do not write it). Each fold carries
 * its odds from the reading (roles.js `odds`): the bits that the look it leaves was meant to be the one it takes, and
 * the signals against it. A fold is written when its bits reach the bar (roles.js `SURE`) and nothing speaks against
 * it; the rest are proposed on the proof page, each with why, and not written.
 */
async function gate(routes: RouteRead[]): Promise<{ keep: Set<FoldCode>; proposed: Proposed[]; bar: number }> {
  const { SURE } = await import(rolesUrl) as { SURE: number };
  const { roleName } = await import(namesUrl) as { roleName: (role: unknown, body: number) => { name: string } };
  const keep = new Set<FoldCode>(), proposed: Proposed[] = [], many = routes.length > 1;
  for (const r of routes) r.reading.folds.forEach((f, k) => {
    // the role it would take, said as a designer says it: "Label", not "Text smaller than body"
    const list = r.survey.roles?.list ?? [], body = list.find(x => /^(Body|Main text)$/.test(x.name))?.size ?? 16, role = list.find(x => x.name === f.into);
    const o = r.odds[k] ?? null;
    if (o && o.bits >= SURE && !o.against.length) { keep.add(f); return; }
    const first = f.pieces[0], seen = new Set<string>(), change = (first?.changes ?? []).flatMap(c => { const t = `${c.property} ${c.from} → ${c.to ?? '?'}`; if (seen.has(t) || c.from === c.to) return []; seen.add(t); return [t]; }).join(', ');
    proposed.push({ route: r.path, fold: foldName(f, r.reading, many), piece: first ? `<${first.tag}> "${first.text}"${f.pieces.length > 1 ? ` and ${f.pieces.length - 1} more` : ''}` : f.on, change, odds: o,
      ...(role ? { into: roleName(role, body).name } : {}),
      why: !o ? 'How sure it is was not read.' : o.against.length ? `${o.against.join('; ').replace(/^./, c => c.toUpperCase())}.` : `About ${oddsWords(o.bits)} that it was meant to be the look it takes; a write needs ${oddsWords(SURE)}.` });
  });
  // and the ones the reading itself held back, under the same bar
  for (const r of routes) for (const f of r.survey.doubts ?? []) {
    const list = r.survey.roles?.list ?? [], body = list.find(x => /^(Body|Main text)$/.test(x.name))?.size ?? 16, role = list.find(x => x.name === f.into), o = f.odds ?? null;
    proposed.push({ route: r.path, fold: `${f.on}${many ? ` on ${r.path}` : ''} into ${f.into}`, piece: `${f.on}${f.pieces > 1 ? ` and ${f.pieces - 1} more` : ''}`, change: f.changes.map(c => `${c.property} ${c.from} → ${c.to}`).join(', '), odds: o,
      ...(role ? { into: roleName(role, body).name } : {}),
      why: !o ? 'How sure it is was not read.' : o.against.length ? `${o.against.join('; ').replace(/^./, c => c.toUpperCase())}.` : `About ${oddsWords(o.bits)} that it was meant to be the look it takes; a write needs ${oddsWords(SURE)}.` });
  }
  return { keep, proposed, bar: SURE };
}

/**
 * The site's plan, a fold at a time: a fold is written whole or not at all. Moving some of a look's pieces into a
 * style and leaving the rest leaves the look on the page (nothing is tidier) and sets the moved pieces apart from the
 * ones left. So a fold any piece of which is not written (or would trade a token for a hard-coded value) is taken out,
 * and the site planned again, until every fold left is written whole. Planning reads files and writes nothing, so
 * this costs a few plans.
 */
export async function planWhole(root: string, routes: RouteRead[], options: { tokens?: boolean } = {}): Promise<ShapeWritePlan & { rounds: number; proposed: Proposed[]; bar: number }> {
  // only the folds sure enough are planned; the rest are proposed
  const { keep, proposed, bar } = await gate(routes);
  const sure = routes.map(r => ({ ...r, reading: { ...r.reading, folds: r.reading.folds.filter(f => keep.has(f)) } }));
  const readings = sure.map(r => r.reading), many = readings.length > 1, out = new Set<string>(), held: ShapeWritePlan['skipped'] = [];
  const hold = (list: ShapeWritePlan['skipped']) => { for (const s of list) if (!held.some(h => h.fold === s.fold && h.piece === s.piece && h.reason === s.reason)) held.push(s); };
  const guard = [...tradesTokens(readings), ...hurtsReading(sure)];
  for (const s of guard) out.add(s.fold);
  hold(guard);
  let plan: ShapeWritePlan, rounds = 0;
  for (;;) {
    rounds++;
    const kept = readings.map(r => ({ ...r, folds: r.folds.filter(f => !out.has(foldName(f, r, many))) }));
    plan = await planShapeWrite(root, kept, options);
    const fresh = [...new Set(plan.skipped.map(s => s.fold))].filter(n => !out.has(n));
    hold(plan.skipped);
    if (!fresh.length || rounds >= 12) break;
    for (const n of fresh) out.add(n);
  }
  // each fold taken out whole: its pieces that could have been written, said once
  for (const r of readings) for (const f of r.folds) {
    const name = foldName(f, r, many);
    if (!out.has(name)) continue;
    const said = new Set(held.filter(h => h.fold === name).map(h => h.piece));
    const rest = f.pieces.filter(p => !said.has(`<${p.tag}> "${p.text}"`));
    if (rest.length) held.push({ fold: name, piece: rest.length === 1 ? `<${rest[0]!.tag}> "${rest[0]!.text}"` : `<${rest[0]!.tag}> "${rest[0]!.text}" and ${rest.length - 1} more`, reason: 'the rest of its fold is not written, and a fold is written whole or not at all: moving some of a look\'s pieces leaves the look on the page' });
  }
  return { ...plan, skipped: held, folds: routes.reduce((n, r) => n + r.reading.folds.length, 0), rounds, proposed, bar };
}

/** The plan as the site command prints it: the diff, the edits, and what was not written, counted by reason. */
function describeSite(plan: ShapeWritePlan & { proposed?: Proposed[] }): string {
  const head = describeShapeWrite({ ...plan, skipped: [] });
  const skipped = plan.skipped.length ? `\nNot written (${plan.skipped.length}), by reason (each piece and its reason is on the proof page):\n${groupReasons(plan.skipped).map(reasonLine).join('\n')}\n` : '';
  const proposed = plan.proposed?.length ? `\nProposed, not written: not sure enough (${plan.proposed.length}):\n${plan.proposed.map(p => `  ${p.route}  ${p.piece}${p.into ? `, as a ${p.into.toLowerCase()}` : ''}: ${p.change}\n      ${p.why}`).join('\n')}\n` : '';
  return `${head}${skipped}${proposed}`;
}

// ── the proof page ──────────────────────────────────────────────────────────

type Rect = { x: number; y: number; w: number; h: number };
interface RouteProof {
  path: string; address: string; found: string; edits: ShapeWritePlan['edits']; changes: Change[]; compared: number;
  before: ReturnType<typeof numbers>; after: ReturnType<typeof numbers> | null; error?: string;
  crops: { rect: Rect; before: string; after: string }[]; more: number; thumb: string | null; folds: number;
}

/** Where the changes on a route are: their boxes, before and after, gathered into a few crops of the page. */
function cropsOf(changes: Change[], tall: number, width: number): { rects: Rect[]; more: number } {
  const pad = 40, near = 120;
  let groups: Rect[] = [];
  for (const c of changes) for (const b of [c.before, c.after]) {
    if (b[2] <= 0 || b[3] <= 0 || b[1] >= tall) continue;
    groups.push({ x: b[0] - pad, y: b[1] - pad, w: b[2] + 2 * pad, h: b[3] + 2 * pad });
  }
  // join what is near: until no two are within `near` of each other
  for (let joined = true; joined;) {
    joined = false;
    outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i]!, b = groups[j]!;
      if (a.x - near < b.x + b.w && b.x - near < a.x + a.w && a.y - near < b.y + b.h && b.y - near < a.y + a.h) {
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        groups[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
        groups.splice(j, 1); joined = true; break outer;
      }
    }
  }
  // Each place is shown near life size, side by side (about three quarters of it at a page's width): at least 720 by
  // 200 round what changed, so there is something to read it against. A place larger than that (a grid of a hundred
  // captions) is shown by its first corner, 720 by 520, and the rest is counted.
  const rects = groups.map((g) => {
    let { x, y, w, h } = g;
    if (w > 760 || h > 760) { w = Math.min(w, 720); h = Math.min(h, 520); }
    if (w < 720) { x -= (720 - w) / 2; w = 720; }
    if (h < 200) { y -= (200 - h) / 2; h = 200; }
    w = Math.min(w, width); x = Math.max(0, Math.min(x, width - w));
    y = Math.max(0, y); h = Math.min(h, tall - y);
    return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
  }).filter(g => g.h > 20).sort((a, b) => a.y - b.y || a.x - b.x).slice(0, 6);
  const shown = (b: Look['box']) => rects.some(r => b[0] < r.x + r.w && r.x < b[0] + b[2] && b[1] < r.y + r.h && r.y < b[1] + b[3]);
  return { rects, more: changes.filter(c => !shown(c.after)).length };
}

/** Crops of a picture, cut in the browser: JPEG data URLs, at most `scale` of their size. */
async function cut(browser: Browser, image: Buffer, rects: Rect[], scale = 1): Promise<string[]> {
  if (!rects.length) return [];
  const page = await browser.newPage();
  try {
    return await page.evaluate(async ({ src, rects, scale }) => {
      const img = new Image(); img.src = src; await img.decode();
      return rects.map((r) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(r.w * scale)); c.height = Math.max(1, Math.round(r.h * scale)); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); });
    }, { src: `data:image/jpeg;base64,${image.toString('base64')}`, rects, scale });
  } finally { await page.close(); }
}

const shown = (path: string) => { try { return decodeURIComponent(path); } catch { return path; } };
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const plural = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** One change of an element, in words: what it was and what it is. */
function changeWords(c: Change): string {
  const parts: string[] = [];
  const short = (p: string) => p.replace(/^border-(top|right|bottom|left)-color$/, 'border colour').replace(/^border-(top|bottom)-(left|right)-radius$/, 'corner').replace(/^padding-(top|right|bottom|left)$/, 'padding').replace('color', 'colour');
  const seen = new Set<string>();
  for (const p of c.props) { const k = `${short(p.p)}|${p.from}|${p.to}`; if (seen.has(k)) continue; seen.add(k); parts.push(`${short(p.p)} ${p.from} → ${p.to}`); }
  if (c.classes.gone.length || c.classes.added.length) parts.push(`class ${[...c.classes.gone.map(x => `−${x}`), ...c.classes.added.map(x => `+${x}`)].join(' ')}`);
  return `${c.text ? `“${c.text}”: ` : ''}${parts.join('; ')}${c.where ? ` · ${c.where}` : ''}${c.asked ? '' : ' · no fold asked this'}${c.harder ? ` · harder to read: ${c.harder[0]}:1 → ${c.harder[1]}:1` : ''}`;
}

/** An edit's change, drawn: the class or value it had struck through, then the one it takes. */
function changeHtml(change: string): string {
  const [main, ...rest] = change.split(/; (?=kept on the piece)/);
  const m = /^(.*?)( \(in .*\))?$/.exec(main!)!;
  const body = m[1]!.split(/, (?=[^,]*(?:→|^\+|^-))/).map((op) => {
    const arrow = /^(.*?)\s*→\s*(.*)$/.exec(op);
    if (arrow) return `<span class="was">${esc(arrow[1]!)}</span><span class="to">→</span><span class="now">${esc(arrow[2]!)}</span>`;
    if (op.startsWith('+ ')) return `<span class="to">+</span><span class="now">${esc(op.slice(2))}</span>`;
    if (op.startsWith('- ')) return `<span class="was">${esc(op.slice(2))}</span>`;
    return `<span>${esc(op)}</span>`;
  }).join(' ');
  return `${body}${m[2] ? `<span class="in">${esc(m[2].trim())}</span>` : ''}${rest.length ? `<span class="in">${esc(rest.join('; '))}</span>` : ''}`;
}

function unifiedHtml(plan: ShapeWritePlan): string {
  // describeShapeWrite's diff, file by file, coloured by line
  const text = describeShapeWrite({ ...plan, edits: [], skipped: [] });
  const files = text.split(/(?=^--- a\/)/m).filter(t => t.startsWith('--- a/'));
  return files.map((f) => {
    const name = /^--- a\/(.*)$/m.exec(f)?.[1] ?? '';
    const lines = f.split('\n').slice(2).filter(l => l !== '').map(l => `<span class="${l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : l.startsWith('@@') ? 'hunk' : ''}">${esc(l)}</span>`).join('\n');
    return `<details><summary><code>${esc(name)}</code></summary><pre class="diff">${lines}</pre></details>`;
  }).join('\n');
}

function tokensCss(): string {
  try {
    return readFileSync(fileURLToPath(new URL('../overlay/src/tokens.css', import.meta.url)), 'utf8')
      .replace(/:host\(:not\(\[data-scheme="light"\]\)\)/g, ':root').replace(/:host\(\[data-scheme="dark"\]\)/g, ':root[data-scheme="dark"]').replace(/:host,/g, ':root,').replace(/:host\b/g, ':root');
  } catch { return ''; }
}

/** The proof, as one HTML page with every picture in it. */
function proofHtml(p: {
  host: string; address: string; id: string | null; dry: boolean; plan: ShapeWritePlan & { proposed?: Proposed[] }; routes: RouteProof[];
  site: { before: ReturnType<typeof numbers>; after: ReturnType<typeof numbers> | null }; how: { label: string; n: number }[];
  unread: SiteRoutes['unread']; dropped: SiteRoutes['dropped']; at: string;
}): string {
  const { plan, routes, site } = p;
  const changed = routes.filter(r => r.changes.length || r.edits.length), quiet = routes.filter(r => !r.changes.length && !r.edits.length);
  const unasked = routes.reduce((n, r) => n + r.changes.filter(wrong).length, 0);
  // not written, by reason, with the pieces it held back said on hover
  // (on hover: each piece with its own reason, cut short; the file and line it names first)
  const reasons = groupReasons(plan.skipped).map(g => [g.reason, { n: g.n, said: [...g.details.slice(0, 8).map(d => (d.length > 180 ? `${d.slice(0, 179)}…` : d)), ...(g.details.length > 8 ? [`and ${g.details.length - 8} more`] : [])] }] as const);
  const fig = (hue: string, n: string, label: string, say: string) => `<div class="fig ${hue}" data-say="${esc(say)}" tabindex="0"><b${n.includes('<i>') ? ' class="two"' : ''}>${n}</b><span>${esc(label)}</span></div>`;
  const arrow = (a: number, b: number | null, unit = '') => (b === null || a === b ? `${a}${unit}` : `${a}${unit}<i>→</i>${b}${unit}`);
  const marks = (r: RouteProof, rect: Rect, side: 'before' | 'after') => r.changes.map((c) => {
    const b = c[side], x = ((b[0] - rect.x) / rect.w) * 100, y = ((b[1] - rect.y) / rect.h) * 100, w = (b[2] / rect.w) * 100, h = (b[3] / rect.h) * 100;
    if (x + w < 0 || y + h < 0 || x > 100 || y > 100) return '';
    return `<span class="mark${wrong(c) ? ' odd' : ''}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;width:${w.toFixed(2)}%;height:${h.toFixed(2)}%" data-say="${esc(changeWords(c))}" tabindex="0"></span>`;
  }).join('');
  const route = (r: RouteProof) => {
    const odd = r.changes.filter(wrong).length;
    const chips = [
      `<span class="chip mint" data-say="edits written that draw on this route">${plural(r.edits.length, 'edit')}</span>`,
      `<span class="chip sky" data-say="elements whose style changed, of ${r.compared} set against themselves">${plural(r.changes.length, 'element')} changed</span>`,
      `<span class="chip lilac" data-say="text looks on this route, before and after">${arrow(r.before.looks, r.after?.looks ?? null)} looks</span>`,
      `<span class="chip lilac" data-say="text drawn in a look the system names as a token">${arrow(share(r.before), r.after ? share(r.after) : null, '%')} in a token</span>`,
      ...(odd ? [`<span class="chip coral" data-say="changed though no fold on this route asked it, or its words are now harder to read: look at these first">${odd} to look at</span>`] : []),
      ...(r.error ? [`<span class="chip coral" data-say="${esc(r.error)}">not read after</span>`] : []),
    ].join('');
    const pairs = r.crops.map(c => `<div class="pair"><figure><figcaption>Before</figcaption><div class="shot"><img src="${c.before}" width="${c.rect.w}" height="${c.rect.h}" alt="">${marks(r, c.rect, 'before')}</div></figure><figure><figcaption>After</figcaption><div class="shot"><img src="${c.after}" width="${c.rect.w}" height="${c.rect.h}" alt="">${marks(r, c.rect, 'after')}</div></figure></div>`).join('');
    const edits = r.edits.length ? `<ul class="edits">${r.edits.map(e => `<li><code class="at">${esc(e.file)}:${e.line}</code><code class="ch">${changeHtml(e.change)}</code><span class="piece">${esc(e.piece)}</span></li>`).join('')}</ul>` : '';
    return `<section class="route" id="r${esc(r.path)}"><header><h3><a href="${esc(r.address)}">${esc(shown(r.path))}</a></h3><div class="chips">${chips}</div><p class="how">${esc(r.found)}${r.folds ? ` · ${plural(r.folds, 'fold')} proposed here` : ''}</p></header>${pairs}${r.more ? `<p class="how">and ${plural(r.more, 'more element')} changed outside the places shown</p>` : ''}${edits}</section>`;
  };
  const toy = `<svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="var(--pl-mint)"/><path d="M6.5 15.2h11M6.5 11.6h7.5M6.5 8h11" stroke="var(--pl-cut)" stroke-width="2.1" stroke-linecap="round"/><circle cx="17" cy="11.6" r="1.6" fill="var(--pl-cut)"/></svg>`;
  const lede = p.dry
    ? `Nothing was written. This is the plan: ${plural(plan.edits.length, 'edit')} in ${plural(plan.files.length, 'file')}, read from ${plural(routes.length, 'route')} of ${esc(p.host)}.`
    : `${plural(plan.edits.length, 'edit')} in ${plural(plan.files.length, 'file')}, written where every route that draws the line asked the same change. Read from ${plural(routes.length, 'route')} of ${esc(p.host)}, before and after.`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Site tidy proof</title>
<style>
${tokensCss()}
*{box-sizing:border-box}
html{background:var(--pl-desk);color:var(--pl-ink)}
body{margin:0;font:var(--pl-page-body);background:var(--pl-desk)}
main{max-width:var(--pl-page-max);margin:0 auto;padding:var(--pl-page-space-2) 16px var(--pl-page-space-4)}
h1,h2,h3{font-family:var(--pl-round);font-weight:800;letter-spacing:0;margin:0}
h1{font-size:40px;line-height:46px}
h2{font-size:24px;line-height:30px;margin:var(--pl-page-space-3) 0 18px}
h3{font-size:20px;line-height:26px}
h3 a{color:inherit;text-decoration:none}
h3 a:hover{text-decoration:underline;text-decoration-color:var(--pl-lilac);text-underline-offset:4px}
.top{display:flex;gap:18px;align-items:center}
.lede{max-width:60ch;margin:14px 0 0;color:var(--pl-ink-2)}
.undo{display:inline-flex;align-items:center;gap:8px;margin-top:18px;padding:8px 14px;border-radius:999px;background:var(--pl-pink-block);color:var(--pl-pink-block-on);font:var(--pl-card-code);font-weight:600}
.figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:16px;margin-top:var(--pl-page-space-1)}
.fig{position:relative;border-radius:16px;padding:16px 18px 14px;display:flex;flex-direction:column;gap:2px;outline:none}
.fig b{font-family:var(--pl-round);font-weight:800;font-size:30px;line-height:36px;font-variant-numeric:tabular-nums;white-space:nowrap}
.fig b.two{font-size:24px}
.fig b i{font-style:normal;opacity:.55;margin:0 4px;font-weight:600}
.fig span{font:var(--pl-card-label);letter-spacing:var(--pl-tracking-label)}
.lilac{background:var(--pl-lilac-face);color:var(--pl-lilac-ink)} .mint{background:var(--pl-mint-face);color:var(--pl-mint-ink)} .sky{background:var(--pl-sky-face);color:var(--pl-sky-ink)}
.butter{background:var(--pl-butter-face);color:var(--pl-butter-ink)} .coral{background:var(--pl-coral-face);color:var(--pl-coral-ink)} .pink{background:var(--pl-pink-face);color:var(--pl-pink-ink)}
[data-say]{position:relative}
[data-say]:hover::after,[data-say]:focus-visible::after{content:attr(data-say);position:absolute;left:0;bottom:calc(100% + 8px);z-index:9;width:max-content;max-width:min(440px,80vw);padding:6px 9px;border-radius:7px;background:var(--pl-ink);color:var(--pl-paper);font:var(--pl-card-meta);white-space:pre-line;pointer-events:none}
.rows{display:flex;flex-direction:column;gap:6px}
.row{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:12px;background:var(--pl-paper-2);font:var(--pl-page-small);outline:none}
.row .n{min-width:34px;text-align:center;padding:2px 8px;border-radius:999px;font:var(--pl-card-label);font-variant-numeric:tabular-nums}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.chip{padding:3px 10px;border-radius:999px;font:var(--pl-card-label);letter-spacing:var(--pl-tracking-label);font-variant-numeric:tabular-nums;outline:none}
.chip i,.fig i{font-style:normal;margin:0 4px;opacity:.6}
.how{margin:8px 0 0;font:var(--pl-page-meta);color:var(--pl-ink-2)}
.route{margin-top:var(--pl-page-space-2)}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px;align-items:start}
figure{margin:0}
figcaption{font:var(--pl-card-label);letter-spacing:var(--pl-tracking-caps);text-transform:uppercase;color:var(--pl-ink-2);margin-bottom:6px}
.shot{position:relative;border-radius:12px;overflow:hidden;background:var(--pl-paper-2);line-height:0}
.shot img{display:block;width:100%;height:auto}
.mark{position:absolute;border-radius:4px;box-shadow:0 0 0 2px var(--pl-mint),0 0 0 3px var(--pl-halo);outline:none}
.mark.odd{box-shadow:0 0 0 2px var(--pl-coral),0 0 0 3px var(--pl-halo)}
.mark:hover,.mark:focus-visible{background:color-mix(in oklab,var(--pl-mint) 18%,transparent)}
.mark.odd:hover{background:color-mix(in oklab,var(--pl-coral) 18%,transparent)}
.mark[data-say]:hover::after{bottom:calc(100% + 6px);line-height:17px}
.edits{list-style:none;margin:16px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.edits li{display:grid;grid-template-columns:minmax(180px,auto) 1fr;gap:4px 14px;padding:10px 14px;border-radius:12px;background:var(--pl-paper-2)}
.edits .at{font:var(--pl-card-code);color:var(--pl-ink-2)}
.edits .ch{font:var(--pl-card-code);display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.edits .piece{grid-column:2;font:var(--pl-card-meta);color:var(--pl-ink-2)}
.proposed li{grid-template-columns:auto 1fr;align-items:start}
.proposed li>div{display:flex;flex-direction:column;gap:4px;min-width:0}
.proposed .n{min-width:46px;text-align:center;padding:2px 8px;border-radius:999px;font:var(--pl-card-label);font-variant-numeric:tabular-nums;outline:none}
.proposed .why{color:var(--pl-ink)}
.proposed .n{justify-self:start;align-self:start}
.was{padding:1px 6px;border-radius:5px;background:var(--pl-coral-soft);color:var(--pl-coral-ink);text-decoration:line-through;text-decoration-thickness:1.5px}
.now{padding:1px 6px;border-radius:5px;background:var(--pl-mint-soft);color:var(--pl-mint-ink)}
.to{color:var(--pl-ink-2)} .in{font:var(--pl-card-meta);color:var(--pl-ink-2);margin-left:4px}
.shelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px}
.tile{display:flex;flex-direction:column;gap:6px;color:inherit;text-decoration:none}
.tile img{width:100%;height:auto;border-radius:10px;background:var(--pl-paper-2);transition:transform var(--pl-dur-feedback,160ms) var(--pl-ease-out,ease-out)}
.tile:hover img{transform:translateY(-2px)}
.tile b{font-family:var(--pl-round);font-weight:800;font-size:15px;line-height:20px;overflow-wrap:anywhere}
h3{overflow-wrap:anywhere}
.tile span{font:var(--pl-card-meta);color:var(--pl-ink-2)}
details{margin-top:6px}
summary{cursor:pointer;padding:8px 14px;border-radius:10px;background:var(--pl-paper-2);font:var(--pl-card-code)}
pre.diff{margin:6px 0 0;padding:12px 14px;border-radius:10px;background:var(--pl-paper-2);font:var(--pl-card-code);overflow-x:auto;line-height:18px}
pre.diff .add{color:var(--pl-mint-ink);background:var(--pl-mint-soft);display:inline-block;min-width:100%}
pre.diff .del{color:var(--pl-coral-ink);background:var(--pl-coral-soft);display:inline-block;min-width:100%}
pre.diff .hunk{color:var(--pl-sky)}
.foot{margin-top:var(--pl-page-space-3);font:var(--pl-page-meta);color:var(--pl-ink-2)}
@media (max-width:720px){h1{font:var(--pl-page-display-narrow);font-family:var(--pl-round);font-weight:800}.pair{grid-template-columns:1fr}.edits li{grid-template-columns:1fr}.edits .piece{grid-column:1}}
@media (prefers-reduced-motion:reduce){.tile img{transition:none}}
</style></head><body><main>
<div class="top">${toy}<div><h1>${p.dry ? 'The tidy, planned' : 'The tidy, across the site'}</h1></div></div>
<p class="lede">${lede}${unasked ? ` <strong>${plural(unasked, 'element')} changed that no fold asked for, or whose words are harder to read: they are outlined in coral.</strong>` : ''}</p>
${p.id ? `<div class="undo" data-say="takes back every file this wrote, whole or not at all">plumber fix --undo ${esc(p.id)}</div>` : ''}
<div class="figs">
${fig('lilac', String(routes.length), 'routes read', `${p.how.map(h => `${h.n} ${h.label}`).join('\n')}${p.unread.length ? `\n${p.unread.length} more found and not read` : ''}`)}
${fig('mint', String(plan.edits.length), 'edits written', `${plan.edits.length} edits from ${plan.folds} folds proposed across the routes`)}
${fig('sky', String(plan.files.length), 'files', plan.files.map(f => f.file).join('\n') || 'none')}
${fig('lilac', arrow(site.before.looks, site.after?.looks ?? null), 'text looks on the site', 'every route pooled: the looks its text is drawn in, before and after')}
${fig('mint', arrow(share(site.before), site.after ? share(site.after) : null, '%'), 'of text in a token', 'text pieces drawn in a look the system names as a token (a role’s style), before and after')}
${plan.proposed?.length ? fig('butter', String(plan.proposed.length), 'proposed, not sure enough', 'folds the reading proposes whose signals are not sure enough, or do not agree: listed below, not written') : ''}
${fig(unasked ? 'coral' : 'mint', String(unasked), unasked ? 'changes to look at' : 'changes nobody asked', unasked ? 'elements whose style changed though no fold asked it, or whose words are now harder to read' : 'every element that changed was one a fold asked for, and none is harder to read')}
</div>
${proposedHtml(plan.proposed ?? [], routes.length > 1)}
${reasons.length ? `<h2>Not written, and why</h2><div class="rows">${reasons.map(([k, g]) => `<div class="row" data-say="${esc(g.said.join('\n'))}" tabindex="0"><span class="n butter">${g.n}</span><span>${esc(k)}</span></div>`).join('')}</div>` : ''}
${p.unread.length || p.dropped.length ? `<h2>Found and not read</h2><div class="rows">${[...groupBy(p.unread), ...groupBy(p.dropped)].map(([why, paths]) => `<div class="row" data-say="${esc(paths.slice(0, 12).join('\n'))}${paths.length > 12 ? `\nand ${paths.length - 12} more` : ''}" tabindex="0"><span class="n lilac">${paths.length}</span><span>${esc(why)}</span></div>`).join('')}</div>` : ''}
<h2>${changed.length ? `${plural(changed.length, 'route')} the tidy touched` : 'No route changed'}</h2>
${changed.map(route).join('\n')}
${quiet.length ? `<h2>Read, and left as they were</h2><div class="shelf">${quiet.map(r => `<a class="tile" href="${esc(r.address)}">${r.thumb ? `<img src="${r.thumb}" width="360" height="225" alt="">` : ''}<b>${esc(shown(r.path))}</b><span>${r.before.looks} looks · ${share(r.before)}% in a token${r.error ? ` · not read after: ${esc(r.error)}` : ''}</span></a>`).join('')}</div>` : ''}
${plan.files.length ? `<h2>The code, file by file</h2>${unifiedHtml(plan)}` : ''}
<p class="foot">plumber shape --site${p.dry ? ' --dry' : ' --write'} · ${esc(p.address)} · ${esc(p.at)}</p>
</main></body></html>
`;
}

/** The folds proposed and not written: each with the piece, the change it would make, and why it is not sure enough. */
function proposedHtml(list: Proposed[], many: boolean): string {
  if (!list.length) return '';
  const items = list.map((p) => {
    // the badge: how likely it was meant, or "doubt" where a signal speaks against it; the signals on hover
    const doubt = !!p.odds?.against.length, say = p.odds ? [...p.odds.for, ...p.odds.against.map(a => `against: ${a}`)].join('\n') : '';
    const sure = `<span class="n ${doubt || !p.odds ? 'coral' : 'butter'}" data-say="${esc(say)}" tabindex="0">${doubt ? 'doubt' : p.odds ? `${Math.round(p.odds.sure * 100)}%` : '?'}</span>`;
    const change = p.change.split(', ').map(c => { const m = /^(\S+) (.*?) → (.*)$/.exec(c); return m ? `<span class="in">${esc(m[1]!)}</span><span class="was">${esc(m[2]!)}</span><span class="to">→</span><span class="now">${esc(m[3]!)}</span>` : `<span>${esc(c)}</span>`; }).join(' ');
    return `<li>${sure}<div><code class="ch">${p.change ? change : esc(p.fold)}</code><span class="piece">${esc(p.piece)}${p.into ? `, as a ${esc(p.into.toLowerCase())}` : ''}${many ? ` on ${esc(shown(p.route))}` : ''}</span><span class="piece why">${esc(p.why)}</span></div></li>`;
  }).join('');
  return `<h2>Proposed, not written: not sure enough</h2><p class="how">The reading proposes these and the write leaves them alone: the signals are too weak, or one of them points the other way. The badge says how likely it is that the look was meant to be the one it would take, or “doubt” where a signal disagrees. Hover it for the signals.</p><ul class="edits proposed">${items}</ul>`;
}

function groupBy(list: { path: string; why: string }[]): [string, string[]][] {
  const m = new Map<string, string[]>();
  for (const x of list) { const k = x.why.replace(/^a page of (.*), of which \d+ were read and the last drew nothing new$/, 'pages of $1, which draw nothing its pages read did not').replace(/^goes to .*/, 'goes to a route already read').replace(/^draws the same page as .*/, 'draws the same page as a route already read').replace(/^answers \d+$/, 'answers with an error'); (m.get(k) ?? m.set(k, []).get(k)!).push(x.path); }
  return [...m].sort((a, b) => b[1].length - a[1].length);
}

// ── the command ─────────────────────────────────────────────────────────────

export interface SiteAsk {
  root: string; url: string; seeds: string[]; write: boolean; tokens: boolean; open: boolean; json: boolean;
  max: number; width: number; wait: number; timeout: number;
  out?: (text: string) => void; err?: (text: string) => void;
}

/** `plumber shape --site [--write]`: the site found, read, planned, written as one transaction, and proved. */
export async function shapeSiteCommand(ask: SiteAsk): Promise<{ id: string | null; proof: string | null; plan: ShapeWritePlan }> {
  const out = ask.out ?? ((t: string) => process.stdout.write(t)), err = ask.err ?? ((t: string) => process.stderr.write(t));
  const root = await realpath(resolve(ask.root));
  const { launchChromium } = await import('./craft-run.js');
  const { jobs, free } = readersFor();
  err(`Reading the site at ${ask.url}, ${plural(jobs, 'route')} at a time (${(free / 1e9).toFixed(1)} GB free), ${ask.max} routes at most.\n`);
  const t0 = Date.now();
  let browser = await launchChromium();
  try {
    const site = await readSite(browser, { root, origin: ask.url, seeds: ask.seeds, max: ask.max, width: ask.width, wait: ask.wait, timeout: ask.timeout, jobs, said: line => err(`${line}\n`) });
    // (a browser that closed under the reading: a fresh one for what comes after)
    if (!browser.isConnected()) browser = await launchChromium();
    if (!site.read.length) throw new Error(`No route of ${ask.url} could be read${site.dropped.length ? `: ${site.dropped.slice(0, 3).map(d => `${d.path} ${d.why}`).join('; ')}` : ''}.`);
    // how each was found, counted
    const how = new Map<string, number>();
    for (const r of site.read) { const h = site.found.get(r.path) ?? ''; const k = /^linked from/.test(h) ? 'linked from pages read' : /^named in (.*?)(,|$)/.exec(h)?.[1] ? `named in ${/^named in (.*?)(,|$)/.exec(h)![1]}` : h.split(',')[0]!; how.set(k, (how.get(k) ?? 0) + 1); }
    const howList = [...how].map(([label, n]) => ({ label, n }));
    out(`${plural(site.read.length, 'route')} read in ${Math.round((Date.now() - t0) / 1000)}s: ${howList.map(h => `${h.n} ${h.label}`).join(', ')}.\n`);
    if (site.router.how.length) out(`Router files read: ${site.router.how.join('; ')}.${site.router.patterns.length ? ` Templates: ${site.router.patterns.map(p => p.pattern).join(', ')}.` : ''}\n`);
    if (site.unread.length) out(`${plural(site.unread.length, 'more route')} found and not read (${[...groupBy(site.unread)].map(([w, ps]) => `${ps.length} ${w}`).join('; ')}); --max ${site.read.length + site.unread.length} reads them all.\n`);
    if (site.dropped.length) out(`Set aside: ${site.dropped.map(d => `${d.path} ${d.why}`).join('; ')}.\n`);
    out('\n');

    const t1 = Date.now(), plan = await planWhole(root, site.read, { tokens: ask.tokens });
    out(describeSite(plan));
    err(`Planned in ${Math.round((Date.now() - t1) / 1000)}s, ${plural(plan.rounds, 'round')}.\n`);
    const before = new Map(site.read.map(r => [r.path, numbers(r.survey.roles?.list)]));
    const run = await import(runUrl) as { pooled: (site: { pages: Survey[] }) => { roles: { list: Role[] } } | null };
    const siteBefore = numbers(run.pooled({ pages: site.read.map(r => r.survey) })?.roles.list);

    let id: string | null = null, after: Map<string, RouteRead | { error: string }> | null = null;
    if (ask.write && plan.files.length) {
      const done = await applyShapeWrite(root, plan);
      id = done.id;
      out(`\nWritten to ${plural(done.files.length, 'file')}, as one change.\n  → take it back: plumber fix --undo ${done.id}\n`);
      // the dev server's update: a page loaded now is drawn from the files as written
      await new Promise(r => setTimeout(r, 2500));
      err(`Reading the ${plural(site.read.length, 'route')} again, after the write.\n`);
      after = await readAgain(browser, site.read, { width: ask.width, wait: ask.wait, timeout: ask.timeout, jobs });
    } else if (ask.write) out('\nNothing to write.\n');

    // each route's proof
    const proofs: RouteProof[] = [];
    for (const r of site.read) {
      const a = after?.get(r.path), ok = a && !('error' in a) ? a : null;
      const diff = ok ? changesOn(r, ok, root) : { changes: [], compared: 0, moving: 0 };
      const path = r.path, onRoute = new RegExp(` on ${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} into `);
      const lines = new Set(diff.changes.map(c => c.where).filter(Boolean));
      const edits = plan.edits.filter(e => (site.read.length > 1 ? onRoute.test(e.fold) : true) || lines.has(`${e.file}:${e.line}`));
      const { rects, more } = cropsOf(diff.changes, Math.min(r.tall, ok?.tall ?? r.tall), ask.width);
      const [befores, afters, thumb] = await Promise.all([
        r.image ? cut(browser, r.image, rects) : Promise.resolve([] as string[]),
        ok?.image ? cut(browser, ok.image, rects) : Promise.resolve([] as string[]),
        r.image && !diff.changes.length ? cut(browser, r.image, [{ x: 0, y: 0, w: ask.width, h: Math.min(900, r.tall) }], 0.25).then(x => x[0] ?? null) : Promise.resolve(null),
      ]);
      proofs.push({
        path, address: r.address, found: site.found.get(path) ?? '', edits, changes: diff.changes, compared: diff.compared,
        before: before.get(path)!, after: ok ? numbers(ok.survey.roles?.list) : null, ...(a && 'error' in a ? { error: a.error } : {}),
        crops: rects.map((rect, k) => ({ rect, before: befores[k] ?? '', after: afters[k] ?? '' })).filter(c => c.before && c.after), more, thumb, folds: r.reading.folds.length,
      });
    }
    const okAfter = after ? [...after.values()].filter((x): x is RouteRead => !('error' in x)) : [];
    const siteAfter = after ? numbers(run.pooled({ pages: okAfter.map(r => r.survey) })?.roles.list) : null;

    // per route, in a line each
    if (after) {
      out(`\nRoute by route (text looks before → after, edits that draw there, elements changed):\n`);
      for (const p of proofs) out(`  ${p.path.padEnd(28)} looks ${p.before.looks} → ${p.after?.looks ?? '?'}  ${share(p.before)}% → ${p.after ? share(p.after) : '?'}% in a token  ${plural(p.edits.length, 'edit')}  ${p.changes.length} changed${p.changes.some(wrong) ? `, ${p.changes.filter(wrong).length} to look at (not asked, or harder to read)` : ''}${p.error ? `  (not read after: ${p.error})` : ''}\n`);
      out(`  The site: looks ${siteBefore.looks} → ${siteAfter?.looks ?? '?'}, ${share(siteBefore)}% → ${siteAfter ? share(siteAfter) : '?'}% of text in a token.\n`);
    }

    // the proof page, in the cache folder beside the write's history
    let proof: string | null = null;
    if (ask.write || plan.edits.length) {
      ignoreCache(root);
      const dir = join(cacheDirectory(root), 'shape-site');
      await mkdir(dir, { recursive: true });
      proof = join(dir, `${id ?? `plan-${new Date().toISOString().replace(/[:.]/g, '-')}`}.html`);
      await writeFile(proof, proofHtml({ host: new URL(ask.url).host, address: ask.url, id, dry: !ask.write || !id, plan, routes: proofs, site: { before: siteBefore, after: siteAfter }, how: howList, unread: site.unread, dropped: site.dropped, at: new Date().toISOString() }));
      out(`\nThe before and after, route by route: ${proof}\n`);
      if (ask.open) openFile(proof);
    }
    if (ask.json) out(`${JSON.stringify({ id, proof, routes: proofs.map(p => ({ path: p.path, found: p.found, edits: p.edits.length, changed: p.changes.length, toLookAt: p.changes.filter(wrong).length, looks: [p.before.looks, p.after?.looks ?? null], tokened: [share(p.before), p.after ? share(p.after) : null] })), edits: plan.edits.length, files: plan.files.map(f => f.file), skipped: plan.skipped.length, proposed: plan.proposed.map(p => ({ route: p.route, piece: p.piece, change: p.change, bits: p.odds?.bits ?? null, sure: p.odds?.sure ?? null, why: p.why })), unread: site.unread.length })}\n`);
    return { id, proof, plan };
  } finally { await browser.close(); }
}

function openFile(file: string): void {
  if (!existsSync(file) || process.env.CI) return;
  const [cmd, args] = process.platform === 'darwin' ? ['open', [file]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', file]] : ['xdg-open', [file]];
  try { spawn(cmd as string, args as string[], { detached: true, stdio: 'ignore' }).unref(); } catch { /* the path is printed */ }
}
