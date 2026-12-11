/* ─────────────────────────────────────────────────────────
 * VERDICT · React Plumber overlay
 *
 * One element, one verdict (docs/briefs/insight-not-noise.md §1). Every engine's marks on an element (drift from the
 * server, craft from the page) are merged per facet through the tiers, and a fix is offered only after it has been
 * tried. So "applied" always means the element comes back quiet.
 *
 *  0. scope     (in craft.js, before the rules run) a special case whose `scope` covers the element is its authority,
 *               firing or not: the general rules it `refines` don't run there
 *  1. annotate  every mark gets a tier and facets: a craft mark from its rule, a drift mark from its property (the
 *               theme tier). Recorded marks (debt, exceptions) stand apart and are never merged
 *  2. refines   a special case folds the general rule it names when both fire on one facet
 *  3. rank      the rest by tier (0 access first), then confidence; a mark whose facets meet a kept mark folds into it
 *               as `also`. On a shared facet the theme (drift) outranks craft: its tokens are the allowed answers
 *  4. compose   a folded rule that runs `after` the kept one is run again on the page as the kept edit leaves it
 *               (Facts.with), and its class edit stacks on top: one edit answers both
 *  5. verify    before a craft fix is offered:
 *                 on the theme   every spacing or radius class it writes names one of the theme's steps; a numeric
 *                                or arbitrary one is rewritten to the nearest step in the rule's direction (`round`)
 *                 quiet          the kept rule, run again on the page as the fix leaves it, has nothing left to say
 *                 above          no rule of a higher tier starts firing on that page
 *               A fix that fails is withdrawn: the mark keeps its place and says why not (`whyNot`), with advice
 * ───────────────────────────────────────────────────────── */
import { TIER, facetOf, facetOfClass, tierOf } from './craft-facets.js';
import { classesOf } from './craft-read.js';

const FLOOR = 0.8;
const words = (v) => String(v ?? '').split(/\s+/).filter(Boolean);
// a class edit applied to a class list: `from` out, `to` in where the first of `from` stood (else at the end)
function applied(list, { from, to }) {
  const out = words(from), at = list.findIndex((c) => out.includes(c));
  const kept = list.filter((c) => !out.includes(c));
  // where the first removed class stood, counted among the classes that stay
  const where = at < 0 ? kept.length : list.slice(0, at).filter((c) => !out.includes(c)).length;
  kept.splice(where, 0, ...words(to).filter((c) => !kept.includes(c)));
  return kept;
}

const meets = (a, b) => a.some((f) => b.includes(f));
const folded = (m) => ({ rule: m.rule, what: m.what, title: m.title, because: m.because });
const rank = (m) => (m.family === 'craft' ? m.craft?.confidence ?? 0 : 1);

// what a verdict is given: the element's classes and style, its open marks, and whether the theme had loaded. The same
// again means the same verdict: verify reruns only element rules on the element as its fix leaves it (whole-page rules
// are skipped), so nothing else on the page changes it. A page of a thousand icons was judged again whole on each of
// 50 hand-offs, 115 s of a 167 s read (crafting-ui's icons, 2026-11-29)
const givenOf = (el, open, theme) => `${theme?.loaded ? 1 : 0}|${classesOf(el)}|${el.getAttribute('style') ?? ''}|${JSON.stringify(open.map((m) => [m.rule, m.ledger, m.text, m.value, m.title, m.craft?.confidence, m.craft?.suggest]))}`;

export function verdicts(items, { rules, facts, theme, memo }) {
  const byId = new Map(rules.map((r) => [r.id, r]));
  // a check can be written as two rules with one id (craft/scroll-cue: a half that reads the still page, a half that
  // reads what a scroll showed). byId keeps only the last; composing asks every half, or the one that has nothing to
  // say here answers for both and the folded finding is marked settled when it is not.
  const halves = new Map(); for (const r of rules) halves.set(r.id, [...(halves.get(r.id) ?? []), r]);
  return items.map((item) => {
    // recorded drift (debt, exceptions) is the past, kept as it is; only what is new is judged together
    const open = item.marks.filter((m) => m.family === 'craft' || m.ledger === 'new');
    const rest = item.marks.filter((m) => !open.includes(m));
    const given = memo && facts && theme && item.el ? givenOf(item.el, open, theme) : null, was = given && memo.get(item.el);
    if (was && was.given === given) return { ...item, marks: [...rest, ...was.marks] };
    const marks = open.map((m) => annotate(m, byId));
    const out = new Set();
    for (const m of marks) for (const g of marks) if (m !== g && !out.has(m) && m.refines.includes(g.rule) && meets(m.facets, g.facets)) { out.add(g); m.also.push(folded(g), ...g.also); }
    const kept = [], under = new Map(); // kept mark → the marks folded under it by rank
    for (const m of marks.filter((x) => !out.has(x)).sort((a, b) => a.tier - b.tier || rank(b) - rank(a))) {
      const over = m.facets.length ? kept.find((k) => meets(k.facets, m.facets)) : null;
      if (over) { over.also.push(folded(m), ...m.also); under.get(over).push(m); }
      else { kept.push(m); under.set(m, []); }
    }
    if (facts && theme) for (const k of kept) {
      if (k.family !== 'craft') continue;
      compose(k, under.get(k), item.el, halves, facts, theme);
      verify(k, item.el, byId, rules, facts, theme, marks);
    }
    // a craft mark folded under the theme's (drift outranks it on a shared facet) is still craft's to report: the
    // element shows one verdict, but `plumber check --page` names the insight with its fix tried like any other
    for (const k of kept) {
      if (k.family === 'craft') continue;
      const craft = under.get(k).filter((m) => m.family === 'craft');
      if (!craft.length) continue;
      if (facts && theme) for (const m of craft) verify(m, item.el, byId, rules, facts, theme, marks);
      Object.defineProperty(k, 'craftUnder', { value: craft, enumerable: false });
    }
    const keep = new Set(kept), mine = marks.filter((m) => keep.has(m));
    if (given) memo.set(item.el, { given, marks: mine });
    return { ...item, marks: [...rest, ...mine] };
  });
}

function annotate(m, byId) {
  if (m.facets) return { ...m, also: [...(m.also ?? [])] };
  if (m.family === 'craft') {
    const r = byId.get(m.rule) ?? {};
    return { ...m, tier: m.tier ?? r.tier ?? TIER.craft, facets: r.owns ?? [], once: r.once ?? 'ancestor', refines: r.refines ?? [], also: [] };
  }
  // a drift mark is about the property it sets (its class names it when the declaration doesn't)
  const facets = [...new Set([...(m.props ?? []).map(facetOf), facetOfClass(m.text ?? '')].filter(Boolean))].slice(0, 1);
  return { ...m, tier: tierOf(m.rule), facets, once: 'element', refines: [], also: [] };
}

// Runs each folded rule that comes `after` the kept one on the page as the kept edit leaves it, and stacks its edit.
function compose(k, folded, el, halves, facts, theme) {
  let edit = k.craft.suggest;
  // without the values the kept edit sets, the page it leaves can't be read: nothing is stacked on a guess
  if (edit?.kind !== 'class' || !folded.length || !edit.sets || !Object.keys(edit.sets).length || edit.target || edit.moves) return;
  let list = applied(words(classesOf(el)), edit), sets = { ...(edit.sets ?? {}) };
  const whys = [edit.why].filter(Boolean), composed = [], by = {}; // by: class → the rule that wrote it
  for (const f of folded) {
    const asked = (halves.get(f.rule) ?? []).filter((r) => r.after?.includes(k.rule));
    if (!asked.length) continue;
    const found = facts.with(el, { sets, classes: list.join(' ') }, (virtual) => asked.flatMap((rule) => { try { return rule.check({ el, facts: virtual }, theme) ?? []; } catch { return []; } }))
      .filter((x) => (x.confidence ?? 0) >= FLOOR);
    const again = found.find((x) => x.suggest?.kind === 'class' && words(x.suggest.from).every((c) => list.includes(c)));
    const note = k.also.find((a) => a.rule === f.rule);
    // still there but with no class to stack (advice): neither answered nor written, it keeps its own words
    if (!again) { if (note && !found.length) note.settled = true; continue; } // the kept edit already answers it
    list = applied(list, again.suggest);
    sets = { ...sets, ...(again.suggest.sets ?? {}) };
    for (const c of words(again.suggest.to)) by[c] = f.rule;
    if (again.suggest.why) whys.push(again.suggest.why);
    composed.push(f.rule);
    if (note) note.composed = true;
  }
  if (!composed.length) return;
  setEdit(k, el, list, { ...edit, why: whys.join('; '), sets, composed, by });
}

// The kept mark's edit as the difference between the element's classes now and `list`.
function setEdit(k, el, list, edit) {
  const before = words(classesOf(el));
  const from = before.filter((c) => !list.includes(c)).join(' '), to = list.filter((c) => !before.includes(c)).join(' ');
  k.craft = { ...k.craft, suggest: { ...edit, from, to } };
  k.action = `${from ? `Change \`${from}\` to` : 'Add'} \`${to}\`: ${edit.why}.`;
}

// ── verify ─────────────────────────────────────────────────

// The spacing and radius utilities a fix can write, the theme family their value comes from, and the style values
// they set (so the page as the fix leaves it can be read).
const SIDES = { p: ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'], px: ['paddingLeft', 'paddingRight'], py: ['paddingTop', 'paddingBottom'],
  pt: ['paddingTop'], pr: ['paddingRight'], pb: ['paddingBottom'], pl: ['paddingLeft'], ps: ['paddingLeft'], pe: ['paddingRight'],
  m: ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'], mx: ['marginLeft', 'marginRight'], my: ['marginTop', 'marginBottom'],
  mt: ['marginTop'], mr: ['marginRight'], mb: ['marginBottom'], ml: ['marginLeft'], gap: ['rowGap', 'columnGap'], 'gap-x': ['columnGap'], 'gap-y': ['rowGap'],
  'scroll-mt': ['scrollMarginTop'], size: ['width', 'height'], w: ['width'], h: ['height'] };
function utilityOf(cls) {
  const m = /^(!?)(-?)(gap-x|gap-y|scroll-mt|rounded(?:-[trblse]{1,2})?|size|[pm][xytrblse]?|gap|w|h)-(.+?)(!?)$/.exec(cls);
  if (!m) return null;
  const [, bang, neg, prefix, value, tail] = m;
  return { bang, neg, prefix, value, tail, family: prefix.startsWith('rounded') ? 'radius' : 'spacing' };
}
// a utility's value in px: a theme step by name, a numeric step through the project's --spacing, or an arbitrary length
function pxOf(u, theme) {
  const step = theme.scale(u.family).find((s) => s.short === u.value);
  if (step) return { px: step.px, named: true };
  if (/^\d+(\.\d+)?$/.test(u.value) && u.family === 'spacing' && theme.unit?.()) return { px: Number(u.value) * theme.unit(), named: false };
  const a = /^\[(-?\d+(?:\.\d+)?)px\]$/.exec(u.value);
  return a ? { px: Number(a[1]), named: false } : null;
}
// the theme's step for a value, in the direction the rule asks (down for "less", up for "at least", else nearest)
function stepFor(theme, family, px, round = 'nearest') {
  const steps = theme.scale(family).filter((s) => Number.isFinite(s.px));
  if (!steps.length) return null;
  const pick = round === 'down' ? steps.filter((s) => s.px <= px + 0.01).sort((a, b) => b.px - a.px)[0]
    : round === 'up' ? steps.filter((s) => s.px >= px - 0.01).sort((a, b) => a.px - b.px)[0]
    : steps.slice().sort((a, b) => Math.abs(a.px - px) - Math.abs(b.px - px))[0];
  return pick ?? null;
}

// Tries a craft mark's class fix and keeps it only when it is on the theme, leaves its own rule quiet, and wakes no
// rule of a higher tier. Otherwise the fix is withdrawn and the mark says why not.
function verify(k, el, byId, rules, facts, theme, before) {
  const edit = k.craft?.suggest;
  if (edit?.kind === 'token') return verifyToken(k, el, rules, facts, theme, before);
  if (edit?.kind !== 'class') return;
  const rule = byId.get(k.rule);
  // 1. on the theme: a numeric or arbitrary step is rewritten to the theme's own, when the theme names its steps
  let list = applied(words(classesOf(el)), edit), rewritten = false;
  // a fix whose values land on a child (edit.target: the icon inside a control) can't be read on the page as it would
  // be: what it moves is drawn inside the element, and the trial moves nothing. So with a fix that moves layout (edit.moves:
  // a bleed's negative margin), which the virtual page can't reflow. Both are untried here, like a fix that says
  // nothing of what it sets, and proved the honest way, by asking again once they are in.
  const sets = edit.target || edit.moves ? {} : { ...(edit.sets ?? {}) };
  for (const cls of words(edit.to)) {
    // a type step (letter spacing, line height, text size, weight) must be one the project's own theme names
    // (text-balance, text-pretty, text-left, text-ellipsis… are text utilities, not sizes)
    const t = /^!?text-(?:balance|pretty|wrap|nowrap|left|center|right|justify|start|end|ellipsis|clip)!?$/.test(cls) ? null : /^!?(tracking|leading|text|font)-([a-z0-9]+(?:-[a-z0-9]+)*)!?$/.exec(cls);
    if (t && theme.loaded) {
      const ns = { tracking: ['--tracking-'], leading: ['--leading-'], text: ['--text-'], font: ['--font-weight-'] }[t[1]];
      const said = { tracking: 'letter-spacing', leading: 'line-height', text: 'text size', font: 'weight' }[t[1]];
      const colour = t[1] === 'text' && theme.colors().some((c) => c.short === t[2]);
      // a theme that names no weights of its own leaves Tailwind's as the system: a weight the page already uses is the
      // answer, not a step to add (U34: the note said "use one of those", its action "add a step")
      const ownWeights = t[1] === 'font' && theme.scale('weight').some((x) => x.own);
      if (!colour && !ns.some((n) => theme.has(`${n}${t[2]}`)) && !(t[1] === 'font' && !ownWeights)) return withdraw(k, 'no-step', `Your theme has no ${said} step for this. Add one, then use it here.`);
      continue;
    }
    const u = utilityOf(cls);
    if (!u || !theme.scale(u.family).length) continue; // no named steps: the numeric scale is the system
    const v = pxOf(u, theme);
    if (!v || v.named) continue;
    if (Math.abs(v.px) < 1) continue; // under a pixel (a hairline's 0.5px) is a device pixel, not a step of the scale
    // a width or a height is a size, not a space: it is a named spacing step only when it is exactly one. Snapped to
    // the nearest, a 128px column became the theme's largest space, 24px (found on a test app, 2026-11-26). Otherwise
    // it is said on the project's numeric scale when it lands on it (w-32), or kept as written
    if (['w', 'h', 'size'].includes(u.prefix) && !theme.scale(u.family).some((s) => Math.abs(s.px - v.px) < 0.5)) {
      const unit = theme.unit?.();
      if (unit && Number.isInteger(v.px / unit)) { const next = `${u.bang}${u.neg}${u.prefix}-${v.px / unit}${u.tail}`; list = list.map((c) => (c === cls ? next : c)); rewritten = true; }
      for (const key of SIDES[u.prefix] ?? []) sets[key] = (u.neg ? -1 : 1) * v.px;
      continue;
    }
    // rounded the way the rule that wrote this class asks (a composed class keeps its own rule's direction)
    const writer = byId.get(edit.by?.[cls]) ?? rule;
    const step = stepFor(theme, u.family, v.px, writer?.round?.[u.prefix] ?? writer?.round?.['*'] ?? 'nearest');
    if (!step) return withdraw(k, 'no-step', `None of your ${u.family} steps is near ${Math.round(v.px)}px.`);
    const next = `${u.bang}${u.neg}${u.prefix}-${step.short}${u.tail}`;
    list = list.map((c) => (c === cls ? next : c));
    for (const key of SIDES[u.prefix] ?? []) sets[key] = (u.neg ? -1 : 1) * step.px;
    rewritten = true;
  }
  // 2. quiet, and 3. nothing above it wakes: every rule run again on the page as the fix leaves it. A fix that doesn't
  // say what it sets can't be read that way: it is checked against the theme only, and says so in its proof
  const triable = Object.keys(sets).length > 0;
  const touched = touchedBy(k, sets, rules);
  const after = facts.with(el, { sets, classes: list.join(' ') }, (virtual) => rules.flatMap((r) => {
    if (r.id !== k.rule && !(edit.composed ?? []).includes(r.id) && !((r.tier ?? TIER.craft) < k.tier) && !owned(r, touched)) return [];
    if (wholePage(r)) return [];
    try { return (r.check({ el, facts: virtual }, theme) ?? []).filter((f) => (f.confidence ?? 0) >= FLOOR).map((f) => ({ ...f, rule: r.id, tier: r.tier ?? TIER.craft })); } catch { return []; }
  }));
  const woke = wokeBy(after, before, k, el, rules, facts, theme, edit.composed);
  if (woke) return withdraw(k, 'higher-tier', (woke.what ? `That would bring a new problem: ${woke.what.charAt(0).toLowerCase()}${woke.what.slice(1)}.` : 'That would make it worse.'), woke.rule);
  if (triable && after.some((f) => f.rule === k.rule || (edit.composed ?? []).includes(f.rule))) return withdraw(k, 'no-step', 'None of your steps settles it.');
  if (rewritten) setEdit(k, el, list, { ...edit, sets, rewritten: true });
  k.proof = { theme: rewritten ? 'rewritten' : 'on', quiet: triable ? true : 'untried', above: triable ? 'clear' : 'untried' };
}

// A new token (docs/briefs/craft-spec.md §4 c): nothing on the page can wear it yet, so it is tried by what it sets.
// Kept, the mark still says the theme has no step here (`whyNot: 'no-step'`), and the suggestion says what fills it.
function verifyToken(k, el, rules, facts, theme, before) {
  const edit = k.craft.suggest, sets = edit.target || edit.moves ? {} : edit.sets ?? {};
  const triable = Object.keys(sets).length > 0;
  if (triable) {
    const touched = touchedBy(k, sets, rules);
    const after = facts.with(el, { sets }, (virtual) => rules.flatMap((r) => {
      if (r.id !== k.rule && !((r.tier ?? TIER.craft) < k.tier) && !owned(r, touched)) return [];
      if (wholePage(r)) return [];
      try { return (r.check({ el, facts: virtual }, theme) ?? []).filter((f) => (f.confidence ?? 0) >= FLOOR).map((f) => ({ ...f, rule: r.id, tier: r.tier ?? TIER.craft })); } catch { return []; }
    }));
    const woke = wokeBy(after, before, k, el, rules, facts, theme);
    if (woke) return withdraw(k, 'higher-tier', (woke.what ? `That would bring a new problem: ${woke.what.charAt(0).toLowerCase()}${woke.what.slice(1)}.` : 'That would make it worse.'), woke.rule);
    if (after.some((f) => f.rule === k.rule)) return withdraw(k, 'no-step', 'None of your steps settles it.');
  }
  k.whyNot = 'no-step';
  k.action = edit.text;
  k.proof = { theme: 'new', quiet: triable ? true : 'untried', above: triable ? 'clear' : 'untried' };
}

// A rule that speaks once for the whole page (no h1, a font with no font-display) can't be woken by one element's
// classes, and can't be asked in the trial: the trial's page is the one element, so to such a rule that element is the
// page's root and it answered for the whole page there (it withdrew a z-index fix as "a page with no main heading")
// (marked by pageWide in html-rules.js; reading the census alone is not it: a weight or grey rule reads the page's
// counts but judges one element)
const wholePage = (r) => r.page === true;
// A higher-tier finding the fix would wake: one the page as it is doesn't have. The element's own marks are not enough
// to say so: a page-wide rule (a font with no font-display) answers for every element but is marked once, on the page's
// root, so it looked new after any fix and withdrew a z-index fix that had nothing to do with fonts (journey 110). A
// finding counts as woken only when the same rule, asked the same way on the real page, is quiet.
// The properties a fix changes: what its own rule owns, and what the fix sets. A rule of any rank that owns one of them
// is asked in the trial too: plumber offered "Use weight 800" for a weight the page barely uses, and its own tell then
// said "Set at weight 800" (an extra-heavy weight); only rules ranked above the fix were asked (journey 116)
const kebab = (p) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
function touchedBy(k, sets, rules) {
  const own = rules.find((r) => r.id === k.rule)?.owns ?? [];
  return new Set([...own, ...Object.keys(sets ?? {}).map(kebab)]);
}
const owned = (r, touched) => (r.owns ?? []).some((p) => touched.has(p));
function wokeBy(after, before, k, el, rules, facts, theme, composed = []) {
  const was = new Set(before.map((m) => m.rule));
  const already = new Map();
  const firesNow = (id) => {
    if (!already.has(id)) {
      // every rule with this id: a check written as two rules (a still half and a half that reads a probe) fires when
      // either does. Asking only the first called a finding new when its other half already had it on the real page
      let fires = false;
      for (const r of rules.filter((x) => x.id === id)) { try { fires ||= (r.check({ el, facts }, theme) ?? []).some((f) => (f.confidence ?? 0) >= FLOOR); } catch { /* a rule that throws on the real page says nothing about it */ } }
      already.set(id, fires);
    }
    return already.get(id);
  };
  return after.find((f) => f.rule !== k.rule && !composed.includes(f.rule) && !was.has(f.rule) && !firesNow(f.rule)) ?? null;
}

function withdraw(k, whyNot, text, by) {
  k.whyNot = whyNot;
  if (by) k.whyNotBy = by;
  k.craft = { ...k.craft, suggest: { kind: 'advice', text, whyNot } };
  k.action = text;
}
