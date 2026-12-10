import { existsSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import type { PlumbConfig } from '../config.js';
import type { Report } from '../report.js';
import { common, componentFolders, inferredMarkers } from './learn.js';
import { count } from '../messages.js';

/**
 * The shape check: where the project is shaped differently from what its config tells React Plumber, said with the
 * lines that show it. It only warns. It never changes a finding, never enters the ledger and never fails a check, so
 * the same finding gets the same verdict from `check`, the overlay and `--stdin` (layer 3 of
 * docs/research/project-shape/lld.md; Fable: pile-ups and guesses propose, they don't reclassify).
 */
export interface ShapeNote {
  id: 'components' | 'markers' | 'generated';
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
function generatedBy(file: string): { line: number; text: string } | undefined {
  if (/\.generated\.|\.gen\./.test(basename(file))) return { line: 1, text: basename(file) };
  let head: string;
  try { head = readFileSync(file, 'utf8').slice(0, 600); } catch { return undefined; }
  const lines = head.split('\n').slice(0, 6);
  const at = lines.findIndex(line => banner.test(line));
  return at < 0 ? undefined : { line: at + 1, text: lines[at]!.trim().slice(0, 120) };
}

export function shapeNotes(report: Report, config: PlumbConfig, files: readonly string[]): ShapeNote[] {
  const notes: ShapeNote[] = [];
  const root = report.root, rel = (file: string) => relative(root, file) || '.';
  const configFile = report.config.path ? rel(report.config.path) : 'plumber.config.ts';

  // Components kept somewhere other than src/components (entry 11): found from how the folders are imported.
  if (config.components?.from === undefined && !existsSync(join(root, 'components.json')) && !existsSync(join(root, 'src/components'))) {
    const folders = componentFolders(root, files);
    const parent = folders.length > 3 ? common(folders.map(folder => folder.folder)) : undefined;
    if (folders.length) notes.push({
      id: 'components',
      title: parent
        ? `Your components live in ${folders.length} folders under ${parent} (the most used: ${folders.slice(0, 2).map(folder => `${folder.folder.slice(parent.length + 1)}, used from ${count(folder.importers, 'file')}`).join('; ')}), and React Plumber looks for them in src/components.`
        : `Your components live in ${folders.map(folder => `${folder.folder} (${folder.components}, used from ${count(folder.importers, 'file')})`).join(', ')}, and React Plumber looks for them in src/components.`,
      loses: 'Classes passed to them from outside are not judged as overrides, and their own styles are judged as page styles.',
      fix: `Add components: { from: [${(parent ? [parent] : folders.map(folder => folder.folder)).map(folder => `'directory:${folder}'`).join(', ')}] } to ${configFile}.`,
      evidence: folders.slice(0, 3).map(folder => ({ file: folder.folder, line: 1, text: `${folder.components} components, imported from ${count(folder.importers, 'file')}` })),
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
  return notes;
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
