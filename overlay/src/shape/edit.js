// Edit on the page, snapped to its own system (M in the live view, onpage.js). Runs in the page, on its own elements.
//
// The owner's ask (2026-11-13): a visual editor "similar to wix, figma and such", "scaled and kept responsive without
// feeling like a users application is being made dull"; and (2026-11-29) "it should feel like magic". What makes this
// one different from a design tool or a devtools panel: a value is never typed into a blank. Every change lands on
// something the page already keeps (the spaces it uses again and again, the tokens its project declares, the lines
// its things start on, the sizes and weights its text is set in), and is written into the code where that value is
// written, as the page's own class for it.
//
// How a person uses it:
//   point     the part under the pointer is outlined at the level a designer means: a block of words, a card, a row,
//             a section. Alt takes the part round it. Nothing on the page changes.
//   click     takes it. Its copies (everything the same line of code draws) are outlined quietly: what is done to one
//             is done to all of them, as the code would do it.
//   drag      a padding side (hatched mint), a gap (striped lilac), or the edge of a part whose width is written. The
//             value follows the hand and lands on the page's own steps as it goes; before the drop the chip by the
//             hand says the value it will land on, and what that value is to this page ("24 · your s6 token"), and an
//             edge that lands on a line other things keep lights that line. ⇧ as the drag starts moves the opposite side
//             too, ⌘ all four. Alt, held, lets a value off the system, and the chip says so in coral.
//   ↑ ↓       with words in hand: their size, through the page's own type levels; ⇧ ↑ ↓ their weight, through the
//             weights the page uses. The bar names the level and the role that is set at it.
//   1 2 3     where the change in hand lands (level.js), on a small control beside the part: only this one, every
//             copy (or every part of its variant), or the token its value comes from, so every use of it follows.
//             What follows is shown on the page before W: the parts outlined, and changed live.
//   W         writes every change into the code (src/shape-edit-write.ts), one change with one undo (U, and
//             `plumber fix --undo`); the view does that, through the function the command lends.
//   Esc       before writing, puts the page back to the letter (layouts.js snapshot/putBack).
//
//   editMode(win, { root, layer, reading, say, list, offer, calm }) → EditMode
//     .open()        start pointing          .close()   everything it drew and changed is taken back
//     .key(e)        a key the view passes on first; true when the edit took it
//     .count         how many changes are in hand
//     .ask()         the changes as class changes, read with the page as it was: what the writer takes
//     .hold()        the preview kept on the page through the write: [{ back, tidy }]; the edit ends without putting
//                    it back
//     .checks        [{ els, prop, want }]: what the preview showed, to hold the written code to once it has landed
//     .state         where it stands, as plain data, for a caller driving the view
//
// What is drawn, and in which hue (docs/design/visual-language.md): padding is hatched mint, a gap striped lilac, the
// part in hand and the instrument's lines sky, a value off the system coral. Nothing is drawn over a part's words.

import { Scope } from '../scope.js';
import { BEAT, SPRING } from '../motion-beats.js';
import { declaredBy, drawn as drawnRecords, ruleOp, classWins } from './code.js';
import { snapshot, putBack } from './layouts.js';
import * as NAMES from './names.js';
import { tokenOf, tokenUsers, variantOf, passedClass, asks, levelControl, LEVEL_CSS } from './level.js';
import { twinsOf } from './alike.js';

/** @machine */
export const SHAPE_EDIT = {
  id: 'shape-edit',
  owner: 'EditMode',
  field: '#phase',
  token: '#run',
  initial: 'reading',
  states: {
    // the project's own tokens read from its theme (the dev server's copy of its stylesheet), once
    // (slow: the dev server has not handed over its stylesheet; the tokens its classes use are read from :root)
    reading:  { flight: 'theme', on: { read: 'pointing', slow: 'pointing', close: 'closed' }, ignores: ['pick', 'step', 'grab', 'drop', 'cancel', 'loose'] },
    // nothing in hand: the part under the pointer is outlined, a click takes it
    pointing: { on: { pick: 'chosen', close: 'closed' }, ignores: ['read', 'slow', 'step', 'grab', 'drop', 'cancel', 'loose'] },
    // a part in hand, its handles drawn: a drag on one starts, ↑ ↓ step its type, another click takes another part
    chosen:   { on: { pick: 'chosen', step: 'chosen', grab: 'dragging', loose: 'pointing', close: 'closed' }, ignores: ['read', 'slow', 'drop', 'cancel'] },
    // a handle held: the value follows the hand on the page's steps; letting go keeps it, Esc puts back where it began
    dragging: { on: { drop: 'chosen', cancel: 'chosen', close: 'closed' }, ignores: ['read', 'slow', 'pick', 'step', 'grab', 'loose'] },
    closed:   { final: true, ignores: ['read', 'slow', 'pick', 'step', 'grab', 'drop', 'cancel', 'loose', 'close'] },
  },
  flights: {
    // left before the theme is read: nothing is drawn, and the page is as it was
    theme: { ifLeft: 'drop', timeout: 'slow' },
  },
  promises: {
    readingEnds: { settles: ['reading'], why: 'the edit never stays waiting on the theme: a stylesheet that cannot be read is read from :root instead' },
  },
};

const STAMP = 'data-plumb-source';
const px = (v) => parseFloat(v) || 0;
// a length as written (`1rem`, `16px`, `600`) in px, against the page's root size; null when it is worked out
const inPx = (win, v) => { const m = /^\s*(-?[\d.]+)(px|rem|em)?\s*$/.exec(String(v)); if (!m) return null; return Number(m[1]) * (m[2] === 'rem' || m[2] === 'em' ? px(win.getComputedStyle(win.document.documentElement).fontSize) || 16 : 1); };
const r1 = (v) => Math.round(v * 10) / 10;
const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
const words = (el) => (el.textContent ?? '').trim().replace(/\s+/g, ' ');
const cut = (t, n = 28) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const SIDES = ['top', 'right', 'bottom', 'left'];
const PAD = SIDES.map((s) => `padding-${s}`);
const WEIGHT_NAMES = { 100: 'thin', 200: 'extralight', 300: 'light', 400: 'normal', 500: 'medium', 600: 'semibold', 700: 'bold', 800: 'extrabold', 900: 'black' };
const LEVELS = ['one', 'every', 'token'];
// a row's alignment, as a designer says it, and the value each word sets (what Tailwind's items-* classes set)
// (flow-start, flow-end: how Chrome 159 and later reports flex-start and flex-end)
const ALIGN_WORDS = { normal: 'stretch', stretch: 'stretch', 'flex-start': 'top', 'flow-start': 'top', start: 'top', center: 'middle', 'flex-end': 'bottom', 'flow-end': 'bottom', end: 'bottom' };
const ALIGN_VALUE = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };
const LANDMARK = { header: 'Header', footer: 'Footer', nav: 'Menu', aside: 'Sidebar', main: 'Main', section: 'Section', article: 'Article', form: 'Form' };

export const EDIT_CSS = `
  .ed { position: absolute; box-sizing: border-box; pointer-events: none; }
  .ed-hover { border-radius: 4px; box-shadow: 0 0 0 1.5px var(--pl-instrument), 0 0 0 2.5px var(--pl-halo); transition: left 90ms, top 90ms, width 90ms, height 90ms; }
  .ed-sel { border-radius: 3px; box-shadow: 0 0 0 1.5px var(--pl-instrument), 0 0 0 2.5px var(--pl-halo); }
  .ed-copy { border-radius: 3px; box-shadow: 0 0 0 1px color-mix(in oklab, var(--pl-instrument) 50%, transparent); }
  /* a padding side: hatched mint (visual-language, the three patterns); a gap: striped lilac. Pale at rest, full in hand */
  .ed-band { pointer-events: auto; touch-action: none; }
  .ed-band > i { position: absolute; inset: 0; display: block; opacity: .28; transition: opacity ${BEAT.out}ms; }
  .ed-band.pad > i { background: repeating-linear-gradient(45deg, color-mix(in oklab, var(--pl-mint) 60%, transparent) 0 1px, transparent 1px 6px), color-mix(in oklab, var(--pl-mint) 12%, transparent); }
  .ed-band.gap > i { background: repeating-linear-gradient(90deg, color-mix(in oklab, var(--pl-lilac) 60%, transparent) 0 1px, transparent 1px 4px), color-mix(in oklab, var(--pl-lilac) 12%, transparent); }
  .ed-band.gap.down > i { background: repeating-linear-gradient(0deg, color-mix(in oklab, var(--pl-lilac) 60%, transparent) 0 1px, transparent 1px 4px), color-mix(in oklab, var(--pl-lilac) 12%, transparent); }
  .ed-band:hover > i, .ed-band[data-held] > i { opacity: 1; } .ed-band[data-pair] > i { opacity: .8; }
  .ed-band.x { cursor: ew-resize; } .ed-band.y { cursor: ns-resize; }
  /* where a side has no padding yet, the place to take it: a hairline, there only on pointing */
  .ed-band.none > i { opacity: 0; } .ed-band.none:hover > i { opacity: .8; }
  /* the edge of a part whose width is written: a grip on the edge, in the instrument's hue */
  .ed-grip { pointer-events: auto; touch-action: none; cursor: ew-resize; }
  .ed-grip.y { cursor: ns-resize; }
  .ed-grip > i { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: 4px; height: 22px; border-radius: 2px; background: var(--pl-instrument); box-shadow: 0 0 0 1.5px var(--pl-halo); transition: scale ${BEAT.out}ms; }
  .ed-grip.y > i { width: 22px; height: 4px; }
  .ed-grip:hover > i, .ed-grip[data-held] > i { scale: 1.25; }
  /* drag-only chrome: the page's steps as ticks beside the side in hand, the one it lands on in the instrument's hue */
  .ed-tick { height: 1px; background: color-mix(in oklab, var(--pl-ink) 38%, transparent); box-shadow: 0 0 0 1px var(--pl-halo); }
  .ed-tick.v { width: 1px; height: auto; }
  .ed-tick[data-token] { background: color-mix(in oklab, var(--pl-ink) 62%, transparent); }
  .ed-tick[data-on] { background: var(--pl-instrument); }
  /* a line other things keep, lit when an edge lands on it */
  /* (redrawn each frame while the part moves: no entrance of its own) */
  .ed-line { width: 1px; background: var(--pl-instrument); box-shadow: 0 0 0 1px var(--pl-halo); }
  /* the chip by the hand: the value it lands on, and what that value is to this page */
  .ed-chip { position: absolute; display: inline-flex; align-items: baseline; gap: 6px; height: 24px; padding: 0 9px 0 8px; box-sizing: border-box; border-radius: 12px; white-space: nowrap; pointer-events: none;
    background: var(--pl-paper); color: var(--pl-ink); box-shadow: 0 0 0 1.5px var(--pl-instrument), 0 6px 18px -8px rgb(0 0 0 / .35); font: 12px/24px var(--pl-sans, system-ui), sans-serif; transition: opacity ${BEAT.out}ms, box-shadow ${BEAT.out}ms; }
  .ed-chip[data-off] { box-shadow: 0 0 0 1.5px var(--pl-off), 0 6px 18px -8px rgb(0 0 0 / .35); }
  .ed-chip .n { position: relative; display: inline-block; overflow: hidden; height: 24px; font: 650 13px/24px var(--pl-round, var(--pl-sans, system-ui)); font-variant-numeric: tabular-nums; min-width: 2ch; text-align: right; }
  .ed-chip .n > b { display: block; font: inherit; }
  .ed-chip .n > b.was { position: absolute; inset: 0; }
  .ed-chip .u { color: var(--pl-ink-2); font-size: 11px; margin-left: -4px; }
  .ed-chip .w { color: var(--pl-ink-2); }
  .ed-chip[data-off] .w { color: var(--pl-coral-ink); }
  .ed-chip[data-gone] { opacity: 0; }
  .ed-tip { position: absolute; pointer-events: none; animation: ed-in ${BEAT.out}ms ease-out both; }
  @keyframes ed-in { from { opacity: 0; } }
  .ed-catch { position: fixed; inset: 0; pointer-events: auto; touch-action: none; z-index: 1; }
  @media (prefers-reduced-motion: reduce) { .ed-hover, .ed-band > i, .ed-grip > i, .ed-chip { transition: none; } .ed-tip { animation: none; } }
`;

// ── the page's system, as this edit uses it ─────────────────────────────────

// The tokens the project declares, read from its own theme (Tailwind 4 writes a theme's variables on :root only where
// a class uses them, so the source is asked for the rest: a dev server serves a stylesheet's text with ?raw). Spacing
// (`--spacing-s6: 24px`), text sizes (`--text-title: 17px`, and the line height each carries) and weights. A token a
// framework ships and the project never named (`--text-sm` in a theme that keeps Tailwind's sizes) is the
// framework's, not the page's; a theme that starts with `--text-*: initial` names every size it keeps.
const LIBRARY_TEXT = /^(?:xs|sm|base|lg|[2-9]?xl)$/;
async function themeOf(win) {
  const doc = win.document, root = px(win.getComputedStyle(doc.documentElement).fontSize) || 16, toPx = (v) => { const m = /^(-?[\d.]+)(px|rem)$/.exec(String(v).trim()); return m ? Number(m[1]) * (m[2] === 'px' ? 1 : root) : null; };
  const out = { spacing: [], text: [], weight: [], container: [], leading: new Map(), unit: 4 };
  const take = (text, own) => {
    for (const block of text.matchAll(/@theme[^{]*\{([^}]*)\}/g)) {
      const body = block[1], reset = /--text-\*\s*:\s*initial/.test(body);
      for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
        let m;
        if ((m = /^--spacing-([\w-]+)$/.exec(name)) && toPx(value) != null) out.spacing.push({ name: m[1], v: toPx(value) });
        else if (name === '--spacing' && toPx(value) != null) out.unit = toPx(value);
        else if ((m = /^--text-([\w-]+)--line-height$/.exec(name))) out.leading.set(m[1], value.trim());
        else if ((m = /^--text-([\w-]+)$/.exec(name)) && toPx(value) != null && (own || reset || !LIBRARY_TEXT.test(m[1]))) out.text.push({ name: m[1], v: toPx(value) });
        else if ((m = /^--font-weight-([\w-]+)$/.exec(name)) && /^\d{3}$/.test(value.trim())) out.weight.push({ name: m[1], v: Number(value) });
        // the widths a theme names for its containers (Tailwind's `w-md` is `--container-md`)
        else if ((m = /^--container-([\w-]+)$/.exec(name)) && toPx(value) != null) out.container.push({ name: m[1], v: toPx(value) });
      }
    }
  };
  // the stylesheets the dev server put on the page, by the file each came from
  const files = [...doc.querySelectorAll('style[data-vite-dev-id]')].map((s) => s.dataset.viteDevId).filter((f) => /\.css$/.test(f));
  for (const f of files.slice(0, 6)) {
    try { const r = await win.fetch(`/@fs${f.startsWith('/') ? '' : '/'}${f}?raw`); if (!r.ok) continue; const js = await r.text(), m = /^export default (".*")\s*;?\s*$/s.exec(js.trim()); if (m) take(JSON.parse(m[1]), false); } catch { /* a server that does not serve it: :root below */ }
  }
  return fromRoot(win, out, files);
}
// the theme as :root holds it alone: the tokens the page's classes use, the framework's sizes, its unit
const blankTheme = () => ({ spacing: [], text: [], weight: [], container: [], leading: new Map(), unit: 4 });
function fromRoot(win, out, files = []) {
  const doc = win.document, root = px(win.getComputedStyle(doc.documentElement).fontSize) || 16, toPx = (v) => { const m = /^(-?[\d.]+)(px|rem)$/.exec(String(v).trim()); return m ? Number(m[1]) * (m[2] === 'px' ? 1 : root) : null; };
  // what :root holds besides (a framework's sizes the page uses, and its unit)
  const s = win.getComputedStyle(doc.documentElement);
  for (let k = 0; k < s.length; k++) {
    const name = s[k], v = s.getPropertyValue(name).trim(); let m;
    if (name === '--spacing' && toPx(v) != null && !files.length) out.unit = toPx(v);
    if ((m = /^--spacing-([\w-]+)$/.exec(name)) && toPx(v) != null && !out.spacing.some((t) => t.name === m[1])) out.spacing.push({ name: m[1], v: toPx(v) });
    if ((m = /^--text-([\w-]+)--line-height$/.exec(name)) && !out.leading.has(m[1])) out.leading.set(m[1], v);
    // (a container width :root holds and the project's theme does not name is Tailwind's own)
    if ((m = /^--container-([\w-]+)$/.exec(name)) && toPx(v) != null && !out.container.some((t) => t.name === m[1])) out.container.push({ name: m[1], v: toPx(v), lib: true });
  }
  out.library = []; // a framework's text sizes, for spelling a class only
  for (let k = 0; k < s.length; k++) { const name = s[k], m = /^--text-([\w-]+)$/.exec(name), v = m && toPx(s.getPropertyValue(name)); if (m && v != null && !out.text.some((t) => t.name === m[1])) out.library.push({ name: m[1], v }); }
  out.tailwind = !!s.getPropertyValue('--spacing').trim() || files.length > 0 && [...doc.styleSheets].some((x) => { try { return /tailwindcss/.test(x.ownerNode?.textContent?.slice(0, 300) ?? ''); } catch { return false; } }) || !!doc.querySelector('[class*="gap-"],[class*="px-"]');
  return out;
}

// What a part is, in a designer's words, and whether it is drawn as a box
const drawnBox = (win, el, s = win.getComputedStyle(el)) => {
  const bg = s.backgroundColor, parentBg = el.parentElement ? win.getComputedStyle(el.parentElement).backgroundColor : '';
  return (!/rgba\(0, 0, 0, 0\)|transparent/.test(bg) && bg !== parentBg) || s.backgroundImage !== 'none' || s.boxShadow !== 'none' || (px(s.borderTopWidth) > 0 && px(s.borderLeftWidth) > 0 && px(s.borderRightWidth) > 0);
};
const flow = (s) => /flex|grid/.test(s.display);
const shownKids = (win, el) => [...el.children].filter((c) => { const r = c.getBoundingClientRect(), s = win.getComputedStyle(c); return r.width > 0 && r.height > 0 && s.position !== 'absolute' && s.position !== 'fixed' && s.display !== 'none'; });
function meaningful(win, el, s) {
  if (ownText(el)) return true;
  if (LANDMARK[el.localName] || /^(li|ul|ol|button|a)$/.test(el.localName)) return true;
  if (drawnBox(win, el, s)) return true;
  if (flow(s) && shownKids(win, el).length >= 2) return true;
  return PAD.some((p) => px(s.getPropertyValue(p)) > 0);
}
// The parts under a pointed element, the one a designer means first: the nearest block of words or box, then each
// part round it. A wrapper drawn exactly as big as the part inside it is the same thing to the eye, and is left out
// (the one that carries the look is kept). The page itself, its body and anything nearly as big, is not a part.
export function levelsAt(win, target, host = null) {
  const doc = win.document, out = [], W = doc.documentElement.scrollWidth, H = doc.documentElement.scrollHeight;
  for (let e = target?.nodeType === 1 ? target : target?.parentElement; e && e !== doc.body && e !== doc.documentElement; e = e.parentElement) {
    if (host && (e === host || host.contains(e))) return [];
    if (e.localName === 'svg' || e.closest?.('svg') && e.localName !== 'svg') continue;
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
    if (r.width * r.height > 0.8 * W * H || (r.width >= W - 2 && r.height >= win.innerHeight * 0.95)) continue;
    const s = win.getComputedStyle(e);
    if (s.display === 'contents' || (s.display === 'inline' && !ownText(e))) continue;
    // words inside words (a bold word in a sentence) are the sentence's
    if (s.display === 'inline' && e.parentElement && ownText(e.parentElement)) continue;
    if (!meaningful(win, e, s)) continue;
    const last = out.at(-1);
    if (last) { const q = last.getBoundingClientRect(); if (Math.abs(q.left - r.left) < 1 && Math.abs(q.top - r.top) < 1 && Math.abs(q.width - r.width) < 1 && Math.abs(q.height - r.height) < 1) { if (drawnBox(win, e, s) && !drawnBox(win, last)) out[out.length - 1] = e; continue; } }
    out.push(e);
  }
  return out;
}
// What a designer calls a part (names.js): a piece of text, a picture or a control by what it is and does, a box of
// parts by the component it is (Stat card, List row, Sidebar). `ctx`: what naming needs from the view's reading
// (names.js contextOf), the same the view's own pills use, so a part has one name in every mode. `copies`: how many
// the page draws alike.
function nameOf(win, el, ctx, copies = 1) {
  try { return NAMES.partAt(win, el, { ...ctx, copies }).name; } catch { return 'Box'; }
}
const plural = (name, n) => (n === 1 ? name.toLowerCase() : NAMES.plural(name));

// Everything the same line of code draws (its stamp), on screen; with no stamps, its alike siblings. A line inside a
// component used all over the page (a Link's <a>) draws every link on it: its copies are only the ones called from the
// same place (React's record of where each was drawn, code.js `drawn`): the cards' links, not the menu's. Where one
// element round the call holds them all, they are a list's items and all alike; where each of several holds a few (a
// title link and a "see more" link in every card), the place among them tells them apart.
function copiesOf(win, el, records = null) {
  const at = el.getAttribute(STAMP), doc = win.document;
  let all;
  if (at) all = [...doc.querySelectorAll(`[${STAMP}="${CSS.escape(at)}"]`)];
  // with no stamp: the same part in every copy as they are drawn (alike.js), else its alike siblings
  else { let twins = null; try { twins = twinsOf(win, el); } catch { twins = null; } all = twins ?? [...(el.parentElement?.children ?? [el])].filter((c) => c.localName === el.localName && c.className === el.className); }
  all = all.filter((e) => e.getClientRects().length && !all.some((o) => o !== e && o.contains(e)));
  if (at && all.length > 1) {
    const rec = records ?? callsOf(win), mine = rec.get(el)?.[0];
    if (mine) {
      const here = all.filter((e) => rec.get(e)?.[0]?.parent === mine.parent && rec.get(e)?.[0]?.name === mine.name);
      const holders = here.length / Math.max(1, mine.count ?? 1);
      all = holders > 1.5 ? here.filter((e) => rec.get(e)?.[0]?.index === mine.index) : here;
    }
  }
  if (!all.includes(el)) all.unshift(el);
  return all.slice(0, 80);
}
// each stamped element on screen → where React drew it, nearest component first (code.js `drawn`)
function callsOf(win) {
  const els = [...win.document.querySelectorAll(`[${STAMP}]`)].filter((e) => e.getClientRects().length > 0), out = new Map();
  let recs = []; try { recs = drawnRecords(win); } catch { /* no React record: copies by their stamp alone */ }
  els.forEach((e, k) => { if (recs[k]?.calls) out.set(e, recs[k].calls); });
  return out;
}

// ── the class a value takes ─────────────────────────────────────────────────
// The page's token for the value when the project has one, else Tailwind's spelling of it (on a Tailwind page); a
// value with no class anywhere is said so, not invented.
function speller(theme) {
  const u = theme.unit || 4;
  const space = (v) => {
    const t = theme.spacing.find((x) => Math.abs(x.v - v) < 0.01); if (t) return t.name;
    if (v === 0) return '0';
    const k = v / u; return Number.isInteger(k * 4) ? String(r1(k * 100) / 100) : `[${r1(v)}px]`;
  };
  return {
    pad(vals, written) {
      // the fewest classes for four sides, keeping out sides nothing wrote and nothing changed
      const [t, r, b, l] = vals.map(space), has = written;
      if (has.every(Boolean)) {
        if (t === r && r === b && b === l) return [`p-${t}`];
        if (t === b && l === r) return [`px-${l}`, `py-${t}`];
        if (l === r) return [`px-${l}`, `pt-${t}`, `pb-${b}`];
        if (t === b) return [`py-${t}`, `pl-${l}`, `pr-${r}`];
      }
      const out = [];
      if (has[0] && has[2] && t === b) out.push(`py-${t}`); else { if (has[0]) out.push(`pt-${t}`); if (has[2]) out.push(`pb-${b}`); }
      if (has[1] && has[3] && r === l) out.push(`px-${l}`); else { if (has[3]) out.push(`pl-${l}`); if (has[1]) out.push(`pr-${r}`); }
      return out;
    },
    gap(row, col, both) { return both && Math.abs(row - col) < 0.01 ? [`gap-${space(row)}`] : [`gap-x-${space(col)}`, `gap-y-${space(row)}`]; },
    gapOne(prop, v) { return prop === 'row-gap' ? `gap-y-${space(v)}` : `gap-x-${space(v)}`; },
    one(prop, v) {
      if (prop === 'margin-top') return `mt-${space(v)}`;
      if (prop === 'margin-bottom') return `mb-${space(v)}`;
      if (prop === 'margin-left') return `ml-${space(v)}`;
      if (prop === 'margin-right') return `mr-${space(v)}`;
      if (prop === 'width') return `w-${space(v)}`;
      if (prop === 'height') return `h-${space(v)}`;
      if (prop === 'align-items') return { 'flex-start': 'items-start', 'flow-start': 'items-start', start: 'items-start', center: 'items-center', 'flex-end': 'items-end', 'flow-end': 'items-end', end: 'items-end', stretch: 'items-stretch', normal: 'items-stretch' }[v] ?? null;
      if (prop === 'font-size') { const t = [...theme.text, ...theme.library].find((x) => Math.abs(x.v - v) < 0.01); return t ? `text-${t.name}` : `text-[${r1(v)}px]`; }
      if (prop === 'font-weight') { const t = theme.weight.find((x) => x.v === v); return t ? `font-${t.name}` : WEIGHT_NAMES[v] ? `font-${WEIGHT_NAMES[v]}` : `font-[${v}]`; }
      return null;
    },
  };
}
// Which rule writes a space. A shorthand written with a variable (Tailwind's `.p-5 { padding: calc(var(--spacing) * 5) }`)
// leaves its sides empty to the stylesheet's reader until the variable is put in, so a side is asked for by every name
// that can write it, the most particular first: that is also the order a utility framework writes them in, so the one
// found first is the one that wins (`pt-6` over `py-3` over `p-5`).
const WRITERS = {
  'padding-top': ['padding-top', 'padding-block', 'padding'], 'padding-bottom': ['padding-bottom', 'padding-block', 'padding'],
  'padding-left': ['padding-left', 'padding-inline', 'padding'], 'padding-right': ['padding-right', 'padding-inline', 'padding'],
  'row-gap': ['row-gap', 'gap'], 'column-gap': ['column-gap', 'gap'],
  'margin-top': ['margin-top', 'margin-block', 'margin'], 'margin-bottom': ['margin-bottom', 'margin-block', 'margin'],
};
function declared(win, el, prop) {
  let first = null;
  for (const name of WRITERS[prop] ?? [prop]) { const w = declaredBy(win, el, name); if (w?.inline || w?.cls) return w; first ??= w; }
  return first;
}
const GROUP = (prop) => (prop.startsWith('padding') ? 'padding' : /gap$/.test(prop) ? 'gap' : prop === 'line-height' ? 'font-size' : prop);
// a class that holds only the properties a group changes (and the framework's own variables) can be taken out whole
const SAFE = { 'align-items': /^align-items$/, padding: /^padding/, gap: /gap$/, 'font-size': /^(font-size|line-height|letter-spacing)$/, 'font-weight': /^font-weight$/, width: /^width$/, height: /^height$/, 'margin-top': /^margin-top$/, 'margin-bottom': /^margin-bottom$/, 'margin-left': /^margin-left$/, 'margin-right': /^margin-right$/ };

class EditMode {
  #phase = SHAPE_EDIT.initial;
  #run = 0; // one opening: closing moves it on, and a theme read that comes back after that is no one's
  #scope = new Scope();
  #send(event) {
    const next = SHAPE_EDIT.states[this.#phase]?.on?.[event];
    if (next) this.#phase = next;
    return !!next;
  }
  #fresh() { this.#scope.end(); this.#scope = new Scope(); }

  #win; #root; #layer; #reading; #io; #theme = null; #spell = null;
  #roleOf = new Map();   // each piece of text → { role, size, weight } (the view's reading)
  #ctx = {};             // what naming needs from the view's reading (names.js contextOf)
  #levels = [];          // the parts under the pointer, nearest first
  #hoverUp = 0;          // how many parts out from the nearest the outline is
  #pointed = null;       // the part outlined under the pointer
  #sel = null;           // the part in hand: { el, copies, name }
  #snap = [];            // each element's style attribute as the page drew it, kept before its first change
  #snapped = new Set();
  #base = new WeakMap(); // element → what the page drew for each property before the first change
  #now = new Map();      // element → Map(prop → value) the preview sets
  #changes = new Map();  // `${set}|${group}` → { set, group, els, from: Map(prop → value), to: Map(prop → value), words }
  #setId = new WeakMap(); #sets = 0;
  #drag = null;          // the handle in hand: { kind, props, els, start, from, cands, sign, axis, x0, y0, last }
  #chip = null;          // the chip by the hand
  #catch = null;         // while a handle is held, the whole window takes the pointer
  #lastPointer = null;
  #held = false;         // the preview was handed to the view to keep through a write
  #records = null;       // where React drew each stamped element, read once: the page does not change while edited
  #calls() { return (this.#records ??= callsOf(this.#win)); }
  #inline0 = new WeakMap(); // element → Map(prop → its inline value before the edit touched it)
  #current = null;       // the change the level control is for: the last one made
  #levelFor = new Map(); // a change's level, kept if it goes back to nothing and is made again
  #keptLevels = new Map(); // and what each level changes
  #lv = null;            // the level control's box, kept while its part is in hand
  #peek = null;          // a level pointed at on the control: what it would change, outlined
  #asks;                 // what is asked of the command without writing (level.js)

  constructor(win, { root, layer, reading, say, list, offer, calm }) {
    this.#win = win; this.#root = root; this.#layer = layer; this.#reading = reading; this.#io = { say, list, offer, calm };
    for (const x of reading?.roleEls ?? []) this.#roleOf.set(x.el, x);
    try { this.#ctx = NAMES.contextOf(reading); } catch { this.#ctx = {}; }
    if (!root.querySelector('style[data-edit]')) { const st = win.document.createElement('style'); st.dataset.edit = ''; st.textContent = EDIT_CSS + LEVEL_CSS; root.prepend(st); }
    this.#asks = asks(win, { answer: (kind, key, v) => this.#answered(kind, key, v) });
  }

  get count() { return this.#changes.size; }
  get state() {
    const s = this.#sel, d = this.#drag;
    return { phase: this.#phase, pointed: this.#pointed ? nameOf(this.#win, this.#pointed, this.#ctx) : null, selected: s ? { name: s.name, copies: s.copies.length, text: cut(words(s.el), 40) } : null,
      drag: d ? { kind: d.kind, props: d.props, value: d.value, words: d.said, off: d.off, line: d.line ? { axis: d.line.axis, at: d.line.at, kind: d.line.kind ?? null } : null, lines: d.lines.map((l) => [l.v, l.kind ?? 'column', l.friend?.text ?? null]), steps: d.cands.map((c) => c.v) } : null,
      changes: [...this.#changes.values()].map((c) => ({ words: c.words, to: Object.fromEntries(c.to), level: c.level })),
      level: (() => { const c = this.#mine(); return c ? { ...this.#levelState(c), follows: this.#follows(c, c.level).length, token: c.token.var ? { name: c.token.name, var: c.token.var, uses: c.token.els.length } : { why: c.token.why }, one: { ok: c.oneOk, why: c.oneWhy }, site: c.site, variant: c.every.variant ? c.every.variant.words : null } : null; })() };
  }
  // what the written code is held to: the parts the level changed (for a token, the part it was made on)
  get checks() { return [...this.#changes.values()].map((c) => ({ els: c.level === 'token' ? [c.one] : this.#follows(c, c.level), to: [...c.to] })); }

  async open() {
    const scope = this.#scope, run = this.#run;
    // a dev server slow to hand over its stylesheet is not waited on: the tokens its classes use are on :root
    scope.timeout(() => { if (run === this.#run) this.#ready(true, fromRoot(this.#win, blankTheme())); }, 2500);
    const theme = await scope.wait(themeOf(this.#win).catch(() => fromRoot(this.#win, blankTheme())));
    if (run !== this.#run) return;
    this.#ready(false, theme);
  }
  #ready(slow, theme) {
    if (!this.#send(slow ? 'slow' : 'read')) return;
    this.#fresh();
    this.#theme = theme; this.#spell = speller(theme);
    this.#enter();
    this.#io.say('Point at a part of the page and click it · Alt takes the part round it', 'sky');
  }

  close() {
    if (!this.#send('close')) return;
    this.#run++;
    this.#fresh();
    this.#asks.close();
    if (!this.#held) putBack(this.#snap);
    this.#clear(); this.#chip?.remove(); this.#chip = null; this.#catch?.remove(); this.#catch = null; this.#lv = null;
  }

  /** The preview, handed to the view to keep on the page while it is written. */
  hold() {
    const snap = this.#snap; this.#held = true;
    this.close();
    return [{ back: () => putBack(snap), tidy: () => {} }];
  }

  // a key the view passes on before its own: true when it is the edit's
  key(e) {
    if (e.key === 'Alt') {
      if (this.#phase === 'dragging') { e.preventDefault(); this.#move(this.#lastPointer, e.type === 'keydown'); return true; }
      if (e.type !== 'keydown' || e.repeat) return true;
      e.preventDefault(); this.#climb(); return true;
    }
    if (e.type !== 'keydown') return false;
    if (e.key === 'Escape' && this.#phase === 'dragging') { e.preventDefault(); this.#cancel(); return true; }
    // where the change in hand lands: 1 only this one, 2 every copy, 3 the token (3 again reads the site's pages)
    if (/^[123]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && this.#phase === 'chosen' && this.#mine()) { e.preventDefault(); this.#choose(LEVELS[Number(e.key) - 1]); return true; }
    if ((e.key === 'a' || e.key === 'A') && !e.metaKey && !e.ctrlKey && !e.altKey && this.#phase === 'chosen') { e.preventDefault(); this.#align(); return true; }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && this.#phase === 'chosen') { e.preventDefault(); this.#nudge(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey); return true; }
    return false;
  }

  // ── states ────────────────────────────────────────────────────────────────

  // what each state listens for and draws, opened right after the send that entered it
  #enter() {
    const scope = this.#scope, win = this.#win;
    if (this.#phase === 'closed') return;
    this.#paint();
    if (this.#phase === 'dragging') return; // the catch takes the pointer (#grab)
    const ours = (t) => t === this.#root.host || this.#root.host?.contains(t);
    // pointing outlines the part under the pointer; the page's own press and click are kept from it, so a card that is
    // a link is taken, not followed
    scope.listen(win, 'pointermove', (e) => {
      this.#lastPointer = { x: e.clientX, y: e.clientY, alt: e.altKey }; this.#movedAt = performance.now();
      if (ours(e.target)) { if (this.#pointed) { this.#pointed = null; this.#paintHover(); } return; }
      const levels = levelsAt(win, e.target, this.#root.host);
      if (levels[0] !== this.#levels[0]) this.#hoverUp = 0;
      this.#levels = levels;
      const next = levels[Math.min(this.#hoverUp, levels.length - 1)] ?? null;
      if (next !== this.#pointed) { this.#pointed = next; this.#paintHover(); }
    }, { passive: true, capture: true });
    scope.listen(win, 'pointerdown', (e) => { if (!ours(e.target)) e.preventDefault(); }, true);
    scope.listen(win, 'mousedown', (e) => { if (!ours(e.target)) e.preventDefault(); }, true);
    scope.listen(win, 'click', (e) => {
      if (ours(e.target)) return;
      e.preventDefault(); e.stopPropagation();
      const el = this.#pointed ?? levelsAt(win, e.target, this.#root.host)[0];
      if (el) this.#pick(el);
    }, true);
    // a handle pressed: the drag starts
    scope.listen(this.#layer, 'pointerdown', (e) => {
      const h = e.target.closest?.('[data-handle]'); if (!h || this.#phase !== 'chosen') return;
      e.preventDefault(); e.stopPropagation();
      this.#grab(h, e);
    });
    // pointing at a handle says what it is and its value now, beside it
    scope.listen(this.#layer, 'pointerover', (e) => { const h = e.target.closest?.('[data-handle]'); if (h) this.#tip(h); });
    scope.listen(this.#layer, 'pointerout', (e) => { const h = e.target.closest?.('[data-handle]'); if (h && !h.contains(e.relatedTarget)) this.#tip(null); });
    scope.listen(win, 'resize', () => this.#paint(), { passive: true });
  }

  #pick(el) {
    if (!this.#send('pick')) return;
    this.#fresh();
    const copies = copiesOf(this.#win, el, this.#calls());
    this.#sel = { el, copies, name: nameOf(this.#win, el, this.#ctx, copies.length) };
    this.#pointed = null; this.#hoverUp = 0;
    this.#paintHover();
    this.#enter();
    this.#sayChosen();
  }

  // Alt: the part round the one outlined (or, with nothing outlined, round the one in hand)
  #climb() {
    if (this.#phase === 'pointing' || (this.#phase === 'chosen' && this.#pointed)) {
      if (!this.#levels.length) return;
      this.#hoverUp = (this.#hoverUp + 1) % this.#levels.length;
      this.#pointed = this.#levels[this.#hoverUp]; this.#paintHover();
      return;
    }
    if (this.#phase !== 'chosen' || !this.#sel) return;
    const up = levelsAt(this.#win, this.#sel.el.parentElement, this.#root.host)[0];
    if (up) this.#pick(up);
  }

  // ── the handles ───────────────────────────────────────────────────────────

  #clear(which = '.ed') { for (const e of [...this.#layer.querySelectorAll(which)]) e.remove(); }
  #box(el) { const r = el.getBoundingClientRect(); return { x: r.left + this.#win.scrollX, y: r.top + this.#win.scrollY, w: r.width, h: r.height, r }; }
  #mk(cls, b, extra = '') { const e = this.#win.document.createElement('div'); e.className = `ed ${cls}`; e.style.cssText = `left:${r1(b.x)}px;top:${r1(b.y)}px;width:${r1(Math.max(0, b.w))}px;height:${r1(Math.max(0, b.h))}px;${extra}`; this.#layer.append(e); return e; }

  #paintHover() {
    this.#clear('.ed-hover, .ed-tip.hov');
    const el = this.#pointed; if (!el || (this.#sel && el === this.#sel.el)) return;
    const b = this.#box(el); this.#mk('ed-hover', { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 });
    // its name, and how many the page draws from the same line, above it: one pill, beside the part, not on it
    const n = copiesOf(this.#win, el, this.#calls()).length, name = nameOf(this.#win, el, this.#ctx, n);
    this.#pill(`${name}${n > 1 ? ` · ${n} alike` : ''}`, b, 'hov');
  }

  #pill(text, b, cls = '', hue = 'sky') {
    const doc = this.#win.document, p = doc.createElement('span'), wide = doc.documentElement.scrollWidth;
    p.className = `pl-pill role ed ed-tip ${cls}`; p.dataset.hue = hue; p.textContent = text;
    // above it, else below, else to its left or right: the first place that sits on no words (the part's own aside).
    // Its width is guessed from its letters until it is drawn.
    const w = 16 + text.length * 6.6, h = 20, top = this.#win.scrollY + 2;
    const clear = (x, y) => x >= 0 && x + w <= wide && y >= top && !(this.#reading?.solid ?? []).some((u) => u.words && x + w > u.x && x < u.x + u.w && y + h > u.y && y < u.y + u.h && !(u.x >= b.x - 1 && u.y >= b.y - 1 && u.x + u.w <= b.x + b.w + 1 && u.y + u.h <= b.y + b.h + 1));
    const tries = [[b.x, b.y - h - 6], [b.x, b.y + b.h + 6], [b.x - w - 8, b.y], [b.x + b.w + 8, b.y]].map(([x, y]) => [Math.max(4, Math.min(x, wide - w - 4)), y]);
    const [x, y] = tries.find(([x, y]) => clear(x, y)) ?? tries[b.y - h - 6 < top ? 1 : 0];
    p.style.cssText = `left:${r1(x)}px;top:${r1(y)}px;opacity:1`;
    this.#layer.append(p); return p;
  }

  // Everything drawn for the part in hand, from where things are now: its outline, its copies', its padding sides, the
  // gaps it holds and the one after it, the grips on edges whose size is written
  #paint() {
    this.#paintedAt = performance.now();
    this.#clear('.ed:not(.ed-chip):not(.ed-hover):not(.hov):not(.handle):not(.ed-lv)');
    const S = this.#sel; if (!S || !S.el.isConnected) { this.#paintLevel(); return; }
    const win = this.#win, el = S.el, b = this.#box(el), s = win.getComputedStyle(el);
    // what follows the part in hand: its copies, or, once a change is made, what the level it lands at changes (a
    // level pointed at on the control is outlined dashed, before it is chosen)
    const mine = this.#mine(), level = this.#peek ?? mine?.level, follow = mine ? this.#follows(mine, level) : S.copies;
    for (const c of follow.slice(0, 200)) if (c !== el) { const q = this.#box(c); this.#mk(mine && (level === 'token' || this.#peek) ? `ed-follow${this.#peek ? ' peek' : ''}` : 'ed-copy', { x: q.x - 2, y: q.y - 2, w: q.w + 4, h: q.h + 4 }); }
    this.#mk('ed-sel', { x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 });
    const d = this.#drag, held = (kind) => d && d.kind === kind;
    const bw = SIDES.map((x) => px(s.getPropertyValue(`border-${x}-width`))), p = PAD.map((x) => px(s.getPropertyValue(x)));
    const ix = b.x + bw[3], iy = b.y + bw[0], iw = b.w - bw[1] - bw[3], ih = b.h - bw[0] - bw[2];
    // a part of words alone (no box, no padding) has no sides to take: its type is changed with the arrows
    const words0 = ownText(el) && !drawnBox(win, el, s) && p.every((v) => v === 0);
    if (!words0) {
      const GRAB = 8, pads = [
        { side: 0, axis: 'y', band: { x: ix, y: iy, w: iw, h: p[0] }, hit: { x: ix, y: iy, w: iw, h: Math.max(GRAB, p[0]) } },
        { side: 2, axis: 'y', band: { x: ix, y: iy + ih - p[2], w: iw, h: p[2] }, hit: { x: ix, y: iy + ih - Math.max(GRAB, p[2]), w: iw, h: Math.max(GRAB, p[2]) } },
        { side: 3, axis: 'x', band: { x: ix, y: iy + p[0], w: p[3], h: ih - p[0] - p[2] }, hit: { x: ix, y: iy + p[0], w: Math.max(GRAB, p[3]), h: ih - p[0] - p[2] } },
        { side: 1, axis: 'x', band: { x: ix + iw - p[1], y: iy + p[0], w: p[1], h: ih - p[0] - p[2] }, hit: { x: ix + iw - Math.max(GRAB, p[1]), y: iy + p[0], w: Math.max(GRAB, p[1]), h: ih - p[0] - p[2] } },
      ];
      // too small a part to hold four handles and its words: only its sides with padding are drawn
      for (const h of pads) {
        if (h.hit.w < 6 || h.hit.h < 6) continue;
        const e = this.#mk(`ed-band pad ${h.axis}${p[h.side] < 1 ? ' none' : ''}`, h.hit); e.dataset.handle = `pad-${h.side}`;
        const inner = this.#win.document.createElement('i'); inner.style.cssText = `left:${r1(h.band.x - h.hit.x)}px;top:${r1(h.band.y - h.hit.y)}px;width:${r1(Math.max(1, h.band.w))}px;height:${r1(Math.max(1, h.band.h))}px;inset:auto`;
        e.append(inner);
        if (held('pad') && d.props.includes(PAD[h.side])) e.dataset[d.props.length > 1 && d.props[0] !== PAD[h.side] ? 'pair' : 'held'] = '';
      }
    }
    // the spaces it holds between its parts (its own gap), and the space after it, which its container's gap makes
    for (const g of this.#gaps(el)) { const e = this.#mk(`ed-band gap ${g.axis}${g.axis === 'y' ? ' down' : ''}${g.w < 1 && g.h < 1 ? ' none' : ''}`, g.hit); e.dataset.handle = g.id; const i = this.#win.document.createElement('i'); e.append(i); if (held('gap') && d.id === g.id) e.dataset.held = ''; }
    for (const g of this.#grips(el, b)) { const e = this.#mk(`ed-grip ${g.axis}`, g.hit); e.dataset.handle = g.id; e.append(this.#win.document.createElement('i')); if (d?.id === g.id) e.dataset.held = ''; }
    if (d) this.#paintDrag();
    this.#paintLevel();
  }

  // The spaces a gap handle stands for: between the part's own children, and between it and the part after it
  #gaps(el) {
    const win = this.#win, out = [], s = win.getComputedStyle(el), GRAB = 8;
    // a space is a handle only where it is the value written: a row spread by justify-content, or held apart by
    // something else, has a space no gap draws, and dragging a gap there would move nothing
    const space = (a, b, axis, id, owner, prop) => {
      const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(), sx = win.scrollX, sy = win.scrollY;
      const os = win.getComputedStyle(owner), is = axis === 'x' ? B.left - A.right : B.top - A.bottom;
      const want = prop === 'margin-top' || prop.startsWith('margin-bottom') ? Math.max(px(win.getComputedStyle(a).marginBottom), px(win.getComputedStyle(b).marginTop)) : px(os.getPropertyValue(prop));
      if (Math.abs(is - want) > 1.5) return;
      if (axis === 'x') { const x = A.right, w = B.left - A.right, y = Math.min(A.top, B.top), h = Math.max(A.bottom, B.bottom) - y; if (w < -1) return; out.push({ id, axis, owner, prop, w, h, hit: { x: x + sx + Math.min(0, (w - GRAB) / 2), y: y + sy, w: Math.max(GRAB, w), h } }); }
      else { const y = A.bottom, h = B.top - A.bottom, x = Math.min(A.left, B.left), w = Math.max(A.right, B.right) - x; if (h < -1) return; out.push({ id, axis, owner, prop, w, h, hit: { x: x + sx, y: y + sy + Math.min(0, (h - GRAB) / 2), w, h: Math.max(GRAB, h) } }); }
    };
    // its own: each pair of neighbours on a row (column-gap) or in a column (row-gap)
    if (flow(s)) {
      const kids = shownKids(win, el), seen = new Set();
      for (let k = 0; k + 1 < kids.length; k++) {
        const a = kids[k], b = kids[k + 1], A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
        const across = Math.abs(A.top - B.top) < 2 || (A.top < B.bottom - 1 && B.top < A.bottom - 1 && B.left >= A.right - 1);
        if (across) { space(a, b, 'x', `gap-own-x-${k}`, el, 'column-gap'); seen.add('x'); }
        else { space(a, b, 'y', `gap-own-y-${k}`, el, 'row-gap'); seen.add('y'); }
      }
    }
    // the one after it: its container's gap, or the margin that holds the next part off it
    const P = el.parentElement; if (!P) return out;
    const ps = win.getComputedStyle(P), sibs = shownKids(win, P), next = sibs[sibs.indexOf(el) + 1];
    if (next) {
      const A = el.getBoundingClientRect(), B = next.getBoundingClientRect(), across = Math.abs(A.top - B.top) < 2 && B.left >= A.right - 1;
      if (flow(ps)) space(el, next, across ? 'x' : 'y', 'gap-after', P, across ? 'column-gap' : 'row-gap');
      else if (!across) space(el, next, 'y', 'gap-after', next, px(win.getComputedStyle(el).marginBottom) > 0 && !(px(win.getComputedStyle(next).marginTop) > 0) ? 'margin-bottom@self' : 'margin-top');
    }
    return out.filter((g) => g.hit.w >= 4 && g.hit.h >= 4);
  }

  // A part's edge is a handle only where its width (or height) is written as a length: a width set by its container, a
  // percentage or the words it holds is the layout's, and a fixed number there would stop it adapting
  #grips(el, b) {
    const out = [];
    for (const [prop, axis] of [['width', 'x'], ['height', 'y']]) {
      const w = declaredBy(this.#win, el, prop);
      if (!w || w.inline || !/px|rem|var\(--spacing/.test(w.value ?? '') || /%|vw|vh|auto|fit|min|max/.test(w.value ?? '')) continue;
      out.push({ id: `size-${prop}`, axis, prop, hit: axis === 'x' ? { x: b.x + b.w - 6, y: b.y + Math.max(0, b.h / 2 - 16), w: 12, h: Math.min(32, b.h) } : { x: b.x + Math.max(0, b.w / 2 - 16), y: b.y + b.h - 6, w: Math.min(32, b.w), h: 12 } });
    }
    return out;
  }

  // ── the page's steps for a value ──────────────────────────────────────────

  // Every value a space may land on, each with what it is to this page: a token the project declares, a value its
  // code writes again and again on its spacing step (survey.js `spacing`), nothing, and the value as written now, which
  // stays reachable (interaction-principles 18). A value the page writes off its own step is not one of its steps.
  #spaceSteps(now) {
    const R = this.#reading?.spacing, off = new Set(R?.scale?.off ?? []), out = [];
    const add = (v, x) => { const have = out.find((c) => Math.abs(c.v - v) < 0.5); if (have) Object.assign(have, { ...x, ...have, token: have.token ?? x.token, uses: have.uses ?? x.uses }); else out.push({ v, ...x }); };
    for (const t of this.#theme.spacing) add(t.v, { token: t.name });
    // (counted by the elements that write it: one box with 18px on four sides is one choice, not four)
    for (const [v] of R?.values ?? []) { const els = new Set((R?.where?.get?.(v) ?? []).map((w) => w.el)).size; if (els >= 2 && !off.has(v) && v <= 160) add(v, { uses: this.#usesOf(v), n: els }); }
    add(0, { zero: true });
    add(now, { written: true });
    return out.sort((a, b) => a.v - b.v);
  }
  // what a value is used for on the page, in a designer's words: "padding in 4 cards", "gaps in 3 rows"
  #usesOf(v) {
    const where = this.#reading?.spacing?.where, list = where?.get?.(v) ?? where?.get?.(Math.round(v * 100) / 100) ?? [];
    if (!list.length) return null;
    const by = new Map();
    for (const { el, property } of list) { if (!el.isConnected) continue; const what = property.startsWith('padding') ? 'padding' : /gap/.test(property) ? 'gap' : 'margin', k = `${what}|${nameOf(this.#win, el, this.#ctx)}`; (by.get(k) ?? by.set(k, new Set()).get(k)).add(el); }
    // a named part (cards, rows, buttons) says more than a plain box, so it is said first when there is one
    const top = [...by].sort((a, b) => (a[0].endsWith('|Box') - b[0].endsWith('|Box')) || b[1].size - a[1].size)[0]; if (!top) return null;
    const [what, name] = top[0].split('|'), n = top[1].size;
    return `${what === 'padding' ? 'padding of' : what === 'gap' ? 'gaps in' : 'space round'} ${n > 1 ? `${n} ` : 'a '}${plural(name, n)}`;
  }
  // the lines other things keep that a part's left (or right) content edge could land on, near it on the page
  #lines(type, b) {
    const at = (this.#reading?.recipe?.lines?.at ?? []).filter((l) => l.type === type && l.things >= 3 && l.to >= b.y - 600 && l.from <= b.y + b.h + 600);
    return at.map((l) => ({ x: l.x, from: l.from, to: l.to, things: l.things }));
  }
  // the words of the thing that keeps a line, nearest the part: to say what an edge lines up with
  // (and where they are, so the line is drawn between the part and that thing only)
  #lineFriend(x, b) {
    const sh = this.#reading?.shape; let best = null, bd = Infinity;
    (sh?.units ?? []).forEach((u, i) => { if (u.kind !== 'text' || !sh.texts[i] || (Math.abs(u.x - x) > 1.5 && Math.abs(u.x + u.w - x) > 1.5)) return; if (u.x >= b.x - 1 && u.x + u.w <= b.x + b.w + 1 && u.y >= b.y - 1 && u.y + u.h <= b.y + b.h + 1) return; const d = Math.min(Math.abs(u.y - (b.y + b.h)), Math.abs(u.y + u.h - b.y)); if (d < bd) { bd = d; best = i; } });
    return best == null ? null : { text: cut(sh.texts[best], 24), box: sh.units[best] };
  }

  // the type levels a size steps through: the project's own sizes when it names three or more, else the sizes its
  // type scale keeps (chance.js `scale`), else the sizes its text is set in more than once
  #typeSteps(now) {
    const out = [], add = (v, x) => { const have = out.find((c) => Math.abs(c.v - v) < 0.26); if (have) Object.assign(have, { token: have.token ?? x.token, role: have.role ?? x.role }); else out.push({ v, ...x }); };
    const own = this.#theme.text, rec = this.#reading?.recipe;
    if (own.length >= 3) for (const t of own) add(t.v, { token: t.name });
    else if (rec?.scale?.on?.length >= 3) for (const o of rec.scale.on) add(o.size, {});
    else for (const [v, n] of rec?.type ?? []) if (n >= 2) add(v, {});
    for (const r of this.#reading?.roles?.list ?? []) if (/heading|text|link|control/.test(r.kind)) { const c = out.find((x) => Math.abs(x.v - r.size) < 0.26); if (c && !c.role) c.role = r.name; }
    add(now, { written: true });
    return out.sort((a, b) => a.v - b.v);
  }
  #weightSteps(now) {
    const set = new Set([...(this.#reading?.roleEls ?? []).map((x) => x.weight).filter(Boolean), ...this.#theme.weight.map((t) => t.v)]);
    set.add(now);
    return [...set].sort((a, b) => a - b);
  }

  // ── changing values ──────────────────────────────────────────────────────

  // The value set on every element, as the preview: what the page drew is kept before the first change to each, and
  // moves there as one body on the overlay's spring (a short one while a drag follows the hand)
  #set(els, pairs, ms) {
    const calm = this.#io.calm;
    for (const el of els) {
      if (!this.#snapped.has(el)) { this.#snapped.add(el); this.#snap.push(...snapshot([el])); }
      const now = this.#now.get(el) ?? this.#now.set(el, new Map()).get(el);
      if (!calm && ms) el.style.setProperty('transition', pairs.map(([p]) => `${p} ${ms}ms ${SPRING}`).join(', '));
      // what the page drew for each property, read before the first change to it: with no transition running (reduced
      // motion) the computed value is the new one at once, so it is never read after (found by a test)
      const base = this.#base.get(el) ?? this.#base.set(el, new Map()).get(el);
      for (const [p] of pairs) if (!base.has(p)) base.set(p, this.#win.getComputedStyle(el).getPropertyValue(p));
      const i0 = this.#inline0.get(el) ?? this.#inline0.set(el, new Map()).get(el);
      for (const [p] of pairs) if (!i0.has(p)) i0.set(p, el.style.getPropertyValue(p));
      for (const [p, v] of pairs) { el.style.setProperty(p, v); now.set(p, v); }
    }
  }
  // One change, kept by what it changes on which parts: a second drag of the same side updates it. `from` is what the
  // page drew before any change.
  // `meta` (when the change is new): the part it is made on, what writes its value now, its name: what each level
  // it can land at changes. → the change, or null when it is back where the page had it
  #record(set, group, els, pairs, what, meta = null) {
    const key = `${set}|${group}`;
    let c = this.#changes.get(key);
    if (!c) c = { key, set, group, els, from: new Map(), to: new Map(), what: '', words: '', shown: [], ...(this.#keptLevels.get(key) ?? this.#levelsOf(els, meta, key)), level: this.#levelFor.get(key) ?? 'every' };
    // (what the page had is read on the part the change was made on: copies drawn in different variants differ)
    const rep = c.one && els.includes(c.one) ? c.one : els[0], s0 = this.#win.getComputedStyle(rep);
    for (const [p, v] of pairs) { if (!c.from.has(p)) c.from.set(p, this.#orig(rep, p) ?? this.#base.get(rep)?.get(p) ?? s0.getPropertyValue(p)); c.to.set(p, v); }
    c.what = what; c.words = this.#wordsOf(c);
    // a change that is back where the page had it is no change
    const back = [...c.to].every(([p, v]) => px(v) === px(c.from.get(p)) && String(v).trim() === String(c.from.get(p)).trim() || px(v) === px(c.from.get(p)) && /px$/.test(v));
    if (back) {
      // (what each level changes is kept: the same drag may take the value away again)
      const { part, one, name, every, token, oneOk, oneWhy, oneSame, site, takeover, takeoverWords, others } = c; this.#keptLevels.set(key, { part, one, name, every, token, oneOk, oneWhy, oneSame, site, takeover, takeoverWords, others });
      this.#changes.delete(key); this.#unshow(c); if (this.#current === key) this.#current = null;
    } else { this.#changes.set(key, c); this.#current = key; }
    this.#offerWrite();
    return back ? null : c;
  }
  #orig(el, p) { for (const c of this.#changes.values()) if (c.els.includes(el) && c.from.has(p)) return c.from.get(p); return null; }
  #idOf(el) { if (!this.#setId.has(el)) this.#setId.set(el, ++this.#sets); return this.#setId.get(el); }
  #offerWrite() {
    const n = this.#changes.size;
    this.#io.offer(n ? 'write' : null);
    this.#io.list([...this.#changes.values()].map((c) => c.words));
  }


  // ── where a change lands (level.js) ───────────────────────────────────────

  // What a new change needs to know of the part it is made on, read before the preview changes it: the element that is
  // this one, what writes the value now (its class, its token), and its name
  #metaFor(el, prop, name, group, owner = el) {
    const key = `${this.#idOf(owner)}|${group}`;
    if (this.#changes.has(key)) return null;
    return { one: el, w: el ? declared(this.#win, el, prop) : null, name, part: this.#sel?.el ?? el };
  }
  // The three places a change can land, each with what it changes: this one; every copy (or every part of its
  // variant); the token its value comes from, with everything on the page that uses it
  #levelsOf(els, meta, key) {
    const win = this.#win, one = meta?.one ?? els[0], name = meta?.name ?? 'Part', w = meta?.w ?? null;
    const variant = w?.cls ? variantOf(win, one, w.cls, name) : null;
    const every = variant ? { els: variant.els, variant } : { els };
    let token = tokenOf(win, w, this.#theme);
    if (token.var) {
      const u = tokenUsers(win, token.var, this.#root.host);
      token = u.els.length ? { ...token, els: u.els, classes: u.classes, was: win.getComputedStyle(win.document.documentElement).getPropertyValue(token.var).trim(), wasPx: inPx(win, win.getComputedStyle(win.document.documentElement).getPropertyValue(token.var)) }
        : { why: `your ${token.name} token is written into its classes as a number (@theme inline), so a change to it cannot be shown here` };
    }
    const same = every.els.length === 1 && every.els[0] === one;
    // what every copy is called together: its name when they all have it, else the word their names share ("Primary
    // button" and "Secondary button" drawn from one line are buttons)
    const names = [...new Set(every.els.slice(0, 12).map((e) => (e === one ? name : nameOf(win, e, this.#ctx))))];
    const tail = (n) => n.toLowerCase().replace(/, .*$/, '').split(/\s+/).at(-1);
    every.name = names.length <= 1 ? name : names.every((n) => tail(n) === tail(name)) ? tail(name) : 'part';
    return { part: meta?.part ?? one, one, name, every, token, level: this.#levelFor.get(key) ?? 'every', oneOk: same ? true : null, oneWhy: null, oneSame: same, site: null, takeover: null, takeoverWords: null, others: null };
  }
  // the change the level control is for, when it was made on the part in hand
  #mine() { const c = this.#current ? this.#changes.get(this.#current) : null; return c && this.#sel && c.part === this.#sel.el ? c : null; }
  #follows(c, level) { return level === 'one' ? [c.one] : level === 'token' ? (c.token.els ?? []) : c.every.els; }
  // the token's new value, and the line height a text size brings with it when the theme writes that as a length
  #tokenPairs(c) {
    const t = c.token, to = c.to, v = t.kind === 'text' ? to.get('font-size') : t.kind === 'weight' ? to.get('font-weight') : [...to.values()][0], out = [[t.var, v]];
    const lh = t.kind === 'text' && to.has('line-height') ? this.#theme.leading.get(t.name) : null;
    if (lh && /(px|rem)$/.test(lh.trim())) out.push([`${t.var}--line-height`, to.get('line-height')]);
    return out;
  }
  #targets(c) {
    if (c.level === 'token' && c.token.var) { const root = this.#win.document.documentElement; return this.#tokenPairs(c).map(([p, v]) => [root, p, v]); }
    return (c.level === 'one' ? [c.one] : c.every.els).flatMap((el) => [...c.to].map(([p, v]) => [el, p, v]));
  }
  // The change shown at its level: what it set before and does not set now is put back, the rest set (a token on the
  // page's root, so everything that uses it follows at once)
  #show(c, ms = 0) {
    const want = this.#targets(c), root = this.#win.document.documentElement;
    for (const [el, p] of c.shown) if (!want.some(([e, q]) => e === el && q === p)) this.#unset(el, p);
    const by = new Map(); for (const [el, p, v] of want) (by.get(el) ?? by.set(el, []).get(el)).push([p, v]);
    for (const [el, pairs] of by) this.#set([el], pairs, el === root ? 0 : ms);
    c.shown = want.map(([el, p]) => [el, p]);
  }
  #unshow(c) { for (const [el, p] of c.shown ?? []) this.#unset(el, p); c.shown = []; }
  #unset(el, p) { const was = this.#inline0.get(el)?.get(p); if (was) el.style.setProperty(p, was); else el.style.removeProperty(p); this.#now.get(el)?.delete(p); }
  #wordsOf(c) {
    const lname = c.name.toLowerCase().replace(/, .*$/, '');
    const where = c.level === 'one' ? `only this ${lname}` : c.level === 'token' ? `your ${c.token.name} token` : this.#everyWords(c);
    return `${c.what} · ${where}`;
  }
  // `file:line` of the line that draws an element, from its stamp
  #lineAt(el) { const m = /([^/]+):(\d+):\d+#/.exec(el?.getAttribute?.(STAMP) ?? ''); return m ? ` · ${m[1]}:${m[2]}` : ''; }

  // Every copy, by the part's name (names.js): "every primary button", "all 4 stat cards". A variant's value is said
  // once, where the name already says it ("primary" in "Primary button")
  #everyWords(c) {
    const n = c.every.els.length, v = c.every.variant, lname = c.name.toLowerCase().replace(/, .*$/, '');
    if (v?.prop) { const val = String(v.value ?? 'default').toLowerCase(); return `every ${lname.split(/\s+/).includes(val) ? '' : `${val} `}${lname}`; }
    const all = c.every.name ?? c.name;
    if (v) return `all ${n} ${plural(all, n)} drawn like it`;
    return n > 1 ? `all ${n} ${plural(all, n)}` : `the ${lname}`;
  }
  #levelState(c) {
    const n = c.every.els.length, lname = c.name.toLowerCase().replace(/, .*$/, ''), every = this.#everyWords(c);
    return { level: c.level, options: [
      { level: 'one', label: n > 1 ? `This ${lname}` : 'This one', refused: c.oneWhy, busy: c.oneOk == null && !c.oneWhy && this.#asks.can },
      { level: 'every', label: n > 1 || c.every.variant ? `${every[0].toUpperCase()}${every.slice(1)}` : 'Its line' },
      { level: 'token', label: c.token.var ? `${c.token.name} token` : 'Token', refused: c.token.why ?? null },
    ] };
  }
  // The control beside the part in hand, once a change is made on it: drawn once, moved with the part
  #paintLevel() {
    const c = this.#mine(), S = this.#sel;
    if (!c || !S?.el.isConnected || !['chosen', 'dragging'].includes(this.#phase)) { this.#lv?.remove(); this.#lv = null; return; }
    const state = this.#levelState(c), sig = JSON.stringify(state);
    if (!this.#lv?.isConnected) { this.#lv = this.#win.document.createElement('div'); this.#lv.className = 'ed ed-lv'; this.#layer.append(this.#lv); }
    const box = this.#lv;
    if (box.dataset.sig !== sig) { levelControl(box, state, { pick: (l) => this.#choose(l), peek: (l) => this.#peekAt(l) }); box.dataset.sig = sig; }
    // placed again only when the part has moved or the control has changed size; while a drag follows the hand, only
    // when the part has grown under it
    const b = this.#box(S.el), w = box.offsetWidth || 260, h = box.offsetHeight || 32, at = [b.x, b.y, b.w, b.h, w, h].map(Math.round).join();
    if (box.dataset.at === at) return;
    const x0 = parseFloat(box.style.left), y0 = parseFloat(box.style.top);
    if (this.#phase === 'dragging' && box.dataset.at && !(x0 < b.x + b.w && x0 + w > b.x && y0 < b.y + b.h && y0 + h > b.y)) return;
    box.dataset.at = at;
    box.style.visibility = 'hidden';
    const [x, y] = this.#spot(w, h, b);
    box.style.left = `${r1(x)}px`; box.style.top = `${r1(y)}px`; box.style.visibility = '';
  }
  // Beside the part, never on it: above it, at its sides or below, slid along each, at the place that covers the
  // fewest words (none, where there is room), the nearest of those. The words are looked for where they are drawn now
  // (the page may have moved since it was read)
  #spot(w, h, b) {
    const win = this.#win, wide = win.document.documentElement.scrollWidth, top = win.scrollY + 2, G = 10;
    // words are looked for over the whole control and a 4px margin round it, finely enough that a short label under
    // its edge is not missed between two looks (found by looking: the control sat on a card's "Hours out")
    const M = 4, I = Math.max(8, Math.ceil(w / 16)), J = Math.max(4, Math.ceil(h / 8));
    const covers = (x, y) => { let n = 0; for (let i = 0; i <= I; i++) for (let j = 0; j <= J; j++) if (this.#wordsAt(x - M + ((w + 2 * M) * i) / I, y - M + ((h + 2 * M) * j) / J)) n++; return n; };
    const along = (from, to) => [0, 0.25, 0.5, 0.75, 1].map((k) => from + (to - from) * k);
    const tries = [
      ...along(b.x, b.x + b.w - w).concat(along(b.x - w, b.x + b.w)).map((x) => [x, b.y - h - G]),
      ...along(b.y, b.y + b.h - h).flatMap((y) => [[b.x - w - G, y], [b.x + b.w + G, y]]),
      ...along(b.x, b.x + b.w - w).concat(along(b.x - w, b.x + b.w)).map((x) => [x, b.y + b.h + G]),
      // and further along its row and its column, for a small part whose every side is close to words (a button in a
      // row of buttons): the first clear place, out to a screen's width
      ...Array.from({ length: 16 }, (_, k) => [[b.x + b.w + G + (k + 1) * 32, b.y + (b.h - h) / 2], [b.x - w - G - (k + 1) * 32, b.y + (b.h - h) / 2], [b.x, b.y - h - G - (k + 1) * 16], [b.x, b.y + b.h + G + (k + 1) * 16]]).flat(),
    ].map(([x, y]) => [Math.max(4, Math.min(x, wide - w - 4)), y])
      // never over the part itself, nor off the top of the page
      .filter(([x, y]) => y >= top && !(x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y));
    let best = null, least = Infinity, near = Infinity;
    for (const [x, y] of tries) {
      const n = covers(x, y); if (n > least) continue;
      const d = Math.hypot(Math.max(b.x - (x + w), x - (b.x + b.w), 0), Math.max(b.y - (y + h), y - (b.y + b.h), 0)) + Math.abs(x - b.x) * 0.05;
      if (n < least || d < near) { least = n; near = d; best = [x, y]; }
    }
    return best ?? [Math.max(4, b.x), b.y + b.h + G];
  }
  // whether a point of the page (page coordinates) is on words the page draws
  #wordsAt(x, y) {
    const win = this.#win, cx = x - win.scrollX, cy = y - win.scrollY, host = this.#root.host;
    if (cx < 0 || cy < 0 || cx >= win.innerWidth || cy >= win.innerHeight) return false;
    for (const e of win.document.elementsFromPoint(cx, cy)) {
      if (e === host || host?.contains(e)) continue;
      for (const n of e.childNodes) {
        if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
        const r = win.document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) if (cx >= q.left - 3 && cx <= q.right + 3 && cy >= q.top - 3 && cy <= q.bottom + 3) return true;
      }
    }
    return false;
  }

  // 1 2 3, or a press on the control: the change lands there, and the page shows what follows
  #choose(level) {
    const c = this.#mine(); if (!c) return;
    if ((level === 'token' && c.token.why) || (level === 'one' && c.oneWhy)) { this.#sayLevel(c, level); return; }
    if (level === 'token' && c.level === 'token') { this.#lookSite(c); return; }
    if (level !== c.level) { c.level = level; this.#levelFor.set(c.key, level); c.words = this.#wordsOf(c); this.#show(c, this.#io.calm ? 0 : BEAT.move); this.#offerWrite(); }
    this.#peek = null; this.#paint(); this.#sayLevel(c);
    if (level === 'one') this.#checkOne();
    // the outlines follow the parts as they move on the spring
    if (!this.#io.calm) { const until = performance.now() + BEAT.move + 60; this.#scope.frames((t) => { this.#paint(); return t < until; }); }
  }
  // a level pointed at on the control: what it would change, outlined dashed, and said, before the press
  #peekAt(level) {
    const c = this.#mine(); if (!c || this.#phase !== 'chosen') return;
    this.#peek = level && level !== c.level ? level : null;
    this.#paint(); this.#sayLevel(c, level ?? c.level);
  }
  // What a level changes, in plain words, in the bar
  #sayLevel(c, level = c.level) {
    const lname = c.name.toLowerCase().replace(/, .*$/, ''), n = c.every.els.length, v = c.every.variant;
    // this one alone: the copies it leaves, and whether they keep one value
    const left = c.els.filter((e) => e !== c.one), p0 = [...c.to.keys()][0], kept = new Set(left.map((e) => r1(px(this.#base.get(e)?.get(p0) ?? this.#win.getComputedStyle(e).getPropertyValue(p0)))));
    // (the bar shows its first part whole and drops the rest when it is short of room: what the level changes comes
    // first)
    if (level === 'one') {
      if (c.oneWhy) return this.#io.say(`Can't change this one alone: ${c.oneWhy}`, 'butter');
      if (c.oneSame) return this.#io.say(`Only this ${lname} changes · its line draws nothing else${this.#lineAt(c.one)}`, 'sky');
      const keep = `the other ${left.length} keep ${kept.size === 1 ? `${[...kept][0]}px` : 'theirs'}`;
      // where its component is rewritten to take the class: how, and that every other copy was measured keeping its look
      if (c.oneOk && c.takeover) return this.#io.say(`Only this ${lname} changes · ${keep}, measured · ${c.takeoverWords}`, 'sky');
      return this.#io.say(c.oneOk ? `Only this ${lname} changes · ${keep}` : `Only this ${lname} changes · finding where your code draws it…`, 'sky');
    }
    const every = this.#everyWords(c), Every = `${every[0].toUpperCase()}${every.slice(1)}`;
    if (level === 'every') return this.#io.say(v ? `${Every} changes, ${n} here · from ${v.prop ? `its ${v.prop}` : v.kind}${this.#lineAt(c.one)}` : `${Every} ${n > 1 ? 'change' : 'changes'}${this.#lineAt(c.one)}`, 'sky');
    if (c.token.why) return this.#io.say(`No token to change: ${c.token.why}`, 'butter');
    const k = c.token.els.length, site = c.site, used = site?.pages?.filter((p) => p.uses) ?? [];
    const head = `Your ${c.token.name} token: ${k} ${k === 1 ? 'place' : 'places'} here${site?.pages ? `, ${used.length} of ${site.pages.length} pages` : ''} ${k === 1 && !site?.pages ? 'follows' : 'follow'}`;
    const more = site?.pages ? (used.length ? ` · ${used.map((p) => p.path).slice(0, 4).join(', ')}` : '') : site?.reading ? ' · reading your other pages…' : site?.error ? ` · your pages could not be read: ${site.error}` : this.#asks.can ? ' · 3 again: your other pages' : '';
    return this.#io.say(`${head} · ${c.token.wasPx == null ? c.token.was : r1(c.token.wasPx)} → ${r1(px(this.#tokenPairs(c)[0][1]))}${c.token.kind === 'weight' ? '' : 'px'}${more}`, 'sky');
  }

  // Whether this one has a place of its own in the code, asked of the command once the hand has let go
  #checkOne() {
    const c = this.#mine(); if (!c || c.oneOk != null || c.oneWhy || !this.#asks.can || this.#asks.busy === 'looking') return;
    const a = this.#askFor([{ ...c, level: 'one' }]);
    if (!a.els.length) { c.oneOk = false; c.oneWhy = (a.skipped[0]?.reason ?? 'the page cannot say where it is written'); this.#paintLevel(); return; }
    this.#asks.check(c.key, a);
    this.#paintLevel();
  }
  #lookSite(c) {
    if (!this.#asks.can) { this.#io.say('Reading your other pages needs the window plumber shape --live opens', 'butter'); return; }
    if (this.#asks.busy === 'looking') { this.#io.say(`Your ${c.token.name} token · still reading your other pages…`, 'sky'); return; }
    const win = this.#win;
    c.site = { reading: true };
    this.#asks.look(c.key, { address: win.location.href, var: c.token.var, name: c.token.name, classes: c.token.classes, width: win.innerWidth });
    this.#io.say(`Your ${c.token.name} token: reading your other pages · it takes a while · keep going`, 'sky');
    this.#paintLevel();
  }
  // what the command said, kept on the change it was about
  #answered(kind, key, v) {
    const c = this.#changes.get(key); if (!c) return;
    if (kind === 'check') {
      // its component has to be rewritten to take the class: written only the way that leaves every other copy as it is
      if (v.ok && v.offers?.length) { const got = this.#prove(c, v.offers); v = got.how ? { ok: true } : { ok: false, why: got.why }; c.takeover = got.how ?? null; c.takeoverWords = got.words ?? null; }
      c.oneOk = v.ok; c.oneWhy = v.ok ? null : v.why;
      // chosen before the answer came: it goes back to every copy, and the bar says why
      if (!v.ok && c.level === 'one') { c.level = 'every'; this.#levelFor.set(key, 'every'); c.words = this.#wordsOf(c); this.#show(c, this.#io.calm ? 0 : BEAT.move); this.#offerWrite(); this.#paint(); this.#io.say(`Can't change this one alone: ${v.why}`, 'butter'); return; }
      if (this.#mine() === c && c.level === 'one') this.#sayLevel(c);
    } else if (kind === 'look') {
      c.site = v.error ? { error: v.error } : v;
      if (this.#mine() === c) this.#sayLevel(c, 'token');
    }
    this.#paintLevel();
  }

  // Each way its component can be rewritten to take a class passed to it (src/shape-edit-level.ts, Takeover), held to
  // the page: every other copy drawn with the classes the rewrite gives it, measured against what it draws now, and
  // every other place in the code that gives the component a class held to the stylesheet (the given class must already
  // win there, or the rewrite would change it). Measured with the preview off, in one task: nothing is drawn. → the
  // first way that changes nothing else { how, words }, or { why } the first that does
  #prove(c, offers) {
    const win = this.#win, els = c.others ?? [], lname = c.name.toLowerCase().replace(/, .*$/, '');
    const props = [...PAD, 'row-gap', 'column-gap', 'width', 'height', 'font-size', 'line-height', 'font-weight', 'letter-spacing', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right'];
    let first = null, got = null;
    this.#bare(() => {
      for (const o of offers) {
        let why = null;
        for (const p of o.pairs ?? []) {
          let w = null; try { w = classWins(win, p.drop, p.keep); } catch { w = null; }
          if (w !== true) { why = w === false ? `${p.at} gives it ${p.keep}, and its own ${p.drop} wins over that today, so that one would change` : `whether ${p.keep} (given at ${p.at}) or its own ${p.drop} wins cannot be measured on this page`; break; }
        }
        // a place that works out what it gives when it runs: its copy must be on this page (found by what it always
        // gives), where it is measured below as it is given
        for (const u of o.onPage ?? []) {
          if (why) break;
          const there = u.words.length && els.some((el) => { const g = (passedClass(el) ?? '').split(/\s+/); return u.words.every((w) => g.includes(w)); });
          if (!there) why = `what ${u.at} gives it is worked out when it runs, and its copy is not on this page to measure`;
        }
        // this one, with the class it is given: it must draw what the preview showed (a merge helper that takes a token of
        // yours for something else would keep the component's own)
        if (!why && o.self != null) {
          const el = c.one, was = el.getAttribute('class'), bare = !el.hasAttribute('style'), held = [...c.to.keys()].map((p) => [p, el.style.getPropertyValue(p)]);
          for (const [p] of held) el.style.removeProperty(p);
          el.style.setProperty('transition', 'none'); el.setAttribute('class', o.self);
          // (a class it is given that the page has not drawn yet has no rule to measure: then it is enough that none of the
          // classes it keeps sets the value)
          const mineNow = (was ?? '').split(/\s+/), added = o.self.split(/\s+/).filter((x) => x && !mineNow.includes(x));
          const off = [...c.to].find(([p, v]) => {
            const w = declared(win, el, p);
            if (w?.cls && !added.includes(w.cls)) return true;
            if (!w) return false;
            const now = win.getComputedStyle(el).getPropertyValue(p).trim(); return !(Math.abs(parseFloat(now) - parseFloat(v)) < 0.51 || now === String(v).trim());
          });
          const kept = off ? declared(win, el, off[0])?.cls : null, said = off ? `${win.getComputedStyle(el).getPropertyValue(off[0]).trim()}${kept ? ` (its own ${kept} still wins)` : ''}` : null;
          el.setAttribute('class', was); el.style.removeProperty('transition');
          for (const [p, v] of held) if (v) el.style.setProperty(p, v);
          if (bare && el.getAttribute('style') === '') el.removeAttribute('style');
          if (off) why = `with it, this ${lname} would still draw its ${off[0]} at ${said}, not ${off[1]}`;
        }
        els.forEach((el, i) => {
          const after = o.others?.[i];
          if (why || !el.isConnected || after == null || after === el.getAttribute('class')) return;
          const was = el.getAttribute('class'), bare = !el.hasAttribute('style'), t = el.style.getPropertyValue('transition');
          el.style.setProperty('transition', 'none');
          const before = props.map((p) => win.getComputedStyle(el).getPropertyValue(p));
          el.setAttribute('class', after);
          const now = props.map((p) => win.getComputedStyle(el).getPropertyValue(p));
          el.setAttribute('class', was);
          if (t) el.style.setProperty('transition', t); else el.style.removeProperty('transition');
          if (bare && el.getAttribute('style') === '') el.removeAttribute('style');
          const k = before.findIndex((v, j) => v !== now[j]);
          if (k >= 0) why = `the ${lname} "${cut(words(el), 20)}" would draw its ${props[k]} at ${now[k]} instead of ${before[k]}`;
        });
        if (!why) { got = { how: o.how, words: o.words }; return; }
        first ??= why;
      }
    });
    return got ?? { why: `${offers[0]?.component ?? 'its component'} cannot be rewritten to take it without changing another: ${first}` };
  }
  // `fn` with the page as it was drawn (every preview off), then the preview again, with nothing moving
  #bare(fn) {
    putBack(this.#snap);
    try { return fn(); } finally { for (const [el, props] of this.#now) for (const [p, v] of props) el.style.setProperty(p, v); }
  }

  // ── a drag ────────────────────────────────────────────────────────────────

  #grab(h, e) {
    const S = this.#sel, win = this.#win; if (!S) return;
    const id = h.dataset.handle, el = S.el, s = win.getComputedStyle(el), b = this.#box(el);
    let d = null;
    if (id.startsWith('pad-')) {
      const side = Number(id.slice(4)), axis = side % 2 ? 'x' : 'y', opp = (side + 2) % 4;
      // ⇧ as it starts moves the opposite side too, ⌘ all four: the keys the product's spacing already uses (18d)
      const sides = e.metaKey || e.ctrlKey ? [side, ...[0, 1, 2, 3].filter((x) => x !== side)] : e.shiftKey ? [side, opp] : [side];
      const now = px(s.getPropertyValue(PAD[side]));
      // the left and right land on the columns things start and end on; the top and bottom on the rows the parts beside
      // it keep (its first line on their baselines, its bottom edge on their bottoms)
      const max = Math.max(160, now * 2);
      const lines = side === 3 ? this.#lines('start', b).map((l) => ({ ...l, v: r1(l.x - b.x - px(s.borderLeftWidth)) })) : side === 1 ? this.#lines('end', b).map((l) => ({ ...l, v: r1(b.x + b.w - px(s.borderRightWidth) - l.x) })) : this.#rows(side, el, b, now, S.copies, max);
      d = { kind: 'pad', id, side, axis, sign: side === 0 || side === 3 ? 1 : -1, props: sides.map((x) => PAD[x]), els: S.copies, set: this.#idOf(el), group: 'padding', now, cands: this.#spaceSteps(now), lines: lines.filter((l) => l.v >= 0 && l.v <= max), max, meta: this.#metaFor(el, PAD[side], S.name, 'padding'), still: side === 2 ? this.#stillWords(el, now) : null };
    } else if (id.startsWith('gap-')) {
      const g = this.#gaps(el).find((x) => x.id === id); if (!g) return;
      const self = g.prop.endsWith('@self'), prop = g.prop.replace('@self', ''), owner = self ? el : g.owner;
      const os = win.getComputedStyle(owner), now = px(os.getPropertyValue(prop));
      // a gap written once for both ways (`gap-4`) moves both ways, as the class does
      const both = /gap$/.test(prop) && Math.abs(px(os.rowGap) - px(os.columnGap)) < 0.01;
      const props = both ? ['row-gap', 'column-gap'] : [prop];
      // whose gap it is: the part's own (its copies' too), or its container's (one, or each copy's container)
      const owners = g.owner === el || self ? S.copies : prop.startsWith('margin') ? S.copies.map((c) => c.nextElementSibling).filter(Boolean) : [...new Set(S.copies.map((c) => c.parentElement))];
      // the part this one is: the element whose gap (or margin) it is, for the part in hand
      const mineOwner = self ? el : prop.startsWith('margin') ? el.nextElementSibling ?? owners[0] : g.owner;
      d = { kind: 'gap', id, axis: g.axis, sign: 1, props, els: owners, set: this.#idOf(owners[0]), group: GROUP(prop), now, cands: this.#spaceSteps(now), lines: [], max: Math.max(160, now * 2), prop, meta: this.#metaFor(mineOwner, prop, mineOwner === el ? S.name : nameOf(win, mineOwner, this.#ctx), GROUP(prop), owners[0]) };
    } else if (id.startsWith('size-')) {
      const prop = id.slice(5), axis = prop === 'width' ? 'x' : 'y', now = prop === 'width' ? b.w : b.h;
      // the widths the page draws (its tokens, the widths its other parts are written at, shares of the container),
      // not every step of the spacing unit
      const cands = this.#sizeSteps(el, prop, now, S.copies), max = Math.max(now * 2, 480, ...cands.map((c) => c.v + 24));
      const lines = axis === 'x' ? [...this.#lines('end', b), ...this.#lines('start', b)].map((l) => ({ ...l, v: r1(l.x - b.x) })).filter((l) => l.v > 16) : [];
      d = { kind: 'size', id, axis, sign: 1, props: [prop], els: S.copies, set: this.#idOf(el), group: prop, now, cands, lines, max, meta: this.#metaFor(el, prop, S.name, prop) };
    }
    if (!d || !this.#send('grab')) return;
    this.#fresh();
    this.#tip(null);
    const had = this.#changes.get(`${d.set}|${d.group}`) ?? null;
    Object.assign(d, { x0: e.clientX, y0: e.clientY, value: d.now, change: had, began: had ? new Map(had.to) : null, beganCls: had?.cls ? new Map(had.cls) : null, what: had?.what ?? '' });
    // the words near the part, to draw a lit line round them (their places are read again as the part moves)
    d.texts = d.lines.length ? this.#textsNear(b, 700) : [];
    this.#drag = d;
    // the whole window takes the pointer while the handle is held: the drag goes on wherever the hand goes
    const c = this.#catch = this.#win.document.createElement('div'); c.className = 'ed-catch'; c.style.cursor = d.axis === 'x' ? 'ew-resize' : 'ns-resize';
    this.#root.append(c);
    try { c.setPointerCapture(e.pointerId); } catch { /* a pointer that has gone */ }
    const scope = this.#scope;
    scope.listen(c, 'pointermove', (ev) => { this.#lastPointer = { x: ev.clientX, y: ev.clientY, alt: ev.altKey }; this.#move(this.#lastPointer, ev.altKey); });
    const up = () => this.#drop(); scope.listen(c, 'pointerup', up); scope.listen(c, 'pointercancel', up); scope.listen(c, 'lostpointercapture', up);
    scope.listen(this.#win, 'keyup', (ev) => { if (ev.key === 'Alt') this.#move(this.#lastPointer, false); }, true);
    scope.onEnd(() => { c.remove(); if (this.#catch === c) this.#catch = null; });
    // the handle follows its part as the spring carries it
    scope.frames(() => { this.#paint(); });
    this.#lastPointer = { x: e.clientX, y: e.clientY, alt: e.altKey };
    this.#move(this.#lastPointer, e.altKey);
  }

  // The hand's place as a value, landed on the nearest of the page's steps (a token holds a little further: it is the
  // project's own word for the value), or on a line other things keep when the edge comes within a few pixels of it.
  // With Alt held, the value is the hand's, to the pixel.
  #land(d, raw, free) {
    raw = Math.max(0, Math.min(d.max, raw));
    if (free) return { v: Math.round(raw), off: true };
    const near = d.lines.filter((l) => Math.abs(l.v - raw) <= 6).sort((a, b) => Math.abs(a.v - raw) - Math.abs(b.v - raw))[0];
    let best = null, bd = Infinity;
    for (const c of d.cands) { const dist = Math.abs(c.v - raw) / (c.token ? 1.6 : 1); if (dist < bd) { bd = dist; best = c; } }
    if (near && (!best || Math.abs(near.v - raw) < Math.abs(best.v - raw) || Math.abs(near.v - best.v) < 1)) {
      const step = d.cands.find((c) => Math.abs(c.v - near.v) < 1);
      return { v: step ? step.v : near.v, line: near, step };
    }
    return { v: best.v, step: best };
  }

  #move(at, free) {
    const d = this.#drag; if (!d || !at) return;
    const delta = (d.axis === 'x' ? at.x - d.x0 : at.y - d.y0) * d.sign;
    const got = this.#land(d, d.now + delta, free);
    const spot = (l) => (l ? l.at ?? l.x : null);
    const changed = got.v !== d.value || !!got.off !== !!d.off || spot(got.line) !== spot(d.line);
    const dir = Math.sign(got.v - d.value);
    d.value = got.v; d.off = !!got.off; d.line = got.line ? { axis: got.line.axis ?? 'x', at: spot(got.line), from: got.line.from, to: got.line.to, kind: got.line.kind, friend: got.line.friend?.box ?? null } : null; d.step = got.step ?? null;
    d.said = this.#valueWords(d, got);
    if (changed) {
      const v = `${r1(got.v)}px`, c = this.#record(d.set, d.group, d.els, d.props.map((p) => [p, v]), this.#changeWords(d, got.v), d.meta);
      // a width the page writes with a class of its own (`w-72`, `w-1/3`, `w-md`) is written with that class
      if (c && d.kind === 'size') (c.cls ??= new Map()).set(d.props[0], got.off ? null : got.step?.cls ?? null);
      if (c) this.#show(c, Math.min(BEAT.out, 220));
    }
    this.#chipAt(at, `${r1(got.v)}`, 'px', d.said, d.off, changed ? dir : 0);
    this.#sayDrag(d);
    this.#paint();
  }

  #drop() {
    const d = this.#drag; if (!d || !this.#send('drop')) return;
    this.#fresh();
    this.#drag = null;
    this.#fadeChip();
    this.#enter();
    this.#sayChosen(d.said ? `${this.#propWords(d)} ${r1(d.value)} · ${d.said}` : null, d.off ? 'coral' : 'sky');
    this.#checkOne();
  }

  // Esc while a handle is held: the values go back to where the drag began
  #cancel() {
    const d = this.#drag; if (!d || !this.#send('cancel')) return;
    this.#fresh();
    this.#drag = null;
    const key = `${d.set}|${d.group}`, c = this.#changes.get(key) ?? d.change;
    if (d.began && c) { c.to = new Map(d.began); c.cls = d.beganCls; c.what = d.what; c.words = this.#wordsOf(c); this.#changes.set(key, c); this.#current = key; this.#show(c, 0); }
    else if (c) { this.#unshow(c); this.#changes.delete(key); if (this.#current === key) this.#current = null; }
    this.#offerWrite();
    this.#fadeChip();
    this.#enter();
    this.#sayChosen('Put back as it was before the drag', 'sky');
  }

  // what the value it lands on is to this page, in a few words
  #valueWords(d, got) {
    if (got.off) return 'off your system';
    const st = got.step, parts = [];
    if (got.line?.axis === 'y') parts.push(`${got.line.lifts ? (got.line.kind === 'base' ? 'its last line ' : 'its foot ') : ''}${got.line.kind === 'base' ? 'on the baseline of' : got.line.kind === 'top' ? 'level with the top of' : 'level with the bottom of'} ${got.line.friend?.text ?? 'the part beside it'}`);
    else if (got.line) { const f = this.#lineFriend(got.line.at ?? got.line.x, this.#box(this.#sel.el)); if (d.line) d.line.friend = f?.box ?? null; parts.push(f ? `lines up with "${f.text}"` : `on a line ${got.line.things} things keep`); }
    if (st?.token) parts.push(`your ${st.token} token`);
    else if (got.line) { /* the line is what it is to this page */ }
    else if (st?.words) parts.push(st.words);
    else if (st?.uses) parts.push(st.uses);
    else if (st?.zero) parts.push('none');
    else if (st?.written) parts.push('as written');
    else if (st?.unit) parts.push(`on your ${this.#theme.unit || 4}px spacing unit`);
    if (!parts.length && got.line && !st) parts.push('hard-coded, to keep the line');
    return parts.join(' · ');
  }
  #propWords(d) {
    if (d.kind === 'pad') return d.props.length === 4 ? 'Padding' : d.props.length === 2 ? `Padding, ${d.axis === 'y' ? 'top and bottom' : 'left and right'}` : `Padding, ${SIDES[d.side]}`;
    if (d.kind === 'gap') return d.prop.startsWith('margin') ? 'Space after it' : d.props.length === 2 ? 'Gap' : d.prop === 'row-gap' ? 'Gap, down' : 'Gap, across';
    return d.props[0] === 'width' ? 'Width' : 'Height';
  }
  #changeWords(d, v) {
    const S = this.#sel, from = r1(px(this.#orig(d.els[0], d.props[0]) ?? d.now)), k = S.copies.length;
    // the space after a part, held by a margin: said by the part it follows, not the one that carries the margin
    if (d.kind === 'gap' && d.prop?.startsWith('margin')) return `space under ${k > 1 ? `${k} ${plural(S.name, k)}` : `"${cut(words(S.el), 20) || S.name.toLowerCase()}"`} ${from} → ${r1(v)}`;
    return `${this.#propWords(d).toLowerCase().replace(',', '')} ${from} → ${r1(v)}`;
  }

  // ── type: ↑ ↓ its size through the page's levels, ⇧ ↑ ↓ its weight ──────

  #nudge(dir, weight) {
    const S = this.#sel; if (!S) return;
    const win = this.#win, el = S.el;
    if (!ownText(el) && !this.#roleOf.has(el)) { this.#io.say(`${S.name} · ↑ ↓ change the size of words: point at them and click`, 'butter'); return; }
    if (!this.#send('step')) return;
    this.#fresh();
    const s = win.getComputedStyle(el);
    if (weight) {
      const now = Number(s.fontWeight) || 400, list = this.#weightSteps(now), at = list.indexOf(now), next = list[Math.max(0, Math.min(list.length - 1, at + dir))];
      if (next !== now) {
        const c = this.#record(this.#idOf(el), 'font-weight', S.copies, [['font-weight', String(next)]], `font weight ${this.#origWeight(el, now)} → ${next}`, this.#metaFor(el, 'font-weight', S.name, 'font-weight'));
        if (c) this.#show(c, this.#io.calm ? 0 : BEAT.move);
      }
      const t = this.#theme.weight.find((x) => x.v === next);
      this.#io.say(`${S.name} · weight ${next}${t ? `, your ${t.name}` : WEIGHT_NAMES[next] ? `, ${WEIGHT_NAMES[next]}` : ''} · ${list.indexOf(next) + 1} of the ${list.length} weights this page uses${next === now ? ` · the ${dir > 0 ? 'heaviest' : 'lightest'}` : ''}`, 'sky');
    } else {
      const now = px(s.fontSize), list = this.#typeSteps(now), at = list.findIndex((c) => Math.abs(c.v - now) < 0.26), next = list[Math.max(0, Math.min(list.length - 1, at + dir))];
      if (Math.abs(next.v - now) > 0.25) {
        const pairs = [['font-size', `${r1(next.v)}px`]], lead = this.#leading(el, next);
        if (lead) pairs.push(['line-height', lead]);
        const c = this.#record(this.#idOf(el), 'font-size', S.copies, pairs, `font size ${r1(px(this.#orig(el, 'font-size') ?? now))} → ${r1(next.v)}`, this.#metaFor(el, 'font-size', S.name, 'font-size'));
        if (c) this.#show(c, this.#io.calm ? 0 : BEAT.move);
      }
      const role = next.role ?? null, lvl = list.filter((c) => !c.written || c.token || c.role);
      const k = lvl.indexOf(next);
      this.#io.say(`${role ?? S.name} · ${r1(next.v)}px${next.token ? ` · your ${next.token} size` : next.written ? ' · as written, not one of the page\'s levels' : ''}${k >= 0 ? ` · level ${k + 1} of ${lvl.length}` : ''}${Math.abs(next.v - now) <= 0.25 ? ` · the ${dir > 0 ? 'largest' : 'smallest'}` : ''}`, next.written && !next.token && !next.role ? 'coral' : 'sky');
    }
    this.#enter();
    // the outline follows the words as they grow or shrink on the spring
    if (!this.#io.calm) { const until = performance.now() + BEAT.move + 60; this.#scope.frames((t) => { this.#paint(); return t < until; }); }
    this.#checkOne();
  }
  #origWeight(el, now) { return this.#orig(el, 'font-weight') ?? now; }

  // The line height the class taking this size brings with it, so the preview draws what the code will: a token that
  // carries its own (`--text-sm--line-height`), or, where the class that sets the size sets the line height too and the
  // new one does not, the line height the words inherit. Not where a class of its own sets the line height (leading-*).
  #leading(el, next) {
    const win = this.#win, fs = declaredBy(win, el, 'font-size'), lh = declaredBy(win, el, 'line-height');
    if (lh?.cls && lh.cls !== fs?.cls) return null;
    if (lh?.inline) return null;
    const v = next.v, name = next.token ?? [...this.#theme.text, ...this.#theme.library].find((t) => Math.abs(t.v - v) < 0.01)?.name;
    const raw = name && this.#theme.leading.get(name);
    if (raw) {
      const m = /^calc\(\s*([\d.]+)\s*\/\s*([\d.]+)\s*\)$/.exec(raw), n = m ? Number(m[1]) / Number(m[2]) : /^[\d.]+$/.test(raw) ? Number(raw) : null;
      if (n != null) return `${r1(n * v * 100) / 100}px`;
      const p = /^([\d.]+)(px|rem)$/.exec(raw); if (p) return `${Number(p[1]) * (p[2] === 'px' ? 1 : 16)}px`;
    }
    if (!fs?.cls || !lh || lh.cls !== fs.cls) return null;
    // inherited: what the words would take from round them at the new size
    const probe = win.document.createElement('span'); probe.style.cssText = `display:block;position:absolute;visibility:hidden;font-size:${v}px`;
    el.parentElement.append(probe); const got = win.getComputedStyle(probe).lineHeight; probe.remove();
    return got === 'normal' ? 'normal' : got;
  }

  // ── what the bar and the hand say ────────────────────────────────────────

  #sayChosen(lead = null, hue = 'sky') {
    const S = this.#sel; if (!S) return;
    const n = S.copies.length, text = ownText(S.el) || this.#roleOf.has(S.el), size = r1(px(this.#win.getComputedStyle(S.el).fontSize));
    const what = `${S.name}${text ? ` · ${size}px` : ''}${n > 1 ? `, ${n} alike` : ''}`;
    const how = text ? '↑ ↓ font size · ⇧ ↑ ↓ font weight' : `drag a side or a gap · ⇧ both sides${this.#stretchedBy(S.el) || this.#aligned(S.el) ? ' · A the row\'s alignment' : ''} · Alt off your steps`;
    const lv = this.#mine() ? ' · 1 2 3 where it lands' : '';
    this.#io.say(lead ? `${lead} · ${what}${lv}` : `${what} · ${how}${lv} · Alt the part round it`, hue);
  }
  // Why a part's bottom padding moves nothing a person sees, in a designer's words: its row stretches it to the tallest
  // (A offers the row's alignment), or a height holds it. Null when it moves something.
  #stillWords(el, now) {
    const m = this.#bottomMoves(el, now); if (m.edge || m.content) return null;
    const lname = this.#sel?.name?.toLowerCase().replace(/, .*$/, '') ?? 'part';
    if (this.#stretchedBy(el)) return `moves nothing here: the row stretches this ${lname} to the tallest · A lines the row up instead`;
    return `moves nothing here: this ${lname}'s height is set, so the padding sits inside it`;
  }
  #sayDrag(d) {
    // (the problem first: the bar shows its first part whole)
    if (d.still && !d.off) { this.#io.say(`Bottom padding ${d.still} · ${r1(d.value)}px`, 'butter'); return; }
    this.#io.say(d.off ? `${this.#propWords(d)} ${r1(d.value)}px · off your system, while Alt is held` : `${this.#propWords(d)} ${r1(d.value)}px · ${d.said || 'one of your steps'}${d.els.length > 1 ? ` · on all ${d.els.length}` : ''}`, d.off ? 'coral' : 'sky');
  }

  // The chip by the hand: the value it will land on, rolling in from the way the hand goes (in from below going up),
  // and what it is to this page; coral when it is off the system
  #chipAt(at, value, unit, said, off, dir) {
    const doc = this.#win.document, sx = this.#win.scrollX, sy = this.#win.scrollY, calm = this.#io.calm;
    let c = this.#chip;
    if (!c) { c = this.#chip = doc.createElement('div'); c.className = 'ed ed-chip'; c.innerHTML = '<span class="n"><b></b></span><span class="u"></span><span class="w"></span>'; this.#layer.append(c); c.querySelector('.n > b').textContent = value; }
    c.removeAttribute('data-gone');
    if (off) c.setAttribute('data-off', ''); else c.removeAttribute('data-off');
    const n = c.querySelector('.n'), cur = n.querySelector('b:not(.was)');
    if (cur && cur.textContent !== value) {
      if (calm || !dir) cur.textContent = value;
      else {
        for (const w of [...n.querySelectorAll('b.was')]) w.remove();
        const was = cur; was.className = 'was';
        const nu = doc.createElement('b'); nu.textContent = value; n.append(nu);
        const up = dir > 0 ? -1 : 1;
        try {
          was.animate([{ transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' }, { transform: `translateY(${up * 55}%)`, opacity: 0, filter: 'blur(1px)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
          nu.animate([{ transform: `translateY(${-up * 55}%)`, opacity: 0, filter: 'blur(1px)' }, { transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' }], { duration: 260, easing: SPRING });
        } catch { /* an old browser: the value swaps */ }
        this.#scope.timeout(() => was.remove(), 210);
      }
    }
    c.querySelector('.u').textContent = unit; c.querySelector('.w').textContent = said;
    // beside the hand and never under it: right and below, or left where the page ends; and never on the part being
    // changed (interaction principles 10): with the hand inside it, the chip waits just outside its nearer edge
    const w = c.offsetWidth || 120, h = c.offsetHeight || 24, wide = doc.documentElement.clientWidth;
    const x = at.x + 18 + w > wide ? at.x - 14 - w : at.x + 18;
    let y = at.y + 14;
    const q = this.#sel?.el?.getBoundingClientRect();
    if (q && x < q.right && x + w > q.left && y < q.bottom && y + h > q.top) {
      const above = q.top - 8 - h, below = q.bottom + 8;
      y = (at.y - q.top < q.bottom - at.y && above >= 4) || below + h > this.#win.innerHeight - 4 ? Math.max(4, above) : below;
    }
    // nor on the level control beside the part: past it, on the side away from the part
    const lv = this.#lv?.isConnected ? this.#lv.getBoundingClientRect() : null;
    if (lv && x < lv.right && x + w > lv.left && y < lv.bottom && y + h > lv.top) y = q && lv.bottom <= q.top + 1 ? Math.max(4, lv.top - 6 - h) : lv.bottom + 6;
    c.style.left = `${r1(x + sx)}px`; c.style.top = `${r1(y + sy)}px`;
  }
  #fadeChip() { const c = this.#chip; if (!c) return; c.setAttribute('data-gone', ''); this.#chip = null; this.#scope.timeout(() => c.remove(), BEAT.out + 20); this.#scope.onEnd(() => c.remove()); }

  // Pointing at a handle: it lights up, and the bar's line says what it is and its value now, before the press. The
  // words go in the bar, not in a pill on the page: a pill beside a side would sit on the words of the part next to it.
  #tipped = null; #movedAt = 0; #paintedAt = 0;
  #tip(h) {
    if (this.#drag || this.#phase !== 'chosen') return;
    // a handle drawn again under a pointer that has not moved is not pointed at: the bar keeps what it was saying
    if (h && this.#movedAt < this.#paintedAt) return;
    const S = this.#sel; if (!S) return;
    if (!h) { if (this.#tipped) { this.#tipped = null; this.#sayChosen(); } return; }
    // (the handles are drawn again as the part moves: one drawn again under a pointer that has not moved is not news)
    if (this.#tipped === h.dataset.handle) return;
    this.#tipped = h.dataset.handle;
    const id = h.dataset.handle, s = this.#win.getComputedStyle(S.el), n = S.copies.length;
    let text = '';
    if (id.startsWith('pad-')) { const side = Number(id.slice(4)), v = px(s.getPropertyValue(PAD[side])), still = side === 2 ? this.#stillWords(S.el, v) : null; text = still ? `Bottom padding ${still} · ${r1(v)}px` : `Padding, ${SIDES[side]} · ${r1(v)}px · drag it · ⇧ both sides · ⌘ all four`; }
    else if (id.startsWith('gap-')) { const g = this.#gaps(S.el).find((x) => x.id === id); if (g) { const p = g.prop.replace('@self', ''), o = g.prop.endsWith('@self') ? S.el : g.owner; text = `${p.startsWith('margin') ? 'Space under it' : id === 'gap-after' ? 'Gap after it' : 'Gap between its parts'} · ${r1(px(this.#win.getComputedStyle(o).getPropertyValue(p)))}px · drag it`; } }
    else if (id.startsWith('size-')) { const p = id.slice(5); text = `${p === 'width' ? 'Width' : 'Height'} · ${r1(p === 'width' ? this.#box(S.el).w : this.#box(S.el).h)}px · drag its edge`; }
    if (text) this.#io.say(`${text}${n > 1 ? ` · all ${n} change` : ''}`, 'sky');
  }

  // drag-only chrome: the page's steps as ticks along the side in hand, the one it lands on lit; a line lit when the
  // edge lands on one
  #paintDrag() {
    const d = this.#drag, S = this.#sel; if (!d || !S) return;
    const win = this.#win, el = S.el, b = this.#box(el), s = win.getComputedStyle(el);
    if (d.kind === 'pad') {
      const bw = SIDES.map((x) => px(s.getPropertyValue(`border-${x}-width`)));
      const origin = d.side === 0 ? b.y + bw[0] : d.side === 2 ? b.y + b.h - bw[2] : d.side === 3 ? b.x + bw[3] : b.x + b.w - bw[1];
      const dirn = d.side === 0 || d.side === 3 ? 1 : -1;
      for (const c of d.cands) {
        if (c.v > d.max || (c.written && !c.token && !c.uses && !c.zero)) continue;
        const at = origin + dirn * c.v, on = Math.abs(c.v - d.value) < 0.01 && !d.off;
        // beside the part, outside it where there is room (the left of it, or above it), so nothing is drawn on its words
        const len = c.token ? 10 : 6, outX = b.x - 6 - len >= 2, outY = b.y - 6 - len >= 2;
        const e = d.axis === 'y' ? this.#mk('ed-tick', { x: outX ? b.x - 4 - len : b.x + bw[3] + 2, y: at, w: len, h: 1 }) : this.#mk('ed-tick v', { x: at, y: outY ? b.y - 4 - len : b.y + bw[0] + 2, w: 1, h: len });
        if (c.token) e.dataset.token = ''; if (on) e.dataset.on = '';
      }
    }
    // a width's steps: ticks over the part's top edge, outside it, at each width it may land on
    if (d.kind === 'size') {
      for (const c of d.cands) {
        if (c.v > d.max || (c.written && !c.token && !c.cls)) continue;
        const on = Math.abs(c.v - d.value) < 0.01 && !d.off, len = c.token || c.cls ? 10 : 6;
        const e = d.axis === 'x' ? this.#mk('ed-tick v', { x: b.x + c.v, y: Math.max(2, b.y - 4 - len), w: 1, h: len }) : this.#mk('ed-tick', { x: Math.max(2, b.x - 4 - len), y: b.y + c.v, w: len, h: 1 });
        if (c.token || c.cls) e.dataset.token = ''; if (on) e.dataset.on = '';
      }
    }
    if (d.line) this.#paintLine(d.line, b, d.texts);
  }

  // The lit line between the part and the thing whose line it lands on. It never crosses or touches a word: it is cut
  // round every word near it, with a margin, where they are drawn now (the part has moved since the page was read),
  // and runs a little past both ends, so it reads even where the two sit close.
  #paintLine(line, b, texts) {
    const M = 4, PAST = 14, f = line.friend ?? (line.axis === 'y' ? { x: b.x, y: line.at, w: b.w, h: 1 } : { x: line.at, y: line.from ?? b.y, w: 1, h: (line.to ?? b.y + b.h) - (line.from ?? b.y) });
    const across = line.axis === 'y', at = r1(line.at) - (across ? 0 : 1);
    const lo = across ? Math.min(f.x, b.x) - PAST : Math.min(f.y, b.y) - PAST, hi = across ? Math.max(f.x + f.w, b.x + b.w) + PAST : Math.max(f.y + f.h, b.y + b.h) + PAST;
    const cuts = [];
    for (const q of this.#wordRects(texts)) {
      if (across ? at + 1 > q.y - M && at < q.y + q.h + M && q.x + q.w + M > lo && q.x - M < hi : at + 1 > q.x - M && at < q.x + q.w + M && q.y + q.h + M > lo && q.y - M < hi) cuts.push(across ? [q.x - M, q.x + q.w + M] : [q.y - M, q.y + q.h + M]);
    }
    cuts.sort((a, c) => a[0] - c[0]);
    let from = lo;
    for (const [s0, e0] of [...cuts, [hi, hi]]) {
      if (s0 - from >= 6) this.#mk('ed-line', across ? { x: from, y: at, w: s0 - from, h: 1 } : { x: at, y: from, w: 1, h: s0 - from });
      from = Math.max(from, e0);
    }
  }
  // where the words in `texts` (text nodes) are drawn now, in page coordinates, a box a line
  #wordRects(texts) {
    const win = this.#win, out = [], r = win.document.createRange();
    for (const n of texts ?? []) { if (!n.isConnected) continue; r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 0 && q.height > 0) out.push({ x: q.left + win.scrollX, y: q.top + win.scrollY, w: q.width, h: q.height }); }
    return out;
  }
  // the text nodes drawn within `pad` of a box (page coordinates), the overlay's own left out
  #textsNear(b, pad) {
    const win = this.#win, doc = win.document, host = this.#root.host, out = [], sx = win.scrollX, sy = win.scrollY;
    const walk = doc.createTreeWalker(doc.body, 4);
    for (let n = walk.nextNode(), k = 0; n && k < 6000; n = walk.nextNode(), k++) {
      if (!n.nodeValue.trim()) continue;
      const e = n.parentElement; if (!e || e === host || host?.contains(e)) continue;
      const q = e.getBoundingClientRect(); if (!q.width || !q.height) continue;
      if (q.right + sx < b.x - pad || q.left + sx > b.x + b.w + pad || q.bottom + sy < b.y - pad || q.top + sy > b.y + b.h + pad) continue;
      out.push(n); if (out.length > 600) break;
    }
    return out;
  }

  // ── rows and widths other things keep ───────────────────────────────────

  // Where a line of words has its baseline, from the box the browser draws it in: the face's ascent over its ascent
  // and descent (the canvas measures the face the words are set in)
  #asc = new Map(); #pen = null;
  #baselineOf(el, q) {
    const s = this.#win.getComputedStyle(el), key = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    let k = this.#asc.get(key);
    if (k == null) {
      k = 0.8;
      try { const c = (this.#pen ??= this.#win.document.createElement('canvas').getContext('2d')); c.font = key; const m = c.measureText('Hg'), a = m.fontBoundingBoxAscent, dn = m.fontBoundingBoxDescent; if (a > 0 && dn >= 0) k = a / (a + dn); } catch { /* the guess */ }
      this.#asc.set(key, k);
    }
    return q.top + q.height * k;
  }
  // What moves as a part's top padding changes: its first line of words (by its baseline), and a picture or a box
  // with no words in it (by its top) when one sits above that line. A box with words in it (a tab group) is its words.
  // Page coordinates. → [{ y, kind: 'base' | 'top' }]
  #firstThing(el) {
    const win = this.#win, sy = win.scrollY, r = win.document.createRange(), out = [];
    let line = null;
    const walk = win.document.createTreeWalker(el, 4);
    for (let n = walk.nextNode(), k = 0; n && k < 400; n = walk.nextNode(), k++) {
      if (!n.nodeValue.trim() || !n.parentElement) continue;
      r.selectNodeContents(n); const q = [...r.getClientRects()].filter((x) => x.width > 0 && x.height > 0).sort((a, c) => a.top - c.top)[0];
      if (q && (!line || q.top + sy < line.top)) line = { top: q.top + sy, y: this.#baselineOf(n.parentElement, q) + sy, kind: 'base' };
    }
    if (line) out.push(line);
    let box = null;
    for (const e of [...el.querySelectorAll('*')].slice(0, 600)) {
      if (e.closest('svg') && e.localName !== 'svg') continue;
      const pic = e.matches('img,svg,video,canvas,picture'); if (!pic && (words(e) || !drawnBox(win, e))) continue;
      const q = e.getBoundingClientRect(); if (Math.min(q.width, q.height) < 24) continue;
      if (!box || q.top + sy < box.y) box = { y: q.top + sy, kind: 'top' };
    }
    if (box && (!line || box.y < line.top - 1)) out.push(box);
    return out;
  }
  // The bottom of what a part holds (its parts and its words, with their margins), page coordinates: where its
  // bottom padding starts. Null when it holds nothing drawn.
  #contentBottom(el) {
    const win = this.#win, sy = win.scrollY, r = win.document.createRange(); let most = null;
    for (const c of shownKids(win, el)) { const q = c.getBoundingClientRect(); most = Math.max(most ?? -Infinity, q.bottom + px(win.getComputedStyle(c).marginBottom) + sy); }
    for (const n of el.childNodes) { if (n.nodeType !== 3 || !n.nodeValue.trim()) continue; r.selectNodeContents(n); for (const q of r.getClientRects()) most = Math.max(most ?? -Infinity, q.bottom + sy); }
    return most;
  }
  // The rows the parts beside this one keep, for its top or bottom padding to land on, as its left and right land on
  // the columns things start on: the baselines of their first lines, and the tops and bottoms of their boxes and
  // pictures, where they are drawn now. Beside: to its left or right, within the band the part takes as it grows;
  // never its own copies, which move with it. What lands: its first line or first box (top padding), or its bottom
  // edge (bottom padding: only where that edge moves with it, not a part its row stretches).
  #rows(side, el, b, now, moving, max) {
    const win = this.#win, doc = win.document, sx = win.scrollX, sy = win.scrollY, host = this.#root.host;
    const mine = (e) => e === host || host?.contains(e) || moving.some((m) => m === e || m.contains(e) || e.contains(m));
    let marks;
    if (side === 0) { marks = this.#firstThing(el); if (!marks.length) return []; }
    else {
      // what its bottom padding moves: its bottom edge (a part as tall as what it holds); else, in a part its row
      // stretches or a height holds, what sits on its foot (a line pushed down with mt-auto), which rises as the padding
      // grows; else nothing, and there are no rows to land on (the bar says why: #still)
      const moves = this.#bottomMoves(el, now);
      if (moves.edge) marks = [{ y: b.y + b.h, kind: 'bottom' }];
      else if (moves.content) { marks = this.#lastThing(el).map((m) => ({ ...m, dir: -1 })); if (!marks.length) return []; }
      else return [];
    }
    const kinds = new Set(marks.map((m) => m.kind)), lift = marks.some((m) => m.dir === -1);
    const lo = b.y - 24 - (side === 0 ? 0 : 0), hi = b.y + b.h + max + 24, L = b.x, R = b.x + b.w;
    const beside = (q) => { const x0 = q.left + sx, x1 = q.right + sx; return (x1 <= L + 1 || x0 >= R - 1) && Math.min(Math.abs(x0 - R), Math.abs(L - x1)) < 900; };
    const inBand = (y) => y >= lo && y <= hi;
    const rows = new Map(), r = doc.createRange();
    const add = (kind, y, e, text, q) => {
      if (!kinds.has(kind) || !inBand(y)) return;
      const key = Math.round(y), row = rows.get(key) ?? rows.set(key, { y, kind, things: new Set(), friend: null, far: Infinity }).get(key);
      row.things.add(e);
      const far = Math.min(Math.abs(q.left + sx - R), Math.abs(L - (q.right + sx)));
      if (far < row.far) { row.far = far; row.friend = { text: kind === 'base' ? `"${cut(text, 24)}"` : `the ${nameOf(win, e, this.#ctx).toLowerCase()}${text ? ` "${cut(text, 20)}"` : ' beside it'}`, box: { x: q.left + sx, y: q.top + sy, w: q.width, h: q.height } }; }
    };
    if (kinds.has('base')) {
      const walk = doc.createTreeWalker(doc.body, 4), seen = new Set();
      for (let n = walk.nextNode(), k = 0; n && k < 6000; n = walk.nextNode(), k++) {
        const e = n.parentElement; if (!n.nodeValue.trim() || !e || seen.has(e) || mine(e)) continue;
        const pq = e.getBoundingClientRect(); if (!pq.width || pq.bottom + sy < lo || pq.top + sy > hi || !beside(pq)) continue;
        seen.add(e); r.selectNodeContents(n);
        const lines = [...r.getClientRects()].filter((x) => x.width > 0 && x.height > 0).sort((a, c) => a.top - c.top), q = lines[0]; if (!q) continue;
        add('base', this.#baselineOf(e, q) + sy, e, words(e), q);
        // (a foot that rises lands on the last lines beside it as well: the end of a paragraph)
        const z = lines.at(-1); if (lift && z.top > q.top + 1) add('base', this.#baselineOf(e, z) + sy, e, `…${words(e).slice(-22)}`, z);
      }
    }
    if (kinds.has('top') || kinds.has('bottom')) {
      // the boxes and pictures beside it, by their tops or bottoms: a panel, a card, a picture; not an icon
      const firstWords = (e) => { const w = doc.createTreeWalker(e, 4); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim()) return n.nodeValue.trim(); return ''; };
      for (const e of [...doc.body.querySelectorAll('*')].slice(0, 5000)) {
        if (mine(e) || (e.closest('svg') && e.localName !== 'svg')) continue;
        const q = e.getBoundingClientRect(); if (Math.min(q.width, q.height) < 32 || q.bottom + sy < lo || q.top + sy > hi || !beside(q)) continue;
        if (q.width * q.height > 0.6 * win.innerWidth * win.innerHeight) continue;
        if (!e.matches('img,svg,video,canvas,picture') && !drawnBox(win, e)) continue;
        for (const kind of ['top', 'bottom']) add(kind, (kind === 'top' ? q.top : q.bottom) + sy, e, e.matches('img,svg,video,canvas,picture') ? '' : firstWords(e), q);
      }
    }
    const markOf = new Map(marks.map((m) => [m.kind, m]));
    // (a mark that rises as the padding grows lands on a row above where it is by more padding)
    return [...rows.values()].map((row) => { const m = markOf.get(row.kind); return { v: r1(now + (m.dir ?? 1) * (row.y - m.y)), axis: 'y', at: row.y, kind: row.kind, things: row.things.size, friend: row.friend, ...(m.dir === -1 ? { lifts: true } : {}) }; });
  }
  // What a part's bottom padding moves, tried on the element and taken back in one task (nothing is drawn): its
  // bottom edge, or what sits on its foot (the bottom of what it holds rises as the padding grows)
  #bottomMoves(el, now) {
    const s = el.style, held = [s.getPropertyValue('padding-bottom'), s.getPropertyPriority('padding-bottom')], t = s.getPropertyValue('transition'), bare = !el.hasAttribute('style');
    const box0 = el.getBoundingClientRect().bottom, in0 = this.#contentBottom(el);
    s.setProperty('transition', 'none'); s.setProperty('padding-bottom', `${now + 8}px`, 'important');
    const box1 = el.getBoundingClientRect().bottom, in1 = this.#contentBottom(el);
    if (held[0]) s.setProperty('padding-bottom', held[0], held[1]); else s.removeProperty('padding-bottom');
    if (t) s.setProperty('transition', t); else s.removeProperty('transition');
    if (bare && el.getAttribute('style') === '') el.removeAttribute('style');
    return { edge: Math.abs(box1 - box0 - 8) < 1.5, content: in0 != null && in1 != null && Math.abs(in0 - in1 - 8) < 1.5 };
  }
  // The foot of what a part holds, page coordinates: the baseline of its last line of words, and the bottom of its
  // last box or picture when one sits below that line. → [{ y, kind: 'base' | 'bottom' }]
  #lastThing(el) {
    const win = this.#win, sy = win.scrollY, r = win.document.createRange(), out = [];
    let line = null;
    const walk = win.document.createTreeWalker(el, 4);
    for (let n = walk.nextNode(), k = 0; n && k < 400; n = walk.nextNode(), k++) {
      if (!n.nodeValue.trim() || !n.parentElement) continue;
      r.selectNodeContents(n); const q = [...r.getClientRects()].filter((x) => x.width > 0 && x.height > 0).sort((a, c) => c.bottom - a.bottom)[0];
      if (q && (!line || q.bottom + sy > line.bottom)) line = { bottom: q.bottom + sy, y: this.#baselineOf(n.parentElement, q) + sy, kind: 'base' };
    }
    if (line) out.push(line);
    let box = null;
    for (const e of [...el.querySelectorAll('*')].slice(0, 600)) {
      if (e.closest('svg') && e.localName !== 'svg') continue;
      const pic = e.matches('img,svg,video,canvas,picture'); if (!pic && (words(e) || !drawnBox(win, e))) continue;
      const q = e.getBoundingClientRect(); if (Math.min(q.width, q.height) < 24) continue;
      if (!box || q.bottom + sy > box.y) box = { y: q.bottom + sy, kind: 'bottom' };
    }
    if (box && (!line || box.y > line.bottom + 1)) out.push(box);
    return out;
  }
  // The row that stretches a part to its tallest item (a flex row or a grid whose items stretch, the part's height
  // written nowhere), when its bottom padding moves nothing: the row's alignment is what a designer reaches for. Null
  // when its row does not set its height.
  #stretchedBy(el) {
    const win = this.#win, P = el.parentElement; if (!P) return null;
    const ps = win.getComputedStyle(P), s = win.getComputedStyle(el);
    const row = (/flex/.test(ps.display) && /^row/.test(ps.flexDirection)) || /grid/.test(ps.display);
    if (!row || !/^(?:normal|stretch)$/.test(ps.alignItems) || !/^(?:auto|normal|stretch)$/.test(s.alignSelf)) return null;
    const moves = this.#bottomMoves(el, px(s.paddingBottom));
    if (moves.edge || moves.content) return null;
    // the row sets its height only when, lined up at the top instead, it would be shorter (a height, a min-height or an
    // aspect ratio of its own holds it otherwise): tried on the element and taken back in one task
    const st = el.style, held = [st.getPropertyValue('align-self'), st.getPropertyPriority('align-self')], bare = !el.hasAttribute('style'), h0 = el.getBoundingClientRect().height;
    st.setProperty('align-self', 'flex-start', 'important');
    const h1 = el.getBoundingClientRect().height;
    if (held[0]) st.setProperty('align-self', held[0], held[1]); else st.removeProperty('align-self');
    if (bare && el.getAttribute('style') === '') el.removeAttribute('style');
    return h1 < h0 - 1 ? P : null;
  }

  // A: the row that stretches the part in hand, lined up another way: stretch → top → middle → bottom → stretch, shown
  // on every row of its copies at once, and written as the row's own class (items-start …) at the level chosen
  #align() {
    const S = this.#sel, win = this.#win; if (!S) return;
    const rows = [...new Set(S.copies.map((c) => this.#stretchedBy(c) ?? this.#aligned(c)).filter(Boolean))], row = this.#stretchedBy(S.el) ?? this.#aligned(S.el);
    if (!row || !rows.includes(row)) { this.#io.say(`${S.name} · A lines up a row that stretches its parts to the tallest; this one's height is not set by its row`, 'butter'); return; }
    if (!this.#send('step')) return;
    this.#fresh();
    const key = `${this.#idOf(row)}|align-items`, had = this.#changes.get(key), from = had?.from.get('align-items') ?? win.getComputedStyle(row).alignItems;
    const at = had?.to.get('align-items') ?? from, order = ['stretch', 'top', 'middle', 'bottom'], next = order[(order.indexOf(ALIGN_WORDS[at] ?? 'stretch') + 1) % order.length];
    const value = next === 'stretch' ? from : ALIGN_VALUE[next];
    // (it is offered only for a row that stretches its parts: it is a row to a designer, whatever it is named otherwise)
    const name = 'Row', c = this.#record(this.#idOf(row), 'align-items', rows, [['align-items', value]], `row's alignment ${ALIGN_WORDS[from] ?? from} → ${next}`, this.#metaFor(row, 'align-items', name, 'align-items'));
    if (c) this.#show(c, this.#io.calm ? 0 : BEAT.move);
    else { const was = this.#keptLevels.get(key); if (was) this.#unset(row, 'align-items'); }
    this.#io.say(next === 'stretch' ? `${name} · its parts stretch to the tallest again, as written · A: top` : `${name} · its parts sit at the ${next}, each as tall as what it holds · its bottom padding now moves its edge · A: ${order[(order.indexOf(next) + 1) % order.length]}`, 'sky');
    this.#enter();
    if (!this.#io.calm) { const until = performance.now() + BEAT.move + 60; this.#scope.frames((t) => { this.#paint(); return t < until; }); }
  }
  // the row a part sits in that this edit has lined up already (its alignment changed in hand)
  #aligned(el) { const P = el.parentElement; return P && this.#changes.has(`${this.#idOf(P)}|align-items`) ? P : null; }

  // The widths (or heights) a part's edge may land on, each with what it is to this page: a token the project declares,
  // the width the page already writes for other parts (with the class it is written with, so the code says the same:
  // `w-72`, `w-1/3`), a share of what holds it, and the value as written now. Not every step of the spacing unit: a width
  // on the unit is still one the page has never drawn.
  #sizeSteps(el, prop, now, moving) {
    const win = this.#win, doc = win.document, wide = prop === 'width', p = wide ? 'w' : 'h', out = [], parent = el.parentElement;
    const add = (v, o) => { if (!(v >= 8)) return; v = r1(v); const have = out.find((c) => Math.abs(c.v - v) < 0.6); if (!have) out.push({ v, ...o }); else if (!have.cls && o.cls) Object.assign(have, o, { v: have.v }); };
    for (const t of this.#theme.spacing) if (t.v >= 16) add(t.v, { token: t.name, cls: `${p}-${t.name}` });
    if (wide) for (const t of this.#theme.container ?? []) add(t.v, t.lib ? { cls: `w-${t.name}`, words: `Tailwind's ${t.name} width · w-${t.name}` } : { token: `container-${t.name}`, cls: `w-${t.name}` });
    // the classes the page writes widths with, each read once on a blank element where this one sits, by the parts
    // that use it (its own copies, which move with it, are not counted)
    const ps = parent && win.getComputedStyle(parent), room = parent ? (wide ? parent.clientWidth - px(ps.paddingLeft) - px(ps.paddingRight) : parent.clientHeight - px(ps.paddingTop) - px(ps.paddingBottom)) : 0;
    const users = new Map(), re = new RegExp(`^${p}-(?!full$|screen$|auto$|fit$|min$|max$|px$|dvh$|svh$|lvh$|dvw$)`);
    for (const e of [...doc.body.querySelectorAll(`[class*="${p}-"]`)].slice(0, 3000)) { if (moving.includes(e) || !e.getClientRects().length) continue; for (const c of e.classList) if (re.test(c)) (users.get(c) ?? users.set(c, []).get(c)).push(e); }
    if (parent && users.size) {
      const probe = doc.createElement('div'); probe.style.display = 'none'; parent.append(probe);
      try {
        for (const [c, es] of [...users].slice(0, 200)) {
          probe.className = c; const v = win.getComputedStyle(probe).getPropertyValue(prop).trim(), m = /^([\d.]+)(px|%)$/.exec(v); if (!m) continue;
          const val = m[2] === '%' ? (wide ? (Number(m[1]) / 100) * room : null) : Number(m[1]); if (val == null) continue;
          const n = es.length, name = nameOf(win, es[0], this.#ctx), many = new Set(es.map((e) => nameOf(win, e, this.#ctx))).size === 1;
          add(val, { cls: c, uses: n, words: `${wide ? 'as wide as' : 'as tall as'} ${n > 1 ? (many ? `${n} ${plural(name, n)}` : `${n} parts`) : `the ${name.toLowerCase()}`} · ${c}` });
        }
      } finally { probe.remove(); }
    }
    // shares of what holds it: a quarter, a third, half…
    if (wide && room >= 160) for (const [f, said] of [['1/4', 'a quarter'], ['1/3', 'a third'], ['1/2', 'half'], ['2/3', 'two thirds'], ['3/4', 'three quarters']]) { const [a, c] = f.split('/').map(Number); add((room * a) / c, { cls: `w-${f}`, frac: f, words: `${said} of what holds it` }); }
    add(now, { written: true });
    // a part whose height the page writes nowhere else: its spacing unit, so it still moves, said as such
    if (!wide && out.filter((c) => !c.written).length < 2) for (let v = this.#theme.unit * 4; v <= Math.max(now * 2, 320); v += this.#theme.unit * 4) add(v, { unit: true });
    return out.sort((a, c) => a.v - c.v);
  }

  // ── the write ────────────────────────────────────────────────────────────

  /** The changes as class changes on the lines that draw them, read with the page as it was: each at its level (this
   *  one, every copy, or the token with its new value). */
  ask() { return this.#askFor([...this.#changes.values()]); }
  #askFor(list) {
    const win = this.#win, theme = this.#theme, spell = this.#spell;
    putBack(this.#snap);
    const out = { changes: [], els: [], skipped: [], drawn: [] };
    try {
      out.drawn = drawnRecords(win);
      const stamped = [...win.document.querySelectorAll(`[${STAMP}]`)].filter((e) => e.getClientRects().length > 0), index = new Map(stamped.map((e, k) => [e, k]));
      const byEl = new Map();
      list.forEach((c, k) => {
        const part = { one: c.name.toLowerCase(), many: plural(c.name, 2) };
        if (c.level === 'token') { out.changes.push({ words: c.words, level: 'token', part, ...(c.token.var ? { token: { name: c.token.name, var: c.token.var, from: c.token.was, to: this.#tokenPairs(c)[0][1], also: this.#tokenPairs(c).slice(1).map(([v, to]) => ({ var: v, to })) } } : {}) }); return; }
        // this one: every other copy of it, with its classes and what it was given, so a rewrite of its component can say
        // what each would draw (and, once measured, the way that changes none of them)
        if (c.level === 'one') {
          const at = c.one.getAttribute(STAMP);
          // (kept on the change itself: the check asks with a copy of it)
          const others = at ? [...win.document.querySelectorAll(`[${STAMP}="${CSS.escape(at)}"]`)].filter((e) => e !== c.one && e.getClientRects().length) : [];
          const real = this.#changes.get(c.key); if (real) real.others = others;
          out.changes.push({ words: c.words, level: c.level, part, others: others.map((e) => ({ cls: e.getAttribute('class') ?? '', passed: passedClass(e) })), self: { cls: c.one.getAttribute('class') ?? '', passed: passedClass(c.one) }, ...(c.takeover ? { takeover: c.takeover } : {}) });
        } else out.changes.push({ words: c.words, level: c.level, part });
        for (const el of c.level === 'one' ? [c.one] : c.every.els) {
          const at = el.getAttribute(STAMP), text = cut(words(el), 30);
          if (!at || !index.has(el)) { out.skipped.push({ piece: `<${el.localName}> "${text}"`, reason: 'it carries no stamp, so the line of code that draws it is not known' }); continue; }
          const ops = this.#opsFor(el, c, spell, theme);
          if (ops.why) { out.skipped.push({ piece: `<${el.localName}> "${text}"`, reason: ops.why }); continue; }
          const e = byEl.get(el) ?? byEl.set(el, { n: index.get(el), at, text, tag: el.localName, ops: [] }).get(el);
          for (const o of ops.list) e.ops.push({ ...o, change: k });
        }
      });
      out.els = [...byEl.values()].filter((e) => e.ops.length);
    } finally {
      // the preview again, as it was shown, with nothing moving
      for (const [el, props] of this.#now) for (const [p, v] of props) el.style.setProperty(p, v);
    }
    out.words = out.changes.map((c) => c.words).join('; ');
    return out;
  }

  // One change on one element as class changes, the smallest the code allows: the classes that write what changed are
  // swapped for the page's class for the new value, and the rest of what the author wrote is left as it was (`py-3` →
  // `py-s4` beside an untouched `px-4`). Where a class also writes a side that did not change (`p-5` when only the top
  // and bottom did), it goes, and the fewest classes that draw every side it wrote take its place (`px-5 py-s6`). A
  // value nothing wrote is added.
  #opsFor(el, c, spell, theme) {
    const win = this.#win, s = win.getComputedStyle(el), group = c.group;
    // a page not written with Tailwind: each value is written where its stylesheet writes it (code.js ruleOp: the rule,
    // its file, how many things it draws), or said why not
    if (!theme.tailwind) {
      const list = [];
      // (the value in px, as a number: the writer spells it)
      for (const [p, v] of c.to) { if (!/^-?[\d.]+(px)?$/.test(String(v).trim())) return { why: `its ${p} would be ${v}, which plumber does not write into a stylesheet yet` }; const op = ruleOp(win, el, p, px(v)); if (op.why) return { why: op.why }; list.push(op); }
      return { list };
    }
    const props = group === 'padding' ? PAD : group === 'gap' ? ['row-gap', 'column-gap'] : [group];
    const changed = props.filter((p) => c.to.has(p)), found = new Map();
    for (const p of props) {
      const w = declared(win, el, p);
      if (w?.inline) return { why: `its ${p} is set in its style attribute` };
      if (w && !w.cls && /[.#[]/.test(w.selector ?? '') && changed.includes(p)) return { why: `its ${p} is written by ${w.selector}, not a class on it` };
      if (w?.cls) {
        const extra = setsOf(w).filter((x) => !SAFE[group].test(x));
        if (extra.length && changed.includes(p)) return { why: `${w.cls} sets ${extra[0]} too, so it cannot be swapped for a ${group} class` };
        found.set(p, w);
      }
    }
    // the classes that write what changed, and whether each writes only what changed
    const touched = new Map(); for (const p of changed) { const w = found.get(p); if (w) touched.set(w.cls, w); }
    const narrow = [...touched.values()].every((w) => props.filter((q) => setsOf(w).includes(q)).every((q) => changed.includes(q)));
    const take = narrow ? touched : new Map([...found.values()].map((w) => [w.cls, w]));
    const prefixes = new Set([...take.keys()].map((k) => /^(.*:)[^:]+$/.exec(k)?.[1] ?? ''));
    if (prefixes.size > 1) return { why: `its ${group} is written at more than one screen size or state (${[...take.keys()].join(', ')})` };
    const prefix = [...prefixes][0] ?? '';
    // the sides the new classes draw: what changed, and (taking a wider class out) everything it wrote
    const drawsIt = (p) => changed.includes(p) || (!narrow && found.has(p));
    const value = (p) => px(c.to.has(p) ? c.to.get(p) : s.getPropertyValue(p));
    let to;
    if (group === 'padding') to = spell.pad(PAD.map(value), PAD.map(drawsIt));
    else if (group === 'gap') to = drawsIt('row-gap') && drawsIt('column-gap') ? spell.gap(value('row-gap'), value('column-gap'), true) : drawsIt('row-gap') ? [spell.gapOne('row-gap', value('row-gap'))] : [spell.gapOne('column-gap', value('column-gap'))];
    else if (group === 'font-weight') to = [spell.one('font-weight', Number(c.to.get('font-weight')))];
    else if (group === 'align-items') to = [spell.one('align-items', String(c.to.get('align-items')).trim())];
    else to = [((group === 'width' || group === 'height') && c.cls?.get(props[0])) || spell.one(props[0], value(props[0]))];
    if (to.some((x) => !x)) return { why: `there is no class for its ${group}` };
    to = to.map((x) => prefix + x);
    const from = [...take.keys()];
    if (!from.length) return { list: [{ kind: 'add', to }] };
    // whether the new class wins over the old where both are on one element (a component that does not merge classes
    // keeps its own and adds the one passed in at the place): the writer measures "this one" by it
    let wins = null; try { wins = to[0] ? classWins(win, from[0], to[0]) : null; } catch { wins = null; }
    return { list: [{ kind: 'swap', from: from[0], to, wins }, ...from.slice(1).map((f) => ({ kind: 'swap', from: f, to: [] }))] };
  }
}

// What a rule writes, by the sides' own names (a rule written with `padding-block` lists padding-block-start)
const LOGICAL = { 'padding-block-start': 'padding-top', 'padding-block-end': 'padding-bottom', 'padding-inline-start': 'padding-left', 'padding-inline-end': 'padding-right', 'margin-block-start': 'margin-top', 'margin-block-end': 'margin-bottom', 'margin-inline-start': 'margin-left', 'margin-inline-end': 'margin-right' };
const setsOf = (w) => [...new Set((w.sets ?? []).filter((x) => !x.startsWith('--')).map((x) => LOGICAL[x] ?? x))];

/** The edit mode for one window, drawing in the view's layer. */
export function editMode(win, io) { return new EditMode(win, io); }
