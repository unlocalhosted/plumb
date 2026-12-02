// The write, tried end to end on a running app (docs/journey.md, entries 231 to 233): read the page, plan the tidy,
// write it, let the dev server show it, read again, take it back, and check the files are as they were.
//
//   node bench/judged/write-roundtrip.mjs <project root> <address> [<address>...]
//
// One JSON line: the looks before and after, the edits written and not written, whether the page put back after the
// undo reads as it did, and whether the project's files are byte for byte as they were. It changes the project's
// files while it runs and puts them back before it ends; run it only on a copy or a bench app.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { shapeRun } from '../../overlay/src/shape/run.js';
import { readShapeWrite, planShapeWrite, applyShapeWrite } from '../../dist/shape-write.js';
import { undoApplied } from '../../dist/cli-apply.js';

const [given, ...addresses] = process.argv.slice(2);
const root = given && resolve(given); // the writer and the undo both resolve files from the project root, so it is made absolute once
if (!given || !addresses.length) { console.error('usage: node bench/judged/write-roundtrip.mjs <project root> <address>...'); process.exit(2); }

const looks = (r) => (r.roles?.list ?? []).filter((x) => x.kind !== 'box' && x.kind !== 'picture').reduce((n, x) => n + (x.looks?.length ?? 1), 0);
const folds = (r) => (r.decisions ?? []).filter((d) => d.folded).length;
const browser = await chromium.launch();
const out = { root, addresses };
try {
  const before = await Promise.all(addresses.map((address) => shapeRun(browser, { address, width: 1440, wait: 1500, timeout: 60000 })));
  out.looksBefore = before.map(looks); out.foldsBefore = before.map(folds);
  const readings = []; for (const address of addresses) readings.push(await readShapeWrite(browser, { address, width: 1440, wait: 1500, timeout: 60000 }));
  const plan = await planShapeWrite(root, readings, {});
  out.edits = plan.edits.length; out.skipped = plan.skipped.length; out.files = plan.files.map((f) => f.file);
  out.reasons = [...new Set(plan.skipped.map((s) => s.reason.replace(/"[^"]*"/g, '"…"')))].slice(0, 8);
  const was = new Map(); for (const f of plan.files) was.set(f.file, await readFile(join(root, f.file), 'utf8'));
  if (plan.files.length) {
    const done = await applyShapeWrite(root, plan);
    await new Promise((r) => setTimeout(r, 2500)); // the dev server's update
    const after = await Promise.all(addresses.map((address) => shapeRun(browser, { address, width: 1440, wait: 1500, timeout: 60000 })));
    out.looksAfter = after.map(looks); out.foldsAfter = after.map(folds);
    out.undo = (await undoApplied(root, done.id)).split('\n')[0];
    await new Promise((r) => setTimeout(r, 2500));
    const back = await Promise.all(addresses.map((address) => shapeRun(browser, { address, width: 1440, wait: 1500, timeout: 60000 })));
    out.looksBack = back.map(looks);
    out.filesBack = (await Promise.all([...was].map(async ([f, text]) => (await readFile(join(root, f), 'utf8')) === text))).every(Boolean);
  }
} catch (error) { out.error = String(error?.message ?? error).split('\n')[0]; }
finally { await browser.close(); }
process.stdout.write(`${JSON.stringify(out)}\n`);
