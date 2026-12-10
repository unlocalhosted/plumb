import type { Decision, Finding, Report, Site } from '../report.js';
import { sourceHash } from '../collect/cache.js';
import { lineStarts } from '../collect/source.js';
import { cssCode } from '../collect/stylesheets.js';
import { useFor } from '../rules/provenance.js';
import { numericUse } from '../decisions/spacing.js';
import { atSite, newSites, pathFor } from './sites.js';
import { classEdit, signed } from '../messages.js';

export interface StructuredEdit {
  id: string;
  findingKey: string;
  rule: string;
  family: string;
  file: string;
  line: number;
  column: number;
  start: number;
  end: number;
  from: string;
  to: string;
  token: string;
  /** Written without a person's pick: it keeps what the page shows (see `keepsPage`). */
  keeps: boolean;
  /** The place's value before, and the token's value after (with "changes by theme" when it does). */
  was?: string;
  becomes?: string;
  /** The replaced text is an expression the value was read out of (a ternary, a template): a token would replace all
   * of it, so it is never written, picked or not. */
  expression?: true;
}

// One letter added, dropped, changed or two swapped: a slip of the hand, not a different name.
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, y: string) => x.slice(i + 1) === y.slice(i + 1);
  if (a.length === b.length) return rest(a, b) || a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/**
 * May plumber write this choice at this place without a person picking it? Only when the page keeps showing what was
 * meant. A token: it is the one token that holds the place's whole value in every theme (provenance records these on
 * the site as `holds`). A dead class: the choice is the only one offered and a one-letter slip of the class, so it
 * restores the style that was meant. Anything else changes the page, so a person picks it and sees old and new.
 */
export function keepsPage(finding: Finding, site: Site, decision: Decision, from?: string): boolean {
  if (from !== undefined && !plainValue(finding, site, from)) return false;
  if (finding.rule.startsWith('existence/')) {
    const choices = editChoices(finding);
    const base = (name: string) => name.slice(name.lastIndexOf(':') + 1).replace(/^!|!$/g, '');
    return choices.length === 1 && choices[0]!.name === decision.name && oneSlip(base(site.text), base(decision.name));
  }
  return site.holds?.length === 1 && site.holds[0] === decision.name;
}

/** Why a choice can't be written without a person: it is one of several tokens that hold the value, its value changes
 * under another theme, or it holds another value. Undefined when it keeps the page. */
export function askReason(finding: Finding, site: Site, decision: Decision, from?: string): string | undefined {
  if (keepsPage(finding, site, decision, from)) return undefined;
  if (from !== undefined && /^\s*--[\w-]+\s*:/.test(from)) return 'it is a custom property\'s own definition: pointing it at another token is a design call';
  if (from !== undefined && !plainValue(finding, site, from)) return `the value is read out of \`${from.trim()}\`, and a token would replace all of it`;
  if (finding.rule.startsWith('existence/')) return 'a different class, not a slip of this one: renaming it changes the page';
  const { was } = valueChange(finding, site, decision);
  const others = (site.holds ?? []).filter(name => name !== decision.name);
  if (site.holds?.includes(decision.name) && others.length) return `${others.join(', ')} ${others.length === 1 ? 'holds' : 'hold'} ${was ?? 'this value'} too: pick the one meant for this place`;
  const token = decision.resolved ?? decision.value;
  if (decision.resolvedModes?.dark) return `${decision.name} is ${token} in light and ${decision.resolvedModes.dark} in dark, so the dark page changes`;
  if (decision.varies) return `${decision.name} is ${token} here but has another value under another theme, so that theme's page changes`;
  return was === undefined ? 'it changes the value' : `${was} becomes ${token}`;
}

/**
 * Is the text a fix replaces the plain value itself? A class written as it is, or `prop: value` with the place's value.
 * Not a ternary or a template the value was read out of (`zIndex: held ? 30 : 20`), and not a custom property's own
 * definition: pointing a token at another token is a design call, even when the two are equal today.
 */
function plainValue(finding: Finding, site: Site, from: string): boolean {
  // a class, written as it is; first, since `hover:gap-10!` would otherwise read as a property `hover`
  if (from === site.text && !/;|\s/.test(from.trim())) return true;
  const match = /^\s*([\w-]+)\s*:\s*([\s\S]*?)\s*;?\s*$/.exec(from);
  if (!match) return from === site.text;
  if (match[1]!.startsWith('--')) return false;
  // the declared value, not the place's text: `zIndex: held ? 30 : 20` declares 30 and 20 and holds neither alone
  const value = match[2]!.replace(/^(['"`])([\s\S]*)\1$/, '$2').trim();
  return value === atSite(finding, site).value.trim();
}

function expressionAt(finding: Finding, site: Site, from: string): boolean {
  return !/^\s*--[\w-]+\s*:/.test(from) && /^\s*[\w-]+\s*:/.test(from) && !plainValue(finding, site, from);
}

/** The value a place holds and the value the token would give it, said plainly. */
export function valueChange(finding: Finding, site: Site, decision: Decision): { was?: string; becomes?: string } {
  if (finding.rule.startsWith('existence/')) return {};
  const d = atSite(finding, site);
  const was = d.resolved ?? d.value;
  const token = decision.resolved ?? decision.value;
  const becomes = decision.resolvedModes?.dark ? `${token}, ${decision.resolvedModes.dark} in dark` : decision.varies ? `${token}, and another value under another theme` : token;
  return { ...(was === undefined ? {} : { was }), ...(becomes === undefined ? {} : { becomes }) };
}

/** Exact replacement spelling shared by the agent and source-edit transports. */
export function replacement(finding: Finding, site: Site, decision: Decision, report: Report, decisionNames?: Set<string>): Pick<StructuredEdit, 'from' | 'to' | 'token'> | undefined {
  const d = atSite(finding, site);
  // a dead class's suggestion is a class, not a token: it is used as the finding offers it
  const use = finding.rule.startsWith('existence/') && decision.use?.class ? decision.use : useFor(decision, d.prop, decisionNames ?? new Set(decision.use?.class ? [...report.decisions, ...report.decisionInventory ?? []].map(d => d.name) : []));
  const edit = classEdit({ ...d, site }, use);
  if (edit) return { from: site.text, to: edit.beside ? `${site.text} ${edit.to}` : edit.to, token: decision.name };
  if (['class', 'arbitrary', 'apply'].includes(d.origin)) return undefined;
  const colon = site.text.indexOf(':');
  if (colon < 0 || !use.css.startsWith(`${d.prop}: `)) return undefined;
  const property = site.text.slice(0, colon).trim().replace(/["']/g, '');
  if (property.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`) !== d.prop) return undefined;
  const step = use.css.slice(d.prop.length + 2);
  if (!step.startsWith('var(') && !numericUse(decision)) return undefined;
  const value = d.dynamic?.kind === 'step' ? step : signed(step, d.value, site.text.slice(colon + 1));
  // A stepped value keeps its runtime multiplier: the token becomes the step.
  const written = d.dynamic?.kind === 'step' ? (value.startsWith('var(') ? `\`calc(${value} * \${${d.dynamic.by}})\`` : undefined) : JSON.stringify(value);
  if (written === undefined) return undefined;
  const to = d.origin === 'inline' ? `${site.text.slice(0, colon)}: ${written}` : `${d.prop}: ${value}`;
  return { from: site.text, to, token: decision.name };
}

// an unused-token finding lists the unused tokens themselves, never tokens to change to: pointing one at another (or at
// itself, `--step-1: var(--step-1)`) fixes nothing
export const editChoices = (finding: Finding) => finding.rule.startsWith('dead/') ? [] : (finding.choices ?? finding.decisions).filter(d => !(finding.rule.endsWith('/framework') && d.origin === 'framework'));
const sameSite = (a: Site, b: Site) => a.file === b.file && a.line === b.line && a.column === b.column;
/** A copy of a token's value carries its matching token per site (edits), not a list of choices. */
const siteChoices = (finding: Finding, site: Site): Decision[] => finding.rule.endsWith('/by-value') && !finding.choices?.length
  ? finding.decisions.filter(d => finding.edits?.some(edit => edit.token === d.name && sameSite(edit.site, site)))
  : editChoices(finding);

/** Only offer replacements whose authored text exists at the reported UTF-16 location. */
export function structuredEdits(report: Report, sources: ReadonlyMap<string, string>, decisionNames?: Set<string>, includeDebt = false): StructuredEdit[] {
  const edits = new Map<string, StructuredEdit>();
  const starts = new Map([...sources].map(([file, text]) => [file, lineStarts(text)]));
  for (const finding of report.findings) {
    if (['ledger', 'decisions'].includes(finding.family)) continue;
    // A person's explicit source write can pay down baseline debt. Accepted
    // exceptions stay excluded; automatic agent suggestions remain new-only.
    const sites = includeDebt ? finding.sites.filter(site => site.inScope !== false && (!site.ledger || site.ledger.status === 'new' || site.ledger.status === 'debt')) : newSites(finding);
    for (const site of sites) {
      // a class read through a variable is edited at its literal, not at the usage on the element
      const at = site.defined && sources.has(site.defined.file) ? { ...site, ...site.defined } : site;
      const source = sources.get(at.file), line = starts.get(at.file)?.[at.line - 1];
      if (source === undefined || line === undefined) continue;
      for (const decision of siteChoices(finding, site)) {
        let change = replacement(finding, site, decision, report, decisionNames);
        if (!change) continue;
        // whether it keeps the page is asked of the whole declaration, as the agent list asks it (`check --agent`): a
        // stylesheet's edit below replaces only the value, and the bare value is not a `prop: value` to judge
        const whole = change.from;
        let start = line + at.column - 1;
        if (atSite(finding, site).origin === 'stylesheet') {
          // Replace only the authored value; keep property spelling, comments and importance.
          const colon = site.text.indexOf(':');
          const value = site.text.slice(colon + 1);
          const code = cssCode(value).replace(/\s*!important\s*$/i, '');
          const leading = code.length - code.trimStart().length, end = code.trimEnd().length;
          if (colon < 0 || end <= leading) continue;
          start += colon + 1 + leading;
          change = { ...change, from: value.slice(leading, end), to: change.to.slice(change.to.indexOf(':') + 1).trim() };
        }
        const end = start + change.from.length;
        if (source.slice(start, end) !== change.from || change.from === change.to) continue;
        const id = sourceHash(JSON.stringify([at.file, start, end, change.from, change.to]));
        // A utility can compile to several declarations at the same authored site.
        if (!edits.has(id)) edits.set(id, { id, findingKey: finding.key, rule: finding.rule, family: finding.family,
          file: at.file, line: at.line, column: at.column, start, end, ...change, keeps: keepsPage(finding, site, decision, whole), ...(expressionAt(finding, site, whole) ? { expression: true as const } : {}), ...valueChange(finding, site, decision) });
      }
    }
  }
  return [...edits.values()];
}

export interface RefusedSite { rule: string; file: string; line: number; column: number; text: string; reason: string }
/**
 * Drift in this report which no edit can fix, each with the reason. These are the values the editor cannot write:
 * computed at runtime, written in a shared object elsewhere, or with no token close enough.
 */
export function refusedSites(report: Report, sources: ReadonlyMap<string, string>, edits: readonly StructuredEdit[]): RefusedSite[] {
  const starts = new Map([...sources].map(([file, text]) => [file, lineStarts(text)]));
  const edited = new Set(edits.map(edit => `${edit.file}:${edit.line}:${edit.column}`));
  const refused = new Map<string, RefusedSite>();
  for (const finding of report.findings) {
    if (!finding.rule.startsWith('provenance/')) continue;
    for (const site of finding.sites.filter(site => site.inScope !== false && (!site.ledger || site.ledger.status === 'new' || site.ledger.status === 'debt'))) {
      const source = sources.get(site.file), line = starts.get(site.file)?.[site.line - 1];
      const defined = site.defined;
      if (source === undefined || line === undefined || edited.has(`${site.file}:${site.line}:${site.column}`) || defined && edited.has(`${defined.file}:${defined.line}:${defined.column}`)) continue;
      const here = source.slice(line + site.column - 1, line + site.column - 1 + site.text.length) === site.text;
      const reason = finding.rule === 'provenance/opaque-inline' ? `Computed at runtime, so it cannot be edited here. ${finding.action ?? ''}`.trim()
        : !here && defined ? `Comes from a variable defined at ${pathFor(report, defined.file)}:${defined.line}:${defined.column}; change it there.`
        : !here ? 'Written in a shared style object or imported value, not at this element; change it where it is defined.'
        : !siteChoices(finding, site).length ? finding.action || 'No token is close enough. Pick one with the design owner, or add one to the theme.'
        : 'This spelling cannot be rewritten automatically; change it by hand.';
      refused.set(`${site.file}:${site.line}:${site.column}:${finding.rule}`, { rule: finding.rule, file: site.file, line: site.line, column: site.column, text: site.text, reason });
    }
  }
  return [...refused.values()];
}
