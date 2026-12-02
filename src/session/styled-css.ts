import { readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSync } from 'oxc-parser';
import { ResolverFactory } from 'oxc-resolver';
import { colorDistance, oklab } from '../rules/families.js';

/**
 * A class fix written as the CSS it stands for, into the styled block that draws the element (Linaria, styled-components,
 * Emotion: `const StyledCell = styled.div\`…\``). An app styled that way has no class strings to change, so before
 * this every class fix on Twenty was refused as "a component" (2026-12-02). Every class plumber suggests is translated by Tailwind's
 * own compiler (its default theme), so a scale (`gap-1`), a colour, a state (`hover:`), a screen size (`md:`) and a
 * child selector (`[&>svg]:`) come out as the exact CSS the class would have drawn; a state or a screen size becomes a
 * nested rule in the block. A value the project has a token for is written as that token (the writer's `spell`).
 */

/** One rule of a fix's CSS: `within` the nested headers it sits in (`&:hover`, `@media (width >= 48rem)`), none for the block itself. */
export interface CssRule { within: string[]; declarations: [string, string][] }

type DesignSystem = { candidatesToCss(names: string[]): (string | null)[]; resolveThemeValue(path: string): string | undefined };
let system: DesignSystem | null = null, loading: Promise<DesignSystem | null> | null = null;
const require = createRequire(import.meta.url);

/** Loads Tailwind's compiler once (plumber's own copy: a styled app has none), with its default theme. About 50 ms. */
export function loadClassCss(): Promise<DesignSystem | null> {
  if (system) return Promise.resolve(system);
  return loading ??= (async () => {
    try {
      const entry = require.resolve('tailwindcss');
      const loaded = await import(/* webpackIgnore: true */ pathToFileURL(entry).href) as { __unstable__loadDesignSystem?: Function; default?: { __unstable__loadDesignSystem?: Function } };
      const load = (loaded.__unstable__loadDesignSystem ?? loaded.default?.__unstable__loadDesignSystem) as (css: string, options: object) => Promise<DesignSystem>;
      system = await load('@import "tailwindcss";', { base: dirname(entry), loadStylesheet: async (id: string, base: string) => {
        const path = require.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id, { paths: [base] });
        return { path, base: dirname(path), content: await readFile(path, 'utf8') };
      } });
    } catch { system = null; }
    return system;
  })();
}

/** What a few classes stand for, used before Tailwind's compiler is loaded (and if it can't be). */
const FIXED: Record<string, [string, string][]> = {
  'touch-manipulation': [['touch-action', 'manipulation']], 'box-border': [['box-sizing', 'border-box']],
  'min-w-0': [['min-width', '0']], 'min-h-0': [['min-height', '0']], 'shrink-0': [['flex-shrink', '0']],
  'whitespace-nowrap': [['white-space', 'nowrap']], 'truncate': [['overflow', 'hidden'], ['text-overflow', 'ellipsis'], ['white-space', 'nowrap']],
};

const numberOf = (value: string): { n: number; unit: string } | null => { const m = /^(-?[\d.]+)(rem|px|em|%|ms|s)?$/.exec(value.trim()); return m ? { n: Number(m[1]), unit: m[2] ?? '' } : null; };
const round = (n: number) => String(Math.round(n * 10000) / 10000);
/** `calc(0.25rem * 6)` → `1.5rem`; anything else is left as written. */
function folded(value: string): string {
  return value.replace(/calc\(([^()]+)\)/g, (whole, inner: string) => {
    const m = /^\s*(\S+)\s*([*/])\s*(\S+)\s*$/.exec(inner);
    if (!m) return whole;
    const a = numberOf(m[1]!), b = numberOf(m[3]!);
    if (!a || !b || (a.unit && b.unit)) return whole;
    const n = m[2] === '*' ? a.n * b.n : a.n / b.n;
    return n === 0 ? '0' : `${round(n)}${a.unit || b.unit}`;
  });
}

type Block = { header: string; body: (Block | [string, string])[] };
/** Tailwind's printed CSS (regular: one declaration a line, braces balanced) as blocks. */
function blocks(css: string): Block[] {
  const root: Block = { header: '', body: [] }, stack = [root];
  for (const raw of css.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.endsWith('{')) { const block = { header: line.slice(0, -1).trim(), body: [] }; stack[stack.length - 1]!.body.push(block); stack.push(block); continue; }
    if (line === '}') { stack.pop(); continue; }
    const m = /^([-\w]+)\s*:\s*(.*?);?$/.exec(line);
    if (m) stack[stack.length - 1]!.body.push([m[1]!, m[2]!]);
  }
  return root.body.filter((b): b is Block => !Array.isArray(b));
}

/** The class's own selector made relative to the element: `.hover\:x:hover` → `&:hover`, `:is(.x > *)` → `& > *`. */
function nested(selector: string): string | null {
  const own = selector.replace(/\.(?:\\.|[\w-])+/, '&');
  if (!own.includes('&') || /\.(?:\\.|[\w-])+/.test(own.replace('&', ''))) return null;
  const is = /^:is\((.*)\)$/.exec(own);
  return (is ? is[1]! : own).trim();
}

/**
 * The rules a fix's classes stand for, or null when one of them isn't a class Tailwind knows. Tailwind's own variables
 * (`--tw-*`) are folded into the value they stand for and theme values are resolved, so the block gets plain CSS.
 */
export function cssOf(classes: string): CssRule[] | null {
  const names = classes.split(/\s+/).filter(Boolean);
  if (!names.length) return null;
  if (!system) {
    const declarations: [string, string][] = [];
    for (const name of names) {
      const arbitrary = /^\[([a-z-]+):([^\]]+)\]$/.exec(name);
      if (arbitrary) { declarations.push([arbitrary[1]!, arbitrary[2]!.replaceAll('_', ' ')]); continue; }
      if (!FIXED[name]) return null;
      declarations.push(...FIXED[name]!);
    }
    return [{ within: [], declarations }];
  }
  const printed = system.candidatesToCss(names);
  if (printed.some(css => !css)) return null;
  // first every class's rules, raw; Tailwind's own variables (`--tw-*`) are set by one class and read by another
  // (snap-mandatory sets what snap-x reads), so they are gathered across all of them before anything is resolved
  const raw: { within: string[]; declarations: [string, string][] }[] = [], own = new Map<string, Map<string, string>>(), initial = new Map<string, string>();
  const keyOf = (within: string[]) => within.join('\u0000');
  for (const css of printed) {
    const top = blocks(css!);
    for (const block of top) {
      const property = /^@property\s+(--[\w-]+)/.exec(block.header);
      const value = property && block.body.find((d): d is [string, string] => Array.isArray(d) && d[0] === 'initial-value');
      if (property && value) initial.set(property[1]!, value[1]);
    }
    const walk = (block: Block, within: string[]): boolean => {
      let header: string | null;
      if (block.header.startsWith('@property')) return true;
      if (block.header.startsWith('@')) header = block.header;
      else { header = nested(block.header); if (header === null) return false; }
      const inside = header === '&' ? within : [...within, header];
      const declarations: [string, string][] = [];
      for (const item of block.body) {
        if (!Array.isArray(item)) { if (!walk(item, inside)) return false; continue; }
        if (item[0].startsWith('--tw-')) { const map = own.get(keyOf(inside)) ?? new Map<string, string>(); map.set(item[0], item[1]); own.set(keyOf(inside), map); continue; }
        declarations.push(item);
      }
      if (declarations.length) raw.push({ within: inside, declarations });
      return true;
    };
    for (const block of top) if (!walk(block, [])) return null;
  }
  const merged: CssRule[] = [];
  for (const rule of raw) {
    const vars = own.get(keyOf(rule.within)), outer = own.get('');
    const resolve = (value: string): string => {
      let out = value, guard = 0;
      while (/var\(--[\w-]+/.test(out) && guard++ < 8) out = out.replace(/var\((--[\w-]+)(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, (whole, name: string, fallback?: string) => {
        if (name.startsWith('--tw-')) return vars?.get(name) ?? outer?.get(name) ?? initial.get(name) ?? fallback ?? '';
        return system!.resolveThemeValue(name) ?? fallback ?? whole;
      });
      // a box-shadow list keeps only the shadows drawn: Tailwind's empty layers are `0 0 #0000`
      out = out.split(/,(?![^(]*\))/).map(s => s.trim()).filter(s => s && s !== '0 0 #0000').join(', ');
      // a zero length is written 0, as people write it
      return folded(out).replace(/(^|[\s(,])-?0(?:\.0+)?(?:px|rem|em)(?=$|[\s),])/g, '$10');
    };
    const declarations = rule.declarations.map(([prop, value]): [string, string] => [prop, resolve(value)]).filter(([, value]) => value !== '');
    const same = merged.find(r => keyOf(r.within) === keyOf(rule.within)) ?? (merged.push({ within: rule.within, declarations: [] }), merged[merged.length - 1]!);
    // a property set twice (outline, then outline-1) keeps the later value, once
    for (const [prop, value] of declarations) { const at = same.declarations.findIndex(([p]) => p === prop); if (at >= 0) same.declarations.splice(at, 1); same.declarations.push([prop, value]); }
  }
  const kept = merged.filter(rule => rule.declarations.length);
  return kept.length ? kept : null;
}

/** The rules as text, for a message: `touch-action: manipulation; &:hover { color: … }`. */
export const cssText = (rules: CssRule[]): string => rules.map(rule => {
  const body = rule.declarations.map(([p, v]) => `${p}: ${v}`).join('; ');
  return rule.within.length ? `${rule.within.join(' { ')} { ${body} }${' }'.repeat(rule.within.length - 1)}` : body;
}).join('; ');

type AnyNode = { type: string; start: number; end: number; [key: string]: unknown };
const parsed = (file: string, text: string): { body: AnyNode[] } | null => { try { return parseSync(file, text).program as unknown as { body: AnyNode[] }; } catch { return null; } };
const styledTag = (node: AnyNode | undefined): boolean => {
  if (!node) return false;
  if (node.type === 'MemberExpression') return (node.object as AnyNode)?.type === 'Identifier' && (node.object as { name: string }).name === 'styled' || styledTag(node.object as AnyNode);
  if (node.type === 'CallExpression') return (node.callee as AnyNode)?.type === 'Identifier' && (node.callee as { name: string }).name === 'styled' || styledTag(node.callee as AnyNode);
  return node.type === 'Identifier' && (node as { name?: string }).name === 'styled';
};
/** The template of `const <tag> = styled.x\`…\`` (or `styled(Y)\`…\``) declared in this file. */
function styledTemplate(file: string, text: string, tag: string): AnyNode | undefined {
  const program = parsed(file, text);
  for (const statement of program?.body ?? []) {
    const declaration = (statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement) as AnyNode | null;
    if (declaration?.type !== 'VariableDeclaration') continue;
    for (const declarator of declaration.declarations as AnyNode[]) {
      const id = declarator.id as AnyNode & { name?: string }, init = declarator.init as AnyNode | null;
      if (id?.type === 'Identifier' && id.name === tag && init?.type === 'TaggedTemplateExpression' && styledTag(init.tag as AnyNode)) return init.quasi as AnyNode;
    }
  }
  return undefined;
}
/** Where `tag` comes from in this file: an import, or a re-export (`export { X } from`, `export * from`). */
function importOf(file: string, text: string, tag: string): { from: string; name: string }[] {
  const found: { from: string; name: string }[] = [];
  for (const statement of parsed(file, text)?.body ?? []) {
    if (statement.type === 'ImportDeclaration') for (const spec of statement.specifiers as AnyNode[]) {
      if ((spec.local as { name?: string })?.name !== tag) continue;
      const imported = spec.type === 'ImportSpecifier' ? ((spec.imported as { name?: string; value?: string }).name ?? (spec.imported as { value?: string }).value) : 'default';
      return [{ from: (statement.source as { value: string }).value, name: imported ?? tag }];
    }
    if (statement.type === 'ExportNamedDeclaration' && statement.source) for (const spec of statement.specifiers as AnyNode[]) {
      const exported = (spec.exported as { name?: string; value?: string }); const local = spec.local as { name?: string; value?: string };
      if ((exported.name ?? exported.value) === tag) return [{ from: (statement.source as { value: string }).value, name: local.name ?? local.value ?? tag }];
    }
    if (statement.type === 'ExportAllDeclaration' && !statement.exported) found.push({ from: (statement.source as { value: string }).value, name: tag });
  }
  return found;
}
/** The tag a component in this file draws at its root: `const Button = (…) => <StyledButton …>` or a `return <…>`. */
function rootTag(file: string, text: string, name: string): string | undefined {
  const jsxTag = (node: AnyNode | null | undefined): string | undefined => {
    while (node && node.type === 'ParenthesizedExpression') node = node.expression as AnyNode;
    // a fragment draws its one element: `<>{open && <Effect />}<StyledItem>…</StyledItem></>` (conditions aside)
    if (node?.type === 'JSXFragment') { const drawn = (node.children as AnyNode[]).filter(c => c.type === 'JSXElement'); return drawn.length === 1 ? jsxTag(drawn[0]) : undefined; }
    if (node?.type !== 'JSXElement') return undefined;
    const tagName = (node.openingElement as { name: AnyNode & { name?: string } }).name;
    return tagName.type === 'JSXIdentifier' && tagName.name && /^[A-Z]/.test(tagName.name) ? tagName.name : undefined;
  };
  const fromBody = (fn: AnyNode | null | undefined): string | undefined => {
    if (!fn) return undefined;
    if (fn.type === 'Identifier') return (fn as { name?: string }).name; // `export const InputLabel = StyledLabel;`
    if (fn.type === 'CallExpression') return fromBody((fn.arguments as AnyNode[])[0]); // forwardRef(…), memo(…)
    if (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression' && fn.type !== 'FunctionDeclaration') return undefined;
    const body = fn.body as AnyNode;
    if (body.type !== 'BlockStatement' && body.type !== 'FunctionBody') return jsxTag(body);
    const returns = (body.body as AnyNode[]).filter(s => s.type === 'ReturnStatement');
    return returns.length === 1 ? jsxTag(returns[0]!.argument as AnyNode) : undefined;
  };
  for (const statement of parsed(file, text)?.body ?? []) {
    const declaration = (statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration' ? statement.declaration : statement) as AnyNode | null;
    if (declaration?.type === 'FunctionDeclaration' && (declaration.id as { name?: string })?.name === name) return fromBody(declaration);
    if (declaration?.type !== 'VariableDeclaration') continue;
    for (const declarator of declaration.declarations as AnyNode[]) if ((declarator.id as { name?: string })?.name === name) return fromBody(declarator.init as AnyNode);
  }
  return undefined;
}

let resolver: ResolverFactory | null = null;
const resolveFrom = (file: string, specifier: string): string | null => {
  resolver ??= new ResolverFactory({ tsconfig: 'auto', extensions: ['.tsx', '.ts', '.jsx', '.js'], extensionAlias: { '.js': ['.ts', '.tsx', '.js'] }, conditionNames: ['import', 'node', 'default'] });
  // by the file, so the tsconfig that holds it (its `paths`, like Twenty's `@/*`) is the one used
  try { return resolver.resolveFileSync(file, specifier).path ?? null; } catch { return null; }
};

/**
 * The styled block that draws `<tag>`: declared in this file, imported from another project file (a `.styles.ts`), or
 * the block at the root of a component (`<Button>` draws `<StyledButton>`), followed through re-exports. A block in a
 * file outside the project is refused, as a class fix there is: the config's `source` decides what is the project's.
 */
export interface StyledBlock { file: string; text: string; template: AnyNode; tag: string }
export function styledBlock(file: string, text: string, tag: string, root?: string, read: (path: string) => string = path => readFileSync(path, 'utf8')): StyledBlock | string {
  const seen = new Set<string>();
  const find = (at: { file: string; text: string; tag: string }, hops: number): StyledBlock | string => {
    const key = `${at.file}#${at.tag}`;
    if (seen.has(key) || hops > 8) return `<${tag}> is passed through too many files to follow`;
    seen.add(key);
    // a file may export its block under another name: `export { StyledTableHeader as TableHeader }`
    if (hops > 0) { const local = localOf(at.file, at.text, at.tag); if (local !== at.tag) return find({ ...at, tag: local }, hops + 1); }
    const template = styledTemplate(at.file, at.text, at.tag);
    if (template) {
      if (root && relative(root, at.file).startsWith('..')) return `<${at.tag}> is drawn in ${relative(root, at.file)}, outside the project`;
      return { file: at.file, text: at.text, template, tag: at.tag };
    }
    const drawn = rootTag(at.file, at.text, at.tag);
    if (drawn) return find({ ...at, tag: drawn }, hops + 1);
    const sources = importOf(at.file, at.text, at.tag);
    if (!sources.length) return `<${at.tag}> isn't drawn by a styled block plumber can find`;
    let why = '';
    for (const source of sources) {
      const path = resolveFrom(at.file, source.from);
      if (!path) { why ||= `<${at.tag}> comes from ${source.from}, which plumber can't resolve`; continue; }
      // a block outside the app is refused as a class fix there is: the config's `source` decides what is the app's
      if (root ? relative(root, path).startsWith('..') : path.includes('/node_modules/')) { why ||= `<${at.tag}> comes from ${source.from}, outside this app`; continue; }
      let next: string;
      try { next = read(path); } catch { why ||= `${path} can't be read`; continue; }
      const found = find({ file: path, text: next, tag: source.name === 'default' ? at.tag : source.name }, hops + 1);
      if (typeof found !== 'string') return found;
      why ||= found;
    }
    return why;
  };
  return find({ file, text, tag }, 0);
}

export interface StyledEdit { file: string; start: number; end: number; replacement: string; added: string[] }
/** How a value is written in the project: its own token for a value it has one for. Returns the text to write. */
export type Spell = (prop: string, value: string, file: string, text: string) => string;

/**
 * The fix's CSS written into the element's styled block. A declaration for the block itself goes where its property
 * falls in the block's own order (alphabetical, as Twenty keeps them), at its indentation; a property the block already
 * sets is changed to the fix's value, as a class fix replaces the class it overrides. A rule for a state or a screen
 * size goes into the block's nested rule with the same header, or a new one at the block's end. Throws the reason
 * when it can't be written.
 */
export function styledEdit(file: string, text: string, tag: string, classes: string, options: { root?: string; spell?: Spell; read?: (path: string) => string } = {}): StyledEdit {
  const rules = cssOf(classes);
  if (!rules) throw new Error(`${classes} isn't a class plumber can translate to CSS; write it by hand.`);
  const block = styledBlock(file, text, tag, options.root, options.read);
  if (typeof block === 'string') throw new Error(`${block}; write ${classes} as CSS by hand.`);
  const source = block.text, template = block.template;
  const start = template.start + 1, end = template.end - 1;
  // what the block says, with each ${…} masked to x's (same length, same newlines): braces and colons in an
  // interpolation are not the block's own
  let masked = source.slice(start, end);
  for (const expression of template.expressions as AnyNode[]) {
    const from = expression.start - 2 - start, to = expression.end + 1 - start;
    masked = masked.slice(0, from) + masked.slice(from, to).replace(/[^\n]/g, 'x') + masked.slice(to);
  }
  const lines = masked.split('\n'), original = source.slice(start, end).split('\n');
  type Line = { index: number; prop: string; value: string; indent: string };
  // each top-level nested rule: its header (as written), its first and closing line, its own declarations
  const top: Line[] = [], nests: { header: string; open: number; close: number; inner: Line[]; indent: string }[] = [];
  let depth = 0, current: (typeof nests)[number] | undefined;
  lines.forEach((line, index) => {
    const declared = /^(\s*)([a-z-]+)\s*:\s*(.*?);?\s*$/.exec(line);
    const value = () => (/:\s*(.*?);?\s*$/.exec(original[index]!)?.[1] ?? '').trim();
    if (declared && !line.includes('{') && !line.includes('}')) {
      if (depth === 0) top.push({ index, prop: declared[2]!, value: value(), indent: declared[1]! });
      else if (depth === 1 && current) current.inner.push({ index, prop: declared[2]!, value: value(), indent: declared[1]! });
    }
    const before = depth;
    if (depth === 0 && line.includes('{')) { current = { header: original[index]!.slice(0, line.indexOf('{')).trim(), open: index, close: -1, inner: [], indent: /^\s*/.exec(line)![0] }; nests.push(current); }
    for (const char of line) depth += char === '{' ? 1 : char === '}' ? -1 : 0;
    // a rule written on one line has nowhere to add a line: a new rule is written beside it
    if (depth === 0 && before > 0 && current && current.close < 0) current.close = index;
  });
  const indent = top[0]?.indent ?? nests[0]?.indent ?? '  ', step = indent || '  ';
  const spell = (prop: string, value: string) => options.spell ? options.spell(prop, value, block.file, source) : value;
  const inserts = new Map<number, string[]>(), replaced = new Map<number, string>(), added: string[] = [];
  const place = (into: Line[], prop: string, value: string, pad: string, fallback: number, label: string) => {
    const there = into.find(d => d.prop === prop);
    if (there) {
      if (there.value === value) return;
      replaced.set(there.index, original[there.index]!.replace(/:\s*.*?(;?\s*)$/, `: ${value}$1`));
      added.push(`${label}${prop}: ${value} (was ${there.value})`);
      return;
    }
    const after = into.find(d => d.prop > prop);
    const at = after ? after.index : into.length ? into[into.length - 1]!.index + 1 : fallback;
    inserts.set(at, [...inserts.get(at) ?? [], `${pad}${prop}: ${value};`]);
    added.push(`${label}${prop}: ${value}`);
  };
  // where a new nested rule goes: after the block's last line with something on it
  let last = original.length; while (last > 0 && !original[last - 1]!.trim()) last--;
  for (const rule of rules) {
    const declarations = rule.declarations.map(([prop, value]): [string, string] => [prop, spell(prop, value)]);
    if (!rule.within.length) {
      for (const [prop, value] of declarations) place(top, prop, value, indent, lines[0]!.trim() ? 0 : 1, '');
      continue;
    }
    const header = rule.within.join(' { ');
    const nest = rule.within.length === 1 ? nests.find(n => n.header.replace(/\s+/g, ' ') === rule.within[0]!.replace(/\s+/g, ' ')) : undefined;
    if (nest && nest.close > nest.open) { for (const [prop, value] of declarations) place(nest.inner, prop, value, nest.inner[0]?.indent ?? indent + step, nest.close, `${nest.header} { `); continue; }
    const out: string[] = [''];
    rule.within.forEach((h, i) => out.push(`${indent}${step.repeat(i)}${h} {`));
    for (const [prop, value] of declarations) out.push(`${indent}${step.repeat(rule.within.length)}${prop}: ${value};`);
    for (let i = rule.within.length - 1; i >= 0; i--) out.push(`${indent}${step.repeat(i)}}`);
    inserts.set(last, [...inserts.get(last) ?? [], ...out]);
    added.push(`${header} { ${declarations.map(([p, v]) => `${p}: ${v}`).join('; ')} }`);
  }
  if (!added.length) throw new Error(`<${block.tag}> already has ${classes}.`);
  const out: string[] = [];
  original.forEach((line, index) => { out.push(...inserts.get(index) ?? [], replaced.get(index) ?? line); });
  if (inserts.has(original.length)) out.push(...inserts.get(original.length)!);
  return { file: block.file, start, end, replacement: out.join('\n'), added };
}

/** Whether a styled-block fix can be written, and why not: the page check asks before it offers one. */
export function styledRefusal(file: string, text: string, tag: string, classes: string, root?: string): string | null {
  try { styledEdit(file, text, tag, classes, root ? { root } : {}); return null; } catch (error) { return error instanceof Error ? error.message : 'refused'; }
}

const lengthPx = (value: string): number | null => {
  const m = /^(-?[\d.]+)(px|rem)?$/.exec(value.trim());
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === 'rem' ? n * 16 : m[2] === 'px' || n === 0 ? n : null;
};
/** What a colour property is for, and the words a token's name uses for each job. */
const JOBS = [
  { job: 'background', words: /^(background|bg|surface|fill)$/ },
  { job: 'text', words: /^(font|text|foreground|fg|ink)$/ },
  { job: 'border', words: /^(border|outline|divider|stroke|ring)$/ },
  { job: 'shadow', words: /^(shadow)$/ },
];
/** A plain step of the palette: `--t-color-gray4`, `--gray-200`, `--color-blue-500`. */
const PALETTE = /^(colou?r|gr[ae]y|neutral|palette|[a-z]+\d+)$/;
const jobOf = (prop: string): string | undefined =>
  /^background(-color)?$/.test(prop) ? 'background' : /^(color|-webkit-text-fill-color|caret-color|text-decoration-color)$/.test(prop) ? 'text'
  : /^(border(-[a-z]+)?-color|outline-color|column-rule-color)$/.test(prop) ? 'border' : undefined;
/** A colour in OKLab with alpha; a hue or chroma CSS leaves out (`oklch(92% 0 none)`) is 0. */
type Lab4 = [number, number, number, number];
const labOf = (value: string): Lab4 | undefined => {
  const lab = oklab(value.trim());
  return lab ? lab.map(n => Number.isNaN(n) ? 0 : n) as [number, number, number, number] : undefined;
};
const familyOf = (prop: string): string | null =>
  /^(gap|row-gap|column-gap|padding|margin|inset|top|right|bottom|left|scroll-(margin|padding))/.test(prop) ? 'spacing'
  : /^(width|height|min-|max-|size|flex-basis)/.test(prop) ? 'size'
  : /radius/.test(prop) ? 'radius' : /^font-size$/.test(prop) ? 'type' : /color$|^background$|^fill$|^stroke$/.test(prop) ? 'color' : null;

/** The local name a file exports under `name`: `export { h as themeCssVariables }` (a bundle's way) gives `h`. */
function localOf(file: string, text: string, name: string): string {
  for (const statement of parsed(file, text)?.body ?? []) {
    if (statement.type !== 'ExportNamedDeclaration' || statement.source) continue;
    for (const spec of statement.specifiers as AnyNode[]) {
      const exported = spec.exported as { name?: string; value?: string }, local = spec.local as { name?: string; value?: string };
      if ((exported.name ?? exported.value) === name) return local.name ?? local.value ?? name;
    }
  }
  return name;
}

/** The string leaves of an exported object literal (`export const themeCssVariables = { spacing: { '1': 'var(--t-spacing-1)' } }`) as value → path. */
function objectLeaves(file: string, text: string, name: string): Map<string, string> | undefined {
  for (const statement of parsed(file, text)?.body ?? []) {
    const declaration = (statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement) as AnyNode | null;
    if (declaration?.type !== 'VariableDeclaration') continue;
    for (const declarator of declaration.declarations as AnyNode[]) {
      if ((declarator.id as { name?: string })?.name !== name) continue;
      let init = declarator.init as AnyNode | null;
      while (init && (init.type === 'TSAsExpression' || init.type === 'TSSatisfiesExpression')) init = init.expression as AnyNode;
      if (init?.type !== 'ObjectExpression') return undefined;
      const leaves = new Map<string, string>();
      const walk = (object: AnyNode, path: string) => {
        for (const property of object.properties as AnyNode[]) {
          if (property.type !== 'Property') continue;
          const key = property.key as AnyNode & { name?: string; value?: unknown };
          const k = key.type === 'Identifier' ? key.name! : String(key.value);
          const step = /^[A-Za-z_$][\w$]*$/.test(k) ? `.${k}` : /^\d+$/.test(k) ? `[${k}]` : `[${JSON.stringify(k)}]`;
          const value = property.value as AnyNode & { value?: unknown };
          if (value.type === 'ObjectExpression') walk(value, path + step);
          else if ((value.type === 'Literal' || value.type === 'StringLiteral') && typeof value.value === 'string' && !leaves.has(value.value)) leaves.set(value.value, path + step);
        }
      };
      walk(init, name);
      return leaves;
    }
  }
  return undefined;
}

/**
 * How the project writes a value: the project's token for a length it has one for (same family, same size), spelled
 * the way the file already reaches its tokens. Twenty writes `${themeCssVariables.spacing[1]}`, an object of
 * `var(--t-…)` strings its files import; a file without such an import gets `var(--t-spacing-1)`. A value with no
 * token is written as it is, as a class fix writes Tailwind's default.
 */
export function projectSpell(decisions: { name: string; value: string; resolved?: string; family: string }[], read: (path: string) => string = path => readFileSync(path, 'utf8'), surface?: string[]): Spell {
  // what a colour is drawn on: the backgrounds behind the element as it was judged (its own first, then out to a
  // solid one), laid over white; a background's own colour is drawn on what is behind the element, anything else on
  // the element itself
  const over = (top: Lab4, under: Lab4): Lab4 => [0, 1, 2].map(i => under[i]! * (1 - top[3]) + top[i]! * top[3]).concat(1) as Lab4;
  const ground = (layers: string[]): Lab4 => layers.filter(Boolean).reverse().reduce<Lab4>((base, layer) => { const lab = labOf(layer); return lab ? over(lab, base) : base; }, [1, 0, 0, 1]);
  const surfaces = surface?.length ? { self: ground(surface), behind: ground(surface.slice(1)) } : undefined;
  const tokens = decisions.filter(d => d.name.startsWith('--')).map(d => ({ name: d.name, family: d.family, px: lengthPx(d.resolved ?? d.value), value: (d.resolved ?? d.value).trim() }));
  const objects = new Map<string, { leaves: Map<string, string>; file: string } | undefined>();
  // the values of the variables an object of `var(--…)` strings stands for, from the stylesheets beside it (Twenty's
  // generated theme-constants sit next to theme-light.css): a value every one of them agrees on
  const besides = new Map<string, Map<string, string>>();
  const valuesBeside = (file: string): Map<string, string> => {
    const dir = dirname(file);
    if (besides.has(dir)) return besides.get(dir)!;
    const seen = new Map<string, Set<string>>();
    let names: string[] = [];
    try { names = readdirSync(dir).filter(n => n.endsWith('.css')); } catch { /* none */ }
    for (const name of names) {
      let css = ''; try { css = read(join(dir, name)); } catch { continue; }
      for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) { const s = seen.get(m[1]!) ?? new Set<string>(); s.add(m[2]!.trim()); seen.set(m[1]!, s); }
    }
    const values = new Map([...seen].filter(([, s]) => s.size === 1).map(([k, s]) => [k, [...s][0]!]));
    besides.set(dir, values);
    // colours differ by scheme: a page check reads the page in its default scheme and its fixes are judged there, so a
    // colour is matched to the values of the files that aren't the dark scheme's (Twenty: theme-light.css). Matching
    // the dark values too was tried: black text became `font.color.inverted`, white in light mode (2026-12-02).
    const schemes: Map<string, string>[] = [];
    const defaults = names.filter(n => !/dark/i.test(n));
    for (const name of defaults.length ? defaults : names) {
      let css = ''; try { css = read(join(dir, name)); } catch { continue; }
      const scheme = new Map<string, string>();
      for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) if (!scheme.has(m[1]!)) scheme.set(m[1]!, m[2]!.trim());
      schemes.push(scheme);
    }
    lights.set(dir, schemes);
    return values;
  };
  const lights = new Map<string, Map<string, string>[]>();
  const schemesBeside = (file: string): Map<string, string>[] => { valuesBeside(file); return lights.get(dirname(file)) ?? []; };
  const leavesFor = (file: string, text: string): { leaves: Map<string, string>; file: string }[] => {
    const used = new Set([...text.matchAll(/\$\{\s*([A-Za-z_$][\w$]*)\./g)].map(m => m[1]!));
    const out: { leaves: Map<string, string>; file: string }[] = [];
    for (const name of used) {
      const key = `${file}#${name}`;
      if (!objects.has(key)) {
        let leaves: Map<string, string> | undefined, from = file;
        const local = objectLeaves(file, text, name);
        if (local) leaves = local;
        else for (const source of importOf(file, text, name)) {
          let path = resolveFrom(file, source.from), name = source.name;
          for (let hop = 0; hop < 6 && path && !leaves; hop++) {
            let next: string; try { next = read(path); } catch { break; }
            name = localOf(path, next, name);
            leaves = objectLeaves(path, next, name);
            if (leaves) { from = path; break; }
            const onward: { from: string; name: string } | undefined = importOf(path, next, name)[0];
            if (!onward) break;
            path = resolveFrom(path, onward.from); name = onward.name;
          }
        }
        // each path starts at the name this file reaches the object by, not the bundle's own
        objects.set(key, leaves ? { leaves: new Map([...leaves].map(([leaf, path]) => [leaf, path.replace(/^[^.[]+/, name)])), file: from } : undefined);
      }
      const found = objects.get(key);
      if (found) out.push(found);
    }
    return out;
  };
  /** The colour token nearest the fix's colour: one named for this property's job first, then a plain palette step;
   * never one named for another job (a text colour on a background). */
  const colourToken = (prop: string, value: string, candidates: { name: string; value: string; spell?: string }[], drawn = true): { name: string; spell?: string } | undefined => {
    const want = labOf(value);
    if (!want) return undefined;
    const job = jobOf(prop);
    if (!job) return undefined;
    // drawn on the surface it was judged on, a translucent colour is compared as it shows: white at 10% on a dark
    // sidebar is a dark grey line, and finds the token for edges on dark surfaces
    const ground = surfaces && drawn ? (job === 'background' ? surfaces.behind : surfaces.self) : undefined;
    const seen = (lab: Lab4): Lab4 => ground && lab[3] < 1 ? over(lab, ground) : lab;
    const wanted = seen(want), greyWanted = Math.hypot(wanted[1], wanted[2]) < 0.01;
    // a translucent fix takes a translucent token first (it keeps adapting to what is under it), compared as written
    if (want[3] < 1 && ground) { const plain = colourToken(prop, value, candidates.filter(c => (labOf(c.value)?.[3] ?? 1) < 1), false); if (plain) return plain; }
    let best: { name: string; spell?: string; tier: number; distance: number } | undefined;
    for (const candidate of candidates) {
      // a job word near the front names a role (`--t-background-quaternary`); further in, a component's own colour
      // (`--t-tag-background-mauve`, `--t-code-text-gray`), which is never borrowed
      const parts = candidate.name.replace(/^--/, '').split('-');
      const at = JOBS.map(j => ({ job: j.job, index: parts.findIndex(part => j.words.test(part)) })).filter(j => j.index >= 0).sort((a, b) => a.index - b.index)[0];
      // a grey wanted takes a grey step before a tinted one (`gray4` before `sage4`, both within sight of it)
      const grey = Math.hypot(want[1], want[2]) < 0.01;
      const tier = !at ? (!parts.some(part => PALETTE.test(part)) ? -1 : grey && !parts.some(part => /^(gr[ae]y|neutral)/i.test(part)) ? 2 : 1) : at.index <= 1 && at.job === job ? 0 : -1;
      if (tier < 0) continue;
      const lab = labOf(candidate.value);
      if (!lab) continue;
      // a grey takes no tinted token, whatever it is called (an orange wash over a dark grey can come out close)
      if (greyWanted && Math.hypot(lab[1], lab[2]) > 0.02) continue;
      const shown = seen(lab);
      if (Math.abs(shown[3] - wanted[3]) > 0.03) continue;
      // alpha counts as much as lightness: black at 5% is the 3.9% token, not the 7.8% one
      const distance = Math.hypot(colorDistance(shown, wanted), shown[3] - wanted[3]);
      if (distance > (tier === 0 ? 0.03 : 0.02)) continue;
      if (!best || tier < best.tier || tier === best.tier && distance < best.distance) best = { name: candidate.name, ...(candidate.spell ? { spell: candidate.spell } : {}), tier, distance };
    }
    return best;
  };
  const nameFamily = (name: string, family: string) => family === 'spacing' || family === 'size' ? /spac|gap|gutter/.test(name) : family === 'radius' ? /radius|round/.test(name) : family === 'type' ? /font-size|text/.test(name) : /colou?r/.test(name);
  return (prop, value, file, text) => {
    const family = familyOf(prop), px = lengthPx(value);
    if (!family || px === 0) return value;
    if (family === 'color') {
      const objects = leavesFor(file, text);
      const candidates = [
        ...decisions.filter(d => d.family === 'color' && d.name.startsWith('--')).map(d => ({ name: d.name, value: d.resolved ?? d.value })),
        ...objects.flatMap(({ leaves, file: at }) => schemesBeside(at).flatMap(scheme => [...leaves].flatMap(([leaf, path]) => { const name = /^var\((--[\w-]+)\)$/.exec(leaf)?.[1]; return name && scheme.has(name) ? [{ name, value: scheme.get(name)!, spell: `\${${path}}` }] : []; }))),
      ];
      const token = colourToken(prop, value, candidates);
      if (!token) return value;
      if (token.spell) return token.spell;
      for (const { leaves } of objects) { const path = leaves.get(`var(${token.name})`); if (path) return `\${${path}}`; }
      return `var(${token.name})`;
    }
    const same = (v: string) => px !== null ? lengthPx(v) === px : v.trim() === value;
    const objects = leavesFor(file, text);
    const token = tokens.find(t => (t.family === family || family === 'size' && t.family === 'spacing') && (px !== null ? t.px === px : t.value === value));
    if (token) {
      const written = `var(${token.name})`;
      for (const { leaves } of objects) { const path = leaves.get(written); if (path) return `\${${path}}`; }
      return written;
    }
    // no token the session knows: one the file's theme object holds, valued by the stylesheets beside it
    for (const { leaves, file: at } of objects) {
      const values = valuesBeside(at);
      for (const [leaf, path] of leaves) {
        const name = /^var\((--[\w-]+)\)$/.exec(leaf)?.[1];
        if (name && nameFamily(name, family) && values.has(name) && same(values.get(name)!)) return `\${${path}}`;
      }
    }
    return value;
  };
}
