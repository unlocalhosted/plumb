// What React code does with values nobody typed while building it (pack-security.js, the REACT pack; asked for by
// MetalUI's report on breaking its own components, 2026-12-31). The page looks right on the author's screen, and the
// fault can't be read off the drawn page.
// Tried and dropped the same day: a list keyed by a name (`key={file.name}`). On three real apps nearly every one was
// the author's own copy, where names can't repeat. Break it's Lists stop finds the real ones by making two alike.
import type { Node } from 'oxc-parser';
import type { Said, SourceContext, SourceRule } from './source.js';

type N = Node & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const written = (node: Node, context: SourceContext, max = 48): string => { const s = context.text.slice(node.start, node.end).replace(/\s+/g, ' '); return s.length > max ? `${s.slice(0, max - 1)}…` : s; };
const unwrap = (n: N): N => /^(?:TSAsExpression|TSSatisfiesExpression|TSNonNullExpression|ParenthesizedExpression|ChainExpression)$/.test(n.type) ? unwrap(n.expression) : n;
const isFunction = (n: N | null | undefined): n is N => !!n && /Function(?:Expression|Declaration)$/.test(n.type);

/** What a file's names are first given: `const x = …`, a function, or an import. */
const files = new WeakMap<Node, Map<string, N | 'import'>>();
function namesOf(context: SourceContext): Map<string, N | 'import'> {
  const program = context.ancestors[0]!;
  const kept = files.get(program);
  if (kept) return kept;
  const out = new Map<string, N | 'import'>();
  const read = (value: unknown): void => {
    if (Array.isArray(value)) { value.forEach(read); return; }
    if (!value || typeof value !== 'object' || typeof (value as N).type !== 'string') return;
    const n = value as N;
    if (n.type === 'ImportDeclaration') { for (const s of n.specifiers as N[]) out.set(s.local.name, 'import'); return; }
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init) out.set(n.id.name, unwrap(n.init));
    if (n.type === 'FunctionDeclaration' && n.id) out.set(n.id.name, n);
    for (const key of Object.keys(n)) if (key !== 'type' && key !== 'start' && key !== 'end') read(n[key]);
  };
  read(program);
  files.set(program, out);
  return out;
}

const FIELD = /^(?:input|textarea|(?:[A-Z]\w*)?(?:Input|Textarea|TextArea|TextField|SearchField|Combobox))$/;
// nothing is composed in these: a number, an email address and a password are typed letter by letter
const NOT_WORDS = /^(?:number|email|password|tel|url|date|time|checkbox|radio|range|file|color|button|submit)$/;
// MDN, Element: keydown event: keydown events fired during IME composition carry isComposing (and keyCode 229)
export const enterComposing: SourceRule = {
  id: 'react/enter-composing', severity: 'warn', read: 'https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event',
  reason: 'In Japanese, Chinese and Korean, Return picks the word being typed. This takes it as “send”, halfway through.',
  needs: /onKeyDown/,
  on: {
    JSXAttribute(node, context): Said | null {
      const n = node as N;
      if (n.name?.name !== 'onKeyDown' || n.value?.type !== 'JSXExpressionContainer') return null;
      const open = context.ancestors[context.ancestors.length - 1] as N;
      if (open?.type !== 'JSXOpeningElement') return null;
      const attrs = open.attributes as N[], attr = (name: string) => attrs.find(a => a.type === 'JSXAttribute' && a.name?.name === name);
      const tag = context.text.slice(open.name.start, open.name.end).split('.').pop()!;
      if (!FIELD.test(tag) && !attr('contentEditable')) return null;
      const type = attr('type')?.value;
      if (type?.type === 'Literal' && NOT_WORDS.test(String(type.value))) return null;
      // a file that asks about composing anywhere has thought about it
      if (/isComposing|keyCode\s*===?\s*229|onComposition(?:Start|End)|composing/i.test(context.text)) return null;
      const given = unwrap(n.value.expression), fn = given.type === 'Identifier' ? namesOf(context).get(given.name) : given;
      if (!fn || fn === 'import') return null;
      // `useCallback((e) => …)`: the function handed in
      const call = fn as N, body: N | null = isFunction(call) ? call : (fn as N).type === 'CallExpression' && isFunction((fn as N).arguments?.[0]) ? (fn as N).arguments[0] as N : null;
      if (!body) return null;
      const text = context.text.slice(body.start, body.end);
      if (!/['"]Enter['"]/.test(text) || /\b(?:metaKey|ctrlKey)\b/.test(text)) return null; // Cmd+Return is not how a word is picked
      return { node, to: 'onKeyDown', given: written(given, context), title: `Return in this \`<${tag}>\` acts while a word is still being composed`,
        action: 'Start the handler with `if (e.nativeEvent.isComposing || e.keyCode === 229) return;`.' };
    },
  },
};

export const REACT_RULES: SourceRule[] = [enterComposing];
