// @tier browser
// `plumber shape` reading looks that drifted, through the real CLI in real Chromium, from pages a small server draws.
// Each page is a case seen on 2026-12-01 (docs/briefs/shape-engine.md, section 21; commits since 344f9c9f):
//   - looks the eye cannot tell apart are one: 12px and 12.0004px, #d0d3d5 and #d1d2d5; gaps within 3% are one step
//   - a one-off look a few px off its role's common style folds into it (13px among 14px labels); a look that says
//     something is kept, each with its reason: an accent hue, a current page, an underline, a label heading a group,
//     a lede, a whole level jump
//   - what to fix first leads a messy page with its families of drift, and says nothing on a tidy page
// What is held is what another tool reads: the JSON, and the tidier sheet's structure. Wording is not pinned.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plumber, servePages, shapeJson } from './helpers/shape.mjs';

const head = (title, css = '') => `<!doctype html><meta charset="utf-8"><title>${title}</title><style>body{margin:0;font:15px/22px system-ui;color:#1c1f24;background:#fff} main{max-width:760px;margin:40px auto;padding:0 24px} h1{font:600 32px/40px system-ui;margin:0 0 12px} p{margin:0 0 12px} ${css}</style>`;
const BODY = ['Every order gets a route the moment it is placed, and the route changes when the weather does.', 'Drivers see one list. Dispatch sees the same list, with the reasons beside each stop.',
  'Customers get a window of an hour, and a message when the van is two stops away.', 'Returns go on the same van. Nobody books them twice.',
  'Reports are a page, not a project: what was late, why, and what it cost.', 'It runs on the phones your drivers already have.'];
const LABELS = ['Display name', 'Email address', 'Time zone', 'Language', 'Week starts on', 'Date format', 'Units', 'Currency', 'Default depot'];
// a list of labels, one of them spaced `gap` px below where the others are spaced 24px
const list = (gap) => head('gaps', `ul{list-style:none;margin:0;padding:0} li{margin:0 0 24px} li.odd{margin-bottom:${gap}px}`)
  + `<main><h1>Shipping, without the spreadsheet</h1><ul>${LABELS.map((w, k) => `<li class="${k === 3 ? 'odd' : ''}">${w}</li>`).join('')}</ul></main>`;

const url = servePages({
  // a note set at 12.0004px among notes at 12px, a chip filled #d1d2d5 among chips filled #d0d3d5
  '/same': head('same', '.note{font-size:12px;color:#5b6370;margin:0 0 8px} .note.hair{font-size:12.0004px} .chips{display:flex;gap:8px;margin:16px 0} .chip{padding:4px 10px;border-radius:6px;background:#d0d3d5;font-size:13px} .chip.hair{background:#d1d2d5}')
    + `<main><h1>Shipping, without the spreadsheet</h1>${BODY.map((w) => `<p>${w}</p>`).join('')}
${['Updated this week.', 'Billed by the van.', 'Cancel any time.', 'Prices exclude tax.'].map((w, k) => `<p class="note${k === 2 ? ' hair' : ''}">${w}</p>`).join('')}
<div class="chips">${['Routes', 'Drivers', 'Returns', 'Reports', 'Depots'].map((w, k) => `<span class="chip${k === 3 ? ' hair' : ''}">${w}</span>`).join('')}</div></main>`,
  '/gap-near': list(24.5),
  '/gap-far': list(31),
  // a settings page: one label set 13px among 14px labels; an accent label, a current page in the nav, an underlined
  // footer link, an uppercase label over the depots it names, a lede and a big number are each drawn once on purpose
  '/folds': head('folds', `nav{display:flex;gap:20px;padding:16px 24px;border-bottom:1px solid #e3e6ea} nav a{color:#1c1f24;text-decoration:none;font-size:14px} nav a[aria-current]{font-weight:600;color:#2453d6}
 .lede{font-size:18px;line-height:28px;color:#3a4049;margin:0 0 24px} .row{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #eef0f3} .label{font-size:14px} .label.odd{font-size:13px} .label.accent{color:#2453d6} .value{font-size:14px;color:#5b6370}
 .group{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#5b6370;margin:24px 0 8px} .item{font-size:14px;margin:0 0 6px} .stat{font-size:28px;line-height:36px;font-weight:600;margin:0 0 4px}
 footer{display:flex;gap:16px;margin:40px 0} footer a{color:#5b6370;font-size:13px;text-decoration:none} footer a.under{text-decoration:underline}`)
    + `<nav><a href="#a">Routes</a><a href="#b" aria-current="page">Settings</a><a href="#c">Drivers</a><a href="#d">Reports</a></nav>
<main><h1>Your preferences</h1><p class="lede">Choose how the dispatch board reads for you and for the drivers on your team.</p>
${BODY.slice(0, 3).map((w) => `<p>${w}</p>`).join('')}
${LABELS.map((w, k) => `<div class="row"><span class="label${k === 4 ? ' odd' : k === 7 ? ' accent' : ''}">${w}</span><span class="value">${['Northwind', 'ops@northwind.test', 'Europe/Berlin', 'English', 'Monday', '31/12/2026', 'Metric', 'Euro', 'Hamburg'][k]}</span></div>`).join('')}
<p class="group">Depots</p>${['Hamburg', 'Bremen', 'Kiel', 'Lübeck'].map((w) => `<p class="item">${w}</p>`).join('')}
<p class="stat">1,284</p><p>${BODY[3]}</p>
<footer>${['Help', 'Privacy', 'Terms', 'Status'].map((w, k) => `<a href="#${w}" class="${k === 2 ? 'under' : ''}">${w}</a>`).join('')}</footer></main>`,
  // a page drawn many ways: sizes and greys a step off the page's own, as a model writes them; and the same page tidy
  '/messy': head('messy', '.card{background:#f3f4f6;border-radius:12px;padding:16px;margin:0 0 12px} .card.a{background:#f2f4f7} .card.b{background:#f4f5f6} .t{font-size:16px;font-weight:600;margin:0 0 4px} .t.a{font-size:15.5px} .t.b{font-size:16.5px} .s{font-size:14px;color:#5b6370;margin:0} .s.a{color:#5c6371} .s.b{color:#5a6270;font-size:13.5px} p.x{font-size:15.4px} p.y{color:#1d2025}')
    + `<main><h1>Shipping, without the spreadsheet</h1>${BODY.map((w, k) => `<p class="${k === 1 ? 'x' : k === 4 ? 'y' : ''}">${w}</p>`).join('')}
${LABELS.slice(0, 8).map((w, k) => `<div class="card${k === 2 ? ' a' : k === 5 ? ' b' : ''}"><p class="t${k === 1 ? ' a' : k === 6 ? ' b' : ''}">${w}</p><p class="s${k === 3 ? ' a' : k === 7 ? ' b' : ''}">${BODY[k % 6].split('.')[0]}.</p></div>`).join('')}</main>`,
  '/tidy': head('tidy', '.card{background:#f3f4f6;border-radius:12px;padding:16px;margin:0 0 12px} .t{font-size:16px;font-weight:600;margin:0 0 4px} .s{font-size:14px;color:#5b6370;margin:0}')
    + `<main><h1>Shipping, without the spreadsheet</h1>${BODY.map((w) => `<p>${w}</p>`).join('')}
${LABELS.slice(0, 8).map((w, k) => `<div class="card"><p class="t">${w}</p><p class="s">${BODY[k % 6].split('.')[0]}.</p></div>`).join('')}</main>`,
});

const part = (look, j) => (look ?? '').split('|')[j];
const foldOn = (d, words) => d.folds.find((f) => f.on.includes(words));

test('looks the eye cannot tell apart are one look: a 12.0004px note folds into 12px, a #d1d2d5 fill into #d0d3d5', { timeout: 170000 }, async () => {
  const d = await shapeJson(['--url', `${await url()}same`]);
  const note = foldOn(d, 'Cancel any time.');
  assert.ok(note, JSON.stringify(d.folds.map((f) => f.on)));
  assert.equal(part(note.from, 1), '12.0004px'); assert.equal(part(note.to, 1), '12px');
  assert.deepEqual(note.changes.map((c) => c.property), ['font-size']);
  const chip = d.folds.find((f) => f.kind === 'box');
  assert.ok(chip, JSON.stringify(d.folds));
  assert.equal(part(chip.from, 1), '#d1d2d5'); assert.equal(part(chip.to, 1), '#d0d3d5');
  // the page's type sizes count 12 and 12.0004 as one size, carried by all four notes
  const near12 = d.recipe.type.filter(([s]) => Math.abs(s - 12) < 12 * 0.03);
  assert.equal(near12.length, 1, JSON.stringify(d.recipe.type)); assert.equal(near12[0][1], 4);
  // and what to fix first names the sizes, the one family the slip makes
  assert.ok(d.story.first.some((f) => f.family === 'sizes'), JSON.stringify(d.story.first.map((f) => f.family ?? f.what)));
});

test('a gap within 3% of the list\'s own is one step with it; a gap further off is not', { timeout: 170000 }, async () => {
  const base = await url();
  const [near, far] = await Promise.all([shapeJson(['--url', `${base}gap-near`]), shapeJson(['--url', `${base}gap-far`])]);
  // the step most gaps down the page keep: the list's
  const step = (d) => d.recipe.steps.down.reduce((a, b) => (b[1] > a[1] ? b : a));
  const [at, n] = step(near), [atFar, nFar] = step(far);
  assert.ok(Math.abs(at - atFar) <= 1, `${JSON.stringify(near.recipe.steps.down)} ${JSON.stringify(far.recipe.steps.down)}`);
  // nine labels, eight gaps between them: 24.5px of margin joins the step, 31px stands apart
  assert.equal(n, nFar + 1, `${JSON.stringify(near.recipe.steps.down)} ${JSON.stringify(far.recipe.steps.down)}`);
  assert.equal(near.recipe.steps.down.filter(([v]) => v > at && v <= at * 1.03 + 0.5).length, 0, JSON.stringify(near.recipe.steps.down));
  assert.deepEqual(near.misses.spaces, []);
});

test('a one-off look a px off its role folds into it; looks that say something are kept, each with its reason', { timeout: 170000 }, async () => {
  const base = await url();
  const d = await shapeJson(['--url', `${base}folds`]);
  // one fold: the 13px label, into the 14px the other labels share, by its font size alone
  assert.equal(d.folds.length, 1, JSON.stringify(d.folds.map((f) => f.on)));
  const [f] = d.folds;
  assert.ok(f.on.includes('Week starts on'), f.on);
  assert.deepEqual(f.changes.map((c) => [c.property, c.from, c.to]), [['font-size', '13px', '14px']]);
  // kept: an accent label, the current page, an underlined link, a label over its group, a lede, a big number
  const KEPT = ['Currency', 'Settings', 'Terms', 'Depots', 'Choose how the dispatch', '1,284'];
  for (const w of KEPT) assert.ok(!d.folds.some((x) => x.on.includes(w)), `${w} is not folded`);
  // the tidier sheet lists the fold with the declaration it changes, and each piece drawn once on purpose with its
  // reason and no declaration (the lede is its role's own look, so there is nothing to keep it from)
  const r = await plumber(['shape', '--url', `${base}folds`, '--system', '--wait', '0']);
  assert.equal(r.code, 0, r.stderr);
  const lines = r.stdout.split('\n'), at = (w) => lines.findIndex((l) => l.includes(`("${w}")`));
  const declares = (k) => /^\s*\*\s+font-size: 13px → /.test(lines[k + 1] ?? '');
  assert.ok(at('Week starts on') >= 0 && declares(at('Week starts on')), r.stdout);
  for (const w of ['Currency', 'Settings', 'Terms', 'Depots', '1,284']) {
    const k = at(w);
    assert.ok(k >= 0, `${w} is in the sheet\n${r.stdout}`);
    assert.ok(lines[k].split(`("${w}")`)[1].trim().length > 10, `${w} is said with its reason: ${lines[k]}`);
    assert.ok(!/^\s*\*\s+[a-z-]+: /.test(lines[k + 1] ?? ''), `${w} is kept, with no declaration to change: ${lines[k + 1]}`);
  }
});

test('what to fix first puts a messy page\'s drift families first, and says nothing on a tidy one', { timeout: 170000 }, async () => {
  const base = await url();
  const [messy, tidy] = await Promise.all([shapeJson(['--url', `${base}messy`]), shapeJson(['--url', `${base}tidy`])]);
  // the sizes and the greys a step off the page's own lead, each one finding for its family
  const top = messy.story.first.slice(0, 2);
  assert.ok(top.every((f) => f.family), JSON.stringify(messy.story.first.map((f) => [f.rank, f.family ?? f.what])));
  assert.deepEqual(top.map((f) => f.family).sort(), ['greys', 'sizes']);
  assert.ok(top.every((f) => f.changes.length >= 2), JSON.stringify(top.map((f) => f.changes)));
  assert.ok(messy.story.cues >= 6 && messy.story.findings >= 3, JSON.stringify({ cues: messy.story.cues, findings: messy.story.findings }));
  // the tidy page, the same page without the slips: nothing is an exception to its own recipe
  assert.equal(tidy.story.cues, 0); assert.deepEqual(tidy.story.first, []);
  // in the text, the list is the first section, numbered; on the tidy page the first section has no list
  const sections = (out) => out.split(/\n(?=[A-Z][A-Z ]{3,}(?:\s{2}|\n|$))/).slice(1);
  const [m, t] = await Promise.all([plumber(['shape', '--url', `${base}messy`, '--wait', '0', '--verbose']), plumber(['shape', '--url', `${base}tidy`, '--wait', '0', '--verbose'])]);
  assert.equal(m.code, 0, m.stderr); assert.equal(t.code, 0, t.stderr);
  const numbered = (s) => (s.match(/^\s+\d+\. /gm) ?? []).length;
  assert.equal(numbered(sections(m.stdout)[0]), Math.min(5, messy.story.first.length), sections(m.stdout)[0]);
  assert.equal(numbered(sections(t.stdout)[0]), 0, sections(t.stdout)[0]);
});
