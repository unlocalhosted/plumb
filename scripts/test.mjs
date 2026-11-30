// The test runner (docs/briefs/test-system.md, layer 1).
//
//   node scripts/test.mjs                 every file
//   node scripts/test.mjs cli             one tier: cli | browser | host | alone
//   node scripts/test.mjs verdict census  files whose name contains a word
//   node scripts/test.mjs --cores 6       cores to fill (default: every core that is not already busy)
//   node scripts/test.mjs --memory 8      GB to fill (default: what is free, less 2 GB)
//   node scripts/test.mjs --timeout 10    minutes before a file is killed (default 6)
//   node scripts/test.mjs --serial        one file at a time, as before
//   node scripts/test.mjs --list          print each file's tier and stop
//   node scripts/test.mjs --changed main  only what the change since `main` can reach (by area, then by the test map)
//   node scripts/test.mjs --files         print the chosen files' paths and stop (scripts/test-remote.sh uses it)
//   node scripts/test.mjs --committed     with --changed: the commits only, not what is uncommitted here
//   node scripts/test.mjs --here          on a Mac, allow more than two browser files (the laptop is not where they run)
//
// Each file has a cost tier, read from its own source: the cores and the memory a file of that tier was measured
// to use. Files run side by side while both budgets hold; `alone` files run after the rest, one at a time. A file's
// whole process tree is killed when it ends or times out, so no browser or dev server outlives its test.
import { readdir, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { createWriteStream, existsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { availableParallelism, freemem, loadavg, platform, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const logs = join(root, '.test-logs');
// How long each file took on this machine, kept between runs (not committed): the next run starts the longest first.
const timesFile = join(root, '.test-times.json');
const recorded = JSON.parse(await readFile(timesFile, 'utf8').catch(() => '{}'));
// What one file of a tier uses while it runs, measured on vm-agent (8 cores, 2026-11-10) from each file's process
// tree and the machine's load: a CLI file spawns the CLI over and over, so it is light on memory and heavy on cores;
// a browser file holds its dev servers in one Node process, and Chromium beside it.
const COST = {
  cli: { cores: 1.7, mb: 250 },
  browser: { cores: 1.2, mb: 1300 },
  host: { cores: 1.5, mb: 1200 },
};
const RESERVE_MB = 2000; // left for the machine and whatever else lives on it

// Files that cannot share the machine, and why.
const ALONE = {
  'e2e/session-burst.test.mjs': 'gates on latency',
  'e2e/blueprint-next-performance.test.mjs': 'gates on latency (Next against Vite)',
  'e2e/bare-page.test.mjs': 'holds port 7331',
  'e2e/packaging.test.mjs': 'rebuilds dist and packs the package',
  'e2e/next-install.test.mjs': 'packs the package',
  'e2e/rename.test.mjs': 'packs the package',
  'e2e/setup.test.mjs': 'packs the package',
};
// The passes the old runner made after the main one, kept as they were. (The old runner stopped at the first pass
// that failed, so on a red suite these never ran.)
const EXTRA = [
  { file: 'e2e/serve.test.mjs', label: 'serve (polling)', env: { PLUMBER_WATCH: '1', PLUMBER_POLLING: '1' } },
  { file: 'e2e/serve.test.mjs', label: 'serve (no watch)', env: { PLUMBER_WATCH: '0', PLUMBER_POLLING: '0' } },
];
const FLAGS = { 'e2e/session-burst.test.mjs': ['--max-semi-space-size=8'] };

async function tierOf(file) {
  const source = await readFile(join(root, file), 'utf8');
  const said = source.match(/^\/\/ @tier (cli|browser|host|alone)\b/m)?.[1];
  if (said) return said;
  if (ALONE[file]) return 'alone';
  if (/next\/dist\/bin|turbopack|['"]npm['"]|next dev/i.test(source)) return 'host';
  if (/from 'playwright'/.test(source)) return 'browser';
  return 'cli';
}

const args = process.argv.slice(2);
// `--changed <ref>`: the files changed since ref (committed and not), sorted into what they can reach. 153 of the 213
// files drive the whole engine (the CLI, the Vite plugin, a session), so a change under src/ reaches them all;
// selection pays by area: docs and benches reach nothing, the overlay reaches the files that open a page, a changed
// test file reaches itself.
const changedAt = args.indexOf('--changed');
const changedRef = changedAt >= 0 ? args.splice(changedAt, 2)[1] ?? 'main' : undefined;
function affected(ref) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  // --committed: the commits only (scripts/test-remote.sh sends commits; what is uncommitted here is not in its run)
  // a range (`A..B`) is those commits alone, as --committed
  const range = ref.includes('..'), only = range || flag('--committed');
  const files = [...new Set([...git('diff', '--name-only', range ? ref : `${ref}...HEAD`), ...(only ? [] : [...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')])])];
  const quiet = (f) => /^(docs|bench|\.claude)\//.test(f) || /\.(md|mdx|txt|png|jpe?g|mp4|webm|svg)$/.test(f) && !f.startsWith('overlay/src/');
  const tests = files.filter((f) => /^e2e\/[^/]+\.test\.mjs$/.test(f)), rest = files.filter((f) => !quiet(f) && !tests.includes(f));
  if (!rest.length) return { why: tests.length ? `${tests.length} changed test files, nothing else` : 'nothing a test can reach (docs, benches)', files: tests, tiers: [] };
  if (rest.every((f) => f.startsWith('overlay/'))) return { why: 'the overlay changed: the files that open a page', files: tests, tiers: ['browser', 'host'] };
  return { why: `${rest.length} changed files reach the engine: everything`, all: true };
}
/**
 * What the test map says about the change since `ref`: the test files it covers that the change cannot reach (`skip`),
 * or null with no map, no sm, or nothing sm can decide. sm is read from PLUMBER_SM (default: ../sm beside the repo).
 */
function byMap(ref) {
  const dir = process.env.PLUMB_TEST_MAP ?? join(root, '.test-map');
  // sm: PLUMBER_SM, else plumber's own dependency, else the checkout beside the repo
  const sm = [process.env.PLUMBER_SM, join(root, 'node_modules', '@unlocalhosted', 'sm'), join(root, '..', 'sm')].filter(Boolean).map((d) => join(d, 'src', 'bin.mjs')).find(existsSync) ?? join(root, '..', 'sm', 'src', 'bin.mjs');
  const files = ['runs.jsonl', 'loads.jsonl'].map((f) => join(dir, f));
  if (!existsSync(sm) || !files.every(existsSync)) { console.log(`No test map (${dir}) or no sm: the area rule alone.`); return null; }
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  // a new file is in no recorded run and in no diff sm reads: sm cannot say what reaches it
  const only = ref.includes('..') || flag('--committed');
  const fresh = only ? [] : git('ls-files', '--others', '--exclude-standard').filter((f) => !/^(docs|bench|\.claude)\//.test(f) && !/\.(md|mdx|txt|png|jpe?g|mp4|webm|svg)$/.test(f));
  if (fresh.length) { console.log(`The test map is not used: ${fresh.length} new untracked files (${fresh.slice(0, 3).join(', ')}${fresh.length > 3 ? ', …' : ''}).`); return null; }
  const base = ref.includes('..') ? ref : flag('--committed') ? `${git('merge-base', ref, 'HEAD')[0] ?? ref}..HEAD` : git('merge-base', ref, 'HEAD')[0] ?? ref;
  let out;
  try { out = JSON.parse(execFileSync(process.execPath, [sm, 'affected', base, ...files, '--no-log'], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })); }
  catch (err) { console.log(`sm affected failed (${String(err.message).split('\n')[0]}): the area rule alone.`); return null; }
  let when = 'no date';
  try { const meta = JSON.parse(execFileSync('cat', [join(dir, 'meta.json')], { encoding: 'utf8' })); when = `recorded at ${meta.commit} on ${meta.date}`; } catch { /* a map without its note still answers */ }
  if (out.all) return { when, why: `it cannot say what reaches ${out.unknown.slice(0, 3).join(', ')}${out.unknown.length > 3 ? ', …' : ''}, so the area rule stands` };
  const keep = new Set(out.tests);
  const skip = new Set(out.covered.filter((t) => !keep.has(t)));
  return { when, skip, why: `${keep.size} of the ${out.covered.length} files it covers reach the change${out.machines.length ? ` (machines ${out.machines.join(', ')})` : ''}; ${skip.size} are left out` };
}

// a flag with a number (`--cores 6`), or the same from the environment (`PLUMB_TEST_CORES=6`)
function numberOf(name, env) {
  const at = args.indexOf(name);
  const value = at >= 0 ? Number(args.splice(at, 2)[1]) : Number(process.env[env]);
  return value > 0 ? value : 0;
}
const askedCores = numberOf('--cores', 'PLUMB_TEST_CORES'), askedGb = numberOf('--memory', 'PLUMB_TEST_MEMORY_GB');
// A file that runs this long is killed and counted as failed. The slowest file on vm-agent takes 72 s; one hung
// file at the old 20 minutes held a whole run open for that long.
const TIMEOUT_MIN = numberOf('--timeout', 'PLUMB_TEST_TIMEOUT_MIN') || 6;
const TIMEOUT = TIMEOUT_MIN * 60 * 1000;
const flag = (name) => args.includes(name);
const words = args.filter((a) => !a.startsWith('--'));
const tiers = words.filter((w) => w in COST || w === 'alone');
const names = words.filter((w) => !tiers.includes(w));

const every = (await readdir(join(root, 'e2e'))).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => `e2e/${f}`);
let jobs = await Promise.all(every.map(async (file) => ({ file, label: file, tier: await tierOf(file), env: { PLUMBER_WATCH: '1', PLUMBER_POLLING: '0' } })));
const reach = changedRef ? affected(changedRef) : undefined;
if (reach) console.log(`Changed since ${changedRef}: ${reach.why}.`);
// The test map (sm spec 19.2): which test files reached which files, from the last recorded run of every browser test
// (.test-map/, kept by scripts/test-remote.sh). Of the files the area rule chose, those the map covers and the change
// does not reach are dropped; a file the map does not cover still runs. When sm cannot say (a changed file no recorded
// test loaded, a new untracked file), the area rule stands as it was.
const mapped = changedRef && reach && (reach.all || reach.tiers.length) && !flag('--no-map') ? byMap(changedRef) : null;
if (mapped) console.log(`The test map (${mapped.when}): ${mapped.why}.`);
const whole = !tiers.length && !names.length && (!reach || reach.all);
if (tiers.length) jobs = jobs.filter((j) => tiers.includes(j.tier));
if (names.length) jobs = jobs.filter((j) => names.some((n) => j.file.includes(n)));
if (reach && !reach.all) jobs = jobs.filter((j) => reach.files.includes(j.file) || reach.tiers.includes(j.tier));
if (mapped?.skip) jobs = jobs.filter((j) => !mapped.skip.has(j.file));
if (reach && !jobs.length) { console.log('No test can see this change.'); process.exit(0); }
if (whole) jobs.push(...EXTRA.map((e) => ({ ...e, tier: 'alone' })));

// `# all`: the whole suite, its extra runs included; a caller passes no file names then (scripts/test-remote.sh)
if (flag('--files')) { if (whole && !mapped?.skip) console.log('# all'); for (const j of jobs) console.log(j.file); process.exit(0); }
if (flag('--list')) {
  for (const j of jobs) console.log(`${j.tier.padEnd(8)}${j.label}`);
  const count = (t) => jobs.filter((j) => j.tier === t).length;
  console.log(`\n${jobs.length} runs: ${count('cli')} cli, ${count('browser')} browser, ${count('host')} host, ${count('alone')} alone`);
  process.exit(0);
}
if (!jobs.length) { console.error('No test file matches.'); process.exit(1); }
// The laptop is not where browser suites run: on 2026-11-10 a full run there starved it, and on 2026-11-18 a mistaken
// `--changed` started one. More than two browser files on a Mac need `--here`; vm-agent is the place.
const browsers = jobs.filter((j) => j.tier === 'browser' || j.tier === 'host').length;
if (platform() === 'darwin' && browsers > 2 && !flag('--here') && !flag('--list')) {
  console.error(`This would start ${browsers} browser test files on this machine. Run them on vm-agent, or pass --here.`); process.exit(1);
}

// The budgets, from what the machine has free right now, because it is shared: other projects run on vm-agent and
// other sessions on the laptop. Cores: every core not already busy (the one-minute load), never fewer than two.
// Memory: what is free, less the reserve. Linux reports what is really available; macOS reports only untouched
// pages, so half the machine stands in for it there.
// On a CI runner nothing else is running: the load there is this job's own install and build, a moment ago. One core
// is still left free. On GitHub's four cores, three browser files at once made the tests that act while a page
// reloads fail twice as often (10 failures against 5 with one file at a time); two at once is the middle.
const busy = process.env.CI ? 1 : Math.round(loadavg()[0]);
const freeMb = (platform() === 'linux' ? freemem() : totalmem() / 2) / 1e6;
const budget = flag('--serial') ? { cores: 0, mb: 0 }
  : { cores: askedCores || Math.max(2, availableParallelism() - busy), mb: askedGb ? askedGb * 1000 : Math.max(COST.browser.mb, freeMb - RESERVE_MB) };
if (!flag('--serial') && !askedCores && busy >= 2) console.log(`The machine is already busy (load ${busy}): using ${budget.cores} of ${availableParallelism()} cores.`);

await rm(logs, { recursive: true, force: true });
await mkdir(logs, { recursive: true });

// Every process a file starts, however deep. Playwright starts Chromium in a process group of its own, so killing
// the file's group is not enough: the tree is read every two seconds while files run, and whatever a file's tree
// ever held is killed when the file ends.
const trees = new Map(); // the file's pid → every pid seen under it
function readTrees() {
  if (!trees.size) return;
  const ps = spawn('ps', ['-eo', 'pid=,ppid='], { stdio: ['ignore', 'pipe', 'ignore'] });
  let text = '';
  ps.stdout.on('data', (chunk) => { text += chunk; });
  ps.once('close', () => {
    const parent = new Map(text.trim().split('\n').map((line) => line.trim().split(/\s+/).map(Number)));
    // a pid that has gone is forgotten at once, so a number the system hands out again is never killed
    for (const seen of trees.values()) for (const pid of seen) if (!parent.has(pid)) seen.delete(pid);
    for (const [pid, up] of parent) {
      for (const [top, seen] of trees) if (up === top || seen.has(up)) seen.add(pid);
    }
  });
}
setInterval(readTrees, 2000).unref();

function run(job) {
  return new Promise((resolve) => {
    const began = Date.now();
    const name = job.label.replace(/[^a-z0-9.-]+/gi, '_');
    const out = createWriteStream(join(logs, `${name}.log`));
    let text = '';
    const child = spawn(process.execPath, [...(FLAGS[job.file] ?? []), '--test', '--test-concurrency=1', '--test-reporter=tap', job.file], {
      // a recorded run says which test file made it (sm spec 17, `sm affected`)
      // and every file of the repo its processes import or read (scripts/sm-loads.mjs, through NODE_OPTIONS)
      cwd: root, env: { ...process.env, ...job.env, ...(process.env.PLUMBER_SM_TRACE ? { PLUMBER_SM_TEST: job.file, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${join(root, 'scripts', 'sm-loads.mjs')}`.trim() } : {}) }, stdio: ['ignore', 'pipe', 'pipe'], detached: true,
    });
    const seen = new Set();
    trees.set(child.pid, seen);
    const sweep = () => {
      trees.delete(child.pid);
      for (const pid of [-child.pid, ...seen]) { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } }
    };
    const timer = setTimeout(() => { job.timedOut = true; sweep(); }, TIMEOUT);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { text += chunk; out.write(chunk); });
    child.once('close', (code) => {
      clearTimeout(timer);
      sweep(); // anything the file left running: browsers, dev servers
      out.end();
      const failed = [...text.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
      // a skipped test is reported as `ok … # SKIP`: it did not pass, it did not run
      const skipped = (text.match(/^ok \d+ - .*# SKIP/gm) ?? []).length;
      const passed = (text.match(/^ok \d+ - /gm) ?? []).length - skipped;
      resolve({ ...job, code: job.timedOut ? 1 : code ?? 1, seconds: (Date.now() - began) / 1000, passed, skipped, failed, log: `.test-logs/${name}.log` });
    });
  });
}

const results = [];
function report(r) {
  results.push(r);
  const mark = r.code === 0 ? 'ok  ' : r.timedOut ? 'TIME' : 'FAIL';
  console.log(`${mark} ${String(results.length).padStart(3)}/${jobs.length} ${r.seconds.toFixed(1).padStart(7)}s  ${r.tier.padEnd(7)} ${r.label}${r.failed.length ? `  (${r.failed.length} failed)` : ''}`);
}

const started = Date.now();
// Side by side, longest first by what each file took last time here, so a five-minute file never starts near the end
// and holds the run open alone (a file with no time yet goes early, as if long); then the tiers that hold the most
// memory. A file starts when both budgets have room for it; one file always runs, whatever the budgets say.
const took = (j) => recorded[j.label] ?? Infinity;
const queue = jobs.filter((j) => j.tier !== 'alone').sort((a, b) => took(b) - took(a) || COST[b.tier].mb - COST[a.tier].mb);
let most = 0;
await new Promise((resolve) => {
  let cores = 0, mb = 0, running = 0;
  const next = () => {
    if (!queue.length && !running) return resolve();
    for (let i = 0; i < queue.length;) {
      const cost = COST[queue[i].tier];
      if (running && (cores + cost.cores > budget.cores || mb + cost.mb > budget.mb)) { i += 1; continue; }
      const [job] = queue.splice(i, 1);
      cores += cost.cores; mb += cost.mb; running += 1; most = Math.max(most, running);
      run(job).then((r) => { cores -= cost.cores; mb -= cost.mb; running -= 1; report(r); next(); });
    }
  };
  next();
});
for (const job of jobs.filter((j) => j.tier === 'alone')) report(await run(job));

const wall = (Date.now() - started) / 1000;
const bad = results.filter((r) => r.code !== 0);
const sum = (pick) => results.reduce((n, r) => n + pick(r), 0);
const room = flag('--serial') ? 'one at a time' : `${budget.cores} cores and ${(budget.mb / 1000).toFixed(1)} GB, up to ${most} files at once`;
console.log(`\n${results.length} runs in ${(wall / 60).toFixed(1)} min on ${room}: ${sum((r) => r.passed)} tests passed, ${sum((r) => r.failed.length)} failed, ${sum((r) => r.skipped)} skipped, ${bad.length} files failed`);
console.log('\nSlowest files:');
for (const r of [...results].sort((a, b) => b.seconds - a.seconds).slice(0, 10)) console.log(`  ${r.seconds.toFixed(1).padStart(7)}s  ${r.label}`);
if (bad.length) {
  console.log('\nFailed:');
  for (const r of bad) {
    console.log(`  ${r.label}${r.timedOut ? `  (killed after ${TIMEOUT_MIN} min)` : ''}  → ${r.log}`);
    for (const name of r.failed) console.log(`      ${name}`);
  }
}
// a file killed at the time-out says nothing about how long it takes: its old time is kept
for (const r of results) if (!r.timedOut) recorded[r.label] = Math.round(r.seconds * 10) / 10;
await writeFile(timesFile, JSON.stringify(recorded, null, 1));
await writeFile(join(logs, 'summary.json'), JSON.stringify({ wall, budget, most, results: results.map(({ env, ...r }) => r) }, null, 1));
process.exit(bad.length ? 1 : 0);
