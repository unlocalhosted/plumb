import { makeFinding, familyNames, count, plural } from '../messages.js';
import { matchesGlob, relative } from 'node:path';
import { readFile } from 'node:fs/promises';
import type { PlumbConfig } from '../config.js';
import type { DecisionRecord } from '../decisions/index.js';
import { references } from '../collect/source.js';
import type { Declaration, Decision, Family, Finding } from '../report.js';

export type DeadDecisionCounts = Partial<Record<Family, { total: number; used: number; exported: number; dead: number }>>;
const valueRefs = (value: string) => [...references(value), ...[...value.matchAll(/\{([\w.-]+)\}/g)].map(match => match[1]!)];
const refName = (ref: string) => /^var\(\s*([\w.-]+)(?:\s*,[\s\S]*)?\)$/.exec(ref)?.[1] ?? /^\{([\w.-]+)\}$/.exec(ref)?.[1] ?? ref;

/** Reference reachability, including numeric unit expressions matched by provenance. Definitions are edges, not roots. */
/** `pause`: asked every few thousand declarations, a promise when the work should give way (session/runtime.ts). */
export async function deadDecisions(root: string, declarations: Declaration[], record: DecisionRecord, config: PlumbConfig, usedNumericSpacing: string[] = [], pause?: () => Promise<void> | undefined, sources: string[] = []): Promise<{ findings: Finding[]; counts: DeadDecisionCounts }> {
  const breathe = async (i: number) => { if (i % 4096 === 0) { const wait = pause?.(); if (wait) await wait; } };
  const decisions = [...new Map([...(record.inventory ?? []), ...record.decisions].map(d => [`${d.family}:${d.name}`, d])).values()];
  const byRef = new Map<string, Decision[]>();
  for (const decision of decisions) for (const ref of [decision.name, ...decision.refs]) {
    const name = refName(ref);
    byRef.set(name, [...(byRef.get(name) ?? []), decision]);
  }
  const edges = new Map<string, Set<string>>();
  function edge(name: string, value: string): void {
    const refs = edges.get(name) ?? new Set<string>();
    for (const ref of valueRefs(value)) refs.add(ref);
    edges.set(name, refs);
  }
  for (const [name, variable] of record.variables) edge(name, variable.value);
  for (const definition of record.definitions) edge(definition.name, definition.value);
  for (const [i, declaration] of declarations.entries()) { await breathe(i); if (declaration.prop.startsWith('--')) edge(declaration.prop, declaration.authoredCss ?? declaration.value); }
  const published = new Set(decisions.filter(d => d.exported || config.decisions?.[d.family]?.exported || config.exported?.some(pattern =>
    [d.name, relative(root, d.source.file), ...d.refs.map(refName)].some(name => matchesGlob(name, pattern)))));
  const used = new Set<Decision>(), seen = new Set<string>(), queue: string[] = [...usedNumericSpacing];
  for (const [i, declaration] of declarations.entries()) {
    await breathe(i);
    if (declaration.prop.startsWith('--') && byRef.has(declaration.prop)) continue;
    queue.push(...declaration.refs, ...(declaration.decisionRefs ?? []), ...valueRefs(declaration.authoredCss ?? declaration.value));
  }
  // Exported semantics also publish their dependency graph.
  for (const decision of published) queue.push(decision.name);
  for (let index = 0; index < queue.length; index++) {
    await breathe(index);
    const name = queue[index]!;
    if (seen.has(name)) continue;
    seen.add(name);
    for (const decision of byRef.get(name) ?? []) {
      if (used.has(decision)) continue;
      used.add(decision);
      queue.push(...valueRefs(decision.value));
    }
    queue.push(...(edges.get(name) ?? []));
  }
  // Tailwind builds a utility from any word in the source, so a class kept in a string and put on an element at runtime
  // (`['ease-snap', …]` then className={`${ease}`}) uses its token although no class site names it. Looked for only
  // for tokens that would otherwise be called unused.
  const unread = decisions.filter(d => d.origin === 'project' && !published.has(d) && !used.has(d) && utilityRoots(d.name));
  if (unread.length && sources.length) {
    // only quoted strings that read as a list of classes: a string of inline CSS (`transition: transform .2s ease-in`)
    // names the browser's keyword and a sentence names the idea, not the utility. A bare word that is also a class
    // (`term="ease-in"`) counts: Tailwind builds the class from it, and calling a token unused that a page may read
    // would have the person delete it
    const strings = (text: string) => [...text.matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map(m => m[2]!.replace(/\$\{[^}]*\}/g, ' '))
      .filter(inner => !/[;{}]|:\s|[,.!?](?:\s|$)/.test(inner)).join('\n');
    const texts = await Promise.all(sources.filter(file => /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html|mdx?)$/.test(file)).map(file => readFile(file, 'utf8').then(strings, () => '')));
    for (const decision of unread) {
      const { roots, key } = utilityRoots(decision.name)!;
      const word = new RegExp(`(?<![\\w-])(?:[\\w-]+:)*!?-?(?:${roots.join('|')})-${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\/[\\w.]+)?!?(?![\\w-])`);
      if (texts.some(text => word.test(text))) used.add(decision);
    }
  }
  const counts: DeadDecisionCounts = {}, groups = new Map<Family, Decision[]>();
  for (const decision of decisions) {
    if (decision.origin !== 'project') continue;
    const count = counts[decision.family] ??= { total: 0, used: 0, exported: 0, dead: 0 };
    count.total++;
    if (published.has(decision)) count.exported++;
    else if (used.has(decision)) count.used++;
    else {
      count.dead++;
      groups.set(decision.family, [...(groups.get(decision.family) ?? []), decision]);
    }
  }
  const findings = [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([family, group]): Finding => {
    group.sort((a, b) => a.name.localeCompare(b.name));
    const occurrences: Declaration[] = group.map(d => ({ prop: d.name, value: d.value, refs: valueRefs(d.value), when: [],
      site: { ...d.source, column: 1, text: `${d.name}: ${d.value}` }, owner: { kind: 'element', name: 'decisions' }, origin: 'custom-property', sourceOrigin: 'project' }));
    return makeFinding({ key: `dead/${family}`, rule: `dead/${family}`, family, severity: 'info', sites: occurrences.map(d => d.site),
      declaration: occurrences[0]!, occurrences, decisions: group, title: `${count(group.length, `${familyNames[family] ?? family} token`)} ${plural(group.length, 'is', 'are')} never used in your source`,
      because: 'Unused tokens make the theme harder to choose from.',
      action: `If other apps use them, mark them published: decisions.${family}.exported: true. Otherwise remove them.` });
  });
  return { findings, counts };
}

/** The utility roots Tailwind builds from a theme variable's namespace, and the key they take (`--ease-snap` → ease-snap). */
const ROOTS: [string, string[]][] = [
  ['color', ['bg', 'text', 'border(?:-[trblxyse])?', 'outline', 'ring', 'ring-offset', 'fill', 'stroke', 'decoration', 'divide', 'placeholder', 'caret', 'accent', 'shadow', 'inset-shadow', 'drop-shadow', 'from', 'via', 'to']],
  ['radius', ['rounded(?:-[trblse]{1,2})?']], ['ease', ['ease']], ['duration', ['duration']], ['animate', ['animate']],
  ['font-weight', ['font']], ['font', ['font']], ['text', ['text']], ['leading', ['leading']], ['tracking', ['tracking']],
  ['inset-shadow', ['inset-shadow']], ['drop-shadow', ['drop-shadow']], ['shadow', ['shadow']], ['blur', ['blur', 'backdrop-blur']],
  ['spacing', ['-?(?:p|m)[trblxyse]?', 'gap(?:-[xy])?', 'space-[xy]', '-?inset(?:-[xy])?', '-?(?:top|right|bottom|left)', 'w', 'h', 'size', '(?:min|max)-[wh]', 'basis', 'scroll-[mp][trblxy]?', '-?translate-[xy]']],
  ['container', ['max-w', 'w', 'basis']], ['z', ['z']],
];
function utilityRoots(name: string): { roots: string[]; key: string } | undefined {
  for (const [namespace, roots] of ROOTS) if (name.startsWith(`--${namespace}-`) && name.length > namespace.length + 3 && !name.includes('--', 2))
    return { roots, key: name.slice(namespace.length + 3) };
  return undefined;
}

export function formatDeadSummary(counts: DeadDecisionCounts = {}): string {
  return Object.entries(counts).map(([family, c]) => `dead/${family}  ${c.dead} unused of ${count(c.total, 'project decision')} (${c.used} used, ${c.exported} exported)\n`).join('');
}
