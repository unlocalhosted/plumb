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
 * What cannot be followed (a prop passed in, a function's result, a spread) is said in `open`, in words, so a class
 * that is not found in any text can be refused with the reason. Nothing is evaluated: the project's code never runs.
 */
import { readFile } from 'node:fs/promises';
import { dirname, extname, relative } from 'node:path';
import { parseSync } from 'oxc-parser';
import type { Node, Program } from 'oxc-parser';
import { ResolverFactory } from 'oxc-resolver';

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
}
export interface ClassTrace {
  leaves: ClassLeaf[];
  /** what the classes also come from that cannot be followed, in words */
  open: string[];
  /** whether the tag has a className at all */
  attr: boolean;
}

type AnyNode = Node & { start: number; end: number; type: string; [key: string]: unknown };
interface Parsed { file: string; text: string; ast: Program; lines: number[] }
/** A function's parameter: of its first, the prop it takes (`{ tone = 'x' }`), or the whole props (`props`). */
interface Param { kind: 'param'; fn: AnyNode; prop?: string; props?: true; def?: AnyNode }
interface Scope { start: number; end: number; names: Map<string, Param | { kind: 'const' | 'let'; init: AnyNode | null; exported: boolean; start: number }> }
interface Module { parsed: Parsed; scopes: Scope[]; imports: Map<string, { from: string; name: string }>; refs: Map<string, number[]>; exported: Set<string> }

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
      return { file, text, ast: got.program, lines };
    } catch { /* the next language */ }
  }
  return null;
}
const lineOf = (p: Parsed, offset: number) => { let lo = 0, hi = p.lines.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (p.lines[mid]! <= offset) lo = mid; else hi = mid - 1; } return lo + 1; };

/** The names each function (and the module) declares, what is imported, and where each name is read. */
function moduleOf(parsed: Parsed): Module {
  const program = parsed.ast as unknown as AnyNode;
  const top: Scope = { start: program.start, end: program.end, names: new Map() }, scopes: Scope[] = [top];
  const imports = new Map<string, { from: string; name: string }>(), refs = new Map<string, number[]>(), exported = new Set<string>();
  // `first`: the function's first parameter, a component's props: each name it binds knows its prop
  const bindings = (pattern: AnyNode | null | undefined, into: Scope, fn: AnyNode, first: boolean, prop?: string, def?: AnyNode) => {
    if (!pattern) return;
    const p = unwrap(pattern);
    if (p.type === 'Identifier') into.names.set(String(p.name), { kind: 'param', fn, ...(first && prop ? { prop } : first ? { props: true as const } : {}), ...(def ? { def } : {}) });
    else if (p.type === 'ObjectPattern') for (const x of (p.properties as AnyNode[])) {
      if (x.type === 'RestElement') bindings(x.argument as AnyNode, into, fn, false);
      else bindings(x.value as AnyNode, into, fn, first && !prop && !x.computed, nameOf(x.key as AnyNode));
    }
    else if (p.type === 'ArrayPattern') for (const el of (p.elements as (AnyNode | null)[])) bindings(el, into, fn, false);
    else if (p.type === 'AssignmentPattern') bindings(p.left as AnyNode, into, fn, first, prop, p.right as AnyNode);
    else if (p.type === 'RestElement') bindings(p.argument as AnyNode, into, fn, false);
  };
  // a name read: every Identifier but a declared one, a property's name, or a key
  const skip = new WeakSet<AnyNode>();
  const visit = (node: AnyNode, scope: Scope, exporting: boolean) => {
    let here = scope;
    if (FUNCTION.test(node.type)) {
      here = { start: node.start, end: node.end, names: new Map() }; scopes.push(here);
      for (const [k, param] of (node.params as AnyNode[] ?? []).entries()) { bindings(param, here, node, k === 0); markPattern(param); }
      if (node.type === 'FunctionDeclaration' && isNode(node.id)) { scope.names.set(String(node.id.name), { kind: 'const', init: null, exported: exporting, start: node.start }); skip.add(node.id); if (exporting) exported.add(String(node.id.name)); }
    }
    if (node.type === 'ImportDeclaration') {
      for (const s of (node.specifiers as AnyNode[])) {
        const local = String((s.local as AnyNode).name);
        imports.set(local, { from: String((node.source as AnyNode).value), name: s.type === 'ImportDefaultSpecifier' ? 'default' : s.type === 'ImportNamespaceSpecifier' ? '*' : nameOf(s.imported as AnyNode) });
      }
      return;
    }
    if (node.type === 'ExportNamedDeclaration') {
      for (const s of (node.specifiers as AnyNode[] ?? [])) exported.add(nameOf(s.local as AnyNode));
      if (isNode(node.declaration)) visit(node.declaration, scope, true);
      return;
    }
    if (node.type === 'ExportDefaultDeclaration' && isNode(node.declaration) && node.declaration.type === 'Identifier') exported.add(String(node.declaration.name));
    if (node.type === 'VariableDeclaration') {
      for (const d of (node.declarations as AnyNode[])) {
        const id = d.id as AnyNode;
        if (id.type === 'Identifier') { here.names.set(String(id.name), { kind: node.kind === 'const' ? 'const' : 'let', init: isNode(d.init) ? d.init : null, exported: exporting, start: d.start }); skip.add(id); if (exporting) exported.add(String(id.name)); }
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
  return { parsed, scopes, imports, refs, exported };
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
  const leaves: ClassLeaf[] = [], open: string[] = [];
  const attrs = opening.attributes as AnyNode[], at = attrs.findIndex(a => a.type === 'JSXAttribute' && /^(?:className|class)$/.test(nameOf(a.name as AnyNode)));
  if (at < 0) return { leaves, open: attrs.some(a => a.type === 'JSXSpreadAttribute') ? ['props spread into the tag'] : [], attr: false };
  if (attrs.slice(at + 1).some(a => a.type === 'JSXSpreadAttribute')) open.push('props spread into the tag after its className');

  interface Ctx { mod: Module; always: boolean; shared: boolean; where: string; seen: Set<string>; site?: { text: string; group: string } }
  const leaf = (ctx: Ctx, start: number, end: number, quasi: boolean, before = false, after = false) => {
    const t = ctx.mod.parsed.text.slice(start, end);
    leaves.push({ file: ctx.mod.parsed.file, start, end, text: t, classes: wholeClasses(t, before, after), always: ctx.always, shared: ctx.shared, where: ctx.where, line: lineOf(ctx.mod.parsed, start), quasi, before, after, ...(ctx.site ? { site: ctx.site.text, group: ctx.site.group } : {}) });
  };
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
    if (!imp || imp.name === '*' || imp.name === 'default') return { why: imp ? `${name}, imported whole` : `${name}, which is not declared in the file` };
    const got = resolver.sync(dirname(ctx.mod.parsed.file), imp.from);
    if (!got.path || /(?:^|\/)node_modules\//.test(got.path)) return { why: `${name}, from ${imp.from}` };
    const other = await moduleFor(got.path);
    const b = other?.scopes[0]!.names.get(imp.name);
    if (!other || !b || b.kind !== 'const' || !b.init) return { why: `${name}, from ${relative(dirname(file), got.path) || got.path}` };
    return { init: b.init, mod: other, shared: true };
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
        quasis.forEach((q, k) => { const raw = String((q.value as { raw: string }).raw); leaf(ctx, q.start, q.start + raw.length, true, k > 0, k < quasis.length - 1); });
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
        if ('why' in b) { if (b.param?.prop) await passedIn(ctx, b.param.fn, b.param.prop, b.param.def); else open.push(b.why); return; }
        const v = unwrap(b.init);
        if (v.type === 'CallExpression' && RECIPES.has(nameOf(v.callee as AnyNode))) { open.push(`${name}, a recipe used as a value`); return; }
        await walk(b.init, { ...ctx, mod: b.mod, shared: ctx.shared || b.shared, seen: new Set([...ctx.seen, name]), where: ctx.where === "the tag's own classes" ? name : ctx.where });
        return;
      }
      case 'MemberExpression': {
        // props.tone: the prop, from where the component is used
        const object = unwrap(node.object as AnyNode);
        if (object.type === 'Identifier' && !node.computed) {
          const b = await binding(ctx, String(object.name), object.start);
          if ('why' in b && b.param?.props) { await passedIn(ctx, b.param.fn, nameOf(node.property as AnyNode)); return; }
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
        if (HELPERS.has(name)) { for (const a of args) await walk(a, ctx); return; }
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
          }
        }
        open.push(`what ${name || 'a function'}() returns`);
        return;
      }
      default: open.push('an expression');
    }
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
    if (def) await walk(def, { ...ctx, always: false, seen, where: `the default ${prop} of ${name}` });
    let found = 0;
    for (const path of await sources()) {
      const t = await load(path);
      if (t === null || !t.includes(`<${name}`)) continue;
      const mod = await moduleFor(path, t);
      if (!mod) continue;
      // the same component: drawn in its own file, or imported from it
      const imp = mod.imports.get(name);
      if (path !== ctx.mod.parsed.file && (!imp || resolver.sync(dirname(path), imp.from).path !== ctx.mod.parsed.file)) continue;
      const uses: AnyNode[] = [];
      const look = (n: AnyNode) => { if (n.type === 'JSXElement' && nameOf((n.openingElement as AnyNode).name as AnyNode) === name) uses.push(n); for (const c of children(n)) look(c); };
      look(mod.parsed.ast as unknown as AnyNode);
      for (const use of uses) {
        found++;
        const attrs = (use.openingElement as AnyNode).attributes as AnyNode[], given = attrs.find(a => a.type === 'JSXAttribute' && nameOf(a.name as AnyNode) === prop);
        const line = lineOf(mod.parsed, use.start), site = { text: mod.parsed.text.slice(use.start, Math.min(use.end, use.start + 600)), group: key };
        if (!given) { if (attrs.some(a => a.type === 'JSXSpreadAttribute')) open.push(`the ${prop} spread into <${name}> at line ${line}`); continue; }
        if (given.value) await walk(given.value as AnyNode, { mod, always: false, shared: ctx.shared, seen, site, where: `the ${prop} passed to <${name}> at ${relative(dirname(file), path) || path.split('/').pop()}:${line}` });
      }
    }
    if (!found) open.push(`${prop}, passed to ${name} where it is used, and no use of it was found`);
  };

  const value = attrs[at]!.value as AnyNode | null;
  if (value) await walk(value, { mod: home, always: true, shared: false, where: "the tag's own classes", seen: new Set() });
  return { leaves, open: [...new Set(open)], attr: true };
}

/** The whole classes in class text: a word touching a `${…}` before or after it is only part of a class. */
export function wholeClasses(text: string, before: boolean, after: boolean): string[] {
  return [...text.matchAll(/\S+/g)].filter(w => !(before && w.index === 0) && !(after && w.index! + w[0].length === text.length)).map(w => w[0]);
}

/** Reads a file of the project as text, for the tracer: null when it cannot be read. */
export const readText = (path: string) => readFile(path, 'utf8').catch(() => null);
