import { parseSync } from 'oxc-parser';

/**
 * A class fix written as the CSS it stands for, into the styled block that draws the element (Linaria, styled-components,
 * Emotion: `const StyledCell = styled.div\`…\``). An app styled that way has no class strings to change: Twenty's 48
 * page fixes were all refused as "a component" (2026-12-02). Only classes that stand for fixed CSS are written; one that
 * takes a value from a scale (gap-2, outline-black/10) needs the project's own theme value, so it stays words.
 */
const FIXED: Record<string, [string, string][]> = {
  'touch-manipulation': [['touch-action', 'manipulation']], 'touch-none': [['touch-action', 'none']], 'touch-auto': [['touch-action', 'auto']],
  'flex-wrap': [['flex-wrap', 'wrap']], 'flex-nowrap': [['flex-wrap', 'nowrap']],
  'self-start': [['align-self', 'flex-start']], 'self-center': [['align-self', 'center']], 'self-end': [['align-self', 'flex-end']], 'self-stretch': [['align-self', 'stretch']],
  'box-border': [['box-sizing', 'border-box']], 'box-content': [['box-sizing', 'content-box']],
  'min-w-0': [['min-width', '0']], 'min-h-0': [['min-height', '0']], 'shrink-0': [['flex-shrink', '0']],
  'bg-no-repeat': [['background-repeat', 'no-repeat']], 'bg-cover': [['background-size', 'cover']], 'bg-contain': [['background-size', 'contain']], 'bg-center': [['background-position', 'center']],
  'overflow-auto': [['overflow', 'auto']], 'overflow-hidden': [['overflow', 'hidden']], 'overflow-clip': [['overflow', 'clip']],
  'overflow-x-auto': [['overflow-x', 'auto']], 'overflow-y-auto': [['overflow-y', 'auto']],
  'whitespace-nowrap': [['white-space', 'nowrap']], 'break-words': [['overflow-wrap', 'break-word']],
  'truncate': [['overflow', 'hidden'], ['text-overflow', 'ellipsis'], ['white-space', 'nowrap']],
  'select-none': [['user-select', 'none']], 'pointer-events-none': [['pointer-events', 'none']], 'cursor-pointer': [['cursor', 'pointer']],
  'isolate': [['isolation', 'isolate']], 'tabular-nums': [['font-variant-numeric', 'tabular-nums']],
  'text-balance': [['text-wrap', 'balance']], 'text-pretty': [['text-wrap', 'pretty']],
};

/** The declarations a fix's classes stand for, or null when one of them needs a scale, a variant or a selector. */
export function cssOf(classes: string): [string, string][] | null {
  const out: [string, string][] = [];
  for (const name of classes.split(/\s+/).filter(Boolean)) {
    const arbitrary = /^\[([a-z-]+):([^\]]+)\]$/.exec(name);
    if (arbitrary) { out.push([arbitrary[1]!, arbitrary[2]!.replaceAll('_', ' ')]); continue; }
    const fixed = FIXED[name];
    if (!fixed) return null;
    out.push(...fixed);
  }
  return out.length ? out : null;
}

type AnyNode = { type: string; start: number; end: number; [key: string]: unknown };
/** The template of the styled block a JSX tag names, declared in the same file: `const <tag> = styled.x\`…\`` or `styled(Y)\`…\``. */
function styledTemplate(file: string, text: string, tag: string): AnyNode | undefined {
  let program: { body: AnyNode[] };
  try { program = parseSync(file, text).program as unknown as { body: AnyNode[] }; } catch { return undefined; }
  const styledTag = (node: AnyNode | undefined): boolean => {
    if (!node) return false;
    if (node.type === 'MemberExpression') return styledTag(node.object as AnyNode) || (node.object as AnyNode)?.type === 'Identifier' && (node.object as { name: string }).name === 'styled';
    if (node.type === 'CallExpression') return (node.callee as AnyNode)?.type === 'Identifier' && (node.callee as { name: string }).name === 'styled' || styledTag(node.callee as AnyNode);
    return node.type === 'Identifier' && (node as { name?: string }).name === 'styled';
  };
  for (const statement of program.body) {
    const declaration = (statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement) as AnyNode | null;
    if (declaration?.type !== 'VariableDeclaration') continue;
    for (const declarator of declaration.declarations as AnyNode[]) {
      const id = declarator.id as AnyNode & { name?: string }, init = declarator.init as AnyNode | null;
      if (id?.type === 'Identifier' && id.name === tag && init?.type === 'TaggedTemplateExpression' && styledTag(init.tag as AnyNode)) return init.quasi as AnyNode;
    }
  }
  return undefined;
}

export interface StyledEdit { start: number; end: number; replacement: string; added: string[] }
/**
 * The declarations added to the element's styled block: each at the top level of the block, where its property falls
 * in the block's own order (alphabetical, as Twenty keeps them), at its indentation. A property the block already sets
 * to the same value is left; set to another value, it is refused: which one the element should have is a person's call.
 * Throws the reason when it can't be written.
 */
export function styledEdit(file: string, text: string, tag: string, classes: string): StyledEdit {
  const declarations = cssOf(classes);
  if (!declarations) throw new Error(`${classes} takes a value from a scale or a variant; write its CSS by hand.`);
  const template = styledTemplate(file, text, tag);
  if (!template) throw new Error(`<${tag}> isn't a styled block in this file.`);
  const start = template.start + 1, end = template.end - 1;
  // what the block says, with each ${…} masked to x's (same length, same newlines): braces and colons in an
  // interpolation are not the block's own
  let masked = text.slice(start, end);
  for (const expression of template.expressions as AnyNode[]) {
    const from = expression.start - 2 - start, to = expression.end + 1 - start;
    masked = masked.slice(0, from) + masked.slice(from, to).replace(/[^\n]/g, 'x') + masked.slice(to);
  }
  const lines = masked.split('\n'), original = text.slice(start, end).split('\n');
  const top: { index: number; prop: string; value: string; indent: string }[] = [];
  let depth = 0;
  lines.forEach((line, index) => {
    const declared = depth === 0 ? /^(\s*)([a-z-]+)\s*:\s*(.*?);?\s*$/.exec(line) : null;
    if (declared && !line.includes('{')) top.push({ index, prop: declared[2]!, value: (/:\s*(.*?);?\s*$/.exec(original[index]!)?.[1] ?? '').trim(), indent: declared[1]! });
    for (const char of line) depth += char === '{' ? 1 : char === '}' ? -1 : 0;
  });
  const indent = top[0]?.indent ?? '  ', added: string[] = [];
  const inserts = new Map<number, string[]>(); // before line index → lines
  for (const [prop, value] of declarations) {
    const there = top.find(d => d.prop === prop);
    if (there) { if (there.value === value) continue; throw new Error(`<${tag}> already sets ${prop}: ${there.value}; change it to ${value} by hand if that's meant.`); }
    const after = top.find(d => d.prop > prop);
    const at = after ? after.index : top.length ? top[top.length - 1]!.index + 1 : lines[0]!.trim() ? 0 : 1;
    inserts.set(at, [...inserts.get(at) ?? [], `${indent}${prop}: ${value};`]);
    added.push(`${prop}: ${value}`);
  }
  if (!added.length) throw new Error(`<${tag}> already has ${classes}.`);
  const out: string[] = [];
  original.forEach((line, index) => { out.push(...inserts.get(index) ?? [], line); });
  if (inserts.has(original.length)) out.push(...inserts.get(original.length)!);
  return { start, end, replacement: out.join('\n'), added };
}

/** Whether a styled-block fix can be written, and why not: the page check asks before it offers one. */
export function styledRefusal(file: string, text: string, tag: string, classes: string): string | null {
  try { styledEdit(file, text, tag, classes); return null; } catch (error) { return error instanceof Error ? error.message : 'refused'; }
}
