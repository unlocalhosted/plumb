// A component's private token is offered only in that component's files, read from stylesheets too. Reported from an
// outside run of 0.11 on a design system that styles its parts in CSS: the x-ray overlay's stacking order was to
// follow the tooltip's own token.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = fileURLToPath(new URL('../', import.meta.url));
test('a raw stacking order is never told to take another component\'s private token', { timeout: 120_000 }, async t => {
  const dir = await mkdtemp(join(root, 'fixtures/.private-token-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  await cp(join(root, 'fixtures/ledger'), dir, { recursive: true });
  await writeFile(join(dir, 'src/styles.css'), `@import "tailwindcss";
@import "./tooltip.css";
@import "./xray.css";
@theme {
  --spacing: 1px;
  /* why: related parts */
  --spacing-step-small: 8px;
  /* why: the tooltip floats over everything it points at */
  --mu-r-tooltip-z: 50;
}
`);
  await writeFile(join(dir, 'src/tooltip.css'), '.tooltip { z-index: var(--mu-r-tooltip-z); }\n.tooltip-arrow { z-index: 50; }\n');
  await writeFile(join(dir, 'src/xray.css'), '.xray { z-index: 50; }\n');
  // the tooltip is a component (a script styled from its stylesheet); a stylesheet alone names none (neon, turn 21)
  await writeFile(join(dir, 'src/tooltip.tsx'), "import './tooltip.css';\nexport const Tooltip = () => <div className=\"tooltip\" />;\n");
  await writeFile(join(dir, 'plumber.config.ts'), `export default { css: 'src/styles.css', decisions: { spacing: { from: 'theme:--spacing-step-*' }, z: { from: 'theme:--mu-r-*-z' } } };`);
  const result = spawnSync(process.execPath, [join(root, 'dist/cli.js'), 'check', '--root', dir, '--json', '--verbose'], { encoding: 'utf8', timeout: 100_000 });
  const report = JSON.parse(result.stdout);
  const at = file => report.findings.filter(f => f.sites.some(s => s.file.endsWith(file)));
  const offered = finding => [...finding.decisions.map(d => d.name), ...(finding.sites.flatMap(s => s.holds ?? []))];
  assert.ok(at('xray.css').length, 'the raw z-index in the overlay is reported');
  for (const finding of at('xray.css')) assert.ok(!offered(finding).includes('--mu-r-tooltip-z'), finding.title);
  // in the tooltip's own stylesheet the same value is its token
  assert.ok(at('tooltip.css').some(f => offered(f).includes('--mu-r-tooltip-z')));
});
