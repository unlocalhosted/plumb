/**
 * A layout written into the project's code: G in the live view (overlay/src/shape/onpage.js), three layouts for a
 * component made from the page's own system (overlay/src/shape/layouts.js), and W on the one chosen.
 *
 * The page says, for every element the layout moves, which class sets each property now and which class takes its
 * place (layouts.js `writeAsk`: a class the page already uses for exactly that value, else Tailwind's spelling of
 * it). This module finds where each class is written, as `plumber shape --write` does (src/shape-write-classes.ts
 * follows the className from the tag to the text it comes from: the tag's own, a constant, a ternary, a `cn` or cva
 * part), and changes it there:
 *
 *   planLayoutWrite(root, ask)   the edits, and what is not written with the reason. Reads files; writes nothing
 *   describeLayoutWrite(plan)    each changed line before and after, then what was left and why
 *   applyLayoutWrite(root, plan) writes every file as one transaction, kept for `plumber fix --undo <id>`
 *
 * A class text is changed only when every element it draws on the page asks the same change of it: the copies of a
 * component are drawn from one line, and the layout is asked of every copy, so a card's line changes once for all of
 * them; a line that also draws something the layout leaves alone is not changed, and says which element held it.
 * Each element is written whole or not at all.
 */
import { mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { glob } from 'tinyglobby';
import { cacheDirectory, ignoreCache } from './paths.js';
import { parseStamp, stampedFile } from './stamp.js';
import { readSource, Transaction } from './write/source-file.js';
import { drewIt, leavesFor, traceClasses } from './shape-write-classes.js';
import type { ClassLeaf, ClassTrace } from './shape-write-classes.js';
import type { Drawn } from './shape-write.js';
import { appendClasses, emptyWhy } from './shape-write-tag.js';

/** `wins` (of a swap, measured on the page: overlay/src/shape/code.js `classWins`): whether the class it takes wins
 *  over the class it replaces where both are on one element, for "this one", which puts the class at the place the
 *  component is drawn and leaves the component's own */
export type LayoutOp = { kind: 'swap'; from: string; to: string[]; wins?: boolean } | { kind: 'add'; to: string[] };
/** One element the layout moves: its place in `drawn`, its stamp, and the class changes it asks. */
export interface LayoutEl { n: number; at: string; text: string; tag: string; ops: LayoutOp[] }
export interface LayoutAsk { words?: string; els: LayoutEl[]; drawn: Drawn[]; skipped?: LayoutSkip[] }
export interface LayoutEdit { file: string; line: number; piece: string; change: string }
export interface LayoutSkip { piece: string; reason: string }
export interface LayoutFile { file: string; before: string; hash: string; after: string }
export interface LayoutPlan { words: string; files: LayoutFile[]; edits: LayoutEdit[]; skipped: LayoutSkip[]; /** edits that could have been written, held back because the rest could not */ held?: number }

const opWords = (op: LayoutOp) => (op.kind === 'swap' ? `${op.from} → ${op.to.join(' ')}` : `+ ${op.to.join(' ')}`);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const token = (cls: string) => new RegExp(`(?<=^|[\\s"'\`])${escape(cls)}(?=$|[\\s"'\`])`, 'g');

/** The edits that write a layout. Reads the files; writes nothing. */
export async function planLayoutWrite(rootIn: string, ask: LayoutAsk): Promise<LayoutPlan> {
  const root = await realpath(resolve(rootIn)), skipped: LayoutSkip[] = [], edits: LayoutEdit[] = [];
  const texts = new Map<string, { text: string; hash: string }>();
  const read = async (file: string) => { if (!texts.has(file)) { const got = await readSource(root, file); texts.set(file, { text: got.text, hash: got.hash }); } return texts.get(file)!; };
  const inside = async (file: string) => { try { const p = await realpath(file), r = relative(root, p); return r && !r.startsWith('..') && !/(?:^|\/)node_modules\//.test(r) ? p : null; } catch { return null; } };
  let listed: Promise<string[]> | null = null;
  const sources = () => (listed ??= glob(['**/*.{jsx,tsx,js,ts,mjs,mts}'], { cwd: root, absolute: true, ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.next/**', '**/.git/**', '**/*.d.ts'] }).catch(() => [] as string[]));
  const said = (e: LayoutEl) => `<${e.tag}> "${e.text}"`;
  const drawn = ask.drawn ?? [], asked = new Map(ask.els.map(e => [e.n, e]));
  // every element each stamped line draws, with its classes: what a class text also draws
  const byLine = new Map<string, { n: number; classes: Set<string>; text: string; shows: boolean }[]>();
  drawn.forEach((d, n) => { if (!d.at) return; (byLine.get(d.at) ?? byLine.set(d.at, []).get(d.at)!).push({ n, classes: new Set(d.cls.split(/\s+/).filter(Boolean)), text: d.text, shows: d.shows !== false }); });

  // where each line's classes are written
  const traces = new Map<string, { file: string; offset: number; trace: ClassTrace } | { why: string }>();
  for (const at of new Set(ask.els.map(e => e.at))) {
    const stamp = parseStamp(at);
    if (!stamp) { traces.set(at, { why: 'its stamp cannot be read' }); continue; }
    let file: string;
    try { file = stampedFile(root, stamp.source); } catch { traces.set(at, { why: `its stamp names ${stamp.source}, which is not in the project` }); continue; }
    const got = await read(file).catch(() => null);
    if (!got) { traces.set(at, { why: `${relative(root, file)} cannot be read` }); continue; }
    const offset = offsetOf(got.text, stamp.line, stamp.column - 1);
    const trace = offset < 0 || got.text[offset] !== '<' ? null : await traceClasses(file, got.text, offset, async f => { const p = await inside(f); return p ? (await read(p).catch(() => null))?.text ?? null : null; }, sources);
    traces.set(at, trace ? { file, offset, trace } : { why: `${relative(root, file)}:${stamp.line} is not the tag the page was drawn from (the file has changed since)` });
  }

  // a class text draws an element when the element has every class in it (or, for the tag's own text, always)
  const has = (l: ClassLeaf, classes: Set<string>) => l.classes.length > 0 && l.classes.every(c => classes.has(c));
  const takes = (n: number, op: LayoutOp) => asked.get(n)?.ops.some(o => opWords(o) === opWords(op)) ?? false;
  type Step = { leaf: ClassLeaf; op: LayoutOp } | { tag: string; op: LayoutOp };
  const groups = new Map<string, { leaf: ClassLeaf | null; at: string; ops: LayoutOp[]; els: LayoutEl[] }>();
  for (const e of ask.els) {
    const t = traces.get(e.at)!;
    if ('why' in t) { skipped.push({ piece: said(e), reason: t.why }); continue; }
    const mine = drawn[e.n] ? new Set(drawn[e.n]!.cls.split(/\s+/).filter(Boolean)) : new Set<string>(), line = (byLine.get(e.at) ?? []).filter(u => u.shows || asked.has(u.n));
    const steps: Step[] = []; let why: string | null = null;
    for (const op of e.ops) {
      const others = (l: ClassLeaf | null) => line.filter(u => (l === null || (l.placed ? drewIt(root, l, drawn[u.n]?.calls) : l.always || has(l, u.classes))) && !takes(u.n, op));
      if (op.kind === 'swap') {
        const found = leavesFor(root, t.trace, drawn[e.n]?.calls).filter(l => l.classes.includes(op.from) && (l.always || has(l, mine)));
        if (!found.length) { why = `${op.from} is not written in the code that draws it${t.trace.open.length ? `; it comes from ${t.trace.open.join(', ')}` : ''}`; break; }
        if (found.length > 1) { why = `${op.from} is written in ${found.length} places that draw it (${found.map(l => l.where).join('; ')})`; break; }
        const leaf = found[0]!, bad = leaf.shared ? [] : others(leaf);
        if (leaf.shared) { why = `${op.from} is written in ${leaf.where}, which other code uses too`; break; }
        if (bad.length) { why = `${op.from} is written in ${leaf.where}, which also draws "${bad[0]!.text}", which keeps its layout`; break; }
        steps.push({ leaf, op });
      } else {
        if (!t.trace.attr) {
          if (t.trace.open.length) { why = `it has no className of its own and takes ${t.trace.open.join(', ')}`; break; }
          const bad = others(null); if (bad.length) { why = `its line also draws "${bad[0]!.text}", which keeps its layout`; break; }
          steps.push({ tag: e.at, op }); continue;
        }
        // into the text every element of this line is drawn with: the tag's own first
        const fit = leavesFor(root, t.trace, drawn[e.n]?.calls).filter(l => l.always && !l.shared && !l.quasi || l.always && !l.shared && (!l.before || !l.after)).sort((a, b) => Number(b.where === "the tag's own classes") - Number(a.where === "the tag's own classes"));
        const good = fit.find(l => !others(l).length);
        // no text it always has (a className worked out by code, which gives this element no class here): on the tag
        // itself, beside what the code works out, when every element the tag draws takes it
        if (!good && !fit.length && !t.trace.open.some(o => /spread/.test(o))) {
          const bad = others(null);
          if (!bad.length) { steps.push({ tag: e.at, op }); continue; }
          why = emptyWhy(t.trace, parseStamp(e.at)!.line, `"${bad[0]!.text}"`); break;
        }
        if (!good) { why = fit.length ? `${op.to.join(' ')} would go into ${fit[0]!.where}, which also draws "${others(fit[0]!)[0]?.text}", which keeps its layout` : 'its classes are not written as text it always has'; break; }
        steps.push({ leaf: good, op });
      }
    }
    if (why) { skipped.push({ piece: said(e), reason: why }); continue; }
    for (const s of steps) {
      const key = 'leaf' in s ? `${s.leaf.file}:${s.leaf.start}` : `tag ${s.tag}`;
      const g = groups.get(key) ?? groups.set(key, { leaf: 'leaf' in s ? s.leaf : null, at: e.at, ops: [], els: [] }).get(key)!;
      if (!g.ops.some(o => opWords(o) === opWords(s.op))) g.ops.push(s.op);
      if (!g.els.includes(e)) g.els.push(e);
    }
  }

  // the edits: each text once, with every change asked of it
  const changed = new Map<string, { start: number; end: number; next: string }[]>();
  const place = (file: string, start: number, end: number, next: string) => { const list = changed.get(file) ?? []; if (list.some(x => x.start < end && start < x.end)) return false; list.push({ start, end, next }); changed.set(file, list); return true; };
  for (const g of groups.values()) {
    const piece = g.els.length > 1 ? `${said(g.els[0]!)} and ${g.els.length - 1} more` : said(g.els[0]!);
    if (g.leaf) {
      const l = g.leaf; let text = l.text, why: string | null = null;
      for (const op of g.ops) { const next = editText(text, op, l); if (typeof next !== 'string') { why = next.why; break; } text = next; }
      if (why) { skipped.push({ piece, reason: `${relative(root, l.file)}:${l.line}: ${why}` }); continue; }
      if (texts.get(l.file)?.text.slice(l.start, l.end) !== l.text) { skipped.push({ piece, reason: `${relative(root, l.file)}:${l.line} changed while it was read` }); continue; }
      if (text === l.text) continue;
      if (place(l.file, l.start, l.end, text)) edits.push({ file: relative(root, l.file), line: l.line, piece, change: `${g.ops.map(opWords).join(', ')}${l.where === "the tag's own classes" ? '' : ` (in ${l.where})`}` });
      else skipped.push({ piece, reason: `${relative(root, l.file)}:${l.line}: another change is written over the same text` });
    } else {
      const t = traces.get(g.at) as { file: string; offset: number; trace: ClassTrace }, got = texts.get(t.file)!, end = tagEnd(got.text, t.offset), line = parseStamp(g.at)!.line;
      const next = end < 0 ? { why: 'the tag cannot be read' } : addClass(got.text.slice(t.offset, end), g.ops.flatMap(o => o.to));
      if (typeof next !== 'string') { skipped.push({ piece, reason: `${relative(root, t.file)}:${line}: ${next.why}` }); continue; }
      if (place(t.file, t.offset, end, next)) edits.push({ file: relative(root, t.file), line, piece, change: g.ops.map(opWords).join(', ') });
    }
  }
  // A layout is written whole or not at all: its parts only work together (a picture moved beside the words and the
  // words left under it would overlap), so one part that cannot be written holds back the rest
  skipped.unshift(...(ask.skipped ?? []));
  if (skipped.length) return { words: ask.words ?? 'a layout', files: [], edits: [], skipped, held: edits.length };
  const files: LayoutFile[] = [];
  for (const [file, list] of changed) {
    const { text, hash } = texts.get(file)!;
    let after = text;
    for (const e of [...list].sort((a, b) => b.start - a.start)) after = after.slice(0, e.start) + e.next + after.slice(e.end);
    files.push({ file: relative(root, file), before: text, hash, after });
  }
  return { words: ask.words ?? 'a layout', files, edits, skipped };
}

/** The offset of a 1-based line and 0-based column, or -1. */
function offsetOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let n = 1; n < line; n++) { const next = text.indexOf('\n', offset); if (next < 0) return -1; offset = next + 1; }
  const end = text.indexOf('\n', offset);
  return column <= (end < 0 ? text.length : end) - offset ? offset + column : -1;
}
/** The end of the JSX opening tag at `start` (just past its `>`), or -1. */
function tagEnd(text: string, start: number): number {
  let depth = 0, quote: string | null = null;
  for (let i = start + 1; i < text.length; i++) {
    const c = text[i]!;
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return i + 1;
    else if (c === '<' && depth === 0) return -1;
  }
  return -1;
}
/** Class text with one change made in it: a class put in the place of another, or classes added at its end. A word
 *  glued to a `${…}` is part of a class and never touched. */
function editText(text: string, op: LayoutOp, leaf: ClassLeaf): string | { why: string } {
  const whole = [...text.matchAll(/\S+/g)].map(m => ({ s: m[0], at: m.index! })).filter(w => !(leaf.before && w.at === 0) && !(leaf.after && w.at + w.s.length === text.length));
  if (op.kind === 'add') {
    const put = op.to.filter(t => !whole.some(w => w.s === t)).join(' ');
    if (!put) return text;
    if (!(leaf.after && /\S$/.test(text))) return `${text}${text === '' ? (leaf.before ? ' ' : '') : /\s$/.test(text) ? '' : ' '}${put}${leaf.after ? ' ' : ''}`;
    if (!leaf.before) return `${put}${/^\s/.test(text) ? '' : ' '}${text}`;
    return { why: 'there is no place in its template to put a class' };
  }
  const found = whole.filter(w => w.s === op.from);
  if (found.length !== 1) return { why: found.length ? `${op.from} is written ${found.length} times there` : `${op.from} is not written there` };
  // (a class that stays among what takes its place stays where it is, and the rest go beside it)
  if (op.to.includes(op.from)) { const more = op.to.filter(t => !whole.some(x => x.s === t)); return more.length ? `${text}${/\s$/.test(text) || text === '' ? '' : ' '}${more.join(' ')}` : text; }
  const w = found[0]!, to = op.to.filter(t => !whole.some(x => x.s === t));
  if (to.length) return text.slice(0, w.at) + to.join(' ') + text.slice(w.at + w.s.length);
  let start = w.at, end = w.at + w.s.length;
  if (/\s/.test(text[end] ?? '')) end++; else if (/\s/.test(text[start - 1] ?? '')) start--;
  return text.slice(0, start) + text.slice(end);
}
/** The tag with classes added: to its className when that is text, or as a className of its own when it has none. */
function addClass(tag: string, to: string[]): string | { why: string } {
  const put = [...new Set(to)].filter(t => ![...tag.matchAll(token(t))].length);
  if (!put.length) return tag;
  const attr = /\sclassName\s*=\s*/.exec(tag);
  if (!attr) {
    if (/\{\s*\.\.\./.test(tag)) return { why: 'it has no className of its own and takes props spread into it' };
    const name = /^<[\w.:-]+/.exec(tag);
    return name ? `${name[0]} className="${put.join(' ')}"${tag.slice(name[0].length)}` : { why: 'the tag has no name to put a className after' };
  }
  // (reached only when every element the tag draws takes the class: beside what its code works out)
  return appendClasses(tag, put);
}

/** Each changed line before and after, then what was written and what was not, with why. */
export function describeLayoutWrite(plan: LayoutPlan): string {
  const out: string[] = [];
  for (const f of plan.files) {
    const a = f.before.split('\n'), b = f.after.split('\n');
    out.push(`--- a/${f.file}`, `+++ b/${f.file}`);
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push(`@@ ${i + 1} @@`, `-${a[i] ?? ''}`, `+${b[i] ?? ''}`);
  }
  const n = plan.edits.length;
  out.push(n ? `${n} ${n === 1 ? 'edit' : 'edits'} for "${plan.words}":` : `Nothing written for "${plan.words}"${plan.held ? `: ${plan.held} ${plan.held === 1 ? 'edit' : 'edits'} held back, since a layout is written whole or not at all` : ''}.`);
  for (const e of plan.edits) out.push(`  ${e.file}:${e.line}  ${e.piece}: ${e.change}`);
  if (plan.skipped.length) { out.push('', `Not written (${plan.skipped.length}):`); for (const s of plan.skipped) out.push(`  ${s.piece}: ${s.reason}`); }
  return `${out.join('\n')}\n`;
}

// The history `plumber fix --undo` reads (src/cli-apply.ts): the same file and entries, so a layout is taken back the
// way a fix is, whole or not at all, and only while nothing has changed the files since.
interface Kept { id: string; at: string; label: string; files: { file: string; before: string; hashAfter: string }[] }
const historyFile = (root: string) => join(cacheDirectory(root), 'applied.json');

/** Writes the plan as one transaction: every file must still hold what it was planned from, or none is written. */
export async function applyLayoutWrite(rootIn: string, plan: LayoutPlan): Promise<{ id: string; files: string[] }> {
  const root = await realpath(resolve(rootIn));
  if (!plan.files.length) return { id: '', files: [] };
  const tx = new Transaction(root), kept: Kept = { id: randomBytes(4).toString('hex'), at: new Date().toISOString(), label: `the layout "${plan.words}" from plumber shape (${plan.edits.length} ${plan.edits.length === 1 ? 'edit' : 'edits'})`, files: [] };
  await tx.run(async () => {
    for (const f of plan.files) {
      const written = await tx.write(resolve(root, f.file), { expectHash: f.hash, next: f.after });
      kept.files.push({ file: f.file, before: f.before, hashAfter: written.hash });
    }
  });
  ignoreCache(root);
  await mkdir(cacheDirectory(root), { recursive: true });
  let entries: Kept[] = [];
  try { entries = JSON.parse(await readFile(historyFile(root), 'utf8')) as Kept[]; } catch { /* the first */ }
  const file = historyFile(root), temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify([...entries, kept].slice(-20)));
  await rename(temp, file);
  return { id: kept.id, files: kept.files.map(f => f.file) };
}
