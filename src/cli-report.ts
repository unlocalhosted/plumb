import { basename, isAbsolute, relative } from 'node:path';
import { shapeLines, unjudgedLine } from './shape/check.js';
import { PACK_DATA } from '../overlay/src/pack-list.js';
import picomatch from 'picomatch';
import { count, plural } from './messages.js';
import { formatText, formatVerboseDetails, setupGapFamilies } from './report.js';
import { findingContext, findingLines, renderFindingLines } from './cli-findings.js';
import { commandLines, shorten, table, terminalWidth, visibleWidth, wrap } from './cli-table.js';
import type { Finding, Report, Site } from './report.js';
import { formatDeadSummary } from './rules/dead.js';
import { runnable, runnerOf } from './runner.js';
import { brokenFinding } from './ledger/keys.js';

export interface DetailFilters {
  all?: boolean;
  broken?: boolean;
  family?: string;
  file?: string;
  rule?: string;
  new?: boolean;
  debt?: boolean;
}

const families = ['spacing', 'color', 'radius', 'type', 'motion', 'elevation', 'z'] as const;
const broken = (finding: Finding) => brokenFinding(finding);
const setup = (finding: Finding) => finding.rule.startsWith('config/');
const override = (finding: Finding) => finding.rule.startsWith('ownership/');
const offToken = (finding: Finding) => finding.rule.startsWith('provenance/') && finding.rule !== 'provenance/opaque-inline';
const quiet = (finding: Finding) => finding.rule === 'provenance/opaque-inline' || finding.rule.startsWith('dead/');
const fresh = (site: Site) => (!site.ledger || site.ledger.status === 'new') && site.inScope !== false;
const hasNew = (finding: Finding) => finding.sites.some(fresh);
const number = (value: number) => value.toLocaleString('en-US');

// Keep --all's selection and ordering; layer 3 changes its drawing too.
export function formatAll(report: Report, verbose = false): string {
  return wrap(formatText(report, verbose) + (verbose ? formatDeadSummary(report.deadDecisions) : '') +
    Object.entries(report.configHints ?? {}).map(([family, hint]) => `\nSetup  ${family}: ${hint}\n`).join('') +
    (!report.config.path && !report.ledger?.exists ? '\nNext: run plumber init to write your token sources and record today\'s findings as debt, so CI only fails on new ones.\n' : report.ledger ? `\nledger  ${report.ledger.message}\n` : ''));
}

function priority(finding: Finding): number {
  return broken(finding) ? 0 : finding.rule.startsWith('token-job/') ? 0.5 : setup(finding) ? 1 : !override(finding) && hasNew(finding) ? 2 : override(finding) ? 3 : finding.leftover ? 5 : 4;
}

function ordered(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => priority(a) - priority(b) || b.sites.length - a.sites.length || a.rule.localeCompare(b.rule) || a.key.localeCompare(b.key));
}

/** The findings `check`'s filters keep (`--family`, `--file`, `--rule`, `--new`, `--debt`, `--broken`), each with only its matching places. */
export function select(report: Report, filters: DetailFilters): Finding[] {
  const file = filters.file === undefined ? undefined : isAbsolute(filters.file) ? relative(report.root, filters.file) : filters.file;
  const matchFile = file === undefined ? undefined : picomatch(file.replaceAll('\\', '/'), { dot: true });
  return ordered(report.findings.flatMap(finding => {
    if (filters.new && quiet(finding)) return [];
    if (filters.broken && !broken(finding) || filters.family !== undefined && finding.family !== filters.family ||
      filters.rule !== undefined && !(finding.rule === filters.rule || finding.rule.startsWith(filters.rule + '/')) ||
      filters.rule === 'provenance' && !offToken(finding)) return [];
    const sites = finding.sites.filter(site =>
      (!matchFile || matchFile(relative(report.root, site.file).replaceAll('\\', '/'))) &&
      (!filters.new || fresh(site)) && (!filters.debt || site.ledger?.status === 'debt'));
    return sites.length ? [{ ...finding, sites }] : [];
  }));
}

function acceptExample(report: Report, findings: Finding[]): string {
  return findingContext(findings.filter(finding => !quiet(finding)).map(finding => ({ ...finding, because: '' })), file => relative(report.root, file)).trim();
}

function detail(report: Report, findings: Finding[], verbose: boolean, accept = true): string {
  if (!findings.length) return 'no findings';
  const path = (file: string) => relative(report.root, file) || '.';
  const context = findingContext(findings, path, verbose, accept);
  return renderFindingLines(findingLines(findings), path, verbose) + (context ? '\n\n' + context : '');
}

function header(report: Report, state?: string): string {
  const theme = report.tailwind.entry === null ? 'plain CSS' : `Tailwind ${report.tailwind.version?.split('.').slice(0, 2).join('.') ?? 'unknown'} · theme ${relative(report.root, report.tailwind.entry)}`;
  return wrap(`React Plumber  ${basename(report.root)} · ${theme} · ${number(Object.values(report.files).reduce((sum, n) => sum + n, 0))} files · ${(report.timing.totalMs / 1000).toFixed(1)}s`) + (state ? '\n' + wrap(state) : '');
}

/** Next steps, each a command and what it does: side by side when every row fits the terminal, otherwise each command
 * whole on its own line with its words under it, so it can be copied (`npx -p @unlocalhosted/react-plumber plumber
 * baseline` leaves no room beside it at 80 columns). Commands are written as this project runs them. */
function steps(rows: [string, string][], root: string): string[] {
  const runner = runnerOf(root), width = terminalWidth();
  const commands = rows.map(([command]) => runnable(command, runner));
  const column = Math.max(20, ...commands.map(command => visibleWidth(command) + 2));
  if (rows.every(([, what]) => 2 + column + visibleWidth(what) <= width)) return rows.map(([, what], index) => `  ${commands[index]!.padEnd(column)}${what}`);
  return rows.flatMap(([, what], index) => [...commandLines(commands[index]!, 2, width), wrap(`      ${what}`, width)]);
}

/** A sentence that ends on a command: the command in brackets when the line fits, else whole on the next line. */
function pointing(text: string, command: string, root: string): string[] {
  const shown = runnable(command, runnerOf(root));
  return visibleWidth(`${text} (${shown})`) <= terminalWidth() ? [`${text} (${shown})`] : [`${text}:`, `  ${shown}`];
}

function fixTable(rows: string[][]): string[] {
  // the command is whole, whatever runner it starts with (`pnpm exec plumber check --rule ownership`), and the reason
  // always shows: it says why the row matters. All three side by side when they fit (the first column of 18 shortens
  // its words with …); otherwise label and reason on one line and the command whole under them
  const commandWidth = Math.max(32, ...rows.map(row => visibleWidth(row[2]!)));
  const reasonWidth = Math.max(1, terminalWidth() - 2 - 4 - commandWidth - 18);
  const ink = (label: string) => label.startsWith('✗') ? 'red' as const : 'amber' as const;
  if (rows.every(row => visibleWidth(row[1]!) <= reasonWidth))
    return table(rows.map(row => [{ text: row[0]!, ink: ink(row[0]!) }, row[1]!, row[2]!]), [{ weight: 1 }, { weight: 1 }, { width: commandWidth }]);
  const labelWidth = Math.max(...rows.map(row => visibleWidth(row[0]!)));
  return rows.flatMap(row => [...table([[{ text: row[0]!, ink: ink(row[0]!) }, row[1]!]], [{ width: labelWidth }, { weight: 1 }]), ...commandLines(row[2]!, 6)]);
}

/** `state` is the one-sentence state of the project (src/onboarding/state.ts), printed under the header. */
export function formatCheck(report: Report, filters: DetailFilters = {}, verbose = false, state?: string): string {
  // --changed and --base analyse the whole project but show only the sites in the changed files.
  if (report.findings.some(finding => finding.sites.some(site => site.inScope === false)))
    report = { ...report, findings: report.findings.flatMap(finding => { const sites = finding.sites.filter(site => site.inScope !== false); return sites.length ? [{ ...finding, sites }] : []; }) };
  if (filters.all && Object.entries(filters).every(([key, value]) => key === 'all' || value === undefined || value === false)) return formatAll(report, verbose);
  if (Object.values(filters).some(value => value !== undefined && value !== false)) {
    const hints = filters.rule === 'config' && !filters.broken && !filters.file && !filters.new && !filters.debt
      ? Object.entries(report.configHints ?? {}).filter(([family]) => !filters.family || family === filters.family).map(([, hint]) => hint) : [];
    return header(report, state) + '\n\n' + detail(report, select(report, filters), verbose || !!filters.rule) +
      (hints.length ? '\n\nSetup\n' + hints.map(hint => wrap(`  ${hint}`)).join('\n') : '') + '\n';
  }
  const lines = [header(report, state), '', 'On your tokens'];
  const judged = families.filter(family => report.coverage[family].total > 0)
    .sort((a, b) => report.coverage[a].fromDecisions / report.coverage[a].total - report.coverage[b].fromDecisions / report.coverage[b].total);
  const coverageRows = judged.map(family => {
    const coverage = report.coverage[family];
    const percent = Math.round(coverage.fromDecisions / coverage.total * 100);
    const fill = Math.round(percent / 5);
    const bar = process.stdout.isTTY && process.env.NO_COLOR === undefined ? `${'█'.repeat(fill)}${'░'.repeat(20 - fill)}  ` : '';
    return [family, bar.trimEnd(), `${percent}%`, `${number(coverage.findings)} off`];
  });
  const bars = process.stdout.isTTY && process.env.NO_COLOR === undefined;
  const offWidth = Math.max(1, ...coverageRows.map(row => visibleWidth(row[3]!)));
  lines.push(...table(coverageRows.map(row => bars ? row : [row[0]!, row[2]!, row[3]!]), bars
    ? [{ width: 9 }, { width: 20 }, { width: 4, align: 'right' }, { width: offWidth, align: 'right', ink: 'dim' }]
    : [{ width: 9 }, { width: 4, align: 'right' }, { width: offWidth, align: 'right', ink: 'dim' }],
  { width: 2 + 9 + 4 + offWidth + (bars ? 26 : 4) }));
  if (!judged.length) lines.push('  No token values to judge.');
  const fix: string[][] = [];
  const findings = report.findings;
  // places, as init counts them; a leftover marker class is tidying, not a broken style
  const brokenCount = findings.filter(broken).reduce((n, finding) => n + finding.sites.length, 0);
  const gapCount = setupGapFamilies(report).length;
  const overrides = findings.filter(override).length;
  if (brokenCount) fix.push([`✗ ${count(brokenCount, 'broken style')}`, 'browser drops them', 'plumber check --broken']);
  // two stylesheets meeting on one class name: the page draws wrong although each file is right alone (round 8)
  const collisions = report.findings.filter(finding => finding.rule === 'cascade/class-collision').length;
  if (collisions) fix.push([`! ${count(collisions, 'class name')} styled twice`, 'a global rule leaks into a page', 'plumber check --rule cascade/class-collision']);
  const beaten = report.findings.filter(finding => finding.rule === 'cascade/utility-beaten').length;
  if (beaten) fix.push([`! ${count(beaten, 'element')} with utilities that do nothing`, 'a plain rule outside any layer beats them', 'plumber check --rule cascade/utility-beaten']);
  // a token used for the wrong job renders, but wrongly: next after styles that render nothing (docs/briefs/token-jobs.md §4.5)
  const wrongJob = findings.filter(finding => finding.rule.startsWith('token-job/') && hasNew(finding));
  if (wrongJob.length) {
    const places = wrongJob.reduce((n, finding) => n + finding.sites.length, 0);
    fix.push([`! ${count(places, 'token')} on the wrong job`, 'a border colour on words, a fill with the wrong words', 'plumber check --rule token-job']);
  }
  if (gapCount) fix.push([`! ${count(gapCount, 'setup gap')}`, 'tokens missing', 'plumber check --rule config']);
  if (overrides) fix.push([`· ${count(overrides, 'component override')}`, 'callers restyle them', 'plumber check --rule ownership']);
  // a pack that reads source says what it found in one line (docs/briefs/rule-packs.md)
  for (const pack of PACK_DATA) if (pack.runs === 'source') {
    const found = findings.filter(finding => finding.family === pack.id).length;
    if (found) fix.push([`! ${count(found, `${pack.title.toLowerCase()} finding`)}`, pack.summary ?? '', `plumber check --rule ${pack.id}`]);
  }
  const off = findings.filter(offToken);
  if (off.length) {
    // Class/value counts use distinct authored sites, so text-xs isn't counted twice for size and leading.
    const sites = new Map<string, Set<string>>();
    for (const finding of off) for (const site of finding.sites) {
      const text = site.text.replace(/\s+/g, ' ').trim();
      const entries = sites.get(text) ?? new Set<string>();
      entries.add(`${site.file}:${site.line}:${site.column}`); sites.set(text, entries);
    }
    const most = families.reduce((best, family) => report.coverage[family].findings > report.coverage[best].findings ? family : best, families[0]);
    fix.push([`· ${count(off.length, 'value')} off your tokens`, `most in ${most}`, 'plumber check --rule provenance']);
    const top = [...sites].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).slice(0, 4);
    // each command as this project runs it, before the table measures its columns (the line still fits 80)
    if (fix.length) lines.push('', 'Fix first', ...fixTable(fix.map(([what, why, command]) => [what!, why!, runnable(command!, runnerOf(report.root))])));
    lines.push(...table([[top.map(([text, sites]) => `${shorten(text, 32)} ×${number(sites.size)}`).join(' · ')]], [{ weight: 1, ink: 'dim' }], { indent: 4 }));
  }
  if (!off.length && fix.length) lines.push('', 'Fix first', ...fixTable(fix.map(([what, why, command]) => [what!, why!, runnable(command!, runnerOf(report.root))])));
  if (!report.ledger?.exists) {
    lines.push('', 'This is your first run, so all of this counts as new.', ...steps([
      report.config.path ? ['plumber ledger --record', 'record today\'s drift as debt; from then on only new drift fails']
        : ['plumber init', 'set up, and record today\'s drift as debt; then only new drift fails'],
      ['Alt+B in dev', 'see every drift on the page and fix it there']], report.root));
  } else {
    // debt that is gone is good news, not a new finding: said below, with the command that records it
    // a setup gap (no tokens for a family init left alone) is said once, under Fix first, with its command
    // places on lines unchanged since the ledger was written are said apart, below: they aren't new work
    const newFindings = select(report, { new: true }).filter(finding => finding.rule !== 'ledger/stale' && finding.rule !== 'ledger/created' && finding.rule !== 'decisions/vanished' && !finding.rule.startsWith('config/'))
      .flatMap(finding => { const sites = finding.sites.filter(site => !site.ledger?.before); return sites.length ? [{ ...finding, sites }] : []; });
    const groups = findingLines(newFindings), shownGroups = groups.slice(0, 20);
    const shown = [...new Set(shownGroups.flatMap(group => group.findings.map(finding => ({ ...finding, sites: group.sites.filter(site => finding.sites.includes(site)) }))))];
    const path = (file: string) => relative(report.root, file) || '.';
    // with a baseline, an empty list means nothing new, never "no findings": the debt above is still there
    if (groups.length) lines.push('', `${count(groups.length, 'new finding')}`, renderFindingLines(shownGroups, path, verbose));
    else lines.push('', 'Nothing new since your baseline.');
    // an upgrade (or a theme change) that finds more in code nobody touched: counted, explained, and not failing
    const before = report.ledger.before ?? 0;
    if (before) {
      const why = report.ledger.beforeCause === 'theme'
        ? `Your theme has changed since then, and plumber may check more closely too, so ${plural(before, 'it counts', 'they count')} now.`
        : `This version of plumber checks more closely, so it finds ${plural(before, 'it', 'them')} now.`;
      lines.push('', wrap(`Already in your code: ${count(before, 'place')} your ledger doesn't list, on lines that haven't changed since it was last recorded. ${why} ${plural(before, "It doesn't", "They don't")} fail the check.`),
        ...pointing(plural(before, 'See it', 'See them'), 'plumber check --new', report.root),
        ...pointing(plural(before, 'Record it as known debt', 'Record them as known debt'), 'plumber ledger --record', report.root));
    }
    const context = findingContext(shown, path, verbose, false);
    if (context) lines.push('', context);
    if (groups.length > shownGroups.length) lines.push(`+${groups.length - shownGroups.length} more: ${runnable('plumber check --new', runnerOf(report.root))}`);
    // counted as the ledger counts it, in places, so it matches what init and baseline recorded (one place can be in
    // several findings, so summing the findings' sites counts some twice)
    const debt = report.ledger.debt, fixed = report.ledger.stale ?? 0;
    lines.push('', ...pointing(`Known debt: ${count(debt, 'place')}${fixed ? '' : ', unchanged'}`, 'plumber check --debt', report.root));
    if (fixed) lines.push(...pointing(`Fixed since your baseline: ${count(fixed, 'kind', 'kinds')} of known debt. Record it, so it can't come back`, 'plumber ledger --ratchet', report.root));
    const gone = report.ledger.vanished ?? 0;
    if (gone) lines.push(...pointing(`${count(gone, 'token')} left your theme since the ledger was written. Accept the theme as it is now`, 'plumber ledger accept --decisions', report.root));
    // the change that sets Plumber up: its ledger is the baseline, for a reviewer to look over once
    const created = report.findings.find(finding => finding.rule === 'ledger/created');
    if (created) lines.push('', `${created.title} ${created.action ?? ''}`.trim());
    const example = acceptExample(report, shown);
    if (example) lines.push(example);
  }
  const notJudged = unjudgedLine(report);
  if (notJudged) lines.push('', notJudged);
  lines.push(...shapeLines(report));
  if (verbose) {
    lines.push('', `files ${Object.entries(report.files).map(([kind, n]) => `${n} ${kind}`).join(', ')}`);
    lines.push(formatVerboseDetails(report).trimEnd(), formatDeadSummary(report.deadDecisions).trimEnd());
  }
  const allLines = formatAll(report).trimEnd().split('\n').length;
  lines.push('', `More: --all (every finding, ${number(allLines)} lines) · --family <name> · --file <path> · --json`);
  return wrap(lines.join('\n')) + '\n';
}
