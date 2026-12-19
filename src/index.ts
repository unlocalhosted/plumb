import './native-memory.js';
import type { AnalysisRuntime } from './session/runtime.js';
import { stat } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { loadConfig } from './config.js';
import { errorMessage, UsageError } from './errors.js';
import { collectClasses } from './collect/classes.js';
import { split as splitVariants, valueSuggestions } from './rules/value-suggestions.js';
import { packageCssVars } from './project-facts/libraries/css-vars.js';
import { selectorHooks, testFiles } from './collect/selector-hooks.js';
import type { ClassSite } from './collect/classes.js';
import { lowerTailwind } from './lower/tailwind.js';
import { existenceInPieces, deadClasses, location, unreachableClasses, deadVariables } from './rules/existence.js';
import { classCollisions, beatenUtilities } from './rules/collision.js';
import { varUses } from './rules/families.js';
import { cssCode, collectStylesheets } from './collect/stylesheets.js';
import { collectModules } from './collect/modules.js';
import { namedStylesheets } from './collect/named-css.js';
import { lowerStylesheets } from './lower/stylesheets.js';
import { references } from './collect/source.js';
import { shapeNotes } from './shape/check.js';
import { selectorStates } from './collect/states.js';
import { adapterOf, projectFacts } from './project-facts/index.js';
import type { SourceProgram } from './collect/source.js';
import { containsPath } from './source-boundary.js';
import { discoverProject, excludedBy, judgedElsewhereFolders, projectSourceFiles } from './project.js';
import { readDecisions } from './decisions/index.js';
import { classifyDecisions } from './decisions/jobs.js';
import { judgeTokenJobs } from './rules/token-jobs.js';
import { provenance } from './rules/provenance.js';
import { cachedComponents, discoverComponents } from './ownership/components.js';
import { judgeOwnership } from './ownership/judge.js';
import { habitOverrides, judgeHabits } from './habits/index.js';
import { realQuotes } from './habits/quotes.js';
import { activeSourceRules, judgeSource } from './packs/source.js';
import { judgeImitation, suggestImitation } from './imitation/index.js';
import { tool } from './report.js';
import type { Decision, Declaration, Finding, Report } from './report.js';
import { applyLedger } from './ledger/check.js';
import type { LedgerOptions } from './ledger/types.js';
import { deadDecisions } from './rules/dead.js';
import { prepareSnippet } from './try.js';
import type { TryOptions, Snippet } from './try.js';
import { profileDuration, profileProgress } from './profile.js';
import { suggestionCache } from './rules/suggestions.js';
import { uniqueDiagnostics } from './diagnostics.js';
import { CheckCache } from './check-cache.js';
import { finishMessages } from './messages.js';
import { causesOf } from './causes.js';
import { checkingPlainCss, looksLikeTailwind } from './setup-messages.js';
export type { TryOptions } from './try.js';
export type { LedgerEntry, LedgerSummary } from './ledger/types.js';

export { defineDecisions } from './decisions/index.js';
export type { DecisionInput } from './decisions/index.js';
export { definePreset } from './presets/index.js';
export type { Preset, PresetSelection, PresetSummary } from './presets/index.js';
export { defineConfig } from './config.js';
export type { HabitPredicate, ConditionPredicates, HabitSeverity } from './habits/predicates.js';
export type { HabitSummary, BuiltinHabit } from './habits/index.js';
export type { PlumbConfig, DecisionSource, ComponentContract, CustomHabit, ClassHelper, ClassHelperInput } from './config.js';
export type { Report, Finding, Declaration, Decision, Site, Condition, Family, FamilyCoverage, JudgedFamily, ProvenanceCoverage } from './report.js';

export interface CheckOptions extends LedgerOptions {
  /** Expand equal-value token warnings to individual findings. */
  verbose?: boolean;
  root?: string;
  config?: string;
  /** Inspection/mutation commands need the full, unclassified rule output. */
  ledger?: boolean;
  /** Evaluate all built-ins for the habits inspection command. */
  listHabits?: boolean;
  /** Report candidate fingerprints without enabling or persisting them. */
  suggestImitation?: boolean;
  /** Judge against this Tailwind entry when the project has not chosen one (plumber system --state only; skips the whole-report cache). */
  entry?: string;
}

export async function analyze(options: CheckOptions, snippet?: Snippet, runtime?: AnalysisRuntime): Promise<{ report: Report; sites: ExplainedClassSite[] }> {
  const pause = async (): Promise<void> => { const wait = runtime?.pause?.(); if (wait) await wait; };
  const phase = async <T>(name: string, inputs: unknown[], compute: () => T | Promise<T>): Promise<T> => { await pause(); return runtime ? runtime.phase(name, inputs, compute) : compute(); };
  const sync = <T>(name: string, inputs: unknown[], compute: () => T): T => runtime ? runtime.sync(name, inputs, compute) : compute();
  const judge = async <T>(name: string, inputs: unknown[], compute: () => T): Promise<T> => { await pause(); return runtime?.judge ? runtime.judge(name, inputs, compute) : compute(); };
  const start = performance.now();
  const root = resolve(options.root ?? process.cwd());
  profileProgress('phase:config');
  try {
    if (!(await stat(root)).isDirectory()) throw new Error('expected a directory');
  } catch (error) {
    throw new UsageError(`Set --root to an existing project directory: ${root}: ${errorMessage(error)}`);
  }
  const config = await phase('config', [root, options.config], () => loadConfig(root, options.config));
  if (options.entry !== undefined && config.value.css === undefined) config.value.css = options.entry;
  profileDuration('phase:config', performance.now() - start);
  const input = snippet ? prepareSnippet(root, config.value, snippet) : undefined;
  const discoverStart = performance.now();
  profileProgress('phase:discover');
  let project: Awaited<ReturnType<typeof discoverProject>>;
  try {
    project = await phase('project', [root, config.value], () => discoverProject(root, config.value, runtime?.inventory));
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError(`Fix project files under ${root}: ${errorMessage(error)}`);
  }
  const discover = performance.now() - discoverStart;
  if (input?.file === project.tailwind.entry) throw new UsageError('--as must name a source file other than the Tailwind entry.');
  if (input) project.files = { tsx: input.lang === 'tsx' ? 1 : 0, jsx: 0, css: input.lang === 'css' ? 1 : 0, other: 0 };
  const filesStart = performance.now();
  profileProgress('phase:source-files', { files: Object.values(project.files).reduce((sum, count) => sum + count, 0) });
  // excluded folders are read like the rest (a token or variable used only there is still used) and judged nowhere:
  // their places leave the report below
  const files = await phase('files', [root, config.value], () => projectSourceFiles(root, config.value, runtime?.inventory, { withExcluded: true }));
  profileDuration('phase:source-files', performance.now() - filesStart);
  if (input && !files.includes(input.file)) files.push(input.file);
  // a page-first session reads its working set, not the whole app (runtime focus); stylesheets are always read
  const focus = input ? undefined : runtime?.focus?.();
  const scoped = focus ? files.filter(file => file.endsWith('.css') || focus.has(file)) : files;
  const componentCacheStart = performance.now();
  const previousComponents = input || runtime ? undefined : cachedComponents(root, scoped, config.value, !!options.suggestImitation);
  const componentCacheMs = performance.now() - componentCacheStart;
  const programs = previousComponents || runtime ? undefined : new Map<string, SourceProgram>();
  profileProgress('phase:parse');
  const collected = await phase('collect', [scoped, config.value.classHelpers, input], () => collectClasses(scoped.filter(file => input?.file === file ? input.lang === 'tsx' : /\.[jt]sx?$/.test(file)), config.value.classHelpers,
    input ? new Map([[input.file, input.text]]) : undefined, input?.file, programs, input || runtime ? undefined : root));
  if (input) {
    collected.sites = collected.sites.filter(site => site.file === input.file);
    collected.styles.sites = collected.styles.sites.filter(site => site.site.file === input.file);
  }
  const unique = [...new Set(collected.sites.filter(site => !site.opaque).map(site => site.token))].sort();
  profileProgress('phase:load', { entry: project.tailwind.entry });
  const lowered = await phase('tailwind', [root, project.tailwind.entry, project.tailwind.version, unique, options.listHabits === true || config.value.habits?.includes('hover-gate') === true], () => lowerTailwind(root, project.tailwind.entry, project.tailwind.version, unique, options.listHabits === true || config.value.habits?.includes('hover-gate') === true, !!input));
  const stylesheetStart = performance.now();
  profileProgress('phase:modules');
  const modules = await phase('modules', [root, collected.modules], () => collectModules(root, collected.modules, !!input || !!runtime));
  profileProgress('phase:stylesheet-graph');
  // stylesheets a script reads by path (a token file put on the page at runtime) count like imported ones
  const named = input ? [] : namedStylesheets(root, scoped);
  const cssImports = [...modules.imports, ...named.filter(item => !modules.imports.some(other => other.resolved === item.resolved))];
  const graph = await phase('graph', [project.tailwind.entry, scoped, cssImports, input], () => collectStylesheets(project.tailwind.entry, scoped, cssImports,
    input?.lang === 'css' ? new Map([[input.file, input.text]]) : undefined));
  const moduleCss = new Set<string>();
  function reachedCss(file: string): void {
    if (moduleCss.has(file)) return;
    moduleCss.add(file);
    for (const item of graph.files.get(file)?.imports ?? []) reachedCss(item.file);
  }
  for (const sheet of graph.files.values()) if (sheet.reached.some(reach => reach.kind === 'module')) reachedCss(sheet.file);
  modules.counts.cssFiles = moduleCss.size;
  profileProgress('phase:stylesheets');
  const css = await phase('css', [root, project.tailwind.entry, project.tailwind.version, graph, collected.styles.stylesheets], () => lowerStylesheets(root, project.tailwind.entry, project.tailwind.version, graph, collected.styles.stylesheets, !!input || !!runtime));
  const stylesheetsMs = performance.now() - stylesheetStart;
  const existenceStart = performance.now();
  let stepStart = performance.now();
  const ranking = await phase('ranking', [root, lowered.candidates, lowered.suggestions], () => suggestionCache(root, lowered.candidates, lowered.suggestions, !!input || !!runtime));
  const existenceSites = await checkingPlainCss(root, project.tailwind.entry) ? collected.sites.filter(site => !looksLikeTailwind(site.token)) : collected.sites;
  // start-up keeps which classes are dead (for selector hooks and unreachable stylesheets), not their findings: working
  // out a near class for each is left to the judging that follows (3.6 s of a 44 s start on algorecall)
  const preparing = !!runtime?.prepareOnly;
  profileDuration('rule:existence/ranking', performance.now() - stepStart); stepStart = performance.now();
  const unfiltered = preparing ? [] : await existenceInPieces(existenceSites, lowered.candidates, new Set(css.classes), config.value.markers ?? [], lowered.suggestions, ranking.rankings, runtime?.pause);
  if (!preparing) await ranking.save();
  const deadNames = preparing ? deadClasses(existenceSites, lowered.candidates, new Set(css.classes), config.value.markers ?? []) : unfiltered.filter(finding => finding.rule === 'existence/dead-class').map(finding => finding.declaration.value);
  // A class the project's own source uses as a selector is a hook, not a styling mistake.
  profileDuration('rule:existence/judge', performance.now() - stepStart); stepStart = performance.now();
  // the app's own source, and the tests that select on its classes (a monorepo's end-to-end specs at its top)
  const hookFiles = deadNames.length ? [...files, ...await testFiles(root)] : files;
  const hooks = await selectorHooks(hookFiles, new Set(deadNames));
  profileDuration('rule:existence/hooks', performance.now() - stepStart); stepStart = performance.now();
  // a class built at runtime (`fr-b-${part}`) whose fixed start a script selects (`.fr-b-stand`) is a family of hooks
  const prefixOf = (value: string) => value.split('${')[0]!;
  const dynamicPrefixes = new Set(unfiltered.filter(finding => finding.rule === 'existence/dynamic-class').map(finding => prefixOf(finding.declaration.value)).filter(prefix => prefix.length >= 2));
  const hookPrefixes = dynamicPrefixes.size ? await selectorHooks(hookFiles, dynamicPrefixes, true) : new Set<string>();
  // a family a stylesheet writes out in full (`.mu-ic-check`, `.mu-ic-close` … in a plain CSS file) is generated, by
  // hand: two or more rules starting with the fixed part are enough (MetalUI's icon classes, 0.12.0-rc.6 review)
  if (dynamicPrefixes.size) {
    const written = [...css.classes];
    // never a Tailwind utility's own start (`bg-${color}-500` beside `.bg-grid` and `.bg-noise` is still broken)
    const utility = /^-?(?:bg|text|border|ring|outline|fill|stroke|from|via|to|decoration|accent|caret|shadow|divide|placeholder|p[xytrblse]?|m[xytrblse]?|gap|space|w|h|size|min|max|inset|top|right|bottom|left|z|order|col|row|grid|flex|basis|grow|shrink|rounded|font|leading|tracking|opacity|blur|brightness|scale|rotate|translate|skew|origin|animate|duration|delay|ease|transition|aspect|columns|object|overflow|line|list|indent|align|whitespace|break|cursor|select|scroll|snap|touch|will|content|backdrop|drop|mix|bg-blend|hue|saturate|sepia|invert|grayscale|contrast)-$/;
    for (const prefix of dynamicPrefixes) if (prefix.length >= 3 && !utility.test(prefix) && written.filter(name => name.startsWith(prefix)).length >= 2) hookPrefixes.add(prefix);
  }
  const findings = hooks.size || hookPrefixes.size ? unfiltered.filter(finding => finding.rule === 'existence/dead-class' ? !hooks.has(finding.declaration.value) : finding.rule !== 'existence/dynamic-class' || !hookPrefixes.has(prefixOf(finding.declaration.value))) : unfiltered;
  const reached = hooks.size ? deadNames.filter(value => !hooks.has(value)) : deadNames;
  const unreachable = await phase('unreachable', [root, graph, reached], () => unreachableClasses(root, new Set(graph.files.keys()), reached, runtime?.inventory));
  profileDuration('rule:existence/unreachable', performance.now() - stepStart);
  for (const finding of findings) {
    const file = unreachable.get(finding.declaration.value);
    if (file) {
      finding.title = `\`${finding.declaration.value}\` is defined in ${file}, but nothing imports that file`;
      finding.action = `Import ${file} where \`${finding.declaration.value}\` is used, or move the rule.`;
      // a rule was written for it: it was meant to style, and the page misses that rule today
      if (finding.leftover) { delete finding.leftover; finding.severity = 'error'; finding.because = finding.why = 'The style it was meant to apply is missing, and nothing warns you.'; }
    }
  }
  profileDuration('rule:existence/classes', performance.now() - existenceStart);
  const prepareStart = performance.now();
  profileProgress('phase:declarations');
  // start-up of a session reads what the whole app shares and judges nothing (AnalysisRuntime.prepareOnly)
  const judging = !runtime?.prepareOnly;
  const sites: ExplainedClassSite[] = [];
  if (judging) for (const [i, site] of collected.sites.entries()) {
    if (i % 2048 === 0) await pause();
    const candidate = lowered.candidates.get(site.token);
    sites.push(sync('site', [site, candidate], () => ({ ...site, declarations: (candidate?.declarations ?? []).map(declaration => ({
      ...declaration, when: [...site.conditions, ...declaration.when], refs: references(declaration.value),
      site: location(site), owner: site.owner, origin: /(?:^|:)(?:-?[\w-]+-)?\[.+\](?:\/.+)?!?$/.test(site.token) ? 'arbitrary' as const : 'class' as const, sourceOrigin: 'project' as const,
      authoredValue: candidate?.authoredValue ?? false,
    })), notes: candidate?.notes ?? [] })));
  }
  // Imported helpers on a proven className path are authored styling inputs too.
  // Other import-graph files outside source globs still only prove existence.
  const sourceFiles = new Set(input ? [input.file] : [...scoped, ...collected.computedClassFiles ?? []]);
  const inlineDeclarations = collected.styles.declarations.filter(d => sourceFiles.has(d.site.file));
  const declarations: Declaration[] = [];
  if (judging) for (const part of [sites.map(site => site.declarations), [css.declarations], [collected.styles.declarations]]) for (const [i, ds] of part.entries()) {
    if (i % 2048 === 0) await pause();
    for (const declaration of ds) if (sourceFiles.has(declaration.site.file) || runtime?.alsoJudged?.(declaration)) declarations.push(declaration);
  }
  // A detected library's states, named on every declaration whose selector carries one of its attributes.
  // Held by the session's memory, not projectFacts' two-second cache: a per-file read takes longer than that, and each
  // one rebuilt the facts (a project scan and every detector, about 2.3 s on a 3,600-file app). A change to package.json
  // restarts the session; a new library import in an edited file is seen at that restart.
  const detectedLibraries = (await phase('libraries', [root], () => projectFacts(root, { root }))).libraries.value ?? [];
  const stateAdapters = detectedLibraries.flatMap(item => { const adapter = adapterOf(item); return adapter?.state && item.capabilities?.states === 'judged' ? [adapter] : []; });
  if (stateAdapters.length) for (const [i, declaration] of declarations.entries()) { if (i % 8192 === 0) await pause(); const states = selectorStates(declaration.when, stateAdapters); if (states.length) declaration.when = [...declaration.when, ...states]; }
  // A detected library's own runtime variables: reading one is reading the library, never a dead variable.
  const owners = detectedLibraries.flatMap(item => { const adapter = adapterOf(item); return adapter?.owned && item.capabilities?.owned === 'judged' ? [{ label: item.label, variables: adapter.owned.variables, names: new Set((adapter.owned.packages ?? []).flatMap(name => [...packageCssVars(root, name)])) }] : []; });
  const ownedVariables = new Set<string>();
  if (owners.length) for (const [i, declaration] of declarations.entries()) {
    if (i % 8192 === 0) await pause();
    for (const use of varUses(declaration.value)) {
    const owner = owners.find(item => item.variables.test(use.name) || item.names.has(use.name));
    if (!owner) continue;
    ownedVariables.add(use.name);
    // The whole value is the library's only when it is that one variable; `calc(var(--anchor-width) + 13px)` keeps its 13px judged.
    if (/^var\(\s*--[\w-]+\s*(?:,[^)]*)?\)$/.test(declaration.value.trim())) declaration.owned = owner.label;
    }
  }
  profileDuration('phase:declarations', performance.now() - prepareStart);
  const decisionsStart = performance.now();
  profileProgress('phase:decisions');
  const record = await phase('record', [root, config.value, graph, lowered.theme], () => readDecisions(root, config.value, graph, lowered.theme));
  // what each token is for, read from what was declared, its name and the whole project's use of it
  // (docs/briefs/token-jobs.md): a partial run reuses the last whole run's use counts instead of its own sample
  const jobReading = classifyDecisions(root, [...new Set([...record.decisions, ...record.inventory ?? []])], declarations, config.value, !focus && !input, sourceFiles);
  profileDuration('phase:jobs', jobReading.ms);
  // A dead utility with a knowable value is answered by the nearest tokens by value, not by spelling.
  for (const finding of findings) {
    if (finding.rule !== 'existence/dead-class' || finding.title.includes('nothing imports')) continue;
    const near = valueSuggestions(finding.declaration.value, record.decisions, record.theme);
    if (!near) continue;
    // a value of the theme answers it: a utility meant to style, not a leftover marker
    if (finding.leftover) { delete finding.leftover; finding.severity = 'error'; finding.because = finding.why = 'The style it was meant to apply is missing, and nothing warns you.'; finding.title = `\`${finding.declaration.value}\` does nothing: no CSS is generated for it`; }
    // nothing in the theme does this job close to this value: say so, and offer no spelling answers of another job
    if (!near.length) {
      finding.action = finding.fix = 'No token in your theme does this job at this value. Pick one with the design owner, or add one to the theme.';
      delete finding.choices;
      continue;
    }
    finding.action = finding.fix = near.offJob
      // broken today: the colour meant, from a token kept for another job, beats a class that paints nothing
      ? `No token in your theme is meant for ${near.placeJob} in this colour. The only one that matches is meant for ${near.offJob} (\`${near[0]}\`), so add a token for ${near.placeJob} to the theme.`
      : `Did you mean ${near.map(name => `\`${name}\``).join(' or ')}?`;
    // the choices the overlay and agents take are the ones the words name, not the spelling answers they replace
    const variants = splitVariants(finding.declaration.value).variants, site = finding.sites[0]!;
    // each choice says the value it paints, so two token names can be told apart without opening the theme
    const said = (name: string) => {
      const body = name.slice(variants.length).replace(/^!/, '').replace(/\/[^/]*$/, ''), rest = body.slice(body.indexOf('-') + 1);
      const token = record.decisions.find(item => item.name === `--color-${rest}` || item.name === `--spacing-${rest}`);
      if (!token) return 'A class Tailwind generates.';
      const value = token.value.trim(), resolved = token.resolved?.trim();
      return `${token.name} is ${resolved && resolved !== value ? `${value} (${resolved})` : value}${token.why ? `: ${token.why}` : ''}.`;
    };
    // a token kept for another job is named in the words but never offered as a choice: taking it would fail plumber's
    // own token-job check on the next run, and agents and apply-all take choices, not caveats (neon, turn 24)
    if (near.offJob) { delete finding.choices; continue; }
    finding.choices = near.map(name => ({ family: 'existence' as Decision['family'], name, value: name, refs: [], origin: 'project', tier: 'semantic', why: said(name), source: { file: site.file, line: site.line }, use: { class: name.slice(variants.length).replace(/^!/, ''), css: '' } }));
  }
  const decisionsMs = performance.now() - decisionsStart;
  const provenanceStart = performance.now();
  profileProgress('phase:provenance', { declarations: declarations.length });
  const defined = new Set([...record.defined, ...collected.styles.definedVariables, ...ownedVariables,
    ...[...sites.flatMap(site => site.declarations), ...css.declarations, ...collected.styles.declarations].filter(d => d.prop.startsWith('--')).map(d => d.prop)]);
  for (const sheet of collected.styles.stylesheets) for (const match of cssCode(sheet.css).matchAll(/@property\s+(--[\w-]+)/g)) defined.add(match[1]!);
  for (const candidate of lowered.candidates.values()) for (const match of cssCode(candidate.css ?? '').matchAll(/(?:@property\s+|[;{]\s*)(--tw-[\w-]+)(?=\s*[:{])/g)) defined.add(match[1]!);
  const variablesStart = performance.now();
  profileProgress('rule:existence/dead-var');
  // a variable defined in a file the working set hasn't read would look undefined: said once the whole app is read
  if (!focus) findings.push(...await judge('deadVariables', [declarations, defined, record.theme], () => deadVariables(declarations, defined, record.theme)));
  // one class name styled for two different things by a global stylesheet and a page's own (round 8)
  if (!focus) findings.push(...await judge('classCollisions', [css.declarations, existenceSites, graph], () => classCollisions(root, css.declarations, existenceSites, graph)));
  // a Tailwind 4 utility a plain rule outside any layer beats on the same element (round 8)
  if (!focus && judging) findings.push(...await judge('beatenUtilities', [css.declarations, sites, graph, project.tailwind.version], () => beatenUtilities(root, css.declarations, sites, graph, project.tailwind.version)));
  profileDuration('rule:existence/dead-var', performance.now() - variablesStart);
  profileProgress('rule:provenance');
  // the files that count as the project's own when a value reads a definition: all of them, also when one file is judged
  const projectFiles = runtime?.projectFiles?.() ?? sourceFiles;
  const judged = await judge('provenance', [declarations, record, config.value, projectFiles, options.verbose], () => provenance(declarations, record, config.value, projectFiles, options.verbose));
  findings.push(...judged.findings);
  const deadStart = performance.now();
  profileProgress('rule:dead');
  await pause();
  const dead = input || !judging ? undefined : await judge('deadDecisions', [declarations, record, config.value, judged.usedNumericSpacing, scoped], () => deadDecisions(root, declarations, record, config.value, judged.usedNumericSpacing, runtime?.pause, scoped, project.tailwind));
  if (dead) findings.push(...dead.findings);
  profileDuration('rule:dead', performance.now() - deadStart);
  const provenanceMs = performance.now() - provenanceStart;
  await pause();
  const ownershipStart = performance.now();
  profileProgress('phase:components');
  const components = previousComponents ?? sync('components', [root, scoped, config.value, input], () => discoverComponents(root,
    scoped.filter(file => input?.file !== file || input.lang === 'tsx'), config.value,
    input?.lang === 'tsx' ? new Map([[input.file, input.text]]) : undefined, !!options.suggestImitation, programs, !!input || !!runtime));
  programs?.clear();
  profileDuration('phase:components', performance.now() - ownershipStart + componentCacheMs);
  const ownershipJudgeStart = performance.now();
  profileProgress('rule:ownership');
  // the class lookup goes in with the inputs, so the session's file-by-file judge reads the same props as this one
  const propsOf = (token: string) => lowered.candidates.get(token)?.declarations ?? [];
  const owned = await judge('ownership', [declarations, components, config.value, lowered.candidates, propsOf], () => judgeOwnership(declarations, components, config.value, propsOf));
  profileDuration('rule:ownership', performance.now() - ownershipJudgeStart);
  findings.push(...owned.findings);
  const ownershipMs = performance.now() - ownershipStart + componentCacheMs;
  const habitsStart = performance.now();
  profileProgress('phase:habits');
  const contexts = new Map<Declaration, string>();
  const elementFacts = new Map<string, NonNullable<ClassSite['element']>>();
  const managedFocus = new Set<Declaration>();
  // A ring drawn for an element by a rule elsewhere: `.card:has(.card-link:focus-visible) { outline: … }`, or
  // Tailwind's `has-[.mu-card-link:focus-visible]:focus-ring` on the card. The link that removes its own outline is
  // then covered, whichever file or component puts the two together (MetalUI entry 28). Only a class the rule names
  // counts: a bare `:has(:focus-visible)` or `:focus-within` would need the page's ancestry, which the source can't give.
  const focusProxies = new Set<string>();
  for (const declaration of declarations) {
    if (!/^(?:outline|box-shadow|border|--tw-ring|--tw-shadow)/.test(declaration.prop)) continue;
    for (const condition of declaration.when) if (condition.kind === 'selector' && condition.text.includes(':has(')) {
      for (const has of condition.text.matchAll(/:has\(((?:[^()]|\([^()]*\))*)\)/g)) {
        for (const compound of has[1]!.split(/[\s>+~,]+/)) {
          if (!/:focus(?:-visible|-within)?(?![\w-])/.test(compound)) continue;
          for (const name of compound.matchAll(/\.((?:\\.|[\w-])+)/g)) focusProxies.add(name[1]!.replace(/\\(.)/g, '$1'));
        }
      }
    }
  }
  const contextTokens = new Map<string, string[]>();
  if (focusProxies.size) for (const site of sites) if (site.context) {
    const tokens = contextTokens.get(site.context) ?? []; tokens.push(site.token); contextTokens.set(site.context, tokens);
  }
  // an ancestor's focus variant (`focus-within:focus-ring-flush` on a field's wrapper) covers the input inside it when,
  // compiled, it draws an outline, ring, shadow or border
  const focusDrawers = new Map<string, boolean>();
  const drawsFocus = (token: string): boolean => {
    let known = focusDrawers.get(token);
    if (known === undefined) {
      known = false;
      for (const site of sites) if (site.token === token) {
        known = site.declarations.some(declaration => /^(?:outline|box-shadow|border|--tw-ring|--tw-shadow)/.test(declaration.prop) && !/^(?:none|0|0px)$/.test(declaration.value.trim()));
        break;
      }
      focusDrawers.set(token, known);
    }
    return known;
  };
  for (const [i, site] of sites.entries()) {
    if (i % 4096 === 0) await pause();
    if (site.context) for (const declaration of site.declarations) contexts.set(declaration, site.context);
    if (site.context && site.element) elementFacts.set(site.context, site.element);
    if (site.managedFocus || site.context && contextTokens.get(site.context)?.some(token => focusProxies.has(token)) || site.focusAncestors?.some(drawsFocus)) for (const declaration of site.declarations) managedFocus.add(declaration);
  }
  const classContexts = new Map(contexts);
  for (const [i, inline] of collected.styles.sites.entries()) {
    if (i % 4096 === 0) await pause();
    for (const declaration of inline.declarations) contexts.set(declaration, `${inline.site.file}:${inline.site.line}:${inline.site.column}`);
  }
  const habits = await judge('habits', [declarations, config.value.habits ?? [], contexts, lowered.hoverVariants, options.listHabits, managedFocus, config.value.craft, config.value.craftLayers], () => judgeHabits(declarations, config.value.habits ?? [], contexts, lowered.hoverVariants, options.listHabits, managedFocus, habitOverrides(config.value)));
  findings.push(...habits.findings);
  // a token used for the wrong job: a border colour on words, a fill and words that don't belong together, one
  // component's private token read elsewhere (docs/briefs/token-jobs.md §4); read before the inline contexts below join
  const beatenAt = new Set(findings.filter(f => f.rule === 'cascade/utility-beaten').flatMap(f => f.sites.map(site => `${site.file}:${site.line}:${site.column}`)));
  if (judging) findings.push(...judgeTokenJobs(declarations, [...new Set([...record.decisions, ...record.inventory ?? []])], classContexts, elementFacts, beatenAt));
  if (judging && (options.listHabits || config.value.habits?.includes('real-quotes'))) {
    const quoted = await realQuotes([...sourceFiles], input ? new Map([[input.file, input.text]]) : undefined);
    findings.push(...quoted);
    const summary = habits.summaries.find(h => h.id === 'real-quotes');
    if (summary && summary.breaks !== null) summary.breaks = quoted.length;
  }
  // packs that read source (docs/briefs/rule-packs.md): security first. Not judged for a CSS snippet being tried.
  if (judging && (!input || input.lang === 'tsx')) findings.push(...await judgeSource([...sourceFiles], activeSourceRules(config.value), input ? new Map([[input.file, input.text]]) : undefined));
  const habitsMs = performance.now() - habitsStart;
  const imitationStart = performance.now();
  if (judging) findings.push(...await judge('imitation', [components, collected.sites, declarations, config.value], () => judgeImitation(components, collected.sites, declarations, config.value)));
  profileDuration('rule:imitation', performance.now() - imitationStart);
  const origins: Report['coverage']['declarations'] = { class: 0, arbitrary: 0, stylesheet: 0, apply: 0, inline: 0, 'custom-property': 0, keyframes: 0 };
  for (const declaration of declarations) origins[declaration.origin]++;
  const stylesheetCounts: Report['coverage']['stylesheets'] = { entry: 0, import: 0, reference: 0, 'side-effect': 0, module: 0, source: 0, 'jsx-style': 0 };
  const stylesheets: Report['stylesheets'] = [...graph.files.values()].map(sheet => ({ file: sheet.file, sourceOrigin: sheet.sourceOrigin, ...(sheet.package ? { package: sheet.package } : {}), reached: sheet.reached }));
  for (const sheet of collected.styles.stylesheets) stylesheets.push({ file: sheet.source.file, sourceOrigin: 'project', reached: [{ kind: 'jsx-style' }] });
  for (const sheet of stylesheets) for (const kind of new Set(sheet.reached.map(reach => reach.kind))) stylesheetCounts[kind]++;
  await pause();
  // a compile note points at the first place its class is written
  const firstSite = new Map<string, ClassSite>();
  if (lowered.diagnostics.length) for (const site of collected.sites) if (!firstSite.has(site.token)) firstSite.set(site.token, site);
  await pause();
  const report: Report = {
    tokenJobs: { known: jobReading.known, unknown: jobReading.unknown, notes: jobReading.notes },
    ...(judged.coverage.type.total && record.decisions.some(d => d.family === 'type' && d.origin !== 'framework') &&
      !record.decisions.some(d => d.family === 'type' && d.refs.some(ref => ref.startsWith('utility:type-'))) ? {
        configHints: { type: "Type roles aren't configured; type values are checked individually. Review decisions.type.from for your type tokens (for example, 'theme:--text-*')." },
      } : {}),
    schemaVersion: 1,
    tool,
    root,
    config: { path: config.path, inferred: config.path === null },
    tailwind: project.tailwind,
    files: project.files,
    findings: [...findings, ...uniqueDiagnostics([project.diagnostics, collected.diagnostics, modules.diagnostics, css.diagnostics, components.diagnostics,
      lowered.diagnostics.map(finding => {
        const site = firstSite.get(finding.declaration.value);
        return site ? { ...finding, sites: [location(site)], declaration: { ...finding.declaration, site: location(site) } } : finding;
      })])],
    habits: habits.summaries,
    presets: config.presets ?? [],
    decisions: record.decisions,
    ...(record.numericSpacing ? { numericSpacing: record.numericSpacing } : {}),
    ...(record.spacingBase ? { spacingBase: record.spacingBase } : {}),
    decisionInventory: record.inventory ?? [],
    ...(dead ? { deadDecisions: dead.counts } : {}),
    declarations,
    stylesheets,
    moduleGraph: modules.counts,
    notes: [...modules.notes, ...css.notes, ...[...lowered.candidates].flatMap(([token, result]) => result.notes.map(note => `${token}: ${note}`))],
    coverage: { ...judged.coverage, ownership: owned.coverage, existence: { total: collected.sites.filter(site => !site.opaque).length,
      deadVars: findings.filter(f => f.rule === 'existence/dead-var').reduce((n,f) => n + f.sites.length, 0),
      dead: findings.filter(finding => finding.rule === 'existence/dead-class').reduce((count, finding) => count + finding.sites.length, 0) }, declarations: origins, stylesheets: stylesheetCounts,
      inline: { sites: collected.styles.sites.length, literalSites: collected.styles.sites.filter(site => site.literal).length,
        opaque: inlineDeclarations.filter(declaration => declaration.opaque).length,
        fullyOpaque: inlineDeclarations.filter(declaration => declaration.prop === '*' && declaration.opaque).length,
        spreads: inlineDeclarations.filter(declaration => declaration.opaque === 'spread').length } },
    classes: { unique: unique.length, opaque: collected.opaque },
    timing: { totalMs: performance.now() - start, phases: { discover, parse: collected.parseMs, collect: collected.collectMs, load: lowered.loadMs, compile: lowered.compileMs, stylesheets: stylesheetsMs, inline: collected.inlineMs, decisions: decisionsMs, provenance: provenanceMs, habits: habitsMs, ownership: ownershipMs }, cacheHits: lowered.cacheHits, cacheMisses: lowered.cacheMisses },
  };
  if (options.suggestImitation) report.imitationSuggestions = await suggestImitation(components, collected.sites, report, config.value);
  // Read everything, judge only what is yours: a linked package with a React Plumber config of its own (a design system
  // beside its docs site) is judged there, with its own ledger. It is still read in full above (its tokens, classes and
  // components resolve as before); only its places leave this report. A package with no config (a Turbo
  // `packages/ui`) has no other judge, so its places stay.
  const elsewhere = await judgedElsewhereFolders(root);
  let elsewhereDropped = 0;
  if (elsewhere.length) {
    const theirs = (file: string) => elsewhere.some(folder => containsPath(folder, file));
    const { findings: kept, dropped } = withoutPlaces(report.findings, theirs);
    report.findings = kept;
    if (dropped) report.notes.push(...elsewhere.map(folder => `${relative(root, folder) || '.'} has its own React Plumber config, so its places are judged there, not here (${dropped} left out).`));
    elsewhereDropped = dropped;
  }
  // `exclude`: read above, never judged. Places inside an excluded folder leave the report; definitions there (a
  // token's declaration) stay, since the rest of the app reads them.
  const left = excludedBy(root, config.value);
  if (left) {
    const { findings: kept, dropped } = withoutPlaces(report.findings, file => !!file && left(file));
    report.findings = kept;
    if (dropped) report.notes.push(`${dropped} places in folders exclude leaves out were not judged; what they use and set still counts.`);
  }
  if (elsewhere.length || left) {
    // the dead counts are of places judged here, as the findings now are
    const placesOf = (rule: string) => report.findings.filter(finding => finding.rule === rule).reduce((n, finding) => n + finding.sites.length, 0);
    report.coverage.existence = { ...report.coverage.existence, dead: placesOf('existence/dead-class'), deadVars: placesOf('existence/dead-var') };
  }
  // What wasn't judged, counted apart from debt and never as findings to fix: values computed at runtime, class names
  // built at runtime, variables only code sets, and places another config judges (12a, 17; layer 3).
  report.coverage.unjudged = {
    runtime: report.findings.filter(finding => finding.rule === 'provenance/opaque-inline').reduce((n, finding) => n + finding.sites.length, 0),
    dynamicClasses: collected.opaque,
    unreadVariables: (['spacing', 'color', 'radius', 'type', 'motion', 'elevation', 'z'] as const).reduce((n, family) => n + (report.coverage[family]?.unread ?? 0), 0),
    elsewhere: elsewhereDropped,
  };
  if (!input) report.shape = shapeNotes(report, config.value, files);
  report.timing.totalMs = performance.now() - start;
  for (const [phase, duration] of Object.entries(report.timing.phases)) profileDuration(`phase:${phase}`, duration);
  const messagesStart = performance.now();
  finishMessages(report);
  profileDuration('phase:messages', performance.now() - messagesStart);
  return { report, sites };
}

export interface ExplainedClassSite extends ClassSite { declarations: import('./report.js').Declaration[]; notes: string[] }
export async function check(options: CheckOptions = {}): Promise<Report> {
  profileProgress('phase:config');
  const start = performance.now(), cache = await CheckCache.create(options);
  if (cache && await cache.hit()) {
    profileProgress('phase:config', { cached: true });
    const report = await cache.report();
    report.timing = { ...report.timing, totalMs: performance.now() - start, phases: Object.fromEntries(Object.keys(report.timing.phases).map(name => [name, 0])) as Report['timing']['phases'], cacheHits: report.classes.unique, cacheMisses: 0 };
    report.moduleGraph = { ...report.moduleGraph, cacheHits: report.moduleGraph.followed, cacheMisses: 0, parseMs: 0, totalMs: 0 };
    report.causes = causesOf(report);
    return report;
  }
  const before = await cache?.snapshot();
  const { report } = await analyze(options);
  profileProgress('phase:ledger');
  const result = options.ledger === false ? report : finishMessages(await applyLedger(report, options));
  result.causes = causesOf(result);
  if (cache && before) await cache.save(result, before);
  return result;
}
/** Judge stdin as an in-memory source; bypass ledger allowances and whole-project dead checks. */
export async function trySnippet(text: string, options: TryOptions = {}): Promise<Report> {
  const { report } = await analyze({ ...options, ledger: false }, { text, ...options });
  report.notes.push('Dead decisions skipped: try judges a snippet, not whole-project usage. Ledger allowances are not applied.');
  return report;
}
export async function explain(file: string, options: CheckOptions = {}): Promise<{ root: string; file: string; sites: ExplainedClassSite[]; declarations: Declaration[]; opaque: number; status?: 'not checked'; message?: string }> {
  const { report, sites } = await analyze(options);
  const absolute = resolve(report.root, file);
  const config = await loadConfig(report.root, options.config);
  if (!(await projectSourceFiles(report.root, config.value)).includes(absolute)) return { root: report.root, file: absolute, sites: [], declarations: [], opaque: 0,
    status: 'not checked', message: `Written in ${relative(report.root, absolute).replaceAll('\\', '/')}, outside this project's source. Add it to \`source\` to check it.` };
  return { root: report.root, file: absolute, sites: sites.filter(site => site.file === absolute), declarations: report.declarations.filter(declaration => declaration.site.file === absolute), opaque: report.classes.opaque };
}

export { sarif } from './surfaces/sarif.js';
export { githubSummary, renderSummary, githubCommands } from './surfaces/github.js';
export type { SummarySection } from './surfaces/github.js';
export { changedLines } from './surfaces/changed-lines.js';
export type { LineScope } from './surfaces/changed-lines.js';
export { formatAgent } from './surfaces/agent.js';
export type { StructuredEdit } from './surfaces/edits.js';
export { agentDocs } from './surfaces/docs.js';

export { causesOf } from './causes.js';
export type { Cause, CausePlace, CauseFix, CauseSuggestion } from './causes.js';
export { Session, createSession } from './session/index.js';
export type { SessionOptions, SiteResult, EditsResult, ClassesResult, ApplyOptions, ApplyTextOptions, ApplyResult, TextRun, TextResult } from './session/index.js';
export { serve, serveStdio, createHandler, createWebHandler } from './session/server.js';
export type { HandlerOptions, WebHandlerOptions, ServeInfo } from './session/server.js';

/** A report's findings without the places `out` names: each finding's sites, the declarations behind them (which the
 *  ledger keys are read from) and its per-place edits. A finding left with no places goes. */
function withoutPlaces(findings: Finding[], out: (file: string) => boolean): { findings: Finding[]; dropped: number } {
  let dropped = 0;
  const kept = findings.flatMap(finding => {
    const sites = finding.sites.filter(site => !out(site.file));
    dropped += finding.sites.length - sites.length;
    if (sites.length === finding.sites.length) return [finding];
    if (!sites.length) return [];
    const occurrences = finding.occurrences?.filter(declaration => !out(declaration.site.file));
    const edits = finding.edits?.filter(edit => !out(edit.site.file));
    const declaration = out(finding.declaration.site.file) ? occurrences?.[0] ?? { ...finding.declaration, site: sites[0]! } : finding.declaration;
    return [{ ...finding, sites, declaration, ...(occurrences ? { occurrences } : {}), ...(edits ? { edits } : {}) }];
  });
  return { findings: kept, dropped };
}
