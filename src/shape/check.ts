import { existsSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import type { PlumbConfig } from '../config.js';
import type { Report } from '../report.js';
import type { LedgerEntry } from '../ledger/types.js';
import { componentFolders, componentSources, inferredMarkers, installedPackages } from './learn.js';
import { count } from '../messages.js';

/**
 * The shape check: where the project is shaped differently from what its config tells React Plumber, said with the
 * lines that show it. It only warns. It never changes a finding, never enters the ledger and never fails a check, so
 * the same finding gets the same verdict from `check`, the overlay and `--stdin` (layer 3 of
 * docs/research/project-shape/lld.md; Fable: pile-ups and guesses propose, they don't reclassify).
 */
export interface ShapeNote {
  id: 'components' | 'markers' | 'generated' | 'pile-up' | 'repeated-exceptions';
  /** What plumber noticed, in one sentence. */
  title: string;
  /** What it costs while the config says otherwise. */
  loses: string;
  /** The change to the config, or the place to fix. */
  fix: string;
  evidence: { file: string; line: number; text: string }[];
}

const banner = /\b(?:auto-?generated|generated (?:by|from|with)|do not edit|@generated)\b/i;

/** The first lines of a file that say it is generated, or a `*.generated.*` name. */
export function generatedBy(file: string): { line: number; text: string } | undefined {
  if (/\.generated\.|\.gen\./.test(basename(file))) return { line: 1, text: basename(file) };
  let head: string;
  try { head = readFileSync(file, 'utf8').slice(0, 600); } catch { return undefined; }
  const lines = head.split('\n').slice(0, 6);
  const at = lines.findIndex(line => banner.test(line));
  return at < 0 ? undefined : { line: at + 1, text: lines[at]!.trim().slice(0, 120) };
}

export function shapeNotes(report: Report, config: PlumbConfig, files: readonly string[]): ShapeNote[] {
  const notes: ShapeNote[] = [];
  // a file far outside the project (a linked package elsewhere on disk) reads better as its own path than as ../../../..
  const root = report.root, rel = (file: string) => { const path = relative(root, file) || '.'; return path.startsWith('../../../') ? file : path; };
  const configFile = report.config.path ? rel(report.config.path) : 'plumber.config.ts';

  // Components kept somewhere other than src/components (entry 11): found from how the folders are imported.
  if (config.components?.from === undefined && !existsSync(join(root, 'components.json')) && !existsSync(join(root, 'src/components'))) {
    const folders = componentFolders(root, files);
    const sources = componentSources(root, files).map(source => source.slice('directory:'.length));
    const parent = folders.length > 3 && sources.length < folders.length ? sources.join(', ') : undefined;
    if (folders.length) notes.push({
      id: 'components',
      title: parent
        ? `Your components live in ${folders.length} folders, in ${parent} (the most used: ${folders.slice(0, 2).map(folder => `${folder.folder}, used from ${count(folder.importers, 'file')}`).join('; ')}), and React Plumber looks for them in src/components.`
        : `Your components live in ${folders.map(folder => `${folder.folder} (${folder.components}, used from ${count(folder.importers, 'file')})`).join(', ')}, and React Plumber looks for them in src/components.`,
      loses: 'Classes passed to them from outside are not judged as overrides, and their own styles are judged as page styles.',
      fix: `Add components: { from: [${sources.map(folder => `'directory:${folder}'`).join(', ')}] } to ${configFile}.`,
      evidence: folders.slice(0, 3).map(folder => ({ file: folder.folder, line: 1, text: `${folder.components} components, imported from ${count(folder.importers, 'file')}` })),
    });
  }

  // A design system installed from npm: compiled JS, found only when the config names the package (entry 262). Three
  // components or more taken from a styled React package the config doesn't name; init checks the components
  // themselves, this only reads the imports, so it can run on every check.
  const configured = [config.components?.from ?? []].flat();
  const named = new Set(configured.filter(item => item.startsWith('package:')).map(item => item.slice(8)));
  for (const item of installedPackages(root, files)) {
    if (named.has(item.name) || item.names.length < 3) continue;
    notes.push({
      id: 'components',
      title: `Your app takes ${item.names.length} components from ${item.name} (${item.names.slice(0, 3).join(', ')}${item.names.length > 3 ? ', …' : ''}), installed from npm, in ${count(item.importers, 'file')}, and the config doesn't name it.`,
      loses: 'Classes passed to them from outside are not judged as overrides.',
      fix: `Add 'package:${item.name}' to components.from in ${configFile}; naming a package turns off finding linked workspace packages by themselves, so name those too.`,
      evidence: [{ file: rel(item.first.file), line: item.first.line, text: item.first.text }],
    });
  }

  // Part names: most of what nothing styles shares a prefix the config doesn't name.
  const marker = inferredMarkers(report);
  if (marker && !(config.markers ?? []).includes(marker.pattern)) {
    const prefix = marker.pattern.slice(0, -1);
    const sites = report.findings.filter(finding => finding.rule === 'existence/dead-class').flatMap(finding => finding.sites).filter(site => site.text.startsWith(prefix));
    notes.push({
      id: 'markers',
      title: `${marker.said.split(':')[0]}.`,
      loses: `Each one is reported as a class that does nothing (${count(sites.length, 'place')}).`,
      fix: `If they name parts, add markers: ['${marker.pattern}'] to ${configFile}. A misspelt ${prefix} name is then no longer reported.`,
      evidence: sites.slice(0, 3).map(site => ({ file: rel(site.file), line: site.line, text: site.text })),
    });
  }

  // Findings inside generated files: the place to fix them is the generator's input, not the file.
  const generated = new Map<string, { line: number; text: string; places: number }>();
  const seen = new Map<string, ReturnType<typeof generatedBy>>();
  for (const finding of report.findings) for (const site of finding.sites) {
    if (!seen.has(site.file)) seen.set(site.file, generatedBy(site.file));
    const by = seen.get(site.file);
    if (by) generated.set(site.file, { ...by, places: (generated.get(site.file)?.places ?? 0) + 1 });
  }
  if (generated.size) {
    const files = [...generated].sort((a, b) => b[1].places - a[1].places);
    const places = files.reduce((n, [, file]) => n + file.places, 0);
    notes.push({
      id: 'generated',
      title: `${count(places, 'place')} with findings ${places === 1 ? 'is' : 'are'} in ${count(files.length, 'generated file')}${files.length === 1 ? `, ${rel(files[0]![0])}` : ''}.`,
      loses: 'An edit there is lost the next time the file is generated.',
      fix: 'Fix them in what generates the file. React Plumber still reads it for tokens and classes.',
      evidence: files.slice(0, 3).map(([file, by]) => ({ file: rel(file), line: by.line, text: `${by.text} (${count(by.places, 'place')})` })),
    });
  }
  // Pile-ups: most of a family's findings in one file that defines many variables and supplies no token. The likely
  // fact is a token layer the config doesn't know; it is proposed, never applied (Fable: no finding's status may
  // depend on the others). A file already said to be generated is left to that note.
  const generatedFiles = new Set(generated.keys());
  const registered = new Set(report.decisions.map(decision => decision.source.file));
  const defined = new Map<string, string[]>();
  for (const declaration of report.declarations) if (declaration.origin === 'custom-property' && declaration.prop.startsWith('--')) defined.set(declaration.site.file, [...defined.get(declaration.site.file) ?? [], declaration.prop]);
  for (const family of ['color', 'spacing', 'radius', 'type', 'motion', 'elevation', 'z'] as const) {
    const sites = report.findings.filter(finding => finding.family === family && finding.rule.startsWith('provenance/') && finding.rule !== 'provenance/opaque-inline').flatMap(finding => finding.sites);
    const byFile = new Map<string, number>();
    for (const site of sites) byFile.set(site.file, (byFile.get(site.file) ?? 0) + 1);
    for (const [file, places] of byFile) {
      const names = [...new Set(defined.get(file) ?? [])];
      if (places < 20 || places <= sites.length * 0.3 || names.length < 20 || generatedFiles.has(file) || registered.has(file)) continue;
      const prefixes = new Map<string, number>();
      for (const name of names) { const prefix = /^(--[a-z0-9]+-(?:[a-z0-9]+-)?)/.exec(name)?.[1]; if (prefix) prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1); }
      const [prefix] = [...prefixes].sort((a, b) => b[1] - a[1])[0] ?? [];
      notes.push({
        id: 'pile-up',
        title: `${places} of the ${sites.length} ${family === 'color' ? 'colour' : family} findings are in ${rel(file)}, which defines ${names.length} variables and none of your tokens.`,
        loses: 'If those variables are a layer of your design system, every value in it is judged as a hand-written one.',
        fix: `If they are design decisions, add "css:${rel(file)}#${prefix ?? '--'}*" to decisions.${family}.from in ${configFile}. If not, these are real findings.`,
        evidence: [{ file: rel(file), line: report.declarations.find(declaration => declaration.site.file === file && declaration.origin === 'custom-property')?.site.line ?? 1, text: `${names.length} variables, ${prefix ?? ''}* most of them` }],
      });
    }
  }
  return notes;
}

/** The same exception accepted again and again is a rule the team hasn't written down yet (MetalUI proposal 11). */
export function repeatedExceptions(entries: readonly LedgerEntry[], ledgerFile: string): ShapeNote[] {
  const groups = new Map<string, { entries: LedgerEntry[]; lines: number[] }>();
  entries.forEach((entry, index) => {
    if (entry.kind !== 'exception' || !entry.rule) return;
    const prefix = entry.rule === 'existence/dead-class' ? /^([a-z][a-z0-9]*)-/.exec(entry.authored ?? '')?.[1] : undefined;
    const kind = entry.rule.startsWith('provenance/') ? `${entry.rule}\0${entry.resolved ?? ''}` : prefix ? `${entry.rule}\0${prefix}-` : entry.rule.startsWith('habits/') ? entry.rule : undefined;
    if (!kind) return;
    const group = groups.get(kind) ?? { entries: [], lines: [] };
    group.entries.push(entry); group.lines.push(index + 1); groups.set(kind, group);
  });
  return [...groups].filter(([, group]) => group.entries.length >= 3).map(([kind, group]) => {
    const [rule, what] = kind.split('\0') as [string, string | undefined];
    const fix = rule.startsWith('habits/') ? `If ${rule.slice(7)} doesn't hold for this project, take it out of habits in your config; if it holds except in these places, keep the exceptions.`
      : rule === 'existence/dead-class' ? `If ${what} names parts, add markers: ['${what}*'] to your config, and the exceptions can go.`
      : `If ${what} is a value your design uses on purpose, make it a token in your theme: each place is then judged against it, and the exceptions can go.`;
    const whys = [...new Set(group.entries.map(entry => entry.why?.trim()).filter(Boolean))];
    return {
      id: 'repeated-exceptions' as const,
      title: `You accepted ${group.entries.length} exceptions of one kind: ${rule}${what ? ` for ${what}` : ''}${whys.length ? ` ("${whys[0]}"${whys.length > 1 ? ` and ${whys.length - 1} more reasons` : ''})` : ''}.`,
      loses: 'Each new place needs one more exception.',
      fix,
      evidence: group.lines.slice(0, 3).map((line, index) => ({ file: ledgerFile, line, text: group.entries[index]!.why ?? group.entries[index]!.key })),
    };
  });
}

/** One line for what wasn't judged, or nothing. Every part is a count of places a person could go and look at. */
export function unjudgedLine(report: Report): string | undefined {
  const unjudged = report.coverage.unjudged;
  if (!unjudged) return undefined;
  const parts = [
    unjudged.runtime && `${count(unjudged.runtime, 'value')} computed at runtime${report.ledger?.unjudged ? ` (${report.ledger.unjudged} of them recorded in the ledger)` : ''}`,
    unjudged.dynamicClasses && `${count(unjudged.dynamicClasses, 'class name')} built at runtime`,
    unjudged.unreadVariables && `${count(unjudged.unreadVariables, 'value')} reading a variable with no value in your CSS`,
    unjudged.elsewhere && `${count(unjudged.elsewhere, 'place')} judged by another package's config`,
  ].filter(Boolean);
  return parts.length ? `Not judged: ${parts.join(', ')}.` : undefined;
}

/** The shape notes as the default view prints them: what was noticed, then the change, each with its first line. */
export function shapeLines(report: Report): string[] {
  if (!report.shape?.length) return [];
  return ['', 'Your project\'s shape', ...report.shape.flatMap(note => [`  ! ${note.title} ${note.loses}`, `    ${note.fix}`,
    ...note.evidence.slice(0, 1).map(item => `    first: ${item.file}${item.line > 1 ? `:${item.line}` : ''}  ${item.text}`)])];
}
