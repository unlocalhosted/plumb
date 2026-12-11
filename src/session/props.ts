import { parseSync, visitorKeys } from 'oxc-parser';
import type { Node } from 'oxc-parser';
import { UsageError } from '../errors.js';
import type { Declaration, Decision } from '../report.js';
import { argumentMode, classHelperRegistry } from '../collect/class-helpers.js';
import type { ClassHelper } from '../collect/class-helpers.js';
import { compatible } from '../../overlay/src/token-jobs.js';

/**
 * The editable properties of one JSX element, and the single source edit that sets one of them.
 * Pure over source text, the decisions and the element's compiled declarations: no I/O, no session.
 */
export type PropKey = 'padding' | 'padding-x' | 'padding-y' | 'gap' | 'flex-direction' | 'align-items' | 'justify-content' | 'flex-wrap' | 'radius' |
  'background' | 'border-color' | 'border-width' | 'shadow' | 'font-size' | 'font-weight' | 'line-height' | 'letter-spacing' | 'text-transform' | 'style' | 'color' | 'width' | 'height' | 'object-fit' | 'aspect-ratio';
/** A text style step (key 'style') also carries the role's bundle. */
export interface PropStep { token: string; value: string; label: string; class: string; css: string; size?: string | null; lineHeight?: number | null; weight?: number; letterSpacing?: number; transform?: 'uppercase' | 'none' }
export interface Prop {
  key: PropKey; family: string; value: string | null; token: string | null;
  source: 'class' | 'inline' | 'computed' | 'none'; class: string | null; steps: PropStep[]; dynamic?: string;
  /** what applies when nothing sets it: the page's computed value when the client sent one, else the theme's or the browser's default, else unknown */
  default?: string | null;
  /** how the steps were read when that took a guess (a base that reads another variable) */
  note?: string;
  /** the class is written under a condition (one branch of a ternary, a `&&`): it applies only in that case, so the
   * value is what the page says applies, and a write names the string (`at`) to change it in */
  branch?: Branch;
  /** with `branch`: the line and column of the string the class is written in, to send as `at` with set */
  at?: { line: number; column: number };
}
/** The owner's decisions per type role (config.system.type.roles). */
export type RoleOverrides = Record<string, { size?: number; lineHeight?: number; letterSpacing?: number; weight?: number; compact?: { lineHeight: number } }>;
/** Tailwind v4's `--spacing` multiplier with no named steps: `p-4` is 4 × px. `used` are the multiples the project's classes use. */
export interface SpacingUnit { px: number; text: string; note?: string; used: number[] }
export interface PropsOptions { roles?: RoleOverrides; computed?: Record<string, string>; unit?: SpacingUnit }
export interface Props { kind: 'surface' | 'layout' | 'text' | 'media' | 'control'; tag: string; props: Prop[] }

interface Def {
  key: PropKey; family: string; css: string[];
  /** Theme namespace the steps come from (decision names), with the decision family. */
  theme?: { namespace: string; family: string };
  /** The suffix a utility has for this property, when it sets it. */
  match(utility: string, sets: Sets): string | undefined;
  make(suffix: string): string;
  /** Steps which are not theme tokens. */
  fixed?: { token: string; value: string; suffix?: string }[];
}
interface Sets { sizes: Set<string>; weights: Set<string>; shadows: Set<string> }

const prefixed = (prefix: string) => (utility: string): string | undefined => utility === prefix ? '' : utility.startsWith(prefix + '-') ? utility.slice(prefix.length + 1) : undefined;
const spacing = (key: PropKey, prefix: string, css: string[], exclude?: RegExp): Def => ({ key, family: 'spacing', css, theme: { namespace: '--spacing-', family: 'spacing' },
  match: utility => { const suffix = prefixed(prefix)(utility); return suffix === undefined || exclude?.test(suffix) ? undefined : suffix; }, make: suffix => `${prefix}-${suffix}` });
const choice = (key: PropKey, family: string, css: string, prefix: string, values: [string, string][]): Def => ({ key, family, css: [css],
  match: utility => { const suffix = prefixed(prefix)(utility); return suffix !== undefined && values.some(([token]) => token === suffix) ? suffix : undefined; },
  make: suffix => `${prefix}-${suffix}`, fixed: values.map(([token, value]) => ({ token, value })) });
// Side and corner utilities (rounded-t-lg) are their own properties, never the whole-corner radius.
const sideRadius = /^(?:[trblse]|tl|tr|bl|br|ss|se|es|ee)(?:-|$)/;
const defaultSizes = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl'];
const defaultWeights = ['thin', 'extralight', 'light', 'normal', 'medium', 'semibold', 'bold', 'extrabold', 'black'];
const defaultShadows = ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', 'none', 'inner'];
const borderWidths: [string, string][] = [['0', '0px'], ['1', '1px'], ['2', '2px'], ['4', '4px'], ['8', '8px']];

const defs: Def[] = [
  spacing('padding', 'p', ['padding']),
  spacing('padding-x', 'px', ['padding-inline', 'padding-left', 'padding-right']),
  spacing('padding-y', 'py', ['padding-block', 'padding-top', 'padding-bottom']),
  spacing('gap', 'gap', ['gap', 'row-gap', 'column-gap'], /^[xy](?:-|$)/),
  choice('flex-direction', 'layout', 'flex-direction', 'flex', [['row', 'row'], ['col', 'column'], ['row-reverse', 'row-reverse'], ['col-reverse', 'column-reverse']]),
  choice('align-items', 'layout', 'align-items', 'items', [['start', 'flex-start'], ['center', 'center'], ['end', 'flex-end'], ['stretch', 'stretch'], ['baseline', 'baseline']]),
  choice('justify-content', 'layout', 'justify-content', 'justify', [['start', 'flex-start'], ['center', 'center'], ['end', 'flex-end'], ['between', 'space-between'], ['around', 'space-around'], ['evenly', 'space-evenly']]),
  choice('flex-wrap', 'layout', 'flex-wrap', 'flex', [['wrap', 'wrap'], ['nowrap', 'nowrap'], ['wrap-reverse', 'wrap-reverse']]),
  { key: 'radius', family: 'radius', css: ['border-radius'], theme: { namespace: '--radius-', family: 'radius' },
    match: utility => { const suffix = prefixed('rounded')(utility); return suffix === undefined || sideRadius.test(suffix) ? undefined : suffix; },
    make: suffix => `rounded-${suffix}` },
  { key: 'background', family: 'color', css: ['background', 'background-color'], theme: { namespace: '--color-', family: 'color' },
    match: utility => { const suffix = prefixed('bg')(utility); return suffix === undefined || /^(?:fixed|local|scroll|clip-|origin-|repeat|no-repeat|blend-|none$|gradient|linear|radial|conic|auto$|cover$|contain$|center$|top|bottom|left|right|\[(?:url|length|position|image|size))/.test(suffix) ? undefined : suffix; },
    make: suffix => `bg-${suffix}` },
  { key: 'border-color', family: 'color', css: ['border-color'], theme: { namespace: '--color-', family: 'color' },
    match: utility => { const suffix = prefixed('border')(utility); return suffix === undefined || suffix === '' || /^(?:\d+$|[xytrblse](?:-|$)|solid$|dashed$|dotted$|double$|hidden$|none$|collapse$|separate$|spacing)/.test(suffix) || /^\[\d/.test(suffix) ? undefined : suffix; },
    make: suffix => `border-${suffix}` },
  { key: 'border-width', family: 'layout', css: ['border-width'],
    match: utility => { const suffix = prefixed('border')(utility); return suffix === '' || suffix !== undefined && /^\d+$/.test(suffix) ? (suffix === '' ? '1' : suffix) : undefined; },
    make: suffix => suffix === '1' ? 'border' : `border-${suffix}`, fixed: borderWidths.map(([token, value]) => ({ token, value })) },
  { key: 'shadow', family: 'elevation', css: ['box-shadow'], theme: { namespace: '--shadow-', family: 'elevation' },
    match: (utility, sets) => { const suffix = prefixed('shadow')(utility); return suffix === undefined || suffix !== '' && !sets.shadows.has(suffix) ? undefined : suffix; },
    make: suffix => `shadow-${suffix}` },
  { key: 'font-size', family: 'type', css: ['font-size'], theme: { namespace: '--text-', family: 'type' },
    match: (utility, sets) => { const suffix = prefixed('text')(utility); return suffix === undefined || suffix === '' || !sets.sizes.has(suffix) && !/^\[(?:length:|\d|\.\d|(?:clamp|calc|min|max)\()/.test(suffix) ? undefined : suffix; },
    make: suffix => `text-${suffix}` },
  { key: 'font-weight', family: 'type', css: ['font-weight'], theme: { namespace: '--font-weight-', family: 'type' },
    match: (utility, sets) => { const suffix = prefixed('font')(utility); return suffix === undefined || !sets.weights.has(suffix) ? undefined : suffix; },
    make: suffix => `font-${suffix}` },
  { key: 'line-height', family: 'type', css: ['line-height'], theme: { namespace: '--leading-', family: 'type' },
    match: utility => { const suffix = prefixed('leading')(utility); return suffix === '' ? undefined : suffix; }, make: suffix => `leading-${suffix}` },
  { key: 'letter-spacing', family: 'type', css: ['letter-spacing'], theme: { namespace: '--tracking-', family: 'type' },
    match: utility => { const suffix = prefixed('tracking')(utility); return suffix === '' ? undefined : suffix; }, make: suffix => `tracking-${suffix}` },
  { key: 'text-transform', family: 'type', css: ['text-transform'],
    match: utility => ['uppercase', 'lowercase', 'capitalize', 'normal-case'].includes(utility) ? utility : undefined, make: suffix => suffix,
    fixed: [{ token: 'none', value: 'none', suffix: 'normal-case' }, { token: 'uppercase', value: 'uppercase' }, { token: 'lowercase', value: 'lowercase' }, { token: 'capitalize', value: 'capitalize' }] },
  { key: 'color', family: 'color', css: ['color'], theme: { namespace: '--color-', family: 'color' },
    match: (utility, sets) => { const suffix = prefixed('text')(utility); return suffix === undefined || suffix === '' || sets.sizes.has(suffix) || /^(?:left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|\[(?:length:|\d|\.\d|(?:clamp|calc|min|max)\())/.test(suffix) ? undefined : suffix; },
    make: suffix => `text-${suffix}` },
  { ...spacing('width', 'w', ['width']), fixed: [{ token: 'full', value: '100%' }, { token: 'auto', value: 'auto' }, { token: 'screen', value: '100vw' }] },
  { ...spacing('height', 'h', ['height']), fixed: [{ token: 'full', value: '100%' }, { token: 'auto', value: 'auto' }, { token: 'screen', value: '100vh' }] },
  choice('object-fit', 'media', 'object-fit', 'object', [['contain', 'contain'], ['cover', 'cover'], ['fill', 'fill'], ['none', 'none'], ['scale-down', 'scale-down']]),
  { key: 'aspect-ratio', family: 'media', css: ['aspect-ratio'],
    match: utility => { const suffix = prefixed('aspect')(utility); return suffix === undefined || suffix === '' ? undefined : suffix; }, make: suffix => `aspect-${suffix}`,
    fixed: [{ token: 'auto', value: 'auto' }, { token: 'square', value: '1 / 1' }, { token: 'video', value: '16 / 9' }, { token: '4/3', value: '4 / 3' }, { token: '3/2', value: '3 / 2' }] },
];

const camel = (css: string) => css.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
/** The class helpers (src/collect/class-helpers.ts, the one table): which arguments hold classes, and which read an object's keys as classes. */
const helpers = classHelperRegistry();
const helperOf = (callee: Node): ClassHelper | undefined => {
  const name = callee.type === 'Identifier' ? callee.name : callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier' ? callee.property.name : undefined;
  return name === undefined ? undefined : helpers.get(name);
};
const mediaTags = new Set(['img', 'video', 'picture', 'svg', 'canvas', 'audio', 'iframe']);
const controlTags = new Set(['button', 'input', 'select', 'textarea']);
const textTags = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'strong', 'em', 'small', 'label', 'a', 'li', 'code', 'blockquote']);

/** A string in source which holds class names: where its content starts and ends, between the quotes. */
export interface Branch { condition: string; which: 'then' | 'else'; /** the conditions outside it, outermost first, when it sits under more than one */ within?: { condition: string; which: 'then' | 'else' }[] }
interface Text { start: number; end: number; text: string; quote?: string; branch?: Branch;
  /** a key of a class helper's object written without quotes (`{ hidden: !open }`), or as shorthand (`{ active }`): a write re-quotes it when the new name is not an identifier */
  key?: 'identifier' | 'shorthand';
  /** written as an argument of a call to a local function (`drop(FIT.section, 'max-sm:hidden')`): held by that call,
   * which only it reads, not by the function every call shares */
  passed?: true }
type ClassName =
  | { kind: 'none' }
  | { kind: 'static'; attribute: Node; strings: Text[] }
  | { kind: 'dynamic'; reason: string };
interface Style { kind: 'none' | 'dynamic' | 'static'; properties: Map<string, { value: Node; name: string }>; reason?: string }
interface Element { opening: Extract<Node, { type: 'JSXOpeningElement' }>; className: ClassName; style: Style }

function findOpening(file: string, text: string, start: number): Element['opening'] | undefined {
  const parsed = parseSync(file, text);
  if (parsed.errors.length) throw new UsageError('This file does not parse; fix it before editing properties.');
  let found: Element['opening'] | undefined;
  const walk = (node: Node): void => {
    if (found || node.start > start || node.end <= start) return;
    if (node.type === 'JSXOpeningElement' && node.start === start) { found = node; return; }
    const record = node as unknown as Record<string, unknown>;
    for (const key of visitorKeys[node.type] ?? []) {
      const value = record[key];
      for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child === 'object') walk(child as Node);
    }
  };
  walk(parsed.program);
  return found;
}
const unwrap = (node: Node): Node => node.type === 'ParenthesizedExpression' || node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression' ? unwrap(node.expression) : node;
function staticText(node: Node, source: string): Text | undefined {
  const value = unwrap(node);
  if (value.type === 'Literal' && typeof value.value === 'string') return { start: value.start + 1, end: value.end - 1, text: value.value };
  if (value.type === 'TemplateLiteral' && !value.expressions.length) return { start: value.start + 1, end: value.end - 1, text: source.slice(value.start + 1, value.end - 1) };
  return undefined;
}
export type Trail = { condition: string; which: 'then' | 'else' }[];
export const branchOf = (trail: Trail): Branch | undefined => trail.length ? { ...trail.at(-1)!, ...(trail.length > 1 ? { within: trail.slice(0, -1) } : {}) } : undefined;
const withBranch = (text: Text, trail: Trail): Text => { const branch = branchOf(trail); return branch ? { ...text, branch } : text; };
/** The fixed parts of a template literal, each narrowed to the whole classes it holds on its own (a class glued to an expression is built at runtime). */
function quasiTexts(expression: Extract<Node, { type: 'TemplateLiteral' }>, source: string): Text[] {
  return expression.quasis.flatMap((quasi, i): Text[] => {
    const raw = quasi.value.raw, open = quasi.start + (expression.quasis[0]!.start === expression.start ? 1 : 0); // TS spans include delimiters; JS spans don't
    if (source.slice(open, open + raw.length) !== raw) return [];
    const lead = i > 0 ? raw.match(/^\S*/)![0].length : 0, trail = i < expression.quasis.length - 1 ? raw.match(/\S*$/)![0].length : 0;
    if (lead + trail >= raw.length) return [];
    const start = open + lead, end = open + raw.length - trail;
    return /\S/.test(raw.slice(lead, raw.length - trail)) ? [{ start, end, text: source.slice(start, end), quote: '`' }] : [];
  });
}
/** A name an expression reads its classes from (a variable, a prop, `props.className`, `styles.root`), with the
 * property path read from it (`['className']`, `['root']`; empty for the name itself) and the conditions it is under. */
export interface ClassRef { name: string; path: string[]; start: number; trail: Trail; /** a call (`drop(FIT.section, 'max-sm:hidden')`): what it passes, read where the function returns a parameter */ args?: Node[] }
const keyName = (key: Node): string | undefined => key.type === 'Identifier' ? key.name : key.type === 'Literal' && typeof key.value === 'string' ? key.value : undefined;
/** A path step read by a key known only at run time (`SIZE[size]`): every entry of the table it reads. */
export const ANY_KEY = '*';
/** A path step that calls what it reads (`buttonVariants({ size })`): the classes a recipe made there returns. */
export const CALLED = '()';
/**
 * The classes a recipe returns (`const v = cva(base, { variants })`, `tv({ base, variants })`): its base as written, and
 * each variant's value as the case it is written for (`size is sm`), so a class there is changed in its own case and
 * nothing is added into one. Compound variants and defaults are not read. Nothing for a call that is not a recipe.
 */
function recipeSources(call: Extract<Node, { type: 'CallExpression' }>, source: string, trail: Trail): { strings: Text[]; refs: ClassRef[] } {
  const helper = helperOf(call.callee), out = { strings: [] as Text[], refs: [] as ClassRef[] };
  if (!helper || (helper.name !== 'cva' && helper.name !== 'tv')) return out;
  const add = (each: { strings: Text[]; refs: ClassRef[] }) => { out.strings.push(...each.strings); out.refs.push(...each.refs); };
  const args = call.arguments.filter(a => a.type !== 'SpreadElement').map(a => unwrap(a as Node));
  const config = args.find((a, i) => a.type === 'ObjectExpression' && (helper.name === 'tv' || i >= (helper.configFrom ?? 1) || i === 0));
  if (helper.name === 'cva' && args[0] && args[0].type !== 'ObjectExpression') add(classSources(args[0], source, trail));
  if (config?.type !== 'ObjectExpression') return out;
  const prop = (o: Node, key: string) => o.type === 'ObjectExpression' ? o.properties.find(p => p.type === 'Property' && !p.computed && keyName(p.key) === key) : undefined;
  const base = prop(config, 'base');
  if (base?.type === 'Property') add(classSources(base.value, source, trail));
  const variants = prop(config, 'variants');
  if (variants?.type !== 'Property' || unwrap(variants.value).type !== 'ObjectExpression') return out;
  for (const v of (unwrap(variants.value) as Extract<Node, { type: 'ObjectExpression' }>).properties) {
    if (v.type !== 'Property' || v.computed || unwrap(v.value).type !== 'ObjectExpression') continue;
    const name = keyName(v.key);
    for (const k of (unwrap(v.value) as Extract<Node, { type: 'ObjectExpression' }>).properties) {
      if (k.type !== 'Property' || k.computed) continue;
      const key = keyName(k.key) ?? (k.key.type === 'Literal' ? String(k.key.value) : undefined);
      if (name === undefined || key === undefined) continue;
      add(classSources(k.value, source, [...trail, { condition: `${name} is ${key}`, which: 'then' }]));
    }
  }
  return out;
}
/** `a.b.c` as the name it starts from and the path read from it; a key read at run time (`SIZE[size].text`) is
 * ANY_KEY, a key written as a string (`SIZE['sm']`) is that key; undefined for anything not rooted in a name. */
export function memberPath(node: Node): { name: string; path: string[] } | undefined {
  const path: string[] = [];
  let at = unwrap(node);
  while (at.type === 'MemberExpression') {
    const property = at.property as Node;
    if (!at.computed) { if (property.type !== 'Identifier') return undefined; path.unshift(property.name); }
    else path.unshift(property.type === 'Literal' && typeof property.value === 'string' ? property.value : ANY_KEY);
    at = unwrap(at.object);
  }
  return at.type === 'Identifier' ? { name: at.name, path } : undefined;
}
/** What an expression can put into a class list: its plain strings (a literal, a template's fixed parts, the branches
 * of a ternary or `&&`, the class arguments of a class helper, and the keys of an object given to a helper that reads
 * keys as classes), each with the condition it is under, and the names it reads the rest from. An object anywhere else is
 * not a class list (its keys are names: `styles={{ root: … }}`), and anything else (a sum, a call that is not a class
 * helper, cva's config) is built in code. */
export function classSources(node: Node, source: string, trail: Trail = []): { strings: Text[]; refs: ClassRef[] } {
  const strings: Text[] = [], refs: ClassRef[] = [];
  const condition = (test: Node) => source.slice(test.start, test.end).replace(/\s+/g, ' ').trim();
  // `keys`: inside a class argument of a helper whose objects hold classes as keys
  const visit = (node: Node, trail: Trail, keys: boolean): void => {
    const expression = unwrap(node), direct = staticText(expression, source);
    if (direct) { if (!trail.length || /\S/.test(direct.text)) strings.push(withBranch(direct, trail)); return; }
    switch (expression.type) {
      case 'Identifier': refs.push({ name: expression.name, path: [], start: expression.start, trail }); return;
      case 'MemberExpression': { const read = memberPath(expression); if (read) refs.push({ ...read, start: expression.start, trail }); return; }
      case 'ConditionalExpression': {
        const c = condition(expression.test);
        visit(expression.consequent, [...trail, { condition: c, which: 'then' }], keys); visit(expression.alternate, [...trail, { condition: c, which: 'else' }], keys); return;
      }
      case 'LogicalExpression':
        if (expression.operator === '&&') { visit(expression.right, [...trail, { condition: condition(expression.left), which: 'then' }], keys); return; }
        visit(expression.left, trail, keys); visit(expression.right, [...trail, { condition: condition(expression.left), which: 'else' }], keys); return;
      case 'TemplateLiteral':
        strings.push(...quasiTexts(expression, source).map(text => withBranch(text, trail)));
        for (const inner of expression.expressions) visit(inner, trail, false);
        return;
      case 'ArrayExpression': for (const item of expression.elements) if (item && item.type !== 'SpreadElement') visit(item, trail, keys); return;
      case 'ObjectExpression':
        if (!keys) return;
        for (const property of expression.properties) {
          if (property.type !== 'Property' || property.computed || property.kind !== 'init' || property.method) continue;
          const under = [...trail, { condition: condition(property.value), which: 'then' as const }];
          if (property.key.type === 'Identifier') strings.push(withBranch({ start: property.key.start, end: property.key.end, text: property.key.name, key: property.shorthand ? 'shorthand' : 'identifier' }, under));
          else if (property.key.type === 'Literal' && typeof property.key.value === 'string') strings.push(withBranch({ start: property.key.start + 1, end: property.key.end - 1, text: property.key.value }, under));
        }
        return;
      // 'a ' + 'b': each string as written
      case 'BinaryExpression': if (expression.operator === '+') { visit(expression.left, trail, keys); visit(expression.right, trail, keys); } return;
      case 'CallExpression': {
        const helper = helperOf(expression.callee);
        // a function of this file called for classes (`buttonVariants({ size })`): followed to what it is, a recipe
        // (cva) made in a variable, read in classSourcesAt at CALLED
        if (!helper) { if (expression.callee.type === 'Identifier') refs.push({ name: expression.callee.name, path: [CALLED], start: expression.start, trail, args: expression.arguments as Node[] }); return; }
        expression.arguments.forEach((argument, index) => {
          if (argument.type === 'SpreadElement' || argumentMode(helper, index, index === 0 && unwrap(argument).type === 'ObjectExpression' && helper.configFrom !== undefined) !== 'classes') return;
          visit(argument, trail, helper.objects === 'keys');
        });
        return;
      }
      default: return;
    }
  };
  visit(node, trail, false);
  return { strings, refs };
}
/** The value an expression holds at a property path (`styles={{ root: 'p-4' }}` at ['root'] is `'p-4'`), as class
 * sources; a name met on the way is read on with the rest of the path. Nothing when the path leads nowhere written here. */
export function classSourcesAt(node: Node, path: string[], source: string, trail: Trail = [], args?: Node[]): { strings: Text[]; refs: ClassRef[] } {
  let at = unwrap(node);
  for (let i = 0; i < path.length; i++) {
    if (path[i] === CALLED) {
      if (i !== path.length - 1) return { strings: [], refs: [] };
      if (at.type === 'CallExpression') return recipeSources(at, source, trail);
      if (at.type === 'ArrowFunctionExpression' || at.type === 'FunctionExpression') return returnedSources(at, source, trail, args);
      return { strings: [], refs: [] };
    }
    if (at.type === 'ObjectExpression' && path[i] === ANY_KEY) {
      // a table read by a key known at run time (`SIZE[size].text`): each entry's value, as the case it is written for,
      // so a class there is changed in its own entry and nothing is ever added into the table
      const out = { strings: [] as Text[], refs: [] as ClassRef[] };
      for (const p of at.properties) {
        if (p.type !== 'Property' || p.computed) continue;
        const key = keyName(p.key);
        if (key === undefined) continue;
        const each = classSourcesAt(p.value, path.slice(i + 1), source, [...trail, { condition: `the key is ${key}`, which: 'then' }]);
        out.strings.push(...each.strings); out.refs.push(...each.refs);
      }
      return out;
    }
    if (at.type === 'ObjectExpression') {
      const property = at.properties.find(p => p.type === 'Property' && !p.computed && keyName(p.key) === path[i]);
      if (!property || property.type !== 'Property') return { strings: [], refs: [] };
      at = unwrap(property.value); continue;
    }
    const read = at.type === 'Identifier' ? { name: at.name, path: [] as string[] } : at.type === 'MemberExpression' ? memberPath(at) : undefined;
    return read ? { strings: [], refs: [{ name: read.name, path: [...read.path, ...path.slice(i)], start: at.start, trail }] } : { strings: [], refs: [] };
  }
  return classSources(at, source, trail);
}
/** What a local function called for a className gives back (`const full = (cls = '') => tight ? 'sr-only' : cls`): the
 * strings it returns, and a parameter's string default, which applies when the call leaves it out. A parameter it
 * returns is what the call passes there (`drop(FIT.section, 'max-sm:hidden')` returning `guess`), when the call is
 * known (`args`); a default then applies only where the call passes nothing. Nested functions return for themselves. */
function returnedSources(fn: Node, source: string, trail: Trail, args?: Node[]): { strings: Text[]; refs: ClassRef[] } {
  const out = { strings: [] as Text[], refs: [] as ClassRef[] };
  const f = fn as unknown as { params: Node[]; body: Node; expression?: boolean };
  const params = f.params.map(p => p.type === 'AssignmentPattern' ? p.left : p).map(p => p.type === 'Identifier' ? p.name : undefined);
  const passed = (i: number) => { const a = args?.[i]; return a && a.type !== 'SpreadElement' && !(args ?? []).slice(0, i).some(x => x.type === 'SpreadElement') ? a : undefined; };
  const add = (node: Node, t: Trail) => {
    const each = classSources(node, source, t);
    out.strings.push(...each.strings);
    for (const ref of each.refs) {
      const i = args ? params.indexOf(ref.name) : -1;
      if (i < 0) { out.refs.push(ref); continue; }
      const arg = passed(i);
      if (!arg) continue; // left out: its default, read below
      const value = classSourcesAt(arg, ref.path, source, ref.trail);
      out.strings.push(...value.strings.map(s => ({ ...s, passed: true as const }))); out.refs.push(...value.refs);
    }
  };
  f.params.forEach((param, i) => {
    if (param.type === 'AssignmentPattern' && param.left.type === 'Identifier' && !(args && passed(i))) add(param.right, [...trail, { condition: `${param.left.name} is left out`, which: 'then' }]);
  });
  if (f.body.type !== 'BlockStatement') { add(f.body, trail); return out; }
  const walk = (node: Node): void => {
    if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression' || node.type === 'FunctionDeclaration') return;
    if (node.type === 'ReturnStatement') { if (node.argument) add(node.argument, trail); return; }
    for (const value of Object.values(node as unknown as Record<string, unknown>)) {
      for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child === 'object' && typeof (child as Node).type === 'string') walk(child as Node);
    }
  };
  walk(f.body);
  return out;
}
const stringsIn = (node: Node, source: string, trail: Trail): Text[] => classSources(node, source, trail).strings;
/** An element's className as its props read it: `static` when any plain string holds a class (each with the condition it
 * is under: a branch's class applies in that case only), `dynamic` with the reason when none does (a name, a sum, a
 * ternary of names), `none` when there is none. */
function classNameOf(attribute: Node | undefined, source: string): ClassName {
  if (!attribute || attribute.type !== 'JSXAttribute') return { kind: 'none' };
  const value = attribute.value;
  if (!value) return { kind: 'dynamic', reason: 'className has no value.' };
  if (value.type === 'Literal') { const text = staticText(value, source); return text ? { kind: 'static', attribute, strings: [text] } : { kind: 'dynamic', reason: 'className is not a string.' }; }
  if (value.type !== 'JSXExpressionContainer' || value.expression.type === 'JSXEmptyExpression') return { kind: 'dynamic', reason: 'className is not a plain expression.' };
  const expression = unwrap(value.expression);
  const helper = expression.type === 'CallExpression' ? helperOf(expression.callee) : undefined;
  if (helper) {
    const strings = stringsIn(expression, source, []);
    return strings.length ? { kind: 'static', attribute, strings }
      : { kind: 'dynamic', reason: `${helper.name}(…) has no plain string argument to hold the class; add one by hand.` };
  }
  const strings = stringsIn(expression, source, []);
  if (strings.length) return { kind: 'static', attribute, strings };
  // no plain string anywhere in it: a ternary or `&&` here chooses between names, not strings
  const what = expression.type === 'TemplateLiteral' ? 'a template literal with expressions' : expression.type === 'ConditionalExpression' || expression.type === 'LogicalExpression' ? 'a condition between values set elsewhere' : expression.type === 'Identifier' || expression.type === 'MemberExpression' ? 'a variable' : 'an expression';
  return { kind: 'dynamic', reason: `className is built at runtime (${what}); set the class by hand.` };
}
function styleOf(attribute: Node | undefined): Style {
  const empty: Style = { kind: 'none', properties: new Map() };
  if (!attribute || attribute.type !== 'JSXAttribute') return empty;
  const value = attribute.value;
  const expression = value?.type === 'JSXExpressionContainer' && value.expression.type !== 'JSXEmptyExpression' ? unwrap(value.expression) : undefined;
  if (!expression || expression.type !== 'ObjectExpression') return { kind: 'dynamic', properties: new Map(), reason: 'style is not an object written here.' };
  const properties = new Map<string, { value: Node; name: string }>();
  let dynamic = false;
  for (const property of expression.properties) {
    if (property.type !== 'Property' || property.computed) { dynamic = true; continue; }
    const name = property.key.type === 'Identifier' ? property.key.name : property.key.type === 'Literal' ? String(property.key.value) : undefined;
    if (name === undefined) { dynamic = true; continue; }
    properties.set(camel(name), { value: property.value, name });
  }
  return { kind: dynamic ? 'dynamic' : 'static', properties, ...(dynamic ? { reason: 'style has spread or computed keys.' } : {}) };
}
function element(file: string, text: string, start: number): Element {
  const opening = findOpening(file, text, start);
  if (!opening) throw new UsageError('Source position does not identify an authored JSX element.');
  const named = (name: string) => opening.attributes.find(attribute => attribute.type === 'JSXAttribute' && attribute.name.type === 'JSXIdentifier' && attribute.name.name === name);
  return { opening, className: classNameOf(named('className') ?? named('class'), text), style: styleOf(named('style')) };
}

/** Where a class that is written nowhere yet is added: the first string that always applies. One under a condition would
 * add it to one case only, so when every string is under a condition, nothing is added. */
export const ADD_UNDER_CONDITION = 'Every class here is under a condition, so a new one would apply to one case only. Change a class that is there, or add it by hand.';
function addTarget(strings: Text[]): Text {
  const always = strings.find(item => !item.branch);
  if (!always) throw new UsageError(ADD_UNDER_CONDITION);
  return always;
}
/** A position (`at`) that names no string of classes this element reads. */
export const NOT_ITS_STRING = 'That position is not in a string of this element\'s classes; read the element again.';
/** Why a class written in one case of a condition is not changed without the string named. */
function oneCase(branch: Branch): string {
  return `This is set only when \`${branch.condition}\` is ${branch.which === 'then' ? 'true' : 'false'}, so a change here would change that case only. Name the string to change it there, or change it by hand.`;
}
/** Why a class written in more than one string is not changed without saying which: the cases it is written for. */
function severalCases(strings: Text[]): string {
  const cases = [...new Set(strings.map(item => item.branch?.condition).filter((c): c is string => !!c))];
  return `This is written in more than one place here${cases.length ? ` (once for each case of ${cases.map(c => '`' + c + '`').join(', ')})` : ''}, so one change would miss a case. Change it by hand.`;
}
/** Class names in the static strings: variants carry their own state and never count as the base property. */
function classes(strings: Text[]): { text: string; start: number; end: number; string: Text }[] {
  return strings.flatMap(string => [...string.text.matchAll(/\S+/g)].map(match => ({ text: match[0], start: string.start + match.index, end: string.start + match.index + match[0].length, string })));
}
function baseUtility(token: string): string | undefined {
  let depth = 0;
  for (let i = 0; i < token.length; i++) { if (token[i] === '[') depth++; else if (token[i] === ']') depth--; else if (token[i] === ':' && depth === 0) return undefined; }
  return token.replace(/^!/, '').replace(/!$/, '');
}

const defaultMultiples = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96];
const trim = (n: number) => String(Number(n.toFixed(4)));
function pools(decisions: Decision[], unit?: SpacingUnit, file?: string) {
  const multiples = unit ? [...new Set([...defaultMultiples, ...unit.used])].sort((a, b) => a - b) : [];
  const steps = (def: Def): PropStep[] => {
    const result: PropStep[] = [];
    // the multiplier ladder stays beside any named step: in Tailwind v4 `p-4` and `p-card` are both valid
    if (unit && def.family === 'spacing' && def.theme) {
      for (const n of multiples) result.push({ token: trim(n), value: `${trim(n * unit.px)}px`, label: trim(n), class: def.make(trim(n)), css: `calc(var(--spacing) * ${trim(n)})` });
    }
    if (def.theme) {
      const named = decisions.filter(d => d.family === def.theme!.family && d.name.startsWith(def.theme!.namespace) && !d.name.slice(def.theme!.namespace.length).includes('--') && d.name.slice(def.theme!.namespace.length) !== '');
      // only tokens whose job fits this property and whose owner is this file (docs/briefs/token-jobs.md §5): the colour
      // picker on words never offers a border colour, and spacing never offers a page measure or another part's nudge
      const project = named.filter(d => d.origin === 'project' && compatible(d, { prop: def.css[0]!, ...(file ? { file } : {}) }));
      for (const d of project.length ? project : def.family === 'spacing' ? [] : named) {
        const token = d.name.slice(def.theme.namespace.length);
        result.push({ token, value: d.resolved ?? d.value, label: token, class: def.make(token), css: `var(${d.name})` });
      }
    }
    for (const item of def.fixed ?? []) result.push({ token: item.token, value: item.value, label: item.token, class: def.make(item.suffix ?? item.token), css: item.value });
    return result;
  };
  const names = (namespace: string, family: string, fallback: string[]) => new Set([...fallback, ...decisions.filter(d => d.family === family && d.name.startsWith(namespace) && !d.name.slice(namespace.length).includes('--')).map(d => d.name.slice(namespace.length))]);
  const sets: Sets = { sizes: names('--text-', 'type', defaultSizes), weights: names('--font-weight-', 'type', defaultWeights), shadows: names('--shadow-', 'elevation', defaultShadows) };
  return { steps, sets };
}

// an element whose own text is rendered is text, however it lays its children out
function kindOf(tag: string, utilities: Set<string>): Props['kind'] {
  if (mediaTags.has(tag)) return 'media';
  if (controlTags.has(tag)) return 'control';
  if (textTags.has(tag)) return 'text';
  if ([...utilities].some(utility => /^(?:flex|inline-flex|grid|inline-grid)$/.test(utility))) return 'layout';
  return 'surface';
}
/** What applies when nothing sets a type property: Tailwind's preflight (16px, 1.5, 400, normal, none), or the theme's own default. */
function defaults(decisions: Decision[]): Partial<Record<PropKey, string>> {
  const named = (name: string) => decisions.find(d => d.name === name);
  const size = named('--default-font-size')?.resolved ?? '16px', weight = named('--default-font-weight')?.resolved ?? '400';
  return { 'font-size': size, 'font-weight': weight, 'line-height': '1.5', 'letter-spacing': '0em', 'text-transform': 'none' };
}
const roleName = /^(display|headline|title|body|label)-(large|medium|small)$/;
const roleLabel = (token: string) => token.replace(/-compact$/, ' (compact)').replace(/^([a-z])/, c => c.toUpperCase()).replace('-', ' ');
/** The text styles (type roles) this project has: the config's decisions and the roles written to the theme, as steps of the 'style' property. */
function roleSteps(decisions: Decision[], roles: RoleOverrides = {}): PropStep[] {
  const named = new Map(decisions.filter(d => d.origin === 'project').map(d => [d.name, d.resolved ?? d.value]));
  const names = new Set<string>(Object.keys(roles).filter(name => roleName.test(name)));
  for (const name of named.keys()) { const m = /^--text-((?:display|headline|title|body|label)-(?:large|medium|small))$/.exec(name); if (m) names.add(m[1]!); }
  const steps: PropStep[] = [];
  const num = (value: string | undefined) => { const n = value === undefined ? NaN : parseFloat(value); return Number.isFinite(n) ? n : undefined; };
  for (const name of [...names].sort((a, b) => ['display', 'headline', 'title', 'body', 'label'].indexOf(a.split('-')[0]!) - ['display', 'headline', 'title', 'body', 'label'].indexOf(b.split('-')[0]!) || ['large', 'medium', 'small'].indexOf(a.split('-')[1]!) - ['large', 'medium', 'small'].indexOf(b.split('-')[1]!))) {
    const over = roles[name] ?? {}, token = `--text-${name}`;
    const size = over.size !== undefined ? `${over.size}px` : named.get(token) ?? null;
    const lineHeight = over.lineHeight ?? num(named.get(`${token}--line-height`)) ?? null;
    const weight = over.weight ?? num(named.get(`${token}--font-weight`)) ?? 400;
    const letterSpacing = over.letterSpacing ?? num(named.get(`${token}--letter-spacing`)) ?? 0;
    const transform = name.startsWith('label-') ? 'uppercase' as const : 'none' as const;
    steps.push({ token: name, value: size ?? '', label: roleLabel(name), class: `type-${name}`, css: `var(${token})`, size, lineHeight, weight, letterSpacing, transform });
    const compact = over.compact?.lineHeight ?? num(named.get(`${token}-compact--line-height`));
    if (compact !== undefined) steps.push({ token: `${name}-compact`, value: size ?? '', label: roleLabel(`${name}-compact`), class: `type-${name}-compact`, css: `var(${token})`, size, lineHeight: compact, weight, letterSpacing, transform });
  }
  return steps;
}
const typeClassKeys = new Set<PropKey>(['font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform']);

export function elementProps(file: string, text: string, start: number, tag: string, decisions: Decision[], declarations: Declaration[], given: PropsOptions = {}): Props {
  const el = element(file, text, start), { steps, sets } = pools(decisions, given.unit, file), fallback = defaults(decisions);
  const present = el.className.kind === 'static' ? classes(el.className.strings).flatMap(item => { const utility = baseUtility(item.text); return utility === undefined ? [] : [{ token: item.text, utility, branch: item.string.branch, start: item.string.start }]; }) : [];
  // what the element wears whatever the conditions: a class in one branch applies in that case only (B3)
  const always = present.filter(item => !item.branch);
  const own = declarations.filter(d => d.when.length === 0 && d.origin !== 'keyframes' && d.origin !== 'custom-property');
  const result = defs.map((def): Prop => {
    const options = steps(def);
    const base = { key: def.key, family: def.family, steps: options, ...(given.unit?.note && def.family === 'spacing' && options.length ? { note: given.unit.note } : {}) };
    // a property nothing sets can be added to a static className: only a className built at runtime makes it dynamic
    const dynamic = el.className.kind === 'dynamic' ? el.className.reason : undefined;
    const inline = def.css.map(name => el.style.properties.get(camel(name))).find(Boolean);
    if (inline) {
      const literal = staticLiteral(inline.value);
      if (literal === undefined) return { ...base, value: null, token: null, source: 'inline', class: null, dynamic: 'This value is computed at runtime; it cannot be edited here.' };
      const reference = /^var\((--[\w-]+)\)$/.exec(literal)?.[1];
      const step = options.find(item => item.css === literal) ?? (reference ? options.find(item => item.css === `var(${reference})`) : undefined);
      const value = step?.value ?? literal;
      return { ...base, value, token: step?.token ?? null, source: 'inline', class: null };
    }
    for (const { token, utility } of always) {
      const suffix = def.match(utility, sets);
      if (suffix === undefined) continue;
      const step = options.find(item => item.token === suffix) ?? (suffix === '' ? options.find(item => item.token === '1' && def.key === 'border-width') : undefined);
      const compiled = own.find(d => d.site.text === token && def.css.includes(d.prop));
      const arbitrary = /^\[(.*)\]$/.exec(suffix)?.[1]?.replace(/_/g, ' ');
      return { ...base, value: step?.value ?? compiled?.resolved ?? compiled?.value ?? arbitrary ?? null, token: step?.token ?? null, source: 'class', class: token };
    }
    // set in one case only: the value is what applies (the page's, else nothing known), and the class is listed with its case
    const branched = present.find(item => item.branch && def.match(item.utility, sets) !== undefined);
    const inCase = branched ? { class: branched.token, branch: branched.branch!, at: lineColumn(text, branched.start) } : { class: null };
    const computed = own.find(d => def.css.includes(d.prop) && !present.some(item => item.token === d.site.text));
    if (computed) return { ...base, value: computed.resolved ?? computed.value, token: null, source: 'computed', ...inCase, ...(dynamic ? { dynamic } : {}) };
    const applies = given.computed?.[def.key] ?? given.computed?.[def.css[0]!] ?? fallback[def.key] ?? null;
    return { ...base, value: null, token: null, source: 'none', ...inCase, ...(dynamic ? { dynamic } : {}), ...(def.family === 'type' || applies !== null ? { default: applies } : {}) };
  });
  // the text style: the role the element wears now, and every role the project has as a step
  const roles = roleSteps(decisions, given.roles);
  if (roles.length) {
    const worn = always.find(item => roles.some(role => role.class === item.utility));
    const step = worn ? roles.find(role => role.class === worn.utility) : undefined;
    result.push({ key: 'style', family: 'type', value: step?.label ?? null, token: step?.token ?? null, source: step ? 'class' : 'none', class: worn?.token ?? null, steps: roles, ...(el.className.kind === 'dynamic' ? { dynamic: el.className.reason } : {}) });
  }
  return { kind: kindOf(tag, new Set(present.map(item => item.utility))), tag, props: result };
}
const lineColumn = (text: string, offset: number) => ({ line: text.slice(0, offset).split('\n').length, column: offset - text.lastIndexOf('\n', offset - 1) });
function staticLiteral(node: Node): string | undefined {
  const value = unwrap(node);
  if (value.type === 'Literal' && (typeof value.value === 'string' || typeof value.value === 'number')) return String(value.value) + (typeof value.value === 'number' && value.value !== 0 ? 'px' : '');
  if (value.type === 'TemplateLiteral' && !value.expressions.length) return value.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

export interface SourceChange { start: number; end: number; replacement: string; at: number }
/** The one replacement which sets this property to this step, or the reason it cannot be written. */
export function setProp(file: string, text: string, start: number, tag: string, decisions: Decision[], declarations: Declaration[], key: string, token: string, options: PropsOptions = {}, pin?: number): SourceChange {
  const described = elementProps(file, text, start, tag, decisions, declarations, options);
  if (key === 'style') {
    // the role class in place of the role worn now and the size, leading, weight, tracking and transform classes it replaces
    const prop = described.props.find(item => item.key === 'style');
    const step = prop?.steps.find(item => item.token === token);
    if (!prop || !step) throw new UsageError(`${token} is not a text style of this project. Read the element's props again.`);
    const replaced = [...new Set([prop.class, ...described.props.filter(item => typeClassKeys.has(item.key) && item.source === 'class' && item.class).map(item => item.class!)].filter((c): c is string => !!c))];
    if (replaced.includes(step.class)) throw new UsageError('That text style is already set.');
    return swapClasses(file, text, start, replaced, [step.class]);
  }
  const def = defs.find(item => item.key === key);
  if (!def) throw new UsageError(`Unknown property: ${key}.`);
  const current = described.props.find(item => item.key === key)!;
  const step = current.steps.find(item => item.token === token);
  if (!step) throw new UsageError(`${token} is not a step of ${key}. Read the element's props again.`);
  const el = element(file, text, start), at = el.opening.start;
  if (current.source === 'inline') {
    const property = def.css.map(name => el.style.properties.get(camel(name))).find(Boolean);
    if (!property || staticLiteral(property.value) === undefined) throw new UsageError(current.dynamic ?? 'This inline value is computed at runtime; it cannot be edited here.');
    const value = unwrap(property.value);
    if (value.type === 'TemplateLiteral') throw new UsageError('This inline value is a template literal; change it by hand.');
    return { start: value.start, end: value.end, replacement: JSON.stringify(step.css), at };
  }
  if (el.className.kind === 'dynamic') throw new UsageError(el.className.reason);
  if (el.className.kind === 'none') {
    const hasClass = el.opening.attributes.some(attribute => attribute.type === 'JSXAttribute' && attribute.name.type === 'JSXIdentifier' && (attribute.name.name === 'className' || attribute.name.name === 'class'));
    if (hasClass) throw new UsageError('className is built at runtime; set the class by hand.');
    const spread = el.opening.attributes.some(attribute => attribute.type === 'JSXSpreadAttribute');
    if (spread) throw new UsageError('This element spreads props, which may carry className; set the class by hand.');
    return { start: el.opening.name.end, end: el.opening.name.end, replacement: ` className="${step.class}"`, at };
  }
  const all = classes(el.className.strings);
  const sets = pools(decisions, options.unit).sets;
  let setting = all.filter(item => { const utility = baseUtility(item.text); return utility !== undefined && def.match(utility, sets) !== undefined; });
  // a string named by position (`at`): one of this element's own className strings, and the change is made in it only
  const pinned = pin === undefined ? undefined : el.className.strings.find(string => string.start <= pin && pin <= string.end);
  if (pin !== undefined && !pinned) throw new UsageError(NOT_ITS_STRING);
  if (pinned) setting = setting.filter(item => item.string === pinned);
  // set in more than one string (each case of a condition): one write would change one case and leave the other
  if (new Set(setting.map(item => item.string)).size > 1) throw new UsageError(severalCases(setting.map(item => item.string)));
  const existing = setting[0];
  // set in one case only: changed there only when that string is named
  if (existing?.string.branch && !pinned) throw new UsageError(oneCase(existing.string.branch));
  if (existing) {
    const important = /^!/.test(existing.text) ? '!' : /!$/.test(existing.text) ? 'end' : '';
    const replacement = important === '!' ? '!' + step.class : important === 'end' ? step.class + '!' : step.class;
    if (replacement === existing.text) throw new UsageError('That step is already set.');
    return { start: existing.start, end: existing.end, replacement, at };
  }
  // the new class goes after the last class of the first fixed part, before any trailing space (a template's hole follows it)
  if (pinned?.branch) throw new UsageError(ADD_UNDER_CONDITION);
  const first = pinned ?? addTarget(el.className.strings), trail = first.text.match(/\s*$/)![0].length;
  return { start: first.end - trail, end: first.end - trail, replacement: first.text.trim() ? ` ${step.class}` : step.class, at };
}

/**
 * Swap classes on an element: take `from` out of its static className and put `to` where the first of them was.
 * Used for craft suggestions (rounded-card → rounded-control; opacity-65 → text-ink-muted), which name classes rather
 * than one property's step. Every `from` class must be in one static string (a literal, or one string of cn/cva).
 */
export function swapClasses(file: string, text: string, start: number, from: string[], to: string[], pinned?: Text): SourceChange {
  // a string named by position, already found among the strings the element reaches (class-site's pinnedString): the
  // change is made in that string
  if (pinned) {
    if (!from.length && pinned.branch) throw new UsageError(ADD_UNDER_CONDITION);
    return rewriteString(text, pinned, classes([pinned]), from, to, pinned.start);
  }
  const el = element(file, text, start), at = el.opening.start;
  if (el.className.kind === 'dynamic') throw new UsageError(el.className.reason);
  if (el.className.kind === 'none') {
    if (from.length) throw new UsageError(`This element has no static className holding ${from.join(' ')}.`);
    const spread = el.opening.attributes.some(attribute => attribute.type === 'JSXSpreadAttribute');
    if (spread) throw new UsageError('This element spreads props, which may carry className; change the class by hand.');
    return { start: el.opening.name.end, end: el.opening.name.end, replacement: ` className="${quoted(to, '"').join(' ')}"`, at };
  }
  const all = classes(el.className.strings);
  const found = from.map(name => all.find(item => item.text === name));
  const missing = from.filter((_, i) => !found[i]);
  if (missing.length) throw new UsageError(`${missing.join(' ')} is not written on this element; read it again.`);
  for (const name of from) {
    const holding = all.filter(item => item.text === name).map(item => item.string);
    if (new Set(holding).size > 1) throw new UsageError(severalCases(holding));
  }
  const string = found[0]?.string ?? addTarget(el.className.strings);
  if (found.some(item => item!.string !== string)) throw new UsageError('These classes sit in different parts of the className; change them by hand.');
  // a class is already there only where it applies whenever this string does: in it, or in a string under no condition
  // (`flex` in the other branch of a ternary is not on the element in this one)
  return rewriteString(text, string, all.filter(item => item.string === string || !item.string.branch), from, to, at);
}
function rewriteString(text: string, string: Text, all: { text: string }[], from: string[], to: string[], at: number): SourceChange {
  // The edit is made on the string as written, token by token: escapes, quotes, line breaks and indentation stay
  // exactly as they are, and only the named classes move.
  const raw = text.slice(string.start, string.end), delimiter = string.key ? "'" : string.quote ?? text[string.start - 1]!;
  const lead = raw.match(/^\s*/)![0], rest = raw.slice(lead.length), trail = rest.match(/\s*$/)![0], core = rest.slice(0, rest.length - trail.length);
  const pieces = core ? core.split(/(\s+)/) : [];
  // [whitespace before, token] pairs; the first token has none
  const pairs = pieces.flatMap((piece, i) => i % 2 ? [] : [{ sep: i ? pieces[i - 1]! : '', tok: piece }]);
  const absent = from.filter(name => !pairs.some(pair => pair.tok === name));
  if (absent.length) throw new UsageError(`${absent.join(' ')} is written with escapes here; change it by hand.`);
  const kept = pairs.filter(pair => !from.includes(pair.tok));
  const fresh = quoted(to.filter(name => !all.some(item => item.text === name && !from.includes(name))), delimiter);
  const first = from.length ? pairs.findIndex(pair => pair.tok === from[0]) : pairs.length;
  const sep = from.length ? pairs[first]!.sep : ' ';
  const before = pairs.slice(0, first).filter(pair => !from.includes(pair.tok)).length;
  const added = fresh.map((tok, i) => ({ sep: i ? ' ' : sep, tok }));
  const next = [...kept.slice(0, before), ...added, ...kept.slice(before)];
  if (next.length && next[0]!.sep) next[0] = { ...next[0]!, sep: '' };
  const body = next.map(pair => pair.sep + pair.tok).join('');
  if (body === core) throw new UsageError('Nothing to change: the classes are already so.');
  if (string.key) {
    // a key written bare: bare again when the new name is one, else quoted; a shorthand key keeps its value
    if (!body) throw new UsageError('A key of this object can\'t be emptied here; remove it by hand.');
    const key = /^[A-Za-z_$][\w$]*$/.test(body) ? body : `'${body}'`;
    return { start: string.start, end: string.end, replacement: string.key === 'shorthand' ? `${key}: ${raw}` : key, at };
  }
  return { start: string.start, end: string.end, replacement: lead + body + trail, at };
}
/** Classes written into a string with this delimiter: a quote of the same kind inside `[…]` turns into the other kind
 * (CSS takes either), and anything that still cannot sit in the string unescaped is refused. */
function quoted(names: string[], delimiter: string): string[] {
  return names.map(name => {
    let out = name;
    if (delimiter === "'" || delimiter === '"') out = name.replaceAll(delimiter, delimiter === "'" ? '"' : "'");
    if (out.includes(delimiter) || out.includes('\\') || (delimiter === '`' && out.includes('${')) || /[\r\n]/.test(out)) throw new UsageError(`${name} cannot be written into this string as it is; add it by hand.`);
    return out;
  });
}

/** Set (or add) a literal prop on a JSX element: delayDuration={0} → delayDuration={500}. The prop must be a plain literal
 * or absent; one computed at runtime is changed by hand. */
export function setJsxProp(file: string, text: string, start: number, name: string, value: string | number | boolean): SourceChange {
  const opening = findOpening(file, text, start);
  if (!opening) throw new UsageError('Source position does not identify an authored JSX element.');
  const at = opening.start;
  const written = typeof value === 'string' ? JSON.stringify(value) : String(value);
  const attribute = opening.attributes.find(item => item.type === 'JSXAttribute' && item.name.type === 'JSXIdentifier' && item.name.name === name);
  const attr = typeof value === 'string' ? written : `{${written}}`;
  if (!attribute || attribute.type !== 'JSXAttribute') {
    if (opening.attributes.some(item => item.type === 'JSXSpreadAttribute')) throw new UsageError('This element spreads props, which may carry the same prop; set it by hand.');
    return { start: opening.name.end, end: opening.name.end, replacement: ` ${name}=${attr}`, at };
  }
  const current = attribute.value;
  if (!current) return { start: attribute.start, end: attribute.end, replacement: `${name}=${attr}`, at };
  if (current.type === 'Literal') return { start: current.start, end: current.end, replacement: attr, at };
  if (current.type === 'JSXExpressionContainer' && current.expression.type !== 'JSXEmptyExpression') {
    const expression = unwrap(current.expression);
    if (expression.type === 'Literal') return { start: expression.start, end: expression.end, replacement: written, at };
  }
  throw new UsageError(`${name} is computed at runtime; change it by hand.`);
}

/** The element's JSX opening tag at a start offset, for editors that write more than a class or a literal prop. */
export { findOpening };
// ---------------------------------------------------------------- where classes are written (class-site)
export type { Text as ClassString };
/** An element's attributes as class sources: per attribute name, its plain strings and the names it reads from. */
export interface ElementSources { tag: string; start: number; /** per attribute: its class sources, and its value, for reading it by a path (`styles.root`) */ attributes: Map<string, { strings: Text[]; refs: ClassRef[]; value: Node }>; spread: boolean; /** the names spread into it (`{...props}`), which may carry its className: the path is the prop a reader wants */ spreads: ClassRef[] }
export function elementSources(file: string, text: string, start: number): ElementSources {
  const opening = findOpening(file, text, start);
  if (!opening) throw new UsageError('Source position does not identify an authored JSX element.');
  const attributes = new Map<string, { strings: Text[]; refs: ClassRef[]; value: Node }>();
  for (const attribute of opening.attributes) {
    if (attribute.type !== 'JSXAttribute' || attribute.name.type !== 'JSXIdentifier' || !attribute.value) continue;
    const value = attribute.value;
    if (value.type === 'Literal') { const text0 = staticText(value, text); attributes.set(attribute.name.name, { strings: text0 ? [text0] : [], refs: [], value }); }
    else if (value.type === 'JSXExpressionContainer' && value.expression.type !== 'JSXEmptyExpression') attributes.set(attribute.name.name, { ...classSources(value.expression, text), value: value.expression });
  }
  return { tag: text.slice(opening.name.start, opening.name.end), start: opening.start, attributes, spread: opening.attributes.some(a => a.type === 'JSXSpreadAttribute'),
    spreads: opening.attributes.flatMap(a => a.type === 'JSXSpreadAttribute' && a.argument.type === 'Identifier' ? [{ name: a.argument.name, path: [], start: a.argument.start, trail: [] }] : []) };
}
