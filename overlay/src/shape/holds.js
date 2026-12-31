// What a component does when things change, read as one test (docs/briefs/shape-engine.md, section 21: "what must
// survive a change of width or text size, as one test"; "a component as its kind, its free choices, its relations and
// its answers to change"). Runs in the page, on its own elements; change.js compares two whole readings, this file
// asks each component in turn.
//
// A designer checking a component does not read a page at one width. They push on it: a phone, the larger text a
// reader may have set, and the content that will really arrive (a name twice as long, a list with nothing in it, one
// item, many, a value that is missing). Then they look at it and say what held and what broke. This file does the
// same, with the rule Break it learned (docs/journey.md, 2026-11-15/16): only what can change is stretched. Fixed copy
// typed once into a one-off component never meets longer words; it meets the narrow window and the larger text.
//
//   changesOf(win, { window, narrow, text, reading, most, said }) → {
//     width, narrow, text, components: [{ name, copies, words, list, data: [part], tried: [condition], holds:
//     [condition], breaks: [{ cond, kind, part, other, words, box, copies, of }] }], breaks, times, skipped }
//     `window` is the function that sets the browser's width and text size, which a page cannot do to itself
//     (run.js `lend`: `__plumberWindow`); without it only content is tried. The live elements stay on
//     `win.__plumberHolds` for `showChange`.
//   showChange(win, i)     puts break i's condition back on the page, scrolls to it and rings it; → its box, or null
//   clearChange(win)       takes the condition and the ring off again
//   holdsLines(result)     the reading as lines a person reads, one component a line
//
// What counts as broken is what a person would see as broken, never a measurement: words that run into other words,
// words cut off by their box, words that run out of their box or off the screen, a part pushed out of sight, a number
// or a date broken over two lines, a label broken mid-word, a column of one word a line, a button's words wrapped
// onto two lines, a component running off the screen, one card taller than the screen, a pill that shrinks to a
// sliver when its words are gone, a list that leaves its heading over nothing or an empty box, one item stretched
// across a whole row, a box that hides most of many items with no way to scroll, a page that crashes. Each is new
// under its condition: what was already so before the change is not the change's news. An ellipsis or a line clamp is
// the design saying "this may not fit", and a part a narrow layout hides on purpose (display none) is not lost.
//
// *Ours:* what can change (the words that differ between a component's own copies, and numbers, prices, dates and
// times; never the labels of controls: tabs, menu items, nav links, segments, which an author types); "twice as long"
// (the words written twice, or the longest word doubled); "many" as three times the copies, at least twelve, at most
// thirty; "one item stretched" as twice its width and 400px or more; "taller than the screen" for a copy that was
// under three quarters of it.

import { componentAt } from './layouts.js';
import { componentFacts, componentName, isNumber, isPrice, isDate, isTime, isDelta } from './names.js';
import { survey } from './survey.js';
import { contextOf, plural as namePlural } from './names.js';

const OURS = '.__shape__, .__holds__';
const STAMP = 'data-plumb-source';
const CONTROL_NAMES = /^(Nav item|Nav link|Tabs?|Segmented control|Toolbar|Footer link|Breadcrumbs|Segment|Header|Nav bar|Nav|Sidebar|Footer)$/;
const PRESS = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], summary';
const px = (v) => parseFloat(v) || 0;
const wordsOf = (t) => (t ?? '').trim().split(/\s+/).filter(Boolean);
const clean = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
const wait = (win, ms) => new Promise((done) => win.setTimeout(done, ms));
const lower = (name) => (name ?? '').replace(/, .*$/, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
const cut = (t, n = 28) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

// ── reading one element ─────────────────────────────────────────────────────

const css = (el) => el.ownerDocument.defaultView.getComputedStyle(el);
// a box that paints something a person sees: a fill unlike what is behind it, a border set with a style and a colour
// that shows, a shadow of a colour that shows, or a picture (found by looking: Framer's text frames carry borders and
// fills that draw nothing, and an emptied title was called a box gone flat)
const alpha = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c ?? ''); return m ? parseFloat(m[1].split(/[,/]/)[3] ?? 1) : (c && c !== 'transparent' ? 1 : 0); };
const behind = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const b = css(e).backgroundColor; if (alpha(b) > 0.5) return b; } return 'rgb(255, 255, 255)'; };
const drawn = (el) => {
  const cs = css(el), a = alpha(cs.backgroundColor);
  const fill = a > 0.05 && cs.backgroundColor.replace(/\s/g, '') !== behind(el).replace(/\s/g, '');
  const side = (s) => px(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== 'none' && cs[`border${s}Style`] !== 'hidden' && alpha(cs[`border${s}Color`]) > 0.05;
  const shadow = cs.boxShadow !== 'none' && /rgba?\(/.test(cs.boxShadow) && [...cs.boxShadow.matchAll(/rgba?\([^)]+\)/g)].some((m) => alpha(m[0]) > 0.05);
  // a gradient clipped to the letters is their ink, not a box (Framer's gradient titles)
  const picture = /url\(|gradient/.test(cs.backgroundImage) && !/text/.test(`${cs.backgroundClip} ${cs.webkitBackgroundClip}`);
  return fill || ['Left', 'Right', 'Top', 'Bottom'].some(side) || shadow || picture;
};
// a letter or digit set on its own among others set the same way (a heading set letter by letter, a rolling figure's
// reels): a piece of a drawing, not words of their own
const glyph = (el) => { const t = (el.textContent ?? '').trim(), p = el.parentElement; return t.length === 1 && !!p && p.children.length >= 2 && [...p.children].every((c) => (c.textContent ?? '').trim().length <= 1); };
const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
const textOf = (el) => clean(ownText(el).map((n) => n.data).join(' '));
const visible = (el) => el.isConnected && (el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : el.getClientRects().length > 0);
const faded = (el) => { let o = 1; for (let a = el; a && a.nodeType === 1; a = a.parentElement) o *= px(css(a).opacity) || (css(a).opacity === '0' ? 0 : 1); return o < 0.98; };
const pinned = (el) => { for (let a = el; a && a.nodeType === 1; a = a.parentElement) if (/fixed|sticky/.test(css(a).position)) return a; return null; };
const scrollerX = (el) => { for (let a = el.parentElement; a && a !== el.ownerDocument.body; a = a.parentElement) if (/auto|scroll/.test(css(a).overflowX)) return a; return null; };
const clipX = (el) => { for (let a = el.parentElement; a && a !== el.ownerDocument.body; a = a.parentElement) if (/hidden|clip/.test(css(a).overflowX)) return a; return null; };
// cut on purpose: an ellipsis, a line clamp, or a box that fades its edge out with a mask (a row of tags that runs
// under a fade)
const masked = (el, box) => { for (let a = el; a && a.nodeType === 1; a = a.parentElement) { const cs = css(a); if ((cs.maskImage && cs.maskImage !== 'none') || (cs.webkitMaskImage && cs.webkitMaskImage !== 'none')) return true; if (a === box) break; } return false; };
// text-overflow draws its "…" only for words in the line of the box that asks: a flex or grid box chops them instead
const dots = (e) => css(e).textOverflow === 'ellipsis' && !/flex|grid/.test(css(e).display);
const designedCut = (el, box) => [el, box].some((e) => e && (dots(e) || (css(e).webkitLineClamp && css(e).webkitLineClamp !== 'none'))) || (!!box && masked(el, box));

// the text-holding elements under a root a person reads: shown, with words of their own, not ours, not in a picture
function leavesIn(root, most = 240) {
  const out = [], doc = root.ownerDocument, walk = doc.createTreeWalker(root, 4);
  const seen = new Set();
  for (let n = walk.nextNode(); n && out.length < most; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!el || seen.has(el) || !n.data.trim()) continue;
    seen.add(el);
    if (el.closest(`${OURS}, script, style, noscript, svg, template, textarea, option`)) continue;
    if (!visible(el)) continue;
    const b = el.getBoundingClientRect(); if (css(el).display !== 'inline' && (b.width < 4 || b.height < 4)) continue; // words for screen readers only
    if (px(css(el).fontSize) < 6) continue; // letters too small to read are a drawing (a picture made of characters), not words
    out.push(el);
  }
  return out;
}

// where an element's own words are drawn: their box, and how many lines they take
function inked(el) {
  const doc = el.ownerDocument, rects = [];
  for (const n of ownText(el)) { const r = doc.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 0.5 && q.height > 0.5) rects.push(q); }
  if (!rects.length) return null;
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const q of rects) { l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); }
  const tops = rects.map((q) => [q.top, q.height]).sort((x, y) => x[0] - y[0]);
  let lines = 0, last = -Infinity;
  for (const [top, h] of tops) if (top > last + h * 0.5) { lines++; last = top; }
  return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t, lines, rects };
}

// ── what is broken now, inside one component ────────────────────────────────

// Everything a person would call broken among `leaves`, and each leaf's lines: { found: Map(key → break), lines:
// Map(el → { lines, words }), touching: Set(pair key) }. A key names the kind and the elements, so the same break
// read before and after a change is one break.
function measure(win, leaves, roots, strips = new Set()) {
  const inStrip = (el) => [...strips].some((x) => x.contains(el));
  const W = win.innerWidth, H = win.innerHeight, found = new Map(), lines = new Map(), touching = new Set(), boxes = [];
  const idx = new Map(leaves.map((e, k) => [e, k]));
  const key = (kind, a, b) => `${kind}|${idx.get(a) ?? 'x'}|${b ? idx.get(b) ?? 'r' : ''}`;
  const moving = new Set(win.document.getAnimations?.().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).map((a) => a.effect?.target).filter(Boolean) ?? []);
  const isMoving = (el) => [...moving].some((m) => m.contains?.(el));
  for (const el of leaves) {
    if (!el.isConnected || !visible(el) || !textOf(el) || glyph(el)) continue;
    const w = inked(el);
    if (!w) { lines.set(el, { lines: 0, words: 0, gone: true }); continue; }
    lines.set(el, { lines: w.lines, words: wordsOf(textOf(el)).length, width: w.width });
    if (isMoving(el) || (strips.size && inStrip(el))) continue; // moving, or in a box things slide through on purpose
    if (designedCut(el, el.parentElement)) continue; // ended in an ellipsis or clamped: the design says it may not fit
    const pin = pinned(el);
    // off the screen altogether: a drawer kept off-canvas is pinned or moved there on purpose; anything else that
    // was on the screen and is now wholly off it is a part pushed out of sight
    if (w.right <= 0 || w.left >= W) { const box = clipX(el); if (!pin && !inStrip(el) && !strips.has(box) && !scrollerX(el)) found.set(key('lost', el), { kind: 'lost', el, rect: w, how: 'screen', box }); continue; }
    // cut: a box up the chain hides what overflows, and these words go past its edge (wholly past it: lost)
    let clip = null;
    for (let a = el; a && a !== win.document.documentElement; a = a.parentElement) {
      const cs = css(a), r = a.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) { clip = 'sr'; break; }
      const hx = /hidden|clip/.test(cs.overflowX), hy = /hidden|clip/.test(cs.overflowY);
      if (hx && (w.right > r.right + 1 || w.left < r.left - 1)) { clip = { box: a, axis: 'x', whole: w.left >= r.right - 1 || w.right <= r.left + 1 }; break; }
      if (hy && w.bottom > r.bottom + 1.5) { clip = { box: a, axis: 'y', whole: w.top >= r.bottom - 1 }; break; }
      if (/auto|scroll/.test(cs.overflowX) || /auto|scroll/.test(cs.overflowY)) break; // a box that scrolls lets a person reach it
    }
    if (clip === 'sr' || (clip && textOf(el).length === 1)) continue; // a lone glyph cut by its box is a reel or a letter on the move (a rolling figure), not words cut off
    if (clip && clip.whole && strips.has(clip.box)) continue; // a row that already ran past its edge before: a strip, on purpose
    if (clip && !designedCut(el, clip.box)) { found.set(key(clip.whole ? 'lost' : 'cut', el), { kind: clip.whole ? 'lost' : 'cut', el, rect: w, axis: clip.axis, box: clip.box }); continue; }
    boxes.push({ el, w, pin });
    // off the screen's edge, where nothing scrolls to it
    if ((w.right > W + 1 || w.left < -1) && !scrollerX(el) && !pin) { found.set(key('spill', el), { kind: 'spill', el, rect: w, edge: 'screen', by: Math.round(Math.max(w.right - W, -w.left)) }); continue; }
    // out of the nearest box drawn round the words
    for (let a = el.parentElement, k = 0; a && a !== win.document.body && k < 6; a = a.parentElement, k++) {
      if (!drawn(a)) continue;
      const r = a.getBoundingClientRect(), by = Math.max(w.right - r.right, r.left - w.left, w.bottom - r.bottom, r.top - w.top);
      if (by > 1.5) found.set(key('spill', el), { kind: 'spill', el, rect: w, edge: a, by: Math.round(by) });
      break;
    }
  }
  // words that run into other words (a pair, said once)
  boxes.sort((a, b) => a.w.top - b.w.top);
  for (let i = 0; i < boxes.length; i++) {
    const A = boxes[i];
    for (let j = i + 1; j < boxes.length && boxes[j].w.top < A.w.bottom + 3; j++) {
      const B = boxes[j];
      if (A.el.contains(B.el) || B.el.contains(A.el) || A.pin !== B.pin) continue;
      // line by line: two runs of words in one paragraph, wrapped, have boxes that cross while their lines do not
      let x = -Infinity, y = -Infinity;
      for (const p of A.w.rects) for (const q of B.w.rects) {
        const qx = Math.min(p.right, q.right) - Math.max(p.left, q.left), qy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (Math.min(qx, qy) > Math.min(x, y)) { x = qx; y = qy; }
      }
      if (x > -3 && y > -3) touching.add(`${idx.get(A.el)}|${idx.get(B.el)}`);
      if (x > 2 && y > 2 && !faded(A.el) && !faded(B.el)) found.set(key('overlap', A.el, B.el), { kind: 'overlap', el: A.el, other: B.el, rect: union(A.w, B.w) });
    }
  }
  // the component itself: off the screen, or one copy taller than the screen
  for (const root of roots) {
    if (!root.isConnected || !visible(root)) continue;
    const r = root.getBoundingClientRect();
    const held = clipX(root); // inside a box that hides what runs past it (a carousel's track): a slide waiting its turn
    if (r.right > W + 1 && r.left < W && !scrollerX(root) && !pinned(root) && (!held || held === win.document.body)) found.set(`offscreen|${roots.indexOf(root)}|`, { kind: 'offscreen', el: root, rect: r, by: Math.round(r.right - W) });
    found.set(`@height|${roots.indexOf(root)}|`, { kind: '@height', el: root, h: r.height, w: r.width, H, n: roots.length });
  }
  return { found, lines, touching };
}
const union = (a, b) => { const l = Math.min(a.left, b.left), t = Math.min(a.top, b.top), r = Math.max(a.right, b.right), bo = Math.max(a.bottom, b.bottom); return { left: l, top: t, right: r, bottom: bo, width: r - l, height: bo - t }; };

// What is new in `now` against `was`: the breaks that were not there, the copy that became taller than the screen,
// and the words whose lines broke wrongly. `stressed`: the leaf whose content was changed (its own wrapping onto more
// lines is the answer to longer words, not a break).
function fresh(was, now, leaves, { stressed = null, page = false } = {}) {
  const out = [], broken = new Set([...was.found.values()].filter((b) => b.kind !== '@height' && b.kind !== 'overlap').map((b) => b.el));
  for (const [k, b] of now.found) {
    if (b.kind === '@height') {
      const before = was.found.get(k);
      if (before && b.n > 1 && b.h > b.H && before.h < 0.75 * before.H && before.h > 0) out.push({ kind: 'tall', el: b.el, rect: b.el.getBoundingClientRect(), h: Math.round(b.h), H: b.H });
      continue;
    }
    if (was.found.has(k) || (b.kind !== 'overlap' && broken.has(b.el))) continue;
    if (b.kind === 'overlap') { const p = `${leaves.indexOf(b.el)}|${leaves.indexOf(b.other)}`; if (was.touching.has(p)) continue; } // touching already: a hair of relayout tips it
    if (b.kind === 'spill' && b.edge !== 'screen') { const old = [...was.found.values()].find((x) => x.el === b.el && x.kind === 'spill'); if (old) continue; }
    out.push(b);
  }
  for (const [el, n] of now.lines) {
    const o = was.lines.get(el); if (!o) continue;
    const t = textOf(el), w = wordsOf(t).length;
    if (n.gone && !o.gone && el !== stressed && !broken.has(el) && !now.found.has(`lost|${leaves.indexOf(el)}|`)) { out.push({ kind: 'lost', el, rect: el.getBoundingClientRect(), how: 'squeezed' }); continue; }
    if (n.gone || el === stressed) { if (el === stressed && n.lines >= 4 && w >= 4 && w / n.lines <= 1.25) out.push({ kind: 'tower', el, rect: inked(el), lines: n.lines }); continue; }
    if (n.lines <= o.lines || broken.has(el) || [...now.found.values()].some((b) => b.el === el && b.kind !== '@height')) continue; // its words already go past an edge: that is the news
    const number = isNumber(t) || isPrice(t) || isDate(t) || isTime(t);
    if (number && o.lines === 1 && n.lines >= 2 && w <= 4) out.push({ kind: 'split', el, rect: inked(el) });
    else if (page && w === 1 && t.length >= 3 && o.lines === 1) out.push({ kind: 'midword', el, rect: inked(el) });
    else if (w >= 4 && n.lines >= 4 && w / n.lines <= 1.25) out.push({ kind: 'tower', el, rect: inked(el), lines: n.lines });
    else if (o.lines === 1 && w <= 4 && el.closest(PRESS) && pressBox(el)) out.push({ kind: 'wrap', el, rect: inked(el), lines: n.lines });
  }
  return out;
}
// a control drawn as a box (a button, a tab, a badge you press): its words wrapping read as broken; a text link in a
// sentence wrapping does not
const pressBox = (el) => { const p = el.closest(PRESS); for (let a = el; a; a = a.parentElement) { if (drawn(a)) return true; if (a === p) break; } return false; };

// ── the components the page draws ───────────────────────────────────────────

const LANDMARK = 'header, nav, aside, footer, [role="banner"], [role="navigation"], [role="contentinfo"], [role="complementary"]';
function componentsOn(win, ctx, most) {
  const doc = win.document, all = leavesIn(doc.body, 1500), claimed = new Set(), out = [], byRoot = new Map();
  const add = (root, copies) => {
    if (!root || byRoot.has(root) || out.length >= most) return;
    copies = [...new Set([root, ...copies])].filter((c) => c.isConnected);
    const facts = componentFacts(win, root, copies.length, ctx), named = componentName(facts, ctx);
    const comp = { root, copies, name: named.name, because: named.because, parts: facts.parts ?? [], facts };
    // where each copy is among the elements drawn from its line, to find it again when React draws it anew
    const all = (e) => (e.hasAttribute(STAMP) ? [...doc.querySelectorAll(`[${STAMP}="${CSS.escape(e.getAttribute(STAMP))}"]`)] : []);
    comp.nth = copies.map((e) => all(e).indexOf(e));
    byRoot.set(root, comp); out.push(comp);
    // a component drawn more than once claims every word in its copies; one drawn once (a panel, a region) only the
    // word that found it, so the components inside it are found too
    if (copies.length > 1) for (const c of copies) for (const l of leavesIn(c)) claimed.add(l);
  };
  for (const leaf of all) {
    if (claimed.has(leaf) || out.length >= most) continue;
    let c = null; try { c = componentAt(win, leaf); } catch { c = null; }
    if (!c) continue;
    if (byRoot.has(c.root)) { claimed.add(leaf); continue; }
    add(c.root, (c.copies ?? []).map((t) => t.root)); claimed.add(leaf);
  }
  // a list inside a component drawn many times (a card's tags): siblings drawn from one line, inside its first copy
  for (const c of [...out]) {
    if (c.copies.length < 2) continue;
    const groups = new Map();
    for (const e of c.copies[0].querySelectorAll(`[${STAMP}]`)) { if (!visible(e)) continue; const k = e.parentElement; const g = groups.get(k) ?? groups.set(k, new Map()).get(k), s = e.getAttribute(STAMP); (g.get(s) ?? g.set(s, []).get(s)).push(e); }
    for (const g of groups.values()) for (const els of g.values()) if (els.length >= 2 && new Set(els.map((e) => clean(e.textContent))).size > 1 && els.every((e) => leavesIn(e).length >= 1)) add(els[0], els);
  }
  for (const el of doc.querySelectorAll(LANDMARK)) {
    if (el.closest(OURS) || !visible(el) || out.some((o) => o.copies.length === 1 && o.root.matches(LANDMARK) && o.root.contains(el))) continue;
    const r = el.getBoundingClientRect(); if (r.width < 40 || r.height < 16) continue;
    add(el, [el]);
  }
  // a box drawn once inside a component of the same name (the search box in the header, the nav in the sidebar) is
  // part of it, not a second one
  const kept = out.filter((c) => !(c.copies.length === 1 && out.some((o) => o !== c && o.name === c.name && o.root.contains(c.root))));
  return kept.sort((a, b) => (a.root.compareDocumentPosition(b.root) & 4 ? -1 : 1));
}

// what can change in a component: the words that differ between its own copies, and numbers, prices, dates and
// times; never the labels of controls an author types (tabs, menu items, nav links, segments)
function changeable(win, comp) {
  if (CONTROL_NAMES.test(comp.name)) return [];
  const [first, ...rest] = comp.copies, mine = leavesIn(first), theirs = rest.map((c) => new Set(leavesIn(c).map(textOf)));
  const partOf = (el) => comp.parts.find((p) => p.el === el || p.el.contains(el) || el.contains(p.el))?.name ?? null;
  const out = [];
  for (const el of mine) {
    const t = textOf(el), node = ownText(el).sort((a, b) => b.data.length - a.data.length)[0];
    if (!t || !node || (t.length <= 2 && !isNumber(t)) || glyph(el)) continue; // a letter or a mark drawn on its own (a heading set letter by letter)
    const s = css(el);
    if (/icon|symbol/i.test(s.fontFamily) && /^[a-z_]+$/.test(t)) continue; // an icon drawn by a font
    const number = isNumber(t) || isPrice(t) || isDelta(t), when = isDate(t) || isTime(t);
    const share = number && /%/.test(clean(el.parentElement?.textContent ?? '').slice(0, 16)); // a share stops at a hundred: no longer number is real
    const differs = rest.length >= 1 && theirs.some((set) => !set.has(t));
    const label = !!el.closest(PRESS) && !number && !!el.closest('nav, [role="tablist"], [role="menu"], [role="toolbar"]');
    if (label || !(differs || number || when)) continue;
    out.push({ el, node, text: t, part: partOf(el) ?? (number ? 'Figure' : when ? 'Date' : 'Text'), number, when, share });
  }
  // the loudest first: a title, a name, a figure are what a person notices first
  const size = (d) => px(css(d.el).fontSize) * Math.sqrt((Number(css(d.el).fontWeight) || 400) / 400);
  return out.sort((a, b) => size(b) - size(a)).slice(0, 3);
}

// the copies, as one list of the page's data: two or more side by side under one parent, not control labels
function listOf(comp, data) {
  if (CONTROL_NAMES.test(comp.name) || comp.copies.length < 2) return null;
  // the copies under the first one's parent: tags drawn in every card are one list a card
  const parent = comp.copies[0].parentElement, items = comp.copies.filter((c) => c.parentElement === parent);
  if (!parent || items.length < 2) return null;
  if (!data.length && !items.some((c, k) => k && clean(c.textContent) !== clean(items[0].textContent))) return null;
  return { container: parent, items };
}

// ── the conditions ──────────────────────────────────────────────────────────

const longer = (d) => {
  if (d.number) {
    const m = /\d[\d,.]*/.exec(d.text); if (!m || /%/.test(d.text) || d.share) return null;
    const grouped = /,/.test(m[0]), whole = Math.round(parseFloat(m[0].replace(/,/g, '')) * 1000), dec = /\.\d+$/.exec(m[0])?.[0] ?? '';
    const s = grouped || whole >= 10000 ? whole.toLocaleString('en-US') : String(whole);
    return d.text.replace(m[0], `${s}${dec}`);
  }
  return d.when ? null : `${d.text} ${d.text}`;
};
const longWord = (d) => {
  if (d.number || d.when) return null;
  const ws = wordsOf(d.text), w = ws.reduce((a, x) => (x.length > a.length ? x : a), '');
  if (w.length < 4) return null;
  return d.text.replace(w, `${w}${w.toLowerCase()}`);
};
const VARIANTS = [
  { key: 'long', make: longer, words: (p) => `With ${a(p)} ${lower(p)} twice as long` },
  { key: 'word', make: longWord, words: (p) => `With one word of its ${lower(p)} twice as long` },
  // (a number that is missing is written 0 or a dash, not left out, so a number is never emptied)
  { key: 'empty', make: (d) => (d.number ? null : ''), words: (p) => `With no ${lower(p)}` },
];
const a = (w) => (/^[aeiou]/i.test(w ?? '') ? 'an' : 'a');

async function settle(win, most = 1500) {
  const end = Date.now() + most; let last = '', same = 0;
  await wait(win, 80);
  while (Date.now() < end) {
    const now = `${win.document.documentElement.scrollHeight}|${win.document.documentElement.scrollWidth}|${win.document.getElementsByTagName('*').length}`;
    if (now === last) { if (++same >= 2) break; } else same = 0;
    last = now; await wait(win, 90);
  }
}

// a list fed by React: the part above the first item that holds the array it is drawn from (Break it's way, through
// the override React DevTools edits props with); null when the page has no such hook, or the array is not reached
const fiberOf = (el) => { const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$')); return k ? el[k] : null; };
const renderer = (win) => [...(win.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers?.values?.() ?? [])].find((r) => r.overrideProps);
// React hands its override to a development hook (React DevTools', or the stand-in `plumber shape --changes` puts on
// the page before React loads: holds-run.js); a list in a part's own state can be handed other items without one,
// through the state's own setter. → { fiber, how, key | hook | queue, orig } or { miss: 'constant' | 'hook' | 'react' }
function arrayOf(win, list) {
  const n = list.items.length, r = renderer(win);
  let f = fiberOf(list.items[0]); if (!f) return { miss: 'react' };
  let hook = false;
  for (let i = 0; f && i < 40; f = f.return, i++) {
    if (typeof f.type !== 'function' && typeof f.type?.render !== 'function') continue;
    for (const [k, v] of Object.entries(f.memoizedProps ?? {})) if (k !== 'children' && Array.isArray(v) && v.length >= n && v.length <= n * 3) { if (r) return { fiber: f, how: 'prop', key: k, orig: v }; hook = true; break; }
    let st = f.memoizedState, j = 0;
    for (; st && j < 60; st = st.next, j++) if (st.queue && Array.isArray(st.memoizedState) && st.memoizedState.length >= n && st.memoizedState.length <= n * 3) return { fiber: f, how: 'state', hook: j, queue: st.queue, orig: st.memoizedState };
  }
  return { miss: hook ? 'hook' : 'constant' };
}
// whether an element is the first thing a component of its own draws (a row component), rather than one of many
// things one component writes out
function ownPart(el) {
  let f = fiberOf(el); while (f && typeof f.type !== 'function' && typeof f.type?.render !== 'function') f = f.return;
  if (!f) return true;
  let h = f.child; while (h && h.stateNode?.nodeType !== 1) h = h.child;
  return h?.stateNode === el;
}
function feed(win, src, arr) {
  try {
    const r = renderer(win);
    if (src.how === 'prop') r.overrideProps(src.fiber, [src.key], arr);
    else if (r?.overrideHookState) r.overrideHookState(src.fiber, src.hook, [], arr);
    else src.queue.dispatch(arr);
    return true;
  } catch { return false; }
}
// the list's own items, `size` of them: none, the first, or the items again and again, each round with ids of its own
const sized = (src, size) => (size === 0 ? [] : size === 1 ? src.orig.slice(0, 1) : Array.from({ length: size }, (_, k) => copyItem(src.orig[k % src.orig.length], Math.floor(k / src.orig.length))));
const copyItem = (item, round) => {
  if (!round) return item;
  if (typeof item === 'string') return `${item} ${round + 1}`;
  if (typeof item === 'number') return item + round * 1000;
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  const out = { ...item };
  for (const k of ['id', 'key', 'slug', 'value', 'uuid', '_id', 'name', 'href', 'to']) if (typeof out[k] === 'string' || typeof out[k] === 'number') out[k] = `${out[k]}-${round + 1}`;
  return out;
};

// React draws a list anew when its items are handed back after none: the copies read at first are gone. They are
// found again by the line that draws them and their place among its elements, and everything said about them moves
// to the new elements, part by part in order.
function refresh(win, c) {
  if (c.copies.every((e) => e.isConnected) || !c.root.hasAttribute(STAMP)) return;
  const all = [...win.document.querySelectorAll(`[${STAMP}="${CSS.escape(c.root.getAttribute(STAMP))}"]`)];
  const copies = c.nth.map((k) => all[k]);
  if (copies.some((e) => !e)) return;
  const now = [...new Set(copies.flatMap((x) => leavesIn(x)))], map = new Map(c.leaves.length === now.length ? c.leaves.map((e, k) => [e, now[k]]) : []);
  const was = c.list?.container, to = (e) => map.get(e) ?? (e === was ? copies[0].parentElement : e);
  c.copies = copies; c.root = copies[0]; c.leaves = now;
  c.partOf = new Map([...c.partOf].map(([e, n]) => [to(e), n]));
  c.parts = c.parts.map((p) => ({ ...p, el: to(p.el) }));
  for (const d of c.data) { d.el = to(d.el); d.node = ownText(d.el).sort((a, b) => b.data.length - a.data.length)[0] ?? d.node; }
  for (const b of c.breaks) { b.el = to(b.el); if (b.other) b.other = to(b.other); }
  if (c.list) {
    c.list.items = copies.filter((e) => e.parentElement === copies[0].parentElement); c.list.container = copies[0].parentElement ?? c.list.container;
    // and the part that holds its array, drawn anew with it
    if (c.list.src && !c.list.src.miss) { const again = arrayOf(win, c.list); if (!again.miss) c.list.src = again; }
  }
}

// the words above a list: the nearest words before it on the page, within a few lines over it
function headingOver(win, container) {
  const doc = win.document, r = container.getBoundingClientRect(), walk = doc.createTreeWalker(doc.body, 4);
  let best = null;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.data.trim() || container.contains(n)) continue;
    if (!(container.compareDocumentPosition(n) & 2)) break; // past the list
    const el = n.parentElement; if (!el || el.closest(OURS) || !visible(el)) continue;
    const b = el.getBoundingClientRect();
    const cs = css(el), head = el.closest('h1,h2,h3,h4,h5,h6,[role="heading"],legend,caption,th') || Number(cs.fontWeight) >= 600 || px(cs.fontSize) >= 1.15 * px(css(doc.body).fontSize);
    // the nearest words over the list, and only when they are a heading: other words between them (a card's title,
    // then its line of facts, then its tags) mean the heading still has something under it
    if (b.bottom <= r.top + 2 && r.top - b.bottom < 160 && b.right > r.left && b.left < r.right) best = head ? el : null;
  }
  return best;
}

// ── the reading ─────────────────────────────────────────────────────────────

/** Every component's answers to change. See the top of the file. */
export async function changesOf(win, { window: setWindow = win.__plumberWindow, narrow = 390, text = 24, reading = null, most = 40, said = () => {} } = {}) {
  const t0 = Date.now(), times = {}, lap = (k) => { times[k] = Date.now() - t0 - Object.values(times).reduce((s, v) => s + v, 0); };
  await clearChange(win);
  let ctx = {}; try { ctx = contextOf(reading ?? survey(win, win.location.host, { live: true })); } catch { ctx = {}; }
  const comps = componentsOn(win, ctx, most); lap('components');
  for (const c of comps) {
    c.leaves = [...new Set(c.copies.flatMap((x) => leavesIn(x)))];
    // each copy's parts named as the first copy's, by place
    const first = leavesIn(c.copies[0]), named = (el) => c.parts.find((p) => p.el === el || p.el.contains(el) || el.contains(p.el))?.name ?? null;
    c.partOf = new Map();
    for (const x of c.copies) leavesIn(x).forEach((el, k) => c.partOf.set(el, named(el) ?? (first[k] && textOf(first[k]) !== textOf(el) || x === c.copies[0] ? named(first[k] ?? el) : null)));
    c.data = changeable(win, c);
    c.list = listOf(c, c.data);
    // items written straight into a list in the part that draws it, from a constant there (a page's three steps): the
    // author's copy, not content. Items that are a part of their own, handed their words, stay content.
    if (c.list && arrayOf(win, c.list).miss === 'constant' && !ownPart(c.list.items[0])) c.data = [];
    c.tried = []; c.breaks = [];
  }
  const width = win.innerWidth, skipped = [], causes = [];
  // rows that already run past an edge that hides them (a carousel, a strip of cards that runs on): on purpose
  const strips = new Set([...win.document.body.querySelectorAll('*')].filter((e) => /hidden|clip/.test(css(e).overflowX) && e.scrollWidth > e.clientWidth + 20 && e.clientWidth > 40 && e !== win.document.body));
  const measureAll = () => new Map(comps.map((c) => [c, measure(win, c.leaves, c.copies, strips)]));
  const rest = measureAll();
  // and a box that already hides whole parts at rest: things scroll or slide through it on purpose
  for (const m of rest.values()) for (const b of m.found.values()) if (b.kind === 'lost' && b.box && b.box !== win.document.documentElement) strips.add(b.box);
  const cond = (key, words, extra = {}) => ({ key, words, ...extra });
  // one break, in its component's words
  const note = (c, cd, b) => {
    const part = (el) => c.partOf.get(el) ?? c.parts.find((p) => p.el === el || p.el.contains(el) || el.contains(p.el))?.name ?? null;
    const whose = (el) => { const owner = comps.filter((o) => o.copies.some((x) => x.contains(el))).sort((x, y) => area(x.root) - area(y.root))[0]; return owner; };
    const copies = c.copies.filter((x) => x.contains(b.el)).length ? c.copies.length : 1;
    c.breaks.push({ cond: cd.key, condWords: cd.words, kind: b.kind, el: b.el, other: b.other ?? null, part: b.el ? part(b.el) : null, otherPart: b.other ? part(b.other) : null, otherComp: b.other && whose(b.other) !== c ? whose(b.other)?.name ?? null : null, text: b.el && b.kind !== 'offscreen' && b.kind !== 'tall' ? cut(textOf(b.el) || clean(b.el.textContent)) : null, otherText: b.other ? cut(textOf(b.other)) : null, by: b.by ?? null, flat: !!b.flat, tall: b.tall ?? null, h: b.h ?? null, H: b.H ?? null, copies, how: b.how ?? null, list: b.list ?? null, lines: b.lines ?? null, edge: b.edge === 'screen' ? 'screen' : null });
  };
  // the same break seen from two components (a header holds its nav) is said by the smallest that holds it
  const owner = (el) => comps.filter((o) => o.copies.some((x) => x.contains(el))).sort((x, y) => area(x.root) - area(y.root))[0];
  const record = (cd, before, scope = comps, opts = {}) => {
    const now = new Map(scope.map((c) => [c, measure(win, c.leaves, c.copies, strips)])), once = new Set();
    for (const c of scope) {
      c.tried.push(cd.key);
      for (const b of fresh(before.get(c), now.get(c), c.leaves, { ...opts, page: !opts.stressed })) {
        let who = b.kind === 'offscreen' || b.kind === 'tall' ? c : owner(b.el) ?? c; if (!scope.includes(who)) who = c;
        const k = `${b.kind}|${comps.indexOf(who)}|${who.leaves.indexOf(b.el)}|${b.other ? who.leaves.indexOf(b.other) : ''}`;
        if (once.has(k)) continue;
        once.add(k); note(who, cd, b);
      }
    }
  };
  const conds = [];
  // 1. the window: narrow, and the reader's larger text
  if (typeof setWindow === 'function') {
    try {
      const n = cond('narrow', `At ${narrow} wide`); conds.push(n);
      // the columns that keep their width when the window narrows: what leaves too little room for the rest
      const columns = comps.filter((c) => c.copies.length === 1).map((c) => [c, c.root.getBoundingClientRect()]).filter(([, r]) => r.height > win.innerHeight * 0.5 && r.width < win.innerWidth * 0.5 && r.width >= 120);
      await setWindow({ width: narrow }); await settle(win); record(n, rest);
      for (const [c, r] of columns) {
        const now = c.root.getBoundingClientRect();
        // something beside it, sharing its rows: the room it leaves is what the rest has
        const beside = comps.some((o) => { if (o === c || o.root.contains(c.root) || c.root.contains(o.root)) return false; const b = o.root.getBoundingClientRect(); return b.width > 0 && b.top < now.bottom && b.bottom > now.top && (b.left >= now.right - 2 || b.right <= now.left + 2); });
        if (beside && visible(c.root) && Math.abs(now.width - r.width) <= 2 && now.width >= 0.35 * win.innerWidth && !causes.some((x) => x.includes(`the ${lower(c.name)} keeps`))) causes.push(`At ${narrow} wide, the ${lower(c.name)} keeps its ${Math.round(now.width)}px and leaves ${Math.max(0, Math.round(win.innerWidth - now.width))}px for everything beside it`); }
      await setWindow({}); await settle(win); lap('narrow'); said({ step: 'narrow' });
      const l = cond('text', 'At the larger text a reader can set'); conds.push(l);
      await setWindow({ text }); await settle(win); record(l, rest);
      await setWindow({}); await settle(win); lap('text'); said({ step: 'text' });
    } catch (e) { skipped.push(`the window could not be changed (${String(e?.message ?? e).split('\n')[0]})`); }
  } else skipped.push('the window cannot be changed from the page alone: narrow and larger text were not tried');
  // 2. content, at the page's width and at the narrow one: each value that can change, one at a time, in the first copy
  const content = async (at) => {
    const base = measureAll();
    for (const c of comps) for (const d of c.data) for (const v of VARIANTS) {
      if (!d.node.isConnected) continue; // drawn again when the window changed: the copy read at first is gone
      const to = v.make(d); if (to == null || to === d.node.data) continue;
      const was = d.node.data, words = `${v.words(d.part)}${at ? ` at ${at} wide` : ''}`;
      const cd = cond(`${v.key}:${comps.indexOf(c)}:${c.leaves.indexOf(d.el)}${at ? '@narrow' : ''}`, words, { variant: v.key, at, part: d.part, value: to, leaf: c.leaves.indexOf(d.el) });
      d.node.data = to;
      try { record(cd, base, [c], { stressed: d.el }); } finally { d.node.data = was; }
      conds.push(cd);
      // a pill whose words are gone: it shrinks to a sliver
      if (v.key === 'empty') { d.node.data = ''; try { sliver(win, c, d, cd, note); } finally { d.node.data = was; } }
    }
  };
  await content(null); lap('content');
  if (typeof setWindow === 'function') { try { await setWindow({ width: narrow }); await settle(win); await content(narrow); } finally { await setWindow({}); await settle(win); } lap('content narrow'); }
  said({ step: 'content' });
  // 3. lists: none, one and many
  // a list's items are only changed through the data they are drawn from: a list built from a constant in its own
  // part is the author's copy, and taking items off the page only fakes an empty list (Break it, 2026-11-15)
  const missed = { constant: 0, hook: 0, react: 0 };
  for (const c of comps) if (c.list) { c.list.src = arrayOf(win, c.list); if (c.list.src.miss) { missed[c.list.src.miss]++; c.list = null; } }
  const notTried = (k) => `${k} ${k === 1 ? 'list was' : 'lists were'} not tried at none, one and many`;
  if (missed.constant) skipped.push(`${notTried(missed.constant)}: each is built from a constant in its own part, the author's copy`);
  const production = [...(win.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers?.values?.() ?? [])].length > 0;
  if (missed.hook) skipped.push(`${notTried(missed.hook)}: each is handed its items by a prop, and ${production ? 'this is a production build of React, which cannot be handed other items' : 'React\'s development hook is not on the page to hand it others (plumber shape --changes puts one there before the page loads)'}`);
  if (missed.react) skipped.push(`${notTried(missed.react)}: React does not draw them, so their data cannot be handed other items`);
  for (const c of comps) if (c.list) {
    // a list drawn anew by the one before it (a card's tags, when the cards came back) is found again first
    refresh(win, c); c.list.src = arrayOf(win, c.list); if (c.list.src.miss) { c.list = null; continue; }
    const got = await lists(win, c, cond, note, conds);
    for (const o of comps) refresh(win, o);
    if (got === 'crash') break;
  }
  lap('lists'); said({ step: 'lists' });
  // what each component held under
  for (const c of comps) {
    const broke = new Set(c.breaks.map((b) => b.cond));
    c.holds = c.tried.filter((k) => !broke.has(k));
  }
  win.__plumberHolds = { comps, conds, setWindow, narrow, text };
  const breaks = comps.flatMap((c) => c.breaks.map((b) => ({ ...b, comp: c })));
  win.__plumberHolds.breaks = breaks;
  for (const b of breaks) b.words = sentence(b);
  for (const c of comps) { c.said = sentences(c, breaks); for (const g of c.said) for (const i of g.of) breaks[i].words = g.words; }
  return {
    address: win.location.href, width, narrow, text, times, skipped, causes,
    components: comps.map((c) => ({
      name: c.name, because: c.because, copies: c.copies.length, words: cut(clean(leavesIn(c.copies[0], 8).map(textOf).join(' ')), 40), box: box(win, c.root),
      list: c.list ? { items: c.list.items.length } : null, data: c.data.map((d) => d.part), tried: c.tried.map((k) => conds.find((x) => x.key === k)?.words ?? k),
      holds: [...new Set(c.holds.map((k) => conds.find((x) => x.key === k)).filter(Boolean).map(groupWords))],
      breaks: breaks.filter((b) => b.comp === c).map((b) => plain(win, b, breaks.indexOf(b))),
      said: c.said,
    })),
    breaks: breaks.map((b, i) => plain(win, b, i)),
  };
}
const area = (el) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
const box = (win, el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left + win.scrollX), y: Math.round(r.top + win.scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
const plain = (win, b, i) => ({ i, cond: b.condWords, kind: b.kind, component: b.comp.name, part: b.part, other: b.otherPart, otherComponent: b.otherComp, text: b.text, otherText: b.otherText, by: b.by, words: b.words });
// a condition said once for a component: "with a longer title" for both kinds of longer words
const groupWords = (cd) => cd.variant ? `${cd.variant === 'empty' ? 'with no' : 'with a longer'} ${lower(cd.part)}${cd.at ? ` at ${cd.at} wide` : ''}` : cd.key === 'narrow' ? cd.words.toLowerCase() : 'at larger text';

function sliver(win, c, d, cd, note) {
  for (let e = d.el, k = 0; e && k < 3 && c.copies[0].contains(e); e = e.parentElement, k++) {
    if (!drawn(e)) continue;
    const r = e.getBoundingClientRect();
    if ((r.width < 10 || r.height < 6) && r.width > 0) note(c, cd, { kind: 'sliver', el: d.el, rect: r, by: Math.round(r.width), flat: r.width >= 10, tall: Math.round(r.height) });
    break;
  }
}

async function lists(win, c, cond, note, conds) {
  let { container } = c.list, items = c.list.items; const n = items.length;
  const how = 'data';
  const itemsNow = () => [...container.children].filter((e) => visible(e) && !e.closest(OURS) && (items[0].hasAttribute(STAMP) ? e.getAttribute(STAMP) === items[0].getAttribute(STAMP) : e.localName === items[0].localName));
  const restW = items[0].getBoundingClientRect().width;
  // the part of the page round the list, and the words in it now: an app that says the list is empty adds words there
  let section = container; for (let k = 0; k < 2 && section.parentElement && section.parentElement !== win.document.body; k++) section = section.parentElement;
  const restWords = new Set(leavesIn(section).map(textOf));
  const heading = headingOver(win, container);
  const put = async (size) => { if (!feed(win, c.list.src, sized(c.list.src, size))) return false; await settle(win, 1200); return true; };
  const back = async () => { feed(win, c.list.src, c.list.src.orig); await settle(win, 1200); refresh(win, c); ({ container, items } = c.list); };
  const crashed = () => clean(win.document.body.textContent).length < 20;
  const mk = (key, words) => { const cd = cond(`list:${key}:${conds.length}`, words, { list: key, how }); conds.push(cd); c.tried.push(cd.key); return cd; };
  const many = Math.min(30, Math.max(12, n * 3));
  // none
  { const cd = mk('none', 'With no items');
    if (await put(0)) {
      if (crashed()) { note(c, cd, { kind: 'crash', el: heading ?? win.document.body, list: how }); await back(); return 'crash'; }
      const left = container.isConnected ? leavesIn(container) : [], r = container.getBoundingClientRect(), said = section.isConnected && leavesIn(section).some((e) => !restWords.has(textOf(e)));
      if (!left.length && !said && container.isConnected) {
        if (r.height >= 40 && r.width >= 40) note(c, cd, { kind: 'emptyBox', el: container, h: Math.round(r.height), list: how });
        else if (heading) note(c, cd, { kind: 'bare', el: heading, list: how });
      }
    }
    await back(); }
  // one
  { const cd = mk('one', 'With one item');
    if (await put(1)) { const one = itemsNow()[0]; const w = one?.getBoundingClientRect().width ?? 0; if (one && w >= 2 * restW && w >= 400) note(c, cd, { kind: 'stretched', el: one, by: Math.round(w), was: Math.round(restW), list: how }); }
    await back(); }
  // many
  { const cd = mk('many', `With ${many} items`);
    if (await put(many)) {
      if (crashed()) { note(c, cd, { kind: 'crash', el: win.document.body, list: how }); await back(); return 'crash'; }
      const r = container.getBoundingClientRect(), W = win.innerWidth;
      if (r.right > W + 1 && !scrollerX(container) && !pinned(container)) note(c, cd, { kind: 'offscreen', el: container, by: Math.round(r.right - W), list: how });
      else {
        const all = itemsNow(), past = all.filter((e) => { const b = e.getBoundingClientRect(); return b.left >= W - 1 || b.right > W + 1; });
        for (let a = container, k = 0; a && k < 4 && a !== win.document.body; a = a.parentElement, k++) {
          const cs = css(a);
          const hidesY = /hidden|clip/.test(cs.overflowY) && a.scrollHeight > a.clientHeight + 8, hidesX = /hidden|clip/.test(cs.overflowX) && a.scrollWidth > a.clientWidth + 8;
          if (hidesY || hidesX) { const ab = a.getBoundingClientRect(); const out = all.filter((e) => { const b = e.getBoundingClientRect(); return hidesY ? b.top >= ab.bottom - 2 : b.left >= ab.right - 2; }).length; if (out) note(c, cd, { kind: 'hidden', el: a, by: out, list: how, of: all.length }); break; }
          if (/auto|scroll/.test(cs.overflowY) || /auto|scroll/.test(cs.overflowX)) break;
        }
        if (past.length && !scrollerX(all[0])) note(c, cd, { kind: 'offscreen', el: container, by: Math.round(Math.max(...past.map((e) => e.getBoundingClientRect().right)) - W), list: how });
      }
    }
    await back(); }
  return 'ok';
}

// ── the words ───────────────────────────────────────────────────────────────

// what kind of thing a person sees, so breaks of one kind under one condition are said together
const FAMILY = { lost: (b) => (b.how === 'screen' ? 'off' : 'cut'), spill: (b) => (b.edge === 'screen' ? 'off' : 'out'), cut: () => 'cut', split: () => 'split', midword: () => 'midword', tower: () => 'tower', wrap: () => 'wrap', overlap: () => 'overlap' };
const VERB = {
  off: ['is pushed off the screen', 'are pushed off the screen'], cut: ['is cut off by its box', 'are cut off by their box'], out: ['runs out of its box', 'run out of their boxes'],
  split: ['breaks over two lines', 'break over two lines'], midword: ['breaks in the middle of the word', 'break in the middle of the word'], tower: ['stands one word a line', 'stand one word a line'],
  wrap: ['wraps onto two lines', 'wrap onto two lines'],
};
const listed = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const whose = (c) => (c.copies.length > 1 ? `the ${plural(lower(c.name))}'` : `the ${lower(c.name)}'s`);

// One component's breaks as sentences: under one condition, the breaks of one kind are one sentence ("At 390 wide,
// the panel's dates, avatars and badges are pushed off the screen"), with the words of the first as its example.
// → [{ words, of: [index into the reading's breaks] }]
function sentences(c, breaks) {
  const mine = breaks.filter((b) => b.comp === c), groups = new Map();
  for (const b of mine) {
    const fam = FAMILY[b.kind]?.(b) ?? null, k = fam && fam !== 'overlap' ? `${b.cond}|${fam}` : `${b.cond}|${b.kind}|${b.part}|${b.otherPart}|${b.otherComp}|${fam ? '' : breaks.indexOf(b)}`;
    (groups.get(k) ?? groups.set(k, { fam, list: [] }).get(k)).list.push(b);
  }
  const all = [...groups.values()].map(({ fam, list }) => {
    const b = list[0], of = list.map((x) => breaks.indexOf(x));
    if (!fam || fam === 'overlap') return { words: sentence(b, list.length), of, kind: b.kind, cond: b.cond };
    const parts = new Map(); for (const x of list) { const p = lower(x.part ?? 'words'); parts.set(p, (parts.get(p) ?? 0) + 1); }
    const named = [...parts].map(([p, n]) => (n > 1 ? `${p === 'words' ? 'words' : plural(p)} (${n})` : p));
    const many = list.length > 1;
    const subject = many ? `${whose(c)} ${listed(named)}` : `${whose(c)} ${named[0]}`;
    return { words: `${b.condWords}, ${subject}${b.text ? ` (“${b.text}”${many ? ', …' : ''})` : ''} ${VERB[fam][many ? 1 : 0]}.`, of, fam, cond: b.cond, named };
  });
  // a component that runs off the screen takes its parts with it: one sentence, not two
  for (const g of all) {
    const off = all.find((o) => o !== g && o.kind === 'offscreen' && o.cond === g.cond);
    if (g.fam === 'off' && off && !off.with) { off.with = g.named; off.of.push(...g.of); off.words = `${off.words.slice(0, -1)}, with ${c.copies.length > 1 ? 'their' : 'its'} ${listed(off.with)}.`; g.gone = true; }
  }
  for (let k = all.length - 1; k >= 0; k--) if (all[k].gone) all.splice(k, 1);
  for (const g of all) { delete g.fam; delete g.kind; delete g.cond; delete g.named; delete g.with; }
  // the same words twice (one break under two kinds of longer words): said once
  const once = new Map(); for (const g of all) { const had = once.get(g.words); if (had) had.of.push(...g.of); else once.set(g.words, g); }
  return [...once.values()];
}

function sentence(b, n = 1) {
  const c = b.comp, comp = lower(c.name), the = `the ${comp}`, part = `${whose(c)} ${b.part ? lower(b.part) : 'words'}${n > 1 ? ` (${n})` : ''}`, q = b.text ? ` (“${b.text}”)` : '';
  const other = b.otherComp ? `the ${lower(b.otherComp)}${b.otherPart ? `'s ${lower(b.otherPart)}` : ''}` : b.otherPart && b.otherPart !== b.part ? `its ${lower(b.otherPart)}` : b.otherText ? `“${b.otherText}”` : 'other words';
  const s = {
    overlap: `${part}${q} ${n > 1 ? 'run' : 'runs'} into ${other}`,
    offscreen: b.list ? `the ${plural(comp)} run ${b.by}px off the screen` : `${c.copies.length > 1 ? `the ${plural(comp)} run` : `${the} runs`} ${b.by}px off the screen`,
    tall: `one ${comp} is taller than the screen (${b.h}px on a ${b.H}px screen)`,
    sliver: b.flat ? `${part.replace(/ \(\d+\)$/, '')} collapses to a flat strip ${b.tall}px tall` : `${part.replace(/ \(\d+\)$/, '')} shrinks to a sliver ${b.by}px wide`,
    emptyBox: `the ${plural(comp)}' list leaves an empty box`,
    bare: `the ${plural(comp)}' list leaves “${cut(b.text ?? '', 30)}” over nothing, and nothing says it is empty`,
    stretched: `the one ${comp} stretches across the row`,
    hidden: `the ${plural(comp)}' box hides ${b.by} of them, with no way to scroll`,
    crash: 'the page crashes',
  }[b.kind] ?? `${part}${q} breaks`;
  return `${b.condWords}, ${s}.`;
}
const plural = (s) => (/s$/.test(s ?? '') ? s.toLowerCase() : namePlural(s));

/** The reading as lines a person reads: one component a line, what held and then what broke. */
export function holdsLines(r, most = 60) {
  const out = [];
  const comps = r.components.filter((c) => c.tried.length);
  const broke = comps.filter((c) => c.breaks.length), held = comps.filter((c) => !c.breaks.length);
  out.push(`${comps.length} components tried${r.narrow ? ` at ${r.narrow} wide, at the larger text a reader can set (${r.text}px)` : ''}${comps.some((c) => c.data.length) ? ', with the content that can change in them' : ''}${comps.some((c) => c.list) ? ', and their lists at none, one and many' : ''}. ${broke.length ? `${broke.length} break${broke.length === 1 ? 's' : ''} somewhere; ${held.length} hold everywhere.` : 'Every one holds.'}`);
  for (const c of r.causes ?? []) out.push(`  Why many break: ${c}.`);
  let n = 0;
  for (const c of broke) {
    if (n >= most) break;
    const name = `${c.name}${c.copies > 1 ? ` ×${c.copies}` : ''} (“${c.words}”)`;
    out.push(`  ${name}${c.holds.length ? `: holds ${c.holds.slice(0, 4).join(', ')}${c.holds.length > 4 ? ` and ${c.holds.length - 4} more` : ''}` : ''}.`);
    for (const g of c.said) { out.push(`    ${g.words}`); n++; }
  }
  if (held.length) out.push(`  Holds everywhere: ${held.slice(0, 12).map((c) => `${c.name}${c.copies > 1 ? ` ×${c.copies}` : ''}`).join(', ')}${held.length > 12 ? ` and ${held.length - 12} more` : ''}.`);
  for (const s of r.skipped ?? []) out.push(`  Not tried: ${s}.`);
  return out;
}

// ── showing one break ───────────────────────────────────────────────────────

/** Puts break `i`'s condition back on the page, scrolls to it and rings it. → its box on the page, or null. */
export async function showChange(win, i) {
  const H = win.__plumberHolds; const b = H?.breaks?.[i]; if (!b) return null;
  await clearChange(win);
  const cd = H.conds.find((x) => x.key === b.cond), undo = [];
  if (cd.key === 'narrow' || cd.at) { await H.setWindow({ width: H.narrow }); undo.push(() => H.setWindow({})); }
  if (cd.key === 'text') { await H.setWindow({ text: H.text }); undo.push(() => H.setWindow({})); }
  if (cd.variant) {
    const d = b.comp.data.find((x) => b.comp.leaves.indexOf(x.el) === cd.leaf && x.node.isConnected);
    if (d) { const was = d.node.data; d.node.data = cd.value; undo.push(() => { d.node.data = was; }); }
  }
  if (cd.list) {
    const list = b.comp.list, many = Math.min(30, Math.max(12, list.items.length * 3));
    feed(win, list.src, sized(list.src, cd.list === 'none' ? 0 : cd.list === 'one' ? 1 : many));
    undo.push(() => { feed(win, list.src, list.src.orig); });
  }
  await settle(win, 1200);
  const el = b.el?.isConnected ? b.el : cd.list && b.comp.list.container.isConnected ? b.comp.list.container : b.comp.root;
  const target = b.kind === 'offscreen' || b.kind === 'tall' ? el : (b.other ? el.parentElement : el) ?? el;
  const r0 = target.getBoundingClientRect();
  win.scrollTo({ top: Math.max(0, win.scrollY + r0.top - win.innerHeight / 3), left: 0, behavior: 'instant' });
  await wait(win, 60);
  const r = (b.other && b.other.isConnected ? union(inked(el) ?? el.getBoundingClientRect(), inked(b.other) ?? b.other.getBoundingClientRect()) : (inked(el) && !/offscreen|tall|emptyBox|hidden|stretched/.test(b.kind) ? inked(el) : el.getBoundingClientRect()));
  const ring = win.document.createElement('div');
  ring.className = '__holds__';
  ring.style.cssText = `position:absolute;left:${r.left + win.scrollX - 4}px;top:${r.top + win.scrollY - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;border:2px solid #e5263c;border-radius:4px;z-index:2147483647;pointer-events:none;box-sizing:border-box`;
  win.document.body.appendChild(ring);
  undo.push(() => ring.remove());
  H.undo = undo;
  const c = b.comp.copies.find((x) => x.contains(el)) ?? b.comp.root, cr = c.getBoundingClientRect();
  return { ring: { x: r.left, y: r.top, w: r.width, h: r.height }, component: { x: cr.left, y: cr.top, w: cr.width, h: cr.height }, width: win.innerWidth, height: win.innerHeight };
}

/** Takes the condition and the ring off again. */
export async function clearChange(win) {
  const H = win.__plumberHolds; const undo = H?.undo ?? []; if (H) H.undo = [];
  for (const f of undo.reverse()) await f();
  if (undo.length) { await settle(win, 1000); for (const c of H.comps) refresh(win, c); }
}
