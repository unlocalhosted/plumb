import type { DecisionRecord } from '../decisions/index.js';
import { resolveValue } from '../decisions/resolve.js';
import type { Variable } from '../decisions/resolve.js';
import type { Declaration } from '../report.js';
import { references } from '../collect/source.js';
import { themeSourceGraph } from '../decisions/theme-sources.js';
import { familiesFor, fontParts, oklab, partsFor, typeDeclarations, varUses } from './families.js';
import type { JudgedFamily } from './families.js';

export interface AttributedDeclaration {
  declaration: Declaration;
  parts: string[];
  definition?: Declaration;
  uses: Set<string>;
  /** every property that reads the definition through this item: a fix written there has to fit each of them */
  props?: Set<string>;
}

/** The value with every `var(…)` taken out, fallbacks and nested brackets included: one pass, counting brackets. */
function withoutVars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length;) {
    if (value.startsWith('var(', i) && !/[\w-]/.test(value[i - 1] ?? '')) {
      let depth = 0;
      for (; i < value.length; i++) { if (value[i] === '(') depth++; else if (value[i] === ')' && --depth === 0) { i++; break; } }
      continue;
    }
    out += value[i++];
  }
  return out;
}
const GENERIC_TAIL = /^(var\(\s*--[\w-]+\s*\))(?:\s*,\s*(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong))+$/i;
const CHANNELS = /^(rgba?|hsla?)\(\s*var\(\s*(--[\w-]+)\s*\)\s*(?:[\/,]\s*[\d.]+%?\s*)?\)$/i;
export const siteKey = (d: Declaration) => JSON.stringify([d.site.file, d.site.line, d.site.column]);
export function indexDefinitions(declarations: Declaration[], record: DecisionRecord) {
  const definitions = new Map<string, Map<string, Declaration>>();
  function add(d: Declaration): void {
    if (d.prop === '--spacing' || d.prop.startsWith('--tw-')) return;
    const entries = definitions.get(d.prop) ?? new Map();
    entries.set(siteKey(d), d); definitions.set(d.prop, entries);
  }
  for (const item of record.definitions) if (!item.theme || record.theme.has(item.name)) {
    add({ prop: item.name, value: item.value, refs: references(item.value), when: [], site: item.site,
      owner: { kind: 'element', name: item.root ? ':root' : item.name }, origin: 'custom-property', sourceOrigin: item.origin === 'framework' ? 'framework' : 'project' });
  }
  // Lowered inline/embedded CSS also supplies definitions. Raw CSS above keeps
  // unused theme values and precise authored text before compiler rewrites.
  for (const d of declarations) if (d.origin === 'custom-property' && !definitions.get(d.prop)?.has(siteKey(d))) add(d);
  const scopedVariables = new Map<string, Variable>();
  for (const [name, entries] of definitions) {
    const values = [...entries.values()];
    scopedVariables.set(name, { value: values[0]!.value,
      dynamic: values.some(d => d.opaque || d.when.some(c => ['media', 'supports', 'container'].includes(c.kind)) || d.value !== values[0]!.value) });
  }
  // the families of the properties that read a variable as their whole value (`height: var(--row-h)`): a variable that
  // is a height somewhere is no radius when a `calc()` halves it into one (neon, turn 21)
  const readAs = new Map<string, Set<string>>();
  for (const d of declarations) if (d.origin !== 'custom-property') {
    const whole = /^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/.exec(d.value.trim());
    if (!whole) continue;
    const set = readAs.get(whole[1]!) ?? new Set<string>();
    for (const family of familiesFor(d.prop)) set.add(family);
    if (!familiesFor(d.prop).length) set.add('other');
    readAs.set(whole[1]!, set);
  }
  return { definitions, scopedVariables, readAs, themeSources: themeSourceGraph(record) };
}
const registries = new WeakMap<ReturnType<typeof indexDefinitions>, Map<string, { nondecisions: Set<string>; protectedRefs: Set<string> }>>();

// Keep recipe references intact until their authored owner is known. Family
// parsing can otherwise expand a variable into color/time parts and lose its site.
export function attribution(family: JudgedFamily, index: ReturnType<typeof indexDefinitions>,
  sourceFiles: ReadonlySet<string>, decisionRefs: ReadonlySet<string>) {
  const { definitions, scopedVariables } = index;
  let registriesForIndex = registries.get(index);
  if (!registriesForIndex) registries.set(index, registriesForIndex = new Map());
  const registryKey = JSON.stringify([...decisionRefs]);
  let registry = registriesForIndex.get(registryKey);
  if (!registry) {
    const nondecisions = new Set([...definitions.keys()].filter(name => !decisionRefs.has(`var(${name})`) && !index.themeSources.names.has(name)));
    registry = { nondecisions, protectedRefs: new Set([...decisionRefs, ...[...index.themeSources.names, ...nondecisions].map(name => `var(${name})`)]) };
    registriesForIndex.set(registryKey, registry);
  }
  const { nondecisions, protectedRefs } = registry;
  const attributed = new Map<string, AttributedDeclaration>();
  const resolutions = new WeakMap<ReadonlyMap<string, Variable>, Map<string, string | undefined>>();
  const variableMaps = new WeakMap<ReadonlyMap<string, Variable>, Map<string, Variable>>();
  const literalChains = new Map<string, boolean>();
  function reachesLiteral(name: string, seen = new Set<string>()): boolean {
    if (seen.has(name) || seen.size >= 8) return false;
    return [...definitions.get(name)?.values() ?? []].some(entry => {
      if (entry.opaque) return false;
      const refs = references(entry.value);
      // a colour the definition writes belongs to the definition, never to each line that reads the token, even when
      // the value isn't one plain value (MetalUI rc.9: "`#EEEDE9` is a raw colour" at `background:
      // var(--mu-r-link-card-screen-background)`, a `light-dark()` pair). `env(…)` and runtime chains stay at the reader
      if (refs.some(ref => nondecisions.has(ref) && reachesLiteral(ref, new Set([...seen, name])))) return true;
      // a colour written in it, beside tokens or runtime variables (`light-dark(var(--surface), #121316)`, a lamp's
      // `radial-gradient(…, rgba(255,255,255,.4) 0 18%, var(--mu-self) 50%)` where each element sets --mu-self: MetalUI
      // rc.11 blamed the line reading it)
      if (ownLiteral(entry.value)) return true;
      if (refs.some(ref => nondecisions.has(ref))) return false;
      return resolveValue(entry.value, new Map()) !== undefined && !refs.length;
    });
  }
  // a colour the definition writes itself, beside or without tokens: a hex, a colour function or a named colour (`white`
  // in a gradient). `env(…)`, `calc(var(--a) * 2)` and `color-mix(in oklch longer hue, var(--a), var(--b))` write none
  // (neon's review of 6230b36d)
  function ownLiteral(value: string): boolean {
    const rest = withoutVars(value);
    if (/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i.test(rest)) return true;
    return (rest.match(/(?<![\w-])[a-z]+(?![\w-])/gi) ?? []).some(word => !/^(?:transparent|currentcolor)$/i.test(word) && oklab(word) !== undefined);
  }
  function staticValue(part: string, variables: ReadonlyMap<string, Variable>): string | undefined {
    let cached = resolutions.get(variables);
    if (!cached) { cached = new Map(); resolutions.set(variables, cached); }
    if (!cached.has(part)) {
      let values = variableMaps.get(variables);
      if (!values) { values = new Map([...scopedVariables, ...variables]); variableMaps.set(variables, values); }
      cached.set(part, resolveValue(part, values));
    }
    return cached.get(part);
  }

  function parts(prop: string, value: string, variables: ReadonlyMap<string, Variable>): string[] {
    const plain = value.replace(/\s*!important$/, '');
    // a font shorthand reached through one knob (`font: var(--mu-type-ui)` read as its size) gives that knob only:
    // `500 12.5px/16px var(--mu-sans)` is a size of 12.5px, never a size of 500 or of -apple-system (MetalUI rc.6)
    if (family === 'type' && /^(?:font-size|line-height|font-weight|font-family)$/.test(prop) && fontParts(plain)) {
      const knob = typeDeclarations({ prop: 'font', value: plain, authoredCss: plain } as Declaration, protectedRefs).find(d => d.prop === prop)?.value;
      return knob ? partsFor(family, prop, knob, variables, protectedRefs) : [];
    }
    return partsFor(family, prop, plain, variables, protectedRefs);
  }
  // the definitions behind a variable the reading line only wraps, owned by the project and holding a literal
  function followable(name: string): Declaration[] {
    if (!nondecisions.has(name)) return [];
    if (!literalChains.has(name)) literalChains.set(name, reachesLiteral(name));
    if (!literalChains.get(name)) return [];
    return [...definitions.get(name)!.values()].filter(d => sourceFiles.has(d.site.file) && d.sourceOrigin !== 'framework');
  }
  function remember(entry: Declaration, prop: string, values: string[], consumer: Declaration): void {
    if (!values.length) return;
    // one item per definition; in type, one per property, since font-size and line-height are two scales and a token
    // read as both is judged on each (neon, turn 20: `line-height: var(--type-custom)` was never judged)
    const key = family === 'type' ? `${siteKey(entry)}\u0001${prop}` : siteKey(entry);
    let item = attributed.get(key);
    if (!item) { item = { declaration: { ...entry, prop }, parts: [], definition: entry, uses: new Set(), props: new Set() }; attributed.set(key, item); }
    item.props!.add(prop);
    for (const value of values) if (!item.parts.includes(value)) item.parts.push(value);
    item.uses.add(siteKey(consumer));
  }
  function visit(declaration: Declaration, values: string[], variables: ReadonlyMap<string, Variable>, consumer: Declaration,
    seen = new Set<string>()): string[] {
    const own: string[] = [];
    for (let part of values) {
      // a font list that only adds the browser's generic fallback (`var(--my-stack), sans-serif`) is the variable's list:
      // the typeface to fix is written where the variable is set (neon, turn 20)
      if (family === 'type' && declaration.prop === 'font-family') part = GENERIC_TAIL.exec(part.trim())?.[1] ?? part;
      // colour channels read through a colour function (`rgb(var(--card-rgb) / 0.5)`): the colour is the variable's,
      // written once where it is set, never at each opacity that reads it (neon, turn 20)
      const channels = family === 'color' ? CHANNELS.exec(part.trim()) : null;
      if (channels && !seen.has(channels[2]!)) {
        const owned = followable(channels[2]!).filter(d => /^[\d.\s%,]+$/.test(d.value.trim()));
        if (owned.length) { for (const entry of owned) remember(entry, declaration.prop, [`${channels[1]!.toLowerCase().replace(/a$/, '')}(${entry.value.trim()})`], consumer); continue; }
      }
      // `calc(var(--card-gap) * 2)` with no length or time of its own: a raw variable inside it is judged where it is set,
      // and the calc stays the reader's derived math (neon, turn 20: the variable went unjudged)
      if (/^calc\(/i.test(part.trim()) && family !== 'color' && !/\d(?:px|r?em|ch|ex|vw|vh|vmin|vmax|%|pt|cm|mm|in|q|m?s)\b/i.test(withoutVars(part))) {
        const unit = family === 'motion' ? /^[\d.]+m?s$/ : /^-?[\d.]+(?:px|r?em)$/;
        for (const name of new Set(varUses(part).map(u => u.name))) {
          if (seen.has(name) || !unit.test(staticValue(`var(${name})`, variables)?.trim() ?? '')) continue;
          if ([...index.readAs.get(name) ?? []].some(other => other !== family)) continue;
          for (const entry of followable(name)) remember(entry, declaration.prop, visit({ ...entry, prop: declaration.prop }, parts(declaration.prop, entry.authoredCss ?? entry.value, variables), variables, consumer, new Set([...seen, name])), consumer);
        }
      }
      const use = /^var\([\s\S]*\)$/.test(part) ? varUses(part)[0] : undefined;
      if (!use || use.text !== part || !nondecisions.has(use.name) || seen.has(use.name) || seen.size >= 8) { own.push(part); continue; }
      const entries = definitions.get(use.name)!;
      const owned = [...entries.values()].filter(d => sourceFiles.has(d.site.file) && d.sourceOrigin !== 'framework');
      if (!literalChains.has(use.name)) literalChains.set(use.name, reachesLiteral(use.name));
      if (owned.length && !literalChains.get(use.name) && staticValue(part, variables) === undefined) {
        // Unresolved chains still expose explicit decisions (including dynamic
        // tokens). Cycles/runtime values retain the prior use-site diagnosis.
        own.push(...partsFor(family, declaration.prop, part, variables, decisionRefs)); continue;
      }
      for (const entry of entries.values()) {
        // Import graph definitions prove existence, but do not belong to this
        // source slice. Neither their literal nor a fallback is consumer debt.
        if (!sourceFiles.has(entry.site.file) || entry.sourceOrigin === 'framework') continue;
        const next = { ...entry, prop: declaration.prop };
        remember(entry, declaration.prop, visit(next, parts(next.prop, entry.authoredCss ?? entry.value, variables), variables, consumer, new Set([...seen, use.name])), consumer);
      }
    }
    return own;
  }
  return {
    consume(declaration: Declaration, variables: ReadonlyMap<string, Variable>, selectedRefs: string[]): AttributedDeclaration | undefined {
      const authored = family === 'spacing' ? declaration.value : family === 'elevation' ? declaration.elevationValue ?? declaration.authoredCss ?? declaration.value : declaration.authoredCss ?? declaration.value;
      const values = selectedRefs.length ? selectedRefs.map(name => `var(${name})`) : parts(declaration.prop, authored, variables);
      const own = visit(declaration, values, variables, declaration);
      return own.length || declaration.opaque || !values.length ? { declaration, parts: own, uses: new Set() } : undefined;
    },
    get definitions() { return attributed.values(); },
  };
}
