import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PlumbConfig } from '../config.js';
import type { Decision, Declaration, JobConfidence, TokenJob } from '../report.js';
import { colourName, inUnit, layerName, PART, ARCHETYPE, propertyJob } from '../../overlay/src/token-jobs.js';
import { oklab } from '../rules/families.js';
import { matches } from './index.js';
import { cacheDirectory } from '../paths.js';

/**
 * Every token's job (docs/briefs/token-jobs.md §3): what was declared, what its name says, and what the code does with
 * it. A job is written on the decision only when it is known; an unknown token is left alone, so nothing downstream
 * ever acts on a guess. Counts confirm a name or overrule it; they never make a strong job on their own (§2.2).
 */

type Use = { jobs: Map<string, number>; files: Set<string>; places: number };
export interface TokenUsage { [name: string]: { jobs: Record<string, number>; files: string[] } }
export interface JobReading { known: number; unknown: string[]; notes: { name: string; message: string }[]; ms: number }

const judgedOrigins = new Set(['class', 'arbitrary', 'inline', 'stylesheet', 'apply']);

/** How the code uses each variable: the colour jobs of the places that read it, and the files they are in. */
export function tokenUsage(declarations: readonly Declaration[]): Map<string, Use> {
  const uses = new Map<string, Use>(), seen = new Set<string>();
  for (const declaration of declarations) {
    if (!judgedOrigins.has(declaration.origin) || declaration.sourceOrigin === 'framework') continue;
    const prop = declaration.prop;
    if (prop.startsWith('--') && !/^--tw-(?:inset-)?ring(?:-offset)?-color$/.test(prop)) continue;
    const names = new Set([...declaration.refs, ...declaration.decisionRefs ?? []]);
    if (!names.size) continue;
    const job = propertyJob(prop) ?? (/^(?:padding|margin|gap|row-gap|column-gap)/.test(prop) ? 'flow' : 'other');
    for (const name of names) {
      const place = `${name}\0${declaration.site.file}:${declaration.site.line}:${declaration.site.column}:${prop}`;
      if (seen.has(place)) continue;
      seen.add(place);
      const use = uses.get(name) ?? { jobs: new Map(), files: new Set(), places: 0 };
      use.jobs.set(job, (use.jobs.get(job) ?? 0) + 1); use.files.add(declaration.site.file); use.places++;
      uses.set(name, use);
    }
  }
  return uses;
}

const usagePath = (root: string) => join(cacheDirectory(root), 'token-usage.json');
function saveUsage(root: string, uses: Map<string, Use>): void {
  try {
    mkdirSync(cacheDirectory(root), { recursive: true });
    const data: TokenUsage = {};
    for (const [name, use] of uses) data[name] = { jobs: Object.fromEntries(use.jobs), files: [...use.files] };
    const path = usagePath(root), temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(data)); renameSync(temporary, path);
  } catch { /* a cache that can't be written only costs the next partial run its use counts */ }
}
function loadUsage(root: string): Map<string, Use> | undefined {
  try {
    const data = JSON.parse(readFileSync(usagePath(root), 'utf8')) as TokenUsage;
    return new Map(Object.entries(data).map(([name, use]) => [name, { jobs: new Map(Object.entries(use.jobs)), files: new Set(use.files), places: Object.values(use.jobs).reduce((a, b) => a + b, 0) }]));
  } catch { return undefined; }
}

const familyPrefix: Partial<Record<Decision['family'], string>> = { color: '--color-', spacing: '--spacing-', z: '--z-' };
/** The token's name after its family prefix, and after a prefix every token of the family shares (`mu-`, `pl-`). */
function shortNames(decisions: Decision[], family: Decision['family']): Map<Decision, string> {
  const prefix = familyPrefix[family]!;
  const raw = new Map(decisions.map(d => [d, (d.name.startsWith(prefix) ? d.name.slice(prefix.length) : d.name.slice(2)).toLowerCase()] as const));
  const firsts = new Map<string, number>();
  for (const short of raw.values()) { const first = /^([a-z]{1,3})-/.exec(short)?.[1]; if (first) firsts.set(first, (firsts.get(first) ?? 0) + 1); }
  const shared = [...firsts].find(([, n]) => n >= 3 && n >= raw.size * 0.6)?.[0];
  return new Map([...raw].map(([d, short]) => [d, shared && short.startsWith(`${shared}-`) ? short.slice(shared.length + 1) : short]));
}

function usageSignal(use: Use | undefined, jobsOf: (job: string) => boolean): { level: 'strong' | 'moderate' | 'weak' | 'mixed' | 'none'; top?: string; share: number } {
  if (!use) return { level: 'none', share: 0 };
  const counted = [...use.jobs].filter(([job]) => jobsOf(job));
  const total = counted.reduce((a, [, n]) => a + n, 0);
  if (!total) return { level: 'none', share: 0 };
  const [top, n] = counted.sort((a, b) => b[1] - a[1])[0]!;
  const share = n / total, files = use.files.size;
  if (total >= 5 && files >= 2 && share >= 0.9) return { level: 'strong', top, share };
  if (total >= 3 && files >= 2 && share >= 0.85) return { level: 'moderate', top, share };
  if (total >= 3 && share < 0.85) return { level: 'mixed', top, share };
  return { level: 'weak', top, share };
}

const jobWord: Record<string, string> = { text: 'words', fill: 'a fill', edge: 'an edge', any: 'any colour' };
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Variables named after a component or a group, from the last analysis (see classifyDecisions). */
export let ownedVariables = new Set<string>();
export function classifyDecisions(root: string, decisions: readonly Decision[], declarations: readonly Declaration[], config: PlumbConfig, wholeProject: boolean, sourceFiles: Iterable<string> = []): JobReading {
  const start = performance.now();
  for (const d of decisions) { delete d.job; delete d.role; delete d.pair; delete d.scope; delete d.layer; delete d.namedFor; delete d.sharedWith; }
  let uses = wholeProject ? tokenUsage(declarations) : undefined;
  if (uses) saveUsage(root, uses); else uses = loadUsage(root) ?? new Map();
  const files = new Set(declarations.map(d => d.site.file));
  // what the theme says about a token in a comment on its line wins over its name and use, as the config does; the
  // config wins over both (a system plumber writes arrives with every job declared this way)
  const said = commentDeclarations(decisions);
  const declared = { jobs: { ...said.jobs, ...config.tokens?.jobs }, pairs: { ...said.pairs, ...config.tokens?.pairs }, private: { ...said.private, ...config.tokens?.private } };
  // where a declaration came from, in the words a person reads
  const inConfig = (table: Record<string, unknown> | undefined, name: string) => Object.keys(table ?? {}).some(pattern => matches(name, pattern));
  const whereSaid = (table: Record<string, unknown> | undefined, name: string) => inConfig(table, name) ? 'in the config' : 'in a comment beside it in the theme';
  const declaredJobs = (name: string) => { for (const [pattern, jobs] of Object.entries(declared.jobs ?? {})) if (matches(name, pattern)) return Array.isArray(jobs) ? jobs : [jobs]; };
  const notes: JobReading['notes'] = [];
  const project = decisions.filter(d => d.origin !== 'framework');

  // ── colour ────────────────────────────────────────────────────────────────────────────────
  const colours = project.filter(d => d.family === 'color');
  const shorts = shortNames(colours, 'color'), all = new Set(shorts.values());
  const byShort = new Map([...shorts].map(([d, short]) => [short, d] as const));
  const colourJob = (job: string) => job === 'text' || job === 'fill' || job === 'edge';
  for (const d of colours) {
    const short = shorts.get(d)!, name = colourName(short, all), use = uses.get(d.name) ?? (d.refs.map(ref => /^var\((--[\w-]+)\)$/.exec(ref)?.[1]).filter(Boolean).map(ref => uses!.get(ref!)).find(Boolean));
    const signal = usageSignal(use, colourJob);
    const said = use ? `used for ${[...use.jobs].filter(([job]) => colourJob(job)).sort((a, b) => b[1] - a[1]).map(([job, n]) => `${jobWord[job]} in ${plural(n, 'place')}`).join(', ') || 'nothing it paints'}` : 'not used yet';
    const fromConfig = declaredJobs(d.name);
    let job: TokenJob | undefined;
    if (fromConfig) job = { jobs: fromConfig, confidence: 'declared', why: `declared ${whereSaid(config.tokens?.jobs, d.name)}` };
    // shadcn's `input` is a field's border and, in dark mode, its fill (`dark:bg-input/30`)
    else if (short === 'input' && all.has('ring') && all.has('border')) job = { jobs: ['edge', 'fill'], confidence: 'strong', why: `shadcn's field colour: its border and its fill; ${said}` };
    else if (name.strength === 'strong') {
      const contradicted = signal.level === 'strong' && signal.top && !name.jobs.includes(signal.top as never) && !name.jobs.includes('any');
      if (contradicted) notes.push({ name: d.name, message: `\`${d.name}\` is named as ${name.jobs.map(j => jobWord[j]).join(' or ')}, but ${Math.round(signal.share * 100)}% of its uses are ${jobWord[signal.top!]}. Plumber won't judge its uses until its job is clear: name it in the config's tokens.jobs.` });
      else job = { jobs: [...name.jobs], confidence: 'strong', why: `${name.why}; ${said}` };
    } else if (name.strength === 'moderate') {
      if ((signal.level === 'strong' || signal.level === 'moderate') && signal.top && !name.jobs.includes('any')) {
        const agrees = name.jobs.includes(signal.top as never);
        job = { jobs: [signal.top], confidence: signal.level === 'strong' || agrees ? 'strong' : 'weak', why: `${agrees ? name.why : 'its use'}; ${said}`, ...(agrees ? {} : { byName: name.why }) };
      } else if (signal.level === 'mixed' && !name.jobs.includes('any')) job = undefined;
      else job = { jobs: [...name.jobs], confidence: name.pairOf ? 'strong' : 'weak', why: `${name.why}; ${said}` };
    } else if (signal.level === 'strong' && signal.top) job = { jobs: [signal.top], confidence: 'weak', why: said };
    // a token several jobs use on purpose: crafting-ui's `fg` paints words, edges and marks. Only a text or fill colour
    // widens this way, and never into words: a border colour on words or the brand's words as a fill are the very
    // mistakes the checks look for, so their counts can't make them right
    if (job && job.confidence !== 'declared' && !job.jobs.includes('any') && use && !/^(?:on-accent|line|line-strong|ring|scrim)$/.test(name.role ?? '')) {
      const total = [...use.jobs].filter(([j]) => colourJob(j)).reduce((a, [, n]) => a + n, 0);
      for (const [j, n] of use.jobs) if ((j === 'edge' || j === 'fill') && !job.jobs.includes(j) && n >= 3 && n >= total * 0.1) job.jobs.push(j);
    }
    if (job) d.job = job;
    if (name.role) d.role = name.role;
  }
  // pairs: a fill and the words written on it
  const ground = colours.find(d => d.role === 'ground') ?? colours.find(d => d.role === 'surface');
  const groundLab = ground ? oklab(ground.resolved ?? ground.value) : undefined;
  const exclusivity = (fill: Decision): 'strict' | 'default' => {
    const lab = oklab(fill.resolved ?? fill.value);
    if (!lab) return 'default';
    const chroma = Math.hypot(lab[1], lab[2]);
    if (lab[3] < 0.7) return 'default';
    return chroma > 0.06 || Math.abs(lab[0] - (groundLab?.[0] ?? 0.97)) > 0.4 ? 'strict' : 'default';
  };
  const link = (fill: Decision, words: Decision, confidence: JobConfidence, why: string) => {
    const kind = exclusivity(fill);
    fill.pair = { target: words.name, direction: 'background-of', exclusivity: kind, confidence, why };
    words.pair = { target: fill.name, direction: 'foreground-of', exclusivity: kind, confidence, why };
  };
  for (const [fillName, wordsName] of Object.entries(declared.pairs ?? {})) {
    const fill = colours.find(d => d.name === fillName), words = colours.find(d => d.name === wordsName);
    if (fill && words) link(fill, words, 'declared', `declared ${config.tokens?.pairs?.[fillName] ? 'in the config' : 'in a comment beside it in the theme'}`);
  }
  for (const d of colours) {
    if (d.pair || d.job?.confidence === 'declared' && !d.job.jobs.includes('text')) continue;
    const name = colourName(shorts.get(d)!, all);
    if (!name.pairOf || name.stem) continue;
    const fill = byShort.get(name.pairOf);
    if (fill && !fill.pair) link(fill, d, 'strong', `\`${d.name}\` is named as the words on \`${fill.name}\``);
  }

  // ── spacing and z: layers and private parts ──────────────────────────────────────────────
  for (const family of ['spacing', 'z'] as const) {
    const tokens = project.filter(d => d.family === family);
    const names = shortNames(tokens, family);
    for (const d of tokens) {
      const reading = layerName(family, names.get(d)!);
      const fromConfig = declaredJobs(d.name)?.find(j => j === 'scale' || j === 'layout' || j === 'component');
      let layer = (fromConfig as Decision['layer']) ?? reading.layer;
      // a page measure is large: a 12px token named after the toolbar is the toolbar's padding, whatever its name says
      const size = /^([\d.]+)(px|rem)$/.exec((d.resolved ?? d.value).trim());
      if (!fromConfig && layer === 'layout' && size && Number(size[1]) * (size[2] === 'rem' ? 16 : 1) < 32) layer = undefined;
      if (layer) d.layer = layer;
      if (family === 'spacing' && !layer) {
        const px = /^([\d.]+)(px|rem)$/.exec((d.resolved ?? d.value).trim());
        if (px && Number(px[1]) * (px[2] === 'rem' ? 16 : 1) > 128) d.layer = 'layout';
      }
    }
  }

  // ── private tokens: named after one component and read only there ───────────────────────
  const units = new Set<string>();
  // a component is a script (`Button.tsx`, `button/index.tsx`), whether or not it writes a style itself (a `Card.tsx`
  // styled from `Card.css`): a stylesheet's name or folder names no component, and neither does a folder or file that
  // only groups code (`vendor/theme.css` made `--vendor-well` a component's private value, judged nowhere; neon, turn 21)
  const GROUPING = /^(?:src|app|pages|routes|styles|css|theme|tokens|vendor|lib|utils|shared|common|components|ui|features|sections|index)$/;
  for (const file of new Set([...files, ...sourceFiles])) if (/\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/i.test(file)) {
    const parts = file.split(/[\\/]/), stem = (parts.at(-1) ?? '').replace(/\..*$/, '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    const folder = (parts.at(-2) ?? '').toLowerCase();
    for (const name of [stem.split('-')[0]!, stem, stem.replace(/-/g, ''), folder, folder.replace(/-/g, '')]) if (name && !GROUPING.test(name)) units.add(name);
  }
  const kinds = /^(?:color|spacing|radius|shadow|text|font|leading|tracking|ease|easing|duration|dur|motion|anim|transition|curve|z|mu|r|type|spring|blur|container|inset|drop|animate|perspective|aspect|breakpoint)$/;
  // named after a component: two words or more, the first a component's name (`cue-chip-ink` is Cue's; a bare
  // `--color-surface` is everyone's, even in an app with a Surface component). A word later on is a part or a
  // property: crafting-ui has a Weight component that took every `--text-*--font-weight` (0.12 rc.4). A Tailwind
  // companion (`--x--y`) is its step's, never a component's
  const ownerOf = new Map<Decision, string>();
  // the namespace words lead the name (`--color-`, `--mu-r-`); later on they are the name's own words (`drop-zone`)
  const saidOf = (d: Decision) => { const w = d.name.slice(2).toLowerCase().split('-').filter(Boolean); while (w.length && kinds.test(w[0]!)) w.shift(); return w; };
  // A group: a leading word (or two) that three or more tokens share and that names no job, step or hue
  // (MetalUI's `--mu-presence-*`, `--mu-file-card-*`, `--mu-cue-*`): it is a component's or a feature's, even with no
  // folder of its own. Type roles and motion are left out: `title-large`, `title-small` are a scale's names
  const HUE = /^(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|grey|zinc|neutral|stone|black|white|ink|brand|base|mono)$/;
  const leads = new Map<string, Set<string>>();
  const groupable = (d: Decision) => d.family !== 'type' && !/^--.+--/.test(d.name);
  // members are counted across every variable the project declares: a group's siblings often live outside the theme
  const declaredNames = new Set([...project.map(d => d.name), ...declarations.filter(x => x.prop.startsWith('--') && x.sourceOrigin !== 'framework').map(x => x.prop)]);
  for (const name of declaredNames) {
    if (/^--.+--/.test(name)) continue;
    const said = saidOf({ name } as Decision);
    if (said.length < 2) continue;
    for (const span of [said.slice(0, 2).join('-'), said[0]!]) { let set = leads.get(span); if (!set) leads.set(span, set = new Set()); set.add(said.join('-')); }
  }
  const groupOf = (d: Decision): string | undefined => {
    if (!groupable(d)) return undefined;
    const said = saidOf(d);
    if (said.length < 3 && !(said.length === 2 && !/^\d/.test(said[1]!))) return undefined;
    for (const span of said.length >= 3 ? [said.slice(0, 2).join('-'), said[0]!] : [said[0]!]) {
      const first = span.split('-')[0]!;
      if (first.length < 3 || /^\d/.test(first) || HUE.test(first) || (leads.get(span)?.size ?? 0) < 3) continue;
      if (d.family === 'color' && colourName(first).strength !== 'none') continue;
      return span;
    }
    return undefined;
  };
  for (const d of project) {
    const said = saidOf(d);
    if (said.length < 2 || /^--.+--/.test(d.name)) continue;
    const spans = said.map((_, j) => said.slice(0, said.length - j).join('-'));
    // a part word (`spinner`, `chip`, `badge`) is also a component's name when it leads the token's name and a file
    // is named so: `--mu-r-spinner-self-turn` is Spinner's
    const owner = spans.find(span => span.length >= 3 && units.has(span) && span !== said.join('-')) ?? groupOf(d);
    if (owner) ownerOf.set(d, owner);
  }
  // every variable the project declares that is named after a component or a group (`--mu-toolbar-led-inset`): its
  // own value, judged where it is used, not held to the shared scale where it is defined
  ownedVariables = new Set([...declaredNames].filter(name => {
    const said = saidOf({ name } as Decision);
    if (said.length < 2 || /^--.+--/.test(name)) return false;
    const spans = said.map((_, j) => said.slice(0, said.length - j).join('-'));
    return !!spans.find(span => span.length >= 3 && units.has(span) && span !== said.join('-')) || !!groupOf({ name, family: 'spacing' } as Decision);
  }));
  // A file that reads many components' tokens (a generated token index, a specimen page) is no reader of any one of
  // them: it would make every token look shared
  const ownersRead = new Map<string, Set<string>>();
  for (const [d, owner] of ownerOf) for (const f of uses.get(d.name)?.files ?? []) if (!inUnit(f, owner)) {
    let set = ownersRead.get(f); if (!set) ownersRead.set(f, set = new Set()); set.add(owner);
  }
  const hub = (f: string) => (ownersRead.get(f)?.size ?? 0) >= 4;
  for (const [d, owner] of ownerOf) {
    // read by other components' files: shared among them, still no one else's answer (Fan reads Icon Button's tool
    // tokens; crafting-ui's `--color-draw-line` is read in ten files). Stylesheets don't count: a theme aliases, and
    // generated utilities read, every token
    const readers = [...uses.get(d.name)?.files ?? []].filter(f => !/\.(?:css|scss|less|sass)$/.test(f) && !inUnit(f, owner) && !hub(f));
    d.namedFor = owner;
    if (readers.length) d.sharedWith = readers;
  }
  for (const d of project) {
    if (d.family === 'type' || d.family === 'motion') continue;
    for (const [pattern, owner] of Object.entries(declared.private ?? {})) if (matches(d.name, pattern)) { d.scope = { owner: owner.toLowerCase(), confidence: 'declared', why: `declared private ${whereSaid(config.tokens?.private, d.name)}` }; break; }
    if (d.scope) continue;
    const words = d.name.slice(2).toLowerCase().split('-').filter(Boolean);
    const use = uses.get(d.name);
    const readFiles = use ? [...use.files] : [];
    const hasPart = words.some(w => PART.test(w)) || d.layer === 'component';
    // the longest component name first: `link-card-chip-z` belongs to Link Card, not Link
    const owners = words.flatMap((_, i) => words.slice(i).map((__, j) => words.slice(i, words.length - j).join('-'))).sort((a, b) => b.split('-').length - a.split('-').length);
    for (const owner of owners) {
      if (owner.length < 3 || PART.test(owner) || !units.has(owner) || /^(?:color|spacing|radius|shadow|text|font|leading|tracking|ease|duration|z)$/.test(owner)) continue;
      // a bare archetype (`--color-card`, `--radius-card`) is everyone's: a theme's card colour isn't Card's private
      const bare = words.filter(w => !/^(?:color|spacing|radius|shadow|z)$/.test(w)).length === 1;
      if (bare && ARCHETYPE.test(owner)) continue;
      const inside = readFiles.filter(f => inUnit(f, owner)).length;
      if (!inside || !wholeProject && !use) continue;
      if (hasPart || inside === readFiles.length) {
        d.scope = { owner, confidence: 'strong', why: hasPart ? `named as a part of ${owner}, and read in its files` : `named after ${owner}, and read only in its files` };
        break;
      }
    }
  }
  const judged = project.filter(d => d.family === 'color');
  return { known: judged.filter(d => d.job).length, unknown: judged.filter(d => !d.job).map(d => d.name), notes, ms: performance.now() - start };
}

/**
 * Declarations written as a comment on a token's own line in the theme (docs/briefs/token-jobs.md §3.5):
 *   --color-line: oklch(0% 0 0 / 0.12); /* job: edge, fill *\/
 *   --color-accent: oklch(57% .2 28);   /* job: any; words: --color-on-accent *\/
 *   --color-on-accent: #fff;            /* job: text; on: --color-accent *\/
 *   --spacing-card-nudge: 15px;         /* private: card *\/
 */
export function commentDeclarations(decisions: readonly Decision[]): { jobs: Record<string, string[]>; pairs: Record<string, string>; private: Record<string, string> } {
  const out = { jobs: {} as Record<string, string[]>, pairs: {} as Record<string, string>, private: {} as Record<string, string> };
  const texts = new Map<string, string[] | null>();
  const lineOf = (file: string, line: number) => {
    if (!texts.has(file)) { try { texts.set(file, readFileSync(file, 'utf8').split('\n')); } catch { texts.set(file, null); } }
    return texts.get(file)?.[line - 1];
  };
  for (const d of decisions) {
    if (d.origin === 'framework' || !d.source?.file) continue;
    const line = lineOf(d.source.file, d.source.line);
    if (!line) continue;
    // the comment after this declaration's own `;` and before the next declaration on the line: never one inside the
    // value, never a neighbour's, never a longer name's (`--color-accent` inside `--color-accent-hover`)
    const at = new RegExp(`(?:^|[\\s;{])${d.name.replace(/[-]/g, '\\-')}\\s*:`).exec(line);
    if (!at) continue;
    let rest = line.slice(at.index + at[0].length);
    const end = rest.indexOf(';');
    rest = end < 0 ? '' : rest.slice(end + 1);
    const next = rest.search(/--[\w-]+\s*:/);
    if (next >= 0) rest = rest.slice(0, next);
    const comment = /\/\*([^*]*(?:\*(?!\/)[^*]*)*)\*\//.exec(rest)?.[1];
    if (!comment) continue;
    for (const part of comment.split(';')) {
      const m = /^\s*(job|jobs|words|on|private)\s*:\s*(.+?)\s*$/i.exec(part);
      if (!m) continue;
      const key = m[1]!.toLowerCase(), value = m[2]!;
      if (key === 'job' || key === 'jobs') {
        const jobs = value.split(/[\s,]+/).filter(j => ['text', 'fill', 'edge', 'any', 'scale', 'layout', 'component'].includes(j));
        if (jobs.length) out.jobs[d.name] = jobs;
      } else if (key === 'words' && /^--[\w-]+$/.test(value)) out.pairs[d.name] = value;
      else if (key === 'on' && /^--[\w-]+$/.test(value)) out.pairs[value] = d.name;
      else if (key === 'private' && /^[\w-]+$/.test(value)) out.private[d.name] = value.toLowerCase();
    }
  }
  return out;
}
