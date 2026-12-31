// From a move to a declaration (docs/briefs/shape-engine.md, section 23). Runs in the page, on its own elements.
//
// The reading knows a move: this thing sits 5px off the line its column keeps. It does not know what in the page's
// code puts it there, and a move made with a transform is not a fix anybody would write. So the page is asked. Each
// declaration that could be the cause is changed on the live element, the page is measured again, and the change is
// taken back, all inside one task, so nothing is ever drawn. A change counts when it puts the thing on its line and
// moves nothing else in its row or column.
//
// Only values the page already has are tried. Nothing is invented:
//   level   one side set unlike its opposite (padding 24px on the left, 14px on the right): each is set to the other
//   remove  an offset that the things on the line do not have (a margin, a `left`, a translate, an indent): set to
//           what they have
//   like    a way of placing (text-align, align-self, justify-self) or a width that differs from a thing on the
//           line built the same way: set to that thing's
// A padding made lopsided to pull the thing over is never tried, because it would clear the miss on any page.
//
// When nothing counts, that is all that is known: no single declaration was found. It is not proof that the code is
// right, since the cause may be two declarations, or the order of things, or a font. One more thing is measured
// and said as a fact: whether the thing's box sits where the boxes of the things on the line sit. Where the boxes
// agree and the ink does not, the difference is in what is drawn inside them (a row whose ink starts at an icon
// and ends at a word is not centred where its box is), and a person is looking at an optical miss.
//
//   explain(win, { thing, line, others, col, type, by })
//     thing   the thing's own elements, outermost only   line: elements of the nearest thing that keeps the line
//     mates   the elements of every thing that keeps the line, one list for each thing
//     others  every other element of the row or column   col: true in a column (the move is across), false in a row
//     type    'start' | 'middle' | 'end'                 by: how far off, with its sign
//   → { found: true, el, on, property, from, to, how, written }   (`el` is the element itself)
//     | { found: false, tried, boxes }   boxes: 'agree' when the thing's box is where the line's boxes are, else 'differ'
//     on        the element, in words: its tag and the start of its text
//     written   where the value comes from: { selector, sheet } for a rule, { inline: true }, or null when it is the
//               browser's own or inherited. A rule also says what the code holds: `file` (the stylesheet's path as
//               the dev server names it, when it does), `value` (the value as written, `var(--text-sm)`), `sets`
//               (every property the rule sets), `match` (the selector as it applies, nesting included), `cls` (the
//               one class the selector is, as the element's class list spells it) and `at` (the element's stamp:
//               the file and line its JSX is written at, src/stamp.ts)
//   declaredBy(win, el, property) → the same `written`, for any property (a font size)
//   foldSources(win, reading) → for each fold of a live reading (survey.js, `live`), every piece and the piece drawn
//               in the style it takes, each changed property with the `written` of both: what src/shape-write.ts
//               turns into edits of the code. Each piece (and the model) carries `n`, its place in `drawn(win)`.
//               A value handed down from an element round the piece (`from`) also says that element's place
//               (`fromN`), and what its value reaches: every element whose words (or icon) take the value from it
//               (`reached`, places in `drawn`), and how many such elements carry no stamp (`unseen`).
//   drawn(win) → every stamped element on screen, in the page's order: { at, cls, text, shows, calls }. One line of
//               JSX can draw several looks (a badge whose colours come from a lookup); the writer follows each class
//               to the text it is written in, and needs every element that text draws, with the classes it has, to
//               judge it. `shows` is false for an element that draws nothing a person can see (no words, no box, no
//               picture). `calls` says, for each component round the element (nearest first), where it is drawn:
//               its name, the component whose code draws it (`owner`), the stamp of the element round that place
//               (`parent`, null when it is the owner's outermost JSX), and which of the alike places there it is
//               (`index` of `count`), read from React's own record of who made what (its fibers, in development).

const SAME = 1; // a pixel: what a browser's rounding can produce (chance.js)
const px = (v) => parseFloat(v) || 0;
const say = (el) => `<${el.localName}> ${JSON.stringify((el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40))}`;
// the stamp the build writes on each element (src/stamp.ts, STAMP_ATTRIBUTE)
const STAMP = 'data-plumb-source', stampOf = (el) => el?.getAttribute?.(STAMP) ?? null;
// a class as the class list spells it, from a selector that is that one class: `.text-\[12px\]` → `text-[12px]`
const oneClass = (selector) => {
  const m = /^\.((?:\\[0-9a-fA-F]{1,6}\s?|\\[^0-9a-fA-F\n]|[\w-])+)$/.exec(selector.trim());
  return m ? m[1].replace(/\\([0-9a-fA-F]{1,6}\s?|[^0-9a-fA-F\n])/g, (_, c) => (/^[0-9a-fA-F]/.test(c) ? String.fromCodePoint(parseInt(c, 16)) : c)) : null;
};

/** Where a property's value on an element comes from: the last rule that sets it and matches, or its own style. */
// the shorthands that also set a property: a style attribute's `background: var(--x)` leaves background-color empty
// (it waits for the variable), yet it is what draws the fill
const shorthands = (property) => {
  if (property === 'background-color') return ['background'];
  if (/^font-/.test(property) || property === 'line-height') return ['font'];
  const side = /^border-(top|right|bottom|left)-color$/.exec(property);
  if (side) return ['border-color', `border-${side[1]}`, 'border'];
  if (/^border-.*-radius$/.test(property)) return ['border-radius'];
  return [];
};

// A selector's specificity against an element: of a list, the most specific part that matches it; ids, then classes,
// attributes and pseudo-classes, then types and pseudo-elements. :where() counts nothing; :is(), :not() and :has()
// count their most specific argument.
const parts = (sel) => { const out = []; let depth = 0, from = 0; for (let i = 0; i < sel.length; i++) { const c = sel[i]; if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; else if (c === ',' && !depth) { out.push(sel.slice(from, i)); from = i + 1; } } out.push(sel.slice(from)); return out.map((x) => x.trim()).filter(Boolean); };
function specOf(sel) {
  const n = [0, 0, 0];
  for (let i = 0; i < sel.length;) {
    const c = sel[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '#') { n[0]++; i++; while (i < sel.length && /[\w-]|\\/.test(sel[i])) i += sel[i] === '\\' ? 2 : 1; continue; }
    if (c === '.') { n[1]++; i++; while (i < sel.length && /[\w-]|\\/.test(sel[i])) i += sel[i] === '\\' ? 2 : 1; continue; }
    if (c === '[') { n[1]++; let d = 1; i++; while (i < sel.length && d) { if (sel[i] === '[') d++; else if (sel[i] === ']') d--; i++; } continue; }
    if (c === ':') {
      const el2 = sel[i + 1] === ':'; i += el2 ? 2 : 1;
      let name = ''; while (i < sel.length && /[\w-]/.test(sel[i])) name += sel[i++];
      let arg = null;
      if (sel[i] === '(') { let d = 1, from = ++i; while (i < sel.length && d) { if (sel[i] === '(') d++; else if (sel[i] === ')') d--; i++; } arg = sel.slice(from, i - 1); }
      if (el2) { n[2]++; continue; }
      if (name === 'where') continue;
      if (/^(?:is|not|has|matches)$/.test(name) && arg !== null) { const best = parts(arg).map(specOf).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0] ?? [0, 0, 0]; n[0] += best[0]; n[1] += best[1]; n[2] += best[2]; continue; }
      n[1]++; continue;
    }
    if (/[a-zA-Z]/.test(c)) { n[2]++; while (i < sel.length && /[\w-]/.test(sel[i])) i++; continue; }
    i++;
  }
  return n;
}
function specificity(el, selector) {
  let best = [0, 0, 0];
  for (const p of parts(selector)) {
    let hit = false; try { hit = el.matches(p); } catch { hit = false; }
    if (!hit) continue;
    const s = specOf(p);
    if (s[0] > best[0] || (s[0] === best[0] && (s[1] > best[1] || (s[1] === best[1] && s[2] > best[2])))) best = s;
  }
  return best;
}

export function declaredBy(win, el, property) {
  if ([property, ...shorthands(property)].some((p) => el.style.getPropertyValue(p))) return { inline: true, at: stampOf(el) };
  // a side may be written by its logical name or through a shorthand; the browser keeps the longhand either way
  const side = { left: 'inline-start', right: 'inline-end', top: 'block-start', bottom: 'block-end' }, m = /^(margin|padding)-(left|right|top|bottom)$/.exec(property);
  const names = m ? [property, `${m[1]}-${side[m[2]]}`] : [property];
  const hits = (selector) => { try { return el.matches(selector); } catch { return false; } }; // a selector this browser cannot read
  let best = null, rank = null, order = 0;
  // `order`: where the rule stands among every rule on the page, and `layer` the cascade layer it is in, so two classes
  // that set one property can be told apart by which one the browser lets win (src/shape-write.ts, an override)
  // The rule that wins is the browser's: a rule outside every layer beats one inside a layer, a later layer beats an
  // earlier one, then the more specific selector, then the later rule (a plain stylesheet's `.panel { padding }` beats
  // Tailwind's reset in its base layer, whichever is loaded last)
  const layers = new Map(), layerAt = (name) => { if (!layers.has(name)) layers.set(name, layers.size); return layers.get(name); };
  const take = (style, top, match, sheet, file, layer) => {
    const mine = [layer ? 0 : 1, layer ? layerAt(layer) : 0, ...specificity(el, match), order];
    const k = rank ? mine.findIndex((v, i) => v !== rank[i]) : -1;
    if (rank && k >= 0 && mine[k] < rank[k]) return;
    rank = mine;
    const name = names.find((n) => style.getPropertyValue(n)), cls = oneClass(top);
    best = { selector: top.trim().slice(0, 120), sheet, ...(file ? { file } : {}), value: style.getPropertyValue(name).trim(), sets: [...style].slice(0, 24), match, ...(cls && el.classList.contains(cls) ? { cls } : {}), at: stampOf(el), order, ...(layer ? { layer } : {}) };
  };
  // A rule may hold others inside it (CSS nesting: Tailwind 4 writes `md:text-sm` as `.md\:text-sm { @media … { … } }`
  // and `hover:` as `&:hover`). What is inside applies to the enclosing selector, so it is matched as that.
  const walk = (rules, sheet, file, outer = null, top = null, layer = '') => {
    for (const rule of rules) {
      order++;
      // `@layer a, b;` orders layers before any of their rules
      if (win.CSSLayerStatementRule && rule instanceof win.CSSLayerStatementRule) { for (const n of rule.nameList ?? []) layerAt(layer ? `${layer}.${n}` : n); continue; }
      if (!rule.selectorText) {
        // declarations inside a nested block: the enclosing rule's
        if (rule.style && outer && !rule.cssRules) { if (names.some((n) => rule.style.getPropertyValue(n)) && hits(outer)) take(rule.style, top, outer, sheet, file, layer); continue; }
        if (!rule.cssRules) continue;
        // a media, supports or layer block: only when it applies
        if (rule.media && !win.matchMedia(rule.media.mediaText).matches) continue;
        const named = win.CSSLayerBlockRule && rule instanceof win.CSSLayerBlockRule ? rule.name : null;
        if (named) layerAt(layer ? `${layer}.${named}` : named);
        walk(rule.cssRules, sheet, file, outer, top, named ? (layer ? `${layer}.${named}` : named) : layer); continue;
      }
      const own = rule.selectorText, match = outer ? (own.includes('&') ? own.replaceAll('&', `:is(${outer})`) : `:is(${outer}) ${own}`) : own;
      if (rule.style && names.some((n) => rule.style.getPropertyValue(n)) && hits(match)) take(rule.style, top ?? own, match, sheet, file, layer);
      if (rule.cssRules?.length) walk(rule.cssRules, sheet, file, match, top ?? own, layer);
    }
  };
  for (const sheet of win.document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    // a dev server that injects a stylesheet as a style block names its file on it (Vite: data-vite-dev-id)
    const file = sheet.ownerNode?.dataset?.viteDevId ?? (sheet.href ? new URL(sheet.href).pathname : null);
    walk(rules, sheet.href ? sheet.href.split('/').pop().split('?')[0] : file ? file.split('/').pop().split('?')[0] : 'a style block on the page', file);
  }
  return best;
}

/**
 * Whether one class wins over another where an element has both (the edit's "this one": the class it takes is passed
 * in at the place, and the component's own stays): both as single-class rules on the page, the later layer winning,
 * then the later rule. → true, false, or null when either has no rule of its own on the page (a class not drawn yet).
 *   classWins(win, 'text-xs', 'text-sm')
 */
export function classWins(win, from, to) {
  const want = new Map([[`.${win.CSS.escape(from)}`, 'from'], [`.${win.CSS.escape(to)}`, 'to']]), got = {}, layers = new Map();
  let order = 0;
  const layerAt = (name) => { if (!layers.has(name)) layers.set(name, layers.size); return layers.get(name); };
  const walk = (rules, layer) => {
    for (const rule of rules) {
      order++;
      if (win.CSSLayerStatementRule && rule instanceof win.CSSLayerStatementRule) { for (const n of rule.nameList ?? []) layerAt(layer ? `${layer}.${n}` : n); continue; }
      if (win.CSSLayerBlockRule && rule instanceof win.CSSLayerBlockRule) { const n = layer ? `${layer}.${rule.name}` : rule.name; layerAt(n); walk(rule.cssRules, n); continue; }
      if (rule.selectorText && want.has(rule.selectorText.trim())) { const k = want.get(rule.selectorText.trim()); got[k] = { order, layer: layer ? layerAt(layer) : Infinity }; continue; }
      if (!rule.selectorText && rule.cssRules && !(rule.media && !win.matchMedia(rule.media.mediaText).matches)) walk(rule.cssRules, layer);
    }
  };
  for (const sheet of win.document.styleSheets) { let rules; try { rules = sheet.cssRules; } catch { continue; } walk(rules, ''); }
  if (!got.from || !got.to) return null;
  return got.to.layer !== got.from.layer ? got.to.layer > got.from.layer : got.to.order > got.from.order;
}

const drawnEls = (win) => [...win.document.querySelectorAll(`[${STAMP}]`)].filter((el) => el.getClientRects().length > 0);

/**
 * For an edit on a page not drawn with utility classes (the edit mode, src/shape-edit-write.ts): a property's new
 * value, as the rule that sets it now (a plain stylesheet's, a CSS module's) and the file the dev server names for it.
 *   ruleOp(win, el, property, px) → { kind: 'rule', file, selector, property, to: px, matches } | { why }
 * `matches`: how many elements on the page the rule draws, so the writer can tell a rule that also draws what the edit
 * leaves alone. A value in a style attribute, a rule inside another (nesting, a variant), or a sheet with no file is
 * said with why.
 */
export function ruleOp(win, el, property, to) {
  const w = declaredBy(win, el, property);
  if (!w) return { why: `its ${property} is the browser's own, set by no rule` };
  if (w.inline) return { why: `its ${property} is set in its style attribute` };
  if (!w.file) return { why: `its ${property} is written by ${w.selector} in ${w.sheet}, whose file the page does not name` };
  if (w.match !== w.selector) return { why: `its ${property} is written by ${w.selector} inside another rule, which plumber does not write into` };
  let matches = 0;
  try { matches = [...win.document.querySelectorAll(w.match)].filter((x) => x.getClientRects().length > 0).length; } catch { return { why: `${w.selector} cannot be read back on the page` }; }
  return { kind: 'rule', file: w.file, selector: w.selector, property, to, matches };
}

// Whether an element draws anything a person can see: words, a box (a fill, an outline, a shadow, a background
// picture), a picture or a control, inside it or before and after it. An empty span drawn by a line of labels does not.
const PICTURE = 'img,svg,video,canvas,picture,iframe,input,textarea,select,object,embed';
const clear = (c) => !c || c === 'transparent' || /^rgba\(.*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
function shows(win, el) {
  if ((el.textContent ?? '').trim() || el.matches(PICTURE) || el.querySelector(PICTURE)) return true;
  for (const e of [el, ...el.querySelectorAll('*')].slice(0, 40)) {
    const s = win.getComputedStyle(e);
    if (!clear(s.backgroundColor) || s.backgroundImage !== 'none' || s.boxShadow !== 'none') return true;
    if (['top', 'right', 'bottom', 'left'].some((sd) => parseFloat(s.getPropertyValue(`border-${sd}-width`)) > 0 && s.getPropertyValue(`border-${sd}-style`) !== 'none' && !clear(s.getPropertyValue(`border-${sd}-color`)))) return true;
    if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) return true;
    for (const pseudo of ['::before', '::after']) { const c = win.getComputedStyle(e, pseudo).content; if (c && c !== 'none' && c !== 'normal') return true; }
  }
  return false;
}

// React's record, in development: the fiber of an element, the component that made it (`_debugOwner`), and for each
// component, the place it is drawn at in its owner's JSX. Two fibers of one thing (React keeps a current and an
// alternate) are the same.
const same = (a, b) => Boolean(a) && (a === b || a.alternate === b);
// the fiber of the tree on screen: an element keeps the fiber it was made with, which after an update may be the
// other of the two, whose links are stale
const current = (f) => {
  let top = f; while (top?.return) top = top.return;
  return top?.tag === 3 && top.stateNode?.current !== top && f.alternate ? f.alternate : f;
};
const fiberOf = (el) => { const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$')); return k ? current(el[k]) : null; };
const eq = (a, b) => a === b || (Boolean(a) && Boolean(b) && same(a, b));
const nameOfType = (t) => (typeof t === 'function' ? t.displayName || t.name : t && typeof t === 'object' ? t.displayName || nameOfType(t.render) || nameOfType(t.type) : '') || '';
const COMPONENT = new Set([0, 1, 11, 14, 15]);
function callsOf(el, memo) {
  const out = [];
  let c = fiberOf(el)?._debugOwner;
  for (let level = 0; c && typeof c === 'object' && 'tag' in c && level < 4; level++, c = c._debugOwner) {
    c = current(c);
    if (!memo.has(c)) memo.set(c, callOf(c, memo));
    out.push(memo.get(c));
  }
  return out;
}
// the element round a component's place in its owner's JSX: a DOM element the owner wrote (its fiber), null for the
// owner's outermost JSX, undefined when another component's tag holds it (its children are drawn where that one says)
function holderOf(c, owner) {
  for (let r = c.return; r; r = r.return) {
    if (same(r, owner) || same(owner, r)) return null;
    if (!same(r._debugOwner, owner)) continue;
    if (r.tag === 5) return r;
    if (COMPONENT.has(r.tag)) return undefined;
  }
  return undefined;
}
// The component tag that holds a component's place in its owner's JSX (`<Box><Tag/></Box>`): Box's fiber, when Box is
// written by the same owner; else none.
function wrapperOf(c, owner) {
  for (let r = c.return; r; r = r.return) {
    if (same(r, owner) || same(owner, r)) return null;
    if (!same(r._debugOwner, owner)) continue;
    return COMPONENT.has(r.tag) ? r : null;
  }
  return null;
}
// Where a fiber's element sits among the children its holder was given in the owner's JSX: the child's place (`slot`,
// as the JSX writes them, React's children array), and inside a list there (a `.map`), its place in the list
// (`item`). Found by the element's props, which React hands the fiber as they are; null when they are not (a memo
// that kept its old props), and then the place is matched by its count as before.
function slotOf(c, holder) {
  const kids = holder?.memoizedProps?.children, list = Array.isArray(kids) ? kids : [kids], p = c.memoizedProps;
  if (!p || typeof p !== 'object') return null;
  for (let k = 0; k < list.length; k++) {
    const x = list[k];
    if (x && typeof x === 'object' && x.props === p) return { slot: k };
    if (Array.isArray(x)) { const i = x.findIndex((y) => y && typeof y === 'object' && y.props === p); if (i >= 0) return { slot: k, item: i }; }
  }
  return null;
}
function callOf(c, memo) {
  const owner = c._debugOwner && typeof c._debugOwner === 'object' && 'tag' in c._debugOwner ? current(c._debugOwner) : c._debugOwner, name = nameOfType(c.type), ownerName = owner && typeof owner === 'object' ? nameOfType(owner.type) || null : null;
  if (!owner || typeof owner !== 'object' || !('tag' in owner)) return { name, owner: ownerName };
  const holder = holderOf(c, owner);
  if (holder === undefined) {
    // held by another component's tag the owner writes: the place is said by where that tag sits (its own place) and
    // where this one sits among the children it is given
    const wrap = wrapperOf(c, owner), at = wrap ? slotOf(c, current(wrap)) : null;
    if (!wrap || !at) return { name, owner: ownerName };
    if (!memo.has(wrap)) memo.set(wrap, callOf(current(wrap), memo));
    const w = memo.get(wrap);
    if (w.parent === undefined || w.slot === undefined) return { name, owner: ownerName };
    return { name, owner: ownerName, parent: w.parent, ...at, within: { name: w.name, slot: w.slot, ...(w.item !== undefined ? { item: w.item } : {}) } };
  }
  const parent = holder ? stampOf(holder.stateNode) : null;
  if (holder && !parent) return { name, owner: ownerName };
  // the places alike: fibers of the same component, made by the same owner, held by the same element, in order
  const key = `${parent}|${name}`, top = holder ?? owner;
  const lists = memo.lists ??= new Map();
  let list = lists.get(top)?.get(key);
  if (!list) {
    list = [];
    const walk = (f) => { for (let x = f.child; x; x = x.sibling) { if (x.type !== c.type) walk(x); else if (same(x._debugOwner, owner) && eq(holderOf(x, owner), holder)) list.push(x); } };
    walk(top);
    if (!lists.has(top)) lists.set(top, new Map());
    lists.get(top).set(key, list);
  }
  const index = list.findIndex((x) => same(x, c)), at = holder ? slotOf(c, holder) : null;
  return index < 0 ? { name, owner: ownerName } : { name, owner: ownerName, parent, index, count: list.length, ...(at ?? {}) };
}

/** What each component round an element was handed, from the element outwards to the next element: `[{ name, props }]`,
 *  the props that are plain words or numbers. For an icon, the tag it is written with (`<Chart size={16} />`). */
export function handedTo(el) {
  const out = [];
  for (let f = fiberOf(el)?.return; f && f.tag !== 5 && f.tag !== 3 && out.length < 6; f = f.return) {
    if (!COMPONENT.has(f.tag)) continue;
    const name = nameOfType(f.type), p = f.memoizedProps; if (!name || !p || typeof p !== 'object') continue;
    out.push({ name, props: Object.fromEntries(Object.entries(p).filter(([k, v]) => k !== 'children' && (typeof v === 'number' || typeof v === 'string'))) });
  }
  return out;
}

/** Every stamped element on screen, in the page's order, with its classes and the start of its text. */
export function drawn(win) {
  const memo = new Map();
  return drawnEls(win).map((el) => {
    let calls = [];
    try { calls = callsOf(el, memo); } catch { /* no React record: the writer matches places by their words */ }
    return { at: stampOf(el), cls: el.getAttribute('class') ?? '', text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30), shows: shows(win, el), ...(calls.length ? { calls } : {}) };
  });
}

/** For each fold of a live reading, where the code draws each piece and the piece it is to look like. */
export function foldSources(win, reading) {
  const doc = win.document, style = (el) => win.getComputedStyle(el), seen = (el) => el.getClientRects().length > 0;
  const order = new Map(drawnEls(win).map((el, n) => [el, n])), place = (el) => (order.has(el) ? { n: order.get(el) } : {});
  const text = (el) => (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  // a value set nowhere on the element itself is handed down: the nearest element round it whose rule sets it
  const holder = (el, property) => { for (let e = el, n = 0; e && e !== doc.documentElement && n < 12; e = e.parentElement, n++) { const w = declaredBy(win, e, property); if (w) return { e, w }; } return null; };
  // what an element round a piece hands its value down to: every element inside it (itself too) with words of its own
  // (or an icon, for a colour) whose value comes from it; those with no stamp are counted
  const handed = new Map();
  const reachOf = (e, property) => {
    const key = `${property}`, mine = handed.get(e) ?? handed.set(e, new Map()).get(e);
    if (mine.has(key)) return mine.get(key);
    const all = [e, ...e.querySelectorAll('*')], got = { reached: [], unseen: 0 };
    if (all.length > 80) { mine.set(key, null); return null; }
    for (const d of all) {
      if (!seen(d)) continue;
      const words = [...d.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()), icon = property === 'color' && d.localName === 'svg';
      if (!words && !icon) continue;
      if (holder(d, property)?.e !== e) continue;
      const own = d.closest(`[${STAMP}]`), n = own && e.contains(own) ? order.get(own) : undefined;
      if (n === undefined) got.unseen++; else if (!got.reached.includes(n)) got.reached.push(n);
    }
    mine.set(key, got); return got;
  };
  const source = (el, property) => {
    const h = holder(el, property);
    if (!h) return null;
    if (h.e === el) return h.w;
    const reach = order.has(h.e) ? reachOf(h.e, property) : null;
    return { ...h.w, from: `<${h.e.localName}>`, ...(order.has(h.e) ? { fromN: order.get(h.e) } : {}), ...(reach ? reach : {}) };
  };
  const stamped = [...doc.querySelectorAll(`[${STAMP}]`)];
  // A class the page already draws with that sets a property to a value, and nothing else a person sees: the class a
  // piece can take beside a class it shares and cannot lose (a weight in a base other entries keep), measured on a
  // probe that has only that class. With its place among the rules, so the writer can tell it wins.
  const used = new Set(), alts = new Map();
  for (const e of doc.querySelectorAll('[class]')) for (const c of e.classList) used.add(c);
  const altFor = (el, property, value) => {
    const key = `${property}|${value}`;
    if (alts.has(key)) return alts.get(key);
    let got = null;
    const probe = doc.createElement(el.localName);
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
    (el.parentElement ?? doc.body).appendChild(probe);
    try {
      for (const cls of used) {
        if (/[:[]/.test(cls)) continue; // a variant or a value of its own: not a plain class of the page's
        probe.className = cls;
        if (style(probe).getPropertyValue(property) !== value) continue;
        const w = declaredBy(win, probe, property);
        if (!w || w.cls !== cls || w.match !== w.selector) continue;
        if ((w.sets ?? []).some((p) => !p.startsWith('--') && p !== property)) continue;
        if (!got || w.order > got.order) got = { cls, order: w.order, ...(w.layer ? { layer: w.layer } : {}) };
      }
    } finally { probe.remove(); }
    alts.set(key, got); return got;
  };
  // the value an element has without one of its classes: taken off, measured and put back in one task, never drawn
  const without = (el, cls, property) => { const was = el.getAttribute('class'); el.classList.remove(cls); const v = style(el).getPropertyValue(property); el.setAttribute('class', was); return v; };
  return (reading.folds ?? []).map((f) => {
    const els = f.els ?? [], model = f.modelEl ?? (reading.roleEls ?? []).find((x) => x.look === f.to)?.el ?? null, props = (f.changes ?? []).map((c) => c.property);
    // what else a change would reach: the elements drawn by the same line of code, and those a rule matches, that are
    // on the page and are not pieces of this fold
    const mine = (e) => els.some((x) => x === e || x.contains(e) || e.contains(x));
    const line = (at) => stamped.filter((e) => e.getAttribute(STAMP) === at && seen(e));
    const reach = (w) => { if (!w?.match) return 0; try { return [...doc.querySelectorAll(w.match)].filter((e) => seen(e) && !mine(e)).length; } catch { return 0; } };
    return {
      from: f.from, to: f.to, into: f.into, style: f.style, on: f.on,
      model: model ? { at: stampOf(model), ...place(model), tag: model.localName, text: text(model), changes: props.map((property) => ({ property, value: style(model).getPropertyValue(property), written: source(model, property) })) } : null,
      pieces: els.map((el) => {
        const at = stampOf(el), same = at ? line(at) : [];
        return { at, ...place(el), tag: el.localName, text: text(el), line: same.length, others: same.filter((e) => !mine(e)).length,
          changes: props.map((property) => {
            const w = source(el, property), to = model ? style(model).getPropertyValue(property) : null, wo = w?.cls && !w.from ? without(el, w.cls, property) : undefined;
            // a class of the piece's own that is all that keeps it from the value it takes: a class the page draws that
            // sets that value, for where the piece's class cannot be taken out
            const alt = wo !== undefined && to !== null && wo === to && wo !== style(el).getPropertyValue(property) ? altFor(el, property, to) : null;
            return { property, from: style(el).getPropertyValue(property), to, written: w, reach: w && !w.from && !w.inline ? reach(w) : 0, ...(wo !== undefined ? { without: wo } : {}), ...(alt ? { alt } : {}) };
          }) };
      }),
    };
  });
}

export function explain(win, { thing, line, mates = [], others, col, type, by }) {
  const E = thing[0], M = line[0]; if (!E) return { found: false, tried: 0, boxes: 'differ' };
  const [lo, hi] = col ? ['left', 'right'] : ['top', 'bottom'];
  // Where the thing is, is where its ink is: the reading measures a block of text by its letters and not by its
  // box (a paragraph's box runs the width of its column whatever it says). So the same is measured here.
  const ink = (el) => {
    const range = win.document.createRange(); range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0); range.detach?.();
    if (!rects.length || !(el.textContent ?? '').trim()) return el.getBoundingClientRect();
    return { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
  };
  const edge = (el) => { const r = ink(el), a = col ? r.left : r.top, b = col ? r.right : r.bottom; return type === 'start' ? a : type === 'end' ? b : (a + b) / 2; };
  const all = [...thing, ...line, ...others], where = () => all.map((el) => { const r = ink(el); return [r.left, r.top, r.right, r.bottom]; });
  const before = where(), was = edge(E), style = (el) => win.getComputedStyle(el);
  // the elements whose own declarations can place the thing without placing its neighbours: the thing, and what
  // wraps it alone, up to the element that also holds a neighbour
  const chain = []; for (let el = E; el && el !== win.document.body && !all.some((o) => o !== E && !thing.includes(o) && el.contains(o)); el = el.parentElement) chain.push(el);
  const tries = [];
  const want = (el, property, to, how) => { const from = style(el).getPropertyValue(property); if (from !== to && to != null) tries.push({ el, property, from, to, how }); };
  for (const el of chain) {
    const s = style(el);
    // level: one side unlike its opposite
    for (const kind of ['padding', 'margin', 'border']) {
      const [a, b] = [lo, hi].map((sd) => (kind === 'border' ? `border-${sd}-width` : `${kind}-${sd}`)), [va, vb] = [s.getPropertyValue(a), s.getPropertyValue(b)];
      if (va !== vb && Math.abs(px(va) - px(vb)) > SAME / 2) { want(el, a, vb, 'level'); want(el, b, va, 'level'); }
    }
  }
  // level, inside the thing: a part of it with one side unlike its opposite carries its ink off its middle
  for (const el of [...E.querySelectorAll('*')].slice(0, 60)) {
    const s = style(el);
    for (const kind of ['padding', 'margin']) {
      const [a, b] = [lo, hi].map((sd) => `${kind}-${sd}`), [va, vb] = [s.getPropertyValue(a), s.getPropertyValue(b)];
      if (va !== vb && Math.abs(px(va) - px(vb)) > SAME / 2) { want(el, a, vb, 'level'); want(el, b, va, 'level'); }
    }
  }
  // remove and like: against the same step of the chain above a thing that keeps the line, where it is built alike
  const mate = []; for (let el = M; el && mate.length < chain.length; el = el.parentElement) mate.push(el);
  chain.forEach((el, k) => {
    const other = mate[k]; if (!other || other.localName !== el.localName) return;
    const s = style(el), o = style(other);
    for (const p of [lo, hi, 'translate', 'transform', 'text-indent', `margin-${lo}`, `margin-${hi}`]) if (s.getPropertyValue(p) !== o.getPropertyValue(p)) want(el, p, o.getPropertyValue(p), 'remove');
    for (const p of ['text-align', 'align-self', 'justify-self', 'place-self', 'align-items', 'justify-content', col ? 'width' : 'height', col ? 'max-width' : 'max-height', `padding-${lo}`, `padding-${hi}`]) if (s.getPropertyValue(p) !== o.getPropertyValue(p)) want(el, p, o.getPropertyValue(p), 'like');
  });
  for (const t of tries) {
    const s = t.el.style, held = [s.getPropertyValue(t.property), s.getPropertyPriority(t.property)], bare = !t.el.hasAttribute('style');
    s.setProperty(t.property, t.to, 'important');
    const now = edge(E), after = where();
    s.setProperty(t.property, held[0], held[1]); if (!held[0]) s.removeProperty(t.property);
    // a tried fix leaves no trace: an element that had no style attribute has none again
    if (bare && t.el.getAttribute('style') === '') t.el.removeAttribute('style');
    // on its line now, and nothing else in the row or column has moved
    const landed = Math.abs(by + (now - was)) <= SAME;
    const still = after.every((r, k) => all[k] === E || thing.includes(all[k]) || t.el.contains(all[k]) || r.every((v, j) => Math.abs(v - before[k][j]) <= SAME / 2));
    if (landed && still) return { found: true, el: t.el, on: say(t.el), property: t.property, from: t.from, to: t.to, how: t.how, written: declaredBy(win, t.el, t.property) };
  }
  // the boxes: the same edge, measured on each element's own box and not on its ink
  const box = (el) => { const r = el.getBoundingClientRect(), a = col ? r.left : r.top, b = col ? r.right : r.bottom; return type === 'start' ? a : type === 'end' ? b : (a + b) / 2; };
  // a thing of several parts has no box of its own: the smallest element that holds all of them stands for it
  const wrap = (els) => { let a = els[0]; while (a && !els.every((e) => a.contains(e))) a = a.parentElement; return a; };
  const theirs = mates.map((els) => wrap(els.filter(Boolean))).filter(Boolean).map(box).sort((a, b) => a - b), middle = theirs.length ? theirs[theirs.length >> 1] : NaN;
  return { found: false, tried: tries.length, boxes: Math.abs(box(wrap(thing)) - middle) <= SAME ? 'agree' : 'differ' };
}
