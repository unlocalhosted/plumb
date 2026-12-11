/* ─────────────────────────────────────────────────────────
 * CRAFT HEADLESS · React Plumber overlay
 *
 * The facts only a headless run can gather (docs/briefs/craft-hard-rules.md, layers 4–7), and the rules that read
 * them. The live overlay loads this module too: with nothing handed in, every reader answers null and every rule here
 * stays quiet, so a rule is never judged on facts it does not have.
 *
 *  HEADLESS.other(condition, facts)  a view of the same route under `dark` | `touch` | `held` | `scrolled` | `bigtext` | `data`, keyed by
 *                                    the element's place in the page; null when that pair was not taken
 *  HEADLESS.probe(el, gesture)       the recorded timeline of one gesture on one element; null when not probed
 *  HEADLESS.source(el)               { component, library, role, props, handlers } from the server's index; null before
 *  RUN_RULES                         rules that read the above (appended to RULES in craft-rules.js)
 *
 * The runner (src/craft-run.ts) fills the stores through craft-run.js: `snapshot` in a page rendered under a
 * condition, `pair(condition, data)` in the page that is read. A rule that names `pairs: [condition]` is the reason
 * the runner takes that pair at all.
 *
 * Deviation from the design (key): a pair is keyed by the element's place in the page (tags and sibling indices
 * from body), not by its source site. A condition changes styles, not the tree, so the place is the same in both
 * pages, costs no source lookup per element, and tells the rows of a list apart. An element the other page lacks has
 * no record, and every rule stays quiet on it.
 * ───────────────────────────────────────────────────────── */
import { rgb, classesOf, utility } from './craft-read.js';
import { TIER } from './craft-facets.js';
import { say } from './words.js';

const px = (v) => parseFloat(v) || 0;
const round1 = (n) => Math.round(n * 10) / 10;

// ── the element's place ─────────────────────────────────────

let keys = new WeakMap();
export function resetKeys() { keys = new WeakMap(); }
// "main:1>div:2>p:1": keep in step with the key in craft-record.js
export function pathKey(el) {
  let k = keys.get(el);
  if (k !== undefined) return k;
  const out = [];
  for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    let i = 1;
    for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.localName === n.localName) i++;
    out.push(`${n.localName}:${i}`);
  }
  keys.set(el, (k = out.reverse().join('>')));
  return k;
}
export function fromKey(key) {
  let n = document.body;
  for (const step of key ? key.split('>') : []) {
    const [tag, i] = step.split(':');
    let seen = 0, hit = null;
    for (const c of n.children) if (c.localName === tag && ++seen === Number(i)) { hit = c; break; }
    if (!hit) return null;
    n = hit;
  }
  return n;
}

// ── colour and shadow, from computed strings ────────────────

export function oklab([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q];
}
// Any CSS colour as [r, g, b, a] in sRGB. A computed colour keeps the function it was written in (oklch for most of
// Tailwind's palette), so it is painted on a canvas pixel and read back.
let pixel = null; const painted = new Map();
export function toRgb(value) {
  const direct = rgb(value);
  if (direct) return direct;
  if (!value || value === 'none') return null;
  let c = painted.get(value);
  if (c !== undefined) return c;
  pixel ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = '#000';
  pixel.fillStyle = value;
  pixel.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
  painted.set(value, (c = [r, g, b, Math.round((a / 255) * 100) / 100]));
  return c;
}
// a computed box-shadow as layers: { x, y, blur, inset, rgb }
const COLOUR = /(?:rgba?|oklch|oklab|lab|lch|hsla?|color)\([^)]*\)/;
function layersOf(value) {
  if (!value || value === 'none') return [];
  return value.split(/,(?![^(]*\))/).map((layer) => {
    const colour = toRgb(layer.match(COLOUR)?.[0]);
    const nums = layer.replace(new RegExp(COLOUR, 'g'), '').match(/-?[\d.]+px/g)?.map(parseFloat) ?? [];
    return { x: nums[0] ?? 0, y: nums[1] ?? 0, blur: nums[2] ?? 0, inset: /\binset\b/.test(layer), rgb: colour };
  });
}
// the nearest painted ground up the tree from a start, as Facts.ground reads it
function groundFrom(el) {
  for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
    const c = toRgb(getComputedStyle(n).backgroundColor);
    if (c && c[3] > 0.5) return c;
  }
  return toRgb(getComputedStyle(document.body).backgroundColor) ?? [255, 255, 255, 1];
}

// ── the stores the runner fills ─────────────────────────────

const pairs = new Map(); // condition → view
export function pairIn(condition, data) {
  pairs.set(condition, VIEWS[condition]?.(data) ?? null);
  resetKeys();
}
export function pairsReset() { pairs.clear(); resetKeys(); }
// the views this page holds now: a page that reloaded after they were handed over holds none (the page check says so)
export const pairsHeld = () => [...pairs.keys()];

const VIEWS = {
  // dark: a record per element (doc order): style the dark page painted, and the ground under it
  dark(records) {
    const by = new Map(records.map((r) => [r.k, r]));
    const bodyBg = records.find((r) => r.k === '')?.bg ?? [255, 255, 255, 1];
    const claimed = new Map();
    return {
      get: (el) => by.get(pathKey(el)) ?? null,
      bodyL: oklab(bodyBg)[0],
      // the first element (in page order) that a page-wide finding is drawn on
      first(name, el, test) {
        if (!claimed.has(name)) claimed.set(name, records.find((r) => test(r))?.k ?? null);
        return claimed.get(name) === pathKey(el);
      },
    };
  },
  // bigtext: the page with the default text size raised: a record per element, its font size and what it cuts off there
  bigtext(records) {
    const by = new Map(records.map((r) => [r.k, r]));
    return { get: (el) => by.get(pathKey(el)) ?? null };
  },
  // data: for each table, where its columns sit as it is and with longer words in one of them
  data(records) {
    const by = new Map(records.map((r) => [r.k, r]));
    return { get: (el) => by.get(pathKey(el)) ?? null };
  },
  // scrolled: for each scroll container, whether anything at its edges changes with the scroll position
  scrolled(list) {
    const by = new Map(list.map((r) => [r.k, r]));
    return { cue: (el) => by.get(pathKey(el))?.cue ?? null };
  },
  // held: the page while its responses were held and after they landed
  held(data) {
    const skeletons = new Map(data.skeletons.map((r) => [r.at, r])), spinners = new Map(data.spinners.map((r) => [r.at, r]));
    return { skeleton: (el) => skeletons.get(pathKey(el)) ?? null, spinner: (el) => spinners.get(pathKey(el)) ?? null };
  },
};

// A page rendered under a condition, as one record per element with a box. Runs in the pair page.
/** The other-data reality, for tables: each table's columns as they sit, and again with the words of one column at
 *  twice their length (a longer name, a longer title). The column stretched is one whose cells hold different words
 *  row to row, so it is data and not a label. Every word is put back. Asked of a page opened for this alone. */
export function otherData() {
  const out = [], words = (c) => c.textContent.replace(/\s+/g, ' ').trim();
  for (const table of document.querySelectorAll('table')) {
    const rows = [...table.tBodies].flatMap((b) => [...b.rows]).filter((r) => r.cells.length > 1);
    const n = rows[0]?.cells.length;
    if (rows.length < 2 || rows.some((r) => r.cells.length !== n || [...r.cells].some((c) => c.colSpan > 1))) continue;
    const cols = Array.from({ length: n }, (_, i) => rows.map((r) => r.cells[i]));
    const data = cols.map((cs) => cs.every((c) => words(c)) && new Set(cs.map(words)).size > 1);
    let pick = cols.findIndex((cs, i) => data[i] && cs.some((c) => /[A-Za-z]{3}/.test(words(c))));
    if (pick < 0) pick = data.indexOf(true);
    if (pick < 0) continue;
    const read = () => ({ cols: cols.map((cs) => { const r = cs[0].getBoundingClientRect(); return [round1(r.left), round1(r.width)]; }), wide: round1(table.getBoundingClientRect().width) });
    const before = read(), put = [];
    for (const c of cols[pick]) { const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) if (/\S/.test(t.data)) { put.push([t, t.data]); t.data = `${t.data.trim()} ${t.data.trim()}`; } }
    const after = read();
    for (const [t, d] of put) t.data = d;
    out.push({ k: pathKey(table), col: pick, name: words(cols[pick][0]).slice(0, 30), before, after });

    // bigger numbers: every cell that holds a figure gets three more digits (1,240.00 becomes 9,871,240.00, the
    // customer who spends a thousand times more). A figure that sat on one line and now sits on two, or runs out of
    // its cell, was given room for today's numbers only
    const lines = (c) => { const r = document.createRange(); r.selectNodeContents(c); return new Set([...r.getClientRects()].filter((b) => b.width > 0).map((b) => Math.round(b.top))).size; };
    const spill = (c) => { const r = document.createRange(); r.selectNodeContents(c); const b = r.getBoundingClientRect(), box = c.getBoundingClientRect(); return Math.max(0, round1(b.right - box.right), round1(box.left - b.left)); };
    for (const c of cols.flat()) {
      const w = words(c);
      if (!/^(?:[A-Z]{3}\s?)?[^A-Za-z\d]{0,3}\d[\d.,\u00a0 ]*\d?\s?[^A-Za-z\d]{0,3}(?:\s?[A-Z]{3})?$/.test(w) || !/\d/.test(w) || c.children.length > 1) continue;
      const t = [...c.childNodes].find((x) => x.nodeType === 3 && /\d/.test(x.data)) ?? (c.firstElementChild && [...c.firstElementChild.childNodes].find((x) => x.nodeType === 3 && /\d/.test(x.data)));
      if (!t) continue;
      const was = t.data, l0 = lines(c), s0 = spill(c);
      t.data = was.replace(/\d/, '9,871,$&');
      const l1 = lines(c), s1 = spill(c);
      // kept on one line it may run out of a column held at a set width: how far, so the fix can give it the room too
      let flat = 0;
      if (l1 > 1) { const ws = c.style.whiteSpace; c.style.whiteSpace = 'nowrap'; flat = Math.round(spill(c)); c.style.whiteSpace = ws; }
      t.data = was;
      if (l0 === 1 && (l1 > 1 || s1 > s0 + 2)) out.push({ k: pathKey(c), num: { wraps: l1 > 1, spill: Math.round(l1 > 1 ? flat : s1), was: w.slice(0, 20) } });
    }

    // more rows: the body's rows ten times over (at most 60), as a fuller account has. Rows that land past a box that
    // clips and does not scroll can't be reached at all
    const body = table.tBodies[0], clones = [];
    const clip = (() => { for (let n = table.parentElement; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (/hidden|clip/.test(s.overflowY)) return n; if (/auto|scroll/.test(s.overflowY)) return null; } return null; })();
    if (clip && body) {
      const over = () => Math.max(0, Math.round(table.getBoundingClientRect().bottom - (clip.getBoundingClientRect().top + clip.clientTop + clip.clientHeight)));
      const o0 = over();
      for (let i = 0; rows.length + clones.length < 60 && i < rows.length * 9; i++) { const c = rows[i % rows.length].cloneNode(true); clones.push(c); body.appendChild(c); }
      const o1 = over();
      for (const c of clones) c.remove();
      if (o0 <= 1 && o1 > 8) out.push({ k: pathKey(clip), rows: { cut: o1, from: rows.length, to: rows.length + clones.length } });
    }
  }
  otherItems(out);
  return out;
}

/** The other-data reality, for cards and list rows: three or more siblings built alike, one of them given a title
 *  three times as long (the customer with the long name). Read: whether the cards' last parts still line up, and
 *  whether a row's trailing part is squeezed or pushed out. Every word is put back. */
function otherItems(out) {
  const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).position !== 'absolute' && getComputedStyle(e).position !== 'fixed';
  const box = (e) => e.getBoundingClientRect();
  // the words a card or a row is named by: its first run of letters
  const titleOf = (item) => { const w = document.createTreeWalker(item, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) if (/[A-Za-z]{3}/.test(t.data) && t.parentElement.getClientRects().length) return t; return null; };
  const longer = (t, run) => { const was = t.data; t.data = `${was.trim()} ${was.trim()} ${was.trim()}`; try { return run(); } finally { t.data = was; } };
  let groups = 0;
  for (const parent of document.querySelectorAll('body *')) {
    if (groups >= 40) break;
    if (parent.closest('plumb-overlay, table, svg') || parent.children.length < 3 || parent.children.length > 60) continue;
    const kids = [...parent.children].filter(shown);
    if (kids.length < 3 || kids.some((k) => k.localName !== kids[0].localName)) continue;
    // data is what repeats: three or more built the same way (the same classes, the same number of parts). A heading
    // above a list is written once and is not stretched (found on a real app, 2026-11-26: a fixed "Notifications" title)
    if (kids.slice(0, 3).some((k) => k.className !== kids[0].className || k.children.length !== kids[0].children.length)) continue;
    const b = kids.map(box);
    const inRow = b.slice(0, 3).every((r) => Math.abs(r.top - b[0].top) <= 2) && b[1].left > b[0].left;
    const stacked = b.every((r, i) => !i || r.top >= b[i - 1].bottom - 1) && b.every((r) => Math.abs(r.left - b[0].left) <= 1);
    if (inRow && kids.slice(0, 3).every((k) => k.children.length >= 2) && b[0].height >= 60) {
      // cards in a row: the last part of each (a button, a price, a meta line) sits on one line today
      const row = kids.filter((k, i) => Math.abs(b[i].top - b[0].top) <= 2), feet = row.map((k) => k.lastElementChild);
      const spread = () => { const y = feet.map((f) => box(f).bottom); return Math.max(...y) - Math.min(...y); };
      const even = () => { const y = row.map((k) => box(k).bottom); return Math.max(...y) - Math.min(...y) <= 1; };
      const t = titleOf(row[0]);
      if (!t || feet.some((f) => !f || !shown(f)) || feet[0].contains(t) || spread() > 1 || !even()) continue;
      groups++;
      const drift = longer(t, () => (even() ? Math.round(spread()) : 0));
      if (drift > 4) for (const k of row) out.push({ k: pathKey(k), foot: { drift, cards: row.length } });
    } else if (stacked) {
      // list rows: each lays a label and a trailing part side by side
      const first = kids[0], row = getComputedStyle(first).display.includes('flex') && !getComputedStyle(first).flexDirection.startsWith('column') ? first
        : first.children.length === 1 && getComputedStyle(first.firstElementChild).display.includes('flex') && !getComputedStyle(first.firstElementChild).flexDirection.startsWith('column') ? first.firstElementChild : null;
      const parts = row ? [...row.children].filter(shown) : [];
      const t = row && titleOf(row);
      if (!t || parts.length < 2) continue;
      const label = parts.find((p) => p.contains(t)), trail = parts.at(-1);
      if (!label || trail === label || getComputedStyle(row).flexWrap !== 'nowrap') continue;
      groups++;
      const w0 = box(trail).width, r0 = box(row).right, over0 = row.scrollWidth - row.clientWidth;
      const after = longer(t, () => ({ w: box(trail).width, out: Math.round(Math.max(box(trail).right, box(label).right) - r0), over: row.scrollWidth - row.clientWidth }));
      if (w0 - after.w > 2) out.push({ k: pathKey(trail), trail: { was: Math.round(w0), now: Math.round(after.w) } });
      else if (over0 <= 1 && (after.out > 2 || after.over > 2)) out.push({ k: pathKey(label), label: { out: Math.max(after.out, after.over) } });
    }
  }
}

export function snapshot() {
  const out = [];
  const body = document.body;
  const record = (el, k) => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    out.push({
      k, t: el.localName, x: round1(r.x), y: round1(r.y), w: round1(r.width), h: round1(r.height),
      sh: s.boxShadow, bg: toRgb(s.backgroundColor), fg: toRgb(s.color), fw: s.fontWeight, fs: s.fontSize, ls: s.letterSpacing,
      // how far its content runs past a box that clips (the larger-text reality reads it)
      cl: /hidden|clip/.test(`${s.overflowX} ${s.overflowY}`) ? Math.max(0, el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth) : 0,
      sm: s.getPropertyValue('-webkit-font-smoothing'), pos: s.position, gp: groundFrom(el.parentElement), own: [...el.childNodes].some((n) => n.nodeType === 3 && /\S/.test(n.nodeValue)),
    });
  };
  record(body, '');
  for (const el of body.querySelectorAll('*')) {
    if (el.closest('plumb-overlay') || (el.closest('svg') && el.localName !== 'svg') || ['script', 'style', 'noscript', 'template'].includes(el.localName)) continue;
    if (!el.getClientRects().length) continue;
    record(el, pathKey(el));
  }
  return out;
}

// Whether the stylesheets answer to the dark scheme at all (a page that doesn't has nothing to compare)
export function hasDarkStyles() {
  const walk = (rules) => { for (const r of rules) { if (r.media && /prefers-color-scheme:\s*dark/.test(r.media.mediaText)) return true; if (r.cssRules && walk(r.cssRules)) return true; } return false; };
  for (const sheet of document.styleSheets) { try { if (walk(sheet.cssRules)) return true; } catch {} }
  return false;
}

// Scroll containers a person scrolls with a finger: their own box scrolls, and its scrollbar takes no room
export function scrollers() {
  const out = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('plumb-overlay') || el === document.body) continue;
    const s = getComputedStyle(el);
    if (!/(auto|scroll)/.test(s.overflowY) || el.scrollHeight <= el.clientHeight + 4 || el.clientHeight < 48) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 80 || !el.getClientRects().length) continue;
    const mask = s.maskImage || s.webkitMaskImage || 'none';
    out.push({ k: pathKey(el), hasMask: mask !== 'none' });
  }
  return out;
}

// What the skeletons were while the page waited: each skeleton's container, its height and its rows
const SKELETON = '.animate-pulse, [data-skeleton], [class*="skeleton" i], [aria-busy="true"]';
const SPINNER = '[role="status"], .animate-spin, [data-spinner]';
export function skeletons() {
  const found = [...document.body.querySelectorAll(SKELETON)].filter((e) => !e.closest('plumb-overlay') && !e.matches(SPINNER) && e.getClientRects().length);
  const top = found.filter((e) => !found.some((o) => o !== e && o.contains(e)));
  const out = new Map();
  for (const e of top) {
    const host = e.matches('[aria-busy="true"]') ? e : e.parentElement;
    if (!host || host === document.body) continue;
    const k = pathKey(host);
    if (out.has(k)) continue;
    out.set(k, { at: k, h: round1(host.getBoundingClientRect().height), n: [...host.children].filter((c) => c.getClientRects().length).length });
  }
  return [...out.values()];
}
export function heightsAt(keysIn) {
  return keysIn.map((k) => { const el = fromKey(k); return { at: k, h: el ? round1(el.getBoundingClientRect().height) : null, n: el ? [...el.children].filter((c) => c.getClientRects().length).length : null }; });
}

// ── probes: what a gesture did ──────────────────────────────

// The elements a gesture may be tried on, by key. A control inside a form, a submit button, a link and a disabled
// control are never in the list: a probe presses buttons, it never submits, follows or sends anything.
export function candidates(scope) {
  const within = scope ? document.querySelector(scope) : null;
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('plumb-overlay, [inert], [hidden]'); };
  const safe = (el) => !el.closest('form') && !el.form && !el.closest('a[href]') && el.getAttribute('type') !== 'submit' && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
  const all = [...document.body.querySelectorAll('button, [role="button"]')].filter((e) => seen(e) && safe(e) && (!scope || (within && within.contains(e))));
  const keysOf = (list) => list.map(pathKey);
  return {
    presses: keysOf(all.filter((e) => !e.matches('[aria-pressed], [aria-expanded], [aria-haspopup], [role="tab"]'))),
    toggles: keysOf(all.filter((e) => e.matches('[aria-haspopup]:not([aria-haspopup="false"]), [aria-expanded], [aria-controls]'))),
    menus: keysOf(all.filter((e) => e.matches('[aria-haspopup="menu"], [aria-haspopup="true"]'))),
    tooltips: keysOf(all.filter((e) => e.matches('[data-state="closed"], [aria-describedby], [data-tooltip]') && !e.matches('[aria-haspopup], [aria-expanded]'))),
    // things that follow a finger: touch-action taken off the browser. A drawer from a library that ships its own give (Vaul) is not tried.
    drags: [...document.body.querySelectorAll('*')].filter((e) => seen(e) && !e.closest('[data-vaul-drawer], [data-vaul-handle]') && !e.matches('input, textarea, select, [role="slider"]') && /^(none|pan-x|pan-y)$/.test(getComputedStyle(e).touchAction)).map(pathKey),
  };
}

// gesture|place → what the gesture did there. A record may be put under two places (a surface and its trigger); the
// rule that reads it speaks on one of them.
const probes = new Map();
const tooltipKind = (r) => (r.t1 !== null && r.t1 < 200 ? 'quick' : r.t1 !== null && r.t1 > 1000 ? 'slow' : r.t2 !== null && r.t2 > 150 ? 'skip' : r.t3 !== null && r.t3 > 150 ? 'cool' : null);
export function probesIn(list) {
  probes.clear();
  const led = new Set();
  for (const { gesture, k, rec } of list) {
    // a delay is the provider's, not one trigger's: the first trigger with each kind of trouble speaks for them all
    if (gesture === 'tooltip') { const kind = tooltipKind(rec); if (kind && !led.has(kind)) { led.add(kind); rec.lead = kind; } }
    probes.set(`${gesture}|${k}`, rec);
  }
  resetKeys();
}
// the element a toggle's finding is drawn on: its surface when that is on the page at rest, else its trigger
const placed = (el, p) => pathKey(el) === (p.surface && fromKey(p.surface) ? p.surface : p.trigger);
const STEPS = [75, 100, 150, 200, 300, 500, 700, 1000];

// ── source: what the code says an element is ──────────────

// facts.source(el) → { component, library, role, props, handlers, provider? } from the server's structure index
// (`structure` in the session API), once craft-run.js has asked for it; null before, and in the live overlay until the
// reading brings it. Only the elements a rule would ask about are prepared: custom controls and tooltip triggers.
const sources = new Map(), known = new WeakMap();
export function sourcesIn(list) { sources.clear(); for (const { k, s } of list) sources.set(k, s); }
// the live overlay hands in what the server said about an element as its reading arrives (the Craft cache wants invalidating after)
export function setSource(el, s) { known.set(el, s); }
const NATIVE = 'button, a[href], input, select, textarea, summary, label, option, svg, img';
export function wantedSources() {
  const els = new Set();
  for (const [id] of probes) if (id.startsWith('tooltip|')) { const e = fromKey(id.slice(8)); if (e) els.add(e); }
  for (const e of document.body.querySelectorAll('*')) {
    if (els.size >= 80) break;
    if (e.closest('plumb-overlay') || e.matches(NATIVE) || !e.getClientRects().length || e.closest('svg')) continue;
    const s = getComputedStyle(e);
    const custom = e.getAttribute('role') === 'button' || (s.cursor === 'pointer' && e.parentElement && getComputedStyle(e.parentElement).cursor !== 'pointer') || /^(none|pan-x|pan-y)$/.test(s.touchAction);
    if (custom) els.add(e);
  }
  return [...els];
}

// ── rules ───────────────────────────────────────────────────

const isHighlight = (l) => l.inset && l.y >= 1 && l.rgb && oklab(l.rgb)[0] > 0.7 && l.rgb[3] <= 0.15;

// #54. In the dark scheme a shadow doesn't lift a surface: it needs a lighter surface or a light edge.
export const darkElevation = {
  id: 'craft/dark-elevation', family: 'craft', number: [54], owns: ['background', 'shadow'], once: 'ancestor', reads: ['style', 'other:dark'], pairs: ['dark'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const dark = facts.other('dark');
    const d = dark?.get(el);
    if (!d || dark.bodyL >= T.ground || d.pos === 'fixed') return [];
    const layers = layersOf(d.sh);
    const lifts = layers.filter((l) => !l.inset && l.blur >= T.blur && (l.rgb?.[3] ?? 1) >= T.alpha);
    const bg = d.bg;
    if (!lifts.length || !bg || bg[3] < 0.95 || layers.some(isHighlight)) return [];
    const lift = oklab(bg)[0] - oklab(d.gp)[0];
    if (lift > T.lift || /dark:inset-shadow/.test(classesOf(el))) return [];
    const blur = Math.max(...lifts.map((l) => l.blur));
    return [{
      ...say(this.id, { blur }),
      key: this.id, text: utility(el, 'shadow') ?? 'box-shadow', props: ['box-shadow', 'background-color'], value: d.sh, n: blur,
      evidence: { blur, lift: Math.round(lift * 1000) / 1000, surface: `rgb(${d.bg.slice(0, 3).join(', ')})`, ground: `rgb(${d.gp.slice(0, 3).join(', ')})` }, confidence: 0.86,
      suggest: { kind: 'class', from: '', to: 'dark:inset-shadow-xs dark:inset-shadow-white/10', why: 'a light top edge, since a shadow can’t show on dark' },
    }];
  },
};

// #44. Light text on a dark ground looks heavier than it is: the page takes the weight back, once. Medium and bold small
// text is measured and speaks as a note. Regular small text is the grey band: it may glow too, or may not (an eye
// decides, when asked: `judge`), so it is held below the floor and shown only if the judge said yes.
export const darkWeight = {
  id: 'craft/dark-weight', family: 'craft', number: [44], owns: ['font-weight'], once: 'ancestor', reads: ['style', 'text', 'other:dark'], pairs: ['dark'], judge: true,
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const dark = facts.other('dark');
    const d = dark?.get(el);
    if (!d || !facts.text(el)) return [];
    const test = (r, heavy) => {
      const fg = r.fg, ground = r.bg?.[3] > 0.5 ? r.bg : r.gp, w = parseInt(r.fw, 10) || 400;
      return r.own && fg && oklab(fg)[0] > T.ink && oklab(ground)[0] < T.ground && r.sm !== 'antialiased'
        && (heavy ? w >= T.weight && px(r.fs) < T.size : w < T.weight && px(r.fs) <= T.grey);
    };
    const heavy = test(d, true), grey = !heavy && test(d, false);
    if ((!heavy || !dark.first(this.id, el, (r) => test(r, true))) && !grey) return [];
    const s = facts.style(el);
    // the same weight and spacing in the light page: the dark scheme left the type alone
    if (s.fontWeight !== d.fw || s.letterSpacing !== d.ls || /dark:antialiased|dark:font-/.test(classesOf(el))) return [];
    return [{
      ...say(this.id, { weight: parseInt(d.fw, 10) || 400, size: px(d.fs) }),
      key: this.id, tier: T.tier, text: utility(el, 'font') ?? 'font-weight', props: ['font-weight'], value: d.fw, n: parseInt(d.fw, 10) || 400,
      evidence: { weight: d.fw, size: d.fs, ink: `rgb(${d.fg.slice(0, 3).join(', ')})`, words: (el.textContent ?? '').trim().slice(0, 40) }, confidence: heavy ? 0.82 : 0.7,
      suggest: { kind: 'advice', text: 'Add dark:antialiased to the page’s root, so light text keeps the weight you chose.' },
    }];
  },
};

// #77. A skeleton is the shape of what will land: the same height, the same number of rows.
export const skeletonMatch = {
  id: 'craft/skeleton-match', family: 'craft', number: [77], owns: ['size'], once: 'ancestor', reads: ['rect', 'other:held'], pairs: ['held'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const rec = facts.other('held')?.skeleton(el);
    if (!rec || rec.after.h === null) return [];
    const delta = rec.after.h - rec.before.h;
    // the container's own growth. A layout shift inside it can come from anything above it, so it is only evidence
    if (Math.abs(delta) <= T.height) return [];
    return [{
      ...say(this.id, { was: rec.before.h, now: rec.after.h, rows: rec.before.n, rowsNow: rec.after.n }),
      key: this.id, text: 'skeleton', props: ['height'], value: `${rec.before.h}px`, n: Math.abs(delta),
      evidence: { skeleton: rec.before.h, loaded: rec.after.h, rows: rec.before.n, rowsLoaded: rec.after.n, shift: Math.round(rec.shift * 1000) / 1000 }, confidence: 0.88,
      suggest: { kind: 'advice', text: `Make the skeleton ${Math.round(rec.after.h)}px tall${rec.after.n !== rec.before.n ? `, with ${rec.after.n} rows` : ''}, the size of what lands.` },
    }];
  },
};

// #75, the half that looks. A scroll container whose edges look the same however far it is scrolled has no cue that
// more is there. The still half (craft/scroll-cue in craft-rules.js) can ask `facts.other('scrolled').cue(el)`:
// true clears it, false confirms it. This rule speaks by itself only when the pair saw no cue.
export const scrollCueSeen = {
  id: 'craft/scroll-cue', family: 'craft', number: [75], owns: ['scroll'], once: 'ancestor', after: ['craft/scrollbar-gutter'], reads: ['style', 'other:scrolled'], pairs: ['scrolled'],
  check({ el, facts }, theme) {
    if (facts.other('scrolled')?.cue(el) !== false) return [];
    return [{
      ...say('craft/scroll-cue-seen', {}),
      key: this.id, text: utility(el, 'overflow-y') ?? 'overflow', props: ['overflow'], value: facts.style(el).overflowY, n: 1,
      evidence: { seen: 'edges identical at the top and at the end' }, confidence: 0.9,
      suggest: { kind: 'advice', text: 'Fade the edge that has more behind it: a mask on the container, or background-attachment: local shadows.' },
    }];
  },
};

// #68, measured. Open it and close it and read the animations: the exit is no quicker than the entrance. The same rule
// as the still half in craft-rules.js (the same facet): when both speak, the measured one is kept.
export const exitFasterProbe = {
  id: 'craft/exit-faster', family: 'craft', number: [68], owns: ['motion'], once: 'ancestor', reads: ['probe:toggle'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const p = facts.probe(el, 'toggle');
    if (!p || p.exit === null || p.enter < T.instant || !placed(el, p) || p.exit / p.enter <= T.measuredRatio) return [];
    const under = STEPS.filter((n) => n <= p.enter * T.ratio);
    const step = under.sort((a, b) => Math.abs(a - p.enter * T.want.ratio) - Math.abs(b - p.enter * T.want.ratio))[0];
    const to = step ? `data-[state=closed]:duration-${step}` : null;
    return [{
      ...say(this.id, { enter: Math.round(p.enter), exit: step ?? Math.round(p.enter * T.want.ratio) }),
      key: this.id, text: to ?? 'transition-duration', props: ['transition-duration'], value: `${Math.round(p.enter)}ms`, n: p.enter,
      evidence: { enter: Math.round(p.enter), exit: Math.round(p.exit), measured: true }, confidence: 0.92,
      suggest: to && p.surface && fromKey(p.surface) ? { kind: 'class', from: '', to, why: 'leaving is quicker than arriving' }
        : { kind: 'advice', text: `Close it in about ${Math.round(p.enter * T.want.ratio)}ms: a shorter duration on the closed state.` },
    }];
  },
};

// #64, measured. Close it 40% into its entrance: the motion must carry on from where it is. Keyframes cannot: the exit
// is a new animation that begins at its own first frame (a frame-to-frame jump can't tell that from a fast transition).
export const interruptibleProbe = {
  id: 'craft/interruptible', family: 'craft', number: [64], owns: ['motion'], once: 'ancestor', reads: ['probe:toggle'],
  check({ el, facts }, theme) {
    const p = facts.probe(el, 'toggle');
    if (!p?.restart || !placed(el, p)) return [];
    return [{
      ...say('craft/interruptible-probe', {}),
      key: this.id, text: 'animation', props: ['animation'], value: 'keyframes', n: 1,
      evidence: { restarted: true, opacityStep: Math.round(p.jump.opacity * 100) / 100, measured: true }, confidence: 0.92,
      suggest: { kind: 'advice', text: 'Drive open and closed with a transition on the state, so a close midway reverses from where it is.' },
    }];
  },
};

// #31, measured. Press it and read its style every frame: something changes within 100ms, or the press says nothing.
// Judged against the app, as its still half is: it speaks when the app's other controls do answer a press (two or more
// use an active: style), and says that style. A page that never answers a press is a page finding, not one button's.
export const pressFeedbackProbe = {
  id: 'craft/press-feedback', family: 'craft', number: [31], owns: ['motion'], once: 'ancestor', reads: ['probe:press'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const p = facts.probe(el, 'press');
    if (!p || (p.first !== null && p.first <= T.within)) return [];
    const counts = new Map();
    for (const e of facts.items ?? []) if (e.isConnected && e.matches('button, [role="button"]')) for (const c of classesOf(e).split(/\s+/)) if (c.startsWith('active:')) counts.set(c, (counts.get(c) ?? 0) + 1);
    const [idiom, uses] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!idiom || uses < T.idiom) return [];
    return [{
      ...say('craft/press-feedback-probe', { first: p.first === null ? null : Math.round(p.first) }),
      key: this.id, text: idiom, props: ['transform'], value: 'none', n: p.first ?? 0,
      evidence: { firstChangeMs: p.first === null ? null : Math.round(p.first), idiom, uses, measured: true }, confidence: 0.92,
      suggest: { kind: 'class', from: '', to: idiom, why: 'the press the rest of the app uses' },
    }];
  },
};

// #61. A menu opens on the press, not after the button comes back up.
export const menuPointerdown = {
  id: 'craft/menu-pointerdown', family: 'craft', number: [61], owns: ['interaction'], once: 'ancestor', reads: ['probe:menu-down'],
  check({ el, facts }, theme) {
    const p = facts.probe(el, 'menu-down');
    if (!p) return [];
    // open on the press, but a press-drag-release onto an item picked nothing: its items choose on click
    if (p.down && p.picks === false) {
      return [{
        ...say(this.id, { release: true }),
        key: `${this.id}@release`, text: 'menuitem', props: ['pointer-events'], value: 'click', n: 0,
        evidence: { openedOnPress: true, pickedOnRelease: false, measured: true }, confidence: 0.86,
        suggest: { kind: 'advice', text: 'Choose an item on pointerup over it too (Radix and Base UI do), so press, drag and release picks in one motion.' },
      }];
    }
    if (p.down) return [];
    return [{
      ...say(this.id, {}),
      key: this.id, text: 'menu', props: ['touch-action'], value: 'click', n: 0,
      evidence: { openedOnPress: false, measured: true }, confidence: 0.88,
      suggest: { kind: 'advice', text: 'Open it on pointerdown, as Radix’s DropdownMenu and Base UI’s Menu do, so a press-drag-release can pick an item.' },
    }];
  },
};

// #60. Tooltips wait a beat for the first, then none for the next.
export const tooltipDelay = {
  id: 'craft/tooltip-delay', family: 'craft', number: [60], owns: ['motion'], once: 'ancestor', reads: ['probe:tooltip', 'source'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const p = facts.probe(el, 'tooltip');
    if (!p?.lead) return [];
    const ms = { quick: p.t1, slow: p.t1, skip: p.t2, cool: p.t3 }[p.lead];
    // the provider's own prop is the fix, when the code says where the provider is
    const provider = facts.source(el)?.provider;
    const first = p.lead === 'quick' || p.lead === 'slow';
    const name = provider?.library === 'base-ui' ? (first ? 'delay' : null) : first ? 'delayDuration' : 'skipDelayDuration';
    const to = first ? T.want.first : T.want.skip;
    const from = name ? provider?.props?.[name] ?? null : null;
    const suggest = provider && name && from !== to
      ? { kind: 'prop', component: provider.component, name, from, to, why: first ? 'about half a second for the first' : 'no wait for the next, for a moment',
        text: `Set ${name}={${to}} on <${provider.component}>${from === null ? '' : ` (now ${from})`}.`, site: { file: provider.file, line: provider.line, column: provider.column, hash: provider.hash } }
      : { kind: 'advice', text: `On the tooltip provider: delayDuration={${T.want.first}} skipDelayDuration={${T.want.skip}}.` };
    return [{
      ...say(this.id, { kind: p.lead, ms: Math.round(ms) }),
      key: `${this.id}@${p.lead}`, text: 'tooltip', props: ['transition-delay'], value: `${Math.round(ms)}ms`, n: ms,
      evidence: { first: p.t1 === null ? null : Math.round(p.t1), next: p.t2 === null ? null : Math.round(p.t2), back: p.t3 === null ? null : Math.round(p.t3), measured: true }, confidence: 0.88,
      suggest,
    }];
  },
};

// #62. What a keyboard shortcut opens is there at once: no entrance on something used a hundred times a day.
export const paletteMotion = {
  id: 'craft/palette-motion', family: 'craft', number: [62], owns: ['motion'], once: 'ancestor', reads: ['probe:keys'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const p = facts.probe(el, 'keys');
    // judged on when the surface can be read, not on the last frame of its spring: a spring that settles at 500ms is
    // readable much sooner (MetalUI rc.10). Without a sampled reopen, the full length is all there is
    const ms = p?.ready ?? p?.enter;
    if (!p || ms < T.enter) return [];
    return [{
      ...say(this.id, { enter: Math.round(ms), combo: p.combo }),
      key: this.id, text: 'animate-in', props: ['animation'], value: `${Math.round(ms)}ms`, n: ms,
      // the surface is not on the page at rest: the probe read where its code lives while it was open
      evidence: { combo: p.combo, enter: Math.round(p.enter), ...(p.ready !== undefined ? { readable: Math.round(p.ready) } : {}), measured: true, ...(p.site ? { at: p.site } : {}) }, confidence: 0.88,
      suggest: { kind: 'advice', text: 'Open it with no entrance, or a fade under 80ms. Take animate-in off it.' },
    }];
  },
};

// #59. A submenu stays open while the pointer crosses the next item on its way to it.
export const submenuPath = {
  id: 'craft/submenu-path', family: 'craft', number: [59], owns: ['interaction'], once: 'ancestor', reads: ['probe:submenu'],
  check({ el, facts }, theme) {
    const p = facts.probe(el, 'submenu');
    if (!p?.lost) return [];
    return [{
      ...say(this.id, { crossed: p.crossed }),
      key: this.id, text: 'submenu', props: ['pointer-events'], value: 'closes', n: p.crossed,
      evidence: { crossed: p.crossed, lostAtStep: p.step, measured: true }, confidence: 0.88,
      suggest: { kind: 'advice', text: 'Use a menu with a safe triangle (Radix or Base UI), or give the submenu 300ms of grace before it closes.' },
    }];
  },
};

// #65. Dragged past its end, something gives: it moves less than the pointer and springs back, or it stops dead.
export const overdrag = {
  id: 'craft/overdrag', family: 'craft', number: [65], owns: ['transform'], once: 'ancestor', reads: ['probe:drag'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const p = facts.probe(el, 'drag');
    if (!p || (p.kind !== 'dead' && p.kind !== 'free')) return [];
    return [{
      ...say(this.id, { kind: p.kind }),
      key: this.id, tier: T.tier, text: 'touch-action', props: ['touch-action'], value: p.kind, n: p.past,
      evidence: { kind: p.kind, moved: p.moved, measured: true }, confidence: 0.82,
      suggest: { kind: 'advice', text: 'Past its limit, move it by a third of the pointer’s travel (x = limit + over × 0.3). Vaul and Motion’s dragElastic do this for you.' },
    }];
  },
};

// Whether the page says anything about the tap highlight where this element is (it is inherited): an inline style, or a
// rule of a style sheet whose selector reaches the element or one above it. A browser's own default can't be read
// (desktop Chromium reports transparent), so what is read is whether the page took the decision.
let TAP = null;
const tapRules = () => {
  if (TAP?.n === document.styleSheets.length) return TAP.list;
  const list = [];
  const walk = (rules) => { for (const r of rules) { if (r.style?.getPropertyValue('-webkit-tap-highlight-color')) list.push(r.selectorText); else if (r.cssRules) walk(r.cssRules); } };
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch {} }
  TAP = { n: document.styleSheets.length, list };
  return list;
};
const tapDecided = (el) => !!el.closest('[style*="tap-highlight"]') || tapRules().some((sel) => { try { return !!el.closest(sel); } catch { return false; } });

// #71. A control built from a div: phones flash it grey on a tap, and a drag on it also scrolls the page.
export const touchManipulation = {
  id: 'craft/touch-manipulation', family: 'craft', number: [71], owns: ['interaction'], once: 'ancestor', reads: ['style', 'source'],
  check({ el, facts }, theme) {
    if (el.matches(NATIVE)) return [];
    const source = facts.source(el);
    if (!source) return [];
    const s = facts.style(el);
    const press = el.getAttribute('role') === 'button' || source.handlers.some((h) => /^on(?:Click|PointerDown|PointerUp|MouseDown|MouseUp|TouchStart|TouchEnd)$/.test(h));
    const drag = source.handlers.some((h) => /^on(?:PointerMove|TouchMove|MouseMove|Drag)/.test(h)) && press;
    const clear = tapDecided(el);
    const loose = /^(?:auto|manipulation)$/.test(s.touchAction);
    if (!press || (clear && !(drag && loose))) return [];
    const missing = [];
    if (drag && loose) missing.push('touch-none');
    else if (!drag && s.touchAction === 'auto') missing.push('touch-manipulation');
    if (!clear) missing.push('[-webkit-tap-highlight-color:transparent]');
    return [{
      ...say(this.id, { drag: drag && loose }),
      key: this.id, text: utility(el, 'touch') ?? 'tap highlight', props: ['touch-action', '-webkit-tap-highlight-color'], value: s.touchAction, n: 1,
      evidence: { handlers: source.handlers, touchAction: s.touchAction, tapHighlight: clear ? 'decided' : 'left to the browser' }, confidence: 0.84,
      suggest: { kind: 'class', from: '', to: missing.join(' '), why: drag && loose ? 'the drag keeps the touch' : 'no grey flash, no tap delay' },
    }];
  },
};

// #66, the half that waits. A spinner that shows for a blink on a fast reply is worse than none.
export const spinnerTiming = {
  id: 'craft/spinner-timing', family: 'craft', number: [66], owns: ['motion'], once: 'ancestor', reads: ['other:held', 'probe:press'], pairs: ['held'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    // a press that starts a request: the spinner shows on the press itself, so it would flash on a fast reply
    const press = facts.probe(el, 'spinner-press');
    if (press && press.delay < T.press) return [{
      ...say(this.id, { ms: Math.round(press.delay), press: true }),
      key: `${this.id}@press`, text: 'spinner', props: ['animation'], value: `${Math.round(press.delay)}ms`, n: press.delay,
      evidence: { afterPressMs: Math.round(press.delay), measured: true }, confidence: 0.88,
      suggest: { kind: 'advice', text: 'Show it after 200ms, then keep it for at least 500ms (spin-delay: delay 200, minDuration 500).' },
    }];
    const rec = facts.other('held')?.spinner(el);
    if (!rec || rec.fast === null || rec.slow === null || rec.fast >= T.flash || rec.slow < T.slow) return [];
    return [{
      ...say(this.id, { ms: Math.round(rec.fast), flash: true }),
      key: `${this.id}@flash`, text: 'spinner', props: ['animation'], value: `${Math.round(rec.fast)}ms`, n: rec.fast,
      evidence: { shownMs: Math.round(rec.fast), slowMs: Math.round(rec.slow) }, confidence: 0.86,
      suggest: { kind: 'advice', text: 'Show it after 200ms, then keep it for at least 500ms (spin-delay: delay 200, minDuration 500).' },
    }];
  },
};

export const HEADLESS = {
  other: (condition) => pairs.get(condition) ?? null,
  probe: (el, gesture) => (probes.size ? probes.get(`${gesture}|${pathKey(el)}`) ?? null : null),
  source: (el) => known.get(el) ?? (sources.size ? sources.get(pathKey(el)) ?? null : null),
};

// A hint has to be readable where it opens. Seen by opening it: the tooltip probe hovers each trigger and reads where
// the tooltip landed. One that opens above a button at the top of the screen (a toolbar, a header) runs off the edge.
// (maybepratikk, 2026-11-23, docs/research/harvests/maybepratikk/tips.md; MDN position-try-fallbacks for the fix's
// ground, not opened.) The probe brings a trigger to the middle of the screen when it can, so this sees the triggers
// that stay near an edge: in a bar that is fixed or stuck, or at the very top or bottom of the page. Such a trigger
// never has room on that side, so the fix is to open on the other: written when the tooltip is placed with classes
// on its own line; said as the library's side option when a library places it; advice otherwise.
export const tooltipCut = {
  id: 'craft/tooltip-cut', family: 'craft', number: [], owns: ['placement'], once: 'ancestor', reads: ['probe:tooltip'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const p = facts.probe(el, 'tooltip');
    if (!p || !(p.cut > (T.over ?? 2)) || !p.side) return [];
    const other = { above: 'below', below: 'above', left: 'the right', right: 'the left' }[p.side];
    // a tooltip placed with classes: the class that puts it on that side, and the margin that keeps it off its trigger,
    // swapped for the opposite side. Written on the tooltip's own line, not on the trigger this finding is said on.
    const SIDE = { above: ['bottom-full', 'top-full', 'mb', 'mt'], below: ['top-full', 'bottom-full', 'mt', 'mb'], left: ['right-full', 'left-full', 'mr', 'ml'], right: ['left-full', 'right-full', 'ml', 'mr'] }[p.side];
    const words = String(p.tip?.cls ?? '').split(/\s+/).filter(Boolean);
    const placed = words.find((c) => c === SIDE[0]), gap = words.find((c) => new RegExp(`^${SIDE[2]}-`).test(c));
    const swap = placed && p.tip?.file ? { kind: 'class-at', from: [placed, gap].filter(Boolean).join(' '), to: [SIDE[1], gap?.replace(SIDE[2], SIDE[3])].filter(Boolean).join(' '),
      why: `opens ${other}, where there is room`, text: `On the tooltip: ${placed} becomes ${SIDE[1]}, so it opens ${other}.`, site: { file: p.tip.file, line: p.tip.line, column: p.tip.column } } : null;
    const lib = p.tip?.dataSide ? `Set side="${{ above: 'bottom', below: 'top', left: 'right', right: 'left' }[p.side]}" on the tooltip’s content, or let it avoid collisions.` : null;
    return [{
      ...say(this.id, { cut: p.cut, side: p.side }),
      key: this.id, text: 'tooltip', props: ['inset'], value: `${p.cut}px`, n: p.cut,
      evidence: { cut: p.cut, side: p.side }, confidence: 0.86,
      suggest: swap ?? { kind: 'advice', text: lib ?? `Open it ${other} when there is no room ${p.side}: your tooltip library’s flip option, or position-try-fallbacks where your browsers have it.` },
    }];
  },
};

// ── the larger-text reality (docs/briefs/realities.md): the same page opened with the person's default text size set
// to 24px instead of 16px, as someone who needs bigger text has it. Each element's size and box there is compared
// with the page as it is read. ──

// Text grows when the person makes it grow. Text whose size is written in pixels stays where it is when the default
// text size goes up: everything around it grows and it does not. (WCAG 1.4.4 Resize Text.) Read by opening the page
// with a larger default and comparing each line's size. The fix keeps today's size and writes it in rem.
export const textFixed = {
  id: 'craft/text-fixed', family: 'craft', number: [], owns: ['text-scale'], once: 'ancestor', reads: ['style', 'text', 'other:bigtext'], pairs: ['bigtext'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const b = facts.other('bigtext')?.get(el);
    if (!b || !el.textContent.trim()) return [];
    const base = px(facts.style(el).fontSize), grown = px(b.fs);
    // it moved at all: the size follows the person's setting (a clamp between rem ends grows less than the default
    // does, and is still theirs to grow). Found on a real app, 2026-11-26: clamp(2rem, 3.6vw, 3rem) read as fixed
    if (!base || grown >= base * (T.grow ?? 1.15) || grown > base + 0.5) return [];
    // said once, where the size is set: the element that carries the size class or style, or the first whose size
    // differs from its parent's. Its children only inherit it (found on a real app: every span in a tab said it again)
    const cls = [...el.classList].find((c) => /^!?text-\[(?:length:)?[^\]]*\d[^\]]*\]!?$/.test(c) && !/#|rgb|hsl|oklch|color:/.test(c)) ?? null;
    const written = cls ?? el.style.fontSize;
    const parent = el.parentElement;
    if (!written && parent && Math.abs(px(facts.style(parent).fontSize) - base) < 0.01) return [];
    // a size worked out from the window, a variable or its parent (vw, calc, em) is not written in pixels: the window
    // sizes are craft/type-viewport's, and a drawing scaled by a variable is a drawing. Where the rule is in a
    // stylesheet the unit can't be read, so a size that is not a whole or half pixel is taken as worked out (a guess)
    if (/vw|vh|vmin|vmax|cq|calc|var\(|clamp|min\(|max\(|em\b|%/.test(written.replace(/rem\b/g, '')) || Math.abs(base * 2 - Math.round(base * 2)) > 0.01) return [];
    const m = /^(!?)text-\[(\d*\.?\d+)px\](!?)$/.exec(cls ?? '');
    const rem = Math.round((base / 16) * 100000) / 100000;
    return [{
      ...say(this.id, { size: base }),
      key: this.id, text: cls ?? 'font-size', props: ['font-size'], value: `${base}px`, n: base,
      evidence: { size: base, atLargerText: grown, reality: 'larger text (24px default)' }, confidence: 0.86,
      // one habit, one note: a page that writes its small sizes in pixels does it everywhere, and a person wants to
      // hear it once and take one fix (found on a real app, 2026-11-26: 55 notes on five pages). craft-run.js merges them
      fold: 'page',
      // the same size today, written so it follows the person's setting; it can't be tried without opening the reality again
      suggest: m ? { kind: 'class', from: cls, to: `${m[1]}text-[${Math.round((Number(m[2]) / 16) * 100000) / 100000}rem]${m[3]}`, why: 'the same size today, and it grows with the person’s text size', sets: {} }
        : { kind: 'advice', text: `Write this size as ${rem}rem instead of ${base}px: the same today, and it grows with the person’s text size.` },
    }];
  },
};

// Bigger text needs room. A box that shows all its words today and cuts them off when the text is larger was sized
// for one text size. Read in the same reality: a box that clips, clean at the default and overflowing at the larger
// one. A box that scrolls is left alone (its words are still reachable), and so is one that clips already.
export const textClips = {
  id: 'craft/text-clips', family: 'craft', number: [], owns: ['text-room'], once: 'ancestor', reads: ['style', 'rect', 'other:bigtext'], pairs: ['bigtext'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const b = facts.other('bigtext')?.get(el);
    if (!b || !(b.cl > (T.over ?? 4)) || !el.textContent.trim()) return [];
    const s = facts.style(el);
    if (!/hidden|clip/.test(`${s.overflowX} ${s.overflowY}`)) return [];
    // a row that fades out at its edge is drawn to run off: more words there is what the fade is for (found on a real app, 2026-11-26)
    if ([s.maskImage, s.webkitMaskImage].some((m) => m && m !== 'none')) return [];
    // words cut on purpose (clamped to a set number of lines, or cut at an ellipsis) lose more at a larger text size.
    // WCAG 1.4.4 asks that resized text loses no content unless the whole of it is reachable another way: the words in
    // a title, a link in their card to the item's own page (cal.com's app cards, line-clamp-3 beside "Details"), or a
    // disclosure they sit in that opens their details (algorecall's curriculum rows: the question is the title of the
    // row's plate). A clamped name with none of these is lost (algorecall's achievement cards, 2026-11-29)
    if ((s.webkitLineClamp && s.webkitLineClamp !== 'none') || s.textOverflow === 'ellipsis') {
      let card = el; for (let d = 0; d < 3 && card.parentElement; d++) card = card.parentElement;
      if (el.title || el.closest('a[href], [aria-expanded][aria-controls]') || card.querySelector('a[href]')) return [];
    }
    // a strip slid behind a narrower window that clips it (a carousel's slides, most parked past the track's edges):
    // what it cuts at its own edge is already out of sight (cal.com's app slider, 2026-11-29)
    for (let p = el.parentElement, d = 0; p && d < 3; p = p.parentElement, d++) {
      const ps = facts.style(p);
      if (!/hidden|clip/.test(`${ps.overflowX} ${ps.overflowY}`)) continue;
      const r = facts.rect(el), q = facts.rect(p);
      if (r.width > q.width * 1.5 || r.height > q.height * 1.5) return [];
      break;
    }
    if (Math.max(el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth) > 1) return []; // cut off already: not this reality's doing
    return [{
      ...say(this.id, { over: Math.round(b.cl) }),
      key: this.id, text: utility(el, 'h') ?? utility(el, 'overflow') ?? 'overflow', props: ['overflow'], value: s.overflowY, n: Math.round(b.cl),
      evidence: { cutAtLargerText: Math.round(b.cl), reality: 'larger text (24px default)' }, confidence: 0.84,
      suggest: { kind: 'advice', text: 'Give it room to grow with its words: a least height instead of a set one, or let the line wrap.' },
    }];
  },
};

// ── the other-data reality (docs/briefs/realities.md): the page opened again, with longer words in one column of
// each table, as the next page of rows or the next customer has. ──

// A column stays where the eye left it. A table laid out by its contents gives each column the width today's rows
// ask for, so a longer name on the next page of rows pushes the amounts and the dates somewhere else, and a person
// scanning down a column loses it. (CSS Tables: with table-layout: fixed the widths do not depend on the cells'
// contents; MDN, table-layout.) Read by stretching one column of data and watching the others. Quiet when the others
// hold: a fixed layout, set widths, a cell that cuts its words, or one column given the slack on purpose.
export const columnsJump = {
  id: 'craft/columns-jump', family: 'craft', number: [], on: 'table', owns: ['table-layout'], once: 'ancestor', reads: ['style', 'rect', 'other:data'], pairs: ['data'],
  check({ el, facts }, theme) {
    const T = theme.spec(this.id);
    const d = facts.other('data')?.get(el);
    if (!d) return [];
    const s = facts.style(el);
    if (s.tableLayout === 'fixed') return [];
    // how far any other column moved or changed size
    const moved = Math.max(0, ...d.before.cols.map(([x, w], i) => (i === d.col ? 0 : Math.max(Math.abs(d.after.cols[i][0] - x), Math.abs(d.after.cols[i][1] - w)))));
    if (moved < (T.shift ?? 16)) return [];
    const cls = utility(el, 'table');
    const full = facts.rect(el).width >= (el.parentElement?.clientWidth ?? 0) - 2;
    const cell = el.tBodies[0]?.rows[0]?.cells[0];
    const oneLine = !!cell && /nowrap/.test(getComputedStyle(cell).whiteSpace), onTable = [...el.classList].find((c) => /^!?whitespace-nowrap!?$/.test(c)) ?? null;
    return [{
      ...say(this.id, { moved: Math.round(moved), name: d.name }),
      key: this.id, text: cls ?? 'table-layout', props: ['table-layout'], value: s.tableLayout, n: Math.round(moved),
      evidence: { moved: Math.round(moved), column: d.col + 1, grew: Math.round(d.after.wide - d.before.wide), reality: 'other data (one column’s words at twice their length)' }, confidence: 0.8,
      // the columns stop following their contents: it changes how the table is laid out today, so it is shown, not tried
      // columns that hold their width need words that can wrap: kept on one line, a longer name runs into the next
      // column (the dial showed our own fix moving the problem, 2026-11-26). The one-line class comes off the table
      // where it is written there, and is undone on the cells where it comes from elsewhere
      suggest: { kind: 'class', from: [cls === 'table-auto' ? cls : '', oneLine && onTable ? onTable : ''].filter(Boolean).join(' '),
        to: `${full ? 'table-fixed' : 'w-full table-fixed'}${oneLine && !onTable ? ' [&_td]:whitespace-normal' : ''}`,
        why: oneLine ? 'each column keeps its width, and a longer name wraps inside it' : 'each column keeps its width whatever the rows hold', sets: {}, moves: true },
    }];
  },
};

// A figure is one thing. An amount that fits its cell today and breaks onto a second line when the number is three
// digits longer reads as two numbers, and its row grows taller than the rows around it. Read in the other-data
// reality. The fix keeps the figure on one line; a table laid out by its contents then gives the column the room.
// (The ground is the reading itself: no outside source was opened for this one, so it is marked as ours.)
export const figureBreaks = {
  id: 'craft/figure-breaks', family: 'craft', number: [], on: 'td,th', owns: ['white-space'], once: 'ancestor', reads: ['style', 'rect', 'other:data'], pairs: ['data'],
  check({ el, facts }) {
    const d = facts.other('data')?.get(el)?.num;
    if (!d) return [];
    const s = facts.style(el);
    const held = /nowrap|pre\b/.test(s.whiteSpace), wide = utility(el, 'w');
    if (d.wraps && held && !(d.spill > 0)) return [];
    // the room the longer figure asks for with its padding kept, on the 4px grid so the project's own width step can
    // say it. It is settled once the figure no longer leaves the cell
    const side = /right|end/.test(s.textAlign) ? px(s.paddingLeft) : px(s.paddingRight);
    const need = Math.ceil((facts.rect(el).width + d.spill + side) / 4) * 4;
    const sized = /^w-\[\d+(?:\.\d+)?px\]$/.test(wide ?? '');
    if (!d.wraps && px(s.width) >= facts.rect(el).width + d.spill - 0.5) return [];
    if (d.wraps && held && px(s.width) >= facts.rect(el).width + d.spill - 0.5) return [];
    return [{
      ...say(this.id, { was: d.was, wraps: d.wraps }),
      key: this.id, text: utility(el, 'whitespace') ?? 'white-space', props: ['white-space'], value: s.whiteSpace, n: d.spill,
      evidence: { figure: d.was, wraps: d.wraps, runsOut: d.spill, reality: 'other data (three more digits in each figure)' }, confidence: 0.82,
      // a figure with no space in it can't break: it runs out of a column held at a set width. Where that width is a
      // class on the cell, it is made wide enough for the longer figure; it can't be tried without the reality again
      // one line alone would trade the break for a figure that runs out of a set-width column (the fix-and-undo run
      // found it still said after its fix, 2026-11-26): there it gets the room as well
      suggest: d.wraps && d.spill > 0 && sized ? { kind: 'class', from: wide, to: `w-[${need}px] whitespace-nowrap`, why: 'the figure stays on one line, with room for three more digits', sets: { whiteSpace: 'nowrap', width: `${need}px` } }
        : d.wraps ? { kind: 'class', from: '', to: 'whitespace-nowrap', why: 'the figure stays on one line however long it gets', sets: { whiteSpace: 'nowrap' } }
        : sized ? { kind: 'class', from: wide, to: `w-[${need}px]`, why: 'room for a figure three digits longer, with its padding kept', sets: { width: `${need}px` }, moves: true }
        : { kind: 'advice', text: `Give this column ${need}px, where it has ${Math.round(facts.rect(el).width)}px: room for a figure three digits longer with its padding kept.` },
    }];
  },
};

// Every row can be reached. A table inside a box with a set height that clips shows today's rows; with ten times as
// many, the rest are cut off and nothing scrolls to them. Read in the other-data reality. (CSS Overflow: content
// clipped by overflow: hidden gets no scrolling mechanism. Read from memory, not opened today.) The fix lets the box scroll.
export const rowsCut = {
  id: 'craft/rows-cut', family: 'craft', number: [], owns: ['overflow-y'], once: 'ancestor', reads: ['style', 'other:data'], pairs: ['data'],
  check({ el, facts }) {
    const d = facts.other('data')?.get(el)?.rows;
    if (!d || /auto|scroll/.test(facts.style(el).overflowY)) return []; // it scrolls: the rows are reachable
    return [{
      ...say(this.id, { cut: d.cut, to: d.to }),
      key: this.id, text: utility(el, 'overflow-y') ?? utility(el, 'overflow') ?? 'overflow', props: ['overflow-y'], value: facts.style(el).overflowY, n: d.cut,
      evidence: { cut: d.cut, rowsToday: d.from, rowsTried: d.to, reality: 'other data (ten times the rows)' }, confidence: 0.84,
      suggest: { kind: 'class', from: '', to: 'overflow-y-auto', why: 'the rows past the edge can be scrolled to', sets: { overflowY: 'auto' } },
    }];
  },
};

// Cards in a row end on one line. Their buttons or prices line up today because every title is as long as the
// others; one longer title pushes that card's last part down and the row goes ragged. Read in the other-data
// reality: one card's title at three times its length, the cards still equal in height, their last parts no longer
// level. (Ours: no outside source opened. The ground is the row itself, level before and ragged after.) The fix
// pins each card's last part to its bottom, written on the card.
export const footDrifts = {
  id: 'craft/foot-drifts', family: 'craft', number: [], owns: ['card-foot'], once: 'ancestor', reads: ['style', 'other:data'], pairs: ['data'],
  check({ el, facts }) {
    const d = facts.other('data')?.get(el)?.foot;
    if (!d) return [];
    const s = facts.style(el), column = s.display.includes('flex') && s.flexDirection.startsWith('column');
    const own = !column && el.lastElementChild && /^inline/.test(getComputedStyle(el.lastElementChild).display);
    return [{
      ...say(this.id, { drift: d.drift, cards: d.cards }),
      key: this.id, text: utility(el, 'flex') ?? 'display', props: ['display'], value: s.display, n: d.drift,
      evidence: { drift: d.drift, cards: d.cards, reality: 'other data (one card’s title at three times its length)' }, confidence: 0.8,
      // it changes how the card lays out its parts, so it is shown, not tried
      // a button or a link that is as wide as its words today stays that way: a column's parts stretch unless told not to
      // (the fix-and-undo run showed 52 boxes moving and the button going full width, 2026-11-26)
      suggest: { kind: 'class', from: '', to: `${column ? '' : 'flex flex-col '}[&>*:last-child]:mt-auto${own ? ' [&>*:last-child]:self-start' : ''}`, why: 'each card’s last part sits at its bottom, whatever the title’s length', sets: {}, moves: true },
    }];
  },
};

// The end of a row keeps its size. A badge, a price or a button beside a label gives up its own width when the label
// gets longer, so it wraps, clips or shrinks to nothing. Read in the other-data reality: the row's label at three
// times its length, and the trailing part narrower than it was. (CSS Flexible Box: flex-shrink defaults to 1, so
// every item gives up room. Written from memory, not opened today.) The fix stops it shrinking.
export const trailSqueezed = {
  id: 'craft/trail-squeezed', family: 'craft', number: [], owns: ['flex-shrink'], once: 'ancestor', reads: ['style', 'other:data'], pairs: ['data'],
  check({ el, facts }) {
    const d = facts.other('data')?.get(el)?.trail;
    if (!d || facts.style(el).flexShrink === '0') return [];
    return [{
      ...say(this.id, { was: d.was, now: d.now }),
      key: this.id, text: utility(el, 'shrink') ?? 'flex-shrink', props: ['flex-shrink'], value: facts.style(el).flexShrink, n: d.was - d.now,
      evidence: { was: d.was, withLongerLabel: d.now, reality: 'other data (the row’s label at three times its length)' }, confidence: 0.82,
      suggest: { kind: 'class', from: '', to: 'shrink-0', why: 'it keeps its width however long the label gets', sets: { flexShrink: '0' } },
    }];
  },
};

// A long label stays inside its row. A flex item will not get narrower than its longest word or its unbroken line,
// so a longer name pushes the row's end out of its box. Read in the other-data reality. (CSS Flexible Box: a flex
// item's automatic minimum size is its content's. Written from memory, not opened today.) The fix lets it shrink.
export const labelPushes = {
  id: 'craft/label-pushes', family: 'craft', number: [], owns: ['min-width'], once: 'ancestor', reads: ['style', 'other:data'], pairs: ['data'],
  check({ el, facts }) {
    const d = facts.other('data')?.get(el)?.label;
    if (!d || px(facts.style(el).minWidth) === 0 && facts.style(el).minWidth !== 'auto') return [];
    return [{
      ...say(this.id, { out: d.out }),
      key: this.id, text: utility(el, 'min-w') ?? 'min-width', props: ['min-width'], value: facts.style(el).minWidth, n: d.out,
      evidence: { runsOut: d.out, reality: 'other data (the row’s label at three times its length)' }, confidence: 0.8,
      suggest: { kind: 'class', from: '', to: 'min-w-0 truncate', why: 'the label gives up room, and shows it was cut, before the row’s end is pushed out', sets: { minWidth: '0px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
    }];
  },
};

// Focus that shows nothing (WCAG 2.4.7; docs/research/focus-walk-batch.md). Found by the runner, not here: it walks the
// page with the Tab key and photographs each place focused and unfocused (src/craft-focus.ts), which no read of a still
// page can do. Defined here so the check is listed, tuned and named like the others; it never speaks from a still read.
export const focusUnseen = {
  id: 'craft/focus-unseen', family: 'craft', number: [], owns: ['focus-indicator'], reads: ['walk:keyboard'],
  check() { return []; },
};

export const RUN_RULES = [tooltipCut, focusUnseen, textFixed, textClips, columnsJump, figureBreaks, rowsCut, footDrifts, trailSqueezed, labelPushes, darkElevation, darkWeight, skeletonMatch, scrollCueSeen, spinnerTiming, exitFasterProbe, interruptibleProbe, pressFeedbackProbe, menuPointerdown, tooltipDelay, paletteMotion, submenuPath, overdrag, touchManipulation];

// the pairs the loaded rules ask for
export const PAIRS = [...new Set(RUN_RULES.flatMap((r) => r.pairs ?? []))];
