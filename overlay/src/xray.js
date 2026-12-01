/* ─────────────────────────────────────────────────────────
 * X-RAY · React Plumber overlay (prototype, 2026-11-13)
 *
 * The owner: "show the x-ray version of the current selected element / component … and other info whatever we can
 * expose in a very delightful manner", in place of the whole page's heat. Decided with the owner: it follows the
 * element under the pointer (a click pins it); it shows space, shape and size, type and colour, and where it comes
 * from; it will be changed in place (next layer); the heat goes, the list stays.
 *
 * Two parts, drawn over the page, never on it:
 *  on the element   its space in the visual language's patterns: padding hatched, margin dotted, gaps striped; the
 *                   colour is the verdict (mint on your scale, coral off it, sky when there is no scale to judge by).
 *                   Its corners traced where they round; its width and height as rulers just outside it.
 *  beside it        the X-ray card: the part's toy, its name, its file and line; its box drawn small (margin, padding,
 *                   content with each side's value and token); then corner, gap, type and colour, one row each, with
 *                   the verdict on every value. Rows arrive one after another.
 *
 *   import { XRAY_CSS, xray } from './xray.js';
 *   layer.innerHTML = xray(el, { tokenOf, origin, room, source })
 *
 *   tokenOf(family, px) → token name | null (off your scale); leave it out and nothing is judged
 *   origin   { left, top } of the layer in the viewport (0, 0 for a fixed layer)
 *   room     { left, top, right, bottom } the card must stay inside (the viewport by default)
 * ───────────────────────────────────────────────────────── */
import { gaps, sizing } from './boxmodel.js';
import { toyOf } from './toys.js';
import { esc } from './choices.js';
import { placeOf, atPlace } from './stamp.js';
import { SHADOW_PICK as SW, MOTION_PICK as MW, LAYOUT_PICK as LW } from './words.js';

const SIDES = ['top', 'right', 'bottom', 'left'];
const px = (v) => parseFloat(v) || 0;
const r1 = (n) => Math.round(n * 10) / 10;
const CARD_W = 292;

export const XRAY_CSS = `
  .xr { position: absolute; inset: 0; pointer-events: none; }
  .xr svg.xr-on { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .xr .xr-draw { animation: xr-in 260ms var(--pl-ease-out) both; }
  @keyframes xr-in { from { opacity: 0; } }
  .xr .xr-zone { animation: xr-in 160ms var(--pl-ease-out) both; }
  .xr-say { position: absolute; translate: -50% 0; z-index: 2; display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 5px 0 9px; border-radius: 99px; white-space: nowrap;
    background: var(--pl-bg-surface); color: var(--pl-text-primary); box-shadow: var(--pl-shadow-tag); font: 500 11.5px/1 var(--pl-mono); font-variant-numeric: tabular-nums; animation: pl-pop 220ms var(--pl-spring-pop) both; }
  .xr-say b { font: 600 11.5px/1 var(--pl-sans); }
  .xr-say i { font: 600 10.5px/1 var(--pl-sans); font-style: normal; padding: 3px 6px; border-radius: 99px; }
  .xr-say i.on { background: var(--pl-mint-soft); color: var(--pl-mint-ink); } .xr-say i.off { background: var(--pl-coral-soft); color: var(--pl-coral-ink); }
  .xr-say kbd { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 3px; border-radius: 6px; font: 600 11px/1 var(--pl-sans); background: var(--pl-bg-inset); box-shadow: inset 0 -1px 0 var(--pl-border-default), 0 0 0 1px var(--pl-border-default); }
  .xr .ruler { font: 600 10.5px/1 var(--pl-mono); font-variant-numeric: tabular-nums; }
  /* a pill: a hue's pale, lettered in its ink (pairs.js). Deep ink with white words by hand turned white on white in the
     dark scheme, where the ink is white */
  .xr .ruler-pill { position: absolute; translate: -50% -50%; padding: 3px 6px; border-radius: 99px; background: var(--pl-sky-soft); color: var(--pl-sky-ink);
    font: 600 10.5px/1 var(--pl-mono); font-variant-numeric: tabular-nums; white-space: nowrap; box-shadow: 0 0 0 2px var(--pl-bg-surface); animation: pl-pop 260ms var(--pl-spring-pop) 80ms both; }

  /* the card: paper, lifted, travelling to its element on the overlay's spring */
  /* the card's words come in two colours only, and nothing is smaller than 11px (owner, 2026-11-13: "the text is muddy
     and merging in the background"): values and names in primary; labels, units and paths in a secondary lifted toward
     primary, so a label reads at a glance on the card (about 9:1 dark, 10:1 light) instead of sinking into it */
  .xr-card, .xr-hand, .xr-list, .xr-res, .xr-note, .xr-live { --xr-label: color-mix(in oklab, var(--pl-text-secondary) 45%, var(--pl-text-primary)); }
  .xr-card { position: absolute; left: 0; top: 0; width: ${CARD_W}px; box-sizing: border-box; padding: 14px 14px 12px; border-radius: 18px;
    background: var(--pl-bg-surface); color: var(--pl-text-primary); box-shadow: var(--pl-shadow-card); font: 500 12px/16px var(--pl-sans);
    transition: transform 420ms var(--pl-spring); }
  .xr-card[data-fresh] { transition: none; }
  /* arriving after the wait: it grows from 90% out of the side its beak is on, and fades in; gentle, no overshoot */
  .xr-card[data-enter] { animation: xr-card-in 240ms var(--pl-ease-out, cubic-bezier(.2,.8,.2,1)) both; }
  .xr-card[data-side="right"] { transform-origin: 0 50%; } .xr-card[data-side="left"] { transform-origin: 100% 50%; }
  .xr-card[data-side="bottom"] { transform-origin: 50% 0; } .xr-card[data-side="top"] { transform-origin: 50% 100%; }
  @keyframes xr-card-in { from { opacity: 0; scale: .9; } }
  /* the beak: a small point on the card's edge toward its element, like a tooltip's arrow, so it reads as anchored */
  .xr-card .beak { position: absolute; width: 12px; height: 12px; background: var(--pl-bg-surface); rotate: 45deg; box-shadow: -1px 1px 0 0 var(--pl-rule, rgb(0 0 0 / .08)); pointer-events: none; transition: top 420ms var(--pl-spring), left 420ms var(--pl-spring); }
  .xr-card[data-side="right"] .beak { left: -6px; } .xr-card[data-side="left"] .beak { right: -6px; rotate: 225deg; }
  .xr-card[data-side="bottom"] .beak { top: -6px; rotate: 135deg; } .xr-card[data-side="top"] .beak { bottom: -6px; rotate: -45deg; }
  .xr-card[data-short] .xr-body { overflow: auto; overscroll-behavior: contain; }
  .xr-head { display: grid; grid-template-columns: 30px 1fr; gap: 0 10px; align-items: center; }
  .xr-head .toy { grid-row: span 2; width: 30px; height: 30px; }
  .xr-head .toy svg { width: 100%; height: 100%; display: block; overflow: visible; }
  .xr-head b { font: 700 14px/18px var(--pl-sans); letter-spacing: -0.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .xr-head code { font: 500 11px/14px var(--pl-mono); color: var(--xr-label); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; direction: rtl; text-align: left; }
  .xr-head code.none { color: var(--xr-label); direction: ltr; }

  /* the box, drawn small: each ring in its pattern, each side's value on it */
  .xr-box { position: relative; margin: 12px 0 4px; height: 148px; border-radius: 14px; background: var(--pl-bg-inset); box-shadow: var(--pl-shadow-well); }
  .xr-box .ring { position: absolute; border-radius: 12px; }
  .xr-box .m { inset: 8px; border: 1.5px dashed color-mix(in oklab, var(--pl-block-margin) 85%, var(--pl-text-primary)); background: radial-gradient(color-mix(in oklab, var(--pl-block-margin) 85%, transparent) 1.25px, transparent 1.7px) 0 0 / 6px 6px; }
  .xr-box .p { inset: 30px 38px; border-radius: 10px; background: repeating-linear-gradient(-45deg, color-mix(in oklab, var(--pl-block-padding) 55%, transparent) 0 2px, transparent 2px 5px), color-mix(in oklab, var(--pl-block-padding) 10%, var(--pl-bg-surface)); box-shadow: 0 0 0 1.5px var(--c); }
  .xr-box .c { inset: 56px 70px; border-radius: 6px; display: grid; place-items: center; background: var(--pl-bg-surface); box-shadow: 0 1px 2px rgb(0 0 0 / .12); font: 600 11px/1 var(--pl-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .xr-box .v { position: absolute; translate: -50% -50%; display: inline-flex; gap: 3px; align-items: baseline; padding: 2px 5px; border-radius: 99px; white-space: nowrap;
    font: 600 11px/1.1 var(--pl-mono); font-variant-numeric: tabular-nums; background: var(--pl-bg-surface); box-shadow: 0 0 0 1px color-mix(in oklab, var(--c) 45%, transparent); color: var(--pl-text-primary); }
  .xr-box .v i { font-style: normal; color: var(--c); }
  .xr-box .v.zero { box-shadow: 0 0 0 1px var(--pl-border-default); color: var(--xr-label); }
  /* a name on a pattern sits on something solid, like the values do (nothing crosses text): a small tag keyed in its block's colour */
  .xr-box .lab { position: absolute; padding: 2px 5px; border-radius: var(--pl-radius-tag, 4px); font: 600 11px/1 var(--pl-sans);
    color: var(--xr-label); background: var(--pl-bg-surface); box-shadow: 0 0 0 1px color-mix(in oklab, var(--k) 45%, transparent); }

  .xr-rows { display: grid; gap: 2px; margin-top: 8px; }
  .xr-row { display: grid; grid-template-columns: 22px 58px 1fr; gap: 8px; align-items: center; min-height: 30px; padding: 0 4px; border-radius: 10px; animation: xr-row 360ms var(--pl-ease-out) both; }
  .xr-row .toy { width: 22px; height: 22px; } .xr-row .toy svg { width: 100%; height: 100%; display: block; overflow: visible; }
  .xr-row .k { color: var(--xr-label); font-weight: 600; }
  .xr-row .val { display: flex; flex-wrap: nowrap; white-space: nowrap; gap: 4px 6px; align-items: center; font: 500 12px/16px var(--pl-mono); font-variant-numeric: tabular-nums; }
  @keyframes xr-row { from { opacity: 0; translate: 0 4px; } }
  .xr-tok { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 99px; font: 600 11px/1 var(--pl-sans); }
  .xr-tok.on { background: var(--pl-mint-soft); color: var(--pl-mint-ink); }
  .xr-tok.off { background: var(--pl-coral-soft); color: var(--pl-coral-ink); }
  /* a number you can change: it looks pressable, lifts under the pointer, and says how (drag sideways) */
  .xr-card .ch { cursor: ew-resize; touch-action: none; user-select: none; -webkit-user-select: none; transition: background-color 140ms var(--pl-ease-out), box-shadow 140ms var(--pl-ease-out), scale 220ms var(--pl-spring-pop); }
  .xr-card .ch.n { display: inline-grid; place-items: center; min-width: 28px; height: 22px; padding: 0 6px; border-radius: 7px; background: var(--pl-bg-inset); box-shadow: inset 0 -1px 0 var(--pl-border-default); }
  .xr-card .ch:hover { background: var(--pl-sky-soft); scale: 1.06; }
  .xr-card .ch[data-held] { background: var(--pl-sky); color: var(--pl-sky-on); scale: 1.1; }
  .xr-card .ch[data-held] i { color: var(--pl-sky-on); }
  .xr-card .ch[data-changed]:not([data-held]) { box-shadow: 0 0 0 1.5px var(--pl-pink); }
  .xr-chip { display: inline-grid; place-items: center; width: 30px; height: 20px; border-radius: 6px; font-size: 12px; line-height: 1; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .12); }
  .xr-sw { display: inline-block; width: 16px; height: 16px; border-radius: 5px; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .14); vertical-align: -3px; }
  .xr-aa { font-family: var(--pl-sans); font-weight: 700; }
  /* the same element, another part pointed at: nothing arrives again; only what changed is redrawn, still */
  .xr[data-still] .xr-draw, .xr[data-still] .ruler-pill, .xr-card[data-still] .xr-row { animation: none; }
  @media (prefers-reduced-motion: reduce) { .xr-card[data-enter] { animation-name: xr-in; } .xr .xr-draw, .xr .ruler-pill, .xr-row { animation: none; } .xr-card { transition: none; } }
`;

// what kind of part an element is, by its tag and role: the toy at the head of its card
function partOf(el) {
  const t = el.localName, role = el.getAttribute('role');
  if (t === 'button' || role === 'button') return 'button';
  if (t === 'a') return 'link';
  if (t === 'img' || t === 'picture') return 'image';
  if (t === 'svg') return 'icon';
  if (t === 'input') return el.type === 'checkbox' ? 'checkbox' : 'input';
  if (/^h[1-6]$/.test(t)) return 'heading';
  if (t === 'ul' || t === 'ol') return 'list';
  if (t === 'nav') return 'navigation';
  if (t === 'header') return 'header';
  if (t === 'p' || t === 'span' || t === 'li') return 'text';
  const cs = getComputedStyle(el);
  if (/flex|grid/.test(cs.display) && cs.flexDirection !== 'column' && el.children.length > 1 && !/column/.test(cs.gridAutoFlow)) return 'row';
  return 'card';
}

// a colour as the eye reads it, and the first painted background behind an element
// any CSS colour as [r, g, b, a]: rgb() is read as it is; oklch(), color() and the rest are drawn on a 1px canvas and
// read back, as the browser resolves them (Tailwind 4 writes oklch: read as rgb, it gave #0100115 and a blank sample, U64)
let pen = null;
const rgbOf = (s) => {
  if (/^rgba?\(/.test(s)) return (s.match(/[\d.]+/g) ?? []).map(Number);
  try {
    pen ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = '#000'; pen.fillStyle = s; pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  } catch { return []; }
};
const hex = ([r, g, b]) => `#${[r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
function backdrop(el) {
  for (let e = el; e; e = e.parentElement) { const c = rgbOf(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c; }
  return [255, 255, 255];
}
const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

/** The X-ray of one element: the drawing on it and the card beside it, as html for a positioned layer. */
/* A shadow, shown as what it makes: a little of the element, on its ground, wearing it. */
export function shadeOf(el, css) {
  let g = backdrop(el.parentElement ?? el), f = backdrop(el);
  // on a dark page both are lifted by one amount, or every sample is the same dark square
  if (g[0] * 0.2126 + g[1] * 0.7152 + g[2] * 0.0722 < 90) [g, f] = [g, f].map((c, i) => c.slice(0, 3).map((n) => n + (255 - n) * (i ? 0.5 : 0.3)));
  const under = hex(g), face = hex(f);
  return `<i class="xr-shade" aria-hidden="true" style="background:${under}"><i style="background:${face};box-shadow:${esc(css || 'none')}"></i></i>`;
}
/* A motion, shown as what it does: a little of the element on its ground, playing it over and over (still, at its end,
 * under reduced motion). The page's own easing and time; the keyframes hold its rest and its end a moment each. */
export function moveOf(el, css = {}) {
  const lift = (c) => (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722 < 90 ? c.slice(0, 3).map((n) => n + (255 - n) * 0.3) : c);
  const rest = css.rest ?? {}, end = css.active ?? {}, ms = parseFloat(css.transitionDuration) * (/[^m]s$/.test(css.transitionDuration ?? '') ? 1000 : 1) || 200;
  const vars = `--r:${rest.transform ?? 'none'};--a:${end.transform ?? 'none'};--o0:${rest.opacity ?? 1};--o1:${end.opacity ?? 1};--d:${Math.round(ms)}ms;--e:${css.transitionTimingFunction ?? 'ease'}`;
  return `<i class="xr-mo${css.trigger === 'enter' ? ' in' : ''}" aria-hidden="true" style="background:${hex(lift(backdrop(el.parentElement ?? el)))}"><i style="background:${hex(lift(backdrop(el)))};${esc(vars)}"></i></i>`;
}
// Plays a motion on the element itself, once, as a preview: there and back for a state, in for an entrance.
export function playMotion(el, css) {
  if (!el?.animate || !css || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ms = parseFloat(css.transitionDuration) * (/[^m]s$/.test(css.transitionDuration ?? '') ? 1000 : 1) || 200, easing = css.transitionTimingFunction || 'ease';
  const rest = { transform: 'none', ...css.rest }, end = { transform: 'none', ...css.active };
  if (css.trigger === 'enter') { el.animate([rest, end], { duration: ms, easing }); return; }
  const hold = css.trigger === 'press' ? 140 : 520, total = ms * 2 + hold;
  el.animate([{ ...rest, offset: 0, easing }, { ...end, offset: ms / total }, { ...end, offset: (ms + hold) / total, easing }, { ...rest, offset: 1 }], { duration: total });
}
/* A layout, shown as what it makes: four parts laid out that way, so two layouts that differ look different even for an
 * element of two parts (side by side wraps where two columns don't). */
export function layoutOf(s) {
  const k = 4, cols = s.mode === 'grid' ? (s.cols?.[0]?.startsWith('repeat') ? 3 : s.cols?.length ?? 2) : 1;
  const how = s.mode === 'grid' ? `display:grid;grid-template-columns:repeat(${Math.min(cols, 4)},1fr)` : s.mode === 'flex' ? `display:flex;flex-direction:${s.dir === 'column' ? 'column' : 'row'};flex-wrap:${s.wrap === 'wrap' ? 'wrap' : 'nowrap'}${s.dir === 'column' ? '' : ';--w:9px'}` : 'display:flex;flex-direction:column';
  return `<i class="xr-lay" aria-hidden="true"><i style="${how}">${'<b></b>'.repeat(k)}</i></i>`;
}
function layoutRow(s) {
  if (!s.options) return `<span class="xr-val0">${esc(s.why ? s.name ?? '' : LW.reading)}</span>${s.why ? `<span class="xr-why">${esc(s.why)}</span>` : ''}`;
  const o = s.options[s.at ?? s.start];
  return `<button type="button" class="ch n xr-pick" data-prop="--plumb-layout" aria-haspopup="listbox" aria-label="${esc(`${LW.layout}: ${o.name}`)}">${layoutOf(o.s)}<span>${esc(o.name)}</span></button>`;
}
// a recipe's row (a shadow, a motion): reading, the one it has (opens the picker), or why it can't be changed here
function motionRow(s) {
  if (!s.options) return `<span class="xr-val0">${esc(s.why ? s.name ?? '' : MW.reading)}</span>${s.why ? `<span class="xr-why">${esc(s.why)}</span>` : ''}`;
  const o = s.options[s.at ?? s.start];
  return `<button type="button" class="ch n xr-pick" data-prop="--plumb-motion" aria-haspopup="listbox" aria-label="${esc(`${MW.motion}: ${o.name}`)}"><span>${esc(o.name)}</span></button>`;
}
// its row: reading, a token of yours or a hard-coded value (both open the picker), or why it can't be changed here
function shadowRow(el, s) {
  if (!s.options) return s.why ? `<span class="xr-val0">${s.css ? shadeOf(el, s.css) : ''}${esc(s.name ?? '')}</span><span class="xr-why">${esc(s.why)}</span>` : `<span class="xr-val0">${SW.reading}</span>`;
  const o = s.options[s.at ?? s.start];
  return `<button type="button" class="ch n xr-pick${o.hard ? ' hard' : ''}" data-prop="box-shadow" aria-haspopup="listbox" aria-label="${esc(`${SW.shadow}: ${o.name}${o.hard ? `, ${SW.hard}` : ''}`)}"${o.hard ? ` title="${esc(o.css || o.name)}"` : ''}>${o.none ? '' : shadeOf(el, o.css)}<span>${esc(o.hard ? SW.hard : o.name)}</span></button>`;
}

export function xray(el, { shadow = null, motion = null, layout = null, tokenOf, origin = { left: 0, top: 0 }, room, source, name, fresh = false, zone = null, lit = [] } = {}) {
  const cs = getComputedStyle(el), R = el.getBoundingClientRect();
  const r = { left: R.left - origin.left, top: R.top - origin.top, right: R.right - origin.left, bottom: R.bottom - origin.top, width: R.width, height: R.height };
  room ??= { left: 8, top: 8, right: innerWidth - origin.left - 8, bottom: innerHeight - origin.top - 8 };
  // a value's verdict: on the scale (its token), off it, or not judged
  const judge = (family, n) => {
    if (!n) return { n: 0, c: 'var(--pl-icon-tick, #bbb)', zero: true };
    if (!tokenOf) return { n: r1(n), c: 'var(--pl-sky)' };
    const t = tokenOf(family, n);
    return t ? { n: r1(n), t, on: true, c: 'var(--pl-on)' } : { n: r1(n), off: true, c: 'var(--pl-off)' };
  };
  const m = SIDES.map((s) => px(cs.getPropertyValue(`margin-${s}`)));
  const b = SIDES.map((s) => (cs.getPropertyValue(`border-${s}-style`) === 'none' ? 0 : px(cs.getPropertyValue(`border-${s}-width`))));
  const p = SIDES.map((s) => px(cs.getPropertyValue(`padding-${s}`)));
  const pj = p.map((n) => judge('spacing', n)), mj = m.map((n) => judge('spacing', n));
  const G = gaps(el, cs).map((g) => ({ ...g, x: g.x - origin.left, y: g.y - origin.top }));
  const gj = G.length ? judge('spacing', G[0].n) : null;
  const rad = px(cs.borderTopLeftRadius), rj = judge('radius', rad);
  const fs = px(cs.fontSize), lh = cs.lineHeight === 'normal' ? fs * 1.2 : px(cs.lineHeight), tj = judge('type', fs);
  const anyOff = [...pj, ...mj, gj, rj, tj].some((v) => v?.off);
  const ink = anyOff ? 'var(--pl-off)' : tokenOf ? 'var(--pl-on)' : 'var(--pl-instrument)';

  // ── on the element ──
  // Each block in its own hue and pattern, always (tokens.css --pl-block-*; the token pickers page is the reference):
  // padding mint hatch, margin butter dots, gap lilac stripes, the corner a pink arc. Whether a value is right is never
  // the block's colour: a band off your scale gets a coral dashed outline, and the pills and the card say the token.
  const BLOCK = { padding: 'var(--pl-block-padding)', margin: 'var(--pl-block-margin)', gap: 'var(--pl-block-gap)', corner: 'var(--pl-block-corner)', size: 'var(--pl-block-size)', type: 'var(--pl-instrument)' };
  const blockOf = (z) => (z.box ?? (z.prop === 'gap' || /gap$/.test(z.prop) ? 'gap' : z.family === 'radius' ? 'corner' : z.family === 'size' ? 'size' : 'type'));
  const pat = (id, body, rot) => `<pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse"${rot ? ' patternTransform="rotate(45)"' : ''}>${body}</pattern>`;
  const defs = pat('xr-pad', `<rect width="2" height="5" fill="${BLOCK.padding}" opacity=".7"/>`, true)
    + `<pattern id="xr-mar" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.25" fill="color-mix(in oklab, ${BLOCK.margin} 85%, var(--pl-butter-ink))"/></pattern>`
    + pat('xr-gap', `<rect width="2" height="5" fill="${BLOCK.gap}" opacity=".7"/>`, false);
  const rect = (x, y, w, h, fill, extra = '') => (w > 0.5 && h > 0.5 ? `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}" ${extra}/>` : '');
  const ix = r.left + b[3], iy = r.top + b[0], iw = r.width - b[1] - b[3], ih = r.height - b[0] - b[2];
  const tintOf = (hue, k = 12) => `color-mix(in oklab, ${hue} ${k}%, transparent)`;
  const offLine = 'stroke="var(--pl-off)" stroke-width="1.25" stroke-dasharray="3 2"';
  let draw = '';
  // margin: butter dots outside the border
  [[r.left - m[3], r.top - m[0], r.width + m[1] + m[3], m[0]], [r.right, r.top, m[1], r.height], [r.left - m[3], r.bottom, r.width + m[1] + m[3], m[2]], [r.left - m[3], r.top, m[3], r.height]]
    .forEach(([x, y, w, h], i) => { if (m[i]) draw += rect(x, y, w, h, tintOf(BLOCK.margin, 16)) + rect(x, y, w, h, 'url(#xr-mar)', mj[i].off ? offLine : ''); });
  // padding: mint hatch inside it
  [[ix, iy, iw, p[0]], [ix + iw - p[1], iy + p[0], p[1], ih - p[0] - p[2]], [ix, iy + ih - p[2], iw, p[2]], [ix, iy + p[0], p[3], ih - p[0] - p[2]]]
    .forEach(([x, y, w, h], i) => { if (p[i]) draw += rect(x, y, w, h, tintOf(BLOCK.padding)) + rect(x, y, w, h, 'url(#xr-pad)', pj[i].off ? offLine : ''); });
  // gaps: lilac stripes across each
  for (const g of G) draw += rect(g.x, g.y, g.w, g.h, tintOf(BLOCK.gap)) + rect(g.x, g.y, g.w, g.h, 'url(#xr-gap)', gj?.off ? offLine : '');
  // the content, a faint dashed line; the element's own edge: coral and dashed while anything is off, mint when all of it
  // is on your scale, sky when there's no scale to judge by
  draw += rect(ix + p[3], iy + p[0], iw - p[1] - p[3], ih - p[0] - p[2], 'none', `stroke="var(--pl-instrument)" stroke-opacity=".5" stroke-dasharray="3 3" rx="${Math.max(0, rad - Math.max(p[0], p[3]))}"`);
  draw += rect(r.left, r.top, r.width, r.height, 'none', `stroke="${ink}" stroke-width="1.5" rx="${Math.min(rad, r.width / 2, r.height / 2)}"${anyOff ? ' stroke-dasharray="4 3"' : ''}`);
  // corners: the pink arc where it rounds
  if (rad > 1) {
    const k = Math.min(rad, r.width / 2, r.height / 2);
    const arcs = [[r.left, r.top + k, r.left + k, r.top, 1], [r.right - k, r.top, r.right, r.top + k, 1], [r.right, r.bottom - k, r.right - k, r.bottom, 1], [r.left + k, r.bottom, r.left, r.bottom - k, 1]];
    draw += arcs.map(([x1, y1, x2, y2]) => `<path d="M${r1(x1)} ${r1(y1)}A${r1(k)} ${r1(k)} 0 0 1 ${r1(x2)} ${r1(y2)}" fill="none" stroke="${BLOCK.corner}" stroke-width="3" stroke-linecap="round"${rj.off ? ' stroke-dasharray="5 3"' : ''}/>`).join('');
  }
  // rulers: width above, height to the right, just clear of the margin
  const above = r.top - m[0] - 12, beside = r.right + m[1] + 12;
  const tick = `stroke="${BLOCK.size}" stroke-width="1.25"`;
  draw += `<path d="M${r1(r.left)} ${r1(above)}H${r1(r.right)}M${r1(r.left)} ${r1(above - 4)}v8M${r1(r.right)} ${r1(above - 4)}v8M${r1(beside)} ${r1(r.top)}V${r1(r.bottom)}M${r1(beside - 4)} ${r1(r.top)}h8M${r1(beside - 4)} ${r1(r.bottom)}h8" ${tick} fill="none"/>`;
  // the part in hand: drawn stronger, with one pill that says it and the key that changes it. The words themselves are
  // outlined, never filled: a tint laid over them made a button's label hard to read (U11)
  let said = '';
  if (zone) {
    const zj = judge(zone.family, zone.n), zx = zone.x - origin.left, zy = zone.y - origin.top, hue = BLOCK[blockOf(zone)];
    draw += `<rect class="xr-zone" x="${r1(zx)}" y="${r1(zy)}" width="${r1(zone.w)}" height="${r1(zone.h)}" rx="${zone.family === 'radius' ? 4 : 2}" fill="${blockOf(zone) === 'type' ? 'none' : tintOf(hue, 24)}" stroke="${zj.off ? 'var(--pl-off)' : hue}" stroke-width="2"${zj.zero || zj.off ? ' stroke-dasharray="4 3"' : ''}/>`;
    // the pill sits outside the element, beside the part: under it for a bottom or inside part, above for a top one
    const up = zone.side === 'top' || zone.prop === 'width';
    const py = up ? Math.min(zy, r.top - m[0] - 12) - 32 : Math.max(zy + zone.h, r.bottom + m[2]) + 8;
    said = `<span class="xr-say" style="left:${r1(zx + zone.w / 2)}px;top:${r1(py)}px"><b>${esc(zone.said)}</b> ${zone.family === 'radius' && zone.n > 500 ? '' : zj.n}${zj.t ? ` <i class="on">${esc(zj.t)}</i>` : zj.off ? ' <i class="off">hard-coded</i>' : ''}</span>`;
  }
  // parts in hand while a picker has them: drawn strong, no pill (the picker says it)
  for (const lz of lit) { const lj = judge(lz.family, lz.n), hue = BLOCK[blockOf(lz)]; draw += `<rect class="xr-zone" x="${r1(lz.x - origin.left)}" y="${r1(lz.y - origin.top)}" width="${r1(lz.w)}" height="${r1(lz.h)}" rx="2" fill="${blockOf(lz) === 'type' ? 'none' : tintOf(hue, 24)}" stroke="${lj.off ? 'var(--pl-off)' : hue}" stroke-width="2"${lj.off ? ' stroke-dasharray="4 3"' : ''}/>`; }
  const wSz = sizing(el, cs, 'w'), hSz = sizing(el, cs, 'h');
  // the rulers' numbers carry their verdict too: deep coral off your sizes, deep mint on one (with its name)
  const sz = (n) => { const v = judge('size', n); return v.off ? 'background:var(--pl-coral-soft);color:var(--pl-coral-ink)' : v.on ? 'background:var(--pl-mint-soft);color:var(--pl-mint-ink)' : ''; };
  const named = (txt, n) => { const v = judge('size', n); return v.on ? `${txt} · ${v.t}` : txt; };
  // one pill on the page at a time: the part pointed at says itself and nothing else does; at rest the size pills
  // show only on an element big enough to carry them clear of itself and its neighbours (the card has the size)
  const pills = said || ((r.width >= 120 ? `<span class="ruler-pill" style="left:${r1(r.left + r.width / 2)}px;top:${r1(above)}px;${sz(r.width)}">${esc(named(wSz, r.width))}</span>` : '')
    + (r.height >= 96 ? `<span class="ruler-pill" style="left:${r1(beside)}px;top:${r1(r.top + r.height / 2)}px;${sz(r.height)}">${esc(named(hSz, r.height))}</span>` : ''));

  // ── the card ──
  const tok = (v) => (v.zero ? '' : v.on ? `<span class="xr-tok on">${esc(v.t)}</span>` : v.off ? '<span class="xr-tok off">hard-coded</span>' : '');
  // every number is a control: data-prop names the property it changes (drag it, scroll on it, click it for a list)
  // one number per side, its px; the token's name on hover. Two numbers side by side ("96 24", px then a Tailwind step
  // named by a number) read as a pair of random numbers (U10); the side's colour already says on your tokens or off
  const side = (v, x, y, prop) => `<span class="v ch${v.zero ? ' zero' : ''}" data-prop="${prop}" style="--c:${v.c};left:${x};top:${y}"${v.t ? ` title="${esc(`${v.n}px · ${v.t}`)}"` : ''}>${v.n}</span>`;
  const chip = (prop, v, txt = v.n) => `<span class="ch n" data-prop="${prop}">${txt}</span>`;
  const pc = pj.some((v) => v.off) ? 'var(--pl-off)' : tokenOf ? 'var(--pl-on)' : 'var(--pl-instrument)';
  const box = `<div class="xr-box">
      <span class="ring m"></span><span class="lab" style="left:13px;top:12px;--k:var(--pl-block-margin)">Margin</span>
      <span class="ring p" style="--c:${pc}"></span><span class="lab" style="left:43px;top:34px;--k:var(--pl-block-padding)">Padding</span>
      <span class="ring c">${Math.round(r.width - b[1] - b[3] - p[1] - p[3])} × ${Math.round(r.height - b[0] - b[2] - p[0] - p[2])}</span>
      ${side(mj[0], '50%', '19px', 'margin-top')}${side(mj[1], 'calc(100% - 23px)', '50%', 'margin-right')}${side(mj[2], '50%', 'calc(100% - 19px)', 'margin-bottom')}${side(mj[3], '23px', '50%', 'margin-left')}
      ${side(pj[0], '50%', '43px', 'padding-top')}${side(pj[1], 'calc(100% - 54px)', '50%', 'padding-right')}${side(pj[2], '50%', 'calc(100% - 43px)', 'padding-bottom')}${side(pj[3], '54px', '50%', 'padding-left')}
    </div>`;
  const fg = rgbOf(cs.color), bg = backdrop(el), ratio = contrast(fg, bg), big = fs >= 24 || (fs >= 18.66 && px(cs.fontWeight) >= 700);
  const pass = ratio >= (big ? 3 : 4.5);
  const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
  const rows = [
    ['size', 'Size', `${chip('width', judge('size', r.width), Math.round(r.width))}<span style="color:var(--xr-label)">×</span>${chip('height', judge('size', r.height), Math.round(r.height))}`],
    ['corner', 'Corner', `${chip('border-radius', rj, rad > 500 ? 'full' : rj.n)}${tok(rj)}`],
    shadow ? ['shadow', SW.shadow, shadowRow(el, shadow)] : null,
    motion ? ['motion', MW.motion, motionRow(motion)] : null,
    layout ? ['grid', LW.layout, layoutRow(layout)] : null,
    // a row or a grid always has its gap here, even at 0, so a gap can be added from the card
    gj || /flex|grid/.test(cs.display) ? ['gap', 'Gap', (() => { const v = gj ?? judge('spacing', px(cs.columnGap) || px(cs.rowGap)); return `${chip('gap', v, v.n)}${tok(v)}`; })()] : null,
    ['type', 'Type', `${chip('font-size', tj, r1(fs))}<span style="color:var(--xr-label)">/${r1(lh)} · ${cs.fontWeight}</span>${tok(tj)}`],
    ['text colour', 'Colour', `<span class="xr-chip" style="color:${hex(fg)};background:${hex(bg)};font-family:${esc(cs.fontFamily)};font-weight:${cs.fontWeight}" title="${hex(fg)} on ${hex(bg)}">Aa</span>${ratio.toFixed(1)}<span class="xr-tok ${pass ? 'on' : 'off'}"><span class="xr-aa">${pass ? 'AA' : 'Below AA'}</span></span>`],
  ].filter(Boolean);
  // a reason said once: rows that can't be changed here for the same reason (every class under a condition) say it on
  // the first; the others keep it as their value's title
  const told = new Set();
  for (const row of rows) row[2] = row[2].replace(/<span class="xr-val0">([\s\S]*?)<\/span><span class="xr-why">([^<]*)<\/span>/, (all, val, why) => (told.has(why) ? `<span class="xr-val0" title="${why}">${val}</span>` : (told.add(why), all)));
  // a picture has no words: its rows are its shape and how it fills its box, not type and colour
  if (/^(img|picture|video|canvas)$/.test(el.localName)) {
    const g = (a, b2) => (b2 ? g(b2, a % b2) : a), w0 = Math.round(r.width), h0 = Math.round(r.height), d = g(w0, h0) || 1;
    const nice = [[1, 1], [4, 3], [3, 2], [16, 9], [3, 4], [2, 3], [9, 16]].find(([a, b2]) => Math.abs(w0 / h0 - a / b2) < 0.02);
    rows.splice(rows.findIndex((x) => x[0] === 'type'), 2,
      ['ratio', 'Ratio', nice ? `${nice[0]}:${nice[1]}<span class="xr-tok on">aspect-${nice[0] === nice[1] ? 'square' : nice.join('/')}</span>` : `${w0 / d}:${h0 / d}<span class="xr-tok off">no ratio</span>`],
      ['size', 'Fit', `${esc(cs.objectFit)}<span style="color:var(--xr-label)"> · ${esc(cs.objectPosition)}</span>`]);
  }
  const card = `<div class="xr-head"><i class="toy">${toyOf(partOf(el))}</i><b>${esc(name ?? el.localName)}</b>${source ? `<code>${esc(source)}</code>` : '<code class="none">not tied to a line yet</code>'}</div>
    ${box}
    <div class="xr-rows">${rows.map(([t, k, v], i) => `<div class="xr-row" style="animation-delay:${60 + i * 45}ms"><i class="toy">${toyOf(t)}</i><span class="k">${k}</span><span class="val">${v}</span></div>`).join('')}</div>`;
  // beside the element where there's room, else the other side, else below; always inside the room
  const H = 196 + rows.length * 32;
  let cx = r.right + m[1] + 36;
  if (cx + CARD_W > room.right) cx = r.left - m[3] - 24 - CARD_W;
  let cy = r.top;
  if (cx < room.left) { cx = Math.min(Math.max(room.left, r.left), room.right - CARD_W); cy = r.bottom + m[2] + 24; }
  cy = Math.max(room.top, Math.min(cy, room.bottom - H));
  return {
    page: `<svg class="xr-on" aria-hidden="true"><defs>${defs}</defs><g class="xr-draw">${draw}</g></svg>${pills}`,
    card, at: { x: Math.round(cx), y: Math.round(cy) }, fresh,
  };
}

/* The parts of an element you can point at, each a property you can change: a padding side, a gap, a corner, the
 * words. Viewport rects, smallest first, so the pointer finds the most particular one. */
export function zonesOf(el) {
  const cs = getComputedStyle(el), r = el.getBoundingClientRect();
  const b = SIDES.map((s) => (cs.getPropertyValue(`border-${s}-style`) === 'none' ? 0 : px(cs.getPropertyValue(`border-${s}-width`))));
  const p = SIDES.map((s) => px(cs.getPropertyValue(`padding-${s}`)));
  const ix = r.left + b[3], iy = r.top + b[0], iw = r.width - b[1] - b[3], ih = r.height - b[0] - b[2];
  const out = [];
  const add = (z) => { if (z.w > 0.5 && z.h > 0.5) out.push(z); };
  const rad = px(cs.borderTopLeftRadius);
  // the corner is a small square at each corner (at most 9px), so on a pill the side padding stays reachable
  if (rad > 1) { const k = Math.max(6, Math.min(rad * 0.6, 9, r.width / 4, r.height / 3)); [[r.left, r.top], [r.right - k, r.top], [r.right - k, r.bottom - k], [r.left, r.bottom - k]].forEach(([x, y]) => add({ prop: 'border-radius', family: 'radius', toy: 'corner', said: 'Corner', n: rad, x, y, w: k, h: k })); }
  const pad = [[ix, iy, iw, p[0]], [ix + iw - p[1], iy + p[0], p[1], ih - p[0] - p[2]], [ix, iy + ih - p[2], iw, p[2]], [ix, iy + p[0], p[3], ih - p[0] - p[2]]];
  pad.forEach(([x, y, w, h], i) => add({ prop: `padding-${SIDES[i]}`, side: SIDES[i], box: 'padding', family: 'spacing', toy: 'padding', said: `Padding ${SIDES[i]}`, n: p[i], x, y, w, h }));
  for (const g of gaps(el, cs)) add({ prop: g.col ? 'row-gap' : 'column-gap', family: 'spacing', toy: 'gap', said: 'Gap', n: g.n, x: g.x, y: g.y, w: g.w, h: g.h, col: g.col });
  // margin, outside each side: always a band to take hold of, even at 0 (then a thin one, 10px)
  const m = SIDES.map((s) => px(cs.getPropertyValue(`margin-${s}`))), M = m.map((n) => Math.max(n, 10));
  [[r.left, r.top - M[0], r.width, M[0]], [r.right, r.top, M[1], r.height], [r.left, r.bottom, r.width, M[2]], [r.left - M[3], r.top, M[3], r.height]]
    .forEach(([x, y, w, h], i) => add({ prop: `margin-${SIDES[i]}`, side: SIDES[i], box: 'margin', family: 'spacing', toy: 'margin', said: `Margin ${SIDES[i]}`, n: m[i], x, y, w, h, outside: true }));
  // width and height: their rulers, just clear of the margin (where the X-ray draws them)
  const above = r.top - m[0] - 12, beside = r.right + m[1] + 12;
  add({ prop: 'width', family: 'size', toy: 'width', said: 'Width', n: r.width, x: r.left, y: above - 9, w: r.width, h: 18, outside: true });
  add({ prop: 'height', family: 'size', toy: 'height', said: 'Height', n: r.height, x: beside - 9, y: r.top, w: 18, h: r.height, outside: true });
  const words = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  if (words) add({ prop: 'font-size', family: 'type', toy: 'type', said: 'Text size', n: px(cs.fontSize), x: ix + p[3], y: iy + p[0], w: iw - p[1] - p[3], h: ih - p[0] - p[2] });
  return out;
}
export const zoneAt = (zones, x, y) => zones.filter((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;

/* The grips on the page: one per value you can change, always visible while the element is shown, each where its
 * value lives. Padding inside its side, margin outside it (even at 0), width and height on the right and bottom
 * edges, the corner on its arc, a gap in its middle. Along a side they never stack: padding at 35%, the edge at 50%,
 * margin at 65%. `sign(dx, dy)` turns a drag into px of the value (inward grows padding, outward grows margin). */
export function gripsOf(el) {
  const cs = getComputedStyle(el), r = el.getBoundingClientRect();
  const p = SIDES.map((s) => px(cs.getPropertyValue(`padding-${s}`))), m = SIDES.map((s) => px(cs.getPropertyValue(`margin-${s}`)));
  const out = [];
  const along = (side, f) => (side === 'top' || side === 'bottom' ? [r.left + r.width * f, side === 'top' ? r.top : r.bottom] : [side === 'left' ? r.left : r.right, r.top + r.height * f]);
  const IN = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] };
  SIDES.forEach((side, i) => {
    const [ux, uy] = IN[side], flat = side === 'top' || side === 'bottom';
    let [x, y] = along(side, 0.35);
    out.push({ prop: `padding-${side}`, box: 'padding', side, family: 'spacing', n: p[i], x: x + ux * Math.max(p[i] / 2, 5), y: y + uy * Math.max(p[i] / 2, 5), flat, sign: (dx, dy) => dx * ux + dy * uy });
    [x, y] = along(side, 0.65);
    out.push({ prop: `margin-${side}`, box: 'margin', side, family: 'spacing', n: m[i], x: x - ux * Math.max(m[i] / 2, 7), y: y - uy * Math.max(m[i] / 2, 7), flat, sign: (dx, dy) => -(dx * ux + dy * uy) });
  });
  out.push({ prop: 'width', family: 'size', n: r.width, x: r.right, y: r.top + r.height / 2, flat: false, edge: true, sign: (dx) => dx });
  out.push({ prop: 'height', family: 'size', n: r.height, x: r.left + r.width / 2, y: r.bottom, flat: true, edge: true, sign: (dx, dy) => dy });
  const rad = px(cs.borderTopLeftRadius), k = Math.min(rad, r.width / 2, r.height / 2);
  out.push({ prop: 'border-radius', family: 'radius', n: rad, x: r.left + Math.max(k * 0.29, 6), y: r.top + Math.max(k * 0.29, 6), dot: true, sign: (dx, dy) => (dx + dy) / 2 });
  const g = gaps(el, cs)[0];
  if (g) out.push({ prop: 'gap', family: 'spacing', n: g.n, x: g.x + g.w / 2, y: g.y + g.h / 2, flat: !g.col ? false : true, gap: true, sign: g.col ? (dx, dy) => dy : (dx) => dx });
  return out;
}

/* A repeated part (the rows of a list, a grid of cards, every avatar in them) is one part of your code drawn in many
 * places; a change to it is a change to that line, so by default it reaches every place (owner, 2026-11-13: "when we
 * have these repetitive elements the default behaviour should be to apply the changes to all the components not just
 * one"). The places are found by the element's place in your code, its stamp: every element the same line draws.
 * keyOf/all: another way to tell the places (the design site's demo uses its own labels). Alt as a change starts
 * changes only the one pointed at. */
export function peersOf(el, keyOf = placeOf, all = (k) => document.querySelectorAll(atPlace(k))) {
  const k = keyOf(el);
  const found = k ? [...all(k)] : [];
  return found.includes(el) ? found : [el];
}

/* Where the card goes, the way a tooltip finds its place (Floating UI's flip, shift and size): it never covers what it
 * points at.
 *   1. outside the container the element is read with, level with the element (it covers nothing read with it);
 *   2. else beside the element: right, then flipped to the left, then below, then above, the first side where it fits
 *      whole; along that side it shifts to stay in the room;
 *   3. else the side with the most room, and the card is shortened to fit there (its body scrolls) rather than cross
 *      onto the element.
 * Returns where, which side it's on (for the arrow) and the height it may have. */
export function placeCard(box, size, room, gap = 16, context = null) {
  const { w, h } = size, clampY = (y, hh = h) => Math.max(room.top, Math.min(y, room.bottom - hh)), clampX = (x) => Math.max(room.left, Math.min(x, room.right - w));
  if (context) {
    // a card taller than the room is shortened to it here too (its body scrolls), never run past the room's edge
    const tall = h > room.bottom - room.top ? Math.round(room.bottom - room.top) : null;
    // outside the surface and outside the element: an element can hang past its surface's edge (a chart's axis label
    // pinned left of the plot), and a card set against the surface covered it and took the click meant for it (journey 108)
    const right = Math.max(context.right, box.right), left = Math.min(context.left, box.left);
    if (room.right - (right + gap) >= w) return { x: Math.round(right + gap), y: Math.round(clampY(box.top, tall ?? h)), side: 'right', maxH: tall };
    if (left - gap - room.left >= w) return { x: Math.round(left - gap - w), y: Math.round(clampY(box.top, tall ?? h)), side: 'left', maxH: tall };
  }
  const sides = [
    { side: 'right', fit: room.right - (box.right + gap), need: w, along: room.bottom - room.top, at: (hh) => ({ x: box.right + gap, y: clampY(box.top, hh) }) },
    { side: 'left', fit: box.left - gap - room.left, need: w, along: room.bottom - room.top, at: (hh) => ({ x: box.left - gap - w, y: clampY(box.top, hh) }) },
    { side: 'bottom', fit: room.bottom - (box.bottom + gap), need: h, along: room.bottom - (box.bottom + gap), at: () => ({ x: clampX(box.left), y: box.bottom + gap }) },
    { side: 'top', fit: box.top - gap - room.top, need: h, along: box.top - gap - room.top, at: (hh) => ({ x: clampX(box.left), y: box.top - gap - hh }) },
  ];
  const whole = sides.find((s) => s.fit >= s.need && (s.side === 'right' || s.side === 'left' ? s.along >= h : true));
  if (whole) { const at = whole.at(h); return { x: Math.round(at.x), y: Math.round(at.y), side: whole.side, maxH: null }; }
  // nothing fits whole: the roomiest side, the card shortened to the room that side has
  const best = sides.filter((s) => s.fit >= Math.min(s.need, 160)).sort((a, b) => b.fit * b.along - a.fit * a.along)[0] ?? sides[0];
  const maxH = Math.max(160, Math.min(h, best.side === 'right' || best.side === 'left' ? room.bottom - room.top : best.fit));
  const at = best.at(maxH);
  return { x: Math.round(at.x), y: Math.round(at.y), side: best.side, maxH: Math.round(maxH) };
}

/* The container an element is read with: the nearest ancestor that is a surface (its own background, a shadow or a
 * border) and is more than the element itself. The card is placed outside it when there's room. */
export function contextOf(el, stop = document.body) {
  for (let a = el.parentElement; a && a !== stop && a !== document.body; a = a.parentElement) {
    const cs = getComputedStyle(a), bg = cs.backgroundColor;
    const painted = (bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg)) || cs.boxShadow !== 'none' || (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none');
    if (painted) return a;
  }
  return null;
}
