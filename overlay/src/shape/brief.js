// The reading as a person reads it (`plumber shape`): what to change, most telling first, and nothing else. Pure: the
// reading's plain data in (run.js `shapeRun`), words out. The whole reading is `plumber shape --verbose` (run.js
// `formatShape`).
//
// Why it is apart (2026-12-29): the full report ran to 126 lines of bits on one page, and its own advice could
// disagree with what `--write` wrote (13px → 14px in one, 13px → 12px in the other), so nobody could act on it. The
// brief is the list `--write` works from (`folds`), so what is read here is what would be written. To it are added
// only the claims that held when they were checked by eye on eight live pages:
//   - values nobody can tell apart (`twin`, survey.js): one colour, size or corner written twice; `--write` writes these too
//   - a label off the line its list keeps (rows.js), and an edge whose fix was found in the code
//   - the button the first screen is drawn round, or that none is
//
//   formatBrief(reading) → string

import { offLine } from './chance.js';
import { rowLine } from './rows.js';

const CHANGE = { // how each property is headed, and which part of a look (read.js) holds its value: [text, box]
  'font-size': ['Text sizes', 1, null], 'font-weight': ['Text weights', 2, null], color: ['Text colours', 3, null], 'font-family': ['Typefaces', 0, null],
  'background-color': ['Fills', null, 1], 'border-color': ['Outlines', null, 2], 'border-radius': ['Corners', null, 3],
};
// how close two values are that are under one step apart (chance.js `told`: a pixel under 33px, 3% above)
const CLOSE = { 'font-size': 'under a step apart', 'border-radius': 'under a step apart', 'font-weight': 'less than one weight apart' };
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const cut = (t, n) => { if (t.length <= n) return t; const k = t.lastIndexOf(' ', n); return `${t.slice(0, k > n * 0.6 ? k : n).replace(/[\s,;:&-]+$/, '')}…`; };

// a value as a person would say it: a size to a tenth of a pixel (10.99px is 11px), a corner in px, an outline's colour without its width
const shown = (property, v) => (property === 'font-size' && parseFloat(v) > 0 ? `${Math.round(parseFloat(v) * 10) / 10}px` : property === 'border-radius' ? (Number.isFinite(parseFloat(v)) ? `${parseFloat(v)}px` : null) : property === 'border-color' ? (v ?? '').split(' ').pop() : property === 'font-family' ? (v ?? '').split(',')[0] : v);
const valueOf = (property, look, kind) => { const j = CHANGE[property]?.[kind === 'box' ? 2 : 1]; return j == null ? null : shown(property, (look ?? '').split('|')[j]); };

// how many values of a property the page draws with, counted on its looks
function used(d) {
  const sets = Object.fromEntries(Object.keys(CHANGE).map((k) => [k, new Set()]));
  for (const r of d.roles?.list ?? []) {
    if (r.kind === 'picture') continue;
    for (const l of r.looks ?? []) for (const k of Object.keys(CHANGE)) { const v = valueOf(k, l.look, r.kind); if (v && !(k === 'border-radius' && parseFloat(v) >= 1000)) sets[k].add(v); }
  }
  return sets;
}

// where a piece is written, from its stamp (src/App.jsx:158:9#hash)
const place = (c) => { const at = /^(.*?):(\d+):\d+/.exec(c.written?.at ?? ''); return at ? `${at[1]}:${at[2]}` : ''; };

export function findings(d) {
  const groups = new Map(), add = (property, row) => (groups.get(property) ?? groups.set(property, []).get(property)).push(row);
  for (const f of d.folds ?? []) {
    const parts = (f.changes ?? []).map((c) => ({ ...c, a: valueOf(c.property, f.from, f.kind) ?? c.from, b: valueOf(c.property, f.to, f.kind) ?? c.to })).filter((c) => CHANGE[c.property] && c.a !== c.b);
    if (!parts.length) continue;
    // a look changed in several parts is one thing to do, said under its first
    const words = /^<([\w-]+)> (".*")$/.exec(f.on ?? ''), said = words && JSON.parse(words[2]);
    add(parts[0].property, { change: parts.map((c) => `${c.a} → ${c.b}`).join(', '), what: said ? `"${cut(said, 28)}"` : words ? `a <${words[1]}>` : '', more: Math.max(0, (f.pieces ?? 1) - 1), at: place({ written: { at: f.at } }) || place(parts[0]), from: parts[0].a, sure: f.odds?.sure ?? 0.5, pieces: f.pieces ?? 1, ...(f.twin ? { twin: CLOSE[parts[0].property] ?? 'two colours nobody can tell apart' } : {}) });
  }
  // the same change asked of several looks is one line, said by the look most pieces wear: pieces that only take a value
  // from the text round them (three names inside a sentence) go with the sentence
  for (const [property, rows] of groups) {
    const by = new Map();
    for (const r of rows.sort((a, b) => Number(!!a.twin) - Number(!!b.twin) || b.pieces - a.pieces)) {
      const had = r.twin && by.get(r.change); if (had) { had.pieces += r.pieces; had.more += r.pieces; had.at ||= r.at; } else by.set(by.has(r.change) ? r : r.change, r);
    }
    groups.set(property, [...by.values()]);
  }
  const list = [...groups].map(([property, rows]) => ({ property, rows: rows.sort((a, b) => b.pieces * b.sure - a.pieces * a.sure), weight: rows.reduce((s, r) => s + r.pieces * r.sure, 0) })).sort((a, b) => b.weight - a.weight);
  // things off a line, where the reading can name what puts them back: a label in a list (rows.js), and an edge whose
  // declaration was found (code.js). The rest of what misses the page's lines and spaces is a hint, and is counted
  const edges = (d.misses?.edges ?? []).filter((e) => e.code?.found && offLine(e));
  const off = [
    ...(d.rows ?? []).map((x) => ({ says: rowLine(x), at: '' })),
    ...edges.map((e) => ({ says: `"${cut(e.what, 40)}" is ${Math.abs(e.by)}px off the ${e.edge} that ${e.keep} of the ${e.of} things in its ${e.in} share; ${e.code.property} ${e.code.from} → ${e.code.to} puts it back`, at: place(e.code) })),
  ];
  const maybe = (d.story?.first ?? []).filter((f) => !f.family && !f.kinds?.includes('row') && f.likely >= 0.75 && !edges.some((e) => e.what === f.what)).length;
  return { list, off, maybe: maybe + (d.doubts?.length ?? 0) };
}

export function formatBrief(d) {
  const out = [`${d.address}  at ${d.width} wide`];
  // a tracker or a status badge that does not answer changes nothing on the page; an app whose data never came draws little
  if (d.failed?.length && d.things < 30) out.push(`While it loaded, ${many(d.failed.length, 'connection')} failed (${d.failed.slice(0, 3).join(', ')}${d.failed.length > 3 ? ', …' : ''}). If this is a loading or error screen, that is what was read.`);
  const { list, off, maybe } = findings(d), count = used(d), n = list.reduce((s, g) => s + g.rows.length, 0) + off.length;
  out.push('');
  if (!n) out.push(`Nothing here looks like a slip. The page draws its ${many(d.things, 'thing')} with ${many(count['font-size'].size, 'text size')}, ${many(count['font-weight'].size, 'weight')} and ${count['border-radius'].size ? many(count['border-radius'].size, 'corner size') : 'no rounded corners'}.`);
  else out.push(`${many(n, 'thing')} to fix.${list.length ? ' Each value below sits next to one the page already uses.' : ''}`);
  let k = 0;
  for (const g of list) {
    const total = count[g.property].size, [name] = CHANGE[g.property], rows = g.rows.slice(0, 6), wide = Math.min(44, Math.max(...rows.map((r) => r.change.length)));
    out.push('', `${++k}. ${name}: ${total} on this page, ${new Set(g.rows.map((r) => r.from)).size} too close to another`);
    for (const r of rows) out.push(`   ${r.change.padEnd(wide)}  ${r.what}${r.more ? ` and ${r.more} more like it` : ''}${r.twin ? `; ${r.twin}` : ''}${r.at ? `  ${r.at}` : ''}`);
    if (g.rows.length > rows.length) out.push(`   and ${g.rows.length - rows.length} more`);
  }
  if (off.length) {
    out.push('', `${++k}. Off its line`);
    for (const f of off.slice(0, 5)) out.push(`   ${f.says}${f.at ? `  ${f.at}` : ''}`);
    if (off.length > 5) out.push(`   and ${off.length - 5} more`);
  }
  const a = d.eye?.action;
  if (a || d.eye?.pressable) out.push('', a ? `The first screen's main button is "${cut(a.what ?? a.named ?? 'one with no words', 40)}"${a.others?.length ? `. ${a.others.slice(0, 3).map((o) => `"${cut(o ?? 'one with no words', 24)}"`).join(' and ')} ${a.others.length === 1 ? 'is' : 'are'} drawn as strongly` : ''}.` : 'No button stands out on the first screen.');
  const drawings = (d.shown ?? []).filter((s) => s.why === 'drawn').length;
  if (drawings) out.push(`${many(drawings, 'drawing')} of a product's screen on it ${drawings === 1 ? 'was' : 'were'} left out: nothing in ${drawings === 1 ? 'it' : 'them'} can be used.`);
  const mine = list.some((g) => g.rows.some((r) => r.at));
  out.push('');
  if (maybe) out.push(`${many(maybe, 'weaker hint')} ${maybe === 1 ? 'is' : 'are'} in the full reading.`, '');
  if (mine) out.push('Write what is safe to write, with one undo: plumber shape --write');
  if (n) out.push('See them on the page:                       plumber shape --live');
  out.push('Everything it measured:                     plumber shape --verbose');
  return `${out.join('\n')}\n`;
}
