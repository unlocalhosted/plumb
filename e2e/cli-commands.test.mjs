// Nine commands, one job each (journey 221). Each new form must do exactly what the command it replaced did: the same
// words, the same exit code, through the real CLI on a real project. The old names keep running for scripts and CI.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { cli, env, repo, strip } from './helpers/bare-cli.mjs';

const root = join(repo, 'examples/ledger');
const run = (args, input) => {
  const r = spawnSync(process.execPath, [cli, ...args, '--root', root], { encoding: 'utf8', input, env: env(), timeout: 120000 });
  // timing lines differ run to run; everything else is held to the byte
  const clean = (text) => strip(text).replace(/\d+(?:\.\d+)?ms\b/g, 'Nms');
  return { code: r.status, out: clean(r.stdout), err: clean(r.stderr) };
};

const pairs = [
  [['--status'], ['doctor']],
  [['--status', '--verbose'], ['doctor', '--verbose']],
  [['system'], ['decisions']],
  [['system', '--family', 'color'], ['decisions', '--family', 'color']],
  [['system', '--habits'], ['habits']],
  [['system', '--state'], ['state']],
  [['system', '--presets'], ['presets']],
  [['system', '--spec'], ['spec']],
  [['system', '--propose'], ['propose']],
  [['system', '--imitation'], ['imitation', '--suggest']],
  [['system', '--compare', 'missing-tokens.json'], ['parity', 'missing-tokens.json']],
  [['why', 'src/App.jsx'], ['explain', 'src/App.jsx']],
  [['why', 'habits/hover-gate'], ['show', 'habits/hover-gate']],
  [['fix', '--notes'], ['notes']],
  [['fix', '--undo'], ['undo']],
  [['fix', 'locate.plugin'], ['fix', 'locate.plugin']],
  [['check', '--page'], ['craft']],
];

for (const [now, before] of pairs) {
  test(`plumber ${now.join(' ')} does what plumber ${before.join(' ')} did`, { timeout: 240000 }, () => {
    const a = run(now), b = run(before);
    assert.equal(a.code, b.code, `${a.err}\n---\n${b.err}`);
    assert.equal(a.out, b.out);
    assert.equal(a.err, b.err);
  });
}

test('plumber check --stdin judges a snippet as plumber try did', { timeout: 240000 }, () => {
  const snippet = '<div className="p-[13px] text-gray-500">x</div>\n';
  const a = run(['check', '--stdin', '--json'], snippet), b = run(['try', '--json'], snippet);
  assert.equal(a.code, b.code);
  const findings = (text) => JSON.parse(text).findings.map((f) => `${f.rule} ${f.site?.line ?? ''}`).sort();
  assert.deepEqual(findings(a.out), findings(b.out));
});

test('the help lists the nine commands and none of the old names', () => {
  const help = run(['--help']).out;
  for (const name of ['--status', 'init', 'install', 'check', 'why', 'system', 'ledger', 'fix', 'shape']) assert.match(help, new RegExp(`plumber ${name.replace(/-/g, '\\-')}\\b`), name);
  for (const old of ['doctor', 'decisions', 'habits', 'craft', 'census', 'apply', 'undo', 'notes', 'baseline', 'accept-decisions', 'agent-docs', 'parity', 'imitation', 'presets', 'explain', 'report'])
    assert.doesNotMatch(help, new RegExp(`plumber ${old}\\b`), old);
});

test('a misspelt command is answered with the new name', () => {
  const r = run(['checkk']);
  assert.equal(r.code, 2);
  assert.match(r.err, /Did you mean check\?/);
});
