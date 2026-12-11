import { relative } from 'node:path';
import type { Finding } from './report.js';

/**
 * `plumber check --page --agent`: the page findings as a fix list an agent works through, the way `check --agent` lists
 * the static ones. A finding plumber can write names its `plumber fix p…` command; the rest are advice, said as such.
 */
export function formatCraftAgent(findings: readonly Finding[], root: string): string {
  const rank = { error: 0, warn: 1, info: 2 } as const;
  const sorted = [...findings].sort((a, b) => rank[a.severity] - rank[b.severity] || Number(!a.apply) - Number(!b.apply) || a.rule.localeCompare(b.rule));
  const where = (finding: Finding) => finding.sites.slice(0, 3).map(site => `${relative(root, site.file).replaceAll('\\', '/')}:${site.line}:${site.column}`).join(', ') + (finding.sites.length > 3 ? ` and ${finding.sites.length - 3} more` : '');
  const writable = sorted.filter(finding => finding.apply).length;
  const sections = sorted.map((finding, index) => [
    `## ${index + 1} of ${sorted.length}  ${finding.title}`,
    `Rule: ${finding.rule} (${finding.severity})`,
    `Where: ${where(finding)}`,
    ...(finding.because ? [`Why: ${finding.because}`] : []),
    finding.apply
      ? `Fix: plumber fix ${finding.apply.key}  (${finding.apply.from ? `${finding.apply.from} → ${finding.apply.to}` : `adds ${finding.apply.to}`})`
      : `Advice, no automatic edit: ${finding.action || finding.fix || 'look at the element and decide.'}`,
  ].join('\n'));
  return `${sorted.length} page ${sorted.length === 1 ? 'finding' : 'findings'}, ${writable} with an edit plumber can write\n\n${sections.join('\n\n')}${sections.length ? '\n\n' : ''}` +
    '- Run each Fix command; it prints an undo id. Then run the page check again: fixed findings drop out.\n' +
    '- Advice has no edit: change the code by hand, or leave it and say why.\n';
}
