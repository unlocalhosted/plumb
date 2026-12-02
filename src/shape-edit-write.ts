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
import { join, resolve } from 'node:path';
import { cacheDirectory, ignoreCache } from './paths.js';
import { Transaction } from './write/source-file.js';
import { planLayoutWrite } from './shape-layout-write.js';
import type { LayoutEdit, LayoutEl, LayoutOp, LayoutPlan, LayoutSkip } from './shape-layout-write.js';
import type { Drawn } from './shape-write.js';
import { Texts, lookSite, placeOne, placeToken, proofFor, proveToken } from './shape-edit-level.js';
import type { Level, LookAsk, TokenAsk } from './shape-edit-level.js';

/** One class change, and the change (a part's padding, its gap, its size) it belongs to. */
export type EditOp = LayoutOp & { change: number };
export interface EditEl extends Omit<LayoutEl, 'ops'> { ops: EditOp[] }
/** One change: its words, and the level it lands at (src/shape-edit-level.ts): this one, every copy (the default), or
 *  the token its value comes from, with the token's new value. */
export interface EditChange { words: string; level?: Level; token?: TokenAsk; /** the part it is on, as a designer names it: one, and several */ part?: { one: string; many: string } }
/** What the page asks: its changes in words, the elements with their class changes, and what it could not ask. `dry`:
 *  where it would land, said and not written. `look`: which of the site's pages use a token, one line a page. */
export interface EditAsk { words?: string; changes: EditChange[]; els: EditEl[]; drawn: Drawn[]; skipped?: LayoutSkip[]; dry?: boolean; look?: LookAsk }
export interface EditPlan extends LayoutPlan { written: string[]; left: string[]; dry?: boolean; look?: boolean; /** the before and after of the site's pages, made after a token's write */ proof?: { file: string; var: string } }

const onlyChange = (ask: EditAsk, keep: Set<number>): EditAsk => ({
  ...ask,
  els: ask.els.map(e => ({ ...e, ops: e.ops.filter(o => keep.has(o.change)) })).filter(e => e.ops.length),
  skipped: [],
});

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
  // This one: at the place its component draws this copy; where the part is drawn by a line of its own on the page
  // (a heading, a part drawn once), that line, through the class writer. A part whose line draws its copies too, with
  // no place of its own, is left with the reason.
  const oneAt = new Map<number, string>(); // this one written where it is drawn, and why not where it was not
  for (const k of all) {
    if (level(k) !== 'one' || !asked.has(k)) continue;
    const e = ask.els.find(x => x.ops.some(o => o.change === k))!, trial = new Texts(root);
    const got = await placeOne(root, trial, { ...e, ops: e.ops.filter(o => o.change === k) }, ask.drawn, ask.changes[k]!.part);
    if ('edit' in got) { oneAt.set(k, ''); continue; }
    const own = await planLayoutWrite(root, named(new Set([k])));
    if (!own.skipped.length && own.files.length) continue; // its own line draws it alone: the class writer takes it
    oneAt.set(k, got.why);
  }
  const classes = new Set([...all].filter(k => asked.has(k) && level(k) !== 'token' && !oneAt.has(k)));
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
    const got = await placeOne(root, texts, { ...e, ops: e.ops.filter(o => o.change === k) }, ask.drawn, ask.changes[k]!.part);
    if ('edit' in got) { edits.push(got.edit); done.add(k); } else reasons.push({ piece: ask.changes[k]!.words, reason: got.why });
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
    if (done.has(k) || level(k) === 'token' || oneAt.get(k)) continue;
    if (!asked.has(k)) { if (!reasons.length) reasons.push({ piece: ask.changes[k]!.words, reason: 'the page could not say where it is written' }); continue; }
    const one = await planLayoutWrite(root, named(new Set([k])));
    reasons.push(...(one.skipped.length ? one.skipped : [{ piece: ask.changes[k]!.words, reason: 'it changes nothing in the code' }]));
  }
  const files = ask.dry ? [] : texts.files();
  // (the writer hands back only counts and lines: the proof's place goes back as a line of its own, which the view
  // takes out of what was not written)
  if (proof && files.length) reasons.push({ piece: 'proof', reason: proof.file });
  return { words, files, edits, skipped: reasons, written: [...done].map(k => ask.changes[k]!.words), left: [...all].filter(k => !done.has(k)).map(k => ask.changes[k]!.words), ...(ask.dry ? { dry: true } : {}), ...(proof ? { proof } : {}) };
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
  if (plan.proof) void proveToken(root, plan.proof.var, plan.proof.file).catch(error => process.stderr.write(`The before and after of your pages could not be made: ${String((error as Error)?.message ?? error).split('\n')[0]}\n`));
  return { id: kept.id, files: kept.files.map(f => f.file) };
}
