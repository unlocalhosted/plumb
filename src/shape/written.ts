import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';

/**
 * The rules a project already wrote down, matched to React Plumber's habits, each with the line that says it. A team
 * that writes "no `transition: all`" in its CSS guide, its agent rules or its own lint script has made that decision;
 * `init` proposes the habit with that line as its source instead of guessing (layer 8; MetalUI writes 16 rules in
 * docs/CSS_HABITS.md and enforces them with scripts/lint-css-habits.mjs, and `init` had left two of them off).
 *
 * Written prose only drafts config for `init` to show: it never runs as a rule at check time.
 */
export interface WrittenHabit { id: string; file: string; line: number; text: string }

/** What a written rule says when it is about one habit: the CSS it names, not words around it. */
const signatures: [string, RegExp][] = [
  ['hover-gate', /\(hover:\s*hover\)|pointer:\s*fine|pointer-hover/i],
  ['focus-outline', /outline:\s*none[\s\S]{0,160}focus-visible|focus[\s\S]{0,40}\bis an outline\b|focus-visible[\s\S]{0,60}outline/i],
  ['transition-named', /transition(?:-property)?:\s*all\b|`transition-all`/i],
  ['no-ease-in', /\bno `?ease-in`?(?!-)|\bnever `?ease-in`?(?!-)|`ease-in`(?!-)/i],
  ['composited-motion', /only transform and opacity|transform and opacity (?:animate|only)|animate (?:only )?transform and opacity/i],
  ['logical-inline', /(?:margin|padding|inset)-inline|right-to-left|\brtl\b/i],
  ['viewport-dynamic', /\bdvh\b|\bsvh\b/i],
  ['safe-area-fallback', /env\(\s*safe-area-inset-[\w*-]*\s*,/i],
  ['overflow-clip', /overflow:\s*clip|`overflow-clip`/i],
  ['overscroll-contain', /overscroll-behavior:\s*contain|`overscroll-contain`/i],
  ['tracking-em', /letter-spacing[\s\S]{0,60}\bin em\b|tracking[\s\S]{0,30}\bin em\b/i],
  ['reduced-motion-fade', /reduced.motion[\s\S]{0,100}(?:fade|opacity)/i],
  ['font-metrics', /size-adjust|ascent-override/i],
  ['color-scheme', /color-scheme/i],
];

/** Rule files a team points people and agents at, and its own lint scripts. */
function candidates(folder: string): string[] {
  const found: string[] = [];
  const add = (file: string) => { try { if (statSync(file).isFile() && statSync(file).size < 400_000) found.push(file); } catch { /* not there */ } };
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'CONTRIBUTING.md', '.cursorrules', '.windsurfrules', '.github/copilot-instructions.md']) add(join(folder, name));
  const list = (sub: string, keep: (name: string) => boolean) => { try { for (const name of readdirSync(join(folder, sub))) if (keep(name)) add(join(folder, sub, name)); } catch { /* no folder */ } };
  list('docs', name => /\.mdx?$/i.test(name) && /css|style|habit|guideline|convention|rules?\b|craft/i.test(name));
  list('.cursor/rules', name => /\.mdc?$/i.test(name));
  list('scripts', name => /lint/i.test(name) && /css|habit|style|transition|motion/i.test(name) && /\.[cm]?[jt]s$/.test(name));
  for (const name of ['.stylelintrc', '.stylelintrc.json', '.stylelintrc.js', '.stylelintrc.cjs', '.stylelintrc.mjs', 'stylelint.config.js', 'stylelint.config.mjs', 'stylelint.config.cjs']) add(join(folder, name));
  return found;
}

interface Package { folder: string; name: string | undefined }
/** The packages of a repository (folders with a package.json, two levels down from its root at most, not dependencies). */
function repositoryPackages(top: string): Package[] {
  const out: Package[] = [];
  const visit = (folder: string, depth: number) => {
    try {
      const name = (JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name?: string }).name;
      if (folder !== top) out.push({ folder, name });
    } catch { /* not a package */ }
    if (depth >= 2) return;
    let entries: string[] = [];
    try { entries = readdirSync(folder); } catch { return; }
    for (const entry of entries) if (!entry.startsWith('.') && entry !== 'node_modules' && entry !== 'dist' && entry !== 'build') {
      try { if (statSync(join(folder, entry)).isDirectory()) visit(join(folder, entry), depth + 1); } catch { /* gone */ }
    }
  };
  visit(top, 0);
  return out;
}
/**
 * A rules file above the app's own folder, in a repository of several packages, may be written about one of them:
 * MetalUI's CSS habits doc covers the library's shipped CSS, and setup turned its habits on for the docs site too. A
 * file that names another package (its folder or its name) and never names this app is about that package.
 */
function aboutAnother(text: string, root: string, self: Package, packages: Package[], top: string): boolean {
  const names = (pkg: Package) => [relative(top, pkg.folder).replaceAll('\\', '/'), ...pkg.name ? [pkg.name] : []].filter(name => name.length > 2);
  const mentions = (pkg: Package) => names(pkg).some(name => text.includes(name));
  if (mentions(self)) return false;
  return packages.some(pkg => pkg.folder !== root && !(root + '/').startsWith(pkg.folder + '/') && mentions(pkg));
}

/** From the project up to its repository root: a design system in packages/ keeps its rules beside the monorepo's docs. */
export function writtenHabits(root: string): WrittenHabit[] {
  const folders: string[] = [];
  for (let folder = root; ; folder = dirname(folder)) {
    folders.push(folder);
    if (existsSync(join(folder, '.git')) || dirname(folder) === folder || folders.length > 6) break;
  }
  const found = new Map<string, WrittenHabit & { breadth: number }>();
  const packages = folders.length > 1 ? repositoryPackages(folders.at(-1)!) : [];
  const self = packages.find(pkg => pkg.folder === root) ?? { folder: root, name: undefined };
  for (const [file, folder] of folders.flatMap(folder => candidates(folder).map(file => [file, folder] as const))) {
    let text: string;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    if (folder !== root && aboutAnother(text, root, self, packages, folders.at(-1)!)) continue;
    const prose = /\.mdx?$|rules$|\.mdc$/i.test(file) || basename(file).startsWith('.cursorrules') || basename(file).startsWith('.windsurfrules');
    // one written rule is one list item or paragraph, so a match is cited at the line where that rule starts
    const lines = text.split('\n');
    const blocks: { line: number; text: string }[] = [];
    if (prose) {
      let start = -1;
      lines.forEach((line, index) => {
        const opens = /^\s*(?:\d+\.|[-*])\s+\S/.test(line) || line.trim() && (index === 0 || !lines[index - 1]!.trim());
        if (opens) { start = index; blocks.push({ line: index + 1, text: line }); }
        else if (line.trim() && start >= 0) blocks.at(-1)!.text += '\n' + line;
      });
    } else lines.forEach((line, index) => blocks.push({ line: index + 1, text: line }));
    for (const block of blocks) {
      const ids = signatures.filter(([, signature]) => signature.test(block.text)).map(([id]) => id);
      // the most specific line wins: a rule about one habit, over a summary line that names six of them
      for (const id of ids) if (!found.has(id) || found.get(id)!.breadth > ids.length) found.set(id, { id, breadth: ids.length, file: relative(root, file) || basename(file), line: block.line,
        text: block.text.split('\n')[0]!.replace(/\*\*/g, '').replace(/^\s*(?:[-*]|\d+\.)\s+/, '').trim().slice(0, 90) });
    }
  }
  return [...found.values()].map(({ breadth: _breadth, ...rule }) => rule);
}
