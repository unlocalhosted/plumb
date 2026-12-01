// Grouping as a probability (docs/briefs/shape-engine.md, section 21.11). Pure: the gaps of one row or column in, the
// chance that each gap is a break out.
//
// This is Bayesian hierarchical grouping (Froyen, Feldman and Singh 2015), which is Heller and Ghahramani's Bayesian
// hierarchical clustering put to work on what the eye groups. A row of things is taken as a mixture: some unknown
// number of groups made it. The row is built up from single things by joining neighbours, and every join is a test of two stories. One: these were made by one group.
// Two: they were made by the two groups already found. The chance of the first, given the gaps, is what comes back.
//
//   chances(gaps)  gaps: the space between each thing and the next, in order
//                  → null when there are fewer than two gaps (one gap has nothing to be set against), else
//                    { breaks: [chance that this gap is a break between two groups], spread }
//                    spread  how alike the gaps inside one group are taken to be, as a proportion (0.05 is
//                            "within five per cent of each other")
//
// How it is fitted to a page, so that nothing is picked by hand:
//   A group is defined by its gaps. The paper lets the kind of object be chosen for the problem (a bell curve of
//     places for clusters of dots, a stretched one for contours). For things set out in a row the object here is a
//     run whose inner gaps are alike in proportion: their logarithms come from one bell curve. Its middle is
//     unknown and integrated out. Its spread is the eye's own and is taken as known (see `eye` below): left
//     unknown, one sloppy group explains a row with three sizes of gap and nothing in it is a break. Proportion and not pixels, because the measured law of nearness
//     says grouping follows the ratio of two distances and nothing else (section 13).
//   The gap between two groups belongs to neither. It is explained as a gap that could be any size the row uses.
//   Before the gaps are looked at, each join is as likely to be one group as two. The paper's prior (a Dirichlet
//     process) is not used: built up a tree it grows surer that a large cluster is one group, so the same wide gap
//     was a break in a row of six and not in a row of thirteen. On a page a wide gap in a long even row stands out
//     more, not less.
//   Two things with one gap between them are not judged: there is nothing to set the gap against. With little to
//     go on the chances stay near the middle, which is the honest answer: three things evenly spaced come out at
//     about one in three for either gap, and six at next to nothing.
// Ours, with no source: defining a group by its gaps; taking the spread as known; the even prior at each join;
// joining across the narrowest gap first. The paper leaves these to whoever uses it.

const EVEN = Math.log(0.5); // before the gaps are looked at, one group and two are as likely as each other
const lse = (a, b) => (a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b)));

// The log chance of these gaps (as logarithms) under one group: a bell curve whose spread is the eye's, which is
// known, and whose middle could be anywhere the row's gaps are, which is integrated out.
function one(c, sum, sq, mu, spread, whole) {
  const v = spread * spread, mean = sum / c, within = Math.max(0, sq - sum * mean), wide = v + c * whole;
  return -(c / 2) * Math.log(2 * Math.PI * v) - within / (2 * v) + 0.5 * Math.log(v / wide) - (c * (mean - mu) ** 2) / (2 * wide);
}

function build(logs, spread, mu, whole) {
  const lone = (v) => one(1, v, v * v, mu, spread, whole); // a gap that belongs to no group
  // each cluster: how many things, its inner gaps as a count, a sum and a sum of squares, its tree's log chance,
  // and the prior's running term
  const row = logs.concat([0]).map((_, i) => ({ n: 1, c: 0, sum: 0, sq: 0, tree: 0, to: i, kids: null }));
  const join = (a, b) => {
    const v = logs[a.to], n = a.n + b.n, c = a.c + b.c + 1, sum = a.sum + b.sum + v, sq = a.sq + b.sq + v * v;
    const h0 = one(c, sum, sq, mu, spread, whole), h1 = a.tree + b.tree + lone(v);
    const tree = lse(EVEN + h0, EVEN + h1);
    return { n, c, sum, sq, tree, to: b.to, at: a.to, r: Math.exp(EVEN + h0 - tree), kids: [a, b] };
  };
  while (row.length > 1) {
    let best = -1, made = null;
    // Always across the narrowest gap left, so the tree is the order in which things would run together if every
    // one of them grew outward at the same rate: groups at every distance. The test then says, at each joining,
    // whether it made one group or left two. (Joining the likeliest pair first was tried: two lone things always
    // join at one half, which outranks any join the gaps argue against, and a section's last line was paired with
    // the next section's heading across the widest gap on the page.) Of gaps as narrow as each other, the likelier.
    for (let i = 0; i + 1 < row.length; i++) {
      const g = logs[row[i].to]; if (made && g > logs[row[best].to] + 1e-9) continue;
      const m = join(row[i], row[i + 1]); if (!made || g < logs[row[best].to] - 1e-9 || m.r > made.r) { made = m; best = i; }
    }
    row.splice(best, 2, made);
  }
  // A gap is a break when every cluster that holds both its sides is split: the cluster they first meet in, and
  // each larger one above it. So its chance is the product, down the tree, of each cluster's chance of being two.
  const breaks = new Array(logs.length).fill(0);
  const walk = (node, above) => { if (!node.kids) return; const split = above * (1 - node.r); breaks[node.at] = split; walk(node.kids[0], split); walk(node.kids[1], split); };
  walk(row[0], 1);
  return { breaks, evidence: row[0].tree, root: row[0] };
}

// gaps under half a pixel are a browser's rounding
const ROUND = 0.5;
// How wide "any size this row uses" is: the row's gaps from its narrowest to its widest, on the ratio scale, as the
// variance of a value anywhere in that range. It does not grow or shrink with how many things the row holds, so
// one wide gap among six is the same evidence as one among sixty.
const wide = (logs, spread) => Math.max(spread * spread, (Math.max(...logs) - Math.min(...logs)) ** 2 / 12);

// How alike the eye takes the gaps of one group to be. The pure distance law gives the odds of the farther grouping
// against the nearer as e^(-α(v/a - 1)), with α = 6.6 "a representative slope for our observers" (Kubovy, Holcombe
// and Wagemans 1998, Cognitive Psychology 35, read in full): at a ratio of 1.5 that is 27 to 1. So the floor is the
// spread at which a gap 1.5 times its four neighbours comes out a break 27 times in 28.
let floor = null;
const ALPHA = 6.6, ODDS = Math.exp(ALPHA * 0.5); // Kubovy, Holcombe and Wagemans 1998: 27 to 1 at a ratio of 1.5
const eye = () => {
  if (floor !== null) return floor;
  let lo = 0.005, hi = 0.5;
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (chances([1, 1, 1.5, 1, 1], mid).breaks[2] > ODDS / (ODDS + 1)) lo = mid; else hi = mid; }
  return (floor = (lo + hi) / 2);
};

export function chances(gaps, fixed = null) {
  if (gaps.length < 2) return null;
  const logs = gaps.map((g) => Math.log(Math.max(ROUND, g))), mu = logs.reduce((s, v) => s + v, 0) / logs.length;
  const spread = fixed ?? eye(), whole = wide(logs, spread);
  // Read from either end. Where joins are as likely as each other the tree depends on which is made first, and a
  // row has no first end: the two readings are averaged.
  const there = build(logs, spread, mu, whole).breaks, back = build([...logs].reverse(), spread, mu, whole).breaks.reverse();
  return { breaks: there.map((p, k) => Math.round(((p + back[k]) / 2) * 1000) / 1000), spread: Math.round(Math.expm1(spread) * 1000) / 1000 };
}

// The same reading as a tree of groups, for a picture of the page (section 21.11).
//   grouped(gaps)  → null when there are fewer than two gaps, else a nest of
//                    { things: [from, to] }                        a run of things whose gaps are alike: one group
//                    { parts: [nest, ...], sure, gap }             groups set apart from each other; `sure` is the
//                                                                  chance that they are apart, `gap` the narrowest
//                                                                  space between two of them
// A cluster the model takes for one group (a chance over one half) is a run. One it takes for two is two parts,
// and where a part is itself two parts set apart by a like space (within the ratio of section 13), the three
// stand on one level: a row of four cards is four parts, not two pairs.
export function grouped(gaps, level = 1.5) {
  if (gaps.length < 2) return null;
  const logs = gaps.map((g) => Math.log(Math.max(ROUND, g))), mu = logs.reduce((s, v) => s + v, 0) / logs.length, spread = eye();
  const { root } = build(logs, spread, mu, wide(logs, spread));
  const first = (n) => (n.kids ? first(n.kids[0]) : n.to), nest = (n) => {
    // two single things joined on no evidence either way (the closest pair, at exactly one half) are a pair
    if (!n.kids || n.r >= 0.5 - 1e-6) return { things: [first(n), n.to] };
    const here = gaps[n.at], parts = [];
    for (const k of n.kids.map(nest)) {
      if (k.parts && Math.max(k.gap, here) / Math.min(k.gap, here) < level) parts.push(...k.parts); else parts.push(k);
    }
    const flat = n.kids.map(nest).filter((k) => k.parts && Math.max(k.gap, here) / Math.min(k.gap, here) < level);
    return { parts, sure: Math.round(Math.min(1 - n.r, ...flat.map((k) => k.sure)) * 1000) / 1000, gap: Math.min(here, ...flat.map((k) => k.gap)) };
  };
  return nest(root);
}
