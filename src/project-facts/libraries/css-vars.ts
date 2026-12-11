// The CSS variables a headless library writes at runtime, read from its installed package: Base UI ships one
// `<Part>CssVars` module per part, each exporting the variable names as strings ('--drawer-swipe-strength').
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const cache = new Map<string, Set<string>>();

/** The package's folder, found from the app's root up (a workspace hoists dependencies to its top). */
function packageDir(root: string, name: string): string | null {
  for (let dir = root, depth = 0; depth < 8; depth++) {
    const at = join(dir, 'node_modules', name);
    if (existsSync(join(at, 'package.json'))) return at;
    if (dirname(dir) === dir) break;
    dir = dirname(dir);
  }
  return null;
}

/** Every `--name` string in the package's `*CssVars` modules; empty when the package isn't installed. */
export function packageCssVars(root: string, name: string): Set<string> {
  const dir = packageDir(root, name);
  if (!dir) return new Set();
  let version = '';
  try { version = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version?: string }).version ?? ''; } catch { /* unreadable: read it anyway */ }
  const key = `${dir}@${version}`, known = cache.get(key);
  if (known) return known;
  const found = new Set<string>();
  let files = 0;
  const walk = (at: string): void => {
    let entries: import('node:fs').Dirent[];
    try { entries = readdirSync(at, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (files > 600) return;
      if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(join(at, entry.name)); continue; }
      if (!/CssVars\.(?:c|m)?js$/.test(entry.name)) continue;
      files++;
      let text = '';
      try { text = readFileSync(join(at, entry.name), 'utf8'); } catch { continue; }
      for (const match of text.matchAll(/['"](--[a-z][\w-]*)['"]/g)) found.add(match[1]!);
    }
  };
  walk(dir);
  cache.set(key, found);
  return found;
}
