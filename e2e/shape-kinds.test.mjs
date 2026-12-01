// @tier browser
// `plumber shape` reading things built alike, through the real CLI in real Chromium, from pages a small server draws.
// Cases seen on 2026-12-01 (docs/briefs/shape-engine.md, section 21, the eleventh instrument; commit 7a2a68ba):
//   - among cards built alike, the one that lacks the shadow (or the corners) the others have is named, at its place
//   - across the pages of a site, one page's copy of a shared component that drifts (a space 2px wider, a title a
//     size smaller) is named with that page
// What is held is the JSON another tool reads. Wording is not pinned.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { servePages, shapeJson } from './helpers/shape.mjs';

const head = (title, css = '') => `<!doctype html><meta charset="utf-8"><title>${title}</title><style>body{margin:0;font:15px/22px system-ui;color:#1c1f24;background:#fff} main{max-width:760px;margin:40px auto;padding:0 24px} h1{font:600 32px/40px system-ui;margin:0 0 12px} p{margin:0 0 12px} ${css}</style>`;
const BODY = ['Every order gets a route the moment it is placed, and the route changes when the weather does.', 'Drivers see one list. Dispatch sees the same list, with the reasons beside each stop.',
  'Customers get a window of an hour, and a message when the van is two stops away.', 'Returns go on the same van. Nobody books them twice.',
  'Reports are a page, not a project: what was late, why, and what it cost.', 'It runs on the phones your drivers already have.'];
const PLANS = [['Starter', 'One van, one depot.'], ['Team', 'Up to ten vans.'], ['Fleet', 'Every van you run.'], ['Enterprise', 'Your own contract.']];
// four plan cards built alike; the third (`odd`) drawn with `css` of its own
const cards = (odd) => head('cards', `.grid{display:flex;flex-direction:column;gap:16px} .card{background:#fff;border:1px solid #e3e6ea;border-radius:12px;padding:20px;box-shadow:0 2px 8px rgba(16,24,40,.12)} .card.odd{${odd}} .card h3{font:600 16px/24px system-ui;margin:0 0 4px} .card p{margin:0;color:#5b6370;font-size:14px}`)
  + `<main><h1>Plans</h1><div class="grid">${PLANS.map(([name, what], k) => `<div class="card${k === 2 ? ' odd' : ''}"><h3>${name}</h3><p>${what}</p><p>From ${[0, 49, 199, 999][k]} a month.</p></div>`).join('')}</div></main>`;
// five pages of one site, each with the same help box between its paragraphs; on /p4 the space before its link is
// 2px wider, on /p5 its title is set a pixel smaller
const help = (k) => `<section class="help"><h3 style="font:600 ${k === 5 ? 16 : 17}px/24px system-ui;margin:0 0 8px">Need a hand?</h3><p style="margin:0 0 ${k === 4 ? 26 : 24}px;color:#5b6370">Write to the team that builds it.</p><a href="/contact" style="font-size:14px;color:#2453d6">Contact support</a></section>`;
const site = (k) => head(`p${k}`, '.help{background:#f3f4f6;border-radius:12px;padding:20px;margin:32px 0}')
  + `<main><h1>${['Routes', 'Drivers', 'Returns', 'Reports', 'Depots'][k - 1]}</h1>${BODY.slice(0, 3).map((w) => `<p>${w}</p>`).join('')}${help(k)}${BODY.slice(3).map((w) => `<p>${w}</p>`).join('')}</main>`;

const url = servePages({
  '/cards': cards('box-shadow:none'),
  '/corners': cards('border-radius:4px'),
  ...Object.fromEntries([1, 2, 3, 4, 5].map((k) => [`/p${k}`, site(k)])),
});

// the card a miss is on, by where it sits among the copies it is held against (0 for the first)
const which = (m) => Math.round(((m.at.y + m.at.h / 2 - m.among.y) / m.among.h) * PLANS.length - 0.5);

test('among cards built alike, the one without the shadow the others have is named at its place', { timeout: 170000 }, async () => {
  const d = await shapeJson(['--url', `${await url()}cards`]);
  const misses = d.regular.misses;
  assert.equal(misses.length, 1, JSON.stringify(misses));
  assert.ok(misses[0].among, JSON.stringify(misses[0]));
  assert.equal(which(misses[0]), 2, JSON.stringify(misses[0]));
  // a card is a box, not text: nothing about how its words are drawn is said
  assert.deepEqual(d.folds, []);
});

test('among cards built alike, the one with other corners is named at its place', { timeout: 170000 }, async () => {
  const d = await shapeJson(['--url', `${await url()}corners`]);
  const misses = d.regular.misses;
  assert.equal(misses.length, 1, JSON.stringify(misses));
  assert.equal(which(misses[0]), 2, JSON.stringify(misses[0]));
});

test('across a site, one page\'s copy of a shared component with a wider space or a smaller title is named with its page', { timeout: 170000 }, async () => {
  const base = await url();
  const d = await shapeJson(['--url', base, 'p1', 'p2', 'p3', 'p4', 'p5']);
  assert.equal(d.pages.length, 5);
  const { kinds, drift } = d.across.kinds;
  // the help box is one component, on every page
  const box = kinds.find((k) => k.words === 'Need a hand?');
  assert.ok(box && box.instances === 5, JSON.stringify(kinds.map((k) => [k.name, k.words, k.instances])));
  // two drifts: the space on one page, the title's size on another
  const gap = drift.find((x) => x.what === 'gap'), look = drift.find((x) => x.what === 'look');
  assert.ok(gap, JSON.stringify(drift));
  assert.equal(gap.by, 2); assert.equal(gap.of, 4);
  assert.ok(look, JSON.stringify(drift));
  assert.equal(look.words, 'Need a hand?'); assert.equal(look.by.split('|')[1], '16px'); assert.equal(look.shared.split('|')[1], '17px');
  assert.equal(drift.length, 2, JSON.stringify(drift));
  // each is named with the page whose copy drifted, and the component with the pages that build it
  assert.deepEqual(box.pages.map((a) => a && new URL(a).pathname), ['/p1', '/p2', '/p3', '/p4', '/p5'], JSON.stringify(box.pages));
  assert.equal(gap.page && new URL(gap.page).pathname, '/p4', JSON.stringify(gap));
  assert.equal(look.page && new URL(look.page).pathname, '/p5', JSON.stringify(look));
});
