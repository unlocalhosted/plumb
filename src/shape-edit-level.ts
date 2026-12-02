/**
 * The level an edit made on the page lands at (L in M: overlay/src/shape/level.js chooses it, src/shape-edit-write.ts
 * writes it). A value changed by hand on one part can be written in three places, and each changes a different set of
 * things:
 *
 *   this one     only the part clicked. Where its component takes a className from the place that draws it, the class
 *                goes on that place (`<Button variant="primary" className="px-s10">`), the one JSX tag that draws
 *                this copy and no other; refused, with the reason, where one line draws every copy (a list's map) or
 *                the part is drawn inside a component that takes no class for it
 *   every copy   the line that draws them all, or the cva entry their class comes from (the class writer as it was)
 *   the token    the token's value in the stylesheet that declares it (`--spacing-s4: 16px` → `24px`), so every use
 *                of it across the app follows; refused where the token is declared in more than one place or its value
 *                is worked out (`clamp(…)`, `var(…)`)
 *
 *   placeOne(root, texts, el, at, drawn)   the class on this one copy alone, into `texts`; or why not
 *   placeToken(root, texts, token)          the token's new value, into `texts`; or why not
 *   lookSite(root, look)                    which of the site's pages use the token: the routes found and read as
 *                                           `plumber shape --site` reads them (src/shape-site.ts), each said in a line;
 *                                           the reading is kept for the proof
 *   proveToken(root, key, file)             after the token's write: every page read again, and one page of each
 *                                           before and after side by side, the places that use the token outlined
 *
 * Nothing is evaluated: the project's code is read, never run. Every edit goes into the same transaction and history as
 * the class writer's, so U (and `plumber fix --undo`) takes the whole edit back.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { parseSync } from 'oxc-parser';
import { glob } from 'tinyglobby';
import { cacheDirectory, ignoreCache } from './paths.js';
import { parseStamp, stampedFile } from './stamp.js';
import { readSource } from './write/source-file.js';
import { traceClasses } from './shape-write-classes.js';
import type { LayoutEdit, LayoutOp, LayoutSkip } from './shape-layout-write.js';
import type { Drawn } from './shape-write.js';

export type Level = 'one' | 'every' | 'token';
/** A token's change: its CSS name, its new value, and the values that go with it (a text size's own line height). */
export interface TokenAsk { name: string; var: string; from: string; to: string; also?: { var: string; to: string }[] }
/** A look at the site for a token: the page it was asked from, and the classes that use the token there. */
export interface LookAsk { address: string; var: string; name: string; classes: string[]; width?: number }

/** The project's files as the edit leaves them: each as it was read (and its hash), and as it is now. */
export class Texts {
  #map = new Map<string, { before: string; hash: string; now: string }>();
  constructor(private root: string) {}
  seed(file: string, before: string, hash: string, now: string) { this.#map.set(file, { before, hash, now }); }
  async get(file: string): Promise<string> {
    if (!this.#map.has(file)) { const got = await readSource(this.root, file); this.#map.set(file, { before: got.text, hash: got.hash, now: got.text }); }
    return this.#map.get(file)!.now;
  }
  set(file: string, now: string) { const t = this.#map.get(file); if (t) t.now = now; }
  /** the files that changed: as a plan names them */
  files() { return [...this.#map].filter(([, t]) => t.now !== t.before).map(([file, t]) => ({ file: relative(this.root, file), before: t.before, hash: t.hash, after: t.now })); }
}

type AnyNode = { type: string; start: number; end: number; [key: string]: unknown };
const isNode = (v: unknown): v is AnyNode => typeof v === 'object' && v !== null && typeof (v as { type?: unknown }).type === 'string';
const kids = (n: AnyNode): AnyNode[] => {
  const out: AnyNode[] = [];
  for (const k of Object.keys(n)) {
    if (k === 'parent' || /^(typeAnnotation|returnType|typeParameters|typeArguments)$/.test(k)) continue;
    const v = n[k]; if (Array.isArray(v)) { for (const x of v) if (isNode(x)) out.push(x); } else if (isNode(v)) out.push(v);
  }
  return out;
};
const FUNCTION = /^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;
const tagName = (el: AnyNode) => { const n = (el.openingElement as AnyNode).name as AnyNode; return n.type === 'JSXIdentifier' ? String(n.name) : n.type === 'JSXMemberExpression' ? String(((n.property as AnyNode).name)) : ''; };
function parse(file: string, text: string): AnyNode | null {
  for (const lang of /\.tsx?$/.test(file) ? ['tsx', 'ts'] : ['jsx', 'tsx']) {
    // (parsed as TypeScript, a template's parts span their delimiters too: `ts` says so, for rawAt)
    try { const got = parseSync(file, text, { lang } as Parameters<typeof parseSync>[2]); if (!got.errors.length) return Object.assign(got.program as unknown as AnyNode, { ts: /^ts/.test(lang) }); } catch { /* the next */ }
  }
  return null;
}
const lineAt = (text: string, offset: number) => text.slice(0, offset).split('\n').length;
const plural = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

// ── this one ────────────────────────────────────────────────────────────────

/** A place a component is drawn at in its owner's code: the JSX element, whether something between it and the owner
 *  draws it a number of times (a map, a callback), and the element round it. */
interface Place { el: AnyNode; inList: boolean; holder: AnyNode | null; line: number }
/** The places `name` is drawn at inside the component `owner` of a file, held by the tag at `holderLine` (none: the
 *  owner's outermost JSX), in the order they are written. */
function placesIn(file: string, text: string, name: string, owner: string | null, holderLine: number | null): Place[] {
  const program = parse(file, text); if (!program) return [];
  const out: Place[] = [], stack: AnyNode[] = [];
  const fnName = (fn: AnyNode, parent: AnyNode | undefined) => (fn.type === 'FunctionDeclaration' && isNode(fn.id) ? String(fn.id.name) : parent?.type === 'VariableDeclarator' && isNode(parent.id) ? String(parent.id.name) : '');
  const visit = (n: AnyNode) => {
    if (n.type === 'JSXElement' && tagName(n) === name) {
      let inList = false, holder: AnyNode | null = null, certain = true, ownerOk = false;
      for (let i = stack.length - 1; i >= 0; i--) {
        const a = stack[i]!;
        if (a.type === 'JSXElement' && holder === null && certain) { if (/^[a-z]/.test(tagName(a))) holder = a; else certain = false; }
        if (FUNCTION.test(a.type)) {
          const named = fnName(a, stack[i - 1]);
          if (/^[A-Z]/.test(named)) { ownerOk = owner === null || named === owner; break; }
          inList = true; // a callback between the place and its component: a map, a render prop
        }
      }
      if (ownerOk && certain && (holderLine === null ? holder === null : holder !== null && lineAt(text, holder.start) === holderLine)) out.push({ el: n, inList, holder, line: lineAt(text, n.start) });
    }
    stack.push(n); for (const c of kids(n)) visit(c); stack.pop();
  };
  visit(program);
  return out;
}

/** Whether the tag at `offset` takes the className its component is given (`className={cn(…, className)}`, or the
 *  props spread onto it). */
function takesClassName(text: string, offset: number): boolean {
  const end = tagEnd(text, offset), tag = end < 0 ? '' : text.slice(offset, end);
  const attr = /\bclassName\s*=\s*\{([\s\S]*?)\}\s*(?:[\w-]+=|\{|\/?>)/.exec(tag);
  return Boolean(attr && /\b(?:className|props\.className)\b/.test(attr[1]!)) || /\{\s*\.\.\.\s*(?:props|rest|others|p)\s*\}/.test(tag);
}
function tagEnd(text: string, start: number): number {
  let depth = 0, quote: string | null = null;
  for (let i = start + 1; i < text.length; i++) {
    const c = text[i]!;
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return i + 1;
  }
  return -1;
}

// Two classes that set the same thing: the later takes the place of the earlier at the place it is written
const KIND = /^((?:[\w-]+:)*)(px|py|pt|pb|pl|pr|p|mx|my|mt|mb|ml|mr|m|gap-x|gap-y|gap|w|h|font|text|leading)-(.+)$/;
const COLOUR = /^(?:[a-z]+-\d{2,3}(?:\/\d+)?|white|black|transparent|current|inherit|\[#.*\])$/;
const kindOf = (c: string) => { const m = KIND.exec(c); if (!m) return null; if (m[2] === 'text' && COLOUR.test(m[3]!)) return `${m[1]}text-colour`; if (m[2] === 'font' && !/^(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[\d+\])$/.test(m[3]!)) return `${m[1]}font-family`; return `${m[1]}${m[2]}`; };

/**
 * A component that keeps its own class over the one passed in, rewritten so the passed one takes over: the smallest
 * change in the component's own file that leaves every other place drawing as it did. Two ways, each offered when the
 * code allows it:
 *
 *   merge     the classes joined through the project's own merge helper (its `cn` made with tailwind-merge, or
 *             twMerge itself when the project depends on it), so a later class takes the place of an earlier one that
 *             sets the same thing: `cn('rounded text-xs', className)`
 *   default   the component's own class kept as a default the passed class takes the place of when it sets the same
 *             thing: `${/(^|\s)text-(xs|sm|…)(\s|$)/.test(className) ? '' : 'text-xs'}`
 *
 * Neither is written on trust. Each says what every other copy on the page would be drawn with (`others`, from the
 * classes and the className each was given, as the page read them), and, of every other place in the code that gives
 * the component a class, which of its own classes would go and which given one takes its place (`pairs`): the page
 * measures each copy with its new classes, and holds each pair to its stylesheet (the given class must already win
 * there), and the way that changes nothing else is the one written (`takeover` in the change, at W).
 */
export interface Takeover {
  how: 'merge' | 'default';
  /** the component rewritten, by its name in the code */
  component: string;
  /** what the rewrite is, in words */
  words: string;
  file: string; line: number;
  /** the classes each other copy on the page would be drawn with, in the order the page asked */
  others: string[];
  /** places elsewhere that give the component a class that would take the place of one of its own */
  pairs: { at: string; drop: string; keep: string }[];
  /** the classes this one would be drawn with, given its new class: held to the value the page previewed */
  self?: string;
  /** places that give the component a class worked out when it runs: each must be drawn on this page, where its copy is
   *  measured as it is given (found by the classes it always gives) */
  onPage?: { at: string; words: string[] }[];
}
interface Splice { start: number; end: number; text: string }
interface Way { how: Takeover['how']; words: string; line: number; splices: Splice[]; predict: (cls: string, passed: string | null) => string; pairs: Takeover['pairs']; onPage: { at: string; words: string[] }[] }

const TW_SIZES = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl'];
const TW_WEIGHTS = ['thin', 'extralight', 'light', 'normal', 'medium', 'semibold', 'bold', 'extrabold', 'black'];
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** The sizes and weights a project names in its theme (`--text-caption`, `--font-weight-strong`). */
async function themeNames(root: string, texts: Texts): Promise<{ text: string[]; weight: string[] }> {
  const out = { text: new Set<string>(), weight: new Set<string>() };
  for (const file of await glob(['**/*.css'], { cwd: root, absolute: true, ignore: CSS_IGNORE }).catch(() => [] as string[])) {
    const t = await texts.get(file).catch(() => null); if (!t || !t.includes('@theme')) continue;
    for (const m of t.matchAll(/--text-([\w-]+?)\s*:/g)) if (!/--/.test(m[1]!) && !/-(?:line-height|letter-spacing|font-weight)$/.test(m[1]!)) out.text.add(m[1]!);
    for (const m of t.matchAll(/--font-weight-([\w-]+)\s*:/g)) out.weight.add(m[1]!);
  }
  return { text: [...out.text], weight: [...out.weight] };
}
/**
 * The classes that set what `cls` sets, at least every side of it, as a test on the class text a component is given:
 * `px-2` → `p-…` and `px-…` (`pl-…` alone leaves its right side), `text-xs` → every text size, never a colour. Null
 * when it is a kind this does not know.
 */
function familyOf(cls: string, theme: { text: string[]; weight: string[] }): string | null {
  const m = /^((?:[a-z0-9-]+:)*)(.+)$/.exec(cls); if (!m) return null;
  const prefix = reEsc(m[1]!), bare = m[2]!;
  const wrap = (body: string) => `(^|\\s)${prefix}${body}(\\s|$)`;
  const sizes = [...new Set([...TW_SIZES.filter(s => !/xl$/.test(s)), '[2-9]?xl', ...theme.text])], weights = [...new Set([...TW_WEIGHTS, ...theme.weight])];
  let k;
  if ((k = /^text-(.+)$/.exec(bare)) && ([...TW_SIZES, ...theme.text].includes(k[1]!) || /^\[[\d.]+(?:px|rem|em)\]$/.test(k[1]!))) return wrap(`text-(${sizes.map(x => (x === '[2-9]?xl' ? x : reEsc(x))).join('|')}|\\[[\\d.]+(px|rem|em)\\])`);
  if ((k = /^font-(.+)$/.exec(bare)) && (weights.includes(k[1]!) || /^\[\d+\]$/.test(k[1]!))) return wrap(`font-(${weights.map(reEsc).join('|')}|\\[\\d+\\])`);
  if (/^leading-/.test(bare)) return wrap('leading-\\S+');
  if ((k = /^([pm])([xytrbl]?)-/.exec(bare))) { const [, pm, side] = k; const also = { '': '', x: 'x?', y: 'y?', t: '[ty]?', b: '[by]?', l: '[lx]?', r: '[rx]?' }[side!]!; return wrap(`${pm}${also}-\\S+`); }
  if ((k = /^gap-(?:([xy])-)?/.exec(bare))) return wrap(k[1] ? `gap-(?!${k[1] === 'x' ? 'y' : 'x'}-)\\S+` : 'gap-(?![xy]-)\\S+');
  if (/^w-/.test(bare)) return wrap('(w|size)-\\S+');
  if (/^h-/.test(bare)) return wrap('(h|size)-\\S+');
  if (/^size-/.test(bare)) return wrap('size-\\S+');
  return null;
}
const HELPERS = new Set(['cn', 'clsx', 'cx', 'twMerge', 'twJoin', 'classNames', 'classnames', 'cnMerge', 'mergeClasses']);
const words = (s: string) => s.split(/\s+/).filter(Boolean);

/** Every place in the project that draws the component, with the classes it may give it (`unknown` when what it gives
 *  is worked out when it runs, or spread in). */
async function placesOf(root: string, texts: Texts, name: string, own: string): Promise<{ file: string; line: number; at: number; classes: string[]; unknown: boolean }[]> {
  const out: { file: string; line: number; at: number; classes: string[]; unknown: boolean }[] = [];
  const { ResolverFactory } = await import('oxc-resolver');
  const resolver = new ResolverFactory({ tsconfig: 'auto', extensions: ['.tsx', '.ts', '.jsx', '.js', '.mjs'], extensionAlias: { '.js': ['.ts', '.tsx', '.js'] }, conditionNames: ['import', 'default'] });
  const files = await glob(['**/*.{jsx,tsx,js,ts,mjs,mts}'], { cwd: root, absolute: true, ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.*/**', '**/*.d.ts'] }).catch(() => [] as string[]);
  for (const file of files) {
    const text = await texts.get(file).catch(() => null); if (text === null || !text.includes('<')) continue;
    const program = parse(file, text); if (!program) continue;
    const locals = new Set<string>(file === own ? [name] : []);
    for (const st of (program.body as AnyNode[])) {
      if (st.type !== 'ImportDeclaration') continue;
      const got = resolver.sync(dirname(file), String((st.source as AnyNode).value)).path;
      if (got !== own) continue;
      for (const s of (st.specifiers as AnyNode[])) if (s.type === 'ImportSpecifier' && String(((s.imported as AnyNode).name ?? (s.imported as AnyNode).value)) === name) locals.add(String((s.local as AnyNode).name));
    }
    if (!locals.size) continue;
    const collect = (n: AnyNode, into: { classes: string[]; unknown: boolean }) => {
      const x = n.type === 'JSXExpressionContainer' ? n.expression as AnyNode : n;
      if (x.type === 'Literal' || x.type === 'StringLiteral') { if (typeof x.value === 'string') into.classes.push(...words(x.value)); return; }
      if (x.type === 'TemplateLiteral') { for (const q of x.quasis as AnyNode[]) into.classes.push(...words(String((q.value as { raw: string }).raw))); if ((x.expressions as AnyNode[]).length) { for (const e of x.expressions as AnyNode[]) collect(e, into); } return; }
      if (x.type === 'ConditionalExpression') { collect(x.consequent as AnyNode, into); collect(x.alternate as AnyNode, into); return; }
      if (x.type === 'LogicalExpression') { if (x.operator !== '&&') collect(x.left as AnyNode, into); collect(x.right as AnyNode, into); return; }
      if (x.type === 'CallExpression' && HELPERS.has(String(((x.callee as AnyNode).name) ?? ''))) { for (const a of x.arguments as AnyNode[]) collect(a, into); return; }
      if (x.type === 'ArrayExpression') { for (const a of x.elements as AnyNode[]) if (a) collect(a, into); return; }
      if (x.type === 'ObjectExpression') { for (const p of x.properties as AnyNode[]) { const k = p.key as AnyNode | undefined; if (p.type === 'Property' && k && !p.computed && (k.type === 'Literal' || k.type === 'Identifier')) into.classes.push(...words(String(k.value ?? k.name))); else into.unknown = true; } return; }
      if (x.type === 'Identifier' && x.name === 'undefined') return;
      into.unknown = true;
    };
    const visit = (n: AnyNode) => {
      if (n.type === 'JSXElement' && locals.has(tagName(n))) {
        const into = { classes: [] as string[], unknown: false };
        for (const a of ((n.openingElement as AnyNode).attributes as AnyNode[])) {
          if (a.type === 'JSXSpreadAttribute') into.unknown = true;
          else if (isNode(a.name) && String((a.name as AnyNode).name) === 'className' && isNode(a.value)) collect(a.value as AnyNode, into);
        }
        out.push({ file, line: lineAt(text, n.start), at: n.start, ...into });
      }
      for (const c of kids(n)) visit(c);
    };
    visit(program);
  }
  return out;
}

/** The project's own merge helper, reachable from a component's file: its name there, and the import to add when it
 *  is not imported yet; null when the project has none it depends on. A helper made with extendTailwindMerge (a
 *  merge of its own rules) is not taken: what it keeps cannot be known without running it. */
async function mergeHelper(root: string, texts: Texts, own: string, ownText: string): Promise<{ name: string; add: string | null; raw: boolean } | null> {
  let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } = {};
  try { pkg = JSON.parse(await texts.get(join(root, 'package.json'))); } catch { return null; }
  if (!pkg.dependencies?.['tailwind-merge'] && !pkg.devDependencies?.['tailwind-merge']) return null;
  const isHelper = (t: string, fn: string) => /from\s+['"]tailwind-merge['"]/.test(t) && !/extendTailwindMerge|createTailwindMerge/.test(t) && new RegExp(`export\\s+(?:function\\s+${reEsc(fn)}\\b|const\\s+${reEsc(fn)}\\s*=)[\\s\\S]*?twMerge\\(`).test(t);
  const { ResolverFactory } = await import('oxc-resolver');
  const resolver = new ResolverFactory({ tsconfig: 'auto', extensions: ['.tsx', '.ts', '.jsx', '.js', '.mjs'], extensionAlias: { '.js': ['.ts', '.tsx', '.js'] }, conditionNames: ['import', 'default'] });
  // imported already
  for (const m of ownText.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    for (const s of m[1]!.split(',').map(x => x.trim()).filter(Boolean)) {
      const [imported, local = imported] = s.split(/\s+as\s+/).map(x => x.trim()) as [string, string?];
      if (m[2] === 'tailwind-merge' && imported === 'twMerge') return { name: local!, add: null, raw: true };
      const path = resolver.sync(dirname(own), m[2]!).path; if (!path || /node_modules/.test(path)) continue;
      const t = await texts.get(path).catch(() => null);
      if (t && isHelper(t, imported)) return { name: local!, add: null, raw: false };
    }
  }
  // a helper of the project's, imported the way its other files import it
  const files = await glob(['**/*.{jsx,tsx,js,ts,mjs,mts}'], { cwd: root, absolute: true, ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.*/**', '**/*.d.ts'] }).catch(() => [] as string[]);
  const quote = /from\s+(['"])/.exec(ownText)?.[1] ?? "'", semi = /from\s+['"][^'"]+['"];/.test(ownText) || !/from\s+['"]/.test(ownText) ? ';' : '';
  for (const f of files) {
    const t = await texts.get(f).catch(() => null); if (!t || !/from\s+['"]tailwind-merge['"]/.test(t)) continue;
    const fn = /export\s+(?:function\s+(\w+)|const\s+(\w+)\s*=)[\s\S]*?twMerge\(/.exec(t); const name = fn?.[1] ?? fn?.[2]; if (!name || !isHelper(t, name)) continue;
    const specs = new Map<string, number>(); let ext = false; // (how the project writes a relative import: with the file's extension, or without)
    for (const g of files) {
      if (g === f) continue;
      const u = await texts.get(g).catch(() => null); if (!u || !u.includes(name)) continue;
      for (const m of u.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) if (m[1]!.split(',').some(s => s.trim().split(/\s+as\s+/)[0] === name) && resolver.sync(dirname(g), m[2]!).path === f) { if (m[2]!.startsWith('.')) ext ||= /\.\w+$/.test(m[2]!); else specs.set(m[2]!, (specs.get(m[2]!) ?? 0) + 1); }
    }
    let spec = [...specs].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!spec) { spec = relative(dirname(own), f); if (!ext) spec = spec.replace(/\.(?:tsx?|jsx?|mjs|mts)$/, ''); if (!spec.startsWith('.')) spec = `./${spec}`; }
    return { name, add: `import { ${name} } from ${quote}${spec}${quote}${semi}`, raw: false };
  }
  return { name: 'twMerge', add: `import { twMerge } from ${quote}tailwind-merge${quote}${semi}`, raw: true };
}
/** tailwind-merge as the project has it, to say what a merge keeps (a library the project depends on, not its code). */
async function twMergeOf(root: string): Promise<((s: string) => string) | null> {
  try {
    const { createRequire } = await import('node:module'), { pathToFileURL } = await import('node:url');
    const path = createRequire(join(root, 'package.json')).resolve('tailwind-merge');
    const mod = await import(pathToFileURL(path).href) as { twMerge?: (s: string) => string };
    return typeof mod.twMerge === 'function' ? mod.twMerge : null;
  } catch { return null; }
}

/**
 * The ways the component at `at` in `own` can take the class passed in over its own `need` classes. → the ways (one or
 * two), or why there is none.
 */
async function takeOver(root: string, texts: Texts, own: string, ownText: string, at: number, name: string, need: string[], place: { file: string; at: number }): Promise<{ ways: Way[] } | { why: string }> {
  const program = parse(own, ownText); if (!program) return { why: `${name}'s file cannot be read as code` };
  // the tag and the component round it
  let open: AnyNode | null = null, fn: AnyNode | null = null;
  const stack: AnyNode[] = [];
  const find = (n: AnyNode) => {
    if (open) return;
    if (n.type === 'JSXOpeningElement' && n.start === at) { open = n; fn = [...stack].reverse().find(a => FUNCTION.test(a.type)) ?? null; return; }
    stack.push(n); for (const c of kids(n)) find(c); stack.pop();
  };
  find(program);
  if (!open || !fn) return { why: `the tag that draws ${name} was not found in its file` };
  const attr = ((open as AnyNode).attributes as AnyNode[]).find(a => a.type === 'JSXAttribute' && isNode(a.name) && /^(?:className|class)$/.test(String((a.name as AnyNode).name)));
  const value = attr?.value as AnyNode | undefined;
  if (!value || value.type !== 'JSXExpressionContainer') return { why: `${name} takes the class passed to it by spreading its props onto the tag, which plumber does not rewrite` };
  const E = value.expression as AnyNode;
  // the name the passed class goes by in the component: `className`, a name of its own, or `props.className`
  const p0 = ((fn as AnyNode).params as AnyNode[])[0];
  let ref: { name: string; member: boolean; def: boolean } | null = null;
  if (p0?.type === 'ObjectPattern') for (const pr of p0.properties as AnyNode[]) {
    if (pr.type !== 'Property' || String((pr.key as AnyNode).name ?? (pr.key as AnyNode).value) !== 'className') continue;
    const v = pr.value as AnyNode;
    if (v.type === 'Identifier') ref = { name: String(v.name), member: false, def: false };
    else if (v.type === 'AssignmentPattern' && (v.left as AnyNode).type === 'Identifier') ref = { name: String((v.left as AnyNode).name), member: false, def: (v.right as AnyNode).type === 'Literal' && typeof (v.right as AnyNode).value === 'string' };
  } else if (p0?.type === 'Identifier') ref = { name: String(p0.name), member: true, def: false };
  if (!ref) return { why: `${name} does not take a className of its own to rewrite` };
  const isRef = (n: AnyNode) => (ref!.member ? n.type === 'MemberExpression' && (n.object as AnyNode).type === 'Identifier' && String((n.object as AnyNode).name) === ref!.name && String((n.property as AnyNode).name) === 'className' : n.type === 'Identifier' && String(n.name) === ref!.name);
  const refSrc = ownText.slice(...((): [number, number] => { let s = 0, e = 0; const look = (n: AnyNode) => { if (!e && isRef(n)) { s = n.start; e = n.end; return; } for (const c of kids(n)) look(c); }; look(E); return [s, e]; })());
  if (!refSrc) return { why: `${name} does not join the className passed to it into this tag's classes` };
  const callee = E.type === 'CallExpression' ? E.callee as AnyNode : null;
  const shape = E.type === 'TemplateLiteral' ? 'template'
    : callee?.type === 'Identifier' && HELPERS.has(String(callee.name)) ? 'call'
    : callee?.type === 'MemberExpression' && String((callee.property as AnyNode).name) === 'join' && (callee.object as AnyNode).type === 'ArrayExpression' ? 'join' : null;
  if (!shape) return { why: `${name} joins its classes in a way plumber does not rewrite (${ownText.slice(E.start, Math.min(E.end, E.start + 40))}…)` };
  // the parts of the join, in order: class text, and the expressions between
  const parts: AnyNode[] = shape === 'template' ? [...(E.quasis as AnyNode[]), ...(E.expressions as AnyNode[])].sort((a, b) => a.start - b.start) : shape === 'call' ? (E.arguments as AnyNode[]) : (((callee!.object as AnyNode).elements as AnyNode[]).filter(Boolean));
  const refPart = parts.findIndex(p => isRef(p));
  if (refPart < 0) return { why: `${name} joins the className passed to it inside another expression, which plumber does not rewrite` };
  // where a template part's own text starts: TypeScript's parse spans the backtick or `}` before it
  const rawAt = (p: AnyNode) => p.start + (program.ts ? 1 : 0);
  const textOf = (p: AnyNode) => (p.type === 'TemplateElement' ? String((p.value as { raw: string }).raw) : (p.type === 'Literal' || p.type === 'StringLiteral') && typeof p.value === 'string' ? String(p.value) : null);
  // where each of its own classes to give way is written: a whole class in a part of the join every copy gets
  const spots: { cls: string; part: number; start: number; end: number }[] = [];
  for (const cls of need) {
    const k = parts.findIndex((p, i) => i !== refPart && textOf(p) !== null && words(textOf(p)!).includes(cls));
    if (k < 0) return { why: `${cls} is not written whole in ${name}'s own classes` };
    const p = parts[k]!, body = p.type === 'TemplateElement' ? rawAt(p) : p.start + 1, t = textOf(p)!;
    const m = new RegExp(`(?<=^|\\s)${reEsc(cls)}(?=\\s|$)`).exec(t)!;
    if (p.type === 'TemplateElement' && ((m.index === 0 && k > 0) || (m.index + cls.length === t.length && k < parts.length - 1))) return { why: `${cls} is glued to an expression in ${name}'s classes` };
    spots.push({ cls, part: k, start: body + m.index, end: body + m.index + cls.length });
  }
  const quote = /from\s+(['"])/.exec(ownText)?.[1] ?? "'", q = (s: string) => `${quote}${s.replace(new RegExp(quote, 'g'), `\\${quote}`)}${quote}`;
  const line = lineAt(ownText, E.start), base = parts.filter((_, i) => i !== refPart).flatMap(p => (textOf(p) === null ? [] : words(textOf(p)!)));
  // every other place that gives the component a class
  const uses = (await placesOf(root, texts, name, own)).filter(u => !(u.file === place.file && u.at === place.at));
  const atOf = (u: { file: string; line: number }) => `${u.file.split('/').pop()}:${u.line}`;
  const ways: Way[] = [], whyNot: string[] = [];

  // merge: through the project's helper, the passed class last
  const helper = await mergeHelper(root, texts, own, ownText), tw = helper ? await twMergeOf(root) : null;
  if (helper && tw) {
    const objects = parts.some(p => p.type === 'ObjectExpression' || p.type === 'ArrayExpression');
    if (parts.slice(refPart + 1).some(p => textOf(p) === null || words(textOf(p)!).length)) whyNot.push(`the className passed to ${name} does not come last in its classes`);
    else if (helper.raw && objects) whyNot.push('twMerge takes no objects of classes');
    else {
      const args = shape === 'template' ? parts.flatMap(p => (p.type === 'TemplateElement' ? (words(textOf(p)!).length ? [q(words(textOf(p)!).join(' '))] : []) : [ownText.slice(p.start, p.end)])) : parts.map(p => ownText.slice(p.start, p.end));
      const splices: Splice[] = [{ start: E.start, end: E.end, text: `${helper.name}(${args.join(', ')})` }];
      if (helper.add) { const last = [...(program.body as AnyNode[])].filter(s => s.type === 'ImportDeclaration').pop(); const at0 = last ? ownText.indexOf('\n', last.end) + 1 || ownText.length : 0; splices.push({ start: at0, end: at0, text: `${helper.add}\n` }); }
      const pairs: Takeover['pairs'] = [], onPage: Way['onPage'] = [];
      let fails: string | null = null;
      for (const u of uses) {
        if (!u.classes.length && !u.unknown) continue;
        if (u.unknown) { onPage.push({ at: atOf(u), words: u.classes }); continue; }
        const joined = [...base, ...u.classes], kept = words(tw(joined.join(' ')));
        for (const d of joined.filter(c => !kept.includes(c))) { const keep = kept.find(k => tw(`${d} ${k}`) === k); if (!keep) { fails = `${helper.name} would drop ${d} at ${atOf(u)}`; break; } pairs.push({ at: atOf(u), drop: d, keep }); }
        if (fails) break;
      }
      if (fails) whyNot.push(fails);
      else ways.push({ how: 'merge', words: `${name} joins its classes with ${helper.name}, so a class passed in takes the place of its own`, line, splices, predict: cls => tw(cls), pairs, onPage });
    }
  }
  // default: each of its own classes to give way kept unless the class passed in sets the same thing
  const theme = await themeNames(root, texts), tests = spots.map(s => ({ ...s, family: familyOf(s.cls, theme) }));
  const blind = tests.find(t => !t.family);
  if (blind) whyNot.push(`plumber does not know which classes set what ${blind.cls} sets`);
  else {
    const arg = `${refSrc}${ref.def ? '' : " ?? ''"}`, test = (f: string) => `/${f}/.test(${arg})`;
    const splices: Splice[] = [];
    for (const t of tests) {
      const p = parts[t.part]!, cond = test(t.family!);
      if (shape === 'template') splices.push({ start: t.start, end: t.end, text: `\${${cond} ? ${q('')} : ${q(t.cls)}}` });
      else {
        // out of its text, and in as a part of its own right after it
        const s = textOf(p)!, rest = words(s).filter(c => c !== t.cls).join(' ');
        splices.push({ start: p.start + 1, end: p.end - 1, text: rest });
        splices.push({ start: p.end, end: p.end, text: shape === 'call' ? `, !${cond} && ${q(t.cls)}` : `, ${cond} ? ${q('')} : ${q(t.cls)}` });
      }
    }
    // (two classes taken out of one string: the string is written once, with both out)
    const merged = new Map<string, Splice>();
    for (const s of splices) { const k = `${s.start}:${s.end}`; const had = merged.get(k); if (had && s.start !== s.end) { const keep = words(had.text).filter(c => words(s.text).includes(c)); had.text = keep.join(' '); } else if (had) had.text += s.text; else merged.set(k, { ...s }); }
    const pairs: Takeover['pairs'] = [], onPage: Way['onPage'] = [];
    let fails: string | null = null;
    for (const u of uses) {
      if (!u.classes.length && !u.unknown) continue;
      // (what it is given is worked out when it runs: its copy on the page is measured as it is given, when it is there)
      if (u.unknown) { onPage.push({ at: atOf(u), words: u.classes }); continue; }
      for (const t of tests) { const re = new RegExp(t.family!); const keep = u.classes.find(c => re.test(c)); if (keep) pairs.push({ at: atOf(u), drop: t.cls, keep }); }
    }
    if (fails) whyNot.push(fails);
    else ways.push({ how: 'default', words: `${name} keeps ${need.join(' ')} unless the class passed to it sets the same thing`, line, splices: [...merged.values()], pairs, onPage,
      predict: (cls, passed) => { const given = passed ?? words(cls).filter(c => !base.includes(c)).join(' '); return words(cls).filter(c => !tests.some(t => t.cls === c && new RegExp(t.family!).test(given))).join(' '); } });
  }
  return ways.length ? { ways } : { why: whyNot[0] ?? `${name} cannot be rewritten to take it` };
}
const splice = (text: string, list: Splice[]) => [...list].sort((a, b) => b.start - a.start || b.end - a.end).reduce((t, s) => t.slice(0, s.start) + s.text + t.slice(s.end), text);

/**
 * The class for this one copy alone, at the place its component is drawn: the edits go into `texts`. `el` is the
 * element's entry in the page's ask (its ops), `at` its stamp, `drawn` what the page drew. Where the component keeps its
 * own class over a passed one, it is rewritten to take it (Takeover): a dry ask says the ways and what each draws, and
 * a write takes the way the page proved (`opts.takeover`). → the edit (and the component's), or why not.
 */
export async function placeOne(root: string, texts: Texts, el: { n: number; at: string; text: string; tag: string; ops: LayoutOp[] }, drawn: Drawn[], part?: { one: string; many: string }, opts: { dry?: boolean; takeover?: Takeover['how']; others?: { cls: string; passed: string | null }[]; self?: { cls: string; passed: string | null } } = {}): Promise<{ edit: LayoutEdit; also?: LayoutEdit[]; offers?: Takeover[] } | { why: string }> {
  const piece = `<${el.tag}> "${el.text}"`;
  const call = drawn[el.n]?.calls?.[0];
  if (!call?.name) return { why: 'the page cannot say which component draws it' };
  const stamp = parseStamp(el.at); if (!stamp) return { why: 'its stamp cannot be read' };
  const own = stampedFile(root, stamp.source), ownText = await texts.get(own).catch(() => null);
  if (ownText === null) return { why: `${relative(root, own)} cannot be read` };
  // where the component is drawn: the file of the element round that place, else every file that draws the component
  const holder = call.parent ? parseStamp(call.parent) : null;
  const files = holder ? [stampedFile(root, holder.source)] : (await glob(['**/*.{jsx,tsx,js,ts}'], { cwd: root, absolute: true, ignore: ['**/node_modules/**', '**/dist/**', '**/.*/**', '**/*.d.ts'] }).catch(() => [] as string[]));
  let places: Place[] = [], file = '';
  for (const f of files) {
    const t = await texts.get(f).catch(() => null);
    if (t === null || !t.includes(`<${call.name}`)) continue;
    const got = placesIn(f, t, call.name, call.owner ?? null, holder ? holder.line : null);
    if (got.length) { places = got; file = f; break; }
  }
  const many = call.count ?? 1, words = `${many} ${part?.many ?? `${call.name}s`}`, base = (f: string) => f.split('/').pop();
  // By the child slot React's record gives (code.js `calls`): the place among the children of the element round it,
  // which holds where the places are not counted alike (a static place beside a list, a place held by another
  // component's tag)
  let bySlot: Place | null = null;
  if (holder && call.slot !== undefined) {
    const f = stampedFile(root, holder.source), t = await texts.get(f).catch(() => null);
    const got = t === null ? null : placeBySlot(f, t, call, holder.line);
    // (a list's items: as many as the page draws from that slot)
    const items = drawn.filter(d => { const c = d.calls?.[0]; return c?.name === call.name && c.parent === call.parent && c.slot === call.slot && c.item !== undefined; }).length;
    if (got && 'why' in got) return { why: got.why.replace('{words}', `${items || many} ${part?.many ?? `${call.name}s`}`) };
    if (got) { bySlot = got.place; file = f; }
  }
  // one line in a list draws them all: none has a place of its own
  if (!bySlot && places.length === 1 && (places[0]!.inList || many > 1)) return { why: `one line in a list draws all ${words} (${base(file)}:${places[0]!.line})` };
  // the line that draws it: on a tag that takes the className its component is given, or not
  const at = offsetOf(ownText, stamp.line, stamp.column - 1);
  if (at < 0 || !takesClassName(ownText, at)) return { why: `${call.name} takes no class for it from where it is drawn (${base(own)}:${stamp.line})` };
  if (!bySlot && !places.length) return { why: `the place that draws this ${call.name} was not found in your code` };
  if (!bySlot && (places.length !== many || places.some(p => p.inList))) return { why: `${base(file)} draws ${plural(places.length, `<${call.name}>`)} there and the page ${many}, so which is this one is not certain` };
  const place = bySlot ?? places[call.index ?? 0]!, text = await texts.get(file), open = place.el.openingElement as AnyNode;
  const put = [...new Set(el.ops.flatMap(o => o.to))];
  if (!put.length) return { why: 'there is no class to put on it' };
  // The class goes in at the place and the component's own stays, so it must win over it: the component joins the
  // class passed in after its own with tailwind-merge (a cn made with it, twMerge), or the page measured the class it
  // takes later in the stylesheet than the one it replaces. Otherwise it is not written, and the reason says why.
  const swaps = el.ops.filter((o): o is Extract<LayoutOp, { kind: 'swap' }> => o.kind === 'swap');
  // its own classes that would still win over the one passed in: the component is rewritten to take it, or it is refused
  const need: Extract<LayoutOp, { kind: 'swap' }>[] = [];
  if (swaps.length) {
    const sources = () => glob(['**/*.{jsx,tsx,js,ts,mjs,mts}'], { cwd: root, absolute: true, ignore: ['**/node_modules/**', '**/dist/**', '**/.*/**', '**/*.d.ts'] }).catch(() => [] as string[]);
    const trace = await traceClasses(own, ownText, at, async f => texts.get(f).catch(() => null), sources);
    const passed = trace?.reads.find(r => r.prop === 'className');
    for (const o of swaps) {
      if (!o.to.length) return { why: `${o.from} would have to come off ${call.name}'s own classes, which a class passed in at the place cannot do` };
      const mine = (trace?.leaves ?? []).filter(l => l.classes.includes(o.from) && !l.group);
      // a class given at the place itself is taken off there, beside the new one
      if (!mine.length && (trace?.leaves ?? []).some(l => l.group && l.classes.includes(o.from))) continue;
      const merged = mine.length > 0 && mine.every(l => l.join && passed?.join && l.join.call === passed.join.call && passed.join.merges && passed.join.arg > l.join.arg);
      if (merged || o.wins === true) continue;
      need.push(o);
    }
  }
  let rewrite: { splices: Splice[]; edit: LayoutEdit } | null = null, offers: Takeover[] | undefined, ways: Way[] = [];
  if (need.length) {
    const where = ` (${base(own)})`, froms = need.map(o => o.from);
    const got = await takeOver(root, texts, own, ownText, at, call.name, froms, { file, at: place.el.start });
    if ('why' in got) return { why: `${froms.join(' ')} stays in ${call.name}'s own classes${where} over a class passed in, and it cannot be rewritten to take one: ${got.why}` };
    ways = got.ways;
    const way = opts.dry ? got.ways[0]! : got.ways.find(w => w.how === opts.takeover);
    if (!way) return { why: opts.takeover ? `${call.name} can no longer be rewritten the way the page measured` : `${call.name} would have to be rewritten to take a class passed to it over its own ${froms.join(' ')}, and the page has not measured its other copies yet` };
    const was = ownText.slice(...((): [number, number] => { const s = way.splices[0]!.start, e = way.splices[0]!.end; return [ownText.lastIndexOf('\n', s - 1) + 1, (ownText.indexOf('\n', e) + 1 || ownText.length + 1) - 1]; })());
    rewrite = { splices: way.splices, edit: { file: relative(root, own), line: way.line, piece: `<${call.name}>`, change: `${way.words} (${was.trim().slice(0, 80)}…)` } };
  }
  const attr = (open.attributes as AnyNode[]).find(a => a.type === 'JSXAttribute' && isNode(a.name) && /^(?:className|class)$/.test(String((a.name as AnyNode).name)));
  let at1: Splice, change: string;
  if (!attr) {
    const nameEnd = (open.name as AnyNode).end;
    at1 = { start: nameEnd, end: nameEnd, text: ` className="${put.join(' ')}"` };
    change = `+ className="${put.join(' ')}"`;
  } else {
    const v = attr.value as AnyNode | null;
    const lit = v && (v.type === 'Literal' || v.type === 'StringLiteral') ? v : v?.type === 'JSXExpressionContainer' && isNode(v.expression) && (v.expression.type === 'Literal' || (v.expression.type === 'TemplateLiteral' && !(v.expression.expressions as unknown[]).length)) ? v.expression : null;
    if (!lit) return { why: `its className at ${relative(root, file)}:${place.line} is worked out by an expression` };
    const s = lit.start + 1, e = lit.end - 1, was = text.slice(s, e).split(/\s+/).filter(Boolean);
    const kept = was.filter(c => !put.some(p => kindOf(p) && kindOf(p) === kindOf(c)));
    const cls = [...kept, ...put.filter(p => !kept.includes(p))].join(' ');
    at1 = { start: s, end: e, text: cls };
    change = `${was.join(' ')} → ${cls}`;
  }
  // each way, with what every other copy and this one would be drawn with after it: this one with the classes it is given
  // now (and those it is given in their place), for the page to hold to the value it previewed
  if (ways.length) {
    const self = opts.self, given = at1.start === at1.end ? put.join(' ') : at1.text;
    const now = self ? (self.passed ?? '') : '', mine = self ? self.cls.split(/\s+/).filter(c => c && !now.split(/\s+/).includes(c)) : [];
    offers = ways.map(w => ({ how: w.how, component: call.name, words: w.words, file: relative(root, own), line: w.line, others: (opts.others ?? []).map(o => w.predict(o.cls, o.passed)), pairs: w.pairs, ...(w.onPage.length ? { onPage: w.onPage } : {}), ...(self && self.passed !== null ? { self: w.predict([...mine, ...given.split(/\s+/)].filter(Boolean).join(' '), given) } : {}) }));
  }
  // the place, and the component rewritten to take what it is given (in one text when it draws itself in its own file)
  if (rewrite && own === file) texts.set(file, splice(text, [at1, ...rewrite.splices]));
  else { texts.set(file, splice(text, [at1])); if (rewrite) texts.set(own, splice(ownText, rewrite.splices)); }
  return { edit: { file: relative(root, file), line: place.line, piece, change: `${change} (on this ${call.name} only, where it is drawn)` }, ...(rewrite ? { also: [rewrite.edit] } : {}), ...(offers ? { offers } : {}) };
}
// which of an element's children holds a node, as React counts them (JSX text of spaces and line breaks and a comment
// in braces are not children), and whether a callback (a .map) lies between
const keepText = (t: string) => /\S/.test(t) || (!/[\r\n]/.test(t) && t.length > 0);
function slotIn(holder: AnyNode, node: AnyNode, between: AnyNode[]): { slot: number; list: boolean; only: boolean } | null {
  if (between.some(a => a.type === 'JSXAttribute')) return null;
  const kids = ((holder.children as AnyNode[] | undefined) ?? []).filter(k => !(k.type === 'JSXText' && !keepText(String(k.value))) && !(k.type === 'JSXExpressionContainer' && (k.expression as AnyNode).type === 'JSXEmptyExpression'));
  const slot = kids.findIndex(k => k.start <= node.start && node.end <= k.end);
  return slot < 0 ? null : { slot, list: between.some(a => FUNCTION.test(a.type)), only: kids.length === 1 };
}
type Call = NonNullable<Drawn['calls']>[number];
/** The place of `call.name` the page's record names by its child slot: in the DOM element at `holderLine` (or in the
 *  component tag it names `within`, which sits in that element), in its owner's code. → the place, why not, or null
 *  when the file does not say. */
function placeBySlot(file: string, text: string, call: Call, holderLine: number): { place: Place } | { why: string } | null {
  const program = parse(file, text); if (!program) return null;
  const stack: AnyNode[] = [], hits: Place[] = [];
  let list = false;
  const fnName = (fn: AnyNode, parent: AnyNode | undefined) => (fn.type === 'FunctionDeclaration' && isNode(fn.id) ? String(fn.id.name) : parent?.type === 'VariableDeclarator' && isNode(parent.id) ? String(parent.id.name) : '');
  const ownerOk = (upto: number) => { for (let i = upto; i >= 0; i--) { const a = stack[i]!; if (FUNCTION.test(a.type)) { const n = fnName(a, stack[i - 1]); if (/^[A-Z]/.test(n)) return (call.owner ?? null) === null || n === call.owner; } } return false; };
  const nearestEl = (from: number) => { for (let i = from; i >= 0; i--) if (stack[i]!.type === 'JSXElement') return i; return -1; };
  const fits = (s: { slot: number; list: boolean; only: boolean } | null, slot?: number, item?: number) => Boolean(s) && (s!.list ? (s!.only ? item === undefined : item !== undefined && s!.slot === slot) : item === undefined && s!.slot === slot);
  const visit = (n: AnyNode) => {
    if (n.type === 'JSXElement' && tagName(n) === call.name) {
      const h = nearestEl(stack.length - 1);
      if (h >= 0) {
        const H = stack[h]!, mine = slotIn(H, n, stack.slice(h + 1));
        if (call.within) {
          const d = nearestEl(h - 1), D = d >= 0 ? stack[d]! : null;
          if (D && tagName(H) === call.within.name && /^[a-z]/.test(tagName(D)) && lineAt(text, D.start) === holderLine && fits(slotIn(D, H, stack.slice(d + 1, h)), call.within.slot, call.within.item) && fits(mine, call.slot, call.item) && ownerOk(d)) hits.push({ el: n, inList: Boolean(mine?.list), holder: D, line: lineAt(text, n.start) });
        } else if (/^[a-z]/.test(tagName(H)) && lineAt(text, H.start) === holderLine && fits(mine, call.slot, call.item) && ownerOk(h)) {
          hits.push({ el: n, inList: Boolean(mine?.list), holder: H, line: lineAt(text, n.start) });
          if (mine?.list) list = true;
        }
      }
    }
    stack.push(n); for (const c of kids(n)) visit(c); stack.pop();
  };
  visit(program);
  if (hits.length !== 1) return hits.length ? { why: `${hits.length} places in ${file.split('/').pop()} fit where the page says this one is drawn, so which is this one is not certain` } : null;
  if (list) return { why: `one line in a list draws all {words} (${file.split('/').pop()}:${hits[0]!.line})` };
  return { place: hits[0]! };
}

function offsetOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let n = 1; n < line; n++) { const next = text.indexOf('\n', offset); if (next < 0) return -1; offset = next + 1; }
  return text[offset + column] === '<' ? offset + column : -1;
}

// ── the token ───────────────────────────────────────────────────────────────

const CSS_IGNORE = ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.next/**', '**/.*/**'];
/** Where each declaration of a custom property sits: its file, the range of its value, and the block it is in. */
async function declarations(root: string, texts: Texts, name: string): Promise<{ file: string; start: number; end: number; value: string; block: string; line: number }[]> {
  const files = await glob(['**/*.css'], { cwd: root, absolute: true, ignore: CSS_IGNORE }).catch(() => [] as string[]);
  const out: { file: string; start: number; end: number; value: string; block: string; line: number }[] = [];
  const esc = name.replace(/[-]/g, '\\-');
  for (const file of files) {
    const text = await texts.get(file).catch(() => null); if (text === null || !text.includes(name)) continue;
    for (const m of text.matchAll(new RegExp(`(^|[\\s;{])(${esc})\\s*:\\s*([^;}]+?)\\s*(?=[;}])`, 'g'))) {
      const at = m.index! + m[0]!.indexOf(m[3]!, m[1]!.length + m[2]!.length);
      out.push({ file, start: at, end: at + m[3]!.length, value: m[3]!, block: blockOf(text, at), line: lineAt(text, at) });
    }
  }
  return out;
}
// the header of the block an offset is in: `@theme`, `:root`, `.dark`
function blockOf(text: string, offset: number): string {
  let depth = 0;
  for (let i = offset; i >= 0; i--) {
    const c = text[i];
    if (c === '}') depth++;
    else if (c === '{') { if (depth === 0) { const from = Math.max(text.lastIndexOf('}', i - 1), text.lastIndexOf(';', i - 1), text.lastIndexOf('*/', i - 1) + 1) + 1; return text.slice(from, i).trim(); } depth--; }
  }
  return '';
}
/** A length in px written in the unit the token was written in. */
function spell(was: string, px: number): string | null {
  const r = (v: number) => String(Math.round(v * 10000) / 10000);
  if (/^-?[\d.]+px$/.test(was)) return `${r(px)}px`;
  if (/^-?[\d.]+rem$/.test(was)) return `${r(px / 16)}rem`;
  if (/^-?[\d.]+em$/.test(was)) return `${r(px / 16)}em`;
  if (/^-?[\d.]+$/.test(was) && was !== '0') return null;
  return null;
}

/** The token's new value, written where the project declares it. → the edits, or why not. */
export async function placeToken(root: string, texts: Texts, token: TokenAsk): Promise<{ edits: LayoutEdit[] } | { why: string }> {
  const edits: LayoutEdit[] = [];
  for (const [k, one] of [{ var: token.var, to: token.to }, ...(token.also ?? [])].entries()) {
    const all = await declarations(root, texts, one.var);
    const own = all.filter(d => /^@theme\b/.test(d.block) || /(^|,)\s*:(?:root|host)\b/.test(d.block));
    const list = own.length ? own : all;
    if (!list.length) { if (k === 0) return { why: `your ${token.name} token is not declared in a stylesheet of this project` }; continue; }
    if (list.length > 1) return { why: `${one.var} is declared in ${list.length} places (${list.map(d => `${relative(root, d.file)}:${d.line}`).join(', ')}), so which to change is not certain` };
    const d = list[0]!, px = parseFloat(one.to);
    const value = Number.isFinite(px) ? spell(d.value.trim(), px) : null;
    if (!value) { if (k === 0) return { why: `${one.var} is written as ${d.value.trim()}, worked out rather than a length, so plumber does not write a number over it` }; continue; }
    if (value === d.value.trim()) continue;
    const text = await texts.get(d.file);
    if (text.slice(d.start, d.end) !== d.value) return { why: `${relative(root, d.file)}:${d.line} changed while it was read` };
    texts.set(d.file, text.slice(0, d.start) + value + text.slice(d.end));
    edits.push({ file: relative(root, d.file), line: d.line, piece: k === 0 ? `your ${token.name} token` : `the ${/--line-height$/.test(one.var) ? 'line height' : one.var} it brings`, change: `${one.var}: ${d.value.trim()} → ${value}` });
  }
  if (!edits.length) return { why: `your ${token.name} token already has that value` };
  return { edits };
}

// ── the site, for the token ─────────────────────────────────────────────────

interface Kept { routes: { path: string; address: string; image: Buffer | null; tall: number; boxes: [number, number, number, number][]; uses: number }[]; classes: string[]; name: string; address: string; width: number }
const looked = new Map<string, Kept>();
const lookKey = (root: string, v: string) => `${root}|${v}`;
const usesOf = (looks: { cls: string; box: [number, number, number, number] }[], classes: Set<string>) => looks.filter(l => l.cls.split(/\s+/).some(c => classes.has(c)));

/** Which of the site's pages use the token, one line a page: `/team: uses your s4 token in 6 places`. Read with
 *  src/shape-site.ts (the routes the home page leads to and the router files name), in a browser of its own. */
export async function lookSite(root: string, look: LookAsk): Promise<LayoutSkip[]> {
  const got = await lookSitePages(root, look);
  const out: LayoutSkip[] = got.pages.map(r => ({ piece: r.path, reason: r.uses ? `uses your ${look.name} token in ${plural(r.uses, 'place')}` : 'does not use it' }));
  if (got.unread) out.push({ piece: 'more', reason: `${plural(got.unread, 'more page')} found and not read` });
  return out;
}

/** What a look at the site answers the live view with, as data: each page read and how many places on it use the
 *  token, and how many pages were found and not read. */
export interface LookAnswer { name: string; pages: { path: string; uses: number }[]; unread: number }

/** Which of the site's pages use the token, as data (the live view's ask `look`, src/cli.ts). The reading is kept for
 *  the proof of the token's write, as lookSite keeps it. */
export async function lookSitePages(root: string, look: LookAsk): Promise<LookAnswer> {
  const [{ readSite, readersFor }, { launchChromium }] = await Promise.all([import('./shape-site.js'), import('./craft-run.js')]);
  const browser = await launchChromium(), width = look.width ?? 1280, classes = new Set(look.classes);
  try {
    const site = await readSite(browser, { root, origin: look.address, seeds: [new URL(look.address).pathname], max: 12, width, wait: 600, timeout: 30000, jobs: Math.min(2, readersFor().jobs) });
    const routes = site.read.map(r => { const users = usesOf(r.looks, classes); return { path: r.path, address: r.address, image: r.image, tall: r.tall, boxes: users.map(u => u.box), uses: users.length }; });
    looked.set(lookKey(root, look.var), { routes, classes: [...classes], name: look.name, address: look.address, width });
    return { name: look.name, pages: routes.map(r => ({ path: r.path, uses: r.uses })), unread: site.unread.length };
  } finally { await browser.close().catch(() => {}); }
}

/** Where the proof of a token's write will be, when the site was looked at for it; null when it was not. */
export function proofFor(root: string, v: string): string | null {
  if (!looked.has(lookKey(root, v))) return null;
  return join(cacheDirectory(root), 'shape-edit', `token-${v.replace(/^--/, '')}-${new Date().toISOString().replace(/[:.]/g, '-')}.html`);
}

/**
 * After the token's write: every page looked at is read again, and the proof page is written beside the history.
 * `written` is the write as kept in the history (each file and its hash once written): the after pictures count only
 * while the files still hold the write, from before the pages are read again to after. A U (or `plumber fix --undo`)
 * that lands first takes the write back under the reading, so the pictures would show the page undone and call it
 * the after: the proof then says the change was taken back, and shows no after.
 */
export async function proveToken(root: string, v: string, file: string, written: { file: string; hashAfter: string }[] = []): Promise<void> {
  const kept = looked.get(lookKey(root, v)); if (!kept) return;
  looked.delete(lookKey(root, v));
  const holds = async () => (await Promise.all(written.map(f => readSource(root, join(root, f.file)).then(got => got.hash === f.hashAfter, () => false)))).every(Boolean);
  await new Promise(r => setTimeout(r, 2500)); // the dev server's update: a page loaded now is drawn from the files as written
  let after: Map<string, { image: Buffer | null; tall: number; boxes: [number, number, number, number][] }> = new Map(), undone = !(await holds());
  if (!undone) {
    const [{ readSite }, { launchChromium }] = await Promise.all([import('./shape-site.js'), import('./craft-run.js')]);
    const browser = await launchChromium(), classes = new Set(kept.classes);
    try {
      const site = await readSite(browser, { root, origin: kept.address, seeds: kept.routes.map(r => r.path), max: kept.routes.length, width: kept.width, wait: 600, timeout: 30000, jobs: 2 });
      after = new Map(site.read.map(r => [r.path, { image: r.image, tall: r.tall, boxes: usesOf(r.looks, classes).map(u => u.box) }]));
    } finally { await browser.close().catch(() => {}); }
    undone = !(await holds());
  }
  ignoreCache(root);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, proofHtml(kept, undone ? new Map() : after, undone));
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
function proofHtml(kept: Kept, after: Map<string, { image: Buffer | null; tall: number; boxes: [number, number, number, number][] }>, undone = false): string {
  // each page cut to where the token is used (before and after together, so the two line up), a little round it
  type Box = [number, number, number, number];
  const W = kept.width, cropOf = (boxes: Box[], tall: number): Box => {
    if (!boxes.length) return [0, 0, W, Math.min(tall, 900)];
    const x0 = Math.max(0, Math.min(...boxes.map(b => b[0])) - 32), y0 = Math.max(0, Math.min(...boxes.map(b => b[1])) - 32);
    const x1 = Math.min(W, Math.max(...boxes.map(b => b[0] + b[2])) + 32), y1 = Math.min(tall, Math.max(...boxes.map(b => b[1] + b[3])) + 32);
    return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
  };
  const pct = (v: number, of: number) => `${Math.round((10000 * v) / of) / 100}%`;
  const shot = (image: Buffer | null, crop: Box, boxes: Box[], said: string, none = 'not read') => {
    const [cx, cy, cw, ch] = crop;
    return image
      ? `<figure><figcaption>${said}</figcaption><div class="shot" style="aspect-ratio:${cw}/${ch}"><img src="data:image/jpeg;base64,${image.toString('base64')}" alt="" style="width:${pct(W, cw)};left:${pct(-cx, cw)};top:${pct(-cy, ch)}">${boxes.map(([x, y, w, h]) => `<i style="left:${pct(x - cx, cw)};top:${pct(y - cy, ch)};width:${pct(w, cw)};height:${pct(h, ch)}"></i>`).join('')}</div></figure>`
      : `<figure><figcaption>${said}</figcaption><p class="none">${none}</p></figure>`;
  };
  const uses = kept.routes.filter(r => r.uses), rows = kept.routes.map(r => {
    const a = after.get(r.path), crop = cropOf([...r.boxes, ...(a?.boxes ?? [])], Math.min(r.tall, a?.tall ?? r.tall, 12000));
    return `<section><h2>${esc(r.path)} <span>${r.uses ? `${plural(r.uses, 'place')} use it` : 'does not use it'}</span></h2><div class="pair">${shot(r.image, crop, r.boxes, 'Before')}${a ? shot(a.image, crop, a.boxes, 'After') : shot(null, crop, [], 'After', undone ? 'taken back before it was read' : 'not read')}</div></section>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Your ${esc(kept.name)} token</title><style>
:root { color-scheme: light dark; --ink: #1c1b19; --ink-2: #5f5d58; --paper: #fbfaf7; --rule: #e4e1da; --sky: #3d8bfd; }
@media (prefers-color-scheme: dark) { :root { --ink: #ecebe7; --ink-2: #a8a6a0; --paper: #1b1a18; --rule: #34322e; } }
body { margin: 0; padding: 32px 16px 64px; background: var(--paper); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; }
main { max-width: 1200px; margin: 0 auto; } h1 { font-size: 24px; margin: 0 0 4px; } .lede { color: var(--ink-2); margin: 0 0 24px; }
section { border-top: 1px solid var(--rule); padding: 20px 0; } h2 { font-size: 16px; margin: 0 0 12px; } h2 span { font-weight: 400; color: var(--ink-2); margin-left: 8px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; } figure { margin: 0; min-width: 0; } figcaption { font-size: 12px; color: var(--ink-2); margin-bottom: 6px; }
.shot { position: relative; width: 100%; overflow: hidden; border-radius: 6px; box-shadow: 0 0 0 1px var(--rule); background: #fff; }
.shot img { position: absolute; display: block; height: auto; max-width: none; } .shot i { position: absolute; box-sizing: border-box; border: 1.5px solid var(--sky); border-radius: 2px; }
.none { color: var(--ink-2); } @media (max-width: 640px) { .pair { grid-template-columns: 1fr; } }
</style></head><body><main><h1>Your ${esc(kept.name)} token, before and after</h1><p class="lede">${plural(uses.length, 'page')} of ${kept.routes.length} use it. ${undone ? 'You took the change back before your pages were read again, so there are no after pictures. Each place that uses the token is outlined on your pages as they were.' : 'Every place that uses it is outlined, on each page as it was and as your code draws it now.'}</p>${rows}</main></body></html>`;
}
