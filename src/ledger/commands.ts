import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { UsageError } from '../errors.js';
import { count } from '../messages.js';
import { parseSync } from 'oxc-parser';
import { namedAnchors } from '../collect/source.js';
import { maskImports } from '../collect/stylesheets.js';
import { parseCss, selectorText } from '../lower/css.js';
import type { Rule } from 'lightningcss';
import { familiesFor } from '../rules/families.js';
import { compatible } from '../../overlay/src/token-jobs.js';
import type { Report } from '../report.js';
import { initProject } from '../adoption/init.js';
import { author, linesSinceLedger } from './git.js';
import { brokenFinding, currentDecisions, decisionEntry, decisionKey, findingGroups, followedDebt } from './keys.js';
import { entryCount, ledgerPath, readLedger, updateLedger } from './store.js';
import type { LedgerEntry } from './types.js';
import { judgedElsewhereFolders } from '../project.js';
import { containsPath } from '../source-boundary.js';

export interface CommandOptions { force?: boolean; why?: string; key?: string; rule?: string; site?: string; ratchet?: boolean; prune?: boolean; rebase?: boolean; migrate?: boolean }
function stamp(root: string): Pick<LedgerEntry, 'on' | 'by'> {
  const by = author(root);
  return { on: new Date().toISOString().slice(0, 10), ...(by ? { by } : {}) };
}
function acceptSet(report: Report, entries: LedgerEntry[], why?: string, inferred = false): LedgerEntry[] {
  const attribution = stamp(report.root);
  const accepted = new Map(entries.map(entry => [entry.key, entry]));
  for (const decision of currentDecisions(report)) {
    const entry = decisionEntry(decision);
    const previous = accepted.get(entry.key);
    // Preserve attribution and reasons for unchanged accepted records: --why speaks
    // only for the decisions this acceptance adds or changes.
    if (previous?.kind === 'decision' && previous.value === entry.value && previous.origin === entry.origin && previous.tier === entry.tier && JSON.stringify(previous.refs) === JSON.stringify(entry.refs)) continue;
    accepted.set(entry.key, { ...entry, ...attribution, why: why ?? decision.why, ...(inferred ? { inferred: true } : {}) });
  }
  // accepting the theme takes it whole: a token gone from it leaves the record in the same step
  const now = new Set(currentDecisions(report).map(decision => decisionEntry(decision).key));
  for (const [key, entry] of accepted) if (entry.kind === 'decision' && !now.has(key)) accepted.delete(key);
  return [...accepted.values()];
}
export function parseSite(root: string, input: string): { file: string; line: number } {
  const match = /^(.*):(\d+)$/.exec(input);
  if (!match?.[1] || Number(match[2]) < 1 || !Number.isSafeInteger(Number(match[2]))) throw new UsageError('Provide a site as file:line (one-based).');
  return { file: resolve(root, match[1]), line: Number(match[2]) };
}
async function anchorExists(root: string, entry: LedgerEntry): Promise<boolean> {
  if (!entry.path || !entry.anchor) return true;
  const file = resolve(root, entry.path);
  let text: string;
  try { text = await readFile(file, 'utf8'); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
  if (entry.anchor === '<module>') return true;
  if (/\.[jt]sx?$/.test(file)) {
    const parsed = parseSync(file, text);
    return parsed.errors.length > 0 || namedAnchors(parsed.program).some(anchor => anchor.name === entry.anchor);
  }
  if (!file.endsWith('.css')) return true;
  try {
    const anchors = new Set<string>();
    function walk(rules: Rule[], parent?: string): void {
      for (const rule of rules) {
        if (rule.type === 'style') for (const selector of rule.value.selectors) {
          const authored = selectorText(selector);
          const anchor = parent ? authored.includes('&') ? authored.replaceAll('&', parent) : `${parent} ${authored}` : authored;
          anchors.add(anchor); walk(rule.value.rules ?? [], anchor);
        }
        else if (rule.type === 'media' || rule.type === 'supports' || rule.type === 'container' || rule.type === 'layer-block') walk(rule.value.rules, parent);
      }
    }
    walk(parseCss(maskImports(text, true), file).rules);
    return anchors.has(entry.anchor);
  } catch { return true; } // An unreadable retained file is never automatic approval.
}
export async function ledgerCommand(command: string, report: Report, options: CommandOptions): Promise<{ message: string; entries: LedgerEntry[]; moves: { from: string; to: string }[] }> {
  if (command === 'init') return initProject(report.root, {
    ...(report.config.path ? { config: report.config.path } : {}),
    ...(options.force === undefined ? {} : { force: options.force }),
  }, text => process.stdout.write(text));
  const groups = findingGroups(report);
  // A family with no tokens is a setup step (read.tokens.<family>), never debt to carry.
  const current = new Map([...groups].filter(([, group]) => group.finding.rule !== 'config/no-tokens').map(([key, group]) => [key, group.entry]));
  const moves: { from: string; to: string }[] = [];
  let message = '';
  const attribution = stamp(report.root);
  // one read-modify-write under the ledger's lock (store.ts): the overlay's accept and a terminal's never lose each other's entry
  const entries = await updateLedger(report.root, async ledger => {
  let entries = [...ledger.entries];
  // debt recorded under a check an upgrade renamed is rewritten under today's name (followedDebt): --record does not
  // call it growth, and --ratchet does not drop it as gone
  const followed = followedDebt(entries, current.keys());
  if (followed.size) entries = entries.map(entry => {
    const to = followed.get(entry.key), now = to ? current.get(to) : undefined;
    if (!to || !now) return entry;
    moves.push({ from: entry.key, to });
    return { ...entry, key: to, ...(now.rule === undefined ? {} : { rule: now.rule }), ...(now.family === undefined ? {} : { family: now.family }) };
  });
  if (command === 'baseline') {
    const old = new Map(entries.map(entry => [entry.key, entry]));
    // a place inside a linked package with its own React Plumber config is that package's debt, recorded in its own
    // ledger: recording it here too counted the library's debt in the app's (429 lines on one site, taken out again
    // only by --migrate)
    const elsewhere = await judgedElsewhereFolders(report.root);
    const ours = (entry: LedgerEntry) => !entry.path || !elsewhere.some(folder => containsPath(folder, resolve(report.root, entry.path!)));
    // a style broken on the page today is fixed, not recorded: `init` leaves it out the same way, and `check` keeps failing
    // on it (neon's sweep of 2026-12-11)
    const working = (entry: LedgerEntry) => { const group = groups.get(entry.key); return !group || !brokenFinding(group.finding); };
    const debt = [...current.values()].filter(entry => old.get(entry.key)?.kind !== 'exception' && ours(entry) && working(entry));
    const growth = debt.filter(entry => old.get(entry.key)?.kind !== 'debt' || entryCount(entry) > entryCount(old.get(entry.key)!));
    // places an upgrade found in code nobody touched (on lines unchanged since the ledger was written) are what
    // recording is for: they grow the ledger without --force. New code still needs a fix or a reviewed --force
    const lines = ledger.exists && growth.length ? linesSinceLedger(report.root, ledgerPath(report.root)) : undefined;
    const fromNewCode = growth.filter(entry => !lines || (groups.get(entry.key)?.sites.some(site => !lines.unchanged(site.file, site.line)) ?? true));
    if (ledger.exists && fromNewCode.length && !options.force) throw new UsageError(`Baseline refuses debt growth from new code (${count(fromNewCode.length, 'key')}); fix new findings or use plumber ledger --record --force after review.`);
    entries = [...entries.filter(entry => entry.kind !== 'debt'), ...debt.map(entry => ({ ...entry, ...(old.get(entry.key)?.kind === 'debt' ? old.get(entry.key)! : attribution), count: entry.count!, resolved: entry.resolved! }))];
    if (!ledger.exists) entries = acceptSet(report, entries, undefined, true);
    const broken = report.findings.filter(finding => finding.rule !== 'config/no-tokens' && brokenFinding(finding)).reduce((sum, finding) => sum + finding.sites.length, 0);
    message = `Baseline recorded ${count(debt.reduce((sum, entry) => sum + entryCount(entry), 0), 'place')} as known debt.`
      + (broken ? ` ${count(broken, 'broken style')} ${broken === 1 ? 'was' : 'were'} left out: fix ${broken === 1 ? 'it' : 'them'}; plumber check fails until then.` : '')
      + (followed.size ? ` ${count(followed.size, 'line')} recorded under a check that was renamed now ${followed.size === 1 ? 'carries' : 'carry'} its new name.` : '');
  } else if (command === 'accept-decisions') {
    entries = acceptSet(report, entries, options.why);
    message = `Accepted ${count(currentDecisions(report).length, 'current decision')}.`;
  } else if (command === 'accept') {
    if (!options.why?.trim()) throw new UsageError('plumber ledger accept requires --why "…"; exceptions need a written reason.');
    if (options.key && (options.rule || options.site) || !options.key && !(options.rule && options.site)) throw new UsageError('Use plumber ledger accept <key> or plumber ledger accept --rule <rule> --site <file:line>.');
    const site = options.site ? parseSite(report.root, options.site) : undefined;
    const selected = [...groups.values()].filter(group => options.key ? group.entry.key === options.key : group.finding.rule === options.rule && group.sites.some(s => s.file === site!.file && s.line === site!.line));
    if (!selected.length) throw new UsageError('No current finding matches the supplied key/rule/site.');
    const keys = new Set(selected.map(group => group.entry.key));
    entries = [...entries.filter(entry => !keys.has(entry.key)), ...selected.map(group => ({ ...group.entry, kind: 'exception' as const, ...attribution, why: options.why! }))];
    // An exception-only adoption still starts with a snapshot of current decisions.
    if (!ledger.exists) entries = acceptSet(report, entries, undefined, true);
    message = `Accepted ${count(selected.length, 'exception entry', 'exception entries')}: ${[...keys].join(', ')}.`;
  } else if (command === 'ledger') {
    if (!ledger.exists) throw new UsageError('No ledger exists; run plumber ledger --record first.');
    if (options.rebase) {
      const occupied = new Set(entries.map(entry => entry.key));
      const identity = (entry: LedgerEntry) => JSON.stringify([entry.rule, entry.owner, entry.prop, entry.authored, entry.resolved, entryCount(entry)]);
      // Refuse ambiguous many-to-one moves. A site must retain every field
      // except path/anchor; changed source text needs an explicit acceptance.
      const missing = entries.filter(entry => entry.kind !== 'decision' && entry.kind !== 'declined' && !current.has(entry.key));
      const vanished = await Promise.all(missing.map(async entry => !await anchorExists(report.root, entry)));
      const orphaned = missing.filter((_, index) => vanished[index]);
      for (const entry of orphaned) {
        if (!entry.rule || !entry.authored) continue;
        const identical = [...current.values()].filter(candidate => !occupied.has(candidate.key) && identity(candidate) === identity(entry));
        const anchored = identical.filter(candidate => candidate.anchor === entry.anchor);
        const inFile = identical.filter(candidate => candidate.path === entry.path);
        const candidates = anchored.length ? anchored : inFile.length ? inFile : identical;
        if (candidates.length !== 1) continue;
        const competing = orphaned.filter(other => other !== entry && !moves.some(move => move.from === other.key) && identity(other) === identity(entry) &&
          (anchored.length ? other.anchor === entry.anchor : inFile.length ? other.path === entry.path : true));
        if (competing.length) continue;
        const target = candidates[0]!;
        moves.push({ from: entry.key, to: target.key });
        occupied.add(target.key);
        Object.assign(entry, { key: target.key, path: target.path, anchor: target.anchor });
      }
    }
    const decisionKeys = new Set(currentDecisions(report).map(decisionKey));
    if (options.ratchet) entries = entries.flatMap(entry => {
      if (entry.kind !== 'debt') return [entry];
      const count = current.get(entry.key)?.count ?? 0;
      return count ? [{ ...entry, count: Math.min(entryCount(entry), count) }] : [];
    });
    if (options.prune) entries = entries.filter(entry => entry.kind === 'declined' || (entry.kind === 'decision' ? decisionKeys.has(entry.key) : current.has(entry.key)));
    // --migrate: lines for a linked package with its own React Plumber config leave this ledger; that package's own
    // ledger is their record. Only those lines: this app's debt, exceptions and decisions are never touched.
    let migrated = 0;
    if (options.migrate) {
      const elsewhere = await judgedElsewhereFolders(report.root);
      const before = entries.length;
      entries = entries.filter(entry => entry.kind === 'decision' || entry.kind === 'declined' || !entry.path || !elsewhere.some(folder => containsPath(folder, resolve(report.root, entry.path!))));
      migrated = before - entries.length;
    }
    message = [...moves.map(move => `Moved ${move.from} -> ${move.to}`), ...options.migrate ? [migrated ? `Moved out ${count(migrated, 'line')} for packages judged by their own React Plumber config.` : 'No lines belong to another package.'] : []].join('\n') || `Ledger has ${count(entries.length, 'entry', 'entries')}.`;
  } else throw new UsageError(`Unknown ledger command: ${command}.`);
  return entries;
  });
  return { message, entries, moves };
}
export async function inspectLedger(command: 'show' | 'why', input: string, report: Report) {
  const ledger = await readLedger(report.root);
  const groups = findingGroups(report);
  // `show` (and `why <key>`) takes a ledger key, a rule, or a finding's key as `check` prints it: a hashed key shortened
  // to 8+ characters names it too
  const named = (key: string) => key === input || /^[0-9a-f]{64}$/.test(key) && input.length >= 8 && key.startsWith(input);
  const site = command === 'why' ? parseSite(report.root, input) : undefined;
  const findings = [...groups.values()].filter(group => command === 'show' ? group.entry.key === input || group.finding.rule === input || named(group.finding.key) : group.sites.some(s => s.file === site!.file && s.line === site!.line));
  const keys = new Set(findings.map(group => group.entry.key));
  const entries = ledger.entries.filter(entry => keys.has(entry.key) || command === 'show' && (entry.key === input || entry.rule === input));
  const declarations = command === 'why' ? report.declarations.filter(d => d.site.file === site!.file && d.site.line === site!.line) : findings.flatMap(group => group.declarations);
  const decisions = report.decisions.filter(decision => declarations.some(d => d.refs.some(ref => decision.refs.includes(`var(${ref})`)) || familiesFor(d.prop).includes(decision.family as ReturnType<typeof familiesFor>[number]) && (d.resolved ?? d.value) === (decision.resolved ?? decision.value)
    // a token of the same value fits only if its job and owner allow this place: another component's private token, or
    // a button's words for a page's white, is no answer here (MetalUI rc.6 review)
    && compatible(decision, { prop: d.prop, file: d.site.file })) || findings.some(group => group.finding.decisions.some(d => decisionKey(d) === decisionKey(decision))));
  const decisionKeys = new Set(decisions.map(decisionKey));
  const lines = (await readFile(ledgerPath(report.root), 'utf8').catch(error => { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return ''; throw error; })).split(/\r?\n/);
  return { findings: findings.map(group => ({ ...group.finding, key: group.entry.key, declaration: group.declarations[0]!, sites: group.sites })), declarations, decisions,
    ledger: ledger.entries.filter(entry => entries.includes(entry) || decisionKeys.has(entry.key)).map(entry => ({ entry, file: ledgerPath(report.root), line: lines.findIndex(line => { try { return (JSON.parse(line) as LedgerEntry).key === entry.key; } catch { return false; } }) + 1 })) };
}
