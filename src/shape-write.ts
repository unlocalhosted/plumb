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
 * (`text-[12px]` → `text-[11px]`, `text-fg` → `text-draw`), and a stylesheet rule's value becomes the value the
 * target's rule writes (`var(--…)` when it is a token). A value handed down from a wrapper (a link's grey on the label
 * inside it) is changed on the wrapper when everything the wrapper hands it to asks the same change (the wrapper's
 * own words too), and otherwise set on the piece itself with that class, the edit saying why the wrapper was left.
 * Nothing is invented: every class and value written is one the page already draws with.
 *
 * A class is changed where it is written, which is not always on the tag: one line can draw several looks (a badge
 * whose colours come from `PRIORITY[level]`, a ternary, `cn(base, sizes[size])`, a cva variant, a constant imported
 * from another file, a prop passed where the component is used). src/shape-write-classes.ts follows the className to
 * every piece of class text that can reach the tag, and the edit goes into the one text the class comes from.
 *
 * An edit is written only where it is certain: the class is written once among the texts that draw the piece, the
 * class sets nothing else the piece would lose, and every element that text draws, on every page read, asks the same
 * change of it (a base shared by High, Medium and Low changes only if all three fold the same way; the Low entry alone
 * changes when only Low folds). An element that draws nothing a person can see (an empty span on a line of labels)
 * never stands in the way. Where one component is drawn at several places that pass it the same class text, an
 * element is matched to its place by where React says it was drawn (the element round the place, and which of the
 * alike places there), else by the words the place holds; when neither is certain, it is not written. A piece is
 * written whole or not at all. Anything else is "not written", with its reason.
 *
 * The role tokens (`plumber shape --system`) can go into the theme stylesheet too (`tokens: true`), in a `:root` block
 * that no utility reads: they describe the page, and nothing on screen changes when they are added.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser } from 'playwright';
import { glob } from 'tinyglobby';
import { cacheDirectory, ignoreCache } from './paths.js';
import { parseStamp, stampedFile } from './stamp.js';
import { readSource, Transaction } from './write/source-file.js';
import { addTokens } from './onboarding/write.js';
import { tailwindEntryCandidates } from './project.js';
import { traceClasses } from './shape-write-classes.js';
import { iconEdit } from './shape-icon-write.js';
import type { IconRow } from './shape-icon-write.js';
import { appendClasses, emptyWhy } from './shape-write-tag.js';
import { compress, declarationAt, sheetFile } from './shape-write-css.js';
import type { Declaration } from './shape-write-css.js';
import type { ClassLeaf, ClassTrace } from './shape-write-classes.js';
import type { Token } from './onboarding/ladder.js';

// ── what the page says (overlay/src/shape/code.js, foldSources) ─────────────

/** Where a value comes from on one element (code.js `declaredBy`). */
export interface Written {
  selector?: string; sheet?: string; file?: string; value?: string; sets?: string[]; match?: string; cls?: string;
  at?: string | null; inline?: true;
  /** where the rule stands among the page's rules, and its cascade layer: of two single-class rules in one layer that
   *  set one property, the later one wins */
  order?: number; layer?: string;
  /** set when the value is handed down: the tag of the element round it that sets it */
  from?: string;
  /** handed down: that element's place in the reading's `drawn`, the places of every element it hands the value to
   *  (itself too, when it has words of its own), and how many such elements carry no stamp */
  fromN?: number; reached?: number[]; unseen?: number;
}
export interface PieceChange {
  property: string; from: string; to: string | null; written: Written | null;
  /** what else the rule that writes it draws on the page */
  reach: number;
  /** the value the piece has without its own class for this property, measured on the page */
  without?: string;
  /** a class the page draws that sets the value the piece takes, and nothing else; with its place among the rules */
  alt?: { cls: string; order: number; layer?: string };
}
export interface FoldPiece {
  at: string | null; tag: string; text: string; line: number; others: number; changes: PieceChange[];
  /** its place in the reading's `drawn` */
  n?: number;
}
/** One element on the page that a stamped line draws: its classes as the browser has them (code.js `drawn`). */
export interface Drawn {
  at: string | null; cls: string; text: string;
  /** false when it draws nothing a person can see: no words, no box, no picture */
  shows?: boolean;
  /** for each component round it, nearest first: where that component is drawn (code.js `calls`) */
  calls?: { name: string; owner: string | null; parent?: string | null; index?: number; count?: number; slot?: number; item?: number; within?: { name: string; slot?: number; item?: number } }[];
}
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
  /** every stamped element on the page, in its order: what a piece of class text also draws is read from it */
  drawn?: Drawn[];
  /** labels off the line their list keeps, each with the icon that put it there (rows.js) */
  rows?: IconRow[];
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
      const { survey } = await import('/__shape__/survey.js'), { foldSources, drawn } = await import('/__shape__/code.js');
      // boxes are folded too (roles.js): the box drawn in the style a box fold takes is found among the page's boxes
      const reading = survey(window, site), live = survey(window, site, { live: true }), folds = foldSources(window, { ...live, roleEls: [...(live.roleEls ?? []), ...(live.boxEls ?? [])] });
      const root = getComputedStyle(document.documentElement), defined = [];
      for (let k = 0; k < root.length; k++) if (root[k].startsWith('--')) defined.push(root[k]);
      const lines = {};
      for (const el of document.querySelectorAll('[data-plumb-source]')) if (el.getClientRects().length) { const at = el.getAttribute('data-plumb-source'); lines[at] = (lines[at] ?? 0) + 1; }
      return { reading, folds, defined, lines, drawn: drawn(window) };
    })(${JSON.stringify(new URL(address).host)})`) as { reading: Record<string, unknown>; folds: FoldCode[]; defined: string[]; lines: Record<string, number>; drawn: Drawn[] };
    let system: string | undefined;
    try { system = run.formatSystem({ ...got.reading, address }); } catch { /* the folds are written without the tokens */ }
    return { address, folds: got.folds, defined: got.defined, lines: got.lines, drawn: got.drawn, rows: (got.reading.rows as IconRow[] | undefined) ?? [], ...(system === undefined ? {} : { system }) };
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
// a CSS module's class (`._label_1ak02_7`): its name is made by the build, never written in the code, so its rule is
// changed where the module writes it, as any stylesheet rule is
const moduled = (w: Written) => Boolean(w.file && /\.module\.(?:css|scss|sass|less)(?:\?|$)/.test(w.file));

/** A value handed down from an element round the piece: that element, and what its class reaches, or why it is left. */
type Handed = { tag: string; why: string } | { tag: string; n: number; from: string; reached: number[]; unseen: number; sets: string[]; keep: string[]; property: string };
// `wins`: of a swap, whether the class it takes wins over the class it replaces on the page (a later rule in the same
// layer), so it can be written beside it where the class it replaces cannot be taken out. `over`: of an add, the class
// it is written to win over
type Op = { kind: 'swap'; from: string; to: string[]; wins?: boolean } | { kind: 'add'; to: string[]; handed?: Handed; over?: string } | { kind: 'remove'; from: string; alt?: string; wins?: boolean };
// the properties a child takes from the element round it
const INHERITED = /^(?:color|font-(?:size|weight|family|style)|line-height|letter-spacing|text-transform)$/;
interface Value { kind: 'value'; file: string; selector: string; property: string; value: string }
/** What one page asks of one element it draws, and the element as the page draws it. */
interface Ask { ops: Op[]; fold: string; piece: string }
interface El { k: number; n: number; at: string; classes: Set<string>; text: string; shows: boolean; calls?: Drawn['calls']; ask?: Ask }
const opWords = (op: Op) => (op.kind === 'swap' ? `${op.from} → ${op.to.join(' ')}` : op.kind === 'add' ? `+ ${op.to.join(' ')}${op.over ? ` over ${op.over}` : ''}` : `- ${op.from}`);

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
  // what each page asks of each element it draws (by its place in `drawn`): the changes of several folds to one
  // element add up, and are then written in the class text each class comes from
  const asks = pages.map(() => new Map<number, Ask>());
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
            // set on nothing in the piece's code: the piece takes the class itself, which wins over what is handed down,
            // unless the element round it can change instead (decided once every piece of the page is known)
            const no = takes(); if (no) { why = no; break; }
            const tag = w?.from ?? '', handed: Handed | undefined = !w?.from ? undefined
              : !INHERITED.test(change.property) ? undefined
              : !w.cls ? { tag, why: `the ${tag} round it sets ${change.property} ${w.inline ? 'in its style attribute' : `with ${w.selector ?? 'a rule'}, not a class of its own`}` }
              : w.fromN === undefined ? { tag, why: `the ${tag} round it carries no stamp, so the line that draws it is not known` }
              : !w.reached ? { tag, why: `the ${tag} round it holds too much to tell what else it hands ${change.property} to` }
              : { tag, n: w.fromN, from: w.cls, reached: w.reached, unseen: w.unseen ?? 0, sets: w.sets ?? [], keep: real(m?.sets), property: change.property };
            ops.push({ kind: 'add', to: target!, ...(handed ? { handed } : {}) });
          } else if (w.cls && !moduled(w) && !target && change.without === change.to) {
            // the style it takes has no class for it, and the piece's own class is all that keeps it from that value:
            // the class goes (measured on the page: without it, the piece has the value the style has)
            const no = lost(w.cls, w.sets, []); if (no) { why = no; break; }
            // (and the class the page draws for that value, which can go beside it where it cannot be taken out)
            const alt = change.alt, wins = Boolean(alt && w.order !== undefined && (alt.layer ?? '') === (w.layer ?? '') && alt.order > w.order && w.match === w.selector);
            ops.push({ kind: 'remove', from: w.cls, ...(alt ? { alt: alt.cls, wins } : {}) });
          } else if (w.cls && !moduled(w)) {
            const no = takes() ?? lost(w.cls, w.sets, real(m!.sets)); if (no) { why = no; break; }
            // the class it takes wins over this one where both are single-class rules of one layer and it comes later
            const wins = Boolean(m && m.order !== undefined && w.order !== undefined && (m.layer ?? '') === (w.layer ?? '') && m.order > w.order && m.match === m.selector && w.match === w.selector);
            const same = ops.find((o): o is Extract<Op, { kind: 'swap' }> => o.kind === 'swap' && o.from === w.cls);
            if (same) { for (const t of target!) if (!same.to.includes(t)) same.to.push(t); same.wins = Boolean(same.wins && wins); } else ops.push({ kind: 'swap', from: w.cls, to: [...target!], wins });
          } else if (w.file && w.selector && w.match) {
            // a stylesheet rule: its value becomes the one the style it takes is written with
            // (the file as the dev server names it: a path, or a URL's path in the project)
            const file = await sheetFile(root, w.file);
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
          if (piece.n === undefined || !reading.drawn?.[piece.n] || reading.drawn[piece.n]!.at !== piece.at) { skip(name, said, 'it is not among what the page was read to draw (read the page again)'); continue; }
          // two folds on one element add up
          const had = asks[k]!.get(piece.n);
          if (had) { for (const op of ops) if (!had.ops.some(o => opWords(o) === opWords(op))) had.ops.push(op); }
          else asks[k]!.set(piece.n, { ops, fold: name, piece: said });
        }
        for (const v of own) values.push({ ...v, fold: name, piece: said });
      }
    }
  }

  // Each element asked to change, and every element the page draws: a class is changed in the text it is written in
  // (the tag's own, one entry of a lookup, one side of a ternary, a cva variant), and only when every element that
  // text draws, on every page read, asks the same change of it. A text that also draws something that does not fold,
  // or folds another way, is left, and so is every change of an element one of whose changes cannot be written.
  //
  // A value handed down from an element round the pieces moves to that element first, when everything it hands the
  // value to asks the same change: the pieces' added classes become one change of the wrapper's class. When the
  // wrapper's change is then not written (its class text draws something else), the pieces take the class again.
  const notes = new Map<string, string>(), lifts = liftHanded(pages, asks, notes);
  let els: El[][] = [], everyEl: El[] = [], byLine = new Map<string, El[]>(), asked: (El & { ask: Ask })[] = [];
  const build = () => {
    els = pages.map((p, k) => (p.drawn ?? []).map((d, n): El => ({ k, n, at: d.at ?? '', classes: new Set(d.cls.split(/\s+/).filter(Boolean)), text: d.text, shows: d.shows !== false, ...(d.calls ? { calls: d.calls } : {}), ...(asks[k]!.has(n) ? { ask: asks[k]!.get(n)! } : {}) })));
    everyEl = els.flat(); byLine = new Map();
    for (const e of everyEl) if (e.at) (byLine.get(e.at) ?? byLine.set(e.at, []).get(e.at)!).push(e);
    asked = everyEl.filter((e): e is El & { ask: Ask } => Boolean(e.ask));
  };
  const path = (k: number) => new URL(pages[k]!.address).pathname;
  const rel = (file: string) => relative(root, file);

  // the class text that can reach each line asked of, followed from its tag (and, for a prop, from every place in the
  // project that passes it)
  let listed: Promise<string[]> | null = null;
  const sources = () => (listed ??= glob(['**/*.{jsx,tsx,js,ts,mjs,mts}'], { cwd: root, absolute: true, ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.next/**', '**/.git/**', '**/*.d.ts'] }).catch(() => [] as string[]));
  const traces = new Map<string, { file: string; offset: number; trace: ClassTrace } | { why: string }>();
  const traceLines = async () => { for (const at of new Set(asked.map(e => e.at))) {
    if (traces.has(at)) continue;
    const stamp = parseStamp(at)!;
    let file: string;
    try { file = stampedFile(root, stamp.source); } catch { traces.set(at, { why: `its stamp names ${stamp.source}, which is not in the project` }); continue; }
    const got = await read(file).catch(() => null);
    if (!got) { traces.set(at, { why: `${rel(file)} cannot be read` }); continue; }
    // the stamp's column counts from 1, as the stamping host writes it (src/hosts/source-stamping.ts, sourceSite)
    const offset = offsetOf(got.text, stamp.line, stamp.column - 1);
    const trace = offset < 0 || got.text[offset] !== '<' ? null : await traceClasses(file, got.text, offset, async (f) => { const path = await inside(root, f); return path ? (await read(path).catch(() => null))?.text ?? null : null; }, sources);
    traces.set(at, trace ? { file, offset, trace } : { why: `${rel(file)}:${stamp.line} is not the tag the page was drawn from (the file has changed since)` });
  } };
  // what a piece of class text draws: a text only this tag reaches draws its line's elements (every one when nothing
  // chooses it, else those that have its classes); a text other code can reach draws whatever has its classes
  // Text passed in as a prop draws the elements that have its classes; when several places pass text an element has
  // (two nav links both given tone="text-gray-500"), the place whose source holds the element's words is the one
  const has = (l: ClassLeaf, e: El) => l.classes.length > 0 && l.classes.every(c => e.classes.has(c));
  // the place an element was drawn from, as React tells it: the same component, owner, element round it and position
  const realPaths = new Map<string, string>();
  const realFile = (f: string) => { if (!realPaths.has(f)) { let r = f; try { r = realpathSync(f); } catch { /* as named */ } realPaths.set(f, r); } return realPaths.get(f)!; };
  // a child slot of the code against the page's: a list's items share its slot (or, as the only child, are the
  // children themselves); anything else is its slot alone
  const slotted = (c: { slot?: number; list?: boolean; only?: boolean }, p: { slot?: number; item?: number }) => (c.list ? (c.only ? p.item === undefined : p.item !== undefined && p.slot === c.slot) : p.item === undefined && p.slot === c.slot);
  const placed = (l: ClassLeaf, e: El): boolean => {
    const c = l.call, q = c ? e.calls?.find(x => x.name === c.name) : undefined;
    // by the child slot React's record gives, which holds for a place in a list or held by another component's tag
    const bySlot = Boolean(c && q && c.slot !== undefined && q.slot !== undefined && q.parent !== undefined);
    if (bySlot && (!slotted(c!, q!) || Boolean(c!.within) !== Boolean(q!.within) || (c!.within && (c!.within.name !== q!.within!.name || !slotted(c!.within, q!.within!))))) return false;
    const p = bySlot ? q : c?.certain ? q : undefined;
    if (!c || !p || p.parent === undefined || (p.owner ?? null) !== c.owner) return false;
    if (!bySlot && (p.index === undefined || p.index !== c.index || p.count !== c.count)) return false;
    if (p.parent === null) return c.line === 0;
    const s = parseStamp(p.parent);
    if (!s || s.line !== c.line || s.column !== c.column) return false;
    try { return realFile(stampedFile(root, s.source)) === realFile(c.file); } catch { return false; }
  };
  const uses = (l: ClassLeaf, at: string, e: El): boolean => {
    if (l.always && e.at === at) return true;
    if (!has(l, e)) return false;
    if (!l.group) return true;
    const t = traces.get(at), rivals = t && !('why' in t) ? t.trace.leaves.filter(x => x.group === l.group && has(x, e)) : [l];
    if (rivals.length < 2) return true;
    // several places pass text this element has: the one React says drew it, else the one whose words it shows
    const at1 = rivals.filter(x => placed(x, e));
    if (at1.length === 1) return at1[0] === l;
    const words = e.text.match(/[\p{L}]{3,}/gu) ?? [], score = (x: ClassLeaf) => words.filter(w => x.site!.includes(w)).length, best = Math.max(...rivals.map(score));
    return best === 0 || score(l) === best;
  };
  // an element that draws nothing a person can see never stands in the way of a change
  const counts = (u: El) => u.shows || Boolean(u.ask);
  const users = (l: ClassLeaf, at: string) => (l.shared ? everyEl : byLine.get(at) ?? []).filter(e => counts(e) && uses(l, at, e));
  const refused = new Map<El, string>();
  const takes = (u: El, op: Op) => Boolean(u.ask && !refused.has(u) && u.ask.ops.some(o => opWords(o) === opWords(op)));
  // what else a text draws, said by the one that says most: one that does not fold, then one folding another way
  const others = (bad: El[]) => {
    const rank = (u: El) => (!u.ask ? 0 : refused.has(u) ? 2 : 1), u = [...bad].sort((a, b) => rank(a) - rank(b))[0]!;
    const on = pages.length > 1 ? ` on ${path(u.k)}` : '', more = bad.length > 1 ? ` (and ${bad.length - 1} more)` : '';
    const how = rank(u) === 1 ? `which folds another way (${u.ask!.ops.map(opWords).join(', ')})` : rank(u) === 2 ? 'whose own change is not written' : 'which is not part of a fold';
    return `${u.text ? `"${u.text}"` : 'an element with no text'}${on}, ${how}${more}`;
  };
  type Step = { leaf: ClassLeaf; op: Op } | { tag: string; op: Op };
  const resolveOp = (e: El & { ask: Ask }, op: Op): Step | { why: string } => {
    const t = traces.get(e.at)!;
    if ('why' in t) return t;
    const { trace } = t, line = (byLine.get(e.at) ?? []).filter(counts);
    if (op.kind === 'add') {
      // a tag with no className takes one, when every element it draws asks it
      if (!trace.attr) {
        if (trace.open.length) return { why: `it has no className of its own and takes ${trace.open.join(', ')}` };
        const bad = line.filter(u => !takes(u, op));
        return bad.length ? { why: `the line that draws it (${rel(t.file)}:${parseStamp(e.at)!.line}) also draws ${others(bad)}` } : { tag: e.at, op };
      }
      // the class goes into a text this element is drawn with, every element of which asks it; the text that draws the most
      const fit = trace.leaves.filter(l => l.classes.length && uses(l, e.at, e)).map(l => ({ l, us: users(l, e.at) }));
      const good = fit.filter(f => f.us.every(u => takes(u, op))).sort((a, b) => b.us.length - a.us.length || Number(b.l.always) - Number(a.l.always))[0];
      if (good) return { leaf: good.l, op };
      // a className worked out by code that gives this element no class here (a function returning ''): on the tag
      // itself, beside what the code works out, when every element the tag draws takes it
      if (!fit.length && !trace.open.some(o => /spread/.test(o))) {
        const bad = line.filter(u => u !== e && !takes(u, op));
        return bad.length ? { why: emptyWhy(trace, parseStamp(e.at)!.line, others(bad)) } : { tag: e.at, op };
      }
      const near = fit.sort((a, b) => Number(b.l.always) - Number(a.l.always))[0];
      const maybe = [...new Set(trace.leaves.filter(l => !l.always).map(l => l.where))];
      return { why: near ? `${op.to.join(' ')} would go into ${near.l.where} (${rel(near.l.file)}:${near.l.line}), which also draws ${others(near.us.filter(u => !takes(u, op)))}`
        : maybe.length ? `none of the texts its classes can come from is certain to be the one drawn on it (${maybe.join('; ')})${trace.open.length ? `, and some come from ${trace.open.join(', ')}` : ''}`
        : `its classes are not written as text in the code that draws it${trace.open.length ? ` (they come from ${trace.open.join(', ')})` : ''}` };
    }
    const from = op.from;
    const found = trace.leaves.filter(l => l.classes.includes(from) && uses(l, e.at, e));
    if (!found.length) return { why: `${from} is not written in the code that draws it${trace.open.length ? `; it comes from ${trace.open.join(', ')}` : ''}` };
    if (found.length > 1 && found.every(l => l.group)) return { why: `${from} is passed in at ${found.length} places, and which of them drew this element cannot be told: its words are not written at any of them, and the page does not say which place it was drawn at (${found.map(l => l.where).join('; ')})` };
    if (found.length > 1 || found[0]!.classes.filter(c => c === from).length > 1) return { why: `${from} is written in ${found.length > 1 ? `${found.length} places that draw it (${found.map(l => l.where).join('; ')})` : `${found[0]!.where} twice`}` };
    const leaf = found[0]!, bad = users(leaf, e.at).filter(u => u !== e && !takes(u, op));
    if (!bad.length) return { leaf, op };
    // A base shared by entries that fold differently (a badge's size in the base High, Medium and Low share, and only
    // Low folds): the base is left, and the class it takes goes into the entry that draws only what folds, where it
    // wins over the base's: later in the joiner that resolves conflicts (twMerge, a cn made with it), or later in the
    // stylesheet, as the page measured it
    const said = `${from} is written in ${leaf.where} (${rel(leaf.file)}:${leaf.line}), which also draws ${others(bad)}`;
    const to = op.kind === 'swap' ? op.to : op.kind === 'remove' && op.alt ? [op.alt] : [];
    if (!to.length) return { why: op.kind === 'remove' ? `${said}, and no class your page draws sets the value it takes, to put beside it` : said };
    const entries = trace.leaves.filter(l => l !== leaf && !l.always && l.classes.length && !l.classes.includes(from) && uses(l, e.at, e)).map(l => ({ l, us: users(l, e.at) })).filter(x => x.us.every(u => u === e || takes(u, op)) && !x.us.some(u => bad.includes(u)));
    if (!entries.length) return { why: said };
    const merged = (l: ClassLeaf) => Boolean(l.join && leaf.join && l.join.call === leaf.join.call && l.join.merges && l.join.arg > leaf.join.arg);
    const best = entries.sort((a, b) => b.us.length - a.us.length)[0]!;
    if (!op.wins && !merged(best.l)) return { why: `${said}; ${to.join(' ')} would go into ${best.l.where} (${rel(best.l.file)}:${best.l.line}) beside it, but ${from} comes later in your stylesheet and would still win` };
    return { leaf: best.l, op: { kind: 'add', to, over: from } };
  };
  // an element whose change cannot be written leaves the text it shares with others too: until nothing more is refused
  const steps = new Map<El, Step[]>();
  for (;;) {
    build(); await traceLines(); refused.clear();
    for (let again = true; again;) {
      again = false; steps.clear();
      for (const e of asked) {
        if (refused.has(e)) continue;
        const list: Step[] = [];
        for (const op of e.ask.ops) {
          const got = resolveOp(e, op);
          if ('why' in got) { refused.set(e, got.why); again = true; break; }
          list.push(got);
        }
        if (!refused.has(e)) steps.set(e, list);
      }
    }
    // a wrapper whose change is not written, or a piece it serves that is not written whole: the pieces take the
    // class themselves again, and the reason goes with their edit
    const back = lifts.filter(l => { const w = els[l.k]![l.wrapper]!, why = refused.get(w); if (why) l.why = `the ${l.tag} round it is not changed: ${why}`; else { const p = l.pieces.find(x => refused.has(els[l.k]![x.n]!)); if (p) l.why = `the ${l.tag} round it would change "${els[l.k]![p.n]!.text}" too, whose own change is not written`; } return Boolean(why) || l.pieces.some(x => refused.has(els[l.k]![x.n]!)); });
    if (!back.length) break;
    for (const l of back) { unlift(l, asks); lifts.splice(lifts.indexOf(l), 1); for (const x of l.pieces) notes.set(`${l.k}:${x.n}`, l.why!); }
  }
  // each refused element's reason, said once more as things finally stand, so alike elements are said alike
  for (const e of refused.keys()) {
    let why = refused.get(e)!;
    for (const op of e.ask!.ops) { const got = resolveOp(e as El & { ask: Ask }, op); if ('why' in got) { why = got.why; break; } }
    const t = traces.get(e.at), stamp = parseStamp(e.at)!, note = notes.get(`${e.k}:${e.n}`);
    if (note && e.ask!.ops.some(o => o.kind === 'add')) why += `; and not on the element round it: ${note}`;
    skip(e.ask!.fold, e.ask!.piece, t && !('why' in t) && !why.includes(`${rel(t.file)}:`) ? `${rel(t.file)}:${stamp.line}: ${why}` : why);
  }

  // the edits: each text once, with every change asked of it
  const changed = new Map<string, { start: number; end: number; next: string }[]>();
  const place = (file: string, start: number, end: number, next: string) => { const list = changed.get(file) ?? []; if (list.some(x => x.start < end && start < x.end)) return false; list.push({ start, end, next }); changed.set(file, list); return true; };
  const groups = new Map<string, { leaf: ClassLeaf | null; at: string; ops: Op[]; els: (El & { ask: Ask })[] }>();
  for (const [e, list] of steps) for (const step of list) {
    const key = 'leaf' in step ? `${step.leaf.file}:${step.leaf.start}` : `tag ${step.tag}`;
    const g = groups.get(key) ?? groups.set(key, { leaf: 'leaf' in step ? step.leaf : null, at: e.at, ops: [], els: [] }).get(key)!;
    if (!g.ops.some(o => opWords(o) === opWords(step.op))) g.ops.push(step.op);
    if (!g.els.includes(e as El & { ask: Ask })) g.els.push(e as El & { ask: Ask });
  }
  for (const g of groups.values()) {
    const first = g.els[0]!, piece = g.els.length > 1 ? `${first.ask.piece} and ${g.els.length - 1} more` : first.ask.piece;
    // a class added on a piece whose value is handed down: why the element round it was left
    const note = g.ops.some(o => o.kind === 'add') ? g.els.map(e => notes.get(`${e.k}:${e.n}`)).find(Boolean) : undefined, said = note ? `; kept on the piece: ${note}` : '';
    if (g.leaf) {
      const l = g.leaf, all = users(l, g.at);
      let text = l.text, why: string | null = null;
      for (const op of g.ops) { const next = editText(text, op, l, all); if (typeof next !== 'string') { why = next.why; break; } text = next; }
      const file = l.file;
      if (why) { skip(first.ask.fold, piece, `${rel(file)}:${l.line}: ${why}`); continue; }
      if (!texts.has(file) || texts.get(file)!.text.slice(l.start, l.end) !== l.text) { skip(first.ask.fold, piece, `${rel(file)}:${l.line} changed while it was read`); continue; }
      if (place(file, l.start, l.end, text)) edits.push({ file: rel(file), line: l.line, fold: first.ask.fold, piece, change: `${g.ops.map(opWords).join(', ')}${l.where === "the tag's own classes" ? '' : ` (in ${l.where})`}${said}` });
      else skip(first.ask.fold, piece, `${rel(file)}:${l.line}: another change is written over the same text`);
    } else {
      const t = traces.get(g.at) as { file: string; offset: number; trace: ClassTrace }, got = texts.get(t.file)!, end = tagEnd(got.text, t.offset), stamp = parseStamp(g.at)!;
      const next = end < 0 ? { why: 'the tag cannot be read' } : addClasses(got.text.slice(t.offset, end), g.ops.flatMap(o => (o.kind === 'add' ? o.to : [])));
      if (typeof next !== 'string') { skip(first.ask.fold, piece, `${rel(t.file)}:${stamp.line}: ${next.why}`); continue; }
      if (place(t.file, t.offset, end, next)) edits.push({ file: rel(t.file), line: stamp.line, fold: first.ask.fold, piece, change: `${g.ops.map(opWords).join(', ')}${said}` });
    }
  }
  // a rule's values, where the stylesheet writes them (a plain stylesheet, a CSS module): the property itself, or its
  // side of the shorthand that sets it, the shorthand written once with every side asked of it
  const shorts = new Map<string, { file: string; at: Declaration; sides: Map<number, string>; v: typeof values[number] }>();
  for (const v of values) {
    const got = await read(v.file).catch(() => null);
    const at = got ? declarationAt(got.text, v.selector, v.property) : { why: 'the file cannot be read' };
    if ('why' in at) { skip(v.fold, v.piece, `${relative(root, v.file)}: ${at.why}`); continue; }
    if (at.shorthand) {
      const key = `${v.file}:${at.start}`, s = shorts.get(key) ?? shorts.set(key, { file: v.file, at, sides: new Map(), v }).get(key)!;
      if (s.sides.has(at.shorthand.index) && s.sides.get(at.shorthand.index) !== v.value) { skip(v.fold, v.piece, `${relative(root, v.file)}:${at.line}: two folds ask ${v.property} of ${at.selector} different values`); continue; }
      s.sides.set(at.shorthand.index, v.value); continue;
    }
    const was = got!.text.slice(at.start, at.end);
    if (was === v.value) continue;
    if (place(v.file, at.start, at.end, v.value)) edits.push({ file: relative(root, v.file), line: got!.text.slice(0, at.start).split('\n').length, fold: v.fold, piece: v.piece, change: `${at.selector} { ${v.property}: ${was} → ${v.value} }` });
  }
  for (const s of shorts.values()) {
    const sides = [...s.at.shorthand!.values];
    for (const [k, value] of s.sides) sides[k] = value;
    const next = compress(sides);
    if (next === s.at.value) continue;
    if (place(s.file, s.at.start, s.at.end, next)) edits.push({ file: relative(root, s.file), line: s.at.line, fold: s.v.fold, piece: s.v.piece, change: `${s.at.selector} { ${s.at.shorthand!.name}: ${s.at.value} → ${next} }` });
  }

  const files: ShapeFile[] = [];
  for (const [file, list] of changed) {
    const { text, hash } = texts.get(file)!;
    let after = text;
    for (const e of [...list].sort((a, b) => b.start - a.start)) after = after.slice(0, e.start) + e.next + after.slice(e.end);
    files.push({ file: relative(root, file), before: text, hash, after });
  }

  // An icon of another size than the ones it is listed with: the setting of its own tag, found in the code as the
  // edits above leave it, so both can change one file
  const odd = new Map(pages.flatMap(p => p.rows ?? []).filter(r => r.icon).map(r => [`${r.what}|${r.icon!.from}|${r.icon!.to}`, r]));
  for (const row of odd.values()) {
    const fold = 'icons of one list', piece = `the icon of "${row.what}"`;
    const all: { file: string; text: string }[] = [];
    for (const path of await sources()) { const name = relative(root, path), held = files.find(f => f.file === name), text = held?.after ?? (await read(path).catch(() => null))?.text; if (text !== undefined) all.push({ file: name, text }); }
    const got = iconEdit(row, all);
    if ('why' in got) { skip(fold, piece, got.why); continue; }
    const held = files.find(f => f.file === got.file), text = all.find(f => f.file === got.file)!.text, after = [...got.parts].sort((x, y) => y.start - x.start).reduce((s, e) => s.slice(0, e.start) + e.next + s.slice(e.end), text);
    if (held) held.after = after; else files.push({ file: got.file, before: text, hash: (await read(resolve(root, got.file))).hash, after });
    edits.push({ file: got.file, line: got.line, fold, piece, change: got.change });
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

/** A value handed down, moved to the element round the pieces: what it took from each piece, to give back. */
interface Lift { k: number; wrapper: number; tag: string; swap: Op; pieces: { n: number; op: Op; ask: Ask }[]; created: boolean; added: boolean; why?: string }

/**
 * The pieces whose value is handed down by one element round them, grouped by that element and the change: when
 * everything the element hands the value to asks that change (its own words too, and nothing without a stamp), and its
 * class sets nothing else the change would lose, the element's class changes instead of each piece taking a class.
 * Otherwise each piece is noted with why.
 */
function liftHanded(pages: ShapeWriteReading[], asks: Map<number, Ask>[], notes: Map<string, string>): Lift[] {
  const out: Lift[] = [];
  for (const [k, map] of asks.entries()) {
    const drawnK = pages[k]!.drawn ?? [];
    const words = (r: number) => (drawnK[r]?.text ? `"${drawnK[r]!.text}"` : 'an element with no text');
    type To = Extract<Handed, { n: number }>;
    const groups = new Map<string, { h: To; op: Op; pieces: Lift['pieces'] }>();
    for (const [n, ask] of map) for (const op of ask.ops) {
      if (op.kind !== 'add' || !op.handed) continue;
      const h = op.handed;
      if ('why' in h) { notes.set(`${k}:${n}`, h.why); continue; }
      const key = `${h.n}|${h.from}|${opWords(op)}`;
      (groups.get(key) ?? groups.set(key, { h, op, pieces: [] }).get(key)!).pieces.push({ n, op, ask });
    }
    for (const g of groups.values()) {
      const { h } = g, swap: Op = { kind: 'swap', from: h.from, to: g.op.kind === 'add' ? [...g.op.to] : [] };
      const gone = real(h.sets).filter(p => p !== h.property && !h.keep.includes(p) && !g.pieces.some(x => x.ask.ops.some(o => o.kind === 'add' && o.handed && 'n' in o.handed && o.handed.property === p)));
      let why: string | null = h.unseen ? `the ${h.tag} round it also hands its ${h.property} to ${h.unseen} ${h.unseen === 1 ? 'element' : 'elements'} with no stamp`
        : gone.length ? `the ${h.tag} round it: ${h.from} also sets ${gone.join(', ')}, which ${swap.kind === 'swap' ? swap.to.join(' ') : ''} does not` : null;
      for (const r of why ? [] : h.reached) {
        const a = map.get(r);
        if (r === h.n) { if (!a?.ops.some(o => opWords(o) === opWords(swap))) { why = `the ${h.tag} round it has words of its own (${words(r)}), ${a ? 'which fold another way' : 'which are not part of this fold'}`; break; } continue; }
        if (!a?.ops.some(o => o.kind === 'add' && opWords(o) === opWords(g.op) && o.handed && 'n' in o.handed && o.handed.n === h.n)) { why = `the ${h.tag} round it also hands its ${h.property} to ${words(r)}, which ${a ? 'folds another way' : 'is not part of this fold'}`; break; }
      }
      if (why) { for (const p of g.pieces) notes.set(`${k}:${p.n}`, why); continue; }
      for (const p of g.pieces) { p.ask.ops = p.ask.ops.filter(o => o !== p.op); if (!p.ask.ops.length) map.delete(p.n); }
      const had = map.get(h.n), first = g.pieces[0]!.ask;
      let added = false;
      if (had) { if (!had.ops.some(o => opWords(o) === opWords(swap))) { had.ops.push(swap); added = true; } }
      else map.set(h.n, { ops: [swap], fold: first.fold, piece: `the ${h.tag} round ${first.piece}` });
      out.push({ k, wrapper: h.n, tag: h.tag, swap, pieces: g.pieces, created: !had, added });
    }
  }
  return out;
}

/** A lift taken back: each piece adds its class again, and the element round them is asked nothing for it. */
function unlift(l: Lift, asks: Map<number, Ask>[]) {
  const map = asks[l.k]!;
  for (const p of l.pieces) { if (!p.ask.ops.includes(p.op)) p.ask.ops.push(p.op); map.set(p.n, p.ask); }
  const w = map.get(l.wrapper);
  if (w && (l.created || l.added)) { w.ops = w.ops.filter(o => o !== l.swap); if (!w.ops.length) map.delete(l.wrapper); }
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

/**
 * Class text with one change made in it: a class put in the place of another, taken out, or added. The text is what
 * is inside the quotes, or one part of a template, where a word glued to a `${…}` is part of a class and never
 * touched. A class every element the text draws already has from elsewhere is not written twice.
 */
function editText(text: string, op: Op, leaf: ClassLeaf, drawn: El[]): string | { why: string } {
  const whole = [...text.matchAll(/\S+/g)].map(m => ({ s: m[0], at: m.index! })).filter(w => !(leaf.before && w.at === 0) && !(leaf.after && w.at + w.s.length === text.length));
  if (op.kind === 'add') {
    const put = op.to.filter(t => !whole.some(w => w.s === t)).join(' ');
    if (!put) return text;
    // at the end, unless the end is glued to a `${…}`; then at the start, unless that is glued too; then before a class
    if (!(leaf.after && /\S$/.test(text))) return `${text}${text === '' ? (leaf.before ? ' ' : '') : /\s$/.test(text) ? '' : ' '}${put}${leaf.after ? ' ' : ''}`;
    if (!leaf.before) return `${put}${/^\s/.test(text) ? '' : ' '}${text}`;
    if (/^\s/.test(text)) return `${text[0]}${put}${/^\s/.test(text.slice(1)) ? '' : ' '}${text.slice(1)}`;
    const first = whole[0];
    if (first) return `${text.slice(0, first.at)}${put} ${text.slice(first.at)}`;
    return { why: 'there is no place in its template to put a class' };
  }
  const found = whole.filter(w => w.s === op.from);
  if (found.length !== 1) return { why: found.length ? `${op.from} is written ${found.length} times there` : `${op.from} is not written there` };
  const w = found[0]!, to = op.kind === 'swap' ? op.to.filter(t => !whole.some(x => x.s === t) && !drawn.every(e => e.classes.has(t))) : [];
  if (to.length) return text.slice(0, w.at) + to.join(' ') + text.slice(w.at + w.s.length);
  // nothing goes in its place: it goes, with a space beside it
  let start = w.at, end = w.at + w.s.length;
  if (/\s/.test(text[end] ?? '')) end++; else if (/\s/.test(text[start - 1] ?? '')) start--;
  return text.slice(0, start) + text.slice(end);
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
  // (reached only when every element the tag draws takes the class: beside what its code works out)
  if (!literal) return appendClasses(tag, put);
  const close = at + literal[0].lastIndexOf(literal[1]!), current = literal[2]!;
  return tag.slice(0, close) + (current.trim() ? ` ${put.join(' ')}` : put.join(' ')) + tag.slice(close);
}

/** The path when it is a file of the project (not an installed package), else null. */
async function inside(root: string, file: string): Promise<string | null> {
  try {
    const path = await realpath(file), from = relative(root, path);
    return from && !from.startsWith('..') && !/(?:^|\/)node_modules\//.test(from) ? path : null;
  } catch { return null; }
}

// ── showing it, writing it, taking it back ──────────────────────────────────

/** What was not written, said as a person can act on it: the kind of reason, in one short sentence. */
export function reasonOf(reason: string): string {
  const r = reason.replace(/^[^:\s]+:\d+: /, '');
  if (/carries no stamp/.test(r)) return 'No stamp, so the line of code that draws it is not known';
  if (/round it/.test(r) && /no stamp|holds too much/.test(r)) return 'The value comes from an element round it that cannot be followed';
  if (/also draws|also hands/.test(r)) return 'The same code also draws something that does not change the same way';
  if (/is passed in at \d+ places|which of them drew|none of the texts its classes can come from/.test(r)) return 'The class comes from one of several places, and which one drew it cannot be told';
  if (/also sets/.test(r)) return 'Its class sets more than the change would touch';
  if (/written whole or not at all/.test(r)) return 'The rest of its fold could not be written, and a fold is written whole or not at all';
  if (/never makes words harder to read/.test(r)) return 'It would make its words harder to read on their ground';
  if (/never trades a token/.test(r)) return 'It is drawn with a project token, and the style it would take is a hard-coded value or a Tailwind default';
  if (/style attribute/.test(r)) return 'It is set in a style attribute';
  if (/a rule and not a class|no class to give it|the browser’s own/.test(r)) return 'The style it would take has no class to give it';
  if (/not a file of this project|whose file the page does not name|not in the project/.test(r)) return 'Its style is written outside the project';
  if (/returns no class|an empty string/.test(r)) return 'Its class comes from code that gives it none here, and nothing else draws only it';
  if (/worked out by an expression|not written as text|takes props spread|no className of its own/.test(r)) return 'Its class is worked out by code, not written as text';
  if (/is not written in the code that draws it|comes from .* not written/.test(r)) return 'Its class is not written in the code that draws it';
  if (/no piece drawn in the style/.test(r)) return 'No piece drawn in the style it takes was found';
  if (/changed while it was read|has changed since|read the page again|is not the tag/.test(r)) return 'The code changed while the site was read';
  if (/is written \d+ times|written in \d+ places|twice/.test(r)) return 'The class is written in more than one place';
  if (/not written there as the page reads it|does not set .* itself/.test(r)) return 'The stylesheet rule is not written as the page reads it';
  return short(r.split(/[:;(]/)[0]!.trim(), 90);
}
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s);

/** What was not written, one group a kind of reason: how many pieces it held back, the pieces, and each piece's own
 *  reason in full (for a hover, or --json). */
export interface ReasonGroup { reason: string; n: number; pieces: string[]; details: string[] }
export function groupReasons(skipped: readonly { piece: string; reason: string; fold?: string }[]): ReasonGroup[] {
  const groups = new Map<string, ReasonGroup>();
  for (const s of skipped) {
    const k = reasonOf(s.reason), g = groups.get(k) ?? groups.set(k, { reason: k, n: 0, pieces: [], details: [] }).get(k)!;
    g.n++;
    if (!g.pieces.includes(s.piece)) g.pieces.push(s.piece);
    // (the piece, the page it is on when the fold names one, and its own reason)
    const on = s.fold ? / on (\/\S*) into /.exec(s.fold)?.[1] : undefined;
    g.details.push(`${s.piece}${on ? ` on ${on}` : ''}: ${s.reason}`);
  }
  return [...groups.values()].sort((a, b) => b.n - a.n);
}
/** A group in one line: the count, the reason, and the first pieces it held back. */
export const reasonLine = (g: ReasonGroup) => `${String(g.n).padStart(4)}  ${g.reason}: ${g.pieces.slice(0, 2).map(p => short(p, 40)).join(', ')}${g.pieces.length > 2 ? ` and ${g.pieces.length - 2} more` : ''}`;

/** A unified diff of each file, then what was written and what was not: the reasons grouped, a line each, with the
 *  pieces they held back counted (every piece and its reason in full: --json, or the proof page's hover). */
export function describeShapeWrite(plan: ShapeWritePlan): string {
  const out: string[] = [];
  for (const f of plan.files) out.push(unified(f.file, f.before, f.after));
  const n = plan.edits.length;
  out.push(n ? `${n} ${n === 1 ? 'edit' : 'edits'} from ${plan.folds} ${plan.folds === 1 ? 'fold' : 'folds'}:` : `Nothing to write from ${plan.folds} ${plan.folds === 1 ? 'fold' : 'folds'}.`);
  for (const e of plan.edits) out.push(`  ${e.file}:${e.line}  ${e.piece}: ${e.change}`);
  if (plan.tokens) out.push(`  ${plan.tokens.file}: ${plan.tokens.added.filter(l => /^\s*--/.test(l)).length} role tokens, in :root`);
  if (plan.skipped.length) { out.push('', `Not written (${plan.skipped.length}), by reason:`); for (const g of groupReasons(plan.skipped)) out.push(reasonLine(g)); }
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
