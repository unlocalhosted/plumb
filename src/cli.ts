#!/usr/bin/env node
import './native-memory.js';
import { onboardingPage } from './flags.js';
import { printWith, runnable, runnerOf } from './runner.js';
import { cacheDirectory, ignoreCache, migrationNotice, statePath } from './paths.js';
import { existsSync as cacheExists, readdirSync } from 'node:fs';
import { CheckCache } from './check-cache.js';
import { count } from './messages.js';
import { createReadStream } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { serve, serveStdio } from './session/server.js';
import { clientTry, watchReports } from './session/client.js';
import { parseArgs } from 'node:util';
import { relative, resolve } from 'node:path';
import { appendFile, readFile } from 'node:fs/promises';
import { loadConfig } from './config.js';
import { sarif } from './surfaces/sarif.js';
import { githubCommands, githubSummary, renderSummary } from './surfaces/github.js';
import { formatAgent, AGENT_TOP } from './surfaces/agent.js';
import { editedFile, editInside, hookAgents, hookOutput, HOOK_LIMIT, readHookInput, type HookAgent } from './surfaces/hook-output.js';
import { writeAgentDocs } from './surfaces/docs.js';
import { installHooks } from './surfaces/hooks.js';
import { baseReport } from './surfaces/base.js';
import { changedLines } from './surfaces/changed-lines.js';
import { readTrend, recordTrend, trendMarkdown, trendSince } from './surfaces/trend.js';
import { formatParity, parity } from './parity.js';
import { check, explain, trySnippet } from './index.js';
import { formatUserError, UsageError } from './errors.js';
import { formatText, tool } from './report.js';
import { formatCheck, select as selectFindings } from './cli-report.js';
import { table, wrap } from './cli-table.js';
import { inspectLedger, ledgerCommand } from './ledger/commands.js';
import { initProject } from './adoption/init.js';
import { proposalFamilies } from './onboarding/propose.js';
import { installOverlay, installProject, validateAgents } from './adoption/install.js';
import { readiness, applyReadinessFix } from './readiness/index.js';
import { createInterface } from 'node:readline';
import { doctor, doctorVerbose } from './adoption/doctor.js';
import { commandFlags, unknownName } from './cli-flags.js';
import { cliProject, prepareCliAnalysis } from './cli-project.js';
import { withCliProgress } from './cli-progress.js';
import { profileProgress } from './profile.js';
import { publicCommands, route, said, sayCommand } from './cli-commands.js';

const help = `React Plumber ${tool.version}: design decisions, habits and ledger

${onboardingPage() ? "New here? Run plumber in your app's folder, with nothing after it: it opens a page that sets you up." : "New here? Run plumber init in your app's folder: it reads the tokens your theme already has, asks about any family that has none and about folders of demos or copies to leave out, and records today's state."}

Usage: ${onboardingPage() ? 'plumber [--yes] [--no-open]   Open a page about your project; --yes sets it up here instead' : 'plumber [--yes]               Your project in a few lines; --yes sets it up here'}
       plumber --status [--verbose]  What is set up, and the one command for what isn't

       plumber init [--yes] [--family <name>=keep|skip] [--preset <name>|none] [--force]
                                     Your rules: reads your tokens, asks about families with none and folders to leave out, records today's state
       plumber install [--ci] [--list] [--agent <name> ...] [--hooks] [--docs]
       plumber install --overlay [--write]
                                     Plumber on your page, in CI, for your coding agents (--docs writes PLUMBER.md)

       plumber check [--changed | --base <git-ref>] [--strict-ledger] [--watch]
       plumber check [--json [--declarations] | --sarif | --agent [--top <n>|all] | --format github]
       plumber check --changed --agent --hook claude|cursor
                                     The check an agent's edit hook runs: the report as the JSON that agent reads
       plumber check [--all | --broken | --new | --debt | --family <name> | --file <path> | --rule <id>]
                                     Your code against your rules; once set up, new problems fail
       plumber check --page [--url <dev server>] [--routes / /settings] [--only <check,...>] [--sarif <file>] [--json | --agent]
                                     Your running page, in a headless browser: every finding at its line of JSX
       plumber check --stdin [--lang tsx|css] [--as <path>] [--json|--agent] < snippet
                                     A snippet, judged without touching a file
       plumber check --trend [--since <git-ref>] [--markdown]
                                     Record today's numbers, or show how they moved

       plumber why <key | rule | file[:line]>
                                     One finding, rule, line or file explained: what is declared, what fits, what is recorded

       plumber system [--family <name>]
                                     Your tokens: where each came from, and its reason
       plumber system --habits | --state | --presets | --spec [--rule <id>] | --imitation
       plumber system --propose [--family <name>] [--write | --roles | --decline <scale>=<value>]
                                     Tokens drafted from the values your code already uses
       plumber system --align [--family spacing|type|color] [--pick <n> --write]
                                     A design system fitted to your app, for a kind that doesn't hold together
       plumber system --compare <tokens.json> [--format dtcg] [--strict]
       plumber system --url <dev server> [--routes ...] [--max <n>]
                                     Your text styles, read from every page of the running site

       plumber ledger [--ratchet] [--prune] [--rebase] [--migrate]
       plumber ledger --record [--force]
       plumber ledger accept <key> --why "…" | accept --rule <rule> --site <file:line> --why "…" | accept --decisions
                                     What is recorded as known: today's state, exceptions with their reasons
                                     --ratchet shrinks debt to what is left · --prune drops lines nothing matches
                                     --rebase follows moved files · --migrate moves out lines of a linked package
                                     that has its own config. Debt under a check an upgrade renamed is kept
                                     without any of these, and --record writes it under the new name

       plumber fix <key> [--token <name>]  Take a fix: a key from check --agent (with --debt for recorded debt),
                                           or a page fix, p…, from check --page (fixKey in its --json)
       plumber fix --undo [<id>]           Take back the last fix (or that one)
       plumber fix --notes [--done <id>]   The notes the person left for their agent on the page
       plumber fix <setup check> [--yes]   Make one setup change --status names

       plumber shape [--url <dev server>] [<route>...] [--narrow <width>] [--text-size <px>] [--live] [--system] [--tokens] [--json]
                                     How one page is laid out: the lines, spaces and sizes it keeps, and what misses them
       plumber shape --write [<route>...] [--tokens]
                                     The tidier system written into your code, every route read first
       plumber shape --site [--write] [--max <routes>] [--no-open]
                                     The whole site: its routes found, read, tidied in one change, with a before/after page
       plumber shape --changes [<route>] [--narrow <width>] [--text-size <px>] [--picture <prefix>]
                                     What each component does when the window narrows, the text grows and its content changes

  --json           Print the JSON report
  --verbose        Include internal notes in text output
  --all            Show the full human report
  --broken         Show broken styles
  --family <name>  Show findings, or a proposal, for one token family
  --file <path>    Show findings at a path or glob (quote globs)
  --rule <id>      Show one rule or rule category
  --new            Show only new sites
  --debt           Show only recorded debt; with --agent, the fix list for paying it down
  --root <dir>     Project directory (default: current directory)
  --config <path>  Config file (relative to root, or absolute)
  --version        Print the package version
  --help           Print this help

Exit codes: 0 ok, 1 failing findings, 2 usage/config error
`;

async function main(): Promise<void> {
  const args = (() => {
    try {
      const options = {
          yes: { type: 'boolean' }, json: { type: 'boolean' }, declarations: { type: 'boolean' }, verbose: { type: 'boolean' }, root: { type: 'string' }, config: { type: 'string' },
          base: { type: 'string' }, top: { type: 'string' }, 'strict-ledger': { type: 'boolean' }, force: { type: 'boolean' }, why: { type: 'string' }, rule: { type: 'string' }, site: { type: 'string' }, ratchet: { type: 'boolean' }, prune: { type: 'boolean' }, rebase: { type: 'boolean' }, migrate: { type: 'boolean' },
          changed: { type: 'boolean' }, agent: { type: 'boolean' }, sarif: { type: 'boolean' }, format: { type: 'string' }, hook: { type: 'string' }, hooks: { type: 'boolean' }, ci: { type: 'boolean' },
          family: { type: 'string', multiple: true }, preset: { type: 'string' }, decline: { type: 'string', multiple: true }, suggest: { type: 'boolean' }, version: { type: 'boolean' }, help: { type: 'boolean' },
          all: { type: 'boolean' }, broken: { type: 'boolean' }, file: { type: 'string' }, new: { type: 'boolean' }, debt: { type: 'boolean' },
          lang: { type: 'string' }, as: { type: 'string' }, port: { type: 'string' }, stdio: { type: 'boolean' }, watch: { type: 'boolean' },
          markdown: { type: 'boolean' }, since: { type: 'string' }, strict: { type: 'boolean' }, list: { type: 'boolean' },
          url: { type: 'string' }, routes: { type: 'string', multiple: true }, timeout: { type: 'string' }, 'no-pairs': { type: 'boolean' }, only: { type: 'string', multiple: true }, 'no-probe': { type: 'boolean' }, judge: { type: 'boolean' }, probe: { type: 'string', multiple: true }, 'probe-budget': { type: 'string' }, scope: { type: 'string' }, 'record-probe': { type: 'string' }, max: { type: 'string' }, width: { type: 'string' }, narrow: { type: 'string' }, press: { type: 'string' }, wait: { type: 'string' }, picture: { type: 'string' }, live: { type: 'boolean' }, 'text-size': { type: 'string' }, system: { type: 'boolean' }, tokens: { type: 'boolean' },
          'no-open': { type: 'boolean' }, pick: { type: 'string' }, token: { type: 'string' }, done: { type: 'string' }, overlay: { type: 'boolean' }, write: { type: 'boolean' }, roles: { type: 'boolean' }, origin: { type: 'string' }, 'served-root': { type: 'string' },
      } as const;
      // Probe command with all value-taking flags known; --agent is an install
      // target only for install, and remains a boolean report flag elsewhere.
      // the commands a person writes now, turned into the ones that do the job (cli-commands.ts)
      // a token's name starts with dashes: `--token --color-ink` means the name, as `--token=--color-ink` does
      const raw = process.argv.slice(2).flatMap((arg, i, all) => arg === '--token' && all[i + 1]?.startsWith('--') ? [] : all[i - 1] === '--token' && arg.startsWith('--') ? [`--token=${arg}`] : [arg]);
      const argv = route(raw, flag => flag === 'compare' || (flag === 'agent' ? process.argv.includes('install') : (options as Record<string, { type: string }>)[flag]?.type === 'string'));
      const probe = parseArgs({ args: argv, options: { ...options, agent: { type: 'string', multiple: true } }, strict: false, allowPositionals: true });
      return parseArgs({ args: argv,
        options: { ...options, agent: probe.positionals[0] === 'install' ? { type: 'string', multiple: true } : { type: 'boolean' },
          // craft writes its SARIF to a file; check prints it
          ...(probe.positionals[0] === 'craft' ? { sarif: { type: 'string' } } : {}),
          // shape --site is the whole site, not a value
          ...(probe.positionals[0] === 'shape' ? { site: { type: 'boolean' }, dry: { type: 'boolean' }, changes: { type: 'boolean' } } : {}) } as typeof options & { agent: { type: 'boolean' } },
        allowPositionals: true,
        strict: true,
      });
    } catch (error) {
      const problem = error as Error & { code?: string };
      const flag = /['"](-[^'" =]+)/.exec(problem.message)?.[1];
      if (problem.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' && flag) {
        throw new UsageError(unknownName('option', flag, [...new Set(Object.values(commandFlags).flat())].map(name => '--' + name)));
      }
      throw new UsageError(`${flag ? `Option ${flag} needs ${problem.message.includes('argument missing') ? 'a value' : 'a valid value'}.` : 'Could not read these options.'}\n  → plumber --help`);
    }
  })();
  // the person's open notes are said under the agent list's first line, so an agent at work hears of them (notes.ts)
  const withNotes = async (text: string, root: string): Promise<string> => {
    const open = (await (await import('./notes.js')).openNotes(root)).length;
    if (!open) return text;
    const at = text.indexOf('\n');
    return `${text.slice(0, at)}\nThe person left ${open === 1 ? 'a note' : `${open} notes`} for you on their page: run plumber fix --notes.${text.slice(at)}`;
  };
  // --agent shows the most urgent problem groups first, ten at a time unless asked (`--top 25`, `--top all`)
  const agentTop = (): number => {
    const top = args.values.top as string | undefined;
    if (top === undefined) return AGENT_TOP;
    if (top === 'all') return Infinity;
    if (!/^[1-9]\d*$/.test(top)) throw new UsageError('--top must be a number of problem groups, or all.');
    return Number(top);
  };
  if (args.values.help) { process.stdout.write(help); return; }
  if (args.values.version) { process.stdout.write(`${tool.version}\n`); return; }
  const command = args.positionals[0] ?? 'check';
  // Bare `plumber` (only a folder or config named) is the newcomer's path; any other flag asks for a report as before
  const bare = args.positionals.length === 0 && Object.keys(args.values).every(flag => ['root', 'config', 'no-open', 'yes'].includes(flag));
  const deciding = command === 'decisions';
  const listingHabits = command === 'habits';
  const explaining = command === 'explain';
  const suggesting = command === 'imitation';
  const comparingTokens = command === 'parity';
  const mutating = ['init', 'baseline', 'accept', 'accept-decisions', 'ledger'].includes(command);
  const inspecting = command === 'show' || command === 'why';
  const families = ['spacing', 'color', 'radius', 'type', 'motion', 'elevation', 'size', 'z', 'opacity'];
  const familyArgs: string[] = args.values.family ?? [];
  const family = familyArgs.at(-1);
  if (familyArgs.length && !(deciding || ['check', 'propose', 'init', 'align'].includes(command))) throw new UsageError('--family requires plumber check, decisions, propose or init and a known family.\n  → plumber check --help');
  if (familyArgs.length && (deciding || command === 'check') && (familyArgs.length > 1 || !families.includes(family!))) throw new UsageError('--family requires plumber check or decisions and a known family.\n  → plumber check --help');
  if (command === 'propose' && familyArgs.length && (familyArgs.length > 1 || !proposalFamilies.includes(family as never))) throw new UsageError(`--family takes one of ${proposalFamilies.join(', ')}.\n  → plumber system --propose --family type`);
  if (command === 'init') for (const item of familyArgs) {
    const [name, answer, ...rest] = item.split('=');
    if (!proposalFamilies.includes(name as never) || rest.length || answer !== undefined && !['keep', 'skip'].includes(answer)) throw new UsageError(`--family ${item}: use a family (${proposalFamilies.join(', ')}) with keep or skip.\n  → plumber init --family type=skip`);
  }
  if (args.values.decline?.length && command !== 'propose') throw new UsageError('--decline requires plumber system --propose.\n  → plumber system --propose --decline spacing=13px');
  if (args.values.decline?.length && args.values.write) throw new UsageError('Choose --decline or --write.\n  → plumber system --propose --write');
  if (!Object.hasOwn(commandFlags, command)) throw new UsageError(unknownName('command', command, [...publicCommands]));
  if (command === 'craft' || command === 'census' ? false : command === 'shape' ? false : (explaining || inspecting || comparingTokens || command === 'fix' || command === 'apply') ? args.positionals.length !== 2 : command === 'accept' || command === 'undo' ? args.positionals.length > 2 : args.positionals.length > 1) {
    throw new UsageError(`Unexpected arguments for ${sayCommand(command)}.\n  → plumber --help`);
  }
  if (args.values.json && ['install', 'doctor'].includes(command)) throw new UsageError(`${sayCommand(command)} prints text; remove --json.\n  → ${sayCommand(command)}`);
  if (command === 'serve' && (args.values.json || args.values.verbose)) throw new UsageError('Serve uses JSON responses. Omit --json and --verbose.\n  → plumber serve');
  for (const flag of Object.keys(args.values)) if (!commandFlags[command]!.includes(flag) && !(bare && flag === 'yes')) {
    const commands = [...new Set(Object.keys(commandFlags).filter(name => commandFlags[name]!.includes(flag)).map(name => sayCommand(name)))];
    throw new UsageError(`--${flag} requires ${commands.join(' or ')}.\n  → plumber --help`);
  }
  if (args.values.format !== undefined && args.values.format !== (comparingTokens ? 'dtcg' : 'github')) throw new UsageError(comparingTokens ? '--format supports dtcg for plumber system --compare.\n  → plumber system --compare tokens.json --format dtcg' : '--format supports github.\n  → plumber check --format github');
  if (command !== 'craft' && [args.values.json, args.values.sarif, args.values.agent, !comparingTokens && args.values.format !== undefined].filter(Boolean).length > 1) throw new UsageError('Choose one of --json, --sarif, --agent, or --format github.\n  → plumber check --json');
  if (args.values.json && args.values.markdown) throw new UsageError('Choose --json or --markdown.\n  → plumber check --trend --markdown');
  if (args.values.since?.trim() === '') throw new UsageError('Provide a non-empty Git ref for --since.\n  → plumber check --trend --since HEAD');
  if (comparingTokens && !args.positionals[1]?.trim()) throw new UsageError('Provide a token export path for plumber system --compare.\n  → plumber system --compare tokens.json');
  if (args.values.hook !== undefined && (!hookAgents.includes(args.values.hook as HookAgent) || !args.values.agent)) throw new UsageError('--hook takes claude or cursor, with --agent.\n  → plumber check --changed --agent --hook claude');
  if (args.values.changed && args.values.base !== undefined) throw new UsageError('Choose --changed (HEAD) or --base.\n  → plumber check --changed');
  const installAgents = validateAgents(Array.isArray(args.values.agent) ? args.values.agent : []);
  if (args.values.write && command !== 'propose' && command !== 'align' && command !== 'shape' && (!args.values.overlay || args.values.list)) throw new UsageError('--write requires install --overlay; omit --list.\n  → plumber install --overlay --write');
  if (command === 'install' && args.values.overlay && (args.values.hooks || args.values.ci || installAgents.length)) throw new UsageError('Install --overlay sets up host wiring only; omit --hooks, --ci and --agent.\n  → plumber install --overlay');
  if (args.values.hooks && installAgents.length) throw new UsageError('Use install --agent for selected agents and their hooks; --hooks installs both hooks only.\n  → plumber install --hooks');
  if (args.values.hooks && args.values.ci) throw new UsageError('Choose install --hooks for hooks only, or install --ci for agents, docs and CI.\n  → plumber install --ci');
  if (suggesting && !args.values.suggest) throw new UsageError('Use plumber system --imitation to report candidate fingerprints.\n  → plumber system --imitation');
  if (args.values.base?.trim() === '') throw new UsageError('Provide a non-empty Git ref for --base.\n  → plumber check --base HEAD');
  for (const name of ['root', 'config', 'served-root'] as const) {
    if (args.values[name]?.trim() === '') throw new UsageError(`Provide a non-empty path for --${name}.\n  → plumber --help`);
  }
  // craft reads a running page, not the project: no workspace to choose, the root only shortens paths
  const project = bare ? await (await import('./onboarding/gates.js')).chooseProject(args.values.root) : command === 'craft' || command === 'census' || command === 'shape' ? { root: resolve(args.values.root ?? process.cwd()), notice: '' } : command === 'undo' ? await (await import('./undo-root.js')).undoProject(args.values.root) : await cliProject(args.values.root, command === 'state');
  if (project.notice) process.stderr.write(project.notice);
  // whatever wrote the cache (the bare look, a check, the compile cache), it is never committed: its .gitignore is there
  // when the command ends, even when no check cache was written (crafting-ui: 70 MB left for git add .)
  // An empty folder (a setup that failed before writing anything) gets nothing: a command that stopped writes no file
  process.once('exit', () => {
    const directory = cacheDirectory(project.root);
    if (cacheExists(directory) && readdirSync(directory).some(name => name !== '.gitignore')) ignoreCache(project.root);
  });
  const options = {
    // Agent edits need a single matching value, not a family's token inventory.
    // `why <key>` (run as `show`) names a finding as `check --agent` prints it, one per copied value
    verbose: args.values.verbose === true || args.values.agent === true || command === 'show',
    root: project.root,
    ...(args.values.config === undefined ? {} : { config: args.values.config }),
  };
  // Words for a person: every command printed is one this project can run as printed (`pnpm exec plumber init`), not
  // `plumber init`, which only a global install runs. JSON, SARIF, agent output and the server keep their own text.
  if (!args.values.json && !args.values.sarif && !args.values.agent && args.values.format === undefined && command !== 'serve' && !args.values.stdio) {
    const runner = runnerOf(options.root), write = process.stdout.write.bind(process.stdout) as (chunk: unknown, ...rest: unknown[]) => boolean;
    printWith(runner);
    process.stdout.write = ((chunk: unknown, ...rest: unknown[]) => write(typeof chunk === 'string' ? runnable(chunk, runner) : chunk, ...rest)) as typeof process.stdout.write;
  }
  // an edit hook: the edit is read from stdin, and an edit outside this project (another package of the repository)
  // is not this check's to judge, so it says nothing
  const hook = args.values.hook as HookAgent | undefined;
  const edited = hook ? editedFile(await readHookInput()) : undefined;
  if (hook && !editInside(resolve(options.root), edited)) return;
  let prepared = false;
  const prepare = async () => {
    if (prepared || command === 'doctor') return;
    profileProgress('phase:config');
    const notice = await prepareCliAnalysis(options.root, options.config, command === 'try');
    prepared = true;
    if (notice) process.stderr.write(notice);
  };
  const analyzing = <T>(run: () => Promise<T>) => withCliProgress(options.root,
    !!(args.values.json || args.values.agent || args.values.sarif || args.values.format === 'github' || args.values.watch || command === 'serve'), async () => { await prepare(); return run(); });
  migrationNotice(resolve(options.root ?? process.cwd()), options.config);
  if (bare) {
    const { runBare } = await import('./onboarding/path.js');
    await runBare({ root: options.root, ...(options.config ? { config: options.config } : {}), prepare, noOpen: args.values['no-open'] === true, yes: args.values.yes === true, report: () => analyzing(() => check({ ...options })) });
    return;
  }
  if (command === 'presets') {
    const loaded = await loadConfig(resolve(options.root ?? process.cwd()), options.config);
    process.stdout.write(args.values.json ? `${JSON.stringify(loaded.presets ?? [], null, 2)}\n` :
      loaded.presets?.length ? loaded.presets.map(preset => `${preset.name}  ${count(preset.decisions, 'token')} (${preset.exported} published), ${count(preset.components.contracts.length, 'contract')}, ${count(preset.imitation.length, 'fingerprint')}, ${count(preset.habits.length, 'habit')}\n` +
        `  source: ${preset.source}\n  components: ${preset.components.from.join(', ') || 'none'}\n` +
        `  contracts: ${preset.components.contracts.join(', ') || 'default ownership'}\n  fingerprints: ${preset.imitation.join(', ') || 'none'}\n  habits: ${preset.habits.join(', ') || 'none'}\n  markers: ${preset.markers.join(', ') || 'none'}\n`).join('') : 'No presets loaded.\n');
    return;
  }
  if (command === 'spec') {
    // The craft spec in effect (docs/briefs/craft-spec.md): the standard, the project's config over it, and where each value came from
    const root = resolve(options.root ?? process.cwd());
    const loaded = await loadConfig(root, options.config);
    const { projectSpec, formatSpec } = await import('./craft-spec.js');
    const spec = await projectSpec(root, loaded.value);
    const only = args.values.rule;
    if (only !== undefined && !spec.principles.some(p => p.rules.some(r => r.id === only || r.short === only))) throw new UsageError(`Unknown craft rule ${only}.\n  → plumber system --spec`);
    process.stdout.write(args.values.json ? `${JSON.stringify(only ? { ...spec, principles: spec.principles.map(p => ({ ...p, rules: p.rules.filter(r => r.id === only || r.short === only) })).filter(p => p.rules.length) } : spec, null, 2)}\n`
      : formatSpec(spec, loaded.path ? relative(root, loaded.path) : null, only, new Set((loaded.value.habits ?? []).map(habit => typeof habit === 'string' ? habit : habit.id))));
    return;
  }
  if (command === 'state') {
    // Names the starting state of the project from evidence (docs/briefs/onboarding.md). Reads only; a workspace root lists its apps.
    const { readState, formatState } = await import('./onboarding/state.js');
    const state = await withCliProgress(options.root, !!args.values.json, () => readState({ root: options.root, ...(options.config ? { config: options.config } : {}) }));
    process.stdout.write(args.values.json ? `${JSON.stringify(state, null, 2)}\n` : formatState(state, rows => table(rows, [{ width: 9 }, { weight: 2 }, { width: 5, align: 'right' }, { width: 9, ink: 'dim' }])));
    return;
  }
  if (command === 'align') {
    // a design system fitted to the app, for each kind that is missing or incoherent (docs/briefs/token-jobs.md §13)
    const { alignment, formatAlignment, writeOffer } = await import('./onboarding/align.js');
    const kinds = ['spacing', 'type', 'color'];
    if (family && !kinds.includes(family)) throw new UsageError(`--family takes one of ${kinds.join(', ')}.\n  → plumber system --align --family spacing`);
    const report = await withCliProgress(options.root, !!args.values.json, async () => (await import('./onboarding/propose.js')).checkProject(options.root, options.config));
    const found = alignment(options.root, report, family as never);
    if (args.values.write) {
      const pick = Number(args.values.pick);
      if (!family || !Number.isInteger(pick) || pick < 1) throw new UsageError('Say which offer to write.\n  → plumber system --align --family spacing --pick 1 --write');
      const kind = found.kinds.find(k => k.kind === family);
      if (kind && !kind.offers.length) throw new UsageError(kind.left ?? `Nothing to offer for ${family}.`);
      const wrote = await writeOffer(options.root, found, family as never, pick);
      const { keepApplied } = await import('./cli-apply.js');
      const id = await keepApplied(options.root, `the ${kind!.offers[pick - 1]!.name} for ${family}`, [{ file: wrote.file, before: wrote.before }]);
      // honest about what happens next: places on the old tokens don't move by themselves, and a project that keeps a
      // ledger sees the new tokens as decisions it hasn't accepted yet
      const { existsSync } = await import('node:fs');
      const ledger = existsSync(statePath(options.root, 'ledger.jsonl'));
      process.stdout.write(`Wrote ${wrote.added.length} tokens to ${wrote.file}, each with its job: ${wrote.added.slice(0, 8).join(', ')}${wrote.added.length > 8 ? ` and ${wrote.added.length - 8} more` : ''}.\n` +
        `${kind!.health.rating === 'incoherent' ? `Your old tokens stay, and the places that use them keep them: until those places move to the new tokens, plumber system --state still rates your ${family === 'color' ? 'colours' : family === 'type' ? 'text sizes' : 'spacing'} as not holding together. ` : ''}Hard-coded values are offered the new tokens by plumber check --rule provenance --family ${family}.\n` +
        `${ledger ? 'Accept the new tokens as your decisions: plumber ledger accept --decisions\n' : ''}Undo: plumber fix --undo ${id}\n`);
      return;
    }
    process.stdout.write(args.values.json ? `${JSON.stringify(found, null, 2)}\n` : formatAlignment(found));
    return;
  }
  if (command === 'propose') {
    // Chaos to system: harvest, cluster, ladder, name. Reads only, unless --write puts the tokens in your theme.
    const { loadProposal, formatProposal } = await import('./onboarding/propose.js');
    if (args.values.decline?.length) {
      const { declineValues } = await import('./onboarding/decline.js');
      process.stdout.write(await declineValues(options.root, args.values.decline));
      return;
    }
    if (args.values.roles) {
      // colours set light and dark by hand at each place, written as one role each and the places moved onto them
      const { darkPairs, planRoles, applyRoles, describeRoles } = await import('./onboarding/dark-pairs.js');
      const { proposal, report } = await analyzing(() => loadProposal(options.root, options.config ? { config: options.config } : {}));
      if (!report || !proposal.target || !proposal.shape) { process.stdout.write(`Nothing to write. ${proposal.blocked?.sentence ?? 'The project has no theme stylesheet to write to.'}\n`); return; }
      const plan = await planRoles(options.root, darkPairs(report), proposal.target.file, proposal.shape);
      if ('refused' in plan) { process.stdout.write(`Nothing to write. ${plan.refused}\n`); return; }
      await applyRoles(options.root, plan);
      process.stdout.write(describeRoles(plan));
      return;
    }
    if (args.values.write) {
      const { proposeAndWrite } = await import('./onboarding/write.js');
      const { text } = await analyzing(() => proposeAndWrite(options.root, { ...(options.config ? { config: options.config } : {}), ...(family ? { family: family as never } : {}) }));
      process.stdout.write(text);
      return;
    }
    const { proposal, report } = await withCliProgress(options.root, !!args.values.json, () => loadProposal(options.root, { ...(options.config ? { config: options.config } : {}), ...(family ? { family: family as never } : {}) }));
    // light and dark set by hand at each place: one role per pair (colour only)
    const { darkPairs, formatDarkPairs } = await import('./onboarding/dark-pairs.js');
    const pairs = report && (!family || family === 'color') ? darkPairs(report) : null;
    process.stdout.write(args.values.json ? `${JSON.stringify(pairs ? { ...proposal, darkPairs: pairs } : proposal, null, 2)}\n` : formatProposal(proposal, rows => table(rows, [{ width: 18 }, { weight: 1 }, { width: 5, align: 'right' }, { width: 4, align: 'right' }, { width: 22, ink: 'dim' }, { weight: 2, ink: 'dim' }])) + (pairs ? formatDarkPairs(pairs, rows => table(rows, [{ width: 22 }, { width: 26 }, { width: 6, align: 'right' }, { weight: 1, ink: 'dim' }])) : ''));
    return;
  }
  if (command === 'craft') {
    // The craft engine over a running dev server's pages, in headless Chromium (docs/briefs/craft-engine.md, layer 5)
    // no address: the dev server started in this project, found by its folder (dev-server.ts)
    if (!args.values.url?.trim()) {
      const { findDevServer } = await import('./dev-server.js');
      const servers = await findDevServer(options.root);
      if (!servers.length) throw new UsageError(`No dev server is running for this project: nothing started in ${options.root} serves a page.\n  → start it (${(await import('./runner.js')).devCommand(options.root)}), then run this again, or pass its address: plumber check --page --url http://localhost:5173/`);
      args.values.url = servers[0]!.url;
      process.stderr.write(`Checking ${servers[0]!.url}, the dev server running in this project${servers.length > 1 ? ` (also running: ${servers.slice(1).map(s => s.url).join(', ')}; --url picks one)` : ''}.\n`);
    }
    try { new URL(args.values.url); } catch { throw new UsageError(`--url ${args.values.url}: not an address.\n  → plumber check --url http://localhost:5173/`); }
    const timeout = args.values.timeout === undefined ? 60000 : Number(args.values.timeout);
    if (!Number.isInteger(timeout) || timeout < 1000) throw new UsageError('--timeout is milliseconds, at least 1000.\n  → plumber check --url <address> --timeout 60000');
    const sarifFile = (args.values.sarif as unknown as string | boolean | undefined);
    if (sarifFile !== undefined && (typeof sarifFile !== 'string' || !sarifFile.trim())) throw new UsageError('--sarif needs a file to write.\n  → plumber check --url <address> --sarif craft.sarif');
    const routes = [...(args.values.routes ?? []), ...args.positionals.slice(1)].flatMap(route => route.split(',')).filter(Boolean);
    const { craftRun, craftFindings, craftReport, formatCraft, lostSaid } = await import('./craft-run.js');
    const asked = args.values.probe ?? [];
    if (asked.some(name => name !== 'drag')) throw new UsageError('--probe takes drag, the one gesture that is not tried unless asked (a drag can move things).\n  → plumber check --url <address> --probe drag');
    const budget = args.values['probe-budget'] === undefined ? 24 : Number(args.values['probe-budget']);
    if (!Number.isInteger(budget) || budget < 1) throw new UsageError('--probe-budget is how many elements to try per kind of gesture, at least 1.\n  → plumber check --url <address> --probe-budget 24');
    // the config's `exclude`: folders the person left out are left out of the page check too (0.12.0-rc.2 review)
    let left: ((file: string) => boolean) | undefined;
    try { left = (await import('./project.js')).excludedBy(options.root, (await loadConfig(options.root, options.config)).value); }
    catch (error) { process.stderr.write(`The config couldn't be read, so nothing is left out of the page check: ${String((error as Error).message ?? error).split('\n')[0]}\n`); }
    const pages = await craftRun({ url: args.values.url, routes: routes.length ? routes : ['/'], root: options.root, timeout, ...(left ? { left } : {}), pairs: !args.values['no-pairs'], probe: !args.values['no-probe'], ...(args.values.only?.length ? { only: args.values.only.flatMap(v => v.split(',')).filter(Boolean) } : {}), probeBudget: budget, probeDrag: (args.values.probe ?? []).includes('drag'), judge: !!args.values.judge, ...(args.values.scope ? { scope: args.values.scope } : {}), ...(args.values['record-probe'] ? { recordProbe: resolve(args.values['record-probe']) } : {}) });
    await (await import('./session/styled-css.js')).loadClassCss();
    const findings = craftFindings(pages, options.root);
    await confirmWhereWritten(findings, pages, options.root);
    // the fixes plumber can write, kept for `plumber fix p…` (cli-apply.ts); kept even when there are none, so the pages
    // this check read lose fixes from an earlier check that it no longer offers
    {
      // where each fix's element is, for its after picture: the page it was read on, and its place there
      const { pageFixPlaces } = await import('./craft-run.js');
      await (await import('./cli-apply.js')).keepPageFixes(options.root, findings, pageFixPlaces(pages, options.root), new Set(pages.filter(page => !page.complete || page.unanswered || page.lost?.length).map(page => page.url)));
    }
    if (typeof sarifFile === 'string') {
      const { atomicWrite } = await import('./atomic-write.js');
      await atomicWrite(resolve(sarifFile), `${JSON.stringify(sarif(craftReport(options.root, findings)), null, 2)}\n`);
    }
    // the spec every route was judged against is one object: said once, not per route
    const spec = pages.find(page => page.spec)?.spec ?? null;
    // each finding plumber can write says the key `plumber fix` takes (it was only in the text report)
    const keyed = findings.map(finding => finding.apply ? { ...finding, fixKey: finding.apply.key } : finding);
    process.stdout.write(args.values.json ? `${JSON.stringify({ schemaVersion: 1, tool, root: options.root, spec, routes: pages.map(({ spec: _s, ...page }) => page), findings: keyed }, null, 2)}\n`
      : args.values.agent ? (await import('./craft-agent.js')).formatCraftAgent(findings, options.root) : formatCraft(pages, findings, options.root));
    {
      // what the total covers, beside the per-page counts above it on stderr: those add up to more when a header found on
      // every page, or one token short in many places, is one finding here (238 against 206, MetalUI 0.12.0-rc.6 review)
      const sum = pages.reduce((n, page) => n + (page.count ?? page.findings.length), 0), by = (s: string) => findings.filter(f => f.severity === s).length;
      const kinds = [[by('error'), 'error'], [by('warn'), 'warning'], [by('info'), 'note']].filter(([n]) => n).map(([n, word]) => `${n} ${word}${n === 1 ? '' : 's'}`).join(', ');
      if (pages.length) process.stderr.write(`${findings.length} finding${findings.length === 1 ? '' : 's'} in all${kinds ? ` (${kinds})` : ''}${pages.length > 1 && sum !== findings.length ? `. The page counts above add up to ${sum}: a place found on several pages is one finding here` : ''}.\n`);
    }
    // a page whose read ran out of time is short, not clean: said after the total, and the check fails (exit 2) since it
    // didn't do its job (MetalUI rc.11 review: two pages printed "0 findings" with 0 elements read, and nothing said so)
    // so is a page that lost a view its checks asked for (larger text, dark): those checks didn't run
    const short = pages.filter(page => !page.complete || page.unanswered || page.lost?.length);
    const why = (page: import('./craft-run.js').CraftPage) => [...(page.complete ? [] : [`${page.read} element${page.read === 1 ? '' : 's'} read`]), ...(page.unanswered ? [`${page.unanswered} question${page.unanswered === 1 ? '' : 's'} unanswered`] : []), ...(page.lost?.length ? [`${lostSaid(page.lost)} lost`] : [])].join(', ');
    if (short.length) process.stderr.write(`✗ ${short.length} of ${pages.length} page${pages.length === 1 ? '' : 's'} ${short.length === 1 ? 'was' : 'were'}n't read to the end (${short.map(page => `${page.route}: ${why(page)}`).join('; ')}). ${short.length === 1 ? 'Its count is' : 'Their counts are'} short, not clean. Run the check again once the dev server is up and idle${short.some(page => !page.complete) ? ', or raise --timeout' : ''}.\n`);
    process.exitCode = short.length ? 2 : findings.some((finding) => finding.severity === 'error') ? 1 : 0;
    return;
  }
  if (command === 'shape') {
    // The shape of one page of a running dev server: what it is made of, what misses that, and where the eye is
    // pulled, read in headless Chromium (overlay/src/shape/run.js). It judges nothing: every miss is worth a look.
    // A project can run more than one server (an app and its worker): the first whose page draws anything is read.
    let found: string[] = [];
    if (!args.values.url?.trim()) {
      const { findDevServer } = await import('./dev-server.js');
      const servers = await findDevServer(options.root);
      if (!servers.length) throw new UsageError(`No dev server is running for this project: nothing started in ${options.root} serves a page.\n  → start it (${(await import('./runner.js')).devCommand(options.root)}), then run this again, or pass its address: plumber shape --url http://localhost:5173/`);
      args.values.url = servers[0]!.url;
      found = servers.map(s => s.url);
    }
    let address: string;
    try { address = new URL(args.positionals[1] ?? '', args.values.url).href; } catch { throw new UsageError(`--url ${args.values.url}: not an address.\n  → plumber shape --url http://localhost:5173/`); }
    const whole = (name: 'timeout' | 'width' | 'narrow' | 'wait' | 'text-size', fallback: number | null, least: number, what: string): number | null => {
      const given = args.values[name];
      if (given === undefined) return fallback;
      const n = Number(given);
      if (!Number.isInteger(n) || n < least) throw new UsageError(`--${name} is ${what}, at least ${least}.\n  → plumber shape --${name} ${Math.max(least, fallback ?? 390)}`);
      return n;
    };
    const ask = { address, timeout: whole('timeout', 60000, 1000, 'milliseconds')!, width: whole('width', 1440, 200, 'how wide the page is read, in pixels')!, narrow: whole('narrow', null, 200, 'a second width to read the page at, in pixels'), text: whole('text-size', null, 17, 'the text size a person sets in their browser, in pixels, larger than its 16'),
      wait: whole('wait', 1500, 0, 'milliseconds to let the page settle')!, press: args.values.press ?? null, picture: args.values.picture ?? null };
    if (args.values.live) {
      // The reading on the page itself, in a window: the page's own lines drawn over it, the first miss lit, the
      // fix played as a move. It needs a screen, so it is its own launch and not the headless one.
      const { chromium } = await import('playwright').catch(() => { throw new UsageError('plumber shape --live needs Playwright.\n  → npm i -D playwright && npx playwright install chromium'); }) as unknown as { chromium: import('playwright').BrowserType };
      const executablePath = process.env.PLUMBER_CHROMIUM || process.env.PLUMB_CHROMIUM || undefined;
      const window = await chromium.launch({ headless: false, ...(executablePath ? { executablePath } : {}) }).catch((error: Error) => { throw new UsageError(`A browser window could not be opened: ${error.message.split('\n')[0]}\n  → npx playwright install chromium`); });
      const { shapeLive } = await import('../overlay/src/shape/run.js');
      // W in the view writes the tidy into the code, as `plumber shape --write` does: the page is read in a headless
      // browser of its own, so the window you are looking at is not touched; U takes it back, as `plumber fix --undo`
      const writer = {
        write: async (at: { address: string; width?: number }) => {
          const { readShapeWrite, planShapeWrite, describeShapeWrite, applyShapeWrite, groupReasons } = await import('./shape-write.js');
          const { launchChromium } = await import('./craft-run.js');
          const headless = await launchChromium();
          let reading;
          try { reading = await readShapeWrite(headless, { address: at.address, width: at.width ?? ask.width, wait: ask.wait, timeout: ask.timeout }); } finally { await headless.close(); }
          const plan = await planShapeWrite(options.root, reading);
          const done = plan.files.length ? await applyShapeWrite(options.root, plan) : { id: '', files: [] as string[] };
          process.stdout.write(`${describeShapeWrite(plan)}${done.id ? `Written to ${done.files.length} ${done.files.length === 1 ? 'file' : 'files'}.\n  → take it back: plumber fix --undo ${done.id} (or U in the window)\n` : ''}`);
          // (`reasons`: what was not written, a line a kind of reason, with the pieces it held back)
          return { edits: plan.edits.length, files: done.files.length, skipped: plan.skipped.map(s => s.reason), reasons: groupReasons(plan.skipped).map(g => ({ reason: g.reason, n: g.n, pieces: g.pieces })), id: done.id };
        },
        undo: async (id: string) => {
          const { undoApplied } = await import('./cli-apply.js');
          const said = await undoApplied(options.root, id);
          process.stdout.write(said);
          return { said };
        },
        // G in the view: the layout chosen, as class changes the page read on itself (src/shape-layout-write.ts)
        layout: async (want: import('./shape-layout-write.js').LayoutAsk) => {
          const { planLayoutWrite, describeLayoutWrite, applyLayoutWrite } = await import('./shape-layout-write.js');
          const plan = await planLayoutWrite(options.root, want);
          const done = plan.files.length ? await applyLayoutWrite(options.root, plan) : { id: '', files: [] as string[] };
          process.stdout.write(`${describeLayoutWrite(plan)}${done.id ? `Written to ${done.files.length} ${done.files.length === 1 ? 'file' : 'files'}.\n  → take it back: plumber fix --undo ${done.id} (or U in the window)\n` : ''}`);
          return { edits: plan.edits.length, files: done.files.length, skipped: plan.skipped.map(x => `${x.piece}: ${x.reason}`), id: done.id };
        },
        // M in the view: the values changed by hand, as the page's own classes on the lines that draw them
        // (src/shape-edit-write.ts)
        edit: async (want: import('./shape-edit-write.js').EditAsk) => {
          const { planEditWrite, describeEditWrite, applyEditWrite } = await import('./shape-edit-write.js');
          const plan = await planEditWrite(options.root, want);
          const done = plan.files.length ? await applyEditWrite(options.root, plan) : { id: '', files: [] as string[] };
          // a dry ask or a look writes nothing and says nothing here: the view shows its answer (the `check` and `look`
          // asks below are the same with their answer as data)
          if (!plan.dry) process.stdout.write(`${describeEditWrite(plan)}${done.id ? `Written to ${done.files.length} ${done.files.length === 1 ? 'file' : 'files'}.\n  → take it back: plumber fix --undo ${done.id} (or U in the window)\n` : ''}`);
          return { edits: plan.edits.length, files: done.files.length, skipped: plan.skipped.map(x => `${x.piece}: ${x.reason}`), id: done.id, ...(plan.proof && done.id ? { proof: plan.proof.file } : {}) };
        },
        // L in M: where an edit would land at the level chosen, written nowhere and said nowhere (src/shape-edit-write.ts)
        check: async (want: import('./shape-edit-write.js').EditAsk) => {
          const { checkEditWrite } = await import('./shape-edit-write.js');
          return checkEditWrite(options.root, want);
        },
        // and which of the site's pages use a token, as data (src/shape-edit-level.ts), kept for the token's proof
        look: async (want: import('./shape-edit-level.js').LookAsk) => {
          const { lookSitePages } = await import('./shape-edit-level.js');
          return lookSitePages(await (await import('node:fs/promises')).realpath(options.root), want);
        },
      };
      try {
        await shapeLive(window, { address, wait: ask.wait, timeout: ask.timeout, writer, said: found => process.stdout.write(`${address} is open in a window, with ${found.lines} ${found.lines === 1 ? 'line' : 'lines'} it keeps drawn over it and ${found.misses} ${found.misses === 1 ? 'thing' : 'things'} worth a look.\n  → and ← walk them. Enter plays the fix as a preview, and again puts it back. Esc clears the page. Close the window to end.\n`) });
      } finally { await window.close().catch(() => {}); }
      return;
    }
    const { launchChromium } = await import('./craft-run.js');
    const { shapeRun, shapeSite, formatShape, formatSite, formatSystem, formatSiteSystem, formatTokens, pooled } = await import('../overlay/src/shape/run.js');
    // Several routes: the site's pages read together, each as it is and what they say differently (section 25)
    const routes = args.positionals.slice(1);
    if (args.values.site) {
      // The whole site in one touch (src/shape-site.ts): its routes found from the dev server and the router files,
      // read together, the tidy written as one change (one undo), and a page of before and after pictures as proof.
      // Without --write (or with --dry) it is the plan only.
      const max = args.values.max === undefined ? 40 : Number(args.values.max);
      if (!Number.isInteger(max) || max < 1) throw new UsageError('--max is how many routes to read at most, at least 1.\n  → plumber shape --site --max 80');
      const { shapeSiteCommand } = await import('./shape-site.js');
      await shapeSiteCommand({ root: options.root, url: args.values.url!, seeds: routes.map(r => new URL(r, args.values.url).pathname), write: Boolean(args.values.write) && !(args.values as { dry?: boolean }).dry, tokens: Boolean(args.values.tokens), open: !args.values['no-open'], json: Boolean(args.values.json), max, width: ask.width, wait: ask.wait, timeout: ask.timeout });
      return;
    }
    if (args.values.write) {
      // The tidier sheet written into the code (src/shape-write.ts): every route given is read, so a line drawn on
      // several pages is changed only when every page asks the same of it. --tokens also writes the role tokens.
      const { readShapeWrite, planShapeWrite, describeShapeWrite, applyShapeWrite } = await import('./shape-write.js');
      const browser = await launchChromium();
      const readings = [];
      try { for (const route of routes.length ? routes : ['']) readings.push(await readShapeWrite(browser, { address: new URL(route, args.values.url).href, width: ask.width, wait: ask.wait, timeout: ask.timeout })); } finally { await browser.close(); }
      const plan = await planShapeWrite(options.root, readings, { tokens: Boolean(args.values.tokens) });
      process.stdout.write(describeShapeWrite(plan));
      if (!plan.files.length) return;
      const done = await applyShapeWrite(options.root, plan);
      process.stdout.write(`\nWritten to ${done.files.length} ${done.files.length === 1 ? 'file' : 'files'}.\n  → take it back: plumber fix --undo ${done.id}\n`);
      return;
    }
    if ((args.values as { changes?: boolean }).changes) {
      // What each component does when things change, read as one test (overlay/src/shape/holds.js): the window at a
      // phone's width, the reader's larger text, and the content that can change in it (longer, empty, lists at
      // none, one and many), each break said in a designer's words and, with --picture, drawn.
      const { shapeHolds, formatHolds } = await import('../overlay/src/shape/holds-run.js');
      const browser = await launchChromium();
      let held;
      try { held = await shapeHolds(browser, { address, width: ask.width, narrow: ask.narrow ?? 390, text: ask.text ?? 24, wait: ask.wait, timeout: ask.timeout, pictures: ask.picture }); } finally { await browser.close(); }
      process.stdout.write(args.values.json ? `${JSON.stringify({ schemaVersion: 1, tool, ...held }, null, 2)}\n` : formatHolds(held));
      return;
    }
    if (routes.length > 1) {
      const browser = await launchChromium();
      let site;
      try { site = await shapeSite(browser, { ...ask, addresses: routes.map(r => new URL(r, args.values.url).href) }); } finally { await browser.close(); }
      process.stdout.write(args.values.json ? `${JSON.stringify({ schemaVersion: 1, tool, ...site }, null, 2)}\n` : args.values.tokens ? formatTokens(pooled(site) ?? { things: 0, address: routes.join(', ') }) : args.values.system ? formatSiteSystem(site) : formatSite(site));
      return;
    }
    const browser = await launchChromium();
    let reading;
    try {
      reading = await shapeRun(browser, ask);
      for (const other of found.slice(1)) {
        if (reading.things) break;
        const next = await shapeRun(browser, { ...ask, address: new URL(args.positionals[1] ?? '', other).href });
        if (next.things) reading = next;
      }
    } finally { await browser.close(); }
    const failed = Array.isArray(reading.failed) ? (reading.failed as string[]) : [];
    if (!reading.things) throw new UsageError(`Nothing is drawn at ${address}: the page is empty, still loading, or behind a sign-in.${failed.length ? ` While it loaded, ${failed.length === 1 ? 'a connection' : `${failed.length} connections`} failed (${failed.slice(0, 3).join(', ')}).` : ''}\n  → give it longer (plumber shape --wait 5000), or pass the page's address: plumber shape --url http://localhost:5173/`);
    if (found.length) process.stderr.write(`Reading ${reading.address}, ${found.length > 1 ? 'the dev server in this project that draws a page' : 'the dev server running in this project'}${found.length > 1 ? ` (also running: ${found.filter(url => !String(reading.address).startsWith(url)).join(', ')}; --url picks one)` : ''}.\n`);
    process.stdout.write(args.values.json ? `${JSON.stringify({ schemaVersion: 1, tool, ...reading }, null, 2)}\n` : args.values.tokens ? formatTokens(reading) : args.values.system ? formatSystem(reading) : formatShape(reading));
    if (ask.picture && !args.values.json) process.stderr.write(`Drawn over the page: ${ask.picture}-recipe.png and ${ask.picture}-eye.png\n`);
    return;
  }
  if (command === 'census') {
    // The project's text on every route, measured once and kept (src/census.ts): the type ladder is the project's
    if (!args.values.url?.trim()) throw new UsageError('Provide the dev server address for plumber system --url.\n  → plumber system --url http://localhost:5173/');
    try { new URL(args.values.url); } catch { throw new UsageError(`--url ${args.values.url}: not an address.\n  → plumber system --url http://localhost:5173/`); }
    const max = args.values.max === undefined ? 120 : Number(args.values.max);
    if (!Number.isInteger(max) || max < 1) throw new UsageError('--max is how many routes to read at most, at least 1.\n  → plumber system --url <address> --max 120');
    const timeout = args.values.timeout === undefined ? 30000 : Number(args.values.timeout);
    if (!Number.isInteger(timeout) || timeout < 1000) throw new UsageError('--timeout is milliseconds, at least 1000.\n  → plumber system --url <address> --timeout 30000');
    const routes = [...(args.values.routes ?? []), ...args.positionals.slice(1)].flatMap(route => route.split(',')).filter(Boolean);
    const { takeCensus } = await import('./census.js');
    const census = await takeCensus({ url: args.values.url, root: options.root, routes, max, timeout });
    // the ladder that census gives the project, as the overlay will be told it
    const { createSession } = await import('./session/index.js');
    const session = await createSession({ root: options.root, watch: false, ...(options.config ? { config: options.config } : {}) });
    let proposal;
    try { proposal = (await session.system({ scope: 'project' })).proposal; } finally { await session.close(); }
    const ladder = proposal.roles.map(role => { const step = proposal.ladder.find(l => l.role === role.name); return { role: role.name, size: step?.sizeText ?? (step?.size ?? role.bundle.size) + 'px', places: role.members.length }; });
    if (args.values.json) process.stdout.write(`${JSON.stringify({ schemaVersion: 1, tool, root: options.root, routes: census.routes, left: census.left, elements: census.entries.length, ladder, cost: proposal.cost }, null, 2)}\n`);
    else process.stdout.write([`React Plumber census: ${census.routes.length} ${census.routes.length === 1 ? 'route' : 'routes'}, ${census.entries.length} text elements`,
      ...census.routes.map(r => `  ${r.route}  ${r.elements}`), ...(census.left ? [`  … ${census.left} more ${census.left === 1 ? 'route' : 'routes'} found and not read (--max ${max})`] : []), '', `The project's text styles (${proposal.cost.sizesBefore} sizes now, ${proposal.cost.sizesAfter} after):`,
      ...ladder.map(l => `  ${l.role.padEnd(24)} ${String(l.size).padStart(6)}  ${l.places} ${l.places === 1 ? 'place' : 'places'}`)].join('\n') + '\n');
    return;
  }
  if (command === 'install' && args.values.overlay) {
    try { process.stdout.write(await installOverlay(resolve(options.root ?? process.cwd()), args.values.write)); }
    catch (error) {
      if (!(error instanceof UsageError)) throw error;
      // Manual host wiring is copyable code: retain its line breaks.
      process.stderr.write(formatUserError(error)); process.exitCode = 2;
    }
    return;
  }
  if (command === 'install' && args.values.hooks) { process.stdout.write(await installHooks(resolve(options.root ?? process.cwd()), undefined, args.values.list)); return; }
  if (command === 'install') { process.stdout.write(await installProject(resolve(options.root ?? process.cwd()), { list: args.values.list ?? false, ci: args.values.ci ?? false, agents: installAgents })); return; }
  // an agent takes a problem group the way the fix bar does, and undoes it the same way (cli-apply.ts)
  // the person's notes for their agent, written on the page (notes.ts)
  if (command === 'notes') {
    const notes = await import('./notes.js');
    if (args.values.done !== undefined) { const note = await notes.doneNote(options.root, args.values.done); process.stdout.write(`Done: ${note.id}, <${note.element}>. ${(await notes.openNotes(options.root)).length} left.\n`); return; }
    process.stdout.write(notes.formatNotes(await notes.openNotes(options.root)));
    return;
  }
  if (command === 'apply' || command === 'undo') {
    const { applyGroup, undoApplied } = await import('./cli-apply.js');
    const said = command === 'apply'
      ? await applyGroup({ root: options.root, ...(options.config === undefined ? {} : { config: options.config }), key: args.positionals[1]!, ...(args.values.token === undefined ? {} : { token: args.values.token }), ...(args.values.debt ? { debt: true } : {}) })
      : await undoApplied(options.root, args.positionals[1]);
    // the answer is out: end now. A connection to the running plumber stays open about 4 s after its last request
    // (fetch keeps it alive), 4 of the 6.9 s a fix took on cal.com (2026-12-02)
    await new Promise<void>(done => process.stdout.write(said, () => done()));
    process.exit(process.exitCode ?? 0);
  }
  if (command === 'fix') {
    const ready = await readiness(options), id = args.positionals[1]!;
    const requirement = ready.requirements.find(item => item.id === id);
    if (!requirement) throw new UsageError(`Unknown readiness requirement ${id}.\n  → plumber --status`);
    if (!requirement.fix) { process.stdout.write('No change needed.\n'); return; }
    const fix = requirement.fix;
    if (fix.kind === 'step') { process.stdout.write(`${fix.instruction}\n  ${fix.command}\n`); return; }
    process.stdout.write(fix.diff);
    if (fix.dirty) process.stdout.write(`${fix.file} has uncommitted changes. Applying includes these changes.\n`);
    let yes = args.values.yes === true;
    if (!yes) {
      const input = createInterface({ input: process.stdin });
      process.stdout.write(`Apply this diff${fix.dirty ? ' to the dirty config' : ''}? [y/N] `);
      const answer = await new Promise<string>(done => { input.once('line', done); input.once('close', () => done('')); });
      input.close(); yes = /^(?:y|yes)$/i.test(answer.trim());
    }
    if (!yes) { process.stdout.write('No files changed.\n'); return; }
    const applied = await applyReadinessFix(options, { id, hash: fix.hash, confirm: true, allowDirty: true });
    process.stdout.write(`Wrote ${applied.file}. Restart the dev server if its config requires it.\n`); return;
  }
  if (command === 'doctor') {
    const result = await analyzing(() => (args.values.verbose ? doctorVerbose : doctor)(resolve(options.root ?? process.cwd()), options.config));
    process.stdout.write(result.text); process.exitCode = result.ok ? 0 : 1; return;
  }
  if (command === 'init') {
    let preview = '';
    let result: Awaited<ReturnType<typeof initProject>>;
    try {
      const { terminalAsker } = await import('./onboarding/ask.js');
      const answers = new Map(familyArgs.map(item => { const [name, answer] = item.split('='); return [name!, answer === 'skip' ? 'skip' as const : 'keep' as const]; }));
      // Questions are asked in a terminal; without one, or with --yes, every question takes its default.
      const interactive = process.stdin.isTTY === true && !args.values.yes && !args.values.json;
      const asker = interactive ? terminalAsker(text => process.stdout.write(text)) : undefined;
      // no terminal and no --yes: init writes its own files, never into the theme unasked (adoption/init.ts)
      const unattended = process.stdin.isTTY !== true && !args.values.yes;
      if (interactive) preview = '';
      result = await analyzing(() => initProject(resolve(options.root ?? process.cwd()), { ...options,
        ...(args.values.force === undefined ? {} : { force: args.values.force }),
        ...(args.values.json ? { quiet: true } : {}), ...(answers.size ? { families: answers } : {}), ...(args.values.preset === undefined ? {} : { preset: args.values.preset }), ...(asker ? { asker } : {}), ...(unattended ? { unattended } : {}) },
        text => { if (interactive) process.stdout.write(text); else preview += text; }));
    } finally {
      if (preview) (args.values.json ? process.stderr : process.stdout).write(preview);
    }
    process.stdout.write(args.values.json ? `${JSON.stringify(result, null, 2)}\n` : `${result.message}\n`); return;
  }
  if (command === 'report' && args.values.since !== undefined) {
    const root = resolve(options.root ?? process.cwd());
    const trend = trendSince(root, await readTrend(root), args.values.since);
    process.stdout.write(args.values.json ? `${JSON.stringify(trend, null, 2)}\n` : trendMarkdown(trend));
    return;
  }
  // The state line under the check header. It must never stop a check from reporting.
  const stateSentence = async (report: import('./report.js').Report, config?: string): Promise<string | undefined> => {
    try { return (await (await import('./onboarding/state.js')).readState({ root: report.root, ...(config ? { config } : {}), report })).sentence; }
    catch { return undefined; }
  };
  const emitCheck = async (report: import('./report.js').Report): Promise<void> => {
    if (args.values.sarif) process.stdout.write(`${JSON.stringify(sarif(report), null, 2)}\n`);
    else if (hook) {
      // the fewest groups that fit what the agent is shown in full; the rest come up on the next edit
      const failing = report.findings.some(finding => finding.severity === 'error');
      let text = '';
      for (const top of [agentTop(), 5, 3, 1]) { text = runnable(await withNotes(formatAgent(report, top), options.root), runnerOf(options.root)); if (text.length <= HOOK_LIMIT) break; }
      if (text.length > HOOK_LIMIT) text = `${text.slice(0, HOOK_LIMIT)}\n…\nThe report is longer than an agent is shown; run plumber check --changed --agent for all of it.\n`;
      process.stdout.write(hookOutput(hook, text, failing, edited && relative(options.root, edited)));
      return;
    } else if (args.values.agent) process.stdout.write(runnable(await withNotes(formatAgent(report, agentTop(), args.values.debt === true), options.root), runnerOf(options.root)));
    else if (args.values.format === 'github') {
      const base = args.values.base === undefined ? undefined : await baseReport(report.root, args.values.base, options);
      const scope = args.values.base !== undefined || args.values.changed ? await changedLines(report.root, args.values.base ?? 'HEAD') : undefined;
      const summary = renderSummary(githubSummary(report, base, scope));
      const commands = githubCommands(report, scope);
      process.stdout.write(`${commands}${commands ? '\n' : ''}${summary}`);
      if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
    } else {
      const filters = Object.fromEntries(['all', 'broken', 'family', 'file', 'rule', 'new', 'debt'].filter(flag => flag === 'family' ? family !== undefined : args.values[flag as keyof typeof args.values] !== undefined)
        .map(flag => [flag, flag === 'family' ? family : args.values[flag as keyof typeof args.values]]));
      // the JSON keeps what the same filters show as text: `--family color --json` is the colour findings only
      const filtered = Object.keys(filters).some(flag => flag !== 'all') ? { ...report, findings: selectFindings(report, filters) } : report;
      // every declaration the check read is in the JSON only when asked for (--declarations): 24.8 of 25 MB on MetalUI's docs
      const { declarations, ...lean } = filtered;
      process.stdout.write(args.values.json ? `${JSON.stringify(args.values.declarations ? filtered : { ...lean, declarationsLeftOut: declarations.length })}\n` : formatCheck(report, filters, args.values.verbose, await stateSentence(report, options.config)));
    }
    process.exitCode = !report.config.path && !report.ledger?.exists ? 0 : report.findings.some(finding => finding.severity === 'error') ? 1 : 0;
  };
  if (args.values.watch) {
    await prepare();
    const controller = new AbortController();
    const stop = () => controller.abort();
    process.on('SIGINT', stop); process.on('SIGTERM', stop);
    try { await watchReports({ ...options, ...(args.values.base === undefined ? {} : { base: args.values.base }),
      ...(args.values.changed === undefined ? {} : { changed: args.values.changed }),
      ...(args.values['strict-ledger'] === undefined ? {} : { strictLedger: args.values['strict-ledger'] }) }, emitCheck, controller.signal, error => process.stderr.write(formatUserError(error))); }
    finally { process.off('SIGINT', stop); process.off('SIGTERM', stop); }
    return;
  }
  if (command === 'serve') {
    if (args.values.stdio && args.values.port !== undefined) throw new UsageError('Choose --stdio or --port.\n  → plumber serve --stdio');
    if (args.values['served-root'] !== undefined && !args.values.overlay) throw new UsageError('--served-root requires serve --overlay.\n  → plumber serve --overlay');
    if (args.values.stdio && (args.values.overlay || args.values.origin !== undefined)) throw new UsageError('Serve --overlay requires HTTP; omit --stdio.\n  → plumber serve --overlay');
    await prepare();
    if (args.values.stdio) { await serveStdio(options); return; }
    if (args.values.port !== undefined && !/^\d+$/.test(args.values.port)) throw new UsageError('Port must be an integer from 0 to 65535.\n  → plumber serve --port 0');
    const daemon = await serve({ ...options, overlay: args.values.overlay ?? false,
      ...(args.values['served-root'] === undefined ? {} : { servedRoot: args.values['served-root'] }),
      ...(args.values.origin === undefined ? {} : { origin: args.values.origin }),
      ...(args.values.port === undefined ? {} : { port: Number(args.values.port) }) });
    process.stdout.write(`React Plumber is listening on http://127.0.0.1:${daemon.info.port}. Connection details are in ${statePath(resolve(options.root ?? process.cwd()), 'serve.json')}.\n`);
    await new Promise<void>(done => {
      const stop = () => { process.off('SIGINT', stop); process.off('SIGTERM', stop); void daemon.close().then(done); };
      process.on('SIGINT', stop); process.on('SIGTERM', stop);
    });
    return;
  }
  if (command === 'try') {
    if (args.values.lang !== undefined && !['tsx', 'css'].includes(args.values.lang)) throw new UsageError('--lang must be tsx or css.\n  → plumber check --stdin --lang tsx');
    if (args.values.as?.trim() === '') throw new UsageError('Provide a non-empty path for --as.\n  → plumber check --stdin --help');
    let text = '';
    for await (const chunk of process.stdin) text += chunk.toString();
    const tryOptions = { ...options,
      ...(args.values.lang === undefined ? {} : { lang: args.values.lang as 'tsx' | 'css' }),
      ...(args.values.as === undefined ? {} : { as: args.values.as }) };
    const report = await analyzing(async () => await clientTry(text, tryOptions) ?? await trySnippet(text, tryOptions));
    process.stdout.write(args.values.json ? `${JSON.stringify(report)}\n` : args.values.agent ? runnable(await withNotes(formatAgent(report, agentTop()), options.root), runnerOf(options.root)) : formatText(report, args.values.verbose));
    process.exitCode = report.findings.some(finding => finding.severity === 'error') ? 1 : 0;
    return;
  }
  if (explaining) {
    const result = await analyzing(() => explain(args.positionals[1]!, options));
    const text = result.sites.map(site => `${relative(result.root, site.file)}:${site.line}:${site.column}  ${site.token}  <${site.owner.name}>\n` +
      site.conditions.map(condition => `  ${condition.kind}: ${condition.text}\n`).join('') +
      (site.declarations.length ? site.declarations.map(declaration => `  ${declaration.origin}  ${declaration.prop}: ${declaration.value}\n` + declaration.when.map(condition => `    ${condition.kind}: ${condition.text}\n`).join('')).join('') : '  no lowered declarations\n') +
      (args.values.verbose ? site.notes.map(note => `  note: ${note}\n`).join('') : '')).join('\n');
    const other = result.declarations.filter(declaration => !['class', 'arbitrary'].includes(declaration.origin)).map(declaration => `${relative(result.root, declaration.site.file)}:${declaration.site.line}:${declaration.site.column}  ${declaration.origin}  <${declaration.owner.name}>\n  ${declaration.prop}: ${declaration.value}${declaration.opaque ? ` (${declaration.opaque})` : ''}${declaration.dynamic ? ` (${declaration.dynamic.kind} by ${declaration.dynamic.by})` : ''}\n` + declaration.when.map(condition => `    ${condition.kind}: ${condition.text}\n`).join('')).join('\n');
    process.stdout.write(args.values.json ? `${JSON.stringify(result, null, 2)}\n` : result.status ? `${result.status}: ${result.message}\n` : text + other);
    return;
  }
  // the streamed whole report, read from the cache; a filter (`--family`, `--file`, `--rule`, `--new`, `--debt`,
  // `--broken`) takes the path below, which keeps only what the filter names
  const filtering = familyArgs.length > 0 || ['file', 'rule', 'new', 'debt', 'broken'].some(flag => args.values[flag as keyof typeof args.values] !== undefined);
  if (command === 'check' && args.values.json && !filtering && !args.values.agent && !args.values.sarif && !args.values.format && !args.values.watch && args.values.base === undefined && !args.values.changed && !args.values['strict-ledger']) {
    await prepare();
    const started = performance.now(), cache = await CheckCache.create(options);
    if (cache && await cache.hit()) {
      for await (const chunk of createReadStream(args.values.declarations ? cache.jsonPath : cache.leanJsonPath, { highWaterMark: 1024 * 1024 })) {
        if (!process.stdout.write(chunk)) await new Promise<void>(done => process.stdout.once('drain', done));
      }
      const metadata = JSON.parse(await readFile(cache.jsonPath.replace(/\.json$/, '.status.json'), 'utf8')) as { exit: number; timing: import('./report.js').Report['timing'] };
      process.stdout.write(`,"timing":${JSON.stringify({ ...metadata.timing, totalMs: performance.now() - started })}}\n`);
      process.exitCode = metadata.exit; return;
    }
  }
  const report = await analyzing(() => check({ ...options, ledger: !mutating && !inspecting && !deciding && !listingHabits && !suggesting && !comparingTokens,
    ...(listingHabits ? { listHabits: true } : {}),
    ...(suggesting ? { suggestImitation: true } : {}),
    ...(args.values.base === undefined ? {} : { base: args.values.base }),
    ...(args.values.changed === undefined ? {} : { changed: args.values.changed }),
    ...(args.values['strict-ledger'] === undefined ? {} : { strictLedger: args.values['strict-ledger'] }) }));
  if (command === 'report') {
    const { record, trend } = await recordTrend(report);
    process.stdout.write(args.values.json ? `${JSON.stringify(record, null, 2)}\n` : args.values.markdown ? trendMarkdown(trend) : 'Wrote plumb/report.json and appended to plumb/trend.json.\n');
    return;
  }
  if (comparingTokens) {
    const result = await parity(report, args.positionals[1]!);
    process.stdout.write(args.values.json ? `${JSON.stringify(result, null, 2)}\n` : formatParity(result));
    process.exitCode = args.values.strict && result.findings.length ? 1 : 0;
    return;
  }
  if (listingHabits) {
    process.stdout.write(args.values.json ? `${JSON.stringify(report.habits, null, 2)}\n` : report.habits!.map(habit =>
      table([[habit.id, habit.breaks === null ? 'not checked' : count(habit.breaks, 'break'), habit.severity, habit.enabled ? 'enabled' : 'disabled']],
        [{ weight: 1 }, { width: 12, align: 'right' }, { width: 5 }, { width: 8 }], { indent: 0 }).join('\n') + '\n' + wrap(`  ${habit.reason}`) + '\n').join(''));
    return;
  }
  if (command === 'agent-docs') { process.stdout.write(await writeAgentDocs(report, (await loadConfig(report.root, options.config)).value)); return; }
  if (mutating) {
    const result = await ledgerCommand(command, report, {
      ...(args.values.force === undefined ? {} : { force: args.values.force }),
      ...(args.values.why === undefined ? {} : { why: args.values.why }),
      ...(args.positionals[1] === undefined ? {} : { key: args.positionals[1] }),
      ...(args.values.rule === undefined ? {} : { rule: args.values.rule }),
      ...(args.values.site === undefined ? {} : { site: args.values.site }),
      ...(args.values.ratchet === undefined ? {} : { ratchet: args.values.ratchet }),
      ...(args.values.prune === undefined ? {} : { prune: args.values.prune }),
      ...(args.values.migrate === undefined ? {} : { migrate: args.values.migrate }),
      ...(args.values.rebase === undefined ? {} : { rebase: args.values.rebase }),
    });
    process.stdout.write(args.values.json ? `${JSON.stringify(result, null, 2)}\n` : command === 'ledger' ?
      (result.moves.length ? table(result.moves.map(move => ['Moved', { text: move.from, path: true }, '→', { text: move.to, path: true }]),
        [{ width: 5 }, { weight: 1 }, { width: 1 }, { weight: 1 }], { indent: 0 }) : table([[result.message]], [{ weight: 1 }], { indent: 0 })).join('\n') + '\n' : wrap(result.message) + '\n');
    return;
  }
  if (suggesting) {
    const proposals = report.imitationSuggestions ?? [];
    process.stdout.write(args.values.json ? `${JSON.stringify(proposals, null, 2)}\n` :
      // A component nothing copies has nothing to imitate; it is counted, not listed.
      'Candidate fingerprints (report only; none enabled):\n' + [...proposals].filter(proposal => proposal.rawElements > 0).sort((a, b) => b.rawElements - a.rawElements).map(proposal =>
        `${proposal.component.name}  ${count(proposal.rawElements, 'raw element')}\n  fingerprint: ${JSON.stringify(proposal.fingerprint)}\n  source: ${relative(report.root, proposal.component.source.file)}:${proposal.component.source.line}\n` +
        (proposal.recipes ?? []).map(recipe => `  recipe ${Object.entries(recipe.variants).map(([axis, choice]) => `${axis}=${JSON.stringify(choice)}`).join(' ')}: ${JSON.stringify(recipe.fingerprint)}\n`).join('') +
        (proposal.notes ?? []).map(note => `  note: ${note}\n`).join('')).join('') +
      (proposals.some(proposal => !proposal.rawElements) ? `${count(proposals.filter(proposal => !proposal.rawElements).length, 'other component')}: no raw copies found.\n` : ''));
    return;
  }
  if (inspecting) {
    const result = await inspectLedger(command as 'show' | 'why', args.positionals[1]!, report);
    // each section is named and says each thing once: a line declares a value as often as classes set it
    const section = (name: string, lines: string[]) => lines.length ? `${name}\n${[...new Set(lines)].map(line => `  ${line}\n`).join('')}` : '';
    const text = result.findings.map(finding => `${finding.key}\n  ${finding.title}\n  ${finding.because}\n  ${finding.sites.map(site => `${relative(report.root, site.file)}:${site.line}  ${site.text}`).join('\n  ')}\n`).join('') +
      section(command === 'why' ? 'Declared on this line:' : 'Declared:', result.declarations.map(d => `${d.prop}: ${d.resolved ?? d.value}`)) +
      section('Tokens that fit:', result.decisions.map(d => `${d.name}: ${d.value}${d.why ? `  ${d.why}` : ''}`)) +
      section('Ledger:', result.ledger.map(line => `${relative(report.root, line.file)}:${line.line}  ${line.entry.kind}  ${line.entry.key}  ${line.entry.why ?? '(no why)'}`));
    process.stdout.write(args.values.json ? `${JSON.stringify(result, null, 2)}\n` : text || 'No matching finding, declaration or ledger entry.\n');
    return;
  }
  if (deciding) {
    const records = report.decisions.filter(record => family === undefined || record.family === family);
    const columns = [{ width: 9 }, { weight: 3 }, { weight: 2 }, { weight: 3, path: true, ink: 'dim' as const }];
    process.stdout.write(args.values.json ? `${JSON.stringify(records, null, 2)}\n` : records.map(record =>
      table([[record.family, record.name, record.value, `${relative(report.root, record.source.file)}:${record.source.line}`]], columns, { indent: 0 }).join('\n') + '\n' +
      table([[`resolved: ${record.resolved ?? 'unresolved'}${record.resolvedModes?.dark ? ` · dark: ${record.resolvedModes.dark}` : ''} · ${record.origin === 'framework' ? "Tailwind's default" : record.origin === 'project' ? 'your theme' : 'inferred'} · ${record.tier === 'primitive' ? 'holds its own value' : 'points at another token'}`]], [{ weight: 1, ink: 'dim' }]).join('\n') + '\n' +
      (record.reading ? wrap(`  read as ${record.family}: ${record.reading}`) + '\n' : '') +
      (jobLine(record) ? wrap(`  job: ${jobLine(record)}`) + '\n' : '') +
      wrap(`  why: ${record.why || '(none)'}`) + '\n').join('') + jobFooter(report, family));
    return;
  }
  await emitCheck(report);
}

try {
  await main();
} catch (error) {
  process.stderr.write(formatUserError(error));
  // in an edit hook, exit 2 hands stderr to the agent as if it were the edit's problem: a broken setup goes to the person
  process.exitCode = process.argv.includes('--hook') ? 1 : 2;
}

/**
 * A page fix whose class is written in a string the element reads (a variable, a cn() call, a component's usage) is
 * offered once the plumber that read the page says where that string is (class-site): the fix command writes it there.
 * One it can't place, or with no plumber running to ask, stays a finding with its words and no fix to take.
 */
async function confirmWhereWritten(findings: import('./report.js').Finding[], pages: import('./craft-run.js').CraftPage[], root: string): Promise<void> {
  const { fixesToConfirm, pageFixPlaces } = await import('./craft-run.js');
  const unsure = findings.filter(finding => finding.apply && fixesToConfirm.has(finding));
  if (!unsure.length) return;
  const places = pageFixPlaces(pages, root);
  const { runningSession } = await import('./running-session.js');
  const session = await runningSession(root, unsure.map(finding => places.get(finding.apply!.key)?.url));
  for (const finding of unsure) {
    const site = finding.apply!.at ?? finding.sites[0]!, from = finding.apply!.from.trim();
    let placed = false;
    if (session && from.split(/\s+/).length <= 1) try {
      const answer = await session.classSite(site.file, site.line, site.column, from || undefined, []);
      placed = from ? !!answer.classes.find(entry => entry.class === from)?.sites.length : !!answer.add;
    } catch { /* not placed */ }
    if (!placed) {
      finding.held = { from: finding.apply!.from, to: finding.apply!.to, why: `${fixesToConfirm.get(finding)}; no class string the element reads takes it` };
      delete (finding as { apply?: unknown }).apply;
    }
  }
  await session?.close();
}

/** What a token is for, in one line (docs/briefs/token-jobs.md): its jobs and how sure, its pair, its owner, its layer. */
function jobLine(record: import('./report.js').Decision): string {
  const words: Record<string, string> = { text: 'words', fill: 'fills', edge: 'edges', any: 'anything (a brand or status colour)' };
  const parts: string[] = [];
  if (record.job) parts.push(`${record.job.jobs.map(job => words[job] ?? job).join(' and ')} (${record.job.confidence}: ${record.job.why})`);
  if (record.pair) parts.push(record.pair.direction === 'background-of' ? `words on it: ${record.pair.target}${record.pair.exclusivity === 'strict' ? ', and only those' : ''}` : `the words on ${record.pair.target}`);
  if (record.layer === 'layout') parts.push('a page measure, not a spacing step');
  if (record.layer === 'component' && !record.scope) parts.push("one component's part");
  if (record.scope) parts.push(`private to ${record.scope.owner} (${record.scope.why})`);
  return parts.join('; ');
}
function jobFooter(report: import('./report.js').Report, family: string | undefined): string {
  const jobs = report.tokenJobs;
  if (!jobs || family !== undefined && family !== 'color') return '';
  const lines = [wrap(`\nColour jobs: ${jobs.known} known, ${jobs.unknown.length} not known${jobs.unknown.length ? ` (${jobs.unknown.slice(0, 8).join(', ')}${jobs.unknown.length > 8 ? ', …' : ''})` : ''}. Plumber judges only the known ones; name the rest in the config's tokens.jobs.`)];
  for (const note of jobs.notes) lines.push(wrap(note.message));
  return `${lines.join('\n')}\n`;
}
