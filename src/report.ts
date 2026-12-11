import { relative } from 'node:path';
import { readFileSync } from 'node:fs';
import { count, plural } from './messages.js';
import { findingContext, findingLines, renderFindingLines } from './cli-findings.js';
import { table, wrap } from './cli-table.js';
import { brokenFinding } from './ledger/keys.js';

export const tool = {
  name: 'react-plumber' as const,
  version: (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version,
};

export type Family = 'spacing' | 'color' | 'radius' | 'type' | 'motion' | 'elevation' | 'size' | 'z' | 'opacity';
export type Origin = 'project' | 'framework' | 'inferred';
export type Tier = 'primitive' | 'semantic';

export interface Site {
  file: string;
  line: number;
  column: number;
  text: string;
  /** Stable enclosing function/component or resolved stylesheet selector. */
  anchor?: string;
  /** Whether this authored site belongs to the requested Git file scope. */
  inScope?: boolean;
  /** Authored-site identity and acceptance, independent of report grouping. */
  ledger?: { key: string; status: 'new' | 'debt' | 'exception'; why?: string; /** on a line unchanged since the ledger was last written (LedgerSummary.before) */ before?: true };
  /** A class read through a variable: where its literal is written, which is where it can be edited. */
  defined?: { file: string; line: number; column: number };
  /** The tokens that hold this place's whole value in every theme: the only ones a fix may write without asking. */
  holds?: string[];
}

export interface Condition {
  /** `state`: a component library's state the declaration applies in (`checked`, `open`, `orientation=horizontal`), beside the selector or branch that carries it. */
  kind: 'media' | 'pseudo' | 'selector' | 'container' | 'supports' | 'branch' | 'layer' | 'state';
  text: string;
}

export interface Declaration {
  prop: string;
  value: string;
  resolved?: string;
  refs: string[];
  when: Condition[];
  site: Site;
  owner: { kind: 'element' | 'component'; name: string };
  origin: 'class' | 'arbitrary' | 'stylesheet' | 'apply' | 'inline' | 'custom-property' | 'keyframes';
  sourceOrigin?: 'project' | 'framework';
  /** Class candidate supplied a value; false for compiler-defined utilities. */
  authoredValue?: boolean;
  /** Box-shadow with Tailwind ring-layer references preserved for elevation. */
  elevationValue?: string;
  /** Theme keys selected by the compiler before it inlines their values. */
  decisionRefs?: string[];
  /** Authored CSS before compiler-generated compatibility fallbacks. */
  authoredCss?: string;
  package?: string;
  /** The library whose runtime variable this whole value is (`var(--anchor-width)`): its decision, not judged; reading it is never a dead variable. */
  owned?: string;
  opaque?: 'dynamic-value' | 'dynamic-class' | 'spread';
  /** A runtime value read symbolically: a token scaled or offset at runtime, or a constant step times a runtime number. */
  dynamic?: { kind: 'reference' | 'step'; by: string };
}

export interface Decision {
  exported?: boolean;
  /** Inline theme aliases resolve against :root; retain known mode values too. */
  resolvedModes?: { dark?: string };
  /** Defined again under another selector or condition (a theme, `.dark`, a media query) with another value. */
  varies?: boolean;
  resolved?: string;
  family: Family;
  name: string;
  value: string;
  refs: string[];
  origin: Origin;
  tier: Tier;
  why: string;
  /** How React Plumber read this token as its family: its name's prefix, or what its value, uses and name said. */
  reading?: string;
  /** Shared recipe/group description, never displayed as this token's reason. */
  groupWhy?: string;
  source: { file: string; line: number };
  /** What to write instead at a finding's sites: the utility for class sites, the declaration for stylesheet and inline sites. */
  use?: { class?: string; css: string };
  /** What the token is for (docs/briefs/token-jobs.md): words, a fill, an edge, any of them; read from what was
   * declared, its name and what the code does with it. Absent when not known. Never part of the ledger's record. */
  job?: TokenJob;
  /** The role word for a colour (token-spec §3.2): ground, surface, sunken, fg, muted, faint, on-accent, line, … */
  role?: string;
  /** The token this one is paired with: a fill and the words written on it. */
  pair?: TokenPair;
  /** A component's private token: offered and read only in that component's files. */
  scope?: TokenScope;
  /** the component the token is named after (`--color-cue-chip-ink` is Cue's), sure or not that only it reads it:
   * never offered to another component's places, never counted in the app's scales */
  namedFor?: string;
  /** other components' files that read a `namedFor` token: it is offered there too, and nowhere else */
  sharedWith?: string[];
  /** Spacing and z: a step on the shared scale, a page measure, or one component's part. */
  layer?: 'scale' | 'layout' | 'component';
}

export type JobConfidence = 'declared' | 'strong' | 'weak';
export interface TokenJob { jobs: string[]; confidence: JobConfidence; why: string; byName?: string }
export interface TokenPair { target: string; direction: 'foreground-of' | 'background-of'; exclusivity: 'strict' | 'default'; confidence: JobConfidence; why: string }
export interface TokenScope { owner: string; confidence: JobConfidence; why: string }

export interface Finding {
  title: string;
  because: string;
  action?: string;
  /** Where the rule is read about (craft findings only): the rules reference's entry for it. */
  docs?: string;
  /** A page check's fix that plumber writes itself (craft findings only): the classes the element loses and gains,
   * taken with `plumber fix <key>` the way the fix bar takes it. */
  apply?: { key: string; from: string; to: string; why?: string; at?: { file: string; line: number; column: number };
    /** the backgrounds behind the element as it was judged (its own first), joined by `|` */
    surface?: string;
    /** the other places the same fix is written, each with its own classes: one apply, one undo */
    more?: { file: string; line: number; column: number; from: string; to: string; chain?: { file: string; line: number; column: number }[] }[] };
  /** A page check's finding: the routes it was seen on, in the order they were read. */
  routes?: string[];
  /** A class fix the page check has for this element but that plumber's writer would refuse, with the writer's reason. */
  held?: { from: string; to: string; why: string };
  accept: string;
  /** Suggestible tokens only; decisions also retains non-choice metadata. */
  choices?: Decision[];
  /** Per-site instructions, with a token name when they belong to a choice. */
  edits?: { site: Site; text: string; token?: string }[];
  key: string;
  rule: string;
  family: string;
  severity: 'info' | 'warn' | 'error';
  sites: Site[];
  declaration: Declaration;
  decisions: Decision[];
  why: string;
  fix: string;
  /** A class name no CSS, script or test selects and that was never a utility (`is-flat`, `bw-light`): a leftover
   * marker to tidy, never a broken style. Kept on the finding so the ledger's info level can't hide the difference. */
  leftover?: true;
  /** Nondecision custom property owning this value; distinct consumer sites. */
  variable?: { name: string; useCount: number };
  /** A Tailwind default the class uses: the theme variable and its value. Written into the project theme as is, it becomes the project's own, with no source edit. `paired`: a text size's line-height variable, written beside it. */
  adopt?: { name: string; value: string; paired?: { name: string; value: string } };
  /** An off-scale value with no close token: the theme namespace under which `<namespace>-<name>: <value>` makes `<utility>-<name>` a class, the utility as written at the site, and the authored value. */
  newToken?: { namespace: string; utility: string; value: string };
  /** Exact declarations behind grouped sites, for generic ledger consumers. */
  occurrences?: Declaration[];
  status?: 'new' | 'debt' | 'exception' | 'out-of-scope';
  ledgerKeys?: string[];
  component?: import('./ownership/components.js').ComponentIdentity;
}

export interface FileCounts {
  tsx: number;
  jsx: number;
  css: number;
  other: number;
}

export interface FamilyCoverage {
  fromDecisions: number;
  total: number;
  findings: number;
  debt: number;
  exceptions: number;
  /** values reading a variable with no value in the CSS: out of total, counted in coverage.unjudged */
  unread?: number;
}

export type JudgedFamily = Exclude<Family, 'size' | 'opacity'>;
/** Places React Plumber read and could not judge. Kept apart from debt: never a finding to fix, never hidden either. */
export interface Unjudged {
  /** inline style values computed at runtime (provenance/opaque-inline places) */
  runtime: number;
  /** class names built at runtime, so they can't be looked up */
  dynamicClasses: number;
  /** values that read a variable with no value in the CSS (set by code at runtime, or never set) */
  unreadVariables: number;
  /** places in a package with its own React Plumber config, judged there */
  elsewhere: number;
}
export type ProvenanceCoverage = Record<JudgedFamily, Pick<FamilyCoverage, 'fromDecisions' | 'total' | 'findings' | 'unread'>>;

export interface Report {
  presets?: import('./presets/index.js').PresetSummary[];
  schemaVersion: 1;
  tool: { name: 'react-plumber'; version: string };
  root: string;
  config: { path: string | null; inferred: boolean };
  /** Configuration context, without suppressing the family's real findings. */
  configHints?: Partial<Record<Family, string>>;
  tailwind: { entry: string | null; version: string | null };
  files: FileCounts;
  findings: Finding[];
  /** The findings grouped by what the author meant, across rules (src/causes.ts). Set where a report is delivered. */
  causes?: import('./causes.js').Cause[];
  /** How many colour tokens' jobs plumber knows, the ones it doesn't, and tokens whose name and use disagree. */
  tokenJobs?: { known: number; unknown: string[]; notes: { name: string; message: string }[] };
  habits?: import('./habits/index.js').HabitSummary[];
  decisions: Decision[];
  /** Numeric spacing is a base, not a named token; replaced bases do not govern values. */
  numericSpacing?: import('./decisions/spacing.js').NumericSpacing;
  /** A `--spacing` multiplier the numeric scale above declined (defined twice, or read through another variable): for the element editors only. */
  spacingBase?: import('./decisions/spacing.js').SpacingBase;
  notes: string[];
  /** Where the project is shaped differently from what its config says, with the lines that show it (src/shape/check.ts). Warn only. */
  shape?: import('./shape/check.js').ShapeNote[];
  /** Project theme decisions, including keys outside configured judging ladders. */
  decisionInventory?: Decision[];
  /** Whole-project reference reachability, grouped for summary consumers. */
  deadDecisions?: import('./rules/dead.js').DeadDecisionCounts;
  imitationSuggestions?: import('./imitation/index.js').ImitationSuggestion[];
  ledger?: import('./ledger/types.js').LedgerSummary;
  declarations: Declaration[];
  stylesheets: { file: string; sourceOrigin: 'project' | 'framework'; package?: string; reached: { kind: 'entry' | 'import' | 'reference' | 'side-effect' | 'module' | 'source' | 'jsx-style'; from?: string; specifier?: string }[] }[];
  moduleGraph: { modules: number; followed: number; cssFiles: number; cacheHits: number; cacheMisses: number; parseMs: number; totalMs: number };
  coverage: ProvenanceCoverage & { unjudged?: Unjudged; ownership?: import('./ownership/judge.js').OwnershipCoverage; existence: { total: number; dead: number; deadVars: number }; declarations: Record<Declaration['origin'], number>; stylesheets: Record<'entry' | 'import' | 'reference' | 'side-effect' | 'module' | 'source' | 'jsx-style', number>; inline: { sites: number; literalSites: number; opaque: number; fullyOpaque: number; spreads: number } };
  classes: { unique: number; opaque: number };
  timing: { totalMs: number; phases: { discover: number; parse: number; collect: number; load: number; compile: number; stylesheets: number; inline: number; decisions: number; provenance: number; habits?: number; ownership?: number }; cacheHits: number; cacheMisses: number };
}

// The text report is read by a person deciding what to change, so it leads with what is wrong and what to write
// instead, keeps each reason to the sentence that matters, and shows a few sites per finding. JSON keeps everything.
export function formatFinding(finding: Finding, path: (file: string) => string, verbose: boolean, repeated = true): string {
  return renderFindingLines(findingLines([finding]), path, verbose) + (repeated ? '\n\n' + findingContext([finding], path, verbose) : '');
}
const share = (part: number, total: number) => total ? ' (' + Math.round(part / total * 100) + '%)' : '';

/** The one definition of a setup gap: a family with values but no tokens to judge them against. `plumber` and doctor both count these.
 *  (Type roles are advice, not a gap: type values are still judged, one by one.) */
export function setupGapFamilies(report: Report): JudgedFamily[] {
  return [...new Set(report.findings.filter(finding => finding.rule === 'config/no-tokens').map(finding => finding.family))] as JudgedFamily[];
}

export function formatText(report: Report, verbose = false): string {
  const path = (file: string) => relative(report.root, file) || '.';
  const tailwind = report.tailwind.entry === null
    ? 'plain CSS'
    : `tailwind ${report.tailwind.version ?? 'not installed'}  theme ${path(report.tailwind.entry)}`;
  const { tsx, jsx, css, other } = report.files;
  const rank = { error: 0, warn: 1, info: 2 } as const;
  const runtime = report.findings.filter(finding => finding.rule === 'provenance/opaque-inline');
  const diagnostics = report.findings.filter(finding => finding.rule === 'config/unreadable');
  const choices = report.findings.filter(finding => finding.rule === 'config/tailwind-entry');
  const unused = report.findings.filter(finding => finding.rule.startsWith('dead/'));
  const unusedTokens = unused.reduce((n, f) => n + f.sites.length, 0);
  const runtimeStyles = runtime.reduce((n, f) => n + f.sites.length, 0);
  // With a ledger, the daily view is what is new; recorded debt and exceptions are one summary line (plumber check --debt lists them).
  const known = (finding: Finding) => finding.sites.length > 0 && finding.sites.every(site => site.ledger !== undefined && site.ledger.status !== 'new');
  const recorded = report.findings.filter(known);
  const quiet = (finding: Finding) => ['config/unreadable', 'config/tailwind-entry'].includes(finding.rule) || finding.rule === 'provenance/opaque-inline' || finding.rule.startsWith('dead/') || known(finding);
  const ordered = [...report.findings].filter(finding => verbose || !quiet(finding))
    .sort((a, b) => rank[a.severity] - rank[b.severity] || b.sites.length - a.sites.length || a.rule.localeCompare(b.rule));
  const byRule = new Map<string, number>();
  for (const finding of report.findings) byRule.set(finding.rule, (byRule.get(finding.rule) ?? 0) + 1);
  const { existence, inline } = report.coverage;
  const families = (['spacing', 'color', 'radius', 'type', 'motion', 'elevation', 'z'] as const)
    .map(family => [family, (report.coverage as unknown as Record<string, FamilyCoverage | undefined>)[family]] as const)
    .filter((entry): entry is readonly [typeof entry[0], FamilyCoverage] => entry[1] !== undefined && entry[1].total > 0);

  const summary = [
    ...(diagnostics.length && !verbose ? [`unreadable  ${count(diagnostics.length, 'item')} skipped (--verbose lists parser diagnostics)`] : []),
    ...(!verbose ? choices.map(finding => `entry       ${finding.title}; ${finding.because}`) : []),
    `classes     ${count(existence.total, 'class', 'classes')} read, ${existence.dead} ${plural(existence.dead, 'does', 'do')} nothing${existence.deadVars ? `, ${count(existence.deadVars, 'undefined variable')}` : ''}`,
    ...table(families.map(([family, c]) => [family, c.fromDecisions.toLocaleString('en-US') + ' of ' + c.total.toLocaleString('en-US') + ' use your tokens' + share(c.fromDecisions, c.total), c.findings.toLocaleString('en-US') + ' off']), [{ width: 9 }, { weight: 3 }, { weight: 1, align: 'right', ink: 'dim' }], { indent: 0 }),
    `inline      ${inline.literalSites} of ${count(inline.sites, 'style attribute')} ${plural(inline.literalSites, 'has', 'have')} literal values`,
    ...(unused.length && !verbose ? [`unused      ${unused.map(f => count(f.sites.length, `${f.family === 'color' ? 'colour' : f.family === 'elevation' ? 'shadow' : f.family} token`)).join(', ')} ${plural(unusedTokens, 'is', 'are')} never used in your source; if other apps use them, set decisions.<family>.exported`] : []),
    ...(recorded.length && !verbose ? [`known       ${count(recorded.length, 'finding')} at ${count(recorded.reduce((n, f) => n + f.sites.length, 0), 'site')} ${plural(recorded.length, 'is', 'are')} recorded in the ledger (--verbose lists ${plural(recorded.length, 'it', 'them')})`] : []),
    ...(runtime.length && !verbose ? [`runtime     ${count(runtimeStyles, 'style')} in ${count(runtime.length, 'file')} ${plural(runtimeStyles, 'is', 'are')} computed at runtime and can't be checked (--verbose lists ${plural(runtimeStyles, 'it', 'them')})`] : []),
    ...(report.coverage.unjudged && (report.coverage.unjudged.dynamicClasses || report.coverage.unjudged.unreadVariables || report.coverage.unjudged.elsewhere) ? [`not judged  ${[report.coverage.unjudged.dynamicClasses && count(report.coverage.unjudged.dynamicClasses, 'class name') + ' built at runtime', report.coverage.unjudged.unreadVariables && count(report.coverage.unjudged.unreadVariables, 'place') + ' reading a variable with no value in your CSS', report.coverage.unjudged.elsewhere && count(report.coverage.unjudged.elsewhere, 'place') + " judged by another package's config"].filter(Boolean).join(', ')}`] : []),
    ...(report.shape ?? []).map(note => `shape       ${note.title} ${note.fix}`),
  ];
  const kinds: [string, (rule: string, finding: Finding) => boolean][] = [
    ['values off your tokens', rule => rule.startsWith('provenance/') && rule !== 'provenance/opaque-inline'],
    ['habit breaks', rule => rule.startsWith('habits/')],
    ['broken styles', (_rule, finding) => brokenFinding(finding)],
    ['leftover class names', (rule, finding) => !!finding.leftover],
    ['tokens on the wrong job', rule => rule.startsWith('token-job/')],
    ['component overrides', rule => rule.startsWith('ownership/')],
    ['hand-built components', rule => rule.startsWith('imitation/')],
    ['setup gaps', rule => rule.startsWith('config/')],
    ['ledger and token changes', rule => rule.startsWith('ledger/') || rule.startsWith('decisions/')],
  ];
  const shownFindings = report.findings.filter(finding => verbose || !quiet(finding));
  const singular: Record<string, string> = { 'values off your tokens': 'value off your tokens', 'habit breaks': 'habit break', 'broken styles': 'broken style', 'leftover class names': 'leftover class name', 'tokens on the wrong job': 'token on the wrong job', 'component overrides': 'component override', 'hand-built components': 'hand-built component', 'setup gaps': 'setup gap', 'ledger and token changes': 'ledger or token change' };
  const rules = verbose
    ? [...byRule].sort((a, b) => b[1] - a[1]).map(([rule, n]) => `${rule} ${n}`).join(', ')
    : kinds.map(([name, match]) => [name, shownFindings.filter(finding => match(finding.rule, finding)).length] as const).filter(([, n]) => n).map(([name, n]) => `${n.toLocaleString('en-US')} ${n === 1 ? singular[name] ?? name : name}`).join(', ');
  const details = verbose ? formatVerboseDetails(report) : '';
  return wrap(`React Plumber ${report.tool.version}  ${report.root}  ${tailwind}\n` +
    `files ${tsx} tsx, ${jsx} jsx, ${css} css, ${other} other  ${report.timing.totalMs.toFixed(1)}ms\n\n` +
    `${renderFindingLines(findingLines(ordered), path, verbose) || (recorded.length ? 'no new findings' : 'no findings')}${ordered.length ? '\n\n' + findingContext(ordered, path, verbose) : ''}\n\n` +
    `${summary.join('\n')}\n` +
    `${shownFindings.length ? `${count(shownFindings.length, 'finding')}: ${rules}\n` : ''}` +
    details);
}

export function formatVerboseDetails(report: Report): string {
  const { inline } = report.coverage;
  return [
    `declarations ${Object.entries(report.coverage.declarations).map(([origin, n]) => `${n} ${origin}`).join(', ')}`,
    `stylesheets ${Object.entries(report.coverage.stylesheets).map(([reach, n]) => `${n} ${reach}`).join(', ')}`,
    `inline ${count(inline.opaque, 'opaque declaration')} (${inline.fullyOpaque} fully opaque)  classes ${report.classes.opaque} opaque`,
    `modules ${report.moduleGraph.followed} followed outside source globs, ${count(report.moduleGraph.cssFiles, 'CSS file')} reached  ${report.moduleGraph.totalMs.toFixed(1)}ms  cache ${count(report.moduleGraph.cacheHits, 'hit')}, ${count(report.moduleGraph.cacheMisses, 'miss', 'misses')}`,
    `timing ${Object.entries(report.timing.phases).map(([phase, ms]) => `${phase} ${ms.toFixed(1)}ms`).join(', ')}  cache ${count(report.timing.cacheHits, 'hit')}, ${count(report.timing.cacheMisses, 'miss', 'misses')}`,
    ...report.notes.map(note => `note: ${note}`),
  ].join('\n') + '\n';
}

/** A finding as a page draws it: without what only one opened finding needs. Its edits name every place the same
 * change could be made (hundreds, each with its file path) and are asked for on their own (`edits`); its ledger keys
 * are the ledger's. Measured 2026-11-13: the two were 98% of what a page was sent (docs/briefs/engine-scaling.md). */
export function drawn<F extends { edits?: unknown; ledgerKeys?: unknown }>(finding: F): Omit<F, 'edits' | 'ledgerKeys'> {
  const { edits: _edits, ledgerKeys: _keys, ...rest } = finding;
  return rest;
}
