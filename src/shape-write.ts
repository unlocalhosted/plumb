/**
 * `plumber shape --write`: the tidier page written into the project's code (docs/briefs/shape-engine.md, section 21).
 *
 * The shape engine finds looks drawn once or twice that should be one of the page's own styles (a fold: roles.js),
 * of text and of boxes (a box fold changes only its fill, its outline's colour and its corners),
 * and for each changed property the rule or class that sets it now (overlay/src/shape/code.js). This module turns
 * that into edits of the files, and writes them only when asked:
 *
 *   readShapeWrite(browser, ask)   reads the page once more, in the page itself, for every piece of every fold and the
 *                                  piece drawn in the style it takes: the class or rule that sets each property on
 *                                  both, and the line of JSX each element is written at (its stamp, src/stamp.ts)
 *   planShapeWrite(root, reading)  the edits, and what is not written with the reason. Reads files; writes nothing.
 *   describeShapeWrite(plan)       a unified diff per file, then what was left and why
 *   applyShapeWrite(root, plan)    writes every file as one transaction, kept for `plumber undo <id>`
 *
 * A fold takes the code its target style is drawn with: the piece's class becomes the class the target piece uses
 * (`text-[12px]` → `text-[11px]`, `text-fg` → `text-draw`), a value handed down from a wrapper is set on the piece
 * itself with that class, and a stylesheet rule's value becomes the value the target's rule writes (`var(--…)` when
 * it is a token). Nothing is invented: every class and value written is one the page already draws with.
 *
 * An edit is written only where it is certain: the stamped line holds the class once, the class sets nothing else
 * the piece would lose, and the line draws nothing that is not a piece of the fold (a component used across the page
 * draws every use from one line). Anything else is "not written", with its reason.
 *
 * The role tokens (`plumber shape --system`) can go into the theme stylesheet too (`tokens: true`), in a `:root` block
 * that no utility reads: they describe the page, and nothing on screen changes when they are added.
 */
import { readFileSync } from 'node:fs';
import { mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser } from 'playwright';
import { cacheDirectory, ignoreCache } from './paths.js';
import { parseStamp, stampedFile } from './stamp.js';
import { readSource, Transaction } from './write/source-file.js';
import { addTokens } from './onboarding/write.js';
import { tailwindEntryCandidates } from './project.js';
import type { Token } from './onboarding/ladder.js';

// ── what the page says (overlay/src/shape/code.js, foldSources) ─────────────

/** Where a value comes from on one element (code.js `declaredBy`). */
export interface Written {
  selector?: string; sheet?: string; file?: string; value?: string; sets?: string[]; match?: string; cls?: string;
  at?: string | null; inline?: true;
  /** set when the value is handed down: the tag of the element round it that sets it */
  from?: string;
}
export interface PieceChange {
  property: string; from: string; to: string | null; written: Written | null;
  /** what else the rule that writes it draws on the page */
  reach: number;
  /** the value the piece has without its own class for this property, measured on the page */
  without?: string;
}
export interface FoldPiece { at: string | null; tag: string; text: string; line: number; others: number; changes: PieceChange[] }
export interface FoldCode {
  from: string; to: string; into: string; style: number; on: string;
  /** a fold of text, or of boxes (only their fill, outline colour and corners change) */
  kind?: 'text' | 'box';
  model: { at: string | null; tag: string; text: string; changes: { property: string; value: string; written: Written | null }[] } | null;
  pieces: FoldPiece[];
}
export interface ShapeWriteReading {
  address: string; folds: FoldCode[];
  /** the page's design system as `plumber shape --system` writes it */
  system?: string;
  /** the custom properties the page already defines on its root: a token of the same name is never written */
  defined?: string[];
  /** how many elements on the page each stamped line draws */
  lines?: Record<string, number>;
}

const shapeDir = fileURLToPath(new URL('../overlay/src/shape/', import.meta.url));

/** The page read for writing: one load, the reading and every fold's code from the page itself. */
export async function readShapeWrite(browser: Browser, ask: { address: string; width?: number; wait?: number; timeout?: number }): Promise<ShapeWriteReading> {
  const { address, width = 1440, wait = 1500, timeout = 60000 } = ask;
  const run = await import(new URL('../overlay/src/shape/run.js', import.meta.url).href) as { still: (page: unknown, hold: number) => Promise<void>; formatSystem: (reading: unknown) => string };
  // as `plumber shape` reads a page (run.js, shapeRun): its own scripts served to it, its policy set aside, read at rest
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, bypassCSP: true });
  try {
    await page.route('**/__shape__/*.js', route => {
      const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
      try { void route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: readFileSync(join(shapeDir, name)) }); } catch { void route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto(address, { waitUntil: 'load', timeout });
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await run.still(page, wait);
    const moving = () => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)).length).catch(() => 0);
    for (let k = 0; k < 40 && await moving(); k++) await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200);
    const got = await page.evaluate(`(async (site) => {
      const { survey } = await import('/__shape__/survey.js'), { foldSources } = await import('/__shape__/code.js');
      // boxes are folded too (roles.js): the box drawn in the style a box fold takes is found among the page's boxes
      const reading = survey(window, site), live = survey(window, site, { live: true }), folds = foldSources(window, { ...live, roleEls: [...(live.roleEls ?? []), ...(live.boxEls ?? [])] });
      const root = getComputedStyle(document.documentElement), defined = [];
      for (let k = 0; k < root.length; k++) if (root[k].startsWith('--')) defined.push(root[k]);
      const lines = {};
      for (const el of document.querySelectorAll('[data-plumb-source]')) if (el.getClientRects().length) { const at = el.getAttribute('data-plumb-source'); lines[at] = (lines[at] ?? 0) + 1; }
      return { reading, folds, defined, lines };
    })(${JSON.stringify(new URL(address).host)})`) as { reading: Record<string, unknown>; folds: FoldCode[]; defined: string[]; lines: Record<string, number> };
    let system: string | undefined;
    try { system = run.formatSystem({ ...got.reading, address }); } catch { /* the folds are written without the tokens */ }
    return { address, folds: got.folds, defined: got.defined, lines: got.lines, ...(system === undefined ? {} : { system }) };
  } finally { await page.close(); }
}

// ── the plan ────────────────────────────────────────────────────────────────

export interface ShapeEdit { file: string; line: number; fold: string; piece: string; change: string }
export interface ShapeSkip { fold: string; piece: string; reason: string }
export interface ShapeFile { file: string; before: string; hash: string; after: string; create?: true }
export interface ShapeWritePlan {
  /** relative to the project root */
  files: ShapeFile[];
  edits: ShapeEdit[];
  skipped: ShapeSkip[];
  /** the role tokens added to the theme stylesheet, when asked for */
  tokens: { file: string; added: string[] } | null;
  folds: number;
}

// The properties a style of text is made of: a class that sets only these restyles the text and nothing round it.
// (Tailwind 4 sets its own --tw- variables beside them, as `font-semibold` sets --tw-font-weight.)
const TEXT = /^(?:font(?:-.+)?|color|line-height|letter-spacing|text-transform|text-decoration(?:-.+)?|--tw-.+)$/;
// And the parts of a box a fold may change (roles.js): its fill, its outline's colour and its corners. A class that
// sets only these (`rounded-lg`, `bg-white`, `border-gray-200`) changes nothing else about the box; one that also sets
// a shadow, a width or a padding is not swapped.
const BOX = /^(?:background-color|border(?:-[a-z]+)*-(?:radius|color)|--tw-.+)$/;
const family = (property: string) => (BOX.test(property) && !property.startsWith('--') ? BOX : TEXT);
const real = (sets: readonly string[] = []) => sets.filter(p => !p.startsWith('--'));

type Op = { kind: 'swap'; from: string; to: string[] } | { kind: 'add'; to: string[] } | { kind: 'remove'; from: string };
interface Value { kind: 'value'; file: string; selector: string; property: string; value: string }
const opWords = (op: Op) => (op.kind === 'swap' ? `${op.from} → ${op.to.join(' ')}` : op.kind === 'add' ? `+ ${op.to.join(' ')}` : `- ${op.from}`);

/**
 * The edits that write the folds of one reading or of several pages. Reads the files; writes nothing. With several
 * pages, a line of JSX is changed only when every page that draws it asks for the same change there: a header drawn
 * on every page is not restyled because one page folds it.
 */
export async function planShapeWrite(rootIn: string, readings: ShapeWriteReading | ShapeWriteReading[], options: { tokens?: boolean } = {}): Promise<ShapeWritePlan> {
  const root = await realpath(resolve(rootIn)), pages = Array.isArray(readings) ? readings : [readings];
  const skipped: ShapeSkip[] = [], edits: ShapeEdit[] = [];
  const skip = (fold: string, piece: string, reason: string) => { if (!skipped.some(s => s.fold === fold && s.piece === piece && s.reason === reason)) skipped.push({ fold, piece, reason }); };
  const texts = new Map<string, { text: string; hash: string }>();
  const read = async (file: string) => {
    if (!texts.has(file)) { const got = await readSource(root, file); texts.set(file, { text: got.text, hash: got.hash }); }
    return texts.get(file)!;
  };
  // what each page asks of each stamped line: every change to one opening tag is made on that tag's text, so the
  // changes of several folds land as one edit
  const asks = pages.map(() => new Map<string, { ops: Op[]; fold: string; piece: string }>());
  const values: (Value & { fold: string; piece: string })[] = [];

  for (const [k, reading] of pages.entries()) {
    const where = pages.length > 1 ? ` on ${new URL(reading.address).pathname}` : '';
    for (const fold of reading.folds) {
      const name = `${fold.on}${where} into ${fold.into}${fold.style ? `, style ${fold.style + 1}` : ''}`;
      if (!fold.model) { skip(name, 'every piece', 'no piece drawn in the style it takes was found on the page'); continue; }
      const model = new Map(fold.model.changes.map(c => [c.property, c]));
      for (const piece of fold.pieces) {
        const said = `<${piece.tag}> "${piece.text}"`, ops: Op[] = [], own: Value[] = [];
        let why: string | null = null;
        for (const change of piece.changes) {
          const w = change.written, m = model.get(change.property)?.written ?? null, target = m?.cls ? [m.cls] : null;
          const prop = `${change.property} ${change.from} → ${change.to}`;
          // the class the style it takes is drawn with, and only text with it
          const takes = () => {
            if (!target) return `${prop}: the style it takes sets ${change.property} ${m?.inline ? 'on its own style attribute' : m ? `with ${m.selector}, a rule and not a class` : 'nowhere (the browser’s own)'}, so there is no class to give it`;
            const own = family(change.property), extra = real(m?.sets).filter(p => !own.test(p));
            return extra.length ? `${prop}: ${target[0]} also sets ${extra.join(', ')}, more than the ${own === BOX ? 'fill, outline colour and corners of its box' : 'look of its text'}` : null;
          };
          // what a class of the piece's sets besides this fold's properties, which would go with it
          const lost = (cls: string, sets: string[] | undefined, kept: string[]) => { const gone = real(sets).filter(p => !piece.changes.some(c => c.property === p) && !kept.includes(p)); return gone.length ? `${prop}: ${cls} also sets ${gone.join(', ')}${kept.length ? `, which ${target?.[0]} does not` : ''}; removing it would change that too` : null; };
          if (w?.inline) { why = `${prop}: set in its style attribute`; break; }
          if (!w || w.from) {
            // set on nothing in the piece's code: the piece takes the class itself, which wins over what is handed down
            const no = takes(); if (no) { why = no; break; }
            ops.push({ kind: 'add', to: target! });
          } else if (w.cls && !target && change.without === change.to) {
            // the style it takes has no class for it, and the piece's own class is all that keeps it from that value:
            // the class goes (measured on the page: without it, the piece has the value the style has)
            const no = lost(w.cls, w.sets, []); if (no) { why = no; break; }
            ops.push({ kind: 'remove', from: w.cls });
          } else if (w.cls) {
            const no = takes() ?? lost(w.cls, w.sets, real(m!.sets)); if (no) { why = no; break; }
            const same = ops.find((o): o is Extract<Op, { kind: 'swap' }> => o.kind === 'swap' && o.from === w.cls);
            if (same) { for (const t of target!) if (!same.to.includes(t)) same.to.push(t); } else ops.push({ kind: 'swap', from: w.cls, to: [...target!] });
          } else if (w.file && w.selector && w.match) {
            // a stylesheet rule: its value becomes the one the style it takes is written with
            const file = await inside(root, w.file);
            if (!file) { why = `${prop}: written by ${w.selector} in ${w.sheet}, which is not a file of this project`; break; }
            if (change.reach) { why = `${prop}: ${w.selector} also draws ${change.reach} ${change.reach === 1 ? 'thing' : 'things'} that ${change.reach === 1 ? 'is' : 'are'} not part of this fold`; break; }
            const value = m && !m.inline && m.value ? m.value : change.to;
            if (!value) { why = `${prop}: no value to write`; break; }
            own.push({ kind: 'value', file, selector: w.selector, property: change.property, value });
          } else { why = `${prop}: written by ${w.selector ?? 'a rule'}${w.sheet ? ` in ${w.sheet}` : ''}, whose file the page does not name`; break; }
        }
        if (why) { skip(name, said, why); continue; }
        if (ops.length) {
          const stamp = parseStamp(piece.at);
          if (!stamp) { skip(name, said, 'it carries no stamp, so the line of code that draws it is not known'); continue; }
          if (piece.others) { skip(name, said, `the line that draws it (${decodeURIComponent(stamp.source)}:${stamp.line}) also draws ${piece.others} ${piece.others === 1 ? 'thing' : 'things'} on the page that ${piece.others === 1 ? 'is' : 'are'} not part of this fold`); continue; }
          // pieces drawn by one line (a list) are one edit; two folds on one line add up
          const had = asks[k]!.get(piece.at!);
          if (had) { for (const op of ops) if (!had.ops.some(o => JSON.stringify(o) === JSON.stringify(op))) had.ops.push(op); }
          else asks[k]!.set(piece.at!, { ops, fold: name, piece: said });
        }
        for (const v of own) values.push({ ...v, fold: name, piece: said });
      }
    }
  }

  // each stamped line: what one page asks, when every page that draws it asks the same
  const lines = new Map<string, { ops: Op[]; fold: string; piece: string }>();
  for (const [k, ask] of asks.entries()) for (const [at, want] of ask) {
    if (lines.has(at)) continue;
    const mind = (ops: Op[]) => JSON.stringify(ops.map(opWords).sort());
    const other = pages.findIndex((p, j) => j !== k && (p.lines?.[at] ?? 0) > 0 && mind(asks[j]!.get(at)?.ops ?? []) !== mind(want.ops));
    if (other >= 0) { skip(want.fold, want.piece, `its line is drawn on ${new URL(pages[other]!.address).pathname} too, where ${asks[other]!.has(at) ? `it folds another way (${asks[other]!.get(at)!.ops.map(opWords).join(', ')})` : 'it is not part of a fold'}`); lines.set(at, { ops: [], fold: '', piece: '' }); continue; }
    lines.set(at, want);
  }

  // the tags: each change made on the tag's text, or the tag left whole when one cannot be
  const changed = new Map<string, { start: number; end: number; next: string }[]>();
  const place = (file: string, start: number, end: number, next: string) => { const list = changed.get(file) ?? []; if (list.some(e => e.start < end && start < e.end)) return false; list.push({ start, end, next }); changed.set(file, list); return true; };
  for (const [at, t] of lines) {
    if (!t.ops.length) continue;
    const stamp = parseStamp(at)!;
    let file: string;
    try { file = stampedFile(root, stamp.source); } catch { skip(t.fold, t.piece, `its stamp names ${stamp.source}, which is not in the project`); continue; }
    const got = await read(file).catch(() => null);
    if (!got) { skip(t.fold, t.piece, `${relative(root, file)} cannot be read`); continue; }
    // the stamp's column counts from 1, as the stamping host writes it (src/hosts/source-stamping.ts, sourceSite)
    const offset = offsetOf(got.text, stamp.line, stamp.column - 1), end = offset < 0 || got.text[offset] !== '<' ? -1 : tagEnd(got.text, offset);
    if (end < 0) { skip(t.fold, t.piece, `${relative(root, file)}:${stamp.line} is not the tag the page was drawn from (the file has changed since)`); continue; }
    let tag = got.text.slice(offset, end), why: string | null = null;
    for (const op of t.ops) {
      const next = op.kind === 'swap' ? swapClass(tag, op.from, op.to) : op.kind === 'add' ? addClasses(tag, op.to) : swapClass(tag, op.from, []);
      if (typeof next !== 'string') { why = next.why; break; }
      tag = next;
    }
    if (why) { skip(t.fold, t.piece, `${relative(root, file)}:${stamp.line}: ${why}`); continue; }
    if (place(file, offset, end, tag)) edits.push({ file: relative(root, file), line: stamp.line, fold: t.fold, piece: t.piece, change: t.ops.map(opWords).join(', ') });
  }
  for (const v of values) {
    const got = await read(v.file).catch(() => null);
    const at = got ? declarationIn(got.text, v.selector, v.property) : { why: 'the file cannot be read' };
    if ('why' in at) { skip(v.fold, v.piece, `${relative(root, v.file)}: ${at.why}`); continue; }
    const was = got!.text.slice(at.start, at.end);
    if (was === v.value) continue;
    if (place(v.file, at.start, at.end, v.value)) edits.push({ file: relative(root, v.file), line: got!.text.slice(0, at.start).split('\n').length, fold: v.fold, piece: v.piece, change: `${v.selector} { ${v.property}: ${was} → ${v.value} }` });
  }

  const files: ShapeFile[] = [];
  for (const [file, list] of changed) {
    const { text, hash } = texts.get(file)!;
    let after = text;
    for (const e of [...list].sort((a, b) => b.start - a.start)) after = after.slice(0, e.start) + e.next + after.slice(e.end);
    files.push({ file: relative(root, file), before: text, hash, after });
  }

  // the role tokens, into the theme stylesheet's :root
  let tokens: ShapeWritePlan['tokens'] = null;
  const system = pages.find(p => p.system)?.system, defined = new Set(pages.flatMap(p => p.defined ?? []));
  if (options.tokens && system) {
    const entries = await tailwindEntryCandidates(root).catch(() => [] as string[]);
    if (entries.length !== 1) skipped.push({ fold: 'the role tokens', piece: 'the theme', reason: entries.length ? `${entries.length} stylesheets import Tailwind; which one is the theme is not certain` : 'no stylesheet imports Tailwind, so there is no theme stylesheet to write to' });
    else {
      const file = relative(root, entries[0]!), held = files.find(f => f.file === file);
      const current = held ? { text: held.after, hash: held.hash } : await read(resolve(root, file));
      const list = systemTokens(system).filter(t => !defined.has(t.name) && !new RegExp(`(?:^|[\\s;{])${t.name}\\s*:`).test(current.text));
      if (list.length) {
        const { css, added } = addTokens(current.text, 'root', list);
        if (held) held.after = css; else files.push({ file, before: current.text, hash: current.hash, after: css });
        tokens = { file, added };
      }
    }
  }
  return { files, edits, skipped, tokens, folds: pages.reduce((n, p) => n + p.folds.length, 0) };
}

/** The tokens of a `plumber shape --system` sheet, each under the comment it is written with. */
function systemTokens(system: string): Token[] {
  const body = /:root\s*\{([\s\S]*)\}/.exec(system)?.[1] ?? '', out: Token[] = [];
  let section = 'read from the page by plumber shape';
  for (const line of body.split('\n')) {
    const head = /^\s*\/\*\s*([^*]+?)(?:[:.].*)?\*\/\s*$/.exec(line);
    if (head) { section = head[1]!.trim(); continue; }
    const m = /^\s*(--[\w-]+)\s*:\s*([^;]+);(?:\s*\/\*\s*(.*?)\s*\*\/)?/.exec(line);
    if (m && !/@@/.test(m[2]!)) out.push({ name: m[1]!, value: m[2]!.trim(), why: `plumber shape, ${section.toLowerCase()}` });
  }
  return out;
}

// ── the source text ─────────────────────────────────────────────────────────

/** The offset of a 1-based line and 0-based column, or -1 when the text has no such place. */
function offsetOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let n = 1; n < line; n++) { const next = text.indexOf('\n', offset); if (next < 0) return -1; offset = next + 1; }
  const end = text.indexOf('\n', offset);
  return column <= (end < 0 ? text.length : end) - offset ? offset + column : -1;
}

/** The end of the JSX opening tag that starts at `start` (just past its `>`), or -1. Braces and strings are skipped. */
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

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// a class inside class text: whole, between spaces or quotes
const token = (cls: string) => new RegExp(`(?<=^|[\\s"'\`])${escape(cls)}(?=$|[\\s"'\`])`, 'g');

/** The tag with one class put in the place of another; the class must be in the tag once. */
function swapClass(tag: string, from: string, to: string[]): string | { why: string } {
  const found = [...tag.matchAll(token(from))];
  if (found.length !== 1) return { why: found.length ? `${from} is written ${found.length} times in the tag` : `${from} is not written in the tag (it comes in from where the component is used, or from a variable)` };
  const have = to.filter(t => [...tag.matchAll(token(t))].length);
  const put = to.filter(t => !have.includes(t)).join(' ');
  const at = found[0]!.index!;
  if (put) return tag.slice(0, at) + put + tag.slice(at + from.length);
  // the new class is there already: the old one goes, with a space beside it
  let start = at, end = at + from.length;
  if (/\s/.test(tag[end] ?? '')) end++; else if (/\s/.test(tag[start - 1] ?? '')) start--;
  return tag.slice(0, start) + tag.slice(end);
}

/** The tag with classes added: to its className when that is text, or as a className of its own when it has none. */
function addClasses(tag: string, to: string[]): string | { why: string } {
  const put = [...new Set(to)].filter(t => ![...tag.matchAll(token(t))].length);
  if (!put.length) return tag;
  const attr = /\sclassName\s*=\s*/.exec(tag);
  if (!attr) {
    // with props spread into it, a className may come in from outside, and which wins depends on the order
    if (/\{\s*\.\.\./.test(tag)) return { why: 'it has no className of its own and takes props spread into it' };
    const name = /^<[\w.:-]+/.exec(tag);
    if (!name) return { why: 'the tag has no name to put a className after' };
    return `${name[0]} className="${put.join(' ')}"${tag.slice(name[0].length)}`;
  }
  const at = attr.index + attr[0].length, rest = tag.slice(at);
  // "a b", {'a b'}, {`a b`} (with nothing worked out inside), or cn/clsx/twMerge("a b", …): the first text
  const literal = /^(["'])([^"'\n]*)\1/.exec(rest) ?? /^\{\s*(["'`])((?:(?!\$\{)[^"'`])*)\1\s*\}/.exec(rest) ?? /^\{\s*(?:cn|clsx|cx|twMerge|classNames)\(\s*(["'`])((?:(?!\$\{)[^"'`])*)\1/.exec(rest);
  if (!literal) return { why: 'its className is worked out by an expression' };
  const close = at + literal[0].lastIndexOf(literal[1]!), current = literal[2]!;
  return tag.slice(0, close) + (current.trim() ? ` ${put.join(' ')}` : put.join(' ')) + tag.slice(close);
}

/** Where a rule's value for a property is written in a stylesheet: the rule found by its selector, once. */
function declarationIn(css: string, selector: string, property: string): { start: number; end: number } | { why: string } {
  const loose = selector.trim().split(/\s+/).map(escape).join('\\s+');
  const rules = [...css.matchAll(new RegExp(`(?:^|[}{;,\\s])${loose}\\s*\\{`, 'g'))];
  if (rules.length !== 1) return { why: rules.length ? `${selector} is written ${rules.length} times` : `${selector} is not written there as the page reads it (nested, or built by a tool)` };
  const open = rules[0]!.index! + rules[0]![0].length, close = css.indexOf('}', open);
  const body = css.slice(open, close < 0 ? css.length : close);
  const found = [...body.matchAll(new RegExp(`(?:^|[\\s;])${escape(property)}\\s*:\\s*([^;}]+?)\\s*(?=;|$)`, 'g'))];
  if (found.length !== 1) return { why: found.length ? `${selector} sets ${property} ${found.length} times` : `${selector} does not set ${property} itself (a shorthand does)` };
  const value = found[0]![1]!, start = open + found[0]!.index! + found[0]![0].lastIndexOf(value);
  return { start, end: start + value.length };
}

/** The path when it is a file of the project (not an installed package), else null. */
async function inside(root: string, file: string): Promise<string | null> {
  try {
    const path = await realpath(file), from = relative(root, path);
    return from && !from.startsWith('..') && !/(?:^|\/)node_modules\//.test(from) ? path : null;
  } catch { return null; }
}

// ── showing it, writing it, taking it back ──────────────────────────────────

/** A unified diff of each file, then what was written and what was not, with why. */
export function describeShapeWrite(plan: ShapeWritePlan): string {
  const out: string[] = [];
  for (const f of plan.files) out.push(unified(f.file, f.before, f.after));
  const n = plan.edits.length;
  out.push(n ? `${n} ${n === 1 ? 'edit' : 'edits'} from ${plan.folds} ${plan.folds === 1 ? 'fold' : 'folds'}:` : `Nothing to write from ${plan.folds} ${plan.folds === 1 ? 'fold' : 'folds'}.`);
  for (const e of plan.edits) out.push(`  ${e.file}:${e.line}  ${e.piece}: ${e.change}`);
  if (plan.tokens) out.push(`  ${plan.tokens.file}: ${plan.tokens.added.filter(l => /^\s*--/.test(l)).length} role tokens, in :root`);
  if (plan.skipped.length) { out.push('', `Not written (${plan.skipped.length}):`); for (const s of plan.skipped) out.push(`  ${s.piece}, ${s.fold}: ${s.reason}`); }
  return `${out.join('\n')}\n`;
}

function unified(file: string, before: string, after: string): string {
  const a = before.split('\n'), b = after.split('\n');
  // the edits change lines in place, so lines pair up one to one between the changed runs
  let head = 0; while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0; while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const lines: { t: ' ' | '-' | '+'; s: string; o: number; n: number }[] = [];
  const ma = a.slice(head, a.length - tail), mb = b.slice(head, b.length - tail);
  const dp = Array.from({ length: ma.length + 1 }, () => new Array<number>(mb.length + 1).fill(0));
  for (let x = ma.length - 1; x >= 0; x--) for (let y = mb.length - 1; y >= 0; y--) dp[x]![y] = ma[x] === mb[y] ? dp[x + 1]![y + 1]! + 1 : Math.max(dp[x + 1]![y]!, dp[x]![y + 1]!);
  for (let i = 0; i < head; i++) lines.push({ t: ' ', s: a[i]!, o: i, n: i });
  let x = 0, y = 0;
  while (x < ma.length || y < mb.length) {
    if (x < ma.length && y < mb.length && ma[x] === mb[y]) { lines.push({ t: ' ', s: ma[x]!, o: head + x, n: head + y }); x++; y++; }
    else if (x < ma.length && (y === mb.length || dp[x + 1]![y]! >= dp[x]![y + 1]!)) { lines.push({ t: '-', s: ma[x]!, o: head + x, n: head + y }); x++; }
    else { lines.push({ t: '+', s: mb[y]!, o: head + x, n: head + y }); y++; }
  }
  for (let i = 0; i < tail; i++) lines.push({ t: ' ', s: a[a.length - tail + i]!, o: a.length - tail + i, n: b.length - tail + i });
  const ctx = 3, idx = lines.flatMap((l, i) => (l.t === ' ' ? [] : [i]));
  let out = `--- a/${file}\n+++ b/${file}\n`;
  for (let k = 0; k < idx.length;) {
    let last = k; while (last + 1 < idx.length && idx[last + 1]! - idx[last]! <= ctx * 2) last++;
    const hunk = lines.slice(Math.max(0, idx[k]! - ctx), Math.min(lines.length, idx[last]! + ctx + 1));
    const olds = hunk.filter(l => l.t !== '+'), news = hunk.filter(l => l.t !== '-');
    out += `@@ -${(olds[0]?.o ?? hunk[0]!.o) + 1},${olds.length} +${(news[0]?.n ?? hunk[0]!.n) + 1},${news.length} @@\n${hunk.map(l => l.t + l.s).join('\n')}\n`;
    k = last + 1;
  }
  return out;
}

// The history `plumber undo` reads (src/cli-apply.ts): the same file and the same entries, so a shape write is taken
// back the way a fix is, whole or not at all, and only while nothing has changed the files since.
interface Kept { id: string; at: string; label: string; files: { file: string; before: string; hashAfter: string }[] }
const historyFile = (root: string) => join(cacheDirectory(root), 'applied.json');

/** Writes the plan as one transaction: every file must still hold what it was planned from, or none is written. */
export async function applyShapeWrite(rootIn: string, plan: ShapeWritePlan): Promise<{ id: string; files: string[] }> {
  const root = await realpath(resolve(rootIn));
  if (!plan.files.length) return { id: '', files: [] };
  const tx = new Transaction(root), kept: Kept = { id: randomBytes(4).toString('hex'), at: new Date().toISOString(), label: `the tidy from plumber shape (${plan.edits.length} ${plan.edits.length === 1 ? 'edit' : 'edits'})`, files: [] };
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
