/**
 * Two stylesheets that style one class name for two different things.
 *
 * An app's global stylesheet styles `.bar` as its sticky top bar; a page written later reuses `bar` for its chart's
 * bars and styles it again in its own stylesheet. The page's rule sets what its author thought of (position, padding),
 * and every property of the global rule it doesn't set still lands on the new element: the chart's bars keep the top
 * bar's height, top and z-index. Nothing in either file is wrong alone (a design-system team's round 8: `.bar`, `.chip`
 * and `.vd` broke three pages; plumber's own changelog, whose install row turned into the homepage's well after a
 * click from the homepage). Neon's design, 2026-12-15 (session notes, turns 15 and 16).
 *
 * Read from the stylesheets plumber already lowers, a class's plain rules only (no media query, state or theme gate).
 * A collision needs:
 * - a global stylesheet (the app's entry stylesheet, one a root layout or entry file imports, or one those import)
 *   that styles the class unscoped, and a page's stylesheet (imported by a page or component) that styles it too;
 * - a page rule that redefines the class rather than adjusting it: written unscoped as a fresh definition, laying the
 *   element out another way (sticky against relative, flex against grid, row against column), resetting what the
 *   global rule sets (`padding: 0`, `background: none`), repainting half of it (its own text colour on the global
 *   fill, or its own fill under the global text colour), or overriding it across three kinds of property at once
 *   (layout, box, paint, type);
 * - something that leaks: a property of the global rule the page rule doesn't set, or the global rule's drawn
 *   ::before / ::after.
 *
 * Quiet on purpose: CSS Modules (their names are the file's own), a scoped rule that places, compacts or re-skins a
 * shared class (`.toolbar .btn { margin-left: auto }`, `.banner .btn { background; color }`), modifiers and states
 * (`.chip.active`, `.chip:hover`), theme gates (`.dark .chip`, `:root[data-scheme="dark"] .chip`), media queries,
 * utilities, a rule written for one element (`header.bar`), two pages' stylesheets (they may never load together:
 * the drawn page can tell), and a stylesheet nothing imports.
 */
import { relative, dirname, basename } from 'node:path';
import type { Declaration, Finding, Site } from '../report.js';
import type { ClassSite } from '../collect/classes.js';
import type { StylesheetGraph } from '../collect/stylesheets.js';
import { makeFinding, count } from '../messages.js';

interface Rule { file: string; line: number; selector: string; scoped: boolean; tag: string | undefined; props: Map<string, string>; site: Site }
interface ClassRules { base: Rule[]; drawn: Rule[] }

const PLAIN = new Set(['selector', 'layer']);
const MODULE = /\.module\.(?:css|scss|sass|less)$/i;
// a theme or a mode anywhere in the selector: `.dark .chip`, `html.dark .chip`, `:root[data-scheme="dark"] .chip`
const THEME = /\.(?:dark|light)\b|\[data-(?:theme|mode|scheme|color-scheme)\b|\.theme-[\w-]+/i;
const PSEUDO = /:{1,2}(before|after)$/;
// a file that sets up the whole app: what it imports is on every page
const ROOT_FILE = /^(?:layout|_app|_document|main|index|app|root|entry-client|providers?)\.[cm]?[jt]sx?$/i;

// a shorthand and the longhands it sets (only these: `border-radius` is not part of `border`, `flex-direction` not of `flex`)
const sides = (p: string, end = '') => ['top', 'right', 'bottom', 'left'].map(s => `${p}-${s}${end}`);
const LONG: Record<string, string[]> = {
  padding: [...sides('padding'), 'padding-inline', 'padding-block', 'padding-inline-start', 'padding-inline-end', 'padding-block-start', 'padding-block-end'],
  margin: [...sides('margin'), 'margin-inline', 'margin-block', 'margin-inline-start', 'margin-inline-end', 'margin-block-start', 'margin-block-end'],
  'padding-inline': ['padding-left', 'padding-right', 'padding-inline-start', 'padding-inline-end'], 'padding-block': ['padding-top', 'padding-bottom', 'padding-block-start', 'padding-block-end'],
  'margin-inline': ['margin-left', 'margin-right', 'margin-inline-start', 'margin-inline-end'], 'margin-block': ['margin-top', 'margin-bottom', 'margin-block-start', 'margin-block-end'],
  inset: ['top', 'right', 'bottom', 'left', 'inset-inline', 'inset-block'],
  border: ['border-width', 'border-style', 'border-color', 'border-top', 'border-right', 'border-bottom', 'border-left', ...sides('border', '-width'), ...sides('border', '-style'), ...sides('border', '-color')],
  'border-width': sides('border', '-width'), 'border-style': sides('border', '-style'), 'border-color': sides('border', '-color'),
  'border-radius': ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'],
  background: ['background-color', 'background-image', 'background-position', 'background-size', 'background-repeat', 'background-clip', 'background-origin', 'background-attachment'],
  font: ['font-size', 'line-height', 'font-weight', 'font-family', 'font-style', 'font-variant', 'font-stretch'],
  flex: ['flex-grow', 'flex-shrink', 'flex-basis'], 'flex-flow': ['flex-direction', 'flex-wrap'], gap: ['row-gap', 'column-gap'],
  overflow: ['overflow-x', 'overflow-y'], outline: ['outline-width', 'outline-style', 'outline-color'],
  'place-items': ['align-items', 'justify-items'], 'place-content': ['align-content', 'justify-content'],
  'grid-template': ['grid-template-rows', 'grid-template-columns', 'grid-template-areas'],
};
/** `set` decides all of `prop` (itself, or a shorthand of it). A longhand alone leaves the rest of its shorthand. */
const covers = (set: string, prop: string) => set === prop || !!LONG[set]?.includes(prop);
const meets = (a: string, b: string) => covers(a, b) || covers(b, a);

const KIND: [string, RegExp][] = [
  ['layout', /^(?:display|position|float|flex|flex-|grid|grid-|align-|justify-|place-|order|gap|row-gap|column-gap|top|right|bottom|left|inset|z-index)/],
  ['box', /^(?:width|height|min-|max-|padding|margin|border-radius|border-[a-z-]*radius|aspect-ratio|box-sizing|overflow)/],
  ['paint', /^(?:background|color|border|outline|box-shadow|opacity|fill|stroke)/],
  ['type', /^(?:font|line-height|letter-spacing|text-|white-space|word-|tab-size)/],
];
const kindOf = (prop: string) => KIND.find(([, re]) => re.test(prop))?.[0] ?? 'other';
// what a person notices first when a rule leaks: size and place, then paint, then the rest
const WEIGHT = [/^(?:height|width|min-|max-)/, /^(?:top|right|bottom|left|inset|z-index|position)$/, /^background|^color$|^border|^box-shadow/, /^(?:margin|padding)/];
const weight = (prop: string) => { const i = WEIGHT.findIndex(re => re.test(prop)); return i < 0 ? WEIGHT.length : i; };
const RESET = /^(?:0(?:px|rem|em|%)?|none|transparent|auto|initial|unset|normal|static)$/i;
const placing = (v: string) => /^(?:sticky|fixed|absolute)$/.test(v) ? v : 'flow';
const flow = (v: string) => /flex/.test(v) ? 'flex' : /grid/.test(v) ? 'grid' : /table/.test(v) ? 'table' : v === 'none' ? 'none' : 'flow';

/** Split a selector list at its top-level commas (not the ones inside `:is(.a, .b)`). */
function selectors(list: string): string[] {
  const out: string[] = []; let depth = 0, start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === '(') depth++; else if (c === ')') depth--;
    else if (c === ',' && depth === 0) { out.push(list.slice(start, i).trim()); start = i + 1; }
  }
  out.push(list.slice(start).trim());
  return out.filter(Boolean);
}

/** The one class a selector styles, if it styles exactly one: `.log .bar` → bar, `.vd::before` → vd (drawn). */
function subject(selector: string): { name: string; scoped: boolean; tag: string | undefined; drawn: boolean } | undefined {
  if (THEME.test(selector)) return undefined;
  let flat = selector, prev;
  do { prev = flat; flat = flat.replace(/\([^()]*\)/g, ''); } while (flat !== prev);
  const parts = flat.trim().split(/\s*[>+~]\s*|\s+/).filter(Boolean);
  if (!parts.length) return undefined;
  const last = parts[parts.length - 1]!;
  const drawn = PSEUDO.test(last);
  // `:not()`, `:where()` and `:is()` (their insides already gone) don't change which class it is
  const core = last.replace(PSEUDO, '').replace(/:(?:not|where|is)\b/g, '');
  // a state (`:hover`), an attribute (`[aria-pressed]`) or a second class (`.chip.active`) makes it a modifier
  if (/:|\[/.test(core)) return undefined;
  const classes = [...core.matchAll(/\.([\w-]+)/g)].map(m => m[1]!);
  if (classes.length !== 1) return undefined;
  const tag = /^([a-z][\w-]*)/i.exec(core)?.[1]?.toLowerCase();
  return { name: classes[0]!, scoped: parts.length > 1, tag, drawn };
}

export function classCollisions(root: string, declarations: Declaration[], sites: ClassSite[], graph: StylesheetGraph): Finding[] {
  const project = new Set([...graph.files.values()].filter(sheet => sheet.sourceOrigin === 'project' && !MODULE.test(sheet.file)).map(sheet => sheet.file));
  const rules = new Map<string, Map<string, ClassRules>>();
  const byKey = new Map<string, Rule>();
  for (const d of declarations) {
    if (d.origin !== 'stylesheet' && d.origin !== 'apply' || d.sourceOrigin === 'framework' || !project.has(d.site.file) || d.prop.startsWith('--')) continue;
    if (!d.when.every(w => PLAIN.has(w.kind) || w.kind === 'pseudo' && /^:{1,2}(before|after)$/.test(w.text))) continue;
    if (d.when.some(w => w.kind === 'layer' && /utilities|base/.test(w.text))) continue;
    for (const selector of selectors(d.owner.name)) {
      const s = subject(selector);
      if (!s) continue;
      // one rule per selector and file: a rule over several lines, or the same selector twice, is one rule
      const key = `${d.site.file}\0${selector}\0${d.when.filter(w => w.kind === 'layer').map(w => w.text).join()}`;
      let rule = byKey.get(key);
      if (!rule) {
        rule = { file: d.site.file, line: d.site.line, selector, scoped: s.scoped, tag: s.tag, props: new Map(), site: d.site };
        byKey.set(key, rule);
        const files = rules.get(s.name) ?? new Map<string, ClassRules>();
        const here = files.get(d.site.file) ?? { base: [], drawn: [] };
        (s.drawn ? here.drawn : here.base).push(rule);
        files.set(d.site.file, here); rules.set(s.name, files);
      }
      rule.props.set(d.prop, d.value.trim());
      if (d.site.line < rule.line) { rule.line = d.site.line; rule.site = d.site; }
    }
  }
  // which stylesheets are on every page (global) and which a page brings (local); one nothing imports is neither
  const reachOf = new Map<string, 'global' | 'local' | undefined>();
  // the app's root files are the highest ones: a page folder's own `index.tsx` is not the app's
  const depth = (file: string) => relative(root, file).split('/').length;
  const rootFiles = [...graph.files.values()].flatMap(sheet => sheet.reached.map(r => r.from)).filter((f): f is string => !!f && ROOT_FILE.test(basename(f)));
  const top = rootFiles.length ? Math.min(...rootFiles.map(depth)) : 0;
  const reach = (file: string, seen = new Set<string>()): 'global' | 'local' | undefined => {
    if (reachOf.has(file)) return reachOf.get(file);
    if (seen.has(file)) return undefined;
    seen.add(file);
    const sheet = graph.files.get(file);
    let found: 'global' | 'local' | undefined;
    for (const r of sheet?.reached ?? []) {
      if (r.kind === 'entry') { found = 'global'; break; }
      if (!r.from) continue;
      if (/\.(?:css|scss|sass|less|pcss)$/i.test(r.from)) { const up = reach(r.from, seen); if (up === 'global') { found = 'global'; break; } if (up) found ??= up; continue; }
      if (ROOT_FILE.test(basename(r.from)) && depth(r.from) === top) { found = 'global'; break; }
      found ??= 'local';
    }
    reachOf.set(file, found);
    return found;
  };
  const importers = (file: string) => new Set((graph.files.get(file)?.reached ?? []).map(r => r.from).filter((f): f is string => !!f));
  const usesOf = new Map<string, ClassSite[]>();
  for (const site of sites) if (!site.opaque) usesOf.set(site.token, [...usesOf.get(site.token) ?? [], site]);
  const path = (file: string) => relative(root, file) || file;
  const findings: Finding[] = [];
  for (const [name, files] of rules) {
    if (files.size < 2) continue;
    for (const [oldFile, old] of files) {
      if (reach(oldFile) !== 'global') continue;
      // the global rule: unscoped and for any element (`header.bar` is for the header only)
      const first = old.base.find(r => !r.scoped && !r.tag);
      const dots = old.drawn.filter(r => !r.scoped && !r.tag && r.props.has('content') && !/^(?:none|normal)$/.test(r.props.get('content')!));
      if (!first && !dots.length) continue;
      for (const [newFile, fresh] of files) {
        if (newFile === oldFile || reach(newFile) !== 'local') continue;
        const redefining = fresh.base.filter(rule => {
          if (!rule.scoped) return true;
          if (!first) return false;
          const over = [...rule.props].filter(([p, v]) => [...first.props].some(([q, w]) => meets(p, q) && w !== v));
          const position = rule.props.get('position'), display = rule.props.get('display'), direction = rule.props.get('flex-direction');
          const was = (p: string) => first.props.get(p);
          if (position && was('position') && placing(position) !== placing(was('position')!)) return true;
          if (display && was('display') && flow(display) !== flow(was('display')!)) return true;
          if (direction && was('flex-direction') && direction.startsWith('column') !== was('flex-direction')!.startsWith('column')) return true;
          if (over.some(([p, v]) => RESET.test(v) && first.props.has(p) && !RESET.test(first.props.get(p)!))) return true;
          // half a repaint: the page gives the words a colour of its own and keeps the global fill, or the other way
          // round, so the two never were chosen together (the Rules page's green words on the global grey chip)
          const paints = (props: Map<string, string>, what: 'ink' | 'fill') => [...props.keys()].some(p => what === 'ink' ? p === 'color' : p === 'background' || p === 'background-color');
          if (paints(first.props, 'ink') && paints(first.props, 'fill') && paints(rule.props, 'ink') !== paints(rule.props, 'fill')) return true;
          return new Set(over.map(([p]) => kindOf(p))).size >= 3;
        });
        if (!redefining.length) continue;
        // what the page's rules set, together: what's left of the global rule leaks
        const set = new Map(redefining.flatMap(rule => [...rule.props]));
        const leak = first ? [...first.props].filter(([p]) => ![...set.keys()].some(s => covers(s, p))).sort(([a], [b]) => weight(a) - weight(b)) : [];
        const drawnHere = fresh.drawn.length ? [] : dots;
        if (!leak.length && !drawnHere.length) continue;
        const rule = redefining[0]!;
        const from = importers(newFile);
        const uses = (usesOf.get(name) ?? []).filter(site => from.has(site.file) || dirname(site.file) === dirname(newFile));
        const at = uses.length ? uses : [rule.site];
        const said = leak.slice(0, 4).map(([p, v]) => `${p}: ${v}`);
        const more = leak.length > 4 ? ` and ${count(leak.length - 4, 'more property', 'more properties')}` : '';
        const globalAt = first ?? drawnHere[0]!;
        const pseudo = drawnHere.length ? `::${PSEUDO.exec(drawnHere[0]!.selector)?.[1] ?? 'before'}` : '';
        const still = [leak.length ? `sets ${said.join(', ')}${more}` : '', drawnHere.length ? `draws a ${pseudo} mark${first ? ` (${path(drawnHere[0]!.file)}:${drawnHere[0]!.line})` : ''}` : ''].filter(Boolean).join(', and ');
        findings.push(makeFinding({
          key: `cascade/class-collision:${name}:${path(oldFile)}:${path(newFile)}`, rule: 'cascade/class-collision', family: 'existence', severity: 'warn',
          sites: at.map(site => ({ file: site.file, line: site.line, column: site.column, text: site.text })),
          declaration: { prop: 'class', value: name, refs: [], when: [], site: rule.site, owner: { kind: 'element', name: rule.selector }, origin: 'class', sourceOrigin: 'project' },
          occurrences: [], decisions: [],
          title: `\`.${name}\` here also gets the global rule in ${path(oldFile)}`,
          because: `Two stylesheets style \`.${name}\` for different things. ${path(newFile)}:${rule.line} sets ${[...set.keys()].slice(0, 4).join(', ')}; the global rule (${path(globalAt.file)}:${globalAt.line}) still ${still} here.`,
          action: `Rename \`.${name}\` in ${path(newFile)} and where it is used, or scope \`.${name}\` in ${path(oldFile)} to the element it belongs to.`,
        }));
      }
    }
  }
  return findings;
}
