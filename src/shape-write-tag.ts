/**
 * A class put on a JSX tag whose className is worked out by code (src/shape-write.ts, src/shape-layout-write.ts).
 *
 * A tag can draw an element with no class at all, though its className is code: `className={v.volume ? full() : ''}`,
 * where `full()` returns `cls`, and `cls` is '' when the call leaves it out. No text in the code holds a class of that
 * element, so a class it takes has nowhere to go among the texts. When every element the line draws takes the same
 * class, it goes on the tag itself, beside what the code works out, and so reaches them all whichever text drew each:
 *
 *   className="a b"              → "a b c"
 *   className={`a ${x}`}          → {`a ${x} c`}
 *   className={cn(a, b)}          → {cn(a, b, 'c')}       (last: where a joiner that merges keeps the later class)
 *   className={v ? full() : ''}   → {`${v ? full() : ''} c`}
 *
 * When only some of the line's elements take it, which text drew which cannot be told from classes that are not
 * there, and `emptyWhy` says so in words.
 */
import type { ClassTrace } from './shape-write-classes.js';

/** The end of the expression that starts just inside `{` at `start`: the offset of its closing `}`, or -1. */
function closeOf(text: string, start: number): number {
  let depth = 0, quote: string | null = null;
  const stack: number[] = [];
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (quote === '`' && c === '$' && text[i + 1] === '{') { stack.push(depth); depth = 0; quote = null; i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') {
      if (depth === 0) { if (stack.length) { depth = stack.pop()!; quote = '`'; continue; } return i; }
      depth--;
    }
  }
  return -1;
}

/** Where the template literal that opens `s` closes: the offset of its last backtick, or -1. */
function templateEnd(s: string): number {
  for (let i = 1; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '$' && s[i + 1] === '{') { const c = closeOf(s, i + 2); if (c < 0) return -1; i = c; continue; }
    if (s[i] === '`') return i;
  }
  return -1;
}

const HELPER = /^(?:cn|clsx|cx|twMerge|twJoin|classNames|classnames)\s*\(/;

/** The opening tag with classes put beside what its className works out; or why not. */
export function appendClasses(tag: string, put: string[]): string | { why: string } {
  if (!put.length) return tag;
  const attr = /\sclassName\s*=\s*/.exec(tag);
  if (!attr) return { why: 'it has no className to put a class beside' };
  const at = attr.index + attr[0].length, words = put.join(' ');
  const lit = /^(["'])([^"'\n]*)\1/.exec(tag.slice(at));
  if (lit) { const end = at + lit[0].length - 1; return `${tag.slice(0, end)}${lit[2]!.trim() ? ' ' : ''}${words}${tag.slice(end)}`; }
  if (tag[at] !== '{') return { why: 'its className is not text or code in braces' };
  const close = closeOf(tag, at + 1);
  if (close < 0) return { why: 'its className cannot be read' };
  const inner = tag.slice(at + 1, close), expr = inner.trim(), lead = inner.slice(0, inner.length - inner.trimStart().length);
  let next: string;
  if (expr.startsWith('`') && templateEnd(expr) === expr.length - 1) next = `${expr.slice(0, -1)}${/\s$/.test(expr.slice(0, -1)) ? '' : ' '}${words}\``;
  else if (HELPER.test(expr) && expr.endsWith(')')) next = `${expr.slice(0, -1).replace(/,\s*$/, '')}, '${words}')`;
  else next = `\`\${${expr}} ${words}\``;
  return `${tag.slice(0, at + 1)}${lead}${next}${tag.slice(close - (inner.length - inner.trimEnd().length))}`;
}

/** Why a class for an element with no class of its own has no certain place: where its className can come from, and
 *  which of the line's elements does not take it. */
export function emptyWhy(trace: ClassTrace, line: number, held: string): string {
  const none = [...new Set(trace.leaves.filter(l => !l.classes.length).map(l => l.where))];
  const from = [...new Set(trace.leaves.map(l => l.where))];
  const said = none.length ? `its className gives it no class here: ${none.slice(0, 3).join(', ')}${none.length > 3 ? ` and ${none.length - 3} more` : ''} ${none.length === 1 ? 'is' : 'are'} empty, and which of the texts it can come from drew it cannot be told from classes it does not have` : 'none of the texts its className can come from is the one drawn on it';
  return `${said}; a class can go on the tag at line ${line} only when everything the tag draws takes it, and ${held} does not`;
}
