// CHANGELOG.md, read into releases the page can draw: the file stays the one place a release is written, and the page is
// built from it on every export. A release is `## 0.8.0 · 2026-11-28`, a few lines of intro, then bullets that start with
// a bold title (`- **The page check is faster.** …`); a `### Heading` inside a release starts a group of its own
// (Upgrading from 0.3.0).
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// What a change is, from its title: the first that matches. A kind is a hue and a toy by what it means (visual-language.md:
// sky for measurements, mint for what is right now, lilac for words and names, butter for a new warm thing).
export const KINDS = [
  { id: 'new', label: 'New', hue: 'butter', toy: 'tag', says: 'Something you can do now that you couldn’t before' },
  { id: 'faster', label: 'Faster', hue: 'sky', toy: 'progress', says: 'The same work in less time' },
  { id: 'fixed', label: 'Fixed', hue: 'mint', toy: 'checkbox', says: 'Something that went wrong and doesn’t now' },
  { id: 'agents', label: 'For agents', hue: 'lilac', toy: 'code', says: 'For coding agents and the scripts around them' },
  { id: 'upgrade', label: 'Upgrading', hue: 'coral', toy: 'alert', says: 'What to change in your project when you update' },
];
// read from the whole change, not its title alone: a title names the change, the words under it say what kind it is
// (a time before and after is faster, "no longer" or "used to" is a fix, an agent named in the title is for agents)
const RULES = [
  ['agents', (t) => /\bagents?\b|`check --agent`|`plumber notes`/i.test(t.title)],
  ['faster', (t) => /\bfast(er)?\b|\bslow|sooner|smooth|under a second|response times|start-up/i.test(t.title) || /\d+ ?(ms|s) where it took|went from [\d.,]+ ?(ms|s|MB) to|once instead of once per/i.test(t.text)],
  ['fixed', (t) => /\bwrong\b|\berrors?\b|that caused|that met/i.test(t.title) || /\bno longer\b|\bused to\b|\bwas offered\b|\bwere refused\b|\bwas refused\b|\bcould, on\b|\bwas shown on\b|pushed lines past|is shown, and its fix written/i.test(t.text)],
];
const kindOf = (title, text) => RULES.find(([, test]) => test({ title, text }))?.[0] ?? 'new';

// a title as an address: "The page check is faster." → the-page-check-is-faster
export const slug = (text) => text.toLowerCase().replace(/`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function parseChangelog(text) {
  const releases = [];
  let release = null, group = null, item = null;
  const close = () => { item = null; };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const head = line.match(/^## (\d+\.\d+\.\d+)\s*·\s*(\d{4}-\d{2}-\d{2})/);
    if (head) { close(); release = { version: head[1], date: head[2], intro: [], items: [] }; group = null; releases.push(release); continue; }
    if (!release) continue;
    const sub = line.match(/^### (.+)/);
    if (sub) { close(); group = sub[1].trim(); continue; }
    const bullet = line.match(/^- (.*)$/);
    if (bullet) {
      const body = bullet[1];
      const titled = body.match(/^\*\*(.+?)\*\*\s*(.*)$/);
      const title = titled ? titled[1].replace(/\.$/, '') : null;
      item = { title, text: titled ? titled[2] : body, group, kind: null };
      release.items.push(item);
      continue;
    }
    if (/^\s+\S/.test(line) && item) { item.text += ' ' + line.trim(); continue; }
    if (!line.trim()) { close(); continue; }
    if (!item && !line.startsWith('#')) release.intro.push(line.trim());
  }
  // an untitled line (an upgrade step) takes its first words as its name; every change gets an address in its release
  for (const r of releases) {
    const seen = new Set();
    r.intro = r.intro.join(' ');
    r.items = r.items.map((it, i) => {
      const name = it.title ?? it.text.replace(/`/g, '').split(/[.;:]/)[0].slice(0, 70);
      let id = slug(name) || `change-${i + 1}`;
      while (seen.has(id)) id += '-2';
      seen.add(id);
      return { ...it, id, name, kind: it.group ? 'upgrade' : kindOf(name, it.text) };
    });
  }
  // how long each release took to arrive after the one before it (the list is newest first)
  releases.forEach((r, i) => { r.after = releases[i + 1] ? days(releases[i + 1].date, r.date) : null; });
  return releases;
}

// found from where the site runs, as the token file is (site/tokens.js): next dev and the export run in web/, a script may
// run from the repository
export async function readChangelog() {
  for (const at of ['../CHANGELOG.md', 'CHANGELOG.md']) {
    try { return parseChangelog(await readFile(path.resolve(process.cwd(), at), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  throw new Error('CHANGELOG.md was not found from ' + process.cwd());
}
