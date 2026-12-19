import { compatible, inUnit, statusToken } from '../../overlay/src/token-jobs.js';
import { ownedVariables } from '../decisions/jobs.js';
import { generatedBy } from '../shape/check.js';
const generatedFiles = new Map<string, boolean>();
const generatedFile = (file: string) => { let is = generatedFiles.get(file); if (is === undefined) generatedFiles.set(file, is = !!generatedBy(file)); return is; };
import { utilityValue } from '../messages.js';
import { performance } from 'node:perf_hooks';
import { profileDuration, profileProgress } from '../profile.js';
import { createHash } from 'node:crypto';
import { matchesGlob } from 'node:path';
import { makeFinding, familyReasons, familyNames, scales, noFit, choiceText, sourceEdit, count } from '../messages.js';
import type { PlumbConfig } from '../config.js';
import type { Declaration, Decision, Finding, FamilyCoverage } from '../report.js';
import type { DecisionRecord } from '../decisions/index.js';
import { projectDecision } from '../decisions/availability.js';
import { pixels, resolveValue } from '../decisions/resolve.js';
import type { Variable } from '../decisions/resolve.js';
import { references } from '../collect/source.js';
import { numericExpression, numericStep, numericUse } from '../decisions/spacing.js';
import { callerPolicy } from '../decisions/callers.js';
import { attribution, indexDefinitions, siteKey } from './attribution.js';

import { isJudged, judgedFamilies, oklab, colorDistance, colorNeutral, tokens, typeDeclarations, fontParts } from './families.js';
const basenameOf = (file: string) => file.split(/[\\/]/).pop() ?? file;
const TYPE_ROLE = /^--(?:[a-z]{1,2}-)*(?:type|font|text)-/;
import type { JudgedFamily } from './families.js';
export { isSpacing } from './families.js';
export function isJudgedSpacing(declaration: Declaration): boolean { return isJudged(declaration, 'spacing'); }
function utilityPrefix(prop: string): string | undefined {
  const suffixes: Record<string, string> = { '': '', top: 't', right: 'r', bottom: 'b', left: 'l', inline: 'x', block: 'y', 'inline-start': 's', 'inline-end': 'e' };
  for (const [family, utility] of [['scroll-padding', 'scroll-p'], ['scroll-margin', 'scroll-m'], ['padding', 'p'], ['margin', 'm']] as const) {
    if (prop === family || prop.startsWith(`${family}-`)) {
      const suffix = suffixes[prop.slice(family.length).replace(/^-/, '')];
      return suffix === undefined ? undefined : `${utility}${suffix}`;
    }
  }
  return ({ gap: 'gap', 'row-gap': 'gap-y', 'column-gap': 'gap-x', inset: 'inset', 'inset-inline': 'inset-x', 'inset-block': 'inset-y', 'inset-inline-start': 'start', 'inset-inline-end': 'end', top: 'top', right: 'right', bottom: 'bottom', left: 'left' } as Record<string, string>)[prop];
}
/** The utility that sets `prop` from a token of `family` (`px`, `tracking`, `rounded-tl`), or none. */
export function tokenPrefix(family: Decision['family'], prop: string, name = ''): string | undefined {
  return family === 'spacing' ? utilityPrefix(prop) : family === 'color' ?
    prop.startsWith('background') ? 'bg' : prop === 'color' || prop.startsWith('text-decoration') ? (prop === 'color' ? 'text' : 'decoration') : prop.startsWith('border') ? 'border' : prop === 'outline' || prop === 'outline-color' ? 'outline' : ({ fill: 'fill', stroke: 'stroke', 'caret-color': 'caret', 'accent-color': 'accent' } as Record<string, string>)[prop] :
    family === 'radius' ? ({ 'border-top-left-radius': 'rounded-tl', 'border-top-right-radius': 'rounded-tr', 'border-bottom-left-radius': 'rounded-bl', 'border-bottom-right-radius': 'rounded-br' } as Record<string, string>)[prop] ?? 'rounded' :
    family === 'type' ? ({ 'font-size': 'text', 'line-height': 'leading', 'font-family': 'font', 'font-weight': 'font', 'letter-spacing': 'tracking' } as Record<string, string>)[prop] :
    family === 'motion' ? /timing-function/.test(prop) || name.startsWith('--ease-') ? 'ease' : /delay/.test(prop) ? 'delay' : 'duration' : family === 'elevation' ? 'shadow' : family === 'z' ? 'z' : undefined;
}
/** The theme namespace a token of `family` for `prop` is named under (`--spacing-`, `--tracking-`). */
export function tokenNamespace(family: Decision['family'], prop: string, name = ''): string {
  return family === 'spacing' ? '--spacing-' : family === 'color' ? '--color-' : family === 'radius' ? '--radius-' : family === 'type' ? prop === 'font-size' ? '--text-' : prop === 'line-height' ? '--leading-' : prop === 'letter-spacing' ? '--tracking-' : prop === 'font-weight' ? '--font-weight-' : '--font-' : family === 'motion' ? /timing-function/.test(prop) || name.startsWith('--ease-') ? '--ease-' : '--duration-' : family === 'elevation' ? '--shadow-' : name.startsWith('--z-index-') ? '--z-index-' : '--z-';
}
// Tailwind v4 makes `<utility>-<name>` from `<namespace>-<name>` in these namespaces; a token elsewhere is a variable only.
const classNamespaces = new Set(['--spacing-', '--color-', '--radius-', '--text-', '--leading-', '--tracking-', '--font-weight-', '--font-', '--shadow-', '--ease-']);
/**
 * The token that would give an off-scale value a class: its namespace, the utility as written at the site (`px`, `mx`;
 * sign and variants are the caller's), and the authored value. None when no namespace makes a class, or the site's
 * utility is not the one the namespace serves.
 */
export function newTokenFor(family: Decision['family'], declaration: Declaration, amount: string): Finding['newToken'] | undefined {
  const namespace = tokenNamespace(family, declaration.prop), expected = tokenPrefix(family, declaration.prop);
  if (!classNamespaces.has(namespace) || !expected) return undefined;
  if (['class', 'arbitrary', 'apply'].includes(declaration.origin)) {
    const at = utilityValue(declaration.site.text);
    if (!at || at.utility !== expected) return undefined;
    // the value as the compiler normalised it from the brackets, its sign (the utility's `-`) taken off; the brackets'
    // own text where the compiler wrapped it in its grammar (a shadow's ring fallbacks and colour variable)
    const bracket = /^\[(.*)\]$/.exec(at.value)?.[1]?.replaceAll('_', ' ');
    const compiled = declaration.value.replace(/^calc\((.*) \* -1\)$/, '$1');
    const value = bracket === undefined ? amount : /var\(--tw-/.test(compiled) ? bracket : compiled;
    return /^[^;{}]+$/.test(value) ? { namespace: namespace.slice(0, -1), utility: expected, value } : undefined;
  }
  return /^[^;{}]+$/.test(amount) ? { namespace: namespace.slice(0, -1), utility: expected, value: amount } : undefined;
}
export function useFor(decision: Decision, prop: string, theme: ReadonlySet<string>): { class?: string; css: string } {
  // a whole text style can't be put in one property: the fix sets the whole style
  if (decision.family === 'type' && prop !== 'font' && fontParts(decision.resolved ?? decision.value)) return { css: `font: ${decision.refs.find(ref => ref.startsWith('var(')) ?? `var(${decision.name})`}` };
  const prefix = tokenPrefix(decision.family, prop, decision.name);
  const namespace = tokenNamespace(decision.family, prop, decision.name);
  const numeric = numericUse(decision);
  const utility = prefix && (theme.has(decision.name) || numeric) && decision.name.startsWith(namespace) ? `${prefix}-${decision.name.slice(namespace.length)}` : undefined;
  const ref = decision.refs.find(ref => ref.startsWith('var('));
  const css = numeric ? `${prop}: ${numeric}` : ref ? `${prop}: ${ref}` : `token ${decision.refs[0] ?? decision.name}`;
  return utility ? { class: utility, css } : { css };
}
// One immutable variable context per emitted scope, shared across families.
// Cache complete resolutions only; recursive cycle/depth guards stay intact.
export function resolutionContext(declarations: Declaration[], record: DecisionRecord) {
  const locals = new Map<string, Map<string, Variable>>();
  const contexts = new WeakMap<Declaration, string>();
  const context = (declaration: Declaration) => {
    let key = contexts.get(declaration);
    if (key === undefined) {
      key = JSON.stringify([declaration.site.file, declaration.owner, declaration.when]);
      contexts.set(declaration, key);
    }
    return key;
  };
  // the files that set a `--tw-*` variable on an element: every other declaration reads the theme's variables, with no
  // key to build (most files; building one per declaration was half a second on a large app)
  const localFiles = new Set<string>();
  for (const declaration of declarations) if (declaration.prop.startsWith('--tw-')) {
    localFiles.add(declaration.site.file);
    const key = context(declaration), values = locals.get(key) ?? new Map();
    values.set(declaration.prop, { value: declaration.value, dynamic: !!declaration.opaque }); locals.set(key, values);
  }
  const scopes = new Map<string, ReadonlyMap<string, Variable>>();
  const resolved = new WeakMap<ReadonlyMap<string, Variable>, Map<string, string | undefined>>();
  const indexes = new Map<JudgedFamily, Map<string, Decision>>();
  // One verdict per distinct input, per family, for this run (docs/briefs/analysis-memory.md, judge each input once).
  const tables = new Map<JudgedFamily, Map<string, unknown>>();
  const ids = new WeakMap<object, number>(); let nextId = 0;
  // A component's private token (docs/briefs/token-jobs.md §3.3): named after one component and read in its files
  // (`--mu-r-mark-chip-z` read in mark.tsx, `--spacing-card-icon-nudge` read in card/CardHeader.tsx). The name says whose
  // it is and the code confirms it, so neither alone decides: a brand colour only the header reads today is still
  // everyone's. src/decisions/jobs.ts reads it once per analysis onto `decision.scope`; it is offered only in that
  // component's files, whose verdicts are kept apart from other files'.
  // and a token named after a component (`--color-cue-chip-ink`), sure or not that only it reads it: never offered to
  // another component's places (MetalUI's checkbox well was offered the cue chip's words, a delete button a pen's red)
  const scoped = new Map(record.decisions.filter(d => d.scope || d.namedFor).map(d => [d.name, (d.scope?.owner ?? d.namedFor)!] as const));
  const sharedWith = new Map(record.decisions.filter(d => !d.scope && d.sharedWith?.length).map(d => [d.name, new Set(d.sharedWith)] as const));
  const owners = [...new Set(scoped.values())];
  const readers = new Map<string, string[]>();
  for (const [name, files] of sharedWith) for (const f of files) readers.set(f, [...readers.get(f) ?? [], name]);
  return {
    /** Whether a token may be offered at a place in this file: never another component's private token, unless this file already reads it. */
    offeredIn(name: string, file: string): boolean { const owner = scoped.get(name); return owner === undefined || inUnit(file, owner) || !!sharedWith.get(name)?.has(file); },
    /** The components this file belongs to, when some token is private to one (its verdicts differ from other files'); empty otherwise. */
    homeKey(file: string): string { return [...owners.filter(owner => inUnit(file, owner)), ...readers.get(file) ?? []].join(','); },
    verdicts(family: JudgedFamily): Map<string, unknown> { let table = tables.get(family); if (!table) tables.set(family, table = new Map()); return table; },
    /** a number for an object (a variable scope, a definition), the same each time it is asked in this run */
    idOf(item: object): number { let id = ids.get(item); if (id === undefined) { id = ++nextId; ids.set(item, id); } return id; },
    decisionIndex(family: JudgedFamily): Map<string, Decision> {
      let index = indexes.get(family);
      if (!index) {
        // Project shadows own their colour literals; preserve that decision
        // boundary when the same declaration is judged for colour provenance.
        index = new Map(record.decisions.filter(d => d.family === family || family === 'color' && d.family === 'elevation' && d.origin === 'project').flatMap(d => d.refs.map(ref => [ref, d] as const)));
        // Inline theme compilation can leave only a direct alias's backing var.
        // Mentions in expressions, fallbacks or keyframes do not confer ownership.
        // Keep explicit decision refs; prefer project aliases for unclaimed vars.
        const themeDecisions = [...new Set(index.values())].filter(decision => record.theme.has(decision.name))
          .sort((a, b) => Number(a.origin !== 'project') - Number(b.origin !== 'project'));
        for (const decision of themeDecisions) {
          const alias = /^var\(\s*(--[\w-]+)\s*\)$/.exec(decision.value.trim());
          if (alias && !index.has(`var(${alias[1]})`)) index.set(`var(${alias[1]})`, decision);
        }
        for (const [name, variable] of record.frameworkVariables) {
          if (index.has(`var(${name})`)) continue;
          const value = this.resolve(variable.value, record.variables);
          index.set(`var(${name})`, { family, name, value: variable.value, ...(value === undefined ? {} : { resolved: value }), refs: [`var(${name})`], origin: 'framework', tier: variable.tier ?? 'primitive', why: variable.why, source: variable.source });
        }
        indexes.set(family, index);
      }
      return index;
    },
    variablesFor(declaration: Declaration): ReadonlyMap<string, Variable> {
      if (!locals.size || !localFiles.has(declaration.site.file)) return record.variables;
      const key = context(declaration), local = locals.get(key);
      if (!local) return record.variables;
      if (!scopes.has(key)) scopes.set(key, new Map([...record.variables, ...local]));
      return scopes.get(key)!;
    },
    resolve(value: string, variables: ReadonlyMap<string, Variable>): string | undefined {
      let values = resolved.get(variables);
      if (!values) { values = new Map(); resolved.set(variables, values); }
      if (!values.has(value)) values.set(value, resolveValue(value, variables));
      return values.get(value);
    },
  };
}

type FamilyResult = { findings: Finding[]; entries: ProvenanceEntry[]; usedNumericSpacing: string[]; coverage: Pick<FamilyCoverage, 'fromDecisions' | 'total' | 'findings' | 'unread'> };
export function familyProvenance(family: JudgedFamily, declarations: Declaration[], record: DecisionRecord, config: PlumbConfig,
  sourceFiles: ReadonlySet<string> = new Set(declarations.map(d => d.site.file)), definitions = indexDefinitions(declarations, record), resolution = resolutionContext(declarations, record)): FamilyResult {
  const steps = familySteps(family, declarations, record, config, sourceFiles, definitions, resolution);
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}
/** The same, giving way every few thousand declarations: `pause` is asked between them, a promise when the work should
 * wait (session/runtime.ts). One group of files can hold most of an app (2,132 files joined by shared variables). */
export async function familyProvenanceInPieces(family: JudgedFamily, declarations: Declaration[], record: DecisionRecord, config: PlumbConfig,
  sourceFiles: ReadonlySet<string>, definitions: ReturnType<typeof indexDefinitions>, resolution: ReturnType<typeof resolutionContext>, pause: () => Promise<void> | undefined): Promise<FamilyResult> {
  const steps = familySteps(family, declarations, record, config, sourceFiles, definitions, resolution);
  for (;;) { const step = steps.next(); if (step.done) return step.value; const wait = pause(); if (wait) await wait; }
}
function* familySteps(family: JudgedFamily, declarations: Declaration[], record: DecisionRecord, config: PlumbConfig,
  sourceFiles: ReadonlySet<string>, definitions: ReturnType<typeof indexDefinitions>, resolution: ReturnType<typeof resolutionContext>): Generator<void, FamilyResult> {
  // the project's own variables, outside the theme's namespaces too (MetalUI's `--mu-type-stat`, `--mu-r-switcher-self-pad`)
  const ownVariables = new Map<string, string>();
  for (const d of declarations) if (d.prop.startsWith('--') && d.sourceOrigin !== 'framework' && !ownVariables.has(d.prop)) ownVariables.set(d.prop, d.value.trim());
  // a whole text style whose face can't be resolved (a font loaded at runtime) is still a size, a line height and a weight
  const decisions = record.decisions.filter(decision => decision.family === family)
    .map(decision => family === 'type' && decision.resolved === undefined && fontParts(decision.value) ? { ...decision, resolved: decision.value } : decision);
  const numeric = family === 'spacing' && !record.numericSpacing?.replaced ? record.numericSpacing : undefined;
  const source = config.decisions?.[family];
  const origins = source?.origins ?? ['project'];
  const callers = callerPolicy(decisions.filter(decision => origins.includes(decision.origin)), source?.callers);
  const identityFor = (prop: string) => source?.identity ?? (family === 'spacing' || family === 'radius' || family === 'type' && prop !== 'font-family' ? 'value' : 'reference');
  const refIndex = resolution.decisionIndex(family);
  const decisionRefs = new Set(refIndex.keys());
  // a framework name the project sets itself in its own theme (`@theme inline { --font-sans: var(--mu-sans) }`) holds the
  // project's value, so it is not Tailwind's default (entry 15)
  const ownedFramework = new Set(record.definitions.filter(item => item.theme && item.origin === 'project').map(item => item.name));
  // Tailwind's default in a scale the theme never set (`font-medium` reads `--font-weight-medium`; the theme set
  // `--font-*` and `--text-*`, not weights) is the system's own value, not drift from a decision: a framework name is
  // judged only when the project defined tokens in its namespace
  const projectNames = record.definitions.filter(item => item.theme && item.origin === 'project').map(item => item.name).concat(decisions.filter(d => d.origin === 'project').map(d => d.name));
  const namespaceOf = (name: string) => tailwindNamespaces.find(space => name.startsWith(space)) ?? name.slice(0, name.lastIndexOf('-') + 1);
  // the default transition's timing and duration are decided by the theme's own easings and durations
  const decidedNamespace = (name: string) => { const space = namespaceOf(name); return space === '--default-transition-' ? projectNames.some(own => /^--(?:ease|dur|duration|transition|motion)-/.test(own)) : projectNames.some(own => own.startsWith(space) && namespaceOf(own) === space); };
  // A local name for a token is the token (entry 13): `--raise: var(--mu-raise)` used as `var(--raise)` reaches the same
  // variable as the theme's `--shadow-raise: var(--mu-raise)`. Only the variable the token names directly is the token;
  // one further down (`--color-x: var(--alias)`, `--alias: var(--ink)`) is a raw value the token happens to read, and
  // using it skips the token. aliasOf walks up from a used name, through every definition in every colourway.
  const backing = new Map<string, Decision>();
  for (const decision of refIndex.values()) {
    const name = /^var\(\s*(--[\w-]+)\s*\)$/.exec(decision.value.trim())?.[1];
    if (name && !backing.has(name)) backing.set(name, decision);
  }
  // a colour no one sees: any way of writing alpha 0 (`transparent`, `#0000`, `rgb(0 0 0 / 0)`, `oklch(0 0 0 / 0)`)
  const clear = (colour: string) => /^transparent$/i.test(colour.trim()) || oklab(colour.trim())?.[3] === 0;
  // every layer a spread-only shadow, none of them a token: { ink: false } when every ring is transparent
  const ringOf = (parts: string[], variables: ReadonlyMap<string, Variable>): { ink: boolean } | undefined => {
    if (!parts.length) return undefined;
    let ink = false;
    for (const part of parts) {
      const whole = /^var\(\s*(--[\w-]+)\s*\)$/.exec(part.trim())?.[1];
      if (whole && (whole.startsWith('--tw-') || refIndex.has(`var(${whole})`) || aliasOf(whole))) return undefined;
      const layer = (resolution.resolve(part, variables) ?? part).trim();
      const ring = /^(?:inset\s+)?0(?:px)?\s+0(?:px)?\s+0(?:px)?\s+[-+]?(?:\d*\.)?\d+(?:px|rem|em)\s+(\S[\s\S]*)$/.exec(layer);
      if (!ring) return undefined;
      if (!clear(ring[1]!)) ink = true;
    }
    return { ink };
  };
  // a shadow is judged whole by the elevation family, its colours with it: one finding per shadow, not one for the
  // shadow and one more for the rgba() inside it (entry 24)
  const ownedByShadow = (declaration: Declaration) => family === 'color' && declaration.prop === 'box-shadow';
  const aliases = new Map<string, Decision | null>();
  const aliasOf = (name: string, depth = 0, seen = new Set<string>()): Decision | undefined => {
    const known = refIndex.get(`var(${name})`) ?? backing.get(name);
    if (known) return known;
    if (depth > 6 || seen.has(name)) return undefined;
    if (aliases.has(name)) return aliases.get(name) ?? undefined;
    seen.add(name);
    const defined = [...definitions.definitions.get(name)?.values() ?? []];
    let found: Decision | undefined;
    for (const d of defined) {
      const next = /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/.exec(d.value.trim())?.[1];
      const reached = next === undefined ? undefined : aliasOf(next, depth + 1, new Set(seen));
      if (!reached) { found = undefined; break; }
      found ??= reached;
    }
    if (!defined.length) found = undefined;
    if (depth === 0) aliases.set(name, found ?? null);
    return found;
  };
  const comparable = (value: string, prop: string): string | number | undefined => {
    // a token whose value could not be worked out (a var() to a name this pass can't resolve) compares as unknown,
    // never equal to anything; it crashed the whole-app report after a token tidy (2026-11-19)
    if (typeof value !== 'string') return undefined;
    if (family === 'type') {
      // a whole text style compares by the part this property sets
      const parts = fontParts(value);
      if (parts) { const part = prop === 'font-size' ? parts.size : prop === 'line-height' ? parts.line : prop === 'font-weight' ? parts.weight : undefined; if (part === undefined) return undefined; value = part; }
      if (prop === 'font-weight' && /^[1-9]00$/.test(value.trim())) return Number(value);
    }
    if (family === 'spacing') return pixels(value);
    if (family === 'radius' || family === 'type' && ['font-size', 'letter-spacing', 'line-height'].includes(prop)) { const length = pixels(value); if (length !== undefined) return length; }
    if (family === 'motion') { const time = /^([-+]?(?:\d*\.)?\d+)(ms|s)$/.exec(value); if (time) return Number(time[1]) * (time[2] === 's' ? 1000 : 1); }
    return value.toLowerCase().replace(/\s+/g, ' ').replace(/\s*([,()])\s*/g, '$1').trim();
  };
  const equal = (a: string, b: string, prop: string): boolean => {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    if (family === 'color') { const x = oklab(a), y = oklab(b); return !!x && !!y && colorDistance(x, y) < 1e-5 && Math.abs(x[3]-y[3]) < 1e-5; }
    const x = comparable(a, prop), y = comparable(b, prop);
    return x !== undefined && y !== undefined && (typeof x === 'number' && typeof y === 'number' ? Math.abs((family === 'spacing' ? Math.abs(x) : x)-y) < 1e-6 : x === y);
  };
  // Policy is immutable for this family pass. Match each name once, including
  // candidates considered again for tier fixes and every authored declaration.
  const suggestions = new Map<string, boolean>();
  // Plain token names need no glob parser. Preserve Node's glob semantics for
  // patterns and names with path/glob syntax rather than changing matchers.
  const plainName = /^[\w-]+$/;
  const exactSuggestions = new Set(source?.suggest?.filter(pattern => plainName.test(pattern)));
  const suggestionPatterns = source?.suggest?.filter(pattern => !plainName.test(pattern));
  const suggestible = (d: Decision): boolean => {
    if (source?.suggest === undefined) return true;
    if (!suggestions.has(d.name)) {
      const patterns = plainName.test(d.name) ? suggestionPatterns! : source.suggest;
      suggestions.set(d.name, exactSuggestions.has(d.name) || patterns.some(pattern => matchesGlob(d.name, pattern)));
    }
    return suggestions.get(d.name)!;
  };
  // A Tailwind companion (`--text-2xl--line-height`) is part of its step, offered only for its own property: for a size
  // it became the class `text-2xl--line-height`, which doesn't exist (a 34px size, nearest to its 32px line height)
  // and a token whose job is known not to fit this property is never offered or written here: a border colour for words,
  // the brand's words as a fill, a page measure as padding (docs/briefs/token-jobs.md §5)
  const fits = (d: Decision, prop: string, exact = false) => compatible(d, { prop, exact });
  const project = decisions.filter(decision => origins.includes(decision.origin) && decision.resolved !== undefined && suggestible(decision))
    .sort((a,b) => Number(a.tier === 'semantic') - Number(b.tier === 'semantic') || Number(a.origin !== 'project') - Number(b.origin !== 'project') || a.name.localeCompare(b.name));
  let roundedTheme: boolean | undefined;
  const rounded = () => roundedTheme ??= project.some(d => d.family === 'radius' && (pixels(d.resolved!) ?? 1) !== 0);
  function distinctAmounts(pool: Decision[], prop: string): Decision[] {
    const result: Decision[] = [];
    for (const decision of pool) {
      const index = result.findIndex(other => equal(decision.resolved!, other.resolved!, prop));
      if (index < 0) result.push(decision);
      else if (!useFor(result[index]!, prop, record.theme).class && useFor(decision, prop, record.theme).class) result[index] = decision;
    }
    return result;
  }
  const matches = new Map<string, Decision | undefined>();
  // Every token that holds this place's whole value, in every theme: what a fix may write without changing the page.
  // A computed value, a value of several parts, or a token that changes under another selector holds nothing.
  function holding(declaration: Declaration): string[] {
    const whole = declaration.resolved ?? declaration.value;
    if (declaration.dynamic || typeof whole !== 'string' || tokens(whole).length !== 1) return [];
    // a gradient, a var(), a calc(): the value is built from parts, and a token for one part is not the whole value
    if ([...whole.matchAll(/([a-z-]+)\(/gi)].some(match => !/^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)$/i.test(match[1]!))) return [];
    return project.filter(d => !d.varies && !d.resolvedModes && fits(d, declaration.prop, true) && equal(whole, d.resolved!, declaration.prop)).map(d => d.name);
  }
  function matching(value: string, prop: string): Decision | undefined {
    const key = JSON.stringify([value, prop]);
    if (!matches.has(key)) matches.set(key, distinctAmounts(project.filter(decision => fits(decision, prop, true) && equal(value, decision.resolved!, prop)), prop)[0]);
    return matches.get(key);
  }
  const nearestColors = new Map<string, Decision[]>();
  const colorLabs = new Map(family === 'color' ? project.map(d => [d, oklab(d.resolved!)] as const) : []);
  const choicePools = new Map<string, Decision[]>();
  const choiceLadders = new Map<string, Decision[]>();
  function closest(value: string, prop: string): Decision[] {
    if (!choicePools.has(prop)) choicePools.set(prop, distinctAmounts(project.filter(d => fits(d, prop) && callers.allows(d)), prop));
    const pool = choicePools.get(prop)!;
    if (family === 'color') {
      const lab = oklab(value);
      const key = JSON.stringify([value, prop]);
      // a grey, black or white value gets neutral tokens: white words are never offered a pale blue
      const neutral = !!lab && Math.hypot(lab[1], lab[2]) < 0.03;
      if (!nearestColors.has(key)) nearestColors.set(key, lab ? pool.filter(d => colorLabs.get(d) && (!neutral || Math.hypot(colorLabs.get(d)![1], colorLabs.get(d)![2]) < 0.03 && !statusToken(d.name)) && colorDistance(lab, colorLabs.get(d)!) + Math.abs(lab[3] - colorLabs.get(d)![3]) <= .15).sort((a, b) => colorDistance(lab, colorLabs.get(a)!) + Math.abs(lab[3] - colorLabs.get(a)![3]) - colorDistance(lab, colorLabs.get(b)!) - Math.abs(lab[3] - colorLabs.get(b)![3]) || a.name.localeCompare(b.name)).slice(0, 2) : []);
      return nearestColors.get(key)!;
    }
    const n = comparable(value, prop);
    if (typeof n !== 'number') return [];
    if (numeric) {
      const step = Math.abs(n) / pixels(numeric.unit.resolved!)!;
      return [...new Set([Math.floor(step * 2) / 2, Math.ceil(step * 2) / 2])].map(n => numericStep(numeric, n));
    }
    const close = (d: Decision) => {
      const amount = comparable(d.resolved!, prop);
      return typeof amount === 'number' && Math.abs(amount - (family === 'spacing' ? Math.abs(n) : n)) <= Math.max(family === 'motion' ? 10 : family === 'z' ? 1 : 4, Math.abs(n) * .5);
    };
    if (family === 'spacing') {
      if (!choiceLadders.has(prop)) choiceLadders.set(prop, pool.filter(d => pixels(d.resolved!) !== undefined).sort((a, b) => pixels(a.resolved!)! - pixels(b.resolved!)!));
      const nearestLadder = choiceLadders.get(prop)!;
      const below = nearestLadder.findLast(d => pixels(d.resolved!)! < Math.abs(n));
      const above = nearestLadder.find(d => pixels(d.resolved!)! > Math.abs(n));
      return [below, above].filter((d): d is Decision => !!d && close(d));
    }
    return pool.filter(close).sort((a, b) => Math.abs(Number(comparable(a.resolved!, prop)) - n) - Math.abs(Number(comparable(b.resolved!, prop)) - n)).slice(0, 2);
  }
  const entries: ProvenanceEntry[] = [];
  const usedNumericSpacing = new Set<string>();
  const coverage: { fromDecisions: number; total: number; findings: number; unread?: number } = { fromDecisions: 0, total: 0, findings: 0 };
  // a type role kept as a whole font shorthand (`--mu-type-ui: 500 12.5px/16px var(--mu-sans)`) is a step of the type
  // system, and a class that writes the same role out (`.mu-type-ui { font: 500 12.5px/16px var(--mu-sans) }`) is
  // that role's definition: neither is judged against a scale it is part of (MetalUI rc.6)
  const typeRoles = new Map([...ownVariables].filter(([name, value]) => TYPE_ROLE.test(name) && fontParts(value)).map(([name, value]) => [value.replace(/\s+/g, ' '), name]));
  const roleClass = (d: Declaration) => {
    if (d.origin !== 'stylesheet') return false;
    // a class named as a type role (`.mu-type-ui`, `.type-doc-title`) is that role's definition, its tracking included
    const selectors = (d.when ?? []).filter(w => w.kind === 'selector');
    if (selectors.length === 1 && /^\.(?:[a-z]{1,2}-)*type-[\w-]+$/.test(selectors[0]!.text.trim())) return true;
    if (d.prop !== 'font') return false;
    const role = typeRoles.get(d.value.trim().replace(/\s+/g, ' '));
    if (!role) return false;
    const tail = role.replace(/^--(?:[a-z]{1,2}-)*/, '');
    return d.site.file === [...definitions.definitions.get(role)?.values() ?? []][0]?.site.file || (d.when ?? []).some(w => w.kind === 'selector' && w.text.includes(tail));
  };
  const judgedDeclarations = family === 'type' ? declarations.filter(d => !roleClass(d)).flatMap(d => typeDeclarations(d, decisionRefs)) : declarations;
  const variablesFor = resolution.variablesFor;
  const owners = attribution(family, definitions, sourceFiles, new Set(record.decisions.filter(d => d.family === family || family === 'color' && d.family === 'elevation' && d.origin === 'project').flatMap(d => d.refs)));
  const consumers: NonNullable<ReturnType<typeof owners.consume>>[] = [];
  for (const [i, declaration] of judgedDeclarations.entries()) {
    if (i % 2048 === 2047) yield;
    if (!isJudged(declaration, family) || ownedByShadow(declaration)) continue;
    const item = owners.consume(declaration, variablesFor(declaration), declaration.decisionRefs?.filter(name => refIndex.has(`var(${name})`)) ?? []);
    if (item) consumers.push(item);
  }
  // every property that reads each definition: a token read as `color` and as `background-color` gets choices that fit
  // both, not only the first reader's job (neon, turn 20)
  const readBy = new Map<string, Set<string>>();
  for (const item of owners.definitions) if (item.definition) {
    const key = siteKey(item.definition), set = readBy.get(key) ?? new Set<string>();
    for (const prop of item.props ?? [item.declaration.prop]) set.add(prop);
    readBy.set(key, set);
  }
  // A verdict reads the declaration's property, value, origin, opacity, runtime step and class as written, its
  // definition, the parts it was split into, and the variables in scope (only `--tw-*` ones set on the same element
  // differ from the theme's); everything else it reads is fixed for this family in this run. Two declarations with the
  // same of those get the same verdict, so it is judged once and the sites point at it.
  type Verdict = { resolved: string | undefined; numericSpacing: string[]; unread?: true; entry?: Omit<ProvenanceEntry, 'declaration' | 'definition' | 'uses'> };
  const verdicts = resolution.verdicts(family) as Map<string, Verdict>;
  const judge = (declaration: Declaration, parts: string[], definition: Declaration | undefined, variables: ReadonlyMap<string, Variable>): Verdict => {
    const numericSpacing: string[] = [];
    const resolved = declaration.opaque ? undefined : resolution.resolve(declaration.value, variables);
    let rule = '', title = '', because = familyReasons[family]!, judgedValue = '', severity: Finding['severity'] = 'error', nearest: Decision[] = [];
    let unread = false;
    // every raw colour in one value, named together: `light-dark(#123456, #abcdef)` and a gradient's stops are fixed in
    // one pass, not one per run (neon, turn 20)
    const raws: string[] = [];
    // a Tailwind default the class uses: written into the theme as is, it becomes the project's own
    let adopt: Finding['adopt'];
    const adoptable = (name: string): Finding['adopt'] => {
      const variable = record.frameworkVariables.get(name);
      if (!variable) return undefined;
      const paired = record.frameworkVariables.get(`${name}--line-height`);
      return { name, value: variable.value, ...(paired ? { paired: { name: paired.name, value: paired.value } } : {}) };
    };
    if (declaration.opaque) {
      rule = 'provenance/opaque-inline'; severity = 'info'; title = `This ${declaration.prop} is computed at runtime, so it can't be checked`; because = 'React Plumber reads source, not running values.';
    } else if (family === 'elevation' && ringOf(parts, variables) !== undefined) {
      // a spread with no offset and no blur draws an outline, not elevation (entry 24): judged as a ring, every width in
      // one finding, so nine widths of one guide ring read as one decision to make; a transparent resting ring is left alone
      const ring = ringOf(parts, variables)!;
      if (!ring.ink) return { resolved, numericSpacing };
      rule = 'provenance/elevation/ring'; judgedValue = 'ring';
      title = 'Rings drawn with box-shadow at a width that isn\'t a token';
      because = 'A spread with no offset and no blur is an outline, not a shadow. Rings of one kind drawn at different widths look uneven side by side.';
    } else {
      for (const part of parts) {
        // Tailwind draws focus/stroke rings through box-shadow, not elevation.
        if (family === 'elevation' && /^var\(\s*--tw-(?:inset-ring|ring(?:-offset)?)-shadow\s*(?:,[\s\S]*)?\)$/.test(part)) continue;
        const whole = /^var\(\s*(--[\w-]+)\s*\)$/.exec(part.trim())?.[1];
        const refs = references(part).map(name => refIndex.get(`var(${name})`)).filter((decision): decision is Decision => decision !== undefined);
        if (!refs.length && whole && !whole.startsWith('--tw-')) { const alias = aliasOf(whole); if (alias) refs.push(alias); }
        // a value worked out from the project's own tokens of another kind is the system's (a concentric corner:
        // `calc(var(--mu-r-switcher-option-height-regular) / 2 + var(--mu-r-switcher-self-pad))`, MetalUI 2026-12-11)
        if (!refs.length && /^calc\(/.test(part.trim())) {
          const names = references(part);
          // only tokens and plain numbers: `calc(var(--z) * 13px)` still hard-codes its 13px
          // a time written in it too: `calc(var(--duration-fast) + 37ms)` hard-codes its 37ms (neon, turn 20)
          const lengths = /\d(?:px|r?em|ch|ex|vw|vh|vmin|vmax|%|pt|cm|mm|in|q|m?s)\b/i.test(part.replace(/var\([^()]*(?:\([^()]*\))*[^()]*\)/g, ''));
          if (!lengths && names.length && names.every(name => ownTokens(record).has(name) || ownVariables.has(name))) continue;
        }
        // a type role kept as a font shorthand (`font: var(--mu-type-body)`) and the tracking that goes with it
        // (`letter-spacing: -0.022em` beside `--mu-type-display-tracking: -0.022em`) are the type system's own
        if (family === 'type' && !refs.length && whole && ownVariables.has(whole) && TYPE_ROLE.test(whole)) continue;
        // a component's own token read whole (`background: var(--mu-r-status-lamp-background)`) is on tokens: its value
        // is judged where the token is defined, never at each place that reads it (MetalUI rc.8)
        // A variable behind a theme token (`--source-ink` under `--color-source`) is the theme's wiring, not a component's,
        // however many of its names share a first word (neon, turn 18)
        if (!refs.length && whole && ownedVariables.has(whole) && !definitions.themeSources.names.has(whole)) continue;
        // `max(16px, 1em)` keeps a field's text at 16px or more, the size below which iOS zooms into a field it focuses:
        // a guard, not a step of the type scale. Only that guard: `clamp(1rem, 3vw, 37px)` is still judged
        if (family === 'type' && declaration.prop === 'font-size' && /^max\(\s*(?:16px\s*,\s*(?:1em|100%|1rem|inherit)|(?:1em|100%|1rem)\s*,\s*16px)\s*\)$/.test(part.trim())) continue;
        if (family === 'type' && !refs.length && !whole && declaration.prop === 'letter-spacing'
          && [...ownVariables].some(([name, v]) => /-(?:tracking|letter-spacing)$/.test(name) && v === part.trim())) continue;
        if (refs.length && (family !== 'elevation' || /^var\(--[\w-]+\)$/.test(part))) {
          // a raw colour already named in this value stays the finding: a token read beside it is the part that is right
          if (raws.length) continue;
          const wrongOrigin = refs.find(decision => !origins.includes(decision.origin) && !(decision.origin === 'framework' && ownedFramework.has(decision.name)) && !(decision.origin === 'framework' && !decidedNamespace(decision.name)));
          const wrongTier = refs.find(decision => decision.family === family && !callers.allows(decision));
          if (wrongOrigin) { rule = `provenance/${family}/framework`; adopt = adoptable(wrongOrigin.name); title = `\`${declaration.site.text}\` uses Tailwind's default ${frameworkThing(family, declaration.prop)} (\`${wrongOrigin.name}\`), not your theme`; because = `Your theme defines its own ${scales[family]}; Tailwind's defaults sit outside it.`; nearest = wrongOrigin.resolved === undefined ? [] : closest(wrongOrigin.resolved, declaration.prop); break; }
          if (wrongTier) {
            rule = `provenance/${family}/tier`; title = `\`${wrongTier.name}\` is a raw ${familyNames[family]} token; use a named one`; because = "A named token says what a value is for, so it changes with the design; a raw one doesn't.";
            nearest = (source?.callers === undefined ? callers.semanticsFor(wrongTier) : decisions.filter(decision => references(decision.value).some(name => wrongTier.refs.includes(`var(${name})`)) || decision.resolved !== undefined && wrongTier.resolved !== undefined && equal(decision.resolved, wrongTier.resolved, declaration.prop)))
              .filter(decision => origins.includes(decision.origin) && callers.allows(decision) && suggestible(decision)); break;
          }
          continue;
        }
        const value = resolution.resolve(part, variables);
        const unset = (name: string) => [...definitions.definitions.get(name)?.values() ?? []].every(d => d.opaque !== undefined || /^\s*(?:env|attr)\(/i.test(d.value));
        // Tailwind's ring inset/reset variables may resolve to an empty fallback.
        // They supply shadow grammar, not an authored colour.
        if (value === '') continue;
        if (family !== 'spacing' && /^(?:inherit|initial|unset|revert|revert-layer)$/i.test(part)) continue;
        if (family === 'color' && colorNeutral.test(part)) continue;
        // fully transparent is no colour: the clear end of a sheen (`rgba(0,0,0,0)`, `#0000`, `oklch(0 0 0 / 0)`)
        if (family === 'color' && [part.trim(), value].some(v => v !== undefined && oklab(v)?.[3] === 0)) continue;
        // a colour finding needs a colour: in `outline: var(--w) solid var(--c)` the width's 1.5px is not one, and a
        // variable whose value can't be read here is not judged as raw (MetalUI rc.8: "`1.5px` is a raw colour")
        if (family === 'color' && value !== undefined && !oklab(value) && !colorNeutral.test(value) && !/gradient\(|color-mix\(|light-dark\(/i.test(value)) continue;
        // only a variable no stylesheet sets: one set in CSS whose value differs by theme is still read past its token
        if (family === 'color' && value === undefined && /^var\(/.test(part.trim()) && unset(/--[\w-]+/.exec(part)?.[0] ?? '')) { unread = true; continue; }
        if (family === 'elevation' && (part === 'none' || (declaration.origin === 'class' || declaration.origin === 'arbitrary') && clear(/^0(?:px)? 0(?:px)? ([\s\S]+)$/.exec(part)?.[1] ?? ''))) continue;
        if (family === 'z' && /^(?:auto|0|1|-1)$/.test(part)) continue;
        if (family === 'motion' && /^(?:transition|animation)(?:-(?:duration|delay))?$/.test(declaration.prop)) {
          const time = /^([-+]?(?:\d*\.)?\d+)(ms|s)$/.exec(value ?? part);
          if (time && Number(time[1]) * (time[2] === 's' ? 1000 : 1) <= 1 && Number(time[1]) >= 0) continue;
        }
        if (family === 'type' && /^(?:normal|inherit|initial|unset)$/.test(part)) continue;
        if (family === 'spacing' && value !== undefined && /^(?:auto|inherit|initial|unset|revert|revert-layer|normal|[-+]?(?:\d*\.)?\d+%)$/.test(value)) continue;
        const length = value === undefined ? undefined : pixels(value);
        // Preserve the authored unit expression; do not accept unrelated arithmetic
        // merely because it mentions --spacing somewhere.
        const numericMultiple = family === 'spacing' && length !== undefined && numericExpression(part);
        if (numeric && numericMultiple) continue;
        let match = value === undefined ? undefined : matching(value, declaration.prop);
        // another component's private token is right by value and wrong by meaning: a public token of the same value
        // takes its place, or there is no match
        // the match must also fit the place's job, and a status token is no answer for a plain white or grey
        const plain = family === 'color' && value !== undefined && (() => { const lab = oklab(value); return !!lab && Math.hypot(lab[1], lab[2]) < 0.03; })();
        const answers = (d: Decision) => fits(d, declaration.prop, true) && resolution.offeredIn(d.name, declaration.site.file) && !(plain && statusToken(d.name));
        if (match && !answers(match)) match = project.find(d => answers(d) && equal(value!, d.resolved!, declaration.prop));
        // Tailwind folds step zero to a literal. Reuse the actionable utility
        // mapping to distinguish that use from an equal raw CSS/inline value.
        if (match && numericUse(match) && callers.allows(match) && identityFor(declaration.prop) === 'value') {
          const utility = useFor(match, declaration.prop, record.theme).class;
          const numericUtility = declaration.origin === 'class' && utility && (declaration.site.text === utility || declaration.site.text.endsWith(`:${utility}`));
          if (numericMultiple || numericUtility) numericSpacing.push(match.name);
        }
        // an angle or a time is never a length: a `--r` set to `4.2deg` for a rotation, read through a stylesheet where
        // another `--r` feeds border-radius, is not a radius (0.12.0-rc.1)
        if ((family === 'spacing' || family === 'radius') && /^[-+]?(?:\d*\.)?\d+(?:deg|rad|grad|turn|m?s)$/.test((value ?? part).trim())) continue;
        if ((family === 'spacing' || family === 'radius') && length === 0) continue;
        // under a pixel is a device pixel (a hairline's 0.5px), not a step of a scale: left alone, as the verdict already
        // does, so a craft fix (h-[0.5px] for a line too heavy) isn't then called hard-coded (owner, 2026-11-20, U42)
        if ((family === 'spacing' || family === 'radius') && length !== undefined && Math.abs(length) > 0 && Math.abs(length) < 1) continue;
        // 1px is the hairline too: a divider grid's gap, a border tucked under its neighbour (-1px), a chart's bar
        // corner, the inner corner of a 1px border. It isn't a step a scale is built from, and widening a chart's gaps
        // to 2px to be quiet steers the design for nothing (round 8). Still judged where the theme names 1px (the
        // match above points to it), and a corner where every radius the theme has is square
        if ((family === 'spacing' || family === 'radius') && Math.abs(length ?? NaN) === 1 && !match && (family === 'spacing' || rounded())) continue;
        const frameworkTime = family === 'motion' && (declaration.origin === 'class' || declaration.origin === 'arbitrary') && value !== undefined ? decisions.find(d => d.origin === 'framework' && d.resolved !== undefined && equal(value, d.resolved, declaration.prop)) : undefined;
        if (frameworkTime && !origins.includes('framework')) { rule = 'provenance/motion/framework'; adopt = adoptable(frameworkTime.name); title = `\`${declaration.site.text}\` uses Tailwind's default timing (\`${frameworkTime.name}\`), not your theme`; because = `Your theme defines its own ${scales[family]}; Tailwind's defaults sit outside it.`; nearest = closest(value!, declaration.prop); break; }
        if (match) {
          if (raws.length) continue;
          if (!callers.allows(match)) { rule = `provenance/${family}/tier`; title = `\`${match.name}\` is a raw ${familyNames[family]} token; use a named one`; because = "A named token says what a value is for, so it changes with the design; a raw one doesn't."; nearest = source?.callers === undefined ? callers.semanticsFor(match).filter(suggestible) : project.filter(decision => fits(decision, declaration.prop) && callers.allows(decision) && equal(decision.resolved!, match.resolved!, declaration.prop)); break; }
          if (identityFor(declaration.prop) === 'reference') { rule = `provenance/${family}/by-value`; severity = 'warn'; because = 'If the token changes, this copy stays behind.';
            // every token that holds this value is a choice: which one is meant is the person's call, never the first found
            const same = [match, ...project.filter(d => d !== match && answers(d) && callers.allows(d) && equal(value!, d.resolved!, declaration.prop))];
            title = same.length === 1 ? `${value} matches \`${match.name}\` but doesn't use it` : `${value} matches ${same.length} tokens (${same.map(d => `\`${d.name}\``).join(', ')}) but uses none`;
            nearest = same;
            // in a value of several colours a raw one later on is the worse fault and the one to report (neon, turn 21)
            if (family === 'color' && parts.length > 1) continue;
            break; }
          continue;
        }
        // a variable with no value anywhere React Plumber reads (set from code at runtime, or never set) is not a raw
        // value: existence/dead-var reports the one never set, and the report counts both as not judged (entry 17)
        // Only a variable no stylesheet gives a value: one defined in CSS that can't be worked out (a loop, a value set
        // only under .dark, an alias deeper than the bound) is still judged, since a loop is a bug of its own
        // a value the device or the page gives (`--safe-top: env(safe-area-inset-top)`) is set at runtime too
        if (value === undefined && /^var\(\s*--[\w-]+\s*(?:,\s*var\([\s\S]*\))?\s*\)$/.test(part.trim()) && unset(/--[\w-]+/.exec(part)![0])) { unread = true; continue; }
        if (raws.length && value === undefined) continue;
        // a raw colour outranks a by-value match found earlier in the same value
        if (family === 'color' && value !== undefined && !declaration.dynamic) { severity = 'error'; because = familyReasons[family]!; }
        rule = `provenance/${family}`; judgedValue = value ?? part;
        const fit = ['spacing', 'radius', 'type'].includes(family) ? "isn't on your" : "isn't one of your";
        if (declaration.dynamic?.kind === 'step') { title = `${declaration.prop} steps by ${judgedValue} × ${declaration.dynamic.by}, and ${judgedValue} ${fit} ${scales[family]}`; because = 'The step is the decision; the multiplier is runtime. A multiple of a token stays on the scale.'; }
        else title = family === 'color' ? value === undefined ? `\`${judgedValue}\` isn't one of your colour tokens` : `\`${judgedValue}\` is a raw colour, not one of your colour tokens` : `${declaration.prop} ${judgedValue} ${fit} ${scales[family]}`;
        if (family === 'color' && value !== undefined && !declaration.dynamic) {
          if (!raws.includes(value)) raws.push(value);
          judgedValue = raws[0]!; nearest = closest(raws[0]!, declaration.prop);
          if (raws.length > 1) title = `${raws.map(v => `\`${v}\``).join(', ')} are raw colours, not your colour tokens`;
          continue;
        }
        nearest = closest(judgedValue, declaration.prop);
        break;
      }
      if (rule && declaration.origin === 'arbitrary' && !rule.endsWith('/framework') && !rule.endsWith('/tier') && !rule.endsWith('/by-value') && !rule.endsWith('/ring')) {
        rule = 'provenance/arbitrary'; title = `\`${declaration.site.text}\` hardcodes ${judgedValue || resolved || declaration.value}`; because = familyReasons[family]!;
      }
    }
    if (!rule) return { resolved, numericSpacing, ...(unread ? { unread: true as const } : {}) };
    // Group syntaxes by their static authored amount, while retaining all sites
    // and the original compiler value. Decision/variable changes still rerun judgement.
    // a value with several raw colours groups by all of them: two gradients sharing a first stop are two findings
    const amount = raws.length > 1 && rule === `provenance/${family}` ? raws.join(', ') : judgedValue || resolved || declaration.value.replace(/\s+/g, ' ').trim();
    // A colour that is one part of a longer value (a shadow's colour, a border shorthand's) gets no colour choices: a
    // choice would be written in place of the whole class or value and take the shadow with it. The shadow family
    // judges that value whole; the colour is changed by hand. Its sites group apart from plain colour sites.
    // The same holds for a variable's definition: `--mu-lip-shadow: 0 1px 0 rgba(…)` and the green LED's gradient
    // A gradient is one word but many colours (MetalUI's LED, its wordmark): one token would flatten it
    // a comment is no part of the value: MetalUI's recipes write `/* mu-recipe:menu:0 */ rgba(…)` before one colour
    const whole = (definition ?? declaration).value.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
    // a light and dark pair or a mix is one word but two colours: one token in its place would drop dark mode (neon, turn 20)
    const partOfValue = family === 'color' && (tokens(whole).length > 1 || /(?:linear|radial|conic)-gradient\(|\b(?:light-dark|color-mix)\(/i.test(whole));
    // a variable holding bare colour channels (`--card-rgb: 12 34 200`, read as `rgb(var(--card-rgb) / 0.5)`): a token
    // can't go in its place, since `rgb(var(--color-ink) / 0.5)` is not a colour
    const channels = family === 'color' && definition !== undefined && /^[\d.\s%,]+$/.test(definition.value.trim());
    const key = createHash('sha256').update(JSON.stringify([rule, family, amount, ...(partOfValue ? ['part-of-value'] : []), ...(declaration.dynamic?.kind === 'step' ? ['step', declaration.dynamic.by] : []), ...(rule === `provenance/${family}` && !['spacing', 'color'].includes(family) ? [declaration.prop] : []), ...(rule === 'provenance/opaque-inline' ? [declaration.site.file] : []), ...(definition ? [definition.prop, definition.site.file, definition.site.line, definition.site.column] : [])])).digest('hex');
    const fixProp = definition?.prop ?? declaration.prop;
    // tokens of one amount are folded to one suggestion, except where the place holds that amount: then each is a
    // different meaning of the same value, and which one is meant is the person's pick
    const alternatives = partOfValue || channels ? [] : (rule.endsWith('/by-value') ? (pool: Decision[]) => pool : (pool: Decision[]) => distinctAmounts(pool, fixProp))(nearest.filter(d => origins.includes(d.origin) && callers.allows(d) && suggestible(d) && resolution.offeredIn(d.name, declaration.site.file) &&
      // the fix writes the variable, so the token must fit the variable's job too: a utility reads `--mu-lip` as a
      // background, but the lip is an edge, and the page colour is no answer for it (MetalUI)
      (fixProp === declaration.prop || fits(d, fixProp)) &&
      (!definition || [...readBy.get(siteKey(definition)) ?? []].every(prop => prop === declaration.prop || fits(d, prop))) &&
      (!fixProp.startsWith('--') || [d.name, ...references(useFor(d, fixProp, record.theme).css)].every(name => name !== fixProp && !definitions.themeSources.sources(name).has(fixProp)))));
    const newToken = !alternatives.length && !definition && (rule === 'provenance/arbitrary' || rule === `provenance/${family}`) ? newTokenFor(family, declaration, amount) : undefined;
    const message = { ...(rule === 'provenance/opaque-inline' ? { action: `Pass the number through a CSS variable and set ${declaration.prop} from a class or stylesheet.` } : rule === 'provenance/elevation/ring' ? { action: 'Pick one width for each kind of ring and draw every ring of that kind with it: a ring token, or an outline or border width.' } : partOfValue && /(?:linear|radial|conic)-gradient\(/i.test(whole) ? { action: `Change each raw stop of the gradient to a colour token by hand (\`var(--color-…)\`): one token in place of the whole value would flatten it.` } : partOfValue && /\blight-dark\(/i.test(whole) ? { action: `This value pairs a colour for light mode with one for dark. Change each raw one to a colour token by hand (\`light-dark(var(--color-…), var(--color-…))\`): one token in its place would drop the pairing.` } : partOfValue && /\bcolor-mix\(/i.test(whole) ? { action: `This value mixes colours. Change each raw one to a colour token by hand (\`color-mix(in oklab, var(--color-…) 40%, var(--color-…))\`): one token in its place would drop the mix.` } : channels ? { action: `\`${definition!.prop}\` holds the channels of a colour that isn't in your theme, read with an opacity. Use a colour token where it is read, made see-through with \`color-mix(in oklab, var(--color-…) 50%, transparent)\` or an opacity utility such as \`bg-…/50\`.` } : partOfValue ? { action: /shadow$/.test(declaration.prop) ? `The colour is part of this ${declaration.prop}. Use a shadow token for the whole value, or change the colour by hand.` : `The colour is part of this ${declaration.prop}. Change it to a colour token by hand (\`var(--color-…)\`), keeping the rest of the value.` } : alternatives.length ? { choices: alternatives.map(decision => ({ ...decision, use: useFor(decision, fixProp, record.theme) })) } : { action: family === 'elevation' && !project.some(d => d.tier === 'semantic')
          ? 'No tokens fit: your theme has no named shadow tokens. Pick one with the design owner, or add one to the theme.' : noFit(amount) }),
      ...(rule.endsWith('/framework') && adopt ? { adopt } : {}), ...(newToken ? { newToken } : {}) };
    return { resolved, numericSpacing, entry: { resolved, amount, key, fixProp, alternatives, rule, title, because, severity, message, holds: holding(declaration).filter(name => resolution.offeredIn(name, declaration.site.file)) } };
  };
  const themeFiles = new Set(record.decisions.filter(d => d.origin === 'project').map(d => d.source?.file).filter((file): file is string => !!file));
  // a token of the project's in any family (`--size-7: 28px` is a size step), or a stepped name in the theme's own file
  const tokenNames = new Set([...record.decisions, ...record.inventory ?? []].filter(d => d.origin === 'project').map(d => d.name));
  const STEP = /-(?:\d+(?:\.\d+)?|\d?x[sl]|sm|md|lg)$/;
  for (const [i, { declaration, parts, definition, uses }] of [...consumers, ...owners.definitions].entries()) {
    if (i % 2048 === 2047) yield;
    if (!isJudged(declaration, family) || ownedByShadow(declaration)) continue;
    // a component's own size where it is defined (`--mu-toolbar-led-inset: 5px`) is its decision, kept off the shared
    // scale on purpose; colours stay judged, a copy of a theme colour is still worth naming
    if (family !== 'color' && [declaration, definition].some(d => d?.origin === 'custom-property' && ownedVariables.has(d.prop))) continue;
    // A step of the theme's scale where the theme defines it is the definition, never a raw value: `gap:
    // var(--size-7)` read back to `--size-7: 28px` in the token file put "gap 28px isn't on your spacing scale" on the
    // token itself (round 8). A recipe token there (`--card-bg: #f3f4f6`) or a plain rule (`.card { padding: 28px }`)
    // is still judged.
    if (definition?.origin === 'custom-property' && (tokenNames.has(definition.prop) || themeFiles.has(definition.site.file) && STEP.test(definition.prop))) continue;
    // places that read a type role or the font stack are on the type system: they count as on tokens
    const onRole = () => { const n = Math.max(1, uses?.size ?? 0); coverage.total += n; coverage.fromDecisions += n; };
    if (family === 'type' && [declaration, definition].some(d => d?.origin === 'custom-property' && TYPE_ROLE.test(d.prop) && fontParts(d.value))) { onRole(); continue; }
    // the project's own font stack (`--mu-sans: -apple-system, …, sans-serif`) is its family token, not a stray family
    if (family === 'type' && definition?.origin === 'custom-property' && definition.sourceOrigin !== 'framework' && !fontParts(definition.value) && /,/.test(definition.value) && !/\d(?:px|r?em|%)/.test(definition.value)) { onRole(); continue; }
    // a file that says it is generated (`icons-life.generated.css`, a "do not edit" banner): its token definitions are
    // the generator's output, not judged (MetalUI rc.6, item 7); a value in one of its rules (`border-radius: 7px` in
    // an `@utility`) is still drift, fixed in the generator (MetalUI rc.7, item 2)
    // A generated file that isn't the theme (an icon sheet's keyframes and timings) is tooling's output: not judged
    if (generatedFile(declaration.site.file) && ([declaration, definition].some(d => d?.origin === 'custom-property') || !themeFiles.has(declaration.site.file))) continue;
    coverage.total++;
    const variables = variablesFor(declaration);
    const verdictKey = `${declaration.prop}\u0001${declaration.value}\u0001${declaration.origin}\u0001${declaration.opaque ? `${declaration.opaque}\u0001${declaration.site.file}` : ''}\u0001${declaration.dynamic ? JSON.stringify(declaration.dynamic) : ''}\u0001${declaration.site.text}\u0001${resolution.idOf(variables)}\u0001${definition ? resolution.idOf(definition) : 0}\u0001${parts.join('\u0002')}\u0001${resolution.homeKey(declaration.site.file)}\u0001${definition ? [...readBy.get(siteKey(definition)) ?? []].sort().join(',') : ''}`;
    let verdict = verdicts.get(verdictKey);
    if (!verdict) { verdict = judge(declaration, parts, definition, variables); verdicts.set(verdictKey, verdict); }
    if (verdict.resolved !== undefined) declaration.resolved = verdict.resolved;
    for (const name of verdict.numericSpacing) usedNumericSpacing.add(name);
    // a value it couldn't read is neither on your tokens nor off them: out of the count (it is in coverage.unjudged)
    if (verdict.unread && !verdict.entry) { coverage.total--; coverage.unread = (coverage.unread ?? 0) + 1; continue; }
    if (!verdict.entry) { coverage.fromDecisions++; continue; }
    // a value worked out while the page runs (`left: x`) is reported, but it is neither on nor off the scale: the
    // summary's "off" counts only values judged off it (MetalUI rc.7: "27 off" were all computed positions)
    // (they are counted once, as "computed at runtime", in coverage.unjudged.runtime)
    if (verdict.entry.rule === 'provenance/opaque-inline') coverage.total--;
    else coverage.findings++;
    entries.push({ declaration, definition, uses, ...verdict.entry });
  }
  yield;
  if (family === 'type') {
    for (const entry of entries) { const readers = entry.definition && readBy.get(siteKey(entry.definition)); if (readers) entry.readers = readers; }
    sharedTypeTokens(entries);
  }
  return { findings: findingsForFamily(family, entries, record), entries, usedNumericSpacing: [...usedNumericSpacing], coverage };
}

/** A token read whole as two parts of type (`font-size` and `line-height` from one `--type-custom`) is judged on each
 * (neon, turn 20). One token can't be on two scales, so no fix writes it: when it misses both, one finding at the token
 * names both; when it misses one, that finding says the other reading fits and changing the token would move it. */
function sharedTypeTokens(entries: ProvenanceEntry[]): void {
  const failing = new Map<string, ProvenanceEntry[]>();
  for (const entry of entries) if (entry.definition && entry.rule === 'provenance/type') {
    const key = siteKey(entry.definition);
    failing.set(key, [...failing.get(key) ?? [], entry]);
  }
  for (const [key, list] of failing) {
    const props = [...new Set(list.flatMap(e => [...e.readers ?? []]))];
    if (props.length < 2) continue;
    const failed = [...new Set(list.map(e => e.declaration.prop))], definition = list[0]!.definition!;
    const where = (uses: Iterable<string>) => [...new Set([...uses].map(u => { const [file, line] = JSON.parse(u) as [string, number]; return `${basenameOf(file)}:${line}`; }))].join(', ');
    if (failed.length === props.length) {
      const uses = new Set(list.flatMap(e => [...e.uses]));
      const merged = createHash('sha256').update(JSON.stringify(['provenance/type', 'shared', key])).digest('hex');
      for (const entry of list) Object.assign(entry, { key: merged, uses, alternatives: [],
        title: `\`${definition.prop}\` (${list[0]!.amount}) isn't on your ${failed.join(' or ')} scale`,
        message: { action: `\`${definition.prop}\` is read as ${failed.join(' and ')}, and one token can't be on both scales. Give each its own token where it is read (${where(uses)}).` } });
    } else for (const entry of list) {
      const others = props.filter(p => p !== entry.declaration.prop);
      Object.assign(entry, { alternatives: [], message: { action: `\`${definition.prop}\` is also read as ${others.join(' and ')}, where ${entry.amount} fits, so changing it would move that too. Read a ${entry.declaration.prop} token where it is read as ${entry.declaration.prop} (${where(entry.uses)}).` } });
    }
  }
}

export interface ProvenanceEntry {
  /** type only: every property that reads this entry's definition whole, whichever of them is off its scale */
  readers?: Set<string>;
  declaration: Declaration;
  definition: Declaration | undefined;
  uses: Set<string>;
  resolved: string | undefined;
  amount: string;
  key: string;
  /** The tokens that hold this place's whole value in every theme (Site.holds). */
  holds?: string[];
  fixProp: string;
  alternatives: Decision[];
  rule: string;
  title: string;
  because: string;
  severity: Finding['severity'];
  message: ({ action: string } | { choices: Decision[] }) & Pick<Finding, 'adopt' | 'newToken'>;
}

/** Same grouping and messages for cold checks and cached incremental judgements. */
export function findingsForFamily(family: JudgedFamily, entries: ProvenanceEntry[], record: DecisionRecord): Finding[] {
  const grouped = new Map<string, Finding>(), locations = new Map<string, Set<string>>();
  const fixProperties = new Map<string, Set<string>>();
  const editLocations = new Map<string, Set<string>>();
  for (const { declaration, definition, uses, resolved, amount, key, fixProp, alternatives, rule, title, because, severity, message, holds } of entries) {
    let finding = grouped.get(key);
    if (!finding) {
      finding = makeFinding({ key, rule, family, severity, sites: [], occurrences: [], declaration: definition ? { ...definition, ...(resolved === undefined ? {} : { resolved }) } : declaration,
        decisions: alternatives.map(decision => ({ ...decision, use: useFor(decision, fixProp, record.theme) })), title, because, edits: [],
        ...(definition ? { variable: { name: definition.prop, useCount: uses.size } } : {}),
        ...message });
      if (rule.endsWith('/by-value') && alternatives[0]) {
        const use = useFor(alternatives[0], fixProp, record.theme);
        finding.action = `Use ${use.class ? `\`${use.class}\` or ` : ''}\`var(${alternatives[0].name})\`.`;
        finding.fix = finding.action;
      }
      grouped.set(key, finding); locations.set(key, new Set()); fixProperties.set(key, new Set()); editLocations.set(key, new Set());
    }
    finding.occurrences!.push(definition ? finding.declaration : declaration);
    if (generatedFile(declaration.site.file) && !finding.fix?.includes('what generates')) {
      const note = `${basenameOf(declaration.site.file)} is generated: change it in what generates it.`;
      finding.fix = finding.fix ? `${finding.fix} ${note}` : note;
      if (finding.action) finding.action = `${finding.action} ${note}`;
    }
    for (const decision of alternatives) {
      const edited = definition ? finding.declaration : declaration;
      const text = sourceEdit(edited, useFor(decision, fixProp, record.theme));
      const location = JSON.stringify([decision.name, edited.site.file, edited.site.line, edited.site.column, text]);
      const seen = editLocations.get(key)!;
      if (!seen.has(location)) { seen.add(location); finding.edits!.push({ site: edited.site, text, token: decision.name }); }
    }
    const properties = fixProperties.get(key)!;
    if (!properties.has(fixProp)) {
      if (properties.size && alternatives.length && rule !== 'provenance/opaque-inline') finding.fix += '; ' + choiceText(alternatives.map(decision => ({ ...decision, use: useFor(decision, fixProp, record.theme) })));
      properties.add(fixProp);
    }
    if (rule === 'provenance/spacing' && properties.size > 1 && pixels(amount) !== undefined && declaration.dynamic?.kind !== 'step') finding.title = `${amount} isn't on your spacing scale`;
    const location = JSON.stringify([declaration.site.file, declaration.site.line, declaration.site.column, declaration.site.text]);
    if (!locations.get(key)!.has(location)) { finding.sites.push(holds?.length ? { ...declaration.site, holds } : declaration.site); locations.get(key)!.add(location); }
  }
  const findings = [...grouped.values()];
  // a group's title is written from its first place; when its places differ, the title says what they share, so no
  // place reads under another's property or text (MetalUI: `border: R` under "This padding is computed at runtime")
  for (const finding of findings) {
    const props = [...new Set((finding.occurrences ?? []).map(d => d.prop))];
    if (finding.rule === 'provenance/opaque-inline' && props.length > 1)
      finding.title = `These values are computed at runtime (${props.slice(0, 3).join(', ')}${props.length > 3 ? ', …' : ''}), so they can't be checked`;
    const texts = new Set(finding.sites.map(site => site.text)), first = finding.sites[0]?.text;
    if (texts.size > 1 && first && finding.title.includes(`\`${first}\``)) finding.title = finding.title.replace(`\`${first}\``, `${texts.size} places`).replace(/^(\d+ places) (uses|matches|sets|is|has)\b/, (_, n: string, verb: string) => `${n} ${({ uses: 'use', matches: 'match', sets: 'set', is: 'are', has: 'have' } as Record<string, string>)[verb]}`);
  }
  if (!projectDecision(record, family, entries.some(entry => !entry.rule.endsWith('/framework')))) {
    const unchecked = findings.filter(f => f.rule !== 'provenance/opaque-inline');
    if (unchecked.length) {
      const occurrences = unchecked.flatMap(f => f.occurrences ?? [f.declaration]);
      const sites = [...new Map(unchecked.flatMap(f => f.sites).map(s => [JSON.stringify([s.file, s.line, s.column, s.text]), s])).values()];
      return [makeFinding({ key: `config/no-tokens:${family}`, rule: 'config/no-tokens', family, severity: 'warn', sites, occurrences,
        declaration: occurrences[0]!, decisions: [], title: `Your theme has no ${familyNames[family]} tokens, so ${count(sites.length, `${familyNames[family]} value`)} can't be checked`,
        because: 'React Plumber judges values against the tokens your theme declares.',
        action: `Add ${familyNames[family]} tokens to your theme, or point \`decisions.${family}.from\` in plumber.config.ts at where they live.` }), ...findings.filter(f => f.rule === 'provenance/opaque-inline')];
    }
  }
  return findings;
}

export function spacingProvenance(declarations: Declaration[], record: DecisionRecord, config: PlumbConfig) {
  return familyProvenance('spacing', declarations, record, config);
}
export function provenance(declarations: Declaration[], record: DecisionRecord, config: PlumbConfig, sourceFiles?: ReadonlySet<string>, verbose = false) {
  const findings: Finding[] = [];
  const usedNumericSpacing = new Set<string>();
  const definitions = indexDefinitions(declarations, record);
  const resolution = resolutionContext(declarations, record);
  const coverage = {} as Record<JudgedFamily, Pick<FamilyCoverage, 'fromDecisions' | 'total' | 'findings'>>;
  for (const [index, family] of judgedFamilies.entries()) {
    profileProgress('rule:provenance', { current: index, total: judgedFamilies.length });
    const start = performance.now();
    const result = familyProvenance(family, declarations, record, config, sourceFiles, definitions, resolution);
    for (const name of result.usedNumericSpacing) usedNumericSpacing.add(name);
    profileDuration(`rule:provenance/${family}`, performance.now() - start);
    findings.push(...(verbose || config.decisions?.[family]?.byValue === 'each' ? result.findings : groupByValue(family, result.findings))); coverage[family] = result.coverage;
  }
  profileProgress('rule:provenance', { current: judgedFamilies.length, total: judgedFamilies.length });
  return { findings: presentProvenance(findings), coverage, usedNumericSpacing: [...usedNumericSpacing].sort() };
}

/** Shared final presentation for cold and incremental rule results. */
export function presentProvenance(findings: Finding[]): Finding[] {
  const opaque = new Map<string, Finding>();
  const locations = new Map<string, Set<string>>();
  const siteKey = (s: Declaration['site']) => JSON.stringify([s.file, s.line, s.column, s.text]);
  const grouped = findings.filter(f => {
    if (f.rule !== 'provenance/opaque-inline') return true;
    const file = f.sites[0]!.file, previous = opaque.get(file);
    if (!previous) { f.key = createHash('sha256').update(`opaque:${file}`).digest('hex'); opaque.set(file, f); locations.set(file, new Set(f.sites.map(siteKey))); }
    else {
      previous.occurrences!.push(...f.occurrences ?? []);
      const seen = locations.get(file)!;
      for (const site of f.sites) { const key = siteKey(site); if (!seen.has(key)) { seen.add(key); previous.sites.push(site); } }
    }
    return false;
  });
  // one title for the whole file's group, named from every property in it (colour and corners included), not from
  // the family whose finding came first
  for (const finding of opaque.values()) {
    const props = [...new Set((finding.occurrences ?? []).map(d => d.prop))];
    if (props.length > 1) finding.title = `These values are computed at runtime (${props.slice(0, 3).join(', ')}${props.length > 3 ? ', …' : ''}), so they can't be checked`;
  }
  return [...grouped, ...opaque.values()];
}

/** Group presentation only: authored occurrences and ledger identities stay intact. */
export function groupByValue(family: string, findings: Finding[]): Finding[] {
  const copies = findings.filter(f => f.rule === `provenance/${family}/by-value`);
  if (!copies.length) return findings;
  const sites = [...new Map(copies.flatMap(f => f.sites).map(site => [JSON.stringify([site.file, site.line, site.column, site.text]), site])).values()];
  const edits = copies.flatMap(f => f.edits ?? []);
  const decisions = [...new Map(copies.flatMap(f => f.decisions).map(d => [d.name, d])).values()];
  const action = 'Use the matching token at each site (--verbose lists individual values):\n' + edits.map(edit =>
    `  ${edit.site.file}:${edit.site.line}:${edit.site.column}  ${edit.site.text}  ${edit.token}  ${edit.text}`).join('\n');
  const grouped = makeFinding({ key: `by-value:${family}`, rule: copies[0]!.rule, family, declaration: copies[0]!.declaration,
    because: copies[0]!.because, severity: 'warn', sites,
    occurrences: copies.flatMap(f => f.occurrences ?? [f.declaration]), decisions, choices: [], edits,
    title: `${sites.length} ${({ color: 'colour', elevation: 'shadow', z: 'z-index' } as Record<string, string>)[family] ?? family} ${sites.length === 1 ? 'value matches a token but doesn\'t' : 'values match tokens but don\'t'} use ${sites.length === 1 ? 'it' : 'them'}`, action });
  return [...findings.filter(f => !copies.includes(f)), grouped];
}

// Tailwind v4's theme namespaces, longest first so `--font-weight-` wins over `--font-`
const tailwindNamespaces = ['--default-transition-', '--default-font-', '--font-weight-', '--inset-shadow-', '--drop-shadow-', '--text-shadow-', '--perspective-', '--container-', '--breakpoint-', '--tracking-', '--leading-', '--animate-', '--spacing-', '--radius-', '--shadow-', '--color-', '--blur-', '--ease-', '--font-', '--text-', '--aspect-'];
function frameworkThing(family: string, prop: string): string {
  return family === 'color' ? 'palette' : family === 'type' ? prop === 'font-weight' ? 'weight' : prop === 'font-family' ? 'font' : 'type scale' : family === 'elevation' ? 'shadow' : family === 'motion' ? 'timing' : family === 'z' ? 'z-index' : family;
}

const ownTokenSets = new WeakMap<object, Set<string>>();
/** Every token the project declares, of any kind, once per analysis. */
function ownTokens(record: { decisions: Decision[]; inventory?: Decision[] }): Set<string> {
  let set = ownTokenSets.get(record);
  if (!set) ownTokenSets.set(record, set = new Set([...record.inventory ?? [], ...record.decisions].filter(d => d.origin === 'project').map(d => d.name)));
  return set;
}
