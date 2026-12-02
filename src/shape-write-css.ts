/**
 * A declaration's value written where a stylesheet writes it: a plain stylesheet's rule or a CSS module's, for a page
 * that is not drawn with utility classes (src/shape-write.ts, the tidy; src/shape-edit-write.ts, an edit made on the
 * page). The page says which rule sets a property on an element (overlay/src/shape/code.js, `declaredBy`): its
 * selector as the browser has it and the file the dev server names. This module finds that rule in the file's text and
 * the value in it:
 *
 *   a selector as written          `.panel`, once in the file
 *   a CSS module's class           the browser has `._card_x1y2z` (Vite) or `Card_card__x1y2z` (Next): the rule in the
 *                                  file is written `.card`
 *   a side of a shorthand          `padding-top` in `padding: 12px 16px` is the first of four sides; the shorthand is
 *                                  written again with the side changed, as short as it can be said
 *
 * A file the dev server names by its URL (`/src/plain.css`) is the project's file at that path. Nothing is written
 * here: the callers put the value into their transaction.
 */
import { existsSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { join, relative } from 'node:path';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** The project's file a stylesheet comes from, as the dev server names it: a path, a URL's path, `/@fs/…`. */
export async function sheetFile(root: string, named: string): Promise<string | null> {
  const bare = named.split('?')[0]!.replace(/^\/@fs(?=\/)/, '');
  for (const p of [bare, join(root, bare)]) {
    if (!existsSync(p)) continue;
    try {
      const real = await realpath(p), from = relative(root, real);
      if (from && !from.startsWith('..') && !/(?:^|\/)node_modules\//.test(from)) return real;
    } catch { /* the next */ }
  }
  return null;
}

/** The selectors a rule may be written with in its file: as the browser has it, and with each module class unhashed. */
function written(selector: string): string[] {
  const local = selector.replace(/\.((?:\\.|[\w-])+)/g, (whole, cls: string) => {
    // Vite: `_label_1ak02_7` (the name, a hash, the line); `_label_1ak02`; Next and css-loader: `Card_label__x1y2z`
    const m = /^_(.+)_[A-Za-z0-9]{5}_\d+$/.exec(cls) ?? /^_(.+)_[A-Za-z0-9_-]{5}$/.exec(cls) ?? /^[A-Za-z0-9-]+(?:-module)?_(.+?)__[A-Za-z0-9_-]{5}$/.exec(cls) ?? /^(?:[A-Za-z0-9-]+-module__)?(.+?)___[A-Za-z0-9_-]{5}$/.exec(cls);
    return m ? `.${m[1]}` : whole;
  });
  return local === selector ? [selector] : [selector, local];
}

// The longhands a shorthand is made of, in the order its values are written
const SHORT: Record<string, string[]> = {
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
  margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'],
  'border-radius': ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'],
  'border-color': ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'],
  'border-width': ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'],
  gap: ['row-gap', 'column-gap'],
};
const LOGICAL: Record<string, string> = { 'padding-block-start': 'padding-top', 'padding-block-end': 'padding-bottom', 'padding-inline-start': 'padding-left', 'padding-inline-end': 'padding-right', 'margin-block-start': 'margin-top', 'margin-block-end': 'margin-bottom', 'margin-inline-start': 'margin-left', 'margin-inline-end': 'margin-right' };
export const shorthandOf = (property: string): { name: string; index: number } | null => {
  const p = LOGICAL[property] ?? property;
  for (const [name, list] of Object.entries(SHORT)) { const index = list.indexOf(p); if (index >= 0) return { name, index }; }
  return null;
};

/** The values of a shorthand, one a longhand (CSS's own rule: one value is all four sides, two are top-bottom and
 *  left-right, three are top, left-right and bottom). Null when it is not a plain list of values. */
export function expand(name: string, value: string): string[] | null {
  // an elliptic radius (`8px / 4px`) or an !important is not a plain list; a value in parentheses (`var(--x, 4px)`)
  // is one value, spaces and all
  if (/\/|!important/.test(value)) return null;
  const parts = value.replace(/\([^)]*\)/g, m => m.replace(/\s+/g, '\u0000')).trim().split(/\s+/).map(x => x.replace(/\u0000/g, ' '));
  const n = SHORT[name]!.length;
  if (n === 2) return parts.length === 1 ? [parts[0]!, parts[0]!] : parts.length === 2 ? parts : null;
  const [a, b = a, c = a, d = b] = parts;
  return parts.length >= 1 && parts.length <= 4 ? [a!, b!, c!, d!] : null;
}
/** A shorthand's values said as briefly as CSS allows. */
export function compress(values: string[]): string {
  if (values.length === 2) return values[0] === values[1] ? values[0]! : values.join(' ');
  const [t, r, b, l] = values;
  if (t === r && r === b && b === l) return t!;
  if (t === b && r === l) return `${t} ${r}`;
  if (r === l) return `${t} ${r} ${b}`;
  return values.join(' ');
}

/** A length in px, said in the unit a value was written in (px, rem, em against a 16px root); null when it is worked
 *  out (a var(), a calc()) or is not a length. */
export function spellLength(was: string, px: number): string | null {
  const r = (v: number) => String(Math.round(v * 10000) / 10000);
  if (/^-?[\d.]+px$/.test(was) || was === '0') return px === 0 ? '0' : `${r(px)}px`;
  if (/^-?[\d.]+rem$/.test(was)) return `${r(px / 16)}rem`;
  if (/^-?[\d.]+em$/.test(was)) return `${r(px / 16)}em`;
  return null;
}

export interface Declaration {
  /** the range of the value in the file */
  start: number; end: number; value: string;
  /** the selector as the file writes it, and its line */
  selector: string; line: number;
  /** set when the value is a shorthand's: which of its longhands the property is */
  shorthand?: { name: string; index: number; values: string[] };
}

/** Where a rule's value for a property is written in a stylesheet's text: the rule found once by its selector (or a
 *  CSS module's own name for it), the property itself or the shorthand that sets it. */
export function declarationAt(css: string, selector: string, property: string): Declaration | { why: string } {
  let rules: RegExpMatchArray[] = [], as = selector;
  for (const s of written(selector)) {
    const loose = s.trim().split(/\s+/).map(escape).join('\\s+');
    rules = [...css.matchAll(new RegExp(`(?:^|[}{;,\\s])${loose}\\s*\\{`, 'g'))];
    as = s;
    if (rules.length) break;
  }
  if (rules.length !== 1) return { why: rules.length ? `${as} is written ${rules.length} times` : `${selector} is not written there as the page reads it (nested, or built by a tool)` };
  const open = rules[0]!.index! + rules[0]![0].length, close = css.indexOf('}', open);
  const body = css.slice(open, close < 0 ? css.length : close), line = css.slice(0, open).split('\n').length;
  const find = (name: string) => [...body.matchAll(new RegExp(`(?:^|[\\s;])${escape(name)}\\s*:\\s*([^;}]+?)\\s*(?=;|$)`, 'g'))];
  const own = find(property);
  if (own.length === 1) { const value = own[0]![1]!, start = open + own[0]!.index! + own[0]![0].lastIndexOf(value); return { start, end: start + value.length, value, selector: as, line }; }
  if (own.length > 1) return { why: `${as} sets ${property} ${own.length} times` };
  const short = shorthandOf(property), got = short ? find(short.name) : [];
  if (!short || got.length !== 1) return { why: `${as} does not set ${property} itself${short ? '' : ' (a shorthand does)'}` };
  const value = got[0]![1]!, values = expand(short.name, value);
  if (!values) return { why: `${as} writes ${short.name} as ${value}, which is not a plain list of values` };
  const start = open + got[0]!.index! + got[0]![0].lastIndexOf(value);
  return { start, end: start + value.length, value, selector: as, line, shorthand: { name: short.name, index: short.index, values } };
}
