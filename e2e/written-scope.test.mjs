// A rules file at the top of a repository of several packages may be written about one of them. Reported from an
// outside run of 0.11: the design system's CSS habits doc said it covers the library's shipped CSS, and setup turned
// its habits on for the docs site too.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = fileURLToPath(new URL('../', import.meta.url));
async function repository(t, doc) {
  const top = await mkdtemp(join(root, 'fixtures/.written-scope-'));
  t.after(() => rm(top, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  spawnSync('git', ['init', '-q', top]);
  await mkdir(join(top, 'packages/lib'), { recursive: true });
  await writeFile(join(top, 'packages/lib/package.json'), '{"name":"@acme/lib"}');
  await cp(join(root, 'fixtures/ledger'), join(top, 'apps/site'), { recursive: true });
  await writeFile(join(top, 'apps/site/package.json'), '{"name":"site"}');
  await rm(join(top, 'apps/site/plumber.config.ts'));
  await mkdir(join(top, 'docs'));
  await writeFile(join(top, 'docs/CSS_HABITS.md'), doc);
  const result = spawnSync(process.execPath, [join(root, 'dist/cli.js'), 'init', '--yes', '--root', join(top, 'apps/site')], { encoding: 'utf8', timeout: 120_000 });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return readFile(join(top, 'apps/site/plumber.config.ts'), 'utf8');
}
const rule = '- Scroll areas set `overscroll-behavior: contain`, so a page behind them does not scroll.\n';

test('a repository rules file about another package is not turned on for this app', { timeout: 240_000 }, async t => {
  const config = await repository(t, `# CSS habits\n\nThese cover the shipped CSS in packages/lib.\n\n${rule}`);
  assert.match(config, /\/\/ "overscroll-contain"/);
});

test('a repository rules file about every package, or about this app, is', { timeout: 240_000 }, async t => {
  assert.match(await repository(t, `# CSS habits\n\n${rule}`), /^\s+"overscroll-contain", \/\/ .*docs\/CSS_HABITS\.md/m);
  assert.match(await repository(t, `# CSS habits\n\nThese cover packages/lib and apps/site.\n\n${rule}`), /^\s+"overscroll-contain",/m);
});
