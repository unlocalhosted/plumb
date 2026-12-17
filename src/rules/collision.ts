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

interface Rule { file: string; line: number; selector: string; scoped: boolean; tag: string | undefined; layer: string | undefined; props: Map<string, string>; important: Set<string>; site: Site }
interface ClassRules { base: Rule[]; drawn: Rule[] }

const PLAIN = new Set(['selector', 'layer']);
export const MODULE = /\.module\.(?:css|scss|sass|less)$/i;
// a theme or a mode anywhere in the selector: `.dark .chip`, `html.dark .chip`, `:root[data-scheme="dark"] .chip`
const THEME = /\.(?:dark|light)\b|\[data-(?:theme|mode|scheme|color-scheme)\b|\.theme-[\w-]+/i;
const PSEUDO = /:{1,2}(before|after)$/;
// a file that sets up the whole app: what it imports is on every page
export const ROOT_FILE = /^(?:layout|_app|_document|main|index|app|root|entry-client|providers?)\.[cm]?[jt]sx?$/i;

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

/** How strongly a selector matches, as the cascade counts it: ids, classes (attributes, states), elements. */
function specificity(selector: string): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  let rest = selector;
  // `:where()` counts nothing; `:is()`, `:not()` and `:has()` count their strongest argument
  rest = rest.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '');
  rest = rest.replace(/:(?:is|not|has|matches)\(((?:[^()]|\([^()]*\))*)\)/g, (_, inner: string) => {
    const best = selectors(inner).map(specificity).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0] ?? [0, 0, 0];
    out[0] += best[0]; out[1] += best[1]; out[2] += best[2];
    return '';
  });
  // attribute values can hold `#` or words: counted once each, then taken out
  out[1] += (rest.match(/\[[^\]]*\]/g) ?? []).length;
  rest = rest.replace(/\[[^\]]*\]/g, '');
  out[0] += (rest.match(/#[\w-]+/g) ?? []).length;
  out[1] += (rest.match(/\.[\w-]+|(?<!:):(?!:)[\w-]+/g) ?? []).length;
  out[2] += (rest.match(/(?:^|[\s>+~(])[a-z][\w-]*/gi) ?? []).length + (rest.match(/::[\w-]+/g) ?? []).length;
  return out;
}
const stronger = (a: [number, number, number], b: [number, number, number]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const IMPORTANT = /\s*!important\s*$/i;
// a folder that holds pages or features: a stylesheet there belongs to them, even when a barrel pulls it in globally
export const PAGEISH = /(?:^|\/)(?:pages|routes|views|screens|features|sections|modules)\//i;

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

/**
 * The files that set up the whole app: what they import is on every page. `_app`, `_document`, `main`, `root` and
 * `entry-client` wherever they are; a `layout`, `index`, `App` or `providers` file only at the shallowest place that
 * kind of file is found (a route segment's own layout, or a page folder's `index.tsx`, is not the app's).
 */
export function appRoots(candidates: Iterable<string>, root: string): Set<string> {
  const depth = (f: string) => relative(root, f).split('/').length;
  const stem = (f: string) => basename(f).replace(/\.[^.]+$/, '').toLowerCase();
  const files = [...new Set(candidates)].filter(f => ROOT_FILE.test(basename(f)) && !/node_modules/.test(f));
  const least = new Map<string, number>();
  for (const f of files) least.set(stem(f), Math.min(least.get(stem(f)) ?? Infinity, depth(f)));
  return new Set(files.filter(f => /^(?:_app|_document|main|root|entry-client)$/.test(stem(f)) || depth(f) === least.get(stem(f))));
}

/** Which stylesheets are on every page (global), which a page brings (local), and the order the cascade reads them in. */
function sheetReach(root: string, graph: StylesheetGraph, sites: ClassSite[]) {
  const isCss = (f: string) => /\.(?:css|scss|sass|less|pcss)$/i.test(f);
  const roots = appRoots([...graph.files.values()].flatMap(sheet => sheet.reached.map(r => r.from)).filter((f): f is string => !!f && !isCss(f)), root);
  // the order the cascade reads the app's stylesheets in: an @import's rules come before the importer's own
  const seq = new Map<string, number>();
  let n = 0;
  const visiting = new Set<string>();
  const visit = (file: string) => {
    if (seq.has(file) || visiting.has(file)) return;
    visiting.add(file);
    for (const item of graph.files.get(file)?.imports ?? []) if (!item.reference) visit(item.file);
    visiting.delete(file);
    seq.set(file, ++n);
  };
  for (const sheet of graph.files.values()) if (sheet.reached.some(r => r.kind === 'entry' || r.from && roots.has(r.from))) visit(sheet.file);
  // a page's stylesheet pulled into the global one by an @import barrel: in a page folder, or named for the page beside
  // it that uses it (`spend.css` next to `Spend.tsx`)
  const beside = new Set(sites.map(site => `${dirname(site.file)}/${basename(site.file).replace(/\.[^.]+$/, '').toLowerCase()}`));
  const pageSheet = (file: string) => PAGEISH.test(relative(root, file)) || !ROOT_FILE.test(basename(file).replace(/\.[^.]+$/, '.tsx')) && beside.has(`${dirname(file)}/${basename(file).replace(/\.[^.]+$/, '').toLowerCase()}`);
  const reachOf = new Map<string, 'global' | 'local' | undefined>();
  const reach = (file: string, seen = new Set<string>()): 'global' | 'local' | undefined => {
    if (reachOf.has(file)) return reachOf.get(file);
    if (seen.has(file)) return undefined;
    seen.add(file);
    let found: 'global' | 'local' | undefined;
    for (const r of graph.files.get(file)?.reached ?? []) {
      if (r.kind === 'entry') { found = 'global'; break; }
      if (!r.from) continue;
      if (isCss(r.from)) {
        const up = reach(r.from, seen);
        // in a barrel, a page's own stylesheet stays the page's, though it loads everywhere
        if (up === 'global' && pageSheet(file)) { found ??= 'local'; continue; }
        if (up === 'global') { found = 'global'; break; }
        if (up) found ??= up;
        continue;
      }
      if (roots.has(r.from)) { found = 'global'; break; }
      found ??= 'local';
    }
    reachOf.set(file, found);
    return found;
  };
  return { reach, seq, layers: layerOrder(graph, seq) };
}

/**
 * Where each named layer stands in the cascade: the place its name first appears, in the order the stylesheets load
 * (`@layer a, b;`, `@layer a { … }`, `@import … layer(a)`), nested names dotted (`a.b`). A later layer wins.
 */
function layerOrder(graph: StylesheetGraph, seq: Map<string, number>): Map<string, number> {
  const order = new Map<string, number>();
  const add = (name: string) => { if (!order.has(name)) order.set(name, order.size); };
  const done = new Set<string>();
  // one file in the order the browser reads it: its text from the top, an @import's file where the @import stands
  const read = (file: string, under: string) => {
    if (done.has(file)) return;
    done.add(file);
    const sheet = graph.files.get(file);
    const css = (sheet?.css ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
    const stack: (string | null)[] = under ? [under] : [];
    const path = () => stack.filter((x): x is string => !!x).join('.');
    const at = (name: string) => (path() ? path() + '.' : '') + name.trim();
    const token = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"][^;]*;|@layer\s+([\w.,\s-]+?)\s*;|@layer\s+([\w.-]+)\s*\{|@layer\s*\{|\{|\}/g;
    for (const m of css.matchAll(token)) {
      if (m[1] !== undefined) {
        const layer = /\blayer\(\s*([\w.-]+)\s*\)/.exec(m[0])?.[1];
        if (layer) add(at(layer));
        const item = sheet?.imports.find(i => i.specifier === m[1] && !i.reference);
        if (item) read(item.file, layer ? at(layer) : path());
      }
      else if (m[2]) for (const name of m[2].split(',')) { if (name.trim()) add(at(name)); }
      else if (m[3]) { add(at(m[3])); stack.push(m[3].trim()); }
      else if (m[0] !== '}') stack.push(null);
      else stack.pop();
    }
  };
  const imported = new Set([...graph.files.values()].flatMap(sheet => sheet.imports.filter(i => !i.reference).map(i => i.file)));
  const tops = [...seq.keys()].sort((a, b) => seq.get(a)! - seq.get(b)!);
  for (const file of tops) if (!imported.has(file)) read(file, '');
  for (const file of tops) read(file, '');
  return order;
}

/** Which of two named layers wins for normal declarations: 1 the first, -1 the second, 0 not known. A rule directly in
 *  a layer beats one in a layer nested inside it. */
function laterLayer(order: Map<string, number>, a: string, b: string): number {
  const x = a.split('.'), y = b.split('.');
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  if (i === x.length || i === y.length) return x.length < y.length ? 1 : -1;
  const ox = order.get(x.slice(0, i + 1).join('.')), oy = order.get(y.slice(0, i + 1).join('.'));
  return ox === undefined || oy === undefined ? 0 : ox > oy ? 1 : -1;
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
        const layer = d.when.filter(w => w.kind === 'layer').map(w => w.text).join('.') || undefined;
        rule = { file: d.site.file, line: d.site.line, selector, scoped: s.scoped, tag: s.tag, layer, props: new Map(), important: new Set(), site: d.site };
        byKey.set(key, rule);
        const files = rules.get(s.name) ?? new Map<string, ClassRules>();
        const here = files.get(d.site.file) ?? { base: [], drawn: [] };
        (s.drawn ? here.drawn : here.base).push(rule);
        files.set(d.site.file, here); rules.set(s.name, files);
      }
      rule.props.set(d.prop, d.value.trim().replace(IMPORTANT, ''));
      if (IMPORTANT.test(d.value)) rule.important.add(d.prop);
      if (d.site.line < rule.line) { rule.line = d.site.line; rule.site = d.site; }
    }
  }
  const { reach, seq, layers } = sheetReach(root, graph, sites);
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
      const unscoped = old.base.filter(r => !r.scoped && !r.tag);
      const first = unscoped.find(r => !r.layer) ?? unscoped[0];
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
        // what a page's rule sets and still loses to the global one: !important, then layers, then specificity, then order
        // why the global rule wins on one property, in a designer's words, or null when it doesn't
        const winsOver = (rule: Rule, p: string, v: string): string | null => {
          if (!first) return null;
          for (const q of first.props.keys()) {
            if (!meets(p, q) || first.props.get(q) === v) continue;
            const theirs = first.important.has(q), ours = rule.important.has(p);
            if (theirs !== ours) { if (theirs) return 'its value is marked `!important`'; continue; }
            // unlayered beats layered for normal declarations, the other way round for !important ones
            if (!!first.layer !== !!rule.layer) {
              if (theirs ? !!first.layer : !first.layer) return theirs ? `both are \`!important\`, and then the one in a layer (\`@layer ${first.layer}\`) wins` : `it sits outside any layer, and the page's rule sits in \`@layer ${rule.layer}\``;
              continue;
            }
            // two named layers: the one declared later wins, the other way round for !important ones
            if (first.layer && rule.layer && first.layer !== rule.layer) {
              const later = laterLayer(layers, first.layer, rule.layer);
              if (later !== 0 && (theirs ? later < 0 : later > 0)) return theirs ? `both are \`!important\`, and then the earlier layer wins: \`@layer ${first.layer}\` comes before \`@layer ${rule.layer}\`` : `\`@layer ${first.layer}\` comes after \`@layer ${rule.layer}\` in the order the layers are declared`;
              continue;
            }
            const by = stronger(specificity(first.selector), specificity(rule.selector));
            if (by) { if (by > 0) return `its selector \`${first.selector}\` is more specific than \`${rule.selector}\``; continue; }
            if (seq.has(newFile) && seq.has(oldFile) && seq.get(oldFile)! > seq.get(newFile)!) return 'it loads after the page\'s stylesheet';
          }
          return null;
        };
        const reasons = new Map<string, string>();
        const beats = (rule: Rule) => [...rule.props].filter(([p, v]) => { const why = winsOver(rule, p, v); if (why) reasons.set(p, why); return !!why; });
        const beaten = fresh.base.flatMap(rule => beats(rule));
        if (!redefining.length && !beaten.length) continue;
        // what the redefining rules set, together: what's left of the global rule leaks (a rule that only adjusts a
        // shared class keeps the rest on purpose)
        const set = new Map(redefining.flatMap(rule => [...rule.props]));
        const leak = first && redefining.length ? [...first.props].filter(([p]) => ![...set.keys()].some(s => covers(s, p))).sort(([a], [b]) => weight(a) - weight(b)) : [];
        const drawnHere = fresh.drawn.length || !redefining.length ? [] : dots;
        if (!leak.length && !drawnHere.length && !beaten.length) continue;
        const rule = redefining[0] ?? fresh.base.find(r => beats(r).length)!;
        const from = importers(newFile);
        const uses = (usesOf.get(name) ?? []).filter(site => from.has(site.file) || dirname(site.file) === dirname(newFile));
        const at = uses.length ? uses : [rule.site];
        const said = leak.slice(0, 4).map(([p, v]) => `${p}: ${v}`);
        const more = leak.length > 4 ? ` and ${count(leak.length - 4, 'more property', 'more properties')}` : '';
        const globalAt = first ?? drawnHere[0]!;
        const pseudo = drawnHere.length ? `::${PSEUDO.exec(drawnHere[0]!.selector)?.[1] ?? 'before'}` : '';
        const lost = beaten.slice(0, 3).map(([p, v]) => `${p}: ${v}`);
        const still = [leak.length ? `sets ${said.join(', ')}${more}` : '', lost.length ? `beats the page's own ${lost.join(', ')}${beaten.length > 3 ? ` and ${count(beaten.length - 3, 'more', 'more')}` : ''}` : '', drawnHere.length ? `draws a ${pseudo} mark${first ? ` (${path(drawnHere[0]!.file)}:${drawnHere[0]!.line})` : ''}` : ''].filter(Boolean).join(', and ');
        findings.push(makeFinding({
          key: `cascade/class-collision:${name}:${path(oldFile)}:${path(newFile)}`, rule: 'cascade/class-collision', family: 'existence', severity: 'warn',
          sites: at.map(site => ({ file: site.file, line: site.line, column: site.column, text: site.text })),
          declaration: { prop: 'class', value: name, refs: [], when: [], site: rule.site, owner: { kind: 'element', name: rule.selector }, origin: 'class', sourceOrigin: 'project' },
          occurrences: [], decisions: [],
          title: redefining.length ? `\`.${name}\` here also gets the global rule in ${path(oldFile)}` : `\`.${name}\`: the page's ${beaten.slice(0, 2).map(([p]) => p).join(', ')} lose${beaten.length === 1 ? 's' : ''} to the global rule in ${path(oldFile)}`,
          because: !redefining.length ? `${path(newFile)}:${rule.line} sets ${lost.join(', ')} on \`.${name}\`, but the global rule (${path(globalAt.file)}:${globalAt.line}) wins: ${[...new Set(beaten.map(([p]) => reasons.get(p)!))].slice(0, 2).join('; ')}. The page's value never shows.` : `Two stylesheets style \`.${name}\` for different things. ${path(newFile)}:${rule.line} sets ${[...(set.size ? set : new Map(beaten)).keys()].slice(0, 4).join(', ')}; the global rule (${path(globalAt.file)}:${globalAt.line}) still ${still} here.`,
          action: !redefining.length ? `Make the page's rule win where it is written (${path(newFile)}:${rule.line}): ${first?.important.size ? `take \`!important\` off the global \`.${name}\`, or ` : ''}${rule.layer ? `move it to a layer declared after \`${first?.layer ?? 'the global one'}\`, or out of its layer` : 'give it a more specific selector'}. Or rename \`.${name}\` on the page if it means something else there.` : `Rename \`.${name}\` in ${path(newFile)} and where it is used, or scope \`.${name}\` in ${path(oldFile)} to the element it belongs to.`,
        }));
      }
    }
  }
  return findings;
}

/**
 * A Tailwind utility that does nothing because a plain rule beats it. Tailwind 4 puts its utilities in
 * `@layer utilities`, and a rule outside any layer beats every layered one, whatever their order or specificity: on
 * `<span class="chip bg-emerald-100">`, an unlayered `.chip { background: #e5e7eb }` paints grey and the utility is
 * never seen. Its author meant the utility (it is the last word written on the element), so the finding sits there.
 *
 * Quiet for Tailwind 3 (its utilities are not layered: order decides), a utility marked `!important`, a rule inside a
 * layer, a scoped or gated rule (`.rules .chip`, `.dark .chip`, `@media`: whether it matches is the page's to say), and
 * CSS Modules.
 */
export function beatenUtilities(root: string, declarations: Declaration[], sites: (ClassSite & { declarations: Declaration[] })[], graph: StylesheetGraph, version: string | null): Finding[] {
  if (!version || parseInt(version, 10) < 4) return [];
  const project = new Set([...graph.files.values()].filter(sheet => sheet.sourceOrigin === 'project' && !MODULE.test(sheet.file)).map(sheet => sheet.file));
  // every class a plain, unscoped, unlayered rule styles, and what it sets
  const plain = new Map<string, Map<string, { value: string; site: Site; selector: string }>>();
  for (const d of declarations) {
    if (d.origin !== 'stylesheet' && d.origin !== 'apply' || d.sourceOrigin === 'framework' || !project.has(d.site.file) || d.prop.startsWith('--')) continue;
    if (!d.when.every(w => w.kind === 'selector')) continue;
    for (const selector of selectors(d.owner.name)) {
      const s = subject(selector);
      if (!s || s.scoped || s.tag || s.drawn) continue;
      const props = plain.get(s.name) ?? new Map();
      // the last one written wins, as in the browser (`@apply text-muted-foreground; color: var(--ink)` sets --ink)
      props.delete(d.prop); props.set(d.prop, { value: d.value.trim().replace(IMPORTANT, ''), site: d.site, selector });
      plain.set(s.name, props);
    }
  }
  if (!plain.size) return [];
  const flat = (value: string) => value.replace(/\s+/g, ' ').trim().toLowerCase();
  // the rule sets the very token the utility is named for or reads (`box-shadow: var(--shadow-lift)` beside
  // `shadow-lift`): the element looks as the utility meant, so nothing is lost worth saying
  const refs = (value: string) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(m => m[1]!).filter(name => !name.startsWith('--tw-'));
  const sameToken = (value: string, utility: ClassSite & { declarations: Declaration[] }) => {
    const base = utility.token.split(':').at(-1)!.replace(/^!|!$/g, '');
    const read = new Set([`--${base}`, ...utility.declarations.flatMap(d => refs(d.value))]);
    return refs(value).some(name => read.has(name));
  };
  // a rule reaches the element when its stylesheet is on every page, or the element's own file (or one beside it) brings it
  const { reach } = sheetReach(root, graph, sites);
  const brings = (sheet: string, file: string) => reach(sheet) === 'global' || (graph.files.get(sheet)?.reached ?? []).some(r => r.from === file || r.from && dirname(r.from) === dirname(file));
  // a utility that styles the element itself: not its children (`*:p-2`, `[&>svg]:text-white`) or a pseudo-element
  // (`before:`, `placeholder:`), which the class's rule never touches
  const onElement = (d: Declaration) => !d.when.some(w => w.kind === 'pseudo' && w.text.startsWith('::') || w.kind === 'selector' && /[>+~]|\s[^)]*$|::/.test(w.text.replace(/\([^()]*\)/g, '()')));
  const branches = (site: ClassSite) => site.conditions.filter(c => c.kind === 'branch').map(c => c.text).sort().join('|');
  const byElement = new Map<string, (ClassSite & { declarations: Declaration[] })[]>();
  for (const site of sites) if (site.context && !site.opaque) byElement.set(site.context, [...byElement.get(site.context) ?? [], site]);
  const path = (file: string) => relative(root, file) || file;
  const findings: Finding[] = [];
  for (const group of byElement.values()) {
    // every plain rule on the element, and the utilities each one beats: one finding for the element
    const beating = new Map<string, { site: ClassSite; props: Set<string> }>(), lost = new Map<string, ClassSite>(), props = new Set<string>();
    for (const named of group) {
      const rule = plain.get(named.token);
      if (!rule || ![...rule.values()].some(v => brings(v.site.file, named.file))) continue;
      for (const utility of group) {
        if (utility === named || plain.has(utility.token) || /(?:^|:)!|!$/.test(utility.token)) continue;
        // two branches of one condition (`ok ? 'chip' : 'bg-emerald-100'`) never meet on the element
        if (branches(utility) !== branches(named)) continue;
        for (const d of utility.declarations) {
          if (d.origin !== 'class' && d.origin !== 'arbitrary' || d.prop.startsWith('--') || IMPORTANT.test(d.value) || !onElement(d)) continue;
          // the rule must decide all of what the utility sets: a `padding-left` doesn't undo `p-4`
          const by = [...rule.keys()].find(q => covers(q, d.prop));
          // the rule sets what the utility would have (an `@apply` of the same utility): nothing is lost
          if (!by || flat(rule.get(by)!.value) === flat(d.value) || sameToken(rule.get(by)!.value, utility)) continue;
          const held = beating.get(named.token) ?? { site: named, props: new Set<string>() };
          held.props.add(by); beating.set(named.token, held);
          lost.set(utility.token, utility); props.add(by);
        }
      }
    }
    if (!beating.size) continue;
    const tokens = [...lost.keys()], names = [...beating.keys()];
    const [lead, { props: leadProps }] = [...beating][0]!;
    const first = plain.get(lead)!.get([...leadProps][0]!)!;
    const at = [...lost.values()][0]!;
    const list = (xs: string[], n: number) => xs.slice(0, n).join(', ') + (xs.length > n ? ` and ${xs.length - n} more` : '');
    findings.push(makeFinding({
      key: `cascade/utility-beaten:${path(at.file)}:${at.line}:${at.column}`, rule: 'cascade/utility-beaten', family: 'existence', severity: 'warn',
      sites: [...new Map([...lost.values()].map(site => [`${site.file}:${site.line}:${site.column}`, site])).values()].map(site => ({ file: site.file, line: site.line, column: site.column, text: site.text })),
      declaration: { prop: 'class', value: tokens.join(' '), refs: [], when: [], site: first.site, owner: { kind: 'element', name: first.selector }, origin: 'class', sourceOrigin: 'project' },
      occurrences: [], decisions: [],
      title: `${list(tokens.map(t => `\`${t}\``), 3)} ${tokens.length === 1 ? 'does' : 'do'} nothing here: ${list(names.map(n => `\`.${n}\``), 2)} ${names.length === 1 ? `in ${path(first.site.file)} sets` : 'set'} ${[...props].join(', ')}`,
      because: `Tailwind puts utilities in a layer, and ${names.length === 1 ? `\`.${lead}\` (${path(first.site.file)}:${first.site.line}) is` : `${list(names.map(n => `\`.${n}\``), 3)} are`} outside any layer, so ${names.length === 1 ? 'it wins' : 'they win'} on this element whatever comes later: ${[...leadProps].slice(0, 3).map(p => `${p}: ${plain.get(lead)!.get(p)!.value}`).join(', ')}.`,
      action: `Move ${names.length === 1 ? `the \`.${lead}\` rule in ${path(first.site.file)}` : 'those rules'} into \`@layer components\`, so the utilities written on an element win over ${names.length === 1 ? 'it' : 'them'}.`,
    }));
  }
  return findings;
}
