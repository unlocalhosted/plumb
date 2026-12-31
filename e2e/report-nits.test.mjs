import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFile, cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { reportFixture } from './report-fixture.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const cli = join(repo, 'dist/cli.js');
const strip = text => text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replaceAll('\r', '');
async function fixture(t, name = 'adoption') {
  const root = await mkdtemp(join(tmpdir(), 'plumb-report-nits-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  await cp(join(repo, 'fixtures', name), root, { recursive: true });
  if (name === 'adoption') for (const file of ['plumber.config.ts', '.plumber']) await rm(join(root, file), { recursive: true, force: true });
  return root;
}
function run(root, args = [], columns = 80, tty = false) {
  const env = { ...process.env, CI: '1', COLUMNS: String(columns), PLUMBER_CACHE_DIR: join(root, '.cache') };
  delete env.NO_COLOR;
  const command = [process.execPath, cli, 'check', '--root', root, ...args];
  const result = tty
    ? spawnSync('python3', [join(repo, 'e2e/helpers/cli-pty.py')], { encoding: 'utf8', timeout: 20000,
      input: JSON.stringify({ command, cwd: repo, env, columns, stdoutTTY: true }) })
    : spawnSync(command[0], command.slice(1), { encoding: 'utf8', timeout: 20000, cwd: repo, env });
  assert.ifError(result.error);
  if (tty) assert.equal(result.status, 0, result.stderr);
  const output = tty ? JSON.parse(result.stdout) : result;
  assert.ok([0, 1].includes(output.status), output.stderr);
  assert.equal(output.stderr, '');
  return strip(output.stdout);
}

test('Fix first keeps each reason and each whole command, side by side when they fit and stacked when they do not', async t => {
  const root = await fixture(t);
  const command = /^\s*(?:\S.*\s{2,})?npx -p @unlocalhosted\/react-plumber plumber check --rule (?:config|provenance)$/;
  for (const [columns, tty] of [[80, false], [80, true], [60, true], [140, true]]) {
    const shown = run(root, [], columns, tty).split('Fix first\n')[1].split('\n\n')[0];
    // a command too wide for the terminal continues with a shell backslash: no line is wider, and pasted it is one command
    assert.ok(shown.split('\n').every(line => [...line].length <= Math.min(columns, tty ? columns : 100)), shown);
    const block = shown.replace(/ \\\n\s+/g, ' ');
    // the reason says why the row matters, at every width
    assert.match(block, /tokens missing/); assert.match(block, /most in spacing/);
    const commands = block.split('\n').filter(line => line.includes('plumber check'));
    assert.equal(commands.length, 2, block);
    assert.ok(commands.every(line => command.test(line)), block);
    assert.ok(!block.includes('plumber check --rule…'), 'commands are never cut');
  }
});

test('top declarations and classes mark counts with × in pipes and PTYs', async t => {
  const root = await fixture(t), classes = await reportFixture(t);
  await writeFile(join(classes, 'src/Many.tsx'), `export const Many = () => <>${'<div className="font-mono text-xs" />'.repeat(1024)}</>;`);
  for (const tty of [false, true]) {
    assert.match(run(root, [], 80, tty), /gap: 10px ×1 · margin-left: 10px ×1/);
    const output = run(classes, [], 140, tty);
    // font-mono is Tailwind's typeface in a theme that names none of its own: not drift, so not counted
    assert.match(output, /text-xs ×1,056/, 'size and line-height count each authored class site once');
  }
});

test('compact sites sort by file then numeric line before taking four, in pipes and PTYs', async t => {
  const root = await fixture(t, 'habits');
  for (const tty of [false, true]) {
    const output = run(root, ['--rule', 'habits'], 80, tty);
    assert.match(output, /styles.css:1 · styles.css:5 · styles.css:8 · styles.css:10/);
    assert.match(output, /styles.css:30 · styles.css:32/);
  }
  await writeFile(join(root, 'src/A.css'), '.a:hover { color: red; }');
  await writeFile(join(root, 'src/z.css'), '.z:hover { color: red; }');
  for (const tty of [false, true]) {
    assert.match(run(root, ['--rule', 'habits'], 80, tty), /A.css:1 · styles.css:1 · styles.css:5 · styles.css:8 · \+2/);
  }
});

test('habit fixes name complete declarations and wrap without losing replacements in pipes and PTYs', async t => {
  const root = await fixture(t, 'habits');
  await appendFile(join(root, 'src/styles.css'), '\n.extra { text-align: right; float: left; clear: right; margin: 1px 2px 3px 4px; inset: 1px 2px 3px 4px; }\n');
  await appendFile(join(root, 'src/App.tsx'), '\nexport const Inline = () => <div style={{textAlign: "left", marginRight: 2}} />;\n');
  const expected = [
    'Use text-align: start', 'Use text-align: end', 'Use float: inline-start', 'Use clear: inline-end',
    'Use inset-inline-start: 10px', 'Use margin-inline-end: 2px',
    'Use border-inline-start-width: 1px', 'Use border-start-start-radius: 2px',
    ...['padding', 'margin', 'inset'].map(prop => `Use ${prop}-block-start: 1px; ${prop}-inline-end: 2px; ${prop}-block-end: 3px; ${prop}-inline-start: 4px`),
    'Use height: calc(100dvh - 2px) (changing viewport) · height: calc(100svh - 2px) (smallest) · height: calc(100lvh - 2px) (largest)',
    // `100vw` is not a habit: only heights move with a phone's toolbars (journey 274)
    'Use padding: env(safe-area-inset-top, 0px)', 'Use margin: var(--space, env(safe-area-inset-bottom, 0px))',
    'Use overflow: clip if nothing scrolls it', 'Add overscroll-behavior-y: contain', 'Add overscroll-behavior: contain',
  ];
  for (const tty of [false, true]) {
    const output = run(root, ['--rule', 'habits'], 80, tty);
    const text = output.replace(/\s+/g, ' ');
    for (const action of expected) assert.ok(text.includes('→ ' + action), action);
    assert.doesNotMatch(output, /→ Use (?:start|end|inset-inline-start|margin-inline-end)\n/);
    const lines = output.split('\n');
    for (const line of lines) assert.ok([...line].length <= (tty ? 80 : 100), line);
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('→')) {
      do { assert.ok(!lines[i].includes('…'), lines[i]); i++; } while (lines[i]?.trim() && !lines[i].includes('→'));
    }
  }
});

test('habit detail rows keep reason columns populated in pipes and 80/100-column PTYs', async t => {
  const root = await fixture(t, 'habits');
  for (const [tty, columns] of [[false, 100], [true, 80], [true, 100]]) {
    const output = run(root, ['--rule', 'habits'], columns, tty);
    assert.match(output, /^\s+!\s+color: red {2,}also applies/m);
    assert.match(output, /^\s+!\s+outline: none {2,}removes the focus/m);
    assert.match(output, /^\s+!\s+transition: all 1s ease-in {2,}transitions/m);
    // a reason folds under itself in its own column (f83a5e5), with the place at the end of its first line: read the
    // reason without the place
    const text = output.replace(/\x1b\[[0-9;]*m/g, '').replace(/ {2,}(?:[\w./-]+:\d+|\d+ sites? in \d+ files?)[ \t\r]*$/gm, '').replace(/\s+/g, '');
    for (const reason of ['also applies on touch screens [habits/hover-gate]', 'removes the focus outline on .removed [habits/focus-outline]', 'transitions every property [habits/transition-named]']) assert.ok(text.includes(reason.replace(/\s+/g, '')), `${reason}\n${output}`); // (at 80 columns a rule's name folds too: every character is there, in order)
    assert.ok(output.split('\n').every(line => [...line].length <= columns));
  }
});
