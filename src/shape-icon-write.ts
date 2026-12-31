/**
 * An icon drawn a size other than the ones it is listed with, put right where it is written (overlay/src/shape/rows.js
 * finds it: a menu's "Reports" starts 2px left of the labels round it because its icon is 16px and theirs are 18px).
 *
 * The page says which tag the icon was drawn with and what sets it apart (`<Chart size={16}>` where the others have
 * `size={18}`), and never which line: an icon's own element carries the stamp of the icon component, which draws every
 * icon. So the tag is looked for in the project's code: the same name, the same setting written there as a plain value,
 * beside this row's label and none of the others'. A tag that is the only one of its kind in the project is not enough:
 * the menu may work its sizes out, and that one tag be on another page. Exactly one place must fit, or nothing is
 * written and the reason is said.
 *
 *   iconEdit(row, files)  files: every source file, as { file, text }
 *     → { file, parts: [{ start, end, next }], line, change } | { why }
 */
import { extname } from 'node:path';
import { parseSync } from 'oxc-parser';

/** One setting that sets the odd icon apart: `from` is null where its tag does not say one; `and`, a second setting that
 *  says the same (a height beside a width). For a class, `from` and `to` are the classes that set its two sides. */
export interface IconSetting { name: string; prop: string; and?: string; from: string | number | null; to: string | number }
export interface IconRow { what: string; others?: string[]; icon?: { from: number; to: number; how?: IconSetting[] } | null }
export interface IconEdit { file: string; parts: { start: number; end: number; next: string }[]; line: number; change: string }

type Any = { type: string; start: number; end: number; [key: string]: unknown };
const isNode = (v: unknown): v is Any => Boolean(v && typeof v === 'object' && typeof (v as Any).type === 'string');
function walk(node: Any, up: Any[], visit: (node: Any, up: Any[]) => void): void {
  visit(node, up);
  const next = [...up, node];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'type' || key === 'start' || key === 'end' || key === 'parent') continue;
    if (Array.isArray(value)) { for (const v of value) if (isNode(v)) walk(v, next, visit); } else if (isNode(value)) walk(value, next, visit);
  }
}
/** The file as a tree, or null when it does not parse as any of the languages its name allows. */
function parse(file: string, text: string): Any | null {
  const ext = extname(file).slice(1), langs: ('ts' | 'tsx' | 'jsx')[] = ext === 'tsx' ? ['tsx'] : /^[mc]?ts$/.test(ext) ? ['ts'] : ['jsx', 'tsx'];
  for (const lang of langs) { try { const got = parseSync(file, text, { lang }); if (!got.errors.length) return got.program as unknown as Any; } catch { /* the next language */ } }
  return null;
}
const tagName = (n: Any): string => (n.type === 'JSXIdentifier' ? String(n.name) : n.type === 'JSXMemberExpression' ? tagName(n.property as Any) : '');
// a plain value written on a tag: size={16}, size="16", className="size-4"; its range is the value without its quotes.
// One written with an escape in it is left: what is between the quotes is not the value
function plain(attribute: Any | undefined, text: string): { value: string | number; start: number; end: number } | null {
  let v = (attribute?.value ?? null) as Any | null;
  if (v?.type === 'JSXExpressionContainer') v = v.expression as Any;
  if (!v || v.type !== 'Literal') return null;
  if (typeof v.value === 'number') return { value: v.value, start: v.start, end: v.end };
  return typeof v.value === 'string' && text.slice(v.start + 1, v.end - 1) === v.value ? { value: v.value, start: v.start + 1, end: v.end - 1 } : null;
}
const size = (v: string | number | null) => (v === null ? null : /^\d+(?:\.\d+)?(?:px)?$/.test(String(v)) ? parseFloat(String(v)) : null);
const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length;
// every whole piece of words in a part of the tree: text between tags, and plain strings
function wordsIn(node: Any): Set<string> {
  const out = new Set<string>(), tidy = (s: string) => s.trim().replace(/\s+/g, ' ');
  walk(node, [], n => { if (n.type === 'JSXText') out.add(tidy(String(n.value))); else if (n.type === 'Literal' && typeof n.value === 'string') out.add(tidy(n.value)); });
  return out;
}

export function iconEdit(row: IconRow, files: readonly { file: string; text: string }[]): IconEdit | { why: string } {
  const how = row.icon?.how ?? [];
  if (!how.length) return { why: 'the page does not say which setting makes its icon another size' };
  const others = new Set((row.others ?? []).filter(o => o !== row.what));
  let elsewhere = 0;
  for (const h of how) {
    const found: IconEdit[] = [];
    for (const { file, text } of files) {
      if (!text.includes(row.what) || !new RegExp(`<(?:[\\w.]+\\.)?${h.name.replace(/[^\w$]/g, '')}\\b`).test(text)) continue;
      const program = parse(file, text); if (!program) continue;
      walk(program, [], (node, up) => {
        if (node.type !== 'JSXOpeningElement' || tagName(node.name as Any) !== h.name) return;
        const attributes = node.attributes as Any[], named = (name: string) => attributes.find(a => a.type === 'JSXAttribute' && (a.name as Any).name === name);
        const parts: IconEdit['parts'] = []; let change = '';
        if (h.from === null) {
          // the tag says no size and takes the component's own: it is given the one the others have. With props spread
          // onto it the size may come from there, so it is left
          if (named(h.prop) || attributes.some(a => a.type === 'JSXSpreadAttribute')) return;
          const end = ((node.typeArguments ?? node.typeParameters ?? node.name) as Any).end;
          parts.push({ start: end, end, next: ` ${h.prop}=${typeof h.to === 'number' ? `{${h.to}}` : JSON.stringify(h.to)}` }); change = `+ ${h.prop} ${h.to}`;
        } else if (h.prop === 'className') {
          const at = plain(named('className') ?? named('class'), text); if (!at) return;
          const from = String(h.from).split(' '), words = String(at.value).split(/(\s+)/); if (!from.every(c => words.includes(c))) return;
          // the first of its classes gives its place to the ones it takes; the other goes, with the space before it
          const [first, ...rest] = from, next = words.flatMap((w, k) => (w === first ? [String(h.to)] : rest.includes(w) || (rest.includes(words[k + 1] ?? '') && /^\s+$/.test(w)) ? [] : [w])).join('');
          parts.push({ start: at.start, end: at.end, next }); change = `${h.from} → ${h.to}`;
        } else {
          for (const prop of h.and ? [h.prop, h.and] : [h.prop]) {
            const at = plain(named(prop), text); if (!at || size(at.value) === null || size(at.value) !== size(h.from)) return;
            parts.push({ start: at.start, end: at.end, next: typeof at.value === 'number' ? String(size(h.to)) : String(h.to) });
          }
          change = `${h.prop} ${h.from} → ${h.to}`;
        }
        // the row it is written in: the nearest tag or object round it that says this row's label whole, and says no
        // other row's (a menu holds them all)
        const round = up.slice(0, -1).reverse().filter(n => n.type === 'JSXElement' || n.type === 'ObjectExpression');
        for (const n of round) {
          const said = wordsIn(n);
          if ([...others].some(o => said.has(o))) break;
          if (said.has(row.what)) { found.push({ file, parts, change, line: lineOf(text, node.start) }); return; }
        }
        elsewhere++;
      });
    }
    if (found.length === 1) return found[0]!;
    if (found.length > 1) return { why: `<${h.name}> beside "${row.what}" is written in ${found.length} places` };
  }
  const h = how[0]!, tag = `<${h.name}${h.from === null ? '' : h.prop === 'className' ? ` className="… ${h.from} …"` : ` ${h.prop}={${h.from}}`}>`;
  return { why: elsewhere ? `${tag} is written in the code, but not beside "${row.what}"` : `${tag} is not written beside "${row.what}" as a plain value` };
}
