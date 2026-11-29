// The seen picture drawn over a live page, with nothing judged (docs/briefs/shape-engine.md, section 20, layer 1).
// It is here so a person can say whether the groups the engine sees are the groups they see.
//
//   read(win)   looks at the page once and gives plain rows, one per drawn area (a block of text, a picture, a drawn
//               box, a line), each with the drawn box it lies in. No tag name, role or source is used to decide
//               what a unit is: only what is drawn.
//   pieces(win, site)  every piece of text with its look (what is drawn about its letters, as one string) and its
//               role (what the page is built to do with it), for alike.js. The look is read from styles; the role
//               from tags, roles and addresses, which is the weaker reading the spec allows where there is no source.
//   see(...)    the view: the page in a frame, the tree from seen.js outlined over it one level at a time.
import { boxOf, grow, levels, places, runs, settle, sided, RATIO } from './seen.js';
import { judge, twins } from './alike.js';
import { judge as near, RATIO as APART } from './near.js';
import { judge as regular, mark as slipOf } from './regular.js';
import { aligned, shared, stepped, unit, columns, fine, HALF } from './chance.js';
import { unsaid } from './maps.js';
import { copies } from './copies.js';
import { judge as louder, heads, ranked, pictured } from './loud.js';
import { judge as ending } from './last.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const host = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const PICTURE = new Set(['img', 'video', 'canvas', 'svg', 'picture', 'iframe', 'object', 'embed']);
const NEVER = new Set(['script', 'style', 'noscript', 'template', 'link', 'meta', 'head', 'title', 'br', 'wbr', 'plumb-overlay', 'nextjs-portal']);
const SHOWS = 6; // two fills this far apart on any channel (of 255) are two fills. Plumber's convention, not sourced.

export function read(win) {
  const doc = win.document, units = [], els = [];
  const vw = win.innerWidth, tall = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, win.innerHeight);
  // any CSS colour, as four numbers, by letting the browser paint it
  const ctx = Object.assign(doc.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), known = new Map();
  const colour = (s) => {
    if (!known.has(s)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = s; ctx.fillRect(0, 0, 1, 1); known.set(s, [...ctx.getImageData(0, 0, 1, 1).data]); }
    return known.get(s);
  };
  const apart = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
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
  const push = (kind, el, parent, r, parts, clip) => {
    const x0 = Math.max(r.left, clip.x0), y0 = Math.max(r.top, clip.y0), x1 = Math.min(r.left + r.width, clip.x1), y1 = Math.min(r.top + r.height, clip.y1);
    if (kind === 'line' ? x1 - x0 <= 0 || y1 - y0 <= 0 : x1 - x0 < 3 || y1 - y0 < 3) return -1;
    units.push({ parent, kind, x: x0, y: y0, w: x1 - x0, h: y1 - y0, cut: { l: x0 - r.left, r: r.left + r.width - x1, t: y0 - r.top, b: r.top + r.height - y1 }, ...(turned(el) ? { turned: true } : {}) });
    els.push({ el, parts, clips: clip.by }); return units.length - 1;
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
    return raw[3] > 0 && apart([0, 1, 2].map((k) => raw[k] * a + behind[k] * (1 - a)), behind) > SHOWS;
  };
  const drawn = (s, behind) => {
    // a fill is judged as it lands on what is behind it: a card of white at 4% on a dark page is a card
    const raw = colour(s.backgroundColor), a = raw[3] / 255, c = [0, 1, 2].map((k) => raw[k] * a + behind[k] * (1 - a)), fill = raw[3] > 0 && apart(c, behind) > SHOWS;
    let sides = 0;
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (edge(s, side, behind)) sides++;
    return fill || sides >= 3 || s.boxShadow !== 'none' || s.backgroundImage !== 'none' ? { fill: fill ? c : null } : null;
  };
  const walk = (el, parent, behind, clip) => {
    for (const c of el.children) {
      if (NEVER.has(c.localName)) continue;
      const s = win.getComputedStyle(c), r = c.getBoundingClientRect(), big = r.width >= 3 && r.height >= 3;
      // what this element hides of its own contents
      let inner = clip;
      const cx = s.overflowX !== 'visible', cy = s.overflowY !== 'visible';
      if ((cx || cy) && s.display !== 'contents' && !inline(s)) {
        const x0 = r.left + c.clientLeft, y0 = r.top + c.clientTop;
        inner = { x0: cx ? Math.max(clip.x0, x0) : clip.x0, x1: cx ? Math.min(clip.x1, x0 + c.clientWidth) : clip.x1, y0: cy ? Math.max(clip.y0, y0) : clip.y0, y1: cy ? Math.min(clip.y1, y0 + c.clientHeight) : clip.y1, by: [...clip.by, { el: c, x: cx, y: cy }] };
      }
      if (big && !inline(s) && s.display !== 'contents') lay.push({ el: c, x0: r.left, x1: r.right });
      // parked above or left of the page, where no scrolling reaches it (a "skip to content" link at rest)
      if (big && (r.bottom + win.scrollY <= 0 || r.right + win.scrollX <= 0)) continue;
      // an element with no box of its own (display: contents) still shows what is inside it, and the browser's own
      // "is it visible" says no for it. One such wrapper round a whole app left the page read as empty.
      if (s.display !== 'contents' && c.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) continue;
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
  walk(doc.body, -1, (() => { const b = colour(win.getComputedStyle(doc.body).backgroundColor); return b[3] >= 128 ? b : colour(win.getComputedStyle(doc.documentElement).backgroundColor)[3] >= 128 ? colour(win.getComputedStyle(doc.documentElement).backgroundColor) : [255, 255, 255, 255]; })(), page);
  return { units, els, lay, vw };
}
// one box round every line of a block's text
export function inkBox(parts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of parts) for (const r of p.getClientRects()) { if (!r.width || !r.height) continue; x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
  return x1 < x0 ? { left: 0, top: 0, width: 0, height: 0 } : { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
}

const CARRIER = 'a[href], button, [role="button"], [role="link"], [role="tab"], [role="menuitem"], input, select, textarea, summary';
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

export function pieces(win, site, seen) {
  const doc = win.document, rows = [], els = [], carriers = new Map();
  const here = real(new URL(win.location.href)), home = here.host === win.location.host ? bare(site) : bare(here.host);
  const ctx = Object.assign(doc.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), known = new Map();
  const colour = (c) => { if (!known.has(c)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); known.set(c, [...ctx.getImageData(0, 0, 1, 1).data]); } return known.get(c); };
  const hex = (c) => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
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
  // words kept for a screen reader and cut away from the eye: something round them is clipped down to a dot
  const unseen = (el) => {
    for (let e = el; e && e !== doc.body; e = e.parentElement) {
      const st = win.getComputedStyle(e);
      if (st.overflow === 'visible' && st.clipPath === 'none') continue;
      const r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return true;
    }
    return false;
  };
  // drawn through a blend with what is behind: the colour the page asks for is not the colour that shows
  const mixed = new Map(), blended = (el) => {
    for (let e = el; e && e !== doc.body; e = e.parentElement) { if (!mixed.has(e)) mixed.set(e, win.getComputedStyle(e).mixBlendMode !== 'normal'); if (mixed.get(e)) return true; }
    return false;
  };
  for (const el of doc.body.querySelectorAll('*')) {
    if (NEVER.has(el.localName) || PICTURE.has(el.localName) || el.closest('svg')) continue;
    const parts = []; let text = '';
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { const r = doc.createRange(); r.selectNodeContents(n); parts.push(r); text += ` ${n.nodeValue.trim()}`; }
    if (!parts.length || !/[\p{L}\p{N}]/u.test(text) || el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) continue;
    const box = inkBox(parts); if (box.width < 3 || box.height < 3 || unseen(el) || blended(el)) continue;
    const st = win.getComputedStyle(el), [role, carrier] = roleOf(el), under = lined(el);
    // a carrier with a fill or an outline of its own is a button: its letters are not compared with bare text
    const cs = carrier && win.getComputedStyle(carrier), boxed = cs && (colour(cs.backgroundColor)[3] >= 128 || parseFloat(cs.borderTopWidth) > 0);
    const ink = hex(colour(st.color)), family = st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    // how strongly it is drawn: links at half strength beside labels at full are not drawn alike
    let strength = 1; for (let e = el; e && e !== doc.body; e = e.parentElement) strength *= parseFloat(win.getComputedStyle(e).opacity);
    // a mark that travels with it: an icon inside the link or the block, or something the page adds before or after
    // the words (an arrow). Marked and unmarked text are not drawn alike either.
    const home = carrier ?? el, added = (e, which) => { const c = win.getComputedStyle(e, which).content; return c && c !== 'none' && c !== 'normal' && c !== '""' && c !== "''"; };
    // For plain text only a mark of its own counts: an icon inside a link in the sentence is that link's mark (one
    // page draws each link's underline as a small picture inside it, and the sentence round them has none).
    const marked = (carrier ? !!home.querySelector('svg, img, picture') : [...el.querySelectorAll('svg, img, picture')].some((m) => !m.closest(CARRIER))) || [home, el].some((e) => added(e, '::before') || added(e, '::after'));
    const look = [family, st.fontSize, st.fontWeight, ink, under ? 'u' : '', st.textTransform, st.fontStyle, boxed ? `box${hex(colour(cs.backgroundColor))}` : '', `s${Math.round(strength * 20)}`, marked ? 'm' : ''].join('|');
    const words = [`${Math.round(parseFloat(st.fontSize) * 10) / 10}px`, `weight ${st.fontWeight}`, ink, under ? 'underlined' : 'no underline', boxed ? 'in a box of its own' : ''].filter(Boolean).join(', ');
    if (carrier && !carriers.has(carrier)) carriers.set(carrier, carriers.size);
    // how far the letters stand off what is behind them (the usual contrast ratio). Only ever used to order pieces.
    let back = [255, 255, 255, 255];
    for (let e = el; e; e = e.parentElement) { const c = colour(win.getComputedStyle(e).backgroundColor); if (c[3] >= 128) { back = c; break; } }
    const lum = (c) => { const [r, g, b2] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
    const l1 = lum(colour(st.color)), l2 = lum(back), contrast = Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 10) / 10;
    rows.push({ look, words, role, ...(role === 'leaves' ? gone(carrier, text) : role === 'page' ? { at: `/${new URL(carrier.getAttribute('href'), win.location.href).pathname.split('/')[1] ?? ''}` } : {}), carrier: carrier ? carriers.get(carrier) : -1, size: parseFloat(st.fontSize), weight: Number(st.fontWeight) || 400, contrast,
      kind: 'text', unit: -1, scope: 'ground', row: -1, group: -1, place: '', up: -1, text: text.trim().replace(/\s+/g, ' ').slice(0, 60) }); els.push({ el, parts });
  }
  // every drawn box of the seen picture, with the look of its frame (fill, outline, corners, shadow) and its role.
  // A box is pressable when it is a link or a control, is inside one, or holds one that covers nearly all of it.
  // Not read: a link stretched over a card by a pseudo-element, and how large the box is.
  seen?.units.forEach((u, i) => {
    if (u.kind !== 'box') return;
    // its own size, not the part of it that shows: a sheet cut by the window is still the whole link
    const el = seen.els[i].el, st = win.getComputedStyle(el), own = el.getBoundingClientRect(), area = own.width * own.height;
    let [role, carrier] = roleOf(el), link = carrier;
    if (role === 'plain') for (const c of el.querySelectorAll(CARRIER)) { const r = c.getBoundingClientRect(); if (r.width * r.height >= area * 0.8) { [role] = roleOf(c); link = c; break; } }
    // a small box inside a large link (a tag on a card that is one link) is a part of that link, not a thing to press
    else if (carrier && carrier !== el) { const r = carrier.getBoundingClientRect(); if (area < r.width * r.height * 0.8) role = 'part'; }
    if (blended(el)) return;
    const raw = colour(st.backgroundColor), fill = raw[3] ? `${hex(raw)}${raw[3] < 250 ? `/${Math.round(raw[3] / 2.55)}%` : ''}` : '';
    const edge = parseFloat(st.borderTopWidth) > 0 && st.borderTopStyle !== 'none' ? `${Math.round(parseFloat(st.borderTopWidth) * 10) / 10}px ${hex(colour(st.borderTopColor))}` : '';
    const corner = Math.round(parseFloat(st.borderTopLeftRadius) || 0), shade = st.boxShadow !== 'none', picture = st.backgroundImage !== 'none';
    // a box drawn only by a picture behind it is a picture: two of them are not "drawn alike"
    if (!fill && !edge && !shade) return;
    const look = ['box', fill, edge, corner, shade ? 's' : '', picture ? `i${st.backgroundImage.length}:${st.backgroundImage.slice(0, 60)}` : ''].join('|');
    const words = [fill ? `filled ${fill}` : 'no fill', edge ? `outline ${edge}` : 'no outline', corner ? `${corner}px corners` : 'square corners', shade ? 'a shadow' : '', picture ? 'a picture or gradient behind' : ''].filter(Boolean).join(', ');
    rows.push({ look, words, role, ...(role === 'leaves' ? gone(link) : {}), carrier: -1, size: 0, weight: 0, contrast: 0, kind: 'box', unit: i, scope: 'ground', row: -1, group: -1, place: '', up: -1, text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || 'a box with no words' });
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
const unitsIn = (n, out = []) => { if (n.unit !== undefined) out.push(n.unit); for (const c of n.children ?? []) unitsIn(c, out); return out; };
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

const CSS = `
  .desk.two { display: grid; grid-template-columns: minmax(0, 1fr) 360px; }
  .view { position: relative; overflow: hidden; min-height: 0; }
  .side { overflow: hidden auto; min-height: 0; grid-template-columns: minmax(0, 1fr); background: var(--pl-paper); padding: var(--pl-space-6) var(--pl-space-6) 48px; display: grid; align-content: start; gap: var(--pl-space-6); }
  .side h2 { font: var(--pl-card-title); margin: 0; } .side p { font: var(--pl-card-meta); color: var(--pl-ink-2); margin: 0; }
  .bar a.path { text-decoration: none; } .acts a { text-decoration: none; }
  .bar .where { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } .bar .ask { min-width: 0; } .bar .acts { white-space: nowrap; }
  .bar { grid-template-columns: minmax(0, 1fr) minmax(0, auto) auto; }
  .steps { display: flex; align-items: center; gap: var(--pl-space-3); flex-wrap: wrap; }
  .steps .chip[aria-pressed="true"] { background: var(--pl-ink); color: var(--pl-paper); }
  .chip.u { --h: var(--pl-sky); --on: var(--pl-sky-on); }
  .key { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--pl-space-3); }
  .key li { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: var(--pl-space-4); align-items: start; font: var(--pl-card-meta); }
  .key i { width: 22px; height: 16px; border-radius: 5px; box-sizing: border-box; border: 3px solid var(--h); margin-top: 1px; }
  .key b { font: var(--pl-card-body); display: block; } .key span { color: var(--pl-ink-2); }
  .t-box { --h: var(--pl-butter); } .t-groups { --h: var(--pl-lilac); } .t-run { --h: var(--pl-sky); } .t-pile { --h: var(--pl-coral); } .t-unit { --h: var(--pl-mint, var(--pl-pink)); }
  .now { padding: var(--pl-space-5); border-radius: 14px; background: var(--pl-paper-2); min-height: 86px; }
  .now b { font: var(--pl-card-body); display: block; margin-bottom: 2px; } .now span { font: var(--pl-card-meta); color: var(--pl-ink-2); }
  .seen { position: absolute; inset: 0; pointer-events: none; }
  .g { position: absolute; box-sizing: border-box; border: 3px solid var(--h); border-radius: 10px; box-shadow: 0 0 0 1px var(--pl-halo), inset 0 0 0 1px var(--pl-halo); }
  .g.on { background: color-mix(in oklab, var(--h) 22%, transparent); }
  .g.leaf { border-width: 1.5px; border-radius: 4px; box-shadow: none; }
  .layer.using { pointer-events: none; }
  .modes { display: flex; flex-wrap: wrap; gap: var(--pl-space-3); } .modes .chip { white-space: nowrap; } .modes .chip[aria-pressed="true"] { background: var(--pl-ink); color: var(--pl-paper); }
  .pane { display: grid; align-content: start; gap: var(--pl-space-6); }
  .t-near { --h: var(--pl-butter); } .t-agree { --h: var(--pl-mint, var(--pl-sky)); }
  .gap { position: absolute; box-sizing: border-box; background: color-mix(in oklab, var(--h) 55%, transparent); box-shadow: 0 0 0 1px var(--pl-halo); border-radius: 2px; }
  .t-odd { --h: var(--pl-pink); } .g.odd { border-width: 3px; border-radius: 6px; }
  .band { position: absolute; top: 0; background: color-mix(in oklab, var(--pl-pink) 11%, transparent); box-shadow: inset 1px 0 0 color-mix(in oklab, var(--pl-pink) 45%, transparent), inset -1px 0 0 color-mix(in oklab, var(--pl-pink) 45%, transparent); }
  .rule { position: absolute; top: 0; width: 1px; background: var(--pl-sky); } .rule.r-middle { background: var(--pl-lilac); } .rule.r-end { background: var(--pl-butter); }
  .finds { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--pl-space-3); }
  .finds button { display: grid; gap: var(--pl-space-2); width: 100%; text-align: left; padding: var(--pl-space-5); border: 0; border-radius: 14px; background: var(--pl-paper-2); color: inherit; cursor: pointer; font: inherit; }
  .finds button[aria-pressed="true"] { outline: 2.5px solid var(--pl-pink); }
  .finds b { font: var(--pl-card-body); } .finds span { font: var(--pl-card-meta); color: var(--pl-ink-2); }
  .finds em { font: var(--pl-card-code); font-style: normal; color: var(--pl-ink); }
`;

const WAYS = { page: 'open another page of the site', jump: 'jump down this page', leaves: 'leave the site', control: 'do something here' };
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const DOES = (k) => (k === 'plain' ? 'are plain text' : k === 'leaves' ? 'leave the site' : k === 'control' ? 'do something here' : k === 'jump' ? 'jump within this page' : `open pages of this site${k.length > 5 ? ` under ${k.slice(5)}` : ''}`);
const DOING = { plain: ['does nothing', 'do nothing'], page: ['opens another page of the site', 'open another page of the site'], jump: ['jumps within this page', 'jump within this page'], leaves: ['leaves the site', 'leave the site'], control: ['does something here', 'do something here'] };
const SAID = {
  unsaid: (f, rows) => {
    const n = f.odd.length + f.many.length, box = rows[f.many[0]].kind === 'box';
    return [`${n} ${box ? 'boxes' : 'pieces of text'} drawn alike do ${f.does.length} different things`,
      `${f.does.map(([r, k]) => `${k} ${DOING[r][k === 1 ? 0 : 1]}`).join(', ')}. Nothing drawn says which. Having seen how one is drawn, a reader is still ${f.each >= 0.95 ? 'a full coin flip or more' : f.each >= 0.5 ? 'most of a coin flip' : 'part of a coin flip'} short of knowing what it does (${f.each} bits each, ${f.bits} over the set).`];
  },
  'answers-pointer': (f) => ['Answers the pointer, and does nothing when pressed',
    `Under the pointer ${f.odd.length === 1 ? 'this changes' : `each of these ${f.odd.length} changes`} its ${f.changes.join(', ')}. ${f.odd.length === 1 ? 'It is not a link or a control and holds none' : 'None is a link or a control or holds one'}, so the page promises something and nothing follows. Read from the page's style rules; the pointer was not moved.`],
  'two-lists-one-look': (f) => ['Two lists of different things, drawn as one',
    `“${f.heads[0]}” and “${f.heads[1]}” ${f.beside ? 'sit side by side' : 'sit one under the other'} with the same frame, the same heading and the same rows. The rows of the first ${DOES(f.kinds[0])}; the rows of the second ${DOES(f.kinds[1])}. At a glance only the words tell the two apart.`],
  'some-leave': (f, rows) => {
    const to = [...new Set(f.odd.map((i) => rows[i].to).filter(Boolean))];
    return [rows[f.odd[0]].kind === 'box' ? 'Boxes that are links, drawn the same, and only some leave the site' : 'Links drawn the same, and only some leave the site',
      f.apart ? `These ${f.odd.length} stand together and all leave the site${to.length ? ` (${to.slice(0, 4).join(', ')})` : ''}. ${f.many.length ? `They are drawn exactly like ${many(f.many.length, 'link', 'links')} elsewhere on this page that ${f.many.length === 1 ? 'stays' : 'stay'}, so nothing says they go somewhere else.` : 'No mark travels with them, so nothing says they go somewhere else.'} A link whose own word names where it goes is not counted.`
        : `These ${f.odd.length + f.many.length} stand together and are drawn exactly alike. ${many(f.odd.length, 'leaves', 'leave')} the site${to.length ? ` (${to.slice(0, 4).join(', ')})` : ''} and ${many(f.many.length, 'stays', 'stay')}. Nothing drawn says which. A link whose own word names where it goes is not counted.`];
  },
  'looks-pressable': (f, rows) => (rows[f.odd[0]].kind === 'box'
    ? ['Boxes drawn the same, and only some can be pressed', `${many(f.odd.length, 'box does', 'boxes do')} nothing when pressed and ${f.odd.length === 1 ? 'is' : 'are'} drawn exactly like ${f.many.length} that can be pressed.`]
    : ['Drawn the same, and only some can be pressed', `${many(f.odd.length, 'piece of text does', 'pieces of text do')} nothing when pressed and ${f.odd.length === 1 ? 'is' : 'are'} drawn exactly like ${f.many.length} things that can be pressed.`]),
  'pressable-plain': (f, rows) => (rows[f.odd[0]].kind === 'box'
    ? ['Boxes drawn the same, and only some can be pressed', `${many(f.odd.length, 'box can', 'boxes can')} be pressed and ${f.odd.length === 1 ? 'is' : 'are'} drawn exactly like ${f.many.length} that do nothing. At rest nothing says which is which.`]
    : ['Drawn the same, and only some can be pressed', `${many(f.odd.length, 'thing can', 'things can')} be pressed and ${f.odd.length === 1 ? 'is' : 'are'} drawn exactly like ${f.many.length} pieces of plain text. At rest nothing says which is which.`]),
  'one-set-two-ways': (f, rows) => {
    const jumps = [...f.many, ...f.odd].filter((i) => rows[i].role === 'jump').length, rest = f.many.length + f.odd.length - jumps;
    return ['One row of links, two kinds', `These links sit together and look the same. ${many(jumps, 'jumps', 'jump')} down this page and ${many(rest, 'opens', 'open')} another page.`];
  },
};

// a chance, said the way a person would
const odds = (p) => (p >= 0.995 ? 'Certain' : p >= 0.95 ? '19 in 20 or more' : p >= 0.7 ? `About ${Math.round(p * 10)} in 10` : p > 0.3 ? `It reads two ways (${Math.round(p * 100)} in 100)` : p > 0.05 ? `About ${Math.round(p * 10) || 1} in 10` : 'Next to none');
const HOW = {
  box: (n) => `A drawn box. ${n.how ? `Inside, ${INNER[n.how.type](n.how, n.children.length)}` : n.children.length === 1 ? 'It holds one thing.' : ''}`,
  groups: (n) => (n.sure != null ? `${n.children.length} parts ${n.axis === 'y' ? 'one under another' : 'side by side'}. ${odds(n.sure)} that they are apart.` : `${n.children.length} parts, set apart by a gap ${n.ratio} times the gaps inside them. They sit ${n.axis === 'y' ? 'one under another' : 'side by side'}.${n.breaks ? ` By chance, the least sure of these breaks: ${odds(Math.min(...n.breaks))}.` : ''}`),
  run: (n) => `${n.children.length} things ${n.axis === 'y' ? 'in a column' : 'in a row'}, about ${n.gap}px apart, ${n.breaks ? `read as one group. The likeliest break in it: ${odds(Math.max(...n.breaks))}.` : 'with no gap large enough to split them.'}`,
  pile: (n) => `${n.children.length} things that overlap, so no gap separates them.`,
  unit: () => 'One drawn area with nothing inside it.',
};
const INNER = {
  groups: (h, n) => `${n} parts set apart by a gap ${h.ratio} times the gaps inside them.`,
  run: (h, n) => `${n} things ${h.axis === 'y' ? 'in a column' : 'in a row'}, about ${h.gap}px apart.`,
  pile: (h, n) => `${n} things that overlap.`,
};
const NAME = { box: 'A drawn box', groups: 'Parts set apart by space', run: 'An even run', pile: 'A pile', unit: 'A single thing' };

export function see(el, root, base, loaded, soften) {
  const { set } = loaded;
  const link = (name) => (name ? `http://${name}.localhost:${loaded.port}/__judge/?seen=1` : null);
  root.innerHTML = `<style>${base}${CSS}</style>
    <header class="bar">
      <div class="where"><b class="count">${esc(set.title ?? set.name)}</b><a class="path" href="${esc(set.app)}" target="_blank" rel="noreferrer">${esc(host(set.app))}</a></div>
      <p class="ask">What the engine sees, before it reads a word. Hold <kbd>Space</kbd> to use the page.</p>
      <div class="acts">${loaded.list ? `<a class="s-btn bare" href="http://localhost:${loaded.port}/__judge/"><span>All sets</span></a>` : ''}
        ${link(loaded.before) ? `<a class="s-btn bare" href="${link(loaded.before)}"><span>Previous</span></a>` : ''}
        <button type="button" class="s-btn q again"><span>Read again</span></button>
        ${link(loaded.after) ? `<a class="s-btn" href="${link(loaded.after)}"><span>Next site</span></a>` : ''}</div>
    </header>
    <main class="desk two">
      <div class="view"><div class="stage"><iframe title="The page being read"></iframe><div class="layer"><div class="seen"></div></div></div></div>
      <aside class="side">
        <div class="modes"><button type="button" class="chip" data-mode="groups" aria-pressed="true">Groups</button><button type="button" class="chip" data-mode="alike" aria-pressed="false">Look against role</button><button type="button" class="chip" data-mode="near" aria-pressed="false">Space against belonging</button><button type="button" class="chip" data-mode="even" aria-pressed="false">Rhythm and edges</button><button type="button" class="chip" data-mode="held" aria-pressed="false">Boxes and what they hold</button><button type="button" class="chip" data-mode="loud" aria-pressed="false">What is loud</button><button type="button" class="chip" data-mode="end" aria-pressed="false">The last screen</button><button type="button" class="chip" data-mode="lines" aria-pressed="false">The page's recipe</button></div>
        <div class="pane loud" hidden></div>
        <div class="pane last" hidden></div>
        <div class="pane lines" hidden></div>
        <div class="pane held" hidden></div>
        <div class="pane even" hidden></div>
        <div class="pane alike" hidden></div>
        <div class="pane near" hidden></div>
        <div class="pane groups">
        <div><h2>Level</h2><p>Level 1 is the parts the page first falls into. Each level after splits those parts again.</p></div>
        <div class="steps"></div>
        <p class="sure"></p>
        <div class="now"><b>Point at a part</b><span>to see why the engine took it as one thing.</span></div>
        <ul class="key">
          <li class="t-box"><i></i><div><b>A drawn box</b><span>A fill, an outline or a shadow that holds things.</span></div></li>
          <li class="t-groups"><i></i><div><b>Parts set apart by space</b><span>The gap between them is at least ${RATIO} times the gaps inside them.</span></div></li>
          <li class="t-run"><i></i><div><b>An even run</b><span>A row or a column with gaps too alike to split.</span></div></li>
          <li class="t-pile"><i></i><div><b>A pile</b><span>Things that overlap.</span></div></li>
          <li class="t-unit"><i></i><div><b>A single thing</b><span>A block of text or a picture.</span></div></li>
        </ul>
        </div>
        <p class="tally"></p>
      </aside>
    </main>`;
  soften(root);
  const $ = (sel) => root.querySelector(sel);
  const frame = $('iframe'), layer = $('.layer'), seen = $('.seen'), stage = $('.stage'), view = $('.view');
  const screen = set.screens.find((s) => s.id === new URL(location.href).searchParams.get('screen')) ?? set.screens[0];
  let scale = 1, got = null, tree = null, flat = [], level = 1, units = false, over = null, held = false;
  let mode = 'groups', found = null, pick = null, spaced = [], npick = null, agreeing = false, moved = 0, evens = [], epick = null, boxed = [], hpick = null, shouts = [], tops = [], lpick = null, screenful = [], said = null, meant = null, overs = [], ended = null;

  const fit = () => {
    const w = screen?.width ?? set.width ?? 1440, room = view.clientWidth - 32, tallness = view.clientHeight - 32;
    scale = Math.min(1, room / w);
    Object.assign(stage.style, { width: `${w}px`, height: `${Math.max(200, tallness / scale)}px`, transform: `translateX(-50%) scale(${scale})` });
  };
  // where a node is now: the page may have scrolled since it was read
  const nowOf = (n) => {
    if (n.type === 'unit' || n.type === 'box') {
      const { el: e, parts, clips } = got.els[n.unit]; const r = parts ? inkBox(parts) : e.getBoundingClientRect();
      let x0 = r.left, y0 = r.top, x1 = r.left + r.width, y1 = r.top + r.height;
      for (const c of clips ?? []) { const b = c.el.getBoundingClientRect(); if (c.x) { x0 = Math.max(x0, b.left + c.el.clientLeft); x1 = Math.min(x1, b.left + c.el.clientLeft + c.el.clientWidth); } if (c.y) { y0 = Math.max(y0, b.top + c.el.clientTop); y1 = Math.min(y1, b.top + c.el.clientTop + c.el.clientHeight); } }
      return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of n.children) { const r = nowOf(c); if (!r.w) continue; x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
    return x1 < x0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  let shown = [], pressedIn = null, pressed = '', marks = [], lined = null, gpick = null, spick = null, fpick = null, cpick = null, tree2 = null, chance = false, crossed = [], xpick = null;
  // look against role: the odd pieces of every finding, or one finding's odd pieces among the ones they look like
  const drawAlike = () => {
    const html = [];
    const put = (i, cls) => { const { el: e, parts } = found.els[i], r = parts ? inkBox(parts) : e.getBoundingClientRect(); if (r.width) html.push(`<div class="g ${cls}" style="left:${r.left - 4}px;top:${r.top - 3}px;width:${r.width + 8}px;height:${r.height + 6}px"></div>`); };
    if (pick !== null) { const f = found.findings[pick]; f.many.forEach((i) => put(i, 't-run leaf')); f.odd.forEach((i) => put(i, 't-odd odd')); }
    else for (const f of found.findings) f.odd.forEach((i) => put(i, 't-odd odd'));
    seen.innerHTML = html.join('');
  };
  const list = () => {
    const rows = found.rows;
    $('.alike').innerHTML = `<div><h2>Look against role</h2><p>Things that are drawn exactly alike and do not do the same thing. This is what the reading says. No judge has checked it.</p></div>
      <p>${found.said.things} things on this page can be told apart by what they do. How they are drawn settles ${Math.round(found.said.told * 100)}% of that. The rest, ${found.said.bits} bits, is in ${many(found.said.sets.length, 'look', 'looks')} that ${found.said.sets.length === 1 ? 'does' : 'do'} more than one thing, most first. The findings after those come from the older rules.</p>
      <div><h2>One kind of thing, drawn several ways</h2><p>${found.said.ways.filter(([, , looks]) => looks.length > 1).slice(0, 6).map(([role, kind, looks]) => `${kind === 'box' ? 'Boxes' : 'Text'} that ${DOING[role][1]}: ${many(looks.length, 'look', 'looks')} (${looks.slice(0, 8).map((l) => l.length).join(', ')}${looks.length > 8 ? ', …' : ''})${looks.filter((l) => l.length === 1).length && looks[0].length >= 3 ? `, ${many(looks.filter((l) => l.length === 1).length, 'of them', 'of them')} used once` : ''}.`).join(' ') || 'Each kind of thing that can be pressed is drawn one way.'} The numbers are how many things share each look.</p></div>
      ${found.findings.length ? `<ul class="finds">${found.findings.map((f, k) => { const [title, body] = SAID[f.kind](f, rows); return `<li><button type="button" data-find="${k}" aria-pressed="${k === pick}"><b>${f.firm ? '' : 'Worth a look: '}${title}</b><span>${esc(body)}</span><span>${(f.heads ?? f.odd.slice(0, 6).map((i) => rows[i].text)).map((t) => `<em>${esc(t)}</em>`).join(' · ')}${f.odd.length > 6 ? ` and ${f.odd.length - 6} more` : ''}</span><span>${f.kind === 'answers-pointer' ? esc(rows[f.odd[0]].words) : `Drawn as: ${esc(rows[f.odd[0]].words)}, ${f.beside ? 'side by side with others drawn the same' : 'each on a line of its own'}, ${f.scope === 'ground' ? 'on the page itself' : 'inside boxes'}`}</span></button></li>`; }).join('')}</ul>` : '<p>Nothing on this page looks like one thing and is another.</p>'}`;
  };
  // space against belonging: the gap between two groups, and the largest gap inside one
  const SPACE = { opposite: ['Space says the opposite', 't-odd'], nearly: ['Space does not say where a group ends', 't-near'], agree: ['Space agrees', 't-agree'] };
  const words = (n) => { const u = unitsIn(n).find((i) => got.units[i].kind === 'text'); return u === undefined ? 'a picture or a box' : got.els[u].el.textContent.trim().replace(/\s+/g, ' ').slice(0, 36); };
  const gapBox = (s, k) => {
    const a = nowOf(s.run.items[k]), b = nowOf(s.run.items[k + 1]); if (!a.w || !b.w) return null;
    return s.run.axis === 'y'
      ? { x: Math.min(a.x, b.x), y: a.y + a.h, w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(2, b.y - a.y - a.h) }
      : { x: a.x + a.w, y: Math.min(a.y, b.y), w: Math.max(2, b.x - a.x - a.w), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) };
  };
  const drawNear = () => {
    const html = [];
    // a group that cuts across what the page built together: the group, and the things it was built with
    crossed.forEach((c, k) => {
      if (xpick !== null ? xpick !== k : npick !== null) return;
      const r = nowOf(c.node); if (r.w) html.push(`<div class="g t-odd odd" style="left:${r.x - 3}px;top:${r.y - 3}px;width:${r.w + 6}px;height:${r.h + 6}px"></div>`);
      if (xpick === k) for (const i of c.rest) { const q = nowOf(leaf(i)); if (q.w) html.push(`<div class="g t-run leaf" style="left:${q.x - 2}px;top:${q.y - 2}px;width:${q.w + 4}px;height:${q.h + 4}px"></div>`); }
    });
    if (xpick !== null) { seen.innerHTML = html.join(''); return; }
    const bar = (s, k, cls) => { const r = gapBox(s, k); if (r) html.push(`<div class="gap ${cls}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`); };
    spaced.forEach((s, n) => {
      if (npick !== null && npick !== n) return;
      if (npick === null && s.v.outcome === 'agree' && !agreeing) return;
      bar(s, s.v.between, SPACE[s.v.outcome][1]);
      if (npick === null) return;
      bar(s, s.v.inside, 't-run');
      // each group as the page means it
      const ids = [...new Set(s.groups)];
      for (const id of ids) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        s.run.items.forEach((it, k) => { if (s.groups[k] !== id) return; const r = nowOf(it); if (!r.w) return; x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
        if (x1 > x0) html.push(`<div class="g t-run leaf" style="left:${x0 - 4}px;top:${y0 - 3}px;width:${x1 - x0 + 8}px;height:${y1 - y0 + 6}px"></div>`);
      }
    });
    seen.innerHTML = html.join('');
  };
  const listNear = () => {
    const count = (o) => spaced.filter((s) => s.v.outcome === o).length, shown = spaced.map((s, n) => ({ s, n })).filter(({ s }) => s.v.outcome !== 'agree' || agreeing);
    $('.near').innerHTML = `<div><h2>Space against belonging</h2><p>In each row or column, the space between two groups should be at least ${APART} times the largest space inside a group. Closer than that either way, space does not say where a group ends. Which things belong together is read from the page's structure, which is a weak reading. No judge has checked this.</p></div>
      <p>${spaced.length} rows and columns hold groups. Space agrees in ${count('agree')}. ${spaced.filter((s) => s.tier === 'claim').length} firm, between groups of one kind in a column. ${spaced.filter((s) => s.tier === 'note').length} only worth a look.${moved ? ` ${moved} left out because that part of the page was still changing.` : ''}</p>
      <div><h2>Drawn together, built apart</h2><p>The eye nests a page's things into groups and the page's code nests them into elements. Where one of the closest groups cuts across an element, so that each holds some of the other's things, the eye is pairing a thing with a neighbour it was not built with. Groups are the ones found by chance. No judge has checked this.</p></div>
      ${crossed.length ? `<ul class="finds">${crossed.map((c, k) => { const name = (i) => (got.els[i].el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28) || `a ${got.units[i].kind}`; return `<li><button type="button" data-cross="${k}" aria-pressed="${k === xpick}"><b>Worth a look: grouped with a neighbour it was not built with</b><span>${many(c.inside.length + c.outside.length, 'thing', 'things')} are drawn as one group. The page builds ${c.inside.length === 1 ? 'one of them' : `${c.inside.length} of them`} together with ${many(c.rest.length, 'other thing', 'other things')}, which the eye puts elsewhere.</span><span><em>${c.inside.map(name).map(esc).join(' · ')}</em> is drawn with <em>${c.outside.slice(0, 2).map(name).map(esc).join(' · ')}</em> and was built with <em>${c.rest.slice(0, 2).map(name).map(esc).join(' · ')}</em></span>${c.sure != null ? `<span>${odds(c.sure)} that this group is set apart from what is round it.</span>` : ''}</button></li>`; }).join('')}</ul>` : '<p>No close group cuts across what the page built together.</p>'}
      <div><h2>The older reading</h2></div>
      <button type="button" class="chip" data-agree aria-pressed="${agreeing}">Show the ones that agree</button>
      ${shown.length ? `<ul class="finds">${shown.map(({ s, n }) => { const g = s.v.gaps; return `<li><button type="button" data-near="${n}" aria-pressed="${n === npick}"><b>${s.tier === 'note' ? 'Worth a look: ' : ''}${SPACE[s.v.outcome][0]}</b><span>${g[s.v.between]}px between two groups, ${g[s.v.inside]}px inside one. ${s.v.r === Infinity ? '' : `That is ${Math.round(s.v.r * 100) / 100} times.`}</span><span><em>${esc(words(s.run.items[s.v.between]))}</em> · <em>${esc(words(s.run.items[s.v.between + 1]))}</em></span><span>${s.run.axis === 'y' ? 'A column' : 'A row'} of ${s.run.items.length}, in ${new Set(s.groups).size} groups read from ${s.how === 'headings' ? 'its headings' : 'the page’s structure'}</span></button></li>`; }).join('')}</ul>` : '<p>Nothing to show.</p>'}`;
  };
  // nearly regular: a set of like things, the value most of them share, and the ones a little off it
  const EVEN = {
    edge: ['Nearly on the column’s edge', (e) => `${e.v.count} of ${e.members.length} things in this column start on one left edge.`, (o) => `${Math.abs(o.by)}px to the ${o.by > 0 ? 'right' : 'left'} of it`],
    left: ['Nearly on one edge', (e) => `${e.v.count} of ${e.members.length} start on the same left edge.`, (o) => `${Math.abs(o.by)}px to the ${o.by > 0 ? 'right' : 'left'} of it`],
    top: ['Nearly on one line', (e) => `${e.v.count} of ${e.members.length} sit on the same top edge.`, (o) => `${Math.abs(o.by)}px ${o.by > 0 ? 'below' : 'above'} it`],
    width: ['Nearly one width', (e) => `${e.v.count} of ${e.members.length} are ${e.v.common}px wide.`, (o) => `${Math.abs(o.by)}px ${o.by > 0 ? 'wider' : 'narrower'}`],
    height: ['Nearly one height', (e) => `${e.v.count} of ${e.members.length} are ${e.v.common}px tall.`, (o) => `${Math.abs(o.by)}px ${o.by > 0 ? 'taller' : 'shorter'}`],
    gap: ['Nearly even spacing', (e) => `${e.v.count} of ${e.members.length - 1} gaps are ${e.v.common}px.`, (o) => `${Math.abs(o.by)}px ${o.by > 0 ? 'wider' : 'tighter'}`],
  };
  const drawEven = () => {
    const html = [];
    evens.forEach((e, n) => {
      if (epick !== null && epick !== n) return;
      const rs = e.members.map(nowOf);
      if (epick !== null) rs.forEach((r) => { if (r.w) html.push(`<div class="g t-run leaf" style="left:${r.x - 2}px;top:${r.y - 2}px;width:${r.w + 4}px;height:${r.h + 4}px"></div>`); });
      for (const o of e.v.slips) {
        if (e.what === 'gap') {
          const a = rs[o.at], b = rs[o.at + 1]; if (!a.w || !b.w) continue;
          const r = e.axis === 'y' ? { x: Math.min(a.x, b.x), y: a.y + a.h, w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(2, b.y - a.y - a.h) } : { x: a.x + a.w, y: Math.min(a.y, b.y), w: Math.max(2, b.x - a.x - a.w), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) };
          html.push(`<div class="gap t-odd" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`);
        } else { const r = rs[o.at]; if (r.w) html.push(`<div class="g t-odd odd" style="left:${r.x - 3}px;top:${r.y - 3}px;width:${r.w + 6}px;height:${r.h + 6}px"></div>`); }
      }
      // the edge the others share, as a line
      if (epick !== null && (e.what === 'left' || e.what === 'top' || e.what === 'edge')) {
        const ok = rs.filter((r, k) => r.w && !e.v.slips.some((o) => o.at === k)); if (!ok.length) return;
        const all = rs.filter((r) => r.w), x0 = Math.min(...all.map((r) => r.x)), y0 = Math.min(...all.map((r) => r.y)), x1 = Math.max(...all.map((r) => r.x + r.w)), y1 = Math.max(...all.map((r) => r.y + r.h));
        html.push(e.what !== 'top' ? `<div class="gap t-run" style="left:${ok[0].x - 1}px;top:${y0 - 8}px;width:2px;height:${y1 - y0 + 16}px"></div>` : `<div class="gap t-run" style="left:${x0 - 8}px;top:${ok[0].y - 1}px;width:${x1 - x0 + 16}px;height:2px"></div>`);
      }
    });
    if (epick === null) for (const k of marks) {
      if (!k.el.isConnected) continue;
      const b = k.el.getBoundingClientRect(), f = k.li.getBoundingClientRect();
      html.push(`<div class="gap t-run" style="left:${k.line - 1}px;top:${b.top - 8}px;width:2px;height:${b.height + 16}px"></div><div class="g t-odd odd" style="left:${k.at - 3}px;top:${f.top - 2}px;width:${Math.max(10, k.text - k.at - 2)}px;height:${Math.min(f.height, 28) + 4}px"></div>`);
    }
    seen.innerHTML = html.join('');
  };
  const listMarks = () => (marks.length ? `<ul class="finds">${marks.map((k, n) => `<li><button type="button" data-mark="${n}" aria-pressed="false"><b>Worth a look: The list's ${k.numbers ? 'numbers' : 'bullets'} start off the text's line</b><span>The paragraphs round this list start on one line. Its ${k.numbers ? 'numbers' : 'bullets'} start about ${Math.round(Math.abs(k.by))}px to the ${k.by > 0 ? 'right' : 'left'} of that line, and its words ${Math.round(Math.abs(k.text - k.line))}px in. So the marks are neither on the line nor clearly set in from it.</span><span><em>${esc(k.li.textContent.trim().replace(/\s+/g, ' ').slice(0, 40))}</em> and ${k.n - 1} more</span><span>How we know: a list's marks are drawn by the browser, so their place is worked out from how it draws them, not read off the page.</span></button></li>`).join('')}</ul>` : '');
  const listEven = () => {
    $('.even').innerHTML = `<div><h2>Rhythm and edges</h2><p>Sets of like things that almost share an edge, a size or a gap. A difference of a few pixels is nobody's intention. A larger one is taken as a choice and left alone. No judge has checked this.</p></div>
      <p>${evens.filter((e) => e.v.firm).length} firm, off by 4px or less. ${evens.filter((e) => !e.v.firm).length + marks.length} only worth a look.</p>
      ${evens.length ? `<ul class="finds">${evens.map((e, n) => { const [title, most, off] = EVEN[e.what]; return `<li><button type="button" data-even="${n}" aria-pressed="${n === epick}"><b>${e.v.firm ? '' : 'Worth a look: '}${title}</b><span>${most(e)} ${e.v.slips.length === 1 ? 'One is' : `${e.v.slips.length} are`} off: ${e.v.slips.slice(0, 3).map(off).join(', ')}.</span><span>${e.v.slips.slice(0, 3).map((o) => `<em>${esc(words(e.members[o.at]))}</em>`).join(' · ')}</span><span>${e.axis === 'y' ? 'A column' : 'A row'} of ${e.members.length} ${e.what === 'edge' ? 'things of more than one kind' : 'like things'}</span></button></li>`; }).join('')}</ul>` : marks.length ? '' : '<p>Nothing here almost agrees.</p>'}${listMarks()}`;
  };
  // boxes and what they hold: a thing cut off where nothing is drawn, text that runs past its box
  const HELD = { cut: 'Cut off where nothing is drawn', sliced: 'A line of text cut through', spill: 'Text runs past its box' };
  const leaf = (i) => ({ type: 'unit', unit: i, rect: { x: got.units[i].x, y: got.units[i].y, w: got.units[i].w, h: got.units[i].h } });
  const drawHeld = () => {
    const html = [];
    boxed.forEach((h, n) => {
      if (hpick !== null && hpick !== n) return;
      const rs = h.units.map((i) => nowOf(leaf(i))).filter((r) => r.w);
      rs.forEach((r) => html.push(`<div class="g t-odd odd" style="left:${r.x - 3}px;top:${r.y - 3}px;width:${r.w + 6}px;height:${r.h + 6}px"></div>`));
      if (hpick === null || !rs.length) return;
      if (h.kind === 'cut') { const y0 = Math.min(...rs.map((r) => r.y)), y1 = Math.max(...rs.map((r) => r.y + r.h)), b = h.el.getBoundingClientRect(), x = h.side === 'r' ? b.left + h.el.clientLeft + h.el.clientWidth : b.left + h.el.clientLeft; html.push(`<div class="gap t-odd" style="left:${x - 1}px;top:${y0 - 12}px;width:2px;height:${y1 - y0 + 24}px"></div>`); }
      if (h.box !== undefined) { const r = nowOf(leaf(h.box)); if (r.w) html.push(`<div class="g t-run leaf" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`); }
    });
    seen.innerHTML = html.join('');
  };
  const listHeld = () => {
    $('.held').innerHTML = `<div><h2>Boxes and what they hold</h2><p>A thing cut off at a place where the page has drawn no edge and set no line, and text that runs out of the box it is in. No judge has checked this.</p></div>
      <p>${boxed.filter((h) => h.tier === 'claim').length} firm. ${boxed.filter((h) => h.tier !== 'claim').length} only worth a look.</p>
      ${boxed.length ? `<ul class="finds">${boxed.map((h, n) => `<li><button type="button" data-held="${n}" aria-pressed="${n === hpick}"><b>${h.tier === 'claim' ? '' : 'Worth a look: '}${HELD[h.kind]}</b><span>${esc(h.say)}</span><span>${h.units.slice(0, 3).map((i) => `<em>${esc(words(leaf(i)))}</em>`).join(' · ')}</span></button></li>`).join('')}</ul>` : '<p>Nothing is cut off or runs past its box.</p>'}`;
  };
  // what is loud: the loudest text on the first screen (nothing judged), and blocks where the accent is on most of it
  const hexOf = (c) => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const drawLoud = () => {
    const html = [];
    if (lpick === null && !meant) tops.forEach((t, k) => { const r = nowOf(leaf(t.unit)); if (r.w) html.push(`<div class="g ${k ? 't-run leaf' : 't-odd odd'}" style="left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 8}px;height:${r.h + 8}px"></div>`); });
    // with the words read: the loudest in blue, the one that says the most in pink (or both as one when they agree)
    if (lpick === null && overs.length) for (const [id, cls] of [...overs.map((p) => [p.id, 't-run']), ...(meant ? [] : [[overs[0].main, overs[0].room > 1 ? 't-odd odd' : 't-agree']])]) { const r = nowOf(leaf(id)); if (r.w) html.push(`<div class="g ${cls}" style="left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 8}px;height:${r.h + 8}px"></div>`); }
    if (lpick === null && meant) for (const [id, cls] of meant.outcome === 'agree' ? [...(meant.top === meant.main ? [] : [[meant.top, 't-run']]), [meant.main, 't-agree']] : [[meant.top, 't-run'], [meant.main, 't-odd odd']]) { const r = nowOf(leaf(id)); if (r.w) html.push(`<div class="g ${cls}" style="left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 8}px;height:${r.h + 8}px"></div>`); }
    shouts.forEach((s, n) => { if (lpick !== null && lpick !== n) return; const r = nowOf(leaf(s.unit)); if (r.w) html.push(`<div class="g t-odd odd" style="left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 8}px;height:${r.h + 8}px"></div>`); });
    seen.innerHTML = html.join('');
  };
  // loud against important: the words of the first screen, read by a model in the bench's server, set against how
  // loud each block is drawn
  const SAYS = {
    agree: (m) => (m.over ? 'The loudest text is a name or a label over the text that says the most, so the two read as one thing.' : 'The loudest text is the text that says the most.'),
    nearly: (m) => (m.over ? 'The line over the text that says the most is drawn louder than it, and says less.' : 'Something else of substance is drawn louder than the text that says the most.'),
    disagree: () => 'The loudest text is a label over another part of the screen, and the text that says the most is drawn quieter.',
    blind: () => 'The loudest text is a name or a label, and this part of the page is drawn as things on top of each other, so what it heads cannot be read.',
  };
  const WHY_NOT = {
    'no-key': 'No key for the model is set where the bench runs, so the words have not been read.',
    'not-read': 'The words on this screen have not been read yet. Reading them costs about two cents.',
    ceiling: 'The spending ceiling is reached, so nothing more is read until it is raised.',
    'nothing-to-read': 'There is no text on the first screen to read.',
  };
  const ask = async (only) => {
    if (!screenful.length) { said = { error: 'nothing-to-read' }; meant = null; return; }
    try { said = await (await fetch('/__judge/words', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pieces: screenful.map(({ id, text }) => ({ id, text })), only }) })).json(); }
    catch { said = { error: 'failed' }; }
    // a label and what it heads are one thing, and text inside some other drawn box is not ranked with the page's own
    const all = screenful.map((p) => ({ ...p, role: said.roles?.[p.id] ?? 'minor' })), main = all.find((p) => p.role === 'main');
    const among = main ? ranked(all, got.units, main.id) : all;
    meant = said.roles ? louder(among, (id) => heads(tree, got.units, id)) : null;
    if (meant) meant.left = all.length - among.length;
    // a picture over the text that says the most is set against it too: by height against its type, by room against its block
    const at = (id) => heads(tree, got.units, id);
    overs = main ? pictured(ranked(firstPictures(got, frame.contentWindow), got.units, main.id), among, main.id, at).map((p) => ({ ...p, main: main.id, down: Math.round(main.y) })) : [];
    // what each of those pictures says, where a reading of it is kept
    if (overs.length) try { const { read } = await (await fetch('/__judge/pictures', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pictures: overs.map(({ id, source }) => ({ id, source })) }) })).json(); for (const p of overs) p.read = read?.[p.id] ?? null; } catch { /* shown as not read */ }
  };
  const HEAD = {
    nothing: (big) => (big ? 'Worth a look: the biggest thing over the text that says the most is a picture that says nothing about the person or the work.' : 'A picture that says nothing about the person or the work sits over the text that says the most.'),
    shows: () => 'A picture of the person or the work sits over the text that says the most, so the two read as one thing.',
    words: (big, p) => `A picture that is mostly words sits over the text that says the most${p.read.words ? `: “${esc(p.read.words.slice(0, 60))}”` : ''}. It is a label drawn as a picture.`,
  };
  const codeSays = (p) => (p.code.words ? `The page's code names it “${esc(p.code.words)}”.` : p.code.decoration ? 'The page\'s code gives it no words and marks it as decoration.' : 'The page\'s code gives it no words.');
  const listShown = () => {
    if (!overs.length) return '';
    const p = overs[0], big = p.room > 1, also = overs.slice(1);
    const says = p.read?.says, flagged = says ? says === 'nothing' && big : big;
    return `<li><button type="button" data-meant aria-pressed="false"><b>${says ? HEAD[says](big, p) : big ? 'Worth a look: a picture sits over the text that says the most, and it is the biggest thing there.' : 'A picture sits over the text that says the most and is drawn taller than a line of any text here.'}</b>
      <span>The picture: ${p.w} by ${p.h}px, ${p.times} times the height of that text's type${big ? ` and ${p.room} times the room its block takes` : ''}. It fills ${p.share}% of the first screen, and the text that says the most starts ${p.down}px down.</span>
      <span>${codeSays(p)}</span>
      ${also.length ? `<span>Also over it: ${also.map((a) => `${a.w} by ${a.h}px, ${a.times} times${a.read ? ` (${a.read.says === 'words' ? `words: “${esc((a.read.words ?? '').slice(0, 40))}”` : a.read.says === 'shows' ? 'shows the person or the work' : 'says nothing about the person or the work'})` : a.code.words ? ` (the code names it “${esc(a.code.words.slice(0, 40))}”)` : ''}`).join('; ')}.</span>` : ''}
      ${says ? `<span>How we know: the picture was looked at (${esc(p.read.model)}), without its size or its place. ${esc(p.read.why)}</span>` : '<span>This picture has not been looked at, so what it says is not known.</span>'}
      <span>${flagged ? 'Something to look at and never a fault.' : 'How much bigger is too much has not been measured, so this is not judged.'}</span></button></li>`;
  };
  const listMeant = () => {
    const spend = said?.spent ? `<p>Spent so far on reading words: $${said.spent.dollars.toFixed(2)}, on ${said.spent.calls} ${said.spent.calls === 1 ? 'screen' : 'screens'}.</p>` : '';
    if (!said?.roles) return `<p>${WHY_NOT[said?.error] ?? `The model could not be asked just now (${esc(said?.error ?? 'no answer')}).`}</p>${said?.error === 'no-key' || said?.error === 'ceiling' || said?.error === 'nothing-to-read' ? '' : '<button type="button" class="chip" data-read>Read the words</button>'}${spend}`;
    if (!meant) return `<p>All the text on this screen is drawn equally loud, so there is nothing to compare.</p>${overs.length ? `<ul class="finds">${listShown()}</ul>` : ''}${spend}`;
    const by = new Map(screenful.map((p) => [p.id, { ...p, role: said.roles[p.id] ?? 'minor' }])), top = by.get(meant.top), main = by.get(meant.main);
    return `<ul class="finds"><li><button type="button" data-meant aria-pressed="false"><b>${meant.outcome === 'agree' ? '' : meant.outcome === 'blind' ? 'Not judged: ' : 'Worth a look: '}${SAYS[meant.outcome](meant)}</b>
      ${meant.top === meant.main ? '' : `<span>Loudest: <em>${esc(top.text.slice(0, 60))}</em>, ${top.size}px, ${top.size > main.size ? `${Math.round(top.size / main.size * 10) / 10} times the size of the text that says the most` : 'the same size and heavier'}.${meant.outcome === 'agree' ? ' How many times is too many has not been measured, so this is not judged.' : ''}</span>`}
      <span>Says the most: <em>${esc(main.text.slice(0, 90))}</em>, ${main.size}px, step ${meant.level} of ${meant.levels} in loudness.</span>
      ${meant.left ? `<span>Left out of the order: ${meant.left} ${meant.left === 1 ? 'block' : 'blocks'} of text inside a card or another drawn box. Such text is loud among the things in its own box.</span>` : ''}
      <span>How we know: a model read the words (${esc(said.model)}), without being told how anything is drawn. ${esc(said.why)}</span></button></li>${listShown()}</ul>${spend}`;
  };
  const listLoud = () => {
    $('.loud').innerHTML = `<div><h2>What is loud</h2><p>The loudest text on the first screen, by type size and then weight, outlined so you can say whether the engine's ear is right. Nothing is judged there.</p></div>
      <ol class="finds">${tops.map((t) => `<li><span><em>${esc(words(leaf(t.unit)))}</em> ${t.size}px, weight ${t.weight}</span></li>`).join('')}</ol>
      <div><h2>Does the loudest text say the most?</h2><p>Which words matter most is not something a page says about itself, so a model reads them. A name or a heading over that text counts as one thing with it, so a loud name is silence. A picture over that text is set against it too, by its height and by the room it takes; pictures anywhere else are not ranked. Anything else is shown as worth a look and never as a fault: how much louder is too much has not been measured.</p></div>
      ${listMeant()}
      <div><h2>A highlight on most of the text</h2><p>A block where a coloured accent covers half the letters or more, so it no longer picks anything out.</p></div>
      ${shouts.length ? `<ul class="finds">${shouts.map((s, n) => `<li><button type="button" data-loud="${n}" aria-pressed="${n === lpick}"><b>The accent is on most of this text</b><span>${s.share}% of ${s.letters} letters are in ${hexOf(s.accent)}, and the rest in ${hexOf(s.base)}.</span><span><em>${esc(words(leaf(s.unit)))}</em></span></button></li>`).join('')}</ul>` : '<p>No block has its accent on most of its letters.</p>'}`;
  };
  // the last screen: the page scrolled as far as it goes, and what the window then offers to go on to
  const readEnd = async () => {
    const win = frame.contentWindow, doc = win.document, root = doc.scrollingElement ?? doc.documentElement, wait = (ms) => new Promise((f) => setTimeout(f, ms));
    // what scrolls: the window, or the largest box of the page's own that does
    const box = root.scrollHeight > win.innerHeight + 1 ? null : [...doc.querySelectorAll('body *')].filter((e) => e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(win.getComputedStyle(e).overflowY) && e.clientWidth * e.clientHeight >= win.innerWidth * win.innerHeight / 2).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] ?? null;
    const high = box ? box.clientHeight : win.innerHeight, tall = () => (box ?? root).scrollHeight, at = () => (box ? box.scrollTop : win.scrollY);
    if (tall() <= high + 1) return { screens: 1, links: [] };
    // a page can grow as it is scrolled, so go to the end until the end stops moving
    for (let n = 0, was = -1; n < 8; n++) { (box ?? win).scrollTo({ top: tall(), behavior: 'instant' }); await wait(700); if (at() === was) break; was = at(); }
    const here = win.location, site = (h) => h.replace(/^www\./, ''), own = set.app ? site(new URL(set.app).hostname) : null, links = [];
    for (const a of doc.querySelectorAll('a[href]')) {
      const r = a.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || a.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) continue;
      let to; try { to = new URL(a.getAttribute('href'), here.href); } catch { continue; }
      const ours = /^https?:$/.test(to.protocol) && (to.origin === here.origin || site(to.hostname) === own);
      let stays = false; for (let e = a; e && e !== doc.documentElement && !stays; e = e.parentElement) stays = /fixed|sticky/.test(win.getComputedStyle(e).position);
      links.push({ el: a, kind: !ours ? 'elsewhere' : to.pathname === here.pathname && to.search === here.search ? 'place' : 'page', here: r.bottom > 0 && r.top < win.innerHeight && r.right > 0 && r.left < win.innerWidth, up: r.bottom <= 0 ? -r.bottom / high : r.top < win.innerHeight && r.bottom > 0 && !(r.right > 0 && r.left < win.innerWidth) ? null : 0, stays });
    }
    // things to press that are not links: where they lead is not in the code
    const press = [...doc.querySelectorAll('button, [role="button"], [role="link"], summary, [onclick]')].filter((e) => { const r = e.getBoundingClientRect(); return !e.closest('a[href]') && !e.disabled && r.width >= 1 && r.height >= 1 && r.bottom > 0 && r.top < win.innerHeight && r.right > 0 && r.left < win.innerWidth && e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false; });
    return { screens: Math.round(tall() / high * 10) / 10, links, press: press.length, pressed: press };
  };
  const listEnd = () => {
    const head = '<div><h2>The last screen</h2><p>The page scrolled as far as it goes. Someone who has read to the end needs somewhere to go next, so the last screen is checked for a link to another page of this site. A menu fixed to the window counts, because it is still there.</p></div>';
    if (!ended) return void ($('.last').innerHTML = `${head}<p>Scrolling to the end\u2026</p>`);
    const v = ended.v, n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    if (!v) return void ($('.last').innerHTML = `${head}<p>The page fits in one screen, so its first screen is its last.</p>`);
    if (v.outcome === 'alone') return void ($('.last').innerHTML = `${head}<p>This page links to no other page of its own site, so there is nowhere on the site to go on to. Not judged.</p><p>The page is ${ended.screens} screens tall at ${frame.contentWindow.innerWidth} wide.</p>`);
    if (v.outcome === 'blind') return void ($('.last').innerHTML = `${head}<p>Not judged: the last screen has no link to another page of this site, and it has ${n(v.press, 'thing', 'things')} to press that ${v.press === 1 ? 'is not a link' : 'are not links'}. Where a button leads is not in the code, so whether one of them is a way on cannot be read.</p><p>The page is ${ended.screens} screens tall at ${frame.contentWindow.innerWidth} wide.</p>`);
    const offers = [v.back ? n(v.back, 'link that jumps within this page', 'links that jump within this page') : '', v.away ? n(v.away, 'link that leaves the site', 'links that leave the site') : ''].filter(Boolean).join(' and ');
    $('.last').innerHTML = `${head}${v.outcome === 'agree'
      ? `<p>The last screen has ${n(v.ways, 'link', 'links')} to another page of this site${v.stay ? `, ${v.stay === v.ways ? 'all' : v.stay} fixed to the window` : ''}. Nothing to say.</p>`
      : `<ul class="finds"><li><button type="button" aria-pressed="false"><b>Worth a look: the page ends with nothing to go on to.</b><span>The last screen has no link to another page of this site. ${v.up === null ? 'The others are off the window to the side.' : `The nearest one is ${v.up} ${v.up === 1 ? 'screen' : 'screens'} up.`}</span><span>${offers ? `What the last screen does offer: ${offers}.` : 'The last screen has nothing to press.'}</span><span>How much of a way on a page owes its reader has not been measured, so this is something to look at and never a fault.</span></button></li></ul>`}
      <p>The page is ${ended.screens} screens tall at ${frame.contentWindow.innerWidth} wide.</p>`;
  };
  const drawEnd = () => {
    seen.innerHTML = [...(ended?.links ?? []), ...(ended?.pressed ?? []).map((el) => ({ el, kind: 'press' }))].filter((l) => l.el.isConnected).map((l) => { const r = l.el.getBoundingClientRect(); return r.bottom > 0 && r.top < frame.contentWindow.innerHeight && r.width ? `<div class="g ${l.kind === 'page' ? 't-agree' : 't-run'}" style="left:${r.left - 3}px;top:${r.top - 3}px;width:${r.width + 6}px;height:${r.height + 6}px"></div>` : ''; }).join('');
  };
  const showEnd = async () => {
    listEnd();
    if (!ended) { const end = await readEnd(); ended = { ...end, v: ending(end) }; window.__seen.end = { ...ended, pressed: undefined, links: ended.links.map(({ el, ...l }) => ({ ...l, text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), href: el.getAttribute('href') })) }; }
    listEnd(); if (mode === 'end') drawEnd();
  };
  // The page's own lines (section 21): a line is a place more things share than chance allows; a miss is a thing
  // off a line its row or column keeps, by an amount that is seen, that chance would not leave, and that is
  // shorter to write as "on the line, a little off" than as a place of its own (chance.js).
  const EDGE = { y: { start: 'left edge', middle: 'middle', end: 'right edge' }, x: { start: 'top', middle: 'middle', end: 'bottom' } };
  const side = (s) => (lined.runs[s.run].axis === 'y' ? (s.by > 0 ? 'to the right' : 'to the left') : (s.by > 0 ? 'below' : 'above'));
  const listLines = () => {
    const p = lined.page, n = (t) => p.filter((l) => l.type === t).length;
    const odds = (nfa) => (nfa >= 0.01 ? `${nfa.toFixed(2)} times on a page like this` : `less than once in ${nfa < 1e-12 ? 'a million million' : nfa < 1e-6 ? 'a million' : nfa < 1e-3 ? 'a thousand' : 'a hundred'} pages like this`);
    const list = (xs, unit) => (xs.length ? xs.map((s) => `${Math.round(s.at * 10) / 10}${unit} (${s.members.length})`).join(', ') : 'none that chance could not have made');
    const stepLi = (s, k) => { const run = lined.runs[s.run]; return `<li><button type="button" data-step="${k}" aria-pressed="${k === spick}"><b>Worth a look: a space ${Math.abs(s.by)}px ${s.by > 0 ? 'wider' : 'tighter'} than its step</b><span>${s.step.members.length} of the ${run.gaps.length} spaces in this ${run.axis === 'y' ? 'column' : 'row'} are ${Math.round(s.step.at * 10) / 10}px. This one is ${Math.round(run.gaps[s.gap] * 10) / 10}px.</span><span><em>${esc(words(run.items[s.gap]))}</em> · <em>${esc(words(run.items[s.gap + 1]))}</em></span><span>How we know: with it on the step the page is ${s.saved} bits shorter to describe, and chance would make ${s.nfa < 0.01 ? 'fewer than 0.01' : s.nfa.toFixed(2)} like it on a page like this.</span></button></li>`; };
    $('.lines').innerHTML = `<div><h2>The page's recipe</h2><p>What this page is made of, worked out from what is drawn. Nothing is read from the page's code and no number was picked by hand. A line, a step or a size belongs to the recipe when more things share it than chance would allow on a page this size and this full. A miss is a thing just off the recipe: far enough to be seen, closer than chance would leave it, and simpler to describe as “on the recipe, a little off” than as standing on its own. No judge has checked this.</p></div>
      <div><h2>All of it, added up</h2><p>The recipe is ${many(p.length, 'line', 'lines')}, ${many(lined.scale.length, 'step', 'steps')} and ${many(lined.type.length, 'type size', 'type sizes')}. It accounts for ${lined.on} of the ${lined.things} things, ${lined.scale.reduce((n, x) => n + x.members.length, 0)} of the ${lined.spaces} spaces and ${lined.type.reduce((n, x) => n + x.members.length, 0)} of the ${lined.pieces} pieces of text. This is a count of what the page repeats. It is not a mark out of a hundred: a page of one centred column repeats little and can be very good.</p></div>
      <div><h2>Its lines</h2><p>${lined.things} drawn things. ${many(p.length, 'line runs', 'lines run')} down this page: ${n('start')} that things start on, ${n('middle')} that they are centred on and ${n('end')} that they end on. ${lined.on} of the ${lined.things} things sit on at least one.</p></div>
      <div><h2>Its columns</h2><p>${lined.cols ? `${lined.cols.count} columns, each ${lined.cols.width}px wide and ${lined.cols.gap}px apart, the first starting ${Math.round(lined.cols.from)}px in. Found from where things start and end, not from the page's code. Lines that evenly spaced would happen by chance ${odds(lined.cols.nfa)}.` : 'No even columns that chance could not have made.'}</p></div>
      <div><h2>Its unit</h2><p>${lined.beat ? `This page counts in ${lined.beat.unit}s. ${lined.beat.on} of the ${lined.beat.of} spaces between its boxes and pictures are a whole number of ${lined.beat.unit}px. That would happen by chance ${odds(lined.beat.nfa)}.${lined.beat.off.length ? ` ${many(lined.beat.off.length, 'space is', 'spaces are')} not: ${[...new Set(lined.beat.off.map((i) => `${Math.round(lined.hard[i].g * 10) / 10}px`))].slice(0, 8).join(', ')}.` : ''}` : `No unit that chance could not have made (${lined.hard.length} spaces between boxes and pictures; spaces beside text are left out, because a block of text carries its own line spacing).`}</p></div>
      <div><h2>Its steps</h2><p>The spaces it repeats between neighbours, with how many times: ${list(lined.scale, 'px')}.</p></div>
      <div><h2>Its type</h2><p>The sizes it sets text in, with how many pieces: ${list(lined.type, 'px')}.</p></div>
      ${lined.fine.length ? `<ul class="finds">${lined.fine.map((f, k) => `<li><button type="button" data-fine="${k}" aria-pressed="${k === fpick}"><b>Worth a look: ${Math.round(f.value * 10) / 10}px text, finer than this page's own steps</b><span>${many(f.members.length, 'piece is', 'pieces are')} set at ${Math.round(f.value * 10) / 10}px, ${(f.by * 100).toFixed(1)}% from the ${Math.round(f.near * 10) / 10}px the page uses. No two of the page's own sizes are closer than ${(f.grain * 100).toFixed(1)}%, so this is a smaller difference than any it makes on purpose.</span><span>${f.members.slice(0, 4).map((i) => `<em>${esc(found.rows[i].text)}</em>`).join(' · ')}</span></button></li>`).join('')}</ul>` : ''}
      <div><h2>Its copies</h2><p>${lined.copies.sets.length ? `${many(lined.copies.sets.length, 'set', 'sets')} of neighbours built the same way, ${lined.copies.sets.reduce((n, x) => n + x.nodes.length, 0)} copies in all. Each copy's parts are set against the same parts of the others: where each starts, the spaces between them, how the text is drawn. How long the words run is left out.` : 'No three neighbours here are built the same way.'}</p></div>
      ${lined.copies.strays.length ? `<ul class="finds">${lined.copies.strays.map((c, k) => { const set = lined.copies.sets[c.set], n = set.nodes.length, px = `${Math.abs(c.by)}px`; const said = { in: `starts ${px} further ${c.by > 0 ? 'in' : 'out'} than in the ${c.of} that agree (${c.shared}px from the copy’s left edge)`, down: `sits ${px} ${c.by > 0 ? 'lower' : 'higher'} than in the ${c.of} that agree`, wide: `is ${px} ${c.by > 0 ? 'wider' : 'narrower'} than the ${c.shared}px of the ${c.of} that agree`, tall: `is ${px} ${c.by > 0 ? 'taller' : 'shorter'} than the ${c.shared}px of the ${c.of} that agree`, gap: `has a space ${px} ${c.by > 0 ? 'wider' : 'tighter'} than the ${c.shared}px that ${c.of} share`, look: `has text drawn differently from the other ${c.of} (${esc(lined.drawnAs.get(unitsIn(c.at[0])[0])?.words ?? '')})` }[c.what]; return `<li><button type="button" data-copy="${k}" aria-pressed="${k === cpick}"><b>Worth a look: one of ${n} copies is off</b><span>A part of it ${said}.</span><span><em>${esc(words(set.nodes[c.copy]))}</em></span>${c.saved != null ? `<span>How we know: with it like the others the page is ${c.saved} bits shorter to describe, and chance would make ${c.nfa < 0.01 ? 'fewer than 0.01' : c.nfa.toFixed(2)} like it on a page like this.</span>` : ''}</button></li>`; }).join('')}</ul>` : ''}
      ${lined.steps.strays.length ? `<ul class="finds">${lined.steps.strays.map(stepLi).join('')}</ul>` : ''}
      ${lined.strays.length ? `<ul class="finds">${lined.strays.map((s, k) => { const run = lined.runs[s.run]; return `<li><button type="button" data-stray="${k}" aria-pressed="${k === gpick}"><b>Worth a look: ${Math.abs(s.by)}px ${side(s)} of a line</b><span>${s.line.members.length} of the ${run.boxes.length} things in this ${run.axis === 'y' ? 'column' : 'row'} share one ${EDGE[run.axis][s.type]}. This one sits ${Math.abs(s.by)}px ${side(s)} of it.</span><span><em>${esc(words(run.items[s.item]))}</em></span><span>How we know: with it on the line the page is ${s.saved} bits shorter to describe, and chance would make ${s.nfa < 0.01 ? 'fewer than 0.01' : s.nfa.toFixed(2)} misses like it on a page like this.</span></button></li>`; }).join('')}</ul>` : lined.steps.strays.length ? '' : '<p>Nothing misses the recipe by a little.</p>'}`;
  };
  const drawLines = () => {
    const html = [], h = stage.clientHeight;
    const between = (run, m) => { const c = nowOf(run.items[m]), e = nowOf(run.items[m + 1]); if (!c.w || !e.w) return null; return run.axis === 'y' ? { x: Math.min(c.x, e.x), y: c.y + c.h, w: Math.max(c.x + c.w, e.x + e.w) - Math.min(c.x, e.x), h: Math.max(2, e.y - c.y - c.h) } : { x: c.x + c.w, y: Math.min(c.y, e.y), w: Math.max(2, e.x - c.x - c.w), h: Math.max(c.y + c.h, e.y + e.h) - Math.min(c.y, e.y) }; };
    if (gpick === null && spick === null && fpick === null) {
      // the columns, as a design tool would draw a layout grid, and the spaces that are not whole units
      if (lined.cols) for (const x of lined.cols.at) html.push(`<div class="band" style="left:${x}px;width:${lined.cols.width}px;height:${h}px"></div>`);
      if (lined.beat) for (const i of lined.beat.off) { const o = lined.hard[i], r = between(lined.runs[o.run], o.gap); if (r) html.push(`<div class="gap t-near" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`); }
    }
    if (gpick === null && spick === null && fpick === null) for (const l of lined.page) html.push(`<div class="rule r-${l.type}" style="left:${l.at - 0.75}px;height:${h}px;opacity:${Math.min(1, 0.2 + l.members.length / 10)}"></div>`);
    if (cpick !== null) {
      const c = lined.copies.strays[cpick], set = lined.copies.sets[c.set];
      set.nodes.forEach((n, k) => { const r = nowOf(n); if (r.w) html.push(`<div class="g ${k === c.copy ? 't-odd odd' : 't-run leaf'}" style="left:${r.x - 3}px;top:${r.y - 3}px;width:${r.w + 6}px;height:${r.h + 6}px"></div>`); });
      for (const n of c.at) { const r = nowOf(n); if (r.w) html.push(`<div class="g t-near leaf" style="left:${r.x - 1}px;top:${r.y - 1}px;width:${r.w + 2}px;height:${r.h + 2}px"></div>`); }
      seen.innerHTML = html.join(''); return;
    }
    lined.fine.forEach((f, k) => {
      if (gpick !== null || spick !== null || (fpick !== null && fpick !== k)) return;
      for (const i of f.members) { const { el: e, parts } = found.els[i], r = parts ? inkBox(parts) : e.getBoundingClientRect(); if (r.width) html.push(`<div class="g t-odd odd" style="left:${r.left - 4}px;top:${r.top - 3}px;width:${r.width + 8}px;height:${r.height + 6}px"></div>`); }
    });
    lined.steps.strays.forEach((s, k) => {
      if (fpick !== null || gpick !== null || (spick !== null && spick !== k)) return;
      const run = lined.runs[s.run], r = between(run, s.gap); if (!r) return;
      // the spaces that keep the step, when this one is picked
      if (spick === k) for (const m of s.step.members) { const q = between(run, m); if (q) html.push(`<div class="gap t-run" style="left:${q.x}px;top:${q.y}px;width:${q.w}px;height:${q.h}px"></div>`); }
      html.push(`<div class="gap t-odd" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`);
    });
    lined.strays.forEach((s, k) => {
      if (fpick !== null || spick !== null || (gpick !== null && gpick !== k)) return;
      const run = lined.runs[s.run], r = nowOf(run.items[s.item]); if (!r.w) return;
      if (gpick === k) {
        const keep = s.line.members.map((m) => nowOf(run.items[m])).filter((q) => q.w), all = [r, ...keep], col = run.axis === 'y';
        for (const q of keep) html.push(`<div class="g t-run leaf" style="left:${q.x - 2}px;top:${q.y - 2}px;width:${q.w + 4}px;height:${q.h + 4}px"></div>`);
        const at = (col ? (s.type === 'start' ? r.x : s.type === 'middle' ? r.x + r.w / 2 : r.x + r.w) : (s.type === 'start' ? r.y : s.type === 'middle' ? r.y + r.h / 2 : r.y + r.h)) - s.by;
        const lo = Math.min(...all.map((q) => (col ? q.y : q.x))), hi = Math.max(...all.map((q) => (col ? q.y + q.h : q.x + q.w)));
        html.push(col ? `<div class="gap t-run" style="left:${at - 1}px;top:${lo - 8}px;width:2px;height:${hi - lo + 16}px"></div>` : `<div class="gap t-run" style="left:${lo - 8}px;top:${at - 1}px;width:${hi - lo + 16}px;height:2px"></div>`);
      }
      html.push(`<div class="g t-odd odd" style="left:${r.x - 3}px;top:${r.y - 3}px;width:${r.w + 6}px;height:${r.h + 6}px"></div>`);
    });
    seen.innerHTML = html.join('');
  };
  const draw = () => {
    if (!tree) return;
    if (mode === 'lines') return drawLines();
    if (mode === 'end') return drawEnd();
    if (mode === 'loud') return drawLoud();
    if (mode === 'held') return drawHeld();
    if (mode === 'even') return drawEven();
    if (mode === 'alike') return drawAlike();
    if (mode === 'near') return drawNear();
    const h = stage.clientHeight, w = stage.clientWidth, html = [];
    shown = [];
    const add = (n, leaf) => {
      const r = nowOf(n);
      if (!r.w || r.y > h || r.y + r.h < 0 || r.x > w || r.x + r.w < 0) return;
      const pad = leaf ? 1 : n.type === 'box' ? 0 : 5;
      shown.push({ n, r, leaf });
      html.push(`<div class="g t-${n.type}${leaf ? ' leaf' : ''}${n === over ? ' on' : ''}" style="left:${r.x - pad}px;top:${r.y - pad}px;width:${r.w + pad * 2}px;height:${r.h + pad * 2}px"></div>`);
    };
    for (const { node, level: l } of flat) if (l === level) add(node, false);
    if (units) for (const { node } of flat) if (node.type === 'unit') add(node, true);
    seen.innerHTML = html.join('');
  };
  const steps = () => {
    const max = Math.max(1, ...flat.map((f) => f.level));
    if (level > max) level = max;
    $('.steps').innerHTML = Array.from({ length: max }, (_, k) => `<button type="button" class="chip" data-level="${k + 1}" aria-pressed="${k + 1 === level}">${k + 1}</button>`).join('')
      + `<button type="button" class="chip u" data-units aria-pressed="${units}">Every single thing</button>`
      + `<button type="button" class="chip u" data-chance aria-pressed="${chance}">Grouped by chance</button>`;
    $('.sure').textContent = sureness(chance ? tree2 : tree);
  };
  // how sure the page's breaks are, counted over the tree that is showing
  const sureness = (t) => {
    let sure = 0, two = 0, all = 0;
    const walk = (n) => { const h = n.type === 'box' ? n.how : n; if (h?.type === 'groups') { const ps = h.sure != null ? [h.sure] : h.breaks ?? []; for (const p of ps) { all++; if (p >= 0.95) sure++; else if (p > 0.3 && p < 0.7) two++; } } (n.children ?? []).forEach(walk); };
    walk(t);
    return chance ? `Grouped by chance: a run is things whose gaps the eye takes for alike, and each break carries the chance that it is one. ${all} breaks on this page: ${sure} are sure (19 in 20 or more) and ${two} read two ways. Nothing else on this page uses this grouping yet.` : `Grouped by the ratio of gaps. Asked the other way, by chance: of ${all} breaks ${sure} are sure and ${two} read two ways. Press “Grouped by chance” to see the page as that reading groups it.`;
  };
  // a page is read once it has stopped changing: the same things in the same places on two looks, 600 ms apart
  const still = async () => {
    const win = frame.contentWindow, mark = (g) => g.units.map((u) => `${u.kind}${Math.round(u.x)},${Math.round(u.y)},${Math.round(u.w)},${Math.round(u.h)}`).join('|');
    let last = mark(read(win));
    for (let n = 0; n < 14; n++) { await new Promise((f) => setTimeout(f, 600)); const now = mark(read(win)); if (now === last) return true; last = now; }
    return false;
  };
  const again = async (turn) => {
    const attempt = typeof turn === 'number' ? turn : 0;
    const win = frame.contentWindow; if (!win?.document?.body) return;
    $('.tally').textContent = 'Waiting for the page to stop moving.';
    let settled = await still();
    // A screen may name one thing to press first (a tab, a "show more"). The page is then read in that state, as
    // it is read at a width: a state is a setting of a screen, and the engine does not look for states itself.
    if (screen?.press && pressedIn !== win.document) {
      pressedIn = win.document; const want = screen.press.trim().toLowerCase();
      const c = [...win.document.querySelectorAll('[role="tab"], button, [role="button"], summary, a')].find((e) => e.textContent.trim().replace(/\s+/g, ' ').toLowerCase() === want && e.getBoundingClientRect().width > 0);
      pressed = c ? `after pressing “${screen.press}”` : `as it stood: nothing to press says “${screen.press}”`;
      if (c) { c.click(); settled = await still(); }
    }
    got = read(win); got.units = settle(got.units); tree = grow(got.units); tree2 = grow(got.units, 'chance'); flat = levels(chance ? tree2 : tree); over = null;
    found = pieces(win, new URL(set.app).host, got);
    // where each piece sits, from the seen picture: the block of text it is part of, then that block's place
    const blocks = new Map(), where = places(tree, got.units);
    got.units.forEach((u, i) => { if (u.kind === 'text') blocks.set(got.els[i].el, i); });
    // which block of text leads a group: the first thing, reading from the top left, of a part that holds several
    const heads = new Map(), firstOf = (n) => { while (n.children?.length) n = n.children[0]; return n.unit; };
    // A split inside a split along the same direction is one column, so every group in it, however deep, is a
    // sister of the others: the number given is the outermost column's.
    let cols = 0;
    // Sisters are also at one depth: the sub-headings inside one section are not sisters of the sections.
    const lead = (n, above, depth) => {
      const axis = n.type === 'box' ? n.how?.axis : n.axis, col = !axis ? above : n.type !== 'box' && above && above.axis === axis ? above : { id: cols++, axis };
      for (const c of n.children ?? []) { if (axis && unitsIn(c).length >= 2) { const u = firstOf(c); (heads.get(u) ?? heads.set(u, []).get(u)).push(`${col.id}@${depth}`); } lead(c, col, depth + (axis ? 1 : 0)); }
    };
    lead(tree, null, 0);
    found.rows.forEach((row, i) => {
      if (row.kind === 'box') { const at = where.get(row.unit); if (at) Object.assign(row, at); return; }
      let e = found.els[i].el; while (e && !blocks.has(e)) e = e.parentElement;
      const link = found.els[i].el.closest(CARRIER);
      const at = e && where.get(blocks.get(e)); if (at) Object.assign(row, { unit: blocks.get(e), whole: !link || link.textContent.trim().length >= e.textContent.trim().length * 0.8, scope: at.scope, row: at.row, group: at.group, place: at.place, up: at.up, cousin: at.cousin, heads: heads.get(blocks.get(e)) ?? [] });
    });
    // what a look leaves unsaid (maps.js): one comparison of how things are drawn with what they do
    found.said = unsaid(found.rows);
    found.findings = [...found.said.sets.map((s) => ({ kind: 'unsaid', odd: s.does.slice(1).flatMap(([, l]) => l), many: s.does[0][1], look: found.rows[s.members[0]].look, beside: false, scope: found.rows[s.members[0]].scope, firm: false, does: s.does.map(([r, l]) => [r, l.length]), bits: s.bits, each: s.each })), ...judge(found.rows), ...twins(found.rows, got.units)];
    // what answers the pointer and is not a control: each is a row of its own, compared with nothing
    for (const a of answers(win)) {
      const odd = a.els.map((el) => {
        const words = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || (el.querySelector('img, picture, svg, video, canvas') || PICTURE.has(el.localName) ? 'a picture' : 'a box with no words');
        found.rows.push({ look: '', words: `changes under the pointer: ${a.changes.join(', ')}`, role: 'part', carrier: -1, size: 0, weight: 0, contrast: 0, kind: 'answers', unit: -1, scope: 'ground', row: -1, group: -1, place: '', up: -1, text: words });
        found.els.push({ el, parts: null }); return found.rows.length - 1;
      });
      found.findings.push({ kind: 'answers-pointer', odd, many: [], look: '', beside: false, scope: 'ground', firm: false, changes: a.changes });
    }
    pick = null; list();
    const sides = sided(tree, got.units, faces(win, got));
    // the page's own steps and type sizes: every space between neighbours, and the size of every piece of text
    const spaces = sides.flatMap((r) => r.gaps).filter((g) => g > HALF), sized = found.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === 'text' && r.size && r.role !== 'part' && !got.units[r.unit]?.turned), sizes = sized.map(({ r }) => r.size);
    const byAt = (a, b) => a.at - b.at, solid = (n) => n.type === 'box' || (n.type === 'unit' && ['box', 'picture'].includes(got.units[n.unit].kind));
    const hard = sides.flatMap((r, ri) => r.gaps.map((g, k) => ({ g, run: ri, gap: k })).filter((o) => o.g > HALF && solid(r.items[o.gap]) && solid(r.items[o.gap + 1])));
    const drawn = got.units.map((u, i) => ({ u, i })).filter(({ u }) => u.kind !== 'line' && u.w >= 3 && u.h >= 3 && !u.turned);
    const down = ['start', 'middle', 'end'].flatMap((type) => shared(drawn.map(({ u }) => (type === 'start' ? u.x : type === 'middle' ? u.x + u.w / 2 : u.x + u.w)), win.innerWidth).map((l) => ({ type, at: l.at, nfa: l.nfa, members: l.members.map((m) => drawn[m].i) })));
    lined = { ...aligned(sides), runs: sides, page: down, things: drawn.length, on: new Set(down.flatMap((l) => l.members)).size, steps: stepped(sides),
      spaces: spaces.length, pieces: sizes.length, hard, beat: unit(hard.map((o) => o.g), 0.25), // boxes and pictures are set down exactly: a quarter pixel covers a browser's rounding
      cols: columns(down.filter((l) => l.type === 'start').map((l) => l.at), down.filter((l) => l.type === 'end').map((l) => l.at), drawn.map(({ u }) => ({ x: u.x, w: u.w }))),
      scale: spaces.length ? shared(spaces, Math.max(...spaces), HALF).sort(byAt) : [], type: sizes.length ? shared(sizes, Math.max(...sizes), 0.05).sort(byAt) : [] };
    lined.fine = fine(sizes, lined.type.map((t) => t.at)).map((f) => ({ ...f, members: f.members.map((m) => sized[m].i) }));
    // things built the same way, read on the page as chance groups it, and the copies that are not quite copies
    const drawnAs = new Map(); found.rows.forEach((r) => { if (r.kind === 'text' && r.unit >= 0 && !drawnAs.has(r.unit)) drawnAs.set(r.unit, r); });
    const lookCount = new Map(); for (const r of found.rows) if (r.kind === 'text') lookCount.set(r.look, (lookCount.get(r.look) ?? 0) + 1);
    lined.copies = copies(tree2, got.units, boxOf, (i) => drawnAs.get(i)?.look, (look) => lookCount.get(look) ?? 0); lined.drawnAs = drawnAs;
    gpick = null; spick = null; fpick = null; cpick = null; listLines();
    spaced = runs(tree, got.units).flatMap((run) => belongs(run, got).map((b) => {
      const part = { axis: run.axis, items: run.items.slice(b.from, b.from + b.groups.length), gaps: run.gaps.slice(b.from, b.from + b.groups.length - 1) };
      // a firm claim: a column, judged only on the gaps between groups of one kind. Rows are left as notes: a row
      // is often spread to both edges, and its gaps are then the layout's and say nothing about belonging.
      const unsure = new Set(b.skip); b.groups.forEach((g, k) => { if (k < b.groups.length - 1 && g !== b.groups[k + 1] && !b.sure.has(k)) unsure.add(k); });
      const firm = run.axis === 'y' ? near({ gaps: part.gaps, groups: b.groups, skip: unsure }) : null;
      if (firm && firm.outcome !== 'agree') return { run: part, v: firm, groups: b.groups, how: b.how, tier: 'claim' };
      const v = near({ gaps: part.gaps, groups: b.groups, skip: b.skip });
      return v ? { run: part, v, groups: b.groups, how: b.how, tier: v.outcome === 'agree' ? 'agree' : 'note' } : null;
    })).filter(Boolean);
    // nearly regular: in every row and column, the like things, one attribute at a time
    const kind = kinds(got, win); evens = [];
    // a thing that is turned or slanted has no edge to line up: the box round it is not what is drawn
    const slant = new Map(), turned = (n) => unitsIn(n).some((u) => {
      for (let e = got.els[u].el; e && e !== win.document.body; e = e.parentElement) {
        if (!slant.has(e)) { const t = win.getComputedStyle(e).transform, m = /^matrix\(([^)]+)\)/.exec(t)?.[1].split(',').map(Number); slant.set(e, t.startsWith('matrix3d') || (!!m && (Math.abs(m[1]) > 0.001 || Math.abs(m[2]) > 0.001))); }
        if (slant.get(e)) return true;
      }
      return false;
    });
    for (const run of runs(tree, got.units)) {
      const by = new Map(); run.items.forEach((it, k) => { const key = kind(it); (by.get(key) ?? by.set(key, []).get(key)).push(k); });
      // the edge a whole column has set, whatever the things in it are (a list's bullets against its paragraphs)
      if (run.axis === 'y' && run.items.length >= 4 && !run.items.some(turned)) { const v = regular(run.items.map((it) => boxOf(it).x)); if (v) evens.push({ what: 'edge', axis: 'y', members: run.items, v: { ...v, firm: false } }); }
      for (const [key, at] of by) {
        if (at.length < 4) continue;
        const members = at.map((k) => run.items[k]), boxes = members.map(boxOf), solid = !key.startsWith('t:');
        if (members.some(turned)) continue;
        // bare shapes (ticks, dots, strokes) are often set unevenly on purpose: a slip among them is only worth a look
        const bare = key.startsWith('b:');
        const ask = (what, values, mem = members, least) => { const v = regular(values, least); if (v) evens.push({ what, axis: run.axis, members: mem, v: bare ? { ...v, firm: false } : v }); };
        if (run.axis === 'y') { ask('left', boxes.map((b) => b.x)); if (solid) ask('width', boxes.map((b) => b.w)); }
        else { ask('top', boxes.map((b) => b.y)); if (solid) ask('height', boxes.map((b) => b.h)); }
        // spacing: only where the like things stand next to each other with nothing else between
        let from = 0;
        for (let i = 1; i <= at.length; i++) if (i === at.length || at[i] !== at[i - 1] + 1) {
          // words set side by side differ in width, and when each is centred on a mark (the numbers along a ruler)
          // the space between their letters is not the spacing: text is asked for its gaps in columns only
          if (i - from >= 5 && (solid || run.axis === 'y')) ask('gap', at.slice(from, i - 1).map((k) => Math.round(run.gaps[k])), at.slice(from, i).map((k) => run.items[k]), 5);
          from = i;
        }
      }
    }
    // one slip, said once: the column's edge is left out where the like things in it already say the same
    evens = evens.filter((e) => e.what !== 'edge' || !evens.some((o) => o.what === 'left' && e.v.slips.every((x) => o.v.slips.some((y) => o.members[y.at] === e.members[x.at]))));
    evens.sort((a, b) => Number(b.v.firm) - Number(a.v.firm)); epick = null; marks = bullets(win);
    // boxes and what they hold
    const boxAt = new Map(); got.units.forEach((u, i) => { if (u.kind === 'box') boxAt.set(got.els[i].el, i); });
    boxed = [];
    const inEdge = (k, side) => { const b = k.el.getBoundingClientRect(); return side === 'r' ? b.left + k.el.clientLeft + k.el.clientWidth : b.left + k.el.clientLeft; };
    const cuts = new Map();
    got.units.forEach((u, i) => {
      if (u.kind === 'line' || u.w < 8) return;
      for (const side of ['l', 'r']) {
        if (u.cut[side] < 8) continue;
        const c = [...got.els[i].clips].reverse().find((k) => k.x && Math.abs(inEdge(k, side) - (side === 'r' ? u.x + u.w : u.x)) <= 1);
        if (c) (cuts.get(c.el) ?? cuts.set(c.el, { el: c.el, l: [], r: [] }).get(c.el))[side].push(i);
      }
    });
    for (const rec of cuts.values()) for (const side of ['l', 'r']) {
      if (!rec[side].length) continue;
      const el = rec.el, s = win.getComputedStyle(el), edge = inEdge(rec, side);
      // fine: the edge is the clipping box's own drawn edge, or a drawn box round it ends there; the cut is faded
      // out; it is the window's edge; or it is a line the layout has set, where two or more other blocks begin or end
      let drawnThere = boxAt.has(el);
      for (let a = el.parentElement; a && !drawnThere; a = a.parentElement) if (boxAt.has(a)) { const r = a.getBoundingClientRect(); drawnThere = Math.abs(r.left - edge) <= 2 || Math.abs(r.right - edge) <= 2; }
      if (drawnThere || [s.maskImage, s.webkitMaskImage].some((m) => m && m !== 'none') || edge <= 1 || edge >= got.vw - 1) continue;
      const tally = new Map(); for (const o of got.lay) if (!o.el.contains(el) && !el.contains(o.el)) for (const x of [o.x0, o.x1]) tally.set(Math.round(x), (tally.get(Math.round(x)) ?? 0) + 1);
      let on = 0, close = Infinity; for (const [x, n] of tally) { if (Math.abs(x - edge) <= 1) on += n; else if (n >= 2) close = Math.min(close, Math.abs(x - edge)); }
      if (on >= 2) continue;
      const n = rec[side].length;
      boxed.push({ kind: 'cut', tier: 'note', units: rec[side], side, el, say: `${n === 1 ? 'One thing is' : `${n} things are`} cut off on the ${side === 'r' ? 'right' : 'left'}, at a place where the page draws no edge and no other block begins or ends.${close <= 8 ? ` The nearest line the layout has set is ${Math.round(close)}px away.` : ''}` });
    }
    got.units.forEach((u, i) => {
      if (u.kind !== 'text') return;
      const el = got.els[i].el, st = win.getComputedStyle(el);
      const c = [...got.els[i].clips].reverse().find((k) => k.y), over = c && win.getComputedStyle(c.el).overflowY;
      if (u.cut.b > 2 && u.h >= 8 && (over === 'hidden' || over === 'clip')) {
        const lh = parseFloat(st.lineHeight) || parseFloat(st.fontSize) * 1.2, part = u.cut.b % lh;
        if (part > 2 && part < lh - 2) boxed.push({ kind: 'sliced', tier: 'note', units: [i], say: 'The box this text is in ends part of the way through a line.' });
      }
      let b = el, flow = true;
      while (b && !boxAt.has(b)) { const p = win.getComputedStyle(b).position; if (p === 'absolute' || p === 'fixed') flow = false; b = b.parentElement; }
      if (!b || !flow) return;
      const bx = got.units[boxAt.get(b)];
      // sideways, a line's box is its letters. Up and down it is the line's height, which is often taller than a
      // small box whose letters still fit, so only more than half a line counts there
      const lh2 = parseFloat(st.lineHeight) || parseFloat(st.fontSize) * 1.2, across = Math.max(bx.x - u.x, u.x + u.w - bx.x - bx.w), down = Math.max(bx.y - u.y, u.y + u.h - bx.y - bx.h);
      // text that lies mostly outside its box was never in it to the eye (a row laid out past a collapsed parent)
      const ix = Math.min(u.x + u.w, bx.x + bx.w) - Math.max(u.x, bx.x), iy = Math.min(u.y + u.h, bx.y + bx.h) - Math.max(u.y, bx.y);
      if (ix <= 0 || iy <= 0 || ix * iy < u.w * u.h * 0.5) return;
      if (across > 2 || down > lh2 * 0.6) boxed.push({ kind: 'spill', tier: 'claim', units: [i], box: boxAt.get(b), say: `This text runs ${Math.round(Math.max(across, down))}px past the box it is in.` });
    });
    boxed.sort((a, b) => Number(b.tier === 'claim') - Number(a.tier === 'claim')); hpick = null;
    shouts = accents(got, win); tops = loudest(got, win); lpick = null; ended = null;
    // the words are only fetched here if they were read before: nothing is spent by looking at a page
    screenful = firstScreen(got, win); await ask('kept');
    // A second look six seconds on. A tile that cycles through its own contents is not a page at rest, and a
    // finding read off it is about one frame. A finding is left out, and counted, when a thing it rests on has
    // gone, or is no longer where it was or the size it was. A clock ticking inside its own box changes nothing.
    if (spaced.some((s) => s.tier !== 'agree') || evens.length || boxed.length) {
      $('.tally').textContent = 'Looking once more, to leave out anything that is still changing.';
      const before = win.scrollY; await new Promise((f) => setTimeout(f, 6000));
      let shifted = false;
      const rests = (n) => {
        if (win.scrollY !== before || !unitsIn(n).every((u) => got.els[u].el.isConnected)) return false;
        const now = nowOf(n), was = boxOf(n);
        if (['x', 'y', 'w', 'h'].every((d) => Math.abs(now[d] - was[d]) <= 2)) return true;
        shifted = true; return false;
      };
      const kept = spaced.filter((s) => s.tier === 'agree' || [s.v.between, s.v.inside].every((k) => [s.run.items[k], s.run.items[k + 1]].every((n) => rests(n) && !turned(n))));
      const firmly = evens.filter((e) => e.members.every(rests)), holding = boxed.filter((h) => h.units.every((i) => rests(leaf(i))));
      // things had not finished settling when the page was read (a late picture pushes everything down): read again
      if (shifted && attempt < 2) return again(attempt + 1);
      moved = spaced.length - kept.length + evens.length - firmly.length + boxed.length - holding.length; spaced = kept; evens = firmly; boxed = holding;
    } else moved = 0;
    listEven(); listHeld(); listLoud();
    // each reading's button says how many firm findings it has, so a person knows where to look first
    const firmIn = { alike: found.findings.filter((f) => f.firm).length, near: spaced.filter((s) => s.tier === 'claim').length, even: evens.filter((e) => e.v.firm).length, held: boxed.filter((h) => h.tier === 'claim').length, loud: shouts.length };
    for (const b of root.querySelectorAll('[data-mode]')) { const n = firmIn[b.dataset.mode]; b.dataset.name ??= b.textContent; b.textContent = n ? `${b.dataset.name} · ${n}` : b.dataset.name; }
    // How far a grouping agrees with the page's own structure: of its groups of two or more things, how many are
    // exactly the things inside one element of the page, so that whoever built the page wrapped them together too.
    // A weak judge (a page can be built any way), but it is not ours and it is the same for both groupings.
    const fits = (t) => {
      const els = got.els.map((e) => e.el), drawn = got.units.map((u) => u.kind !== 'line'); let groups = 0, exact = 0;
      const walk = (n) => {
        if (n.type !== 'unit') { const us = unitsIn(n); if (us.length >= 2) { groups++; let top = els[us[0]]; for (const i of us) while (top && !top.contains(els[i])) top = top.parentElement; let inside = 0; if (top) els.forEach((e, i) => { if (drawn[i] && top.contains(e)) inside++; }); if (inside === us.length) exact++; } }
        (n.children ?? []).forEach(walk);
      };
      walk(t); return { groups, exact };
    };
    // Drawn together against built together (section 21.14). The page's code nests its things into elements; the
    // eye nests them into groups; both are trees over the same things. Two trees agree where every group and every
    // element are either one inside the other or apart. They disagree where a group and an element cross: each
    // holds some of the other's things and some that are not. A crossing is the eye pairing a thing with a
    // neighbour the page built it apart from, while the things it was built with are grouped elsewhere.
    const crossings = (t) => {
      const els = got.els.map((e) => e.el), drawn = got.units.map((u) => u.kind !== 'line'), groups = [];
      // Only the closest groups are asked: single things standing side by side or one under another, with no
      // group inside them. A whole section crossing a wrapper says how the page is built (a fixed bar, a hidden
      // link), not what the eye mistakes.
      const walk = (n, sure) => { const h = n.type === 'box' ? n.how : n; if (n.type !== 'unit' && n.type !== 'box' && n.type !== 'pile' && (n.children ?? []).every((c) => c.type === 'unit')) { const us = unitsIn(n); if (us.length >= 2) groups.push({ n, us: new Set(us), sure }); } (n.children ?? []).forEach((c) => walk(c, h?.sure ?? null)); };
      walk(t, null);
      const held = new Map(); // each element that holds two or more drawn things, with which
      els.forEach((e, i) => { if (!drawn[i]) return; for (let a = e.parentElement; a && a !== win.document.body; a = a.parentElement) (held.get(a) ?? held.set(a, new Set()).get(a)).add(i); });
      const out = [];
      for (const g of groups) {
        let best = null;
        for (const [el, us] of held) {
          if (us.size < 2) continue;
          let both = 0; for (const i of g.us) if (us.has(i)) both++;
          if (!both || both === g.us.size || both === us.size) continue; // one inside the other, or apart
          if (!best || us.size < best.us.size) best = { el, us }; // the smallest element it crosses
        }
        if (best) out.push({ node: g.n, sure: g.sure, el: best.el, inside: [...g.us].filter((i) => best.us.has(i)), outside: [...g.us].filter((i) => !best.us.has(i)), rest: [...best.us].filter((i) => !g.us.has(i)) });
      }
      return out;
    };
    crossed = crossings(tree2); xpick = null; listNear();
    window.__seen = { got, tree, fits: { ratio: fits(tree), chance: fits(tree2) }, crossed: crossed.map((c) => ({ sure: c.sure, inside: c.inside.length, outside: c.outside.length, rest: c.rest.length, tag: c.el.localName, text: words(c.node), with: c.rest.slice(0, 3).map((i) => (got.els[i].el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24) || got.units[i].kind) })), found, spaced, words, moved, lined: { page: lined.page, strays: lined.strays.map((s) => ({ ...s, line: { at: s.line.at, members: s.line.members.length }, of: lined.runs[s.run].boxes.length, axis: lined.runs[s.run].axis, text: words(lined.runs[s.run].items[s.item]) })), things: lined.things, on: lined.on, copies: { sets: lined.copies.sets.map((x) => x.nodes.length), strays: lined.copies.strays.map(({ at, ...c }) => ({ ...c, text: words(lined.copies.sets[c.set].nodes[c.copy]) })) }, fine: lined.fine.map((f) => ({ value: f.value, near: f.near, by: f.by, grain: f.grain, pieces: f.members.length, text: found.rows[f.members[0]].text })), beat: lined.beat && { ...lined.beat, off: lined.beat.off.map((i) => lined.hard[i].g) }, cols: lined.cols, scale: lined.scale.map((s) => [Math.round(s.at * 10) / 10, s.members.length]), type: lined.type.map((s) => [s.at, s.members.length]), steps: lined.steps.strays.map((s) => ({ by: s.by, at: s.step.at, keep: s.step.members.length, of: lined.runs[s.run].gaps.length, saved: s.saved, nfa: s.nfa })) }, evens, marks: marks.map(({ el, li, ...k }) => ({ ...k, first: li.textContent.trim().slice(0, 40) })), held: boxed, loud: shouts.map((s) => ({ tier: 'claim', kind: 'accent', say: `${s.share}% of ${s.letters} letters in the accent: ${words(leaf(s.unit))}` })), tops: tops.map((t) => `${words(leaf(t.unit))} (${t.size}px/${t.weight})`), said, meant, screenful, pictures: overs };
    const rank = { claim: 0, note: 1, agree: 2 }; spaced.sort((a, b) => rank[a.tier] - rank[b.tier] || a.v.r - b.v.r); npick = null; listNear();
    const count = (k) => got.units.filter((u) => u.kind === k).length;
    $('.tally').textContent = `${count('text')} blocks of text, ${count('picture')} pictures, ${count('box')} drawn boxes and ${count('line')} lines, read at ${win.innerWidth} wide${pressed ? `, ${pressed}` : ''}.${settled ? '' : ' The page was still moving after 8 seconds, so it was read as it stood.'}`;
    steps(); draw();
  };
  const arrive = () => new Promise((done) => {
    const ready = set.ready ?? {};
    if (!ready.press && !ready.until) return setTimeout(done, 1200);
    let n = 0, pressed = false;
    const t = setInterval(() => {
      const doc = frame.contentDocument; if (!doc?.body) return;
      if (ready.press && !pressed) { const b = [...doc.querySelectorAll('a, button')].find((e) => e.textContent.trim() === ready.press); if (b) { b.click(); pressed = true; } }
      const e = ready.until && doc.querySelector(ready.until), r = e?.getBoundingClientRect();
      const there = r?.width ? e.contains(doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) : false;
      if ((ready.until ? there : pressed) || ++n > 80) { clearInterval(t); setTimeout(done, 1500); }
    }, 150);
  });
  const use = (on) => { held = !!on; layer.classList.toggle('using', held); };
  const key = (e, down) => { if (e.code === 'Space') { e.preventDefault(); use(down); } };
  let wait = 0;
  const soon = () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(draw); };

  frame.addEventListener('load', () => {
    const win = frame.contentWindow, doc = win?.document; if (!doc) return;
    doc.addEventListener('scroll', soon, { capture: true, passive: true });
    win.addEventListener('keydown', (e) => key(e, true)); win.addEventListener('keyup', (e) => key(e, false));
    arrive().then(again);
  });
  // the wheel turns whatever scrolls under the pointer: many sites scroll a box of their own, not the window
  layer.addEventListener('wheel', (e) => {
    e.preventDefault();
    const win = frame.contentWindow, doc = win?.document; if (!doc) return;
    const r = frame.getBoundingClientRect(), s = r.width / frame.offsetWidth;
    for (let t = doc.elementFromPoint((e.clientX - r.left) / s, (e.clientY - r.top) / s); t && t !== doc.documentElement; t = t.parentElement) {
      if (t.scrollHeight > t.clientHeight + 1 && /(auto|scroll)/.test(win.getComputedStyle(t).overflowY)) return t.scrollBy(e.deltaX, e.deltaY);
    }
    win.scrollBy(e.deltaX, e.deltaY);
  }, { passive: false });
  layer.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
    // the smallest outlined part under the pointer
    const hit = shown.filter((s) => !s.leaf && x >= s.r.x && x <= s.r.x + s.r.w && y >= s.r.y && y <= s.r.y + s.r.h).sort((a, b) => a.r.w * a.r.h - b.r.w * b.r.h)[0]?.n ?? null;
    if (hit === over) return;
    over = hit;
    $('.now').innerHTML = over ? `<b>${NAME[over.type]}</b><span>${esc(HOW[over.type](over))}</span>` : '<b>Point at a part</b><span>to see why the engine took it as one thing.</span>';
    draw();
  });
  layer.addEventListener('pointerleave', () => { over = null; draw(); });
  $('.side').addEventListener('click', (e) => {
    const l = e.target.closest('[data-level]'), u = e.target.closest('[data-units]'), m = e.target.closest('[data-mode]'), f = e.target.closest('[data-find]');
    const nr = e.target.closest('[data-near]'), ev = e.target.closest('[data-even]'), hd = e.target.closest('[data-held]'), ld = e.target.closest('[data-loud]');
    if (e.target.closest('[data-read]')) { e.target.closest('[data-read]').textContent = 'Reading…'; return ask().then(() => { listLoud(); draw(); }); }
    if (e.target.closest('[data-meant]') && meant) { got.els[meant.main].el.scrollIntoView({ block: 'center', behavior: 'smooth' }); lpick = null; return draw(); }
    if (ld) {
      lpick = lpick === Number(ld.dataset.loud) ? null : Number(ld.dataset.loud); listLoud();
      if (lpick !== null) got.els[shouts[lpick].unit].el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return draw();
    }
    if (hd) {
      hpick = hpick === Number(hd.dataset.held) ? null : Number(hd.dataset.held); listHeld();
      if (hpick !== null) got.els[boxed[hpick].units[0]].el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
      return draw();
    }
    if (ev) {
      epick = epick === Number(ev.dataset.even) ? null : Number(ev.dataset.even); listEven();
      if (epick !== null) { const x = evens[epick], m = x.members[x.v.slips[0].at]; got.els[unitsIn(m)[0]].el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return draw();
    }
    const st = e.target.closest('[data-stray]'), sp = e.target.closest('[data-step]'), fn = e.target.closest('[data-fine]'), cp = e.target.closest('[data-copy]');
    if (cp) {
      cpick = cpick === Number(cp.dataset.copy) ? null : Number(cp.dataset.copy); gpick = null; spick = null; fpick = null; listLines();
      if (cpick !== null) { const c = lined.copies.strays[cpick]; got.els[unitsIn(lined.copies.sets[c.set].nodes[c.copy])[0]].el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return draw();
    }
    if (fn) {
      fpick = fpick === Number(fn.dataset.fine) ? null : Number(fn.dataset.fine); gpick = null; spick = null; listLines();
      if (fpick !== null) found.els[lined.fine[fpick].members[0]].el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return draw();
    }
    if (sp) {
      spick = spick === Number(sp.dataset.step) ? null : Number(sp.dataset.step); gpick = null; fpick = null; listLines();
      if (spick !== null) { const s = lined.steps.strays[spick]; got.els[unitsIn(lined.runs[s.run].items[s.gap])[0]].el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return draw();
    }
    if (st) {
      gpick = gpick === Number(st.dataset.stray) ? null : Number(st.dataset.stray); spick = null; fpick = null; listLines();
      if (gpick !== null) { const s = lined.strays[gpick]; got.els[unitsIn(lined.runs[s.run].items[s.item])[0]].el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return draw();
    }
    if (e.target.closest('[data-chance]')) { chance = !chance; flat = levels(chance ? tree2 : tree); over = null; steps(); return draw(); }
    const xc = e.target.closest('[data-cross]');
    if (xc) {
      xpick = xpick === Number(xc.dataset.cross) ? null : Number(xc.dataset.cross); npick = null; listNear();
      if (xpick !== null) got.els[unitsIn(crossed[xpick].node)[0]].el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return draw();
    }
    if (e.target.closest('[data-agree]')) { agreeing = !agreeing; listNear(); return draw(); }
    if (nr) {
      npick = npick === Number(nr.dataset.near) ? null : Number(nr.dataset.near); listNear();
      if (npick !== null) { const s = spaced[npick], u0 = unitsIn(s.run.items[s.v.between])[0]; got.els[u0].el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return draw();
    }
    if (m) {
      mode = m.dataset.mode;
      for (const b of root.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
      $('.pane.alike').hidden = mode !== 'alike'; $('.pane.groups').hidden = mode !== 'groups'; $('.pane.near').hidden = mode !== 'near'; $('.pane.even').hidden = mode !== 'even'; $('.pane.held').hidden = mode !== 'held'; $('.pane.loud').hidden = mode !== 'loud'; $('.pane.last').hidden = mode !== 'end'; $('.pane.lines').hidden = mode !== 'lines';
      if (mode === 'end') { seen.innerHTML = ''; return void showEnd(); }
      return draw();
    }
    if (f && found) {
      pick = pick === Number(f.dataset.find) ? null : Number(f.dataset.find); list();
      if (pick !== null) found.els[found.findings[pick].odd[0]].el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return draw();
    }
    if (l) level = Number(l.dataset.level); else if (u) units = !units; else return;
    steps(); draw();
  });
  $('.again').addEventListener('click', again);
  window.addEventListener('keydown', (e) => key(e, true)); window.addEventListener('keyup', (e) => key(e, false));
  window.addEventListener('blur', () => use(false));
  new ResizeObserver(() => { fit(); soon(); }).observe(view);
  fit();
  if (screen) frame.src = screen.path;
}
