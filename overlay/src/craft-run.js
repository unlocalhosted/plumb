/* ─────────────────────────────────────────────────────────
 * CRAFT RUN · Plumb overlay
 *
 * The craft engine over the whole page, as plain JSON, for the headless run (`plumber check --page`). It is blueprint's
 * reader doing the reading (every element it would read, off-screen too, with the same source mapping), turned on
 * without a person and left as it was found; this module only waits for the reader to run dry, then asks where in
 * the source each craft finding lives.
 *
 *  window.__plumb.craft({ timeout, scope }) → { route, url, read, complete, findings: [{ rule, title, because, action,
 *    text, value, confidence, evidence, by ('rule' | 'model'), file, line, column, component, tag, count }] }
 *
 *  dedupe  rows of a list share one site: one finding per rule, text and source site, `count` says how many elements
 *  hidden  read without drawing: the overlay's blueprint stays out of sight while it reads (a page asking for itself)
 *  scope   a CSS selector: only that element and what's inside it is read, as an Alt+click reads one element, so a
 *          census rule counts that subtree alone; nothing matching it is an error, never a silent whole-page read
 *
 * The runner's other questions (src/craft-run.ts), asked as window.__plumb.craft({ op, … }):
 *  needs                      → { dark, scrolled, held }: which pairs this page gives a reason to take
 *  snapshot                   → one record per element of the page as it is (asked of a page under a condition)
 *  scrollers · prep { key }   → the scroll containers; scroll one into view with its content hidden
 *  skeletons · heights { keys } → the skeletons now and their containers' sizes
 *  pair { condition, data }   → hand another condition's page in (before the run); reset forgets them all
 *  candidates                 → what a gesture may be tried on: { presses, toggles, menus, tooltips } (keys of places)
 *  frame { key }              → scroll an element into view; its centre
 *  now · sample · taken · since · tip · state · surfaces · where · anchor · subtrigger · spinning   the probe's reads
 *  probes { list }            → hand the recorded gestures in (before the run)
 * ───────────────────────────────────────────────────────── */
import { locate, pageFiles } from './locate.js';
import { PAIRS, pairIn, pairsHeld, pairsReset, resetKeys, snapshot, otherData, hasDarkStyles, scrollers, skeletons, heightsAt, fromKey, pathKey, candidates, probesIn, sourcesIn, wantedSources } from './craft-headless.js';
import { request, post } from './api.js';
import { unansweredCount } from './net.js';
import { Facts, Theme, spec } from './craft.js';
import { preview, previewsAgain } from './preview.js';
import { RULES, textCollision } from './craft-rules.js';
import { lawsOf } from './laws.js';
import { say } from './words.js';
import { STAMPED } from './stamp.js';

// Where React's own record says a fiber was made: the first frame of its creation stack past the JSX runtime, in the
// app's files or a package's (a dev build's `_debugStack`). Null when the build keeps no such record.
// React's own frames name the function that made the element (`at jsxDEV (…)`, `at exports.createElement (…)`), or sit in
// React's files; a file of the app's ending in .jsx is not one of them (neon's review of e85e3856)
const RUNTIME = /\bat\s+(?:[\w$]+\.)*(?:createElement|jsxDEV\w*|jsxs?|cloneElement)\b|[\\/](?:react|react-dom)(?:[\\/]|_[\w-]*\.js|\.js)|react_jsx|jsx-(?:dev-)?runtime/;
// A package's file in a dev server's address: node_modules/ itself, Next.js's bundles named after it (node_modules_x_dist),
// Vite's pre-bundled deps wherever its cache sits. A Next.js bundle not named after node_modules may hold anyone's code
// (null: the walk below decides).
const PACKAGE = /[\\/]node_modules[\\/]|(?:^|[\\/_-])node_modules_|[\\/]\.vite[\\/]deps[\\/]/;
const OPAQUE = /[\\/]_next[\\/]static[\\/]chunks[\\/]/;
function madeIn(fiber) {
  const stack = fiber?._debugStack?.stack;
  if (typeof stack !== 'string') return null;
  const frame = stack.split('\n').slice(1).find((line) => /https?:|file:|\//.test(line) && !RUNTIME.test(line));
  if (!frame) return null;
  if (PACKAGE.test(frame)) return 'package';
  return OPAQUE.test(frame) ? null : 'app';
}

// Whether what the page check found on an element is the app's to change. An element the app's own code made is. One a
// package made is the app's only when it is the root of a component the app mounted (a `<Link>`'s `<a>`, an
// `<Image>`'s `<img>`: they carry the props the app wrote); anything further inside the package's drawing, its
// internal components' roots included, is the package's own (MetalUI 0.12.0-rc.7 and rc.8 reviews: a tuning panel's
// fields and buttons, placed on the line that mounts it). Without React's record: the root of a component counts.
function componentRoot(el) {
  const key = Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
  const fiber = key ? el[key] : null;
  const made = madeIn(fiber);
  if (made === 'app') return true;
  for (let f = fiber?.return, n = 0; f && n < 60; f = f.return, n++) {
    // a host element above, or a portal (tag 4): the package placed this inside its own drawing
    if (typeof f.type === 'string' || f.tag === 4) return false;
    if (typeof f.type === 'function' || (f.type && typeof f.type === 'object')) {
      if (made === null) return true;
      if (madeIn(f) !== 'package') return true; // the component the app mounted (or one it can't place)
    }
  }
  return true;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The runner's questions of the page, apart from the run itself
async function operate(options) {
  const { op } = options;
  const rec = window.__plumbRec;
  if (op === 'candidates') { resetKeys(); return candidates(options.scope); }
  // Other states of the page (src/craft-run.ts takeStates): the things that answer the pointer coming over them, and
  // the words that meet other words in the state the page is in now. A read of its own, with no blueprint: it is asked
  // many times (each window width, each thing hovered). Spacing changes with the width too: the runner reads the whole
  // page once per width for it, and asks `spacing` which rules those are.
  if (op === 'hovers') {
    resetKeys();
    const LISTENS = ['onMouseEnter', 'onPointerEnter', 'onMouseOver', 'onPointerOver', 'onMouseMove', 'onPointerMove'];
    const propsOf = (el) => { const k = Object.keys(el).find((name) => name.startsWith('__reactProps$')); return k ? el[k] : null; };
    return [...document.body.querySelectorAll('*')].filter((el) => {
      if (el.closest('plumb-overlay, [inert], [hidden], svg') || !el.getClientRects().length) return false;
      const props = propsOf(el);
      return (props && LISTENS.some((name) => typeof props[name] === 'function')) || /(^|\s)group(\/\S+)?(\s|$)/.test(el.getAttribute('class') ?? '');
    }).slice(0, options.budget ?? 6).map(pathKey);
  }
  // the rules that own nothing but space (a gap, a margin, a padding): the ones read again at every window width
  if (op === 'spacing') return RULES.filter((rule) => rule.owns?.length && rule.owns.every((own) => /^(gap|margin|padding)/.test(own))).map((rule) => rule.id);
  if (op === 'collisions') {
    const facts = new Facts();
    previewsAgain();
    facts.items = [...document.body.querySelectorAll(STAMPED)].filter((el) => !el.closest('plumb-overlay') && !preview(el));
    const found = [];
    for (const el of facts.items) { try { for (const f of textCollision.check({ el, facts }) ?? []) found.push({ el, f }); } catch { /* a rule's error is its own */ } }
    const sites = await Promise.all(found.map(({ el }) => locate(el, { explain: true, batch: true }).catch(() => null)));
    return JSON.parse(JSON.stringify(found.map(({ el, f }, i) => ({
      rule: textCollision.id, title: f.title, because: f.because, action: f.suggest?.text ?? '', laws: lawsOf(textCollision.id), text: f.text, value: f.value ?? null,
      confidence: f.confidence ?? null, evidence: f.evidence ?? {}, suggest: f.suggest ?? null, soft: false,
      file: sites[i]?.file ?? null, line: sites[i]?.line ?? null, column: sites[i]?.column ?? null, component: sites[i]?.component ?? null, tag: el.localName, count: 1, root: componentRoot(el),
    }))));
  }
  if (op === 'frame') {
    const el = fromKey(options.key);
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, x: r.x, y: r.y, w: r.width, h: r.height };
  }
  // One rule on one element, unfolded: the width pass asks whether a place the desktop read found is broken in this
  // window (a gap apart on a desktop, touching on a phone), where another rule on the same element may outrank it and
  // fold it away or withdraw its trial fix (MetalUI 0.12.0-rc.8 review: a header 0px apart at 390px, never found there)
  if (op === 'again') {
    const el = fromKey(options.key), rule = RULES.find((r) => r.id === options.rule);
    if (!el || !rule || el.closest('plumb-overlay')) return null;
    previewsAgain();
    if (preview(el)) return null;
    // the same place: a narrower layout that adds or drops a part moves every path after it
    const at = await locate(el, { explain: true, batch: true }).catch(() => null);
    if (!at?.file || at.file !== options.file || at.line !== options.line) return null;
    const facts = new Facts();
    facts.items = [...document.body.querySelectorAll(STAMPED)].filter((x) => !x.closest('plumb-overlay') && !preview(x));
    let found = [];
    try { found = rule.check({ el, facts }, new Theme({})) ?? []; } catch { return null; }
    const f = found[0];
    return f ? JSON.parse(JSON.stringify({ title: f.title, because: f.because, evidence: f.evidence ?? {} })) : null;
  }
  if (op === 'rect') { const r = fromKey(options.key)?.getBoundingClientRect(); return r ? { cx: r.x + r.width / 2, cy: r.y + r.height / 2, x: r.x, y: r.y, w: r.width, h: r.height } : null; }
  // every line an element passes through, its own first (the keyboard walk: where a library writes the input)
  if (op === 'chain') {
    const el = fromKey(options.key);
    const at = el && await locate(el, { chain: true }).catch(() => null);
    return (at?.chain ?? []).filter((link) => link?.file).slice(0, 8).map(({ file, line, column, component }) => ({ file, line, column, component: component ?? null }));
  }
  // a finding made by the runner (the keyboard walk, src/craft-focus.ts) in the page's own words
  if (op === 'say') return { ...say(options.rule, options.n ?? {}), laws: lawsOf(options.rule) };
  if (op === 'now') return performance.now();
  if (op === 'sample') return rec.sample(options.key, options.props, options.ms);
  if (op === 'taken') return { frames: await rec.samples.get(options.id), events: JSON.parse(JSON.stringify(rec.events)) };
  if (op === 'since') return JSON.parse(JSON.stringify(rec.since(options.t0, options.except)));
  if (op === 'tip') return rec.tip(options.ms, options.other, options.at, options.from);
  // where the open tooltip landed: how far it runs past the screen, and on which side (craft/tooltip-cut)
  if (op === 'tipbox') {
    let worst = { cut: 0, side: null }, node = null;
    for (const n of document.querySelectorAll('[role="tooltip"]')) {
      if (!n.isConnected || n.closest('plumb-overlay')) continue;
      const r = n.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      for (const [side, cut] of [['above', -r.top], ['below', r.bottom - innerHeight], ['left', -r.left], ['right', r.right - innerWidth]]) if (cut > worst.cut) { worst = { cut: Math.round(cut), side }; node = n; }
    }
    // the tooltip itself: its classes, the side its library says it is on, and the line that draws it, so a fix can be
    // written there (it is gone again by the time the page is judged)
    if (node) {
      const at = await locate(node, { explain: true, batch: true }).catch(() => null);
      worst.tip = { cls: node.getAttribute('class') ?? '', dataSide: node.getAttribute('data-side'), ...(at?.file ? { file: at.file, line: at.line, column: at.column } : {}) };
    }
    return worst;
  }
  if (op === 'state') {
    const el = fromKey(options.key);
    const menus = [...document.querySelectorAll('[role="menu"]')].filter((m) => m.getClientRects().length);
    return { expanded: el?.getAttribute('aria-expanded') === 'true', menus: menus.length, open: el?.getAttribute('data-state') === 'open' };
  }
  if (op === 'surfaces') return [...document.querySelectorAll('[cmdk-root], [role="dialog"], [role="alertdialog"], [role="listbox"]')].filter((e) => e.getClientRects().length && !e.closest('plumb-overlay')).map(pathKey);
  if (op === 'where') {
    const el = fromKey(options.key);
    const at = el && await locate(el, { explain: true, batch: true }).catch(() => null);
    return at?.file ? { file: at.file, line: at.line, column: at.column, component: at.component ?? null } : null;
  }
  if (op === 'anchor') { const el = document.querySelector('main') ?? document.body.firstElementChild; return el ? pathKey(el) : ''; }
  // the first item of the open menu, by its centre (a plain item: not one that opens a submenu)
  if (op === 'menuitem') {
    const item = [...document.querySelectorAll('[role="menu"] [role^="menuitem"]:not([aria-haspopup="menu"]):not([aria-disabled="true"])')].find((e) => e.getClientRects().length && !e.closest('plumb-overlay'));
    if (!item) return null;
    const r = item.getBoundingClientRect();
    return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, x: r.x, y: r.y, w: r.width, h: r.height };
  }
  if (op === 'subtrigger') {
    const sub = [...document.querySelectorAll('[role="menu"] [aria-haspopup]:not([aria-haspopup="false"])')].find((e) => e.getClientRects().length);
    if (!sub) return null;
    const menu = sub.closest('[role="menu"]');
    const label = (n) => (n.innerText ?? n.textContent ?? '').trim().split('\n')[0].trim();
    const rects = (nodes) => [...nodes].filter((n) => n !== sub && n.getClientRects().length).map((n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, label: label(n) }; });
    const r = sub.getBoundingClientRect(), m = menu.getBoundingClientRect();
    return { key: pathKey(sub), label: label(sub), cx: r.x + r.width / 2, cy: r.y + r.height / 2, h: r.height, menu: { x: m.x, y: m.y, w: m.width, h: m.height }, siblings: rects(menu.querySelectorAll('[role^="menuitem"]')) };
  }
  if (op === 'submenu') {
    const sub = fromKey(options.key);
    const menus = [...document.querySelectorAll('[role="menu"]')].filter((m) => m.getClientRects().length);
    const inner = menus.find((m) => !m.contains(sub));
    if (!inner) return null;
    const r = inner.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }
  if (op === 'spinning') return [...(rec?.live?.values() ?? [])].map((v) => v.t0).concat((rec?.spinners ?? []).map((v) => v.t0));
  if (op === 'events') return JSON.parse(JSON.stringify(rec.events));
  if (op === 'tips') return [...document.querySelectorAll('[role="tooltip"]')].filter((n) => n.isConnected).length;
  if (op === 'probes') { probesIn(options.list); return true; }
  if (op === 'needs') {
    const fetched = performance.getEntriesByType('resource').some((e) => (e.initiatorType === 'fetch' || e.initiatorType === 'xmlhttprequest') && !e.name.includes('/__plumb/'));
    // a narrow run takes only the readings its checks ask for, and tries gestures only when one of them reads a gesture
    const only = globalThis.__plumbProof?.only?.length ? new Set(globalThis.__plumbProof.only) : null;
    const pairs = only ? [...new Set(RULES.filter((r) => only.has(r.id)).flatMap((r) => r.pairs ?? []))] : PAIRS;
    return { dark: pairs.includes('dark') && hasDarkStyles(), scrolled: pairs.includes('scrolled') && scrollers().length > 0, held: pairs.includes('held') && fetched, bigtext: pairs.includes('bigtext'), data: pairs.includes('data') , probe: !only || RULES.some((r) => only.has(r.id) && (r.reads ?? []).some((x) => String(x).startsWith('probe:'))) };
  }
  if (op === 'snapshot') { resetKeys(); return snapshot(); }
  if (op === 'otherdata') { resetKeys(); return otherData(); }
  if (op === 'scrollers') { resetKeys(); return scrollers(); }
  if (op === 'prep') {
    const el = fromKey(options.key);
    if (!el) return null;
    if (!document.getElementById('plumb-hide')) document.head.append(Object.assign(document.createElement('style'), { id: 'plumb-hide', textContent: '[data-plumb-hide] * { visibility: hidden !important; }' }));
    for (const old of document.querySelectorAll('[data-plumb-hide]')) old.removeAttribute('data-plumb-hide');
    el.setAttribute('data-plumb-hide', '');
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const at = options.at === 'end' ? el.scrollHeight : 0;
    el.scrollTop = at;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, max: el.scrollHeight - el.clientHeight };
  }
  if (op === 'unprep') { for (const old of document.querySelectorAll('[data-plumb-hide]')) old.removeAttribute('data-plumb-hide'); return true; }
  if (op === 'skeletons') { resetKeys(); return skeletons(); }
  if (op === 'heights') { resetKeys(); return heightsAt(options.keys); }
  if (op === 'recorded') return JSON.parse(JSON.stringify({ now: performance.now(), spinners: window.__plumbRec?.spinners ?? [], shifts: window.__plumbRec?.shifts ?? [] }));
  if (op === 'pair') { pairIn(options.condition, options.data); return true; }
  if (op === 'reset') { pairsReset(); return true; }
  throw new Error(`Unknown craft operation ${op}.`);
}

// What the code says about the elements a rule will ask about: where each was written, then the server's index of it
async function prepareSources() {
  const found = [];
  await Promise.all(wantedSources().map(async (el) => {
    const at = await locate(el, { explain: true, batch: true }).catch(() => null);
    if (!at?.file) return;
    const s = await request('structure', { file: at.file, line: at.line, column: at.column }, { batch: true }).catch(() => null);
    if (s) found.push({ k: pathKey(el), s });
  }));
  sourcesIn(found);
}

// The grey band (docs/briefs/craft-hard-rules.md, judge): what the rules marked `judge` measured but would not stand
// behind (confidence from 0.6 up to the floor). The engine drops these; the headless run hands them to the judge.
async function greyPass() {
  // every element with a box: the reader keeps only the ones it has something to say about
  const els = [...document.body.querySelectorAll('*')].filter((el) => !el.closest('plumb-overlay') && !el.closest('svg') && el.getClientRects().length && !['script', 'style', 'noscript'].includes(el.localName));
  const facts = new Facts();
  facts.items = els;
  const theme = new Theme({});
  const out = [];
  for (const el of els) {
    const item = { el };
    for (const rule of RULES) {
      if (!rule.judge) continue;
      let found = [];
      try { found = rule.check({ el: item.el, facts }, theme) ?? []; } catch {}
      for (const f of found) {
        if (!((f.confidence ?? 0) >= 0.6 && f.confidence < 0.8)) continue;
        const at = await locate(item.el, { explain: true, batch: true }).catch(() => null);
        if (!at?.file) continue;
        out.push({ rule: rule.id, at: pathKey(item.el), title: f.title, because: f.because, what: f.what, text: f.text, value: f.value ?? null, evidence: f.evidence ?? {}, confidence: f.confidence,
          file: at.file, line: at.line, column: at.column, component: at.component ?? null, tag: item.el.localName, count: 1 });
      }
    }
  }
  return out.slice(0, 12);
}

// one read at a time: each takes the blueprint over and gives it back as it found it, so a second read started
// mid-way (the page's own, and a checker's scoped one) would collect what the first one turned on
let reading = Promise.resolve();

export function craftRun(overlay, options = {}) {
  if (options.op) { const { op, scope = null, ...rest } = options; return operate({ op, scope, ...rest }); }
  const run = reading.then(() => readOnce(overlay, options));
  reading = run.catch(() => {});
  return run;
}

async function readOnce(overlay, { timeout = 60000, quiet = 600, grey = false, scope = null, hidden = false } = {}) {
  resetKeys();
  // a window with no size (a tab that was never shown, a hidden pane) lays nothing out: every measure is zero, and a
  // read of it would report a clean page, or nonsense, without a word
  if (!(innerWidth > 0 && innerHeight > 0)) throw new Error('This window has no size, so nothing on the page can be measured. Bring it to the front, then read again.');
  // what the page is judged against is asked for before the read, not during it (each late arrival judges everything again)
  const t0 = performance.now();
  // requests that got no answer from here on make the read short, whatever the reader says (net.js)
  const missed = unansweredCount();
  // what the page uses, first: a page-first server grows its working set once, before the questions below
  await post('focus', pageFiles()).catch(() => {});
  performance.measure('plumb:run-focus', { start: t0 });
  await Promise.all([prepareSources(), overlay?.themeReady?.()]);
  performance.measure('plumb:run-prepare', { start: t0 });
  const blueprint = overlay?.blueprintReader;
  if (!blueprint) throw new Error('The Plumb overlay is not mounted on this page.');
  const within = scope ? document.querySelector(scope) : null;
  if (scope && !within) throw new Error(`Nothing on this page matches the scope ${scope}.`);
  const was = blueprint.active;
  const host = hidden ? document.querySelector('plumb-overlay') : null, shown = host?.style.visibility ?? '';
  if (host) host.style.visibility = 'hidden';
  const started = performance.now();
  let complete = true;
  try {
    if (within && was) blueprint.leave({ instant: true }); // a scope is read on its own, not added to a whole-page read
    blueprint.enter({ instant: true, scope: within });
    // done: the reader has nothing left, and what it handed on has not changed for `quiet` ms (the theme's decisions
    // arrive late and judge everything again)
    let last = '', since = performance.now();
    for (;;) {
      const key = blueprint.items.map((i) => i.id + ':' + i.marks.length).join(',');
      // what kept it from finishing, by name, for PLUMBER_TIME (a page that never settles names its reason)
      const waiting = key !== last ? 'marks-changed' : blueprint.waitingOn?.() ?? '';
      if (waiting) performance.measure(`plumb:wait-${waiting}`, { start: performance.now() - 100 });
      if (key !== last || !blueprint.settled) (last = key), (since = performance.now());
      else if (performance.now() - since >= quiet) break;
      if (performance.now() - started > timeout) { complete = false; break; }
      await sleep(100);
    }
    performance.measure('plumb:run-read', { start: started });
    const t1 = performance.now();
    const found = new Map();
    // its own craft marks, and those the theme's mark outranked on the same facet (verdict.js craftUnder)
    const marked = blueprint.items.map((item) => ({ item, marks: [...item.marks.filter((m) => m.family === 'craft'), ...item.marks.flatMap((m) => m.craftUnder ?? [])] })).filter((x) => x.marks.length);
    // where each was written, asked together: questions asked in one turn go to the server as one round trip (api.js).
    // Asked one after another they were a round trip each, and most of a read's time (5 s of 8 on a 1,400-element page)
    const sites = await Promise.all(marked.map(({ item }) => locate(item.el, { explain: true, batch: true }).catch(() => null)));
    performance.measure('plumb:run-sites', { start: t1 });
    for (const [i, { item, marks }] of marked.entries()) {
      const at = sites[i];
      for (const m of marks) {
        // a finding about something that isn't on the page at rest (a palette) names where its code lives itself
        const own = m.craft?.evidence?.at;
        const site = own?.file ? own : at?.file ? at : null;
        // a check that speaks of a habit (fold: 'page') is one finding for the page: every place it was found is
        // kept on it, each with its own fix, so one note carries one fix that writes them all
        const fold = m.craft?.fold === 'page';
        const place = fold && site ? { el: item.el, file: site.file, line: site.line, column: site.column, text: m.text, ...(m.craft?.suggest?.kind === 'class' ? { from: m.craft.suggest.from ?? '', to: m.craft.suggest.to } : {}) } : null;
        const key = fold ? `${m.rule}|page` : [m.rule, m.text, site ? `${site.file}:${site.line}:${site.column}` : item.file ?? ''].join('|');
        const hit = found.get(key);
        if (hit) {
          hit.count++;
          if (place && !hit.places.some((p) => p.file === place.file && p.line === place.line && p.column === place.column && p.text === place.text)) hit.places.push(place);
          continue;
        }
        found.set(key, {
          ...(fold ? { places: place ? [place] : [] } : {}),
          rule: m.rule, title: m.title, because: m.because, action: m.action, laws: m.laws ?? null, text: m.text, value: m.value ?? null,
          confidence: m.craft?.confidence ?? null, evidence: m.craft?.evidence ?? {},
          // what decided it: a fixed rule over the drawn page, or a model reading the words (evidence.model names it)
          by: m.craft?.evidence?.model ? 'model' : 'rule', suggest: m.craft?.suggest ?? null, soft: !!m.soft, tier: m.tier ?? null,
          file: site?.file ?? item.file ?? null, line: site?.line ?? null, column: site?.column ?? null,
          component: site?.component ?? null, tag: item.el.localName, count: 1, root: componentRoot(item.el),
          // where it is on the page, so a fix can be photographed before and after (plumber fix)
          path: pathKey(item.el),
        });
      }
    }
    // a habit's fix is written where each class really is: a class passed in through a component is written at the
    // usage, so each place keeps the usages above it (locate's chain; asked only for these, it costs a moment each)
    for (const f of found.values()) for (const p of f.places ?? []) {
      if (!p.el) continue;
      const up = await locate(p.el, { chain: true }).catch(() => null);
      const chain = (up?.chain ?? []).slice(1, 9).filter((l) => l?.file).map(({ file, line, column }) => ({ file, line, column }));
      if (chain.length) p.chain = chain;
      delete p.el;
    }
    // a folded finding found in more than one place says so in its words
    for (const f of found.values()) if (f.places?.length > 1) Object.assign(f, (({ title, because }) => ({ title, because }))(say(f.rule, { ...f.evidence, many: f.places.length })));
    const result = { route: location.pathname + location.search, url: location.href, read: blueprint.items.length, complete, held: pairsHeld(), findings: JSON.parse(JSON.stringify([...found.values()])),
      // the standard the page was judged against (docs/briefs/craft-spec.md): the project's, once the server handed it over
      spec: spec.loaded ? JSON.parse(JSON.stringify(spec.value)) : null };
    // asked for only when there is an eye to ask (a judge flag, or answers already kept): otherwise the result is as it was
    if (grey) result.grey = JSON.parse(JSON.stringify(await greyPass()));
    // counted last, so the grey band's questions are in it too
    result.unanswered = unansweredCount() - missed;
    return result;
  } finally {
    if (!was || within) blueprint.leave({ instant: true });
    if (was && within) blueprint.enter({ instant: true });
    if (host) host.style.visibility = shown;
  }
}
