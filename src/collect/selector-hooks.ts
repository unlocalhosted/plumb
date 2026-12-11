import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseSync, visitorKeys } from 'oxc-parser';
import type { Node } from 'oxc-parser';

/** `.name` as a CSS selector inside text: after a boundary, a bare tag (`svg.name`), or an id, attribute or other classes
 *  of the same compound selector (`.xr-shadow.is-drop`: MetalUI's tests, 0.12.0-rc.7 review). A word before a chain of
 *  dots is a key or a path (`dialog.header.title`), not a selector. */
function selects(text: string, name: string, prefix = false): boolean {
  const pattern = new RegExp(`(^|[^\\w.-]|(?:^|[^\\w.-])(?:#[\\w-]+|\\*)?(?:\\.-?[_a-zA-Z][\\w-]*|\\[[^\\]]*\\])+|(?:^|[^\\w.-])[a-z][a-z0-9]*|\\*|\\]|\\))\\.${name.replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&')}${prefix ? '[\\w-]*' : ''}(?![\\w-])`);
  return pattern.test(text);
}

/**
 * Classes the project's own source uses as selectors: querySelector('.x'), closest, matches, any string
 * that is a CSS selector, and the text of a JSX `<style>` or css`…` template. Such a class is a hook the
 * script (or an inline sheet plumb cannot lower) reads; having no stylesheet rule is how hooks are meant to be.
 * Only the names asked about are looked for, so a project pays for its few suspects, not for every string.
 * With `prefixes`, each name is the fixed start of a class built at runtime (`fr-b-${part}`): `.fr-b-stand` in a
 * querySelector makes the whole family a hook.
 */
export async function selectorHooks(files: readonly string[], names: ReadonlySet<string>, prefixes = false): Promise<Set<string>> {
  const wanted = [...names].filter(name => /^-?[_a-zA-Z][\w-]*$/.test(name)), found = new Set<string>();
  if (!wanted.length) return found;
  const open = new Set(wanted);
  const sources = [...new Set(files)].filter(file => /\.[cm]?[jt]sx?$/.test(file));
  // read side by side, judged in order: which names are hooks doesn't depend on the order files are read in
  for (let at = 0; at < sources.length && open.size; at += 64) {
    const texts = await Promise.all(sources.slice(at, at + 64).map(file => readFile(file, 'utf8').catch(() => undefined)));
    for (const [i, text] of texts.entries()) {
      if (!open.size) break;
      if (text === undefined) continue;
      const file = sources[at + i]!;
      // Cheap gate: most files mention none of the suspects. A name is mentioned (`.name` appears) exactly when it is a
      // start of the run of name characters after some dot, so one pass over the file finds every suspect it mentions.
      const mentioned = new Set<string>();
      for (const match of text.matchAll(/\.([\w-]+)/g)) {
        const run = match[1]!;
        for (let end = 1; end <= run.length; end++) { const name = run.slice(0, end); if (open.has(name)) mentioned.add(name); }
      }
      // or quoted whole, for a class read by name: classList.contains('x'), toHaveClass('x')
      // (the parse below decides; this only lets the file in)
      if (!prefixes && /classList|getElementsByClassName|toHaveClass|toContainClass/.test(text)) for (const name of open) if (text.includes(name)) mentioned.add(name);
      const suspects = [...open].filter(name => mentioned.has(name));
      if (!suspects.length) continue;
      let program: Node;
      try { program = parseSync(file, text).program as unknown as Node; } catch { continue; }
      const strings: string[] = [], named: string[] = [];
      const visit = (node: Node | null | undefined): void => {
        if (!node || typeof node !== 'object') return;
        // a class read by its name: el.classList.contains/add/remove/toggle/replace('x'), getElementsByClassName('x'),
        // and a test's expect(…).toHaveClass('x') (a hook a test asserts on: MetalUI's e2e specs, 0.12.0-rc.6 review)
        if (node.type === 'CallExpression') {
          const call = node as unknown as { callee: { type: string; property?: { name?: string }; name?: string; object?: { type: string; name?: string; property?: { name?: string } } }; arguments: { type: string; value?: unknown }[] };
          const fn = call.callee.type === 'MemberExpression' ? call.callee.property?.name : call.callee.name;
          // classList's own methods only on a classList (`seen.add('bg-white')` is a Set, not a hook)
          const on = call.callee.object, list = on?.type === 'MemberExpression' ? on.property?.name : on?.name;
          const reads = fn && (/^(?:getElementsByClassName|toHaveClass|toContainClass)$/.test(fn) || /^(?:contains|add|remove|toggle|replace)$/.test(fn) && list === 'classList');
          if (reads) for (const a of call.arguments) if (a.type === 'Literal' && typeof a.value === 'string') named.push(...a.value.split(/\s+/));
        }
        if (node.type === 'Literal' && typeof (node as { value?: unknown }).value === 'string') strings.push((node as unknown as { value: string }).value);
        else if (node.type === 'TemplateElement') strings.push(((node as unknown as { value: { cooked?: string | null; raw: string } }).value.cooked ?? (node as unknown as { value: { raw: string } }).value.raw));
        else if (node.type === 'JSXText' && node.value.includes('{')) strings.push(node.value);
        for (const key of visitorKeys[node.type] ?? []) {
          const child = (node as unknown as Record<string, unknown>)[key];
          if (Array.isArray(child)) for (const item of child) visit(item as Node);
          else visit(child as Node);
        }
      };
      visit(program);
      for (const name of suspects) if (strings.some(value => value.includes(`.${name}`) && selects(value, name, prefixes)) || (!prefixes && named.includes(name))) { found.add(name); open.delete(name); }
    }
  }
  return found;
}

const TEST_DIRS = ['e2e', 'tests', 'test', '__tests__', 'playwright', 'cypress'];
/**
 * The test files that can hold an app's hooks: the test folders in the app's root and in each folder above it up to the
 * repository's root (a monorepo keeps its end-to-end specs at the top). A class a test selects on is a hook, though the
 * app's own source never names it. At most `cap` files, scripts only, no dependencies.
 */
export async function testFiles(root: string, cap = 2000): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    if (out.length >= cap) return;
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (out.length >= cap) return;
      if (entry.isDirectory()) { if (!/^(?:node_modules|dist|build|\.git|coverage|test-results|playwright-report)$/.test(entry.name)) await walk(join(dir, entry.name)); }
      else if (/\.[cm]?[jt]sx?$/.test(entry.name)) out.push(join(dir, entry.name));
    }
  };
  for (let dir = root, depth = 0; depth < 6; depth++) {
    for (const name of TEST_DIRS) if (existsSync(join(dir, name))) await walk(join(dir, name));
    if (existsSync(join(dir, '.git')) || dirname(dir) === dir) break;
    dir = dirname(dir);
  }
  return out;
}
