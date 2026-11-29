// What a page keeps when it changes (docs/briefs/shape-engine.md, section 21.10). Pure: two readings of one page in,
// numbers out. A reading is { tree, units, texts }: the seen picture's tree, its units, and the words of each unit
// that is a block of text (null for the rest).
//
// A page made narrow is still the same page when three things hold, and each is a count. The things are the same
// things. They are read in the same order. And the ones that stood together still stand together. Nothing here
// knows what a breakpoint is: the two readings are compared as two shapes.
//
//   survives(wide, narrow) → {
//     wide, narrow    how many blocks of text each reading has
//     both            how many can be followed from one to the other: a block whose words appear once in each
//     gone, come      blocks only in the wide reading, and only in the narrow one (of those whose words appear once)
//     order: { same, swapped, movers: [{ text, against }] }
//                     every pair of followed blocks, by whether the two are read in the same order in both. The
//                     order of reading is the seen picture's own: its rows from the left, its columns from the top.
//                     `movers` are the blocks in the most swapped pairs, most first.
//     together: { wide, kept, made }
//                     pairs of followed blocks that stand in one row or column directly: how many when wide, how
//                     many of those still do when narrow, and how many pairs are new when narrow
//   }

function shape(read) {
  const order = [], group = new Map(); let node = 0;
  const walk = (n, parent) => {
    if (n.type === 'unit') { if (read.units[n.unit]?.kind === 'text') { order.push(n.unit); group.set(n.unit, parent); } return; }
    const mine = ++node; for (const c of n.children ?? []) walk(c, mine);
  };
  walk(read.tree, 0);
  const count = new Map(); for (const i of order) count.set(read.texts[i], (count.get(read.texts[i]) ?? 0) + 1);
  // only words that appear once can be followed: two "Read more" cannot be told apart
  const once = order.filter((i) => read.texts[i] && read.texts[i].length >= 3 && count.get(read.texts[i]) === 1);
  return { all: order.length, texts: once.map((i) => read.texts[i]), group: new Map(once.map((i) => [read.texts[i], group.get(i)])) };
}

export function survives(wide, narrow) {
  const a = shape(wide), b = shape(narrow), inA = new Set(a.texts), inB = new Set(b.texts);
  const both = a.texts.filter((t) => inB.has(t)), rank = new Map(b.texts.filter((t) => inA.has(t)).map((t, k) => [t, k]));
  let same = 0, swapped = 0; const moved = new Map();
  const wideTogether = new Set(), narrowTogether = new Set();
  for (let i = 0; i < both.length; i++) for (let j = i + 1; j < both.length; j++) {
    if (rank.get(both[i]) < rank.get(both[j])) same++;
    else { swapped++; for (const t of [both[i], both[j]]) moved.set(t, (moved.get(t) ?? 0) + 1); }
    if (a.group.get(both[i]) === a.group.get(both[j])) wideTogether.add(`${i}:${j}`);
    if (b.group.get(both[i]) === b.group.get(both[j])) narrowTogether.add(`${i}:${j}`);
  }
  const kept = [...wideTogether].filter((p) => narrowTogether.has(p)).length;
  return {
    wide: a.all, narrow: b.all, both: both.length, gone: a.texts.length - both.length, come: b.texts.length - both.length,
    order: { same, swapped, movers: [...moved].sort((x, y) => y[1] - x[1]).map(([text, against]) => ({ text, against })) },
    together: { wide: wideTogether.size, kept, made: narrowTogether.size - kept },
  };
}
