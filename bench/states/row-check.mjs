// The states row, checked the way a person uses it (docs/briefs/every-state.md): on each page, every component that
// has states is pointed at with Alt held, every chip in its row is clicked, and what the page and the row show is
// read back; then Esc, and the page must be as it was. Nothing is faked: real keys, a real pointer, real clicks, the
// overlay's own row and driver.
//
//   node bench/states/row-check.mjs --url http://127.0.0.1:5480 [--pages / /other] [--max 30] [--out dir]
//
// Writes <out>/report.json and a picture per chip; prints the counts.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const list = (name) => { const i = process.argv.indexOf(`--${name}`); if (i < 0) return null; const out = []; for (let j = i + 1; j < process.argv.length && !process.argv[j].startsWith('--'); j++) out.push(process.argv[j]); return out; };
const url = arg('url', 'http://127.0.0.1:5480').replace(/\/$/, '');
const pages = list('pages') ?? ['/'];
const max = Number(arg('max', 30));
const out = arg('out', 'bench/states/out/row-check');
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLUMBER_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push({ at: page.url(), message: e.message }));
const ready = () => page.waitForFunction(() => window.__plumb?.ready, null, { timeout: 30000 }).then(() => page.evaluate(() => window.__plumb.ready()));
const row = page.locator('plumb-overlay .st-row');
const line = page.locator('plumb-overlay .st-line');
// the row has come to rest: shown, not busy, not "Playing…"
const settled = async (timeout = 30000) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const state = await page.evaluate(() => {
      const r = document.querySelector('plumb-overlay')?.shadowRoot?.querySelector('.st-row'), l = r?.parentNode.querySelector('.st-line');
      return r && !r.hidden && !r.hasAttribute('aria-busy') && !/Playing|Putting|Looking/.test(l?.textContent ?? '') ? 'rest' : 'moving';
    }).catch(() => 'moving');
    if (state === 'rest') return true;
    await page.waitForTimeout(150);
  }
  return false;
};
const chips = () => row.locator('button').evaluateAll((bs) => bs.map((b) => ({ id: b.dataset.chip, name: b.textContent.trim(), current: b.getAttribute('aria-current') === 'true', wrong: b.hasAttribute('data-wrong'), why: b.title || null })));
// what the component shows: the words of everything its file draws
const shows = (file) => page.evaluate(async (file) => {
  const es = await import('/__plumb/src/every-state.js');
  return es.drawnBy(file).map((e) => (e.innerText ?? e.textContent ?? '').replace(/\s+/g, ' ').trim()).join(' | ').slice(0, 200);
}, file);

// how the component looks, for states with no words (an icon pressed): colours, fills, shadows, transforms, opacity
const looks = (t) => page.evaluate(async (t) => {
  const es = await import('/__plumb/src/every-state.js');
  const m = t.machine ? (await es.machinesIn(t.file)).find((x) => x.machine === t.machine) : null;
  const root = (m?.root ? es.shown(m.root) : null) ?? es.drawnBy(t.file)[0];
  if (!root) return 'gone';
  return [root, ...root.querySelectorAll('*')].slice(0, 200).map((e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.fill, c.boxShadow, c.transform, c.opacity, c.filter].join(','); }).join(';');
}, t);
const report = [];
for (const path of pages) {
  await page.goto(url + path);
  await page.evaluate(() => { for (const k of ['plumb:states', 'plumb:states-seen', 'plumb:states-learned', 'plumb:states-mode']) sessionStorage.removeItem(k); });
  await page.reload();
  await ready();
  await page.waitForTimeout(800);
  // the components on the page that have states: machines from their files, requests from their own code
  const targets = await page.evaluate(async (max) => {
    const es = await import('/__plumb/src/every-state.js');
    const files = [...new Set([...document.querySelectorAll('[data-plumb-source]')].filter((e) => !e.closest('plumb-overlay')).map((e) => e.getAttribute('data-plumb-source').replace(/:\d+:\d+(#.*)?$/, '')))];
    const out = [];
    for (const file of files) {
      // every machine of the file whose component is on the page, pointed at by its root; then the file's data, if
      // its own code asked for any, pointed at by its outermost element
      const machines = (await es.machinesIn(file).catch(() => [])).filter((x) => !x.error && x.states?.filter((s) => s.reachable).length >= 2 && x.root && es.shown(x.root));
      for (const m of machines) out.push({ file, machine: m.machine, states: m.states.filter((s) => s.reachable).map((s) => s.state), data: null });
      const data = await es.requestsIn(file).catch(() => null);
      if (data && es.drawnBy(file)[0]) out.push({ file, machine: null, states: [], data: data.paths });
      if (out.length >= max) break;
    }
    return out.slice(0, max);
  }, max);
  console.log(`${path}: ${targets.length} components with states`);
  for (const [i, t] of targets.entries()) {
    const entry = { page: path, ...t, row: false, chips: [], restored: null };
    report.push(entry);
    // the row opened on the component, as a person opens it: Alt held over it
    const open = async () => {
      await page.goto(url + path); await ready(); await page.waitForTimeout(500);
      const box = await page.evaluate(async (t) => {
        const es = await import('/__plumb/src/every-state.js');
        const m = t.machine ? (await es.machinesIn(t.file)).find((x) => x.machine === t.machine) : null;
        const at = m?.root ? es.shown(m.root) : es.drawnBy(t.file)[0];
        if (!at) return null;
        at.scrollIntoView({ block: 'center' });
        const r = at.getBoundingClientRect();
        return { x: r.left + Math.min(r.width / 2, 40), y: r.top + Math.min(r.height / 2, 12) };
      }, t);
      if (!box) { entry.note = 'not on the page after a reload'; return false; }
      const t0 = Date.now();
      await page.keyboard.down('Alt');
      await page.mouse.move(box.x - 6, box.y, { steps: 2 });
      await page.mouse.move(box.x, box.y, { steps: 3 });
      const shown = await row.waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false);
      await page.keyboard.up('Alt');
      if (!shown) { entry.note = 'no row when pointed at'; return false; }
      await settled();
      return Date.now() - t0;
    };
    const esc = async (inPlace) => {
      await page.evaluate(() => { window.__rowCheckMark = 1; });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      await page.waitForLoadState('load').catch(() => {});
      await ready().catch(() => {});
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => ({ asked: sessionStorage.getItem('plumb:states'), rule: window.__plumbNet?.rule ?? null, reloaded: !window.__rowCheckMark }));
      return { ok: !after.asked && !after.rule && (!inPlace || !after.reloaded), ...after };
    };

    // first, every state played the honest way (the bench's switch turns showing in place off)
    await page.evaluate(() => { sessionStorage.setItem('plumb:states-mode', 'played'); });
    if (!(await open())) continue;
    entry.row = true;
    const start = await shows(t.file), startLook = await looks(t);
    const first = await chips();
    entry.offered = first.map((c) => c.name);
    for (const c of first.filter((x) => !x.current)) {
      const t0 = Date.now();
      await row.locator(`button[data-chip="${c.id}"]`).click({ timeout: 5000 }).catch(() => {});
      const rest = await settled();
      // Slow rests a second into its wait; its answer lands at 3 s, and the line then says what the landing moved
      if (c.id === 'net:slow') await page.waitForFunction(() => !/Its answer comes/.test(document.querySelector('plumb-overlay')?.shadowRoot?.querySelector('.st-line')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {});
      const here = (rest ? await chips() : []).find((x) => x.current);
      const shot = `${String(report.length).padStart(3, '0')}-${t.file.split('/').pop()}-${c.id.replace(/[^a-z0-9]+/gi, '-')}.png`;
      const clip = await page.evaluate(() => { const r = document.querySelector('plumb-overlay').shadowRoot.querySelector('.st-row').getBoundingClientRect(); return { x: Math.max(0, r.left - 16), y: Math.max(0, r.top - 40), width: 720, height: 300 }; }).catch(() => null);
      if (clip) await page.screenshot({ path: join(out, shot), clip }).catch(() => {});
      const look = await looks(t), words = await shows(t.file);
      entry.chips.push({ chip: c.name, id: c.id, landed: rest && here?.id === c.id, changed: words !== start || look !== startLook, ms: Date.now() - t0, missed: !!(here?.wrong && /Couldn’t put/.test(here.why ?? '')), problem: here?.wrong && !/Couldn’t put/.test(here.why ?? '') ? here.why : null, line: (await line.textContent().catch(() => '')) || null, shows: words, look, shot });
    }
    const played = await esc(false);
    entry.restored = played.ok;
    if (!played.ok) entry.restoreNote = played;

    // then the same states shown in place: their values kept from the plays above, or a phase's name set
    await page.evaluate(() => { sessionStorage.removeItem('plumb:states-mode'); });
    const opened = await open();
    if (!opened) continue;
    entry.judgedMs = opened;
    entry.flaggedAtOpen = (await chips()).filter((c) => c.wrong).map((c) => c.name);
    // Slow is a wait and then an answer: played each time, never shown in place
    for (const c of entry.chips.filter((x) => x.id !== 'net:slow')) {
      await page.evaluate(() => { window.__rowCheckMark = 1; });
      const t0 = Date.now();
      await row.locator(`button[data-chip="${c.id}"]`).click({ timeout: 5000 }).catch(() => {});
      await settled();
      const reloaded = await page.evaluate(() => !window.__rowCheckMark);
      const look = await looks(t), words = await shows(t.file);
      c.inPlace = { ms: Date.now() - t0, reloaded, sameLook: look === c.look, sameWords: words === c.shows };
    }
    const inPlace = await esc(entry.chips.every((c) => !c.inPlace || !c.inPlace.reloaded));
    entry.restoredInPlace = inPlace.ok;
    if (!inPlace.ok) entry.restoreInPlaceNote = inPlace;
  }

}
await browser.close();

const played = report.flatMap((e) => e.chips);
const summary = {
  components: report.length,
  rows: report.filter((e) => e.row).length,
  chips: played.length,
  landed: played.filter((c) => c.landed && !c.missed).length,
  missed: played.filter((c) => !c.landed || c.missed).length,
  unchanged: played.filter((c) => c.landed && !c.missed && !c.changed).length,
  problems: played.filter((c) => c.problem).length,
  restored: report.filter((e) => e.restored).length,
  notRestored: report.filter((e) => e.row && e.restored === false).length,
  inPlace: played.filter((c) => c.inPlace && !c.inPlace.reloaded).length,
  inPlaceSame: played.filter((c) => c.inPlace && !c.inPlace.reloaded && c.inPlace.sameLook && c.inPlace.sameWords).length,
  restoredInPlace: report.filter((e) => e.restoredInPlace).length,
  pageErrors: errors.length,
  slowestMs: Math.max(0, ...played.map((c) => c.ms)),
};
await writeFile(join(out, 'report.json'), JSON.stringify({ url, summary, report, errors }, null, 2));
console.log(JSON.stringify(summary));
for (const e of report) {
  console.log(`\n${e.page} ${e.file}${e.machine ? ` (${e.machine})` : ''}: ${e.row ? `row [${e.offered.join(' · ')}]` : e.note}${e.restored === false ? '  NOT RESTORED' : e.restoreNote ? '  (words moved on their own)' : ''}`);
  if (e.judgedMs != null) console.log(`  opened and judged in ${e.judgedMs}ms; flagged before a click: ${e.flaggedAtOpen.join(', ') || 'none'}; Esc in place: ${e.restoredInPlace ? 'yes' : 'NO'}`);
  for (const c of e.chips) console.log(`  ${c.landed && !c.missed ? 'ok  ' : 'MISS'} ${c.changed ? 'changed  ' : 'SAME     '}${c.chip.padEnd(14)} played ${String(c.ms).padStart(5)}ms | in place ${c.inPlace ? `${c.inPlace.reloaded ? 'RELOADED' : 'no reload'} ${String(c.inPlace.ms).padStart(5)}ms ${c.inPlace.sameLook && c.inPlace.sameWords ? 'same as played' : `DIFFERS (${c.inPlace.sameLook ? '' : 'look '}${c.inPlace.sameWords ? '' : 'words'})`}` : '-'}  ${c.problem ? `flag: ${c.problem.slice(0, 60)}` : ''}`);
}
for (const e of errors.slice(0, 10)) console.log(`page error at ${e.at}: ${e.message}`);
