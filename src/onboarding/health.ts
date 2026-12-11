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
  /** the declared tokens it was judged on */
  tokens: number;
  /** places styled from tokens, of all places of this kind */
  coverage: { used: number; total: number; share: number };
  /** what makes it incoherent (or what holds it together), in plain words */
  why: string[];
}

const KINDS: Kind[] = ['spacing', 'type', 'color', 'radius', 'motion', 'z'];
const roleWord = /^--text-(display|headline|title|body|label)-(small|medium|large)$/;
const ms = (value: string) => { const m = /^(-?\d*\.?\d+)(ms|s)$/.exec(value.trim()); return m ? Number(m[1]) * (m[2] === 's' ? 1000 : 1) : undefined; };
const valueOf = (d: Decision) => String(d.resolved ?? d.value);
const pairsWithin = (xs: number[], gap: number) => { const s = [...xs].sort((a, b) => a - b); let n = 0; for (let i = 1; i < s.length; i++) if (s[i]! - s[i - 1]! <= gap) n++; return n; };

/** The tokens a kind is judged on: the project's own, without framework defaults, component nudges or page measures. */
export function systemTokens(report: Report, kind: Kind): Decision[] {
  const seen = new Set<string>();
  return [...report.decisions, ...report.decisionInventory ?? []].filter(d => {
    if (seen.has(d.name) || d.origin === 'framework' || d.family !== kind) return false;
    seen.add(d.name);
    if (d.scope || d.layer === 'component' || d.layer === 'layout') return false;
    if (kind === 'type') return /^--text-[\w-]+$/.test(d.name) && !d.name.includes('--', 2) && pixels(valueOf(d)) !== undefined;
    if (kind === 'radius') return /^--radius/.test(d.name) && pixels(valueOf(d)) !== undefined;
    // a stagger or delay is a gap between moves, and `--default-transition-duration` is Tailwind's setting, not a speed
    if (kind === 'motion') return ms(valueOf(d)) !== undefined && !/stagger|delay|^--default-/.test(d.name);
    if (kind === 'spacing') return pixels(valueOf(d)) !== undefined;
    if (kind === 'color') return !!oklab(valueOf(d));
    return true;
  });
}

export function systemHealth(report: Report): KindHealth[] {
  return KINDS.map(kind => {
    const tokens = systemTokens(report, kind), c = report.coverage[kind];
    const coverage = { used: c?.fromDecisions ?? 0, total: c?.total ?? 0, share: c?.total ? Math.round((c.fromDecisions / c.total) * 100) / 100 : 0 };
    // Tailwind's numeric spacing is a 4px scale the project uses through `p-4`: a project with no spacing tokens of
    // its own but that base in force is not missing a scale
    if (kind === 'spacing' && !tokens.length && report.numericSpacing && !report.numericSpacing.replaced)
      return { kind, rating: 'coherent', tokens: 0, coverage, why: [`your spacing is Tailwind's numeric scale (${report.numericSpacing.unit.value} a step)`] };
    // likewise Tailwind's own text sizes, in force when the theme has none of its own
    if (kind === 'type' && !tokens.length && report.tailwind.entry && [...report.decisions, ...report.decisionInventory ?? []].some(d => d.origin === 'framework' && /^--text-(?:sm|base)$/.test(d.name)))
      return { kind, rating: 'coherent', tokens: 0, coverage, why: ["your text sizes are Tailwind's (text-xs to text-9xl)"] };
    if (!tokens.length) return { kind, rating: 'missing', tokens: 0, coverage, why: ['no tokens of your own'] };
    const why = judge(kind, tokens);
    return { kind, rating: why.length ? 'incoherent' : 'coherent', tokens: tokens.length, coverage, why: why.length ? why : [held(kind, tokens)] };
  });
}

function judge(kind: Kind, tokens: Decision[]): string[] {
  const why: string[] = [];
  if (kind === 'spacing') {
    const px = tokens.map(d => pixels(valueOf(d))!).filter(v => v > 0);
    if (px.length >= 4) {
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
    const fit = rankFit(px), ladder = !!fit && fit.rmsePct <= 3 && fit.spread <= 0.12;
    if (px.length >= 12 && !ladder) why.push(`${px.length} text sizes, with no ratio between them`);
    const near = pairsWithin(px, 1);
    if (near >= 3 && !ladder) why.push(`${near} pairs of sizes within 1px of each other`);
  }
  if (kind === 'radius') {
    const px = [...new Set(tokens.map(d => pixels(valueOf(d))!).filter(v => v < 9000))].sort((a, b) => a - b);
    if (px.length >= 7) why.push(`${px.length} corner sizes`);
    // 1px apart and under a fifth larger: a 3px and a 4px corner are a step on a sharp scale, a 12px and a 13px are a copy
    let near = 0;
    for (let i = 1; i < px.length; i++) if (px[i]! - px[i - 1]! <= 1 && px[i]! / px[i - 1]! < 1.2) near++;
    if (near >= 2) why.push(`${near} pairs of corners within 1px`);
  }
  if (kind === 'motion') {
    const times = [...new Set(tokens.map(d => ms(valueOf(d))!))];
    if (times.length >= 7) why.push(`${times.length} durations`);
    const near = pairsWithin(times, 20);
    if (near >= 3) why.push(`${near} pairs of durations within 20ms`);
  }
  if (kind === 'z') {
    const zs = tokens.map(d => Number(valueOf(d))).filter(Number.isFinite);
    const magic = zs.filter(v => v >= 999 || zs.includes(v - 1) && v % 10 === 1);
    if (magic.length) why.push(`magic numbers: ${[...new Set(magic)].join(', ')}`);
  }
  if (kind === 'color') {
    const roles = new Set(tokens.map(d => d.role).filter(Boolean));
    const missing: string[] = [];
    if (!roles.has('ground') && !roles.has('surface')) missing.push('a page or surface colour');
    if (!roles.has('fg') || !(roles.has('muted') || roles.has('faint'))) missing.push('two levels of text');
    if (!roles.has('line') && !roles.has('line-strong')) missing.push('a line colour');
    if (!roles.has('accent') || !tokens.some(d => d.role === 'accent' && d.pair)) missing.push('an accent with its words');
    if (missing.length >= 2) why.push(`missing ${missing.join(', ')}`);
    const labs = tokens.map(d => oklab(valueOf(d))!);
    // a near copy: the same colour under two names for the same job. A page and a surface a step apart, or one value
    // used for words and for a scrim, are two decisions, not a copy
    const jobKey = (d: Decision) => d.role ?? d.job?.jobs.join('+') ?? '?';
    const twin = (i: number, j: number) => colorDistance(labs[i]!, labs[j]!) + Math.abs(labs[i]![3] - labs[j]![3]) < 0.01 && (jobKey(tokens[i]!) === jobKey(tokens[j]!) || jobKey(tokens[i]!) === '?' || jobKey(tokens[j]!) === '?');
    let twins = 0;
    for (let i = 0; i < labs.length; i++) if (labs.some((_, j) => j !== i && twin(i, j))) twins++;
    if (labs.length >= 4 && twins / labs.length >= 0.3) why.push(`${twins} of ${labs.length} colours are near copies of another`);
    const greys = tokens.filter(d => d.job?.jobs.includes('text') && !d.job.jobs.includes('any') && Math.hypot(oklab(valueOf(d))![1], oklab(valueOf(d))![2]) < 0.03);
    if (greys.length > 4) why.push(`${greys.length} text greys`);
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
