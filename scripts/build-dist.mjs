// Builds plumber into a side folder and swaps it in whole, so `dist` is never missing or half written.
//
// It used to be deleted first and written again over several seconds; an app linked to this checkout (npm link, a
// file: dependency) that read its project in that window stopped with "no such file" until a file was saved. The
// build is still clean (nothing from an older build is left behind), which is what packing needs.
import { spawnSync } from 'node:child_process';
import { chmod, rename, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url), at = (p) => fileURLToPath(new URL(p, root));
const next = at('dist.next'), dist = at('dist'), old = at(`dist.old-${process.pid}`);

// The early script reaches the page through Vite's head-prepend, which pastes it with a string replace: a dollar sign
// followed by ' ` & $ < or a digit is a replacement pattern there, and `'__reactFiber$'` cut the script in two, so the
// overlay never started in any Vite app (2026-12-10). Write the dollar as $ inside strings instead.
{
  const { readFileSync } = await import('node:fs');
  const lines = readFileSync(at('overlay/early.js'), 'utf8').split('\n');
  const bad = lines.flatMap((line, i) => /\$[$&`'0-9<]/.test(line) ? [`overlay/early.js:${i + 1}: ${line.trim().slice(0, 120)}`] : []);
  if (bad.length) { console.error(`A replacement pattern in the early script would break it in Vite apps:\n${bad.join('\n')}`); process.exit(1); }
}
await rm(next, { recursive: true, force: true });
const tsc =spawnSync(process.execPath, [at('node_modules/typescript/bin/tsc'), '-p', at('tsconfig.json'), '--outDir', next], { stdio: 'inherit' });
if (tsc.status !== 0) { await rm(next, { recursive: true, force: true }); process.exit(tsc.status ?? 1); }
// linked bins run the CLI by its mode
await chmod(`${next}/cli.js`, 0o755);

// the swap: two renames on one disk, so `dist` is away only between them
const had = await stat(dist).then(() => true, () => false);
if (had) await rename(dist, old);
await rename(next, dist);
if (had) await rm(old, { recursive: true, force: true });
