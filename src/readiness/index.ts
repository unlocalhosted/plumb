import { createHash } from 'node:crypto';
import { onboardingPage } from '../flags.js';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { check } from '../index.js';
import { projectDecision } from '../decisions/availability.js';
import { setupGapFamilies } from '../report.js';
import type { Report, JudgedFamily } from '../report.js';
import { loadConfig } from '../config.js';
import { allConfigNames, statePath } from '../paths.js';
import { dataConfig } from '../data-config.js';
import { CheckCache } from '../check-cache.js';
import { defaultSource, discoverProject, projectSourceFiles } from '../project.js';
import { containsPath, sourceBoundary } from '../source-boundary.js';
import { tailwindSetupProblem, packageManager } from '../setup-messages.js';
import { describeDetected, projectFacts, publicFacts, supportSummary } from '../project-facts/index.js';
import type { PublicFacts } from '../project-facts/index.js';
import { readLedger } from '../ledger/store.js';
import { UsageError, userMessage } from '../errors.js';
import { diff, parse, walk } from '../adoption/overlay.js';
import { nodeName } from '../collect/source.js';
import { atomicWrite } from '../atomic-write.js';
import { addSourceGlobs, hostConfig, installedRefresh } from './config.js';
import { table, wrap } from '../cli-table.js';
import { count } from '../messages.js';
import { readState, describeState } from '../onboarding/state.js';
import { printed, runnable, runnerOf } from '../runner.js';

export type Capability = 'read' | 'remember' | 'fast' | 'locate' | 'preview' | 'write' | 'blueprint' | 'system';
export type Status = 'ok' | 'missing' | 'unknown';
export interface Evidence { file: string; line: number; text: string }
export type Fix = { kind: 'diff'; file: string; hash: string; diff: string; dirty: boolean } | { kind: 'step'; instruction: string; command: string };
export interface Requirement {
  id: string; capability: Capability; status: Status; title: string;
  evidence: Evidence[]; loses: string; fix: Fix | null;
  derived?: boolean; cause?: string;
}
export interface ReadinessReport {
  schemaVersion: 1;
  /** Whether the running host stamps JSX: true, false through the internal switch, absent when no host is running. */
  stamping?: boolean;
  /** The project facts (experimental for one release): the same object `plumber system --state --json` prints as `facts`. */
  project: PublicFacts;
  capabilities: { id: Capability; label: string; status: 'full' | 'degraded' | 'off' | 'unknown'; requirements: string[]; available?: boolean }[];
  requirements: Requirement[];
}
/** Trusted host observations only. HTTP input cannot set these facts. */
export interface Runtime {
  host: 'vite' | 'next-webpack' | 'next-turbopack';
  development: boolean;
  plugin: boolean;
  fastRefresh?: boolean;
  hmr?: boolean;
  polling?: boolean;
  watching?: boolean;
  /** Whether the host stamps JSX; false only through the internal switch (the static demo, the owner-stack tests). */
  stamping?: boolean;
}
export interface ReadinessOptions { root: string; config?: string; rootOverride?: boolean; runtime?: Runtime;
  /** What the overlay saw on the page: whether any element carries a source stamp. */
  observed?: { stamps?: boolean }; report?: () => Promise<Report>;
  /** The heavy reads (the project's setup, its source files, the report), shared by asks that see the same project: the
   * host's two asks of one page load differ only in what the page showed. */ memo?: Map<string, Promise<unknown>>;
  /** The files a running session already knows (its selected sources, and everything it has seen on disk), so the
   * project is not walked for them. */ known?: () => Promise<{ sources: string[]; inventory: string[] }>; /** Read the project's setup rows without analysing its styles (the rows that need the report say unknown). */ noReport?: boolean; sourceEvidence?: () => Promise<string[]> }
const labels: Record<Capability, string> = { read: 'Read', remember: 'Remember', fast: 'Fast', locate: 'Locate', preview: 'Preview', write: 'Write in place', blueprint: 'Blueprint', system: 'System panel' };
const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const status = (value: boolean | undefined): Status => value === undefined ? 'unknown' : value ? 'ok' : 'missing';
const step = (instruction: string, command: string): Fix => ({ kind: 'step', instruction, command });
function dirty(root: string, file: string): boolean {
  const git = spawnSync('git', ['-C', root, 'status', '--porcelain=v1', '--untracked-files=all', '--', file], { encoding: 'utf8' });
  // Without Git there is no clean baseline to prove; confirmation is required.
  if (git.status !== 0 || git.stdout.trim() !== '') return true;
  const tracked = spawnSync('git', ['-C', root, 'ls-files', '--error-unmatch', '--', file], { encoding: 'utf8' });
  return tracked.status !== 0;
}
async function ownConfig(root: string, file: string): Promise<void> {
  const own = await realpath(root), target = await realpath(file), path = relative(own, target);
  if (!/^(?:vite|next|plumb|plumber)\.config\.(?:ts|mts|js|mjs|cjs)$/.test(relative(root, file)) || path.startsWith('..') || isAbsolute(path) || target !== join(own, basename(file))) {
    throw new UsageError('Readiness fixes only write the project’s own config files; symlinks are refused.');
  }
  if (!(await stat(target)).isFile()) throw new UsageError('Readiness fix needs a regular config file.');
}

async function sourceChange(options: ReadinessOptions, config: string): Promise<{ before: string; after: string } | undefined> {
  const root = resolve(options.root), observed = await options.sourceEvidence?.() ?? [];
  if (!observed.length || observed.some(file => !containsPath(sourceBoundary(root), file))) return;
  // the same list readiness read for this project, when it shares its reads (memo)
  const loaded = await loadConfig(root, options.config), selected = new Set(await ((options.memo?.get('sources') as Promise<string[]> | undefined) ?? projectSourceFiles(root, loaded.value)));
  const missing = observed.filter(file => !selected.has(file));
  if (!missing.length) return;
  const globs = [...new Set(missing.map(file => {
    const parts = relative(root, file).replaceAll('\\', '/').split('/');
    if (parts.length === 1) return parts[0]!;
    const first = parts.findIndex(part => part !== '..');
    return parts.slice(0, Math.min(first + 1, parts.length - 1)).join('/') + '/**';
  }))];
  const before = await readFile(config, 'utf8'), after = addSourceGlobs(config, before, globs, defaultSource);
  if (!after || after === before) return;
  // Exclusions and symlinks may still prevent checking. Never offer a diff
  // which fails to include the evidence it promises to resolve.
  const proposed = await projectSourceFiles(root, { ...loaded.value, source: [...(loaded.value.source ?? defaultSource), ...globs] });
  if (missing.some(file => !proposed.includes(file))) return;
  return { before, after };
}

export async function readiness(options: ReadinessOptions): Promise<ReadinessReport> {
  const root = resolve(options.root), runtime = options.runtime, requirements: Requirement[] = [];
  const once = <T>(key: string, read: () => Promise<T>): Promise<T> => {
    if (!options.memo) return read();
    let kept = options.memo.get(key) as Promise<T> | undefined;
    if (!kept) { kept = read(); options.memo.set(key, kept); kept.catch(() => options.memo?.delete(key)); }
    return kept;
  };
  // PLUMBER_TIME=1: each stage's time on stderr (the dock asks this on every page load)
  let lapAt = performance.now(); const lap = (what: string) => { if (process.env.PLUMBER_TIME) { const now = performance.now(); process.stderr.write(`time readiness ${what} ${Math.round(now - lapAt)}\n`); lapAt = now; } };
  // the same words the overlay's setup list uses for each family
  const familyWords: Record<string, string> = { spacing: 'spacing', color: 'colours', radius: 'corner radii', type: 'text styles', motion: 'timings', elevation: 'shadows', z: 'layer order (z-index) steps' };
  const add = (id: string, capability: Capability, state: Status, title: string, evidence: Evidence[], loses: string, fix: Fix | null, derived: Pick<Requirement, 'derived' | 'cause'> = {}) => {
    requirements.push({ id, capability, status: state, title, evidence, loses, fix: state === 'ok' ? null : fix, ...derived });
  };
  const facts = await projectFacts(root, { ...(options.rootOverride ? { root } : {}), ...(runtime ? { observed: { host: runtime.host } } : {}) });
  lap('facts');
  const config = options.config ? resolve(root, options.config) : allConfigNames.map(file => join(root, file)).find(existsSync);
  let loaded: Awaited<ReturnType<typeof loadConfig>> | undefined, configError = '';
  try { loaded = await loadConfig(root, options.config); } catch (error) { configError = userMessage(error); }
  // the source list is read beside the project's setup, not after it: each walks the whole project (9-10 s on Twenty)
  // a session that can't say (it was busy past its limit, or it is gone) is not a reason to give no answer: walk instead
  const known = options.known ? once('known', () => options.known!().catch(() => undefined)) : undefined;
  const sourcesOf = (value: NonNullable<typeof loaded>['value']) => once('sources', async () => (await known)?.sources ?? projectSourceFiles(root, value));
  if (loaded && options.memo && !known) { const value = loaded.value; void sourcesOf(value).catch(() => {}); }
  lap('config');
  const configFile = config ? relative(root, config) : 'plumber.config.ts';
  let exportLine = 1, presetLine = 1;
  if (config) try {
    const source = await readFile(config, 'utf8'), ast = parse(config, source);
    const line = (offset: number) => source.slice(0, offset).split('\n').length;
    for (const item of ast.body) if (item.type === 'ExportDefaultDeclaration') exportLine = line(item.start);
    walk(ast, node => { if (node.type === 'Property' && nodeName(node.key) === 'presets') presetLine = line(node.start); });
  } catch {}
  const configEvidence = [{ file: configFile, line: exportLine, text: configError || (config ? 'React Plumber config' : 'No React Plumber config') }];
  let report: Report | undefined, readStatus: Status = 'unknown', analysisError = '', themeFile: string | undefined;
  try {
    if (loaded) {
      const value = loaded.value, project = await once('project', async () => discoverProject(root, value, (await known)?.inventory, (await known)?.sources)), problem = await tailwindSetupProblem(root, project.tailwind.entry, project.tailwind.version);
  lap('discover');
      readStatus = problem ? 'missing' : 'ok';
      add('read.styles', 'read', readStatus, problem?.split('\n')[0] ?? (project.tailwind.entry ? 'Tailwind 4 is ready' : 'Plain CSS is ready'),
        [{ file: project.tailwind.entry ? relative(root, project.tailwind.entry) : 'package.json', line: 1, text: project.tailwind.version ?? 'plain CSS' }],
        'Your values can’t be checked against the CSS your app uses.', step('Install the project’s dependencies, or upgrade Tailwind to version 4.', problem?.includes('upgrade') ? 'npx @tailwindcss/upgrade' : `${packageManager(root)} install`));
      themeFile = project.tailwind.entry ? relative(root, project.tailwind.entry) : undefined;
      if (readStatus === 'ok' && !options.noReport) report = await once('report', () => options.report ? options.report() : check({ root, ...(options.config ? { config: options.config } : {}) }));
    }
  } catch (error) { analysisError = userMessage(error); }
  lap('report');
  // One row per system plumb does not judge in full, with the evidence and the next step (the support model).
  const support = supportSummary(facts.styling.value, facts.libraries.value);
  for (const item of [...support.skipped, ...support.partial]) {
    add(`read.${facts.libraries.value?.includes(item) ? 'library' : 'styling'}.${item.id}`, 'read', item.support === 'partial' ? 'ok' : 'missing', `${item.support === 'partial' ? 'Partly judged' : 'Not judged'}: ${describeDetected(item)}`,
      item.evidence, `${item.skipped ?? item.label} ${item.support === 'partial' ? 'is' : 'are'} not checked.`, step(item.next ?? 'nothing to do; plumb skips it', 'plumber --status'));
  }
  if (!requirements.some(item => item.id === 'read.styles')) add('read.styles', 'read', 'unknown', 'Styles couldn’t be checked', configEvidence, 'Nothing can be checked.', step(`Fix the CSS entry and the errors in ${configFile}, then run plumber --status.`, 'plumber --status'));
  for (const family of ['spacing', 'color', 'radius', 'type', 'motion', 'elevation', 'z'] as JudgedFamily[]) {
    const token = report ? projectDecision(report, family) : undefined;
    // The same gaps `plumber` counts (setupGapFamilies): one definition, so the counts agree.
    const gap = report ? setupGapFamilies(report).includes(family) : false;
    const words = familyWords[family]!;
    // the evidence is the theme itself: the first token of the family, or the theme file with none in it
    const evidence = token ? [{ file: relative(root, token.source.file), line: token.source.line, text: token.name }]
      : report ? [{ file: themeFile ?? configFile, line: 1, text: `No ${words} in your theme` }] : configEvidence;
    add(`read.tokens.${family}`, 'read', report ? gap ? 'missing' : 'ok' : 'unknown',
      !report ? `${family} tokens couldn’t be checked` : gap ? `Add ${words} to your theme` : token ? `${family} tokens are ready` : `${family}: nothing to check`,
      // the command does what the step says: it builds the family's steps from the values the code uses and writes
      // them into the theme as a proposal (plumber --status only diagnoses)
      evidence, `Without them, ${words} can’t be checked against your theme.`, step(`Build ${words} from the values your code already uses and write them into your theme as a proposal, to keep, rename or delete. Or point decisions.${family}.from in ${configFile} at where they live.`, `plumber system --propose --family ${family} --write`));
  }
  let baseline: Status = 'unknown', ledgerText = 'The record of today’s problems couldn’t be read';
  try { const ledger = await readLedger(root); baseline = ledger.exists ? 'ok' : 'missing'; ledgerText = ledger.exists ? 'Today’s problems are recorded' : 'Start from today’s problems'; } catch (error) { ledgerText = userMessage(error); }
  lap('ledger');
  add('remember.baseline', 'remember', baseline, ledgerText, [{ file: relative(root, statePath(root, 'ledger.jsonl')), line: 1, text: baseline === 'ok' ? 'The record of today’s problems' : 'No record of today’s problems yet' }],
    'Every problem counts as new, so CI fails on all of them. Record today’s once you’ve looked them over, and only new ones fail.',
    baseline === 'unknown' ? step(`Fix ${relative(root, statePath(root, 'ledger.jsonl'))}, then run plumber --status.`, 'plumber --status') : config ? step('Look over today’s problems, then record them.', 'plumber ledger --record')
      // with no config, the page plumber opens records them along with the rules: one first step, the same everywhere
      : onboardingPage() ? step('Run this, answer four questions on the page it opens, and press Set it up: it records them with your rules. (plumber init asks the same in the terminal.)', 'plumber')
        : step('Run this and answer its questions: it writes your rules and records today’s problems with them.', 'plumber init'),
    // with no config, choosing your rules records today's problems too: one step in the list, not the same command
    // twice (U20, 2026-11-20)
    !config && baseline === 'missing' ? { derived: true, cause: 'fast.config' } : {});
  const plain = config ? await dataConfig(config) : undefined;
  let eligible = false, cacheUnknown = false;
  try { eligible = plain ? !!await CheckCache.create({ root, ...(config ? { config } : {}) }) : false; } catch { cacheUnknown = true; }
  lap('cache');
  // no config at all: the first step is choosing your rules, on the page plumber opens (the onboarding), not a speed-up
  add('fast.config', 'fast', configError || cacheUnknown ? 'unknown' : eligible ? 'ok' : 'missing', eligible ? 'Checks reuse the last result' : config ? 'Make checks faster' : 'Choose your rules', configEvidence,
    config ? 'Without a config file, every check starts from scratch.' : 'Without them, Plumber can’t tell a choice from a slip, and every check reads your app from scratch.',
    config ? step(plain ? 'Take executable presets and CSS plugins out of the config, or accept the slower checks.' : `Export plain data from ${configFile}: no imports, calls or functions.`, 'plumber --status')
      : onboardingPage() ? step('Run this, answer four questions on the page it opens, and press Set it up: your answers become your rules, and today’s problems are recorded with them. (plumber init asks the same in the terminal.)', 'plumber')
        : step('Run this and answer its questions about your spacing, colours, text and corners: your answers become your rules, and today’s problems are recorded with them.', 'plumber init'));

  let host: Awaited<ReturnType<typeof hostConfig>>;
  try { host = await hostConfig(root, facts.host.value); } catch { /* An unreadable host config is unknown. */ }
  lap('host');
  const hostFile = host ? relative(root, host.file) : 'package.json';
  // a place only where there is one: with no dev server config found, package.json:1 pointed at a file that holds none
  // of it (U21, 2026-11-20)
  const evidence = (key: string, text: string): Evidence[] => host ? [{ file: hostFile, line: host.source.slice(0, host.offsets[key] ?? 0).split('\n').length, text }] : [];
  const manual = (instruction: string) => step(`${instruction} Check ${host ? hostFile : 'your dev server config'}, then run plumber --status.`, 'plumber --status');
  const configFix = async (id: string, fallback: Fix): Promise<Fix> => {
    const after = host?.changes[id];
    if (!host || !after || after === host.source) return fallback;
    try { await ownConfig(root, host.file); } catch { return fallback; }
    return { kind: 'diff', file: hostFile, hash: hash(host.source), diff: diff({ file: host.file, before: host.source, after }, root), dirty: dirty(root, host.file) };
  };
  const declaredHost = facts.host.value?.id;
  const hostState: Status = runtime || host || declaredHost === 'vite' || declaredHost === 'next' ? 'ok' : declaredHost ? 'missing' : 'unknown';
  const hostEvidence = facts.host.evidence.length ? facts.host.evidence.map(item => ({ ...item, text: `${item.text}${facts.host.conflicts?.length ? `; also ${facts.host.conflicts.map(claim => claim.evidence[0]?.file ?? claim.detector).join(', ')}, ignored` : ''}` })) : evidence('plugin', 'No Vite or Next.js config found');
  // a package with no dev script and no dev server (a component library) has no page of its own: the app that uses it
  // is where it is seen (MetalUI 0.12.0-rc.6 and rc.7 reviews: "npm run dev" for a library with no dev script)
  const scripts = (() => { try { return (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }).scripts ?? {}; } catch { return null; } })();
  // (a library that builds with Vite has its config and the package, and still no page to run)
  const noPage = !runtime && scripts !== null && !scripts.dev && !scripts.start && !scripts.serve;
  add('locate.host', 'locate', hostState, runtime ? `${runtime.host} dev server is running` : noPage ? 'No page of its own: no dev script here' : host ? `${host.host} config found; the running app is checked in the browser` : declaredHost ? `${declaredHost} is in package.json` : 'No dev server found', hostEvidence,
    noPage ? 'Its components are seen on the pages of the app that uses them.' : 'Clicking an element may not find its place in your code.',
    noPage ? step('Check the pages of the app that uses this package, with its dev server running.', 'plumber check --page --url http://localhost:5173/') : step('Run the app with Vite or Next.js in development.', `${packageManager(root)} run dev`));
  const plugin = runtime?.plugin ?? host?.plugin;
  const observed = await options.sourceEvidence?.() ?? [];
  const selected = loaded ? new Set(await sourcesOf(loaded.value).catch(() => [])) : new Set<string>();
  lap('sources');
  const unchecked = observed.filter(file => !selected.has(file));
  let sourceFix: Fix = step(`Add the shared files to source in ${configFile}, inside the repository or workspace root.`, 'plumber --status');
  if (config && unchecked.length) try {
    await ownConfig(root, config);
    const change = await sourceChange(options, config);
    if (change) sourceFix = { kind: 'diff', file: configFile, hash: hash(change.before), diff: diff({ file: config, before: change.before, after: change.after }, root), dirty: dirty(root, config) };
  } catch { /* Opaque, excluded or unowned source needs manual config review. */ }
  add('locate.source', 'locate', !loaded ? 'unknown' : unchecked.length ? 'missing' : 'ok', unchecked.length ? 'Some rendered files are outside your source list' : 'Everything rendered is in your source list',
    // with no config the list is the default one: say so, rather than citing the missing config as the evidence
    unchecked.length ? unchecked.slice(0, 3).map(file => ({ file: relative(root, file).replaceAll('\\', '/'), line: 1, text: 'Rendered, but outside source' })) : config ? configEvidence : [{ ...configEvidence[0]!, text: 'The default source list (no React Plumber config yet)' }],
    'Elements from these files aren’t checked.', sourceFix);
  add('locate.plugin', 'locate', status(plugin), plugin ? 'The React Plumber plugin is in the dev config' : 'The React Plumber plugin is not in the dev config', evidence('plugin', plugin ? 'plumb() / withPlumb()' : 'No plumb() in the dev config'),
    'Clicking an element can’t find its place in your code.', await configFix('locate.plugin', step('Add React Plumber to the dev config.', 'plumber install --overlay --write')));
  add('locate.order', 'locate', status(host?.ordered), host?.ordered ? 'React Plumber runs before the JSX plugins' : host?.ordered === false ? 'Move React Plumber before the JSX plugins' : 'Plugin order needs a check', evidence('plugin', 'Plugin order against the JSX plugins'),
    'Places in your code may point at transformed code instead of what you wrote.', await configFix('locate.order', manual('Move plumb() before the plugins that transform JSX or TSX.')),
    // with no plugin there is no order to fix: adding the plugin (locate.plugin) puts it first
    plugin === false ? { derived: true, cause: 'locate.plugin' } : {});
  // Stamping is what the host does; the page is the evidence: the overlay reports whether any element carries a stamp.
  // The row exists once the page has been seen (or when stamps are off by the internal switch); from the CLI the
  // config rows above say what the setup is. With no stamps the overlay does not guess where your elements come from.
  const stamping = runtime?.stamping ?? (runtime ? true : undefined);
  const stamps: Status | undefined = stamping === false ? 'ok' : !runtime || options.observed?.stamps === undefined ? undefined : options.observed.stamps ? 'ok' : 'missing';
  if (stamps !== undefined) {
    const stampsFix = runtime?.host.startsWith('next') ? await configFix('locate.plugin', step(`Wrap the export of ${hostFile} in withPlumb(), and restart the dev server.`, 'plumber install --overlay --write'))
      : await configFix('locate.order', manual('Put plumb() before the plugin that compiles JSX (react()) in plugins, and restart the dev server.'));
    add('locate.stamps', 'locate', stamps, stamps === 'missing' ? 'Source stamping isn’t running' : stamping === false ? 'Source stamping is off for this host' : 'Your elements carry their source',
      stamps === 'missing' ? evidence('plugin', 'The page has elements from your files, none with a source stamp') : [{ file: hostFile, line: 1, text: stamping === false ? 'Stamps are off by choice' : 'Seen on the page' }],
      'Clicking an element can’t find its place in your code, and Plumber won’t guess.', stampsFix,
      plugin === false || host?.ordered === false ? { derived: true, cause: plugin === false ? 'locate.plugin' : 'locate.order' } : {});
  }
  const react = facts.react.value?.installed ?? false;
  const reactDev = !react ? 'missing' : runtime ? status(runtime.development) : 'unknown';
  add('locate.react-dev', 'locate', reactDev, reactDev === 'ok' ? 'The development build of React is running' : 'Use the development build', [{ file: 'package.json', line: 1, text: react ? 'React is installed; which build runs is checked in the browser' : 'React is not installed' }],
    'In a production build, clicking an element may not find its component.', step(react ? 'Run the app in development.' : 'Install React.', react ? `${packageManager(root)} run dev` : `${packageManager(root)} ${packageManager(root) === 'npm' ? 'install' : 'add'} react react-dom`));
  const dependency = (id: string, capability: Capability, prefix: Capability, title: string, loses: string) => {
    const checks = requirements.filter(item => item.capability === prefix);
    const state = checks.some(item => item.status === 'missing') ? 'missing' : checks.some(item => item.status === 'unknown') ? 'unknown' : 'ok';
    const blocked = state === 'ok' ? undefined : checks.find(item => item.status === state);
    const cause = blocked?.cause ?? blocked?.id;
    add(id, capability, state, title, blocked?.evidence ?? evidence('plugin', title), loses, step(`Fix the ${labels[prefix]} steps first.`, cause ? `plumber fix ${cause}` : 'plumber --status'), { derived: true, ...(cause ? { cause } : {}) });
  };
  dependency('preview.locate', 'preview', 'locate', 'Preview needs places in your code', 'Tokens can’t be previewed on the selected element.');
  dependency('write.locate', 'write', 'locate', 'Applying changes needs places in your code', 'Changes can’t be applied to the selected element safely.');
  const next = runtime?.host.startsWith('next-');
  const refresh = runtime?.fastRefresh ?? (next ? true : host?.refresh);
  const manager = packageManager(root);
  const refreshStep = installedRefresh(join(root, 'package.json'))
    ? manual('Add the installed React Fast Refresh plugin right after plumb().')
    : step('Install the React Fast Refresh plugin, then run plumber --status again to see the config change.', `${manager} ${manager === 'npm' ? 'install' : 'add'} -D @vitejs/plugin-react`);
  add('write.refresh', 'write', status(refresh), refresh ? 'React Fast Refresh is set up' : 'React Fast Refresh is not set up', evidence('plugin', 'React Fast Refresh plugin'),
    'Every applied change reloads the whole page and loses its state, instead of swapping the component in place.', await configFix('write.refresh', refreshStep));
  const hmr = runtime?.hmr ?? host?.hmr;
  add('write.hmr', 'write', status(hmr), hmr === false ? 'Hot updates are off' : hmr ? 'Hot updates are on' : 'Hot updates couldn’t be checked', evidence('hmr', `server.hmr: ${hmr === undefined ? 'not set' : hmr}`),
    'Applied changes reload the page instead of updating it in place.', await configFix('write.hmr', manual('Remove server.hmr: false from the dev config.')));
  // WSL/Docker can be established from the host environment. A network mount
  // cannot be detected portably: PLUMBER_WATCH_ENV is an explicit host hint.
  const watchEnvironment = process.env.PLUMBER_WATCH_ENV ?? (process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP ? 'wsl' : existsSync('/.dockerenv') ? 'docker' : 'native');
  const needsPolling = ['wsl', 'docker', 'network'].includes(watchEnvironment);
  const polling = runtime?.polling ?? host?.polling;
  const watching = runtime?.watching ?? host?.watching;
  const watcherStatus: Status = watching === false ? 'missing' : needsPolling ? status(polling) : 'unknown';
  add('write.watcher', 'write', watcherStatus, watching === false ? 'File watching is off' : needsPolling ? polling ? `Polling is on for ${watchEnvironment}` : `${watchEnvironment} needs file polling` : 'Check that saving updates the page', evidence('watcher', `server.watch.usePolling: ${polling ?? 'not set'}; environment: ${watchEnvironment}`),
    'Save any file once. If the page doesn’t update, applied changes won’t show until you reload.', await configFix('write.watcher', manual('Set server.watch.usePolling: true, interval: 100 and awaitWriteFinish, then save a file to check.')));
  dependency('blueprint.locate', 'blueprint', 'locate', 'Blueprint needs places in your code', 'Alt+B can’t connect a problem to your code.');
  add('blueprint.host', 'blueprint', hostState, 'Blueprint needs Vite or Next.js', evidence('plugin', runtime?.host ?? host?.host ?? declaredHost ?? 'No dev server found'), 'Alt+B may miss problems in view.', step('Run the app with Vite or Next.js in development.', `${manager} run dev`));
  dependency('system.blueprint', 'system', 'blueprint', 'The system panel needs Blueprint', 'The system panel can’t connect tokens to the page.');
  const presets = report?.presets ?? loaded?.presets ?? [];
  add('system.preset', 'system', loaded ? presets.length ? 'ok' : 'missing' : 'unknown', presets.length ? 'A preset is selected' : 'No preset is selected', [{ file: configFile, line: presetLine, text: presets.length ? presets.map(item => item.name).join(', ') : 'No loaded preset' }],
    'The system panel has no preset to review or fill.', step('Choose a preset in your React Plumber config.', 'plumber system --presets'));
  // Where the project starts: the sentence the CLI header, doctor and the first-open card share (docs/briefs/onboarding.md section 5).
  let started: Awaited<ReturnType<typeof readState>> | undefined;
  lap('locate rows');
  if (report) try { const read = report, files = await known; started = await once('state', () => readState({ root, ...(options.config ? { config: options.config } : {}), report: read, ...(files ? { known: files } : {}) })); } catch { /* An unreadable state is unknown, not a failure of readiness. */ }
  lap('state');
  add('system.state', 'system', started ? 'ok' : 'unknown', started?.sentence ?? 'The project state could not be read',
    [{ file: started?.numbers.tailwind.entry ?? 'package.json', line: 1, text: started ? describeState(started) : 'No state' }],
    'The system panel can’t say where this project starts.', step('Run plumber --status to see what stops the project being read.', 'plumber --status'));
  // Only a live host can show these; from the CLI they read `unknown` (verify in dev), never degraded.
  const runtimeOnly = new Set(['locate.react-dev', 'write.watcher']);
  // each step's command as this project runs it (`pnpm exec plumber init`): the setup panel's Copy gives it to a shell
  const runner = runnerOf(root);
  for (const item of requirements) if (item.fix?.kind === 'step') item.fix = { ...item.fix, command: runnable(item.fix.command, runner) };
  lap('rest');
  return { schemaVersion: 1, ...(stamping === undefined ? {} : { stamping }), project: publicFacts(facts), capabilities: (Object.keys(labels) as Capability[]).map(id => {
    const checks = requirements.filter(item => item.capability === id), missing = checks.some(item => item.status === 'missing'), unknown = checks.filter(item => item.status === 'unknown');
    // A system plumb skips (read.styling.*, read.library.*) or a token family it lacks degrades Read; it does not turn it off: the rest is judged.
    const essentialMissing = checks.some(item => item.status === 'missing' && (item.id.startsWith('read.') && !/^read\.(?:styling|library|tokens)\./.test(item.id) || item.id.startsWith('locate.') || item.id.endsWith('.locate') || item.id.endsWith('.blueprint') || item.id === 'system.preset'));
    const verify = !runtime && !missing && unknown.length > 0 && unknown.every(item => runtimeOnly.has(item.id) || item.derived && runtimeOnly.has(item.cause ?? ''));
    return { id, label: labels[id], status: essentialMissing ? 'off' : verify ? 'unknown' : missing || unknown.length ? 'degraded' : 'full', requirements: checks.map(item => item.id), ...(id === 'system' ? { available: false } : {}) };
  }), requirements };
}

const applying = new Set<string>();
/** Regenerate the one approved patch; never accept a client-supplied path/diff. */
export async function applyReadinessFix(options: ReadinessOptions, request: { id: string; hash: string; confirm: boolean; allowDirty?: boolean }): Promise<{ id: string; file: string; diff: string; hash: string }> {
  const root = await realpath(options.root);
  if (request.confirm !== true) throw new UsageError('Show the diff and confirm before applying this fix.');
  if (applying.has(root)) throw new UsageError('Another readiness fix is applying. Read readiness again.');
  applying.add(root);
  try {
    const report = await readiness(options), requirement = report.requirements.find(item => item.id === request.id), fix = requirement?.fix;
    if (!fix || fix.kind !== 'diff') throw new UsageError('This requirement has no applicable diff. Follow its step, then run plumber --status.');
    if (fix.hash !== request.hash) throw new UsageError('Config changed since the diff was shown. Read readiness again.');
    const file = resolve(root, fix.file);
    await ownConfig(root, file);
    if (dirty(root, file) && request.allowDirty !== true) throw new UsageError('Config has uncommitted changes. Confirm the dirty file before applying (allowDirty: true).');
    const current = await readFile(file, 'utf8');
    if (hash(current) !== request.hash) throw new UsageError('Config changed since the diff was shown. Read readiness again.');
    const host = request.id === 'locate.source' ? undefined : await hostConfig(root);
    const source = request.id === 'locate.source' ? await sourceChange(options, file) : undefined;
    const after = source?.after ?? host?.changes[request.id];
    if (!after || (source?.before ?? host?.source) !== current) throw new UsageError('Config changed. Read readiness again.');
    await ownConfig(root, file);
    if (hash(await readFile(file, 'utf8')) !== request.hash) throw new UsageError('Config changed. Read readiness again.');
    await atomicWrite(file, after, { mode: (await stat(file)).mode & 0o777 });
    return { id: request.id, file: fix.file, diff: fix.diff, hash: hash(after) };
  } finally { applying.delete(root); }
}

/** Causes for capabilities that exist today; shared by doctor counts and exit status.
 *  Exit status: doctor fails (1) only when a capability is off, i.e. something plumb cannot do at all (no readable styles, no source location);
 *  a missing token family, a baseline or a slow-path config degrades, never fails. */
export function actionableRequirements(report: ReadinessReport): Requirement[] {
  const unavailable = new Set(report.capabilities.filter(item => item.available === false).map(item => item.id));
  return report.requirements.filter(item => !item.derived && !unavailable.has(item.capability));
}

export const blocking = (report: ReadinessReport) => report.capabilities.some(item => item.status === 'off' && item.available !== false);

export function formatReadiness(report: ReadinessReport): string {
  const requirements = actionableRequirements(report);
  const missing = requirements.filter(item => item.status === 'missing' && item.id.startsWith('read.tokens.')), others = requirements.filter(item => item.status === 'missing' && !item.id.startsWith('read.tokens.')), unknown = requirements.filter(item => item.status === 'unknown');
  let output = `Readiness: ${count(missing.length, 'setup gap')}${others.length ? ` · ${count(others.length, 'other fix', 'other fixes')}` : ''} · ${count(unknown.length, 'check needs verification', 'checks need verification')}\n`;
  // a capability the product doesn't offer (available: false) has no row: "unavailable" with no reason and no step
  // only puzzles a first run; JSON keeps it for tools
  output += table(report.capabilities.filter(item => item.available !== false).map(item => [item.status === 'unknown' ? 'verify in dev' : item.status, item.label]), [{ width: 13 }, { weight: 1 }], { indent: 2 }).join('\n') + '\n';
  for (const item of requirements) {
    output += wrap(`\n  ${item.status === 'ok' ? 'ok' : item.status === 'missing' ? 'fix' : '?'} ${item.title} [${item.id}]`) + '\n';
    output += wrap(`     ${item.evidence.map(evidence => `${evidence.file}:${evidence.line} ${evidence.text}`).join(' · ')}`) + '\n';
    if (item.status !== 'ok') {
      output += wrap(`     ${item.loses}`) + '\n';
      // the runner goes in before wrapping, so a line still fits its width
      if (item.fix?.kind === 'step') output += wrap(printed(`     ${item.fix.instruction}`)) + '\n';
      if (item.fix) output += wrap(printed(`     ${item.fix.kind === 'diff' ? `plumber fix ${item.id}` : item.fix.command}`)) + '\n';
    }
  }
  return output;
}
