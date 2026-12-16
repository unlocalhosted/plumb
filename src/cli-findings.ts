import { basename } from 'node:path';
import { PACK_DATA } from '../overlay/src/pack-list.js';
import type { Decision, Finding, Site } from './report.js';
import { count, familyNames, scales, sourceEdit, shown } from './messages.js';
import { oneLine, paint, shorten, table, terminalWidth, visibleWidth, wrap, type Ink } from './cli-table.js';
import { useFor } from './rules/provenance.js';
import { atSite } from './surfaces/sites.js';
import { logicalProperty } from './habits/index.js';
import { tokens } from './rules/families.js';
import { printed } from './runner.js';
import { brokenFinding } from './ledger/keys.js';

const SOURCE_PACKS = new Set(PACK_DATA.filter(pack => pack.runs === 'source').map(pack => pack.id));
export interface FindingLine { subject: string; findings: Finding[]; sites: Site[]; /** The library state the declaration applies in: `checked`, `not checked`, `open, checked`; empty when none. */ state?: string }
const identity = (site: Site) => `${site.file}:${site.line}:${site.column}`;
function subject(finding: Finding, site: Site): string {
  if (finding.rule === 'existence/dead-var') return finding.title.match(/^`([^`]+)`/)?.[1] ?? finding.declaration.value;
  if (finding.rule === 'cascade/class-collision') return `.${finding.declaration.value}`;
  if (finding.rule === 'cascade/utility-beaten') return finding.declaration.value;
  if (finding.rule.startsWith('config/')) return `${familyNames[finding.family] ?? finding.family} setup`;
  if (finding.rule.startsWith('dead/')) return `${familyNames[finding.family] ?? finding.family} tokens`;
  if (finding.rule === 'provenance/opaque-inline') return 'runtime styles';
  // a source pack's finding is about code, not a style: its subject is what is written, as written
  if (SOURCE_PACKS.has(finding.family)) return oneLine(site.text);
  const declaration = atSite(finding, site);
  if (['inline', 'stylesheet', 'custom-property', 'keyframes'].includes(declaration.origin)) {
    // Keep authored shorthands (font, padding, etc.), even when the judge expands them.
    const authored = /^\s*([\w$'"-]+)\s*:\s*([\s\S]*)$/.exec(site.text);
    const key = authored?.[1]?.replace(/^(['"])(.*)\1$/, '$2');
    const prop = key?.startsWith('--') ? key : key?.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`).replace(/^ms-/, '-ms-') ?? declaration.prop;
    const value = (authored?.[2] ?? declaration.value).replace(/;\s*$/, '').trim().replace(/^(['"`])([\s\S]*)\1$/, '$2');
    return `${prop}: ${oneLine(value)}`;
  }
  return oneLine(site.text || finding.declaration.value);
}
/** The library states (`when` conditions of kind `state`) a site's declaration applies in, as the human line names them. */
function stateOf(finding: Finding, site: Site): string {
  return atSite(finding, site).when.filter(item => item.kind === 'state').map(item => item.text.startsWith('!') ? `not ${item.text.slice(1)}` : item.text).join(', ');
}
/** Human-only projection. Original findings, occurrence identities and machine reports stay intact. */
export function findingLines(findings: Finding[]): FindingLine[] {
  const groups = new Map<string, FindingLine>();
  const seen = new Map<string, Set<string>>();
  for (const finding of findings) for (const site of finding.sites) {
    const text = subject(finding, site);
    const ruleFamily = finding.rule.startsWith('provenance/') ? 'provenance' : finding.rule;
    const state = stateOf(finding, site);
    const key = JSON.stringify([ruleFamily, finding.family, text, state]);
    let group = groups.get(key);
    if (!group) { group = { subject: text, findings: [], sites: [], ...(state ? { state } : {}) }; groups.set(key, group); seen.set(key, new Set()); }
    if (!group.findings.includes(finding)) group.findings.push(finding);
    if (!seen.get(key)!.has(identity(site))) { group.sites.push(site); seen.get(key)!.add(identity(site)); }
  }
  for (const group of groups.values()) group.sites.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);
  return [...groups.values()];
}

function phrase(group: FindingLine): string {
  const first = group.findings[0]!;
  if (first.rule === 'existence/dead-var') {
    const fallback = first.title.match(/always uses `(.+)`/)?.[1];
    return fallback ? `never defined; falls back to ${fallback}` : 'never defined; browser drops it';
  }
  if (first.rule === 'existence/dead-class') return first.leftover ? 'no CSS, nothing selects it; remove it' : 'no CSS; browser applies nothing';
  if (first.rule === 'existence/dynamic-class') return 'runtime class; no CSS generated';
  if (first.rule === 'provenance/opaque-inline') return 'computed at runtime; cannot check';
  if (first.rule.startsWith('config/')) return first.rule === 'config/no-tokens' ? 'setup gap; no tokens configured' : oneLine(first.title);
  if (first.rule.startsWith('dead/')) return 'never used in your source';
  if (first.rule === 'provenance/elevation/ring') {
    // the decision to make is how many widths one kind of ring is drawn at, across the whole finding, not this line's
    const widths = [...new Set(first.sites.map(site => /\b0(?:px)?\s+0(?:px)?\s+0(?:px)?\s+([-+]?(?:\d*\.)?\d+(?:px|rem|em))/.exec(site.text)?.[1]).filter((width): width is string => !!width))]
      .sort((a, b) => parseFloat(a) - parseFloat(b));
    return widths.length > 1 ? `a ring; rings use ${widths.length} widths (${widths.slice(0, 5).join(', ')}${widths.length > 5 ? ', …' : ''})` : 'a ring, not a shadow';
  }
  if (first.rule.startsWith('provenance/')) {
    const reasons = new Set(group.findings.map(finding => finding.rule.endsWith('/by-value') ? 'token copy' :
      finding.family === 'color' ? 'raw colour' : finding.rule.endsWith('/tier') ? `raw ${familyNames[finding.family] ?? finding.family}` :
      `off your ${scales[finding.family] ?? finding.family}`));
    const siteIds = new Set(group.sites.map(identity));
    const properties = new Set(group.findings.flatMap(finding => (finding.occurrences ?? [finding.declaration]).filter(d => siteIds.has(identity(d.site))).map(d => d.prop)));
    const type = reasons.size === 1 && first.family === 'type' && properties.has('font-size') && properties.has('line-height') ? ' (size and line-height)' : '';
    return [...reasons].join(' · ') + type;
  }
  return oneLine(first.title).replace(/`[^`]+`\s*/, '').replace(/\.$/, '');
}

/** Basenames unless ambiguous, then the shortest distinguishing path suffix. */
function siteNames(groups: FindingLine[], path: (file: string) => string): Map<string, string> {
  const files = [...new Set(groups.flatMap(group => group.sites.map(site => site.file)))];
  const parts = new Map(files.map(file => [file, path(file).replaceAll('\\', '/').split('/')]));
  const counts = new Map<string, number>();
  for (const segments of parts.values()) for (let size = 1; size <= segments.length; size++) {
    const tail = segments.slice(-size).join('/'); counts.set(tail, (counts.get(tail) ?? 0) + 1);
  }
  return new Map(files.map(file => {
    const segments = parts.get(file)!;
    let size = 1;
    while (size < segments.length && counts.get(segments.slice(-size).join('/')) !== 1) size++;
    return [file, segments.slice(-size).join('/') || basename(file)];
  }));
}

function choices(group: FindingLine): Decision[] {
  const result = new Map<string, Decision>();
  const siteIds = new Set(group.sites.map(identity));
  for (const finding of group.findings) {
    // Inventory tokens are not fixes. Copy-by-value groups carry per-site edits.
    const relevant = new Set((finding.edits ?? []).filter(edit => siteIds.has(identity(edit.site))).map(edit => edit.token));
    for (const decision of finding.choices?.length ? finding.choices : finding.rule.endsWith('/by-value') ? finding.decisions.filter(d => relevant.has(d.name)) : []) {
      if (finding.rule.endsWith('/by-value') && relevant.size && !relevant.has(decision.name)) continue;
      const key = `${decision.name}:${decision.use?.class ?? decision.use?.css ?? ''}`;
      result.set(key, decision);
    }
  }
  return [...result.values()];
}

/** Complete CSS suggestions belong to the human projection; machine actions stay unchanged. */
function habitAction(finding: Finding): string {
  const { prop, value, origin } = finding.declaration;
  const important = /\s*!important\s*$/i.test(value) ? ' !important' : '';
  const amount = value.replace(/\s*!important\s*$/i, '').trim();
  switch (finding.rule) {
    case 'habits/logical-inline': {
      if (['padding', 'margin', 'inset'].includes(prop)) {
        const parts = tokens(amount, /\s/);
        if (parts.length === 4) return 'Use ' + ['block-start', 'inline-end', 'block-end', 'inline-start']
          .map((side, i) => `${prop}-${side}: ${parts[i]}${important}`).join('; ') + '.';
      }
      const property = logicalProperty(prop, amount.toLowerCase());
      const replacement = ['text-align', 'float', 'clear'].includes(prop)
        ? `${prop}: ${prop === 'text-align' ? property : `inline-${property}`}${important}` : `${property}: ${value}`;
      return `Use ${replacement}.`;
    }
    case 'habits/viewport-dynamic':
      return 'Use ' + [['d', 'changing viewport'], ['s', 'smallest'], ['l', 'largest']].map(([unit, why]) =>
        `${prop}: ${value.replace(/(?<![\w.])([-+]?(?:\d*\.)?\d+)v([hw])\b/gi, `$1${unit}v$2`)} (${why})`).join(' · ') + '.';
    case 'habits/safe-area-fallback':
      return `Use ${prop}: ${value.replace(/env\(\s*(safe-area-inset-[\w-]+)\s*\)/gi, 'env($1, 0px)')}, alongside the element’s own spacing.`;
    case 'habits/overflow-clip':
      if (!['class', 'arbitrary'].includes(origin)) return `Use ${prop}: ${value.replace(/\bhidden\b/gi, 'clip')} if nothing scrolls it.`;
      break;
    case 'habits/overscroll-contain':
      if (!['class', 'arbitrary'].includes(origin)) return `Add ${prop.replace('overflow', 'overscroll-behavior')}: contain.`;
      break;
  }
  return finding.action ?? finding.fix;
}

function suggestion(group: FindingLine, width: number): string {
  const tokens = choices(group);
  if (tokens.length) {
    const siteIds = new Set(group.sites.map(identity));
    const declarations = group.findings.flatMap(finding => finding.occurrences ?? [finding.declaration]).filter(d => siteIds.has(identity(d.site)));
    const classSite = declarations.some(d => ['class', 'arbitrary', 'apply'].includes(d.origin));
    const entries = tokens.map(decision => {
      const declaration = declarations.find(d => d.prop === decision.use?.css.split(':')[0]) ?? declarations[0];
      const use = declaration ? useFor(decision, declaration.prop, new Set(decision.use?.class ? [decision.name] : [])) : decision.use;
      const authoredEdit = group.findings.flatMap(f => f.edits ?? []).find(edit => edit.token === decision.name && siteIds.has(identity(edit.site)))?.text;
      const replacement = (authoredEdit ?? (declaration && use ? sourceEdit(declaration, use) : '')).match(/ with `([^`]+)`/)?.[1];
      const name = classSite && replacement ? replacement : classSite && use?.class ? use.class : decision.name.startsWith('--') ? `var(${decision.name})` : use?.css ?? decision.name;
      const why = oneLine(decision.why).replace(/\.$/, '');
      const value = shown(decision);
      return { name, value, why: why.length <= 28 ? why : '' };
    });
    // Keep names and amounts before optional reasons. Avoid losing the second alternative to prose.
    const text = (withWhy: boolean) => entries.map(entry => `${entry.name} (${entry.value}${withWhy && entry.why ? `, ${entry.why}` : ''})`).join(' · ');
    const compact = shorten(text(visibleWidth(text(true)) <= width), width);
    return compact.split(/( \([^)]*\))/).map((part, i) => i % 2 ? paint(part, 'dim') : part).join('');
  }
  const habits = group.findings.every(finding => finding.rule.startsWith('habits/'));
  const actions = [...new Set(group.findings.map(finding => habits ? habitAction(finding) : finding.action ?? finding.fix).filter(Boolean))];
  const action = actions.join(' · ').replaceAll('`', '').replace(/\.$/, '');
  // The caller wraps it; an action is a sentence, and a cut sentence says nothing.
  return action ? paint(action, 'dim') : '';
}

export function renderFindingLines(groups: FindingLine[], path: (file: string) => string, showRules = false): string {
  const width = terminalWidth(), names = siteNames(groups, path);
  const declarations = groups.some(group => /^[\w-]+: /.test(group.subject));
  const budget = Math.max(3, width - 9); // indent, marker and three column gaps
  const subjectWidth = Math.max(1, Math.floor(budget * (declarations ? .42 : .22)));
  const reasonWidth = Math.max(1, Math.floor(budget * (declarations ? .29 : .49)));
  const locationWidth = Math.max(1, budget - subjectWidth - reasonWidth);
  const subjects = new Map<string, Set<string>>();
  for (const group of groups) {
    const text = shorten(group.subject, subjectWidth), originals = subjects.get(text) ?? new Set<string>();
    originals.add(group.subject); subjects.set(text, originals);
  }
  const details = groups.map(group => {
    const first = group.findings[0]!, broken = brokenFinding(first);
    const location = group.sites.length === 1 ? `${names.get(group.sites[0]!.file)}:${group.sites[0]!.line}` : `${count(group.sites.length, 'site')} in ${count(new Set(group.sites.map(site => site.file)).size, 'file')}`;
    return { marker: broken ? '✗' : first.severity === 'info' ? '·' : '!', ink: broken ? 'red' as const : first.severity === 'info' ? 'dim' as const : 'amber' as const,
      reason: phrase(group) + (group.state ? ` (${group.state})` : '') + (showRules ? ` [${[...new Set(group.findings.map(f => f.rule))].join(', ')}]` : ''), location,
      collision: subjects.get(shorten(group.subject, subjectWidth))!.size > 1 };
  });
  const rows = table(groups.map((group, i) => {
    const { marker, ink, reason, location } = details[i]!;
    return [{ text: marker, ink: marker === '✗' ? 'red' as const : 'amber' as const }, group.subject,
      { text: reason, ink }, { text: visibleWidth(location) <= locationWidth ? location : '', ink: 'dim' as const }];
  }), [{ width: 1 }, { width: subjectWidth }, { width: reasonWidth, wrap: true }, { width: locationWidth }]);
  return groups.map((group, i) => {
    const { location, collision } = details[i]!;
    const lines = [rows[i]!], fix = suggestion(group, width - 7);
    // Continuations are lossless, including CSS values or paths wider than a line.
    const continued = (text: string, ink?: Ink) => {
      let line = '     ';
      for (const word of text.split(' ')) {
        if (line.trim() && visibleWidth(line + word) > width) { lines.push(paint(line.trimEnd(), ink)); line = '     '; }
        for (const char of word) {
          if (visibleWidth(line + char) > width) { lines.push(paint(line, ink)); line = '     '; }
          line += char;
        }
        line += ' ';
      }
      lines.push(paint(line.trimEnd(), ink));
    };
    if (collision) continued(group.subject);
    if (fix) lines.push(wrap(`     ${paint('→', 'dim')} ${fix}`, width));
    if (visibleWidth(location) > locationWidth) continued(location, 'dim');
    if (group.sites.length > 1) {
      const shown: string[] = [];
      for (const site of group.sites.slice(0, 4)) {
        const at = `${names.get(site.file)}:${site.line}`;
        const remaining = group.sites.length - shown.length - 1;
        if (visibleWidth('     ' + [...shown, at, ...(remaining ? [`+${remaining.toLocaleString('en-US')}`] : [])].join(' · ')) > width) break;
        shown.push(at);
      }
      const remaining = group.sites.length - shown.length;
      lines.push(paint('     ' + [...shown, ...(remaining ? [`+${remaining.toLocaleString('en-US')}`] : [])].join(' · '), 'dim'));
    }
    return lines.join('\n');
  }).join('\n\n');
}

export function findingContext(findings: Finding[], path: (file: string) => string, showRules = false, accept = true): string {
  const reasons = new Map<string, Set<string>>();
  for (const finding of findings) if (finding.because) {
    const why = reasons.get(finding.rule) ?? new Set<string>(); why.add(finding.because); reasons.set(finding.rule, why);
  }
  const lines = reasons.size ? ['Why', ...[...reasons].map(([rule, why]) => wrap(`  ${showRules ? rule + ': ' : ''}${[...why].join(' ')}`))] : [];
  const actionable = findings.filter(finding => finding.accept && finding.severity !== 'info');
  const first = actionable.find(finding => finding.sites.some(site => (!site.ledger || site.ledger.status === 'new') && site.inScope !== false)) ?? actionable[0];
  if (accept && first) {
    const site = first.sites.find(site => (!site.ledger || site.ledger.status === 'new') && site.inScope !== false) ?? first.sites[0]!;
    const command = printed(`plumber ledger accept --rule ${first.rule} --site ${JSON.stringify(`${path(site.file)}:${site.line}`)} --why "…"`);
    // Shell continuations keep the example copyable at narrow terminal widths.
    const parts = command.match(/(?:"[^"]*"|\S)+/g) ?? [];
    let line = 'Intended?  ';
    const commandLines: string[] = [];
    for (const part of parts) {
      if (visibleWidth(line + part) > terminalWidth() - 2) { commandLines.push(line.trimEnd() + ' \\'); line = '  '; }
      let rest = part;
      while (visibleWidth(line + rest) > terminalWidth() - 2) {
        // A long quoted path can continue inside its quotes with backslash-newline.
        let chunk = '';
        for (const char of rest) {
          if (visibleWidth(line + chunk + char) > terminalWidth() - 2) break;
          chunk += char;
        }
        commandLines.push(line + chunk + '\\'); rest = rest.slice(chunk.length); line = '';
      }
      line += rest + ' ';
    }
    commandLines.push(line.trimEnd());
    lines.push('', ...commandLines);
  }
  return lines.join('\n');
}
