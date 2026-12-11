import { relative } from 'node:path';
import type { Decision, Declaration, Report } from '../report.js';
import type { FindingGroup, LedgerEntry } from './types.js';

export const normalizeAuthored = (text: string) => text.replace(/["'`]/g, '').replace(/\s+/g, ' ').trim();
const locationsBySite = new WeakMap<Declaration['site'], string>();
export function siteLocation(site: Declaration['site']): string {
  let key = locationsBySite.get(site);
  if (key === undefined) { key = JSON.stringify([site.file, site.line, site.column, site.text]); locationsBySite.set(site, key); }
  return key;
}
/** A rule that took some findings over from another keeps the debt recorded under the one it came from: the place is
 * the same, only its kind of finding is finer. Without this, an upgrade reports recorded debt as new. */
export const formerRules: Readonly<Record<string, readonly string[]>> = {
  'provenance/elevation/ring': ['provenance/elevation', 'provenance/arbitrary'],
};
export function formerKeys(key: string): string[] {
  const rule = key.slice(0, key.indexOf(':'));
  return (formerRules[rule] ?? []).map(former => former + key.slice(rule.length));
}
/**
 * Recorded debt follows its place: for each finding key the ledger does not hold, the debt line recorded at the same
 * place (`owner:prop:authored@path#anchor`, everything after the rule) under a check that no longer fires there. That
 * is a check an upgrade renamed, split or folded into another: the code is the same, only Plumber's name for what is
 * wrong with it changed. Before, a hand-kept list of renames (formerRules) missed most of them, and an upgrade with no
 * code change failed CI with old debt reported as new. Exceptions follow only that list: their reason was written
 * about one check. A changed line is a different place, judged afresh. Returns former key → current key, one to one.
 */
export function followedDebt(entries: readonly LedgerEntry[], current: Iterable<string>): Map<string, string> {
  const keys = new Set(current);
  const accepted = new Map(entries.map(entry => [entry.key, entry]));
  const placeOf = (key: string) => key.slice(key.indexOf(':') + 1);
  const debtAt = new Map<string, string[]>();
  for (const entry of entries) if (entry.kind === 'debt') { const at = placeOf(entry.key); (debtAt.get(at) ?? debtAt.set(at, []).get(at)!).push(entry.key); }
  const carried = new Map<string, string>();
  for (const key of keys) {
    if (accepted.has(key)) continue;
    for (const former of [...formerKeys(key), ...(debtAt.get(placeOf(key)) ?? [])]) {
      if (former !== key && accepted.has(former) && !keys.has(former) && !carried.has(former)) { carried.set(former, key); break; }
    }
  }
  return carried;
}
export const decisionKey = (decision: Pick<Decision, 'family' | 'name'>) => `decision:${decision.family}:${decision.name}`;
export function currentDecisions(report: Report): Decision[] {
  // Framework defaults are remembered for diagnostics, never implicitly accepted.
  return [...new Map([...report.decisionInventory ?? [], ...report.decisions].filter(decision => decision.origin !== 'framework').map(decision => [decisionKey(decision), decision])).values()];
}
export function decisionEntry(decision: Decision): LedgerEntry {
  return { key: decisionKey(decision), kind: 'decision', family: decision.family, value: decision.value,
    refs: decision.refs, origin: decision.origin, tier: decision.tier, ...(decision.resolved === undefined ? {} : { resolved: decision.resolved }) };
}
export function findingGroups(report: Report): Map<string, FindingGroup> {
  const groups = new Map<string, FindingGroup>();
  const groupLocations = new Map<string, Set<string>>();
  const locations = new Map<string, Declaration[]>();
  const location = siteLocation;
  for (const declaration of report.declarations) {
    const key = location(declaration.site);
    const list = locations.get(key) ?? [];
    list.push(declaration); locations.set(key, list);
  }
  for (const finding of report.findings) {
    // Finding sites may be distinct objects from their exact declarations. Keep
    // acceptance on the report site, without changing the fix group's key.
    finding.sites = finding.sites.map(({ ledger: _ledger, ...site }) => site);
    const sites = new Map<string, typeof finding.sites>();
    for (const site of finding.sites) {
      const key = location(site), copies = sites.get(key) ?? [];
      copies.push(site); sites.set(key, copies);
    }
    const occurrences = finding.occurrences ?? finding.sites.map(site => {
      const candidates = locations.get(location(site)) ?? [];
      return candidates.find(declaration => declaration.prop === finding.declaration.prop) ?? candidates[0] ?? { ...finding.declaration, site };
    });
    // A finding can retain a site without an occurrence (for example after
    // compiler fallback grouping). It still needs its own authored identity.
    const occurrenceLocations = new Set(occurrences.map(declaration => location(declaration.site)));
    const missing = finding.sites.filter(site => !occurrenceLocations.has(location(site)));
    const keys = new Set<string>();
    for (const declaration of [...occurrences, ...missing.map(site => ({ ...finding.declaration, site }))]) {
      const site = declaration.site;
      const path = relative(report.root, site.file).replaceAll('\\', '/');
      const anchor = site.anchor ?? '<module>';
      const owner = declaration.owner.name === site.file ? '<module>' : declaration.owner.name;
      const authored = normalizeAuthored(site.text);
      const key = `${finding.rule}:${owner}:${declaration.prop}:${authored}@${path}#${anchor}`;
      keys.add(key);
      for (const reportSite of sites.get(location(site)) ?? []) {
        if (!reportSite.ledger) reportSite.ledger = { key, status: 'new' };
      }
      let group = groups.get(key);
      if (!group) {
        group = { entry: { key, kind: 'debt', rule: finding.rule, family: finding.family, owner, prop: declaration.prop, authored, path, anchor,
          resolved: declaration.resolved ?? declaration.value, count: 0 }, finding, declarations: [], sites: [] };
        groups.set(key, group);
        groupLocations.set(key, new Set());
      }
      // Compiler fallbacks/conditions are not additional physical authored sites.
      const seen = groupLocations.get(key)!;
      if (seen.has(location(site))) continue;
      seen.add(location(site));
      group.sites.push(site); group.declarations.push(declaration); group.entry.count = group.sites.length;
    }
    finding.ledgerKeys = [...keys];
  }
  return groups;
}

/** A style that was meant and compiles to nothing (a class written as a utility, a variable read with no value and no
 * fallback) is broken on the page today, not drift: `init` leaves it out of the baseline, and `check` fails on it
 * until it is fixed or accepted, whatever else changed since the ledger. A bare leftover marker is a warning, and
 * debt like any other (MetalUI rc.8: 29 of 31 "broken styles" were unused markers). */
export const brokenFinding = (finding: { rule: string; title?: string; leftover?: true }): boolean =>
  finding.rule.startsWith('existence/') && !finding.leftover
  // a variable never defined but read with a fallback (`var(--x, #111)`) draws its fallback: not broken
  && !(finding.rule === 'existence/dead-var' && /always uses/.test(finding.title ?? ''));
