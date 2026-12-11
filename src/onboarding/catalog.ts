/**
 * The design systems plumber knows how to lay out (docs/briefs/token-jobs.md §11): for each kind of token, the
 * patterns teams use, as data. Each entry says what it is in a designer's words, which approach it belongs to (offers
 * never show two of the same approach), how its steps are built from the app's own anchors, and its source.
 *
 * `checked` is the day the source was opened and the entry compared with it. An entry without it is a lead: the
 * source said so from memory, and nothing here relies on its numbers until it is opened (docs/PRINCIPLES.md).
 */
import type { JudgedFamily } from '../report.js';

export type Kind = Extract<JudgedFamily, 'spacing' | 'type' | 'color' | 'radius' | 'motion' | 'z'>;
export interface Source { title: string; url: string; checked?: string; says: string }
export interface Anchors {
  /** the commonest spacing unit in the code (4 or 8), and whether half steps (2, 6, 10, 14) are in use */
  unit: number; halves: boolean;
  /** body text size in px, and the largest heading size in use */
  body: number; largest: number;
}
export interface Pattern {
  id: string; kind: Kind; name: string;
  /** structurally different patterns have different approaches: an offer shows at most one of each */
  approach: string;
  /** what it is, for the person choosing */
  says: string;
  sources: Source[];
  /** the steps in px (spacing, radius, type) or ms (motion), built from the app's anchors */
  steps?: (anchors: Anchors) => number[];
}

const upTo = (step: number, from: number, to: number) => { const out: number[] = []; for (let v = from; v <= to + 1e-9; v += step) out.push(v); return out; };
const round = (v: number, to: number) => Math.max(to, Math.round(v / to) * to);
const unique = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
/** A ratio ladder on the body size: k steps below and above, rounded to whole pixels. */
const ratioLadder = (body: number, ratio: number, below: number, above: number) => unique(Array.from({ length: below + above + 1 }, (_, i) => Math.round(body * ratio ** (i - below))));

const tailwind: Source = { title: 'Tailwind CSS, padding and theme variables', url: 'https://tailwindcss.com/docs/theme', checked: '2026-12-11', says: '`--spacing: 0.25rem`; `p-<n>` is `calc(var(--spacing) * n)`' };
const atlassian: Source = { title: 'Atlassian Design System, spacing', url: 'https://atlassian.design/foundations/spacing', checked: '2026-12-11', says: '8px base; 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80' };
const carbon: Source = { title: 'Carbon Design System, spacing', url: 'https://carbondesignsystem.com/elements/spacing/overview/', checked: '2026-12-11', says: 'multiples of 2, 4 and 8: 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96, 160' };
const brown: Source = { title: 'Tim Brown, More Meaningful Typography (A List Apart)', url: 'https://alistapart.com/article/more-meaningful-typography/', checked: '2026-12-11', says: 'a modular scale: a base (the body size) multiplied and divided by one ratio' };
const tailwindType: Source = { title: 'Tailwind CSS, font-size', url: 'https://tailwindcss.com/docs/font-size', checked: '2026-12-11', says: '12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 96, 128px' };
const radix: Source = { title: 'Radix Colors, understanding the scale', url: 'https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale', checked: '2026-12-11', says: '12 steps, each with one job: app and subtle backgrounds, component states, borders, solid fills, two text levels' };
const material: Source = { title: 'Material Design 3, type scale and motion tokens', url: 'https://m3.material.io/styles/typography/type-scale-tokens', says: 'job roles (display, headline, title, body, label × large, medium, small); motion duration tokens' };
const tokenSpec: Source = { title: 'React Plumber token spec §3', url: 'docs/design/token-spec.md', checked: '2026-11-12', says: 'three layers in OKLCH: ramps, roles, a dark block; one accent with its words at APCA Lc 60 or more' };

export const CATALOG: Pattern[] = [
  // ── spacing ──
  { id: 'spacing/linear-4', kind: 'spacing', name: '4px scale', approach: 'linear',
    says: 'every step a multiple of 4px, with half steps (2, 6, 10, 14) below 16 when your app uses them',
    sources: [tailwind, carbon], steps: a => unique([...(a.halves ? [2, 6, 10, 14] : []), ...upTo(4, 4, 64), 72, 80, 96, 112, 128]) },
  { id: 'spacing/linear-8', kind: 'spacing', name: '8px scale', approach: 'linear-coarse',
    says: 'fewer, larger steps of 8px, with one 4px step for tight places',
    sources: [atlassian], steps: () => unique([4, ...upTo(8, 8, 64), 80, 96, 128]) },
  { id: 'spacing/hybrid', kind: 'spacing', name: '4px, then 1.5×', approach: 'hybrid',
    says: 'tight 4px steps inside components, then each step half as large again between sections (16, 24, 36, 54)',
    sources: [carbon], steps: () => unique([2, 4, 8, 12, 16, 24, 36, 54, 80, 120]) },

  // ── type ──
  ...([['minor third', 1.2], ['major third', 1.25], ['perfect fourth', 1.333], ['perfect fifth', 1.5], ['golden', 1.618], ['major second', 1.125]] as const).map(([name, ratio]): Pattern => ({
    id: `type/ratio-${ratio}`, kind: 'type', name: `${name} scale (×${ratio})`, approach: 'ratio',
    says: `each size ${ratio} times the one below, built on your body size`,
    sources: [brown], steps: a => {
      // enough steps above the body to reach the largest heading, two below for captions and labels
      const above = Math.max(3, Math.ceil(Math.log(Math.max(a.largest, a.body * 2) / a.body) / Math.log(ratio)));
      return ratioLadder(a.body, ratio, 2, above);
    } })),
  { id: 'type/tailwind', kind: 'type', name: "Tailwind's sizes", approach: 'framework',
    says: 'the sizes Tailwind ships (text-xs to text-9xl): hand-tuned, not one ratio',
    sources: [tailwindType], steps: a => [12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 96, 128].filter(v => v <= Math.max(a.largest, 36) * 1.2) },
  { id: 'type/roles', kind: 'type', name: 'type roles', approach: 'roles',
    says: 'sizes named by job (display, headline, title, body, label), each with its own weight',
    sources: [material] },

  // ── colour ──
  { id: 'color/layers', kind: 'color', name: 'three layers', approach: 'layers',
    says: 'ramps of raw colour (grey, your brand, the status colours), then roles named by job that each point at a ramp step; components use only the roles. Light only: no dark values are made up',
    sources: [tokenSpec, radix] },
  { id: 'color/shadcn', kind: 'color', name: 'shadcn pairs', approach: 'pairs',
    says: 'each fill named with the words that go on it (primary and primary-foreground)',
    sources: [{ title: 'shadcn/ui theming', url: 'https://ui.shadcn.com/docs/theming', says: 'background and foreground pairs per slot' }] },
  { id: 'color/flat', kind: 'color', name: 'flat roles', approach: 'flat',
    says: 'a dozen role names, no ramps: enough for a small app with one brand colour',
    sources: [tokenSpec] },

  // ── radius ──
  { id: 'radius/by-job', kind: 'radius', name: 'radius by job', approach: 'by-job',
    says: 'one corner for small parts, one for controls, one for containers, and a pill',
    sources: [{ title: 'Atlassian Design System, radius', url: 'https://atlassian.design/foundations/radius', says: 'radius tokens by job' }], steps: () => [4, 8, 12, 9999] },
  { id: 'radius/base', kind: 'radius', name: 'one base radius', approach: 'derived',
    says: 'one base corner, with smaller and larger steps derived from it',
    sources: [{ title: 'shadcn/ui theming', url: 'https://ui.shadcn.com/docs/theming', says: '`--radius` with sm, md, lg derived' }], steps: () => [6, 8, 10, 14] },

  // ── motion ──
  { id: 'motion/three', kind: 'motion', name: 'three durations', approach: 'durations',
    says: 'fast for small feedback, base for most moves, slow for large ones; ease-out to enter, ease-in to leave',
    sources: [material], steps: () => [120, 200, 320] },

  // ── z ──
  { id: 'z/bands', kind: 'z', name: 'named layers', approach: 'bands',
    says: 'a few named layers (base, sticky, dropdown, overlay, modal, toast) instead of numbers; a local stack uses isolation',
    sources: [{ title: 'MDN, stacking context', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_positioned_layout/Stacking_context', says: 'what creates a stacking context; `isolation: isolate`' }], steps: () => [10, 20, 30, 40, 50, 60] },
];

export const patterns = (kind: Kind) => CATALOG.filter(pattern => pattern.kind === kind);
