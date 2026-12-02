/**
 * An edit made on the page written into the project's code: M in the live view (overlay/src/shape/edit.js), where a
 * part's padding, gaps, size, width or type were changed by hand, each value snapped to the page's own spacing, lines
 * and type levels, and W on the changes.
 *
 * The page says, for every element it changed, which class sets each property now and which class takes its place:
 * the page's token for that value when it has one (`p-s6`, `text-title`), else Tailwind's spelling (`p-5`,
 * `text-[15px]`). Where each class is written is found the way a layout's is (src/shape-layout-write.ts, through
 * src/shape-write-classes.ts `traceClasses`): the tag's own className, a constant, a ternary, a `cn` or cva part. A
 * class text changes only when every element it draws on the page asks the same change, so a component's copies,
 * which the edit changes together, change once at the line that draws them all.
 *
 * Each change lands at the level the person chose (L, src/shape-edit-level.ts): this one (the place its component
 * draws that copy, or its own line where nothing else is drawn by it), every copy (the line or the cva entry that draws
 * them all), or the token its value comes from (the token's value where the stylesheet declares it). A dry ask says
 * where it would land and writes nothing; a look says which of the site's pages use a token.
 *
 *   planEditWrite(root, ask)   the edits, and what is not written with the reason. Reads files; writes nothing.
 *                               Each change (a part's padding, its gap, its size) is written whole or not at all; a
 *                               change that cannot be written does not hold back the others
 *   describeEditWrite(plan)    each changed line before and after, then what was left and why
 *   applyEditWrite(root, plan) writes every file as one transaction, kept for `plumber fix --undo <id>` (and U in the
 *                               window), as a fix and a layout are
 */
import { mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { cacheDirectory, ignoreCache } from './paths.js';
import { Transaction } from './write/source-file.js';
import { planLayoutWrite } from './shape-layout-write.js';
import type { LayoutEdit, LayoutEl, LayoutOp, LayoutPlan, LayoutSkip } from './shape-layout-write.js';
export type { LookAnswer } from './shape-edit-level.js';
import type { Drawn } from './shape-write.js';
import { Texts, lookSite, placeOne, placeToken, proofFor, proveToken } from './shape-edit-level.js';
import { compress, declarationAt, sheetFile, spellLength } from './shape-write-css.js';
import type { Declaration } from './shape-write-css.js';
import type { Level, LookAsk, Takeover, TokenAsk } from './shape-edit-level.js';

/** One class change, and the change (a part's padding, its gap, its size) it belongs to. */
export type ClassEditOp = LayoutOp & { change: number };
/**
 * On a page not drawn with utility classes: a value a stylesheet rule sets (a plain stylesheet's or a CSS module's), as
 * the page has it (overlay/src/shape/code.js, `ruleOp`): the rule's selector and the file the dev server names, the
 * property, its new value in px, and how many elements on the page the rule draws. The value is written where the
 * rule writes it, in the unit it is written in.
 */
export interface RuleOp { kind: 'rule'; file: string; selector: string; property: string; to: number; matches: number; change: number }
export type EditOp = ClassEditOp | RuleOp;
export interface EditEl extends Omit<LayoutEl, 'ops'> { ops: EditOp[] }
/** One change: its words, and the level it lands at (src/shape-edit-level.ts): this one, every copy (the default), or
 *  the token its value comes from, with the token's new value. */
export interface EditChange {
  words: string; level?: Level; token?: TokenAsk; /** the part it is on, as a designer names it: one, and several */ part?: { one: string; many: string };
  /** this one, where its component keeps its own class over a passed one: the way the component is rewritten to take it,
   *  as the page measured it (src/shape-edit-level.ts, Takeover); with none, a write is refused and a dry ask offers them */
  takeover?: Takeover['how'];
  /** this one: every other copy the page draws of it, its classes and the className it was given, so a dry ask can say
   *  what each would be drawn with after a rewrite */
  others?: { cls: string; passed: string | null }[];
  /** this one: its classes and the className it was given, so a dry ask can say what it would be drawn with */
  self?: { cls: string; passed: string | null };
}
/** What the page asks: its changes in words, the elements with their class changes, and what it could not ask. `dry`:
 *  where it would land, said and not written. `look`: which of the site's pages use a token, one line a page. */
export interface EditAsk { words?: string; changes: EditChange[]; els: EditEl[]; drawn: Drawn[]; skipped?: LayoutSkip[]; dry?: boolean; look?: LookAsk }
export interface EditPlan extends LayoutPlan { written: string[]; left: string[]; dry?: boolean; look?: boolean; /** the before and after of the site's pages, made after a token's write */ proof?: { file: string; var: string }; /** this one, by the change's words: the ways its component can be rewritten to take the class, for the page to measure */ offers?: Record<string, Takeover[]> }

const isRule = (o: EditOp): o is RuleOp => o.kind === 'rule';
const onlyChange = (ask: EditAsk, keep: Set<number>): EditAsk & { els: (LayoutEl & { ops: ClassEditOp[] })[] } => ({
  ...ask,
  els: ask.els.map(e => ({ ...e, ops: e.ops.filter((o): o is ClassEditOp => !isRule(o) && keep.has(o.change)) })).filter(e => e.ops.length),
  skipped: [],
});

/**
 * One change's rule values, into `texts`: every rule the change sets on its elements, its value written where the
 * stylesheet writes it (the property, or its side of a shorthand). A rule that draws more on the page than the change
 * is asked of (every copy), or more than this one (this one), is left, and the change with it. → the edits, or why not.
 */
async function planRules(root: string, texts: Texts, ask: EditAsk, k: number, level: Level): Promise<{ edits: LayoutEdit[] } | { why: string }> {
  const groups = new Map<string, { op: RuleOp; els: Set<number>; props: Map<string, number>; piece: string }>();
  for (const e of ask.els) for (const o of e.ops) {
    if (!isRule(o) || o.change !== k) continue;
    const key = `${o.file}|${o.selector}`, g = groups.get(key) ?? groups.set(key, { op: o, els: new Set(), props: new Map(), piece: `<${e.tag}> "${e.text}"` }).get(key)!;
    g.els.add(e.n);
    if (g.props.has(o.property) && g.props.get(o.property) !== o.to) return { why: `${o.selector} is asked two values of ${o.property}` };
    g.props.set(o.property, o.to);
  }
  const edits: LayoutEdit[] = [], changed = new Map<string, { start: number; end: number; next: string }[]>();
  for (const g of groups.values()) {
    const { selector, matches } = g.op;
    if (level === 'one' && matches > 1) return { why: `${selector} draws ${matches} things on the page, so this one alone cannot change there` };
    if (matches > g.els.size) return { why: `${selector} also draws ${matches - g.els.size} ${matches - g.els.size === 1 ? 'thing' : 'things'} on the page that the change leaves alone` };
    const file = await sheetFile(root, g.op.file);
    if (!file) return { why: `${selector} is written in ${g.op.file}, which is not a file of this project` };
    const text = await texts.get(file).catch(() => null);
    if (text === null) return { why: `${relative(root, g.op.file)} cannot be read` };
    // the declarations first, all from the text as it is, then each written once
    const shorts = new Map<number, { at: Declaration; sides: Map<number, number> }>();
    const list = changed.get(file) ?? changed.set(file, []).get(file)!;
    for (const [property, px] of g.props) {
      const at = declarationAt(text, selector, property);
      if ('why' in at) return { why: `${relative(root, file)}: ${at.why}` };
      if (at.shorthand) { const s = shorts.get(at.start) ?? shorts.set(at.start, { at, sides: new Map() }).get(at.start)!; s.sides.set(at.shorthand.index, px); continue; }
      const next = spellLength(at.value.trim(), px);
      if (!next) return { why: `${at.selector} writes ${property} as ${at.value}, worked out rather than a length, so plumber does not write a number over it` };
      if (next !== at.value) { list.push({ start: at.start, end: at.end, next }); edits.push({ file: relative(root, file), line: at.line, piece: g.piece, change: `${at.selector} { ${property}: ${at.value} → ${next} }` }); }
    }
    for (const { at, sides } of shorts.values()) {
      const values = [...at.shorthand!.values];
      for (const [i, px] of sides) { const v = spellLength(values[i]!, px); if (!v) return { why: `${at.selector} writes ${at.shorthand!.name} as ${at.value}, worked out rather than lengths, so plumber does not write a number over it` }; values[i] = v; }
      const next = compress(values);
      if (next !== at.value) { list.push({ start: at.start, end: at.end, next }); edits.push({ file: relative(root, file), line: at.line, piece: g.piece, change: `${at.selector} { ${at.shorthand!.name}: ${at.value} → ${next} }` }); }
    }
  }
  for (const [file, list] of changed) {
    let text = await texts.get(file);
    if (list.some((x, i) => list.some((y, j) => i !== j && x.start < y.end && y.start < x.end))) return { why: 'two of its values are written in the same place' };
    for (const e of [...list].sort((a, b) => b.start - a.start)) text = text.slice(0, e.start) + e.next + text.slice(e.end);
    texts.set(file, text);
  }
  return edits.length ? { edits } : { why: 'it changes nothing in the code' };
}

/** The edits that write the changes. Reads the files; writes nothing. */
export async function planEditWrite(rootIn: string, ask: EditAsk): Promise<EditPlan> {
  if (ask.look) return { words: `which pages use your ${ask.look.name} token`, files: [], edits: [], skipped: await lookSite(await realpath(resolve(rootIn)), ask.look), written: [], left: [], dry: true, look: true };
  const root = await realpath(resolve(rootIn));
  const all = new Set(ask.changes.map((_, k) => k)), words = ask.words ?? ask.changes.map(c => c.words).join('; ');
  const named = (keep: Set<number>) => ({ ...onlyChange(ask, keep), words });
  const level = (k: number): Level => ask.changes[k]!.level ?? 'every';
  // what the page could not ask (a value set in a style attribute, an element with no stamp) holds back its change only
  const asked = new Set(ask.els.flatMap(e => e.ops.map(o => o.change)));
  const reasons: LayoutSkip[] = [...(ask.skipped ?? [])];
  // a change set by stylesheet rules (a page not drawn with classes) is written where the rules write it, whole; one
  // drawn partly by rules and partly by classes is left
  const ruled = new Set(ask.els.flatMap(e => e.ops.filter(isRule).map(o => o.change)));
  const mixed = new Set([...ruled].filter(k => ask.els.some(e => e.ops.some(o => o.change === k && !isRule(o)))));
  // This one: at the place its component draws this copy; where the part is drawn by a line of its own on the page
  // (a heading, a part drawn once), that line, through the class writer. A part whose line draws its copies too, with
  // no place of its own, is left with the reason.
  const oneAt = new Map<number, string>(); // this one written where it is drawn, and why not where it was not
  const oneOpts = (k: number) => ({ dry: Boolean(ask.dry), ...(ask.changes[k]!.takeover ? { takeover: ask.changes[k]!.takeover } : {}), ...(ask.changes[k]!.others ? { others: ask.changes[k]!.others } : {}), ...(ask.changes[k]!.self ? { self: ask.changes[k]!.self } : {}) });
  const offers: Record<string, Takeover[]> = {};
  for (const k of all) {
    if (level(k) !== 'one' || !asked.has(k) || ruled.has(k)) continue;
    const e = ask.els.find(x => x.ops.some(o => o.change === k))!, trial = new Texts(root);
    const got = await placeOne(root, trial, { ...e, ops: e.ops.filter((o): o is ClassEditOp => !isRule(o) && o.change === k) }, ask.drawn, ask.changes[k]!.part, oneOpts(k));
    if ('edit' in got) { oneAt.set(k, ''); continue; }
    const own = await planLayoutWrite(root, named(new Set([k])));
    if (!own.skipped.length && own.files.length) continue; // its own line draws it alone: the class writer takes it
    oneAt.set(k, got.why);
  }
  const classes = new Set([...all].filter(k => asked.has(k) && level(k) !== 'token' && !oneAt.has(k) && !ruled.has(k)));
  let plan = classes.size ? await planLayoutWrite(root, named(classes)) : null;
  let kept = classes;
  if (!plan || plan.skipped.length) {
    // one change at a time: those that write cleanly alone are written together
    kept = new Set<number>();
    for (const k of classes) { const one = await planLayoutWrite(root, named(new Set([k]))); if (!one.skipped.length && one.files.length) kept.add(k); }
    plan = kept.size ? await planLayoutWrite(root, named(kept)) : null;
  }
  const texts = new Texts(root), edits: LayoutEdit[] = [];
  if (plan && !plan.skipped.length) { for (const f of plan.files) texts.seed(resolve(root, f.file), f.before, f.hash, f.after); edits.push(...plan.edits); }
  else kept = new Set();
  const done = new Set(kept);
  // this one, at the place it is drawn
  for (const [k, why] of oneAt) {
    if (why) { reasons.push({ piece: ask.changes[k]!.words, reason: why }); continue; }
    const e = ask.els.find(x => x.ops.some(o => o.change === k))!;
    const got = await placeOne(root, texts, { ...e, ops: e.ops.filter((o): o is ClassEditOp => !isRule(o) && o.change === k) }, ask.drawn, ask.changes[k]!.part, oneOpts(k));
    if ('edit' in got) { edits.push(got.edit, ...(got.also ?? [])); done.add(k); if (got.offers) offers[ask.changes[k]!.words] = got.offers; } else reasons.push({ piece: ask.changes[k]!.words, reason: got.why });
  }
  // the stylesheet rules' values, a change at a time
  for (const k of ruled) {
    if (level(k) === 'token') continue;
    if (mixed.has(k)) { reasons.push({ piece: ask.changes[k]!.words, reason: 'it is drawn partly with classes and partly with stylesheet rules, so it is not written in one place' }); continue; }
    const got = await planRules(root, texts, ask, k, level(k));
    if ('why' in got) reasons.push({ piece: ask.changes[k]!.words, reason: got.why }); else { edits.push(...got.edits); done.add(k); }
  }
  // the token: its value where it is declared, and the proof of the pages that follow it when the site was looked at
  let proof: EditPlan['proof'];
  for (const k of all) {
    const t = ask.changes[k]!.token;
    if (level(k) !== 'token') continue;
    if (!t) { reasons.push({ piece: ask.changes[k]!.words, reason: 'its value does not come from a token of yours' }); continue; }
    const got = await placeToken(root, texts, t);
    if ('why' in got) { reasons.push({ piece: ask.changes[k]!.words, reason: got.why }); continue; }
    edits.push(...got.edits); done.add(k);
    const file = ask.dry ? null : proofFor(root, t.var);
    if (file) proof = { file, var: t.var };
  }
  // the reasons, for what was left: each change that is not written says why, once
  for (const k of all) {
    if (done.has(k) || level(k) === 'token' || oneAt.get(k) || ruled.has(k)) continue;
    if (!asked.has(k)) { if (!reasons.length) reasons.push({ piece: ask.changes[k]!.words, reason: 'the page could not say where it is written' }); continue; }
    const one = await planLayoutWrite(root, named(new Set([k])));
    reasons.push(...(one.skipped.length ? one.skipped : [{ piece: ask.changes[k]!.words, reason: 'it changes nothing in the code' }]));
  }
  const files = ask.dry ? [] : texts.files();
  // (the writer hands back only counts and lines: the proof's place goes back as a line of its own, which the view
  // takes out of what was not written)
  if (proof && files.length) reasons.push({ piece: 'proof', reason: proof.file });
  return { words, files, edits, skipped: reasons, written: [...done].map(k => ask.changes[k]!.words), left: [...all].filter(k => !done.has(k)).map(k => ask.changes[k]!.words), ...(ask.dry ? { dry: true } : {}), ...(proof ? { proof } : {}), ...(Object.keys(offers).length ? { offers } : {}) };
}

/** Where an edit would land, as the live view's ask `check` is answered (src/cli.ts): written nowhere, said nowhere.
 *  `ok` when every change asked lands; each change with where it lands or why it does not. */
export interface EditCheck {
  ok: boolean;
  /** the first reason a change does not land, in words */
  why?: string;
  /** `offers`: this one, where its component has to be rewritten to take the class: each way, for the page to measure */
  changes: { words: string; level: Level; ok: boolean; why?: string; offers?: Takeover[] }[];
  edits: LayoutEdit[];
  left: LayoutSkip[];
}
export async function checkEditWrite(root: string, ask: EditAsk): Promise<EditCheck> {
  const { look: _look, ...rest } = ask, plan = await planEditWrite(root, { ...rest, dry: true });
  const left = plan.skipped.filter(s => s.piece !== 'proof'), written = new Set(plan.written);
  // a reason said of the change itself, else of an element it is on, else the first
  const whyOf = (words: string) => (left.find(s => s.piece === words) ?? left.find(s => !ask.changes.some(c => c.words === s.piece)) ?? left[0])?.reason;
  const changes = ask.changes.map(c => {
    const ok = written.has(c.words), why = ok ? undefined : whyOf(c.words) ?? 'it changes nothing in the code';
    return { words: c.words, level: c.level ?? 'every' as Level, ok, ...(why ? { why } : {}), ...(plan.offers?.[c.words] ? { offers: plan.offers[c.words] } : {}) };
  });
  const ok = changes.length > 0 && changes.every(c => c.ok) && plan.edits.length > 0, why = changes.find(c => !c.ok)?.why ?? (ok ? undefined : 'it changes nothing in the code');
  return { ok, ...(why ? { why } : {}), changes, edits: plan.edits, left };
}

/** Each changed line before and after, then what was written and what was not, with why. */
export function describeEditWrite(plan: EditPlan): string {
  if (plan.look) return `Your pages, for ${plan.words.replace(/^which pages use /, '')}:\n${plan.skipped.map(s => `  ${s.piece.padEnd(24)} ${s.reason}`).join('\n')}\n`;
  const out: string[] = [];
  for (const f of plan.files) {
    const a = f.before.split('\n'), b = f.after.split('\n');
    out.push(`--- a/${f.file}`, `+++ b/${f.file}`);
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push(`@@ ${i + 1} @@`, `-${a[i] ?? ''}`, `+${b[i] ?? ''}`);
  }
  const n = plan.edits.length;
  out.push(plan.dry ? (n ? `Where it would land, not written yet (${n} ${n === 1 ? 'edit' : 'edits'}):` : 'It would not be written.') : n ? `${n} ${n === 1 ? 'edit' : 'edits'} for ${plan.written.join('; ')}:` : 'Nothing written.');
  for (const e of plan.edits) out.push(`  ${e.file}:${e.line}  ${e.piece}: ${e.change}`);
  const left = plan.skipped.filter(s => s.piece !== 'proof');
  if (left.length) { out.push('', `${plan.dry ? 'Would not be written' : 'Not written'} (${plan.left.length || left.length}):`); for (const s of left) out.push(`  ${s.piece}: ${s.reason}`); }
  if (plan.proof && plan.files.length) out.push('', `Your pages before and after the token's change, in a moment: ${plan.proof.file}`);
  return `${out.join('\n')}\n`;
}

// The history `plumber fix --undo` reads (src/cli-apply.ts): the same file and entries, so an edit is taken back the
// way a fix is, whole or not at all, and only while nothing has changed the files since.
interface Kept { id: string; at: string; label: string; files: { file: string; before: string; hashAfter: string }[] }
const historyFile = (root: string) => join(cacheDirectory(root), 'applied.json');

/** Writes the plan as one transaction: every file must still hold what it was planned from, or none is written. */
export async function applyEditWrite(rootIn: string, plan: EditPlan): Promise<{ id: string; files: string[] }> {
  const root = await realpath(resolve(rootIn));
  if (!plan.files.length) return { id: '', files: [] };
  const n = plan.edits.length;
  const tx = new Transaction(root), kept: Kept = { id: randomBytes(4).toString('hex'), at: new Date().toISOString(), label: `the edit made on the page (${plan.written.join('; ')}) from plumber shape, ${n} ${n === 1 ? 'edit' : 'edits'}`, files: [] };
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
  // a token's write, with the site looked at for it: the pages read again and the proof made, while the view goes on
  if (plan.proof) void proveToken(root, plan.proof.var, plan.proof.file, kept.files).catch(error => process.stderr.write(`The before and after of your pages could not be made: ${String((error as Error)?.message ?? error).split('\n')[0]}\n`));
  return { id: kept.id, files: kept.files.map(f => f.file) };
}
