// Every reachable state of an app's components, driven and judged (sm spec 20, the first slice).
//
//   node bench/states/run.mjs --url http://localhost:5392 --root <sm root> --pages <pages.json> --out <dir> [machine…]
//
// sm (`sm reach`, run in --root, a copy of the app's source with its tables) gives the way into each state: the element
// whose handler makes each step, what that handler waits for and whether the answer or the failure leads on, and a timer.
// This drives the running app (plumber in it) along each path, holds the app's long timers so the state stays while it
// is looked at, photographs the component and asks plumber's craft engine to judge it there. Nothing is guessed: a
// state whose way in the code does not tie to an element is listed as not reached, with sm's reason.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : fallback; };
const url = opt('--url', 'http://localhost:5392');
const root = resolve(opt('--root', '.'));
const out = resolve(opt('--out', 'bench/states/out'));
const pagesFile = opt('--pages', null);
const budgetArg = opt('--budget', null);
const networkPages = opt('--network-pages', null);
const network = networkPages !== null || (() => { const i = args.indexOf('--network'); if (i >= 0) { args.splice(i, 1); return true; } return false; })();
const MAX = Number(opt('--max-pages', '400'));
const sm = join(fileURLToPath(new URL('../../../sm/src/bin.mjs', import.meta.url)));
const pages = pagesFile ? JSON.parse(await readFile(pagesFile, 'utf8')).pages : ['/'];
const ids = args.length ? args : JSON.parse(execFileSync(process.execPath, [sm, 'list', '--no-log'], { cwd: root, encoding: 'utf8' })).machines.filter((m) => m.form === 'config').map((m) => m.id);
const plans = JSON.parse(execFileSync(process.execPath, [sm, 'reach', ...ids, '--no-log'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })).machines;

const stamp = (p) => `[data-plumb-source^="${p.file}:${p.line}:"]`;

// The app's machine files are served through sm's recorder with their tables (sm spec 17.1, 20): every write of a bound
// field records what it wrote, so after a path the page says which state the component is really in.
const smSrc = fileURLToPath(new URL('../../../sm/src/', import.meta.url));
const { instrument } = await import(join(smSrc, 'trace.mjs'));
const { readSidecar } = await import(join(smSrc, 'sidecar.mjs'));
const sidecars = [];
for (const f of (await readdir(join(root, '.state/machines')).catch(() => [])).filter((x) => x.endsWith('.json'))) sidecars.push(await readSidecar(`.state/machines/${f}`, await readFile(join(root, '.state/machines', f), 'utf8')));
const files = new Set(plans.map((p) => p.file).filter(Boolean));
const tables = new Map(sidecars.filter((m) => m.canonical).map((m) => [m.id, m.canonical]));
/** Every state the recorded writes passed through, in order (a state an animation frame ends still shows here). */
async function visited(page, id) {
  const c = tables.get(id);
  if (!c) return [];
  const writes = await page.evaluate((m) => (globalThis.__smRuns ?? []).filter((s) => s.w && s.m === m).map((s) => [s.ev, s.to]), id);
  const seen = [c.initial];
  const is = { ...c.states.find((s) => s.name === c.initial)?.is };
  let phase = c.initial;
  for (const [f, v] of writes) {
    if (v === null) continue;
    if (c.field) phase = String(v); else is[f] = v;
    const name = c.field ? phase : c.states.find((s) => c.flags.every((g) => String(s.is[g]) === String(is[g])))?.name;
    if (name && seen[seen.length - 1] !== name) seen.push(name);
  }
  return seen;
}
/** The state the page's recorded writes put a machine in, or null when it wrote nothing. */
async function stateIn(page, id) {
  const c = tables.get(id);
  const writes = await page.evaluate((m) => (globalThis.__smRuns ?? []).filter((s) => s.w && s.m === m).map((s) => [s.ev, s.to]), id);
  if (!c) return null;
  if (c.field) { const last = writes.filter(([f, v]) => f === c.field && v !== null).pop(); return last ? String(last[1]) : c.initial; }
  const is = { ...c.states.find((s) => s.name === c.initial)?.is };
  for (const [f, v] of writes) if (v !== null) is[f] = v;
  return c.states.find((s) => c.flags.every((f) => String(s.is[f]) === String(is[f])))?.name ?? `(none: ${c.flags.map((f) => `${f}=${is[f]}`).join(', ')})`;
}

// In the page, before anything runs: the clipboard and long timers under the driver's hand.
const PREP = () => {
  const w = window;
  const realTimeout = w.setTimeout.bind(w);
  // timers held while a state is looked at are kept, with what is left of their delay, and run when released
  w.__states = { clipboard: 'answer', hold: false, held: [], release() { this.hold = false; for (const [fn, ms] of this.held.splice(0)) realTimeout(fn, ms); } };
  w.setTimeout = (fn, ms, ...rest) => (w.__states.hold && ms >= 300 ? (w.__states.held.push([() => fn(...rest), ms]), 0) : realTimeout(fn, ms, ...rest));
  const write = (text) => (w.__states.clipboard === 'failure' ? Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')) : Promise.resolve(text));
  try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: write, write, readText: async () => '' }, configurable: true }); } catch { /* left as it is */ }
};

async function ready(page) {
  await page.waitForLoadState('load');
  await page.waitForFunction(() => !!window.__plumb?.craft, undefined, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
}

/**
 * Which page draws which line: the app crawled once from the listed pages through its own links (up to MAX pages),
 * each page's stamped lines (`file:line`) noted, kept in <out>/pages.json for the next run.
 */
async function pageIndex(page) {
  const file = join(out, 'pages.json');
  try { return new Map(JSON.parse(await readFile(file, 'utf8'))); } catch { /* crawl */ }
  const index = new Map(), seen = new Set(pages), queue = [...pages];
  while (queue.length && seen.size <= MAX) {
    const p = queue.shift();
    try { await page.goto(url + p, { waitUntil: 'load', timeout: 30000 }); await ready(page); } catch { continue; }
    const found = await page.evaluate(() => ({
      lines: [...new Set([...document.querySelectorAll('[data-plumb-source]')].map((e) => e.getAttribute('data-plumb-source').replace(/:\d+#.*$/, '')))],
      links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
    }));
    for (const line of found.lines) if (!index.has(line)) index.set(line, p);
    for (const href of found.links) {
      if (!href || !href.startsWith('/') || href.startsWith('//')) continue;
      const path = href.split('#')[0].split('?')[0];
      if (path && !seen.has(path) && !/\.(png|jpe?g|svg|mp4|webm|zip|pdf|json|txt|md)$/i.test(path)) { seen.add(path); queue.push(path); }
    }
  }
  await writeFile(file, JSON.stringify([...index]));
  console.log(`crawled ${seen.size} pages; ${index.size} stamped lines`);
  return index;
}

/** The page that draws the machine's root (or its first trigger), from the index, or null. */
function findPage(index, plan) {
  const el = plan.root ?? plan.states.flatMap((s) => s.path ?? []).flatMap((s) => s.how?.triggers ?? [])[0]?.element;
  return el ? index.get(`${el.file}:${el.line}`) ?? null : null;
}

let held = null;   // where the pointer is pressed and held, between a press and its release
// what the page's own requests do (fetch and XHR, not the dev server's modules): let through, or failed, for a machine
// step that waits on one (spec 20.2), and held, failed or answered empty for the network pass
let net = { mode: 'through', only: null };
let vocabulary = [];   // the current machine's actions (sm reach): what a driver can take to make an element appear
const visibleTrigger = async (page, triggers) => {
  for (const cand of triggers) {
    const l = page.locator(stamp(cand.element)).first();
    if (await l.count() && await l.isVisible().catch(() => false)) return { t: cand, el: l };
  }
  return null;
};
/**
 * When none of a step's elements is on the page, what they need (the JSX conditions around them, spec 20.1) is made
 * true by one of the component's actions that writes what a condition reads: a toast must be shown to be hovered. Two
 * actions deep; each said in the steps.
 */
async function prepare(page, how, depth = 0) {
  const reads = new Set(how.triggers.flatMap((t) => (t.needs ?? []).flatMap((n) => n.reads)));
  if (depth > 1) return null;
  // no condition around it (a list always drawn, empty until something is added): the component's actions in turn,
  // each one only if its element is there, until one makes it show
  const candidates = reads.size ? vocabulary.filter((a) => a.writes.some((w) => reads.has(w))) : vocabulary.slice(0, 8);
  for (const action of candidates) {
    let hit = await visibleTrigger(page, action.triggers);
    const before = [];
    if (!hit) { const s = await prepare(page, { triggers: action.triggers }, depth + 1); if (!s) continue; before.push(...s); hit = await visibleTrigger(page, action.triggers); if (!hit) continue; }
    const said = await use(page, hit.t, hit.el, { handler: action.handler, wait: null });
    await page.waitForTimeout(200);
    if (await visibleTrigger(page, how.triggers)) return [...before, `${said} (so that ${reads.size ? [...reads].join(', ') + ' lets it appear' : 'it appears'})`];
  }
  return null;
}
/** One step of a path, in the page: its outcome set up, its element used, its timer run out. */
async function take(page, step) {
  const how = step.how;
  if (how.wait && /clipboard/.test(how.wait.await)) await page.evaluate((o) => { window.__states.clipboard = o; }, how.wait.outcome);
  // a step that waits on the network: its answer lets the request through, its failure fails it
  net = how.wait && /fetch|axios|request|api|load|get|post|query/i.test(how.wait.await) && !/clipboard/.test(how.wait.await) ? { mode: how.wait.outcome === 'failure' ? 'fail' : 'through', only: null } : { mode: 'through', only: null };
  if (how.timer !== null && !how.triggers.length) { await page.evaluate(() => window.__states.release()); await page.waitForTimeout(how.timer + 150); await page.evaluate(() => { window.__states.hold = true; }); return `let its ${how.timer} ms timer run`; }
  // of the elements that call the handler, the first that is on the page in this state (a dialog's backdrop is there
  // only while it is open)
  let hit = await visibleTrigger(page, how.triggers);
  let first = [];
  if (!hit) { first = await prepare(page, how) ?? []; hit = first.length ? await visibleTrigger(page, how.triggers) : null; }
  if (!hit) throw new Error(`none of the elements that set off \`${how.handler}\` is on the page in this state (${how.triggers.map((x) => `${x.element.file}:${x.element.line}`).join(', ')})`);
  const said = await use(page, hit.t, hit.el, how);
  return [...first, said].join(' → ');
}
/** One element used the way its attribute says: the pointer pressed, moved, let go, over, off; a key; typing. */
async function use(page, t, el, how) {
  await el.scrollIntoViewIfNeeded({ timeout: 5000 });
  const attr = t.attribute;
  const mid = async () => { const b = await el.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  // the pointer is the person's hand: pressed and held for a drag, moved while held, let go; over and off for hover
  if (/^onClick$/.test(attr)) await el.click();
  else if (/^onPointerDown$|^onMouseDown$|^onTouchStart$/.test(attr)) { const m = await mid(); await page.mouse.move(m.x, m.y); await page.mouse.down(); held = m; }
  else if (/^onPointerMove$|^onMouseMove$/.test(attr)) { const m = held ?? await mid(); await page.mouse.move(m.x + 30, m.y + 6, { steps: 6 }); }
  else if (/^onPointerUp$|^onMouseUp$|^onPointerCancel$|^onLostPointerCapture$/.test(attr)) { if (!held) { const m = await mid(); await page.mouse.move(m.x, m.y); await page.mouse.down(); } await page.mouse.up(); held = null; }
  else if (/^onPointerEnter$|^onMouseEnter$|^onPointerOver$|^onMouseOver$/.test(attr)) await el.hover();
  else if (/^onPointerLeave$|^onMouseLeave$|^onPointerOut$|^onMouseOut$/.test(attr)) { await el.hover(); await page.mouse.move(2, 2, { steps: 4 }); }
  else if (/^onFocus$/.test(attr)) await el.focus();
  else if (/^onBlur$/.test(attr)) { await el.focus(); await el.evaluate((e) => e.blur()); }
  else if (/^onKeyDown$/.test(attr)) { await el.focus(); await page.keyboard.press('Enter'); }
  else if (/^onTransitionEnd$|^onAnimationEnd$/.test(attr)) { await page.evaluate(() => window.__states.release()); await page.waitForTimeout(800); await page.evaluate(() => { window.__states.hold = true; }); return `waited for its ${attr.slice(2)}`; }
  else if (/^onChange$|^onInput$|^onBeforeInput$/.test(attr)) { await el.click(); await page.keyboard.press('End'); await page.keyboard.type(' x'); }
  else if (/^onScroll$/.test(attr)) await el.evaluate((e) => { e.scrollTop += 200; e.dispatchEvent(new Event('scroll')); });
  else return `cannot use ${attr} yet`;
  await page.waitForTimeout(250);
  const what = how.wait ? `${how.wait.outcome === 'failure' ? 'fails' : 'answers'}: ${how.wait.await}` : '';
  return `${attr.replace(/^on/, '').toLowerCase()} <${t.tag}> (${t.element.file}:${t.element.line}${t.via ? `, ${t.via}` : ''})${what ? `; ${what}` : ''}`;
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLUMBER_CHROMIUM || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await context.addInitScript(PREP);
const page = await context.newPage();
// the page's own requests, under the driver's hand: through, failed, held, or answered empty
const pending = [];
await context.route((u) => !files.has(decodeURIComponent(new URL(u).pathname).replace(/^\//, '')), async (route) => {
  const type = route.request().resourceType();
  const mine = type === 'fetch' || type === 'xhr';
  const target = net.only ? route.request().url().split('?')[0] === net.only : true;
  if (!mine || !target || net.mode === 'through') return route.fallback();
  if (net.mode === 'fail') return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"plumber failed this request"}' });
  if (net.mode === 'hold') { pending.push(route); return; }
  if (net.mode === 'empty') {
    const original = await route.fetch().catch(() => null);
    const ct = original?.headers()['content-type'] ?? 'application/json';
    const text = original && /json/.test(ct) ? await original.text().catch(() => '') : '';
    const body = /json/.test(ct) ? (text.trim().startsWith('[') ? '[]' : '{}') : '';
    return route.fulfill({ status: 200, contentType: ct, body });
  }
  return route.fallback();
});
await context.route((u) => files.has(decodeURIComponent(new URL(u).pathname).replace(/^\//, '')), async (route) => {
  // a fetch the dev server drops is let through as it is: that module goes unrecorded, the run goes on
  const response = await route.fetch().catch(() => null);
  if (!response) { await route.continue().catch(() => {}); return; }
  const file = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\//, '');
  const body = await response.text();
  const bound = sidecars.filter((m) => m.code === file);
  let text = body;
  try { text = (await instrument(file, body, { endpoint: null, sidecars: bound })).text; } catch (error) { console.error(`not recorded: ${file}: ${error.message}`); }
  await route.fulfill({ response, body: text, headers: { ...response.headers(), 'content-length': String(Buffer.byteLength(text)) } });
});
await mkdir(out, { recursive: true });
const report = [];
const index = await pageIndex(page);
const BUDGET = Number(budgetArg ?? '40');   // actions tried per machine
/** A fresh page, at the start: the pointer up, timers held from here on. */
async function fresh(page, where) {
  if (held) { await page.mouse.up().catch(() => {}); held = null; }
  await page.mouse.move(2, 2).catch(() => {});
  await page.goto(url + where, { waitUntil: 'load' });
  await ready(page);
  await page.evaluate(() => { window.__states.hold = true; });
}
/** The state as it is now: photographed where it shows, its look read, plumber's judgement scoped to the component. */
async function capture(page, plan, row, used) {
  const flagged = !tables.get(plan.machine)?.field;
  let target = null;
  // a flag machine (a drag, a hover) shows around the element it is used through: that element's nearest container
  // written in the same file, if it is not most of the page; a phase shows on the element itself
  if (flagged && used) {
    const el = page.locator(stamp(used)).first();
    if (await el.count() && await el.isVisible().catch(() => false)) {
      const handle = await el.evaluateHandle((e, file) => {
        let best = e;
        for (let p = e.parentElement; p; p = p.parentElement) {
          const src = p.getAttribute('data-plumb-source') ?? '';
          if (!src.startsWith(file + ':')) continue;
          const r = p.getBoundingClientRect();
          if (r.width > innerWidth * 0.9 || r.height > 900) break;
          best = p;
        }
        return best;
      }, used.file);
      target = handle.asElement() ? page.locator(`[data-plumb-source="${await handle.evaluate((e) => e.getAttribute('data-plumb-source'))}"]`).first() : el;
    }
  }
  for (const at of (target ? [] : flagged ? [used, plan.root] : [used, plan.root]).filter(Boolean)) {
    const l = page.locator(stamp(at)).first();
    if (await l.count() && await l.isVisible().catch(() => false)) { target = l; break; }
  }
  if (!target) { row.note = 'nothing of the component is visible in this state'; return; }
  await target.scrollIntoViewIfNeeded().catch(() => {});
  const box = await target.boundingBox({ timeout: 3000 }).catch(() => null);
  const shot = `${plan.machine}--${row.state}.png`;
  if (box) await page.screenshot({ path: join(out, shot), clip: { x: Math.max(0, box.x - 32), y: Math.max(0, box.y - 32), width: box.width + 64, height: box.height + 64 } });
  row.shot = box ? shot : null;
  row.text = (await target.innerText().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 120);
  // how the state looks where it shows: the colours, borders and backgrounds of what is visible in the element
  row.look = await target.evaluate((el) => {
    const seen = new Set();
    for (const e of [el, ...el.querySelectorAll('*')]) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!r.width || !r.height || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) continue;
      if ([...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) seen.add(`text ${cs.color}`);
      if (cs.borderTopStyle !== 'none' && parseFloat(cs.borderTopWidth)) seen.add(`border ${cs.borderTopColor}`);
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)') seen.add(`fill ${cs.backgroundColor}`);
      if (/^(svg|img)$/i.test(e.tagName)) seen.add(`icon ${e.tagName.toLowerCase()}`);
    }
    return [...seen].sort();
  }).catch(() => []);
  const judged = await page.evaluate((scope) => window.__plumb.craft({ timeout: 8000, scope }), stamp(plan.root ?? used)).catch((e) => ({ error: String(e.message) }));
  // what plumber says about the component in this state: findings at an element's source site
  row.findings = (judged.findings ?? []).filter((f) => f.file && f.line).map((f) => ({ rule: f.rule, title: f.title, because: f.because, at: `${f.file}:${f.line}` }));
  if (judged.error) row.judgeError = judged.error;
}

for (const plan of plans) {
  if (plan.error) { report.push({ machine: plan.machine, error: plan.error }); continue; }
  vocabulary = plan.actions ?? [];
  const where = findPage(index, plan);
  const entry = { machine: plan.machine, component: `${plan.function}()`, file: plan.file, page: where, states: [], moves: [] };
  report.push(entry);
  if (!where) { entry.error = plan.root || plan.states.some((s) => s.path?.some((st) => st.how?.triggers.length)) ? 'no page of the list draws it' : 'sm knows no element of it (no root element, no handler tied to one)'; continue; }
  // The actions the table knows, each once: an element and its event, an await's outcome, a timer. A drafted table says
  // a write with no guard can happen from any state, so its paths may be impossible; the app says what each action does.
  const actions = new Map();
  for (const st of plan.states) for (const step of st.path ?? []) {
    const h = step.how;
    if (!h || (!h.triggers.length && h.timer === null)) continue;
    // each element that sets the handler off is an action of its own (a dialog's Keep and Discard both call `doClose`)
    for (const t of h.triggers.length ? h.triggers : [null]) {
      const key = JSON.stringify([t ? `${t.element.file}:${t.element.line}:${t.attribute}` : null, h.wait?.outcome ?? null, t ? null : h.timer]);
      if (!actions.has(key)) actions.set(key, { ...step, how: { ...h, triggers: t ? [t] : [] } });
    }
  }
  // Explore from the start: from each state the app reaches, every action; the first way into a state is kept and the
  // state is photographed and judged there, held.
  const ways = new Map([[plan.initial, []]]);
  const rows = new Map();
  const queue = [plan.initial];
  let tried = 0;
  await fresh(page, where);
  const startRow = { state: plan.initial, steps: [] };
  // the start is photographed where the machine's first action is, so it compares with the states after it
  await capture(page, plan, startRow, [...actions.values()].find((a) => a.how.triggers.length)?.how.triggers[0].element ?? null);
  rows.set(plan.initial, startRow);
  while (queue.length && tried < BUDGET) {
    const from = queue.shift();
    for (const action of actions.values()) {
      if (tried >= BUDGET) break;
      tried++;
      await fresh(page, where);
      const steps = [];
      try {
        for (const w of ways.get(from)) steps.push(await take(page, w));
        if (await stateIn(page, plan.machine) !== from) continue;   // the way in did not lead there this time
        steps.push(await take(page, action));
      } catch { continue; }
      const now = await stateIn(page, plan.machine);
      const through = await visited(page, plan.machine);
      entry.moves.push({ from, action: steps[steps.length - 1], to: now });
      for (const passed of through) if (!ways.has(passed) && passed !== now) rows.set(passed, rows.get(passed) ?? { state: passed, passed: true });
      if (ways.has(now) || !now || now.startsWith('(none')) continue;
      ways.set(now, [...ways.get(from), action]);
      queue.push(now);
      const row = { state: now, steps, outcome: action.how.wait?.outcome ?? null };
      const used = action.how.triggers[0]?.element ?? null;
      row.trigger = used ? `${used.file}:${used.line}` : null;
      await capture(page, plan, row, used);
      rows.set(now, row);
    }
  }
  for (const s of plan.states) {
    const row = rows.get(s.state);
    if (row && !row.passed) { entry.states.push(row); continue; }
    entry.states.push({ state: s.state, steps: [], notReached: row?.passed
      ? 'the app passes through it and does not stay: what ends it is not a timer the driver can hold'
      : `no action the table knows led here from a state the app reached (${tried} tried${tried >= BUDGET ? ', the budget' : ''})` });
  }
}
// The network pass (spec 20.2): each request a page makes, held (loading), failed (a 500) and answered empty, against
// the page as it loads; what changed is found by the stamped elements, photographed and judged.
const fingerprint = (page) => page.evaluate(() => {
  const out = {}, at = {};
  for (const e of document.querySelectorAll('[data-plumb-source]')) {
    const r = e.getBoundingClientRect();
    const key = e.getAttribute('data-plumb-source').replace(/#.*$/, '');
    if (out[key]) continue;
    out[key] = r.width && r.height ? `${Math.round(r.width)}x${Math.round(r.height)} ${(e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)}` : 'hidden';
    if (r.width && r.height) at[key] = { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
  }
  return { out, at };
});
const NOISE = /\/@vite|\/@react-refresh|\/__plumb|\/node_modules\/|hot-update|\/@fs\/|\.(css|js|mjs|tsx?|jsx)(\?|$)/;
if (network) {
  const where = new Set([...(networkPages ? networkPages.split(',') : []), ...report.map((e) => e.page).filter(Boolean)]);
  for (const p of where) {
    const seen = new Set();
    const onRequest = (r) => { if ((r.resourceType() === 'fetch' || r.resourceType() === 'xhr') && !NOISE.test(r.url())) seen.add(r.url().split('?')[0]); };
    net = { mode: 'through', only: null };
    page.on('request', onRequest);
    await fresh(page, p); await page.waitForTimeout(1500);
    const { out: normal, at: normalAt } = await fingerprint(page);
    page.off('request', onRequest);
    for (const u of [...seen].sort()) {
      const entry = { network: u.replace(url, ''), page: p, variants: [] };
      report.push(entry);
      for (const mode of ['hold', 'fail', 'empty']) {
        net = { mode, only: u };
        await fresh(page, p); await page.waitForTimeout(1500);
        const { out: now } = await fingerprint(page);
        const changed = Object.keys({ ...normal, ...now }).filter((k) => normal[k] !== now[k]).sort();
        const v = { mode, label: { hold: 'Loading (held)', fail: "Couldn't load (500)", empty: 'Nothing (empty answer)' }[mode], changed: [...new Set(changed.map((k) => k.replace(/:\d+:\d+$/, '')))] };
        v.detail = changed.slice(0, 4).map((k) => [k, normal[k] ?? '(not there)', now[k] ?? '(not there)']);
        entry.variants.push(v);
        // what to look at: an element that shows now and changed; else one that went (hidden or gone), seen through its
        // nearest container that still shows, which is where the hole is
        let firstShown = changed.find((k) => now[k] && now[k] !== 'hidden');
        if (!firstShown) {
          const gone = changed.find((k) => normal[k] && normal[k] !== 'hidden');
          if (gone) firstShown = await page.evaluate((key) => {
            let e = document.querySelector(`[data-plumb-source^="${key}"]`);
            for (; e; e = e.parentElement) { const r = e.getBoundingClientRect(); const src = e.getAttribute('data-plumb-source'); if (src && r.width > 20 && r.height > 20) return src.replace(/#.*$/, ''); }
            return null;
          }, gone);
        }
        // gone altogether: the place it had in the normal load, photographed now, shows the hole
        const goneKey = changed.find((k) => normalAt[k] && (now[k] === undefined || now[k] === 'hidden'));
        if (goneKey) v.gone = goneKey;
        if (!firstShown && goneKey) {
          const b = normalAt[goneKey];
          await page.evaluate((y) => scrollTo(0, Math.max(0, y - 40)), b.y);
          const sy = await page.evaluate(() => scrollY);
          v.shot = `net-${entry.network.replace(/[^a-z0-9]+/gi, '-')}--${mode}.png`;
          await page.screenshot({ path: join(out, v.shot), clip: { x: Math.max(0, b.x - 24), y: Math.max(0, b.y - sy - 24), width: Math.min(1232, b.width + 48), height: Math.min(860, b.height + 48) } });
        }
        if (firstShown) {
          const el = page.locator(`[data-plumb-source^="${firstShown}"]`).first();
          const box = await el.boundingBox({ timeout: 3000 }).catch(() => null);
          if (box) { v.shot = `net-${entry.network.replace(/[^a-z0-9]+/gi, '-')}--${mode}.png`; await page.screenshot({ path: join(out, v.shot), clip: { x: Math.max(0, box.x - 32), y: Math.max(0, box.y - 32), width: Math.min(1200, box.width + 64), height: Math.min(900, box.height + 64) } }); }
          const judged = await page.evaluate((scope) => window.__plumb.craft({ timeout: 8000, scope }), `[data-plumb-source^="${firstShown}"]`).catch((e) => ({ error: String(e.message) }));
          v.findings = (judged.findings ?? []).filter((f) => f.file && f.line).map((f) => ({ rule: f.rule, title: f.title, because: f.because, at: `${f.file}:${f.line}` }));
        }
        for (const r of pending.splice(0)) await r.abort().catch(() => {});
      }
      // a part of the page that is there when the request answers, and gone when it fails: no message, nothing in its
      // place. A failure a person meets as a hole is a state nobody designed (NN/g: an error is to be shown, said and
      // recoverable; an empty space says none of it)
      const failed = entry.variants.find((v) => v.mode === 'fail');
      if (failed?.gone) entry.compared = [{ rule: 'states/vanishes-on-failure', title: `When ${entry.network} fails, the part drawn at ${failed.gone} (${normalAt[failed.gone] ? `${Math.round(normalAt[failed.gone].width)}×${Math.round(normalAt[failed.gone].height)}` : 'its place'}) is not on the page, and nothing on the page says so.`, because: 'A failure a person meets as something missing tells them nothing: not what went wrong, not what to do.' }];
    }
  }
  net = { mode: 'through', only: null };
}

// States compared (spec 20): a failure the model knows (its step is the await's failure, `catch`) that looks the same
// as the answer from the same element. An error is to be seen as an error at a glance, not read for: NN/g's error-message
// guidelines ask for it to be visible and distinct, starting with not wearing the success's colour.
for (const e of report) {
  if (e.network) continue;
  e.compared = [];
  for (const bad of (e.states ?? []).filter((r) => r.outcome === 'failure' && r.look?.length)) {
    for (const good of e.states.filter((r) => r.outcome === 'answer' && r.trigger === bad.trigger && r.look?.length)) {
      if (JSON.stringify(bad.look) !== JSON.stringify(good.look)) continue;
      e.compared.push({ rule: 'states/failure-looks-like-success', failure: bad.state, success: good.state,
        title: `When it fails, it looks like it worked: \`${bad.state}\` wears the same colour${bad.look.some((l) => l.startsWith('border')) ? ' and border' : ''} as \`${good.state}\`, and only the words differ.`,
        because: 'A failure is seen at a glance only when it looks unlike success; here the same colour says it worked.',
        proof: bad.look });
    }
  }
}
await browser.close();
await writeFile(join(out, 'states.json'), JSON.stringify(report, null, 1));
for (const e of report) {
  if (e.network) {
    console.log(`\nnetwork ${e.network} · ${e.page}`);
    for (const c of e.compared ?? []) console.log(`  ✗ ${c.title}`);
    for (const v of e.variants) console.log(`  ${v.label.padEnd(24)} ${v.changed.length ? `changes ${v.changed.join(', ')}` : 'nothing on the page changes'}${v.shot ? ` | ${(v.findings ?? []).length} findings` : ''}`);
    continue;
  }
  console.log(`\n${e.machine} · ${e.component ?? ''} · ${e.page ?? e.error ?? ''}`);
  for (const c of e.compared ?? []) console.log(`  ✗ ${c.title}`);
  for (const r of e.states ?? []) console.log(`  ${r.state.padEnd(12)} ${r.notReached ? `not reached: ${r.notReached}` : `${r.steps.join(' → ') || 'the start'} | "${r.text}" | ${(r.findings ?? []).length} findings${r.note ? ` (${r.note})` : ""}${r.judgeError ? ` (judge: ${r.judgeError})` : ''}`}`);
}

// The report: one card per component, its states side by side, each with the way in, the photo and what plumber said.
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const netCard = (e) => `<section><h2>A request: ${esc(e.network)} <small>${esc(e.page)}</small></h2>${(e.compared ?? []).map((c) => `<p class="bad">${esc(c.title)} <small>${esc(c.because)}</small></p>`).join('')}<div class="row">${e.variants.map((v) => `<figure>${v.shot ? `<img src="${esc(v.shot)}">` : '<div class="none"></div>'}<figcaption><b>${esc(v.label)}</b><span>${esc(v.changed.length ? `changes ${v.changed.join(', ')}` : 'nothing on the page changes')}</span>${(v.findings ?? []).slice(0, 4).map((f) => `<i>${esc(f.title)}</i>`).join('')}</figcaption></figure>`).join('')}</div></section>`;
const cards = report.map((e) => e.network ? netCard(e) : `<section><h2>${esc(e.component ?? e.machine)} <small>${esc(e.file ?? '')} · ${esc(e.page ?? e.error ?? '')}</small></h2>
${(e.compared ?? []).map((c) => `<p class="bad">${esc(c.title)} <small>${esc(c.because)}</small></p>`).join('')}
<div class="row">${(e.states ?? []).map((r) => `<figure>${r.shot ? `<img src="${esc(r.shot)}">` : '<div class="none"></div>'}
<figcaption><b>${esc(r.state)}</b><span>${esc(r.notReached ? `not reached: ${r.notReached}` : r.steps.join(' → ') || 'where it starts')}</span>
${(r.findings ?? []).slice(0, 4).map((f) => `<i>${esc(f.title)}</i>`).join('')}${(r.findings?.length ?? 0) > 4 ? `<i>and ${r.findings.length - 4} more</i>` : ''}</figcaption></figure>`).join('')}</div></section>`).join('');
await writeFile(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Every state</title><style>
body{font:15px/1.5 system-ui,sans-serif;margin:40px auto;max-width:1180px;padding:0 24px;color:#17181a;background:#fbfaf7}
h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:40px 0 8px}small{color:#6b6b66;font-weight:400;font-size:13px}
.row{display:flex;gap:16px;flex-wrap:wrap}figure{margin:0;width:270px;background:#fff;border-radius:10px;box-shadow:0 1px 2px #0001,0 4px 16px #0000000a;overflow:hidden}
figure img{width:100%;display:block;background:#f3f2ee}.none{height:90px;background:repeating-linear-gradient(45deg,#f3f2ee 0 8px,#ecebe6 8px 16px)}
figcaption{padding:10px 12px;display:grid;gap:4px}figcaption span{color:#55554f;font-size:13px}figcaption i{font-style:normal;font-size:12px;color:#7a5b00}
.bad{background:#fff1ef;color:#8a1c0d;border-radius:8px;padding:10px 12px;margin:0 0 12px}.bad small{display:block;color:#8a1c0d;opacity:.8}
</style><h1>Every state, driven and judged</h1><p><small>Each component's machine from sm; each state reached in the running app along the path sm gives, held, photographed and judged by plumber.</small></p>${cards}`);
console.log(`\nreport: ${join(out, 'index.html')}`);
