// How much each release changed, measured from git between one release's tag and the next (site/changelog/diffs.json).
// Only what people write is counted (code, styles, docs, tests); data, recordings, lockfiles and anything over 20,000
// lines in one file are counted apart, so a release that adds a dataset or clears out working notes doesn't read as a
// release of written work. Where git or the tags aren't there (a clone without tags), the file kept in the repository
// stays as it is.
//   node web/scripts/changelog-diffs.mjs   (run by `npm run dev` and `npm run build`)
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url)), out = `${repo}web/site/changelog/diffs.json`;
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 << 20 });
const WRITTEN = /\.(m?[jt]sx?|cjs|css|mdx?|html|sh|py|rs|toml|ya?ml)$/;
// where a file lives says what part of plumber it is
const AREAS = [['tests', /^(e2e|test|tests|fixtures|bench)\/|^scripts\/proof\//], ['overlay', /^overlay\//], ['docs', /^(docs|web|site|homepage)\/|^(README|CHANGELOG)/], ['engine', /^(src|generator|scripts|bin)\//]];
const areaOf = (file) => AREAS.find(([, re]) => re.test(file))?.[0] ?? 'engine';

let tags;
try { tags = git('tag', '-l', 'v*', '--sort=v:refname').split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t)); } catch { tags = []; }
if (!tags.length) { console.log('changelog-diffs: no release tags here; kept the file in the repository'); process.exit(0); }

const empty = git('hash-object', '-t', 'tree', '/dev/null').trim();
const releases = {};
let previous = null;
for (const tag of tags) {
  const commits = Number(git('rev-list', '--count', previous ? `${previous}..${tag}` : tag).trim());
  const areas = {}, data = { added: 0, removed: 0 };
  let files = 0;
  for (const line of git('diff', '--numstat', '-M', previous ?? empty, tag).split('\n')) {
    const [a, d, name] = line.split('\t');
    if (!name || a === '-') continue;
    const added = Number(a), removed = Number(d), file = name.replace(/^.*=> /, '').replace(/[{}]/g, '');
    if (!WRITTEN.test(file) || /package-lock|\/wip\//.test(file) || added + removed > 20000) { data.added += added; data.removed += removed; continue; }
    files++;
    const at = (areas[areaOf(file)] ??= { added: 0, removed: 0, files: 0 });
    at.added += added; at.removed += removed; at.files++;
  }
  const sum = (k) => Object.values(areas).reduce((n, x) => n + x[k], 0);
  releases[tag.slice(1)] = { commits, files, added: sum('added'), removed: sum('removed'), areas, data };
  previous = tag;
}
await writeFile(out, JSON.stringify(releases, null, 1) + '\n');
console.log(`changelog-diffs: ${tags.length} releases`);
