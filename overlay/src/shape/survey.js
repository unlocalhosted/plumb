// The readings of section 21, taken in one go and given back as plain data (docs/briefs/shape-engine.md). Runs in
// the page: it reads what is drawn, groups it, and works out the page's recipe and what misses it. The view (see.js)
// does the same step by step to draw it; this is the same work for a caller that only wants the answer, such as
// `shape.mjs` on the command line. Nothing here is a judgement the other files do not make.
//
//   survey(win, site) → {
//     width, things           the window's width, and how many drawn things were read
//     groups                  { breaks, sure, twoWays } of the page grouped by chance (group.js)
//     recipe                  { lines: { start, middle, end, on }, columns, unit, steps, type, shapes } (chance.js)
//   survey(win, site, { live })  `live`: also put the page's own elements on each edge and size miss (`els`), for
//                             the overlay to move; a reading with them cannot be sent out of the page
//     misses                  { edges, spaces, sizes, shapes, copies } each a list, most telling first. An edge or a
//                             size carries `code`: the declaration that puts it right, or that none was found
//                             (code.js). Each carries
//                             `adds`: the bits it adds to describing the page (section 21.23), the one scale every
//                             kind is on; `saved`, where it has one, is the evidence that it is a slip. Each says where it
//                             is: `at` the thing's box on the page, `among` the box round the row, column or set
//     copies                  how many copies each set of things built the same way has (copies.js)
//     looks                   { things, told, bits, sets, ways } how things are drawn against what they do (maps.js)
//     crossings               groups that cut across what the page built together
//     mend                    { before, after, moves, bound } the edge and space misses put right together (mend.js)
//     marks, answers          list numbers off the text's line; things that answer the pointer and do nothing
//     shape                   { tree, units, texts } for setting this reading against another (change.js)
//   }

import { read, pieces, bullets, answers, faces, likeOf } from './read.js';
import { settle, grow, places, sided, boxOf, RATIO } from './seen.js';
import { aligned, shared, levels, stepped, unit, columns, drifted, shaped, weigh, scale, base, HALF, SAME, WEBER } from './chance.js';
import { unsaid } from './maps.js';
import { copies } from './copies.js';
import { mend } from './mend.js';
import { busy } from './busy.js';
import { explain, declaredBy } from './code.js';
import { roles, folds, odds, jnds, rgb } from './roles.js';
import { hierarchy } from './hierarchy.js';
import { rowsOff } from './rows.js';
import { drift } from './drift.js';
import { hiddenRows, withHidden } from './alike.js';

// The page's own design system, as far as its root declares it: the custom properties on :root that name a colour of
// text or a size of text for a job (`--color-muted`, `--text-caption`). A framework's own scale (Tailwind's
// `--color-gray-500`, `--text-sm`) is the framework's, not the page's, and so is a colour named for a surface or an
// edge (a ground, a border, a ring): those are not text. A colour is read as #rrggbb from hex, rgb() or oklch()/oklab()
// (Ottosson's inverse matrices, the other way from roles.js's `oklab`); a size from px, rem or em; a weight from a
// number (`--font-weight-label: 500`), where a weight named for how heavy it is (Tailwind's `--font-weight-medium`) is
// the framework's.
const SCALE = /^--(?:color-)?[a-z]+-(?:50|[1-9]00|950)$/, LIBRARY_SIZE = /^--text-(?:xs|sm|base|lg|[2-9]?xl)$/;
const LIBRARY_WEIGHT = /^--(?:font-)?weight-(?:thin|hairline|extralight|ultralight|light|normal|regular|book|medium|semibold|demibold|bold|extrabold|ultrabold|black|heavy|\d+)$/;
const EDGE = /border|ring|line|outline|divider|separator|shadow|(?:^|-)bg|background|surface|ground|sunken|overlay|input|fill|track|chart|scrollbar|selection|white|black|transparent|current/;
const hex2 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
const gamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function colourOf(v) {
  v = v.trim();
  if (/^#[0-9a-f]{3}$|^#[0-9a-f]{6}$/i.test(v)) { const c = rgb(v); return `#${c.slice(0, 3).map(hex2).join('')}`; }
  let m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/i.exec(v);
  if (m) return m[4] && parseFloat(m[4]) < (m[4].endsWith('%') ? 100 : 1) ? null : `#${[m[1], m[2], m[3]].map((x) => hex2(Number(x) / 255)).join('')}`;
  m = /^ok(lch|lab)\(\s*([\d.]+)(%?)\s+(-?[\d.]+)\s+(-?[\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+%?))?\s*\)$/i.exec(v);
  if (!m || (m[6] && parseFloat(m[6]) < (m[6].endsWith('%') ? 100 : 1))) return null;
  const L = Number(m[2]) / (m[3] ? 100 : 1), [a, b] = m[1].toLowerCase() === 'lch' ? [Number(m[4]) * Math.cos((Number(m[5]) * Math.PI) / 180), Number(m[4]) * Math.sin((Number(m[5]) * Math.PI) / 180)] : [Number(m[4]), Number(m[5])];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s].map((c) => hex2(gamma(c))).join('')}`;
}
// A corner the page declares for a job (`--radius-control: 8px`), where a framework's scale (`--radius-lg`) is the
// framework's, read the same way.
const LIBRARY_RADIUS = /^--radius-(?:none|xs|sm|md|lg|[2-9]?xl|full|\d+)$/;
function declared(win) {
  const s = win.getComputedStyle(win.document.documentElement), root = parseFloat(s.fontSize) || 16, inks = [], sizes = [], weights = [], corners = [];
  for (let k = 0; k < s.length; k++) {
    const name = s[k]; if (!name.startsWith('--') || name.startsWith('--tw-') || name.includes('--', 2)) continue;
    const v = s.getPropertyValue(name).trim();
    if (/^--(?:radius|rounded|corner)-/.test(name)) { const m = /^([\d.]+)(px|rem)$/.exec(v); if (m && !LIBRARY_RADIUS.test(name)) corners.push({ name, px: Number(m[1]) * (m[2] === 'px' ? 1 : root) }); continue; }
    if (/^--(?:text|font-size|fs)-/.test(name) && !LIBRARY_SIZE.test(name)) { const m = /^([\d.]+)(px|rem|em)$/.exec(v); if (m) sizes.push({ name, px: Number(m[1]) * (m[2] === 'px' ? 1 : root) }); continue; }
    if (/^--(?:font-)?weight-/.test(name)) { if (!LIBRARY_WEIGHT.test(name) && /^\d{3}$/.test(v)) weights.push({ name, weight: Number(v) }); continue; }
    if (SCALE.test(name) || EDGE.test(name.slice(2))) continue;
    // Every other colour it declares may be ink. Which are is the page's own answer: a token is given to a look only
    // where the look's text is drawn in it (within one JND, below), so a declared colour is a colour of text when text
    // on the page is drawn in it, and a ground, a tint or a hairline no text is drawn in is never matched. (It was a
    // contrast of 2:1 against the ground, which no standard gives: WCAG's lowest bar is 3:1.)
    const hex = colourOf(v); if (hex) inks.push({ name, hex });
  }
  return { inks, sizes, weights, corners };
}

// Running text that opens what a heading heads (a lede): the nearest drawn element before it, at its own level or
// the first above it that has one, is a heading or ends in one. A lede set larger than the body is the page's voice,
// not a paragraph drawn too large (roles.js `folds`).
const HEADING = 'h1, h2, h3, h4, h5, h6, [role="heading"]';
function ledes(el) {
  for (let e = el, n = 0; e && e.localName !== 'body' && n < 4; e = e.parentElement, n++) {
    let p = e.previousElementSibling; while (p && !p.getClientRects().length) p = p.previousElementSibling;
    if (!p) continue;
    // down its last drawn child with words, to the heading it ends in
    let x = p;
    for (let d = 0; d < 8 && !x.matches(HEADING); d++) { const kids = [...x.children].filter((c) => c.getClientRects().length && (c.textContent ?? '').trim()); if (!kids.length) break; x = kids[kids.length - 1]; }
    return x.matches(HEADING);
  }
  return false;
}

const unitsIn = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); for (const c of n.children ?? []) unitsIn(c, out); return out; };
const tenth = (v) => Math.round(v * 10) / 10;
// where a thing is on the page, and the smallest box round several: what a caller needs to point at a reading
const spot = (b) => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
const round = (bs) => { const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)); return spot({ x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y }); };

export function survey(win, site, { live = false } = {}) {
  const got = read(win); got.units = settle(got.units);
  const tree = grow(got.units), tree2 = grow(got.units, 'chance'), found = pieces(win, site, got);
  // the words as they are drawn, for saying a thing: a line break inside a heading is a space to a reader, and
  // `textContent` has none. (`texts` below stays as written: it is how a block is known again at another width,
  // and what is drawn changes with the width.)
  const drawnWords = (el) => (el.innerText ?? el.textContent ?? '');
  // (a thing past a strip's edge, read for copies only, is numbered after the seen units: alike.js `hiddenRows`)
  const elAt = (i) => (i < got.units.length ? got.els[i] : got.past?.els[i - got.units.length])?.el;
  const said = (i) => (elAt(i) ? drawnWords(elAt(i)) : '').trim().replace(/\s+/g, ' ').slice(0, 40) || `a ${(got.units[i] ?? got.past?.units[i - got.units.length])?.kind ?? 'thing'}`;
  const words = (n) => { const u = unitsIn(n).find((i) => (got.units[i] ?? got.past?.units[i - got.units.length])?.kind === 'text'); return u === undefined ? 'a picture or a box' : said(u); };
  // where each piece sits, as the view sets it: the block of text it is part of, and that block's place
  const blocks = new Map(), where = places(tree, got.units);
  got.units.forEach((u, i) => { if (u.kind === 'text') blocks.set(got.els[i].el, i); });
  found.rows.forEach((row, i) => {
    if (row.kind === 'box') { const at = where.get(row.unit); if (at) Object.assign(row, at); return; }
    let e = found.els[i].el; while (e && !blocks.has(e)) e = e.parentElement;
    const at = e && where.get(blocks.get(e)); if (at) Object.assign(row, { unit: blocks.get(e), scope: at.scope, row: at.row, group: at.group, cousin: at.cousin });
  });

  // what sits inside a picture of an interface is not the page's own (section 21.26): its pieces are left out of
  // the sizes and the looks, as its units are left out of the lines and steps
  found.rows.forEach((row, i) => { if (got.shownIn(found.els[i].el)) row.shown = true; });

  // For a caller that lives in the page (`live`): the elements of a thing, outermost only, so it can be moved as one.
  // They are not data and never leave the page.
  const elsOf = (node) => { const all = unitsIn(node).map((i) => { const n = got.els[i].el; return n.nodeType === 1 ? n : n.parentElement; }).filter(Boolean); return all.filter((e) => !all.some((o) => o !== e && o.contains(e))); };

  // the recipe
  const sides = sided(tree, got.units, faces(win, got));
  const drawn = got.units.map((u, i) => ({ u, i })).filter(({ u }) => u.kind !== 'line' && u.w >= 3 && u.h >= 3 && !u.turned);
  const down = ['start', 'middle', 'end'].flatMap((type) => shared(drawn.map(({ u }) => (type === 'start' ? u.x : type === 'middle' ? u.x + u.w / 2 : u.x + u.w)), win.innerWidth).map((l) => ({ type, at: l.at, members: l.members })));
  const solid = (n) => n.type === 'box' || (n.type === 'unit' && ['box', 'picture'].includes(got.units[n.unit].kind));
  const hard = sides.flatMap((r) => r.gaps.filter((g, k) => g > HALF && solid(r.items[k]) && solid(r.items[k + 1])));
  // the steps the page keeps, by direction: a space across a row and a space down a column are never laid side
  // by side, so one list of both shows near-twins that nobody can see (37px across and 38.5px down, on one page)
  const stepsOf = (axis) => { const v = sides.filter((r) => r.axis === axis).flatMap((r) => r.gaps).filter((g) => g > HALF); return levels(v, 2 * HALF).sort((a, b) => a.at - b.at).map((s) => [tenth(s.at), s.members.length]); };
  const sized = found.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === 'text' && r.size && r.role !== 'part' && !r.shown && !got.units[r.unit]?.turned), sizes = sized.map(({ r }) => r.size);
  const byAt = (a, b) => a.at - b.at, type = levels(sizes, 0.05).sort(byAt), beat = unit(hard, 0.25);
  const cols = columns(down.filter((l) => l.type === 'start').map((l) => l.at), down.filter((l) => l.type === 'end').map((l) => l.at), drawn.map(({ u }) => ({ x: u.x, w: u.w })));
  // the shapes of its pictures: whole ones, upright, and large enough that a pixel of rounding is under one part in sixty
  const pics = drawn.filter(({ u }) => u.kind === 'picture' && Math.min(u.w, u.h) >= 60 && !Object.values(u.cut ?? {}).some((c) => c > 0.5)), forms = shaped(pics.map(({ u }) => u));
  const edges = aligned(sides), steps = stepped(sides), mended = mend(tree, got.units, faces(win, got));
  const drawnAs = new Map(); found.rows.forEach((r) => { if (r.kind === 'text' && r.unit >= 0 && !drawnAs.has(r.unit)) drawnAs.set(r.unit, r); });
  const lookCount = new Map(); for (const r of found.rows) if (r.kind === 'text') lookCount.set(r.look, (lookCount.get(r.look) ?? 0) + 1);
  // Copies are found with the pictures the page builds out of HTML left in: a row with an icon made of parts is
  // still a copy of the next row. What is off inside such a picture is not said (section 21.26).
  const open = got.shown.length > 0, every = open ? got.units.map((u) => (u.upright ? { ...u, turned: false } : u)) : got.units;
  // a copy that is the link to the page you are on is drawn apart on purpose: it is the picked one, never drift
  // Copies past the edge of a marquee, a carousel or a row that scrolls are copies too (alike.js `hiddenRows`): each
  // such strip is read again as its whole row, and its sets stand for the part of them in view. They count for the
  // component and its drift, never for what is judged as seen.
  const hid = hiddenRows(win, site, got), lookAt = (i) => (i < got.units.length ? drawnAs.get(i)?.look : hid.lookOf[i - got.units.length] ?? undefined);
  const chosenAt = (i) => drawnAs.get(i)?.role === 'here' || !!drawnAs.get(i)?.section;
  const seenSame = copies(tree2, every, boxOf, (i) => drawnAs.get(i)?.look, (look) => lookCount.get(look) ?? 0, chosenAt, win.innerHeight);
  const same = withHidden(seenSame, (hid?.trees ?? []).map((t) => copies(t, hid.units, boxOf, lookAt, (look) => lookCount.get(look) ?? 0, chosenAt, win.innerHeight)), got.units.length);
  same.strays = same.strays.filter((c) => !c.at.some((n) => unitsIn(n).some((i) => got.units[i]?.shown)));

  // how sure the page's groups are
  let breaks = 0, sure = 0, twoWays = 0;
  const count = (n) => { const h = n.type === 'box' ? n.how : n; if (h?.type === 'groups' && h.sure != null) { breaks++; if (h.sure >= 0.95) sure++; else if (h.sure > 0.3 && h.sure < 0.7) twoWays++; } (n.children ?? []).forEach(count); };
  count(tree2);

  // groups that cut across what the page built together (the closest groups, against the smallest element each crosses)
  const els = got.els.map((e) => e.el), isDrawn = got.units.map((u) => u.kind !== 'line'), close = [], held = new Map(), crossings = [];
  const closest = (n, s) => { const h = n.type === 'box' ? n.how : n; if (n.type !== 'unit' && n.type !== 'box' && n.type !== 'pile' && (n.children ?? []).every((c) => c.type === 'unit')) { const us = unitsIn(n); if (us.length >= 2) close.push({ n, us: new Set(us), sure: s }); } (n.children ?? []).forEach((c) => closest(c, h?.sure ?? null)); };
  closest(tree2, null);
  els.forEach((e, i) => { if (!isDrawn[i]) return; for (let a = e.parentElement; a && a !== win.document.body; a = a.parentElement) (held.get(a) ?? held.set(a, new Set()).get(a)).add(i); });
  for (const g of close) {
    let best = null;
    for (const [el, us] of held) { if (us.size < 2) continue; let both = 0; for (const i of g.us) if (us.has(i)) both++; if (!both || both === g.us.size || both === us.size) continue; if (!best || us.size < best.us.size) best = { el, us }; }
    if (best) crossings.push({ drawn: [...g.us].map(said), builtWith: [...best.us].filter((i) => !g.us.has(i)).slice(0, 3).map(said), sure: g.sure });
  }

  const onPage = (el) => { const r = el.getBoundingClientRect(); return { x: r.x + win.scrollX, y: r.y + win.scrollY, w: r.width, h: r.height }; };
  // what each unit does: a thing that can be pressed anywhere in it counts as that
  // (a link to the section the page sits in counts as the current item, as the link to the page itself does)
  const doing = new Map(); for (const r of found.rows) if (r.unit >= 0 && r.role && r.role !== 'part' && (!doing.has(r.unit) || doing.get(r.unit) === 'plain')) doing.set(r.unit, r.section ? 'here' : r.role);
  // How busy a page is counts everything the eye takes in, so it opens the pictures of interfaces that the judging
  // leaves shut: the same rows and columns, with those things back in.
  const sidesAll = open ? sided(tree, every, faces(win, got)) : sides, linesAll = open ? aligned(sidesAll).lines : edges.lines;
  // every copy after the first of its set is written by the first: the units inside it, each with its copy's name
  // (how busy the page is goes by what is seen: the copies in view only)
  const copyOf = new Map(); seenSame.sets.forEach((set, k) => set.nodes.slice(1).forEach((node, c) => { for (const u of unitsIn(node)) if (!copyOf.has(u)) copyOf.set(u, `${k}:${c}`); }));
  const rawSteps = (axis) => { const v = sides.filter((r) => r.axis === axis).flatMap((r) => r.gaps).filter((g) => g > HALF); return levels(v, 2 * HALF).map((st) => st.at); };
  const looks = unsaid(found.rows.map((r) => (r.shown ? { ...r, look: '' } : r))), EDGE = { y: { start: 'left edge', middle: 'middle', end: 'right edge' }, x: { start: 'top', middle: 'middle', end: 'bottom' } };
  // The roles text plays, from how it is drawn, what it does and what the markup says it is (section 24)
  const textRows = found.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === 'text' && r.role !== 'part' && r.role !== 'here' && !r.shown && !got.units[r.unit]?.turned);
  // the menu a link sits in: the nearest element round it that holds another link or control (a nav's list, a
  // footer's, a card's own links), so the links of one menu are judged together (roles.js `levelFolds`)
  const PRESS = 'a[href], button, [role="button"], [role="link"], [role="tab"], [role="menuitem"]', menus = new Map(), holding = new Map();
  const menuOf = (el) => { for (let a = (el.closest?.(PRESS) ?? el).parentElement; a && a !== win.document.body; a = a.parentElement) { if (!holding.has(a)) holding.set(a, a.querySelectorAll(PRESS).length); if (holding.get(a) >= 2) { if (!menus.has(a)) menus.set(a, menus.size); return menus.get(a); } } return null; };
  const textUnits = got.units.filter((u) => u.kind === 'text'), holds = (b) => textUnits.filter((u) => u.x + u.w / 2 >= b.x && u.x + u.w / 2 <= b.x + b.w && u.y + u.h / 2 >= b.y && u.y + u.h / 2 <= b.y + b.h).length;
  const boxRows = found.rows.filter((r) => r.kind === 'box' && r.role !== 'part' && !r.shown && r.unit >= 0 && !got.units[r.unit]?.turned);
  const boxIdx = found.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === 'box' && r.role !== 'part' && !r.shown && r.unit >= 0 && !got.units[r.unit]?.turned);
  // the pictures the page shows as its own (not inside a picture of an interface), with their corners: a picture
  // clipped round by the box that holds it is round
  const picUnits = got.units.map((u, i) => ({ u, i })).filter(({ u }) => u.kind === 'picture' && !u.turned && u.w >= 3 && u.h >= 3);
  const roundOf = (el, u) => { for (let e = el, n = 0; e && n < 3; e = e.parentElement, n++) { const s = win.getComputedStyle(e); if (parseFloat(s.borderTopLeftRadius) >= Math.min(u.w, u.h) / 2 - 1) return true; if (n && s.overflow === 'visible') break; } return false; };
  const picRows = picUnits.map(({ u, i }) => { const el = got.els[i].el; return { i, w: u.w, h: u.h, round: roundOf(el, u), press: !!el.closest?.('a[href], button, [role="button"]') }; });
  const picLook = new Map(picRows.map((p) => [p.i, `pic|${Math.round(p.w)}x${Math.round(p.h)}|${p.round ? 'round' : ''}`]));
  const played = roles(textRows.map(({ r, i }) => ({ look: r.look, role: r.role, level: r.level, size: r.size, weight: r.weight, leading: r.leading, tracking: r.tracking, lines: r.lines, ground: r.ground, contrast: r.contrast, inactive: r.inactive, chosen: r.chosen, inline: r.inline, heads: r.heads, lede: ledes(found.els[i].el), brand: r.brand, pill: r.pill, menu: ['page', 'jump', 'leaves'].includes(r.role) ? menuOf(found.els[i].el) : null, text: r.text, words: (found.els[i].el.textContent ?? '').trim().split(/\s+/).filter(Boolean).length, at: spot(onPage(found.els[i].el)) })),
    boxRows.map((r) => ({ look: r.look, role: r.role, field: r.field, chosen: r.chosen, choice: r.choice, inner: holds(got.units[r.unit]), words: r.words })), picRows);
  // the page's own ground: the colour behind everything, from the body or the document, white when neither paints
  // the looks drawn with one of the page's own tokens, so the tidier sheet keeps the levels the page declares
  // (roles.js `levelFolds`): a colour within one JND of a token's on the look's ground, a size within a hundredth of a pixel
  const ground = (() => { for (const el of [win.document.body, win.document.documentElement]) { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(win.getComputedStyle(el).backgroundColor); if (m && (m[4] == null || Number(m[4]) >= 0.5)) return `#${[m[1], m[2], m[3]].map((v) => Math.round(Number(v)).toString(16).padStart(2, '0')).join('')}`; } return '#ffffff'; })();
  const system = declared(win);
  for (const r of played.roles) for (const l of r.kind === 'box' || r.kind === 'picture' ? [] : r.looks ?? []) {
    const p = (l.look ?? '').split('|'), ink = system.inks.find((t) => (jnds(p[3], t.hex, l.ground ?? ground) ?? Infinity) < 1), size = system.sizes.find((t) => Math.abs(t.px - l.size) < 0.01), weight = system.weights.find((t) => t.weight === l.weight);
    if (ink) l.inkToken = ink.name; if (size) l.sizeToken = size.name; if (weight) l.weightToken = weight.name;
  }
  // the ground a box is laid on (the one most of its kind sit on), so a surface is never folded into the one under it (story.js `drift`)
  for (const r of played.roles) for (const l of r.kind === 'box' ? r.looks ?? [] : []) l.ground ??= [...boxRows.filter((x) => x.look === l.look).reduce((m, x) => m.set(x.ground, (m.get(x.ground) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0]?.[0];
  // a box's corner the page declares for a job, so a fold of corners knows which corner is the page's own
  for (const r of played.roles) for (const l of r.kind === 'box' ? r.looks ?? [] : []) { const c = parseFloat((l.look ?? '').split('|')[3]), t = system.corners.find((x) => Math.abs(x.px - c) < 0.01); if (t) l.cornerToken = t.name; }
  // Each fold of the tidier sheet, asked of the page's code (section 35): for every part of the look that changes,
  // the CSS property, its value now and in the style it would take, and the rule that writes it now (code.js).
  // A fold of boxes changes only the parts roles.js names (`parts`: 1 fill, 2 outline colour, 3 corner); a box's
  // shadow, and whether it is filled or outlined, are never changed by one. A fold of text that takes some parts of a
  // look the page draws nowhere whole (roles.js `levelFolds`) changes only those `parts` (1 size, 2 weight, 3 colour),
  // read off its `model`.
  // how good a name a value is written with: 2 the project's own token, 1 a class or token of the framework's scale, 0 a
  // value written by hand in a class. A rule that is not a class says nothing here and counts as named
  const FRAME = /^--(?:tw-.*|(?:font-)?weight-.*|(?:text|radius|shadow|spacing|leading|tracking|font)-(?:xs|sm|md|base|lg|[2-9]?xl|full|none|sans|serif|mono|tight|normal|wide|loose)|spacing|(?:color-)?(?:white|black|transparent))$/;
  const rankOf = (w) => { const token = /var\((--[\w-]+)/.exec(w.value ?? '')?.[1]; if (token) return FRAME.test(token) || SCALE.test(token) ? 1 : 2; return w.cls && /\[.*\]$/.test(w.cls) ? 0 : 1; };
  const inCode = (f) => {
    const rows = f.kind === 'box' ? boxIdx : textRows, at = (look) => rows.find(({ r }) => r.look === look), mine = at(f.from), theirs = at(f.model ?? f.to); if (!mine || !theirs) return null;
    const el = found.els[mine.i].el, model = found.els[theirs.i].el, a = win.getComputedStyle(el), b = win.getComputedStyle(model);
    const CSS = f.kind === 'box' ? [null, 'background-color', 'border-color', 'border-radius'] : ['font-family', 'font-size', 'font-weight', 'color', 'text-decoration-line', 'text-transform', 'font-style'];
    const p = f.from.split('|'), q = f.to.split('|'), changed = (j) => (f.kind === 'box' || f.parts ? (f.parts ?? []).includes(j) : p[j] !== q[j]);
    // a value set nowhere on the element itself is handed down: the nearest element round it whose rule sets it (a
    // box's fill, outline and corners are its own: nothing hands them down)
    const source = (property) => { for (let e = el, n = 0; e && e !== win.document.documentElement && n < (f.kind === 'box' ? 1 : 12); e = e.parentElement, n++) { const w = declaredBy(win, e, property); if (w) return e === el ? w : { ...w, from: `<${e.localName}>` }; } return null; };
    const changes = CSS.map((property, j) => (property && changed(j) && a.getPropertyValue(property) !== b.getPropertyValue(property) ? { property, from: a.getPropertyValue(property), to: b.getPropertyValue(property), written: source(property) } : null)).filter(Boolean);
    if (!changes.length) return null;
    // never a better name for a worse one: a token the project named (`bg-sunken`) for the framework's (`bg-gray-100`), or
    // either for a value written by hand (`text-[#374151]`)
    if (changes.some((c) => { const m = declaredBy(win, model, c.property); return m && c.written && !c.written.from && rankOf(m) < rankOf(c.written); })) return null;
    return { from: f.from, to: f.to, into: f.into, style: f.style, kind: f.kind ?? 'text', pieces: f.pieces ?? 1, at: el.getAttribute('data-plumb-source'), ...(f.odds ? { odds: f.odds } : {}), on: `<${el.localName}> ${JSON.stringify((el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30))}`, changes, ...(f.model ? { model: f.model, parts: f.parts } : {}), ...(f.level ? { level: f.level } : {}), ...(f.twin ? { twin: true } : {}), ...(live && f.model ? { modelEl: model } : {}), ...(live ? { els: rows.filter(({ r }) => r.look === f.from).map(({ i }) => found.els[i].el) } : {}) };
  };
  const settled = folds(played.roles), tidy = settled.filter((f) => f.to).map(inCode).filter(Boolean);
  // edits under the bar: said as doubts in the full reading and proposed on the site's proof page, never written
  const doubts = settled.filter((f) => f.would).map((f) => inCode({ ...f, ...f.would })).filter(Boolean);
  // Values nobody can tell apart (drift.js: under one noticeable step), as edits like any other: each look that wears
  // the less used value takes the same part from a look that wears the more used one. Not where the list above already
  // moves that look's value or moves others onto it, and not away from one of the page's own tokens onto a value that
  // is none. (Found by use, 2026-12-31: they were named with no line of code, and `--write` left them.)
  const cutAt = (look) => (look ?? '').split('|'), kindOf = (r) => (r.kind === 'box' ? 'box' : 'text');
  const worn = played.roles.filter((r) => r.kind !== 'picture').flatMap((r) => (r.looks ?? []).map((l) => ({ r, l, p: cutAt(l.look), kind: kindOf(r) })));
  const tokenOf = ({ l, kind }, j) => (kind === 'box' ? (j === 3 ? l.cornerToken : null) : [null, l.sizeToken, l.weightToken, l.inkToken][j]) ?? null;
  const pairs = drift({ roles: { list: played.roles }, folds: tidy, ground }).families.flatMap((fam) => fam.folds.filter((x) => !x.look && x.steps < 1));
  // Which of two alike values stays: the one with the better name (`rankOf`), whichever is used more; between two of a
  // kind the more used stays. (Found by use, 2026-12-31: a hard-coded grey was the more used one, and a named grey was
  // traded for it.)
  const PROP = { text: ['font-family', 'font-size', 'font-weight', 'color'], box: [null, 'background-color', 'border-color', 'border-radius'] };
  const elOf = (kind, look) => { const e = (kind === 'box' ? boxIdx : textRows).find(({ r }) => r.look === look); return e ? found.els[e.i].el : null; };
  const rankOn = (kind, j, looks) => { const el = elOf(kind, looks[0].l.look), w = el && declaredBy(win, el, PROP[kind][j]); return w ? rankOf(w) : null; };
  const texted = new Map(textRows.map(({ r, i }) => [found.els[i].el, cutAt(r.look)]));
  for (const x of pairs) {
    const wear = (v) => worn.filter((e) => e.kind === x.kind && e.p[x.j] === v).sort((a, b) => b.l.pieces - a.l.pieces);
    let [a, b] = [x.from, x.to], from = wear(a), onto = wear(b); if (!from.length || !onto.length) continue;
    const named = (looks) => looks.some((e) => tokenOf(e, x.j)), moves = (f) => (f.parts ? f.parts.includes(x.j) : cutAt(f.from)[x.j] !== cutAt(f.to)[x.j]);
    if ((named(from) && !named(onto)) || (named(from) === named(onto) && (rankOn(x.kind, x.j, onto) ?? 1) < (rankOn(x.kind, x.j, from) ?? 1))) { [a, b] = [b, a]; [from, onto] = [onto, from]; }
    if (tidy.some((f) => f.kind === x.kind && !f.twin && moves(f) && cutAt(f.to)[x.j] === a)) continue;
    for (const e of from) {
      // one edit for a look at a time: the writer leaves a piece whole when any change of it cannot be made, and a
      // look-alike must never hold back an edit that matters more. The next reading finds what is left
      if (tidy.some((f) => f.from === e.l.look)) continue;
      // a colour is alike on a ground, not everywhere: half-strength white and a mid grey are one colour on black and
      // two on a white card. So it is asked again on this look's own ground; and two outlines are alike only at one width
      if ((x.kind === 'text' ? x.j === 3 : x.j < 3)) {
        const [m, n] = [a, b].map((v) => v.split(' ')), g = e.l.ground ?? ground;
        if (m.length !== n.length || (m.length > 1 && m[0] !== n[0]) || !((jnds(m.at(-1), n.at(-1), g) ?? Infinity) < 1)) continue;
      }
      const to = e.p.map((v, j) => (j === x.j ? b : v)).join('|');
      const got = inCode({ from: e.l.look, to, model: onto[0].l.look, parts: [x.j], into: e.r.name, style: 0, kind: x.kind, pieces: e.l.pieces, twin: true, odds: odds({ n: from.reduce((s, q) => s + q.l.pieces, 0), N: Math.max(1, onto.reduce((s, q) => s + q.l.pieces, 0)), unseen: true }) });
      // a value handed down from the text round it is that text's to change, now or at the next reading (names inside a
      // sentence): a class of its own on each would say it twice
      const handed = x.kind === 'text' && got?.changes.some((c) => c.written?.from) && (() => { for (let q = elOf('text', e.l.look)?.parentElement; q; q = q.parentElement) if (texted.has(q)) return texted.get(q)[x.j] === a; return false; })();
      if (!got || handed) continue;
      tidy.push(got);
    }
  }
  // for the code (code.js `foldSources`): the piece each fold takes its values from, under the look it would take, where the
  // page draws that look nowhere whole
  const models = live ? tidy.filter((f) => f.model).map((f) => ({ el: found.els[(f.kind === 'box' ? boxIdx : textRows).find(({ r }) => r.look === f.model).i].el, look: f.to })) : [];
  // A heading and what it heads (section 28). By the pure distance law a thing groups with the neighbour it is
  // nearer to, and past a ratio of about 1.5 the farther grouping is almost never seen (section 13). So a heading
  // should sit nearer to what it heads than to what comes before it. Three views: the markup says what is a heading,
  // the column gives the spaces above and below it, and a drawn line in a space joins or parts what is either side.
  const headUnits = new Map(textRows.filter(({ r }) => r.role === 'heading' && r.unit >= 0).map(({ r }) => [r.unit, r]));
  const torn = [];
  for (const run of sides) {
    if (run.axis !== 'y') continue;
    run.items.forEach((it, k) => {
      if (k === 0 || k === run.items.length - 1 || run.skip?.[k]) return;
      const us = run.units?.[k] ?? []; if (!us.length) return;
      const top = us.reduce((a, i) => (got.units[i].y < got.units[a].y ? i : a)), h = headUnits.get(top);
      // a heading on its own, over something that is not itself a heading
      // other text may sit on the heading's own line (a count, a date beside a section's title), never below it
      const hu = got.units[top], beside = (i) => { const c = got.units[i].y + got.units[i].h / 2; return c >= hu.y && c <= hu.y + hu.h; };
      if (!h || us.some((i) => got.units[i].kind === 'text' && !headUnits.has(i) && !beside(i))) return;
      const next = run.units[k + 1] ?? []; if (!next.length || next.every((i) => headUnits.has(i))) return;
      const above = run.gaps[k - 1], below = run.gaps[k], tell = Math.max(SAME, below * WEBER);
      // What is above must be the end of something else: not set apart from what is above it, by the ratio past which
      // the farther grouping is almost never seen (RATIO, section 13), more than the heading is from its own content. A label over the heading (an eyebrow) sits apart from what is above it, and the two are
      // one header. A space taller than the screen is not one a person sets beside another.
      if (k < 2 || run.gaps[k - 2] >= below * RATIO || below > win.innerHeight) return;
      const kind = above + tell < below ? 'nearer-before' : Math.abs(above - below) <= tell ? 'even' : null;
      if (kind) torn.push({ kind, what: h.text, level: h.level, above: tenth(above), below: tenth(below), ratio: Math.round((below / Math.max(above, 0.1)) * 100) / 100, at: spot(got.units[top]) });
    });
  }
  torn.sort((a, b) => b.ratio - a.ratio);

  // what each unit plays: a block of text by its look, a box by its own
  const boxLook = new Map(boxRows.map((r) => [r.unit, r.look])), boxGround = new Map(boxRows.map((r) => [r.unit, r.ground])), boxPaint = new Map(boxRows.filter((r) => r.paint).map((r) => [r.unit, r.paint]));

  // Every edge miss is asked of the page's code (section 23): which declaration, changed to a value the page already
  // has, puts the thing on its line and moves nothing else. Where none is found, the miss says so, and says whether
  // the thing's box sits where its neighbours' boxes do.
  const codeOf = (st) => { const run = sides[st.run], near = st.line.members.reduce((a, m) => (Math.abs(m - st.item) < Math.abs(a - st.item) ? m : a)), rest = run.items.flatMap((it, k) => (k === st.item || k === near ? [] : elsOf(it)));
    const got = explain(win, { thing: elsOf(run.items[st.item]), line: elsOf(run.items[near]), mates: st.line.members.map((m) => elsOf(run.items[m])), others: rest, col: run.axis === 'y', type: st.type, by: st.by }); if (!live) delete got.el; return got; };
  const found_edges = edges.strays.map((s) => { const run = sides[s.run]; return { what: words(run.items[s.item]), by: s.by, edge: EDGE[run.axis][s.type], keep: s.line.members.length, of: run.boxes.length, in: run.axis === 'y' ? 'column' : 'row', ...(live ? { els: elsOf(run.items[s.item]) } : {}), code: codeOf(s), adds: s.adds, saved: s.saved, weight: weigh(s.saved), chance: s.nfa, at: spot(run.boxes[s.item]), among: round(run.boxes), line: Math.round(s.line.at * 10) / 10 }; });
  // The page's own odds that a value was aimed at a value it keeps, for each kind of miss (chance.js `base`, read by
  // story.js and run.js as the odds before looking): how many of its things sit on a line their row or column keeps,
  // its spaces on a step, its pieces of text on a type level, its pictures on a shape, its copies on what the other
  // copies share, its pieces of text and its boxes on a look another piece wears too (a look used once is kept by
  // nothing; counting only the looks that pass the style test made a page that drifts look as if it had no habit at all,
  // found by the empirical run on the messy dashboard), its things on the deed their look stands for. Counted the way
  // each reading counts what it judges.
  const prior = (() => {
    const on = (list) => list.reduce((t, x) => t + x[0], 0), of = (list) => list.reduce((t, x) => t + x[1], 0), odds = (list) => ({ on: on(list), of: of(list), bits: base(on(list), of(list)) });
    const edge = sides.map((run, r) => { const live = run.boxes.filter((_, i) => !run.skip?.[i]).length; return live < 2 ? [0, 0] : [new Set(edges.lines.filter((l) => l.run === r).flatMap((l) => l.members)).size, live]; });
    const space = sides.map((run, r) => { const n = run.gaps.filter((g, i) => g > HALF && !run.skip?.[i] && !run.skip?.[i + 1]).length; return n < 3 ? [0, 0] : [steps.steps.filter((st) => st.run === r).reduce((t, st) => t + st.members.length, 0), n]; });
    const looksOf = (box) => played.roles.filter((r) => (r.kind === 'box') === box && r.kind !== 'picture').flatMap((r) => r.looks.map((l) => [l.pieces >= 2 ? l.pieces : 0, l.pieces]));
    const odd = new Set(same.strays.map((c) => `${c.set}:${c.copy}`)).size, copiesAll = same.sets.reduce((t, st) => t + st.nodes.length, 0);
    return {
      edge: odds(edge), space: odds(space), type: odds([[type.reduce((t, l) => t + l.members.length, 0), sizes.length]]),
      shape: odds([[forms.shapes.reduce((t, l) => t + l.members.length, 0), pics.length >= 3 ? pics.length : 0]]), copy: odds([[copiesAll - odd, copiesAll]]),
      style: odds(looksOf(false)), box: odds(looksOf(true)), deed: odds(looks.sets.map((st) => [st.does[0]?.[1]?.length ?? 0, st.members.length])),
    };
  })();
  return {
    prior,
    // how far down the page its things reach: an app that scrolls inside a frame of its own is as tall as its
    // things, whatever the document says
    // the page's own ground: the colour behind everything, from the body or the document, white when neither paints
    ground,
    width: win.innerWidth, screen: win.innerHeight, reach: Math.round(Math.max(win.innerHeight, ...drawn.map(({ u }) => u.y + u.h))), things: drawn.length, groups: { breaks, sure, twoWays },
    recipe: {
      lines: { start: down.filter((l) => l.type === 'start').length, middle: down.filter((l) => l.type === 'middle').length, end: down.filter((l) => l.type === 'end').length, on: new Set(down.flatMap((l) => l.members)).size,
        // each line: where it is, how many things keep it, and how far down the page those things reach
        at: down.map((l) => ({ type: l.type, x: tenth(l.at), things: l.members.length, ...(live ? { members: l.members, spans: l.members.map((m) => [drawn[m].u.y, drawn[m].u.y + drawn[m].u.h]) } : {}), from: Math.round(Math.min(...l.members.map((m) => drawn[m].u.y))), to: Math.round(Math.max(...l.members.map((m) => drawn[m].u.y + drawn[m].u.h))) })) },
      columns: cols && { count: cols.count, width: cols.width, gap: cols.gap, from: Math.round(cols.from) },
      unit: beat && { unit: beat.unit, on: beat.on, of: beat.of, off: [...new Set(beat.off.map((i) => tenth(hard[i])))] },
      steps: { across: stepsOf('x'), down: stepsOf('y') },
      type: type.map((s) => [tenth(s.at), s.members.length]),
      // the step or ratio its type sizes are counted in, and the root size the page sets, which rem counts from
      scale: scale(sizes), root: parseFloat(win.getComputedStyle(win.document.documentElement).fontSize) || 16,
      shapes: forms.shapes.map((s) => [Math.round(s.at * 1000) / 1000, s.members.length]), pictures: pics.length,
    },
    misses: {
      edges: found_edges,
      spaces: steps.strays.map((s) => { const run = sides[s.run]; return { between: [words(run.items[s.gap]), words(run.items[s.gap + 1])], is: tenth(run.gaps[s.gap]), step: tenth(s.step.at), keep: s.step.members.length, of: run.gaps.length, adds: s.adds, saved: s.saved, weight: weigh(s.saved), chance: s.nfa, at: round([boxOf(run.items[s.gap]), boxOf(run.items[s.gap + 1])]), among: round(run.items.map(boxOf)) }; }),
      sizes: drifted(sized.map(({ r }) => ({ size: r.size, like: likeOf(r.look) }))).map((f) => ({ size: tenth(f.value), near: tenth(f.near), by: Math.round(f.by * 1000) / 10, kept: f.kept, of: f.of, pieces: f.members.length, ...(live ? { els: f.members.map((m) => found.els[sized[m].i].el) } : {}), code: { found: true, on: `<${found.els[sized[f.members[0]].i].el.localName}>`, property: 'font-size', from: `${tenth(f.value)}px`, to: `${tenth(f.near)}px`, how: 'like', written: declaredBy(win, found.els[sized[f.members[0]].i].el, 'font-size') }, adds: f.adds, saved: f.saved, weight: weigh(f.saved), chance: f.nfa, what: sized[f.members[0]].r.text, at: spot(onPage(found.els[sized[f.members[0]].i].el)) })),
      shapes: forms.strays.map((s) => ({ is: Math.round(s.is * 1000) / 1000, shape: Math.round(s.shape * 1000) / 1000, by: Math.round(s.by * 1000) / 10, wide: Math.round(pics[s.item].u.w), tall: Math.round(pics[s.item].u.h), adds: s.adds, saved: s.saved, weight: weigh(s.saved), chance: s.nfa, at: spot(pics[s.item].u) })),
      copies: same.strays.map((c) => ({ what: words(same.sets[c.set].nodes[c.copy]), of: same.sets[c.set].nodes.length, part: c.what, by: c.what === 'look' ? drawnAs.get(unitsIn(c.at[0])[0])?.words : c.by, shared: c.what === 'look' ? undefined : c.shared, agree: c.of, adds: c.adds ?? tenth(Math.log2(same.sets[c.set].nodes.length / Math.max(1, same.sets[c.set].nodes.length - c.of))), saved: c.saved, weight: c.saved != null ? weigh(c.saved) : undefined, chance: c.nfa, at: round(c.at.map(boxOf)), among: round(same.sets[c.set].nodes.map(boxOf)) })),
    },
    copies: same.sets.map((s) => s.nodes.length),
    // the pictures of interfaces the page builds out of HTML, and how many things each holds (section 21.26)
    shown: got.shown.map(({ why, things, at }) => ({ why, things, at })),
    // for the overlay: every piece of text with the role it plays, so pointing at one can show its role and the rest
    // of that role (section 26)
    // and every box with its look, so a fold of boxes can find a box drawn in the style it takes (shape-write.ts)
    ...(live ? { boxEls: [...boxIdx.map(({ r, i }) => ({ el: found.els[i].el, look: r.look })), ...models] } : {}),
    ...(live ? { roleEls: textRows.map(({ r, i }) => ({ el: found.els[i].el, role: played.byLook.get(r.look) ?? null, look: r.look, size: r.size, weight: r.weight, contrast: r.contrast, ground: r.ground, inactive: r.inactive })).filter((x) => x.role) } : {}),
    // for the overlay: every block of text and every picture, as boxes, so a line it draws can stop short of words
    // and is not carried across something that stands in its way
    ...(live ? { solid: got.units.filter((u) => u.kind === 'text' || u.kind === 'picture').map((u) => ({ x: u.x, y: u.y, w: u.w, h: u.h, words: u.kind === 'text' })) } : {}),
    // the roles text plays, and headings against their levels (section 24)
    roles: { list: played.roles, order: played.order, torn, views: played.views },
    // pairs of words in one component drawn the wrong way round, a lower role louder than a higher (hierarchy.js)
    hierarchy: (() => { try { return hierarchy(win, { roles: { list: played.roles }, roleEls: textRows.map(({ r, i }) => ({ el: found.els[i].el, look: r.look, size: r.size })) }); } catch { return null; } })(),
    folds: tidy, doubts,
    // The shadows its boxes are drawn with (section 37), as the code writes them, with how many boxes have each and
    // the roles those boxes play. A shadow's lift is the furthest any of its layers reaches (offset down plus blur):
    // the order a design system lists its elevations in.
    shadows: (() => {
      const by = new Map();
      // only the layers that draw: a framework pads a shadow with empty, clear layers (rgba(0, 0, 0, 0) 0px 0px 0px 0px)
      const own = (v) => v.split(/,(?![^(]*\))/).map((l) => l.trim()).filter((l) => !/^rgba\(0, 0, 0, 0\)/.test(l) && (l.match(/-?[\d.]+px/g) ?? []).some((x) => parseFloat(x) !== 0)).join(', ');
      for (const r of boxRows) {
        const el = got.els[r.unit].el, raw = win.getComputedStyle(el).boxShadow; if (!raw || raw === 'none') continue;
        const v = own(raw); if (!v) continue;
        const e = by.get(v) ?? by.set(v, { value: v, n: 0, roles: new Set() }).get(v); e.n++; const role = played.byLook.get(r.look); if (role) e.roles.add(role);
      }
      // each layer: what it draws (a layer with every length 0 draws nothing), and whether it is inside the box
      const layers = (v) => v.split(/,(?![^(]*\))/).map((layer) => { const n = (layer.match(/-?[\d.]+px/g) ?? []).map(parseFloat); return { inset: /inset/.test(layer), n, drawn: n.some((x) => x !== 0) }; }).filter((l) => l.drawn);
      const lift = (ls) => Math.max(0, ...ls.filter((l) => !l.inset).map((l) => (l.n[1] ?? 0) + (l.n[2] ?? 0)));
      return [...by.values()].map((e) => { const ls = layers(e.value); return { value: e.value, n: e.n, roles: [...e.roles], inset: ls.length > 0 && ls.every((l) => l.inset), drawn: ls.length > 0, lift: Math.round(lift(ls) * 10) / 10 }; })
        .filter((e) => e.drawn).sort((a, b) => a.inset - b.inset || a.lift - b.lift);
    })(),
    // The corners its boxes and pictures are drawn with (section 39): every radius, counted, with round ends (a radius
    // of at least half the short side) apart, and the step the rest are counted in
    radii: (() => {
      const count = new Map(); let round = 0;
      for (const [i, u] of got.units.entries()) {
        if ((u.kind !== 'box' && u.kind !== 'picture') || u.turned) continue;
        const el = got.els[i].el, r = parseFloat(win.getComputedStyle(el).borderTopLeftRadius) || 0; if (r <= 0.5) continue;
        if (r >= Math.min(u.w, u.h) / 2 - 0.5) { round++; continue; }
        const x = Math.round(r * 100) / 100; count.set(x, (count.get(x) ?? 0) + 1);
      }
      const values = [...count].sort((a, b) => a[0] - b[0]);
      return { values, round, scale: scale(values.map(([x]) => x)) };
    })(),
    // How the page moves (section 37): every transition and animation its elements declare, as pairs of how long and
    // which curve, with how often each pair is written and what it moves. Read from the computed styles, so a
    // framework's utility classes count as what they set.
    motion: (() => {
      const pairs = new Map(), ms = (t) => (t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000);
      const add = (d, ease, what) => { const t = ms(d); if (!(t > 0)) return; const k = `${Math.round(t)}|${ease}`; const e = pairs.get(k) ?? pairs.set(k, { ms: Math.round(t), ease, n: 0, what: new Map() }).get(k); e.n++; e.what.set(what, (e.what.get(what) ?? 0) + 1); };
      const list = (v) => v.split(/,(?![^(]*\))/).map((x) => x.trim());
      for (const el of win.document.body.querySelectorAll('*')) {
        if (got.shownIn(el)) continue;
        const s = win.getComputedStyle(el);
        if (s.transitionDuration && s.transitionDuration !== '0s') { const d = list(s.transitionDuration), e = list(s.transitionTimingFunction), p = list(s.transitionProperty); d.forEach((x, k) => add(x, e[k % e.length], p[k % p.length])); }
        if (s.animationName && s.animationName !== 'none') { const d = list(s.animationDuration), e = list(s.animationTimingFunction), n = list(s.animationName); d.forEach((x, k) => add(x, e[k % e.length], `@${n[k % n.length]}`)); }
      }
      return [...pairs.values()].map((e) => ({ ms: e.ms, ease: e.ease, n: e.n, what: [...e.what].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w) })).sort((a, b) => b.n - a.n);
    })(),
    // The spaces the page's code writes (section 37): every gap, padding and margin of a drawn element, in pixels,
    // with how often each is written, and the step or ratio they are counted in (the type scale's test, chance.js).
    // Sideways margins that are equal on both sides are a box centred in its parent, not a space anyone chose; a
    // space wider than any the page draws is a layout (a column's offset), not a step. The page's widest space is the
    // widest it draws between two neighbours, or the width of its columns where it has a grid and they are wider. (The
    // largest step its neighbours repeat was tried first, and was too tight: a section's 64px padding is a step of the
    // code's scale that no two neighbours repeat, and four pages lost their scale.) What is inside a picture of an
    // interface is left out.
    spacing: (() => {
      // for the overlay (`live`): which elements write each value, and in which property, so a space off the step can
      // be pointed at
      const most = Math.max(0, ...sides.flatMap((r) => r.gaps), cols?.width ?? 0);
      const count = new Map(), where = new Map(), add = (v, el, p) => { const x = Math.round(v * 100) / 100; if (x > 0.5 && x <= most + HALF) { count.set(x, (count.get(x) ?? 0) + 1); if (live) { const w = where.get(x) ?? where.set(x, []).get(x); if (w.length < 60) w.push({ el, property: p }); } } };
      for (const el of win.document.body.querySelectorAll('*')) {
        if (got.shownIn(el)) continue;
        const s = win.getComputedStyle(el); if (s.display === 'none' || s.display === 'contents' || s.display === 'inline') continue;
        const r = el.getBoundingClientRect(); if (r.width < 1 && r.height < 1) continue;
        const v = (p) => parseFloat(s.getPropertyValue(p)) || 0;
        if (/flex|grid/.test(s.display)) { const rg = v('row-gap'), cg = v('column-gap'); add(rg, el, 'row-gap'); if (cg !== rg) add(cg, el, 'column-gap'); }
        for (const p of ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-bottom']) add(v(p), el, p);
        const ml = v('margin-left'), mr = v('margin-right'); if (Math.abs(ml - mr) > 0.5) { add(ml, el, 'margin-left'); add(mr, el, 'margin-right'); }
      }
      const values = [...count].sort((a, b) => a[0] - b[0]);
      return { values, scale: scale(values.map(([x]) => x)), ...(live ? { where } : {}) };
    })(),
    // how busy the page is: the bits it takes to write it down with its own recipe (section 21.24)
    busy: busy(sidesAll, linesAll, { x: rawSteps('x'), y: rawSteps('y') }, found.rows.filter((r) => r.look && r.role !== 'part').map((r) => ({ look: `${r.kind}|${r.look}`, unit: r.unit })), copyOf),
    looks: { things: looks.things, told: looks.told, bits: looks.bits, sets: looks.sets.map((s) => ({ things: s.members.length, kind: found.rows[s.members[0]].kind, drawn: found.rows[s.members[0]].words, boxed: found.rows[s.members[0]].scope !== 'ground', does: s.does.map(([r, l]) => [r, l.length, found.rows[l[0]].text]), bits: s.bits, saved: s.saved,
      // for the overlay: where each thing of the set is, the ones that do what most do and the odd ones apart
      ...(live ? { most: s.does[0][1].map((i) => spot(onPage(found.els[i].el))), odd: s.does.slice(1).flatMap(([r, l]) => l.map((i) => ({ at: spot(onPage(found.els[i].el)), role: r, text: found.rows[i].text }))) } : {}) })), ways: looks.ways.filter(([, , l]) => l.length > 1).map(([role, kind, l]) => ({ role, kind, looks: l.map((x) => x.length) })) },
    crossings,
    // the misses put right together: the fewest changes that clear the most, and the misses no change clears
    mend: { before: mended.before, after: mended.after,
      moves: mended.moves.map((m) => ({ kind: m.kind, what: m.nodes.map(words), by: m.by, along: m.axis, clears: m.clears, at: round(m.nodes.map(boxOf)) })),
      bound: mended.bound.map((b) => ({ kind: b.kind, what: b.nodes.map(words), by: b.by, costs: b.costs, at: round(b.nodes.map(boxOf)) })) },
    // enough of the reading to set it against another of the same page (change.js): the groups, and each block's words
    // and enough to say what a place on the screen is (pull.js): each unit's box, what it does, how large its text is
    rows: rowsOff(win),
    shape: { tree: tree2, ...(hid ? { hidden: { units: hid.units.slice(hid.n).map((u) => ({ kind: u.kind, x: Math.round(u.x), y: Math.round(u.y), w: Math.round(u.w), h: Math.round(u.h), does: 'plain', size: 0, ...(u.turned ? { turned: true } : {}) })), lookOf: hid.lookOf, says: hid.says, whole: hid.whole, trees: hid.trees } } : {}), units: got.units.map((u, i) => ({ kind: u.kind, x: Math.round(u.x), y: Math.round(u.y), w: Math.round(u.w), h: Math.round(u.h), does: doing.get(i) ?? 'plain', size: drawnAs.get(i)?.size ?? 0 })), texts: got.units.map((u, i) => (u.kind === 'text' ? (got.els[i].el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 80) : null)), says: got.units.map((u, i) => (u.kind === 'text' ? said(i) : null)), roleOf: got.units.map((u, i) => played.byLook.get(drawnAs.get(i)?.look ?? boxLook.get(i) ?? picLook.get(i)) ?? null), lookOf: got.units.map((u, i) => drawnAs.get(i)?.look ?? boxLook.get(i) ?? picLook.get(i) ?? null), groundOf: got.units.map((u, i) => boxGround.get(i) ?? null), paintOf: got.units.map((u, i) => boxPaint.get(i) ?? null),
      // each piece of text with its role and size, so a second reading of the page can be set against this one
      sized: textRows.map(({ r, i }) => { const b = onPage(found.els[i].el); return [r.text, played.byLook.get(r.look) ?? null, r.size, r.look, Math.round(b.x), Math.round(b.y)]; }), names: got.units.map((u, i) => { const el = got.els[i].el, at = el.nodeType === 1 ? el : el.parentElement, own = at?.closest?.('a, button, [role="button"], [aria-label], [title]'); return (at?.getAttribute?.('aria-label') || at?.getAttribute?.('alt') || own?.getAttribute('aria-label') || own?.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 80) || null; }) },
    marks: bullets(win).map(({ el, li, ...k }) => ({ ...k, first: li.textContent.trim().slice(0, 40) })),
    answers: answers(win).map((a) => ({ things: a.els.length, changes: a.changes, what: (a.els[0].textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || 'a picture' })),
  };
}
