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

await rm(next, { recursive: true, force: true });
const tsc = spawnSync(process.execPath, [at('node_modules/typescript/bin/tsc'), '-p', at('tsconfig.json'), '--outDir', next], { stdio: 'inherit' });
if (tsc.status !== 0) { await rm(next, { recursive: true, force: true }); process.exit(tsc.status ?? 1); }
// linked bins run the CLI by its mode
await chmod(`${next}/cli.js`, 0o755);

// the swap: two renames on one disk, so `dist` is away only between them
const had = await stat(dist).then(() => true, () => false);
if (had) await rename(dist, old);
await rename(next, dist);
if (had) await rm(old, { recursive: true, force: true });
