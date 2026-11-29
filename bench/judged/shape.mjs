#!/usr/bin/env node
// node bench/judged/shape.mjs <address> [--width 1440] [--narrow 390] [--press "words on a control"] [--wait 1500] [--json]
//
// Reads the shape of any page from the command line: its recipe (the lines, steps, type sizes, unit and columns it
// is made of) and what misses it, how sure its groups are, what its looks leave unsaid, and where the eye groups
// things the page built apart. It opens the page in a browser of its own, hands it the engine's files under the
// page's own address (so the page's rules about outside scripts are not in the way), and prints what comes back.
// It is the bench's readings without the bench: docs/briefs/shape-engine.md, section 21.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { survives } from './change.js';

const here = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2);
const flag = (name, fallback) => { const k = args.indexOf(`--${name}`); return k >= 0 ? args[k + 1] : fallback; };
const address = args.find((a) => /^https?:\/\//.test(a));
if (!address) { console.error('usage: node bench/judged/shape.mjs <address> [--width 1440] [--press "words"] [--wait 1500] [--json]'); process.exit(2); }

const browser = await chromium.launch();
const readAt = async (width) => {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  await page.route('**/__shape__/*.js', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    try { route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: readFileSync(join(here, name)) }); } catch { route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto(address, { waitUntil: 'load', timeout: 60000 });
  // A page that draws itself after it loads is read once it has gone quiet: no more requests for half a second
  // (a loading state can sit still for longer than that), then the same number of elements on six looks half a
  // second apart. Twenty seconds at most for each.
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(Number(flag('wait', 1500)));
  for (let k = 0, last = -1, same = 0; k < 40 && same < 6; k++) { const n = await page.evaluate(() => document.querySelectorAll('body *').length); same = n === last ? same + 1 : 0; last = n; await page.waitForTimeout(500); }
  const press = flag('press', null);
  if (press) { await page.getByText(press, { exact: true }).first().click(); await page.waitForTimeout(1500); }
  const read = await page.evaluate(async (site) => { const { survey } = await import('/__shape__/survey.js'); return survey(window, site); }, new URL(address).host);
  await page.close(); return read;
};
let data, narrow = null;
try { data = await readAt(Number(flag('width', 1440))); if (flag('narrow', null)) narrow = await readAt(Number(flag('narrow'))); } finally { await browser.close(); }
const kept = narrow && survives(data.shape, narrow.shape);
if (kept) data.narrow = { width: narrow.width, kept, recipe: narrow.recipe, misses: narrow.misses };
delete data.shape;

if (args.includes('--json')) { console.log(JSON.stringify(data, null, 1)); process.exit(0); }

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`, list = (xs, unit = 'px') => xs.map(([v, n]) => `${v}${unit} (${n})`).join(', ') || 'none that chance could not have made';
const DOING = { plain: 'do nothing', page: 'open another page of the site', jump: 'jump within this page', leaves: 'leave the site', control: 'do something here' };
const r = data.recipe, out = [];
out.push(`${address}  at ${data.width} wide`, '');
out.push('WHAT IT IS MADE OF');
out.push(`  ${many(data.things, 'drawn thing', 'drawn things')}. ${r.lines.start + r.lines.middle + r.lines.end} lines run down the page (${r.lines.start} that things start on, ${r.lines.middle} they are centred on, ${r.lines.end} they end on). ${r.lines.on} things sit on at least one.`);
out.push(`  Columns: ${r.columns ? `${r.columns.count}, each ${r.columns.width}px wide and ${r.columns.gap}px apart, the first ${r.columns.from}px in` : 'no even columns that chance could not have made'}.`);
out.push(`  Unit: ${r.unit ? `it counts in ${r.unit.unit}s. ${r.unit.on} of ${r.unit.of} spaces between boxes and pictures are whole units${r.unit.off.length ? ` (not: ${r.unit.off.slice(0, 6).join(', ')}px)` : ''}` : 'none that chance could not have made'}.`);
out.push(`  Steps (the spaces it repeats): ${list(r.steps)}.`);
out.push(`  Type (the sizes it sets text in): ${list(r.type)}.`);
// a shape is named when it is one people have a name for; the name is a label and judges nothing
const NAMED = [[1, 'square'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [16 / 10, '16:10'], [2, '2:1'], [3 / 4, '3:4'], [2 / 3, '2:3'], [9 / 16, '9:16'], [5 / 4, '5:4'], [4 / 5, '4:5']];
const form = (v) => NAMED.find(([n]) => Math.abs(Math.log(v / n)) < Math.log(1 + 1 / 60))?.[1] ?? `${v.toFixed(2)} to 1`;
if (r.pictures >= 3) out.push(`  Shapes (of its ${r.pictures} larger pictures): ${r.shapes.map(([v, n]) => `${form(v)} (${n})`).join(', ') || 'none that chance could not have made'}.`);
out.push(`  Things built the same way: ${data.copies.length ? `${many(data.copies.length, 'set', 'sets')} (${data.copies.join(', ')} copies)` : 'no three neighbours'}.`);
out.push(`  Groups: ${data.groups.breaks} breaks between groups, ${data.groups.sure} sure (19 in 20 or more), ${data.groups.twoWays} that read two ways.`, '');
const m = data.misses, total = m.edges.length + m.spaces.length + m.sizes.length + m.shapes.length + m.copies.length;
out.push(`WHAT MISSES IT  (${total}; each is worth a look, none is a verdict)`);
for (const e of m.edges) out.push(`  edge   "${e.what}" sits ${Math.abs(e.by)}px off the ${e.edge} that ${e.keep} of the ${e.of} things in its ${e.in} share.  [${e.weight}: ${e.saved} bits]`);
for (const s of m.spaces) out.push(`  space  between "${s.between[0]}" and "${s.between[1]}": ${s.is}px where ${s.keep} of ${s.of} spaces are ${s.step}px.  [${s.weight}: ${s.saved} bits]`);
for (const f of m.sizes) out.push(`  type   ${many(f.pieces, 'piece', 'pieces')} at ${f.size}px ("${f.what}"), ${f.by}% from the ${f.near}px the page uses; its own sizes are never closer than ${f.grain}%.`);
for (const s of m.shapes) out.push(`  shape  a picture ${s.wide} by ${s.tall} is ${Math.abs(s.by)}% ${s.by > 0 ? 'wider' : 'taller'} than the ${form(s.shape)} the page keeps.  [${s.weight}: ${s.saved} bits]`);
for (const c of m.copies) out.push(`  copy   one of ${c.of} copies ("${c.what}") ${c.part === 'look' ? `has text drawn differently (${c.by})` : `is off by ${c.by}px in its ${{ in: 'start', down: 'top', wide: 'width', tall: 'height', gap: 'spacing' }[c.part]} against ${c.shared}px that ${c.agree} share`}.${c.saved != null ? `  [${c.weight}: ${c.saved} bits]` : ''}`);
if (!total) out.push('  nothing.');
if (data.mend.before) {
  const DIR = { x: ['left', 'right'], y: ['up', 'down'] }, way = (v) => `${Math.abs(v.by)}px ${DIR[v.along][v.by < 0 ? 0 : 1]}`;
  out.push('', `PUT RIGHT TOGETHER  (the ${many(data.mend.before, 'miss', 'misses')} of edge and space)`);
  out.push(`  ${many(data.mend.moves.length, 'change clears', 'changes clear')} ${data.mend.before - data.mend.after} of them${data.mend.after ? `; ${data.mend.after} cannot be put right without making another` : ' and breaks nothing the page keeps'}.`);
  for (const v of data.mend.moves) out.push(`  ${v.kind === 'close' ? `the space between "${v.what[0]}" and "${v.what[1]}" ${v.by < 0 ? 'closed' : 'opened'} by ${Math.abs(v.by)}px` : v.kind === 'stretch' ? `one edge of "${v.what[0]}" moved ${way(v)}` : `"${v.what[0]}" moved ${way(v)}`}${v.clears > 1 ? `: clears ${v.clears} misses at once` : ''}.`);
  for (const b of data.mend.bound) out.push(`  held: "${b.what.join('" and "')}" is off by ${Math.abs(b.by)}px, and putting it right ${b.costs > 0 ? `makes ${many(b.costs, 'new miss', 'new misses')}` : 'trades it for another'}. Two of the page's habits disagree here.`);
}
out.push('', 'WHAT ITS LOOKS LEAVE UNSAID');
out.push(`  How things are drawn settles ${Math.round(data.looks.told * 100)}% of what the ${data.looks.things} things do. ${data.looks.bits} bits are left, in ${many(data.looks.sets.length, 'look', 'looks')}.`);
for (const s of data.looks.sets.slice(0, 8)) out.push(`  ${String(s.bits).padStart(5)} bits  ${s.things} ${s.kind === 'box' ? 'boxes' : 'pieces of text'} drawn alike (${s.drawn}): ${s.does.map(([role, n, eg]) => `${n} ${DOING[role]} ("${eg.slice(0, 22)}")`).join(', ')}`);
for (const w of data.looks.ways.slice(0, 4)) out.push(`  ${w.kind === 'box' ? 'Boxes' : 'Pieces of text'} that ${DOING[w.role]}: drawn ${w.looks.length} ways (${w.looks.slice(0, 10).join(', ')}).`);
out.push('', 'DRAWN TOGETHER, BUILT APART');
for (const c of data.crossings.slice(0, 10)) out.push(`  "${c.drawn.join('" + "')}" are one group to the eye; the page built part of that with "${c.builtWith.join('", "')}".`);
if (!data.crossings.length) out.push('  nothing.');
if (data.marks.length || data.answers.length) out.push('', 'ALSO');
for (const k of data.marks) out.push(`  A list's ${k.numbers ? 'numbers' : 'bullets'} start about ${Math.round(Math.abs(k.by))}px off the line its paragraphs keep ("${k.first}").`);
for (const a of data.answers) out.push(`  ${many(a.things, 'thing answers', 'things answer')} the pointer (${a.changes.join(', ')}) and ${a.things === 1 ? 'is' : 'are'} no control ("${a.what}").`);
if (kept) {
  const n = kept.order.same + kept.order.swapped, nm = narrow.misses, r2 = narrow.recipe;
  out.push('', `WHAT IT KEEPS AT ${narrow.width} WIDE`);
  out.push(`  Things: ${kept.wide} blocks of text wide and ${kept.narrow} narrow. ${kept.both} can be followed from one to the other; ${kept.gone} are only on the wide page and ${kept.come} only on the narrow one.`);
  out.push(`  Order: ${n ? `${(100 * kept.order.same / n).toFixed(1)}% of ${n} pairs are read in the same order` : 'too few things to say'}.${kept.order.movers.length ? ` Moves most: ${kept.order.movers.slice(0, 4).map((m) => `"${m.text.slice(0, 24)}" (against ${m.against})`).join(', ')}.` : ''}`);
  out.push(`  Standing together: ${kept.together.kept} of the ${kept.together.wide} pairs that stand in one row or column when wide still do; ${kept.together.made} new pairs are made.`);
  out.push(`  Recipe: unit ${r.unit?.unit ?? 'none'} → ${r2.unit?.unit ?? 'none'}; columns ${r.columns?.count ?? 'none'} → ${r2.columns?.count ?? 'none'}; misses ${total} → ${nm.edges.length + nm.spaces.length + nm.sizes.length + nm.shapes.length + nm.copies.length}.`);
}
console.log(out.join('\n'));
