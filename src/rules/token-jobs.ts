import { readFileSync } from 'node:fs';
import type { Decision, Declaration, Finding, Site } from '../report.js';
import type { ClassSite } from '../collect/classes.js';
import { makeFinding } from '../messages.js';
import { inUnit } from '../../overlay/src/token-jobs.js';
import { oklab } from './families.js';
import { stateConditions, within } from './state-key.js';

/**
 * A token used for the wrong job (docs/briefs/token-jobs.md §4). Plumber speaks only when it is sure of both sides: the
 * token's job is declared or plainly named, and the place's job is proven by its property, its element and its state.
 * When either is a guess it stays silent: an agent obeys a wrong finding and breaks working UI.
 *
 * - `token-job/pair`: a fill and words that don't belong together on one element, in one state.
 * - `token-job/property`: a border colour on words, the brand's words as a fill, a page measure as padding.
 * - `token-job/private-scope`: one component's private token read outside it.
 */
type Facts = NonNullable<ClassSite['element']>;
const sure = (confidence: string | undefined) => confidence === 'declared' || confidence === 'strong';
const svgParts = /^(?:svg|path|circle|ellipse|g|line|polyline|polygon|rect|use|symbol|text|tspan|marker|mask|clipPath|defs|stop|linearGradient|radialGradient)$/;
const iconComponent = /(?:Icon|Glyph|Chevron|Arrow|Caret|Separator|Divider|Logo|Mark)$/;
const formControl = /^(?:input|textarea|select)$/;

const shortOf = (d: Decision) => d.name.replace(/^--(?:color|spacing|z)-/, '');
const classFor = (prefix: string, d: Decision) => `${prefix}-${shortOf(d)}`;
const variantsOf = (text: string) => { const at = text.includes('[') ? text.slice(0, text.indexOf('[')).lastIndexOf(':') : text.lastIndexOf(':'); return text.slice(0, at + 1); };

/** The part of a value that is a tint: `bg-primary/10` is `color-mix(in oklab, var(--color-primary) 10%, transparent)`. */
function tinted(declaration: Declaration, token: Decision): boolean {
  const mix = /color-mix\([^)]*?(\d+(?:\.\d+)?)%/.exec(declaration.value);
  if (mix && Number(mix[1]) < 70) return true;
  const lab = oklab(token.resolved ?? token.value);
  return !!lab && lab[3] < 0.7;
}

export function judgeTokenJobs(declarations: readonly Declaration[], decisions: readonly Decision[], contexts: ReadonlyMap<Declaration, string>, facts: ReadonlyMap<string, Facts>, beaten: ReadonlySet<string> = new Set()): Finding[] {
  const byVariable = new Map<string, Decision>();
  for (const d of decisions) {
    if (d.origin === 'framework' || !['color', 'spacing', 'z'].includes(d.family)) continue;
    byVariable.set(d.name, d);
    for (const ref of d.refs) { const name = /^var\((--[\w-]+)\)$/.exec(ref)?.[1]; if (name && !byVariable.has(name)) byVariable.set(name, d); }
  }
  const tokenOf = (declaration: Declaration, family: Decision['family']): Decision | undefined => {
    for (const name of [...declaration.decisionRefs ?? [], ...declaration.refs]) { const d = byVariable.get(name); if (d?.family === family) return d; }
  };
  const groups = new Map<string, { rule: string; family: string; title: string; because: string; action: string; choices: Decision[]; sites: Site[]; declarations: Declaration[] }>();
  const add = (key: string, rule: string, family: string, declaration: Declaration, text: { title: string; because: string; action: string; choices?: Decision[] }) => {
    const group = groups.get(key) ?? { rule, family, ...text, choices: text.choices ?? [], sites: [], declarations: [] };
    if (!group.sites.some(site => site.file === declaration.site.file && site.line === declaration.site.line && site.column === declaration.site.column)) { group.sites.push(declaration.site); group.declarations.push(declaration); }
    groups.set(key, group);
  };
  const choice = (d: Decision, prefix: string, prop: string): Decision => ({ ...d, use: { class: classFor(prefix, d), css: `${prop}: var(${d.name})` } });
  // uses only: a token defined from another (`--color-code-gutter: var(--ink-3)`) is the theme deciding, not a place using it
  const judged = declarations.filter(d => ['class', 'arbitrary', 'inline', 'stylesheet', 'apply'].includes(d.origin) && d.sourceOrigin !== 'framework' && !d.prop.startsWith('--'));
  // a component built from another (a date picker that renders Field) may use that component's own tokens
  const texts = new Map<string, string>();
  const imports = (file: string, owner: string) => {
    if (!texts.has(file)) { try { texts.set(file, readFileSync(file, 'utf8')); } catch { texts.set(file, ''); } }
    const pattern = new RegExp(`(?:from|import)\\s*\\(?\\s*['"][^'"]*(?:^|[/@-])${owner.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[/'"-]|\\.)`, 'i');
    return pattern.test(texts.get(file)!);
  };
  // one element (or one stylesheet rule): its declarations, by state
  const elementOf = (declaration: Declaration) => contexts.get(declaration) ?? (declaration.origin === 'stylesheet' || declaration.origin === 'apply' ? `${declaration.site.file}#${declaration.site.anchor ?? declaration.site.line}` : undefined);
  const elements = new Map<string, Declaration[]>();
  for (const declaration of judged) { const key = elementOf(declaration); if (key) elements.set(key, [...elements.get(key) ?? [], declaration]); }
  const colours = (d: Decision) => d.family === 'color';
  const textColours = decisions.filter(d => colours(d) && d.origin !== 'framework' && d.job?.jobs.includes('text') && !d.pair && sure(d.job.confidence) && d.role !== 'on-accent');

  // ── token-job/property ──────────────────────────────────────────────────────────────────────
  for (const declaration of judged) {
    const prop = declaration.prop, context = elementOf(declaration), fact = context ? facts.get(context) : undefined;
    const owner = declaration.owner, isElement = owner.kind === 'element';
    if (prop === 'color') {
      const token = tokenOf(declaration, 'color');
      if (!token || !sure(token.job?.confidence) || !(token.role === 'line' || token.role === 'line-strong' || token.role === 'ring' || token.role === 'scrim')) continue;
      if (token.job!.jobs.includes('text') || token.job!.jobs.includes('any')) continue;
      // an icon takes its stroke from `color` (currentColor), and a decorative mark hidden from assistive tech isn't words
      if (isElement && svgParts.test(owner.name) || !isElement && iconComponent.test(owner.name) || fact?.hidden || fact?.iconOnly) continue;
      const what = token.role === 'scrim' ? 'scrim colour' : 'border colour';
      add(`token-job/property:${token.name}:color`, 'token-job/property', 'color', declaration, {
        title: `\`${declaration.site.text}\` paints words with your ${what} (\`${token.name}\`)`,
        because: `\`${token.name}\` is for ${token.role === 'scrim' ? 'dimming what is behind an overlay' : 'lines and borders'} (${token.job!.why}). ${token.role === 'scrim' ? 'It' : 'A border colour'} is too faint to read as text, and it changes when the borders do.`,
        action: textColours.length ? `Use a text colour: ${textColours.slice(0, 3).map(d => `\`text-${shortOf(d)}\``).join(', ')}.` : 'Use a text colour from your theme.',
        choices: textColours.slice(0, 3).map(d => choice(d, 'text', 'color')),
      });
    } else if (prop === 'background-color' || prop === 'background') {
      const token = tokenOf(declaration, 'color');
      if (!token || token.role !== 'on-accent' || !token.pair || token.pair.direction !== 'foreground-of' || token.pair.exclusivity !== 'strict' || !sure(token.pair.confidence)) continue;
      if (tinted(declaration, token)) continue;
      // components stay silent: plumber can't see what they render (a switch thumb holding a check icon)
      const control = isElement && formControl.test(owner.name), stylesheet = declaration.origin === 'stylesheet' || declaration.origin === 'apply';
      const siblings = context ? elements.get(context) ?? [] : [];
      const state = stateConditions(declaration);
      const words = siblings.filter(d => d.prop === 'color' && within(stateConditions(d), state));
      // an inverted pill: the brand's words as the fill, the brand as the words
      if (words.some(d => tokenOf(d, 'color')?.name === token.pair!.target)) continue;
      if (!(control || isElement && fact && !fact.empty || stylesheet && words.length)) continue;
      const surfaces = decisions.filter(d => colours(d) && d.origin !== 'framework' && (d.role === 'surface' || d.role === 'ground') && sure(d.job?.confidence))
        .sort((a, b) => Number(a.role !== 'surface') - Number(b.role !== 'surface'));
      add(`token-job/property:${token.name}:background`, 'token-job/property', 'color', declaration, {
        title: `\`${declaration.site.text}\` fills a box with the colour meant for words on \`${token.pair.target}\``,
        because: `\`${token.name}\` is the colour of words written on \`${token.pair.target}\`. As a fill it won't follow your surfaces, and in a dark theme it may stay light.`,
        action: surfaces.length ? `Use a surface: ${surfaces.slice(0, 2).map(d => `\`bg-${shortOf(d)}\``).join(' or ')}.` : 'Use a surface colour from your theme.',
        choices: surfaces.slice(0, 2).map(d => choice(d, 'bg', 'background-color')),
      });
    } else if (/^(?:padding|margin)(?:-(?:inline|block))?$|^(?:gap|row-gap|column-gap)$/.test(prop)) {
      const token = tokenOf(declaration, 'spacing');
      if (!token || token.layer !== 'layout') continue;
      add(`token-job/property:${token.name}:${prop.startsWith('padding') ? 'padding' : prop.startsWith('margin') ? 'margin' : 'gap'}`, 'token-job/property', 'spacing', declaration, {
        title: `\`${declaration.site.text}\` uses a page measure (\`${token.name}\`, ${token.resolved ?? token.value}) as ${prop.includes('gap') ? 'a gap' : `${prop.split('-')[0]} on more than one side`}`,
        because: `\`${token.name}\` is the size of a part of the page, not a step between things. Spacing built from it changes whenever that part of the layout does.`,
        action: prop.includes('gap') ? 'Use a step from your spacing scale.' : `Use a step from your spacing scale, or set only the side that clears the ${shortOf(token)} (\`${prop.startsWith('padding') ? 'pl' : 'ml'}-(${token.name})\`).`,
      });
    }
  }

  // ── token-job/private-scope ─────────────────────────────────────────────────────────────────
  for (const declaration of judged) {
    for (const family of ['spacing', 'z', 'color'] as const) {
      const token = tokenOf(declaration, family);
      if (!token?.scope || !sure(token.scope.confidence) || inUnit(declaration.site.file, token.scope.owner)) continue;
      // the theme that defines it, and a component built from its owner, are not outside it
      if (declaration.site.file === token.source?.file || token.scope.confidence !== 'declared' && imports(declaration.site.file, token.scope.owner)) continue;
      // a rule named after its owner (`@utility mark-chip`, `.z-link-card-chip-z`) is the owner's own home, wherever it is written
      const owned = new RegExp(`(?:^|[^a-z0-9])${token.scope.owner.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[^a-z0-9]|$)`, 'i');
      if (declaration.origin === 'stylesheet' && owned.test(declaration.site.anchor ?? '')) continue;
      // a place that wears the owner's recipe (Field's ink, gap and height beside its caret) is one of the owner's family
      const element = elementOf(declaration), siblings = element ? elements.get(element) ?? [] : [];
      const recipe = siblings.filter(other => other !== declaration && [...other.decisionRefs ?? [], ...other.refs].some(ref => owned.test(ref.replace(/^--(?:mu-r-|color-|spacing-|radius-|z-)?/, ''))));
      if (recipe.length >= 2) continue;
      if (/(?:^|[\\/])(?:__tests__|stories|tests?)[\\/]|\.(?:test|spec|stories)\.[jt]sx?$/.test(declaration.site.file)) continue;
      const owner = token.scope.owner.replace(/^./, c => c.toUpperCase());
      add(`token-job/private-scope:${token.name}`, 'token-job/private-scope', family, declaration, {
        title: `\`${declaration.site.text}\` reads ${owner}'s private token \`${token.name}\``,
        because: `\`${token.name}\` (${token.resolved ?? token.value}) is ${token.scope.why}. Reading it elsewhere ties this place to ${owner}'s insides: when ${owner} changes, this changes too.`,
        action: family === 'spacing' ? 'Use a step from your spacing scale.' : family === 'z' ? 'Use a layer from your z-index scale.' : 'Use a colour from your theme.',
      });
      break;
    }
  }

  // ── token-job/pair ──────────────────────────────────────────────────────────────────────────
  for (const [, items] of elements) {
    // a utility a plain rule outside any layer beats never paints (cascade/utility-beaten): it pairs with nothing
    const paints = (d: Declaration) => !beaten.has(`${d.site.file}:${d.site.line}:${d.site.column}`);
    const fills = items.filter(d => (d.prop === 'background-color' || d.prop === 'background') && paints(d));
    const words = items.filter(d => d.prop === 'color' && paints(d));
    if (!fills.some(d => tokenOf(d, 'color')) || !words.some(d => tokenOf(d, 'color'))) continue;
    const states = new Map<string, string[]>();
    for (const d of [...fills, ...words]) { const s = stateConditions(d); states.set(s.join('\u0001'), s); }
    // what shows in a state: its own value, else the one from the nearest state it lies within (hover over rest)
    // and within one state, the last one written (`@apply text-muted-foreground; color: var(--ink)` shows --ink), token or not
    const shown = (list: Declaration[], state: string[]) => list.map((d, i) => [d, i] as const).filter(([d]) => within(stateConditions(d), state)).sort(([a, i], [b, j]) => stateConditions(b).length - stateConditions(a).length || j - i)[0]?.[0];
    for (const state of states.values()) {
      const fill = shown(fills, state), word = shown(words, state);
      if (!fill || !word || !tokenOf(fill, 'color') || !tokenOf(word, 'color')) continue;
      const own = stateConditions(fill).length === state.length || stateConditions(word).length === state.length;
      if (!own) continue;
      const F = tokenOf(fill, 'color')!, W = tokenOf(word, 'color')!;
      if (F === W || tinted(fill, F)) continue;
      if (W.role === 'line' || W.role === 'line-strong' || W.role === 'ring' || W.role === 'scrim') continue;
      let fire = false, expected: Decision | undefined;
      if (F.pair?.direction === 'background-of' && sure(F.pair.confidence)) {
        expected = byVariable.get(F.pair.target);
        if (W.name === F.pair.target || !expected) continue;
        if (F.pair.exclusivity === 'strict') fire = sure(W.job?.confidence) || W.role === 'on-accent';
        else fire = W.role === 'on-accent' && W.pair?.target !== F.name;
      } else if (F.job && sure(F.job.confidence) && F.job.jobs.includes('fill') && (F.role === 'surface' || F.role === 'ground' || F.role === 'sunken')) {
        // a plain surface: any words but another fill's
        fire = W.role === 'on-accent' && !!W.pair && W.pair.target !== F.name;
      }
      if (!fire) continue;
      const inherited = stateConditions(word).length < state.length, where = state.length ? ` ${describe(state)}` : '';
      const site = inherited ? fill : word;
      const fix = expected ? `${variantsOf(inherited ? fill.site.text : word.site.text)}${classFor('text', expected)}` : undefined;
      const plain = textColours.filter(d => d.name !== W.name).slice(0, 2);
      add(`token-job/pair:${F.name}:${W.name}${inherited ? `:${where.trim()}` : ''}`, 'token-job/pair', 'color', site, {
        title: inherited ? `\`${fill.site.text}\` keeps \`${word.site.text}\` for its words${where}` : `\`${word.site.text}\` doesn't go with \`${fill.site.text}\`${where}`,
        because: expected
          ? `Words on \`${F.name}\` use \`${expected.name}\`, so they stay readable in every theme${F.pair!.confidence === 'declared' ? ' (declared in your config)' : ''}. \`${W.name}\` is for ${W.pair ? `words on \`${W.pair.target}\`` : 'words on your page'}.`
          : `\`${W.name}\` is for words on \`${W.pair?.target}\`. On \`${F.name}\` it can lose its contrast, and in a dark theme it may vanish.`,
        action: inherited && fix ? `Add \`${fix}\`, so the words change with the fill.` : fix ? `Use \`${fix}\`.` : plain.length ? `Use a text colour: ${plain.map(d => `\`text-${shortOf(d)}\``).join(' or ')}.` : 'Use a text colour from your theme.',
        ...(!inherited && expected ? { choices: [choice(expected, 'text', 'color')] } : !expected && plain.length ? { choices: plain.map(d => choice(d, 'text', 'color')) } : {}),
      });
    }
  }

  return [...groups].map(([key, group]) => makeFinding({
    key, rule: group.rule, family: group.family, severity: 'error', sites: group.sites, declaration: group.declarations[0]!, occurrences: group.declarations, decisions: [],
    title: group.sites.length > 1 ? `${group.title} (${group.sites.length} places)` : group.title, because: group.because, action: group.action,
    ...(group.choices.length ? { choices: group.choices } : {}),
  })).sort((a, b) => a.key.localeCompare(b.key));
}

function describe(state: string[]): string {
  const words = state.map(part => {
    const [kind, ...rest] = part.split(':'); const text = rest.join(':');
    if (kind === 'pseudo') return `on ${text.replace(/^:+/, '').replace('-visible', '')}`;
    if (kind === 'branch') return `when ${text}`;
    if (kind === 'state') return `when ${text}`;
    if (kind === 'selector' && /dark/.test(text)) return 'in dark mode';
    if (kind === 'media' && /prefers-color-scheme:\s*dark/.test(text)) return 'in dark mode';
    return '';
  }).filter(Boolean);
  return [...new Set(words)].join(', ');
}
