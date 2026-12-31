import { runningSession, type FixSession } from './running-session.js';
import { loadClassCss, styledBlock } from './session/styled-css.js';
import { isComponentJSX, jsxLocation } from './session/source-location.js';
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { randomBytes } from 'node:crypto';
import { cacheDirectory, ignoreCache } from './paths.js';
import { UsageError } from './errors.js';
import { readSource, writeSource, staleFile } from './write/source-file.js';
import { editChoices } from './surfaces/edits.js';
import { newSites } from './surfaces/sites.js';
import type { Finding, Report } from './report.js';
import { generatedBy } from './shape/check.js';

/**
 * `plumber fix <key>`: an agent takes a problem group the way a person takes a fix in the fix bar. The edits are
 * re-derived from the files as they are now and written by the session engine's own `apply` (the fix bar's writer:
 * the same guards, the same spelling); nothing the agent types becomes code. Each apply is kept for `plumber fix --undo`,
 * which puts the files back only while nothing has changed them since, as the fix bar's Undo does.
 */
interface Kept { id: string; at: string; label: string; files: { file: string; before: string; hashAfter: string }[] }
const historyLimit = 20;
const historyFile = (root: string) => join(cacheDirectory(root), 'applied.json');

async function history(root: string): Promise<Kept[]> {
  try { return JSON.parse(await readFile(historyFile(root), 'utf8')) as Kept[]; } catch { return []; }
}
/** One undo entry for files written outside a fix (a system written by `plumber system --align`): undone by `plumber fix --undo <id>`. */
export async function keepApplied(root: string, label: string, files: { file: string; before: string }[]): Promise<string> {
  const id = randomBytes(4).toString('hex');
  const written = await Promise.all(files.map(async f => ({ file: f.file, before: f.before, hashAfter: (await readSource(root, join(root, f.file))).hash })));
  await keep(root, [...await history(root), { id, at: new Date().toISOString(), label, files: written }]);
  return id;
}
async function keep(root: string, entries: Kept[]): Promise<void> {
  ignoreCache(root);
  await mkdir(cacheDirectory(root), { recursive: true });
  const file = historyFile(root), temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(entries.slice(-historyLimit)));
  await rename(temp, file);
}

export interface ApplyCommand { root: string; config?: string; key: string; token?: string; /** also write places recorded as debt */ debt?: boolean }

/**
 * A page check's fixes (`plumber check --url`), kept so `plumber fix p…` can take one without reading the page
 * again (a page check takes most of a minute). The newest run wins; each fix is guarded again when it is written.
 */
interface PageFix { file: string; line: number; column: number; from: string; to: string; title: string; rule: string; url?: string; path?: string; surface?: string;
  /** the window width its pictures are taken at, when only some widths show the finding (desktop otherwise) */
  width?: number;
  /** the finding's own key, as `check --page --json` prints it: `plumber fix` takes either */
  finding?: string;
  /** the other places this fix is written (a habit found across a page): all go in one apply, and come out in one undo */
  more?: { file: string; line: number; column: number; from: string; to: string; chain?: { file: string; line: number; column: number }[] }[] }
const pageFixesFile = (root: string) => join(cacheDirectory(root), 'page-fixes.json');
/** The plumber already running for this project (its dev server, or the page check's kept server), else a session of
 * its own, which reads the whole project first. */
async function fixSession(root: string, config: string | undefined, pages: readonly (string | undefined)[]): Promise<FixSession> {
  const running = await runningSession(root, pages);
  if (running) return running;
  const { Session } = await import('./session/index.js');
  return Session.create({ root, ...(config === undefined ? {} : { config }) });
}
const isPageKey = (key: string) => /^p[0-9a-f]{9}$/.test(key);
export async function keepPageFixes(root: string, findings: readonly Finding[], places: ReadonlyMap<string, { url: string; path: string; width?: number }> = new Map(), partly: ReadonlySet<string> = new Set()): Promise<void> {
  let kept: Record<string, PageFix> = {};
  try { kept = JSON.parse(await readFile(pageFixesFile(root), 'utf8')) as Record<string, PageFix>; } catch { /* none yet */ }
  // a page checked again replaces its fixes: one the new check no longer offers (fixed since, or not writable) is gone
  const checked = new Set([...places.values()].map(place => place.url));
  // a page read only partly (its time ran out) adds its fixes and drops none: what it didn't reach may still be there
  for (const [key, fix] of Object.entries(kept)) if (fix.url !== undefined && checked.has(fix.url) && !partly.has(fix.url)) delete kept[key];
  for (const finding of findings) {
    const site = finding.apply?.at ?? finding.sites[0];
    if (!finding.apply || !site) continue;
    delete kept[finding.apply.key];
    kept[finding.apply.key] = { file: relative(root, site.file).replaceAll('\\', '/'), line: site.line, column: site.column, from: finding.apply.from, to: finding.apply.to, title: finding.title, rule: finding.rule, finding: finding.key, ...(finding.apply.surface ? { surface: finding.apply.surface } : {}), ...places.get(finding.apply.key),
      ...(finding.apply.more?.length ? { more: finding.apply.more.map(m => ({ ...m, file: relative(root, m.file).replaceAll('\\', '/') })) } : {}) };
  }
  const entries = Object.entries(kept).slice(-500);
  ignoreCache(root);
  await mkdir(cacheDirectory(root), { recursive: true });
  const file = pageFixesFile(root), temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(Object.fromEntries(entries)));
  await rename(temp, file);
}

async function applyPageFix({ root, config, key }: ApplyCommand): Promise<string> {
  let kept: Record<string, PageFix> = {};
  try { kept = JSON.parse(await readFile(pageFixesFile(root), 'utf8')) as Record<string, PageFix>; } catch { /* none yet */ }
  const fix = kept[key];
  if (!fix) throw new UsageError(`No page fix is called ${key}. Page fixes come from the last page check; run it again.\n  → plumber check --page --url <your dev server>`, 'not-found');
  const from = performance.now(), lap = (what: string) => { if (process.env.PLUMBER_TIME) process.stderr.write(`time fix ${what} ${Math.round(performance.now() - from)} ms\n`); };
  const session = await fixSession(root, config, [fix.url]);
  lap(`session (${session.constructor.name})`);
  try {
    const path = join(root, fix.file), before = await readSource(root, path);
    if (fix.more?.length) return await applyEverywhere(root, key, fix, kept, session);
    let written = fix.from ? `${fix.from} → ${fix.to}` : `+${fix.to}`;
    // a styled component (CSS-in-JS): the swap writes the class's CSS into the block that draws it, which may be in
    // another file (styled-css.ts); that file's text before is what the undo restores
    const at = !fix.from.trim() ? jsxLocation(path, before.text, fix.line, fix.column, undefined, 'any') : undefined;
    if (at && isComponentJSX(at.tag)) await loadClassCss();
    const block = at && isComponentJSX(at.tag) ? styledBlock(path, before.text, at.tag, root) : undefined;
    const styled = block && typeof block !== 'string' ? { block, before: block.file === path ? before : await readSource(root, block.file) } : undefined;
    let styledFile: { file: string; before: string; path: string } | undefined;
    try {
      lap('ready to write');
      const result = await session.swap({ file: path, hash: before.hash, line: fix.line, column: fix.column, from: fix.from, to: fix.to, ...(fix.surface ? { surface: fix.surface } : {}) }) as Awaited<ReturnType<FixSession['swap']>> & { wrote?: string[] };
      if (result.wrote && styled) {
        const where = styled.block.file === path ? '' : ` (${relative(root, styled.block.file).replaceAll('\\', '/')})`;
        written = `${result.wrote.join('; ')} in <${styled.block.tag}>${where}`;
        styledFile = { file: relative(root, styled.block.file).replaceAll('\\', '/'), before: styled.before.text, path: styled.block.file };
      }
    }
    catch (error) {
        // its class is written in a string the element reads (a variable, a cn() call, a component's usage): written there
        if (error instanceof UsageError && /is a component|no static className|built at runtime/.test(error.message))
          return await applyEverywhere(root, key, { ...fix, more: [{ file: fix.file, line: fix.line, column: fix.column, from: fix.from, to: fix.to }] }, kept, session);
        // the element moved or changed since the page was read: say so, and how to get a fresh fix
        if (error instanceof UsageError && /does not identify|is not written on this element|no longer|changed since/i.test(error.message)) throw new UsageError(`${fix.file}:${fix.line} changed since the page check, so nothing was written (${error.message.replace(/\.$/, '')}). Run the page check again for a fresh fix.`, 'stale-file');
        throw error;
    }
    lap('written');
    const after = await readSource(root, styledFile?.path ?? path);
    const entry: Kept = { id: randomBytes(4).toString('hex'), at: new Date().toISOString(), label: `${written} at ${fix.file}:${fix.line}`, files: [styledFile ? { file: styledFile.file, before: styledFile.before, hashAfter: after.hash } : { file: fix.file, before: before.text, hashAfter: after.hash }] };
    await keep(root, [...await history(root), entry]);
    delete kept[key];
    await writeFile(pageFixesFile(root), JSON.stringify(kept));
    const shots = await picturesLater(root, key, fix);
    return [`Applied ${written} at ${fix.file}:${fix.line} (${fix.rule}).`,
      ...shots, `Undo: plumber fix --undo ${entry.id}`, 'Next: look at the pictures, or run the page check again.', ''].join('\n');
  } finally { await session.close(); }
}

/**
 * A fix for a habit: the same kind of swap in every place the page check found it, as one entry for `plumber fix --undo`.
 * Each class is written where it really is (the session's class-site, as the overlay asks it): on the element's own
 * line, in the variable its className reads, or at the usage that passes it into a component. A string several places
 * read is written once. A place whose class is in no plain string, or that changed since the check, is skipped and named.
 */
type Place = NonNullable<PageFix['more']>[number];
interface Target { file: string; line: number; column: number; from: string; to: string; at?: { line: number; column: number }; of?: { file: string; line: number; column: number; chain: NonNullable<Place['chain']> }; where: string }
async function applyEverywhere(root: string, key: string, fix: PageFix, kept: Record<string, PageFix>, session: FixSession): Promise<string> {
  const places: Place[] = fix.more!;
  const skipped = new Map<string, string[]>(), targets = new Map<string, Target>();
  const skip = (why: string, place: Place) => { const w = why.split('\n')[0]!.replace(/\.$/, ''); skipped.set(w, [...skipped.get(w) ?? [], `${place.file}:${place.line}`]); };
  let covered = 0;
  for (const place of places) {
    try {
      const chain = place.chain ?? [];
      const answer = await session.classSite(place.file, place.line, place.column, place.from || undefined, chain);
      // a class added, not changed: into the narrowest string that always applies, as the class finder chose it
      if (!place.from.trim()) {
        const add = answer.add;
        if (!add) { skip(answer.addRefused ?? 'nowhere to add it', place); continue; }
        const id = `${add.file}:${add.string?.line ?? add.element.line}:${add.string?.column ?? add.element.column}:+${place.to}`;
        if (!targets.has(id)) targets.set(id, { file: add.element.file, line: add.element.line, column: add.element.column, from: '', to: place.to,
          ...(add.string ? { at: { line: add.string.line, column: add.string.column }, of: { file: place.file, line: place.line, column: place.column, chain } } : {}),
          where: add.kind === 'variable' ? `the variable ${add.variable ?? ''}`.trim() : add.kind === 'usage' ? 'where a component is used' : 'the element' });
        covered++;
        continue;
      }
      const sites = place.from.split(/\s+/).filter(Boolean).length === 1 ? answer.classes.find(c => c.class === place.from)?.sites ?? [] : [];
      if (!sites.length) { skip(answer.classes.find(c => c.class === place.from)?.refused ?? answer.refused ?? `${place.from} is not written in a plain string here`, place); continue; }
      for (const site of sites) {
        const id = `${site.file}:${site.string.line}:${site.string.column}:${place.from}`;
        if (!targets.has(id)) targets.set(id, { file: site.element.file, line: site.element.line, column: site.element.column, from: place.from, to: place.to,
          // the element's own className is written as a single page fix is; a variable or a usage is pinned to its string
          ...(site.kind === 'own' ? {} : { at: { line: site.string.line, column: site.string.column }, of: { file: place.file, line: place.line, column: place.column, chain } }),
          where: site.kind === 'variable' ? `the variable ${site.variable ?? ''}`.trim() : site.kind === 'usage' ? 'where a component is used' : 'the element' });
      }
      covered++;
    } catch (error) { if (!(error instanceof UsageError)) throw error; skip(error.message, place); }
  }
  const befores = new Map<string, string>(), kinds = new Map<string, number>();
  let strings = 0;
  for (const target of targets.values()) {
    const name = (isAbsolute(target.file) ? relative(root, target.file) : target.file).replaceAll('\\', '/'), path = join(root, name), now = await readSource(root, path);
    if (!befores.has(name)) befores.set(name, now.text);
    try {
      await session.swap({ file: path, hash: now.hash, line: target.line, column: target.column, from: target.from, to: target.to, ...(target.at ? { at: target.at, of: target.of! } : {}) });
      strings++; kinds.set(target.where, (kinds.get(target.where) ?? 0) + 1);
    } catch (error) { if (!(error instanceof UsageError)) throw error; skip(error.message, { file: name, line: target.line, column: target.column, from: target.from, to: target.to }); }
  }
  const left = [...skipped].map(([why, at]) => `- ${at.length} not written (${why}): ${[...new Set(at)].join(', ')}`);
  if (!strings) throw new UsageError(['No place could be written.', ...left].join('\n'));
  const files: Kept['files'] = [];
  for (const [file, text] of befores) { const after = await readSource(root, join(root, file)); if (after.text !== text) files.push({ file, before: text, hashAfter: after.hash }); }
  const entry: Kept = { id: randomBytes(4).toString('hex'), at: new Date().toISOString(), label: `${fix.rule} in ${covered} places`, files };
  await keep(root, [...await history(root), entry]);
  delete kept[key];
  await writeFile(pageFixesFile(root), JSON.stringify(kept));
  return [`Applied for ${covered} of ${places.length} ${places.length === 1 ? 'place' : 'places'}, in ${strings} ${strings === 1 ? 'edit' : 'edits'} across ${files.length} ${files.length === 1 ? 'file' : 'files'} (${fix.rule}).`,
    ...[...kinds].map(([where, n]) => `- ${n} written on ${where}`),
    ...left,
    `Undo: plumber fix --undo ${entry.id}`, 'Next: run the page check again.', ''].join('\n');
}

/**
 * The element before (taken by the page check) and after (taken now, once the dev server has the change): two files
 * an agent can open to see what it did. A picture that can't be taken is said, never a failed apply.
 */
/**
 * The after picture, taken by a process of its own once this one has answered: it opens the page in a new browser,
 * which on a big app loads the whole app again (Twenty: about 15 s of a 17 s fix, against about 1 s for the write,
 * 2026-12-02). Its path is said at once; the file lands there when the picture is taken.
 */
async function picturesLater(root: string, key: string, fix: PageFix): Promise<string[]> {
  // craft-run.ts's shotsDirectory, without loading the page check (and its browser library) for a path
  const shots = join(cacheDirectory(root), 'shots');
  const before = join(shots, `${key}-before.png`), after = join(shots, `${key}-after.png`);
  const had = await readFile(before).then(() => true, () => false);
  if (!fix.url || !fix.path) return had ? [`Before: ${before}`] : [];
  await rm(after, { force: true }).catch(() => {});
  await rm(after.replace(/\.png$/, '.txt'), { force: true }).catch(() => {});
  const { spawn } = await import('node:child_process');
  const code = `import(${JSON.stringify(import.meta.url)}).then(m => m.takeAfterPicture(${JSON.stringify(root)}, ${JSON.stringify(key)}, ${JSON.stringify(fix)}))`;
  try { spawn(process.execPath, ['--input-type=module', '-e', code], { detached: true, stdio: 'ignore', cwd: root }).unref(); }
  catch { return pictures(root, key, fix); }
  return [...had ? [`Before: ${before}`] : [], `After:  ${after} (being taken${fix.width ? ` at ${fix.width}px, where the finding shows` : ''}; it appears there in a few seconds, longer on a big app, with a .txt beside it if nothing visibly changed)`];
}
export const takeAfterPicture = (root: string, key: string, fix: PageFix) => pictures(root, key, fix);
const same = async (a: string, b: string): Promise<boolean> => { try { const [x, y] = await Promise.all([readFile(a), readFile(b)]); return x.equals(y); } catch { return false; } };
async function pictures(root: string, key: string, fix: PageFix): Promise<string[]> {
  const { shotsDirectory, shoot, launchChromium } = await import('./craft-run.js');
  const before = join(shotsDirectory(root), `${key}-before.png`), after = join(shotsDirectory(root), `${key}-after.png`);
  const had = await readFile(before).then(() => true, () => false);
  if (!fix.url || !fix.path) return had ? [`Before: ${before}`] : [];
  try {
    const browser = await launchChromium();
    try {
      // the width the before picture was taken at: a gap that closes only on a phone is pictured on a phone
      // the page check's own windows (craft-run.ts WINDOWS): a phone 390×844 or 412×915, a large screen 1920×1080
      const tall: Record<number, number> = { 390: 844, 412: 915, 1920: 1080 };
      const page = await browser.newPage({ viewport: fix.width ? { width: fix.width, height: tall[fix.width] ?? 900 } : { width: 1280, height: 800 } });
      // the page as the fix left it: loaded again until the written classes are on the element and each has CSS. One
      // load 800 ms after the write came back before the dev server had built the new class's CSS, so the after
      // picture looked like the before (0.12.0-rc.2 review, a hanging quote)
      const words = (text: string) => text.split(/\s+/).filter(Boolean);
      const added = words(fix.to).filter(name => !words(fix.from).includes(name)), removed = words(fix.from).filter(name => !words(fix.to).includes(name));
      const { pathSelector } = await import('./craft-run.js');
      for (let tries = 0; tries < 4; tries++) {
        await new Promise(done => setTimeout(done, tries ? 1200 : 800));
        await page.goto(fix.url, { waitUntil: 'load', timeout: 20000 });
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
        const state = await page.locator(pathSelector(fix.path)).first().evaluate((el, [added, removed]) => {
          // the class may be written on another element (a tooltip's fix, said on its trigger): any element carrying it
          const carrier = (name: string) => el.classList.contains(name) ? el : document.querySelector(`.${CSS.escape(name)}`);
          if (added.length && !added.some(carrier)) return 'none';
          if (removed.some(name => el.classList.contains(name) && added.every(add => el.classList.contains(add)))) return 'waiting';
          const read = (cls: string, under: Element) => {
            const probe = document.createElement(el.tagName); probe.className = cls; probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
            under.append(probe); const style = getComputedStyle(probe); let all = ''; for (let i = 0; i < style.length; i++) all += style.getPropertyValue(style[i]!) + ';'; probe.remove();
            return all;
          };
          return added.every(name => {
            const at = carrier(name);
            if (!at) return false;
            // a variant (hover:, md:, [&>svg]:) shows only in its state, width or child, so only its presence is checked;
            // a colon inside brackets is an arbitrary property ([scrollbar-gutter:stable]), whose CSS is checked
            if (name.replace(/\[[^\]]*\]/g, '').includes(':')) return true;
            // a class has CSS when an element carrying it computes differently from one without, in the same parent
            const under = at.parentElement ?? document.body;
            return read(name, under) !== read('', under);
          }) ? 'ready' : 'waiting';
        }, [added, removed] as const, { timeout: 2000 }).catch(() => 'waiting');
        // ready; or a fix that writes no class on the page (CSS in a styled block), seen after one reload more
        if (state === 'ready' || state === 'none' && tries > 0) break;
      }
      await shoot(page, fix.path, after);
    } finally { await browser.close(); }
    // the same picture twice proves nothing: said, in the output and beside the picture (MetalUI 0.12.0-rc.6 review: a
    // caps fix on a font whose hyphen already sat centred, shown as before and after of no change)
    if (had && await same(before, after)) {
      const note = `No visible change${fix.width ? ` at ${fix.width}px` : ''}: the after picture is the same as the before.`;
      await writeFile(after.replace(/\.png$/, '.txt'), `${note}\n`).catch(() => {});
      return [`Before: ${before}`, `After:  ${after}`, note];
    }
    return [...had ? [`Before: ${before}`] : [], `After:  ${after}`];
  } catch (error) {
    return [...had ? [`Before: ${before}`] : [], `No after picture: ${String((error as Error).message ?? error).split('\n')[0]}`];
  }
}

// the families of checks that read the running page: their keys name a page finding, not a group of the static check
const pageRule = /^(?:craft|a11y|tells|html|experience|components|forms|focus|security|react)\/[\w-]+:/;
export async function applyGroup(command: ApplyCommand): Promise<string> {
  if (isPageKey(command.key)) return applyPageFix(command);
  // a page finding's own key (from check --page --json) names its saved fix as well as p… does
  if (pageRule.test(command.key)) {
    let kept: Record<string, PageFix> = {};
    try { kept = JSON.parse(await readFile(pageFixesFile(command.root), 'utf8')) as Record<string, PageFix>; } catch { /* no page check yet */ }
    const saved = Object.entries(kept).find(([, fix]) => fix.finding === command.key);
    if (saved) return applyPageFix({ ...command, key: saved[0] });
    throw new UsageError(`${command.key} is a page finding with no edit saved for it. When plumber can write a page fix, the page check prints it as "Apply: plumber fix p…" (fixKey in --json); this one is advice only, or its page wasn't read by the last page check.\n  → plumber check --page --agent`, 'not-found');
  }
  const { root, config, key, token } = command;
  // the pages the last page check read: their dev server may be running plumber already
  let pages: string[] = [];
  try { pages = Object.values(JSON.parse(await readFile(pageFixesFile(root), 'utf8')) as Record<string, PageFix>).flatMap(f => f.url ? [f.url] : []); } catch { /* no page check yet */ }
  const session = await fixSession(root, config, pages);
  try {
    // a long key (a hash) is printed short; any unique start of one names it
    const named = (report: Report) => report.findings.filter(f => f.key === key || /^[0-9a-f]{64}$/.test(f.key) && key.length >= 8 && f.key.startsWith(key));
    // `check --agent` lists each copied value on its own key, `check` folds them into one group: either names a fix
    let report = await session.report({ verbose: true }) as Report;
    if (!named(report).length) report = await session.report({}) as Report;
    const matches = named(report);
    if (matches.length > 1) throw new UsageError(`More than one problem group starts with ${key}; use more of its key.`);
    const finding = matches[0];
    if (!finding) throw new UsageError(`No problem group is called ${JSON.stringify(key)} now. It may be fixed already.\n  → plumber check --agent`, 'not-found');
    const decided = (site: Finding['sites'][number]) => site.inScope !== false && (!site.ledger || site.ledger.status === 'new' || site.ledger.status === 'debt');
    const sites = command.debt ? finding.sites.filter(decided) : newSites(finding);
    if (!sites.length) throw new UsageError(finding.sites.some(decided)
      ? `Every place of ${key} is recorded debt. Add --debt to pay it down: plumber fix ${quote(key)} --debt`
      : `${key} has no places left to write.`);
    // a token group offers its choices; a "matches a token" group carries each place's own token on its edits
    const choices = [...new Set([...editChoices(finding).map(d => d.name), ...(finding.edits ?? []).map(edit => edit.token)])];
    if (!choices.length) throw new UsageError(`${key} has no token close enough to write. A person has to decide it; tell them the places and the value you wanted.`);
    if (token !== undefined && !choices.includes(token)) throw new UsageError(`${token} isn't one of the choices for ${key}: ${choices.join(', ')}.\n  → plumber fix ${quote(key)} --token=${choices[0]}`);
    // one colour chosen for a dead class is chosen for its variants too: `text-white` → `text-on-accent` also writes
    // `hover:text-white`, `text-white/80` and `text-white!`, where each is offered. A video player's controls were about
    // 12 commands with the same choice in each (0.12.0-rc.1 review). Another utility on the same colour (`bg-white`)
    // can play another part (a card's background), so it is never written along: it is named with its own command.
    const jobs: { finding: Finding; sites: Finding['sites']; token: string | undefined }[] = [{ finding, sites, token }];
    // other utilities, one command each: its own fix carries that utility's variants and opacities along
    const alsoFits = new Map<string, { key: string; token: string; places: number; plain: boolean }>();
    const swap = token !== undefined && finding.rule === 'existence/dead-class' ? colourSwap(finding.declaration.value, token) : undefined;
    if (swap) for (const other of report.findings) {
      if (other === finding || other.rule !== 'existence/dead-class') continue;
      const to = swapColour(other.declaration.value, swap);
      if (!to) continue;
      const offered = [...editChoices(other).map(d => d.name), ...(other.edits ?? []).map(edit => edit.token)];
      const otherSites = command.debt ? other.sites.filter(decided) : newSites(other);
      if (!otherSites.length) continue;
      if (to.sameUtility) { if (offered.includes(to.name)) jobs.push({ finding: other, sites: otherSites, token: to.name }); continue; }
      // another utility plays its own part: its own first choice names the command, not this one's colour carried
      // over (a dead `to-black/60` scrim is offered `to-scrim/60`, not the `to-fg/60` that `text-black` → `text-fg` implies)
      const own = offered[0];
      if (!own) continue;
      // the plainest class of the utility names the command (`bg-white` before `hover:bg-white/30`)
      const plain = !/[:/!]/.test(other.declaration.value), was = alsoFits.get(to.utility);
      if (!was || plain && !was.plain) alsoFits.set(to.utility, { key: other.key, token: own, places: (was?.places ?? 0) + otherSites.length, plain });
      else was.places += otherSites.length;
    }
    // the file and lines each place is written at: the literal, when the class is read through a variable
    const byFile = new Map<string, Set<number>>();
    for (const job of jobs) for (const site of job.sites) { const at = site.defined ?? site; byFile.set(at.file, (byFile.get(at.file) ?? new Set()).add(at.line)); }
    const label = token ?? 'the token that keeps each value';
    const kept: Kept = { id: randomBytes(4).toString('hex'), at: new Date().toISOString(), label: `${label} for “${finding.title || key}”`, files: [] };
    const lines: string[] = [], skipped: string[] = [], asks = new Map<string, string>(), byHand = new Set<string>();
    const said = (edit: { was?: string; becomes?: string; token: string }) => edit.was === undefined || edit.becomes === undefined ? edit.token
      : edit.was === edit.becomes ? `${edit.was} → ${edit.token} (the same value)` : `${edit.was} → ${edit.token}, which is ${edit.becomes}`;
    let applied = 0;
    // A file that says it is generated is never written: the next generation would undo the fix, and the place to make
    // it is what generates the file. Every file is planned before any is written, and a write that fails puts back the
    // ones already written, so a fix that ends in an error leaves the project as it found it.
    const generated: string[] = []; const notEditable: string[] = [];
    const planned: { path: string; name: string; before: Awaited<ReturnType<typeof readSource>>; ids: string[]; written: string[] }[] = [];
    for (const [path, at] of byFile) {
      const name = relative(root, path).replaceAll('\\', '/');
      const by = generatedBy(path);
      if (by) { generated.push(`  ${name}:${by.line}  ${by.text}`); continue; }
      const before = await readSource(root, path);
      const ids = new Map<string, { start: number; end: number }>();
      const written: string[] = [];
      let refused = '';
      for (const line of at) {
        // a file the writer never edits (config, a stylesheet that defines the theme, a file outside the project) is
        // said and passed over; the other files of the group are still written
        const found = await session.edits(path, line).catch((error: Error) => {
          if (/^Apply (cannot edit|requires a tracked)/.test(error.message ?? '')) { refused = error.message.replace(/^Apply /, ''); return undefined; }
          throw error;
        });
        if (!found) break;
        if (found.hash !== before.hash) throw new UsageError(staleFile);
        for (const job of jobs) {
          // the session may group copies of a value under one key: an edit is this finding's when it is at one of its places
          const here = (edit: { rule: string; line: number; column: number }) => edit.rule === job.finding.rule && job.sites.some(site => { const at = site.defined ?? site; return at.file === path && at.line === edit.line && at.column === edit.column; });
          const all = found.edits.filter(edit => edit.findingKey === job.finding.key || here(edit));
          // an expression the value was read out of is edited by hand: a token would replace every branch of it
          for (const edit of all.filter(edit => edit.expression)) byHand.add(`  ${name}:${line}  ${edit.was ?? ''} is read out of an expression; edit it by hand`);
          const mine = all.filter(edit => !edit.expression);
          // a person's pick is written as picked; with no pick, only what keeps the page as it is
          const take = job.token !== undefined ? mine.filter(edit => edit.token === job.token) : mine.filter(edit => edit.keeps);
          for (const edit of take) if (![...ids.values()].some(e => e.start < edit.end && edit.start < e.end)) { ids.set(edit.id, edit); written.push(`  ${name}:${line}  ${job === jobs[0] ? said(edit) : `${job.finding.declaration.value} → ${edit.token}`}`); }
          if (job.token === undefined && !take.length) {
            const open = mine.filter(edit => !edit.keeps), same = open.filter(edit => edit.was !== undefined && edit.was === edit.becomes);
            for (const edit of open) asks.set(`${name}:${line}\0${edit.token}`, `  ${name}:${line}  ${said(edit)}${same.length > 1 && same.includes(edit) ? ': one of several tokens with this value' : ''}`);
          }
        }
      }
      if (refused) { notEditable.push(`  ${name}  ${refused.replace(/\.$/, '')}`); continue; }
      if (!ids.size) { if (token !== undefined) skipped.push(name); continue; }
      planned.push({ path, name, before, ids: [...ids.keys()], written });
    }
    const touched: typeof planned = [];
    try {
      for (const plan of planned) {
        touched.push(plan);
        const result = await session.apply({ file: plan.path, hash: plan.before.hash, edits: plan.ids.map(id => ({ id })) });
        kept.files.push({ file: plan.name, before: plan.before.text, hashAfter: result.hash });
        applied += plan.ids.length;
        lines.push(...plan.written);
      }
    } catch (error) {
      const back: string[] = [], left: string[] = [];
      for (const plan of touched.toReversed()) {
        try {
          const now = await readSource(root, plan.path);
          if (now.text === plan.before.text) continue;
          await writeSource(root, plan.path, { expectHash: now.hash, expectIdentity: now.identity, next: plan.before.text });
          back.push(plan.name);
        } catch { left.push(plan.name); }
      }
      const said = [back.length ? `Put back as it was: ${back.join(', ')}.` : '', left.length ? `Could not put back, check by hand: ${left.join(', ')}.` : ''].filter(Boolean).join(' ');
      const message = `${String((error as Error).message ?? error).replace(/[.\s]*$/, '.')}${said ? `\n${said}` : ''}`;
      throw error instanceof UsageError ? new UsageError(message, (error as UsageError & { code?: string }).code) : new Error(message, { cause: error });
    }
    const refusedFiles = notEditable.length ? ['Not written: React Plumber does not edit these files. Change them by hand if they need it:', ...notEditable] : [];
    const fromGenerator = generated.length ? ['Not written: generated files. Fix these in what generates them; an edit here is lost the next time they are made:', ...generated] : [];
    // written by itself only when the page keeps its look: one token holds the value in every theme, or a class was misspelt
    const asking = asks.size ? [`Not written: each of these changes the page or needs a choice between tokens. Pick with --token=<name> only if a person chose it:`, ...asks.values()] : [];
    const hand = byHand.size ? ['Not written, and not offered:', ...byHand] : [];
    if (!applied && (generated.length || notEditable.length) && !asks.size && !byHand.size) throw new UsageError([...fromGenerator, ...refusedFiles].join('\n'));
    if (!applied && asks.size) throw new UsageError([...asking, ...hand, ...fromGenerator, ...refusedFiles].join('\n') + `\n  → plumber fix ${quote(key)}${command.debt ? ' --debt' : ''} --token=${choices[0]}`);
    if (!applied && byHand.size) throw new UsageError(hand.join('\n'));
    if (!applied) throw new UsageError(`None of the places of ${key} can be rewritten automatically. Change them by hand (plumber check --agent shows each one).`);
    await keep(root, [...await history(root), kept]);
    // the command's list counted uses (each element the class reaches); the edits are the strings written, so say both
    const uses = jobs.reduce((sum, job) => sum + job.sites.length, 0);
    // only when every place was written: then fewer strings means strings shared, not places left out
    const shared = uses > applied && !generated.length && !notEditable.length && !skipped.length && !asks.size && !byHand.size;
    return [`Applied ${token ?? (finding.rule.startsWith('existence/') ? 'the class that was meant' : 'the token that holds each value')} for “${finding.title || key}” in ${shared ? `${uses} places, written in ${applied} class strings` : applied === 1 ? '1 place' : `${applied} places`}:`, ...lines,
      ...asking, ...hand, ...fromGenerator, ...refusedFiles,
      ...alsoFits.size ? ['The same colour is dead in other utilities. Each plays its own part; the token shown is the one plumber offers first there:',
        ...[...alsoFits.values()].map(fit => `  plumber fix ${quote(fit.key)}${command.debt ? ' --debt' : ''} --token=${fit.token}   ${fit.places === 1 ? '1 place' : `${fit.places} places`}`)] : [],
      ...skipped.length ? [`Not written (change these by hand): ${skipped.join(', ')}`] : [],
      `Undo: plumber fix --undo ${kept.id}`, 'Next: plumber check --changed --agent', ''].join('\n');
  } finally { await session.close(); }
}

// A dead class and the class chosen for it, read as one colour swapped for another: `text-white` and `text-on-accent`
// are `white` → `on-accent` under `text-`. Undefined when the two differ in more than the colour.
// Groups: 1 variants, 2 utility, 3 colour, 4 opacity, 5 Tailwind 4's trailing `!`. Sizes and named shadows share these
// prefixes (`text-base`, `shadow-sm`); they are never dead colours, and a swap only starts from a dead class.
const colourUtility = /^((?:[^\s:]+:)*!?-?)((?:bg|text|border(?:-[xytrblse])?|ring(?:-offset)?|inset-ring|outline|from|via|to|fill|stroke|decoration|divide|placeholder|caret|accent|shadow|inset-shadow)-)([a-z][\w-]*?)(\/[\w.[\]%-]+)?(!?)$/;
function colourSwap(dead: string, chosen: string): { utility: string; from: string; to: string } | undefined {
  const a = colourUtility.exec(dead), b = colourUtility.exec(chosen);
  if (!a || !b || a[1] !== b[1] || a[2] !== b[2] || (a[4] ?? '') !== (b[4] ?? '') || a[3] === b[3]) return undefined;
  return { utility: a[2]!, from: a[3]!, to: b[3]! };
}
/** The same swap on another dead class built on the dead colour (any variant or opacity), and whether it is the same
 *  utility (written along) or another (named with its own command); undefined when it isn't that colour. */
function swapColour(cls: string, swap: { utility: string; from: string; to: string }): { name: string; utility: string; sameUtility: boolean } | undefined {
  const m = colourUtility.exec(cls);
  return m && m[3] === swap.from ? { name: `${m[1]}${m[2]}${swap.to}${m[4] ?? ''}${m[5] ?? ''}`, utility: m[2]!, sameUtility: m[2] === swap.utility } : undefined;
}

/** Put back the files of one apply (the last one by default), each only if it still holds what the apply wrote. */
export async function undoApplied(root: string, id?: string): Promise<string> {
  const entries = await history(root);
  const entry = id === undefined ? entries.at(-1) : entries.find(e => e.id === id);
  if (!entry) throw new UsageError(id === undefined ? 'Nothing applied here to undo.' : `No apply called ${id}; only the last ${historyLimit} can be undone, each once.`, 'not-found');
  // every file is checked before any is written: an undo goes back whole or not at all
  const current = await Promise.all(entry.files.map(f => readSource(root, join(root, f.file))));
  const changed = entry.files.filter((f, i) => current[i]!.hash !== f.hashAfter).map(f => f.file);
  if (changed.length) throw new UsageError(`${changed.join(', ')} changed since this apply, so nothing was undone. Undo newer applies first, or edit it by hand.`, 'stale-file');
  for (const [i, f] of entry.files.entries()) await writeSource(root, join(root, f.file), { expectHash: current[i]!.hash, expectIdentity: current[i]!.identity, next: f.before });
  await keep(root, entries.filter(e => e !== entry));
  return `Undid ${entry.label} in ${entry.files.map(f => f.file).join(', ')}.\n`;
}

/** A key as the shell takes it: `'existence/dead-class:data-[state=open]:animate-in'`. */
export const quote = (full: string) => {
  const key = /^[0-9a-f]{64}$/.test(full) ? full.slice(0, 12) : full;
  return /^[\w./:-]+$/.test(key) ? key : `'${key.replaceAll("'", `'\\''`)}'`;
};
