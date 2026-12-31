// The shape of a page, read from the command line (docs/briefs/shape-engine.md, section 21). Node's half of the
// shape engine: it opens the page in a browser it is given, hands the page the engine's files under the page's own
// address (so the page's rules about outside scripts are not in the way), and brings back what they read.
//
//   shapeRun(browser, { address, width, narrow, press, wait, picture, timeout }) → the reading, plain data
//     browser   a Playwright browser; the caller opens and closes it
//     narrow    a second width: what the page keeps when it is that narrow (change.js)
//     press     words on a control to press before reading
//     picture   a name: the reading is drawn over the page into <name>-recipe.png and <name>-eye.png
//   formatShape(reading) → the same as words: the recipe (lines, steps, type sizes, unit, columns, shapes), what
//     misses it and the fewest changes that put that right, what its looks leave unsaid, where the eye groups things
//     the page built apart, and where the eye is pulled on the first screen. Every miss is worth a look; none is a
//     verdict.
// `plumber shape` (src/cli.ts) and the bench's own command (bench/judged/shape.mjs) are both this.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { survives } from './change.js';
import { slip } from './chance.js';
import { pull, stops, shares, colours } from './pull.js';
import { png } from './png.js';
import { story, storyLines } from './story.js';
import { folds, contrast, sameColour, rgb } from './roles.js';
import { scale } from './chance.js';
import { boxOf } from './seen.js';
import { regularOf, kindsOf, across as acrossKinds, regularLines, siteLines } from './kinds.js';
import { roleName } from './names.js';
import { formatBrief } from './brief.js';
import { rowLine } from './rows.js';

const here = dirname(fileURLToPath(import.meta.url));
const PRESS = new Set(['page', 'jump', 'leaves', 'control']);

// A page that draws itself after it loads is read once it has gone still: its number of elements has held for `hold`
// ms, looked at every tenth of a second in the page itself, twenty seconds at most. A page that keeps something
// coming and going (a hero that adds and drops a shape) never holds; it has finished loading when it shows no count
// it has not shown before for twice that. (It was six looks half a second apart after a fixed wait: three and a
// half seconds on a page that never changed, and nine on one that blinks.)
export const still = (page, hold) => page.evaluate((hold) => new Promise((done) => {
  const count = () => document.querySelectorAll('body *').length, end = Date.now() + 20000;
  // A page that says it is busy is not done, however still it holds: a part marked aria-busy, a progress bar, or a
  // page that is little more than a status message ("Loading…"). (A loading screen held still for longer than the
  // hold on the owner's app, and was read as the page.)
  // A page behind a cover is not done either: one fixed thing under the middle and all four corners of the window,
  // holding under a tenth of the page's text, is an intro or a loader over a page already built (found by the
  // empirical run: a portfolio's loader held its element count still for three seconds, and its "P" was read as the
  // page). A dialog is not a cover; it is the page asking something. Eight seconds at most, so a cookie wall that
  // never goes costs that and no more.
  const coverEnd = Date.now() + 8000, at = [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]];
  const covered = () => {
    if (Date.now() > coverEnd) return false;
    const hits = at.map(([x, y]) => document.elementFromPoint(innerWidth * x, innerHeight * y));
    let cover = hits[0];
    while (cover && cover !== document.body && getComputedStyle(cover).position !== 'fixed') cover = cover.parentElement;
    if (!cover || cover === document.body || !hits.every((h) => h && cover.contains(h)) || cover.closest('dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]')) return false;
    return (cover.textContent ?? '').trim().length * 10 < (document.body.textContent ?? '').trim().length;
  };
  const busy = () => !!document.querySelector('[aria-busy="true"], [role="progressbar"]') || (count() < 40 && !!document.querySelector('[role="status"]')) || covered();
  let last = count(), since = Date.now(), fresh = since; const seen = new Set([last]);
  const look = () => {
    const n = count(), now = Date.now();
    if (n !== last || busy()) { last = n; since = now; }
    if (!seen.has(n)) { seen.add(n); fresh = now; }
    if (now >= end || (!busy() && (now - since >= hold || now - fresh >= 2 * hold))) done(); else setTimeout(look, 100);
  };
  look();
}), hold).catch(() => {});

// What a page cannot do to its own window, lent to the live view (section 36): `__plumberWindow({ text })` sets the
// browser's default text size, as a person can and as --text-size does; `{ width }` makes the window that wide;
// `{}` puts both back. Through the debugging protocol, as the page check does.
export async function lend(page) {
  // a window Playwright sizes keeps its own size: the width goes through it; a window a person sizes (the live view's)
  // has none, and goes through the protocol
  const cdp = await page.context().newCDPSession(page), own = page.viewportSize();
  await page.exposeFunction('__plumberWindow', async (ask = {}) => {
    if (ask.text) await cdp.send('Page.setFontSizes', { fontSizes: { standard: ask.text, fixed: Math.round((ask.text * 13) / 16) } });
    if (ask.width) { const tall = await page.evaluate(() => window.innerHeight); if (own) await page.setViewportSize({ width: ask.width, height: own.height }); else await cdp.send('Emulation.setDeviceMetricsOverride', { width: ask.width, height: tall, deviceScaleFactor: 0, mobile: false }); }
    if (!ask.text && !ask.width) { await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } }); if (own) await page.setViewportSize(own); else await cdp.send('Emulation.clearDeviceMetricsOverride'); }
    return true;
  });
}

// A video with no poster draws nothing until it has a frame: a wall of them is a wall of empty tiles to the eye map
// and to what reads pictures by their pixels (G's words over a picture, pixels.js). Each one that has an address and no
// frame yet is given its first: muted, never played, asked to load and sought just past its start once it knows its
// length. Four seconds for all of them; one that has not answered by then is read as it is (its box). Silent.
export async function firstFrames(page) {
  await page.evaluate(async () => {
    // A video a page loads only when it comes near the window keeps its address in a data attribute until then (on
    // itself or on its sources): the address is put where the browser reads it, muted first
    const LAZY = ['data-src', 'data-lazy-src', 'data-media-src', 'data-video-src', 'data-original', 'data-srcset', 'data-lazy-srcset'];
    const kept = (e) => LAZY.map((a) => e.getAttribute(a)).find((a) => a && a.trim())?.trim().split(/[\s,]+/)[0];
    for (const v of document.querySelectorAll('video')) {
      if (v.poster || v.getAttribute('src') || v.querySelector('source[src]')) continue;
      const own = kept(v), sources = [...v.querySelectorAll('source')].filter((s) => kept(s));
      if (!own && !sources.length) continue;
      v.muted = true;
      if (own) v.src = own; else { for (const s of sources) s.src = kept(s); v.load(); }
    }
    const bare = [...document.querySelectorAll('video')].filter((v) => !v.poster && v.readyState < 2 && (v.currentSrc || v.src || v.querySelector('source[src]')));
    if (!bare.length) return;
    const first = (v) => new Promise((done) => {
      v.muted = true;
      const seek = () => { v.addEventListener('seeked', done, { once: true }); try { v.currentTime = Math.min(0.1, Number.isFinite(v.duration) ? v.duration / 2 : 0.1); } catch { done(); } };
      v.addEventListener('error', done, { once: true });
      if (v.readyState >= 1) seek(); else { v.addEventListener('loadedmetadata', seek, { once: true }); v.preload = 'auto'; v.load(); }
    });
    await Promise.race([Promise.all(bare.map(first)), new Promise((done) => setTimeout(done, 4000))]);
  }).catch(() => {});
}

// Where the eye is pulled on the first screen: the text, the pictures and the things that can be pressed. `d` is a
// reading with `shot` (and `again`, a moment later) of the first screen, and `tall` its height.
// the text, the pictures and the things that can be pressed, between two heights of the page; a thing that can be
// pressed stands for the words and pictures inside it
function thingsIn(d, top, bottom) {
  let things = d.shape.units.map((u, i) => ({ ...u, i, text: d.shape.says?.[i] ?? d.shape.texts[i], named: d.shape.names?.[i] ?? null })).filter((u) => u.y < bottom && u.y + u.h > top && (u.kind === 'text' || u.kind === 'picture' || (u.kind === 'box' && PRESS.has(u.does))));
  const press = things.filter((t) => t.kind === 'box'), inside = (t, b) => t.x >= b.x - 1 && t.y >= b.y - 1 && t.x + t.w <= b.x + b.w + 1 && t.y + t.h <= b.y + b.h + 1;
  for (const b of press) { const held = things.filter((t) => t !== b && t.kind !== 'box' && inside(t, b)); if (!b.text) b.text = held.find((t) => t.text)?.text ?? null; for (const t of held) t.gone = true; }
  return things.filter((t) => !t.gone);
}

// Whether two units are in one group of the seen picture (`d.shape.tree`): the smallest group either is set in holds
// the other. Without the picture, nothing is a group.
const parents = new WeakMap();
function together(d, a, b) {
  const tree = d.shape?.tree; if (!tree) return false;
  if (!parents.has(tree)) { const up = new Map(), walk = (n, p) => { if (n.unit !== undefined && !up.has(n.unit)) up.set(n.unit, p); for (const c of n.children ?? []) walk(c, n); }; walk(tree, null); parents.set(tree, up); }
  const up = parents.get(tree), holds = (n, i) => !!n && (n.unit === i || (n.children ?? []).some((c) => holds(c, i)));
  return holds(up.get(a), b) || holds(up.get(b), a);
}

// The main action among some things (section 30): a filled button with words whose fill stands out at 3:1 from what is
// behind it, drawn once or twice among `all` (a filled button repeated down a list belongs to the list); of several,
// the one standing out most. → { act, filled, pressed } with `act` and each of `filled` as { t, k }
function mainOf(d, things, all = things) {
  const roleOf = (t) => d.shape.roleOf?.[t.i] ?? null, lookOf = (t) => d.shape.lookOf?.[t.i] ?? null, ground = d.ground ?? '#ffffff';
  const pressed = things.map((t, k) => ({ t, k })).filter(({ t }) => PRESS.has(t.does) && (t.kind === 'box' || t.kind === 'picture' || /^(Link|Control)/.test(roleOf(t) ?? '')));
  // a see-through fill is judged as it lands on its ground: white at 5% on a dark page is a dark button, not a white one
  // (found by use, 2026-12-29: linear.app's quiet "Contact sales" was named the main action over its white "Get started")
  const lands = (fill, on) => { const [h, p] = (fill ?? '').split('/'); if (!h) return null; if (!p) return h; const a = parseFloat(p) / 100, x = rgb(h), y = rgb(on); return x && y ? `#${[0, 1, 2].map((k) => Math.round((x[k] * a + y[k] * (1 - a)) * 255).toString(16).padStart(2, '0')).join('')}` : h; };
  // a gradient is seen where it stands out most from its ground: the strongest of its colours is the one it is known by
  const painted = (t) => d.shape.paintOf?.[t.i] ?? null, onto = (t) => d.shape.groundOf?.[t.i] ?? ground;
  const stands = (t) => Math.max(0, ...(painted(t) ?? [lands((lookOf(t) ?? '').split('|')[1], onto(t))]).map((c) => contrast(c, onto(t)) ?? 0));
  const strong = (t) => (roleOf(t) === 'Button, filled' || (/^Button(, outlined)?$/.test(roleOf(t) ?? '') && painted(t))) && stands(t) >= 3, alike = (t) => all.filter((u) => strong(u) && lookOf(u) === lookOf(t)).length;
  // A button with a twin drawn alike beside it in its row is one of a set (two pills, Work and About; Download for Mac
  // and for Windows): neither stands out from the other, so neither is the main action (found by the empirical run,
  // where a pair of navigation pills was named the main action on two pages). Beside: rows overlapping, and the two in
  // one group of the seen picture, the group the page's own gaps make by chance (seen.js and group.js: no gap between
  // them that reads as a break), so how near is near is the page's own.
  const twin = (t) => all.some((u) => u !== t && strong(u) && lookOf(u) === lookOf(t) && u.y < t.y + t.h && t.y < u.y + u.h && together(d, t.i, u.i));
  const filled = pressed.filter(({ t }) => strong(t) && alike(t) <= 2 && !twin(t)), act = filled.reduce((a, x) => (!a || stands(x.t) > stands(a.t) || (stands(x.t) === stands(a.t) && x.t.w * x.t.h > a.t.w * a.t.h) ? x : a), null);
  return { act, filled, pressed };
}

// The main action of each screen down the page (section 38), from the drawing alone: the eye's reading needs a
// screen's pixels, and only the first is taken. A long page asks for one action a screen at most, or none.
export function actionsDown(d) {
  const tall = d.screen ?? 900, reach = d.reach ?? tall, all = thingsIn(d, -Infinity, Infinity), out = [];
  for (let k = 0, top = 0; top < reach && k < 40; k++, top += tall) {
    const here = all.filter((t) => t.y + t.h / 2 >= top && t.y + t.h / 2 < top + tall), { act, filled } = mainOf(d, here, all);
    out.push({ screen: k + 1, what: act ? act.t.text ?? act.t.named ?? null : null, filled: filled.length, others: filled.filter((x) => x !== act).map((x) => x.t.text ?? x.t.named ?? null) });
  }
  return out;
}

export function seenAt(d) {
  const things = thingsIn(d, 0, d.tall);
  if (things.length < 3) return null;
  const p = pull(png(d.shot)), share = shares(p, things), order = stops(p, things, 5), second = d.again ? stops(pull(png(d.again)), things, 5) : order, sum = (f) => things.reduce((s, t, k) => s + (f(t) ? share[k] : 0), 0);
  const texts = things.filter((t) => t.kind === 'text' && t.size), head = texts.length ? texts.reduce((a, t) => (t.size > a.size ? t : a)) : null;
  // the heading the markup ranks highest on this screen, and which stop it is (loud against important, section 24)
  const roleOf = (t) => d.shape.roleOf?.[t.i] ?? null, top = (d.roles?.list ?? []).find((r) => r.kind === 'heading')?.name, main = top ? things.find((t) => roleOf(t) === top) : null;
  // How many places compete for the eye. The pull that falls on the things is a share for each; the entropy of
  // those shares, as a power of two, is how many things pulling equally would be as spread as this screen is. One
  // clear focus gives a number near one; a screen where nothing leads gives a number near how many things it has.
  // The page's main action (section 30). Fluent 2: "Only use one primary button in a layout for the most important
  // action"; Android's TV buttons: "The more important the action is, the more emphasis its button should have", and
  // a filled button has "the most visual impact". See mainOf. Then two views are set side by side: what the drawing
  // says is the main action, and what the pixels pull to. It should pull harder than anything else that can be pressed.
  const { act, filled, pressed } = mainOf(d, things);
  const action = act && { what: act.t.text ?? null, named: act.t.named, box: { x: act.t.x, y: act.t.y, w: act.t.w, h: act.t.h }, stop: order.findIndex((o) => o.thing === act.k) + 1, share: share[act.k], filled: filled.length, others: filled.filter((x) => x !== act).map((x) => x.t.text ?? x.t.named ?? null),
    louder: pressed.filter((x) => x !== act && share[x.k] > share[act.k]).sort((a, b) => share[b.k] - share[a.k]).map((x) => ({ what: x.t.text ?? x.t.named ?? null, role: roleOf(x.t), times: share[x.k] / Math.max(share[act.k], 1e-9) })) };
  const on = share.reduce((n, v) => n + v, 0), spread = on > 0 ? 2 ** share.reduce((h, v) => (v > 0 ? h - (v / on) * Math.log2(v / on) : h), 0) : null;
  return { spread: spread && { places: Math.round(spread * 10) / 10, of: things.length }, stands: order.length > 1 ? order[0].peak / order[order.length - 1].peak : null, stops: order.map((o, k) => ({ held: second[k]?.thing === o.thing, kind: things[o.thing].kind, does: things[o.thing].does, what: things[o.thing].text ?? null, named: things[o.thing].named, role: roleOf(things[o.thing]), share: o.share, strength: o.peak / order[0].peak, at: o.at, box: { x: things[o.thing].x, y: things[o.thing].y, w: things[o.thing].w, h: things[o.thing].h } })),
    on: { pressed: sum((t) => PRESS.has(t.does)), pictures: sum((t) => t.kind === 'picture' && !PRESS.has(t.does)), text: sum((t) => t.kind === 'text' && !PRESS.has(t.does)) },
    head: head && { what: head.text, size: head.size, stop: order.findIndex((o) => things[o.thing].i === head.i) + 1 },
    main: main && { what: main.text, role: top, stop: order.findIndex((o) => things[o.thing] === main) + 1 }, action, pressable: pressed.length, map: p };
}

export async function shapeRun(browser, { address, width = 1440, narrow: narrowWidth = null, text: textSize = null, press = null, wait = 1500, picture = null, timeout = 60000, pieces = false }) {
  const readAt = async (width, keep = false, fontSize = null, whole = false, tries = 0) => {
    // how long each part of a reading takes, kept with it (`times`, in ms), so a slow page says why it is slow
    const times = {}, t0 = Date.now(); let tl = t0; const lap = (name) => { const now = Date.now(); times[name] = now - tl; tl = now; };
    // The reader is a script the page loads from plumber; a page whose content security policy allows only its own
    // scripts would refuse it. The page is only read, so its policy is set aside for this window (Playwright's
    // bypassCSP); nothing the page itself does changes.
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, bypassCSP: true });
    // A person's own text size: the browser's default, which text set in rem and em follows and text set in px does
    // not. Set through the debugging protocol, as the page check does (src/craft-run.ts, larger text).
    if (fontSize) { const cdp = await page.context().newCDPSession(page); await cdp.send('Page.setFontSizes', { fontSizes: { standard: fontSize, fixed: Math.round((fontSize * 13) / 16) } }); }
    await page.route('**/__shape__/*.js', (route) => {
      const name = new URL(route.request().url()).pathname.split('/').pop();
      try { route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: readFileSync(join(here, name)) }); } catch { route.fulfill({ status: 404, body: '' }); }
    });
    // what failed while the page loaded: a request that got no answer, a socket that broke. A page whose backend
    // did not answer often sits on its loading screen, and that screen is then what gets read. (A request the page
    // itself gave up on is not a failure.)
    const failed = new Set(), host = (u) => { try { return new URL(u).host; } catch { return u; } };
    page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) failed.add(host(r.url())); });
    page.on('websocket', (ws) => ws.on('socketerror', () => failed.add(host(ws.url()))));
    // A page that loads itself again while it is read (a dev server that prepares what it needs on the first visit and
    // then reloads, Vite's "optimized dependencies changed") is read once it has come back: a home page read in the
    // middle of that reload counted no looks at all, on a cold dev server, 2026-12-03
    let loads = 0; page.on('framenavigated', (f) => { if (f === page.mainFrame()) loads++; });
    await page.goto(address, { waitUntil: 'load', timeout }); lap('load');
    const came = loads;
    // A page that draws itself after it loads is read once it has gone quiet: no more requests for half a second
    // (a loading state can sit still for longer than that), then the same number of elements for `wait` ms
    // (`still`). Twenty seconds at most for each.
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); lap('quiet');
    await still(page, wait); lap('still');
    // Pictures a page loads only when they come near the window are blank until then, and a wall of blank tiles has no
    // copies to find (a portfolio's masonry read as empty boxes). So the page is walked through once, a screen at a
    // time, with its lazy pictures asked for at once, and read from the top when they have come or eight seconds
    // have passed; then it is let go quiet again. (A step of a third of a second: on that portfolio a tenth of one
    // left two thirds of its pictures out, 10 below the second screen against 34.)
    // Only a page with pictures still to come is walked: one whose pictures are all drawn is read as it is, with no
    // three seconds spent scrolling (found by the final pass: every read had become three seconds slower).
    const waiting = await page.evaluate(() => !!document.querySelector('img[loading="lazy"], img[data-src], img[data-srcset], source[data-srcset]') || [...document.images].some((i) => !i.complete || i.naturalWidth === 0)).catch(() => false);
    if (waiting) await page.evaluate(async () => {
      const end = Date.now() + 8000, pause = (ms) => new Promise((done) => setTimeout(done, ms)), tall = () => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0);
      for (const img of document.querySelectorAll('img[loading="lazy"]')) img.loading = 'eager';
      for (let y = 0; y < tall() && Date.now() < end; y += Math.max(200, innerHeight * 0.8)) { scrollTo(0, y); await pause(350); }
      scrollTo(0, 0);
      await Promise.race([Promise.all([...document.images].filter((i) => !i.complete).map((i) => i.decode().catch(() => {}))), pause(Math.max(0, end - Date.now()))]);
    }).catch(() => {});
    if (waiting) { await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); await still(page, Math.min(wait, 800)); }
    await firstFrames(page);
    lap('woken');
    if (press) { await page.getByText(press, { exact: true }).first().click(); await page.waitForTimeout(1500); }
    // A page is read at rest: anything moving that will stop (a fade, a slide coming in) is waited for, by the same
    // twenty seconds. What never stops (a spinner, a ticker) is counted, since it is why a look may not hold.
    const moving = (endless) => page.evaluate((endless) => document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity) !== endless).length, endless).catch(() => 0);
    for (let k = 0; k < 40 && (await moving(false)); k++) await page.waitForTimeout(500);
    const endless = await moving(true); lap('rest');
    // the first screen as pixels, for where the eye is pulled
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200);
    // twice, a moment apart: a page that moves gives two pictures, and a stop that changes place between them is
    // not one to lean on. The page's own movement is the measure; no margin is picked.
    const shot = await page.screenshot({ type: 'png' }); await page.waitForTimeout(400);
    const again = await page.screenshot({ type: 'png' }); lap('pictures');
    // The whole page as pixels, for balance (balance.js): every set of copies and sections on the page is weighed, not
    // only those on the first screen. One picture, at most 16,000px tall (about 18 screens; the rest of a longer page is
    // left out), kept only as squares of 8px (pull.js `colours`), and given ten seconds; a page that cannot be taken
    // whole in that time is weighed on its first screen.
    let wholeShot = null;
    if (whole) {
      try {
        const tall = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0));
        const buf = await page.screenshot({ type: 'png', fullPage: true, clip: { x: 0, y: 0, width, height: Math.max(1, Math.min(tall, 16000)) }, timeout: 10000 });
        wholeShot = colours(png(buf));
      } catch { wholeShot = null; }
      lap('whole');
    }
    // (a reload while it settled: let it go quiet again)
    for (let k = 0, seen = came; k < 3 && loads > seen; k++) { seen = loads; await page.waitForLoadState('load', { timeout }).catch(() => {}); await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); await still(page, wait); }
    const before = loads;
    let read = null;
    try { read = await page.evaluate(async (site) => { const { survey } = await import('/__shape__/survey.js'); return survey(window, site); }, new URL(address).host); } catch (e) { if (loads === before) throw e; }
    lap('reading');
    // (and one that reloaded while it was being read is read again from the start, twice at most)
    if (loads > before && tries < 2) { await page.close(); return readAt(width, keep, fontSize, whole, tries + 1); }
    if (!read) throw new Error('the page kept loading itself again while it was read');
    // (one that drew nothing at all is read once more in a fresh window: a cold dev server leaves pages blank that were
    // loading when it swapped what it had prepared, as the site's reader found, src/shape-site.ts)
    if (!read.things && tries < 2) { await page.close(); await new Promise((done) => setTimeout(done, 1500)); return readAt(width, keep, fontSize, whole, tries + 1); }
    // the units that are turned or slanted, or sit inside a picture of an interface (read.js marks both): the readings
    // made here from the seen picture leave them out, as the page's own judges do (kinds.js)
    if (read.shape) read.shape.turned = await page.evaluate(async () => { const { read } = await import('/__shape__/read.js'); return read(window).units.flatMap((u, i) => (u.turned ? [i] : [])); }).catch(() => []);
    read.times = times; read.shot = shot; read.again = again; if (wholeShot) read.whole = wholeShot; read.tall = 900; read.failed = [...failed]; read.endless = endless;
    if (keep) read.page = page; else await page.close();
    return read;
  };
  let data, narrow = null;
  data = await readAt(width, !!picture, null, true); if (narrowWidth) narrow = await readAt(narrowWidth);
  const larger = textSize ? await readAt(width, false, textSize) : null;
  { const t = Date.now(); data.eye = seenAt(data); data.times.eye = Date.now() - t; } data.actions = actionsDown(data); delete data.shot; delete data.again; if (narrow) { delete narrow.shot; delete narrow.again; }
  // --picture <name>: the reading drawn over the page itself. <name>-recipe.png is the whole page with the lines its
  // things keep (blue where they start, green where they are centred, violet where they end), its columns as bands,
  // and each miss outlined in red with what it is off by. <name>-eye.png is the first screen with the pull as a red
  // wash and the first stops numbered.
  if (picture) {
    const page = data.page; delete data.page;
    const clear = () => page.evaluate(() => document.querySelectorAll('.__shape__').forEach((e) => e.remove()));
    await page.evaluate(({ r, m }) => {
      const tall = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), root = document.createElement('div');
      root.className = '__shape__'; root.style.cssText = `position:absolute;left:0;top:0;width:100%;height:${tall}px;z-index:2147483647;pointer-events:none;overflow:hidden`;
      const mk = (css, text) => { const e = document.createElement('div'); e.style.cssText = `position:absolute;box-sizing:border-box;${css}`; if (text) e.textContent = text; root.appendChild(e); return e; };
      if (r.columns) for (let k = 0; k < r.columns.count; k++) mk(`left:${r.columns.from + k * (r.columns.width + r.columns.gap)}px;top:0;width:${r.columns.width}px;height:${tall}px;background:rgba(10,92,255,0.05)`);
      const most = Math.max(1, ...r.lines.at.map((l) => l.things)), tint = { start: '10,92,255', middle: '18,161,80', end: '138,43,226' };
      for (const l of r.lines.at) mk(`left:${l.x}px;top:${l.from}px;width:0;height:${l.to - l.from}px;border-left:1px ${l.type === 'middle' ? 'dashed' : 'solid'} rgba(${tint[l.type]},${0.25 + 0.65 * (l.things / most)})`);
      const tag = (b, text) => { mk(`left:${b.x - 2}px;top:${b.y - 2}px;width:${b.w + 4}px;height:${b.h + 4}px;border:2px solid #e5263c;border-radius:3px`); mk(`left:${Math.max(0, b.x - 2)}px;top:${Math.max(0, b.y - 20)}px;background:#e5263c;color:#fff;font:600 11px/16px system-ui,sans-serif;padding:0 5px;border-radius:3px;white-space:nowrap`, text); };
      for (const e of m.edges) tag(e.at, `${Math.abs(e.by)}px off the ${e.edge} ${e.keep} share`);
      for (const s of m.spaces) tag(s.at, `${s.is}px where ${s.keep} are ${s.step}px`);
      for (const f of m.sizes) tag(f.at, `${f.size}px beside ${f.near}px`);
      for (const s of m.shapes) tag(s.at, `${Math.abs(s.by)}% off its shape`);
      for (const c of m.copies) tag(c.at, 'a copy that differs');
      document.documentElement.appendChild(root);
    }, { r: data.recipe, m: data.misses });
    await page.screenshot({ path: `${picture}-recipe.png`, fullPage: true }); await clear();
    if (data.eye) {
      await page.evaluate((e) => {
        const c = document.createElement('canvas'); c.className = '__shape__'; c.width = window.innerWidth; c.height = window.innerHeight; c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none'; document.documentElement.appendChild(c);
        const g = c.getContext('2d'), top = Math.max(...e.values), floor = [...e.values].sort((a, b) => a - b)[Math.floor(e.values.length / 2)];
        e.values.forEach((v, i) => { const k = (v - floor) / (top - floor || 1); if (k <= 0) return; g.fillStyle = `rgba(255,0,60,${Math.min(0.7, 0.7 * Math.sqrt(k))})`; g.fillRect((i % e.width) * e.cell, Math.floor(i / e.width) * e.cell, e.cell, e.cell); });
        e.stops.forEach((s, k) => { g.strokeStyle = '#0a5cff'; g.lineWidth = 2; g.strokeRect(s.box.x, s.box.y, s.box.w, s.box.h); g.fillStyle = '#0a5cff'; g.beginPath(); g.arc(s.at.x, s.at.y, 14, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 16px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k + 1), s.at.x, s.at.y + 1); });
      }, { values: Array.from(data.eye.map.map), width: data.eye.map.width, cell: data.eye.map.cell, stops: data.eye.stops });
      await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `${picture}-eye.png` });
    }
    await page.close();
  }
  // At a larger text size: how big each role's text becomes, matched piece by piece by its words. A role whose text
  // does not grow with the rest can end up smaller than the body it heads (section 24).
  if (larger) {
    const now = new Map(); for (const [text, , size] of larger.shape?.sized ?? []) if (text && !now.has(text)) now.set(text, size);
    const by = new Map(); for (const [text, role, size] of data.shape?.sized ?? []) { if (!role || !now.has(text)) continue; const r = by.get(role) ?? by.set(role, []).get(role); r.push([size, now.get(text)]); }
    const mid = (xs) => { const v = [...xs].sort((a, b) => a - b); return v[v.length >> 1]; };
    const roles = (data.roles?.list ?? []).filter((r) => by.has(r.name)).map((r) => { const pairs = by.get(r.name); return { name: r.name, kind: r.kind, level: r.level, from: mid(pairs.map((p) => p[0])), to: mid(pairs.map((p) => p[1])), pieces: pairs.length }; });
    const body = roles.find((r) => /^(Body|Main text)$/.test(r.name));
    // a heading that was larger than the body and is no longer larger by a step a person can tell (one part in sixty)
    const under = body ? roles.filter((r) => r.kind === 'heading' && r.from > body.from * (1 + 1 / 60) && r.to <= body.to * (1 + 1 / 60)).map((r) => ({ name: r.name, same: r.to >= body.to * (1 - 1 / 60) })) : [];
    const swapped = []; for (const a of roles) for (const b of roles) if (a.kind === 'heading' && b.kind === 'heading' && a.level < b.level && a.from >= b.from && a.to < b.to) swapped.push([a.name, b.name]);
    data.larger = { size: textSize, roles, under, swapped };
  }
  const kept = narrow && survives(data.shape, narrow.shape);
  if (larger) delete larger.shape;
  // every piece of text with its role, size and look, for a reading of several pages together
  if (pieces) data.pieces = data.shape?.sized ?? [];
  // grids, symmetric rows and alternations, and each copy's drift in a designer's words (kinds.js); for a site, the
  // components this page builds, to be set against the other pages'
  data.address = address; // read by the components a site's pages are set against each other with (kinds.js)
  data.regular = regularOf(data, boxOf); if (pieces) data.kinds = kindsOf(data, boxOf);
  if (kept) data.narrow = { width: narrow.width, things: narrow.things, shown: narrow.shown, reach: narrow.reach, screen: narrow.screen, kept, recipe: narrow.recipe, misses: narrow.misses, busy: narrow.busy };
  // the page as one description, and what to fix first (story.js); it needs the units and the eye's map, so it is
  // read before they are let go
  data.story = story(data); delete data.whole;
  // every look of a role that is drawn once or twice: folded into a style (with the signals that decided it) or kept
  // as drawn (with its reason), for tools that read the JSON
  data.decisions = folds((data.roles?.list ?? []).filter((x) => x.kind !== 'box' && x.kind !== 'picture'), 3).map((f) => ({ role: f.role, into: f.into ?? null, text: f.text ?? null, pieces: f.pieces, folded: !f.why, slip: !!f.slip, why: f.why ?? null, reason: f.reason ?? null, signals: f.signals ?? [] }));
  delete data.shape;
  if (data.eye) data.eye.map = { width: data.eye.map.width, height: data.eye.map.height, cell: data.eye.map.cell, values: Array.from(data.eye.map.map, (v) => Math.round(v * 1000) / 1000) };
  data.address = address;
  called(data);
  return data;
}

// The reading on the page itself, in a window a person can use (section 22): the page with its own lines drawn over
// it and the first miss lit, from onpage.js. `browser` is a Chromium with a window (not headless). The overlay's
// source is served to the page under its own path, so nothing has to be set up in the app. It resolves when the
// window is closed, with what was found when it opened.
// `writer` (from the command): { write({ address, width }) → { edits, files, skipped, id }, undo(id) → { said },
// layout(ask) → the same as write, edit(ask) → the same, check(ask) → where an edit would land { ok, why, changes,
// edits, left }, look(look) → which pages use a token { name, pages: [{ path, uses }], unread } (these two write
// nothing and say nothing in the terminal) }. It is lent to the view as `__plumberWrite`, so W in tidy and
// fix first writes the tidy into the code (src/shape-write.ts), W on a layout (G) writes its class changes
// (src/shape-layout-write.ts), W in edit (M) writes the values changed by hand (src/shape-edit-write.ts), and
// U takes either back; whatever it throws comes back to the view as `{ error }`.
export async function shapeLive(browser, { address, wait = 1500, timeout = 60000, said = () => {}, writer = null, first = false }) {
  const page = await browser.newPage({ viewport: null, bypassCSP: true });
  const src = join(here, '..');
  await page.route('**/__plumber__/**', (route) => {
    const file = join(src, decodeURIComponent(new URL(route.request().url()).pathname.split('/__plumber__/')[1] ?? ''));
    if (!file.startsWith(src)) return route.fulfill({ status: 404, body: '' });
    try { route.fulfill({ contentType: file.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8', body: readFileSync(file) }); } catch { route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto(address, { waitUntil: 'load', timeout });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await still(page, wait);
  // (the live view shows the page as it is read: its videos with no poster get their first frame too)
  await firstFrames(page);
  await lend(page);
  // What a page cannot read of itself, for words a layout lays over a picture (pixels.js): `{ url }`, a picture from
  // another site fetched again as the page's own browser fetches it (its cookies), its bytes handed to the page, which
  // decodes them as its own; `{ x, y, width, height }`, a rectangle of the screen as it shows now, as a PNG (a drawing,
  // a canvas, a video)
  await page.exposeFunction('__plumberPixels', async (r = {}) => {
    try {
      if (r.url) {
        if (!/^https?:\/\//.test(String(r.url))) return { error: 'only a picture with a web address is fetched' };
        const res = await page.context().request.get(String(r.url), { timeout: 15000, headers: { referer: page.url() } });
        if (!res.ok()) return { error: `the picture's address answered ${res.status()}` };
        const body = await res.body();
        if (body.length > 15e6) return { error: 'the picture is larger than 15 MB' };
        return { bytes: body.toString('base64'), type: res.headers()['content-type'] ?? '' };
      }
      const clip = { x: Math.max(0, Number(r.x) || 0), y: Math.max(0, Number(r.y) || 0), width: Math.max(1, Number(r.width) || 1), height: Math.max(1, Number(r.height) || 1) };
      return { png: (await page.screenshot({ type: 'png', scale: 'css', clip, caret: 'initial', animations: 'allow' })).toString('base64') };
    } catch (error) { return { error: String(error?.message ?? error).split('\n')[0] }; }
  });
  // the last write, for a dev server that reloads the page to show it: the view opened again says it, and U still works
  let wrote = null;
  if (writer) await page.exposeFunction('__plumberWrite', async (ask = {}) => {
    const got = await (async () => {
      try {
        if (ask.undo) { wrote = null; return await writer.undo(String(ask.undo)); }
        // only the app this window was opened on is written to
        const at = new URL(ask.address ?? address, address);
        if (at.origin !== new URL(address).origin) return { error: `${at.origin} is not the app this window opened` };
        if (ask.layout) return writer.layout ? await writer.layout(ask.layout) : { error: 'this command cannot write a layout' };
        // asks that write nothing and answer with data: where an edit would land, and which pages use a token
        if (ask.check) return writer.check ? await writer.check(ask.check) : { error: 'this command cannot check an edit' };
        if (ask.look) return writer.look ? await writer.look(ask.look) : { error: 'this command cannot look at the site' };
        if (ask.edit) return writer.edit ? await writer.edit(ask.edit) : { error: 'this command cannot write an edit' };
        return await writer.write({ address: at.href, width: ask.width });
      } catch (error) { return { error: String(error?.message ?? error).split('\n')[0] }; }
    })();
    if (!ask.undo && got?.id && got.files) wrote = { id: got.id, edits: got.edits, files: got.files, skipped: got.skipped ?? [], at: Date.now() };
    return got;
  });
  // Where the eye goes on the first screen needs the screen's pixels, which a page cannot take of itself: the first
  // screen is taken here, twice a moment apart as the command does, and the stops are handed to the view.
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200);
  const shot = await page.screenshot({ type: 'png' }); await page.waitForTimeout(400);
  const again = await page.screenshot({ type: 'png' });
  const read = await page.evaluate(async () => { const { survey } = await import('/__plumber__/shape/survey.js'); return { ...survey(window, location.host), tall: window.innerHeight }; });
  // the pull map goes with the stops, as plain numbers: what to fix first weighs a finding on the first screen by it
  let eye = null; try { eye = seenAt({ ...read, shot, again }); if (eye) eye.map = { width: eye.map.width, height: eye.map.height, cell: eye.map.cell, map: Array.from(eye.map.map, (v) => Math.round(v * 1000) / 1000) }; } catch { eye = null; }
  const open = (eye) => page.evaluate(async (eye) => { const { shapeView } = await import('/__plumber__/shape/onpage.js'); window.__plumberShape = await shapeView(window, { eye }); return await window.__plumberShape.open(); }, eye);
  const found = await open(eye);
  // the command opens on what to fix (`first`), not on the lines the page keeps; asked of the view and not typed, since
  // a page can hold the keys
  const toFix = () => (first ? page.evaluate(() => window.__plumberShape?.first?.()).catch(() => {}) : null);
  await toFix();
  said(found);
  // A dev server that reloads the page (a change it cannot hot-update, a write it reloads on) takes the view with it:
  // it is opened again on the page that loads, with the eye's stops only where it is the page they were read on
  page.on('load', () => {
    // (a load within a few seconds of a write is the dev server showing it: the view says it was written, and U works)
    const w = wrote && Date.now() - wrote.at < 15000 ? wrote : null; wrote = null;
    firstFrames(page);
    open(page.url() === address ? eye : null).then(() => (w ? page.evaluate((w) => window.__plumberShape?.resume?.(w), w) : toFix())).catch(() => {});
  });
  await page.waitForEvent('close', { timeout: 0 }).catch(() => {});
  return found;
}

const drawn = (x) => `${x.size}px${x.weight >= 600 ? ' bold' : x.weight >= 500 ? ' medium' : ''}`;
// how a second look differs from a role's first, in words: only what differs is said (the parts of a look, in
// the order the page reader builds it: typeface, size, weight, colour, underline, case, slant, box, strength, mark)
const unlike = (a, b) => {
    const p = (a ?? '').split('|'), q = (b ?? '').split('|'), said = [];
    if (p[0] !== q[0]) said.push(`in ${q[0]}`);
    if (p[1] !== q[1] || p[2] !== q[2]) said.push(drawn({ size: parseFloat(q[1]), weight: Number(q[2]) }));
    if (p[3] !== q[3]) said.push(`in ${q[3]}`);
    if (p[4] !== q[4]) said.push(q[4] ? 'underlined' : 'not underlined');
    if (p[5] !== q[5]) said.push(q[5] === 'uppercase' ? 'in capitals' : q[5] === 'none' ? 'in its own case' : q[5]);
    if (p[6] !== q[6]) said.push(q[6]);
    if (p[7] !== q[7]) said.push(q[7] ? 'in a box' : 'out of a box');
    if (p[8] !== q[8]) said.push('fainter or stronger');
    if (p[9] !== q[9]) said.push(q[9] ? 'with a mark' : 'without a mark');
    return said.join(', ') || 'another way';
};

// Several pages of one site read together (section 25): each page as it is, and what its pages say differently.
// A role drawn one way on one page and another way on the next is a site that speaks two languages; so are the same
// words, found once on every page (a shared header, a footer), drawn differently from page to page.
export async function shapeSite(browser, ask) {
  const pages = [];
  for (const address of ask.addresses) pages.push(await shapeRun(browser, { ...ask, address, pieces: true }));
  const read = pages.filter((p) => p.things), across = { roles: [], shared: [], scales: [] };
  // the type scale each page counts in: a site whose pages count in different steps, or from different roots, is two
  // systems of type (section 26)
  const scaleKey = (p) => (p.recipe?.scale ? `${p.recipe.scale.kind}|${p.recipe.scale.step}|${p.recipe.root}` : `none|${p.recipe?.root}`);
  const byScale = new Map(); for (const p of read) (byScale.get(scaleKey(p)) ?? byScale.set(scaleKey(p), []).get(scaleKey(p))).push(p);
  if (byScale.size > 1) across.scales = [...byScale.values()].sort((a, b) => b.length - a.length).map((ps) => ({ scale: ps[0].recipe?.scale ?? null, root: ps[0].recipe?.root, off: ps.map((p) => p.recipe?.scale?.off ?? []), pages: ps.map((p) => p.address) }));
  else if (read.length && read[0].recipe?.scale) across.scale = { scale: read[0].recipe.scale, root: read[0].recipe.root, off: read.map((p) => ({ page: p.address, off: p.recipe?.scale?.off ?? [] })).filter((x) => x.off.length) };
  // each role's main look on each page that has it, with how many pieces carry it there
  const roleLooks = new Map();
  // Only roles the markup names the same on every page are compared: a heading level is the page's own word, the same
  // on each page. Body and the other text are named within a page (by which carries the most words), so on a list page
  // and an article they are different things and are not set against each other.
  for (const p of read) for (const r of p.roles?.list ?? []) { if (r.kind !== 'heading') continue; const m = roleLooks.get(r.name) ?? roleLooks.set(r.name, []).get(r.name); m.push({ page: p.address, look: r.looks[0].look, size: r.size, weight: r.weight, pieces: r.looks[0].pieces }); }
  for (const [name, list] of roleLooks) {
    if (list.length < 2) continue;
    const ways = new Map(); for (const x of list) (ways.get(x.look) ?? ways.set(x.look, []).get(x.look)).push(x);
    if (ways.size > 1) across.roles.push({ name, ways: [...ways.values()].sort((a, b) => b.length - a.length).map((xs) => ({ look: xs[0].look, size: xs[0].size, weight: xs[0].weight, pages: xs.map((x) => x.page) })) });
  }
  // The same words in the same place on every page read: the site's own header and footer. Once on each page, and
  // not a link to the page itself (a link that marks where you are is drawn apart on purpose, and is left out).
  const once = read.map((p) => { const c = new Map(); for (const [text, role, , look, x, y] of p.pieces ?? []) { if (!text) continue; const k = c.get(text); c.set(text, k ? null : { role, look, x, y }); } return c; });
  if (once.length >= 2) for (const [text, first] of once[0]) {
    if (!first || /^Heading /.test(first.role ?? '') || !once.every((c) => c.get(text) && Math.abs(c.get(text).x - first.x) <= 1 && Math.abs(c.get(text).y - first.y) <= 1)) continue; // headings are compared as roles
    const looks = once.map((c, k) => ({ look: c.get(text).look, page: read[k].address }));
    if (new Set(looks.map((l) => l.look)).size > 1) across.shared.push({ text, looks });
  }
  // the same component on several pages, compared part for part: the way most pages build it is the system (kinds.js)
  across.kinds = acrossKinds(read.map((p) => p.kinds).filter(Boolean));
  for (const p of pages) { delete p.pieces; delete p.kinds; }
  return { pages, across };
}

export function formatSite(site) {
  const { pages, across } = site, many = (n, one, more) => `${n} ${n === 1 ? one : more}`, path = (a) => { try { return new URL(a).pathname; } catch { return a; } };
  const out = [`${many(pages.length, 'page', 'pages')} of one site, read together`, ''];
  out.push('EACH PAGE');
  for (const p of pages) {
    if (!p.things) { out.push(`  ${path(p.address).padEnd(16)} nothing is drawn${p.failed?.length ? ` (a connection failed: ${p.failed[0]})` : ''}`); continue; }
    const m = p.misses, total = m.edges.length + m.spaces.length + m.sizes.length + m.shapes.length + m.copies.length, B = p.busy, screens = Math.max(1, (p.reach ?? 0) / Math.max(1, p.screen ?? 900));
    out.push(`  ${path(p.address).padEnd(16)} ${String(p.things).padStart(5)} things, ${many(p.roles?.list?.length ?? 0, 'role', 'roles')}, ${many(total, 'miss', 'misses')}${B ? `, ${Math.round(B.bits / screens)} bits a screen` : ''}`);
  }
  out.push('', 'ACROSS ITS PAGES  (what the pages say differently)');
  const sw = (sc, root) => (!sc ? 'no scale that chance could not have made' : sc.kind === 'ratio' ? `sizes that step by ${tenthOf(sc.step)}` : `whole steps of ${tenthOf(sc.step)}px from a ${root}px root`);
  if (across.scales?.length) out.push(`  Its type is counted ${many(across.scales.length, 'way', 'ways')}: ${across.scales.map((x) => `${sw(x.scale, x.root)} on ${x.pages.map(path).join(', ')}`).join('; ')}.`);
  else if (across.scale) out.push(`  Every page counts its type in ${sw(across.scale.scale, across.scale.root)}.${across.scale.off.length ? ` Off it: ${across.scale.off.map((x) => `${x.off.map((v) => `${v}px`).join(', ')} on ${path(x.page)}`).join('; ')}.` : ''}`);
  for (const r of across.roles) out.push(`  ${r.name} is drawn ${many(r.ways.length, 'way', 'ways')}: ${r.ways.map((w, k) => `${k ? unlike(r.ways[0].look, w.look) : drawn(w)} on ${w.pages.map(path).join(', ')}`).join('; ')}.`);
  for (const s of across.shared.slice(0, 8)) out.push(`  "${s.text.slice(0, 40)}", in the same place on every page, is drawn ${new Set(s.looks.map((l) => l.look)).size} ways: ${s.looks.map((l, k) => `${k && l.look !== s.looks[0].look ? unlike(s.looks[0].look, l.look) : drawn({ size: parseFloat(l.look.split('|')[1]), weight: Number(l.look.split('|')[2]) })} on ${path(l.page)}`).join('; ')}.`);
  if (across.shared.length > 8) out.push(`  and ${across.shared.length - 8} more pieces of shared text.`);
  out.push(...siteLines(across.kinds, path));
  if (!across.roles.length && !across.shared.length && !across.scales?.length) out.push('  nothing: every heading level, and every piece of text the pages share, is drawn the same way on each.');
  out.push('  (Heading levels, and text in the same place on every page, are compared. Body and other text are named within each page, and are not. A menu item that marks the section you are in is drawn apart on purpose.)');
  return out.join('\n') + '\n';
}

// One design system for several pages of a site (section 32): the token sheet of section 29, read from every page at
// once. A role's looks are pooled across the pages, and each token takes the look the role uses most over all of them.
// The type scale is the one the pages share; where they count differently, the one most pages count in. What the
// pages say differently (a heading level drawn two ways, shared words drawn apart) is said at the end, as departures
// from the sheet, page by page.
export function formatSiteSystem(site) {
  const merged = pooled(site); if (!merged) return '/* Nothing is drawn on any of these pages. */\n';
  const read = site.pages.filter((p) => p.things), path = (a) => { try { return new URL(a).pathname; } catch { return a; } }, list = merged.roles.list;
  return siteSheet(site, merged, read, path, list);
}

// several pages' readings pooled into one, for one sheet (section 32) or one token file (section 43)
export function pooled(site) {
  const read = site.pages.filter((p) => p.things); if (!read.length) return null;
  const path = (a) => { try { return new URL(a).pathname; } catch { return a; } };
  const names = new Map();
  for (const p of read) for (const r of p.roles?.list ?? []) {
    const m = names.get(r.name) ?? names.set(r.name, { ...r, pieces: 0, words: 0, looks: new Map(), on: [] }).get(r.name);
    m.pieces += r.pieces; m.words += r.words ?? 0; m.on.push(path(p.address));
    for (const l of r.looks) { const k = m.looks.get(l.look); if (k) { k.pieces += l.pieces; k.style = k.style || l.style; k.held = k.held || l.held; } else m.looks.set(l.look, { ...l }); }
  }
  const list = [...names.values()].map((m) => { const looks = [...m.looks.values()].sort((a, b) => b.pieces - a.pieces); return { ...m, looks, size: looks[0].size ?? m.size, weight: looks[0].weight ?? m.weight, w: looks[0].w ?? m.w, h: looks[0].h ?? m.h, drawn: looks[0].words ?? m.drawn }; });
  // the roles in the order the first page that has each gives them
  // ranked as on one page: headings by level, body, other text, links, controls, then boxes and pictures
  const BOX = ['Field', 'Choice, selected', 'Choice', 'Button, filled', 'Button, outlined', 'Button', 'Button with no words', 'Card you can press', 'Panel', 'Shape', 'Icon', 'Avatar', 'Picture'];
  const rank = (r) => (r.kind === 'heading' ? r.level : /^(Body|Main text)$/.test(r.name) ? 10 : r.kind === 'text' ? 11 + (r.size > (names.get('Body')?.size ?? 0) ? 0 : 1) : r.kind === 'link' ? 13 : r.kind === 'control' ? 14 : 20 + BOX.indexOf(r.name));
  list.sort((a, b) => rank(a) - rank(b));
  const byScale = new Map(); for (const p of read) { const k = p.recipe?.scale ? `${p.recipe.scale.kind}|${p.recipe.scale.step}|${p.recipe.root}` : 'none'; (byScale.get(k) ?? byScale.set(k, []).get(k)).push(p); }
  const most = [...byScale.values()].sort((a, b) => b.length - a.length)[0][0];
  const steps = { across: new Map(), down: new Map() }; for (const p of read) for (const way of ['across', 'down']) for (const [v, n] of p.recipe?.steps?.[way] ?? []) steps[way].set(v, (steps[way].get(v) ?? 0) + n);
  // the code's own values, pooled: spaces and their step, shadows, motion, and each fold's declarations
  const pool = (key, of) => { const m = new Map(); for (const p of read) for (const x of p[key] ?? []) { const k = of(x), e = m.get(k); if (e) { e.n += x.n ?? 0; for (const r of x.roles ?? []) if (!e.roles.includes(r)) e.roles.push(r); for (const w of x.what ?? []) if (!e.what.includes(w)) e.what.push(w); } else m.set(k, { ...x, roles: [...(x.roles ?? [])], what: [...(x.what ?? [])] }); } return [...m.values()]; };
  const spaces = new Map(); for (const p of read) for (const [v, n] of p.spacing?.values ?? []) spaces.set(v, (spaces.get(v) ?? 0) + n);
  const spacing = { values: [...spaces].sort((a, b) => a[0] - b[0]) }; spacing.scale = scale(spacing.values.map(([v]) => v));
  const shadows = pool('shadows', (x) => x.value).sort((a, b) => a.inset - b.inset || a.lift - b.lift), motion = pool('motion', (x) => `${x.ms}|${x.ease}`).sort((a, b) => b.n - a.n);
  const foldCode = []; for (const p of read) for (const f of p.folds ?? []) if (!foldCode.some((g) => g.from === f.from && g.to === f.to)) foldCode.push({ ...f, on: `${f.on} on ${path(p.address)}` });
  const merged = { spacing, shadows, motion, folds: foldCode, things: read.reduce((n, p) => n + p.things, 0), address: `${read.length} pages of ${new URL(read[0].address).host} (${read.map((p) => path(p.address)).join(', ')})`, roles: { list }, recipe: { ...most.recipe, steps: { across: [...steps.across], down: [...steps.down] } }, misses: { sizes: [], edges: [] } };
  return merged;
}

function siteSheet(site, merged, read, path, list) {
  let out = formatSystem(merged).replace(' * Each value is the one that role uses most on this page. */', ' * Each value is the one that role uses most over all these pages. */');
  const A = site.across, dep = [];
  // the spacing step each page counts in (section 37): a page counting in another step, or in none, departs
  const stepOf = (p) => { const sc = p.spacing?.scale; return sc ? `${sc.kind === 'steps' ? `${tenthOf(sc.step)}px steps` : `a ratio of ${tenthOf(sc.step)}`}` : 'no step'; };
  const byStep = new Map(); for (const p of read) (byStep.get(stepOf(p)) ?? byStep.set(stepOf(p), []).get(stepOf(p))).push(path(p.address));
  if (byStep.size > 1) dep.push(`their spaces are counted ${byStep.size} ways (${[...byStep].sort((a, b) => b[1].length - a[1].length).map(([w, ps]) => `${w} on ${ps.join(', ')}`).join('; ')})`);
  // and a page whose root size differs: every rem on it means something else
  const roots = new Map(); for (const p of read) { const r = p.recipe?.root ?? 16; (roots.get(r) ?? roots.set(r, []).get(r)).push(path(p.address)); }
  if (roots.size > 1) dep.push(`their root size differs (${[...roots].map(([r, ps]) => `${r}px on ${ps.join(', ')}`).join('; ')}), so a rem is not the same length on each`);
  if (A.scales?.length) dep.push(`their type is counted ${A.scales.length} ways (${A.scales.map((x) => `${x.scale ? (x.scale.kind === 'ratio' ? `a ${x.scale.step} ratio` : `${x.scale.step}px steps`) : 'no scale'} on ${x.pages.map(path).join(', ')}`).join('; ')})`);
  for (const r of A.roles) for (const w of r.ways.slice(1)) dep.push(`${r.name} is ${w.size}px${w.weight >= 600 ? ' bold' : ''} on ${w.pages.map(path).join(', ')}, where the sheet has ${r.ways[0].size}px`);
  // the sheet's own heading levels out of order: a level drawn smaller than the one below it
  const hs = list.filter((r) => r.kind === 'heading').sort((a, b) => a.level - b.level);
  for (let k = 1; k < hs.length; k++) if (hs[k].size > hs[k - 1].size) dep.push(`${hs[k - 1].name} (${hs[k - 1].size}px, on ${hs[k - 1].on.join(', ')}) is smaller than ${hs[k].name} (${hs[k].size}px, on ${hs[k].on.join(', ')}), so the levels read the wrong way round across the site`);
  for (const x of A.shared.slice(0, 6)) dep.push(`"${x.text.slice(0, 30)}" is drawn ${new Set(x.looks.map((l) => l.look)).size} ways across the pages`);
  out += dep.length ? `/* Departures from this sheet: ${dep.join('; ')}. */\n` : '/* Every page keeps this sheet: each heading level, and every piece of text the pages share, is drawn alike on each. */\n';
  return out;
}

// A colour as the W3C Design Tokens format writes one (2025.10): sRGB components from 0 to 1, its alpha, its hex. From
// what a browser computes: #hex, rgb(), rgba(), oklab() and oklch(), the last two through Björn Ottosson's published
// matrices from OKLab to linear sRGB.
function srgb(c) {
  c = (c ?? '').trim(); let r, g, b, a = 1, m;
  const gamma = (x) => Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  const lab = (L, A, B) => { const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, mm = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s].map(gamma); };
  const num = (v, whole = 1) => (v.endsWith('%') ? (parseFloat(v) / 100) * whole : parseFloat(v));
  if ((m = /^#([0-9a-f]{3,8})$/i.exec(c))) { const h = m[1].length <= 4 ? m[1].split('').map((x) => x + x).join('') : m[1]; [r, g, b] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255); if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255; }
  else if ((m = /^rgba?\(([^)]+)\)$/.exec(c))) { const p = m[1].split(/[\s,/]+/).filter(Boolean); [r, g, b] = p.slice(0, 3).map((v) => num(v, 255) / 255); if (p[3]) a = num(p[3]); }
  else if ((m = /^(oklab|oklch)\(([^)]+)\)$/.exec(c))) { const [main, alpha] = m[2].split('/'), p = main.trim().split(/\s+/); const L = num(p[0]); let A, B; if (m[1] === 'oklch') { const C = num(p[1], 0.4), h = (parseFloat(p[2]) * Math.PI) / 180; A = C * Math.cos(h); B = C * Math.sin(h); } else { A = num(p[1], 0.4); B = num(p[2], 0.4); } [r, g, b] = lab(L, A, B); if (alpha) a = num(alpha.trim()); }
  else return null;
  const hex = `#${[r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`, round = (v) => Math.round(v * 1000) / 1000;
  return { colorSpace: 'srgb', components: [r, g, b].map(round), ...(a < 1 ? { alpha: round(a) } : {}), hex };
}

// The page's system as a W3C Design Tokens file (section 43, format 2025.10, read on designtokens.org): the same
// roles and names as the CSS sheet, each a token with its $type, and every role pointing at the shared tokens by
// reference ({font.body}). Line height is a number times the size, as the format says; letter spacing a dimension.
export function formatTokens(data) {
  if (!data.things) return `${JSON.stringify({ $description: `Nothing is drawn at ${data.address}.` }, null, 2)}\n`;
  const R = data.roles?.list ?? [], root = data.recipe?.root || 16, slug = (n) => n.toLowerCase().replace(/,/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const dim = (pxv) => ({ value: +(pxv / root).toFixed(4), unit: 'rem' }), text = R.filter((x) => x.kind !== 'box' && x.kind !== 'picture');
  const out = { $description: `The design system ${data.address} draws, read from the page by plumber shape. Each value is the one its role uses most.`, color: {}, font: {}, fontWeight: {}, typography: {}, textColor: {} };
  // colours by job, as the sheet names them
  // two colours under one just-noticeable difference apart (ΔEOK 0.02, roles.js) are one colour of the palette
  const palette = new Map(), use = (hex, as, words = 1) => { if (!hex) return null; hex = [...palette.keys()].find((h) => sameColour(h, hex) && alphaOf(h) === alphaOf(hex)) ?? hex; if (!palette.has(hex)) palette.set(hex, { key: hex, users: [], uses: [] }); palette.get(hex).uses.push({ as, words }); return palette.get(hex); };
  const styles = text.flatMap((x) => [x.looks[0], ...x.looks.slice(1).filter((l) => l.style)].map((l, k) => ({ x, l, name: `${slug(x.name)}${k ? `-${k + 1}` : ''}` })));
  const colourOf = new Map(styles.map((s) => [s.name, use((s.l.look ?? '').split('|')[3], s.x.kind === 'link' ? 'link' : s.x.kind === 'heading' ? 'heading' : 'text', s.l.pieces)]));
  for (const x of R.filter((r) => r.kind === 'box' && r.name !== 'Shape')) { const [, fill, edge] = (x.looks[0].look ?? '').split('|'); if (fill) use(fill.replace(/\/(\d+)%$/, (m2, v) => Math.round(Number(v) * 2.55).toString(16).padStart(2, '0')), x.name.startsWith('Button') ? 'accent' : 'surface', x.pieces); if (edge) use(edge.split(' ')[1], 'border', x.pieces); }
  jobs(palette);
  const job = (c) => c.name.replace(/^--color-/, '');
  for (const [hex, c] of palette) { const v = srgb(hex); if (v) out.color[job(c)] = { $type: 'color', $value: v }; }
  // typefaces by job, weights by number, then each role's type and colour by reference
  const fam = (l) => (l.look ?? '').split('|')[0], bodyFam = fam(text.find((x) => /^(Body|Main text)$/.test(x.name))?.looks[0] ?? text[0]?.looks[0] ?? {}), headFam = fam(text.find((x) => x.kind === 'heading')?.looks[0] ?? {});
  const families = new Map(); let others = 0;
  for (const f of [bodyFam, headFam, ...styles.map((s) => fam(s.l))]) if (f && !families.has(f)) families.set(f, f === bodyFam ? 'body' : f === headFam ? 'heading' : /mono|code|consol|courier/i.test(f) && ![...families.values()].includes('mono') ? 'mono' : `${++others}`);
  for (const [f, j] of families) out.font[j] = { $type: 'fontFamily', $value: f };
  for (const s of styles) {
    const [f, , w] = (s.l.look ?? '').split('|'), size = s.l.size ?? s.x.size, lead = s.l.leading ?? s.x.leading, track = s.l.tracking ?? s.x.tracking ?? 0;
    out.fontWeight[w] = { $type: 'fontWeight', $value: Number(w) };
    out.typography[s.name] = { $type: 'typography', $description: s.name === slug(s.x.name) ? s.x.name : `${s.x.name}, another style (${s.l.pieces} pieces)`,
      $value: { fontFamily: families.has(f) ? `{font.${families.get(f)}}` : f, fontSize: dim(size), fontWeight: `{fontWeight.${w}}`, lineHeight: lead ? +(lead / size).toFixed(3) : 1.2, letterSpacing: dim(Math.abs(track) >= 0.05 ? track : 0) } };
    const c = colourOf.get(s.name); if (c) out.textColor[s.name] = { $type: 'color', $value: `{color.${job(c)}}` };
  }
  // the code's spaces, corners, shadows and motion, as the sheet reads them
  const S = data.spacing, ss = S?.scale;
  if (S?.values?.length) { out.space = {}; const top = [...S.values].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([v]) => v).filter((v) => !ss || !ss.off.includes(v)).sort((a, b) => a - b); for (const v of top) out.space[ss?.kind === 'steps' ? String(+(v / ss.step).toFixed(2)).replace('.', '_') : String(Math.round(v))] = { $type: 'dimension', $value: dim(v) }; }
  const RD = data.radii; if (RD && (RD.values.length || RD.round)) { out.radius = {}; RD.values.forEach(([v], k) => { out.radius[String(k + 1)] = { $type: 'dimension', $value: dim(v) }; }); if (RD.round) out.radius.full = { $type: 'dimension', $value: { value: 9999, unit: 'px' } }; }
  const shadowOf = (v) => v.split(/,(?![^(]*\))/).map((layer) => { const colour = /^(rgba?|oklch|oklab)\([^)]*\)|^#[0-9a-f]+/i.exec(layer.trim())?.[0], n = (layer.replace(colour ?? '', '').match(/-?[\d.]+px/g) ?? []).map(parseFloat); return { color: srgb(colour) ?? srgb('#000000'), offsetX: { value: n[0] ?? 0, unit: 'px' }, offsetY: { value: n[1] ?? 0, unit: 'px' }, blur: { value: n[2] ?? 0, unit: 'px' }, spread: { value: n[3] ?? 0, unit: 'px' }, ...(/inset/.test(layer) ? { inset: true } : {}) }; });
  const SH = data.shadows ?? []; if (SH.length) { out.shadow = {}; SH.filter((x) => !x.inset).forEach((x, k) => { out.shadow[String(k + 1)] = { $type: 'shadow', $value: shadowOf(x.value) }; }); SH.filter((x) => x.inset).forEach((x, k) => { out.shadow[`inner-${k + 1}`] = { $type: 'shadow', $value: shadowOf(x.value) }; }); }
  const MO = data.motion ?? [];
  if (MO.length) {
    out.duration = {}; out.easing = {};
    // the keywords' curves, as CSS Easing defines them
    const KEY = { ease: [0.25, 0.1, 0.25, 1], linear: [0, 0, 1, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
    for (const m of MO) out.duration[String(m.ms)] = { $type: 'duration', $value: { value: m.ms, unit: 'ms' } };
    const eases = new Map(); for (const m of MO) eases.set(m.ease, (eases.get(m.ease) ?? 0) + m.n);
    [...eases].sort((a, b) => b[1] - a[1]).forEach(([e], k) => { const c = KEY[e] ?? /^cubic-bezier\(([^)]+)\)$/.exec(e)?.[1].split(',').map(Number); if (c?.length === 4) out.easing[KEY[e] ? e.replace(/^ease-/, '') : String(k + 1)] = { $type: 'cubicBezier', $value: c }; });
  }
  for (const k of Object.keys(out)) if (out[k] && typeof out[k] === 'object' && !Object.keys(out[k]).length) delete out[k];
  return `${JSON.stringify(out, null, 2)}\n`;
}

// a type scale in words: the step, what it is of the root size the page sets, and what each size is
const tenthOf = (v) => Math.round(v * 100) / 100;
export function scaleWords(sc, root = 16) {
  if (sc.kind === 'ratio') return `each size is the one below it times ${tenthOf(sc.step)}: ${sc.on.map((o) => `${o.size}px`).join(', ')}.${sc.off.length ? ` Off it: ${sc.off.map((x) => `${x}px`).join(', ')}.` : ''}`;
  const k = root / sc.step, of = Math.abs(k - Math.round(k)) < 0.01 && Math.round(k) >= 2 && Math.round(k) <= 32 ? ` (${Math.round(k) === 2 ? 'half' : (([, , , 'a third', 'a quarter', 'a fifth', 'a sixth', 'a seventh', 'an eighth', 'a ninth', 'a tenth', 'an eleventh', 'a twelfth'])[Math.round(k)] ?? `1/${Math.round(k)}`)} of the ${root}px the page sets as its root)` : '';
  return `every size is a whole number of ${tenthOf(sc.step)}px${of}: ${sc.on.map((o) => `${o.size} is ${o.n}`).join(', ')}.${sc.off.length ? ` Off it: ${sc.off.map((x) => `${x}px`).join(', ')}.` : ''}`;
}

// The job a colour does, as design systems name colours: the text most words are set in is `text`; another text
// colour standing out more from the surface is `text-strong`, less is `text-muted`; a colour only links use is `link`;
// the fill most boxes have is `surface`; a fill only buttons have is `accent`; a border colour is `border`. How much a
// colour stands out is its contrast with the surface, by WCAG 2's relative luminance. A colour that does two jobs takes
// the one that comes first in that order, since text is what a person reads.
function jobs(palette) {
  const all = [...palette].map(([hex, c]) => ({ hex, c, words: (as) => c.uses.filter((u) => as.includes(u.as)).reduce((n, u) => n + (u.words || 1), 0) }));
  // a fill that lets what is behind show through is a tint laid on a surface, not a surface (#rrggbbaa)
  const see = (hex) => /^#[0-9a-f]{8}$/i.test(hex) && !/ff$/i.test(hex);
  const surface = all.filter((x) => x.words(['surface']) && !see(x.hex)).sort((a, b) => b.words(['surface']) - a.words(['surface']))[0]?.hex ?? '#ffffff';
  const texts = all.filter((x) => x.words(['text', 'heading'])), body = texts.sort((a, b) => b.words(['text']) - a.words(['text']) || b.words(['heading']) - a.words(['heading']))[0];
  const taken = new Map(), give = (x, job) => { const n = (taken.get(job) ?? 0) + 1; taken.set(job, n); x.c.name = `--color-${job}${n > 1 ? `-${n}` : ''}`; };
  for (const x of all) {
    if (x === body) give(x, 'text');
    else if (x.words(['text', 'heading'])) { const mine = contrast(x.hex, surface), its = contrast(body.hex, surface); give(x, mine == null || its == null ? 'text' : mine > its ? 'text-strong' : 'text-muted'); }
    else if (x.words(['link'])) give(x, 'link');
    else if (x.hex === surface) give(x, 'surface');
    else if (see(x.hex) && x.words(['surface', 'accent'])) give(x, 'tint');
    else if (x.words(['accent'])) give(x, 'accent');
    else if (x.words(['surface'])) give(x, 'surface');
    else give(x, 'border');
  }
}

// the looks drawn once or twice, each folded into the nearest style of its role (section 33), said in words
// `code`: the page's own folds with their declarations (survey.js), when the reading has them
// a colour's alpha, in tenths: two colours are one token only when they are see-through alike, since how a see-through
// colour shows depends on what is behind it (found by use: two light inks at 40% and 45% on a dark page were written as
// the opaque #e8e8e8)
const alphaOf = (hex) => (/^#[0-9a-f]{8}$/i.test(hex ?? '') ? Math.round((parseInt(hex.slice(7, 9), 16) / 255) * 10) : 10);

function tidy(text, code = []) {
  const slug = (n) => n.toLowerCase().replace(/,/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const TOKEN = { 'font-family': 'font', 'font-size': 'size', 'font-weight': 'weight', color: 'color', 'text-decoration-line': null, 'text-transform': null, 'font-style': null };
  return folds(text).map((f) => {
    if (f.why) return { role: f.role, pieces: f.pieces, what: f.text, alone: f.why === 'ground' ? `${f.reason ? `is kept: ${f.reason}` : `is drawn on ${f.ground}, where no style of its role is`}: a style of its own, or a role apart` : `is kept as drawn: ${f.reason ?? 'a choice'}` };
    // the line to write: each changed property set to the token of the style it takes, and where it is written now
    // the token is the one the sheet writes for the look it folds into: found by that look among the role's tokened
    // looks (its first, and every one it calls a style), never by a count kept elsewhere; a look with no token of its
    // own is written as its value (found by use: a fold named --link-9-size, which no line declared)
    const into = text.find((x) => x.name === f.into), tokened = into ? [into.looks[0], ...into.looks.slice(1).filter((l) => l.style)] : [];
    const at = tokened.findIndex((l) => l?.look === f.to);
    const c = code.find((x) => x.from === f.from && x.to === f.to), name = at < 0 ? null : `${slug(f.into)}${at ? `-${at + 1}` : ''}`;
    const lines = (c?.changes ?? []).map((x) => `${x.property}: ${x.from} → ${TOKEN[x.property] && name ? `var(--${name}-${TOKEN[x.property]})` : x.to}${x.written ? `${x.written.from ? `, handed down from ${x.written.from}` : ''}${x.written.inline ? `, on ${x.written.from ? 'its' : 'its own'} style` : `, written by ${x.written.selector} in ${x.written.sheet}`}` : ', the browser\'s own'}`);
    return { role: f.role, pieces: f.pieces, what: f.text || unlike(f.main, f.from), into: f.into === f.role ? (f.style ? `style ${f.style + 1}` : 'its token') : `${f.into}${f.style ? `, style ${f.style + 1}` : ''}`, change: unlike(f.from, f.to), lines, on: c?.on, slip: !!f.slip, signals: f.signals ?? [] };
  });
}

// The page's own design system, written as tokens (section 29). Every primitive gives one part: the roles give the
// names, the type scale and the root give the rem values, the steps give the spaces, the boxes give fills, borders
// and corners. Each role's value is the one it uses most; how much of the page those values cover is said, and so is
// what is off them. It describes the page; it is not a proposal of a better one.
export function formatSystem(data) {
  if (!data.things) return `/* Nothing is drawn at ${data.address}. */\n`;
  const R = data.roles?.list ?? [], r = data.recipe, root = r.root || 16, sc = r.scale, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const slug = (n) => n.toLowerCase().replace(/,/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const rem = (px) => `${+(px / root).toFixed(4)}rem`, px = (v) => `${tenthOf(v)}px`;
  const out = [`/* The design system ${data.address} draws, read from the page by plumber shape --system.`, ' * Each name is a role its text or boxes play, from how it is drawn, what it does and what the markup calls it.', ' * Each value is the one that role uses most on this page. */', ':root {'];
  // type
  const text = R.filter((x) => x.kind !== 'box' && x.kind !== 'picture');
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const typeNote = (`  /* Type, in rem of the ${root}px root. ${sc ? cap(scaleWords(sc, root)) : 'No type scale that chance could not have made.'} */`);
  const spaceLines = [];
  // Colours are a palette the roles share, and every role and every box points at one. A page with few colours
  // shows it at once. Each colour is named by the job it does, as a design system names it, and not by the first role
  // that happens to use it: see `jobs` below. Until all are known, a role points at a stand-in.
  // two colours under one just-noticeable difference apart (ΔEOK 0.02, roles.js) are one colour of the palette
  const palette = new Map(), colourOf = (hex, who, as = 'text', words = 0) => { if (!hex) return null; hex = [...palette.keys()].find((h) => sameColour(h, hex) && alphaOf(h) === alphaOf(hex)) ?? hex; if (!palette.has(hex)) palette.set(hex, { key: `@@${palette.size}@@`, users: [], uses: [] }); const c = palette.get(hex); c.users.push(who); c.uses.push({ as, who, words }); return `var(${c.key})`; };
  const textLines = [];
  // A role's first look is its token. A second look that more pieces carry than the page's own slips would make is a
  // style of its own (a list of titles that are links, a menu): it earns a token of its own, named as the role's
  // second, third style (roles.js `styled`, the chance test of chance.js `repeats`). Any other is a look that drifted,
  // and is proposed as a fold below.
  // The typefaces and weights the roles share (section 40). A typeface is named by its job: the body's, the
  // headings' (when it is another), one whose name says it is monospaced, then the rest by number. A weight is named
  // by its number. Every role points at one.
  const fam = (l) => (l.look ?? '').split('|')[0], styleLooks = text.flatMap((x) => [x.looks[0], ...x.looks.slice(1).filter((l) => l.style)]);
  const bodyFam = fam(text.find((x) => /^(Body|Main text)$/.test(x.name))?.looks[0] ?? text[0]?.looks[0] ?? {}), headFam = fam(text.find((x) => x.kind === 'heading')?.looks[0] ?? {});
  const families = new Map(); let others = 0;
  for (const f of [bodyFam, headFam, ...styleLooks.map(fam)]) if (f && !families.has(f)) families.set(f, f === bodyFam ? 'body' : f === headFam ? 'heading' : /mono|code|consol|courier/i.test(f) && ![...families.values()].includes('mono') ? 'mono' : `${++others}`);
  const weights = [...new Set(styleLooks.map((l) => (l.look ?? '').split('|')[2]).filter(Boolean))].sort((a, b) => a - b);
  const typeTokens = [`  /* Typefaces, by their job, and the ${weights.length} weights its text is set in */`, ...[...families].map(([f, job]) => `  --font-${job}: "${f}";`), ...weights.map((w) => `  --weight-${w}: ${w};`), ''];
  for (const x of text) {
    const styles = [x.looks[0], ...x.looks.slice(1).filter((l) => l.style)];
    styles.forEach((l, k) => {
      const [family, , weight, ink] = (l.look ?? '').split('|'), s = `${slug(x.name)}${k ? `-${k + 1}` : ''}`, size = l.size ?? x.size;
      const steps = sc?.kind === 'steps' ? `, ${Math.round(size / sc.step)} steps` : '', lead = l.leading ?? x.leading, track = l.tracking ?? x.tracking ?? 0;
      const note = k ? `; ${x.name}'s style ${k + 1}: ${unlike(x.looks[0].look, l.look)}, ${l.pieces} pieces` : x.looks.length > styles.length ? `; ${x.looks.length - styles.length} other ${x.looks.length - styles.length === 1 ? 'look' : 'looks'} too` : '';
      textLines.push(`  --${s}-font: ${families.has(family) ? `var(--font-${families.get(family)})` : `"${family}"`};`, `  --${s}-size: ${rem(size)};  /* ${px(size)}${steps}${note} */`, `  --${s}-weight: ${weights.includes(weight) ? `var(--weight-${weight})` : weight};`);
      // line height as a ratio of the size, letter spacing in em: both follow the size wherever the role is used
      if (lead) textLines.push(`  --${s}-line-height: ${+(lead / size).toFixed(3)};  /* ${px(lead)} */`);
      if (Math.abs(track) >= 0.05) textLines.push(`  --${s}-letter-spacing: ${+(track / size).toFixed(3)}em;  /* ${px(track)} */`);
      textLines.push(`  --${s}-color: ${colourOf(ink, s, x.kind === 'link' ? 'link' : x.kind === 'heading' ? 'heading' : 'text', k ? l.pieces : x.words)};${l.contrast ? `  /* ${l.contrast}:1 on its ground${l.inactive ? ', in parts that are switched off' : l.contrast < l.needs ? `, under the ${l.needs}:1 text this size needs` : ''} */` : ''}`);
    });
  }
  // spaces
  const steps = new Map(); for (const [way, list] of [['across', r.steps?.across ?? []], ['down', r.steps?.down ?? []]]) for (const [v, n] of list) { const k = tenthOf(v), e = steps.get(k) ?? steps.set(k, { v: k, across: 0, down: 0 }).get(k); e[way] += n; }
  // the spaces it repeats most, at most a dozen, in order of size
  const sp = [...steps.values()].sort((a, b) => b.across + b.down - a.across - a.down).slice(0, 12).sort((a, b) => a.v - b.v);
  // The spaces the code writes, as tokens (section 37): the values written most, each named by how many of the page's
  // spacing steps it is (as a step scale names them), in rem. A value off the step is said, not tokened.
  const S = data.spacing, ss = S?.scale;
  if (S?.values?.length) {
    const top = [...S.values].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([v]) => v).sort((a, b) => a - b), all = S.values.reduce((n, [, c]) => n + c, 0);
    const on = (v) => !ss || !ss.off.includes(Math.round(v * 100) / 100);
    const name = (v) => (ss?.kind === 'steps' ? `--space-${+(v / ss.step).toFixed(2)}`.replace('.', '_') : `--space-${Math.round(v)}`);
    const held = S.values.filter(([v]) => top.includes(v) && on(v)).reduce((n, [, c]) => n + c, 0);
    spaceLines.push('', `  /* Spaces, as the code writes them (gaps, paddings, margins). ${ss ? (ss.kind === 'steps' ? `Most are whole numbers of ${tenthOf(ss.step)}px, and each is named by how many` : `They step by a ratio of ${tenthOf(ss.step)}`) : 'No step that chance could not have made, so each is named by its size'}. These ${top.filter(on).length} are ${Math.round((100 * held) / all)}% of the ${all} written. */`);
    for (const v of top.filter(on)) spaceLines.push(`  ${name(v)}: ${rem(v)};  /* ${px(v)}, written ${S.values.find(([x]) => x === v)[1]} times */`);
    const off = top.filter((v) => !on(v)); if (off.length) spaceLines.push(`  /* Off the step: ${off.map((v) => px(v)).join(', ')}. */`);
  }
  // The spaces as the eye measures them, from the letters and not from the boxes, are not the values in the code (a
  // line's own leading sits inside them). They are said, and not written as tokens.
  if (sp.length) {
    spaceLines.push('', `  /* Spaces it repeats between neighbours, as the eye measures them from the letters (not the values in the code)${r.unit ? `; between boxes and pictures it counts in ${r.unit.unit}s` : ''}:`);
    spaceLines.push(`     ${sp.map((e) => `${px(e.v)} (${[e.across && `${e.across} across`, e.down && `${e.down} down`].filter(Boolean).join(', ')})`).join(', ')} */`);
  }
  // Corners as a scale (section 39): the radii the code draws boxes and pictures with, numbered from the smallest, in
  // rem, and round ends as one token; a box role points at the one it uses
  const RD = data.radii, rs = RD?.scale, radiusName = (v) => `--radius-${RD.values.findIndex(([x]) => x === v) + 1}`;
  const radiusLines = [];
  if (RD && (RD.values.length || RD.round)) {
    const all = RD.values.reduce((n, [, c]) => n + c, 0);
    radiusLines.push('', `  /* Corners: ${all + RD.round} drawn rounded, ${RD.values.length} ${RD.values.length === 1 ? 'radius' : 'radii'}${rs ? (rs.kind === 'steps' ? `, whole numbers of ${tenthOf(rs.step)}px but ${rs.off.length}` : `, each about ${tenthOf(rs.step)} times the one below`) : ', no step that chance could not have made'}${RD.round ? `, and ${RD.round} with round ends` : ''} */`);
    for (const [v, n] of RD.values) radiusLines.push(`  ${radiusName(v)}: ${rem(v)};  /* ${px(v)}, ${n === 1 ? 'once' : `${n} times`}${rs?.off.includes(v) ? ', off the step' : ''} */`);
    if (RD.round) radiusLines.push(`  --radius-full: 9999px;  /* round ends, ${RD.round === 1 ? 'once' : `${RD.round} times`} */`);
  }
  const radiusToken = (c) => (!RD ? null : c > 999 ? (RD.round ? 'var(--radius-full)' : null) : RD.values.some(([v]) => Math.abs(v - c) < 0.5) ? `var(${radiusName(RD.values.find(([v]) => Math.abs(v - c) < 0.5)[0])})` : null);
  // boxes
  const boxes = R.filter((x) => x.kind === 'box' && x.name !== 'Shape');
  const boxLines = [];
  for (const x of boxes) {
    const [, fill, edge, corner] = (x.looks[0].look ?? '').split('|'), s = slug(x.name);
    if (fill) boxLines.push(`  --${s}-fill: ${colourOf(fill.replace(/\/(\d+)%$/, (m, a) => `${Math.round(Number(a) * 2.55).toString(16).padStart(2, '0')}`), s, x.name.startsWith('Button') ? 'accent' : 'surface', x.pieces)};`);
    if (edge) { const [w, c] = edge.split(' '); boxLines.push(`  --${s}-border: ${w} solid ${colourOf(c, `${s}-border`, 'border', x.pieces)};`); }
    if (corner !== undefined && corner !== '') { const c = Number(corner), tok = radiusToken(c, x); boxLines.push(`  --${s}-radius: ${tok ?? (c > 999 ? '9999px' : `${corner}px`)};${c > 999 ? '  /* round ends */' : ''}`); }
  }
  jobs(palette);
  // pictures: the size each picture role is drawn at most
  const picLines = R.filter((x) => x.kind === 'picture' && x.name !== 'Picture').map((x) => `  --${slug(x.name)}-size: ${rem(x.w)};  /* ${x.w}px${x.h !== x.w ? ` by ${x.h}px` : ''}${x.looks.length > 1 ? `; ${x.looks.length - 1} other ${x.looks.length === 2 ? 'size' : 'sizes'} too` : ''} */`);
  if (picLines.length) boxLines.push('', '  /* Pictures */', ...picLines);
  const colours = [...palette].map(([hex, c]) => `  ${c.name}: ${hex};  /* ${[...new Set(c.users)].join(', ')} */`);
  out.splice(out.indexOf(':root {') + 1, 0, `  /* Colours: ${many(palette.size, 'colour', 'colours')} for its text and boxes, each named by the job it does */`, ...colours, '');
  out.push(...typeTokens, typeNote, ...textLines, ...spaceLines);
  out.push(...radiusLines);
  if (boxLines.length) out.push('', '  /* Boxes */', ...boxLines);
  // Shadows, as elevations: ordered by how far each lifts its box, named by that order; the roles drawn with each
  // Motion: the durations and the curves the page moves with, each a token, and the pairs written most said with
  // what they move (section 37)
  const MO = data.motion ?? [];
  if (MO.length) {
    const durs = new Map(), eases = new Map(); for (const m of MO) { durs.set(m.ms, (durs.get(m.ms) ?? 0) + m.n); eases.set(m.ease, (eases.get(m.ease) ?? 0) + m.n); }
    const all = MO.reduce((n, m) => n + m.n, 0), D = [...durs].sort((a, b) => a[0] - b[0]), E = [...eases].sort((a, b) => b[1] - a[1]);
    out.push('', `  /* Motion: ${all} transitions and animations, in ${D.length} ${D.length === 1 ? 'duration' : 'durations'} and ${E.length} ${E.length === 1 ? 'curve' : 'curves'} */`);
    const times = (n) => (n === 1 ? 'once' : `${n} times`);
    D.forEach(([v, n]) => out.push(`  --duration-${v}: ${v}ms;  /* written ${times(n)} */`));
    const easeName = (e, k) => ({ ease: 'ease', linear: 'linear', 'ease-in': 'in', 'ease-out': 'out', 'ease-in-out': 'in-out' }[e] ?? `${k + 1}`);
    E.forEach(([e, n], k) => out.push(`  --ease-${easeName(e, k)}: ${e};  /* written ${times(n)} */`));
    out.push(`  /* Most written: ${MO.slice(0, 4).map((m) => `${m.ms}ms ${m.ease.length > 24 ? m.ease.slice(0, 24) + '…' : m.ease} on ${m.what.join(', ')} (${m.n})`).join('; ')} */`);
  }
  // (inset shadows, a well or an inner line, are listed apart: they do not lift a box)
  const SH = data.shadows ?? [], say = (x) => `${x.n} ${x.n === 1 ? 'box' : 'boxes'}${x.roles.length ? `: ${x.roles.map((r) => r.toLowerCase()).join(', ')}` : ''}`;
  for (const [inset, list] of [[false, SH.filter((x) => !x.inset)], [true, SH.filter((x) => x.inset)]]) {
    if (!list.length) continue;
    const boxes = list.reduce((n, x) => n + x.n, 0);
    out.push('', inset ? `  /* Inner shadows (a well, a line inside the edge): ${list.length} on ${boxes} boxes */` : `  /* Shadows, from the lowest lift to the highest: ${list.length} on ${boxes} boxes${list.length > 1 && list.length * 2 > boxes ? ', most of them used once: no set of elevations the boxes share' : ''} */`);
    list.forEach((x, k) => out.push(`  --shadow-${inset ? 'inner-' : ''}${k + 1}: ${x.value};  /* ${inset ? '' : `lifts ${x.lift}px; `}${say(x)} */`));
  }
  out.push('}', '');
  for (const [, c] of palette) for (let k = 0; k < out.length; k++) out[k] = out[k].split(c.key).join(c.name);
  // text drawn fainter than WCAG 1.4.3 asks, role by role
  const faint = text.filter((x) => x.faint > 0);
  if (faint.length) out.push(`/* Under the contrast text needs (WCAG 2.2, 1.4.3: 4.5:1, or 3:1 at 24px or 18.67px bold): ${faint.map((x) => `${x.name.toLowerCase()}, ${x.faint} of ${x.pieces} pieces`).join('; ')}. A wordmark is exempt; the reading cannot tell one. */`);
  // how much of the page these cover, and what is off them
  const all = text.reduce((n, x) => n + x.pieces, 0), held = text.reduce((n, x) => n + x.looks.reduce((m, l, k) => m + (!k || l.style ? l.pieces ?? 0 : 0), 0), 0);
  out.push(`/* These tokens are how ${held} of its ${all} pieces of text are drawn (${all ? Math.round((100 * held) / all) : 0}%). The rest are drawn other ways; plumber shape lists them under its roles. */`);
  // A tidier sheet (section 33): every look drawn once or twice, folded into the style of its role it is nearest to
  // (the fewest of typeface, size, weight and colour to change). Then every piece is drawn with a token.
  const folds = tidy(text, data.folds ?? []);
  if (folds.length) {
    const gain = folds.reduce((n, f) => n + (f.alone ? 0 : f.pieces), 0), into = folds.filter((f) => !f.alone).length;
    // a look that drifted folds into its style; one that was chosen is kept; each says the signals that decided it
    folds.sort((a, b) => Number(!!a.alone) - Number(!!b.alone) || b.pieces - a.pieces);
    const kept = folds.length - into, slips = folds.filter((f) => f.slip).length;
    out.push(`/* A tidier sheet: ${into ? `${into} ${into === 1 ? 'look drifted' : 'looks drifted'} from a style of ${into === 1 ? 'its' : 'their'} role${slips ? ` (${slips} by less than the eye can tell)` : ''}, and ${into === 1 ? 'folds' : 'fold'} into it: the tokens would draw ${held + gain} of ${all} pieces (${Math.floor((100 * (held + gain)) / all)}%). ` : ''}${kept ? `${kept} ${kept === 1 ? 'look' : 'looks'} drawn once or twice ${kept === 1 ? 'is' : 'are'} kept as drawn, each for the reason given.` : ''}`);
    for (const f of folds.slice(0, 12)) { out.push(` *   ${f.role}: ${f.pieces === 1 ? '1 piece' : `${f.pieces} pieces`} ("${f.what}") ${f.alone ? f.alone : `into ${f.into}, by changing ${f.change} (${f.signals.join('; ')})`}`); for (const l of f.lines ?? []) out.push(` *       ${l}`); }
    if (folds.length > 12) out.push(` *   and ${folds.length - 12} more`);
    out.push(' * Each is a proposal: a look drawn once may be meant (an accent, a label in a corner). */');
  }
  const off = [...(sc?.off ?? []).map((v) => `${v}px text, off its type scale`), ...(data.misses?.sizes ?? []).map((f) => `${f.size}px text where text drawn the same is ${f.near}px ("${f.what.slice(0, 30)}")`), ...(data.misses?.edges ?? []).map((e) => `"${e.what.slice(0, 30)}", ${Math.abs(e.by)}px off the ${e.edge} its ${e.in} shares`)];
  if (off.length) out.push(`/* Off the system: ${off.slice(0, 6).join('; ')}${off.length > 6 ? `; and ${off.length - 6} more` : ''}. */`);
  return out.join('\n') + '\n';
}

// the main action against the pull, in words (section 30): the first line is the one the short reading carries
function actionLines(e, name, cut) {
  const A = e.action, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  if (!A) return e.pressable ? [`  No button on the first screen is drawn as its main action: none of its ${many(e.pressable, 'thing', 'things')} that can be pressed is a button with words, filled to stand out from the page, drawn once.`] : [];
  const said = A.what ? `"${cut(A.what, 30)}"` : A.named ? `the button named "${cut(A.named, 30)}"` : 'a filled button with no words';
  const out = [`  The main action the page draws is ${said}, ${A.stop ? `stop ${A.stop} of the eye` : 'not among the first five stops of the eye'}${A.louder.length ? `, and ${many(A.louder.length, 'other thing that can be pressed pulls', 'other things that can be pressed pull')} harder than it: ${A.louder.slice(0, 3).map((x) => `${x.what ? `"${cut(x.what, 24)}"` : 'a thing with no words'}${x.role ? ` (${x.role.toLowerCase()})` : ''}, ${x.times.toFixed(1)} times`).join('; ')}` : ', and it pulls harder than anything else that can be pressed'}.${A.filled > 1 ? ` ${A.filled} filled buttons on the first screen are drawn as main actions, and only one should be: the others are ${A.others.map((w) => (w ? `"${cut(w, 24)}"` : 'one with no words')).join(', ')}.` : ''}`];
  return out;
}

// Each role gets a designer's name beside the engine's (names.js `roleName`): `called` { name, sure, because }. The
// engine's own `name` stays as it is, for the tools that read it.
export function called(data) {
  const list = data?.roles?.list ?? [], body = list.find((r) => /^(Body|Main text)$/.test(r.name))?.size ?? 16;
  for (const r of list) if (!r.called) r.called = roleName(r, body);
  return data;
}

// The reading in words: what to change (brief.js), or with `verbose` everything that was measured. A second width or a
// larger text size is only told whole, so asking for either gives the whole.
export function formatShape(data, { verbose = false } = {}) {
  called(data);
  if (!data.things) return `Nothing is drawn at ${data.address}: the page is empty, still loading, or behind a sign-in.${data.failed?.length ? ` While it loaded, ${data.failed.length === 1 ? 'a connection' : `${data.failed.length} connections`} failed (${data.failed.slice(0, 3).join(', ')}).` : ''}\n`;
  if (!verbose && !data.narrow && !data.larger) return formatBrief(data);
  const narrow = data.narrow ?? null, kept = narrow?.kept ?? null;
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`, list = (xs, unit = 'px') => xs.map(([v, n]) => `${v}${unit} (${n})`).join(', ') || 'none that chance could not have made';
  const DOING = { heading: 'are headings', plain: 'do nothing', page: 'open another page of the site', jump: 'jump within this page', leaves: 'leave the site', control: 'do something here' };
  const DOES = { heading: 'is a heading', plain: 'does nothing', page: 'opens another page of the site', jump: 'jumps within this page', leaves: 'leaves the site', control: 'does something here' };
  const r = data.recipe, out = [];
  // words are cut at a word, and a thing with neither words nor a name is said by where it is on the screen
  const cut = (t, n = 40) => { if (t.length <= n) return t; const k = t.lastIndexOf(' ', n); return `${t.slice(0, k > n * 0.6 ? k : n).replace(/[\s,;:&-]+$/, '')}…`; };
  const wide = (data.eye?.map.width ?? 0) * (data.eye?.map.cell ?? 0), tall = (data.eye?.map.height ?? 0) * (data.eye?.map.cell ?? 0), third = (v, of, names) => names[Math.min(2, Math.max(0, Math.floor((3 * v) / of)))];
  const place = (b) => { const row = third(b.y + b.h / 2, tall, ['top', 'middle', 'bottom']), col = third(b.x + b.w / 2, wide, ['left', 'middle', 'right']); return row === 'middle' && col === 'middle' ? 'in the middle of the screen' : `at the ${row === 'middle' ? '' : `${row} `}${col} of the screen`; };
  const name = (s) => (s.what ? `"${cut(s.what)}"` : s.named ? `${s.kind === 'picture' ? 'a picture' : 'a thing with no words,'} named "${cut(s.named)}"` : `${s.kind === 'picture' ? 'a picture with no name' : 'a thing with no words or name'}, ${place(s.box)}`);
  out.push(`${data.address}  at ${data.width} wide`);
  if (data.failed?.length) out.push(`  While it loaded, ${many(data.failed.length, 'connection', 'connections')} failed (${data.failed.slice(0, 3).join(', ')}${data.failed.length > 3 ? ', …' : ''}). If little is drawn below, this may be a loading or error screen.`);
  if (data.endless) out.push(`  ${many(data.endless, 'thing on it never stops', 'things on it never stop')} moving, so two looks at it may differ.`);
  out.push('');
  out.push('WHAT IT IS MADE OF');
  out.push(`  ${many(data.things, 'drawn thing', 'drawn things')}. ${r.lines.start + r.lines.middle + r.lines.end} lines run down the page (${r.lines.start} that things start on, ${r.lines.middle} they are centred on, ${r.lines.end} they end on). ${r.lines.on} things sit on at least one.`);
  if (data.shown?.length) { const n = data.shown.reduce((s, x) => s + x.things, 0), said = data.shown.filter((x) => x.why === 'said').length, screens = data.shown.filter((x) => x.why === 'drawn').length, scaled = data.shown.length - said - screens; out.push(`  ${many(n, 'more thing is', 'more things are')} inside ${many(data.shown.length, 'picture', 'pictures')} that the page builds out of HTML: a screen of a product, an icon made of parts (${[screens && `${screens} where nothing can be used and the text is a miniature of the page's`, said && `${said} the page itself marks as not there to be used`, scaled && `${scaled} drawn at another size than ${scaled === 1 ? 'it is' : 'they are'} built at`].filter(Boolean).join(', ')}). What is inside ${data.shown.length === 1 ? 'it' : 'them'} is not held against the page's lines, steps, sizes or looks. It still counts towards how busy the page is.`); }
  out.push(`  Columns: ${r.columns ? `${r.columns.count}, each ${r.columns.width}px wide and ${r.columns.gap}px apart, the first ${r.columns.from}px in` : 'no even columns that chance could not have made'}.`);
  out.push(`  Unit: ${r.unit ? `it counts in ${r.unit.unit}s. ${r.unit.on} of ${r.unit.of} spaces between boxes and pictures are whole units${r.unit.off.length ? ` (not: ${r.unit.off.slice(0, 6).join(', ')}px)` : ''}` : 'none that chance could not have made'}.`);
  out.push(`  Steps across (the spaces it repeats between neighbours in a row): ${list(r.steps.across)}.`);
  out.push(`  Steps down (between neighbours in a column): ${list(r.steps.down)}.`);
  out.push(`  Type (the sizes it sets text in): ${list(r.type)}.`);
  if (r.scale) out.push(`  Type scale: ${scaleWords(r.scale, r.root)}`);
  // a shape is named when it is one people have a name for; the name is a label and judges nothing
  const NAMED = [[1, 'square'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [16 / 10, '16:10'], [2, '2:1'], [3 / 4, '3:4'], [2 / 3, '2:3'], [9 / 16, '9:16'], [5 / 4, '5:4'], [4 / 5, '4:5']];
  const form = (v) => NAMED.find(([n]) => Math.abs(Math.log(v / n)) < Math.log(1 + 1 / 60))?.[1] ?? `${v.toFixed(2)} to 1`;
  if (r.pictures >= 3) out.push(`  Shapes (of its ${r.pictures} larger pictures): ${r.shapes.map(([v, n]) => `${form(v)} (${n})`).join(', ') || 'none that chance could not have made'}.`);
  out.push(`  Things built the same way: ${data.copies.length ? `${many(data.copies.length, 'set', 'sets')} (${data.copies.join(', ')} copies)` : 'no three neighbours'}.`);
  out.push(`  Groups: ${data.groups.breaks} breaks between groups, ${data.groups.sure} sure (19 in 20 or more), ${data.groups.twoWays} that read two ways.`, '');
  const m = data.misses, total = m.edges.length + m.spaces.length + m.sizes.length + m.shapes.length + m.copies.length;
  // how busy the page is (section 21.24)
  const B = data.busy, num = (v) => Math.round(v).toLocaleString('en-US'), each = (b, things) => (b / Math.max(1, things)).toFixed(1);
  // a long page is longer, not busier: the bits that fall on one screen of it
  // everything the busy number counted: the page's own things and the things inside pictures of interfaces
  const every = (d) => (d.things ?? 0) + (d.shown ?? []).reduce((n, x) => n + x.things, 0);
  const screens = (d) => Math.max(1, (d.reach ?? 0) / Math.max(1, d.screen ?? 900)), aScreen = (b, d) => num(b.bits / screens(d));
  if (B) {
    const part = (p, what, kept) => `${num(p.bits).padStart(7)} bits  ${what}: ${num(p.kept)} on ${kept}, ${num(p.near)} a little off one, ${num(p.own)} of their own. The ${num(p.lines ?? p.steps)} ${p.lines != null ? 'lines' : 'steps'} themselves take ${num(p.recipe)} of those bits.`;
    out.push(`HOW BUSY IT IS  (the bits it takes to write the page down with its own recipe)`);
    out.push(`  ${num(B.bits)} bits for ${many(every(data), 'thing', 'things')}: ${aScreen(B, data)} a screen (the page is ${screens(data).toFixed(1)} screens long) and ${each(B.bits, every(data))} a thing.`);
    out.push(`  ${part(B.where, 'where things sit across their row or column', 'a line it keeps')}`);
    out.push(`  ${part(B.spaces, 'the spaces between neighbours', 'a step it keeps')}`);
    // the palettes the looks are made from, in the order read.js builds a look
    const TEXT = ['typeface', 'size', 'weight', 'colour'], BOX = [null, 'fill', 'outline', 'corner'], pal = (kind, names) => { const v = B.drawn.made?.[kind]?.values; return v ? names.map((n, k) => (n && v[k] > 0 ? many(v[k], n, `${n}s`) : null)).filter(Boolean).join(', ') : ''; };
    out.push(`  ${num(B.drawn.bits).padStart(7)} bits  how things are drawn: ${num(B.drawn.things)} things drawn ${many(B.drawn.ways, 'way', 'ways')}. The ways themselves take ${num(B.drawn.recipe ?? 0)} of those bits${pal('text', TEXT) ? `: text is made from ${pal('text', TEXT)}` : ''}${pal('box', BOX) ? `${pal('text', TEXT) ? ';' : ':'} boxes from ${pal('box', BOX)}` : ''}.`);
    if (B.once) out.push(`  ${num(B.once)} of its things are inside a copy of a neighbour built the same way, and are written once, by the first.`);
    out.push(`  With every place and space of every thing written as a length of its own, the first two would take ${num(B.free)} bits: its lines, steps and copies save ${Math.round(B.saves * 100)}%.`, '');
  }
  // the roles its text plays (section 24)
  const R = data.roles;
  if (R?.list?.length) {
    out.push('ITS ROLES  (what each kind of text is for, from how it is drawn, what it does and what the markup calls it)');
    for (const r of R.list) {
      const more = r.looks.slice(1), box = r.kind === 'box' || r.kind === 'picture', shown = more.slice(0, 3).map((x) => `${box ? x.words : unlike(r.looks[0].look, x.look)} ×${x.pieces}`).join('; ');
      out.push(`  ${(r.called?.name ?? r.name).padEnd(18)} ${`(${r.name.toLowerCase()})`.padEnd(26)} ${box ? r.drawn : drawn(r)}, ${r.kind === 'picture' ? many(r.pieces, 'picture', 'pictures') : many(r.pieces, box ? 'box' : 'piece', box ? 'boxes' : 'pieces')}${more.length ? `. Also drawn ${many(more.length, 'other way', 'other ways')}: ${shown}${more.length > 3 ? `; and ${more.length - 3} more` : ''}` : ''}.`);
    }
    if (R.order.pairs) {
      out.push(R.order.wrong ? `  Headings against their levels: ${R.order.wrong} of ${R.order.pairs} pairs at two levels are drawn the wrong way round, the one the markup ranks higher drawn smaller.` : `  Headings against their levels: all ${R.order.pairs} pairs at two levels are drawn the right way round.`);
      for (const w of R.order.worst.slice(0, 3)) out.push(`    h${w.high.level} "${cut(w.high.text, 30)}" is ${w.high.size}px, smaller than h${w.low.level} "${cut(w.low.text, 30)}" at ${w.low.size}px.`);
      if (R.order.wrong) out.push('    A small label over larger titles is often drawn this way on purpose. Then the drawing is right and the markup ranks the label above what it labels.');
    }
    // pairs of words inside one component, a lower role louder than a higher (hierarchy.js)
    const H = data.hierarchy;
    if (H?.pairs) {
      out.push(`  Words against their rank inside a component: ${H.right} of ${H.pairs} kinds of pair are drawn the right way round (a title louder than its date, a heading than the words under it)${H.held ? '' : `, which chance could nearly have done (${H.weigh} odds), so none is held against the page`}.`);
      for (const line of (H.lines ?? []).slice(0, 4)) out.push(`    ${line}.`);
    }
    // copies and sections that lean where their siblings do not (balance.js), on the whole page when it was taken
    const Bal = data.story?.balance;
    if (Bal?.sets) {
      const of = `${Bal.sets - Bal.sections ? `${Bal.sets - Bal.sections} ${Bal.sets - Bal.sections === 1 ? 'set' : 'sets'} of copies` : ''}${Bal.sets - Bal.sections && Bal.sections ? ' and ' : ''}${Bal.sections ? `${Bal.sections} ${Bal.sections === 1 ? 'set' : 'sets'} of sections built alike` : ''}`;
      out.push(`  Balance of copies and sections ${Bal.page ? 'down the whole page' : 'on the first screen'} (the weight of each half, from its pixels): ${Bal.leans.length ? `${Bal.leans.length} of ${Bal.tested} in ${of} ${Bal.leans.length === 1 ? 'leans' : 'lean'} where ${Bal.leans.length === 1 ? 'its' : 'their'} siblings do not` : `none of ${Bal.tested} in ${of} leans where its siblings do not`}.`);
      for (const line of (Bal.lines ?? []).slice(0, 4)) out.push(`    ${line}.`);
    }
    // the views against each other (section 31)
    const V = R.views ?? {}, said = (v, what, deeds) => v && `${what}: ${Math.round(v.shared * 100)}% shared. ${deeds.one} is drawn ${v.ways < 1.05 ? 'one way' : `about ${v.ways.toFixed(1)} ways`}, and ${v.open < 1.05 ? `one look always tells ${deeds.which}` : `one look leaves about ${v.open.toFixed(1)} ${deeds.many} open`}`;
    const vs = [said(V.text, 'how text is drawn and what it does', { one: 'Each thing text does', many: 'deeds', which: 'what it does' }), said(V.headings, 'how headings are drawn and their levels', { one: 'Each level', many: 'levels', which: 'the level' }), said(V.boxes, 'how boxes are drawn and what they do', { one: 'Each thing a box does', many: 'deeds', which: 'what it does' })].filter(Boolean);
    if (vs.length) { out.push('  Views against each other (the part of what two views say together that each says of the other; 100% when one is the other renamed):'); for (const v of vs) out.push(`    ${v}.`); }
    // headings against the spaces round them (section 28)
    const T = R.torn ?? [];
    if (T.length) {
      out.push(`  Headings against the spaces round them: ${many(T.length, 'heading sits', 'headings sit')} no nearer to what ${T.length === 1 ? 'it heads' : 'they head'} than to what comes before.`);
      for (const t of T.slice(0, 4)) out.push(`    h${t.level} "${cut(t.what, 34)}": ${t.above}px from what is above, ${t.below}px from what it heads${t.kind === 'nearer-before' ? `, so it reads as the end of what is above${t.ratio >= 1.5 ? '' : ', a little'}` : t.kind === 'even' ? ', so it sits between the two and belongs to neither' : ''}.`);
      if (T.length > 4) out.push(`    and ${T.length - 4} more.`);
    }
    out.push('');
  }
  // One list across the kinds, the miss that adds most to describing the page first (section 21.23). `adds` is
  // the order; the bits saved, where a kind has them, are the evidence that the miss is a slip.
  const rowsFor = (m, prior = data.prior) => {
    const rows = [
    ...m.edges.map((e) => ({ kind: 'edge', code: e.code, adds: e.adds, saved: e.saved, weight: e.weight, text: `"${e.what}" sits ${Math.abs(e.by)}px off the ${e.edge} that ${e.keep} of the ${e.of} things in its ${e.in} share.`, short: `"${cut(e.what)}" sits ${Math.abs(e.by)}px off the ${e.edge} its ${e.in} shares` })),
    ...m.spaces.map((x) => ({ kind: 'space', adds: x.adds, saved: x.saved, weight: x.weight, text: `between "${x.between[0]}" and "${x.between[1]}": ${x.is}px where ${x.keep} of ${x.of} spaces are ${x.step}px.`, short: `the space between "${cut(x.between[0], 24)}" and "${cut(x.between[1], 24)}" is ${x.is}px where its neighbours keep ${x.step}px` })),
    ...m.sizes.map((f) => ({ kind: 'type', code: f.code, adds: f.adds, saved: f.saved, weight: f.weight, text: `${many(f.pieces, 'piece', 'pieces')} at ${f.size}px ("${f.what}"), ${f.by}% from the ${f.near}px of ${many(f.kept, 'piece', 'pieces')} drawn the same in everything else.`, short: `${many(f.pieces, 'piece', 'pieces')} of text at ${f.size}px where ${f.kept} drawn the same in everything else ${f.kept === 1 ? 'is' : 'are'} ${f.near}px ("${cut(f.what, 24)}")` })),
    ...m.shapes.map((x) => ({ kind: 'shape', adds: x.adds, saved: x.saved, weight: x.weight, text: `a picture ${x.wide} by ${x.tall} is ${Math.abs(x.by)}% ${x.by > 0 ? 'wider' : 'taller'} than the ${form(x.shape)} the page keeps.`, short: `a picture ${x.wide} by ${x.tall} is off the ${form(x.shape)} the page keeps` })),
    ...m.copies.map((c) => ({ kind: 'copy', adds: c.adds, saved: c.saved ?? null, weight: c.weight, text: c.said ? `${c.said} ("${cut(c.what, 30)}").` : `one of ${c.of} copies ("${c.what}") ${c.part === 'look' ? `has text drawn differently (${c.by})` : `is off by ${c.by}px in its ${{ in: 'start', down: 'top', wide: 'width', tall: 'height', gap: 'spacing' }[c.part]} against ${c.shared}px that ${c.agree} share`}.`, short: `one of ${c.of} copies ("${cut(c.what, 24)}") differs from the rest` })),
    ];
    // what a miss weighs: the bits it adds, times how likely it is a slip, from the page's own odds for its kind
    // (survey.js `prior`; even odds where the page gives none)
    for (const x of rows) { x.likely = slip(x.saved, prior?.[x.kind]?.bits); x.weighs = (x.adds ?? 0) * x.likely; }
    return rows.sort((a, b) => b.weighs - a.weighs);
  };
  const rows = rowsFor(m);
  const pct = (v) => `${Math.round(v * 100)}%`;
  const bitsOf = (v) => `${(v ?? 0).toFixed(1).padStart(5)} bits`;
  out.push(...regularLines(data.regular, cut));
  out.push(`WHAT MISSES IT  (${total}; by the bits each adds to describing the page times how likely it is a slip, most first; each is worth a look, none is a verdict)`);
  // where a miss is written: the declaration that, changed to a value the page already has, puts it right
  const HOW = { level: 'levels it with the other side', remove: 'is what the things on the line have', like: 'is what the things on the line have' };
  const written = (w) => (!w ? 'set by the browser or handed down' : w.inline ? "written on the element's own style" : `written by ${w.selector} in ${w.sheet}`);
  const inCode = (c) => (!c ? '' : c.found ? `\n               In the code: ${c.property} ${c.from} → ${c.to} on ${c.on}, which ${HOW[c.how]} (${written(c.written)}).`
    : `\n               In the code: no single declaration found that puts it right (${c.tried ? `${c.tried} tried` : 'it has no side set unlike its opposite, and no neighbour built like it to differ from'}).${c.boxes === 'agree' ? ' Its box sits where the boxes of the things on the line sit: what differs is what is drawn inside them.' : ''}`);
  for (const x of rows) out.push(`  ${bitsOf(x.weighs)}  ${x.kind.padEnd(5)}  ${x.text}  [adds ${x.adds} bits; ${x.saved != null ? `a slip ${pct(x.likely)} likely, ${x.saved} bits saved` : 'nothing says whether it was meant'}]${inCode(x.code)}`);
  if (!total) out.push('  nothing.');
  for (const x of data.rows ?? []) out.push(`  In a list: ${rowLine(x)}.`);
  // edits the reading was not sure enough to ask for (roles.js `sure`), each with its odds
  if (data.doubts?.length) {
    out.push('', `MIGHT BE SLIPS  (${data.doubts.length}; under the odds an edit is written at, so none is)`);
    for (const f of data.doubts.slice(0, 12)) out.push(`  ${f.changes.map((c) => `${c.property} ${c.from} → ${c.to}`).join(', ')} on ${f.on}${f.pieces > 1 ? ` and ${f.pieces - 1} more like it` : ''}  [${Math.round((f.odds?.sure ?? 0.5) * 100)}% likely${f.odds?.against?.length ? `; against it: ${f.odds.against.join('; ')}` : ''}]`);
    if (data.doubts.length > 12) out.push(`  and ${data.doubts.length - 12} more.`);
  }
  if (data.mend.before) {
    const DIR = { x: ['left', 'right'], y: ['up', 'down'] }, way = (v) => `${Math.abs(v.by)}px ${DIR[v.along][v.by < 0 ? 0 : 1]}`;
    out.push('', `PUT RIGHT TOGETHER  (the ${many(data.mend.before, 'miss', 'misses')} of edge and space)`);
    out.push(`  ${many(data.mend.moves.length, 'change clears', 'changes clear')} ${data.mend.before - data.mend.after} of them${data.mend.after ? `; ${data.mend.after} cannot be put right without making another` : ` and ${data.mend.moves.length === 1 ? 'breaks' : 'break'} nothing the page keeps`}.`);
    for (const v of data.mend.moves) out.push(`  ${v.kind === 'close' ? `the space between "${v.what[0]}" and "${v.what[1]}" ${v.by < 0 ? 'closed' : 'opened'} by ${Math.abs(v.by)}px` : v.kind === 'stretch' ? `one edge of "${v.what[0]}" moved ${way(v)}` : `"${v.what[0]}" moved ${way(v)}`}${v.clears > 1 ? `: clears ${v.clears} misses at once` : ''}.`);
    for (const b of data.mend.bound) out.push(`  held: "${b.what.join('" and "')}" is off by ${Math.abs(b.by)}px, and putting it right ${b.costs > 0 ? `makes ${many(b.costs, 'new miss', 'new misses')}` : 'trades it for another'}. Two of the page's habits disagree here.`);
  }
  out.push('', 'WHAT ITS LOOKS LEAVE UNSAID');
  out.push(`  How things are drawn settles ${Math.round(data.looks.told * 100)}% of what the ${data.looks.things} things do. ${data.looks.bits} bits are left, in ${many(data.looks.sets.length, 'look', 'looks')}.`);
  for (const s of data.looks.sets.slice(0, 8)) out.push(`  ${String(s.bits).padStart(5)} bits  ${s.things} ${s.kind === 'box' ? 'boxes' : 'pieces of text'} drawn alike ${s.boxed ? 'inside boxes' : 'on the open page'} (${s.drawn}): ${s.does.map(([role, n, eg]) => `${n} ${(n === 1 ? DOES : DOING)[role]} ("${eg.slice(0, 22)}")`).join(', ')}${s.saved == null ? '' : s.saved > 0 ? `  [a rule the odd ones break: ${Math.round(slip(s.saved, data.prior?.deed?.bits) * 100)}% likely]` : '  [no rule: this look was never tied to one deed]'}`);
  for (const w of data.looks.ways.slice(0, 4)) out.push(`  ${w.kind === 'box' ? 'Boxes' : 'Pieces of text'} that ${DOING[w.role]}: drawn ${w.looks.length} ways (${w.looks.slice(0, 10).join(', ')}).`);
  out.push('', 'DRAWN TOGETHER, BUILT APART');
  for (const c of data.crossings.slice(0, 10)) out.push(`  "${c.drawn.join('" + "')}" are one group to the eye; the page built part of that with "${c.builtWith.join('", "')}".`);
  if (!data.crossings.length) out.push('  nothing.');
  if (data.marks.length || data.answers.length) out.push('', 'ALSO');
  for (const k of data.marks) out.push(`  A list's ${k.numbers ? 'numbers' : 'bullets'} start about ${Math.round(Math.abs(k.by))}px off the line its paragraphs keep ("${k.first}").`);
  for (const a of data.answers) out.push(`  ${many(a.things, 'thing answers', 'things answer')} the pointer (${a.changes.join(', ')}) and ${a.things === 1 ? 'is' : 'are'} no control ("${a.what}").`);
  if (data.eye) {
    const e = data.eye, pc = (v) => (v < 0.005 ? 'under 1%' : `${Math.round(v * 100)}%`);
    out.push('', 'WHERE THE EYE IS PULLED  (the first screen, from its pixels; what stands out, not what is read)');
    if (e.spread) out.push(`  The pull on this screen is spread as if ${e.spread.places} things pulled equally; it has ${e.spread.of}. Near one, the screen has one clear focus; near ${e.spread.of}, nothing leads.`);
    out.push('  In the order the eye would jump, by the strongest point in each thing. The share after it is how much of the screen\'s whole pull the thing holds: a large thing holds more and can still come later.');
    e.stops.forEach((s, k) => out.push(`  ${k + 1}. ${name(s)}${s.role ? ` (${s.role})` : PRESS.has(s.does) ? ', which can be pressed' : ''}: ${k ? `${(s.strength ?? 0).toFixed(2)} times as strong` : 'the strongest point'}; holds ${pc(s.share)} of the pull.`));
    const loose = e.stops.map((s, k) => (s.held === false ? k + 1 : 0)).filter(Boolean);
    if (loose.length) out.push(`  ${loose.length === 1 ? `Stop ${loose[0]} did` : `Stops ${loose.slice(0, -1).join(', ')} and ${loose[loose.length - 1]} did`} not hold ${loose.length === 1 ? 'its place' : 'their places'} between two looks a moment apart: the page is moving, and what is there pulls about as hard as its neighbours.`);
    out.push(`  Of the whole screen's pull: ${pc(e.on.pressed)} on what can be pressed, ${pc(e.on.pictures)} on pictures, ${pc(e.on.text)} on text that does nothing, ${pc(Math.max(0, 1 - e.on.pressed - e.on.pictures - e.on.text))} on bare ground and the edges of boxes.`);
    if (e.stands) out.push(`  The first stop pulls ${e.stands.toFixed(1)} times as hard as the last of these.`);
    if (e.head) out.push(`  The largest text ("${cut(e.head.what)}", ${e.head.size}px) is ${e.head.stop ? `stop ${e.head.stop}` : 'not among the first five stops'}.`);
    if (e.main && e.main.what !== e.head?.what) out.push(`  The page's ${e.main.role} ("${cut(e.main.what)}") is ${e.main.stop ? `stop ${e.main.stop}` : 'not among the first five stops'}.`);
    out.push(...actionLines(e, name, cut));
  }
  // the main action of each screen down the page (section 38)
  const AD = data.actions ?? [];
  if (AD.length > 1) {
    out.push('', `MAIN ACTIONS DOWN THE PAGE  (one screen at a time, ${AD.length} screens; from the drawing, not the pixels)`);
    // runs of screens with none are said together
    for (let k = 0; k < AD.length; k++) {
      const a = AD[k];
      if (!a.what && !a.filled) { let e = k; while (e + 1 < AD.length && !AD[e + 1].what && !AD[e + 1].filled) e++; out.push(`  ${e > k ? `Screens ${a.screen} to ${AD[e].screen}` : `Screen ${a.screen}`}: no button drawn as a main action.`); k = e; continue; }
      out.push(`  Screen ${a.screen}: ${a.what ? `"${cut(a.what, 34)}"` : 'a filled button with no words'}${a.filled > 1 ? `, and ${a.filled - 1} more drawn as main actions (${a.others.map((w) => (w ? `"${cut(w, 20)}"` : 'one with no words')).join(', ')})` : ''}.`);
    }
  }
  if (data.larger) {
    const L = data.larger, grew = (r) => (r.from ? r.to / r.from : 1);
    out.push('', `WITH LARGER TEXT  (the browser's text size set to ${L.size}px, as a person can set it)`);
    for (const r of L.roles) out.push(`  ${r.name.padEnd(24)} ${r.from}px → ${r.to}px${Math.abs(grew(r) - 1) < 1 / 60 ? ', does not grow' : `, ${grew(r).toFixed(2)} times`}`);
    for (const u of L.under) out.push(`  ${u.name} is drawn ${u.same ? 'the same size as' : 'smaller than'} the body at this size: it no longer reads as the heading of what it heads.`);
    for (const [a, b] of L.swapped) out.push(`  ${a} becomes smaller than ${b}.`);
    if (!L.under.length && !L.swapped.length && L.roles.length) out.push('  The order of its roles holds: every heading is still larger than the body, and every level larger than the one below.');
  }
  if (kept) {
    const n = kept.order.same + kept.order.swapped, nm = narrow.misses, r2 = narrow.recipe;
    out.push('', `WHAT IT KEEPS AT ${narrow.width} WIDE`);
    out.push(`  Things: ${kept.wide} blocks of text wide and ${kept.narrow} narrow. ${kept.both} can be followed from one to the other; ${kept.gone} are only on the wide page and ${kept.come} only on the narrow one.`);
    out.push(`  Order: ${n ? `${(100 * kept.order.same / n).toFixed(1)}% of ${n} pairs are read in the same order` : 'too few things to say'}.${kept.order.movers.length ? ` Moves most: ${kept.order.movers.slice(0, 4).map((m) => `"${m.text.slice(0, 24)}" (against ${m.against})`).join(', ')}.` : ''}`);
    out.push(`  Standing together: ${kept.together.kept} of the ${kept.together.wide} pairs that stand in one row or column when wide still do; ${kept.together.made} new pairs are made.`);
    if (B && narrow.busy) out.push(`  Busy: ${aScreen(B, data)} → ${aScreen(narrow.busy, narrow)} bits a screen, ${each(B.bits, every(data))} → ${each(narrow.busy.bits, every(narrow))} a thing; its lines, steps and copies save ${Math.round(B.saves * 100)}% → ${Math.round(narrow.busy.saves * 100)}%.`);
    out.push(`  Recipe: unit ${r.unit?.unit ?? 'none'} → ${r2.unit?.unit ?? 'none'}; columns ${r.columns?.count ?? 'none'} → ${r2.columns?.count ?? 'none'}; misses ${total} → ${nm.edges.length + nm.spaces.length + nm.sizes.length + nm.shapes.length + nm.copies.length}.`);
    // what misses the narrow page's own recipe, by the same weighing, the first three
    const nr = rowsFor(nm, narrow.prior);
    for (const x of nr.slice(0, 3)) out.push(`  ${bitsOf(x.weighs)}  ${x.kind.padEnd(5)}  ${x.text}  [adds ${x.adds} bits; ${x.saved != null ? `a slip ${pct(x.likely)} likely` : 'nothing says whether it was meant'}]`);
    if (nr.length > 3) out.push(`  and ${nr.length - 3} more at this width.`);
  }
  // The reading in a few lines, first: one line for each question a person asks of a page (does it hold together,
  // can I tell what does what, where do I look, does it survive being made narrow). Each is a count from below.
  const DID = { heading: ['is a heading', 'are headings'], plain: ['does nothing', 'do nothing'], page: ['opens a page', 'open a page'], jump: ['jumps within the page', 'jump within the page'], leaves: ['leaves the site', 'leave the site'], control: ['does something here', 'do something here'] };
  const all = [...rows.map((x) => ({ adds: x.weighs, text: x.short })), ...data.looks.sets.map((x) => ({ adds: x.bits * slip(x.saved, data.prior?.deed?.bits), text: `${x.things} ${x.kind === 'box' ? 'boxes' : 'pieces of text'} are drawn alike and do different things (${x.does.map(([role, n]) => `${n} ${DID[role][n === 1 ? 0 : 1]}`).join(', ')})` }))].sort((a, b) => b.adds - a.adds);
  const sum = all.reduce((n, x) => n + x.adds, 0);
  const short = all.length ? [`  What this page probably did not mean adds about ${sum.toFixed(1)} bits to describing it, among ${many(data.things, 'thing', 'things')}. Most first:`, ...all.slice(0, 3).map((x) => `    ${bitsOf(x.adds)}  ${x.text}.`), ...(all.length > 3 ? [`    and ${all.length - 3} more below.`] : [])] : [`  Nothing breaks this page's own recipe, among ${many(data.things, 'thing', 'things')}, and how a thing is drawn tells what it does everywhere.`];
  if (R?.list?.length) { const hs = R.list.filter((r) => r.kind === 'heading').length, body = R.list.find((r) => /^(Body|Main text)$/.test(r.name)); const others = R.list.filter((r) => r.kind === 'text' && r.name !== 'Body').length, acts = ['link', 'control'].filter((k) => R.list.some((r) => r.kind === k)), boxes = R.list.filter((r) => r.kind === 'box'), pics = R.list.filter((r) => r.kind === 'picture'); short.push(`  Its text plays ${many(R.list.length - boxes.length - pics.length, 'role', 'roles')}${boxes.length ? `, its boxes ${boxes.length} (${boxes.map((b) => `${b.name.toLowerCase()} ×${b.pieces}`).join(', ')})` : ''}${pics.length ? `, its pictures ${pics.length} (${pics.map((b) => `${b.name.toLowerCase()} ×${b.pieces}`).join(', ')})` : ''}: ${[hs && `headings at ${many(hs, 'level', 'levels')}`, body && `body at ${body.size}px`, others && many(others, 'other kind of text', 'other kinds of text'), acts.length && acts.map((k) => `${k}s`).join(' and ')].filter(Boolean).join(', ')}.${R.torn?.length ? ` ${many(R.torn.length, 'heading sits', 'headings sit')} no nearer to what ${R.torn.length === 1 ? 'it heads' : 'they head'} than to what comes before.` : ''}${r.scale ? ` Its type sizes are ${r.scale.kind === 'ratio' ? `steps of a ${tenthOf(r.scale.step)} ratio` : `whole steps of ${tenthOf(r.scale.step)}px`}${r.scale.off.length ? `, all but ${r.scale.off.map((x) => `${x}px`).join(', ')}` : ''}.` : ''}${R.order.wrong ? ` ${R.order.wrong} of ${R.order.pairs} pairs of headings are drawn against their levels.` : ''}`); }
  if (B) short.push(`  It takes ${aScreen(B, data)} bits a screen to write this page down (${num(B.bits)} in all, ${each(B.bits, every(data))} a thing); its lines, steps and copies save ${Math.round(B.saves * 100)}% of what its places and spaces would take with none.`);
  if (data.eye) { const e = data.eye, first = e.stops[0], as = first.role ? `, ${/^[AEIOU]/.test(first.role) ? 'an' : 'a'} ${first.role.toLowerCase().replace(/^heading/, 'heading')}` : ''; short.push(`  The eye goes first to ${name(first)}${as}${e.main ? (e.main.stop === 1 ? `, which is the page's ${e.main.role}` : `; the page's ${e.main.role} ("${cut(e.main.what, 30)}") is ${e.main.stop ? `stop ${e.main.stop}` : 'not among the first five stops'}`) : e.head ? (e.head.stop === 1 ? ', which is also its largest text' : `; the largest text ("${cut(e.head.what, 30)}") is ${e.head.stop ? `stop ${e.head.stop}` : 'not among the first five stops'}`) : ''}.${e.spread ? ` The pull on the first screen is spread as if ${e.spread.places} things pulled equally, of ${e.spread.of}.` : ''}`); }
  if (data.eye) { const a = actionLines(data.eye, name, cut)[0]; if (a) short.push(a); }
  if (AD.length > 1) { const has = AD.filter((a) => a.what || a.filled).length, many2 = AD.filter((a) => a.filled > 1); short.push(`  Down the page, ${has} of its ${AD.length} screens ${has === 1 ? 'draws' : 'draw'} a main action${many2.length ? `; screen ${many2.map((a) => a.screen).join(', ')} ${many2.length === 1 ? 'draws' : 'draw'} more than one` : ''}.`); }
  if (data.larger) { const L = data.larger; short.push(L.under.length || L.swapped.length ? `  With the text size set to ${L.size}px, ${[...L.under.map((u) => `${u.name} becomes ${u.same ? 'the same size as' : 'smaller than'} the body`), ...L.swapped.map(([a, b]) => `${a} becomes smaller than ${b}`)].join('; ')}.` : `  With the text size set to ${L.size}px, the order of its roles holds.`); }
  if (kept) { const n = kept.order.same + kept.order.swapped; short.push(`  At ${narrow.width} wide, ${kept.gone ? `${many(kept.gone, 'block of text is', 'blocks of text are')} gone` : 'no text is gone'}${n ? ` and ${kept.order.swapped ? `${(100 * kept.order.same / n).toFixed(1)}% of pairs are` : 'everything is'} read in the same order` : ''}.`); }
  out.splice(out.indexOf('') + 1, 0, 'IN SHORT', ...short, '');
  // what to fix first, above everything else (story.js)
  if (data.story) out.splice(out.indexOf('IN SHORT'), 0, ...storyLines(data.story, cut));
  return out.join('\n') + '\n';
}
