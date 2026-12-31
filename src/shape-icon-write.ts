/**
 * An icon drawn a size other than the ones it is listed with, put right where it is written (overlay/src/shape/rows.js
 * finds it: a menu's "Reports" starts 2px left of the labels round it because its icon is 16px and theirs are 18px).
 *
 * The page says which tag the icon was drawn with and what sets it apart (`<Chart size={16}>` where the others have
 * `size={18}`), and never which line: an icon's own element carries the stamp of the icon component, which draws every
 * icon. So the tag is looked for in the project's code: the same name, the same setting written there as a plain value.
 * When several places are written so, the one whose tag, object or line of data also holds the row's label is it. When
 * that still leaves more than one, or none, nothing is written and the reason is said.
 *
 *   iconEdit(row, files)  files: every source file, as { file, text }
 *     → { file, start, end, next, line, change } | { why }
 */
import { parseSync } from 'oxc-parser';

/** One setting that sets the odd icon apart: `from` is null where its tag does not say one. */
export interface IconSetting { name: string; prop: string; from: string | number | null; to: string | number }
export interface IconRow { what: string; icon?: { from: number; to: number; how?: IconSetting[] } | null }
export interface IconEdit { file: string; start: number; end: number; next: string; line: number; change: string }

type Any = { type: string; start: number; end: number; [key: string]: unknown };
const isNode = (v: unknown): v is Any => Boolean(v && typeof v === 'object' && typeof (v as Any).type === 'string');
function walk(node: Any, up: Any[], visit: (node: Any, up: Any[]) => void): void {
  visit(node, up);
  const next = [...up, node];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'type' || key === 'start' || key === 'end') continue;
    if (Array.isArray(value)) { for (const v of value) if (isNode(v)) walk(v, next, visit); } else if (isNode(value)) walk(value, next, visit);
  }
}
const tagName = (n: Any): string => (n.type === 'JSXIdentifier' ? String(n.name) : n.type === 'JSXMemberExpression' ? tagName(n.property as Any) : '');
// a plain value written on a tag: size={16}, size="16", className="size-4"; its range is the value without its quotes
function plain(attribute: Any): { value: string | number; start: number; end: number } | null {
  let v = attribute.value as Any | null;
  if (v?.type === 'JSXExpressionContainer') v = v.expression as Any;
  if (!v || v.type !== 'Literal') return null;
  const value = v.value;
  return typeof value === 'number' ? { value, start: v.start, end: v.end } : typeof value === 'string' ? { value, start: v.start + 1, end: v.end - 1 } : null;
}
const same = (a: string | number | null, b: string | number | null) => a !== null && b !== null && String(a).replace(/px$/, '') === String(b).replace(/px$/, '');
const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length;

export function iconEdit(row: IconRow, files: readonly { file: string; text: string }[]): IconEdit | { why: string } {
  const how = row.icon?.how ?? [];
  if (!how.length) return { why: 'the page does not say which setting makes its icon another size' };
  let most = 0;
  for (const h of how) {
    const found: { edit: IconEdit; labelled: boolean }[] = [];
    for (const { file, text } of files) {
      if (!text.includes(`<${h.name}`) && !text.includes(`.${h.name}`)) continue;
      let program: Any;
      try { program = parseSync(file, text).program as unknown as Any; } catch { continue; }
      walk(program, [], (node, up) => {
        if (node.type !== 'JSXOpeningElement' || tagName(node.name as Any) !== h.name) return;
        const attributes = node.attributes as Any[], attribute = attributes.find(a => a.type === 'JSXAttribute' && (a.name as Any).name === h.prop);
        let edit: Pick<IconEdit, 'start' | 'end' | 'next' | 'change'> | null = null;
        if (h.from === null) {
          // the tag says no size and takes the component's own: it is given the one the others have. With props spread
          // onto it the size may come from there, so it is left
          if (attribute || attributes.some(a => a.type === 'JSXSpreadAttribute')) return;
          const end = (node.name as Any).end;
          edit = { start: end, end, next: ` ${h.prop}=${typeof h.to === 'number' ? `{${h.to}}` : JSON.stringify(h.to)}`, change: `+ ${h.prop} ${h.to}` };
        } else {
          const at = attribute && plain(attribute); if (!at) return;
          if (h.prop === 'className') {
            const words = String(at.value).split(/(\s+)/), k = words.indexOf(String(h.from)); if (k < 0) return;
            edit = { start: at.start, end: at.end, next: words.map((w, n) => (n === k ? String(h.to) : w)).join(''), change: `${h.from} → ${h.to}` };
          } else if (same(at.value, h.from)) edit = { start: at.start, end: at.end, next: typeof at.value === 'number' ? String(h.to).replace(/px$/, '') : String(h.to), change: `${h.prop} ${at.value} → ${h.to}` };
        }
        if (!edit) return;
        // the label beside it in the code: in the tag that holds the icon, or the object of a list it is written in.
        // The nearest three only: a whole menu holds every label
        const own = up.filter(n => /^(JSXElement|ObjectExpression|ArrayExpression)$/.test(n.type)).slice(-4, -1).reverse();
        const near = own.find(n => (n.type === 'JSXElement' || n.type === 'ObjectExpression') && text.slice(n.start, n.end).includes(row.what));
        const alone = near ? text.slice(near.start, near.end).split(`<${h.name}`).length === 2 : false;
        found.push({ edit: { file, ...edit, line: lineOf(text, node.start) }, labelled: alone });
      });
    }
    const beside = found.filter(f => f.labelled);
    if (beside.length === 1) return beside[0]!.edit;
    if (found.length === 1) return found[0]!.edit;
    most = Math.max(most, found.length);
  }
  const h = how[0]!, tag = `<${h.name}${h.from === null ? '' : h.prop === 'className' ? ` className="… ${h.from} …"` : ` ${h.prop}={${h.from}}`}>`;
  return { why: most ? `${tag} is written in ${most} places, and none holds "${row.what}" alone` : `${tag} is not written in the project's code as a plain value` };
}
