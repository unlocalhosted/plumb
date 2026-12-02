/**
 * The project `plumber fix --undo` takes a write back in. A write is kept in the history of the folder it was made in
 * (src/cli-apply.ts, `applied.json` in the cache), and that folder is not always one with a package.json: a page served
 * by a vite config alone (bench/messy), a folder a monorepo's root installs for. So the folder is found the way the
 * write found it: from where the command runs (or --root), up, the first folder whose cache holds a history; and a
 * folder with a package.json or a vite or next config ends the climb, so another project's history is never taken. A
 * folder with a package.json is then read as every other command reads it (cliProject), workspaces and all.
 */
import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { cacheDirectory } from './paths.js';
import { cliProject } from './cli-project.js';

const CONFIGS = ['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs', 'vite.config.cjs', 'next.config.js', 'next.config.mjs', 'next.config.ts', 'next.config.cjs'];
const history = (dir: string) => existsSync(join(cacheDirectory(dir), 'applied.json'));

/** The folder whose history `--undo` reads, and a line saying which when it is not the folder named. */
export async function undoProject(argument?: string): Promise<{ root: string; notice: string }> {
  const start = resolve(argument ?? process.cwd());
  for (let dir = start; ; dir = dirname(dir)) {
    const manifest = existsSync(join(dir, 'package.json')), config = CONFIGS.some(f => existsSync(join(dir, f)));
    // a history here, or a project made by a config alone (no package.json to read it by)
    if (history(dir) || (config && !manifest)) {
      return { root: dir, notice: dir === start ? '' : `Using the project at ${relative(start, dir)}, where the write was kept.\n` };
    }
    if (manifest) break;
    if (dirname(dir) === dir) break;
  }
  return cliProject(argument);
}
