import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { tracked } from '../collect/resolved.js';
import type { Report } from '../report.js';

/**
 * Where a project keeps its components, read from how its files are used instead of from folder names. A folder is
 * a component folder when at least three of its files export a component (a capitalised name) and those components
 * are imported from at least three files outside it. Pages fail the second test: a router is their one importer.
 * (MetalUI's docs site keeps its components in `src/ui` and `src/blocks`; `init` looked only in `src/components`
 * and wrote "Components: 0 found", entry 11.)
 */
export interface ComponentFolder { folder: string; components: number; importers: number }

const exportsComponent = /export\s+(?:default\s+)?(?:function|const|class|let)\s+[A-Z]|export\s+default\s+[A-Z]\w*\s*;|export\s*\{[^}]*\b[A-Z]\w*/;
const specifiers = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

export function componentFolders(root: string, files: readonly string[]): ComponentFolder[] {
  const sources = files.filter(file => /\.[jt]sx?$/.test(file) && !file.split(sep).includes('node_modules') && !/\.(?:test|spec|stories)\.[jt]sx?$/.test(file));
  const texts = new Map<string, string>();
  const read = (file: string) => { if (!texts.has(file)) { try { texts.set(file, readFileSync(file, 'utf8')); } catch { texts.set(file, ''); } } return texts.get(file)!; };
  const folders = new Map<string, Set<string>>();
  for (const file of sources) if (/\.[jt]sx$/.test(file) && exportsComponent.test(read(file))) {
    const folder = dirname(file);
    folders.set(folder, (folders.get(folder) ?? new Set()).add(file));
  }
  // one component per folder (`components/button/Button.tsx`, `components/card/Card.tsx`): the folder above them is
  // the component folder, when three or more of its subfolders hold one or two components each
  const nested = new Map<string, Set<string>>();
  for (const [folder, members] of folders) if (members.size < 3) {
    const parent = dirname(folder);
    nested.set(parent, new Set([...nested.get(parent) ?? [], ...members]));
  }
  for (const [parent, members] of nested) if (!folders.has(parent) && new Set([...members].map(dirname)).size >= 3) folders.set(parent, members);
  const candidates = [...folders].filter(([, members]) => members.size >= 3);
  if (!candidates.length) return [];
  const resolver = tracked({ tsconfig: 'auto', extensions: ['.tsx', '.ts', '.jsx', '.js'], extensionAlias: { '.js': ['.ts', '.tsx', '.js'] } });
  const importers = new Map<string, Set<string>>(candidates.map(([folder]) => [folder, new Set()]));
  for (const file of sources) {
    const text = read(file);
    for (const match of text.matchAll(specifiers)) {
      const specifier = match[1] ?? match[2]!;
      // only the project's own modules: relative paths and aliases, never a package by name from node_modules
      let path: string | undefined;
      try { path = resolver.resolveFileSync(file, specifier).path; } catch { path = undefined; }
      if (!path || path.split(sep).includes('node_modules')) continue;
      const folder = dirname(path);
      for (const owner of [folder, dirname(folder)]) if (importers.has(owner) && folders.get(owner)!.has(path) && !(file + sep).startsWith(owner + sep)) importers.get(owner)!.add(file);
    }
  }
  return candidates.map(([folder, members]) => ({ folder: relative(root, folder) || '.', components: members.size, importers: importers.get(folder)!.size }))
    .filter(item => item.importers >= 3 && !item.folder.startsWith('..'))
    .sort((a, b) => b.importers - a.importers || a.folder.localeCompare(b.folder));
}

/** The folder every one of these sits in, when it is deeper than the project itself. */
export function common(folders: string[]): string | undefined {
  const split = folders.map(folder => folder.split('/'));
  const shared: string[] = [];
  for (let i = 0; split.every(parts => parts.length > i && parts[i] === split[0]![i]); i++) shared.push(split[0]![i]!);
  return shared.length && shared.join('/') !== '.' ? shared.join('/') : undefined;
}

/** The component folders as `components.from` entries, grouped two levels down when there are more than three. */
export function componentSources(root: string, files: readonly string[]): string[] {
  const folders = componentFolders(root, files).map(folder => folder.folder);
  if (folders.length <= 3) return folders.map(folder => `directory:${folder}`);
  // many folders are said by the folder two levels down that holds them (Twenty's 121 `src/modules/*/components`
  // are `src/modules`; MetalUI's docs `src/ui` and `src/ui/xray` are `src/ui`), never by the source root itself,
  // which would take the app's pages for components
  const said = new Set<string>();
  for (const folder of folders) {
    const top = folder.split('/').slice(0, 2).join('/');
    said.add(folders.filter(other => other === top || other.startsWith(top + '/')).length > 1 || folders.includes(top) ? top : folder);
  }
  return [...said].map(folder => `directory:${folder}`);
}

const utilityRoots = new Set(['bg', 'text', 'border', 'p', 'px', 'py', 'pt', 'pb', 'pl', 'pr', 'm', 'mx', 'my', 'mt', 'mb', 'ml', 'mr', 'w', 'h', 'min', 'max', 'flex', 'grid', 'gap', 'rounded', 'shadow', 'ring', 'font', 'leading', 'tracking', 'top', 'left', 'right', 'bottom', 'inset', 'z', 'opacity', 'space', 'divide', 'outline', 'fill', 'stroke', 'size', 'col', 'row', 'items', 'justify', 'self', 'place', 'overflow', 'translate', 'rotate', 'scale', 'transition', 'duration', 'ease', 'animate', 'data', 'aria', 'group', 'peer', 'hover', 'focus', 'sm', 'md', 'lg', 'xl', 'dark', 'not', 'has', 'in', 'from', 'to', 'via', 'line', 'decoration', 'underline', 'cursor', 'select', 'pointer', 'scroll', 'snap', 'touch', 'will', 'content', 'list', 'object', 'aspect', 'columns', 'break', 'box', 'float', 'clear', 'isolation', 'mix', 'backdrop', 'blur', 'drop', 'filter', 'table', 'caption', 'accent', 'caret', 'appearance', 'resize', 'sr']);
/** A naming convention for parts, read from the classes nothing styles: when most of them share one prefix
 * (`mu-card`, `mu-card-media`, `mu-sheet`), they are names a design system puts on its parts for code, tests and
 * consumers to find, not styles that went missing. Proposed as a marker with its count, for a person to confirm;
 * never applied at check time on its own (one finding's status must not depend on the others). */
export function inferredMarkers(report: Report): { pattern: string; said: string } | undefined {
  const names = new Set(report.findings.filter(finding => finding.rule === 'existence/dead-class').flatMap(finding => finding.sites.map(site => site.text)));
  const prefixes = new Map<string, number>();
  for (const name of names) {
    const prefix = /^([a-z][a-z0-9]*)-[a-z0-9]/.exec(name)?.[1];
    if (prefix && !utilityRoots.has(prefix)) prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
  }
  const [prefix, count] = [...prefixes].sort((a, b) => b[1] - a[1])[0] ?? [];
  // 20 names and most of what is unstyled: a habit across the code, not a handful of leftovers
  if (!prefix || count! < 20 || count! < names.size * 0.6) return undefined;
  return { pattern: `${prefix}-*`, said: `${count} of the ${names.size} class names nothing styles start with ${prefix}-: names for parts, not missing styles. A misspelt ${prefix}- name is no longer reported` };
}


/** Packages installed from a registry that the app takes capitalised names from (`import { Button } from
 * '@acme/ui'`) and that build on React: the candidates for a design system shipped as compiled JS. Ordered by how
 * many files import them. A workspace link is left out: it is found as source by the components graph itself. A
 * package that ships no stylesheet is left out too: a headless library (Base UI, Radix) draws nothing a caller could
 * restyle from outside. */
export interface InstalledPackage { name: string; importers: number; names: string[]; first: { file: string; line: number; text: string } }
export function installedComponentPackages(root: string, files: readonly string[]): string[] { return installedPackages(root, files).map(item => item.name); }
export function installedPackages(root: string, files: readonly string[]): InstalledPackage[] {
  const found = new Map<string, { importers: Set<string>; names: Set<string>; first?: InstalledPackage['first'] }>();
  const named = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]((?:@[\w.-]+\/)?[\w.-]+)(?:\/[^'"]*)?['"]/g;
  for (const file of files) {
    if (!/\.[jt]sx$/.test(file)) continue;
    let text = ''; try { text = readFileSync(file, 'utf8'); } catch { continue; }
    for (const match of text.matchAll(named)) {
      const [whole, names = '', name = ''] = match;
      const components = names.replace(/\btype\s+\w+/g, '').split(',').map(part => part.trim().split(/\s+as\s+/)[0]!.trim()).filter(part => /^[A-Z]\w*$/.test(part));
      if (['react', 'react-dom'].includes(name) || !components.length) continue;
      const entry = found.get(name) ?? { importers: new Set<string>(), names: new Set<string>() };
      entry.importers.add(file); for (const part of components) entry.names.add(part);
      entry.first ??= { file, line: text.slice(0, match.index).split('\n').length, text: whole.replace(/\s+/g, ' ').slice(0, 100) };
      found.set(name, entry);
    }
  }
  return [...found].filter(([name]) => {
    try {
      const folder = realpathSync(join(root, 'node_modules', name));
      if (!folder.split(sep).includes('node_modules')) return false;
      const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
      return ['peerDependencies', 'dependencies'].some(field => manifest[field]?.react) && /\.css\b/.test(JSON.stringify({ exports: manifest.exports, style: manifest.style, files: manifest.files }));
    } catch { return false; }
  }).sort((a, b) => b[1].importers.size - a[1].importers.size)
    .map(([name, entry]) => ({ name, importers: entry.importers.size, names: [...entry.names], first: entry.first! }));
}
