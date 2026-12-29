import { availableParallelism, totalmem } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { cacheDirectory, environment, ignoreCache } from './paths.js';
import { UsageError } from './errors.js';
import { ask, desktop, hold, inside, open, reloaded, settle, shareFiles, sleep, tag, timed } from './craft-page.js';
import type { Browser, Page } from './craft-page.js';
import { hasAnswers, judge } from './craft-judge.js';
import type { Grey } from './craft-judge.js';
import { takeProbes } from './craft-probe.js';
import { FOCUS_RULE, walkFocus } from './craft-focus.js';
import { SHEETS_RULE, sheetCollisions, carriedSheets, sheetMap, type SheetMap } from './craft-sheets.js';
import type { FocusWalk } from './craft-focus.js';
import { docsUrl } from '../overlay/src/rule-docs.js';
import { BOUND_RULES, boundInSource } from '../overlay/src/pack-tells.js';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeFinding } from './messages.js';
import { isComponentJSX, jsxLocation } from './session/source-location.js';
import { swapClasses } from './session/props.js';
import { styledRefusal } from './session/styled-css.js';
import { tool } from './report.js';
import type { Declaration, Finding, Report, Site } from './report.js';

/** One craft finding as the page reports it (overlay/src/craft-run.js), with its source site. */
export interface CraftRecord {
  rule: string; title: string; because: string; action: string;
  /** the laws of UX the rule measures (overlay/src/laws.js); [] when its root is not one; null when unmapped */
  laws?: { id: string; name: string }[] | null;
  text: string; value: unknown; confidence: number | null;
  evidence: Record<string, unknown>;
  /** what decided it: a fixed rule over the drawn page, or a model reading the words (evidence.model names which) */
  /** the page's own fix: classes to write on the element, or advice in words */
  /** its place in the page (craft-headless.js pathKey), for a picture of it */
  path?: string;
  suggest?: { kind: string; from?: string; to?: string; text?: string; why?: string; site?: { file: string; line: number; column: number } } | null;
  /** the background colours behind the element as it was judged, its own first, then each ancestor's out to the first
   *  solid one, joined by `|`: a translucent colour in its fix is matched to a token as drawn there (styled-css.ts) */
  surface?: string;
  /** a finding about a habit (one per page): every place it was found, each with the classes its fix swaps there */
  places?: { file: string; line: number; column: number; text: string; from?: string; to?: string; chain?: { file: string; line: number; column: number }[] }[];
  /** the rule's place in the order of what matters (overlay/src/craft-spec.js TIER_NAMES): 0 access … 4 advisory */
  tier?: number | null;
  /** false when the element sits inside a component's own drawing rather than being the root it draws (overlay
   *  craft-run.js componentRoot); absent when not known */
  root?: boolean;
  by?: 'rule' | 'model'; soft?: boolean; judged?: boolean; file: string | null; line: number | null; column: number | null; component: string | null; tag: string; count: number;
}
export interface CraftPage { route: string; url: string; read: number; complete: boolean; findings: CraftRecord[]; spec?: unknown;
  /** false when the page was still loading or changing at the time limit and was read as it stood */
  settled?: boolean;
  /** the views the page held when it was read (overlay craft-headless.js pairsHeld) */
  held?: string[];
  /** the views of the page its checks asked for that couldn't be taken (larger text, dark…): the checks that read them
   *  didn't run, so the count is short. A laptop that slept in the middle of a read lost one (MetalUI, 2026-12-12) */
  lost?: string[];
  /** questions the read sent to the dev server or to Plumber that got no answer at all: what they would have told it is
   *  missing, so the count is short (overlay/src/net.js) */
  unanswered?: number;
  /** findings on the page as loaded (what the overlay reads), before other widths, states and the keyboard walk */
  atLoad?: number;
  /** the findings its progress line said, grouped as the report groups them */
  count?: number;
  /** a proof run only: the errors checks threw on this page (the engine hides them, so a broken check looks like a quiet one) */
  thrown?: { rule: string; error: string }[];
  /** the keyboard walk: places walked, how many showed focus, and each whose ring an element around it draws */
  focus?: FocusWalk }
export interface CraftRunOptions { url: string; routes: string[]; root: string; timeout: number; viewport?: { width: number; height: number }; pairs?: boolean; probe?: boolean; probeBudget?: number; probeDrag?: boolean; judge?: boolean; scope?: string; recordProbe?: string; proof?: { without: string[] };
  /** a narrow run: only these checks, with only the readings and gestures they ask for */
  only?: string[];
  /** the folders the config's `exclude` leaves out: what the page draws from them is not judged */
  left?: (file: string) => boolean }

const missing = `The headless run needs Playwright, an optional dependency.
  → npm i -D playwright && npx playwright install chromium
  Set PLUMBER_CHROMIUM to use an installed Chrome or Chromium instead.`;

async function playwright(): Promise<{ chromium: import('playwright').BrowserType }> {
  try { return await import('playwright') as unknown as { chromium: import('playwright').BrowserType }; }
  catch { throw new UsageError(missing); }
}

interface Spinner { at: string; t0: number; t1: number }
interface Recorded { spinners: Spinner[]; shifts: { t: number; value: number; input: boolean; at: string[] }[]; now: number }

/** The page while its responses wait, and after: skeletons and spinners, fast and slow. Null when it fetches nothing. */
async function takeHeld(browser: Browser, url: string, timeout: number): Promise<unknown> {
  const slow = await inside(browser, url, { viewport: desktop }, timeout, async page => {
    const gate = await hold(page, 2000);
    await open(page, url, timeout, false);
    // the first response has been waiting a second: the skeletons are on the page
    for (let waited = 0; gate.first() === null && waited < 3000; waited += 100) await sleep(100);
    if (gate.first() === null) return null;
    const wait = gate.first()! + 1000 - performance.now();
    if (wait > 0) await sleep(wait);
    const during = await ask<{ at: string; h: number; n: number }[]>(page, { op: 'skeletons' });
    const mark = (await ask<Recorded>(page, { op: 'recorded' })).now;
    // every response is in, and the page has settled
    while (performance.now() < (gate.last() ?? 0) + 800) await sleep(100);
    await settle(page);
    const after = await ask<{ at: string; h: number | null; n: number | null }[]>(page, { op: 'heights', keys: during.map(item => item.at) });
    const recorded = await ask<Recorded>(page, { op: 'recorded' });
    const skeletons = during.map((item, index) => {
      const landed = after[index]!;
      const shift = recorded.shifts.filter(entry => entry.t > mark && !entry.input && entry.at.some(place => place === item.at || place.startsWith(`${item.at}>`))).reduce((sum, entry) => sum + entry.value, 0);
      return { at: item.at, before: { h: item.h, n: item.n }, after: { h: landed.h, n: landed.n }, shift };
    });
    return { skeletons, spinners: recorded.spinners };
  });
  if (!slow) return null;
  const fast = await inside(browser, url, { viewport: desktop }, timeout, async page => {
    const gate = await hold(page, 50);
    await open(page, url, timeout, false);
    for (let waited = 0; gate.first() === null && waited < 3000; waited += 100) await sleep(100);
    await settle(page);
    return (await ask<Recorded>(page, { op: 'recorded' })).spinners;
  });
  const longest = (list: Spinner[], at: string) => list.filter(item => item.at === at).reduce<number | null>((most, item) => Math.max(most ?? 0, item.t1 - item.t0), null);
  const spinners = [...new Set(slow.spinners.map(item => item.at))].map(at => ({ at, fast: longest(fast, at), slow: longest(slow.spinners, at) }));
  return { skeletons: slow.skeletons, spinners };
}

/** Does anything at a scroll container's edges change with how far it is scrolled? Its content hidden, so only the container's own painting is compared. */
async function takeScrolled(browser: Browser, url: string, timeout: number): Promise<unknown> {
  return inside(browser, url, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, timeout, async page => {
    await open(page, url, timeout, false);
    await settle(page);
    const found = (await ask<{ k: string; hasMask: boolean }[]>(page, { op: 'scrollers' })).slice(0, 12);
    const out: { k: string; cue: boolean }[] = [];
    for (const item of found) {
      if (item.hasMask) { out.push({ k: item.k, cue: true }); continue; }
      try {
        const bands: Buffer[][] = [];
        for (const at of ['start', 'end']) {
          const r = await ask<{ x: number; y: number; w: number; h: number } | null>(page, { op: 'prep', key: item.k, at });
          if (!r || r.h > 760 || r.w < 40) throw new Error('out of view');
          await sleep(80);
          const clip = (y: number) => ({ x: Math.max(0, r.x + 2), y, width: Math.max(8, Math.min(r.w - 16, 390 - r.x - 2)), height: 12 });
          bands.push([await page.screenshot({ clip: clip(r.y + 2) }), await page.screenshot({ clip: clip(r.y + r.h - 14) }), await page.screenshot({ clip: clip(r.y + r.h / 2 - 6) })]);
        }
        const [start, end] = bands as [Buffer[], Buffer[]];
        const same = start[0]!.equals(end[0]!) && start[1]!.equals(end[1]!) && start[0]!.equals(start[2]!) && start[1]!.equals(start[2]!);
        out.push({ k: item.k, cue: !same });
      } catch (error) {
        // a container that can't be framed says nothing; a page that went away or reloaded loses the whole view
        if (page.isClosed() || reloaded(error)) throw error;
      }
    }
    await ask(page, { op: 'unprep' });
    return out;
  });
}

const quiet = (what: string) => (error: unknown) => { if (process.env.PLUMBER_DEBUG) process.stderr.write(`craft: ${what}: ${(error as Error).message}\n`); return null; };
/** A view of the page that was asked for and couldn't be taken. Its checks stay quiet, and the page says its count is
 *  short: a page that lost its larger-text view in a laptop's sleep was counted clean of text that doesn't grow. */
const LOST = Symbol('lost');
const lost = (what: string) => (error: unknown) => { quiet(what)(error); return LOST; };
/** The views by name, as the progress line says them. */
const VIEWS: Record<string, string> = { dark: 'in dark mode', bigtext: 'with larger text', scrolled: 'scrolled on a phone', held: 'with its responses held back', data: 'with other data in its tables' };
/** "its view with larger text", "its views with larger text and with other data in its tables" */
export const lostSaid = (views: string[]) => {
  const said = views.map(view => VIEWS[view] ?? view);
  return `its view${said.length === 1 ? '' : 's'} ${said.length < 3 ? said.join(' and ') : `${said.slice(0, -1).join(', ')} and ${said.at(-1)}`}`;
};

/**
 * The larger-text reality (docs/briefs/realities.md): the page as someone has it who set their browser's default text
 * size to 24px instead of 16px. The default is the browser's own setting, changed here through the debugging protocol;
 * if it did not take (a probe sized `medium` is not 24px), nothing is returned and the checks that read it stay quiet.
 */
const LARGER_TEXT = 24;
async function takeLargerText(browser: Browser, url: string, timeout: number): Promise<unknown> {
  return inside(browser, url, { viewport: desktop }, timeout, async page => {
    await open(page, url, timeout, false);
    await settle(page);
    const medium = await page.evaluate(() => { const i = document.createElement('i'); i.style.cssText = 'font-size:medium;position:absolute;visibility:hidden'; document.body.append(i); const v = parseFloat(getComputedStyle(i).fontSize); i.remove(); return v; });
    if (Math.abs(medium - LARGER_TEXT) > 0.5) throw new Error(`the default text size stayed at ${medium}px`);
    return ask(page, { op: 'snapshot' });
  }, async page => {
    const session = await page.context().newCDPSession(page);
    await session.send('Page.setFontSizes' as never, { fontSizes: { standard: LARGER_TEXT, fixed: Math.round(LARGER_TEXT * 13 / 16) } } as never);
  });
}

/**
 * Dark and larger text taken on the open page: switched, read, put back. Dark is taken here when the page's code never
 * asks for the scheme or listens for it to change (its stylesheets follow a switch by themselves); larger text through
 * the same browser setting a reopening uses. Undefined for a condition this page can't take live; the caller opens a
 * page for it. If the page doesn't come back as it was, it is opened again before the main read.
 */
async function liveConditions(main: Page, url: string, timeout: number, needs: { dark: boolean; bigtext?: boolean; data?: boolean }): Promise<{ dark?: unknown; bigtext?: unknown; data?: unknown; settled?: boolean }> {
  const out: { dark?: unknown; bigtext?: unknown; data?: unknown; settled?: boolean } = {};
  if (!needs.dark && !needs.bigtext && !needs.data) return out;
  // what the page draws, in one pass: each element's box, colours and size of text (a snapshot took seconds on Twenty)
  const digest = () => main.evaluate(() => {
    let h = 0; const add = (s: string) => { for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; };
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest('plumb-overlay')) continue;
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      // sizes to the nearest 8px: a clock's or a counter's words change width as they tick, and read exactly that was
      // "not back as it was" and a whole new load on every ticking page. A switch left on (larger text, dark) still
      // shows in the colours and the font size
      add(`${el.tagName}${Math.round(r.x / 8)},${Math.round(r.y / 8)},${Math.round(r.width / 8)},${Math.round(r.height / 8)}${s.color}${s.backgroundColor}${s.fontSize}`);
    }
    return `${h}:${document.body.innerText.length}`;
  });
  const before = await digest().catch(() => null);
  if (!before) return out;
  if (needs.dark) {
    try {
      await main.emulateMedia({ colorScheme: 'dark' });
      await settle(main, 2000);
      out.dark = await ask(main, { op: 'snapshot' });
    } catch (error) { quiet('dark live')(error); delete out.dark; }
    finally { await main.emulateMedia({ colorScheme: null }).catch(() => {}); }
  }
  if (needs.bigtext) {
    const session = await main.context().newCDPSession(main).catch(() => null);
    if (session) try {
      await session.send('Page.setFontSizes' as never, { fontSizes: { standard: LARGER_TEXT, fixed: Math.round(LARGER_TEXT * 13 / 16) } } as never);
      await settle(main, 2000);
      const medium = await main.evaluate(() => { const i = document.createElement('i'); i.style.cssText = 'font-size:medium;position:absolute;visibility:hidden'; document.body.append(i); const v = parseFloat(getComputedStyle(i).fontSize); i.remove(); return v; });
      if (Math.abs(medium - LARGER_TEXT) <= 0.5) out.bigtext = await ask(main, { op: 'snapshot' });
    } catch (error) { quiet('bigtext live')(error); }
    finally { await session.send('Page.setFontSizes' as never, { fontSizes: { standard: 16, fixed: 13 } } as never).catch(() => {}); await session.detach().catch(() => {}); }
  }
  // other data: the page stretches a table's column with other words and puts it back (a page of its own took 12 s on
  // Twenty, beside the scrolled one, 2026-12-02)
  if (needs.data) {
    try { await settle(main, 2000); out.data = await ask(main, { op: 'otherdata' }); }
    catch (error) { quiet('data live')(error); delete out.data; }
  }
  if (out.dark === undefined && out.bigtext === undefined && out.data === undefined) return out;
  // back as it was: the same snapshot as before the switch, or the page opened again
  await settle(main, 2000);
  let after = await digest().catch(() => null);
  if (after !== before) { await settle(main, 3000); after = await digest().catch(() => null); }
  if (after !== before) {
    if (process.env.PLUMBER_TIME) process.stderr.write('time pair live: the page did not come back as it was; opened again\n');
    // the main read comes after, on this page: one still loading at the limit is read as it stands, and says so
    // a reopening that fails (the dev server gone) is said as a page still loading, not an end to every route's check
    try { await open(main, url, timeout, true); out.settled = await settle(main, Math.min(timeout, 30000)); }
    catch (error) { quiet('reopen')(error); out.settled = false; }
  }
  return out;
}

/** The pairs this page gives a reason to take, handed to the page that is read. A pair that fails is a rule that stays quiet. */
type Needs = { dark: boolean; scrolled: boolean; held: boolean; bigtext?: boolean; data?: boolean; dataLive?: boolean };
type PageTakes = Map<string, Promise<unknown>>;
/** The conditions taken on a page of their own (scrolled, which needs a phone, the held responses, other data). Starting
 *  them as the main page opened, beside its settling, was tried: they slowed the settling as much as they saved
 *  (Twenty, 2026-12-02), so they start once the page has settled. */
function startPageTakes(browser: Browser, url: string, timeout: number, needs: Partial<Needs>, takes: PageTakes = new Map()): PageTakes {
  if (needs.scrolled && !takes.has('scrolled')) takes.set('scrolled', takeScrolled(browser, url, timeout).catch(lost('scrolled')));
  if (needs.held && !takes.has('held')) takes.set('held', takeHeld(browser, url, timeout).catch(lost('held')));
  // other data: the page opened once more, only when it has a table; the page itself stretches a column and puts it back
  if (needs.data && !needs.dataLive && !takes.has('data')) takes.set('data', inside(browser, url, { viewport: desktop }, timeout, async page => {
    await open(page, url, timeout, false); await settle(page); return ask(page, { op: 'otherdata' });
  }).catch(lost('data')));
  return takes;
}
async function takePairs(browser: Browser, url: string, main: Page, timeout: number, early: PageTakes = new Map()): Promise<{ lost: string[]; given: string[]; settled?: boolean | undefined }> {
  // asked once the page has settled: what it fetches on mount (a list loading its rows) comes after the overlay is ready
  await settle(main);
  const needs = await ask<Needs>(main, { op: 'needs' });
  // PLUMBER_LIVE_PAIRS=0: every condition on a page of its own, as before (to compare)
  const allLive = environment('LIVE_PAIRS') !== '0';
  const pages = startPageTakes(browser, url, timeout, { ...needs, dataLive: allLive }, early);
  const missing: string[] = [], given: string[] = [];
  const give = async (condition: string, data: unknown) => { if (data === LOST) { missing.push(condition); return; } if (data) given.push(condition); if (process.env.PLUMBER_TIME) process.stderr.write(`time main pair-done ${condition}\n`); if (process.env.PLUMBER_DEBUG) process.stderr.write(`craft: ${condition} pair ${JSON.stringify(data)?.slice(0, 600)}\n`); if (data) await ask(main, { op: 'pair', condition, data }); };
  // each condition is a page of its own: taken side by side, handed over in the same order (taken one after another
  // they were 45 s of cal.com's 109 s apps page, 2026-11-29)
  const takes: [string, Promise<unknown>][] = [];
  // dark and larger text on the open page itself, switched and put back, when the page follows a switch: each was a
  // reload of its own, four side by side, 16-21 s each on Twenty (2026-12-02). The page must come back as it was,
  // since the main read comes after: a page that doesn't is opened again.
  // the pages that must be opened start loading first; the live switches run on the main page while they load
  const scheme = needs.dark ? await main.evaluate(() => (globalThis as unknown as { __plumbScheme?: { asked: boolean; listens: boolean } }).__plumbScheme ?? null).catch(() => null) : null;
  // PLUMBER_LIVE_PAIRS=0: every condition on a page of its own, as before (to compare)
  const darkLive = environment('LIVE_PAIRS') !== '0' && !!scheme && (!scheme.asked || scheme.listens);
  if (needs.dark && !darkLive) takes.push(['dark', inside(browser, url, { viewport: desktop, colorScheme: 'dark' }, timeout, async page => {
    await open(page, url, timeout, false); await settle(page); return ask(page, { op: 'snapshot' });
  }).catch(lost('dark'))]);
  // one started early that the settled page no longer needs is waited for and left out
  for (const condition of ['scrolled', 'held']) if (pages.has(condition)) takes.push([condition, needs[condition as keyof Needs] ? pages.get(condition)! : pages.get(condition)!.then(() => null)]);
  const live = liveConditions(main, url, timeout, { dark: needs.dark && darkLive, bigtext: !!needs.bigtext && allLive, data: !!needs.data && allLive });
  // dark that didn't take on the open page is opened on a page of its own
  if (needs.dark && darkLive) takes.push(['dark', live.then(found => found.dark !== undefined ? found.dark : inside(browser, url, { viewport: desktop, colorScheme: 'dark' }, timeout, async page => {
    await open(page, url, timeout, false); await settle(page); return ask(page, { op: 'snapshot' });
  }).catch(lost('dark')))]);
  // larger text that didn't take on the open page is opened on a page of its own
  if (needs.bigtext) takes.push(['bigtext', live.then(found => found.bigtext !== undefined ? found.bigtext : takeLargerText(browser, url, timeout).catch(lost('bigtext')))]);
  if (pages.has('data')) takes.push(['data', needs.data ? pages.get('data')! : pages.get('data')!.then(() => null)]);
  // other data that didn't take on the open page is opened on a page of its own
  else if (needs.data) takes.push(['data', live.then(found => found.data !== undefined ? found.data : inside(browser, url, { viewport: desktop }, timeout, async page => {
    await open(page, url, timeout, false); await settle(page); return ask(page, { op: 'otherdata' });
  }).catch(lost('data')))]);
  // nothing is handed over until the switches on the open page are done: one that reopens the page wipes what it was
  // given, and the scrolled view handed over first was lost on every page that didn't come back as it was
  const back = await live;
  const started = Date.now();
  for (const [condition, taken] of takes) { await give(condition, await taken); if (process.env.PLUMBER_TIME) process.stderr.write(`time pair ${condition} ready at ${Date.now() - started} ms\n`); }
  return { lost: missing, given, settled: back.settled };
}

// The windows a page is read in: a full HD monitor, an HD laptop (the main read's own), an iPhone, a large Samsung phone.
// A layout that holds at one width and breaks at another is the commonest thing a read at one width cannot see.
const WINDOWS = [{ width: 1920, height: 1080 }, desktop, { width: 390, height: 844 }, { width: 412, height: 915 }];
const HOVERS = 6; // things tried under the pointer, per width

/** What the main read does not see: spacing at the other window widths, and words that meet other words at every
 *  width, at rest and with the pointer over each thing that listens for it. A hover presses nothing; each width is a
 *  page of its own. Spacing is the engine's whole read of the page at that width, kept for the rules that own a gap,
 *  a margin or a padding, so a finding here is the one the main read would make in a window that size. */
/** The desktop findings the width pass checks again on their own element: what is only close on a desktop and may touch
 *  in a narrower window. */
const AGAIN = new Set(['craft/declared-gap']);
async function takeStates(browser: Browser, url: string, timeout: number, root: string, desktopFound: CraftRecord[] = []): Promise<CraftRecord[]> {
  // side by side: each width is a page of its own, and most of its time is waiting for the pointer's effects
  const each = await Promise.all(WINDOWS.map(async viewport => {
    const out: CraftRecord[] = [], width = viewport.width;
    // a dev server that reloads the page once (it found a new dependency) takes the overlay away mid-read: once more
    const read = () => inside(browser, url, { viewport, reducedMotion: 'no-preference' }, timeout, async page => {
      tag(page, `w${width}`);
      const kept = out.length;
      try {
      await open(page, url, timeout, true);
      await settle(page);
      const note = (list: CraftRecord[], hover: boolean) => { for (const record of list) out.push({ ...record, evidence: { ...record.evidence, width, hover } }); };
      if (width !== desktop.width) {
        // what changes with the width: spacing, and a box that only scrolls once the window is narrow (a command line
        // cut mid-word at 390px with no cue that more is there, 0.12.0-rc.1 review)
        const spacing = new Set([...await ask<string[]>(page, { op: 'spacing' }), 'craft/scroll-cue']);
        const found = (await ask<{ findings: CraftRecord[] }>(page, { timeout, grey: false, scope: null })).findings.filter(record => spacing.has(record.rule));
        // the desktop's close places, asked again here on their own element: touching in this window is the finding
        for (const record of width < desktop.width ? desktopFound : []) {
          if (!AGAIN.has(record.rule) || !record.path || record.evidence?.touching === true) continue;
          if (found.some(other => other.rule === record.rule && other.path === record.path)) continue;
          const again = await ask<{ title: string; because: string; evidence: Record<string, unknown> } | null>(page, { op: 'again', key: record.path, rule: record.rule, file: record.file, line: record.line }).catch(() => null);
          if (again?.evidence?.touching === true) found.push({ ...record, title: again.title, because: again.because, evidence: { ...record.evidence, touching: true, closest: again.evidence.closest } });
        }
        if (process.env.PLUMBER_DEBUG) process.stderr.write(`craft: spacing at ${width}px ${JSON.stringify(found.map(record => `${record.rule} ${record.file}:${record.line}`))}\n`);
        note(found, false);
        // its before picture, in this window: at the desktop width the change can't be seen (a gap that closes only at
        // 390px pictured at 1272px twice, MetalUI 0.12.0-rc.6 review)
        await photograph(page, found, root, width).catch(() => {});
      }
      note(await ask<CraftRecord[]>(page, { op: 'collisions' }), false);
      for (const key of await ask<string[]>(page, { op: 'hovers', budget: HOVERS })) {
        const at = await ask<{ cx: number; cy: number } | null>(page, { op: 'frame', key });
        if (!at) continue;
        await page.mouse.move(at.cx, at.cy, { steps: 3 });
        await sleep(450); // what the pointer brought in has arrived
        note(await ask<CraftRecord[]>(page, { op: 'collisions' }), true);
        await page.mouse.move(0, 0);
        await sleep(150);
      }
      } catch (error) { out.length = kept; throw error; }
    });
    await read().catch(read).catch(quiet(`states at ${width}px`));
    return out;
  }));
  return each.flat();
}

// when a finding from another state is true: said in the title, since at rest the page will not show it. Every width
// that showed it is named, so a finding of the phones alone reads as one
const when = (record: CraftRecord): string => {
  const widths = (record.evidence.widths as number[]).filter(width => width !== desktop.width), hover = record.evidence.hover === true;
  const sizes = widths.map(width => `${width}px`);
  const windows = sizes.length > 1 ? `in windows ${sizes.slice(0, -1).join(', ')} and ${sizes.at(-1)} wide` : `in a window ${sizes[0]} wide`;
  const parts = [...(widths.length ? [windows] : []), ...(hover ? ['with the pointer over it'] : [])];
  return parts.length ? ` Seen ${parts.join(', ')}.` : '';
};

// A dev server bound to one address family answers on `localhost` but not on `127.0.0.1` (Vite on ::1), or the
// reverse: the first loopback name that answers is the one the run opens. Any other host is used as given.
export async function reachable(base: string): Promise<string> {
  const loopback = ['127.0.0.1', 'localhost', '[::1]'], given = new URL(base);
  if (!loopback.includes(given.hostname)) return base;
  for (const host of [given.hostname, ...loopback.filter(name => name !== given.hostname)]) {
    const url = new URL(base); url.hostname = host;
    try { await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(2000) }); return url.href; } catch { /* the next name */ }
  }
  return base;
}

/** Chromium for a run that reads pages: the one PLUMBER_CHROMIUM names, else Playwright's, else the Chrome or Edge installed
 *  on this machine (a Playwright update removes its old browser, and the person has one right there). */
export async function launchChromium({ headless = true }: { headless?: boolean } = {}): Promise<Browser> {
  const { chromium } = await playwright();
  const executablePath = process.env.PLUMBER_CHROMIUM || process.env.PLUMB_CHROMIUM || undefined;
  try { return await chromium.launch({ headless, ...(executablePath ? { executablePath } : {}) }); }
  catch (error) {
    if (!executablePath && /Executable doesn't exist/.test((error as Error).message)) for (const channel of ['chrome', 'msedge']) {
      const browser = await chromium.launch({ headless, channel }).catch((why: Error) => why);
      if (!(browser instanceof Error)) return browser;
      // one that is installed and would not open says why; one that is not installed is passed over
      if (!/is not found|Executable doesn't exist/.test(browser.message)) throw new UsageError(`${channel === 'chrome' ? 'Chrome' : 'Edge'} is installed, and could not be opened: ${browser.message.split('\n')[0]}\n  → npx playwright install chromium`);
    }
    if ((headless ? /Executable doesn't exist|Failed to launch/ : /Executable doesn't exist/).test((error as Error).message)) throw new UsageError(`Chromium is not installed.\n  → npx playwright install chromium\n  Set PLUMBER_CHROMIUM to use an installed Chrome or Chromium instead.`);
    throw error;
  }
}

/** Whether the app's page loads plumber's overlay itself (plumber wired into its dev server). */
async function loadsOverlay(browser: Browser, url: string): Promise<boolean> {
  // a dev server with plumber answers its client with a script; without it the answer is a 404 or the app's own page
  // (a single-page app's fallback). That is known in one request, not after a page load and a 5 s wait (cal.com, 2026-11-29)
  const served = await fetch(new URL('/__plumb/client.js?direct=1', url), { signal: AbortSignal.timeout(10000) })
    .then((r) => r.ok && /javascript/.test(r.headers.get('content-type') ?? ''), () => true);
  // served: the main page shows whether it really loads (craftRun brings plumber's own copy if it doesn't). Opening a
  // page here only to see it cost 5.6 s of Twenty's 52 s check (2026-12-02).
  return served;
}

/**
 * The page check with no setup: an app whose dev server doesn't load plumber's overlay gets it from plumber's own
 * server (the one `plumber serve --overlay` runs for hosts plumber can't wire), added to every page this run opens.
 * Only plumber's own headless browser sees it; the app and its files are not touched.
 */
async function carryOverlay(browser: Browser, root: string, base: string): Promise<() => Promise<void>> {
  // Kept between checks (page-server.ts): reading the whole project took about 24 s on cal.com, on every check.
  // PLUMBER_KEEP_MS=0 keeps the old way, a server inside this check that ends with it.
  let daemon: { info: { port: number; token: string }; close(): Promise<void> };
  const { keepFor, keptServer } = await import('./page-server.js');
  if (keepFor() > 0) {
    const kept = await keptServer(root, new URL(base).origin);
    if (kept.started) process.stderr.write(`Plumber's server stays on for ${Math.round(keepFor() / 60_000)} minutes after this check, so the next one starts at once.\n`);
    daemon = { info: kept.server, close: async () => {} };
  } else {
    const { serve } = await import('./session/server.js');
    // page: no discovery file is written, so a server the person runs later isn't refused, and nothing is left behind
    daemon = await serve({ root, overlay: true, origin: new URL(base).origin, port: 0, page: true, pageFirst: true });
  }
  const client = `http://127.0.0.1:${daemon.info.port}/__plumb/client.js`;
  // Before the page's first script: lift React's cap on recorded creation lines, as plumb() does where it is installed.
  // Brought in later, the overlay found a big page already drawn past 10,000 elements, and which elements lost their
  // line changed with timing (cal.com's event setup, 2026-11-26: 15 findings named one wrapper line in one run only).
  const early = `(() => { const lift = (r) => { const i = r && r.currentDispatcherRef; if (!i || typeof i !== 'object' || !('recentlyCreatedOwnerStacks' in i)) return;
      try { Object.defineProperty(i, 'recentlyCreatedOwnerStacks', { configurable: true, get: () => 0, set() {} }); } catch {} };
    const h = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
    if (h && typeof h === 'object') { for (const r of h.renderers?.values?.() ?? []) lift(r); const inject = h.inject; if (typeof inject === 'function') h.inject = function (r) { lift(r); return inject.apply(this, arguments); }; return; }
    const renderers = new Map();
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers, supportsFiber: true, isDisabled: false, checkDCE() {}, onCommitFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
      inject(r) { lift(r); const id = renderers.size + 1; renderers.set(id, r); return id; } }; })();`;
  const script = `(() => { if (window !== window.top || !/^https?:$/.test(location.protocol)) return; const add = () => { if (document.querySelector('script[data-plumb-token]')) return;
    const s = document.createElement('script'); s.type = 'module'; s.src = ${JSON.stringify(client)}; s.dataset.plumbToken = ${JSON.stringify(daemon.info.token)}; document.head.append(s); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add(); })();`;
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options = {}) => { const context = await newContext({ ...options, bypassCSP: true }); await context.addInitScript(early); await context.addInitScript(script); return context; };
  browser.newPage = async (options = {}) => { const context = await browser.newContext(options), page = await context.newPage(); page.once('close', () => { context.close().catch(() => {}); }); return page; };
  return () => daemon.close();
}

/**
 * A proof run (docs/briefs/new-check.md §6a): every page this run opens is judged without the named checks, and the
 * errors checks throw are kept (overlay/src/craft.js reads globalThis.__plumbProof).
 */
/**
 * Every page this run opens says it is a page check's (globalThis.__plumbCheck): what only a person sees, the dock's
 * readiness list, is not asked for. Its answer needs the whole-app report, and while that was built every question the
 * read asked waited behind it (33 s inside Twenty's dev server, 2026-11-30).
 */
function stampsKnown(browser: Browser, stamps: () => boolean): void {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options = {}) => { const context = await newContext(options); await context.addInitScript(`globalThis.__plumbStamps = ${stamps()};`); return context; };
  browser.newPage = async (options = {}) => { const context = await browser.newContext(options), page = await context.newPage(); page.once('close', () => { context.close().catch(() => {}); }); return page; };
}
/**
 * Whether the page's own code asks for the colour scheme (matchMedia('(prefers-color-scheme: …)')) and whether it listens
 * for it to change. A page that asks once and never listens has to be opened dark to be seen dark; any other follows the
 * open page switched to dark, which takes a fraction of a reload (Twenty: each reopening 16-21 s, 2026-12-02).
 */
const SCHEME_ASKED = `(() => { const m = window.matchMedia; if (typeof m !== 'function') return; const rec = globalThis.__plumbScheme = { asked: false, listens: false };
  const proto = window.MediaQueryList && MediaQueryList.prototype, onchange = proto && Object.getOwnPropertyDescriptor(proto, 'onchange');
  window.matchMedia = function (query) { const list = m.call(this, query); if (!/prefers-color-scheme/.test(String(query))) return list; rec.asked = true;
    const add = list.addEventListener.bind(list), old = typeof list.addListener === 'function' ? list.addListener.bind(list) : null;
    list.addEventListener = (type, fn, options) => { if (type === 'change') rec.listens = true; return add(type, fn, options); };
    if (old) list.addListener = (fn) => { rec.listens = true; return old(fn); };
    if (onchange && onchange.set) Object.defineProperty(list, 'onchange', { configurable: true, get() { return onchange.get.call(list); }, set(fn) { rec.listens = true; onchange.set.call(list, fn); } });
    return list; }; })();`;
function headlessRun(browser: Browser): void {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options = {}) => { const context = await newContext(options); await context.addInitScript('globalThis.__plumbCheck = true;'); await context.addInitScript(SCHEME_ASKED); return context; };
  browser.newPage = async (options = {}) => { const context = await browser.newContext(options), page = await context.newPage(); page.once('close', () => { context.close().catch(() => {}); }); return page; };
}

function proofRun(browser: Browser, without: string[], only: string[] = []): void {
  const script = `globalThis.__plumbProof = { without: ${JSON.stringify(without)}, only: ${JSON.stringify(only)}, thrown: [] };`;
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options = {}) => { const context = await newContext(options); await context.addInitScript(script); return context; };
  browser.newPage = async (options = {}) => { const context = await browser.newContext(options), page = await context.newPage(); page.once('close', () => { context.close().catch(() => {}); }); return page; };
}

/** Open every route in headless Chromium and run the craft engine over the whole page. */
/** How many routes to read at once after the first: PLUMBER_JOBS, else about a third of the cores and one per 6 GB of
 * memory, at most 3. A route opens four or five pages at its busiest (its widths and paired views beside it), all
 * asking one dev server, so 16 GB reads two at a time. */
function routeJobs(): number {
  const asked = Number(process.env.PLUMBER_JOBS);
  if (Number.isInteger(asked) && asked >= 1) return asked;
  return Math.max(1, Math.min(3, Math.floor(availableParallelism() / 3), Math.floor(totalmem() / 6e9)));
}

export async function craftRun(options: CraftRunOptions): Promise<CraftPage[]> {
  const browser = await launchChromium();
  shareFiles(browser);
  let stopOwn: (() => Promise<void>) | undefined;
  try {
    const pages: CraftPage[] = [];
    // a kept server answers one address; when it serves this app under another loopback name, that name is used, so a
    // slow 'localhost' (taken as 127.0.0.1 on a busy machine) never throws away the 24 s the server cost to start
    const base = await (await import('./page-server.js')).keptAlias(options.root, await reachable(options.url));
    headlessRun(browser); // before the first page: the page asking whether plumber is installed asked for readiness too
    if (!await timed(null, 'loads-overlay', () => loadsOverlay(browser, new URL(options.routes[0] ?? '/', base).href))) {
      process.stderr.write('Plumber isn\'t set up in this app\'s dev server, so the check brings its own copy into its own browser. Your app isn\'t changed.\n');
      stopOwn = await timed(null, 'carry-overlay', () => carryOverlay(browser, options.root, base));
    }
    // whether the host stamps JSX, which readiness used to tell the overlay: its own copy here never does, an installed
    // plumber does. Untold, every unstamped element waited 3 s and was read as a stamping host's library element:
    // cal.com's event setup read 36 elements, not 88 (2026-11-30)
    stampsKnown(browser, () => !stopOwn);
    if (options.proof || options.only?.length) proofRun(browser, options.proof?.without ?? [], options.only);
    // one line per page on stderr as it is done: a check of ten routes was fifteen silent minutes, read as a hang (first-run
    // review, round 0). stdout stays the report alone, so --json and --agent are unchanged
    let done = 0;
    // pages are read a few at a time, each in its own context: ten routes one after another took about 15 minutes on a
    // site of ten pages (0.12.0-rc.1 review). The first is read alone, since it decides whether the check carries its own
    // overlay; PLUMBER_JOBS sets how many after it (1 reads them one by one).
    let carrying: Promise<() => Promise<void>> | undefined;
    // who brings each stylesheet, read from the project once, when the page's stylesheets are checked
    let sheets: SheetMap | undefined;
    const sheetsAsked = options.probe !== false && !options.scope && (!options.only?.length || options.only.includes(SHEETS_RULE));
    const readRoute = async (route: string, index: number): Promise<void> => {
      const url = new URL(route, base).href, began = Date.now();
      // motion on: a page loaded with reduced motion hides every animation from every rule
      let page = await browser.newPage({ reducedMotion: 'no-preference', viewport: options.viewport ?? desktop });
      tag(page, 'main');
      try {
        try { await open(page, url, options.timeout, true); }
        catch (error) {
          // the dev server answers plumber's client but the page doesn't load it (a Next app wired only halfway): the
          // check brings its own copy, as for an app without plumber, and opens the page again
          if (stopOwn || !(error instanceof UsageError) || !/has no React Plumber overlay/.test(error.message)) throw error;
          // a dev server's first visit compiles the app (Twenty: 4,886 modules) and the overlay comes after the wait:
          // the page is opened once more, compiled now, before deciding it has none (2026-12-02)
          let loads = false;
          try { await open(page, url, options.timeout, true); loads = true; } catch { /* still none: the check's own copy */ }
          if (!loads) {
            if (!carrying) process.stderr.write('Plumber isn\'t set up in this app\'s pages, so the check brings its own copy into its own browser. Your app isn\'t changed.\n');
            // routes read side by side wait on one carrying; one that fails is forgotten, so the next route tries again
            carrying ??= timed(null, 'carry-overlay', () => carryOverlay(browser, options.root, base)).catch(error => { carrying = undefined; throw error; });
            stopOwn = await carrying;
            await page.close().catch(() => {});
            page = await browser.newPage({ reducedMotion: 'no-preference', viewport: options.viewport ?? desktop });
            tag(page, 'main');
            await open(page, url, options.timeout, true);
          }
        }
        // the route's own code and data first: a page judged while its route was still being fetched (a dev server
        // compiles a route on its first visit) was judged as its loading screen (algorecall's /login: 14 elements of 118)
        // a page still loading at the limit is read as it stands, and said to be (a dev server's first compile of a
        // data route took longer than the limit on cal.com, and the half-drawn page was read in silence, 2026-11-26)
        let settled = await settle(page, Math.min(options.timeout, 30000));
        // a view the checks asked for that couldn't be taken leaves its checks quiet: said, and the count is short
        let missing: string[] = [], given: string[] = [];
        if (options.pairs !== false) {
          const taken = await timed(page, 'pairs', () => takePairs(browser, url, page, options.timeout));
          missing = taken.lost; given = taken.given;
          // the page the main read reads is the reopened one: its settling is the one that counts
          if (taken.settled !== undefined) settled = taken.settled;
        }
        if (options.probe !== false && (!options.only?.length || (await ask<{ probe?: boolean }>(page, { op: 'needs' })).probe)) {
          const list = await takeProbes(browser, url, options.timeout, { budget: options.probeBudget ?? 24, drag: options.probeDrag === true, ...(options.scope ? { scope: options.scope } : {}), ...(options.recordProbe ? { record: options.recordProbe } : {}) }).catch(quiet('probes'));
          if (process.env.PLUMBER_DEBUG) process.stderr.write(`craft: probes ${JSON.stringify(list)?.slice(0, 1500)}\n`);
          if (list?.length) await ask(page, { op: 'probes', list });
        }
        // the grey band is looked at only when there is an eye to ask (--judge) or answers already kept
        const asking = options.judge === true, grey = asking || await hasAnswers(options.root);
        // a page that reloads while it is read (a file saved, a dev server's watcher) is waited for and read again, twice
        // at most; then it is said in plain words, not as the browser library's own error (U66, 2026-11-20)
        let result!: Omit<CraftPage, 'route' | 'url'> & { route: string; url: string; grey?: Grey[] };
        try { result = await ask(page, { timeout: options.timeout, grey, scope: options.scope ?? null }); }
        catch (error) {
          if (!reloaded(error)) throw error;
          throw new Error(`${url} kept reloading while Plumber was reading it, for 30 s (a file changing, or the dev server restarting). Run it again once the page is still.`);
        }
        // a page that reloaded after its views were handed over (a dev server that came back after a laptop's sleep,
        // a saved file) was read without them: those are lost too
        for (const condition of given) if (result.held && !result.held.includes(condition) && !missing.includes(condition)) missing.push(condition);
        // folders the person left out (`exclude`) are left out here, before pictures, fixes, counts and the JSON see them;
        // so is what an installed package draws in its own look
        if (options.left) result.findings = leaveOut(result.findings, options.root, options.left);
        const packaged = new Map<string, number>();
        result.findings = notTheApps(result.findings, options.root, packaged);
        await timed(page, 'photograph', () => photograph(page, result.findings, options.root));
        // what the page shows as loaded; other widths, states and the keyboard walk add to it
        const loaded = new Set(result.findings);
        if (process.env.PLUMBER_DEBUG && result.grey) process.stderr.write(`craft: grey ${JSON.stringify(result.grey)?.slice(0, 800)}\n`);
        if (result.grey) {
          // a model is never asked when CI is set: the answers kept in the project are all there is
          for (const record of await judge(page, result.grey, { root: options.root, asking: asking && !process.env.CI })) { result.findings.push(record); loaded.add(record); }
          delete result.grey;
        }
        // a narrow run reads the other widths only when one of its checks owns spacing there, is the one about words
        // meeting, or the one about a box that only scrolls once the window is narrow
        const widths = !options.only?.length || options.only.includes('craft/text-collision') || options.only.includes('craft/scroll-cue') || (await ask<string[]>(page, { op: 'spacing' })).some(id => options.only!.includes(id));
        if (options.probe !== false && !options.scope && widths) {
          // one finding per place: the main read's, else the first state that shows it (widest first, at rest first),
          // with every width that showed it
          const place = (record: CraftRecord) => `${record.rule}|${record.file}:${record.line}:${record.column}`;
          const seen = new Set(result.findings.map(place)), first = new Map<string, CraftRecord>();
          // a place the main read found that a narrower window shows broken (two parts that touch only on a phone): the
          // narrowest such window's record, and its pictures, stand for it (MetalUI 0.12.0-rc.7 review: a declared gap
          // pictured at 1272px after the fix, "No visible change", where 390px showed 0px become 12px)
          const worse = new Map<string, CraftRecord>();
          for (const record of await timed(page, 'states', () => takeStates(browser, url, options.timeout, options.root, result.findings.filter(record => AGAIN.has(record.rule)))).catch(quiet('states')) ?? []) {
            if (seen.has(place(record))) {
              const main = result.findings.find(found => place(found) === place(record)), had = worse.get(place(record));
              if (main && pageSeverity(record) === 'error' && pageSeverity(main) !== 'error' && (!had || (record.evidence.width as number) < (had.evidence.width as number))) worse.set(place(record), record);
              continue;
            }
            const kept = first.get(place(record));
            if (!kept) first.set(place(record), { ...record, evidence: { ...record.evidence, widths: [record.evidence.width] } });
            else if (!(kept.evidence.widths as number[]).includes(record.evidence.width as number)) (kept.evidence.widths as number[]).push(record.evidence.width as number);
          }
          for (const record of first.values()) {
            // the picture from the narrowest width that showed it becomes the finding's before picture
            const narrow = Math.min(...(record.evidence.widths as number[]).filter(width => width !== desktop.width));
            if (Number.isFinite(narrow) && record.file && record.path) {
              const key = fixKey(recordKey(record, options.root)), shots = shotsDirectory(options.root);
              // a header shared by several routes is pictured once, by the first: the others take its width
              if (await rename(join(shots, `${key}-before@${narrow}.png`), join(shots, `${key}-before.png`)).then(() => true, () => false)) pictured.set(key, narrow);
              if (pictured.has(key)) record.evidence = { ...record.evidence, pictured: pictured.get(key) };
            }
            result.findings.push({ ...record, title: record.title + when(record) });
          }
          const shots = shotsDirectory(options.root);
          for (const [at, narrow] of worse) {
            const found = result.findings.find(record => place(record) === at), width = narrow.evidence.width as number;
            if (!found || !narrow.file || !narrow.path) continue;
            // named as the width pass named its picture; the desktop record's surface (read only on the main pass) kept
            const key = fixKey(recordKey(narrow, options.root));
            if (await rename(join(shots, `${key}-before@${width}.png`), join(shots, `${key}-before.png`)).then(() => true, () => false)) pictured.set(key, width);
            const swapped = { ...narrow, ...(found.surface ? { surface: found.surface } : {}), evidence: { ...narrow.evidence, widths: [width], ...(pictured.has(key) ? { pictured: pictured.get(key) } : {}) } };
            result.findings[result.findings.indexOf(found)] = { ...swapped, title: swapped.title + when(swapped) };
          }
        }
        // the keyboard walk: what shows when each place has focus, and who draws it (src/craft-focus.ts)
        let focus: FocusWalk | undefined;
        if (options.probe !== false && !options.scope && (!options.only?.length || options.only.includes(FOCUS_RULE))) {
          const walked = await timed(page, 'focus', () => walkFocus(page)).catch(quiet('focus'));
          if (walked) { focus = walked.walk; result.findings.push(...walked.records); }
        }
        // another page's stylesheet on this one, proved by switching its rule off (src/craft-sheets.ts)
        if (sheetsAsked) {
          const records = await timed(page, 'sheets', () => sheetCollisions(page, options.root, sheets ??= sheetMap(options.root))).catch(quiet('sheets'));
          if (records) { result.findings.push(...records); for (const record of records) loaded.add(record); }
        }
        const thrown = options.proof ? await page.evaluate(() => (globalThis as unknown as { __plumbProof?: { thrown: { rule: string; error: string }[] } }).__plumbProof?.thrown ?? []).catch(() => []) : undefined;
        // a row drawn by a map over a set whose length is written in the code is not a list that grows (read in source)
        result.findings = result.findings.filter((r) => !(FIXED_SET_RULES.has(r.rule) && r.file && mapsFixedSet(sourceOf(resolve(options.root, r.file)), r.line ?? 1, r.column ?? 1)));
        // counted as the report groups them (one colour on one ground is one finding), so on one route the line and the
        // report say one number; the overlay groups its own way and isn't claimed to match (0.12.0-rc.2 review). A
        // finding shared by several routes is counted on each route's line and once in the report
        if (options.left) result.findings = leaveOut(result.findings, options.root, options.left);
        result.findings = notTheApps(result.findings, options.root, packaged);
        const read: CraftPage = { ...result, route, url, settled, ...(missing.length ? { lost: missing } : {}), ...(thrown ? { thrown } : {}), ...(focus ? { focus } : {}) };
        const count = craftFindings([read], options.root, { counting: true }).length;
        const atLoad = craftFindings([{ ...read, findings: read.findings.filter(record => loaded.has(record)) }], options.root, { counting: true }).length;
        pages[index] = { ...read, atLoad, count };
        const more = count - atLoad;
        // why the count is short, each said once after the page's count
        const short = [...(result.complete ? [] : [`${result.read} element${result.read === 1 ? '' : 's'} read when its time ran out`]),
          ...(result.unanswered ? [`${result.unanswered} of its questions to the dev server or to Plumber got no answer`] : []),
          ...(missing.length ? [`${lostSaid(missing)} ${missing.length === 1 ? 'was' : 'were'} lost and the checks that need ${missing.length === 1 ? 'it' : 'them'} didn't run`] : [])];
        process.stderr.write(`[${++done}/${options.routes.length}] ${route}  ${((Date.now() - began) / 1000).toFixed(1)} s, ${count} finding${count === 1 ? '' : 's'}${more > 0 ? ` (${more} only at other widths, in other states or from the keyboard)` : ''}${settled ? '' : ' (still loading when read)'}${short.length ? `, NOT finished (${short.join('; ')}), so the count is short, not clean` : ''}${packaged.size ? `; left out, drawn by an installed package in its own look: ${[...packaged].map(([pkg, n]) => `${n} in ${pkg}`).join(', ')}` : ''}\n`);
      } finally { await page.close(); }
    };
    const routes = options.routes;
    if (routes.length) await readRoute(routes[0]!, 0);
    let next = 1;
    const lanes = Math.max(1, Math.min(routes.length - 1, routeJobs()));
    await Promise.all(Array.from({ length: lanes }, async () => { while (next < routes.length) { const index = next++; await readRoute(routes[index]!, index); } }));
    // the moves between pages: a stylesheet one page brings, still there after a click to the next (src/craft-sheets.ts)
    if (sheetsAsked && routes.length > 1) {
      const carried = await timed(null, 'carried', () => carriedSheets(browser, base, routes, options.root, sheets ??= sheetMap(options.root), options.timeout, options.viewport ?? desktop)).catch(quiet('carried'));
      for (const [route, found] of carried?.found ?? []) {
        const read = pages[routes.indexOf(route)];
        if (!read) continue;
        // the same filters as the route's own read, then counted again so its line and the report agree
        let records = options.left ? leaveOut(found, options.root, options.left) : found;
        records = notTheApps(records, options.root, new Map());
        const have = new Set(read.findings.map(r => `${r.rule}|${r.file}:${r.line}:${r.column}`));
        const added = records.filter(record => !have.has(`${record.rule}|${record.file}:${record.line}:${record.column}`));
        if (!added.length) continue;
        read.findings.push(...added);
        read.count = craftFindings([read], options.root, { counting: true }).length;
        process.stderr.write(`${route}: ${added.length} more after a click from ${routes[0]} (a stylesheet left from that page)\n`);
      }
      if (carried?.unreached.length) process.stderr.write(`Not reached by a link from ${routes[0]}, so not checked after a move: ${carried.unreached.join(', ')}\n`);
    }
    // the pictures each width took that no finding took as its own, removed once every route is read: a route that
    // runs later can still take one a route before it left (a header shared by routes, touching on only one of them)
    const shots = shotsDirectory(options.root);
    for (const name of await readdir(shots).catch(() => [] as string[])) if (/-before@\d+\.png$/.test(name)) await rm(join(shots, name), { force: true }).catch(() => {});
    return pages;
  } finally { await browser.close(); await stopOwn?.(); }
}

/** Each writable fix's page and place, by its short key. */
/** The backgrounds behind each element a class fix is offered on, read on the page as it was judged: the element's own
 *  then each ancestor's, out to the first solid one. White at 10% for an edge reads as a light line on a dark sidebar
 *  and as nothing on white; the writer needs to know which (styled-css.ts). */
async function surfaces(page: Page, records: CraftRecord[]): Promise<void> {
  const wanted = records.filter(record => record.path && record.suggest?.to && /^(class|class-at)$/.test(record.suggest.kind));
  if (!wanted.length) return;
  const stacks = await page.evaluate((paths: string[]) => paths.map(path => {
    const selector = ['body', ...path.split('>').map(part => { const [tag, n] = part.split(':'); return `${tag}:nth-of-type(${n})`; })].join(' > ');
    const element = document.querySelector(selector);
    if (!element) return '';
    const clear = (c: string) => /^(transparent|rgba\(0, 0, 0, 0\))$/.test(c), solid = (c: string) => !/rgba\(|\/\s*0?\.\d|\/\s*0\)/.test(c);
    // the element's own background first (empty when it has none), then the ancestors' out to the first solid one
    const own = getComputedStyle(element).backgroundColor, stack = [clear(own) ? '' : own];
    for (let el = element.parentElement; el; el = el.parentElement) {
      const colour = getComputedStyle(el).backgroundColor;
      if (clear(colour)) continue;
      stack.push(colour);
      if (solid(colour)) break; // nothing behind it shows
    }
    return stack.join('|');
  }), wanted.map(record => record.path!)).catch(error => { if (process.env.PLUMBER_DEBUG) process.stderr.write(`craft: surfaces ${error}\n`); return [] as string[]; });
  wanted.forEach((record, i) => { if (stacks[i]) record.surface = stacks[i]; });
}

export function pageFixPlaces(pages: CraftPage[], root: string): Map<string, { url: string; path: string; width?: number }> {
  const places = new Map<string, { url: string; path: string; width?: number }>();
  for (const page of pages) for (const record of page.findings) if (record.file && record.path) {
    // a finding only some window widths show is pictured, before and after, at the narrowest of them
    const width = typeof record.evidence?.pictured === 'number' ? record.evidence.pictured : undefined;
    const key = fixKey(recordKey(record, root));
    // a later route's copy of a shared header never takes away the width the first one was pictured at
    if (!width && places.get(key)?.width) continue;
    places.set(key, { url: page.url, path: record.path, ...(width ? { width } : {}) });
  }
  return places;
}

/** One page finding's key, and the short key its fix is applied by (`plumber fix p…`). */
const recordKey = (record: CraftRecord, root: string) => `${record.rule}:${relative(root, resolve(root, record.file!))}:${record.line ?? 1}:${record.column ?? 1}:${record.text}`;
const fixKey = (key: string) => `p${createHash('sha256').update(key).digest('hex').slice(0, 9)}`;
/** The CSS selector for a pathKey (`div:1>main:2` → `body > div:nth-of-type(1) > main:nth-of-type(2)`). */
export const pathSelector = (path: string) => ['body', ...path.split('>').map(part => { const [tag, n] = part.split(':'); return `${tag}:nth-of-type(${n})`; })].join(' > ');
export const shotsDirectory = (root: string) => join(cacheDirectory(root), 'shots');
const overlayHidden = (page: Page, on: boolean) => page.evaluate((on) => { for (const el of document.querySelectorAll<HTMLElement>('plumb-overlay')) el.style.visibility = on ? 'hidden' : ''; }, on).catch(() => {});

/** A picture of one element with some of the page around it (24px), so its edges and its neighbours show. */
export async function shoot(page: Page, path: string, file: string, hideOverlay = true): Promise<void> {
  const element = page.locator(pathSelector(path)).first();
  await element.scrollIntoViewIfNeeded({ timeout: 2000 });
  const box = await element.boundingBox({ timeout: 2000 });
  if (!box) throw new Error('the element is not drawn');
  const view = page.viewportSize() ?? desktop, x = Math.max(0, box.x - 24), y = Math.max(0, box.y - 24);
  // the page as its person sees it: plumber's own dock and marks are hidden for the picture, then given back
  const hide = (on: boolean) => hideOverlay ? overlayHidden(page, on) : Promise.resolve();
  await hide(true);
  try { await page.screenshot({ path: file, animations: 'disabled', clip: { x, y, width: Math.min(view.width - x, box.width + 48), height: Math.min(view.height - y, box.height + 48) } }); }
  finally { await hide(false); }
}

/** A picture of each element the page check has a fix for, as it is now: the "before" of `plumber fix`. */
const photographed = new Set<string>();
/** each width-only finding's picture width, by its fix key, once a route has pictured it */
const pictured = new Map<string, number>();
async function photograph(page: Page, records: CraftRecord[], root: string, width?: number): Promise<void> {
  const writable = records.filter(r => r.file && r.path && r.suggest?.kind === 'class' && r.suggest.to?.trim());
  if (!writable.length) return;
  ignoreCache(root);
  await mkdir(shotsDirectory(root), { recursive: true });
  // plumber's own dock and marks hidden once for all the pictures, not once a picture
  await overlayHidden(page, true);
  try {
    for (const record of writable.slice(0, 60)) {
      // routes read side by side share a header: its picture is taken once, never written by two at a time
      const path = join(shotsDirectory(root), `${fixKey(recordKey(record, root))}-before${width ? `@${width}` : ''}.png`);
      if (photographed.has(path)) continue;
      photographed.add(path);
      await shoot(page, record.path!, path, false).catch(() => {});
    }
  } finally { await overlayHidden(page, false); }
}

const sources = new Map<string, string>();

// Checks about a list that may grow: a row of parts drawn by a map over data. A map over an array whose length is written
// in the code (an array literal right at the map, or a const array of the same file: three figures, a toolbar's keys,
// the stickers of a preview) draws a fixed set, which can't grow (crafting-ui, 2026-11-29). Read in the source, since
// the page can't tell a map over a typed array from one over data
const FIXED_SET_RULES = new Set(['craft/list-wrap']);
const closing = (text: string, open: number): number => {
  let depth = 0, quote = '';
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return i;
  }
  return -1;
};
/** An array written out in full: no spread, so its length is what the code says. */
const written = (text: string, open: number): boolean => { const end = closing(text, open); return end > open && !text.slice(open, end).includes('...'); };
export function mapsFixedSet(source: string, line: number, column: number): boolean {
  if (!source) return false;
  const lines = source.split('\n');
  if (line < 1 || line > lines.length) return false;
  const start = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + Math.max(0, column - 1);
  const map = source.indexOf('.map(', start);
  if (map < 0 || map - start > 600) return false;
  let i = map - 1;
  while (i > start && /\s/.test(source[i] ?? '')) i--;
  let from: number, literal = -1;
  if (source[i] === ']') {
    let depth = 0, j = i;
    for (; j > start; j--) { if (source[j] === ']') depth++; else if (source[j] === '[' && --depth === 0) break; }
    if (source[j] !== '[') return false;
    from = j; literal = j;
  } else {
    let j = i; while (j > start && /[\w$]/.test(source[j - 1] ?? '')) j--;
    const name = source.slice(j, i + 1);
    if (!/^[A-Za-z_$][\w$]*$/.test(name) || source[j - 1] === '.') return false;
    from = j;
    const declared = new RegExp(`(?:^|\\n)\\s*(?:export\\s+)?(?:const|let)\\s+${name.replace(/\$/g, '\\$')}\\s*(?::[^=\\n]+)?=\\s*\\[`).exec(source);
    if (!declared) return false;
    literal = declared.index + declared[0].length - 1;
  }
  // the map is the row's own child, written straight inside braces
  let k = from - 1; while (k > start && /\s/.test(source[k] ?? '')) k--;
  return source[k] === '{' && written(source, literal);
}
const sourceOf = (file: string): string => { let t = sources.get(file); if (t === undefined) { try { t = readFileSync(file, 'utf8'); } catch { t = ''; } sources.set(file, t); } return t; };
/** A refusal the class finder can route around: the class is written in a string the element reads (a variable, a
 * cn() call, a component's usage up the chain), so it is written there instead (cli-apply.ts, through class-site). */
export const writtenElsewhere = (why: string | null): boolean => !!why && /is a component|no static className|built at runtime/.test(why);
/** Fixes the page check offers only once the plumber that read the page has said where their class is written. */
export const fixesToConfirm = new WeakMap<Finding, string>();
/**
 * Why plumber's writer would refuse this class fix, or null when it would write it: checked the way the writer checks
 * (engine.ts swap), on the file as it is now. A page check offered fixes the writer then refused, 12 of 13 tried on
 * Twenty and cal.com (2026-12-02): a class on a styled component, a class not in a plain string, a file outside the
 * project. Those stay findings with their words, without a fix to take.
 */
function refusal(root: string, file: string, line: number, column: number, from: string, to: string): string | null {
  if (relative(root, file).startsWith('..')) return 'outside the project';
  const text = sourceOf(file);
  if (!text) return 'unreadable';
  const location = jsxLocation(file, text, line, column, undefined, 'any');
  if (!location) return 'no JSX element there';
  const names = (v: string) => v.split(/\s+/).filter(Boolean);
  // a styled component (CSS-in-JS) whose block is in this file: the fix is its CSS, written there (styled-css.ts)
  if (!names(from).length && isComponentJSX(location.tag)) { const styled = styledRefusal(file, text, location.tag, to, root); return styled === null ? null : `<${location.tag}> is a component (${styled})`; }
  try { swapClasses(file, text, location.start, names(from), names(to)); return null; }
  catch (error) { return error instanceof Error ? error.message : 'refused'; }
}

/**
 * The records with the folders a person left out (`exclude`) taken away. A record found across the page keeps its
 * places outside them, and is anchored on the first of those when its own place is inside; with none left it goes. A
 * fix written on another element is dropped when that element is in a left-out folder (0.12.0-rc.2 review).
 */
export function leaveOut(records: CraftRecord[], root: string, left: (file: string) => boolean): CraftRecord[] {
  const out = (file: string | null | undefined) => !!file && left(resolve(root, file));
  const kept: CraftRecord[] = [];
  for (const record of records) {
    if (record.places?.length) {
      const places = record.places.filter(place => !out(place.file));
      if (!places.length) continue;
      const first = places[0]!;
      kept.push(out(record.file) ? { ...record, places, file: first.file, line: first.line, column: first.column } : { ...record, places });
      continue;
    }
    if (out(record.file)) continue;
    if (record.suggest?.kind === 'class-at' && out(record.suggest.site?.file)) { const { suggest: _gone, ...rest } = record; kept.push(rest as CraftRecord); continue; }
    kept.push(record);
  }
  return kept;
}

// A development check: what's behind it never ships (an annotation toolbar, a debug panel). True only in development:
// a production check (`NODE_ENV === 'production'`) is the opposite.
const DEV = String.raw`(?:import\.meta\.env\.DEV|import\.meta\.env\.MODE\s*===?\s*['"]development['"]|process\.env\.NODE_ENV\s*(?:!==?\s*['"]production['"]|===?\s*['"]development['"])|\b__DEV__)`;
/** Whether a component is mounted only in development: every place this file renders it is guarded by a development
 *  check in the same expression (`{DEV && <X />}`, `{DEV ? <X /> : null}`), or the component returns nothing outside
 *  development on its first lines (`if (!import.meta.env.DEV) return null`). What only a developer sees is not the
 *  app's finding (MetalUI's docs site, 0.12.0-rc.6 review: a dev annotation toolbar reported as an error). */
export function devOnly(source: string, component: string | null | undefined): boolean {
  if (!source || !component || !/^[A-Z][\w$]*$/.test(component) || !new RegExp(DEV).test(source) && !/import\.meta\.env\.PROD|process\.env\.NODE_ENV/.test(source)) return false;
  const name = component.replace(/\$/g, '\\$');
  // a name for the check (`const isDev = import.meta.env.DEV`) is the check
  const aliases = [...source.matchAll(new RegExp(`\\b(?:const|let)\\s+([\\w$]+)\\s*=\\s*${DEV}\\s*;?\\s*$`, 'gm'))].map(m => m[1]!.replace(/\$/g, '\\$'));
  // the check itself, never its negation (`!import.meta.env.DEV && <ProdNotice />` is production only)
  const DEV_OR = `(?<!!\\s*)${aliases.length ? `(?:${DEV}|\\b(?:${aliases.join('|')})\\b)` : DEV}`;
  const uses = [...source.matchAll(new RegExp(`<${name}[\\s/>]`, 'g'))].map(m => m.index!);
  const guarded = new RegExp(`${DEV_OR}\\s*(?:&&|\\?)\\s*\\(?\\s*$`);
  if (uses.length && uses.every(at => guarded.test(source.slice(Math.max(0, at - 160), at)))) return true;
  const def = new RegExp(`\\b(?:function\\s+${name}\\b|const\\s+${name}\\s*=)`).exec(source);
  if (!def) return false;
  // defined only in development: `const X = DEV && …`, or `DEV ? … : <nothing>` (`() => null`, `null`); a ternary
  // whose other branch is a real component (`DEV ? HashRouter : BrowserRouter`) ships
  const nothing = String.raw`(?:null|undefined|false|\(\s*\)\s*=>\s*(?:null|undefined|false|<>\s*</>|\(\s*null\s*\)))`;
  const statement = source.slice(def.index, def.index + 600).split(/;\s*\n|\n\s*\n/)[0]!;
  if (new RegExp(`^const\\s+${name}\\s*=\\s*\\(?\\s*${DEV_OR}\\s*&&`).test(statement)) return true;
  if (new RegExp(`^const\\s+${name}\\s*=\\s*\\(?\\s*${DEV_OR}\\s*\\?`).test(statement) && new RegExp(`:\\s*${nothing}\\s*\\)?\\s*;?\\s*$`).test(statement.trim())) return true;
  // or its body opens by returning nothing outside development: the first statement, not one inside a hook
  const notDev = `(?:!\\s*(?:import\\.meta\\.env\\.DEV|__DEV__${aliases.map(a => `|${a}\\b`).join('')})|process\\.env\\.NODE_ENV\\s*===?\\s*['"]production['"]|import\\.meta\\.env\\.PROD)`;
  const head = new RegExp(`^(?:function\\s+${name}\\s*\\([^)]*\\)|const\\s+${name}\\s*=\\s*(?:\\([^)]*\\)|[\\w$]+)\\s*=>)\\s*\\{\\s*if\\s*\\(\\s*${notDev}\\s*\\)\\s*\\{?\\s*return\\b\\s*(?:null|false|undefined|<>\\s*</>)?\\s*[;}\\n]`);
  return head.test(source.slice(def.index, def.index + 400));
}

/** An error is what is broken now, at a width or state the run looked at: people can't use it or can't read it
 *  (access, legibility), a part already past its box or two parts already touching. What could break, or reads less
 *  well (the theme's steps, rhythm, depth, alignment), is a warning; a judgement a person may disagree with is a note.
 *  Before, every page finding but the notes was an error: 149 of 206 on MetalUI's docs (0.12.0-rc.6 review), elevation
 *  steps and icon sides among them. */
export function pageSeverity(record: Pick<CraftRecord, 'soft' | 'tier' | 'rule' | 'evidence'>): 'error' | 'warn' | 'info' {
  if (record.soft) return 'info';
  if (record.rule === 'craft/declared-gap') return record.evidence?.touching === true ? 'error' : 'warn';
  if (BROKEN_NOW.has(record.rule.replace(/^craft\//, ''))) return 'error';
  // a shape check that measured the break on the page: a row past its box, a picture squashed, a tile that repeats now
  const e = record.evidence ?? {}, more = (key: string) => typeof e[key] === 'number' && (e[key] as number) > 0;
  if (more('over') || more('by') || more('tall') || e.now === true || e.broken === true) return 'error';
  return typeof record.tier === 'number' && record.tier >= 2 ? 'warn' : 'error';
}
/** The shape checks whose every finding is something broken on the screen now, whatever their tier says. */
const BROKEN_NOW = new Set(['image-broken', 'box-overflow', 'content-size', 'tooltip-cut', 'text-clips', 'text-fixed', 'snap-strict', 'snap-unreachable', 'rows-cut', 'label-pushes']);

/** Whether the opening tag at line:column writes a role (or aria-required) itself. Unknown source: assume it does. */
export function roleWritten(source: string, line: number, column: number): boolean {
  const tag = openingTag(source, line, column);
  // `aria-required` may stand alone (true), as `required` does
  return !tag || /\s(?:role\s*=|aria-required(?:\s*=|[\s/]|$))/.test(tag.own);
}

/** The opening tag at line:column: its name and its own attributes (what sits inside braces, as `render={<a role="link"
 *  />}`, is another element's). Null when no tag starts there. */
function openingTag(source: string, line: number, column: number): { name: string; own: string } | null {
  const lines = source.split('\n');
  if (!source || line > lines.length) return null;
  const from = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + Math.max(0, column - 1);
  const start = source.indexOf('<', from);
  if (start < 0 || start - from > 2) return null;
  // the opening tag ends at the first `>` outside braces and quotes
  let depth = 0, quote = '', end = start + 1, own = '';
  for (; end < source.length && end - start < 4000; end++) {
    const c = source[end];
    if (quote) { if (c === '\\') end++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') { depth++; continue; }
    if (c === '}') { depth--; continue; }
    if (c === '>' && depth === 0) break;
    if (depth === 0) own += c;
  }
  return { name: /^[\w$.-]*/.exec(own)![0], own };
}

/** The package a tag at line:column comes from: a component imported from an installed package (not a workspace of
 *  the project's own, which is linked to its own folder). Null for the app's own tags and local components. */
export function packageTag(source: string, file: string, line: number, column: number): string | null {
  const tag = openingTag(source, line, column);
  const name = tag && /^[A-Z][\w$]*/.exec(tag.name)?.[0];
  if (!tag || !name) return null;
  // the local names an import binds: `X`, `{ A, B as C }` (C, not B), `* as NS`
  let spec: string | undefined;
  for (const m of source.matchAll(/^\s*import\s+(?!type\b)([\w$\s,{}*]+?)\s+from\s+['"]([^'"]+)['"]/gm)) {
    const bound = m[1]!.replace(/[{}]/g, ',').split(',').map(part => part.trim()).filter(Boolean).map(part => part.split(/\s+as\s+/).pop()!.replace(/^\*\s*/, '').trim());
    if (bound.includes(name)) { spec = m[2]; break; }
  }
  if (!spec || /^(?:[./~#]|@\/)/.test(spec)) return null;
  const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]!;
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    const at = join(dir, 'node_modules', pkg);
    if (existsSync(at)) {
      try { return /[\\/]node_modules[\\/]/.test(realpathSync(at)) ? pkg : null; } catch { return null; }
    }
    if (dir === dirname(dir)) return null;
  }
}

/** What an installed package draws inside its own component (not the root it hands the app's props to), placed on the
 *  app line that mounts it, left out and counted by package: a fix on that line can't change it. */
export function notTheApps(records: CraftRecord[], root: string, gone: Map<string, number>): CraftRecord[] {
  return records.filter(record => {
    if (!record.file || record.places?.length || record.root !== false) return true;
    const file = resolve(root, record.file), pkg = packageTag(sourceOf(file), file, record.line ?? 1, record.column ?? 1);
    if (pkg) gone.set(pkg, (gone.get(pkg) ?? 0) + 1);
    return !pkg;
  });
}

/** The page's records in the CLI's Finding shape: one per rule and source site, ready for SARIF. */
export function craftFindings(pages: CraftPage[], root: string, options: { counting?: boolean } = {}): Finding[] {
  const found = new Map<string, Finding>();
  const folds = new Map<string, { record: CraftRecord; places: Map<string, NonNullable<CraftRecord['places']>[number]>; routes: string[] }>();
  const shared = new Map<string, { record: CraftRecord; sites: Map<string, Site>; routes: string[]; lcs: number[]; sizes: number[] }>();
  // the most severe copy of a place first: a header touching on one route and only close on another is one finding, an
  // error (the first copy seen is the one kept)
  const RANK = { error: 0, warn: 1, info: 2 } as const;
  const ordered = pages.flatMap(page => page.findings.map(record => ({ page, record }))).sort((a, b) => RANK[pageSeverity(a.record)] - RANK[pageSeverity(b.record)]);
  for (const { page, record } of ordered) {
    if (!record.file) continue; // an element Plumb cannot place has no line to name
    // a habit found on several pages is one finding for the run: the same header is on every page
    if (record.places?.length) { const f = folds.get(record.rule) ?? { record, places: new Map<string, NonNullable<CraftRecord['places']>[number]>(), routes: [] as string[] }; for (const p of record.places) f.places.set(`${p.file}:${p.line}:${p.column}:${p.text}`, p); if (!f.routes.includes(page.route)) f.routes.push(page.route); folds.set(record.rule, f); continue; }
    const file = resolve(root, record.file);
    if (devOnly(sourceOf(file), record.component)) continue;
    // a role the tag doesn't carry in the source came from a component's prop (Base UI's `render`, Radix's `asChild`):
    // removing it changes what the component writes, so it isn't the tag's to repeat (MetalUI, 0.12.0-rc.6 review)
    if (record.rule === 'a11y/redundant-role' && !roleWritten(sourceOf(file), record.line ?? 1, record.column ?? 1)) continue;
    // a badge or a dot that renders only under a condition shows real state: the tells pack keeps it (pack-tells.js)
    if (BOUND_RULES.has(record.rule) && boundInSource(sourceOf(file), record.line ?? 1, record.column ?? 1)) continue;
    const site: Site = { file, line: record.line ?? 1, column: record.column ?? 1, text: record.text };
    // one colour on one ground, short of the floor in many places, is one decision (a quiet text token): one finding with
    // every place, not one per element (58 for one token on a 10-page site, 0.12.0-rc.1 review)
    const ink = record.rule === 'craft/contrast' ? record.evidence?.color : undefined, under = record.evidence?.ground;
    if (typeof ink === 'string' && typeof under === 'string') {
      // the class too, so two tokens that composite to one hex stay two decisions (the overlay names the class a word
      // inherits its colour from, so a label under a faint link joins the link's token); the floor too, so "where N is
      // needed" holds
      const group = `${record.text ?? ''}|${ink}|${under}|${record.evidence.need ?? ''}`, held = shared.get(group) ?? { record, sites: new Map<string, Site>(), routes: [] as string[], lcs: [] as number[], sizes: [] as number[] };
      held.sites.set(`${site.file}:${site.line}:${site.column}`, site);
      if (!held.routes.includes(page.route)) held.routes.push(page.route);
      if (typeof record.evidence.lc === 'number') held.lcs.push(record.evidence.lc);
      if (typeof record.evidence.fontSize === 'number') held.sizes.push(record.evidence.fontSize);
      shared.set(group, held);
      continue;
    }
    const key = recordKey(record, root);
    const hit = found.get(key);
    // a list's rows share one site; the same place on another page adds that page
    if (hit) { if (!hit.routes!.includes(page.route)) hit.routes!.push(page.route); continue; }
    const declaration: Declaration = { prop: record.rule, value: record.text, refs: [], when: [], site, owner: { kind: 'element', name: record.component ?? record.tag }, origin: 'class' };
    // an advisory finding (a judgement of taste) is a note: shown, never failing the run
    const docs = docsUrl(record.rule);
    // a class fix on a placed element is one plumber can write; advice stays words
    // 'class-at': a class fix written on another element's line (a tooltip's, said on its trigger)
    const elsewhere = record.suggest?.kind === 'class-at' && record.suggest.site?.file ? record.suggest.site : undefined;
    const offered = (record.suggest?.kind === 'class' || elsewhere) && record.suggest!.to?.trim() ? record.suggest! : undefined;
    // a fix on the element's own line is offered only when the writer would write it (one on another line is pinned there)
    // only counting (a route's line): whether a fix can be written doesn't change the count, and asking parses the source
    const why = offered && !elsewhere && !options.counting ? refusal(root, file, site.line, site.column, offered.from ?? '', offered.to!) : null;
    const fix = offered && (why === null || writtenElsewhere(why)) ? offered : undefined;
    const apply = fix ? { key: fixKey(key), from: fix.from ?? '', to: fix.to!, ...(fix.why ? { why: fix.why } : {}), ...(record.surface ? { surface: record.surface } : {}), ...(elsewhere ? { at: { file: resolve(root, elsewhere.file), line: elsewhere.line, column: elsewhere.column } } : {}) } : undefined;
    const held = offered && !fix && why ? { held: { from: offered.from ?? '', to: offered.to!, why } } : {};
    const made: Finding = { ...(apply ? { apply } : {}), ...held, ...makeFinding({ key, rule: record.rule, family: 'craft', severity: pageSeverity(record), sites: [site], declaration, decisions: [],
      title: record.title, because: record.because, ...(record.action ? { action: record.action } : {}) }), ...(docs ? { docs } : {}), routes: [page.route] };
    if (apply && why !== null && !options.counting) fixesToConfirm.set(made, why);
    found.set(key, made);
  }
  for (const [rule, { record, places, routes }] of folds) {
    const all = [...places.values()].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);
    const sites: Site[] = all.map(p => ({ file: resolve(root, p.file), line: p.line, column: p.column, text: p.to ? `${p.from} → ${p.to}` : p.text }));
    const written = all.filter(p => p.to).map(p => ({ file: resolve(root, p.file), line: p.line, column: p.column, from: p.from ?? '', to: p.to!, ...(p.chain?.length ? { chain: p.chain } : {}) }));
    const key = `${rule}:page`, docs = docsUrl(rule), first = written[0];
    const apply = first ? { key: fixKey(key), from: first.from, to: first.to, ...(record.suggest?.why ? { why: record.suggest.why } : {}), at: { file: first.file, line: first.line, column: first.column }, more: written } : undefined;
    const declaration: Declaration = { prop: rule, value: record.text, refs: [], when: [], site: sites[0]!, owner: { kind: 'element', name: record.component ?? record.tag }, origin: 'class' };
    found.set(key, { ...(apply ? { apply } : {}), ...makeFinding({ key, rule, family: 'craft', severity: pageSeverity(record), sites, declaration, decisions: [],
      title: record.title, because: record.because, ...(record.action ? { action: record.action } : {}) }), ...(docs ? { docs } : {}), routes });
  }
  for (const [group, { record, sites: held, routes, lcs, sizes }] of shared) {
    const sites = [...held.values()].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);
    const [cls, ink, ground, floor] = group.split('|') as [string, string, string, string];
    const named = cls && cls !== 'color' ? cls : '';
    // the floor in the key too: one colour short at two floors (small and large text) is two findings, not one overwriting the other
    const key = sites.length === 1 ? recordKey(record, root) : `craft/contrast:${named || ink}:on:${ground}${floor ? `:${floor}` : ''}`, docs = docsUrl(record.rule);
    const need = record.evidence.need, low = Math.min(...lcs), high = Math.max(...lcs), small = Math.min(...sizes), big = Math.max(...sizes);
    const span = (a: number, b: number, unit = '') => a === b ? `${a}${unit}` : `${a} to ${b}${unit}`;
    const title = sites.length === 1 ? record.title
      : `${named ? `\`${named}\` (${ink})` : ink} text on ${ground} is short of the contrast floor in ${sites.length} places: ${span(low, high)} on the APCA scale at ${span(small, big, 'px')}, where ${need} is needed.`;
    // on a dark ground the text needs lightening, on a light one darkening (the rule's own test: luminance under half)
    const rgb = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(ground)?.slice(1).map(h => parseInt(h, 16));
    const way = !rgb ? 'change' : (0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!) / 255 < 0.5 ? 'lighten' : 'darken';
    const action = sites.length === 1 ? record.action
      : `It is one colour${named ? `, \`${named}\`` : ''}: ${way} it where it is defined, or use a stronger one where the text is small, and every place follows.`;
    const declaration: Declaration = { prop: record.rule, value: record.text, refs: [], when: [], site: sites[0]!, owner: { kind: 'element', name: record.component ?? record.tag }, origin: 'class' };
    found.set(key, { ...makeFinding({ key, rule: record.rule, family: 'craft', severity: pageSeverity(record), sites, declaration, decisions: [],
      title, because: record.because, ...(action ? { action } : {}) }), ...(docs ? { docs } : {}), routes });
  }
  return [...found.values()].sort((a, b) => a.sites[0]!.file.localeCompare(b.sites[0]!.file) || a.sites[0]!.line - b.sites[0]!.line || a.rule.localeCompare(b.rule));
}

/** Just enough of a Report for the SARIF writer. */
export function craftReport(root: string, findings: Finding[]): Report {
  return { schemaVersion: 1, tool, root, findings } as unknown as Report;
}

export function formatCraft(pages: CraftPage[], findings: Finding[], root: string): string {
  const read = pages.reduce((n, page) => n + page.read, 0);
  const lines = [`React Plumber craft: ${pages.length} ${pages.length === 1 ? 'route' : 'routes'}, ${read} elements read, ${findings.length} ${findings.length === 1 ? 'finding' : 'findings'} from the craft, accessibility and generated-look checks. For your tokens, run plumber check.`]; // says what it counts (U35)
  for (const page of pages) if (!page.complete) lines.push(`  ${page.route}: stopped before every element was read (raise --timeout)`);
  for (const page of pages) if (page.unanswered) lines.push(`  ${page.route}: ${page.unanswered} of its questions to the dev server or to Plumber got no answer, so it was read short (run it again once the dev server is up)`);
  for (const page of pages) if (page.lost?.length) lines.push(`  ${page.route}: ${lostSaid(page.lost)} ${page.lost.length === 1 ? 'was' : 'were'} lost (it wouldn't open, or the page reloaded), so the checks that need ${page.lost.length === 1 ? 'it' : 'them'} didn't run (run it again)`);
  for (const page of pages) if (page.settled === false) lines.push(`  ${page.route}: still loading or changing after 30 s, so it was read as it stood (load it once in a browser, then run again)`);
  // the keyboard walk: how many places were walked and showed focus, and each ring an element around it draws, so the
  // code check's "removes the focus outline" there can be accepted with this as the reason (entry 263)
  for (const page of pages) if (page.focus?.walked) {
    const { walked, unseen, elsewhere } = page.focus;
    lines.push(`  ${page.route}: Tab reached ${walked} ${walked === 1 ? 'place' : 'places'}; ${unseen ? `${unseen} showed nothing` : 'each showed where focus is'}.`);
    for (const place of elsewhere) {
      // drawn inside the same component (its own wrapper, mapped to the line that uses it): named by the component
      const inside = place.by.file === place.file && place.by.line === place.line;
      const drawer = inside ? `the ${place.by.component ?? 'component'} it is part of` : `the ${place.by.tag}${place.by.file ? ` at ${relative(root, resolve(root, place.by.file))}:${place.by.line}` : ''} around it`;
      lines.push(`    ${relative(root, resolve(root, place.file))}:${place.line}  ${place.tag}${place.name ? ` “${place.name}”` : ''} has no ring of its own; ${drawer} draws one when it has focus.`);
      // the code check reports the outline taken away where the element is written: the command that accepts it there,
      // run from the package that owns that file, with what the page showed as the reason
      if (place.written) {
        const file = resolve(root, place.written.file);
        let home = dirname(file);
        while (home !== dirname(home) && !existsSync(join(home, 'package.json'))) home = dirname(home);
        const from = relative(root, home), who = inside ? place.by.component ?? 'the component' : `the ${place.by.tag} around it`;
        lines.push(`      ${from ? `in ${from}: ` : ''}plumber ledger accept --rule habits/focus-outline --site ${relative(home, file)}:${place.written.line} --why "${who} draws the focus ring (seen by check --page)"`);
      }
    }
  }
  // the laws each rule measures, as its records carry them
  const laws = new Map(pages.flatMap(page => page.findings.map(record => [record.rule, record.laws ?? []] as const)));
  for (const finding of findings) {
    const site = finding.sites[0]!, named = (laws.get(finding.rule) ?? []).map(law => law.name);
    lines.push('', `${relative(root, site.file)}:${site.line}:${site.column}  ${finding.rule}`, `  ${finding.title}`, `  ${finding.because}`, ...(named.length ? [`  Law: ${named.join(', ')}`] : []), ...(finding.docs ? [`  Read more: ${finding.docs}`] : []), ...(finding.action ? [`  → ${finding.action}`] : []),
      // a finding with several places (one colour, one habit) lists the rest, and the routes when more than one
      ...finding.sites.slice(1, 12).map(other => `  also ${relative(root, other.file)}:${other.line}:${other.column}`),
      ...(finding.sites.length > 12 ? [`  and ${finding.sites.length - 12} more (--json lists every one)`] : []),
      ...((finding.routes?.length ?? 0) > 1 ? [`  Seen on ${finding.routes!.join(', ')}`] : []),
      ...(finding.apply ? [`  Apply: plumber fix ${finding.apply.key}${finding.action ? '' : `  (${finding.apply.from ? `${finding.apply.from} → ${finding.apply.to}` : `adds ${finding.apply.to}`})`}`] : []));
  }
  return lines.join('\n') + '\n';
}
