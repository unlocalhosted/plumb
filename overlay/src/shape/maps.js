// What a look leaves unsaid (docs/briefs/shape-engine.md, section 21.12). Pure: the page's things in, bits out.
//
// The engine's first idea is two pictures of one page: what it looks like it means, and what it means. Here that
// is one comparison and no list of rules. Every thing on the page is sorted twice: by how it is drawn, and by what
// it does. If how a thing is drawn settled what it does, each set of things drawn alike would do one thing. Where a
// set does several, a reader who has seen how the thing is drawn still does not know what it does, and how much
// they do not know is a number: the entropy of what the set's things do, in bits, times how many things there are.
// (Category theory calls this asking whether the map from looks to deeds is a function, and a thesis by Zheplinska
// (2024) models an interface as exactly these two structures joined by a pullback. The bits are Shannon's.)
//
//   unsaid(things)  things: [{ look, role, kind, scope, carrier, named }]
//                     look     everything drawn about it, as one string
//                     role     what it does: 'plain' | 'heading' | 'page' | 'jump' | 'leaves' | 'control' ('heading':
//                              plain text the page's markup calls a heading). 'part' and 'here' are
//                              left out: a piece of a larger link, and the link to the page you are on
//                     kind     'text' | 'box'; scope: 'ground' or inside boxes. A look is only compared among
//                              things of one kind that sit the same way, as in alike.js
//                     carrier  the link or control it is inside, or -1: the pieces of one link drawn one way are
//                              one thing
//                     named    on a thing that leaves the site: its own word says where it goes. Such a thing is
//                              left out, because the reader does know (the expert's own limit)
//                   → { things, told, bits, sets }
//                     things  how many were compared
//                     told    of all there is to know about what the page's things do, the share that how they
//                             are drawn settles (1 when every look does one thing)
//                     bits    what is left unsaid, in bits, over the whole page
//                     sets    the looks that leave something unsaid, most bits first:
//                             [{ bits, each, saved, members: [index], does: [[role, [index]]] }]  `does` most common
//                             first; `saved`: the evidence that the look is a rule its odd things break
//                     ways    the other way round, for things that can be pressed: [role, kind, [[index]...]], each
//                             inner list the things of that deed drawn one way, the commonest way first
// A set of fewer than LEAST things is not reported: two things that differ are two things.

import { bits as whole } from './chance.js';

const LEAST = 3;
const entropy = (counts) => { const n = counts.reduce((s, c) => s + c, 0); return counts.reduce((s, c) => (c ? s - (c / n) * Math.log2(c / n) : s), 0); };

export function unsaid(things) {
  const seen = new Set(), kept = [];
  things.forEach((t, i) => {
    if (!t.look || !['plain', 'heading', 'page', 'jump', 'leaves', 'control'].includes(t.role) || (t.role === 'leaves' && t.named)) return;
    if (t.carrier >= 0) { const k = `${t.carrier}|${t.look}`; if (seen.has(k)) return; seen.add(k); }
    kept.push(i);
  });
  const by = (list, key) => { const m = new Map(); for (const i of list) { const k = key(things[i]); (m.get(k) ?? m.set(k, []).get(k)).push(i); } return m; };
  const base = entropy([...by(kept, (t) => t.role).values()].map((l) => l.length)) * kept.length;
  let bits = 0; const sets = [], share = new Map([...by(kept, (t) => t.role)].map(([role, l]) => [role, l.length / kept.length]));
  for (const members of by(kept, (t) => `${t.kind}|${t.scope === 'ground' ? 'ground' : 'boxed'}|${t.look}`).values()) {
    const does = [...by(members, (t) => t.role)].sort((a, b) => b[1].length - a[1].length); if (does.length < 2) continue;
    const each = entropy(does.map(([, l]) => l.length)); bits += each * members.length;
    // Is the look a rule that a few things break, or no rule at all (section 21.23)? Three ways to write what the
    // set's things do. With no rule, each is written by how common its deed is on the whole page, or by the
    // look's own mix of deeds (the entropy above, and the mix itself: one of the ways n things split over the
    // page's deeds). With a rule: which deed the look stands for, how many things break it, which ones, and what
    // each of those does. `saved` is how much shorter the rule is than the shorter of the other two. Above nothing, the odd things are slips from a rule; below, the look was
    // never tied to one deed, and nothing says anybody meant it to be.
    const n = members.length, odd = n - does[0][1].length, cost = (role, without) => -Math.log2((share.get(role) ?? 1 / kept.length) / (without ? Math.max(1e-9, 1 - (share.get(without) ?? 0)) : 1));
    let which = 0; for (let i = 1; i <= odd; i++) which += Math.log2((n - odd + i) / i);
    const pick = (m, r) => { let v = 0; for (let i = 1; i <= r; i++) v += Math.log2((m - r + i) / i); return v; }, mix = each * n + pick(n + share.size - 1, share.size - 1);
    const none = Math.min(mix, does.reduce((s, [role, l]) => s + l.length * cost(role), 0)), rule = Math.log2(Math.max(2, share.size)) + whole(odd) + which + does.slice(1).reduce((s, [role, l]) => s + l.length * cost(role, does[0][0]), 0);
    if (members.length >= LEAST) sets.push({ bits: Math.round(each * members.length * 10) / 10, each: Math.round(each * 100) / 100, saved: Math.round((none - rule) * 10) / 10, members, does });
  }
  // the other way round: one kind of deed, and the looks it is given. Each is [role, [[members drawn one way], ...]]
  // with the commonest look first. A look used once for a deed that has a common look is where a page has drifted.
  const ways = [...by(kept.filter((i) => things[i].role !== 'plain'), (t) => `${t.kind}|${t.role}`)].map(([k, members]) => [k.split('|')[1], k.split('|')[0], [...by(members, (t) => t.look).values()].sort((a, b) => b.length - a.length)]).sort((a, b) => b[2].length - a[2].length);
  return { things: kept.length, told: base ? Math.round((1 - bits / base) * 100) / 100 : 1, bits: Math.round(bits * 10) / 10, sets: sets.sort((a, b) => b.bits - a.bits), ways };
}
