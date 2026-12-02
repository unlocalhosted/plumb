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
    try { const got = parseSync(file, text, { lang } as Parameters<typeof parseSync>[2]); if (!got.errors.length) return got.program as unknown as AnyNode; } catch { /* the next */ }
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
 * The class for this one copy alone, at the place its component is drawn: the edits go into `texts`. `el` is the
 * element's entry in the page's ask (its ops), `at` its stamp, `drawn` what the page drew. → the edit, or why not.
 */
export async function placeOne(root: string, texts: Texts, el: { n: number; at: string; text: string; tag: string; ops: LayoutOp[] }, drawn: Drawn[], part?: { one: string; many: string }): Promise<{ edit: LayoutEdit } | { why: string }> {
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
  if (swaps.length) {
    const sources = () => glob(['**/*.{jsx,tsx,js,ts,mjs,mts}'], { cwd: root, absolute: true, ignore: ['**/node_modules/**', '**/dist/**', '**/.*/**', '**/*.d.ts'] }).catch(() => [] as string[]);
    const trace = await traceClasses(own, ownText, at, async f => texts.get(f).catch(() => null), sources);
    const passed = trace?.reads.find(r => r.prop === 'className');
    for (const o of swaps) {
      if (!o.to.length) return { why: `${o.from} would have to come off ${call.name}'s own classes, which a class passed in at the place cannot do` };
      const mine = (trace?.leaves ?? []).filter(l => l.classes.includes(o.from) && !l.group);
      const merged = mine.length > 0 && mine.every(l => l.join && passed?.join && l.join.call === passed.join.call && passed.join.merges && passed.join.arg > l.join.arg);
      if (merged || o.wins === true) continue;
      const where = mine[0] ? ` (${base(own)}:${mine[0].line})` : '';
      return { why: o.wins === false
        ? `${o.from} stays in ${call.name}'s own classes${where}, and ${o.to.join(' ')} passed in at the place comes earlier in your stylesheet, so ${o.from} would still win`
        : `${o.from} stays in ${call.name}'s own classes${where}, and ${call.name} does not join the class passed in after it with tailwind-merge, so which of ${o.from} and ${o.to.join(' ')} wins is up to your stylesheet's order, which the page did not measure` };
    }
  }
  const attr = (open.attributes as AnyNode[]).find(a => a.type === 'JSXAttribute' && isNode(a.name) && /^(?:className|class)$/.test(String((a.name as AnyNode).name)));
  let next: string, change: string;
  if (!attr) {
    const nameEnd = (open.name as AnyNode).end;
    next = `${text.slice(0, nameEnd)} className="${put.join(' ')}"${text.slice(nameEnd)}`;
    change = `+ className="${put.join(' ')}"`;
  } else {
    const v = attr.value as AnyNode | null;
    const lit = v && (v.type === 'Literal' || v.type === 'StringLiteral') ? v : v?.type === 'JSXExpressionContainer' && isNode(v.expression) && (v.expression.type === 'Literal' || (v.expression.type === 'TemplateLiteral' && !(v.expression.expressions as unknown[]).length)) ? v.expression : null;
    if (!lit) return { why: `its className at ${relative(root, file)}:${place.line} is worked out by an expression` };
    const s = lit.start + 1, e = lit.end - 1, was = text.slice(s, e).split(/\s+/).filter(Boolean);
    const kept = was.filter(c => !put.some(p => kindOf(p) && kindOf(p) === kindOf(c)));
    const cls = [...kept, ...put.filter(p => !kept.includes(p))].join(' ');
    next = text.slice(0, s) + cls + text.slice(e);
    change = `${was.join(' ')} → ${cls}`;
  }
  texts.set(file, next);
  return { edit: { file: relative(root, file), line: place.line, piece, change: `${change} (on this ${call.name} only, where it is drawn)` } };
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
