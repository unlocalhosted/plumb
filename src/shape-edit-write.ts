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
import type { LayoutEl, LayoutOp, LayoutPlan, LayoutSkip } from './shape-layout-write.js';
import type { Drawn } from './shape-write.js';

/** One class change, and the change (a part's padding, its gap, its size) it belongs to. */
export type EditOp = LayoutOp & { change: number };
export interface EditEl extends Omit<LayoutEl, 'ops'> { ops: EditOp[] }
/** What the page asks: its changes in words, the elements with their class changes, and what it could not ask. */
export interface EditAsk { words?: string; changes: { words: string }[]; els: EditEl[]; drawn: Drawn[]; skipped?: LayoutSkip[] }
export interface EditPlan extends LayoutPlan { written: string[]; left: string[] }

const onlyChange = (ask: EditAsk, keep: Set<number>): EditAsk => ({
  ...ask,
  els: ask.els.map(e => ({ ...e, ops: e.ops.filter(o => keep.has(o.change)) })).filter(e => e.ops.length),
  skipped: [],
});

/** The edits that write the changes. Reads the files; writes nothing. */
export async function planEditWrite(root: string, ask: EditAsk): Promise<EditPlan> {
  const all = new Set(ask.changes.map((_, k) => k)), words = ask.words ?? ask.changes.map(c => c.words).join('; ');
  const named = (keep: Set<number>) => ({ ...onlyChange(ask, keep), words });
  // what the page could not ask (a value set in a style attribute, an element with no stamp) holds back its change only
  const asked = new Set(ask.els.flatMap(e => e.ops.map(o => o.change)));
  const start = new Set([...all].filter(k => asked.has(k)));
  let plan = start.size ? await planLayoutWrite(root, named(start)) : null;
  let kept = start;
  if (!plan || plan.skipped.length) {
    // one change at a time: those that write cleanly alone are written together
    kept = new Set<number>();
    for (const k of start) { const one = await planLayoutWrite(root, named(new Set([k]))); if (!one.skipped.length && one.files.length) kept.add(k); }
    plan = kept.size ? await planLayoutWrite(root, named(kept)) : null;
  }
  // the reasons, for what was left: each change that is not written says why, once
  const reasons: LayoutSkip[] = [...(ask.skipped ?? [])];
  for (const k of all) {
    if (kept.has(k)) continue;
    if (!asked.has(k)) { if (!reasons.length) reasons.push({ piece: ask.changes[k]!.words, reason: 'the page could not say where it is written' }); continue; }
    const one = await planLayoutWrite(root, named(new Set([k])));
    reasons.push(...(one.skipped.length ? one.skipped : [{ piece: ask.changes[k]!.words, reason: 'it changes nothing in the code' }]));
  }
  const base: LayoutPlan = plan && !plan.skipped.length ? plan : { words, files: [], edits: [], skipped: [] };
  return { ...base, words, skipped: reasons, written: [...kept].map(k => ask.changes[k]!.words), left: [...all].filter(k => !kept.has(k)).map(k => ask.changes[k]!.words) };
}

/** Each changed line before and after, then what was written and what was not, with why. */
export function describeEditWrite(plan: EditPlan): string {
  const out: string[] = [];
  for (const f of plan.files) {
    const a = f.before.split('\n'), b = f.after.split('\n');
    out.push(`--- a/${f.file}`, `+++ b/${f.file}`);
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push(`@@ ${i + 1} @@`, `-${a[i] ?? ''}`, `+${b[i] ?? ''}`);
  }
  const n = plan.edits.length;
  out.push(n ? `${n} ${n === 1 ? 'edit' : 'edits'} for ${plan.written.join('; ')}:` : 'Nothing written.');
  for (const e of plan.edits) out.push(`  ${e.file}:${e.line}  ${e.piece}: ${e.change}`);
  if (plan.skipped.length) { out.push('', `Not written (${plan.left.length || plan.skipped.length}):`); for (const s of plan.skipped) out.push(`  ${s.piece}: ${s.reason}`); }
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
  return { id: kept.id, files: kept.files.map(f => f.file) };
}
