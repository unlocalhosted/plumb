import { makeFinding, familyNames, count, plural } from '../messages.js';
import { dirname, matchesGlob, relative } from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import type { PlumbConfig } from '../config.js';
import type { DecisionRecord } from '../decisions/index.js';
import { references } from '../collect/source.js';
import type { Declaration, Decision, Family, Finding } from '../report.js';
import { lowerTailwind } from '../lower/tailwind.js';

export type DeadDecisionCounts = Partial<Record<Family, { total: number; used: number; exported: number; dead: number; /** unused steps of a scale that is in use */ spare?: number }>>;
const valueRefs = (value: string) => [...references(value), ...[...value.matchAll(/\{([\w.-]+)\}/g)].map(match => match[1]!)];
const refName = (ref: string) => /^var\(\s*([\w.-]+)(?:\s*,[\s\S]*)?\)$/.exec(ref)?.[1] ?? /^\{([\w.-]+)\}$/.exec(ref)?.[1] ?? ref;

/** Reference reachability, including numeric unit expressions matched by provenance. Definitions are edges, not roots. */
/** `pause`: asked every few thousand declarations, a promise when the work should give way (session/runtime.ts). */
export async function deadDecisions(root: string, declarations: Declaration[], record: DecisionRecord, config: PlumbConfig, usedNumericSpacing: string[] = [], pause?: () => Promise<void> | undefined, sources: string[] = [], tailwind?: { entry: string | null; version: string | null }): Promise<{ findings: Finding[]; counts: DeadDecisionCounts }> {
  const breathe = async (i: number) => { if (i % 4096 === 0) { const wait = pause?.(); if (wait) await wait; } };
  const decisions = [...new Map([...(record.inventory ?? []), ...record.decisions].map(d => [`${d.family}:${d.name}`, d])).values()];
  const byRef = new Map<string, Decision[]>();
  for (const decision of decisions) for (const ref of [decision.name, ...decision.refs]) {
    const name = refName(ref);
    byRef.set(name, [...(byRef.get(name) ?? []), decision]);
  }
  const edges = new Map<string, Set<string>>();
  function edge(name: string, value: string): void {
    const refs = edges.get(name) ?? new Set<string>();
    for (const ref of valueRefs(value)) refs.add(ref);
    edges.set(name, refs);
  }
  for (const [name, variable] of record.variables) edge(name, variable.value);
  for (const definition of record.definitions) edge(definition.name, definition.value);
  for (const [i, declaration] of declarations.entries()) { await breathe(i); if (declaration.prop.startsWith('--')) edge(declaration.prop, declaration.authoredCss ?? declaration.value); }
  const shipped = await shippedTokens(root);
  const published = new Set(decisions.filter(d => d.exported || config.decisions?.[d.family]?.exported || config.exported?.some(pattern =>
    [d.name, relative(root, d.source.file), ...d.refs.map(refName)].some(name => matchesGlob(name, pattern)))
    || d.origin === 'project' && !!shipped && (shipped.file(d.source.file) || shipped.names.has(d.name))
    // a token defined outside the folder being checked belongs to the package that owns it, whose code reads it (the
    // site's `--pl-*` from the overlay's tokens.css): this app can't delete it
    || d.origin === 'project' && relative(root, d.source.file).startsWith('..')));
  const used = new Set<Decision>(), seen = new Set<string>(), queue: string[] = [...usedNumericSpacing];
  for (const [i, declaration] of declarations.entries()) {
    await breathe(i);
    if (declaration.prop.startsWith('--') && byRef.has(declaration.prop)) continue;
    queue.push(...declaration.refs, ...(declaration.decisionRefs ?? []), ...valueRefs(declaration.authoredCss ?? declaration.value));
  }
  // Exported semantics also publish their dependency graph.
  for (const decision of published) queue.push(decision.name);
  for (let index = 0; index < queue.length; index++) {
    await breathe(index);
    const name = queue[index]!;
    if (seen.has(name)) continue;
    seen.add(name);
    for (const decision of byRef.get(name) ?? []) {
      if (used.has(decision)) continue;
      used.add(decision);
      queue.push(...valueRefs(decision.value));
    }
    queue.push(...(edges.get(name) ?? []));
  }
  // Tailwind builds a utility from any word in the source, so a class kept in a string and put on an element at runtime
  // (`['ease-snap', …]` then className={`${ease}`}) uses its token although no class site names it. Looked for only
  // for tokens that would otherwise be called unused.
  const unread = decisions.filter(d => d.origin === 'project' && !published.has(d) && !used.has(d) && utilityRoots(d.name));
  if (unread.length && sources.length) {
    // only quoted strings that read as a list of classes: a string of inline CSS (`transition: transform .2s ease-in`)
    // names the browser's keyword and a sentence names the idea, not the utility. A bare word that is also a class
    // (`term="ease-in"`) counts: Tailwind builds the class from it, and calling a token unused that a page may read
    // would have the person delete it
    // Data is not a class: a word that is an object's key (`'ease-in': <path/>`), an id (`id: 'ease-in'`), compared
    // (`version === 'ease-in'`) or handed to an ordinary function (`c('swallow', …, 'ease-in')`) names a thing, not a
    // utility (crafting-ui's motion vocabulary kept `--ease-in` alive, 0.12 review round 3)
    const strings = (text: string) => classStrings(text).filter(inner => !/[;{}]|:\s|[,.!?](?:\s|$)/.test(inner)).join('\n');
    const texts = await Promise.all(sources.filter(file => /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html|mdx?)$/.test(file)).map(file => readFile(file, 'utf8').then(strings, () => '')));
    const found = new Map<Decision, string[]>();
    for (const decision of unread) {
      const { roots, key } = utilityRoots(decision.name)!;
      const word = new RegExp(`(?<![\\w-])(?:[\\w-]+:)*!?-?(?:${roots.join('|')})-${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\/[\\w.]+)?!?(?![\\w-])`, 'g');
      const words = [...new Set(texts.flatMap(text => [...text.matchAll(word)].map(m => m[0].replace(/^(?:[\w-]+:)*/, '').replace(/!/g, ''))))];
      if (words.length) found.set(decision, words);
    }
    // a word counts only if Tailwind's CSS for it reads the token: `max-w-prose` is a fixed 65ch in Tailwind 4.3, and
    // never reads `--container-prose`
    let compiled: Map<string, { css: string | null }> | undefined;
    if (found.size && tailwind?.entry) {
      try { compiled = (await lowerTailwind(root, tailwind.entry, tailwind.version, [...new Set([...found.values()].flat())].sort(), false, true)).candidates; } catch { compiled = undefined; }
    }
    for (const [decision, words] of found) {
      if (!compiled || words.some(w => (compiled!.get(w)?.css ?? '').includes(`var(${decision.name}`))) used.add(decision);
    }
  }
  const counts: DeadDecisionCounts = {}, groups = new Map<Family, Decision[]>();
  // A scale is decided whole: `--leading-loose` beside a used tight and normal is a step kept for the screen that
  // needs it, and deleting it leaves a hole the next page fills with a raw value (round 8: a team deleted one because
  // plumber called it unused). Quiet when two or more steps share its stem and one of them is in use; a one-off
  // (`--old-hero-gap`) or a wholly unused set is still reported. Checked on crafting-ui: kept quiet are its status
  // colours (info, success, warning), blur and z-index steps and a duration; still noted are a hover colour, an
  // easing and a display face.
  // A step is a rung of a ladder: numbered (`-600`, `-3`), lettered (`-s3`), t-shirt (`-sm`, `-2xl`), tight to loose,
  // a weight, a speed, a status colour or a stacking layer. A token named for one job (`--color-orphan`,
  // `--spacing-sidebar`) is a decision of its own and is still reported, and so are typefaces, easings and
  // animations: each is a character, not a rung (neon turn 19: under the bare stem every `--color-*` was one scale).
  const stepKind = (d: Decision): string | undefined => {
    if (/^--(?:font-(?!weight-)|ease-|animate-)/.test(d.name)) return undefined;
    const tail = /-([^-]+)$/.exec(d.name)?.[1] ?? '';
    if (/^n?\d+(?:\.\d+)?$/.test(tail)) return 'number';
    if (/^[a-z]\d+$/.test(tail)) return `letter ${tail[0]}`;
    if (/^[a-z]$/.test(tail)) return 'letter';
    if (/weight/.test(d.name) && /^(?:thin|extralight|light|normal|regular|medium|semibold|bold|extrabold|black)$/.test(tail)) return 'weight';
    if (/^(?:\d*x[sl]|sm|md|lg|base|none|full|tiny|small|medium|large|x*large|huge)$/.test(tail)) return 'size';
    if (/^(?:tight(?:er|est)?|snug|normal|relaxed|loose|wide(?:r|st)?)$/.test(tail)) return 'density';
    if (/^(?:instant|fast(?:er|est)?|quick|moderate|slow(?:er|est)?)$/.test(tail)) return 'speed';
    // the colour roles a theme sets out whole: status colours, and the set shadcn writes (background, card, popover,
    // muted, border, ring, sidebar, chart-1…), made before the first banner or popover needs one. Not their -foreground
    // partners or states (`-hover`): an unused partner beside a used fill is worth saying (neon turn 19)
    if (d.family === 'color' && (/^(?:success|positive|ok|warning|warn|caution|error|danger|destructive|critical|negative|info|notice)$/.test(tail)
      || /^--color-(?:background|foreground|card|popover|primary|secondary|muted|accent|destructive|border|input|ring|sidebar|chart-\d+)$/.test(d.name))) return 'roles';
    if (d.family === 'z' && Z_LADDER.test(tail)) return 'layer';
    return undefined;
  };
  const scaleOf = (d: Decision) => { const kind = stepKind(d); return kind && (kind === 'roles' ? 'color:roles' : `${d.family}:${d.name.replace(/-[^-]+$/, '')}:${kind}`); };
  const scales = new Map<string, Decision[]>();
  for (const d of decisions) if (d.origin === 'project') { const k = scaleOf(d); if (k) scales.set(k, [...(scales.get(k) ?? []), d]); }
  // a theme's colour roles are kept while any colour of the project is in use
  const inUse = (s: Decision) => used.has(s) || published.has(s);
  const spare = (d: Decision) => {
    if (/[,"']/.test(d.value)) return false;
    const k = scaleOf(d); const steps = k ? scales.get(k) ?? [] : [];
    if (k === 'color:roles') return steps.length >= 3 && decisions.some(s => s.family === 'color' && s.origin === 'project' && inUse(s));
    return steps.length >= 3 && steps.some(s => s !== d && inUse(s));
  };
  for (const decision of decisions) {
    if (decision.origin !== 'project') continue;
    const count = counts[decision.family] ??= { total: 0, used: 0, exported: 0, dead: 0 };
    count.total++;
    if (published.has(decision)) count.exported++;
    else if (used.has(decision)) count.used++;
    else if (spare(decision)) count.spare = (count.spare ?? 0) + 1;
    else {
      count.dead++;
      groups.set(decision.family, [...(groups.get(decision.family) ?? []), decision]);
    }
  }
  const findings = [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([family, group]): Finding => {
    group.sort((a, b) => a.name.localeCompare(b.name));
    const occurrences: Declaration[] = group.map(d => ({ prop: d.name, value: d.value, refs: valueRefs(d.value), when: [],
      site: { ...d.source, column: 1, text: `${d.name}: ${d.value}` }, owner: { kind: 'element', name: 'decisions' }, origin: 'custom-property', sourceOrigin: 'project' }));
    return makeFinding({ key: `dead/${family}`, rule: `dead/${family}`, family, severity: 'info', sites: occurrences.map(d => d.site),
      declaration: occurrences[0]!, occurrences, decisions: group, title: `${count(group.length, `${familyNames[family] ?? family} token`)} ${plural(group.length, 'is', 'are')} never used in your source`,
      because: 'Unused tokens make the theme harder to choose from.',
      action: `If other apps use them, mark them published: decisions.${family}.exported: true. Remove the ones that are leftovers; one you are keeping for later can stay.` });
  });
  return { findings, counts };
}

/** A package published to npm (not private, with an entry point) ships its tokens for other apps: they are its API,
 * not unused (MetalUI rc.10: eight "never used in your source" findings on a library's public tokens). A token counts
 * when the file that defines it ships (no `files` list, or one that covers it), or when a CSS file the package's
 * `exports` or `style` names defines it (the built theme in `dist/`), a wildcard export (`"./styles/*":
 * "./dist/styles/*.css"`) included. Each file is judged by its own package: in a monorepo checked from its root, a
 * design-system package under `packages/` ships its tokens though the root package is private (round 8). */
async function shippedTokens(root: string): Promise<{ file: (file: string) => boolean; names: Set<string> } | undefined> {
  type Shipped = { dir: string; file: (path: string) => boolean; names: Set<string> };
  const packages = new Map<string, Promise<Shipped | null>>();
  const read = (dir: string) => {
    if (!packages.has(dir)) packages.set(dir, (async () => {
      let pkg: Record<string, unknown>;
      try { pkg = JSON.parse(await readFile(`${dir}/package.json`, 'utf8')) as Record<string, unknown>; } catch { return null; }
      if (pkg.private === true || !['exports', 'main', 'module', 'style'].some(key => pkg[key] !== undefined)) return null;
      const files = Array.isArray(pkg.files) ? (pkg.files as unknown[]).filter((f): f is string => typeof f === 'string').map(f => f.replace(/^\.\//, '').replace(/\/$/, '')) : undefined;
      const paths = new Set<string>(), patterns: RegExp[] = [];
      const walk = (value: unknown): void => {
        if (typeof value === 'string') {
          const path = value.replace(/^\.\//, '');
          if (path.includes('*')) { if (/\.css$|\*$/i.test(path)) patterns.push(new RegExp(`^${path.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`)); }
          else if (/\.css$/i.test(path)) paths.add(path);
        } else if (value && typeof value === 'object') for (const v of Object.values(value)) walk(v);
      };
      walk(pkg.exports); walk(pkg.style);
      const exported = (rel: string) => /\.css$/i.test(rel) && patterns.some(re => re.test(rel));
      const file = (path: string) => {
        const rel = relative(dir, path).replaceAll('\\', '/');
        if (rel.startsWith('..')) return false;
        return exported(rel) || !files || files.some(f => rel === f || rel.startsWith(`${f}/`) || matchesGlob(rel, f));
      };
      const names = new Set<string>();
      for (const path of paths) {
        const text = await readFile(`${dir}/${path}`, 'utf8').catch(() => '');
        for (const match of text.matchAll(/(--[\w-]+)\s*:/g)) names.add(match[1]!);
      }
      return { dir, file, names };
    })());
    return packages.get(dir)!;
  };
  // the package a file belongs to: its nearest package.json, the project root's at the furthest
  const owner = new Map<string, string>();
  const packageOf = (file: string): string => {
    const walked: string[] = [];
    for (let dir = dirname(file); ; dir = dirname(dir)) {
      const known = owner.get(dir);
      if (known) { for (const d of walked) owner.set(d, known); return known; }
      walked.push(dir);
      if (dir === root || !dir.startsWith(root) || dir === dirname(dir) || existsSync(`${dir}/package.json`)) { const at = dir.startsWith(root) ? dir : root; for (const d of walked) owner.set(d, at); return at; }
    }
  };
  const top = await read(root);
  // every package under the root that ships: read up front, so the checks below stay synchronous
  const shipped = new Map<string, Shipped>();
  if (top) shipped.set(root, top);
  const names = new Set(top?.names ?? []);
  const nested = await packageDirs(root);
  for (const dir of nested) { const got = await read(dir); if (got) { shipped.set(dir, got); for (const n of got.names) names.add(n); } }
  if (!shipped.size) return undefined;
  return { file: (path: string) => shipped.get(packageOf(path))?.file(path) ?? false, names };
}

/** The folders under the root holding a package.json, not in node_modules or a build's output, four levels down at most. */
async function packageDirs(root: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string, depth: number) => {
    if (depth > 4) return;
    let entries: import('node:fs').Dirent[];
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || /^(?:node_modules|dist|build|out|coverage)$/.test(entry.name)) continue;
      const sub = `${dir}/${entry.name}`;
      if (existsSync(`${sub}/package.json`)) out.push(sub);
      await walk(sub, depth + 1);
    }
  };
  await walk(root, 0);
  return out;
}

/** The utility roots Tailwind builds from a theme variable's namespace, and the key they take (`--ease-snap` → ease-snap). */
const CLASS_HELPERS = /^(?:cn|clsx|cx|cva|tv|twMerge|twJoin|tw|classNames|classnames|classes|className|class|css)$/;
const Z_LADDER = /^(?:base|below|raised|content|sticky|header|nav|navbar|dropdown|popover|overlay|scrim|backdrop|drawer|sheet|modal|dialog|toast|notification|tooltip|top|max|auto|hide|hidden|banner|fixed|float|floating|menu)$/;
const DATA_KEYS = /^(?:id|key|kind|name|type|slug|label|title|version|mode|value|usedBy|uses|tags|alsoCalled|search|aliases)$/;
/**
 * The quoted strings of a source file that could be class lists: not an object's key, not under a data key (`id:`,
 * `usedBy: [...]`), not compared, not an argument of a function other than a class helper (`cn`, `clsx`, `cva`).
 * A light scan, not a parser: brackets and template holes are followed, comments skipped.
 */
export function classStrings(text: string): string[] {
  const out: string[] = [];
  type Frame = { open: string; callee?: string; data?: boolean };
  const stack: Frame[] = [{ open: '' }];
  let i = 0, prev = '', prevWord = '';
  let wordBeforeKey = '';
  const nextSig = (from: number) => { let j = from; while (j < text.length && /\s/.test(text[j]!)) j++; return text.slice(j, j + 3); };
  const take = (body: string, end: number) => {
    const frame = stack.at(-1)!;
    const next = nextSig(end);
    const isKey = next.startsWith(':') && (prev === '{' || prev === ',') && frame.open === '{';
    const compared = /^[!=]==?$/.test(prev) || prevWord === 'case' || /^[!=]=/.test(next);
    const dataKey = prev === ':' && DATA_KEYS.test(wordBeforeKey);
    const argument = frame.open === '(' && frame.callee !== undefined && !CLASS_HELPERS.test(frame.callee);
    if (!isKey && !compared && !dataKey && !argument && !frame.data) out.push(body);
  };
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === '/' && text[i + 1] === '/') { const e = text.indexOf('\n', i); i = e < 0 ? text.length : e; continue; }
    if (ch === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? text.length : e + 2; continue; }
    if (ch === '"' || ch === "'") {
      let j = i + 1; while (j < text.length && text[j] !== ch && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      take(text.slice(i + 1, j), j + 1); prev = 'str'; prevWord = ''; i = j + 1; continue;
    }
    if (ch === '`') {
      // a template: its text is one string (holes blanked); each hole is scanned like code, as part of the same place
      let j = i + 1, body = '';
      const holes: string[] = [];
      while (j < text.length && text[j] !== '`') {
        if (text[j] === '\\') { body += text.slice(j, j + 2); j += 2; continue; }
        if (text[j] === '$' && text[j + 1] === '{') {
          let depth = 1, k = j + 2;
          while (k < text.length && depth) { const c = text[k]!; if (c === '{') depth++; else if (c === '}') depth--; else if (c === '`') { const e = text.indexOf('`', k + 1); k = e < 0 ? text.length : e; } k++; }
          holes.push(text.slice(j + 2, k - 1)); body += ' '; j = k; continue;
        }
        body += text[j]; j++;
      }
      take(body, j + 1);
      for (const hole of holes) out.push(...classStrings(hole));
      prev = 'str'; prevWord = ''; i = j + 1; continue;
    }
    if (/[A-Za-z_$]/.test(ch)) { let j = i; while (j < text.length && /[\w$]/.test(text[j]!)) j++; prevWord = text.slice(i, j); prev = 'word'; i = j; continue; }
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === '[' || ch === '{') {
      const parent = stack.at(-1)!;
      const callee = ch === '(' && prev === 'word' && !/^(?:if|for|while|switch|return|typeof|await|function|catch)$/.test(prevWord) ? prevWord : undefined;
      // an array or object under a data key (`usedBy: ['ease-in']`) is data all through
      const data = parent.data || (prev === ':' && DATA_KEYS.test(wordBeforeKey));
      stack.push({ open: ch, ...(callee !== undefined ? { callee } : {}), ...(data ? { data } : {}) });
      prev = ch; prevWord = ''; i++; continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') { if (stack.length > 1) stack.pop(); prev = ch; prevWord = ''; i++; continue; }
    // operators: keep `===`, `!==`, `=>` whole
    const op = /^(?:===|!==|==|!=|=>|\?\.|&&|\|\|)/.exec(text.slice(i, i + 3))?.[0] ?? ch;
    if (op === ':') wordBeforeKey = prev === 'word' ? prevWord : '';
    prev = op; if (op !== ':') prevWord = ''; i += op.length;
  }
  return out;
}

const ROOTS: [string, string[]][] = [
  ['color', ['bg', 'text', 'border(?:-[trblxyse])?', 'outline', 'ring', 'ring-offset', 'fill', 'stroke', 'decoration', 'divide', 'placeholder', 'caret', 'accent', 'shadow', 'inset-shadow', 'drop-shadow', 'from', 'via', 'to']],
  ['radius', ['rounded(?:-[trblse]{1,2})?']], ['ease', ['ease']], ['duration', ['duration']], ['animate', ['animate']],
  ['font-weight', ['font']], ['font', ['font']], ['text', ['text']], ['leading', ['leading']], ['tracking', ['tracking']],
  ['inset-shadow', ['inset-shadow']], ['drop-shadow', ['drop-shadow']], ['shadow', ['shadow']], ['blur', ['blur', 'backdrop-blur']],
  ['spacing', ['-?(?:p|m)[trblxyse]?', 'gap(?:-[xy])?', 'space-[xy]', '-?inset(?:-[xy])?', '-?(?:top|right|bottom|left)', 'w', 'h', 'size', '(?:min|max)-[wh]', 'basis', 'scroll-[mp][trblxy]?', '-?translate-[xy]']],
  ['container', ['max-w', 'w', 'basis']], ['z', ['z']],
];
function utilityRoots(name: string): { roots: string[]; key: string } | undefined {
  for (const [namespace, roots] of ROOTS) if (name.startsWith(`--${namespace}-`) && name.length > namespace.length + 3 && !name.includes('--', 2))
    return { roots, key: name.slice(namespace.length + 3) };
  return undefined;
}

export function formatDeadSummary(counts: DeadDecisionCounts = {}): string {
  return Object.entries(counts).map(([family, c]) => `dead/${family}  ${c.dead} unused of ${count(c.total, 'project decision')} (${c.used} used, ${c.exported} exported${c.spare ? `, ${c.spare} kept as steps of a scale in use` : ''})\n`).join('');
}
