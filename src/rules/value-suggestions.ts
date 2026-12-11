import { colorDistance, oklab } from './families.js';
import type { Decision } from '../report.js';
import { compatible, prefixProperty } from '../../overlay/src/token-jobs.js';

const colorPrefixes = new Set(['bg', 'text', 'border', 'ring', 'fill', 'stroke', 'outline', 'divide', 'accent', 'caret', 'decoration', 'from', 'via', 'to', 'shadow']);
const spacingPrefixes = new Set(['p', 'px', 'py', 'pt', 'pr', 'pb', 'pl', 'ps', 'pe', 'm', 'mx', 'my', 'mt', 'mr', 'mb', 'ml', 'ms', 'me', 'gap', 'gap-x', 'gap-y', 'space-x', 'space-y', 'w', 'h', 'size', 'inset', 'inset-x', 'inset-y', 'top', 'right', 'bottom', 'left', 'min-w', 'min-h', 'max-w', 'max-h']);
const JOB_WORDS: Record<string, string> = { text: 'words', fill: 'fills', edge: 'edges' };
export const split = (token: string): { variants: string; base: string } => {
  const at = token.includes('[') ? -1 : token.lastIndexOf(':');
  return { variants: token.slice(0, at + 1), base: token.slice(at + 1) };
};
const pixels = (value: string | undefined): number | undefined => {
  const match = value?.trim().match(/^(-?[\d.]+)(px|rem)$/);
  return match ? Number(match[1]) * (match[2] === 'rem' ? 16 : 1) : undefined;
};

/**
 * A dead utility whose intended value is knowable (`bg-white` is #fff, `p-4` is 16px on Tailwind's default
 * scale) is answered with the project's tokens nearest by VALUE in the same family, not by spelling.
 * Undefined when the value is unknowable or the project has nothing comparable: the caller falls back to names.
 */
/** `offJob`: no token of the right job is near, and these name a token of another job with exactly the colour meant,
 * offered only for a class that is broken today (its words say the token's job, so the person can tell). */
export type Suggestions = string[] & { offJob?: string; placeJob?: string };
export function valueSuggestions(token: string, decisions: readonly Decision[], theme: ReadonlySet<string>): Suggestions | undefined {
  const { variants, base: raw } = split(token);
  const important = raw.startsWith('!') ? '!' : '', stripped = raw.replace(/^!/, '');
  const [body = '', opacity] = stripped.split('/', 2) as [string, string | undefined];
  const own0 = (namespace: string) => decisions.filter(item => item.family === 'color' && item.origin !== 'framework' && item.name.startsWith(namespace) && theme.has(item.name));
  // `text-fg-muted` where the theme says `--color-muted: var(--fg-muted)`: the class was named after the variable
  // behind a token, so the token is what was meant
  for (let at = body.indexOf('-'); at > 0; at = body.indexOf('-', at + 1)) {
    const head = body.slice(0, at), rest = body.slice(at + 1);
    if (!colorPrefixes.has(head)) continue;
    const backed = own0('--color-').filter(item => new RegExp(`^var\\(\\s*--${rest.replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*[,)]`).test(item.value.trim()));
    if (backed.length) return backed.slice(0, 2).map(item => `${variants}${important}${head}-${item.name.slice('--color-'.length)}${opacity === undefined ? '' : `/${opacity}`}`);
    break;
  }
  const cut = body.lastIndexOf('-');
  if (cut < 1) return;
  const prefix = body.slice(0, cut), name = body.slice(cut + 1);
  const own = (family: Decision['family'], namespace: string) => decisions.filter(item => item.family === family && item.origin !== 'framework' && item.name.startsWith(namespace) && theme.has(item.name));
  const ranked: { name: string; distance: number }[] = [];
  // the same colour in a token meant for another job: `border-white` on a dark film is `on-accent`'s white
  const exact: { name: string; job: string }[] = [];
  let placeJob = 'edges';
  // a second answer only when it looks like the first: white's nearest after `on-accent` was the amber `warning`, a
  // different colour offered as if it were the same (OKLab 0.1 is a step a person sees as "a little different")
  let alike = 0;
  if (colorPrefixes.has(prefix) && /^[a-z]+$/.test(name)) {
    const wanted = oklab(name);
    if (!wanted || /^(?:currentcolor|transparent|inherit|initial|unset|none|revert)$/i.test(name)) return;
    alike = 0.1;
    // only tokens whose job fits the place (docs/briefs/token-jobs.md §5): `text-black` is never `text-line`, and
    // `bg-white` is never `bg-on-accent`, the brand's words; a grey, black or white place gets neutral tokens, and nothing
    // further than a step a person would call "a little different"
    const prop = prefixProperty(prefix) ?? 'color';
    placeJob = prop === 'color' ? 'words' : /background/.test(prop) ? 'fills' : 'edges';
    const neutral = Math.hypot(wanted[1], wanted[2]) < 0.03;
    const ceiling = /^(?:white|black)$/.test(name) ? 0.2 : 0.15;
    for (const item of own('color', '--color-')) {
      const lab = oklab(item.resolved ?? item.value), short = item.name.slice('--color-'.length);
      if (!lab) continue;
      // a see-through token is not the opaque colour it was mixed from: 42% black is grey, not black
      const distance = colorDistance(wanted, lab) + Math.abs(wanted[3] - lab[3]);
      if (!compatible(item, { prop })) {
        if (distance < 0.005 && !item.scope) exact.push({ name: `${prefix}-${short}`, job: item.job?.jobs.map(job => JOB_WORDS[job] ?? job).join(' and ') ?? 'another job' });
        continue;
      }
      if (neutral && Math.hypot(lab[1], lab[2]) >= 0.03) continue;
      if (distance <= ceiling) ranked.push({ name: `${prefix}-${short}`, distance });
    }
  } else if (spacingPrefixes.has(prefix) && /^\d+(?:\.\d+)?$/.test(name)) {
    // Tailwind's default step is 0.25rem; this class is dead because the project dropped that scale.
    const wanted = Number(name) * 4;
    alike = 4;
    const prop = prefixProperty(prefix) ?? 'padding';
    for (const item of own('spacing', '--spacing-')) {
      // a page measure or another component's nudge is not a spacing step
      if (!compatible(item, { prop })) continue;
      const px = pixels(item.resolved ?? item.value);
      if (px !== undefined && Math.abs(px - wanted) <= Math.max(4, wanted * 0.5)) ranked.push({ name: `${prefix}-${item.name.slice('--spacing-'.length)}`, distance: Math.abs(px - wanted) });
    }
  } else return;
  // nothing of the right job is close: say so, never fall back to a token of another job
  if (!ranked.length) {
    const first = exact.sort((a, b) => a.name.localeCompare(b.name))[0];
    return first ? Object.assign([`${variants}${important}${first.name}${opacity === undefined ? '' : `/${opacity}`}`], { offJob: first.job, placeJob }) : [];
  }
  ranked.sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name));
  const picked = [...new Map(ranked.filter(item => item.distance <= ranked[0]!.distance + alike).map(item => [item.name, item])).keys()].slice(0, 2);
  return picked.length ? picked.map(item => `${variants}${important}${item}${opacity === undefined ? '' : `/${opacity}`}`) : undefined;
}
