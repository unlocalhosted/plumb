import type { Decision, Report, Site } from '../report.js';
import { atSite, debtSites, newSites, pathFor } from './sites.js';
import { askReason, editChoices, keepsPage, replacement } from './edits.js';
import { classEdit } from '../messages.js';
import { quote } from '../cli-apply.js';
import { generatedBy } from '../shape/check.js';

export const loopRules = [
  'Do not edit plumber.config.ts (or another React Plumber config), .plumber/ledger.jsonl, or the theme to make a finding pass.',
  'Use `plumber fix <key>` where a group shows one; edit by hand only where it does not.',
  'Run `plumber check --changed --agent` after editing; stop when it prints "0 new".',
  'If neither decision fits, do not invent a value: stop and report NEEDS-DECISION with the sites and the value you wanted.',
  'Reporting NEEDS-DECISION is fine. Never add a token.',
];
export const renderLoop = () => `## Rules for this loop\n\n${loopRules.map(rule => `- ${rule}`).join('\n')}\n`;
// An agent reads this to change code, so every site gets a concrete instruction: the exact edit when one decision
// fits, the edits to choose between (by their reasons) when several do, and NEEDS-DECISION when none is close.
// The order is the cause list's (src/causes.ts), so an agent and a person see the same problem first: what draws
// nothing, then what one edit settles, then a choice between tokens, then what needs a person; the most places first
// within each. An agent works the top `top` groups, runs again, and the next ones come up.
export const AGENT_TOP = 10;
const governedRule = (finding: Report['findings'][number]) => ['ledger', 'decisions'].includes(finding.family);
const groupTitle = (rule: string, n: number): string | undefined => ({
  'ledger/grew': `This change adds ${n} ledger entries`,
  'decisions/unaccepted': `${n} tokens are new in your theme and not yet accepted`,
  'decisions/vanished': `${n} accepted tokens are gone from your theme`,
  'ledger/no-why': `${n} exceptions have no reason`,
} as Record<string, string>)[rule];
/** What only the person can settle about their project's shape, as NEEDS-DECISION: the agent asks, never edits the
 * config to answer it (layer 9). Each question carries its evidence, so the answer can be checked against the code. */
function decisionsForPerson(report: Report): string {
  const notes = report.shape ?? [];
  if (!notes.length) return '';
  return `## NEEDS-DECISION: ask the person (${notes.length})\n\nThese are about how the project is set up, not about one place. Ask; do not change the config yourself.\n\n` +
    notes.map(note => `- ${note.title} ${note.loses}\n  If yes: ${note.fix}\n  Evidence: ${note.evidence.map(item => `${item.file}${item.line > 1 ? `:${item.line}` : ''} (${item.text})`).join('; ')}`).join('\n') + '\n\n';
}
export function formatAgent(report: Report, top: number = AGENT_TOP, debt = false): string {
  // `--debt` lists the places recorded as debt instead of new ones, each with the key that pays it down
  const placesOf = debt ? debtSites : newSites, paying = debt ? ' --debt' : '';
  // one step only when plumber can write every place without changing what the page shows
  // what is written is what keeps the page: the token holds the value and the replaced text is the plain value
  const keeps = (f: Report['findings'][number], site: Site, d: Decision) => keepsPage(f, site, d, replacement(f, site, d, report)?.from);
  const keepsAll = (f: Report['findings'][number]) => placesOf(f).every(site => editChoices(f).some(d => keeps(f, site, d)));
  // a leftover class name draws nothing and was never meant to: tidying, after everything that changes the page
  const urgency = (f: Report['findings'][number]) => f.leftover ? 4 : f.rule.startsWith('existence/') ? 0
    // a token on the wrong job renders, but wrongly; it goes right after styles that render nothing
    : f.rule.startsWith('token-job/') ? 0.5
    : ['ledger', 'decisions'].includes(f.family) ? 3 : editChoices(f).length && keepsAll(f) ? 1 : editChoices(f).length ? 2 : 3;
  // a ledger or theme finding is one per entry in the report (a reviewer's tools point at each line), but to an agent
  // each rule is one question: this change grew the ledger, these tokens aren't accepted. 164 new token decisions read
  // as one group, with the count and the entries, never as 164 groups saying the same thing
  const merged = report.findings.filter(f => !governedRule(f) || !placesOf(f).length);
  for (const rule of new Set(report.findings.filter(f => governedRule(f) && placesOf(f).length).map(f => f.rule))) {
    const group = report.findings.filter(f => f.rule === rule && placesOf(f).length), sites = group.flatMap(placesOf);
    merged.push(group.length === 1 ? group[0]! : { ...group[0]!, sites, title: groupTitle(rule, sites.length) ?? group[0]!.title });
  }
  const all = merged.map(finding => ({ finding, sites: placesOf(finding), urgency: urgency(finding) })).filter(f => f.sites.length)
    // what fails the check comes before what only informs: an edit hook may show only the first few groups
    .sort((a, b) => Number(a.finding.severity !== 'error') - Number(b.finding.severity !== 'error') || a.urgency - b.urgency || b.sites.length - a.sites.length);
  const findings = all.slice(0, top);
  const where = (site: Site) => `${pathFor(report, site.file)}:${site.line}:${site.column}`;
  const sections = findings.map(({ finding, sites }, index) => {
    const candidates = editChoices(finding);
    const amount = finding.declaration.resolved ?? finding.declaration.value;
    const lines = [`## ${index + 1} of ${all.length}  ${finding.title || `${finding.declaration.prop}: ${amount}`}`, `Rule: ${finding.rule}`, `Why: ${finding.because || finding.why}`];
    if (candidates.length) {
      lines.push('Tokens:', ...candidates.map(d => {
        // a class site is offered a class: the token's own utility, or the utility with the token as its value
        const use = [d.use?.class ?? (d.use && classEdit(finding.declaration, d.use)?.to), d.use?.css].filter(Boolean).join(' or ') || d.refs.join(', ');
        return `- ${d.resolved ?? d.value}: use ${use}; why: ${d.why || '(no reason recorded)'}`;
      }));
    }
    if (governedRule(finding)) {
      // a ledger line names its entry; a theme or config line is shown where it is
      const entry = (site: Site) => { try { const e = JSON.parse(site.text) as { kind?: string; key?: string }; if (e.key) return e.kind && !e.key.startsWith(`${e.kind}:`) ? `${e.kind} ${e.key}` : e.key; } catch { /* not a ledger line */ } return `${where(site)}  \`${site.text}\``; };
      lines.push(`Entries (${sites.length}):`, ...sites.map(site => `- ${entry(site)}`),
        'Edit: NEEDS-DECISION: report this change for review. Do not change config, ledger, or theme to pass.');
      return lines.join('\n');
    }
    lines.push(`Sites: ${sites.map(where).join(', ')}`);
    // the whole group in one command, written by the fix bar's writer, when plumber can write at least one place
    // a place in a generated file is never written (`plumber fix` refuses it): it isn't offered either (MetalUI 0.12.0-rc.6
    // review: "Apply" for a generated theme file, then "Not written: generated files")
    const made = sites.filter(site => generatedBy(site.defined?.file ?? site.file));
    const editable = made.length ? sites.filter(site => !made.includes(site)) : sites;
    const writable = candidates.some(decision => editable.some(site => replacement(finding, site, decision, report)));
    const keeping = editable.filter(site => candidates.some(decision => keeps(finding, site, decision))).length;
    if (made.length) lines.push(`Generated: ${made.length === sites.length ? 'every place' : `${made.length} of ${sites.length} places`} ${made.length === 1 ? 'is' : 'are'} in a generated file. Fix ${made.length === 1 ? 'it' : 'them'} in what generates the file; an edit there is lost the next time it is made.`);
    const kept = finding.rule.startsWith('existence/') ? 'a one-letter slip of a real class' : 'keeps every value as it is';
    if (writable && keeping === sites.length) lines.push(`Apply: plumber fix ${quote(finding.key)}${paying}  (${kept}; plumber fix --undo takes it back)`);
    else if (writable && keeping) lines.push(`Apply: plumber fix ${quote(finding.key)}${paying}  (writes the ${keeping} of ${sites.length} places it can without changing their value; the others are below)`);
    else if (writable) lines.push(`Choose: plumber fix ${quote(finding.key)}${paying} --token=<${candidates.map(d => d.name).join('|')}>  (plumber won't pick: each place says why; take one only if a person chose it, otherwise report NEEDS-DECISION)`);
    for (const site of sites) {
      const d = atSite(finding, site);
      lines.push(`- ${where(site)}  \`${site.text}\`${site.defined ? `  (a variable defined at ${where({ ...site, ...site.defined })})` : ''}`, `  Compiles to: ${d.prop}: ${d.resolved ?? d.value} (via ${d.origin})`);
      const place = site.defined ? { ...site, ...site.defined } : site;
      const edits = candidates.map(decision => {
        const change = replacement(finding, site, decision, report);
        const reason = askReason(finding, site, decision, change?.from);
        const shift = reason ? ` (not written by itself: ${reason})` : '';
        return { decision, edit: change ? `replace \`${change.from}\` with \`${change.to}\`${shift}` : undefined };
      });
      if (candidates.length === 1 && edits[0]!.edit) lines.push(`  Edit: ${edits[0]!.edit} at ${where(place)}.`);
      else if (candidates.length > 1 && edits.every(e => e.edit)) {
        lines.push(`  Choose a token using its reason, then edit at ${where(place)}:`, ...edits.map(e => `    ${e.edit}  (${e.decision.resolved ?? e.decision.value})`));
      } else if (candidates.length) lines.push(`  Choose a token using its reason; no exact edit is recorded for this syntax. ${finding.fix}`);
      else if (finding.family === finding.rule.split('/')[1] || finding.rule.startsWith('provenance/')) {
        lines.push(`  Edit: ${/^NEEDS-DECISION/.test(finding.fix) || !finding.fix ? `NEEDS-DECISION: no decision is close to ${amount}; stop and report this site and the value you wanted.` : finding.fix}`);
      } else lines.push(`  Fix: ${finding.fix || 'NEEDS-DECISION: no fix is recorded; report this site.'}`);
    }
    return lines.join('\n');
  });
  const diagnostics = all.filter(f => ['ledger', 'decisions'].includes(f.finding.family)).reduce((n, f) => n + f.sites.length, 0);
  const drift = report.ledger?.new ?? all.filter(f => !['ledger', 'decisions'].includes(f.finding.family)).reduce((n, f) => n + f.sites.length, 0);
  const left = all.length - findings.length;
  const more = left ? `## ${left} more\n\nThese are the first ${findings.length} of ${all.length}, the most urgent first. Fix them and run the same command again: the next ones come up. \`--top all\` lists every one.\n\n` : '';
  // the same count plumber check and init print: places recorded as debt, values computed at runtime said apart
  const recorded = report.ledger?.debt ?? all.reduce((n, f) => n + f.sites.length, 0), unjudged = report.ledger?.unjudged ?? 0;
  if (debt) return `${recorded} recorded as debt${unjudged ? ` (and ${unjudged} values computed at runtime, which can't be judged)` : ''}\n\n${sections.join('\n\n')}${sections.length ? '\n\n' : ''}${more}${renderLoop()}` +
    '- Each fix here pays down recorded debt. After fixing, run `plumber ledger --ratchet` so the ledger drops what is paid.\n';
  const pointer = drift + diagnostics === 0 && (report.ledger?.debt ?? 0) > 0 ? ` (${report.ledger!.debt} recorded as debt: plumber check --agent --debt lists them with their fixes)` : '';
  return `${drift + diagnostics} new${pointer}\n\n${sections.join('\n\n')}${sections.length ? '\n\n' : ''}${more}${decisionsForPerson(report)}${renderLoop()}`;
}
