/**
 * Whether each kind of the app's design system holds together (docs/briefs/token-jobs.md §12). The trigger for an
 * offer is incoherence, never low coverage: a coherent set of tokens the code ignores needs the fix path, not a new
 * system. So coherence is judged on the declared tokens, and coverage is shown beside it.
 *
 * - missing: no project tokens of this kind (framework defaults, page measures and component nudges left out)
 * - incoherent: the tokens don't hold together (the measures below; their thresholds are first guesses, checked
 *   against the fixtures and crafting-ui before an offer ships)
 * - coherent: none of those
 */
import type { Decision, Report } from '../report.js';
import { pixels } from '../decisions/resolve.js';
import { colorDistance, oklab } from '../rules/families.js';
import { detectScale, rankFit } from '../../overlay/src/scale.js';
import type { Kind } from './catalog.js';

export type Rating = 'missing' | 'incoherent' | 'coherent';
export interface KindHealth {
  kind: Kind;
  rating: Rating;
  /** false when --align would offer nothing to fit (colour with a main key that has no hue) */
  offerable?: false;
  /** the declared tokens it was judged on */
  tokens: number;
  /** no shared scale, but places read tokens that each belong to one component (`--mu-r-mark-chip-z`) */
  perComponent?: number;
  /** places styled from tokens, of all places of this kind */
  coverage: { used: number; total: number; share: number };
  /** what makes it incoherent (or what holds it together), in plain words */
  why: string[];
}

const KINDS: Kind[] = ['spacing', 'type', 'color', 'radius', 'motion', 'z'];
const roleWord = /^--text-(display|headline|title|body|label)-(small|medium|large)$/;
const ms = (value: string) => { const m = /^(-?\d*\.?\d+)(ms|s)$/.exec(value.trim()); return m ? Number(m[1]) * (m[2] === 's' ? 1000 : 1) : undefined; };
// a token whose variable changes with a colourway (`--color-ink: var(--mu-ink)`, redefined under
// [data-mu-colorway="graphite"]) has no single resolved value: judged on its `:root` one, the default the page opens in
let rootValues = new Map<string, string>();
const followRoot = (value: string, depth = 0): string => {
  const ref = /^\s*var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)\s*$/.exec(value)?.[1];
  return ref && depth < 6 && rootValues.has(ref) ? followRoot(rootValues.get(ref)!, depth + 1) : value;
};
const valueOf = (d: Decision) => d.resolved !== undefined ? String(d.resolved) : followRoot(String(d.value));
/**
 * The main key's colour, named by role rather than as a Tailwind colour: `--mu-primary-bg: linear-gradient(#38383C,
 * #252528)`. Its colours, and whether they carry a hue: a graphite primary is a brand too, one with no hue to build on.
 */
export function primaryKey(report: Report): { name: string; colours: string[]; neutral: boolean } | undefined {
  for (const d of report.declarations) {
    if (!d.prop.startsWith('--') || d.sourceOrigin === 'framework') continue;
    if (!/(?:^|-)(?:primary|brand)(?:-(?:bg|background|fill|surface|color|base))?$/.test(d.prop.slice(2))) continue;
    if (d.when.some(w => w.kind === 'media') || d.when.some(w => w.kind === 'selector' && !/^(?::root|html|:host)$/.test(w.text.trim()))) continue;
    const value = followRoot(d.value);
    const colours = [...value.matchAll(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^)]*\)/gi)].map(m => m[0]).filter(c => oklab(c));
    if (!colours.length) continue;
    const neutral = colours.every(c => { const l = oklab(c)!; return Math.hypot(l[1]!, l[2]!) < 0.03; });
    return { name: d.prop, colours, neutral };
  }
  return undefined;
}
let hasPrimaryKey = false;
/**
 * A scale named by step (`--spacing-mu-space-0` … `-80`) beside tokens named by purpose (`--spacing-mu-related`,
 * a column's minimum): the stepped ones are the scale, with the purpose tokens that point at them. The rest are
 * decisions of their own, not steps (MetalUI: 14 steps, not 35).
 */
function steppedCore(tokens: Decision[]): Decision[] {
  const groups = new Map<string, Decision[]>();
  for (const d of tokens) {
    const stem = /^(.*)-\d+(?:\.\d+)?$/.exec(d.name)?.[1];
    if (stem) groups.set(stem, [...groups.get(stem) ?? [], d]);
  }
  const core = [...groups.values()].sort((a, b) => b.length - a.length)[0];
  if (!core || core.length < 5 || core.length === tokens.length) return tokens;
  const names = new Set(core.map(d => d.name));
  const raw = (d: Decision) => rootValues.get(d.name) ?? String(d.value);
  const pointing = tokens.filter(d => !names.has(d.name) && [...raw(d).matchAll(/var\(\s*(--[\w-]+)/g)].some(m => names.has(m[1]!) || [...names].some(n => rootValues.get(n) === `var(${m[1]})`)));
  return [...core, ...pointing];
}
/** Springs written as `linear()` curves, each with its length beside it: a motion system of named springs. */
function springs(report: Report): string[] {
  const names = new Set<string>(), all = new Set<string>();
  for (const d of report.declarations) {
    if (!d.prop.startsWith('--') || d.sourceOrigin === 'framework') continue;
    all.add(d.prop);
    if (/^\s*linear\(\s*[-\d.]+\s*,[^)]*,[^)]*,/.test(d.value) && !/(?:^|-)r-/.test(d.prop)) names.add(d.prop);
  }
  // a spring is a curve with its own length beside it (`--mu-spring-part` and `--mu-spring-part-d`); a lone curve is
  // an easing, counted only when no curve has a length
  const paired = [...names].filter(n => ['-d', '-duration', '-dur', '-ms', '-time'].some(s => all.has(`${n}${s}`)));
  return paired.length >= 3 ? paired : [...names];
}
function readRootValues(report: Report): void {
  rootValues = new Map();
  for (const d of report.declarations) {
    if (!d.prop.startsWith('--') || rootValues.has(d.prop)) continue;
    const selectors = d.when.filter(w => w.kind === 'selector').map(w => w.text.trim());
    if (d.when.some(w => w.kind === 'media' || w.kind === 'supports') || selectors.some(s => s !== ':root' && s !== 'html' && s !== ':host')) continue;
    rootValues.set(d.prop, d.value);
  }
}
const pairsWithin = (xs: number[], gap: number) => { const s = [...xs].sort((a, b) => a - b); let n = 0; for (let i = 1; i < s.length; i++) if (s[i]! - s[i - 1]! <= gap) n++; return n; };

/** The tokens a kind is judged on: the project's own, without framework defaults, component nudges or page measures. */
export function systemTokens(report: Report, kind: Kind, readable = true): Decision[] {
  const seen = new Set<string>();
  return [...report.decisions, ...report.decisionInventory ?? []].filter(d => {
    if (seen.has(d.name) || d.origin === 'framework' || d.family !== kind) return false;
    seen.add(d.name);
    // one component's own values (MetalUI's `--mu-r-toolbar-self-pad`) are not the app's scale
    if (d.scope || d.namedFor || d.layer === 'component' || d.layer === 'layout') return false;
    // `readable: false` asks for the tokens whose values plumber can't measure too (`clamp()`, `light-dark()`)
    const read = (ok: boolean) => !readable || ok;
    if (kind === 'type') return /^--text-[\w-]+$/.test(d.name) && !d.name.includes('--', 2) && read(pixels(valueOf(d)) !== undefined);
    if (kind === 'radius') return /^--radius/.test(d.name) && read(pixels(valueOf(d)) !== undefined);
    // a stagger or delay is a gap between moves, and `--default-transition-duration` is Tailwind's setting, not a speed
    if (kind === 'motion') return read(ms(valueOf(d)) !== undefined) && !/stagger|delay|^--default-/.test(d.name);
    if (kind === 'spacing') return read(pixels(valueOf(d)) !== undefined);
    if (kind === 'color') return read(!!oklab(valueOf(d)));
    return true;
  });
}

export function systemHealth(report: Report): KindHealth[] {
  readRootValues(report);
  hasPrimaryKey = !!primaryKey(report);
  return KINDS.map(kind => {
    const all = systemTokens(report, kind), c = report.coverage[kind];
    const tokens = kind === 'spacing' || kind === 'radius' ? steppedCore(all) : all;
    const coverage = { used: c?.fromDecisions ?? 0, total: c?.total ?? 0, share: c?.total ? Math.round((c.fromDecisions / c.total) * 100) / 100 : 0 };
    if (!tokens.length) {
      // tokens plumber can't measure (a fluid `clamp()` scale, `light-dark()` colours) are a system it can't judge, never a missing one
      const unread = kind === 'z' ? [] : systemTokens(report, kind, false);
      if (unread.length) return { kind, rating: 'coherent', tokens: unread.length, coverage, why: [`${unread.length} tokens whose values plumber can't measure (${[...new Set(unread.map(d => /^\s*([\w-]+)\(/.exec(valueOf(d))?.[1]).filter(Boolean))].slice(0, 3).join(', ') || 'computed'}), so not judged`] };
    }
    // Tailwind's numeric spacing is a 4px scale the project uses through `p-4`: a project with no spacing tokens of
    // its own but that base in force is not missing a scale
    if (kind === 'spacing' && !tokens.length && report.numericSpacing && !report.numericSpacing.replaced)
      return { kind, rating: 'coherent', tokens: 0, coverage, why: [`your spacing is Tailwind's numeric scale (${report.numericSpacing.unit.value} a step)`] };
    // text sizes kept as font shorthands (`--mu-type-stat: 600 24px/28px var(--mu-sans)`), shipped through utilities
    // rather than `--text-*`: one size each, judged as the type system they are
    if (kind === 'type' && !tokens.length) {
      const shorthands = fontShorthands(report);
      if (shorthands.length >= 3) {
        const why = roleNamed(shorthands.map(s => s.name)) ? [] : judgeSizes(shorthands.map(s => s.px));
        return { kind, rating: why.length ? 'incoherent' : 'coherent', tokens: shorthands.length, coverage,
          why: why.length ? why : [`${shorthands.length} type roles by name, each a font shorthand (${shorthands.slice(0, 4).map(s => `${s.name.replace(/^--(?:[\w]+-)*?(?:type|text|font)-/, '')} ${s.px}px`).join(', ')}${shorthands.length > 4 ? ' …' : ''})`] };
      }
    }
    // likewise Tailwind's own text sizes, in force when the theme has none of its own
    if (kind === 'type' && !tokens.length && report.tailwind.entry && [...report.decisions, ...report.decisionInventory ?? []].some(d => d.origin === 'framework' && /^--text-(?:sm|base)$/.test(d.name)))
      return { kind, rating: 'coherent', tokens: 0, coverage, why: ["your text sizes are Tailwind's (text-xs to text-9xl)"] };
    if (!tokens.length) {
      // places can read tokens that each belong to one component (`--mu-r-mark-chip-z`): on tokens, with no shared
      // scale behind them; "none yet" under "98% on tokens" read as a contradiction (MetalUI rc.8)
      const own = new Set([...report.decisions, ...report.decisionInventory ?? []].filter(d => d.family === kind && d.origin !== 'framework' && (d.scope || d.namedFor || d.layer === 'component')).map(d => d.name)).size;
      if (coverage.used && own) return { kind, rating: 'missing', tokens: 0, perComponent: own, coverage, why: [`${own} tokens, each one component's own (${Math.round(coverage.share * 100)}% of places read them)`] };
      return { kind, rating: 'missing', tokens: 0, coverage, why: ['no tokens of your own'] };
    }
    // motion made of named springs (`--mu-spring-part: linear(0, 0.3, …)` with `--mu-spring-part-d: 0.6s`): the
    // springs are the system, and their lengths come from them
    if (kind === 'motion') {
      const named = springs(report);
      if (named.length >= 3) return { kind, rating: 'coherent', tokens: named.length, coverage, why: [`${named.length} springs by name (${named.slice(0, 4).map(n => n.replace(/^--(?:[\w]{1,2}-)*/, '')).join(', ')}${named.length > 4 ? ' …' : ''}), each with its own length`] };
    }
    const why = judge(kind, tokens);
    // a colour system is fitted to the brand's hue; with a main key that has none, --align offers no palette and
    // the state line shouldn't promise one
    const key = kind === 'color' ? primaryKey(report) : undefined;
    const offerable = !(key?.neutral && !tokens.some(d => /^--color-(?:accent|primary|brand)$/.test(d.name) && (() => { const l = oklab(valueOf(d)); return !!l && Math.hypot(l[1]!, l[2]!) > 0.06; })()));
    return { kind, rating: why.length ? 'incoherent' : 'coherent', tokens: tokens.length, coverage, why: why.length ? why : [held(kind, tokens)], ...(offerable ? {} : { offerable: false }) };
  });
}

/** Custom properties that are a whole font shorthand with a size in it, named as type: a type system kept outside `--text-*`. */
function fontShorthands(report: Report): { name: string; px: number }[] {
  const seen = new Map<string, number>();
  for (const d of report.declarations) {
    if (!d.prop.startsWith('--') || d.sourceOrigin === 'framework' || seen.has(d.prop)) continue;
    // named as type from the start (`--mu-type-stat`, after a short prefix), not a component's font
    // (`--mu-r-field-field-font`) or a column's minimum (`--mu-settings-text-min: 180px`)
    const words = d.prop.slice(2).split('-'), lead = words.find(w => w.length > 2);
    if (!lead || !/^(?:type|font|text)$/.test(lead) || /-(?:tracking|line|leading|weight|family)$/.test(d.prop)) continue;
    // a shorthand: a size with its line height (`24px/28px`) or a family after it
    const size = /(?:^|\s)(\d+(?:\.\d+)?)(px|rem)\s*(?:\/|\s+(?:var\(|["'a-z]))/i.exec(`${d.value} `);
    if (size) seen.set(d.prop, Number(size[1]) * (size[2] === 'rem' ? 16 : 1));
  }
  return [...seen].map(([name, px]) => ({ name, px }));
}
/** Sizes named by what they are for (stat, display, body, label), not by a step (`sm`, `2xl`, `16`): a role system. */
function roleNamed(names: string[]): boolean {
  const step = /(?:^|-)(?:\d+(?:\.\d+)?|[2-9]?x[sl]|xs|sm|md|lg|xl|base|small|medium|large)$/;
  return names.filter(n => !step.test(n)).length >= names.length / 2;
}
function judgeSizes(sizes: number[]): string[] {
  const px = [...new Set(sizes)].sort((a, b) => a - b), why: string[] = [];
  const fit = rankFit(px), ladder = !!fit && fit.rmsePct <= 3 && fit.spread <= 0.12;
  if (px.length >= 12 && !ladder) why.push(`${px.length} text sizes, with no ratio between them`);
  const near = pairsWithin(px, 1);
  if (near >= 3 && !ladder) why.push(`${near} pairs of sizes within 1px of each other`);
  return why;
}

function judge(kind: Kind, tokens: Decision[]): string[] {
  const why: string[] = [];
  if (kind === 'spacing') {
    // one value under two names (`--spacing-card: var(--spacing-md)`) is an alias, not a copy
    const px = [...new Set(tokens.map(d => pixels(valueOf(d))!).filter(v => v > 0))];
    // a grid needs five steps to show itself (detectScale reads nothing from fewer)
    if (px.length >= 5) {
      const found = detectScale(px.map(v => ({ v })));
      const best = Math.max(found.linear.score, found.geometric.score, found.hybrid ? Math.min(found.hybrid.lowFit, found.hybrid.highFit) : 0);
      if (found.kind === 'none' && best < 0.5) why.push(`the ${px.length} steps follow no grid or ratio`);
    }
    const near = pairsWithin(px, 1);
    if (px.length >= 3 && near / px.length >= 0.3) why.push(`${near} of ${px.length} steps sit within 1px of another`);
  }
  if (kind === 'type') {
    const px = [...new Set(tokens.map(d => pixels(valueOf(d))!))].sort((a, b) => a - b);
    // sizes named by job (Material 3's display, headline, title, body, label) are a role system, not a ratio: two roles
    // 1px apart are a choice. Judged by order instead: a larger role never smaller than a smaller one in its group
    if (tokens.filter(d => roleWord.test(d.name)).length >= 4) {
      const size = (d: Decision) => pixels(valueOf(d))!, roleOf = (d: Decision) => roleWord.exec(d.name)!;
      for (const group of ['display', 'headline', 'title', 'body', 'label']) {
        const members = tokens.filter(d => roleWord.test(d.name) && roleOf(d)[1] === group);
        const order = ['small', 'medium', 'large'];
        for (const a of members) for (const b of members) if (order.indexOf(roleOf(a)[2]!) < order.indexOf(roleOf(b)[2]!) && size(a) > size(b)) why.push(`${a.name} is larger than ${b.name}`);
      }
      return why;
    }
    // sizes named by role, whatever the words (stat, lead, caption): their 1px steps are choices, not drift
    if (roleNamed(tokens.map(d => d.name))) return why;
    // Tailwind's own sizes, declared again, are a scale (tailwindcss.com/docs/font-size, checked 2026-12-11)
    const tailwindSizes = [12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 96, 128];
    if (px.every(v => tailwindSizes.includes(v))) return why;
    const fit = rankFit(px), ladder = !!fit && fit.rmsePct <= 3 && fit.spread <= 0.12;
    if (px.length >= 12 && !ladder) why.push(`${px.length} text sizes, with no ratio between them`);
    const near = pairsWithin(px, 1);
    if (near >= 3 && !ladder) why.push(`${near} pairs of sizes within 1px of each other`);
  }
  if (kind === 'radius') {
    const px = [...new Set(tokens.map(d => pixels(valueOf(d))!).filter(v => v < 9000))].sort((a, b) => a - b);
    // 1px apart and under a fifth larger: a 3px and a 4px corner are a step on a sharp scale, a 12px and a 13px are a copy
    let near = 0;
    for (let i = 1; i < px.length; i++) if (px[i]! - px[i - 1]! <= 1 && px[i]! / px[i - 1]! < 1.2) near++;
    if (near >= 2) why.push(`${near} pairs of corners within 1px`);
  }
  if (kind === 'motion') {
    const times = [...new Set(tokens.map(d => ms(valueOf(d))!))];
    const near = pairsWithin(times, 20);
    if (near >= 3) why.push(`${near} pairs of durations within 20ms`);
  }
  if (kind === 'z') {
    const zs = tokens.map(d => Number(valueOf(d))).filter(Number.isFinite);
    // 9999 and its kin are a guess at "on top of everything"; a ladder (Bootstrap's 1000, 1020 … 1070) is a decision.
    // One more than a neighbour that sits on a round number (50 and 51) is a patch over a clash
    const magic = zs.filter(v => /^9{3,}$/.test(String(Math.abs(v))) || zs.includes(v - 1) && (v - 1) % 10 === 0 && v % 10 === 1);
    if (magic.length) why.push(`magic numbers: ${[...new Set(magic)].join(', ')}`);
  }
  if (kind === 'color') {
    // each core job judged by what the tokens do, not by one naming scheme: `--color-text-secondary` is a second text
    // level and `--color-bg-brand` a brand fill as surely as `muted` and `accent` are
    const jobs = (d: Decision) => d.job?.jobs ?? [];
    const lab = (d: Decision) => oklab(valueOf(d))!, chromaOf = (d: Decision) => Math.hypot(lab(d)[1], lab(d)[2]);
    const missing: string[] = [];
    if (!tokens.some(d => jobs(d).includes('fill') || ['ground', 'surface', 'sunken'].includes(d.role ?? ''))) missing.push('a page or surface colour');
    // words that sit on the page (not the words of one fill): two of them a visible step apart in lightness
    const words = tokens.filter(d => jobs(d).includes('text') && (d.role !== 'on-accent' || /muted|secondary|subtle/.test(d.name)) && !/disabled/.test(d.name));
    const levels = [...new Set(words.map(d => Math.round(lab(d)[0] * 10)))];
    if (levels.length < 2) missing.push('two levels of text');
    if (!tokens.some(d => jobs(d).includes('edge') || /^line/.test(d.role ?? ''))) missing.push('a line colour');
    // the focus ring, a caret or a presence dot is a signal colour, not the brand
    const signal = /(?:^|-)(?:focus|ring|caret|presence|selection|guide|signal)(?:-|$)/;
    // a primary named in the theme counts with any value: a graphite primary key (a gradient, no hue) is a choice
    const named = hasPrimaryKey || tokens.some(d => /(?:^|-)(?:primary|accent|brand)(?:-|$)/.test(d.name.slice(2)) && !signal.test(d.name));
    const brand = tokens.filter(d => !signal.test(d.name) && (jobs(d).includes('any') || jobs(d).includes('fill') || d.role === 'accent') && chromaOf(d) >= 0.05);
    if (!named && (!brand.length || !brand.some(d => d.pair) && !tokens.some(d => d.role === 'on-accent' || /(?:^|-)on-|foreground/.test(d.name)))) missing.push('an accent with its words');
    if (missing.length >= 2) why.push(`missing ${missing.join(', ')}`);
    // a near copy: the same colour under two names for the same job. Left out: a role that names a ramp step
    // (`--color-fg: var(--color-neutral-950)` is a layer, not a copy), the ramp steps themselves (no job of their own),
    // and the words of each fill (shadcn's six `*-foreground` share one dark: a pair each, not six copies)
    const judged = tokens.filter(d => !/^\s*var\(/.test(String(d.value)) && d.job?.jobs.length && d.role !== 'on-accent' && !(d.pair?.direction === 'foreground-of'));
    const labs = judged.map(lab);
    const jobKey = (d: Decision) => d.role ?? d.job!.jobs.join('+');
    const twin = (i: number, j: number) => colorDistance(labs[i]!, labs[j]!) + Math.abs(labs[i]![3] - labs[j]![3]) < 0.01 && jobKey(judged[i]!) === jobKey(judged[j]!);
    let twins = 0;
    for (let i = 0; i < labs.length; i++) if (labs.some((_, j) => j !== i && twin(i, j))) twins++;
    if (labs.length >= 4 && twins / labs.length >= 0.3) why.push(`${twins} of ${labs.length} colours are near copies of another`);
    // greys for words on the page, one per value (a disabled grey and a fill's words are other jobs)
    const greys = words.filter(d => !jobs(d).includes('any') && chromaOf(d) < 0.03);
    const distinct = greys.filter((d, i) => !greys.slice(0, i).some(e => colorDistance(lab(d), lab(e)) < 0.01));
    if (distinct.length > 4) why.push(`${distinct.length} text greys (${distinct.slice(0, 6).map(d => d.name.replace(/^--color-/, '')).join(', ')}${distinct.length > 6 ? ' …' : ''})`);
  }
  return why;
}

function held(kind: Kind, tokens: Decision[]): string {
  if (kind === 'type' && tokens.filter(d => roleWord.test(d.name)).length >= 4)
    return `type roles by job (${[...new Set(tokens.map(d => roleWord.exec(d.name)?.[1]).filter(Boolean))].join(', ')}), larger roles never smaller`;
  if (kind === 'spacing' || kind === 'type') {
    const px = [...new Set(tokens.map(d => pixels(valueOf(d))!))].filter(v => v > 0);
    const found = px.length >= 4 ? detectScale(px.map(v => ({ v }))) : undefined;
    if (found?.kind === 'linear' || found?.kind === 'ambiguous') return `${px.length} steps on a ${found.linear.unit}px grid`;
    if (found?.kind === 'geometric') return `${px.length} steps at a ratio of ${found.geometric.ratio} (${found.geometric.nearest})`;
    return `${px.length} steps`;
  }
  if (kind === 'color') return `${tokens.length} colours with their jobs: ${[...new Set(tokens.map(d => d.role).filter(Boolean))].slice(0, 6).join(', ')}`;
  return `${tokens.length} tokens`;
}
