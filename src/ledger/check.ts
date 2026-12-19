import type { LedgerSummary } from './types.js';
import { repeatedExceptions } from '../shape/check.js';
import { makeFinding, count, plural } from '../messages.js';
import { performance } from 'node:perf_hooks';
import { profileDuration } from '../profile.js';
import type { Declaration, Finding, Report, Site } from '../report.js';
import { changedFiles, configGrowth, ledgerAt, linesSinceLedger, plumberAt } from './git.js';
import { brokenFinding, currentDecisions, decisionEntry, decisionKey, findingGroups, followedDebt, siteLocation } from './keys.js';
import { entryCount, ledgerPath, readLedger } from './store.js';
import type { LedgerEntry, LedgerOptions } from './types.js';
import { judgedElsewhereFolders } from '../project.js';
import { containsPath } from '../source-boundary.js';
import { relative, resolve } from 'node:path';

export function diagnostic(rule: string, severity: Finding['severity'], site: Site, why: string, fix: string, key = `${rule}:${site.text}`): Finding {
  // a ledger line is shown by the entry it names (`decision:color:--color-accent`), not as its whole JSON; the site keeps
  // the line as written, which is how it is found again
  const declaration: Declaration = { prop: 'ledger', value: site.text.startsWith('{') ? key : site.text, refs: [], when: [], site, owner: { kind: 'element', name: 'ledger' }, origin: 'stylesheet' };
  const title = rule === 'ledger/no-why' ? `Exception \`${key}\` has no reason` : rule === 'decisions/unaccepted' ? `\`${site.text.split(':')[0]}\` is new in your theme and not yet accepted` : rule === 'ledger/grew' ? 'This change adds 1 ledger entry' : why.replace(/\bdecision\b(?!:)/g, 'token');
  const because = rule === 'ledger/created' ? '' : rule === 'ledger/no-why' ? 'Every exception needs a reason a reviewer can check.' : rule === 'decisions/unaccepted' ? 'New tokens change what everyone may use.' : rule === 'ledger/grew' ? 'New exceptions and tokens are design decisions and need review.' : rule === 'decisions/vanished' ? 'Accepted tokens should stay in sync with the theme.' : 'The ledger should record only remaining exceptions and debt.';
  const action = rule === 'ledger/no-why' ? `plumber ledger accept ${key} --why "…"` : rule === 'decisions/unaccepted' ? 'plumber ledger accept --decisions --why "…"' : fix;
  return makeFinding({ key, rule, severity, family: rule.startsWith('decisions/') ? 'decisions' : 'ledger', sites: [site], declaration, decisions: [], title, because, action });
}
function grew(entry: LedgerEntry, previous: LedgerEntry | undefined): boolean {
  if (!previous || entry.kind !== previous.kind) return true;
  if (entry.kind === 'debt') return entryCount(entry) > entryCount(previous);
  const canonical = (entry: LedgerEntry) => JSON.stringify(Object.entries(entry).sort(([a], [b]) => a.localeCompare(b)));
  return canonical(entry) !== canonical(previous);
}
export async function applyLedger(report: Report, options: LedgerOptions = {}, snapshot?: Awaited<ReturnType<typeof readLedger>>): Promise<Report> {
  const start = performance.now();
  const groups = findingGroups(report);
  const ledger = snapshot ?? await readLedger(report.root);
  const path = ledgerPath(report.root);
  const accepted = new Map(ledger.entries.map(entry => [entry.key, entry]));
  // debt recorded at the same place under a check that no longer fires there still counts (followedDebt)
  const carried = followedDebt(ledger.entries, groups.keys());
  const formerOf = new Map([...carried].map(([former, key]) => [key, former]));
  const changed = options.base === undefined && !options.changed ? undefined : changedFiles(report.root, options.base ?? 'HEAD');
  const summary: LedgerSummary = { exists: ledger.exists, path, entries: ledger.entries.length, new: 0, debt: 0, exceptions: 0, outOfScope: 0, stale: 0, growth: 0, message: '' };
  const diagnostics: Finding[] = [];
  const siteFor = (entry: LedgerEntry): Site => ({ file: path, line: ledger.entries.indexOf(entry) + 1, column: 1, text: JSON.stringify(entry) });
  // Lines for a linked package that has its own React Plumber config belong to that package's ledger: its places are
  // judged there and leave this report, so they are not stale here. One line says so and how to move them out.
  const elsewhere = await judgedElsewhereFolders(report.root);
  const theirs = (entry: LedgerEntry) => !!entry.path && elsewhere.some(folder => containsPath(folder, resolve(report.root, entry.path!)));
  const moved = elsewhere.length ? ledger.entries.filter(entry => entry.kind !== 'decision' && entry.kind !== 'declined' && theirs(entry)) : [];
  if (moved.length) {
    const folders = elsewhere.filter(folder => moved.some(entry => containsPath(folder, resolve(report.root, entry.path!)))).map(folder => relative(report.root, folder) || '.');
    diagnostics.push(diagnostic('ledger/elsewhere', 'info', siteFor(moved[0]!), `${count(moved.length, 'ledger line')} ${plural(moved.length, 'records', 'record')} places in ${folders.join(', ')}, which ${plural(folders.length, 'has its', 'have their')} own React Plumber config and ${plural(folders.length, 'is', 'are')} judged there.`,
      'Run plumber ledger --migrate to move them out; your own debt stays.', 'ledger/elsewhere'));
  }
  for (const entry of ledger.entries) {
    if (moved.includes(entry)) continue;
    if (entry.kind === 'exception' && !entry.why?.trim()) diagnostics.push(diagnostic('ledger/no-why', 'error', siteFor(entry), `Exception ${entry.key} has no why.`, 'Record a reason with plumber ledger accept --why "…".', entry.key));
    if (entry.kind === 'debt') {
      const current = (groups.get(entry.key) ?? groups.get(carried.get(entry.key) ?? ''))?.sites.length ?? 0;
      if (current < entryCount(entry)) {
        summary.stale += entryCount(entry) - current;
        diagnostics.push(diagnostic('ledger/stale', 'warn', siteFor(entry), `Debt ${entry.key} records ${count(entryCount(entry), 'site')}; ${current} ${plural(current, 'remains', 'remain')}.`, 'Run plumber ledger --ratchet to shrink debt, or --prune to drop stale entries.', entry.key));
      }
    }
  }
  if (ledger.exists) {
    const current = new Set<string>();
    for (const decision of currentDecisions(report)) {
      const key = decisionKey(decision); current.add(key);
      const entry = accepted.get(key);
      const snapshot = decisionEntry(decision);
      if (entry?.kind === 'decision' && entry.value === snapshot.value && entry.origin === snapshot.origin && entry.tier === snapshot.tier && JSON.stringify(entry.refs) === JSON.stringify(snapshot.refs)) continue;
      diagnostics.push(diagnostic('decisions/unaccepted', 'error', { ...decision.source, column: 1, text: `${decision.name}: ${decision.value}` }, `${decision.name} is a new or changed decision not accepted in the ledger.`, 'Run plumber ledger accept --decisions --why "…" after reviewing the decision.', key));
    }
    // a token taken out of the theme is the person's own edit: the record catching up is bookkeeping, said in one line
    // under the findings and settled by the same accept that takes the new theme (round 8: "bookkeeping noise")
    for (const entry of ledger.entries) if (entry.kind === 'decision' && !current.has(entry.key)) { summary.vanished = (summary.vanished ?? 0) + 1; diagnostics.push(diagnostic('decisions/vanished', 'info', siteFor(entry), `Accepted decision ${entry.key} vanished from its source.`, 'Run plumber ledger accept --decisions after reviewing the removal.', entry.key)); }
  }
  // A place new to the ledger on a line that hasn't changed since the ledger was last written was in the code then and
  // wasn't counted: the checks got stricter (an upgrade) or the theme changed. It is counted apart and fails nothing,
  // so an upgrade never turns a clean check red with no change to the code (MetalUI's docs site, 0.12: 192 places)
  let lines: ReturnType<typeof linesSinceLedger> | null = null;
  const earlier = (site: Site) => {
    if (!ledger.exists) return false;
    if (lines === null) lines = linesSinceLedger(report.root, path);
    return !!lines?.unchanged(site.file, site.line);
  };
  // Ledger allowances count authored sites; they never partition fix groups.
  const statuses = new Map<string, Map<string, NonNullable<Site['ledger']>>>();
  for (const group of groups.values()) {
    const entry = accepted.get(group.entry.key) ?? accepted.get(formerOf.get(group.entry.key) ?? '');
    const allowance = entry && (entry.kind === 'debt' || entry.kind === 'exception') ? Math.min(entryCount(entry), group.sites.length) : 0;
    const sites = new Map<string, NonNullable<Site['ledger']>>();
    group.sites.forEach((site, index) => {
      const status = index < allowance ? entry!.kind === 'exception' ? 'exception' : 'debt' : 'new';
      const before = status === 'new' && !(changed && !changed.has(site.file)) && group.finding.rule !== 'config/no-tokens' && !brokenFinding(group.finding) && earlier(site);
      sites.set(siteLocation(site), { key: group.entry.key, status, ...(index < allowance && entry?.why !== undefined ? { why: entry.why } : {}), ...(before ? { before: true as const } : {}) });
      // a value computed at runtime stays in the ledger (wrapping a raw value in a variable must not hide it) but is
      // counted on its own line: nobody has judged it, so it isn't proven debt (12a)
      if (status === 'debt') { if (group.finding.rule === 'provenance/opaque-inline') summary.unjudged = (summary.unjudged ?? 0) + 1; else summary.debt++; }
      else if (status === 'exception') summary.exceptions++;
      else if (changed && !changed.has(site.file)) summary.outOfScope++;
      // A family with no tokens is a setup step, not a new finding to count.
      else if (before) summary.before = (summary.before ?? 0) + 1;
      else if (group.finding.rule !== 'config/no-tokens') {
        summary.new++;
        if (brokenFinding(group.finding) && earlier(site)) summary.brokenBefore = (summary.brokenBefore ?? 0) + 1;
      }
    });
    statuses.set(group.entry.key, sites);
  }
  const unclassified = new Set<string>();
  for (const finding of report.findings) {
    for (const site of finding.sites) {
      const status = site.ledger && statuses.get(site.ledger.key)?.get(siteLocation(site));
      if (status) site.ledger = status;
      else {
        // Fail closed if a future rule supplies an incomplete ledger identity.
        // An unclassified site must never be silently accepted or crash check.
        site.ledger = { key: site.ledger?.key ?? `${finding.key}:${siteLocation(site)}`, status: 'new' };
        report.notes.push(`Ledger identity missing for ${finding.rule} at ${site.file}:${site.line}:${site.column}; treated as new.`);
        const counted = finding.ledgerKeys?.map(key => statuses.get(key)?.get(siteLocation(site))).find(Boolean);
        const identity = `${counted?.key ?? site.ledger.key}:${siteLocation(site)}`;
        if (!unclassified.has(identity)) {
          unclassified.add(identity);
          if (counted?.status === 'debt') { if (finding.rule === 'provenance/opaque-inline') summary.unjudged = (summary.unjudged ?? 1) - 1; else summary.debt--; }
          if (counted?.status === 'exception') summary.exceptions--;
          if (counted?.status !== 'new') {
            if (changed && !changed.has(site.file)) summary.outOfScope++;
            else summary.new++;
          }
        }
        if (!finding.ledgerKeys?.includes(site.ledger.key)) (finding.ledgerKeys ??= []).push(site.ledger.key);
      }
      if (changed) site.inScope = changed.has(site.file);
    }
    finding.status = finding.sites.some(site => site.ledger!.status === 'new') ? 'new'
      : finding.sites.some(site => site.ledger!.status === 'debt') ? 'debt' : 'exception';
    // A new site outside --base scope remains visible as data but cannot fail.
    if (!finding.sites.some(site => site.ledger!.status === 'new' && !site.ledger!.before && (!changed || changed.has(site.file)))) finding.severity = 'info';
  }
  if (ledger.exists) {
    for (const [family, coverage] of Object.entries(report.coverage)) {
      if (!('fromDecisions' in coverage)) continue;
      Object.assign(coverage, {
        debt: report.findings.filter(f => f.family === family).reduce((sum, finding) => sum + finding.sites.filter(site => site.ledger!.status === 'debt').length, 0),
        exceptions: report.findings.filter(f => f.family === family).reduce((sum, finding) => sum + finding.sites.filter(site => site.ledger!.status === 'exception').length, 0),
      });
    }
  }
  const compare = (previous: LedgerEntry[], strict: boolean) => {
    const old = new Map(previous.map(entry => [entry.key, entry]));
    for (const entry of ledger.entries) if (grew(entry, old.get(entry.key))) {
      summary.growth++;
      diagnostics.push(diagnostic('ledger/grew', strict || entry.kind === 'debt' ? 'error' : 'info', siteFor(entry),
        `${entry.kind} ledger line grew versus ${strict ? 'HEAD' : options.base}: ${entry.key}.`,
        strict ? 'Do not grow the ledger to pass an agent check; fix the sites or report NEEDS-DECISION.' : 'Review the added ledger line; debt may only shrink.', `${strict ? 'HEAD' : options.base}:${entry.key}`));
    }
  };
  // a base with no Plumber at all (no ledger, no config): this change is the project taking Plumber on, and the ledger
  // it adds is its baseline. Said once, for a reviewer to look over, and it fails nothing; growth is judged from the
  // next change on. A base that has the config already judges a baseline recorded later line by line, as before
  if (options.base !== undefined && ledger.exists && !plumberAt(report.root, options.base, report.config.path)) {
    diagnostics.push(diagnostic('ledger/created', 'info', siteFor(ledger.entries[0]!),
      `This change sets up Plumber's ledger: ${count(ledger.entries.length, 'entry', 'entries')} recorded as today's known debt and accepted tokens.`,
      'Review it once; from the next change on, it may only shrink.', `${options.base}:ledger`));
  } else if (options.base !== undefined) compare(ledgerAt(report.root, options.base), false);
  if (options.strictLedger) {
    compare(ledgerAt(report.root, 'HEAD'), true);
    for (const site of await configGrowth(report.root, report.config.path)) {
      summary.growth++;
      diagnostics.push(diagnostic('ledger/grew', 'error', { ...site, column: 1 }, 'Config grew in the working tree versus HEAD.', 'Do not grow config to pass an agent check; fix the sites or report NEEDS-DECISION.'));
    }
  }
  for (const finding of diagnostics) if (finding.rule === 'ledger/grew') finding.title = `This change adds ${count(summary.growth, 'ledger entry', 'ledger entries')}`;
  report.findings.push(...diagnostics);
  // what made them count now: the theme, when a file that defines a token or the config changed since; else Plumber
  if (summary.before && lines) {
    const theme = new Set([...report.decisions.map(d => d.source?.file).filter(Boolean) as string[], ...(report.config.path ? [report.config.path] : [])].map(file => resolve(report.root, file)));
    summary.beforeCause = [...theme].some(file => lines!.changedFiles.has(file)) ? 'theme' : 'plumber';
  }
  summary.message = ledger.exists ? `${summary.new} new, ${summary.debt} debt, ${summary.unjudged ? `${summary.unjudged} recorded but computed at runtime, ` : ''}${count(summary.exceptions, 'exception site')}; ${summary.before ? `${summary.before} on lines unchanged since the ledger was written, not failing; ` : ''}${summary.stale} stale, ${summary.growth} ledger/config growth.` : 'No ledger. Run plumber ledger --record to record current debt and accept the current decisions.';
  // lines this build could not read are skipped and kept as they are: a newer build's entries, a merge conflict's markers
  if (ledger.skipped) { summary.message += ` ${count(ledger.skipped, 'ledger line')} could not be read and ${plural(ledger.skipped, 'is', 'are')} kept as ${plural(ledger.skipped, 'it is', 'they are')}.`; report.notes.push(...ledger.notes); }
  report.ledger = summary;
  // the same exception accepted three times or more is proposed as the rule it is (warn only, never applied)
  const repeated = repeatedExceptions(ledger.entries, relative(report.root, path) || path);
  if (repeated.length) report.shape = [...(report.shape ?? []).filter(note => note.id !== 'repeated-exceptions'), ...repeated];
  report.notes.push(summary.message);
  const elapsed = performance.now() - start;
  profileDuration('phase:ledger', elapsed);
  report.timing.totalMs += elapsed;
  return report;
}
