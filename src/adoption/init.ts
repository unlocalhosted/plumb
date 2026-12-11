import { systemHealth } from '../onboarding/health.js';
import { reasons, stems } from '../decisions/stems.js';
import type { Decision } from '../report.js';
import { statePath } from '../paths.js';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { hasShadcnConfig } from '../project-facts/index.js';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { loadConfig } from '../config.js';
import type { PlumbConfig, DecisionSource } from '../config.js';
import { check } from '../index.js';
import { UsageError } from '../errors.js';
import { diff } from './overlay.js';
import { count } from '../messages.js';
import { brokenFinding, currentDecisions, decisionEntry, findingGroups } from '../ledger/keys.js';
import { author } from '../ledger/git.js';
import { entryCount, readLedger, writeLedger } from '../ledger/store.js';
import { projectSourceFiles } from '../project.js';
import { componentSources, inferredMarkers, installedComponentPackages } from '../shape/learn.js';
import { writtenHabits } from '../shape/written.js';
export { inferredMarkers };
import { discoverComponents } from '../ownership/components.js';
import type { Family, Report } from '../report.js';
import { judgedFamilies } from '../rules/families.js';
import type { JudgedFamily } from '../rules/families.js';
import { checkProject, declinedValues, describeFamily, propose } from '../onboarding/propose.js';
import { readState } from '../onboarding/state.js';
import { applyTheme, describePlan, planTheme } from '../onboarding/write.js';
import { readSource, Transaction, withRollback } from '../write/source-file.js';
import type { Rollback } from '../write/source-file.js';
import { asked } from '../onboarding/ask.js';
import type { Asker } from '../onboarding/ask.js';
import { familyFor } from '../decisions/index.js';

const defaults = ['hover-gate', 'focus-outline', 'transition-named', 'no-ease-in'];

// Folder names that hold code made to look like something else on purpose: demos, examples, specimens, copies of other
// products, video frames, fixtures and planted bad pages. Its values follow what it copies, not the app's system.
const showcaseName = /^(?:demos?|examples?|samples?|stories|storybook|fixtures?|__fixtures__|playgrounds?|prototypes?|specimens?|harness(?:es)?|sandbox(?:es)?|remotion|videos?|compositions|mocks?|__mocks__|clones?|sloppy|scratch)$/i;
export function noisyFolders(root: string, report: Report): { folders: { folder: string; places: number }[]; total: number } {
  const places = new Map<string, number>();
  let total = 0;
  for (const finding of report.findings) {
    if (finding.family === 'config' || finding.rule.startsWith('dead/')) continue;
    for (const site of finding.sites) {
      total++;
      const parts = pathFrom(root, site.file).split('/').slice(0, -1);
      const at = parts.findIndex((part, index) => index < 4 && showcaseName.test(part));
      if (at < 0 || parts[0] === '..') continue;
      const folder = parts.slice(0, at + 1).join('/');
      places.set(folder, (places.get(folder) ?? 0) + 1);
    }
  }
  return { folders: [...places].map(([folder, n]) => ({ folder, places: n })).sort((a, b) => b.places - a.places || a.folder.localeCompare(b.folder)), total };
}
const pathFrom = (root: string, file: string) => relative(root, file).replaceAll('\\', '/');

function decisionSources(report: Report): NonNullable<PlumbConfig['decisions']> {
  const sources: Partial<Record<Family, DecisionSource>> = {};
  const current = currentDecisions(report), stemOf = stems(current);
  for (const decision of current) {
    const entry = sources[decision.family] ??= { inferred: true, from: [] };
    // Name live files rather than freeze today's values. New theme keys remain
    // visible through the engine's independent decision inventory.
    const prefix = /^--[^-]+-/.exec(decision.name)?.[0];
    const pattern = prefix && familyFor(`${prefix}x`) === decision.family ? `${prefix}*` : stemOf.get(decision) ?? decision.name;
    const source = decision.source.file.endsWith('.css') ? `css:${pathFrom(report.root, decision.source.file)}#${pattern}` : `theme:${pattern}`;
    const from = entry.from as string[];
    if (!from.includes(source)) from.push(source);
  }
  return sources;
}

function componentSource(root: string): string | undefined {
  if (existsSync(join(root, 'src/components/ui'))) return 'directory:src/components/ui';
  if (existsSync(join(root, 'src/components'))) return 'directory:src/components';
}

// where the components are, as a folder of the project: an import alias (`@/components`, shadcn's) is said as the folder it
// stands for when that folder is there (`src/components`)
const folderOf = (root: string, from: string): string => {
  const where = from.replace(/^directory:/, '');
  if (!where.startsWith('@/')) return where;
  const inSrc = `src/${where.slice(2)}`;
  return existsSync(join(root, inSrc)) ? inSrc : existsSync(join(root, where.slice(2))) ? where.slice(2) : where;
};

export interface InitOptions {
  config?: string;
  force?: boolean;
  /** Answers given on the command line: a family to keep or skip, and shadcn as your system or not. */
  families?: ReadonlyMap<string, 'keep' | 'skip'>;
  preset?: string;
  /** Nobody can be asked (no terminal) and nobody said --yes: questions that would write into the theme take "leave it". */
  unattended?: boolean;
  /** Asks the questions. Without one, every question takes its default. */
  asker?: Asker;
  /** Say nothing about the questions (for --json). */
  quiet?: boolean;
  /** The token sources to write, as chosen on the project page's lesson; without them, init infers them from your code. */
  decisions?: NonNullable<PlumbConfig['decisions']>;
}
const labels: Record<string, string> = { color: 'colour', z: 'z-index' };

/** Utility roots a dead class may start with because a utility is misspelt or its token is missing: never a naming
 * convention. */
/** The name in the nearest package.json above a file, or its folder. */
function packageNameOf(file: string): string {
  for (let folder = dirname(file); dirname(folder) !== folder; folder = dirname(folder)) {
    try { const name = (JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name?: string }).name; if (name) return name; } catch { /* keep going up */ }
  }
  return dirname(file);
}

export async function initProject(root: string, options: InitOptions, print: (text: string) => void): Promise<{ message: string; entries: import('../ledger/types.js').LedgerEntry[]; moves: never[] }> {
  const loaded = await loadConfig(root, options.config);
  // said as it is: --force replaces the file and prints what changed after writing; there is no look before it (it said
  // "Review the diff before replacing it", and no diff came before the replacing; audit of 0.6.0)
  if (loaded.path && !options.force) throw new UsageError(`Config already exists: ${pathFrom(root, loaded.path)}.\n  --force replaces it with a new one and prints what changed; anything you wrote in it by hand goes.\n  → plumber init --force`);
  const ledger = await readLedger(root); // Refuse malformed state before writing config.
  const scratch = await mkdtemp(join(tmpdir(), 'plumb-init-'));
  let undoTheme: (() => Promise<Rollback>) | undefined;
  try {
    const temporary = join(scratch, 'config.mjs');
    await writeFile(temporary, 'export default {};\n');
    let report = await checkProject(root, temporary, true);
    // Propose first: the theme comes before the baseline, so the baseline records drift against real tokens.
    const state = await readState({ root, config: temporary, report }).catch(() => undefined);
    const proposal = state && state.rung !== 'R0' ? propose({ root, report, state, declined: await declinedValues(root) }) : undefined;
    const say = options.quiet ? () => {} : print;
    if (state) say(`${state.sentence}\n\n`);
    const sourceFiles = await projectSourceFiles(root, {});
    let from: string | string[] | undefined = componentSource(root);
    // no src/components: the folders the code imports its components from (entry 11: MetalUI's docs keeps them in src/ui)
    if (from === undefined && !hasShadcnConfig(root)) { const learned = componentSources(root, sourceFiles); if (learned.length) from = learned; }
    // a design system installed from npm ships compiled JS (`jsx("button", { className })`): each package the app takes
    // components from is tried as a source, and kept when it gives three components with a host element (their classes
    // sit in variables once compiled, so the element is what shows they draw)
    const installed = hasShadcnConfig(root) ? [] : installedComponentPackages(root, sourceFiles).slice(0, 4).filter(name =>
      discoverComponents(root, sourceFiles, { components: { from: `package:${name}` } }, new Map(), true).components.filter(component => component.roots.elements.length).length >= 3);
    if (installed.length) {
      // naming a package turns off finding workspace links by themselves, so the linked ones are named too
      const linkedNames = [...new Set(discoverComponents(root, sourceFiles, from === undefined ? {} : { components: { from } }, new Map(), true).components
        .filter(component => relative(root, component.source.file).startsWith('..')).map(component => packageNameOf(component.source.file)))];
      from = [...[from ?? []].flat(), ...[...linkedNames, ...installed].map(name => `package:${name}`)];
    }
    const componentList = discoverComponents(root, sourceFiles, from === undefined ? {} : { components: { from } }, new Map(), true).components;
    const shadcnFile = join(root, 'components.json');
    const hasShadcn = hasShadcnConfig(root);
    if (hasShadcn) {
      const shadcn = JSON.parse(await readFile(shadcnFile, 'utf8')) as { aliases?: { ui?: string; components?: string } };
      from = shadcn.aliases?.ui ?? shadcn.aliases?.components ?? 'directory:src/components/ui';
    }
    // Folders that look like demos, examples, copies of other products or video frames: their values are on purpose,
    // and on a showcase app they held more than half of the findings (crafting-ui, 56%). Offered once, by name.
    const noisy = noisyFolders(root, report);
    // The questions, one at a time.
    const asking = (hasShadcn ? 1 : 0) + (proposal?.families.length ?? 0) + (noisy.folders.length ? 1 : 0);
    let number = 0;
    const answer = async (text: string, flag: boolean | undefined, show?: () => string): Promise<boolean> => {
      const question = { n: ++number, of: asking, text, ...(show ? { show } : {}) };
      if (flag !== undefined) { say(asked(question, flag)); return flag; }
      if (!options.asker) { say(asked(question, true)); return true; }
      return options.asker.ask(question);
    };
    let useShadcn = true;
    if (hasShadcn) {
      const flag = options.preset === undefined ? undefined : options.preset !== 'none';
      useShadcn = await answer(`Treat shadcn's tokens and the ${componentList.length} ${componentList.length === 1 ? 'component' : 'components'} under ${typeof from === 'string' ? from.replace(/^directory:/, '') : 'src/components'} as your system?`, flag);
    }
    let exclude: string[] = [];
    if (noisy.folders.length) {
      const listed = noisy.folders.map(item => `${item.folder} (${count(item.places, 'place')})`).join(', ');
      const share = Math.round(100 * noisy.folders.reduce((sum, item) => sum + item.places, 0) / Math.max(1, noisy.total));
      const leave = await answer(`${noisy.folders.length === 1 ? 'A folder looks' : `${noisy.folders.length} folders look`} like demos, examples or copies, and ${noisy.folders.length === 1 ? 'holds' : 'hold'} ${share}% of the findings: ${listed}. Leave ${noisy.folders.length === 1 ? 'it' : 'them'} out of the check?`,
        options.unattended ? false : undefined);
      if (leave) exclude = noisy.folders.map(item => item.folder);
    }
    const kept: JudgedFamily[] = [], skippedFamilies: string[] = [], skippedIds: string[] = [];
    for (const item of proposal?.families ?? []) {
      // the theme is the project's own file: with nobody to ask and no --yes, it is left as it is
      const flag = options.families?.get(item.family) ?? (options.unattended ? 'skip' : undefined);
      const numeric = item.scales[0]?.ladder === 'tailwind-numeric';
      const yes = await answer(`${item.summary} ${numeric ? 'Make it yours?' : 'Keep these as your tokens?'}`, flag === undefined ? undefined : flag === 'keep',
        () => describeFamily(item) + '\n' + item.scales.flatMap(scale => scale.steps.map(step => `  ${step.name}  ${step.value}  ${count(step.sites, 'place')}`)).join('\n'));
      (yes ? kept : skippedFamilies).push(...(yes ? [item.family] : [labels[item.family] ?? item.family]) as never[]);
      if (!yes) skippedIds.push(item.family);
    }
    options.asker?.close();
    let written = '';
    if (proposal && kept.length) {
      const plan = await planTheme(proposal, root, new Set(kept));
      if (plan) {
        undoTheme = await applyTheme(root, plan);
        written = describePlan(plan).summary;
        report = await checkProject(root, temporary, true);
      }
    }
    const sources = options.decisions ?? decisionSources(report);
    const components = componentList;
    // the app's own and the ones it imports from a linked design system, said apart (entry 11: "0 found" hid both)
    const linked = components.filter(component => relative(root, component.source.file).startsWith('..') || component.source.file.split(sep).includes('node_modules'));
    const own = components.length - linked.length;
    const folders = [from ?? []].flat().filter(item => !item.startsWith('package:'));
    const componentsSaid = [`${own} found${folders.length && useShadcn ? ` in ${folders.map(item => folderOf(root, item)).join(', ')}` : ''}`,
      ...(linked.length ? [`${linked.length} more from ${[...new Set(linked.map(component => packageNameOf(component.source.file)))].join(', ')}`] : [])].join(', ');
    // no `source`: your code is what the rule says (src/source-identity.ts), with its installed, generated and
    // git-ignored filters; a `source` written here would replace that rule with a glob
    const config: PlumbConfig = { ...(report.tailwind.entry ? { css: pathFrom(root, report.tailwind.entry) } : {}), ...(exclude.length ? { exclude } : {}),
      ...(!useShadcn ? { presets: [{ shadcn: false }] } : {}),
      decisions: sources, ...(from && useShadcn ? { components: { from } } : {}), habits: defaults };
    const parts = inferredMarkers(report);
    if (parts) config.markers = [parts.pattern];
    const serialized = JSON.stringify(config, null, 2);
    let text = '// Inferred by React Plumber. Review token sources and habits with the design owner.\n' +
      (written ? `// Tokens proposed from your code were written to ${written.split(' to ')[1]?.split(' (')[0] ?? 'your theme'}; each has a drafted reason to confirm.\n` : '') +
      // one line: a list of every component found pushed the rules a person chose below the fold (39 lines on crafting-ui)
      `// Components: ${componentsSaid}.\n` +
      `export default ${serialized};\n`;
    // folders offered and kept: the line that leaves them out is written, ready to be switched on
    if (!exclude.length && noisy.folders.length) text = text.replace('export default {\n', `export default {\n  // "exclude": ${JSON.stringify(noisy.folders.map(item => item.folder))}, // demos, examples or copies: uncomment to leave them out of the check\n`);
    // each token source says how its tokens were read, so a wrong reading is seen here and fixed by moving the line
    const readings = new Map<string, string[]>();
    for (const [family, source] of Object.entries(sources)) for (const pattern of (Array.isArray(source?.from) ? source.from : []) as string[]) {
      const [, , path, glob] = /^(css|theme):(?:(.*)#)?(.+)$/.exec(pattern) ?? [];
      if (!glob) continue;
      const like = new RegExp(`^${glob.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
      const members = currentDecisions(report).filter(d => d.family === family && like.test(d.name) && (!path || pathFrom(root, d.source.file) === path));
      const said = reasons(members);
      if (said.length) readings.set(JSON.stringify(pattern), [`${members.length} ${members.length === 1 ? 'token' : 'tokens'}`, ...said.slice(0, 2), ...(said.length > 2 ? [`${said.length - 2} more reasons`] : [])]);
    }
    text = text.replace(/^(\s+)("(?:css|theme):[^"\n]+")(,?)$/gm, (line, indent: string, pattern: string, comma: string) => readings.has(pattern) ? `${indent}${pattern}${comma} // ${readings.get(pattern)!.join('; ')}` : line);
    if (parts) text = text.replace(`"markers": [\n    ${JSON.stringify(parts.pattern)}\n  ]`, `"markers": [\n    ${JSON.stringify(parts.pattern)} // ${parts.said}\n  ]`);
    const habits = report.habits ?? [];
    // a habit is proposed when the team already wrote it down (its line is the source), when the code keeps it almost
    // everywhere it applies, or when it is one of the four that hold for every project (layer 8)
    const writtenRules = new Map(writtenHabits(root).map(rule => [rule.id, rule]));
    const keptHabit = (habit: typeof habits[number]) => habit.applies != null && habit.breaks != null && habit.applies >= 20 && habit.breaks <= habit.applies * 0.05;
    const on = (habit: typeof habits[number]) => defaults.includes(habit.id) || writtenRules.has(habit.id) || keptHabit(habit);
    const why = (habit: typeof habits[number]) => {
      const rule = writtenRules.get(habit.id), breaks = habit.breaks ?? 0;
      const counted = habit.applies ? `${breaks} ${breaks === 1 ? 'break' : 'breaks'} in ${habit.applies} ${habit.applies === 1 ? 'place' : 'places'}` : `${breaks} ${breaks === 1 ? 'break' : 'breaks'}`;
      return rule ? `${counted}; ${rule.file}:${rule.line} says it: ${rule.text}` : !defaults.includes(habit.id) && keptHabit(habit) ? `${counted}; your code already keeps it` : counted;
    };
    text = text.replace(/"habits": \[[\s\S]*?\n  \]/, '"habits": [\n' + habits.map(habit =>
      `    ${on(habit) ? '' : '// '}${JSON.stringify(habit.id)}, // ${why(habit)}`).join('\n') + '\n  ]');
    // Validate and judge the proposed config before touching the destination.
    const proposedPath = join(scratch, 'proposed.mjs');
    await writeFile(proposedPath, text);
    const adopted = await check({ root, config: proposedPath, ledger: false });
    const by = author(root), stamp = { on: new Date().toISOString().slice(0, 10), ...(by ? { by } : {}) };
    const accepted = new Map(ledger.entries.map(entry => [entry.key, entry]));
    for (const decision of currentDecisions(adopted)) {
      const key = `decision:${decision.family}:${decision.name}`, previous = accepted.get(key);
      // a reason a person wrote (ledger accept --decisions --why) is theirs: kept, with who and when
      const written = previous?.kind === 'decision' && !previous.inferred && previous.why ? { why: previous.why, ...(previous.on ? { on: previous.on } : {}), ...(previous.by ? { by: previous.by } : {}) } : undefined;
      accepted.set(key, written ? { ...decisionEntry(decision), ...stamp, ...written } : { ...decisionEntry(decision), ...stamp, why: decision.why, inferred: true });
    }
    // A family with no tokens is a setup step (read.tokens.<family>), never debt to carry.
    // A class or variable that compiles to nothing is a bug on the page today, not drift to pay down later: it is left
    // out of the baseline, so the first plumber check shows it and fails until it is fixed.
    const groups = [...findingGroups(adopted).values()].filter(group => group.finding.rule !== 'config/no-tokens');
    // counted as check counts them: each place once, even when its class compiles to two properties (`size-[var(--x)]`
    // is width and height, two ledger groups: init said 3 broken places where check said 2, MetalUI rc.11)
    const broken = adopted.findings.filter(finding => finding.rule !== 'config/no-tokens' && brokenFinding(finding)).reduce((sum, finding) => sum + finding.sites.length, 0);
    const debt = groups.filter(group => !brokenFinding(group.finding)).map(group => group.entry);
    // places computed at runtime stay in the ledger but are counted apart, as plumber check counts them
    const runtimeKeys = new Set(groups.filter(group => group.finding.rule === 'provenance/opaque-inline').map(group => group.entry.key));
    // `init --force` sets the project up again (new answers, a new exclude): its debt is recorded again from what this
    // config finds, and what was recorded before is said beside it. Exceptions and decisions, which carry a person's
    // reasons, stay. Without --force a re-run may only keep or shrink the baseline.
    let recordedBefore: number | undefined;
    if (options.force && ledger.exists) {
      // counted as the new baseline is: places, not the runtime values said apart from them (0.12.0-rc.2 review). Read
      // from the old entry itself, since a new `exclude` can leave an old runtime value with no key in this run
      recordedBefore = 0;
      for (const [key, entry] of accepted) if (entry.kind === 'debt') { if (!(entry.rule ?? entry.key).startsWith('provenance/opaque-inline')) recordedBefore += entryCount(entry); accepted.delete(key); }
    }
    for (const entry of debt) {
      const previous = accepted.get(entry.key);
      // Init can propose config again, but cannot silently grow an adopted baseline.
      if (ledger.exists && !options.force && (previous?.kind !== 'debt' && previous?.kind !== 'exception' || previous && entryCount(entry) > entryCount(previous))) {
        throw new UsageError('Init refuses new debt in an existing ledger.\n  Fix new findings, or review them before recording debt. To set the project up again and record its debt afresh, run init with --force.\n  → plumber init --force');
      }
      if (previous?.kind !== 'exception') accepted.set(entry.key, { ...entry, ...stamp });
    }
    const destination = loaded.path ?? resolve(root, options.config ?? 'plumber.config.ts');
    const current = loaded.path ? await readSource(root, destination) : undefined, before = current?.text ?? '';
    if (loaded.path && before !== text) print(diff({ file: destination, before, after: text }, root));
    // the config and the ledger land together: a ledger that cannot be written takes the config back, and says so if it can't
    const landing = new Transaction(root);
    await landing.write(destination, { expectHash: current?.hash ?? null, next: text });
    try { await writeLedger(root, [...accepted.values()], { expect: ledger.hash }); }
    catch (error) { throw withRollback(error, (await landing.rollback()).failed); }
    undoTheme = undefined;
    const accepts = currentDecisions(adopted).length;
    const left = !skippedFamilies.length ? '' : options.unattended && !options.families?.size
      ? `\nLeft your theme as it is (no terminal to ask): ${skippedFamilies.join(', ')}. To add them: ${skippedIds.map(id => `plumber system --propose --family ${id} --write`).join(' · ')}.`
      : `\nLeft for later: ${skippedFamilies.join(', ')}. plumber system --propose --family <name> shows what would be written.`;
    const scoped = exclude.length ? `Left out of the check: ${exclude.join(', ')} (exclude in ${pathFrom(root, destination)}).\n`
      : noisy.folders.length ? `Still checked: ${noisy.folders.map(item => item.folder).join(', ')}, which ${noisy.folders.length === 1 ? 'looks' : 'look'} like demos, examples or copies. To leave them out, uncomment exclude in ${pathFrom(root, destination)}.\n` : '';
    // a kind whose tokens don't hold together (or that has none) gets a fitted system offered, never written here
    const unfit = systemHealth(adopted).filter(h => h.rating !== 'coherent' && ['spacing', 'type', 'color'].includes(h.kind));
    const said = (rating: string) => unfit.filter(h => h.rating === rating && !h.perComponent).map(h => h.kind === 'color' ? 'colours' : h.kind === 'type' ? 'text sizes' : 'spacing').join(', ');
    const fitted = unfit.length ? `\n${[said('incoherent') && `Not holding together yet: ${said('incoherent')}.`, said('missing') && `No tokens yet: ${said('missing')}.`].filter(Boolean).join(' ')} To see systems fitted to your app: plumber system --align` : '';
    return { message: `Wrote ${pathFrom(root, destination)} with your token sources.\n${scoped}${written ? `${written}\n` : ''}Components: ${componentsSaid}.\nBaseline: ${count(debt.filter(entry => !runtimeKeys.has(entry.key)).reduce((sum, entry) => sum + entryCount(entry), 0), 'place')} recorded as known debt in ${pathFrom(root, statePath(root, 'ledger.jsonl'))}${recordedBefore !== undefined ? ` (recorded again; it held ${count(recordedBefore, 'place')} before)` : ''}${runtimeKeys.size ? `, and ${count(debt.filter(entry => runtimeKeys.has(entry.key)).reduce((sum, entry) => sum + entryCount(entry), 0), 'value')} computed at runtime, which can't be judged` : ''}.${broken ? `\nNot recorded: ${count(broken, 'place')} where a class or variable compiles to no CSS. That is broken on the page today, so plumber check shows it and fails until it is fixed; plumber check --broken lists each with its fix.` : ''}\nYour ${count(accepts, 'token')} are taken as your design decisions as they are; give each a reason when you can.${left}${fitted}\nNext:\n  plumber install --overlay --write   see and fix drift on the page, in dev (Vite or Next.js)\n  plumber install --ci                fail CI only on new drift`, entries: [...accepted.values()], moves: [] };
  } catch (error) { throw withRollback(error, (await undoTheme?.())?.failed ?? []); }
  finally { await rm(scratch, { recursive: true, force: true }); }
}
