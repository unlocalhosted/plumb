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
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : fallback; };
const url = opt('--url', 'http://localhost:5392');
const root = resolve(opt('--root', '.'));
const out = resolve(opt('--out', 'bench/states/out'));
const pagesFile = opt('--pages', null);
const MAX = Number(opt('--max-pages', '400'));
const sm = join(fileURLToPath(new URL('../../../sm/src/bin.mjs', import.meta.url)));
const pages = pagesFile ? JSON.parse(await readFile(pagesFile, 'utf8')).pages : ['/'];
const ids = args.length ? args : JSON.parse(execFileSync(process.execPath, [sm, 'list', '--no-log'], { cwd: root, encoding: 'utf8' })).machines.filter((m) => m.form === 'config').map((m) => m.id);
const plans = JSON.parse(execFileSync(process.execPath, [sm, 'reach', ...ids, '--no-log'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })).machines;

const stamp = (p) => `[data-plumb-source^="${p.file}:${p.line}:"]`;

// In the page, before anything runs: the clipboard and long timers under the driver's hand.
const PREP = () => {
  const w = window;
  w.__states = { clipboard: 'answer', hold: false, held: [] };
  const realTimeout = w.setTimeout.bind(w);
  w.setTimeout = (fn, ms, ...rest) => (w.__states.hold && ms >= 300 ? (w.__states.held.push(() => fn(...rest)), 0) : realTimeout(fn, ms, ...rest));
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

/** One step of a path, in the page: its outcome set up, its element used, its timer run out. */
async function take(page, step) {
  const how = step.how;
  if (how.wait && /clipboard/.test(how.wait.await)) await page.evaluate((o) => { window.__states.clipboard = o; }, how.wait.outcome);
  if (how.timer !== null && !how.triggers.length) { await page.evaluate(() => { window.__states.hold = false; }); await page.waitForTimeout(how.timer + 150); return `waited ${how.timer} ms for its timer`; }
  const t = how.triggers[0];
  const el = page.locator(stamp(t.element)).first();
  await el.scrollIntoViewIfNeeded();
  const attr = t.attribute;
  if (/^onClick$/.test(attr)) await el.click();
  else if (/^onPointerDown$|^onMouseDown$/.test(attr)) { const b = await el.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); }
  else if (/^onPointerUp$|^onMouseUp$/.test(attr)) await page.mouse.up();
  else if (/^onPointerEnter$|^onMouseEnter$|^onPointerOver$/.test(attr)) await el.hover();
  else if (/^onFocus$/.test(attr)) await el.focus();
  else if (/^onKeyDown$/.test(attr)) { await el.focus(); await page.keyboard.press('Enter'); }
  else return `cannot use ${attr} yet`;
  await page.waitForTimeout(250);
  const what = how.wait ? `${how.wait.outcome === 'failure' ? 'fails' : 'answers'}: ${how.wait.await}` : '';
  return `${attr.replace(/^on/, '').toLowerCase()} <${t.tag}> (${t.element.file}:${t.element.line})${what ? `; ${what}` : ''}`;
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLUMBER_CHROMIUM || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await context.addInitScript(PREP);
const page = await context.newPage();
await mkdir(out, { recursive: true });
const report = [];
const index = await pageIndex(page);
for (const plan of plans) {
  if (plan.error) { report.push({ machine: plan.machine, error: plan.error }); continue; }
  const where = findPage(index, plan);
  const entry = { machine: plan.machine, component: `${plan.function}()`, file: plan.file, page: where, states: [] };
  report.push(entry);
  if (!where) { entry.error = plan.root || plan.states.some((s) => s.path?.some((st) => st.how?.triggers.length)) ? 'no page of the list draws it' : 'sm knows no element of it (no root element, no handler tied to one)'; continue; }
  for (const s of plan.states) {
    const row = { state: s.state, steps: [] };
    entry.states.push(row);
    if (!s.reachable || !s.drivable) { row.notReached = s.why ?? 'no path from the start'; continue; }
    await page.goto(url + where, { waitUntil: 'load' });
    await ready(page);
    // the state is held while it is looked at: timers the app sets from here on wait for the driver
    await page.evaluate(() => { window.__states.hold = true; });
    try { for (const step of s.path) row.steps.push(await take(page, step)); }
    catch (error) { row.notReached = `a step failed: ${String(error.message).split('\n')[0]}`; continue; }
    // the photo is of what changed: the element the last step used, else the component's root
    // every state of a machine photographs the same element, so they compare: the one its steps use
    const used = [...s.path].reverse().find((st) => st.how?.triggers.length)?.how.triggers[0].element
      ?? plan.states.flatMap((x) => x.path ?? []).find((st) => st.how?.triggers.length)?.how.triggers[0].element;
    const target = page.locator(stamp(used ?? plan.root)).first();
    await target.scrollIntoViewIfNeeded().catch(() => {});
    const box = await target.boundingBox();
    const shot = `${plan.machine}--${s.state}.png`;
    if (box) await page.screenshot({ path: join(out, shot), clip: { x: Math.max(0, box.x - 32), y: Math.max(0, box.y - 32), width: box.width + 64, height: box.height + 64 } });
    row.shot = box ? shot : null;
    row.text = (await target.innerText().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 120);
    // how the state looks where it shows: the colours, borders and backgrounds of what is visible in the element
    row.look = await target.evaluate((el) => {
      const seen = new Set();
      for (const e of [el, ...el.querySelectorAll('*')]) {
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        if (!r.width || !r.height || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) continue;
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
        if (own) seen.add(`text ${cs.color}`);
        if (cs.borderTopStyle !== 'none' && parseFloat(cs.borderTopWidth)) seen.add(`border ${cs.borderTopColor}`);
        if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)') seen.add(`fill ${cs.backgroundColor}`);
        if (/^(svg|img)$/i.test(e.tagName)) seen.add(`icon ${e.tagName.toLowerCase()}`);
      }
      return [...seen].sort();
    }).catch(() => []);
    row.outcome = [...s.path].reverse().find((st) => st.how?.wait)?.how.wait.outcome ?? null;
    row.trigger = used ? `${used.file}:${used.line}` : null;
    const judged = await page.evaluate((scope) => window.__plumb.craft({ timeout: 8000, scope }), stamp(plan.root ?? s.path[0]?.how.triggers[0].element)).catch((e) => ({ error: String(e.message) }));
    // what plumber says about the component in this state: findings at an element's source site; the page-wide checks
    // (no h1, scripts in the head) are about the page, not the state, and are left out
    row.findings = (judged.findings ?? []).filter((f) => f.file && f.line).map((f) => ({ rule: f.rule, title: f.title, because: f.because, at: `${f.file}:${f.line}` }));
    if (judged.error) row.judgeError = judged.error;
  }
}
// States compared (spec 20): a failure the model knows (its step is the await's failure, `catch`) that looks the same
// as the answer from the same element. An error is to be seen as an error at a glance, not read for: NN/g's error-message
// guidelines ask for it to be visible and distinct, starting with not wearing the success's colour.
for (const e of report) {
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
  console.log(`\n${e.machine} · ${e.component ?? ''} · ${e.page ?? e.error ?? ''}`);
  for (const c of e.compared ?? []) console.log(`  ✗ ${c.title}`);
  for (const r of e.states ?? []) console.log(`  ${r.state.padEnd(12)} ${r.notReached ? `not reached: ${r.notReached}` : `${r.steps.join(' → ') || 'the start'} | "${r.text}" | ${r.findings.length} findings${r.judgeError ? ` (judge: ${r.judgeError})` : ''}`}`);
}

// The report: one card per component, its states side by side, each with the way in, the photo and what plumber said.
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cards = report.map((e) => `<section><h2>${esc(e.component ?? e.machine)} <small>${esc(e.file ?? '')} · ${esc(e.page ?? e.error ?? '')}</small></h2>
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
