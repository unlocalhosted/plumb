/**
 * Where the classes on one JSX tag are written (src/shape-write.ts). A tag's className is often not text on the tag:
 * a badge drawn for High, Medium and Low takes its colours from a lookup (`PRIORITY[level]`), a ternary, a
 * `cn(base, variants[size])` or a cva recipe, and the class to change lives in that data. This module follows the
 * className expression from the tag to every piece of class text that can reach it, and says of each piece:
 *
 *   where it is written     the file and the range of the text inside its quotes (or of one part of a template)
 *   its classes             the whole classes in it (a part glued to `${…}`, as `bg-${tone}-50`, is not one)
 *   always                  whether every element the tag draws gets it (the tag's own text, a base), or only some
 *                           (one side of a ternary, one entry of a map, one cva variant)
 *   shared                  whether something other than this tag can reach it: a name used again in its file, an
 *                           exported or imported constant, a cva recipe exported for other components
 *
 * A local function's result is followed into what it returns (`full()`, `size(dense)`), with each parameter read as the
 * argument written where it is called, or its default; props spread onto the tag (`{...props}`, `{...rest}`) carry the
 * className written where the component is used; a constant imported under another name (`export { x as y }`, a
 * re-export) is followed to where it is written. What cannot be followed (a value worked out at run time, a spread of
 * something else) is said in `open`, in words, so a class that is not found in any text can be refused with the
 * reason. Nothing is evaluated: the project's code never runs.
 */
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, relative } from 'node:path';
import { parseSync } from 'oxc-parser';
import type { Node, Program } from 'oxc-parser';
import { ResolverFactory } from 'oxc-resolver';
import { parseStamp, stampedFile } from './stamp.js';

export interface ClassLeaf {
  /** absolute path of the file it is written in */
  file: string;
  /** the range of the class text itself, inside its quotes */
  start: number; end: number;
  text: string;
  /** the whole classes in it */
  classes: string[];
  always: boolean;
  shared: boolean;
  /** what it is, in words: "the tag's own classes", `the "Low" entry of PRIORITY` */
  where: string;
  /** 1-based line of the text in its file */
  line: number;
  /** a part of a template, with a `${…}` right before it or right after it (a class glued to one is not whole) */
  quasi: boolean; before: boolean; after: boolean;
  /** passed in as a prop: the source of the place that passes it, and which prop of which component (`group`) */
  site?: string; group?: string;
  /** passed in as a prop: where that place is among the places that draw the component, to be matched to the page */
  call?: CallSite;
  /** the joiner it is an argument of (`cn(base, entry)`): the call, which argument it is, and whether the joiner
   *  resolves two classes that set one thing by keeping the later (tailwind-merge) */
  join?: { call: number; arg: number; merges: boolean };
  /** passed in at the one place the page says drew the element asked of (leavesFor): it draws what that place draws */
  placed?: boolean;
}
/**
 * One place a component is drawn, said the way the page can say it of an element (overlay/src/shape/code.js, `calls`):
 * the component, the component whose code holds the place (`owner`), the JSX element that holds it there (its file,
 * line and column, as a stamp says them; none when it is the owner's outermost JSX), and which of the places drawing
 * the component in that element it is, of how many. `certain` is false when the count on the page cannot be trusted
 * to pair up one to one with the places in the code (a place inside a callback, or held by another component's tag).
 */
export interface CallSite {
  name: string; owner: string | null; file: string; line: number; column: number; index: number; count: number; certain: boolean;
  /** which child of the element round it the place is (`slot`, as React counts the children it is given), whether it
   *  is inside a list there (a `.map`), and whether it is that element's only child; matched to the page by React's
   *  own record of the element's props (overlay/src/shape/code.js, `calls`), so a place in a map is found too */
  slot?: number; list?: boolean; only?: boolean;
  /** a place held by another component's tag the owner writes (`<Box><Tag/></Box>`): that tag, and its own slot in the
   *  DOM element round it (which `line` and `column` then name) */
  within?: { name: string; slot: number; list: boolean; only: boolean };
}
export interface ClassTrace {
  leaves: ClassLeaf[];
  /** what the classes also come from that cannot be followed, in words */
  open: string[];
  /** each prop the class text reads where the component is used (`className`), with the joiner it is an argument of:
   *  whether a class passed in there comes after the tag's own and wins over them */
  reads: { prop: string; join?: ClassLeaf['join'] }[];
  /** whether the tag has a className at all */
  attr: boolean;
}

type AnyNode = Node & { start: number; end: number; type: string; [key: string]: unknown };
interface Parsed { file: string; text: string; ast: Program; lines: number[]; /** parsed as TypeScript: a template's parts then span their delimiters (the backtick, `${` and `}`) */ ts: boolean }
/** A function's parameter: of its first, the prop it takes (`{ tone = 'x' }`), or the whole props (`props`). */
interface Param { kind: 'param'; fn: AnyNode; prop?: string; props?: true; def?: AnyNode; rest?: string[]; index?: number }
interface Scope { start: number; end: number; names: Map<string, Param | { kind: 'const' | 'let'; init: AnyNode | null; exported: boolean; start: number }> }
/** What a module exports under each name: a name of its own, or one it passes on from another module. */
type Export = { local: string } | { from: string; name: string };
interface Module { parsed: Parsed; scopes: Scope[]; imports: Map<string, { from: string; name: string }>; refs: Map<string, number[]>; exported: Set<string>; exports: Map<string, Export> }

const HELPERS = new Set(['cn', 'clsx', 'cx', 'twMerge', 'twJoin', 'classNames', 'classnames', 'cnMerge', 'mergeClasses']);
const RECIPES = new Set(['cva', 'tv']);
const FUNCTION = /^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;

const isNode = (v: unknown): v is AnyNode => typeof v === 'object' && v !== null && typeof (v as { type?: unknown }).type === 'string';
function children(node: AnyNode): AnyNode[] {
  const out: AnyNode[] = [];
  for (const key of Object.keys(node)) {
    if (key === 'parent' || key === 'typeAnnotation' || key === 'returnType' || key === 'typeParameters' || key === 'typeArguments') continue;
    const v = node[key];
    if (Array.isArray(v)) { for (const x of v) if (isNode(x)) out.push(x); } else if (isNode(v)) out.push(v);
  }
  return out;
}
const unwrap = (node: AnyNode): AnyNode => (/^(?:TSAsExpression|TSSatisfiesExpression|TSNonNullExpression|TSTypeAssertion|ParenthesizedExpression)$/.test(node.type) ? unwrap(node.expression as AnyNode) : node);
const nameOf = (node: AnyNode | undefined): string => (!node ? '' : node.type === 'Identifier' || node.type === 'JSXIdentifier' ? String(node.name) : node.type === 'Literal' ? String(node.value) : '');

function parse(file: string, text: string): Parsed | null {
  const ext = extname(file).slice(1), langs: ('ts' | 'tsx' | 'jsx' | 'js')[] = ext === 'ts' || ext === 'mts' || ext === 'cts' ? ['ts', 'tsx'] : ext === 'tsx' ? ['tsx'] : ['jsx', 'tsx'];
  for (const lang of langs) {
    try {
      const got = parseSync(file, text, { lang, preserveParens: false } as Parameters<typeof parseSync>[2]);
      if (got.errors.length) continue;
      const lines = [0]; for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) lines.push(i + 1);
      return { file, text, ast: got.program, lines, ts: lang === 'ts' || lang === 'tsx' };
    } catch { /* the next language */ }
  }
  return null;
}
const lineOf = (p: Parsed, offset: number) => { let lo = 0, hi = p.lines.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (p.lines[mid]! <= offset) lo = mid; else hi = mid - 1; } return lo + 1; };

/** The names each function (and the module) declares, what is imported, and where each name is read. */
function moduleOf(parsed: Parsed): Module {
  const program = parsed.ast as unknown as AnyNode;
  const top: Scope = { start: program.start, end: program.end, names: new Map() }, scopes: Scope[] = [top];
  const imports = new Map<string, { from: string; name: string }>(), refs = new Map<string, number[]>(), exported = new Set<string>(), exports = new Map<string, Export>();
  // `first`: the function's first parameter, a component's props: each name it binds knows its prop
  // `index`: which parameter a plain name is, so a call's argument can stand for it
  const bindings = (pattern: AnyNode | null | undefined, into: Scope, fn: AnyNode, first: boolean, prop?: string, def?: AnyNode, index?: number) => {
    if (!pattern) return;
    const p = unwrap(pattern);
    if (p.type === 'Identifier') into.names.set(String(p.name), { kind: 'param', fn, ...(first && prop ? { prop } : first ? { props: true as const } : {}), ...(def ? { def } : {}), ...(index !== undefined ? { index } : {}) });
    else if (p.type === 'ObjectPattern') for (const x of (p.properties as AnyNode[])) {
      // the rest of a component's props: every prop but those taken out beside it (`{ label, ...rest }`)
      if (x.type === 'RestElement') {
        const arg = unwrap(x.argument as AnyNode), taken = (p.properties as AnyNode[]).filter(o => o.type !== 'RestElement').map(o => nameOf(o.key as AnyNode));
        if (first && !prop && arg.type === 'Identifier') into.names.set(String(arg.name), { kind: 'param', fn, rest: taken });
        else bindings(arg, into, fn, false);
      }
      else bindings(x.value as AnyNode, into, fn, first && !prop && !x.computed, nameOf(x.key as AnyNode));
    }
    else if (p.type === 'ArrayPattern') for (const el of (p.elements as (AnyNode | null)[])) bindings(el, into, fn, false);
    else if (p.type === 'AssignmentPattern') bindings(p.left as AnyNode, into, fn, first, prop, p.right as AnyNode, index);
    else if (p.type === 'RestElement') bindings(p.argument as AnyNode, into, fn, false);
  };
  // a name read: every Identifier but a declared one, a property's name, or a key
  const skip = new WeakSet<AnyNode>();
  const visit = (node: AnyNode, scope: Scope, exporting: boolean) => {
    let here = scope;
    if (FUNCTION.test(node.type)) {
      here = { start: node.start, end: node.end, names: new Map() }; scopes.push(here);
      for (const [k, param] of (node.params as AnyNode[] ?? []).entries()) { bindings(param, here, node, k === 0, undefined, undefined, k); markPattern(param); }
      // a function declared by name stands for itself, so a call of it can be followed into what it returns
      if (node.type === 'FunctionDeclaration' && isNode(node.id)) { scope.names.set(String(node.id.name), { kind: 'const', init: node, exported: exporting, start: node.start }); skip.add(node.id); if (exporting) { exported.add(String(node.id.name)); exports.set(String(node.id.name), { local: String(node.id.name) }); } }
    }
    if (node.type === 'ImportDeclaration') {
      for (const s of (node.specifiers as AnyNode[])) {
        const local = String((s.local as AnyNode).name);
        imports.set(local, { from: String((node.source as AnyNode).value), name: s.type === 'ImportDefaultSpecifier' ? 'default' : s.type === 'ImportNamespaceSpecifier' ? '*' : nameOf(s.imported as AnyNode) });
      }
      return;
    }
    if (node.type === 'ExportNamedDeclaration') {
      // `export { x as y }` names x outside the file as y; `export { x as y } from './z'` passes z's x on as y
      const from = isNode(node.source) ? String(node.source.value) : null;
      for (const s of (node.specifiers as AnyNode[] ?? [])) {
        const local = nameOf(s.local as AnyNode), as = nameOf(s.exported as AnyNode) || local;
        if (from) exports.set(as, { from, name: local }); else { exported.add(local); exports.set(as, { local }); }
      }
      if (isNode(node.declaration)) visit(node.declaration, scope, true);
      return;
    }
    if (node.type === 'ExportDefaultDeclaration' && isNode(node.declaration) && node.declaration.type === 'Identifier') { exported.add(String(node.declaration.name)); exports.set('default', { local: String(node.declaration.name) }); }
    if (node.type === 'VariableDeclaration') {
      for (const d of (node.declarations as AnyNode[])) {
        const id = d.id as AnyNode;
        if (id.type === 'Identifier') { here.names.set(String(id.name), { kind: node.kind === 'const' ? 'const' : 'let', init: isNode(d.init) ? d.init : null, exported: exporting, start: d.start }); skip.add(id); if (exporting) { exported.add(String(id.name)); exports.set(String(id.name), { local: String(id.name) }); } }
        else { bindings(id, here, node, false); markPattern(id); }
      }
    }
    if (node.type === 'MemberExpression' && !node.computed && isNode(node.property)) skip.add(node.property);
    if ((node.type === 'Property' || node.type === 'MethodDefinition' || node.type === 'PropertyDefinition') && !node.computed && isNode(node.key) && !(node.shorthand)) skip.add(node.key);
    if (node.type === 'Identifier' && !skip.has(node)) { const list = refs.get(String(node.name)) ?? []; list.push(node.start); refs.set(String(node.name), list); }
    for (const child of children(node)) visit(child, here, false);
  };
  const markPattern = (pattern: AnyNode) => { const walk = (n: AnyNode) => { if (n.type === 'Identifier') skip.add(n); for (const c of children(n)) walk(c); }; walk(pattern); };
  for (const statement of (program.body as AnyNode[])) visit(statement, top, false);
  return { parsed, scopes, imports, refs, exported, exports };
}

/** The name a component function is declared with: `function NavItem`, `const NavItem = (…) =>`, `memo(…)`. */
function componentName(mod: Module, fn: AnyNode): string | null {
  if (fn.type === 'FunctionDeclaration' && isNode(fn.id)) return /^[A-Z]/.test(String(fn.id.name)) ? String(fn.id.name) : null;
  let got: string | null = null;
  const find = (n: AnyNode) => {
    if (got || n.start > fn.start || n.end < fn.end) return;
    if (n.type === 'VariableDeclarator' && isNode(n.init) && (n.id as AnyNode).type === 'Identifier') {
      const init = unwrap(n.init);
      if (init === fn || (init.type === 'CallExpression' && (init.arguments as AnyNode[]).some(a => unwrap(a) === fn))) { got = String((n.id as AnyNode).name); return; }
    }
    for (const c of children(n)) find(c);
  };
  find(mod.parsed.ast as unknown as AnyNode);
  return got && /^[A-Z]/.test(got) ? got : null;
}

let resolving: ResolverFactory | null = null;
const resolverOf = () => (resolving ??= new ResolverFactory({ tsconfig: 'auto', extensions: ['.tsx', '.ts', '.jsx', '.js', '.mjs'], extensionAlias: { '.js': ['.ts', '.tsx', '.js'] }, conditionNames: ['import', 'default'] }));

/**
 * The class text that can reach the tag opening at `offset` in `file`. `load` reads a file of the project (null when
 * it is not one); `root` is where imports are resolved from. Null when the file does not parse or holds no tag there.
 */
export async function traceClasses(file: string, text: string, offset: number, load: (file: string) => Promise<string | null>, sources: () => Promise<string[]> = async () => []): Promise<ClassTrace | null> {
  const modules = new Map<string, Module | null>(), resolver = resolverOf();
  const moduleFor = async (path: string, known?: string): Promise<Module | null> => {
    if (modules.has(path)) return modules.get(path)!;
    const t = known ?? await load(path), parsed = t === null ? null : parse(path, t), mod = parsed ? moduleOf(parsed) : null;
    modules.set(path, mod); return mod;
  };
  const home = await moduleFor(file, text);
  if (!home) return null;
  let tag: AnyNode | null = null;
  const find = (node: AnyNode) => { if (tag || node.start > offset || node.end <= offset) return; if (node.type === 'JSXOpeningElement' && node.start === offset) { tag = node; return; } for (const c of children(node)) find(c); };
  find(home.parsed.ast as unknown as AnyNode);
  if (!tag) return null;
  const opening = tag as AnyNode;
  const leaves: ClassLeaf[] = [], open: string[] = [], reads: ClassTrace['reads'] = [];
  const attrs = opening.attributes as AnyNode[], at = attrs.findIndex(a => a.type === 'JSXAttribute' && /^(?:className|class)$/.test(nameOf(a.name as AnyNode)));

  // `bound`: a function's parameters while what it returns is followed, each as the argument written where it is
  // called (or its default); null when nothing is passed for it
  interface Ctx { mod: Module; always: boolean; shared: boolean; where: string; seen: Set<string>; site?: { text: string; group: string; call?: CallSite }; bound?: Map<string, { node: AnyNode; ctx: Ctx } | null>; join?: ClassLeaf['join'] }
  const leaf = (ctx: Ctx, start: number, end: number, quasi: boolean, before = false, after = false) => {
    const t = ctx.mod.parsed.text.slice(start, end);
    leaves.push({ file: ctx.mod.parsed.file, start, end, text: t, classes: wholeClasses(t, before, after), always: ctx.always, shared: ctx.shared, where: ctx.where, line: lineOf(ctx.mod.parsed, start), quasi, before, after, ...(ctx.site ? { site: ctx.site.text, group: ctx.site.group, ...(ctx.site.call ? { call: ctx.site.call } : {}) } : {}), ...(ctx.join ? { join: ctx.join } : {}) });
  };
  const boundKey = (mod: Module, fn: AnyNode, name: string) => `${mod.parsed.file}:${fn.start}:${name}`;
  // a name, as the place it is read from sees it: the innermost function that declares it, else the module, else an import
  const binding = async (ctx: Ctx, name: string, from: number): Promise<{ init: AnyNode; mod: Module; shared: boolean } | { why: string; param?: Param }> => {
    const scope = ctx.mod.scopes.filter(s => s.start <= from && from < s.end && s.names.has(name)).sort((a, b) => b.start - a.start)[0];
    if (scope) {
      const b = scope.names.get(name)!;
      if (b.kind === 'param') return { why: `${name}, a value passed in`, param: b };
      if (b.kind === 'let') return { why: `${name}, a variable that can change` };
      if (!b.init) return { why: `${name}, a function` };
      const reads = (ctx.mod.refs.get(name) ?? []).filter(r => r >= scope.start && r < scope.end).length;
      return { init: b.init, mod: ctx.mod, shared: b.exported || ctx.mod.exported.has(name) || reads > 1 };
    }
    const imp = ctx.mod.imports.get(name);
    if (!imp || imp.name === '*') return { why: imp ? `${name}, imported whole` : `${name}, which is not declared in the file` };
    // the module it is imported from, and on through every module that passes it on under a name (a re-export)
    let spec = imp.from, wanted = imp.name, dir = dirname(ctx.mod.parsed.file);
    for (let hop = 0; hop < 6; hop++) {
      const got = resolver.sync(dir, spec);
      if (!got.path || /(?:^|\/)node_modules\//.test(got.path)) return { why: `${name}, from ${spec}` };
      const other = await moduleFor(got.path), out = other?.exports.get(wanted);
      // a module whose exports are not listed by name (`export *`) is looked in for a top-level name as before
      const local = out && 'local' in out ? out.local : !out && wanted !== 'default' ? wanted : null;
      if (out && 'from' in out) { spec = out.from; wanted = out.name; dir = dirname(got.path); continue; }
      const b = other && local ? other.scopes[0]!.names.get(local) : undefined;
      if (!other || !b || b.kind !== 'const' || !b.init) return { why: `${name}, from ${relative(dirname(file), got.path) || got.path}` };
      return { init: b.init, mod: other, shared: true };
    }
    return { why: `${name}, passed on through too many files` };
  };
  // the objects or arrays an expression like `MAP`, `MAP[k]`, `MAP.a[k]` stands for, each with what reaches it
  const targets = async (node: AnyNode, ctx: Ctx): Promise<{ node: AnyNode; ctx: Ctx; name: string }[] | { why: string }> => {
    const n = unwrap(node);
    if (n.type === 'ObjectExpression' || n.type === 'ArrayExpression') return [{ node: n, ctx, name: 'a lookup' }];
    if (n.type === 'Identifier') {
      const name = String(n.name);
      if (ctx.seen.has(name)) return { why: `${name}, which refers to itself` };
      const b = await binding(ctx, name, n.start);
      if ('why' in b) return b;
      const v = unwrap(b.init);
      return v.type === 'ObjectExpression' || v.type === 'ArrayExpression' ? [{ node: v, ctx: { ...ctx, mod: b.mod, shared: ctx.shared || b.shared, seen: new Set([...ctx.seen, name]) }, name }] : { why: `${name}, which is not a lookup written in the code` };
    }
    if (n.type === 'MemberExpression') {
      const up = await targets(n.object as AnyNode, ctx);
      if ('why' in up) return up;
      const out: { node: AnyNode; ctx: Ctx; name: string }[] = [];
      const key = !n.computed ? nameOf(n.property as AnyNode) : unwrap(n.property as AnyNode).type === 'Literal' ? String((unwrap(n.property as AnyNode)).value) : null;
      for (const t of up) for (const e of entries(t.node)) if (key === null || e.key === key) {
        const v = unwrap(e.value);
        if (v.type === 'ObjectExpression' || v.type === 'ArrayExpression') out.push({ node: v, ctx: { ...t.ctx, always: t.ctx.always && key !== null }, name: `${t.name}.${e.key}` });
      }
      return out;
    }
    return { why: 'an expression that is not a lookup' };
  };
  const entries = (node: AnyNode): { key: string; value: AnyNode }[] => node.type === 'ArrayExpression'
    ? (node.elements as (AnyNode | null)[]).flatMap((e, k) => (e && e.type !== 'SpreadElement' ? [{ key: String(k), value: e }] : []))
    : (node.properties as AnyNode[]).flatMap(p => (p.type === 'Property' && (!p.computed || unwrap(p.key as AnyNode).type === 'Literal') ? [{ key: nameOf(unwrap(p.key as AnyNode)), value: p.value as AnyNode }] : []));

  const walk = async (input: AnyNode, ctx: Ctx): Promise<void> => {
    const node = unwrap(input);
    switch (node.type) {
      case 'JSXExpressionContainer': if (isNode(node.expression) && node.expression.type !== 'JSXEmptyExpression') await walk(node.expression, ctx); return;
      case 'Literal': if (typeof node.value === 'string') leaf(ctx, node.start + 1, node.end - 1, false); return;
      case 'TemplateLiteral': {
        const quasis = node.quasis as AnyNode[], exprs = node.expressions as AnyNode[];
        // (its own text: past the backtick or `}` TypeScript's parse spans it from)
        quasis.forEach((q, k) => { const raw = String((q.value as { raw: string }).raw), at = q.start + (ctx.mod.parsed.ts ? 1 : 0); leaf(ctx, at, at + raw.length, true, k > 0, k < quasis.length - 1); });
        for (const e of exprs) await walk(e, ctx);
        return;
      }
      case 'ConditionalExpression': {
        const where = `one side of the condition at line ${lineOf(ctx.mod.parsed, node.start)}`;
        await walk(node.consequent as AnyNode, { ...ctx, always: false, where }); await walk(node.alternate as AnyNode, { ...ctx, always: false, where });
        return;
      }
      case 'LogicalExpression': {
        const where = `the condition at line ${lineOf(ctx.mod.parsed, node.start)}`;
        if (node.operator !== '&&') await walk(node.left as AnyNode, { ...ctx, always: false, where });
        await walk(node.right as AnyNode, { ...ctx, always: false, where });
        return;
      }
      case 'BinaryExpression': if (node.operator === '+') { await walk(node.left as AnyNode, ctx); await walk(node.right as AnyNode, ctx); } else open.push('arithmetic'); return;
      case 'ArrayExpression': for (const e of (node.elements as (AnyNode | null)[])) if (e) { if (e.type === 'SpreadElement') open.push('a spread list'); else await walk(e, ctx); } return;
      case 'ObjectExpression':
        // { 'bg-red-50 text-red-700': urgent }: each key is class text, drawn when its value is true
        for (const p of (node.properties as AnyNode[])) {
          if (p.type !== 'Property') { open.push('a spread object'); continue; }
          const key = unwrap(p.key as AnyNode), v = unwrap(p.value as AnyNode);
          if (v.type === 'Literal' && !v.value) continue;
          const c = { ...ctx, always: ctx.always && v.type === 'Literal' && Boolean(v.value) };
          if (key.type === 'Literal' && typeof key.value === 'string' && !p.computed) leaf(c, key.start + 1, key.end - 1, false);
          else if (key.type === 'Identifier' && !p.computed) leaf(c, key.start, key.end, false);
          else open.push('a key worked out by an expression');
        }
        return;
      case 'Identifier': {
        const name = String(node.name);
        if (name === 'undefined') return;
        if (ctx.seen.has(name)) { open.push(`${name}, which refers to itself`); return; }
        const b = await binding(ctx, name, node.start);
        if ('why' in b) {
          // a parameter of a function whose result is being followed: the argument passed for it, where it is called
          const key = b.param ? boundKey(ctx.mod, b.param.fn, name) : '';
          if (b.param && ctx.bound?.has(key)) { const arg = ctx.bound.get(key); if (arg) await walk(arg.node, { ...arg.ctx, always: arg.ctx.always && ctx.always }); return; }
          if (b.param?.prop) { reads.push({ prop: b.param.prop, ...(ctx.join ? { join: ctx.join } : {}) }); await passedIn(ctx, b.param.fn, b.param.prop, b.param.def); } else open.push(b.why);
          return;
        }
        const v = unwrap(b.init);
        if (v.type === 'CallExpression' && RECIPES.has(nameOf(v.callee as AnyNode))) { open.push(`${name}, a recipe used as a value`); return; }
        if (FUNCTION.test(v.type)) { open.push(`${name}, a function`); return; }
        await walk(b.init, { ...ctx, mod: b.mod, shared: ctx.shared || b.shared, seen: new Set([...ctx.seen, name]), where: ctx.where === "the tag's own classes" ? name : ctx.where });
        return;
      }
      case 'MemberExpression': {
        // props.tone: the prop, from where the component is used
        const object = unwrap(node.object as AnyNode);
        if (object.type === 'Identifier' && !node.computed) {
          const b = await binding(ctx, String(object.name), object.start);
          if ('why' in b && b.param?.props) { reads.push({ prop: nameOf(node.property as AnyNode), ...(ctx.join ? { join: ctx.join } : {}) }); await passedIn(ctx, b.param.fn, nameOf(node.property as AnyNode)); return; }
        }
        const got = await targets(node.object as AnyNode, ctx);
        if ('why' in got) { open.push(got.why); return; }
        const key = !node.computed ? nameOf(node.property as AnyNode) : unwrap(node.property as AnyNode).type === 'Literal' ? String(unwrap(node.property as AnyNode).value) : null;
        for (const t of got) for (const e of entries(t.node)) if (key === null || e.key === key) {
          await walk(e.value, { ...t.ctx, always: t.ctx.always && key !== null, where: t.node.type === 'ArrayExpression' ? `entry ${e.key} of ${t.name}` : `the "${e.key}" entry of ${t.name}` });
        }
        return;
      }
      case 'CallExpression': {
        const callee = unwrap(node.callee as AnyNode), args = node.arguments as AnyNode[];
        const name = callee.type === 'MemberExpression' && !callee.computed ? nameOf(callee.property as AnyNode) : nameOf(callee);
        if (HELPERS.has(name)) { const merges = await mergesOf(ctx, name, callee); for (const [k, a] of args.entries()) await walk(a, { ...ctx, join: { call: node.start, arg: k, merges } }); return; }
        if (name === 'join' && callee.type === 'MemberExpression') { await walk(callee.object as AnyNode, ctx); return; }
        if (name === 'trim' && callee.type === 'MemberExpression') { await walk(callee.object as AnyNode, ctx); return; }
        // a recipe: buttonVariants({ variant, size }) where buttonVariants = cva(base, { variants })
        if (callee.type === 'Identifier') {
          const b = await binding(ctx, name, callee.start);
          if (!('why' in b)) {
            const v = unwrap(b.init);
            if (v.type === 'CallExpression' && RECIPES.has(nameOf(v.callee as AnyNode))) {
              const passed = args[0] ? unwrap(args[0]) : null;
              if (passed?.type === 'ObjectExpression' && (passed.properties as AnyNode[]).some(p => p.type !== 'Property' || /^(?:class|className)$/.test(nameOf(p.key as AnyNode)))) open.push(`the className passed to ${name}()`);
              await recipe(v, { ...ctx, mod: b.mod, shared: ctx.shared || b.shared, seen: new Set([...ctx.seen, name]) }, name);
              return;
            }
            // a function of the project: what it returns
            if (FUNCTION.test(v.type) && !ctx.seen.has(name)) { await called(v, args, node, ctx, { ...ctx, mod: b.mod, shared: ctx.shared || b.shared, seen: new Set([...ctx.seen, name]) }, name); return; }
          }
        }
        open.push(`what ${name || 'a function'}() returns`);
        return;
      }
      default: open.push('an expression');
    }
  };
  // Whether a joiner keeps the later of two classes that set one thing: twMerge does; a cn or cx of the project does
  // when its file uses tailwind-merge; clsx and classnames join and keep both
  const mergesOf = async (ctx: Ctx, name: string, callee: AnyNode): Promise<boolean> => {
    if (name === 'twMerge') return true;
    if (callee.type !== 'Identifier') return false;
    const b = await binding(ctx, name, callee.start);
    if ('why' in b) { const imp = ctx.mod.imports.get(name); return imp?.from === 'tailwind-merge'; }
    return /from\s+["']tailwind-merge["']|require\(\s*["']tailwind-merge["']\s*\)/.test(b.mod.parsed.text);
  };
  // A function's result: every value it returns, each drawn only when it is the one returned (unless there is one),
  // with its parameters read as the arguments of this call. What it works out any other way is said as open.
  const called = async (fn: AnyNode, args: AnyNode[], call: AnyNode, caller: Ctx, inner: Ctx, name: string) => {
    const body = fn.body as AnyNode, returns: AnyNode[] = [];
    if (body.type !== 'BlockStatement') returns.push(body);
    else {
      const look = (n: AnyNode) => { if (FUNCTION.test(n.type) || n.type === 'ClassBody') return; if (n.type === 'ReturnStatement') { if (isNode(n.argument)) returns.push(n.argument); return; } for (const c of children(n)) look(c); };
      for (const st of (body.body as AnyNode[])) look(st);
    }
    if (!returns.length) { open.push(`what ${name}() returns`); return; }
    const bound = new Map(inner.bound ?? []), line = lineOf(caller.mod.parsed, call.start);
    for (const [k, param] of (fn.params as AnyNode[]).entries()) {
      if (args.slice(0, k + 1).some(a => a.type === 'SpreadElement')) break;
      const p = unwrap(param), id = p.type === 'AssignmentPattern' ? unwrap(p.left as AnyNode) : p, def = p.type === 'AssignmentPattern' ? p.right as AnyNode : null;
      if (id.type !== 'Identifier') continue;
      const arg = args[k];
      bound.set(boundKey(inner.mod, fn, String(id.name)), arg ? { node: arg, ctx: { ...caller, where: `the argument to ${name}() at line ${line}` } } : def ? { node: def, ctx: { ...inner, bound, where: `the default ${String(id.name)} of ${name}()` } } : null);
    }
    for (const r of returns) await walk(r, { ...inner, bound, always: inner.always && returns.length === 1, where: `what ${name}() returns` });
  };

  // cva(base, { variants: { size: { sm: '…' } }, compoundVariants: [{ …, class: '…' }] }) and tv({ base, variants })
  const recipe = async (call: AnyNode, ctx: Ctx, name: string) => {
    const args = call.arguments as AnyNode[], tv = nameOf(call.callee as AnyNode) === 'tv';
    const config = args[tv ? 0 : 1] ? unwrap(args[tv ? 0 : 1]!) : null;
    const prop = (o: AnyNode | null, key: string) => (o?.type === 'ObjectExpression' ? (o.properties as AnyNode[]).find(p => p.type === 'Property' && nameOf(unwrap(p.key as AnyNode)) === key)?.value as AnyNode | undefined : undefined);
    const base = tv ? prop(config, 'base') : args[0];
    if (base) await walk(base, { ...ctx, where: `the base of ${name}` });
    const variants = prop(config, 'variants') ? unwrap(prop(config, 'variants')!) : null;
    if (variants?.type === 'ObjectExpression') for (const g of entries(variants)) {
      const group = unwrap(g.value);
      if (group.type !== 'ObjectExpression') { open.push(`the ${g.key} variants of ${name}`); continue; }
      for (const e of entries(group)) await walk(e.value, { ...ctx, always: false, where: `the ${g.key} "${e.key}" variant of ${name}` });
    }
    const compound = prop(config, 'compoundVariants') ? unwrap(prop(config, 'compoundVariants')!) : null;
    if (compound?.type === 'ArrayExpression') for (const c of (compound.elements as (AnyNode | null)[])) {
      const cls = c ? prop(unwrap(c), 'class') ?? prop(unwrap(c), 'className') : undefined;
      if (cls) await walk(cls, { ...ctx, always: false, where: `a compound variant of ${name}` });
    }
  };

  // A prop: the component's name, then every place in the project that draws it, and the class text each passes. Each
  // place draws only some of the elements of the tag (a nav link passed tone="text-gray-500"), so what it passes is
  // never drawn on all of them. A place that leaves the prop out draws the default.
  const passedIn = async (ctx: Ctx, fn: AnyNode, prop: string, def?: AnyNode) => {
    const name = componentName(ctx.mod, fn), key = `${ctx.mod.parsed.file}#${name}.${prop}`;
    if (!name || ctx.seen.has(key)) { open.push(`${prop}, a value passed in`); return; }
    const seen = new Set([...ctx.seen, key]);
    const before = leaves.length;
    if (def) await walk(def, { ...ctx, always: false, seen, where: `the default ${prop} of ${name}` });
    const defaults = leaves.length - before;
    let found = 0, omitted = 0;
    for (const path of await sources()) {
      const t = await load(path);
      if (t === null || !t.includes(`<${name}`)) continue;
      const mod = await moduleFor(path, t);
      if (!mod) continue;
      // the same component: drawn in its own file, or imported from it
      const imp = mod.imports.get(name);
      if (path !== ctx.mod.parsed.file && (!imp || resolver.sync(dirname(path), imp.from).path !== ctx.mod.parsed.file)) continue;
      const uses: AnyNode[] = [], places = new Map<AnyNode, Place>(), stack: AnyNode[] = [];
      const look = (n: AnyNode) => {
        if (n.type === 'JSXElement' && nameOf((n.openingElement as AnyNode).name as AnyNode) === name) { uses.push(n); places.set(n, placeOf(mod, stack, n)); }
        stack.push(n); for (const c of children(n)) look(c); stack.pop();
      };
      look(mod.parsed.ast as unknown as AnyNode);
      for (const use of uses) {
        found++;
        const attrs = (use.openingElement as AnyNode).attributes as AnyNode[], given = attrs.find(a => a.type === 'JSXAttribute' && nameOf(a.name as AnyNode) === prop);
        // which of the places drawing it in the element that holds it this one is, as the page can count them
        const place = places.get(use)!, mates = uses.filter(u => places.get(u)!.holder === place.holder && places.get(u)!.fn === place.fn);
        const round = place.within ? place.dom! : place.holder, holderAt = round ? lineOf(mod.parsed, round.start) : 0;
        const call: CallSite = { name, owner: place.owner, file: path, line: holderAt, column: round ? round.start - mod.parsed.lines[holderAt - 1]! + 1 : 0, index: mates.indexOf(use), count: mates.length, certain: place.certain, ...(place.at ?? {}), ...(place.within ? { within: place.within } : {}) };
        const line = lineOf(mod.parsed, use.start), site = { text: mod.parsed.text.slice(use.start, Math.min(use.end, use.start + 600)), group: key, call };
        if (!given) { omitted++; if (attrs.some(a => a.type === 'JSXSpreadAttribute')) open.push(`the ${prop} spread into <${name}> at line ${line}`); continue; }
        if (given.value) await walk(given.value as AnyNode, { mod, always: false, shared: ctx.shared, seen, site, where: `the ${prop} passed to <${name}> at ${relative(dirname(file), path) || path.split('/').pop()}:${line}` });
      }
    }
    if (!found) open.push(`${prop}, passed to ${name} where it is used, and no use of it was found`);
    // a default that no place leaves the prop out for draws nothing
    else if (!omitted && defaults) leaves.splice(before, defaults);
  };
  // Where a place that draws a component sits: the JSX element round it (a DOM tag, whose stamp the page has), or the
  // outermost JSX of the component it is written in. Certain only when nothing between them can draw it a number of
  // times other than once (a callback, a map) and the element round it is not another component's tag.
  interface Slot { slot: number; list: boolean; only: boolean }
  interface Place { holder: AnyNode | null; fn: AnyNode | null; owner: string | null; certain: boolean; at?: Slot; within?: { name: string } & Slot; dom?: AnyNode }
  // which of an element's children holds a node, as React counts them: JSX text that is only spaces and line breaks,
  // and a comment in braces, are not children
  const keepText = (t: string) => /\S/.test(t) || (!/[\r\n]/.test(t) && t.length > 0);
  const slotIn = (holder: AnyNode, node: AnyNode, between: AnyNode[]): Slot | null => {
    if (between.some(a => a.type === 'JSXAttribute')) return null;
    const kids = ((holder.children as AnyNode[] | undefined) ?? []).filter(k => !(k.type === 'JSXText' && !keepText(String(k.value))) && !(k.type === 'JSXExpressionContainer' && (k.expression as AnyNode).type === 'JSXEmptyExpression'));
    const slot = kids.findIndex(k => k.start <= node.start && node.end <= k.end);
    return slot < 0 ? null : { slot, list: between.some(a => FUNCTION.test(a.type)), only: kids.length === 1 };
  };
  const tagOf = (el: AnyNode) => nameOf((el.openingElement as AnyNode).name as AnyNode);
  const owners = new Map<AnyNode, string | null>();
  const ownerOf = (mod: Module, fn: AnyNode) => { if (!owners.has(fn)) owners.set(fn, componentName(mod, fn)); return owners.get(fn)!; };
  const placeOf = (mod: Module, up: AnyNode[], node: AnyNode): Place => {
    let holder: AnyNode | null = null, fn: AnyNode | null = null, certain = true, hi = -1;
    for (let i = up.length - 1; i >= 0; i--) {
      const a = up[i]!;
      if (a.type === 'JSXAttribute') { certain = false; continue; }
      if (a.type === 'JSXElement' && !holder) { holder = a; hi = i; const tag = (a.openingElement as AnyNode).name as AnyNode; if (tag.type !== 'JSXIdentifier' || !/^[a-z]/.test(String(tag.name))) certain = false; }
      if (FUNCTION.test(a.type)) {
        const owner = ownerOf(mod, a);
        if (!owner) { if (!holder) certain = false; continue; }
        const place: Place = { holder, fn: holder ? null : a, owner, certain };
        if (!holder) return place;
        // its child slot in the element round it; and when that element is another component's tag, that tag's own
        // slot in the DOM element round it, with nothing between them that draws it more than once
        const at = slotIn(holder, node, up.slice(hi + 1));
        if (!at) return place;
        if (/^[a-z]/.test(tagOf(holder))) return { ...place, at };
        const j = up.slice(i + 1, hi).map((x, k) => ({ x, k: k + i + 1 })).reverse().find(({ x }) => x.type === 'JSXElement');
        if (!j || !/^[a-z]/.test(tagOf(j.x)) || up.slice(j.k + 1, hi).some(x => FUNCTION.test(x.type))) return place;
        const w = slotIn(j.x, holder, up.slice(j.k + 1, hi));
        return w && !w.list ? { ...place, at, within: { name: tagOf(holder), ...w }, dom: j.x } : place;
      }
    }
    return { holder, fn: null, owner: null, certain: false };
  };

  const value = at < 0 ? null : attrs[at]!.value as AnyNode | null;
  if (value) await walk(value, { mod: home, always: true, shared: false, where: "the tag's own classes", seen: new Set() });
  // props spread onto the tag after its className (or with none): the className written where the component is used,
  // which takes the place of the tag's own wherever it is passed
  const own = leaves.length;
  let carried = false;
  for (const [i, a] of attrs.entries()) {
    if (a.type !== 'JSXSpreadAttribute' || (at >= 0 && i < at)) continue;
    const arg = unwrap(a.argument as AnyNode), said = at < 0 ? 'props spread into the tag' : 'props spread into the tag after its className';
    const b = arg.type === 'Identifier' ? await binding({ mod: home, always: false, shared: false, where: '', seen: new Set() }, String(arg.name), arg.start) : null;
    const param = b && 'why' in b ? b.param : undefined;
    if (!param || !(param.props || param.rest)) { open.push(said); continue; }
    if (param.rest?.includes('className')) continue;
    await passedIn({ mod: home, always: false, shared: false, where: "the className passed in", seen: new Set() }, param.fn, 'className');
    carried = true;
  }
  if (carried) for (const l of leaves.slice(0, own)) l.always = false;
  return { leaves, open: [...new Set(open)], attr: at >= 0 || carried, reads };
}

/**
 * Where a component is drawn, as the page says it of one element (overlay/src/shape/code.js `calls`, nearest component
 * first): its name, the component whose code draws it, the stamp of the DOM element round that place, which of the
 * alike places there it is, and its child slot (and list item) as React counts them.
 */
export interface DrawnCall { name: string; owner: string | null; parent?: string | null; index?: number; count?: number; slot?: number; item?: number; within?: { name: string; slot?: number; item?: number } }

// a child slot of the code against the page's: a list's items share its slot (or, as the only child, are the children
// themselves); anything else is its slot alone
const slotted = (c: { slot?: number; list?: boolean; only?: boolean }, p: { slot?: number; item?: number }) => (c.list ? (c.only ? p.item === undefined : p.item !== undefined && p.slot === c.slot) : p.item === undefined && p.slot === c.slot);
const realPaths = new Map<string, string>();
const realFile = (f: string) => { if (!realPaths.has(f)) { let r = f; try { r = realpathSync(f); } catch { /* as named */ } realPaths.set(f, r); } return realPaths.get(f)!; };
/**
 * Whether class text passed in as a prop (`leaf.call`, a place in the code) is what drew an element, by the page's
 * record of where the element's component was drawn (`calls`): the same component, owner, DOM element round it, and
 * child slot (or, where the record has no slot, the same place among alike places). A wrapper used all over the app
 * (a router's `<Link>` that spreads its props onto an `<a>`) draws every link from one line; this is how the one place
 * that passed this link its classes is told from the others.
 */
export function drewIt(root: string, leaf: ClassLeaf, calls: DrawnCall[] | undefined): boolean {
  const c = leaf.call, q = c ? calls?.find(x => x.name === c.name) : undefined;
  const bySlot = Boolean(c && q && c.slot !== undefined && q.slot !== undefined && q.parent !== undefined);
  if (bySlot && (!slotted(c!, q!) || Boolean(c!.within) !== Boolean(q!.within) || (c!.within && (c!.within.name !== q!.within!.name || !slotted(c!.within, q!.within!))))) return false;
  const p = bySlot ? q : c?.certain ? q : undefined;
  if (!c || !p || p.parent === undefined || (p.owner ?? null) !== c.owner) return false;
  if (!bySlot && (p.index === undefined || p.index !== c.index || p.count !== c.count)) return false;
  if (p.parent === null) return c.line === 0;
  const s = parseStamp(p.parent);
  if (!s || s.line !== c.line || s.column !== c.column) return false;
  try { return realFile(stampedFile(root, s.source)) === realFile(c.file); } catch { return false; }
}
/**
 * The class text that draws one element, for a writer that must change it there: where the element's className is
 * passed in through a wrapper (a prop, or props spread onto the tag) from several places, only the place the page says
 * drew it, and its text then counts as always on that element (it is what that place gives every element it draws).
 * Elsewhere the trace's leaves as they are.
 */
export function leavesFor(root: string, trace: ClassTrace, calls: DrawnCall[] | undefined): ClassLeaf[] {
  const passed = trace.leaves.filter(l => l.group && l.call);
  if (!passed.length || !calls?.length) return trace.leaves;
  const mine = passed.filter(l => drewIt(root, l, calls));
  if (!mine.length) return trace.leaves;
  // (one place: its text is this element's own; the other places' texts draw other elements)
  const places = new Set(mine.map(l => `${l.call!.file}:${l.site}`));
  if (places.size !== 1) return trace.leaves;
  return [...trace.leaves.filter(l => !l.group), ...mine.map(l => ({ ...l, placed: true, always: l.always || !/condition|entry|variant/.test(l.where) }))];
}

/** The whole classes in class text: a word touching a `${…}` before or after it is only part of a class. */
export function wholeClasses(text: string, before: boolean, after: boolean): string[] {
  return [...text.matchAll(/\S+/g)].filter(w => !(before && w.index === 0) && !(after && w.index! + w[0].length === text.length)).map(w => w[0]);
}

/** Reads a file of the project as text, for the tracer: null when it cannot be read. */
export const readText = (path: string) => readFile(path, 'utf8').catch(() => null);
