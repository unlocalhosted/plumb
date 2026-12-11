/**
 * Offering a design system fitted to the app (docs/briefs/token-jobs.md §13): for a kind that is missing or
 * incoherent, two or three systems from the catalogue, each fitted to the app's own anchors (its spacing unit, its
 * body size, its brand colour), ranked by how little of the app has to move. Never for a coherent kind.
 *
 * Reads only, until `write` puts the chosen system's tokens in the theme, each with its job declared in a comment, as
 * one undo entry. Places move afterwards through `plumber fix`, one finding at a time, each with its own undo: the
 * new tokens are what those findings then offer.
 */
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import type { Report } from '../report.js';
import { colourSystem } from '../../overlay/src/colour-system.js';
import { colorDistance, oklab } from '../rules/families.js';
import { CATALOG, type Anchors, type Kind, type Pattern } from './catalog.js';
import { harvest, type Value } from './harvest.js';
import { systemHealth, type KindHealth } from './health.js';
import { ladderNames } from './names.js';
import { addTokens } from './write.js';
import { readSourceIfExists, Transaction } from '../write/source-file.js';
import type { Token } from './ladder.js';

export interface Offer {
  pattern: string; name: string; approach: string; says: string;
  steps: string[];
  /** what moves: places whose value is already a step, places that move by a little, the largest move, files touched */
  cost: { places: number; unchanged: number; small: number; largest: { from: string; to: string; places: number } | null; files: number };
  tokens: Token[];
  /** for colour: how far the brand colour moves to sit in the generated ramp */
  brandShift?: number;
  sources: { title: string; url: string; checked?: string }[];
}
export interface KindOffers { kind: Kind; health: KindHealth; anchors: string; offers: Offer[]; left?: string }
export interface Alignment { kinds: KindOffers[]; target: { file: string; shape: 'theme' | 'shadcn' | 'root' } | null; notes: string[] }

const OFFERED: Kind[] = ['spacing', 'type', 'color'];
const shirt = ['3xs', '2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl'];

/** The app's anchors, read from what its code uses. */
export function anchorsOf(values: Record<string, Value[]>): Anchors {
  const spacing = values.spacing ?? [], sizes = values['type-size'] ?? [];
  const weight = (keep: (v: Value) => boolean, list: Value[]) => list.filter(keep).reduce((n, v) => n + v.sites, 0);
  const onFour = weight(v => v.amount % 4 === 0 && v.amount % 8 !== 0, spacing), onEight = weight(v => v.amount % 8 === 0, spacing);
  const halves = weight(v => [2, 6, 10, 14].includes(v.amount), spacing) > 0;
  // body text: the size set on body text most, else the commonest size between 13 and 18
  const bodied = [...sizes].filter(v => v.body > 0).sort((a, b) => b.body - a.body)[0];
  const common = [...sizes].filter(v => v.amount >= 13 && v.amount <= 18).sort((a, b) => b.sites - a.sites)[0];
  const body = bodied?.amount ?? common?.amount ?? 16;
  // a page has one title: the largest size counts even when it is used once
  const largest = Math.max(body, ...sizes.filter(v => v.amount <= 160).map(v => v.amount));
  return { unit: onEight > onFour * 2 ? 8 : 4, halves, body, largest };
}

function costOf(values: Value[], steps: number[], unit: string) {
  const at = (v: number) => steps.reduce((best, s) => Math.abs(s - v) < Math.abs(best - v) ? s : best, steps[0]!);
  let places = 0, unchanged = 0, small = 0; const files = new Set<string>();
  let largest: Offer['cost']['largest'] = null, worst = 0;
  for (const value of values) {
    const to = at(value.amount), d = Math.abs(to - value.amount);
    places += value.sites;
    if (d < 0.5) { unchanged += value.sites; continue; }
    if (d <= 2) small += value.sites;
    value.fileList.forEach(file => files.add(file));
    if (d > worst) { worst = d; largest = { from: `${value.amount}${unit}`, to: `${to}${unit}`, places: value.sites }; }
  }
  return { places, unchanged, small, largest, files: files.size };
}

/** Spacing and type: every catalogue pattern with steps, fitted to the anchors, the best of each approach. */
function scaleOffers(kind: 'spacing' | 'type', values: Value[], anchors: Anchors, numeric: boolean, tailwind: boolean): Offer[] {
  // a pattern the framework already ships: the places move to its classes and the theme gains nothing
  const already = (id: string) => numeric && id === 'spacing/linear-4' || tailwind && id === 'type/tailwind';
  const used = values.filter(v => v.amount > 0 && v.amount <= (kind === 'spacing' ? 128 : 160));
  const offers: Offer[] = [];
  for (const pattern of CATALOG.filter(p => p.kind === kind && p.steps)) {
    // only the steps the app reaches, and one beyond: a scale to 128px for an app whose largest gap is 40 is noise
    const top = Math.max(...used.map(v => v.amount), 16);
    const all = pattern.steps!(anchors), beyond = all.find(s => s >= top);
    const steps = all.filter(s => s <= (beyond ?? top));
    if (kind === 'type') {
      // never merge two heading levels, never steps too close to tell apart
      const headings = [...new Set(used.filter(v => v.amount > anchors.body && v.sites >= 2).map(v => v.amount))];
      const at = (v: number) => steps.reduce((best, s) => Math.abs(s - v) < Math.abs(best - v) ? s : best, steps[0]!);
      if (new Set(headings.map(at)).size < headings.length) continue;
      if (steps.some((s, i) => i > 0 && s >= anchors.body && s / steps[i - 1]! < 1.1)) continue;
    }
    offers.push({ pattern: pattern.id, name: pattern.name, approach: pattern.approach, says: pattern.says, steps: steps.map(s => `${s}px`),
      cost: costOf(used, steps, 'px'), sources: pattern.sources,
      // in Tailwind a 4px scale is the numeric spacing it already has (`p-3` is 12px): nothing is added to the theme
      tokens: already(pattern.id) ? [] : tokensFor(kind, steps, anchors, tailwind),
      ...(already(pattern.id) ? { says: `${pattern.says}. ${pattern.id === 'spacing/linear-4' ? 'In Tailwind this is the numeric spacing you already have (p-3 is 12px)' : 'Tailwind already has them (text-sm is 14px)'}, so nothing is added to your theme` } : {}) });
  }
  return pick(offers);
}

/** The best fit, the best of a structurally different approach, and a third only when it is close. */
function pick(offers: Offer[]): Offer[] {
  const kept = (o: Offer) => o.cost.places ? o.cost.unchanged / o.cost.places : 0;
  const moved = (o: Offer) => o.cost.places ? (o.cost.places - o.cost.unchanged - o.cost.small) / o.cost.places : 0;
  const ranked = [...offers].sort((a, b) => kept(b) - kept(a) || moved(a) - moved(b) || a.steps.length - b.steps.length);
  const out: Offer[] = [];
  for (const offer of ranked) {
    if (out.some(o => o.approach === offer.approach)) continue;
    if (out.length === 2 && kept(out[0]!) - kept(offer) > 0.1) break;
    out.push(offer);
    if (out.length === 3) break;
  }
  return out;
}

function tokensFor(kind: 'spacing' | 'type', steps: number[], anchors: Anchors, tailwind: boolean): Token[] {
  if (kind === 'type') {
    // in Tailwind, a size named `sm` or `base` would restyle every place that already writes `text-sm`: name by pixels
    const centre = Math.max(0, steps.indexOf(anchors.body));
    const names = tailwind ? steps.map(s => `--text-${s}`) : ladderNames('--text', steps, centre, 'type');
    return steps.map((s, i) => ({ name: names[i]!, value: `${s / 16}rem`, why: `${s}px` }));
  }
  // named by size, never by a number: in Tailwind 4 `--spacing-12: 12px` would turn `p-12` from 48px into 12px
  const centre = steps.reduce((best, s, i) => Math.abs(s - 16) < Math.abs(steps[best]! - 16) ? i : best, 0);
  const named = steps.length <= shirt.length && centre <= 4 && steps.length - centre <= shirt.length - 4;
  return steps.map((s, i) => ({ name: `--spacing-${named ? shirt[4 + i - centre] : `step-${s}`}`, value: `${s / 16}rem`, why: `${s}px; job: scale` }));
}

/** Colour: the three-layer system and flat roles, seeded with the app's brand colour and the tint of its greys. */
function colourOffers(values: Value[], report: Report): { offers: Offer[]; anchors: string } {
  const labs = values.map(v => ({ v, lab: oklab(v.text) })).filter((x): x is { v: Value; lab: NonNullable<ReturnType<typeof oklab>> } => !!x.lab && x.lab[3] > 0.9);
  const chroma = (l: number[]) => Math.hypot(l[1]!, l[2]!);
  const fills = labs.filter(x => chroma(x.lab) > 0.06 && x.v.props.some(p => /background|border|outline|fill/.test(p)));
  const brand = (fills.length ? fills : labs.filter(x => chroma(x.lab) > 0.06)).sort((a, b) => b.v.sites - a.v.sites)[0];
  if (!brand) return { offers: [], anchors: 'no brand colour in use' };
  const lch = (l: number[]) => ({ l: l[0]!, c: chroma(l), h: ((Math.atan2(l[2]!, l[1]!) * 180) / Math.PI + 360) % 360 });
  const greys = labs.filter(x => chroma(x.lab) < 0.03 && chroma(x.lab) > 0.002);
  const tint = greys.length ? greys.reduce((n, x) => n + chroma(x.lab) * x.v.sites, 0) / greys.reduce((n, x) => n + x.v.sites, 0) : 0;
  const tintHue = greys.length ? lch(greys.sort((a, b) => b.v.sites - a.v.sites)[0]!.lab).h : undefined;
  const system = colourSystem({ accent: lch(brand.lab), ...(tintHue !== undefined ? { neutralHue: tintHue } : {}), neutralChroma: Math.min(0.02, tint) });
  const shift = colorDistance(brand.lab, oklab(system.light.accent?.startsWith('var(') ? system.primitives['accent-500']! : system.light.accent!)!);
  const resolve = (v: string) => { const ref = /^var\(--color-([\w-]+)\)$/.exec(v)?.[1]; return ref ? system.primitives[ref] ?? v : v; };
  const roles = Object.fromEntries(Object.entries(system.light).map(([k, v]) => [k, resolve(v)]));
  const jobOf = (role: string) => /^(?:fg|muted|faint|fg-disabled|on-accent)$/.test(role) ? 'text' : /^line/.test(role) ? 'edge' : /^(?:ground|surface|sunken)/.test(role) ? 'fill' : 'any';
  const roleTokens = (keep: (role: string) => boolean): Token[] => Object.entries(roles).filter(([k]) => keep(k))
    .map(([k, v]) => ({ name: `--color-${k}`, value: v, why: `job: ${jobOf(k)}${k === 'accent' ? '; words: --color-on-accent' : ''}${k === 'on-accent' ? '; on: --color-accent' : ''}` }));
  const costFor = (tokens: Token[]) => {
    const palette = tokens.map(t => oklab(t.value)).filter(Boolean) as number[][];
    let places = 0, unchanged = 0, small = 0, worst = 0; let largest: Offer['cost']['largest'] = null; const files = new Set<string>();
    for (const { v, lab } of labs) {
      const d = Math.min(...palette.map(p => colorDistance(lab, p as never)));
      places += v.sites;
      if (d < 0.02) { unchanged += v.sites; continue; }
      if (d < 0.05) small += v.sites;
      v.fileList.forEach(f => files.add(f));
      if (d > worst) { worst = d; largest = { from: v.text, to: `ΔE ${d.toFixed(2)}`, places: v.sites }; }
    }
    return { places, unchanged, small, largest, files: files.size };
  };
  const flat = /^(?:ground|surface|surface-hover|sunken|fg|muted|faint|on-accent|line|line-strong|accent|accent-hover|accent-soft|success|warning|danger|info)$/;
  const layered = roleTokens(() => true), flatTokens = roleTokens(k => flat.test(k));
  const pattern = (id: string) => CATALOG.find(p => p.id === id)!;
  const make = (p: Pattern, tokens: Token[]): Offer => ({ pattern: p.id, name: p.name, approach: p.approach, says: p.says, steps: tokens.map(t => t.name.slice(8)), cost: costFor(tokens), tokens, brandShift: Math.round(shift * 1000) / 1000, sources: p.sources });
  const offers = [make(pattern('color/layers'), layered), make(pattern('color/flat'), flatTokens)];
  const notes = `brand ${brand.v.text} (${brand.v.sites} places)${greys.length ? `, greys tinted ${tint.toFixed(3)}` : ', pure greys'}`;
  return { offers, anchors: notes };
}

export function alignment(root: string, report: Report, only?: Kind): Alignment {
  const health = systemHealth(report);
  const found = harvest(report, { root, withTokens: true });
  const anchors = anchorsOf(found.values as never);
  const kinds: KindOffers[] = [], notes: string[] = [];
  for (const h of health) {
    if (only && h.kind !== only) continue;
    if (!OFFERED.includes(h.kind)) continue;
    if (h.rating === 'coherent') {
      const off = h.coverage.total - h.coverage.used;
      // a coherent system is never replaced: the places off it are the fix path
      const what = h.kind === 'color' ? 'colours' : h.kind === 'type' ? 'text sizes' : 'spacing';
      kinds.push({ kind: h.kind, health: h, anchors: '', offers: [], left: off > 0 ? `No new system: your ${what} hold together. ${off === 1 ? '1 place' : `${off} places`} could use them: plumber check --rule provenance --family ${h.kind}` : `No new system: your ${what} hold together.` });
      continue;
    }
    if (h.kind === 'color') {
      const { offers, anchors: said } = colourOffers(found.values.color, report);
      kinds.push({ kind: 'color', health: h, anchors: said, offers, ...(offers.length ? {} : { left: 'No brand colour in use to build from.' }) });
      continue;
    }
    const values = h.kind === 'spacing' ? found.values.spacing : found.values['type-size'];
    const offers = scaleOffers(h.kind as 'spacing' | 'type', values, anchors, !!report.tailwind.entry && !!report.numericSpacing && !report.numericSpacing.replaced, !!report.tailwind.entry);
    const said = h.kind === 'spacing' ? `your ${anchors.unit}px values${anchors.halves ? ' and half steps' : ''} (${values.length} values, ${values.reduce((n, v) => n + v.sites, 0)} places)` : `your ${anchors.body}px body text, headings up to ${anchors.largest}px`;
    kinds.push({ kind: h.kind, health: h, anchors: said, offers, ...(offers.length ? {} : { left: 'No values in use to fit a system to.' }) });
  }
  if (found.dark) notes.push('Some colours are set for dark mode. Offers are light only; no dark values are made up.');
  return { kinds, target: targetOf(root, report), notes };
}

function targetOf(root: string, report: Report): Alignment['target'] {
  const entry = report.tailwind.entry;
  if (entry) return { file: relative(root, entry).replaceAll('\\', '/'), shape: /@theme\s+inline\b/.test(safeRead(entry)) ? 'shadcn' : 'theme' };
  return null;
}
const safeRead = (file: string) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };

export function formatAlignment(a: Alignment): string {
  const out: string[] = [];
  const label = (k: Kind) => ({ spacing: 'Spacing', type: 'Type', color: 'Colour', radius: 'Radius', motion: 'Motion', z: 'Layers' })[k];
  for (const k of a.kinds) {
    const share = Math.round(k.health.coverage.share * 100);
    out.push(`${label(k.kind)}: ${k.health.rating}${k.health.tokens ? ` (${k.health.tokens} tokens, ${share}% of places use them)` : ''}. ${k.health.why.join('; ')}.`);
    if (k.left) { out.push(`  ${k.left}`, ''); continue; }
    out.push(`  Fitted to ${k.anchors}:`);
    k.offers.forEach((o, i) => {
      const kept = o.cost.places ? Math.round((o.cost.unchanged / o.cost.places) * 100) : 0, small = o.cost.places ? Math.round((o.cost.small / o.cost.places) * 100) : 0;
      const largest = o.cost.largest ? `, largest move ${o.cost.largest.from} to ${o.cost.largest.to} (${o.cost.largest.places === 1 ? '1 place' : `${o.cost.largest.places} places`})` : '';
      out.push(`  ${i + 1}. ${o.name}: ${o.says}.`, `     keeps ${kept}% of places as they are, moves ${small}% by a little${largest}; ${o.cost.files === 1 ? '1 file' : `${o.cost.files} files`} touched.`);
      out.push(`     ${o.steps.slice(0, 14).join(' ')}${o.steps.length > 14 ? ' …' : ''}`);
      if (o.brandShift !== undefined) out.push(`     your brand colour moves by ΔE ${o.brandShift} to sit in the ramp${o.brandShift < 0.02 ? ' (not visible)' : ''}.`);
    });
    out.push(`  Write one: plumber system --align --family ${k.kind} --pick <1-${k.offers.length}> --write`, '');
  }
  if (a.notes.length) out.push(...a.notes, '');
  return out.join('\n');
}

/** Writes the chosen offer's tokens into the theme, jobs declared in a comment on each line. Returns the files before and after, for one undo entry. */
export async function writeOffer(root: string, a: Alignment, kind: Kind, pick: number): Promise<{ file: string; before: string; after: string; added: string[] }> {
  const k = a.kinds.find(x => x.kind === kind);
  const offer = k?.offers[pick - 1];
  if (!k || !offer) throw new Error(`No offer ${pick} for ${kind}.`);
  if (!a.target) throw new Error('No Tailwind theme stylesheet to write to. Add `@import "tailwindcss"` to your main stylesheet first.');
  const file = resolve(root, a.target.file), before = safeRead(file);
  // a token already in the theme is kept as it is: plumber never renames or replaces your tokens
  const fresh = offer.tokens.filter(t => !new RegExp(`(^|[\\s;{])${t.name.replace(/[-]/g, '\\-')}\\s*:`).test(before));
  if (!offer.tokens.length) throw new Error(`Nothing to add: ${offer.says}. Move the places with plumber check --rule provenance --family ${kind}.`);
  if (!fresh.length) throw new Error('Every token of this offer is already in your theme.');
  // one shared comment names the system; each line then carries its job, which layer 1 reads back as declared
  const jobOf = (t: Token) => t.why.includes('job:') ? t.why.slice(t.why.indexOf('job:')) : 'job: scale';
  const { css } = addTokens(before, a.target.shape, fresh.map(t => ({ ...t, why: `React Plumber, ${offer.name} (${offer.pattern})` })));
  let after = css;
  for (const t of fresh) after = after.replace(new RegExp(`(\\n[ \\t]*${t.name.replace(/-/g, '\\-')}\\s*:[^;\\n]*;)[ \\t]*(?=\\n)`), `$1 /* ${jobOf(t)} */`);
  const current = await readSourceIfExists(root, file);
  const tx = new Transaction(root);
  await tx.run(async () => { await tx.write(file, { expectHash: current?.hash ?? null, next: after }); });
  return { file: a.target.file, before, after, added: fresh.map(t => t.name) };
}
