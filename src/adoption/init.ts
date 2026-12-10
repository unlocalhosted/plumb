import { reasons, stems } from '../decisions/stems.js';
import type { Decision } from '../report.js';
import { statePath } from '../paths.js';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { hasShadcnConfig } from '../project-facts/index.js';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { loadConfig } from '../config.js';
import type { PlumbConfig, DecisionSource } from '../config.js';
import { check } from '../index.js';
import { UsageError } from '../errors.js';
import { diff } from './overlay.js';
import { count } from '../messages.js';
import { currentDecisions, decisionEntry, findingGroups } from '../ledger/keys.js';
import { author } from '../ledger/git.js';
import { entryCount, readLedger, writeLedger } from '../ledger/store.js';
import { projectSourceFiles } from '../project.js';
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
const utilityRoots = new Set(['bg', 'text', 'border', 'p', 'px', 'py', 'pt', 'pb', 'pl', 'pr', 'm', 'mx', 'my', 'mt', 'mb', 'ml', 'mr', 'w', 'h', 'min', 'max', 'flex', 'grid', 'gap', 'rounded', 'shadow', 'ring', 'font', 'leading', 'tracking', 'top', 'left', 'right', 'bottom', 'inset', 'z', 'opacity', 'space', 'divide', 'outline', 'fill', 'stroke', 'size', 'col', 'row', 'items', 'justify', 'self', 'place', 'overflow', 'translate', 'rotate', 'scale', 'transition', 'duration', 'ease', 'animate', 'data', 'aria', 'group', 'peer', 'hover', 'focus', 'sm', 'md', 'lg', 'xl', 'dark', 'not', 'has', 'in', 'from', 'to', 'via', 'line', 'decoration', 'underline', 'cursor', 'select', 'pointer', 'scroll', 'snap', 'touch', 'will', 'content', 'list', 'object', 'aspect', 'columns', 'break', 'box', 'float', 'clear', 'isolation', 'mix', 'backdrop', 'blur', 'drop', 'filter', 'table', 'caption', 'accent', 'caret', 'appearance', 'resize', 'sr']);
/** A naming convention for parts, read from the classes nothing styles: when most of them share one prefix
 * (`mu-card`, `mu-card-media`, `mu-sheet`), they are names a design system puts on its parts for code, tests and
 * consumers to find, not styles that went missing. Proposed as a marker with its count, for a person to confirm;
 * never applied at check time on its own (one finding's status must not depend on the others). */
export function inferredMarkers(report: Report): { pattern: string; said: string } | undefined {
  const names = new Set(report.findings.filter(finding => finding.rule === 'existence/dead-class').flatMap(finding => finding.sites.map(site => site.text)));
  const prefixes = new Map<string, number>();
  for (const name of names) {
    const prefix = /^([a-z][a-z0-9]*)-[a-z0-9]/.exec(name)?.[1];
    if (prefix && !utilityRoots.has(prefix)) prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
  }
  const [prefix, count] = [...prefixes].sort((a, b) => b[1] - a[1])[0] ?? [];
  // 20 names and most of what is unstyled: a habit across the code, not a handful of leftovers
  if (!prefix || count! < 20 || count! < names.size * 0.6) return undefined;
  return { pattern: `${prefix}-*`, said: `${count} of the ${names.size} class names nothing styles start with ${prefix}-: names for parts, not missing styles. A misspelt ${prefix}- name is no longer reported` };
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
    const componentList = discoverComponents(root, await projectSourceFiles(root, {}), {}, new Map(), true).components;
    let from = componentSource(root);
    const shadcnFile = join(root, 'components.json');
    const hasShadcn = hasShadcnConfig(root);
    if (hasShadcn) {
      const shadcn = JSON.parse(await readFile(shadcnFile, 'utf8')) as { aliases?: { ui?: string; components?: string } };
      from = shadcn.aliases?.ui ?? shadcn.aliases?.components ?? 'directory:src/components/ui';
    }
    // The questions, one at a time.
    const asking = (hasShadcn ? 1 : 0) + (proposal?.families.length ?? 0);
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
      useShadcn = await answer(`Treat shadcn's tokens and the ${componentList.length} ${componentList.length === 1 ? 'component' : 'components'} under ${from?.replace(/^directory:/, '') ?? 'src/components'} as your system?`, flag);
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
    // no `source`: your code is what the rule says (src/source-identity.ts), with its installed, generated and
    // git-ignored filters; a `source` written here would replace that rule with a glob
    const config: PlumbConfig = { ...(report.tailwind.entry ? { css: pathFrom(root, report.tailwind.entry) } : {}),
      ...(!useShadcn ? { presets: [{ shadcn: false }] } : {}),
      decisions: sources, ...(from && useShadcn ? { components: { from } } : {}), habits: defaults };
    const parts = inferredMarkers(report);
    if (parts) config.markers = [parts.pattern];
    const serialized = JSON.stringify(config, null, 2);
    let text = '// Inferred by React Plumber. Review token sources and habits with the design owner.\n' +
      (written ? `// Tokens proposed from your code were written to ${written.split(' to ')[1]?.split(' (')[0] ?? 'your theme'}; each has a drafted reason to confirm.\n` : '') +
      // one line: a list of every component found pushed the rules a person chose below the fold (39 lines on crafting-ui)
      `// Components: ${components.length} found${from && useShadcn ? ` in ${folderOf(root, from)}` : ''}.\n` +
      `export default ${serialized};\n`;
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
    text = text.replace(/"habits": \[[\s\S]*?\n  \]/, '"habits": [\n' + habits.map(habit =>
      `    ${defaults.includes(habit.id) ? '' : '// '}${JSON.stringify(habit.id)}, // ${habit.breaks ?? 0} breaks`).join('\n') + '\n  ]');
    // Validate and judge the proposed config before touching the destination.
    const proposedPath = join(scratch, 'proposed.mjs');
    await writeFile(proposedPath, text);
    const adopted = await check({ root, config: proposedPath, ledger: false });
    const by = author(root), stamp = { on: new Date().toISOString().slice(0, 10), ...(by ? { by } : {}) };
    const accepted = new Map(ledger.entries.map(entry => [entry.key, entry]));
    for (const decision of currentDecisions(adopted)) accepted.set(`decision:${decision.family}:${decision.name}`, { ...decisionEntry(decision), ...stamp, why: decision.why, inferred: true });
    // A family with no tokens is a setup step (read.tokens.<family>), never debt to carry.
    const debt = [...findingGroups(adopted).values()].filter(group => group.finding.rule !== 'config/no-tokens').map(group => group.entry);
    for (const entry of debt) {
      const previous = accepted.get(entry.key);
      // Init can propose config again, but cannot silently grow an adopted baseline.
      if (ledger.exists && (previous?.kind !== 'debt' && previous?.kind !== 'exception' || previous && entryCount(entry) > entryCount(previous))) {
        throw new UsageError('Init refuses new debt in an existing ledger.\n  Fix new findings, or review them before recording debt.\n  → plumber ledger --record --force');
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
    return { message: `Wrote ${pathFrom(root, destination)} with your token sources.\n${written ? `${written}\n` : ''}Components: ${components.length} found${from && useShadcn ? ` in ${folderOf(root, from)}` : ''}.\nBaseline: ${count(debt.reduce((sum, entry) => sum + entryCount(entry), 0), 'place')} recorded as known debt in ${pathFrom(root, statePath(root, 'ledger.jsonl'))}.\nYour ${count(accepts, 'token')} are taken as your design decisions as they are; give each a reason when you can.${left}\nNext:\n  plumber install --overlay --write   see and fix drift on the page, in dev (Vite or Next.js)\n  plumber install --ci                fail CI only on new drift`, entries: [...accepted.values()], moves: [] };
  } catch (error) { throw withRollback(error, (await undoTheme?.())?.failed ?? []); }
  finally { await rm(scratch, { recursive: true, force: true }); }
}
