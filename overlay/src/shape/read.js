// What is drawn on a live page, read once (docs/briefs/shape-engine.md, section 20, layer 1). The only part of the
// shape engine that touches a page: everything else is given plain rows.
//
//   read(win)   looks at the page once and gives plain rows, one per drawn area (a block of text, a picture, a drawn
//               box, a line), each with the drawn box it lies in. No tag name, role or source is used to decide
//               what a unit is: only what is drawn.
//   pieces(win, site)  every piece of text with its look (what is drawn about its letters, as one string) and its
//               role (what the page is built to do with it). The look is read from styles; the role from tags,
//               roles and addresses, which is the weaker reading the spec allows where there is no source.
// The judging bench's view of all this is bench/judged/see.js.
import { mark as slipOf } from './regular.js';
import { WEBER } from './chance.js';

export const PICTURE = new Set(['img', 'video', 'canvas', 'svg', 'picture', 'iframe', 'object', 'embed']);
const NEVER = new Set(['script', 'style', 'noscript', 'template', 'link', 'meta', 'head', 'title', 'br', 'wbr', 'plumb-overlay', 'nextjs-portal']);
// Two fills are two when the eye can tell them apart: one just-noticeable difference in OKLab, 0.02 (CSS Color 4,
// sections 14 and 20.3, read), the same step the roles judge colours by.
const JND_OK = 0.02;

export function read(win, { hold = false } = {}) {
  const doc = win.document, units = [], els = [];
  const vw = win.innerWidth, tall = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, win.innerHeight);
  // any CSS colour, as four numbers, by letting the browser paint it
  const ctx = Object.assign(doc.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), known = new Map();
  const colour = (s) => {
    if (!known.has(s)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = s; ctx.fillRect(0, 0, 1, 1); known.set(s, [...ctx.getImageData(0, 0, 1, 1).data]); }
    return known.get(s);
  };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lab = (c) => { const [R, G, B] = [c[0], c[1], c[2]].map(lin), l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q]; };
  const shows = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) >= JND_OK; };
  // A unit is what shows. A box that clips (a scroller, a carousel, a clamped paragraph) hides what lies past its
  // edge, so each unit is cut down to the part inside every clipping box round it, and one wholly outside is not a
  // unit. `cut` keeps how much was hidden on each side, and `clips` the boxes that did it.
  // a thing that is turned or slanted, or sits inside one, has no edge to line up: the box round it is not what is drawn
  const slant = new Map(), turned = (e) => {
    if (!e || e === doc.documentElement) return false;
    if (!slant.has(e)) { const t = win.getComputedStyle(e).transform, m = /^matrix\(([^)]+)\)/.exec(t)?.[1].split(',').map(Number); slant.set(e, t.startsWith('matrix3d') || (!!m && (Math.abs(m[1]) > 0.001 || Math.abs(m[2]) > 0.001)) || turned(e.parentElement)); }
    return slant.get(e);
  };
  const lay = [];  // every block's own left and right edge: the lines the layout has set
  // A strip is a box that clips along one way only, with what it holds running on past its edge that way: a
  // marquee, a carousel, a row that scrolls sideways, a list that scrolls down. A person takes what is past its edge
  // as more of the same row (they have seen it go by, or can scroll to it), so the things there are kept apart, in
  // `past`: never units, so nothing judged on screen (lines, the eye, contrast) sees them, but there for finding the
  // copies of a component (alike.js). `far` is the clip with each strip's own way left open, and `whole` a unit's box
  // as far as that clip lets it run: the tile half slid out of a marquee is still a whole tile.
  const past = { units: [], els: [] }, lifted = [], ever = [];
  const restore = () => { for (const [e, style] of lifted.splice(0)) { if (style === null) e.removeAttribute('style'); else e.setAttribute('style', style); } };
  // let the same things back again, for a caller that reads what is in them later (alike.js `hiddenRows`)
  const relift = () => { if (lifted.length) return; for (const e of ever) { lifted.push([e, e.getAttribute('style')]); e.style.setProperty('content-visibility', 'visible', 'important'); } };
  const push = (kind, el, parent, r, parts, clip) => {
    const x0 = Math.max(r.left, clip.x0), y0 = Math.max(r.top, clip.y0), x1 = Math.min(r.left + r.width, clip.x1), y1 = Math.min(r.top + r.height, clip.y1);
    const f = clip.far, fx0 = Math.max(r.left, f.x0), fy0 = Math.max(r.top, f.y0), fx1 = Math.min(r.left + r.width, f.x1), fy1 = Math.min(r.top + r.height, f.y1);
    const whole = kind !== 'line' && fx1 - fx0 >= 3 && fy1 - fy0 >= 3 && (fx0 < x0 - 0.5 || fy0 < y0 - 0.5 || fx1 > x1 + 0.5 || fy1 > y1 + 0.5) ? { x: fx0, y: fy0, w: fx1 - fx0, h: fy1 - fy0 } : null;
    if (clip.faded || (kind === 'line' ? x1 - x0 <= 0 || y1 - y0 <= 0 : x1 - x0 < 3 || y1 - y0 < 3)) {
      // `strip`: the outermost strip that hides it. What lies outside the strip sees only what shows through it
      if (whole) { past.units.push({ parent: -1, kind, ...whole, past: true, ...(turned(el) ? { turned: true } : {}) }); past.els.push({ el, parts, clips: clip.by, strip: clip.by.find((b) => b.strip)?.el ?? null }); }
      return -1;
    }
    units.push({ parent, kind, x: x0, y: y0, w: x1 - x0, h: y1 - y0, cut: { l: x0 - r.left, r: r.left + r.width - x1, t: y0 - r.top, b: r.top + r.height - y1 }, ...(turned(el) ? { turned: true } : {}) });
    els.push({ el, parts, clips: clip.by, ...(whole ? { whole } : {}) }); return units.length - 1;
  };
  const inline = (s) => s.display === 'inline' || s.display === 'contents';
  // the lines of text a block sets itself: its own text, and the text of what flows in its lines
  const ink = (el) => {
    const parts = [];
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.nodeValue.trim()) { const r = doc.createRange(); r.selectNodeContents(n); parts.push(r); }
      else if (n.nodeType === 1 && !PICTURE.has(n.localName) && !NEVER.has(n.localName) && n.textContent.trim() && inline(win.getComputedStyle(n))) parts.push(n);
    }
    return parts.length ? parts : null;
  };
  // an edge that shows: it has a width, and its colour as it lands on what is behind differs from it. A hairline
  // of black at 8% is a line
  const edge = (s, side, behind) => {
    if (!(parseFloat(s[`border${side}Width`]) > 0) || s[`border${side}Style`] === 'none') return false;
    const raw = colour(s[`border${side}Color`]), a = raw[3] / 255;
    return raw[3] > 0 && shows([0, 1, 2].map((k) => raw[k] * a + behind[k] * (1 - a)), behind);
  };
  const drawn = (s, behind) => {
    // a fill is judged as it lands on what is behind it: a card of white at 4% on a dark page is a card
    const raw = colour(s.backgroundColor), a = raw[3] / 255, c = [0, 1, 2].map((k) => raw[k] * a + behind[k] * (1 - a)), fill = raw[3] > 0 && shows(c, behind);
    let sides = 0;
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (edge(s, side, behind)) sides++;
    return fill || sides >= 3 || s.boxShadow !== 'none' || s.backgroundImage !== 'none' ? { fill: fill ? c : null } : null;
  };
  const walk = (el, parent, behind, held) => {
    for (const c of el.children) {
      if (NEVER.has(c.localName)) continue;
      let clip = held, r = c.getBoundingClientRect();
      const s = win.getComputedStyle(c);
      // Past a strip's far end, a page may skip drawing what is there until it comes into view (`content-visibility:
      // hidden`, a card faded out until it scrolls in). Such a thing is still a copy in the row: its drawing is let
      // back for this reading (and put back as it was, `lifted`), and what is faded is read into `past` only. Only
      // past the far end, where nothing in view comes after it, and only when the strip keeps its size: then
      // nothing that is seen moves.
      const strip = (clip.far.sx || clip.far.sy) && clip.by.findLast((b) => b.strip), beyond = !!strip && (strip.strip === 'x' ? r.left >= clip.x1 : r.top >= clip.y1);
      if (beyond && s.contentVisibility === 'hidden') {
        const was = strip.el.getBoundingClientRect(), style = c.getAttribute('style');
        c.style.setProperty('content-visibility', 'visible', 'important');
        const now = strip.el.getBoundingClientRect();
        if (Math.abs(now.width - was.width) > 0.5 || Math.abs(now.height - was.height) > 0.5) { if (style === null) c.removeAttribute('style'); else c.setAttribute('style', style); }
        else { lifted.push([c, style]); ever.push(c); r = c.getBoundingClientRect(); }
      }
      const big = r.width >= 3 && r.height >= 3;
      // what this element hides of its own contents
      let inner = clip;
      const cx = s.overflowX !== 'visible', cy = s.overflowY !== 'visible';
      if ((cx || cy) && s.display !== 'contents' && !inline(s)) {
        const x0 = r.left + c.clientLeft, y0 = r.top + c.clientTop, f = clip.far;
        // a strip one way: what it holds runs past it that way and not the other (a pixel of rounding is not a run)
        const runX = c.scrollWidth > c.clientWidth + 1, runY = c.scrollHeight > c.clientHeight + 1, stripX = cx && runX && !runY, stripY = cy && runY && !runX;
        // A scroller as large as the window, at its top, on a page that does not scroll itself, is the page's own
        // scroll (an app shell that scrolls its body in a box): what is in it is read as the page is, all the way down
        const own = stripY && /^(auto|scroll)$/.test(s.overflowY) && r.width >= win.innerWidth * 0.9 && r.height >= win.innerHeight * 0.9 && r.top + win.scrollY <= 1 && doc.documentElement.scrollHeight <= win.innerHeight + 1;
        // (down the page nothing is cut, as nothing is on the page itself, whatever wrapper round it is the window's size)
        if (own) inner = { ...clip, x0: cx ? Math.max(clip.x0, x0) : clip.x0, x1: cx ? Math.min(clip.x1, x0 + c.clientWidth) : clip.x1, y0: -Infinity, y1: Infinity, far: { ...clip.far, y0: -Infinity, y1: Infinity } };
        else inner = { faded: clip.faded, x0: cx ? Math.max(clip.x0, x0) : clip.x0, x1: cx ? Math.min(clip.x1, x0 + c.clientWidth) : clip.x1, y0: cy ? Math.max(clip.y0, y0) : clip.y0, y1: cy ? Math.min(clip.y1, y0 + c.clientHeight) : clip.y1, by: [...clip.by, { el: c, x: cx, y: cy, ...(stripX || stripY ? { strip: stripX ? 'x' : 'y' } : {}) }],
          far: { x0: stripX ? -Infinity : cx ? Math.max(f.x0, x0) : f.x0, x1: stripX ? Infinity : cx ? Math.min(f.x1, x0 + c.clientWidth) : f.x1, y0: stripY ? -Infinity : cy ? Math.max(f.y0, y0) : f.y0, y1: stripY ? Infinity : cy ? Math.min(f.y1, y0 + c.clientHeight) : f.y1, sx: f.sx || stripX, sy: f.sy || stripY } };
      }
      if (big && !inline(s) && s.display !== 'contents') lay.push({ el: c, x0: r.left, x1: r.right });
      // parked above or left of the page, where no scrolling reaches it (a "skip to content" link at rest); inside a
      // strip that way it is only slid out of view, and is read on into `past`
      if (big && ((r.bottom + win.scrollY <= 0 && !clip.far.sy) || (r.right + win.scrollX <= 0 && !clip.far.sx))) continue;
      // an element with no box of its own (display: contents) still shows what is inside it, and the browser's own
      // "is it visible" says no for it. One such wrapper round a whole app left the page read as empty.
      if (s.display !== 'contents' && c.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) {
        if (!(beyond || clip.faded) || c.checkVisibility({ checkVisibilityCSS: true }) === false) continue;
        clip = { ...clip, faded: true }; inner = { ...inner, faded: true };
      }
      // cut down to nothing, as words kept only for a screen reader are (`clip-path: inset(50%)`, `clip: rect(0 0 0 0)`)
      if (/^inset\(50%/.test(s.clipPath) || /^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(s.clip)) continue;
      if (PICTURE.has(c.localName)) { if (big) push('picture', c, parent, r, null, clip); continue; }
      let here = parent, back = behind;
      const some = (r.width >= 3 || r.height >= 3) && r.width > 0.5 && r.height > 0.5 && !inline(s);
      const d = some && drawn(s, behind);
      if (d) {
        // the page's own ground is not a box on it
        if (r.width >= vw * 0.95 && r.height >= tall * 0.95) back = d.fill ?? behind;
        else if (Math.min(r.width, r.height) <= 2) push('line', c, parent, r, null, clip);
        else if (big) { const at = push('box', c, parent, r, null, clip); if (at >= 0) { here = at; back = d.fill ?? behind; } }
      } else if (!inline(s) && (r.width >= 3 || r.height >= 3)) {
        // an edge drawn on one or two sides is a line: the rule under a row, the bar beside a quote
        const edges = ['Top', 'Right', 'Bottom', 'Left'].filter((side) => edge(s, side, behind));
        if (edges.length && edges.length <= 2) for (const side of edges) {
          const w = parseFloat(s[`border${side}Width`]);
          push('line', c, parent, side === 'Top' ? { left: r.left, top: r.top, width: r.width, height: w } : side === 'Bottom' ? { left: r.left, top: r.bottom - w, width: r.width, height: w }
            : side === 'Left' ? { left: r.left, top: r.top, width: w, height: r.height } : { left: r.right - w, top: r.top, width: w, height: r.height }, null, clip);
        }
      }
      const parts = inline(s) ? null : ink(c);
      if (parts) { const t = inkBox(parts); if (t.width >= 3 && t.height >= 3) push('text', c, here, t, parts, inner); }
      walk(c, here, back, inner);
    }
  };
  // the page itself hides what lies past its right edge when there is nowhere to scroll to
  const wide = Math.max(doc.documentElement.scrollWidth, vw);
  const page = { x0: -win.scrollX, x1: wide - win.scrollX, y0: -Infinity, y1: Infinity, by: [] };
  page.far = { x0: page.x0, x1: page.x1, y0: page.y0, y1: page.y1, sx: false, sy: false };
  try {
    walk(doc.body, -1, (() => { const b = colour(win.getComputedStyle(doc.body).backgroundColor); return b[3] >= 128 ? b : colour(win.getComputedStyle(doc.documentElement).backgroundColor)[3] >= 128 ? colour(win.getComputedStyle(doc.documentElement).backgroundColor) : [255, 255, 255, 255]; })(), page);
  } catch (e) { restore(); throw e; }
  // A picture that the page builds out of HTML (section 21.26): a card that shows a product's screen, a preview at
  // half size, a mascot made of twelve shapes. It is on the page as a picture is, and what is inside it is not the
  // page's own layout or type. Two things say so, and neither is a guess about what it looks like:
  //   said    the page itself marks the part as not there to be used: `aria-hidden="true"` (ARIA: hidden from the
  //           accessibility API, for "redundant or extraneous content") or `inert` (HTML: cannot be focused or
  //           pressed, and "should not contain any content or controls which are critical")
  //   scaled  it is drawn at another size than it is built at: a transform, or a CSS `zoom`, that stretches or
  //           shrinks by more than the one part in sixty a person can tell. What its styles say (13px text) is not
  //           what is drawn (6.5px). (Found by use: crafting-ui draws its phones at 2.4 times and zooms them back
  //           down, so its 15px "Notifications" header read as 36px text and was folded into the page's titles.)
  //   drawn   nothing says it, and three things together do (found by use on cal.com, 2026-12-31, whose five drawn
  //           screens gave most of what was said about the page): it is a box in which nothing can be pressed, typed in
  //           or opened; its words are a step smaller than the page's own reading text; and two things or more in it are
  //           drawn as buttons, tags or fields, or it is fifteen pieces or more, two in three of them of three words at
  //           most (an inbox), and no table. An app's own card has working parts or the app's own text size, and a
  //           price table draws no buttons. *The numbers are ours, from eight live pages:* ten pieces of text or more,
  //           their middle size 0.85 of the page's reading text or less (14px beside 16px, 0.875, is an app's own small
  //           text; cal.com's screens are 14px beside 17px), reading text being the middle size of the pieces outside such
  //           boxes that run to eight words, three of them at least. A box that is itself a section, or holds a
  //           page's heading, a table or anything a script listens on, is the page's own.
  // The outermost such part counts, and only when it holds three things or more: one hidden heading is still a
  // heading on the page. Its units are left out of the judging the way a turned thing is (`turned`), and carry
  // `shown` (and `upright` when they were not turned to begin with); `shown` on the result lists the parts.
  const WORKS = 'a[href], button, input, select, textarea, summary, iframe, video[controls], [role="button"], [role="link"], [role="tab"], [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
  const drawnScreens = (() => {
    const at = (i) => { const n = els[i].el; return n.nodeType === 1 ? n : n.parentElement; }, middle = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)], none = new Set();
    // the words each block of text sets itself, not those of what is inside it
    const said = (i) => (els[i].parts ?? []).map((p) => p.toString?.() !== '[object Object]' && p.nodeType !== 1 ? p.toString() : p.textContent).join(' ').trim();
    const words = units.flatMap((u, i) => { if (u.kind !== 'text') return []; const n = said(i).split(/\s+/).filter(Boolean).length; return n ? [{ e: at(i), n }] : []; });
    if (words.length < 13) return none;
    // counted up from each thing to what holds it, so a large page costs its things times how deep they are
    const climb = (list) => { const m = new Map(); for (const e of list) for (let p = e.parentElement; p; p = p.parentElement) m.set(p, (m.get(p) ?? 0) + 1); return m; };
    const works = [...doc.querySelectorAll(WORKS)], working = climb(works), own = new Set(works), holds = climb(words.map((w) => w.e)), brief = climb(words.filter((w) => w.n <= 3).map((w) => w.e));
    const boxes = units.flatMap((u, i) => (u.kind === 'box' ? [{ e: at(i), u }] : []));
    const tags = climb(boxes.filter(({ e, u }) => u.h >= 16 && u.h <= 48 && u.w <= 280 && u.w > u.h && (holds.get(e) ?? 0) <= 2 && (e.textContent ?? '').trim().length > 1 && (e.textContent ?? '').trim().split(/\s+/).length <= 4).map((b) => b.e));
    const pressed = (e) => { for (const x of [e, ...e.querySelectorAll('*')]) { const k = Object.keys(x).find((n) => n.startsWith('__reactProps$')); if (k && typeof x[k]?.onClick === 'function') return true; } return false; };
    const held = boxes.filter(({ e, u }) => u.w >= 160 && u.h >= 90 && (holds.get(e) ?? 0) >= 10 && !working.has(e) && !own.has(e) && !e.closest(WORKS)
      && ((tags.get(e) ?? 0) >= 2 || ((holds.get(e) ?? 0) >= 15 && (brief.get(e) ?? 0) * 3 >= holds.get(e) * 2))
      // a part of the page's own outline is the page, and so is a table and anything a script listens on
      && !e.matches('section, main, article, header, footer, nav, table') && !e.querySelector('h1, h2, main, article, table, [role="table"], [role="grid"], dl') && !pressed(e)).map((b) => b.e);
    if (!held.length) return none;
    const inside = (e) => held.some((h) => h.contains(e)), size = (w) => parseFloat(win.getComputedStyle(w.e).fontSize);
    const outside = words.filter((w) => w.n >= 8 && !inside(w.e)); if (outside.length < 3) return none;
    const reading = middle(outside.map(size));
    return new Set(held.filter((h) => middle(words.filter((w) => h.contains(w.e)).map(size)) <= reading * 0.85));
  })();
  const frames = new Map(), why = (e) => {
    if (drawnScreens.has(e)) return 'drawn';
    // a part hidden from assistive technology that still holds a link or a control a person can press is a
    // mistake in the page, and is read as the page
    if (e.inert || (e.getAttribute('aria-hidden') === 'true' && !e.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'))) return 'said';
    const st = win.getComputedStyle(e), m = /^matrix\(([^)]+)\)/.exec(st.transform)?.[1].split(',').map(Number), z = parseFloat(st.zoom);
    return (m && (Math.abs(Math.hypot(m[0], m[1]) - 1) > WEBER || Math.abs(Math.hypot(m[2], m[3]) - 1) > WEBER)) || (z > 0 && Math.abs(z - 1) > WEBER) ? 'scaled' : null;
  };
  const frameOf = (el) => { let top = null; for (let e = el; e && e !== doc.body && e !== doc.documentElement; e = e.parentElement) { if (!frames.has(e)) frames.set(e, why(e)); if (frames.get(e)) top = e; } return top; };
  const held = new Map(); units.forEach((u, i) => { if (u.kind === 'line') return; const n = els[i].el, f = frameOf(n.nodeType === 1 ? n : n.parentElement); if (f) (held.get(f) ?? held.set(f, []).get(f)).push(i); });
  const shown = [];
  // a part drawn at another size that holds half the page or more is the page itself, drawn at that size
  const all = units.filter((u) => u.kind !== 'line').length;
  for (const [f, list] of held) { if (list.length < 3 || (frames.get(f) !== 'said' && list.length * 2 >= all)) continue; for (const i of list) { if (!units[i].turned) units[i].upright = true; units[i].turned = true; units[i].shown = frames.get(f); } const r = f.getBoundingClientRect(); shown.push({ el: f, why: frames.get(f), things: list.length, at: { x: Math.round(r.left + win.scrollX), y: Math.round(r.top + win.scrollY), w: Math.round(r.width), h: Math.round(r.height) } }); }
  // what was let back for the reading is put back to the letter; a caller that measures more first (`hold`, alike.js
  // reads where things rest) puts it back itself with `restore`
  if (!hold) restore();
  return { units, els, lay, vw, shown, past, restore, relift, shownIn: (el) => shown.some((s) => s.el.contains(el)) };
}
// one box round every line of a block's text
export function inkBox(parts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of parts) for (const r of p.getClientRects()) { if (!r.width || !r.height) continue; x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
  return x1 < x0 ? { left: 0, top: 0, width: 0, height: 0 } : { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
}

// what a person types or picks in
const FIELD = 'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="image"]):not([type="range"]):not([type="color"]):not([type="file"]), textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="combobox"], [role="searchbox"]';
// one of several things a person picks between, on or off: a toggle, a tab, an option
const CHOICE = '[aria-pressed], [aria-selected], [aria-checked], [role="tab"], [role="radio"], [role="option"], [role="switch"]';
const CHOSEN = '[aria-pressed="true"], [aria-selected="true"], [aria-checked="true"], [aria-current]:not([aria-current="false"])';
export const CARRIER = 'a[href], button, [role="button"], [role="link"], [role="tab"], [role="menuitem"], input, select, textarea, summary';
const bare = (h) => h.replace(/^www\./, '');
// a link kept by the web archive points at the archive: the address it stood for is inside its path
const real = (url) => { const m = url.host === 'web.archive.org' && /^\/web\/\d+[a-z_]*\/(https?:\/\/.+)$/.exec(url.pathname + url.search + url.hash); try { return m ? new URL(m[1]) : url; } catch { return url; } };

// The kind of edge each unit has, for seen.js's `sided`: a box or a picture is drawn to its edge, and a block of
// text ends wherever its font, its size and its line height put the letters inside its box.
export function faces(win, got) {
  const known = new Map();
  return (i) => {
    if (got.units[i].kind !== 'text') return 'drawn';
    if (!known.has(i)) { const s = win.getComputedStyle(got.els[i].el); known.set(i, `${s.fontFamily} ${s.fontSize}/${s.lineHeight}`); }
    return known.get(i);
  };
}

// a text look with its size left out: what text has to share before its sizes can be held against each other
// (the size is the second part of the look `pieces` builds)
export const likeOf = (look) => look.split('|').filter((_, k) => k !== 1).join('|');

// `past`: the pieces of what read.js keeps past a strip's edge (`seen.past`), read the same way, for setting hidden
// copies against the ones that show (alike.js `hiddenRows`); their boxes carry the unit they are after the seen
// units (`seen.units.length + k`). Nothing of them is on screen, so nothing about being seen is asked.
export function pieces(win, site, seen, { past = false } = {}) {
  const doc = win.document, rows = [], els = [], carriers = new Map();
  const here = real(new URL(win.location.href)), home = here.host === win.location.host ? bare(site) : bare(here.host);
  const ctx = Object.assign(doc.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), known = new Map();
  const colour = (c) => { if (!known.has(c)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); known.set(c, [...ctx.getImageData(0, 0, 1, 1).data]); } return known.get(c); };
  const hex = (c) => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  // a colour with its alpha, when it has one: letters at 45% of a grey are not that grey (found by use: a faded date
  // and the body text it sat beside were one look to the engine, since their colours only differed in alpha)
  const hexA = (c) => (c[3] >= 255 ? hex(c) : `${hex(c)}${c[3].toString(16).padStart(2, '0')}`);
  const roleOf = (el) => {
    const c = el.closest(CARRIER);
    if (!c) return ['plain', null];
    if (c.localName !== 'a' && c.getAttribute('role') !== 'link') return ['control', c];
    const raw = c.getAttribute('href') ?? '';
    if (raw.startsWith('#')) return ['jump', c];
    let to; try { to = real(new URL(raw, win.location.href)); } catch { return ['page', c]; }
    if (!/^https?:$/.test(to.protocol)) return ['leaves', c];
    if (to.host !== win.location.host && bare(to.host) !== home) return ['leaves', c];
    const same = to.pathname.replace(/\/$/, '') === here.pathname.replace(/\/$/, '');
    return [same ? (to.hash ? 'jump' : 'here') : 'page', c];
  };
  // for a link that leaves the site: where it goes, and whether its own words already say so. Mail and the like
  // do; so does one word that is the name of the site it opens (GitHub to github.com). A title of several words
  // that happens to match an address is not a name a visitor knows.
  const gone = (c, shown) => {
    let to; try { to = real(new URL(c.getAttribute('href') ?? '', win.location.href)); } catch { return { to: '', named: false }; }
    if (!/^https?:$/.test(to.protocol)) return { to: to.protocol.replace(':', ''), named: true };
    // its words are what it shows, or failing that what it is called. An arrow or other sign beside the word is
    // not a word, and neither are words kept for a screen reader ("opens in a new tab") beside the one that shows.
    const host = bare(to.host), name = host.split('.').at(-2) ?? host, words = (t) => (t ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const names = (w) => new Set(w).size === 1 && (w[0] === name || (w[0] === 'twitter' && name === 'x'));
    return { to: host, named: [shown, c.textContent, c.getAttribute('aria-label'), c.getAttribute('title')].map(words).some(names) };
  };
  // a line under the letters, however it is drawn: on the element, on what it flows inside, or as a bottom border
  const lined = (el) => {
    for (let e = el, n = 0; e && n < 6; e = e.parentElement, n++) {
      const st = win.getComputedStyle(e);
      if (st.textDecorationLine.includes('underline') || (st.display === 'inline' && ((parseFloat(st.borderBottomWidth) > 0 && st.borderBottomStyle !== 'none') || st.backgroundImage !== 'none' || st.boxShadow !== 'none'))) return true;
      if (st.display !== 'inline') break;
    }
    return false;
  };
  // Words no one can see are not the page's text (found by the empirical run, where they were judged for contrast):
  // words kept for a screen reader, clipped down to a dot; words a part cuts away because they lie wholly outside it
  // (the far pages of a wide canvas); and words placed where no scrolling reaches, above or left of the page, or past
  // its edge when the page does not scroll that way (a skip link parked above the window until it is focused). A
  // part that scrolls keeps its words: they can be scrolled to.
  // the colours of a gradient the letters are painted with: a gradient background clipped to the text, on the piece or
  // a few parts round it, with the letters' own fill see-through; none for letters drawn in their colour
  const painted = (el, st) => {
    if (colour(st.webkitTextFillColor || st.color)[3] >= 128) return [];
    for (let e = el, k = 0; e && e !== doc.body && k < 4; e = e.parentElement, k++) {
      const s = e === el ? st : win.getComputedStyle(e);
      if (/text/.test(`${s.backgroundClip} ${s.webkitBackgroundClip}`) && /gradient\(/.test(s.backgroundImage)) return (s.backgroundImage.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/gi) ?? []).map(colour).filter((c) => c[3] > 0);
    }
    return [];
  };
  const cuts = (v) => v === 'hidden' || v === 'clip', scrolls = (v) => v === 'auto' || v === 'scroll';
  // the page does not scroll that way when the root cuts it and the body does not scroll instead
  const html = win.getComputedStyle(doc.documentElement), body = win.getComputedStyle(doc.body);
  const shut = (a) => (html[a] === 'visible' ? cuts(body[a]) : cuts(html[a]) && !scrolls(body[a])), shutX = shut('overflowX'), shutY = shut('overflowY');
  // Words another layer is drawn over: the browser is asked what is on top at the middle and at both ends of the
  // letters, on the screen as it is (a point off screen cannot be asked). Only a layer that paints something opaque
  // there hides them: a transparent link stretched over a card, or anything the pointer passes through, does not.
  // Covered at all three points is covered (found on griep.design: a badge under the layer above it was read).
  const opaque = (e) => /^(img|video|canvas|svg|picture|iframe)$/.test(e.localName) || colour(win.getComputedStyle(e).backgroundColor)[3] >= 230 || /url\(|gradient\(/.test(win.getComputedStyle(e).backgroundImage);
  const covered = (el, box) => {
    const y = box.top + box.height / 2, xs = [box.left + 2, box.left + box.width / 2, box.left + box.width - 2];
    if (y < 0 || y > win.innerHeight || xs[0] < 0 || xs[2] > win.innerWidth) return false;
    // words the pointer passes through are not found by asking what is on top: they cannot be judged this way
    if (win.getComputedStyle(el).pointerEvents === 'none') return false;
    return xs.every((x) => {
      const top = doc.elementFromPoint(x, y);
      if (!top || top === el || el.contains(top) || top.contains(el)) return false;
      // walk up from what is on top until a shared ancestor: something there that paints opaque is over the words
      for (let e = top; e && !e.contains(el); e = e.parentElement) if (opaque(e)) return true;
      return false;
    });
  };
  const unseen = (el, box) => {
    const right = box.left + box.width, bottom = box.top + box.height; let fixed = false, inX = false, inY = false;
    for (let e = el; e && e !== doc.body; e = e.parentElement) {
      const st = win.getComputedStyle(e);
      if (st.position === 'fixed') fixed = true;
      if (scrolls(st.overflowX)) inX = true;
      if (scrolls(st.overflowY)) inY = true;
      if (/^inset\(50%/.test(st.clipPath)) return true;
      // words inside a canvas are what it shows where canvases are not drawn: never on screen here
      if (e.localName === 'canvas') return true;
      if (st.overflow === 'visible' && st.clipPath === 'none') continue;
      const r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return true;
      if ((cuts(st.overflowX) && (right <= r.left || box.left >= r.right)) || (cuts(st.overflowY) && (bottom <= r.top || box.top >= r.bottom))) return true;
    }
    // where scrolling can take the window: a fixed part stays in the window; the rest is on the page
    // (a part that scrolls inside it can bring its words anywhere, so only words in no such part are held to the edges)
    const dx = fixed ? 0 : win.scrollX, dy = fixed ? 0 : win.scrollY;
    const wide = fixed || shutX ? win.innerWidth : doc.documentElement.scrollWidth, tall = fixed || shutY ? win.innerHeight : doc.documentElement.scrollHeight;
    return (!inX && (right + dx <= 0 || box.left + dx >= wide)) || (!inY && (bottom + dy <= 0 || box.top + dy >= tall));
  };
  // drawn through a blend with what is behind: the colour the page asks for is not the colour that shows
  const mixed = new Map(), blended = (el) => {
    for (let e = el; e && e !== doc.body; e = e.parentElement) { if (!mixed.has(e)) mixed.set(e, win.getComputedStyle(e).mixBlendMode !== 'normal'); if (mixed.get(e)) return true; }
    return false;
  };
  // the site's own name, its wordmark: a brand is drawn as a mark of its own, never as one more piece of text to fold.
  // Read from what the page says its name is (og:site_name, or a part of its title between separators), or from a few
  // words linking to the site's home near the top of the page.
  const named = [doc.querySelector('meta[property="og:site_name"]')?.getAttribute('content') ?? '', ...doc.title.split(/\s+[|·•–—:-]\s+/)].map((s) => s.trim().toLowerCase()).filter((s) => s && s.split(/\s+/).length <= 4);
  const brand = (el, text, box) => {
    const t = text.trim().toLowerCase();
    if (!t || t.split(/\s+/).length > 4) return false;
    // a wordmark sits at the top left of the page: a title's page name ("Motion · Site") elsewhere is not the site's
    if (box.top + win.scrollY > 160 || box.left > win.innerWidth / 3) return false;
    if (named.includes(t)) return true;
    // an app's wordmark is often no link: it is the first words of the page's outermost header or sidebar (not one
    // inside its content), after a monogram of a letter or two drawn as its logo
    const LAND = 'header, nav, aside, [role="banner"], [role="navigation"]';
    let land = el.closest(LAND); while (land?.parentElement?.closest(LAND)) land = land.parentElement.closest(LAND);
    if (land && !land.closest('main, article, section, [role="main"]')) {
      const w = doc.createTreeWalker(land, 4), first = [];
      for (let n = w.nextNode(); n && first.length < 2; n = w.nextNode()) if (n.nodeValue.trim()) { first.push(n); if (n.nodeValue.trim().length > 2) break; }
      if (first.some((n) => el.contains(n))) return true;
    }
    const a = el.closest('a[href]');
    if (!a) return false;
    // one link in a run of links (a nav whose first tab is the home page) is a tab, not the site's name
    const run = a.parentElement?.closest('ul, ol, nav, [role="tablist"], [role="navigation"]') ?? a.parentElement;
    if (run && run.querySelectorAll('a[href]').length > 2 && !a.querySelector('svg, img')) return false;
    try { const u = new URL(a.getAttribute('href'), win.location.href); return u.origin === win.location.origin && (u.pathname === '/' || u.pathname === '') && !u.hash; } catch { return false; }
  };
  // the group a label heads: climb the wrappers it is the only thing in, then look at what follows
  const heads = (el) => {
    let b = el; while (b.parentElement && b.parentElement !== doc.body && b.parentElement.childElementCount === 1) b = b.parentElement;
    const alike = (list) => list.length >= 2 && list.slice(0, 2).every((x) => x.localName === list[0].localName && x.className === list[0].className);
    const next = [...(b.parentElement?.children ?? [])].slice([...(b.parentElement?.children ?? [])].indexOf(b) + 1);
    if (alike(next) || (!!next[0] && alike([...next[0].children]))) return true;
    // or the words of a row that heads a group of rows, beside its dot or count ("● In progress 2" over its issues):
    // the row, a short line of three pieces or fewer, is followed by the rows it heads (names.js, Group heading)
    for (let r = el.parentElement, k = 0; r && r !== doc.body && k < 2; r = r.parentElement, k++) {
      const n = r.nextElementSibling; if (!n || (r.textContent ?? '').trim().split(/\s+/).length > 6 || r.childElementCount > 4) continue;
      const marked = [...r.children].some((c) => { const b = c.getBoundingClientRect(), t = (c.textContent ?? '').trim(); return (!t && b.width >= 4 && b.width <= 14 && Math.abs(b.width - b.height) <= 1) || /^\d[\d,.]*$/.test(t); });
      if (!marked) continue;
      if (n.matches('ul, ol, [role="list"]') ? n.childElementCount >= 1 : alike([...n.children])) return true;
    }
    return false;
  };
  const pool = past ? [...new Set((seen?.past?.els ?? []).flatMap((e, k) => (seen.past.units[k].kind === 'text' && e.el.nodeType === 1 ? [e.el, ...e.el.querySelectorAll('*')] : [])))] : doc.body.querySelectorAll('*');
  for (const el of pool) {
    if (NEVER.has(el.localName) || PICTURE.has(el.localName) || el.closest('svg')) continue;
    const parts = []; let text = '';
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { const r = doc.createRange(); r.selectNodeContents(n); parts.push(r); text += ` ${n.nodeValue.trim()}`; }
    if (!parts.length || !/[\p{L}\p{N}]/u.test(text) || (!past && el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false)) continue;
    const box = inkBox(parts); if (box.width < 3 || box.height < 3 || (!past && (unseen(el, box) || covered(el, box))) || blended(el)) continue;
    const st = win.getComputedStyle(el), [role, carrier] = roleOf(el), under = lined(el);
    // a carrier with a fill or an outline of its own is a button: its letters are not compared with bare text
    const cs = carrier && win.getComputedStyle(carrier), boxed = cs && (colour(cs.backgroundColor)[3] >= 128 || parseFloat(cs.borderTopWidth) > 0);
    // Letters painted with a gradient (a background clipped to the text, the letters' own fill see-through) show the
    // gradient's colours, not their colour: read from it, its stops in order (found by the empirical run, where such a
    // title was said to be invisible)
    const stops = painted(el, st), family = st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    // The letters show their fill, which a page can set apart from their colour (Framer paints its links so): the
    // fill is the ink. Letters with no fill, gradient, outline or shadow are not drawn at all; the words are there for
    // something else to draw (a canvas effect over them), and are not the page's text.
    const fill = colour(st.webkitTextFillColor || st.color);
    if (!stops.length && fill[3] === 0 && !(parseFloat(st.webkitTextStrokeWidth) > 0) && st.textShadow === 'none') continue;
    // how strongly it is drawn: links at half strength beside labels at full are not drawn alike
    // (a piece past a strip's edge that the page has faded out until it comes into view is read as it will show:
    // a part at no opacity at all is waiting, not drawn faint)
    let strength = 1; for (let e = el; e && e !== doc.body; e = e.parentElement) { const o = parseFloat(win.getComputedStyle(e).opacity); if (!(past && o === 0)) strength *= o; }
    // how far the letters stand off what is behind them (the usual contrast ratio). Only ever used to order pieces.
    // What is behind the letters: the nearest opaque fill, or a gradient painted as a background (a hero in two blues),
    // whose stops are all grounds the words can sit on (found on the messy dashboard: white on an indigo gradient was
    // judged against the page's near-white, 1.1:1)
    let grounds = [[255, 255, 255, 255]], painter = null;
    for (let e = el; e; e = e.parentElement) {
      const s = win.getComputedStyle(e), c = colour(s.backgroundColor);
      if (c[3] >= 128) { grounds = [c]; painter = e; break; }
      if (/gradient\(/.test(s.backgroundImage)) {
        const g = (s.backgroundImage.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/gi) ?? []).map(colour).filter((x) => x[3] >= 128);
        if (!g.length) continue;
        grounds = g;
        // a linear gradient with its stops spread evenly: the colour under the words is read where they sit along it
        const m = /^linear-gradient\(\s*(?:to (left|right|top|bottom)|(-?[\d.]+)deg)?/.exec(s.backgroundImage);
        if (m && g.length >= 2) {
          const deg = m[1] ? { top: 0, right: 90, bottom: 180, left: 270 }[m[1]] : m[2] !== undefined ? Number(m[2]) : 180;
          const r = e.getBoundingClientRect(), dx = Math.sin((deg * Math.PI) / 180), dy = -Math.cos((deg * Math.PI) / 180);
          const half = (Math.abs(r.width * dx) + Math.abs(r.height * dy)) / 2 || 1, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const along = (x, y) => Math.min(1, Math.max(0, ((x - cx) * dx + (y - cy) * dy) / (2 * half) + 0.5));
          const ts = [[box.left, box.top], [box.left + box.width, box.top], [box.left, box.top + box.height], [box.left + box.width, box.top + box.height]].map(([x, y]) => along(x, y));
          const at = (t) => { const f = t * (g.length - 1), i = Math.min(g.length - 2, Math.floor(f)), u = f - i; return g[i].map((v, k) => Math.round(v + (g[i + 1][k] - v) * u)); };
          grounds = [at(Math.min(...ts)), at(Math.max(...ts))];
        }
        break;
      }
    }
    const lum = (c) => { const [r, g, b2] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
    // the letters as they show: their colour laid over what is behind them by their own alpha and the opacity of
    // everything round them (a row faded to half is half as dark)
    // Gradient letters, and letters on a gradient, are judged where they meet it at their faintest (ours)
    const ratioOn = (ci, bk) => { const a = (ci[3] / 255) * strength, shows = [0, 1, 2].map((k) => ci[k] * a + bk[k] * (1 - a)), l1 = lum(shows), l2 = lum(bk); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
    const back = grounds.reduce((w, g) => (Math.min(...(stops.length ? stops : [fill]).map((c) => ratioOn(c, g))) < Math.min(...(stops.length ? stops : [fill]).map((c) => ratioOn(c, w))) ? g : w));
    const ratio = (ci) => ratioOn(ci, back);
    const inks = stops.length ? stops : [fill], weakest = inks.reduce((w, c) => (ratio(c) < ratio(w) ? c : w));
    const contrast = Math.round(ratio(weakest) * 10) / 10;
    // a mark that travels with it: an icon inside the link or the block, or something the page adds before or after
    // the words (an arrow). Marked and unmarked text are not drawn alike either.
    const home = carrier ?? el, added = (e, which) => { const c = win.getComputedStyle(e, which).content; return c && c !== 'none' && c !== 'normal' && c !== '""' && c !== "''"; };
    // For plain text only a mark of its own counts: an icon inside a link in the sentence is that link's mark (one
    // page draws each link's underline as a small picture inside it, and the sentence round them has none).
    const marked = (carrier ? !!home.querySelector('svg, img, picture') : [...el.querySelectorAll('svg, img, picture')].some((m) => !m.closest(CARRIER))) || [home, el].some((e) => added(e, '::before') || added(e, '::after'));
    const ink = hexA(weakest), grad = stops.length ? `g${stops.map(hex).join('>')}` : '';
    const look = [family, st.fontSize, st.fontWeight, ink, under ? 'u' : '', st.textTransform, st.fontStyle, boxed ? `box${hex(colour(cs.backgroundColor))}` : '', `s${Math.round(strength * 20)}`, marked ? 'm' : '', ...(grad ? [grad] : [])].join('|');
    const words = [`${Math.round(parseFloat(st.fontSize) * 10) / 10}px`, `weight ${st.fontWeight}`, grad ? `a gradient, ${stops.map(hex).join(' to ')}` : ink, under ? 'underlined' : 'no underline', boxed ? 'in a box of its own' : ''].filter(Boolean).join(', ');
    if (carrier && !carriers.has(carrier)) carriers.set(carrier, carriers.size);
    // What the page's markup says the text is: a heading, at a level (section 24). Only plain text is a heading here:
    // a link inside a heading does what a link does, and its level is still kept.
    const hd = el.closest('h1, h2, h3, h4, h5, h6, [role="heading"]'), level = hd ? Number(hd.getAttribute('aria-level')) || Number(hd.localName.slice(1)) || 2 : 0;
    // its line height and letter spacing, in pixels (normal leading is about 1.2 of the size; normal spacing is none),
    // and how many lines it runs to, from its letters' height: kept beside the look, not in it, so looks compare as before
    const fs = parseFloat(st.fontSize) || 16, leading = st.lineHeight === 'normal' ? fs * 1.2 : parseFloat(st.lineHeight) || fs * 1.2, tracking = st.letterSpacing === 'normal' ? 0 : parseFloat(st.letterSpacing) || 0;
    const lines = Math.max(1, Math.round(box.height / leading));
    rows.push({ look, words, role: role === 'plain' && level ? 'heading' : role, level, leading, tracking, lines, ...(role === 'leaves' ? gone(carrier, text) : role === 'page' ? { at: `/${new URL(carrier.getAttribute('href'), win.location.href).pathname.split('/')[1] ?? ''}` } : {}), carrier: carrier ? carriers.get(carrier) : -1, size: parseFloat(st.fontSize), weight: Number(st.fontWeight) || 400, contrast, ground: hex(back), inactive: !!el.closest('[disabled], [aria-disabled="true"], [inert]'), chosen: !!el.closest(CHOSEN),
      // words set inside a sentence (a name in bold, a link in a line): they sit in a block whose own words run round them
      // (the rest of the sentence may be bare words beside it or words in a sibling set inline: a name in bold, then the
      // sentence in a span of its own, as crafting-ui's stop notes are written; found by the site tidy)
      inline: st.display === 'inline' && !!el.parentElement && [...el.parentElement.childNodes].some((n) => n !== el && ((n.nodeType === 3 && n.nodeValue.trim()) || (n.nodeType === 1 && n.textContent.trim() && win.getComputedStyle(n).display === 'inline' && !n.matches('a, button, [role="link"], [role="button"]') && !n.querySelector('a, button')))),
      // a short label that heads a group of the things it names (a section label over its nav items, a column title
      // over its links): a few words, doing nothing itself, and followed by two or more things built alike, as the
      // next things beside it or as the children of the next one (a heading is held by its level, not by this)
      heads: role === 'plain' && !el.closest('h1, h2, h3, h4, h5, h6, [role="heading"]') && text.trim().split(/\s+/).length <= 4 && heads(el),
      brand: brand(el, text, box),
      // a link in the page's navigation to the section the page you are on sits in (/docs/ on /docs/guide): it is the
      // current item of that navigation, drawn apart on purpose, though it is not the page itself
      section: role === 'page' && !!carrier?.closest('nav, header, aside, [role="navigation"]') && (() => { try { const to = new URL(carrier.getAttribute('href'), win.location.href).pathname.replace(/\/$/, ''); return to.length > 1 && here.pathname.startsWith(`${to}/`); } catch { return false; } })(),
      // words on a fill drawn tightly round them (a chip, a badge, a pill): the fill is theirs, and its words do a job of
      // their own. Tight is under two of its own line heights tall and holding no other words: Material 3's assist
      // chip is a 32dp container round a 20dp line of Label Large (AssistChipTokens, androidx source, read)
      pill: !!painter && painter !== doc.body && painter !== doc.documentElement && painter.getBoundingClientRect().height < 2 * leading && (painter.textContent ?? '').replace(/\s+/g, ' ').trim() === text.replace(/\s+/g, ' ').trim(),
      kind: 'text', unit: -1, scope: 'ground', row: -1, group: -1, place: '', up: -1, text: text.trim().replace(/\s+/g, ' ').slice(0, 60) }); els.push({ el, parts });
  }
  // every drawn box of the seen picture, with the look of its frame (fill, outline, corners, shadow) and its role.
  // A box is pressable when it is a link or a control, is inside one, or holds one that covers nearly all of it.
  // Not read: a link stretched over a card by a pseudo-element, and how large the box is.
  const list = past ? (seen?.past?.units ?? []).map((u, k) => [u, seen.past.els[k].el, seen.units.length + k]) : (seen?.units ?? []).map((u, i) => [u, seen.els[i].el, i]);
  const boxEls = new Set(list.map(([u, el]) => (u.kind === 'box' ? el : null)).filter(Boolean));
  list.forEach(([u, el, i]) => {
    if (u.kind !== 'box') return;
    // its own size, not the part of it that shows: a sheet cut by the window is still the whole link
    const st = win.getComputedStyle(el), own = el.getBoundingClientRect(), area = own.width * own.height;
    let [role, carrier] = roleOf(el), link = carrier;
    if (role === 'plain') for (const c of el.querySelectorAll(CARRIER)) { const r = c.getBoundingClientRect(); if (r.width * r.height >= area * 0.8) { [role] = roleOf(c); link = c; break; } }
    // A small box inside a large link (a tag on a card that is one link) is a part of that link, not a thing to press:
    // when the link, or a drawn box in it round this one, is itself drawn. A box that nothing drawn holds is the link's
    // own drawing when it also holds the link's words, however much larger the link is (a button padded out to a 44px
    // place to press). An icon's tile in a row that is one link holds none of the row's words, and is a part.
    else if (carrier && carrier !== el) {
      const r = carrier.getBoundingClientRect(), said = (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (area < r.width * r.height * 0.8) {
        const own = said(carrier).length > 0 && said(el).length >= said(carrier).length * 0.9;
        if (!own) role = 'part'; else for (let e = el.parentElement; e && carrier.contains(e); e = e.parentElement) if (boxEls.has(e)) { role = 'part'; break; }
      }
    }
    if (blended(el)) return;
    const raw = colour(st.backgroundColor), fill = raw[3] ? `${hex(raw)}${raw[3] < 250 ? `/${Math.round(raw[3] / 2.55)}%` : ''}` : '';
    const edge = parseFloat(st.borderTopWidth) > 0 && st.borderTopStyle !== 'none' ? `${Math.round(parseFloat(st.borderTopWidth) * 10) / 10}px ${hex(colour(st.borderTopColor))}` : '';
    const corner = Math.round(parseFloat(st.borderTopLeftRadius) || 0), shade = st.boxShadow !== 'none', picture = st.backgroundImage !== 'none';
    // A box painted by a gradient and no fill of its own is still a painted box: its paint is the gradient's colours,
    // when they are opaque. Kept beside the look and never in it, since no declaration writes one fill. (Found by use, 2026-12-29: plumber's own pink Copy button is a gradient, and the page was said to have no main action.)
    const stops = !raw[3] && /gradient\(/.test(st.backgroundImage) && !/url\(/.test(st.backgroundImage) ? (st.backgroundImage.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/gi) ?? []).map(colour) : [];
    const paint = stops.length && stops.every((c) => c[3] >= 230) ? stops.map(hex) : null;
    // a box drawn only by a picture behind it is a picture: two of them are not "drawn alike"
    // (a thing to press painted by a gradient alone is a button, not a picture)
    if (!fill && !edge && !shade && !(paint && role !== 'plain' && role !== 'part')) return;
    const look = ['box', fill, edge, corner, shade ? 's' : '', picture ? `i${st.backgroundImage.length}:${st.backgroundImage.slice(0, 60)}` : ''].join('|');
    const words = [fill ? `filled ${fill}` : 'no fill', edge ? `outline ${edge}` : 'no outline', corner ? (corner >= Math.min(own.width, own.height) / 2 ? 'round ends' : `${corner}px corners`) : 'square corners', shade ? 'a shadow' : '', picture ? 'a picture or gradient behind' : ''].filter(Boolean).join(', ');
    // A box a person types or picks in is a field, whatever it is drawn like: the field itself, or a box round one
    // field that fills most of it (a search bar with an icon beside its input)
    const fields = el.matches(FIELD) ? [el] : [...el.querySelectorAll(FIELD)], fr = fields.length === 1 && fields[0].getBoundingClientRect(), field = fields.length === 1 && (fields[0] === el || fr.width * fr.height >= area * 0.5);
    if (field) role = 'control';
    // a box the markup says is switched on, picked or where the person is (a pressed toggle, a selected tab, the
    // current page) is drawn to show a state, not to call for an action
    const chosen = !field && [el, link].some((e) => e?.matches?.(CHOSEN)), choice = !field && [el, link].some((e) => e?.matches?.(CHOICE));
    // what is behind the box: the first thing round it that paints a fill of its own
    let ground = [255, 255, 255, 255]; for (let e = el.parentElement; e; e = e.parentElement) { const c = colour(win.getComputedStyle(e).backgroundColor); if (c[3] >= 128) { ground = c; break; } }
    rows.push({ look, words, role, field, chosen, choice, ...(paint ? { paint } : {}), ground: hex(ground), ...(role === 'leaves' ? gone(link) : {}), carrier: -1, size: 0, weight: 0, contrast: 0, kind: 'box', unit: i, scope: 'ground', row: -1, group: -1, place: '', up: -1, text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || 'a box with no words' });
    els.push({ el, parts: null });
  });
  return { rows, els };
}

// Where a list's numbers or bullets start. They are drawn by the browser and are no text of the page, so the seen
// picture does not hold them and their place has to be worked out. As Chromium draws them, measured against the
// drawn ink on 48 lists (four kinds, four sizes, three typefaces) and right to within a pixel on each:
//   a number   its box ends at the item's edge and is as wide as the browser reports; the ink starts at the first
//              digit's own left bearing
//   a bullet   its box starts two thirds of the font's ascent, plus 8px, before the item's edge, and the ink 1px in
// Padding on the item moves its words and not its mark (seen on the judged page: 6px of padding, and the number's
// ink 3px from where this works it out to within a pixel). Read only for lists set the plain way: marks outside,
// left to right, no picture for a mark, no border on the item, and one of disc, circle, square or decimal. The line they are set against is the left edge shared
// by two or more paragraphs or headings beside the list in the same parent.
export function bullets(win) {
  const doc = win.document, out = [], ctx = doc.createElement('canvas').getContext('2d');
  const first = (el) => { const w = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (n.data.trim()) { const r = doc.createRange(); r.selectNodeContents(n); const q = r.getClientRects()[0]; if (q?.width) return q.left; } return null; };
  for (const list of doc.querySelectorAll('ul, ol')) {
    const items = [...list.children].filter((li) => li.localName === 'li' && win.getComputedStyle(li).display === 'list-item' && li.getBoundingClientRect().height > 0);
    if (items.length < 2 || !list.parentElement || list.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) continue;
    const li = items[0], cs = win.getComputedStyle(li), m = win.getComputedStyle(li, '::marker'), type = cs.listStyleType;
    if (!['disc', 'circle', 'square', 'decimal'].includes(type) || cs.listStylePosition !== 'outside' || cs.listStyleImage !== 'none' || cs.direction === 'rtl' || m.content !== 'normal' || parseFloat(cs.borderLeftWidth)) continue;
    const beside = [...list.parentElement.children].filter((e) => e !== list && /^(p|h[1-6])$/.test(e.localName)).map(first).filter((x) => x !== null);
    const line = beside.find((x) => beside.filter((y) => Math.abs(x - y) <= 1).length >= 2), text = first(li);
    if (line === undefined || text === null) continue;
    ctx.font = `${m.fontStyle} ${m.fontWeight} ${m.fontSize} ${m.fontFamily}`;
    const edge = li.getBoundingClientRect().left, wide = parseFloat(m.width);
    // figures set to one width each (tabular) centre the "1" in a wider space than the canvas measures, so half of
    // the extra width is added: on the judged page that moved the worked-out place from 234 to 235, where the ink is
    const one = ctx.measureText('1'), spare = Math.max(0, wide - ctx.measureText('. ').width - one.width) / 2;
    const at = type === 'decimal' ? (Number.isFinite(wide) ? edge - wide - one.actualBoundingBoxLeft + spare : null) : edge - (Math.floor(ctx.measureText('x').fontBoundingBoxAscent * 2 / 3) + 8) + 1;
    if (at === null) continue;
    const v = slipOf(line, at, text);
    if (v) out.push({ el: list, li, by: v.by, line, at, text, n: items.length, numbers: type === 'decimal' });
  }
  return out;
}

// Things that answer the pointer and are not controls (section 18, the hovered state). A hovered page cannot be
// made from inside the page, so the state is read from the page's own style rules: every rule that only holds
// under the pointer says what would change, and on what. The thing the pointer must be over is found by cutting
// the rule's selector at ":hover". It is left out when it is a link or a control, is inside one or holds one, or
// when React has given it (or anything round it) something to do on a press. A change of the cursor alone is
// not a change of how it looks. Not read: a change made by script when the pointer arrives, and style sheets
// served from another site, which a page may not read.
const UNDER = /^(transform|translate|scale|rotate|border|outline|box-shadow|background|color|opacity|filter|text-decoration|fill|stroke)/;
export function answers(win) {
  const doc = win.document, out = new Map(), rules = new Map();
  const press = (el) => { for (let e = el; e && e !== doc.body; e = e.parentElement) { const k = Object.keys(e).find((n) => n.startsWith('__reactProps')), p = k && e[k]; if (p && (p.onClick || p.onMouseDown || p.onPointerDown)) return true; if (e.hasAttribute('onclick') || e.hasAttribute('tabindex')) return true; } return false; };
  const rule = (r) => {
    if (r.cssRules && !r.selectorText) { for (const c of r.cssRules) rule(c); return; }
    if (!r.selectorText?.includes(':hover') || !r.style) return;
    const props = [...r.style].filter((p) => UNDER.test(p)); if (!props.length) return;
    for (const sel of r.selectorText.split(/,(?![^(]*\))/)) {
      if (!sel.includes(':hover')) continue;
      const over = sel.slice(0, sel.indexOf(':hover')).trim(); if (!over || /[>+~]$/.test(over)) continue;
      let hit; try { hit = doc.querySelectorAll(sel.replace(/:hover/g, '')); } catch { continue; }
      for (const el of hit) {
        let at; try { at = el.closest(over); } catch { at = null; }
        if (!at || at === doc.body || at === doc.documentElement || at.closest(CARRIER) || at.querySelector(CARRIER) || press(at)) continue;
        const b = at.getBoundingClientRect(); if (b.width < 24 || b.height < 24 || at.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) continue;
        const kinds = out.get(at) ?? out.set(at, new Set()).get(at); for (const p of props) kinds.add(p.replace(/-(top|right|bottom|left|color|width|style|image|shadow).*$/, ''));
        if (!rules.has(at)) rules.set(at, over);
      }
    }
  };
  for (const sheet of doc.styleSheets) { let rules; try { rules = sheet.cssRules; } catch { continue; } for (const r of rules) rule(r); }
  // the outermost thing that answers stands for what is inside it, and the things one rule covers (the cards of a
  // row) are said once
  const sets = new Map();
  for (const [el, kinds] of out) { if ([...out.keys()].some((o) => o !== el && o.contains(el))) continue; const set = sets.get(rules.get(el)) ?? sets.set(rules.get(el), { els: [], changes: new Set() }).get(rules.get(el)); set.els.push(el); for (const k of kinds) set.changes.add(k); }
  return [...sets.values()].map((s) => ({ els: s.els, changes: [...s.changes] }));
}

// The meant side of "near": which neighbours in a row or column belong together, read from the page's own
// structure. This is the weaker reading the spec allows where there is no source. Things under one branch of the
// part that holds the whole row belong together; a heading belongs with what follows it; and where every thing is
// a branch of its own, each heading starts a group.
const HEAD = 'h1, h2, h3, h4, h5, h6, [role="heading"]';
export const unitsIn = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); for (const c of n.children ?? []) unitsIn(c, out); return out; };
const lca = (a, b) => { while (a && !a.contains(b)) a = a.parentElement; return a; };
// Gives one comparison per level of the structure: { from, groups, skip, how }, for the things from place `from`
// on. A gap inside a group that has groups of its own is skipped at this level and judged one level down, so space
// is only ever set against the next level in. A gap beside a group that is one drawn box is skipped too: the box
// already sets that group apart, and space need not.
export function belongs(run, got) {
  const anchors = run.items.map((n) => unitsIn(n).map((u) => got.els[u].el).reduce(lca)), out = [];
  const level = (lo, hi) => {
    const mine = anchors.slice(lo, hi + 1), top = mine.reduce(lca);
    if (!top || mine.some((a) => a === top)) return false;
    const branch = mine.map((a) => { while (a.parentElement !== top) a = a.parentElement; return a; });
    const heads = mine.map((a) => { const h = a.closest(HEAD); return !!h && h !== top && top.contains(h); });
    let g = 0, groups = branch.map((b, k) => (k && b !== branch[k - 1] ? ++g : g)), how = 'structure';
    const skip = new Set();
    if (g === branch.length - 1) {
      if (!heads.slice(1).some(Boolean)) return false;
      g = 0; groups = heads.map((h, k) => (k && h ? ++g : g)); how = 'headings';
      // nothing says where the last heading's group ends, so the gaps inside it are not used
      for (let k = groups.lastIndexOf(g), first = groups.indexOf(g); k > first; k--) skip.add(k - 1);
    } else {
      // a group that is only a heading joins the group after it
      for (let id = g - 1; id >= 0; id--) if (groups.every((x, k) => x !== id || heads[k])) groups.forEach((x, k) => { if (x === id) groups[k] = id + 1; });
      if (new Set(groups).size < 2) return false;
      // a group with groups of its own: its gaps belong to the level below
      for (const id of new Set(groups)) {
        const first = groups.indexOf(id), last = groups.lastIndexOf(id);
        if (last > first && level(lo + first, lo + last)) for (let k = first; k < last; k++) skip.add(k);
      }
    }
    for (const id of new Set(groups)) {
      const first = groups.indexOf(id), last = groups.lastIndexOf(id);
      if (first === last && run.items[lo + first].type === 'box') { if (first > 0) skip.add(first - 1); if (first < groups.length - 1) skip.add(first); }
    }
    // one thing alone at the head of a level leads all of it (a title, a table's header row), and one alone at
    // its end closes all of it (a "view all" link): neither is a group beside the others, so its gap is not judged
    const m = groups.length;
    if (groups[0] !== groups[1]) skip.add(0);
    if (groups[m - 1] !== groups[m - 2]) skip.add(m - 2);
    // a drawn line in a gap already sets the two sides apart
    run.ruled?.forEach((yes, k) => { if (yes && k >= lo && k < lo + m - 1) skip.add(k - lo); });
    if (new Set(groups).size < 2) return false;
    // the gaps a firm claim may rest on: between two groups of one kind. Built the same way (the same tag and
    // class), or each led by a heading. A title block beside a list, or a menu beside icons, are told apart by
    // more than space, so a close gap between them is only worth a look.
    const sig = (b) => `${b.localName}.${typeof b.className === 'string' ? b.className : ''}`, sure = new Set();
    for (let k = 0; k < m - 1; k++) if (groups[k] !== groups[k + 1] && (how === 'headings' ? heads[groups.indexOf(groups[k])] && heads[k + 1] : sig(branch[k]) === sig(branch[k + 1]))) sure.add(k);
    out.push({ from: lo, groups, skip, how, sure });
    return true;
  };
  level(0, run.items.length - 1);
  return out;
}

// Loud (docs/briefs/shape-engine.md, section 17), the part a page can answer without reading its words.
//   accents(got, win)  blocks of text where the accent covers most of the letters. A highlight picks something out
//                      only while most of the block is not highlighted (a thing stands out by differing from what
//                      surrounds it: Wolfe and Horowitz 2017). The accent is a colour with clear hue beside a
//                      neutral one; two greys are not judged, since nothing says which of them is the emphasis.
//                      → [{ unit, share, letters, accent, base }]
//   loudest(got, win, top)  the blocks of text on the first screen in order of type size, then weight: what the
//                      engine takes as shouting, shown so a person can say whether it is. Nothing is judged.
// The numbers are not published: at least 80 letters, the accent on half or more (one expert's remark, on a page
// where it was 63 percent), the other colour on at least 15 percent, hue of 80 of 255 against 40.
export function accents(got, win) {
  const out = [], ctx = Object.assign(win.document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), known = new Map();
  const rgb = (c) => { if (!known.has(c)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); known.set(c, [...ctx.getImageData(0, 0, 1, 1).data]); } return known.get(c); };
  const hue = (c) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
  got.units.forEach((u, i) => {
    if (u.kind !== 'text') return;
    const el = got.els[i].el, by = new Map(); let all = 0;
    const walk = win.document.createTreeWalker(el, 4);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      // only the text this block sets in its own lines
      let p = n.parentElement, mine = true; for (let e = p; e && e !== el; e = e.parentElement) { const d = win.getComputedStyle(e).display; if (d !== 'inline' && d !== 'contents') { mine = false; break; } }
      const count = n.nodeValue.replace(/\s/g, '').length; if (!mine || !count) continue;
      const c = rgb(win.getComputedStyle(p).color), key = c.slice(0, 3).join(','); by.set(key, { c, n: (by.get(key)?.n ?? 0) + count }); all += count;
    }
    if (all < 80 || by.size < 2) return;
    const list = [...by.values()].sort((a, b) => hue(b.c) - hue(a.c)), accent = list[0], rest = list.slice(1).filter((x) => hue(x.c) <= 40);
    const base = rest.sort((a, b) => b.n - a.n)[0];
    if (!base || hue(accent.c) < 80 || accent.n / all < 0.5 || base.n / all < 0.15) return;
    out.push({ unit: i, share: Math.round((accent.n / all) * 100), letters: all, accent: accent.c, base: base.c });
  });
  return out;
}
// The blocks of text on the first screen, in reading order, each with its words and how loud its type is. The
// words go to a model, the loudness never does: the two sides are read apart.
export function firstScreen(got, win) {
  const tall = win.innerHeight, rows = [];
  got.units.forEach((u, i) => {
    if (u.kind !== 'text' || u.y >= tall || u.y + u.h <= 0) return;
    // on a page that runs sideways, a block that is mostly past the window's edge is not on the first screen
    if (Math.min(u.x + u.w, got.vw) - Math.max(u.x, 0) < u.w / 2) return;
    const { el, parts } = got.els[i], s = win.getComputedStyle(el);
    const text = (parts ?? []).map((p) => ('startContainer' in p ? p.toString() : p.textContent)).join(' ').replace(/\s+/g, ' ').trim();
    // one line's height: what the page set, or the height the first line is drawn at
    const first = (parts ?? []).map((p) => p.getClientRects?.()[0]).find(Boolean), line = parseFloat(s.lineHeight) || first?.height || parseFloat(s.fontSize);
    if (/[\p{L}\p{N}]/u.test(text)) rows.push({ id: i, text, size: parseFloat(s.fontSize), weight: Number(s.fontWeight) || 400, x: u.x, y: u.y, line, area: u.w * u.h });
  });
  return rows.sort((a, b) => a.y - b.y || a.x - b.x);
}
// The pictures on the first screen, each with its size, how much of the screen it fills, what the page's code says
// about it (`code`: the words it gives the picture, and whether it marks it as decoration) and the name a reading of
// it is kept under (`source`: its address, or for a picture drawn by script its place in the page).
export function firstPictures(got, win) {
  const tall = win.innerHeight, wide = got.vw, rows = [];
  got.units.forEach((u, i) => {
    if (u.kind !== 'picture' || u.y >= tall || u.y + u.h <= 0 || Math.min(u.x + u.w, wide) - Math.max(u.x, 0) < u.w / 2) return;
    const on = (Math.min(u.y + u.h, tall) - Math.max(u.y, 0)) * (Math.min(u.x + u.w, wide) - Math.max(u.x, 0));
    // two pictures drawn in one place (a still under its video) are one picture to the eye
    if (rows.some((r) => r.x === u.x && r.y === u.y && r.w === Math.round(u.w) && r.h === Math.round(u.h))) return;
    const el = got.els[i].el, tag = el.localName, src = el.currentSrc || el.src || el.poster || '', at = win.location;
    const own = (el.getAttribute('alt') || el.getAttribute('aria-label') || el.querySelector?.(':scope > title')?.textContent || '').trim().slice(0, 120);
    const code = { words: own, decoration: !own && (el.getAttribute('alt') === '' || el.getAttribute('aria-hidden') === 'true' || el.getAttribute('role') === 'presentation') };
    let path = ''; try { const a = new URL(src, at.href); path = a.pathname + a.search; } catch { /* no address */ }
    const source = `${at.hostname}|${src ? path : tag === 'svg' ? `svg:${el.outerHTML.slice(0, 20000)}` : `${tag}:${at.pathname}#${[...win.document.querySelectorAll(tag)].indexOf(el)}`}`;
    rows.push({ id: i, x: u.x, y: u.y, w: Math.round(u.w), h: Math.round(u.h), share: Math.round(100 * on / (tall * wide)), code, source });
  });
  return rows;
}
export function loudest(got, win, top = 3) {
  const tall = win.innerHeight, rows = [];
  got.units.forEach((u, i) => { if (u.kind !== 'text' || u.y >= tall || u.y + u.h <= 0) return; const s = win.getComputedStyle(got.els[i].el); rows.push({ unit: i, size: parseFloat(s.fontSize), weight: Number(s.fontWeight) || 400 }); });
  return rows.sort((a, b) => b.size - a.size || b.weight - a.weight).slice(0, top);
}

// What kind of thing a part of the seen picture is, as one string: a block of text by its type, a box by its frame,
// a group by the kinds it holds (a run of one kind counted once, so a card with three lines and one with four are
// one kind). Two parts with one string are a set, and a set is what "nearly regular" is asked of.
export function kinds(got, win) {
  const memo = new Map(), ctx = Object.assign(win.document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const hue = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].join(','); };
  const frame = (el) => { const s = win.getComputedStyle(el); return `${hue(s.backgroundColor)}/${parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' ? `${s.borderTopWidth} ${hue(s.borderTopColor)}` : ''}/${Math.round(parseFloat(s.borderTopLeftRadius) || 0)}`; };
  const of = (n) => {
    if (memo.has(n)) return memo.get(n);
    let k;
    if (n.type === 'unit') {
      const u = got.units[n.unit], el = got.els[n.unit].el, s = win.getComputedStyle(el);
      k = u.kind === 'text' ? `t:${s.fontFamily.split(',')[0]}|${s.fontSize}|${s.fontWeight}|${hue(s.color)}|${s.textTransform}` : u.kind === 'picture' ? 'p' : `b:${frame(el)}`;
    } else {
      const inner = []; for (const c of n.children) { const x = of(c); if (inner.at(-1) !== x) inner.push(x); }
      k = `${n.type === 'box' ? `B:${frame(got.els[n.unit].el)}` : n.type[0] + (n.axis ?? '')}(${inner.join(',')})`;
    }
    memo.set(n, k); return k;
  };
  return of;
}
