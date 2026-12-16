import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { Browser, Page } from './craft-page.js';
import { ask, open, settle } from './craft-page.js';
import type { CraftRecord } from './craft-run.js';
import { MODULE, PAGEISH, ROOT_FILE, appRoots } from './rules/collision.js';

/**
 * Another page's stylesheet on this page (the drawn half of the class-collision check, src/rules/collision.ts).
 *
 * Source can say two stylesheets style one class name; only the page can say they meet. A Vite app that imports every
 * page statically loads every page's stylesheet at start, so the Spend page's `.vd` dots land on the Rules page's `.vd`.
 * A Next app keeps a page's stylesheet after a client-side move to another page: plumber's own changelog drew the
 * homepage's `.install` well after a click from the homepage, and looked right when loaded directly.
 *
 * On each route the page's stylesheets are read rule by rule. A rule whose one subject is a class (`.vd`, `.log .bar`,
 * `.vd::before`) and that matches elements here is checked against where those elements are written: the owner chain
 * of each element (the JSX that wrote it, then the components that rendered that). A rule is foreign to an element
 * when its stylesheet is not on every page (not imported by the app's root file, or by a stylesheet that is) and the
 * code that brings it has nothing to do with the element: no file that imports it is on the element's chain, imports
 * a file on the chain (a server page that renders a client component), or is imported by one (a component's own
 * stylesheet, brought by a child). A foreign rule is proved, never assumed: it is switched off with transitions held,
 * the element's styles are read again, and only what changes is reported.
 *
 * Then the moves: one page is opened at the first route and goes to each other route by clicking the page's own link
 * to it (as a person would), and the same check runs there for stylesheets the first page brought, said as "left
 * from /". Neon's design and its two reviews, 2026-12-15 and 16 (session notes, turns 15 to 17).
 *
 * Quiet: a rule from a package, a CSS Module, a stylesheet plumber can't place in a file or whose importer it can't
 * find, an element plumber can't place in the source, a state, theme or attribute gate, a media query not in force, a
 * utility or base layer, and a rule that changes nothing on the element.
 */
export const SHEETS_RULE = 'cascade/class-collision';
const SHEET_CAP = 400, ELEMENTS_CAP = 30, PLACES_CAP = 120;

// in the page: every author rule with one subject class that matches elements here, kept for the proof
const READ = `(() => {
  const key = (el) => { const out = []; for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) { let i = 1; for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.localName === n.localName) i++; out.unshift(n.localName + ':' + i); } return out.join('>'); };
  const full = (r) => { const p = r.parentRule; if (!p || !p.selectorText) return r.selectorText; const up = full(p); return r.selectorText.includes('&') ? r.selectorText.replace(/&/g, up) : up + ' ' + r.selectorText; };
  const split = (list) => { const out = []; let d = 0, s = 0; for (let i = 0; i < list.length; i++) { const c = list[i]; if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && !d) { out.push(list.slice(s, i).trim()); s = i + 1; } } out.push(list.slice(s).trim()); return out.filter(Boolean); };
  const THEME = /\\.(?:dark|light)\\b|\\[data-(?:theme|mode|scheme|color-scheme)\\b|\\.theme-[\\w-]+/i;
  const subject = (sel) => {
    if (THEME.test(sel)) return null;
    let flat = sel, prev; do { prev = flat; flat = flat.replace(/\\([^()]*\\)/g, ''); } while (flat !== prev);
    const parts = flat.trim().split(/\\s*[>+~]\\s*|\\s+/).filter(Boolean);
    if (!parts.length) return null;
    const last = parts[parts.length - 1], drawn = /::?(before|after)$/.exec(last);
    const core = last.replace(/::?(before|after)$/, '').replace(/:(?:not|where|is)\\b/g, '');
    if (/:|\\[/.test(core)) return null;
    const classes = [...core.matchAll(/\\.((?:\\\\.|[\\w-])+)/g)].map(m => m[1]);
    if (classes.length !== 1 || /^[a-z]/i.test(core)) return null;
    return { cls: classes[0].replace(/\\\\(.)/g, '$1'), pseudo: drawn ? '::' + drawn[1] : null, scoped: parts.length > 1 };
  };
  // where the element and the elements around it were written, from the build's stamps: file:line:column, own first
  const stamps = (el) => { const out = []; for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const s = n.getAttribute?.('data-plumb-source'); if (s) out.push(s.replace(/#.*$/, '')); } return out; };
  const kept = globalThis.__plumbSheetRules = [];
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    const node = sheet.ownerNode;
    if (!rules || sheet.disabled || node?.closest?.('plumb-overlay')) continue;
    const dev = node?.dataset?.viteDevId ?? null;
    const href = !dev && sheet.href && new URL(sheet.href).origin === location.origin ? sheet.href : null;
    if (!dev && !href) continue;
    const seen = new Map();
    let taken = 0;
    // rules in force here: not inside a utilities or base layer, not under a media query that doesn't hold
    const walk = function* (list) {
      for (const r of list) {
        if (r.selectorText && r.style) { yield r; if (r.cssRules?.length) yield* walk(r.cssRules); continue; }
        if (!r.cssRules || r.selectorText) continue;
        if (r.constructor?.name === 'CSSLayerBlockRule' && /(^|\\.)(utilities|base)$/.test(r.name ?? '')) continue;
        if (r.media && r.conditionText !== undefined) { try { if (!matchMedia(r.conditionText).matches) continue; } catch { continue; } }
        yield* walk(r.cssRules);
      }
    };
    for (const r of walk(rules)) {
      const nth = seen.get(r.selectorText) ?? 0; seen.set(r.selectorText, nth + 1);
      if (taken >= ${SHEET_CAP} || !r.style.length) continue;
      const selector = full(r);
      for (const part of split(selector)) {
        const s = subject(part);
        if (!s) continue;
        let els = [];
        try { els = [...document.querySelectorAll(part.replace(/::?(before|after)$/, ''))].filter(el => !el.closest('plumb-overlay')).slice(0, ${ELEMENTS_CAP}); } catch { continue; }
        if (!els.length) continue;
        kept.push(r); taken++;
        out.push({ id: kept.length - 1, dev, href, selectorText: r.selectorText, nth, selector: part, cls: s.cls, pseudo: s.pseudo, scoped: s.scoped,
          props: [...r.style].filter(p => !p.startsWith('--')), elements: els.map(key), stamps: els.map(stamps) });
      }
    }
  }
  return out;
})()`;

// in the page: the rule switched off and on again, transitions held so the change shows at once; what changes on
// each element (its own box and its ::before / ::after marks)
const PROVE = `(({ id, keys, props, pseudo }) => {
  const r = globalThis.__plumbSheetRules?.[id];
  if (!r) return [];
  const fromKey = (key) => { let n = document.body; for (const step of key ? key.split('>') : []) { const [tag, i] = step.split(':'); let seen = 0, hit = null; for (const c of n.children) if (c.localName === tag && ++seen === Number(i)) { hit = c; break; } if (!hit) return null; n = hit; } return n; };
  const els = keys.map(fromKey);
  const MARK = ['content', 'display', 'width', 'height', 'background-color', 'background-image', 'border-top-width', 'border-top-color', 'box-shadow', 'color', 'transform', 'border-radius'];
  // an inherited property (a font, a colour) shows only where text or an icon takes it: read it there, not on the element,
  // so a font every piece of text inside overrides changes nothing
  const INHERITED = /^(?:font|line-height|color$|letter-spacing|word-spacing|text-(?:transform|align|indent|shadow)|white-space|direction|visibility|list-style|tab-size|hyphens|-webkit-text)/;
  const holders = (el) => { const out = []; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); for (let n = w.currentNode; n && out.length < 12; n = w.nextNode()) { if (n.nodeType === 3 ? n.textContent.trim() && !out.includes(n.parentElement) : n.localName === 'svg') out.push(n.nodeType === 3 ? n.parentElement : n); } return out; };
  const read = () => els.map(el => {
    if (!el) return null;
    const own = getComputedStyle(el), v = {};
    const held = holders(el).map(h => getComputedStyle(h));
    // a ::before rule's own properties are the mark's, read below: the element's own box only moves because of it
    if (!pseudo) for (const p of props) {
      if (!INHERITED.test(p)) { v[p] = own.getPropertyValue(p); continue; }
      if (!held.length) continue;
      const seen = held.map(cs => cs.getPropertyValue(p));
      v[p] = seen[0] + (seen.every(x => x === seen[0]) ? '' : '\u0001' + seen.join('\u0001'));
    }
    for (const at of ['::before', '::after']) { const cs = getComputedStyle(el, at); const on = cs.content && cs.content !== 'none' && cs.content !== 'normal'; v[at + ' content'] = on ? cs.content : 'none'; if (on) for (const p of MARK.slice(1)) v[at + ' ' + p] = cs.getPropertyValue(p); }
    return v;
  });
  const hold = document.createElement('style');
  hold.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
  document.head.append(hold);
  const before = read(), saved = r.style.cssText;
  let after;
  try { r.style.cssText = ''; after = read(); } finally { r.style.cssText = saved; hold.remove(); }
  return els.map((el, i) => {
    if (!el || !before[i]) return [];
    const changed = [];
    for (const k of new Set([...Object.keys(before[i]), ...Object.keys(after[i] ?? {})])) if (before[i][k] !== after[i]?.[k]) changed.push([k, (before[i][k] ?? 'none').split('\u0001')[0], (after[i]?.[k] ?? 'none').split('\u0001')[0]]);
    return changed;
  });
})`;

interface Found { id: number; dev: string | null; href: string | null; selectorText: string; nth: number; selector: string; cls: string; pseudo: string | null; scoped: boolean; props: string[]; elements: string[]; stamps: string[][] }

/** What the project's stylesheets are to its pages: on every page, the files that bring each one, and who imports whom. */
export interface SheetMap { /** each stylesheet on every page, by the app (its package's folder) whose root file brings it */ global: Map<string, Set<string>>; appOf(file: string): string; importers: Map<string, Set<string>>; imports: Map<string, Set<string>>; roots: Set<string>; sheets: string[]; sources: string[]; served: Map<string, Promise<{ text: string; map: SourceMap | null } | null>> }

const SOURCE = /\.(?:[cm]?[jt]sx?)$/i, CSS = /\.(?:css|scss|sass|less|pcss)$/i;
const SKIP = /^(?:node_modules|dist|build|out|coverage|\.next|\.git|\.turbo|\.vercel|\.output|\.plumb|\.plumber|\.cache)$/;
const IMPORT = /(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*\(?\s*['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g;
const CSS_IMPORT = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g;
// comments out of the way, so `// import './old.css'` is not an import (strings that hold `//`, like a URL, are kept)
const uncomment = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');

/** Read once per run: who imports each stylesheet and each module (JS imports, and CSS @imports). */
export function sheetMap(root: string): SheetMap {
  const files: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 12) return;
    let names: string[]; try { names = readdirSync(dir); } catch { return; }
    for (const name of names) {
      if (SKIP.test(name) || name.startsWith('.')) continue;
      const path = join(dir, name);
      let stat; try { stat = statSync(path); } catch { continue; }
      if (stat.isDirectory()) walk(path, depth + 1);
      else if (SOURCE.test(name) || CSS.test(name)) files.push(path);
    }
  };
  walk(root, 0);
  const known = new Set(files);
  const src = resolve(root, 'src');
  const hasSrc = files.some(f => f.startsWith(src + '/'));
  const resolveFrom = (from: string, spec: string): string | null => {
    let base: string;
    const clean = spec.replace(/\?.*$/, '');
    if (clean.startsWith('.')) base = resolve(dirname(from), clean);
    else if (/^[@~#]\//.test(clean)) base = resolve(hasSrc ? src : root, clean.slice(2));
    else if (clean.startsWith('/')) base = resolve(root, clean.slice(1));
    else return null;
    for (const candidate of [base, ...['.tsx', '.ts', '.jsx', '.js', '.mjs', '.css', '.scss'].map(x => base + x), ...['index.tsx', 'index.ts', 'index.jsx', 'index.js'].map(x => join(base, x))]) if (known.has(candidate)) return candidate;
    return null;
  };
  const rel = (f: string) => relative(root, f);
  const add = (map: Map<string, Set<string>>, key: string, value: string) => { const set = map.get(key) ?? new Set<string>(); set.add(value); map.set(key, set); };
  const direct = new Map<string, Set<string>>(), cssParents = new Map<string, Set<string>>(), imports = new Map<string, Set<string>>();
  for (const file of files) {
    let text: string; try { text = uncomment(readFileSync(file, 'utf8')); } catch { continue; }
    if (CSS.test(file)) {
      for (const m of text.matchAll(CSS_IMPORT)) { const to = resolveFrom(file, m[1]!); if (to && CSS.test(to)) add(cssParents, rel(to), rel(file)); }
      continue;
    }
    for (const m of text.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec) continue;
      const to = resolveFrom(file, spec);
      if (!to) continue;
      if (CSS.test(to)) add(direct, rel(to), rel(file));
      else add(imports, rel(file), rel(to));
    }
  }
  // a stylesheet @imported by another is brought by whoever brings that one
  const brought = (sheet: string, seen = new Set<string>()): Set<string> => {
    if (seen.has(sheet)) return new Set();
    seen.add(sheet);
    const out = new Set(direct.get(sheet) ?? []);
    for (const parent of cssParents.get(sheet) ?? []) for (const f of brought(parent, seen)) out.add(f);
    return out;
  };
  const sheets = new Set([...direct.keys(), ...cssParents.keys()]);
  const importers = new Map([...sheets].map(sheet => [sheet, brought(sheet)] as const));
  const roots = new Set([...appRoots([...direct.values()].flatMap(set => [...set]).map(f => resolve(root, f)), root)].map(rel));
  // the app a file belongs to: the folder of its nearest package.json (a repository can hold several apps, and a
  // stylesheet one app's root brings is not on another app's pages)
  const apps = new Map<string, string>();
  const appOf = (file: string): string => {
    let dir = dirname(file);
    const walked: string[] = [];
    for (;;) {
      const known = apps.get(dir);
      if (known !== undefined) { for (const d of walked) apps.set(d, known); return known; }
      walked.push(dir);
      if (existsSync(resolve(root, dir, 'package.json')) || dir === '.' || dir === '' || dir === '/') { for (const d of walked) apps.set(d, dir); return dir; }
      dir = dirname(dir);
    }
  };
  // on every page of an app: imported by that app's root file, or @imported by a stylesheet that is, unless it sits in
  // a page's folder (a barrel can pull a page's stylesheet in globally; it still styles that page's own names)
  const global = new Map<string, Set<string>>();
  const globalOf = (sheet: string, seen = new Set<string>()): Set<string> => {
    const out = new Set<string>();
    if (seen.has(sheet)) return out;
    seen.add(sheet);
    for (const f of direct.get(sheet) ?? []) if (roots.has(f)) out.add(appOf(f));
    if (!PAGEISH.test(sheet)) for (const parent of cssParents.get(sheet) ?? []) for (const app of globalOf(parent, seen)) out.add(app);
    return out;
  };
  for (const sheet of sheets) { const by = globalOf(sheet); if (by.size) global.set(sheet, by); }
  return { global, appOf, importers, imports, roots, sheets: files.filter(f => CSS.test(f)).map(rel), sources: files.filter(f => !CSS.test(f)).map(rel), served: new Map() };
}

/** Every module `file` imports, directly or through others. */
function closure(map: SheetMap, file: string, cache: Map<string, Set<string>>): Set<string> {
  const known = cache.get(file);
  if (known) return known;
  const out = new Set<string>(), queue = [file];
  while (queue.length) { const f = queue.pop()!; for (const to of map.imports.get(f) ?? []) if (!out.has(to)) { out.add(to); queue.push(to); } }
  cache.set(file, out);
  return out;
}

// a source map's file at one place of a served stylesheet: the last mapping on that line at or before the column
const VLQ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
interface SourceMap { mappings: string; sources: string[]; sections?: { offset: { line: number; column: number }; map: SourceMap }[] }
function sourceAt(map: SourceMap, line: number, column: number): string | null {
  const lines = map.mappings.split(';');
  let src = 0, found: number | null = null;
  for (let i = 0; i <= line && i < lines.length; i++) {
    let col = 0;
    for (const seg of lines[i]!.split(',')) {
      if (!seg) continue;
      const vals: number[] = []; let v = 0, shift = 0;
      for (const ch of seg) { const d = VLQ.indexOf(ch); v += (d & 31) << shift; if (d & 32) shift += 5; else { vals.push(v & 1 ? -(v >> 1) : v >> 1); v = 0; shift = 0; } }
      col += vals[0] ?? 0;
      if (vals.length >= 4) src += vals[1]!;
      if (i === line && vals.length >= 4 && col <= column) found = src;
    }
  }
  return found === null ? null : map.sources[found] ?? null;
}
function served(map: SheetMap, href: string) {
  if (!map.served.has(href)) map.served.set(href, (async () => {
    try {
      const text = await (await fetch(href)).text();
      const ref = [...text.matchAll(/\/\*#\s*sourceMappingURL=([^\s*]+)/g)].at(-1)?.[1];
      if (!ref) return { text, map: null };
      const sm = ref.startsWith('data:') ? JSON.parse(Buffer.from(ref.split(',')[1]!, ref.includes(';base64') ? 'base64' : 'utf8').toString()) : await (await fetch(new URL(ref, href))).json();
      return { text, map: sm as SourceMap };
    } catch { return null; }
  })());
  return map.served.get(href)!;
}
/** A stamp's file (from the repository's root, or the app's when there is no repository) as a project file. */
function stamped(map: SheetMap, path: string): string | null {
  const tail = path.replace(/^(?:\.\.?\/)+/, '');
  if (map.sources.includes(tail)) return tail;
  const hits = map.sources.filter(f => f.endsWith('/' + tail));
  return hits.length ? hits.sort((a, b) => a.length - b.length)[0]! : null;
}
// webpack's dev server marks each file's block in a served stylesheet: `!*** css …!./site/homepage.css ***!`
const MARKER = /!\*\*\* css [^\n]*?([^!\s]+) \*\*\*!/g;
/** A webpack marker's path (from the app's folder, which isn't known here) as a project file: the one file it ends. */
function marked(map: SheetMap, path: string): string | null {
  const tail = path.replace(/\?.*$/, '').replace(/^(?:\.\.?\/)+/, '');
  const hits = map.sheets.filter(f => f === tail || f.endsWith('/' + tail));
  return hits.length ? hits.sort((a, b) => a.length - b.length)[0]! : null;
}
/** The project file a page's rule was written in, from the project root; null when it can't be told. */
async function fileOf(root: string, map: SheetMap, found: Found): Promise<string | null> {
  const clean = (path: string) => {
    const p = decodeURI(String(path).replace(/^(?:turbopack:\/\/\/)+/, '').replace(/^file:\/\//, '').replace(/^webpack:\/\/[^/]*\//, '').replace(/^\[project\]\//, '').replace(/^\.\//, '').replace(/\?.*$/, ''));
    const r = relative(root, p.startsWith('/') ? p : resolve(root, p));
    return r.startsWith('..') || /node_modules/.test(r) ? null : r;
  };
  if (found.dev) return CSS.test(found.dev.replace(/\?.*$/, '')) ? clean(found.dev) : null;
  if (!found.href) return null;
  const got = await served(map, found.href);
  if (!got) return null;
  // the served text as written (minified or not): spaces around combinators and the pseudo-element's colons may differ
  const esc = found.selectorText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s*([>+~,])\s*/g, '\\s*$1\\s*').replace(/\s+/g, '\\s+').replace(/::(before|after)/g, '::?$1');
  const at = [...got.text.matchAll(new RegExp(`(?:^|[\\n};{])[ \\t]*(${esc})\\s*\\{`, 'g'))][found.nth];
  if (!at) return null;
  const start = at.index! + at[0].indexOf(at[1]!);
  if (!got.map) {
    const mark = [...got.text.slice(0, start).matchAll(MARKER)].at(-1);
    return mark ? marked(map, mark[1]!) : null;
  }
  const before = got.text.slice(0, start), line = before.split('\n').length - 1, column = start - (before.lastIndexOf('\n') + 1);
  const sm = got.map;
  let source: string | null = null;
  if (sm.sections) {
    const section = sm.sections.filter(x => x.offset.line < line || x.offset.line === line && (x.offset.column ?? 0) <= column).at(-1);
    if (section) source = section.map.sources.length === 1 ? section.map.sources[0]! : sourceAt(section.map, line - section.offset.line, line === section.offset.line ? column - (section.offset.column ?? 0) : column);
  } else source = sm.sources.length === 1 ? sm.sources[0]! : sourceAt(sm, line, column);
  return source ? clean(source) : null;
}

// what a person notices first: size and place, then paint, then the box, then the rest
const WEIGHT = [/^(?:height|width|min-|max-)/, /^(?:top|right|bottom|left|inset|z-index|position|display)$/, /^background|^color$|^border|^box-shadow/, /^(?:margin|padding)/];
const weight = (prop: string) => { const i = WEIGHT.findIndex(re => re.test(prop)); return i < 0 ? WEIGHT.length : i; };
const short = (v: string) => { const t = v === 'rgba(0, 0, 0, 0)' ? 'transparent' : v; return t.length > 48 ? t.slice(0, 48) + '…' : t; };
/** `height: 50px (21px without it)`, by what shows most; four sides or corners of one box said once (`padding: 0 16px`). */
function said(changed: [string, string, string][]): string[] {
  const own = changed.filter(([k]) => !k.includes(' '));
  const sides = /^(?:(?:padding|margin)-(?:top|right|bottom|left)|border-(?:top|right|bottom|left)-(?:width|color|style)|border-(?:top|bottom)-(?:left|right)-radius)$/;
  const family = (k: string) => k.startsWith('padding') ? 'padding' : k.startsWith('margin') ? 'margin' : k.endsWith('radius') ? 'border-radius' : `border-${k.split('-').at(-1)}`;
  const side = (k: string) => k.endsWith('radius') ? k.replace(/^border-|-radius$/g, '') : k.replace(/^(?:padding|margin|border)-/, '').split('-')[0]!;
  const box = new Map<string, Map<string, [string, string]>>();
  const rest: [string, string, string][] = [];
  for (const [k, a, b] of own) { if (sides.test(k)) box.set(family(k), (box.get(family(k)) ?? new Map()).set(side(k), [a, b])); else rest.push([k, a, b]); }
  for (const [prop, by] of box) {
    const order = prop === 'border-radius' ? ['top-left', 'top-right', 'bottom-right', 'bottom-left'] : ['top', 'right', 'bottom', 'left'];
    const v = (i: 0 | 1) => { const all = order.map(s => by.get(s)?.[i] ?? '·'); return all.every(x => x === all[0]) ? all[0]! : all.join(' '); };
    rest.push([prop, v(0), v(1)]);
  }
  rest.sort(([a], [b]) => weight(a) - weight(b));
  return rest.map(([k, a, b]) => `${k}: ${short(a)} (${b ? short(b) : 'unset'} without it)`);
}
/** What it does to the element's ::before and ::after: a mark drawn, one taken away, or one restyled. */
function marks(changed: [string, string, string][]): string[] {
  const out: string[] = [];
  for (const at of ['::before', '::after']) {
    const here = changed.filter(([k]) => k.startsWith(at + ' '));
    if (!here.length) continue;
    const content = here.find(([k]) => k.endsWith(' content'));
    if (content && content[2] === 'none') out.push(`draws a ${at} mark`);
    else if (content && content[1] === 'none') out.push(`takes away the element's ${at} mark`);
    else out.push(`restyles its ${at} mark (${here.slice(0, 2).map(([k, a]) => `${k.split(' ')[1]}: ${short(a)}`).join(', ')})`);
  }
  return out;
}

/** The foreign rules on the page as it is now, proved. `came` names the route the page came from by a click; `from`,
 * the stylesheets that route had, so only those are said to be left from it. */
export async function sheetCollisions(page: Page, root: string, map: SheetMap, came?: { route: string; sheets: Set<string> }): Promise<CraftRecord[]> {
  const found = await page.evaluate(READ).catch(() => [] as Found[]) as Found[];
  if (!found.length) return [];
  type Link = { file: string; line: number; column: number; component: string | null };
  const chains = new Map<string, Promise<Link[]>>();
  const chainOf = (key: string) => {
    if (!chains.has(key)) chains.set(key, ask<Link[]>(page, { op: 'chain', key }).catch(() => []));
    return chains.get(key)!;
  };
  const norm = (f: string) => { const r = relative(root, resolve(root, f)); return r.startsWith('..') ? null : r; };
  const reach = new Map<string, Set<string>>();
  // the code that brings the stylesheet goes with the element: an importer on its chain, one that imports a file on
  // the chain (a server page rendering a client component), or one a file on the chain imports (a child's stylesheet).
  // The app's root file imports everything in a statically bundled app, so it never counts this way
  const goesWith = (brought: Set<string>, files: string[]) => [...brought].some(importer =>
    files.includes(importer) || closure(map, importer, reach).has(files[0]!) && !map.roots.has(importer) || files.some(f => !map.roots.has(f) && closure(map, f, reach).has(importer)));
  const merged = new Map<string, { rule: Found; file: string; owner: string | undefined; key: string; at: Link; changed: [string, string, string][] }>();
  let places = 0;
  for (const rule of found) {
    if (places >= PLACES_CAP) break;
    const file = await fileOf(root, map, rule);
    if (!file || MODULE.test(file)) continue;
    if (came && !came.sheets.has(file)) continue;
    const brought = map.importers.get(file);
    if (!brought?.size) continue; // nothing found that imports it: plumber can't tell whose it is
    const foreign: { key: string; at: Link }[] = [];
    for (const [n, key] of rule.elements.entries()) {
      let chain = await chainOf(key);
      // no owner chain from the overlay: the stamps on the element and around it say where they were written
      if (!chain.length) chain = (rule.stamps[n] ?? []).map(stamp => { const m = /^(.*):(\d+):(\d+)$/.exec(decodeURIComponent(stamp)); const file = m && stamped(map, m[1]!); return file ? { file, line: Number(m![2]), column: Number(m![3]), component: null as string | null } : null; }).filter((l): l is Link => !!l);
      // a package's frame in the chain (a router's Link, a dialog's trigger) is passed over; the app's own files decide
      const links = chain.map(link => ({ ...link, file: norm(link.file) })).filter((link): link is Link => !!link.file && !/node_modules/.test(link.file));
      if (!links.length || chain[0] && /node_modules/.test(chain[0].file)) continue;
      // on every page of this element's app
      if (map.global.get(file)?.has(map.appOf(links[0]!.file))) continue;
      if (goesWith(brought, links.map(link => link.file))) continue;
      foreign.push({ key, at: links[0]! });
    }
    if (!foreign.length) continue;
    const changes = await page.evaluate(`${PROVE}(${JSON.stringify({ id: rule.id, keys: foreign.map(f => f.key), props: rule.props, pseudo: !!rule.pseudo })})`).catch(() => [] as [string, string, string][][]) as [string, string, string][][];
    for (const [i, el] of foreign.entries()) {
      const changed = changes[i] ?? [];
      if (!changed.length) continue;
      // one element, one class, one stylesheet: its rule and its ::before rule are one finding
      const id = `${el.at.file}:${el.at.line}:${el.at.column}:${rule.cls}:${file}`;
      const held = merged.get(id);
      if (held) { for (const c of changed) if (!held.changed.some(([k]) => k === c[0])) held.changed.push(c); continue; }
      merged.set(id, { rule, file, owner: [...brought].sort()[0], key: el.key, at: el.at, changed: [...changed] });
      places++;
    }
  }
  const records: CraftRecord[] = [];
  for (const { rule, file, owner, key, at, changed } of merged.values()) {
    const lines = said(changed), drawn = marks(changed);
    if (!lines.length && !drawn.length) continue;
    const where = came ? `stays loaded after coming from ${came.route}` : 'loads on this page';
    const what = [...lines.slice(0, 4), ...(lines.length > 4 ? [`${lines.length - 4} more`] : []), ...drawn].join(', ');
    records.push({
      rule: SHEETS_RULE,
      title: `\`.${rule.cls}\` here also gets \`.${rule.cls}\` from ${file}${came ? `, left from ${came.route}` : ''}`,
      because: `${file} styles \`.${rule.cls}\` for ${owner ?? 'another part of the app'}, and it ${where}, though nothing that draws this element brings it. Here it sets ${what}.`,
      action: `Rename \`.${rule.cls}\` where this element is written (${at.file}:${at.line}) and in its stylesheet, or scope \`${rule.selector.replace(/::?(?:before|after)$/, '')}\` in ${file} to the page it belongs to.`,
      text: `.${rule.cls}`, value: null, confidence: 1,
      evidence: { sheet: file, selector: rule.selector, changed: changed.map(([k, a, b]) => ({ prop: k, with: a, without: b })), ...(came ? { came: came.route } : {}) },
      suggest: { kind: 'advice', text: `Rename .${rule.cls} or scope ${rule.selector}`, why: 'A new class name is a naming decision: plumber names both rules.' },
      path: key, by: 'rule', soft: false, tier: 2,
      file: at.file, line: at.line, column: at.column, component: at.component, tag: key.split('>').at(-1)!.split(':')[0]!, count: 1,
    });
  }
  return records;
}

// in the page: the project stylesheets it has now, by what plumber can name them with (a dev id or an address)
const SHEETS = `(() => [...document.styleSheets].filter(s => !s.disabled && !s.ownerNode?.closest?.('plumb-overlay')).map(s => s.ownerNode?.dataset?.viteDevId ?? s.href).filter(Boolean))()`;

/** Open the first route, then go to each other one by its own link on the page, and check the page that arrives for
 *  stylesheets the first route brought. Routes no link reaches are returned by name. */
export async function carriedSheets(browser: Browser, base: string, routes: string[], root: string, map: SheetMap, timeout: number, viewport: { width: number; height: number }): Promise<{ found: Map<string, CraftRecord[]>; unreached: string[] }> {
  const found = new Map<string, CraftRecord[]>(), unreached: string[] = [];
  if (routes.length < 2) return { found, unreached };
  const start = new URL(routes[0]!, base);
  const path = (u: URL) => u.pathname.replace(/\/$/, '') + u.search;
  const page = await browser.newPage({ reducedMotion: 'no-preference', viewport });
  const here = (u: URL) => new URL(page.url()).pathname.replace(/\/$/, '') === u.pathname.replace(/\/$/, '');
  // what the first route has: only these can be left from it
  const had = new Set<string>();
  let fresh = true;
  try {
    for (const route of routes.slice(1, 9)) {
      const target = new URL(route, base);
      // one load of the first route; back to it in the same document between routes, a new load only if back fails
      if (!fresh) { await page.goBack({ timeout: 10000 }).catch(() => null); fresh = !here(start) || !await page.evaluate(() => !!(window as unknown as { __plumbStayed?: boolean }).__plumbStayed).catch(() => false); }
      if (fresh) {
        await open(page, start.href, timeout, true);
        await settle(page, Math.min(timeout, 15000));
        if (!had.size) for (const id of await page.evaluate(SHEETS).catch(() => [] as string[]) as string[]) for (const f of await fileOfSheet(root, map, id)) had.add(f);
        fresh = false;
      } else await settle(page, Math.min(timeout, 5000));
      // the page's own link to the route, clicked as a person would: a client-side move, not a new load
      const clicked = await page.evaluate((want: string) => {
        (window as unknown as { __plumbStayed?: boolean }).__plumbStayed = true;
        const link = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].find(a => {
          if (a.closest('plumb-overlay, [inert]') || a.target === '_blank' || a.hasAttribute('download')) return false;
          const u = new URL(a.href, location.href);
          return u.origin === location.origin && u.pathname.replace(/\/$/, '') + (want.includes('?') ? u.search : '') === want;
        });
        if (!link) return false;
        link.click();
        return true;
      }, path(target)).catch(() => false);
      if (!clicked) { unreached.push(route); continue; }
      await page.waitForURL(url => url.pathname.replace(/\/$/, '') === target.pathname.replace(/\/$/, ''), { timeout: 10000 }).catch(() => {});
      // landed where it meant to, in the same document (a click that loaded the page anew carries nothing over)
      if (!here(target)) { unreached.push(route); fresh = true; continue; }
      await settle(page, Math.min(timeout, 15000));
      if (!await page.evaluate(() => !!(window as unknown as { __plumbStayed?: boolean }).__plumbStayed).catch(() => false)) { fresh = true; continue; }
      const records = await sheetCollisions(page, root, map, { route: start.pathname, sheets: had }).catch(() => []);
      if (records.length) found.set(route, records);
    }
  } finally { await page.close().catch(() => {}); }
  return { found, unreached };
}

/** The project files a served stylesheet holds: its dev id's file, or every source its map names. */
async function fileOfSheet(root: string, map: SheetMap, id: string): Promise<string[]> {
  const clean = (path: string) => {
    const p = decodeURI(String(path).replace(/^(?:turbopack:\/\/\/)+/, '').replace(/^file:\/\//, '').replace(/^webpack:\/\/[^/]*\//, '').replace(/^\[project\]\//, '').replace(/^\.\//, '').replace(/\?.*$/, ''));
    const r = relative(root, p.startsWith('/') ? p : resolve(root, p));
    return r.startsWith('..') || /node_modules/.test(r) ? null : r;
  };
  if (!/^https?:/.test(id)) { const f = clean(id); return f ? [f] : []; }
  const got = await served(map, id);
  if (got && !got.map) return [...new Set([...got.text.matchAll(MARKER)].map(m => marked(map, m[1]!)).filter((f): f is string => !!f))];
  const sources = got?.map ? (got.map.sections ? got.map.sections.flatMap(s => s.map.sources) : got.map.sources) : [];
  return sources.map(clean).filter((f): f is string => !!f && CSS.test(f));
}
