import { componentConfigs } from '../presets/index.js';
import { profileProgress } from '../profile.js';
import { createHash } from 'node:crypto';
import { makeFinding } from '../messages.js';
import { basename, dirname, join, relative, sep } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { parseSync } from 'oxc-parser';
import type { PlumbConfig } from '../config.js';
import type { Declaration, Finding } from '../report.js';
import { familiesFor, isSpacing } from '../rules/families.js';
import { components as cssParts } from '../decisions/resolve.js';
import type { ComponentGraph, ComponentIdentity, ComponentMount } from './components.js';
import type { ClassRecipe } from '../collect/class-recipes.js';
import type { Condition } from '../report.js';

/** The lowered declarations of one class, as the Tailwind compiler produced them; the judge compares properties, not class names. */
export type LoweredProps = (token: string) => { prop: string; when: Condition[] }[];
const physical = (prop: string) => prop.replace(/-inline-start$/, '-left').replace(/-inline-end$/, '-right').replace(/-block-start$/, '-top').replace(/-block-end$/, '-bottom');
const attribute = /(?<!\\)\[\s*(data-[\w-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\]\s]+))?)\s*\]/g;
/** The conditions two classes must share to conflict: variants (hover:, md:, data-[state=open]:), never the class's own selector. */
function whenKey(when: Condition[]): string {
  const parts = when.flatMap(condition => condition.kind === 'selector' ? [...condition.text.matchAll(attribute)].map(match => `[${match[1]!.replace(/\s+/g, '')}]`) : ['media', 'pseudo', 'supports', 'container'].includes(condition.kind) ? [`${condition.kind}:${condition.text}`] : []);
  return [...new Set(parts)].sort().join('\0');
}
/** The recipe the call site selects: each axis as the caller's literal prop, else the component's default for it. */
function selectedRecipe(component: ComponentIdentity, selection: Record<string, string>, base: string[] | undefined): ClassRecipe | undefined {
  const recipes = component.recipes ?? [];
  // No variants: the component's own root classes are its one recipe (`cn("… w-72 …", className)`).
  if (!recipes.length) return base?.length ? { classes: base, variants: {}, signature: {}, default: true } : undefined;
  const defaults = recipes.find(recipe => recipe.default)?.variants ?? {};
  const wanted = { ...defaults, ...Object.fromEntries(Object.keys(defaults).flatMap(axis => axis in selection ? [[axis, selection[axis]!]] : [])) };
  return recipes.find(recipe => Object.entries(wanted).every(([axis, choice]) => recipe.variants[axis] === choice)) ?? recipes.find(recipe => recipe.default);
}
/** The recipe class whose lowered property the caller's declaration overrides, under the same variants, or undefined. */
function variantConflict(declaration: Declaration, recipe: ClassRecipe, propsOf: LoweredProps): { token: string; axis: string | null } | undefined {
  const key = whenKey(declaration.when), prop = physical(declaration.prop);
  for (const token of recipe.classes) {
    for (const lowered of propsOf(token)) {
      const expanded = properties({ ...declaration, prop: lowered.prop, value: '0', when: lowered.when }).map(item => physical(item.prop));
      if (!expanded.includes(prop) || whenKey(lowered.when) !== key) continue;
      const axis = Object.entries(recipe.signature).find(([, classes]) => classes.includes(token))?.[0] ?? null;
      return { token, axis };
    }
  }
  return undefined;
}

export interface OwnershipCoverage {
  callerDeclarations: number;
  findings: number;
  heuristicFindings: number;
  /** overrides left alone because the design system's own components set that slot from three or more files */
  openSlots?: number;
  byFamily: Record<string, { total: number; allowed: number; findings: number }>;
}
const defaults = ['paint', 'type', 'radius', 'elevation', 'padding'];
export function ownershipFamily(prop: string): string {
  if (/^padding(?:-|$)/.test(prop)) return 'padding';
  if (prop === 'box-shadow') return 'elevation';
  if (/^border(?:-(?:top|bottom)-(?:left|right)|-(?:start|end)-(?:start|end))?-radius$/.test(prop)) return 'radius';
  if (/^(?:font|font-size|font-weight|font-family|line-height|letter-spacing)$/.test(prop)) return 'type';
  if (/^(?:color|background(?:-color|-image)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|text-decoration(?:-color)?|fill|stroke|caret-color|accent-color|column-rule(?:-color)?|text-shadow)$/.test(prop)) return 'paint';
  if (/^margin(?:-|$)/.test(prop)) return 'margin';
  if (/^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|aspect-ratio)$/.test(prop)) return 'size';
  if (/^(?:flex(?:-.+)?|grid(?:-.+)?|gap|row-gap|column-gap|order|align-.+|justify-.+|place-.+)$/.test(prop)) return 'layout';
  if (/^(?:position|inset(?:-.+)?|top|right|bottom|left|z-index)$/.test(prop)) return 'position';
  if (prop.startsWith('--')) return 'custom-property';
  return 'other';
}
/** A class without its variants (`hover:`, `md:`, `[&>svg]:`): what follows the last colon outside brackets. One pass
 * over the characters; a regex for this backtracked exponentially on long class names (rc.11 took 126s on MetalUI). */
function withoutVariants(text: string): string {
  let depth = 0, cut = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '[' || c === '(') depth++;
    else if ((c === ']' || c === ')') && depth > 0) depth--;
    else if (c === ':' && depth === 0) cut = i + 1;
  }
  return text.slice(cut);
}
function owned(prop: string, family: string, component: ComponentIdentity, config: PlumbConfig): boolean {
  const matches = (item: string) => item === prop || item === family || item === 'spacing' && isSpacing(prop) || item !== 'color' && familiesFor(prop).some(value => value === item);
  let result = defaults.some(matches);
  for (const layer of componentConfigs(config, component)) {
    if (layer.components?.own) result = layer.components.own.some(matches);
    const base = layer.components?.contracts?.[component.name.split('.')[0]!];
    const specific = layer.components?.contracts?.[component.name];
    for (const contract of new Set([base, specific].filter(value => value !== undefined))) {
      if (contract.own) result = contract.own.some(matches);
      if (contract.allow?.some(matches)) result = false;
      if (contract.deny?.some(matches)) result = true;
    }
  }
  return result;
}
function ownsVariants(component: ComponentIdentity, config: PlumbConfig): boolean {
  let result = false;
  for (const layer of componentConfigs(config, component)) {
    if (layer.components?.own) result = layer.components.own.includes('variants');
    for (const contract of [layer.components?.contracts?.[component.name.split('.')[0]!], layer.components?.contracts?.[component.name]]) if (contract?.own) result = contract.own.includes('variants');
  }
  return result;
}
function properties(declaration: Declaration): Declaration[] {
  const match = /^(padding)(?:-(inline|block))?$/.exec(declaration.prop);
  if (!match || declaration.opaque) return [declaration];
  const important = /\s*!important\s*$/.test(declaration.value) ? ' !important' : '';
  const parts = cssParts(declaration.value.replace(/\s*!important\s*$/, ''));
  if (!parts.length || parts.length > (match[2] ? 2 : 4)) return [declaration];
  const sides = match[2] ? [`${match[2]}-start`, `${match[2]}-end`] : ['top', 'right', 'bottom', 'left'];
  const values = match[2] ? [parts[0]!, parts[1] ?? parts[0]!] : [parts[0]!, parts[1] ?? parts[0]!, parts[2] ?? parts[0]!, parts[3] ?? parts[1] ?? parts[0]!];
  return sides.map((side, index) => ({ ...declaration, prop: `padding-${side}`, value: values[index]! + important }));
}
interface SelectorSubject { tag?: string; classes: string[] }
interface SelectorMatcher { root?: SelectorSubject; test(mount: ComponentMount): 'caller' | 'heuristic' | undefined }
function selectorMatcher(selector: string): SelectorMatcher {
  // Functional pseudos, IDs and sibling combinators are deliberately unknown.
  // Never turn :not/:is/:has into an unconditional match by stripping their body.
  if (/:[\w-]+\(|[#+~]/.test(selector)) return { test: () => undefined };
  const clean = selector.replace(/\[[^\]]*\]/g, '').replace(/:{1,2}[\w-]+/g, '').trim();
  const tokens = clean.split(/\s*(>)\s*|\s+/).filter(Boolean);
  const subjects = tokens.map(token => {
    if (token === '>') return token;
    const tag = /^[a-z][\w-]*/.exec(token)?.[0];
    return { ...(tag ? { tag } : {}), classes: [...token.matchAll(/\.([\w-]+)/g)].map(item => item[1]!) };
  });
  const root = subjects.pop();
  if (!root || typeof root === 'string') return { test: () => undefined };
  function match(subject: SelectorSubject, elements: string[], classes: string[]): boolean {
    return !!(subject.tag || subject.classes.length) && (!subject.tag || elements.includes(subject.tag)) && subject.classes.every(name => classes.includes(name));
  }
  return { root, test: mount => {
    if (!match(root, mount.component.roots.elements, [...mount.component.roots.classes, ...mount.classes])) return;
    // A class explicitly supplied by this caller is exact evidence for a simple
    // selector. Root hooks alone and descendant selectors remain heuristics.
    if (!subjects.length) return root.classes.length && root.classes.every(name => mount.classes.includes(name)) ? 'caller' : undefined;
    let index = mount.ancestors.length - 1;
    for (let part = subjects.length - 1; part >= 0; part--) {
      const direct = subjects[part] === '>'; if (direct) part--;
      const subject = subjects[part]; if (!subject || typeof subject === 'string') return;
      let found = false;
      while (index >= 0) {
        const ancestor = mount.ancestors[index--]!;
        if (match(subject, [ancestor.element], ancestor.classes)) { found = true; break; }
        if (direct) break;
      }
      if (!found) return;
    }
    return 'heuristic';
  } };
}

/** Which part of a component a property sets, sides and corners folded together: `padding-inline-end` and
 * `padding-top` are both its padding, a corner radius its corners. */
function slotOf(prop: string): string {
  const base = physical(prop).replace(/^(padding|margin|inset|border)-(?:top|right|bottom|left)(?=$|-)/, '$1').replace(/^border-(?:top|bottom)-(?:left|right)-radius$/, 'border-radius');
  return /^(?:min-|max-)?(?:width|height|inline-size|block-size)$/.test(base) ? 'size' : base;
}
/** Separate composers that set one slot of a component before that slot reads as the design system's own habit, not a
 * slip. One composer may be an exception; three that do it the same way are how the part is meant to be used. */
const OPEN_SLOT = 3;
/** A visually-hidden utility hides the element for sight and keeps it for screen readers; it styles nothing a design owns. */
const hiddenForSight = /^(?:[\w-]+:)*!?(?:not-)?sr-only!?$/;

export function judgeOwnership(declarations: Declaration[], graph: ComponentGraph, config: PlumbConfig, propsOf: LoweredProps = () => []): { findings: Finding[]; coverage: OwnershipCoverage } {
  const groups = new Map<string, Finding>();
  const selectorOwners = new Map<string, { identity: ComponentIdentity; heuristic: boolean }[]>();
  const tags = new Map<string, ComponentMount[]>(), classes = new Map<string, ComponentMount[]>();
  for (const mount of graph.mounts) {
    for (const [index, names] of [[tags, mount.component.roots.elements], [classes, [...mount.component.roots.classes, ...mount.classes]]] as const) {
      for (const name of new Set(names)) {
        const group = index.get(name) ?? []; group.push(mount); index.set(name, group);
      }
    }
  }
  const locations = new Map<string, Set<string>>();
  const siteKey = (s: Declaration['site']) => JSON.stringify([s.file, s.line, s.column, s.text]);
  const coverage: OwnershipCoverage = { callerDeclarations: 0, findings: 0, heuristicFindings: 0, byFamily: {} };
  // Learn which slots a component leaves open from its own design system: when its other components set a
  // component's padding from three separate files, that padding is the composer's to set (MetalUI's Surface and Well,
  // "a look but no job", sized by whoever composes them). A slot only the component itself sets stays owned, inside
  // the package and out (Button's colour). Findings wait until every declaration has been seen.
  const packages = new Map<string, string>();
  const packageOf = (file: string): string => {
    const folder = dirname(file);
    let known = packages.get(folder);
    if (known === undefined) {
      known = folder;
      for (let at = folder; ; at = dirname(at)) {
        if (existsSync(join(at, 'package.json'))) { known = at; break; }
        if (dirname(at) === at) break;
      }
      packages.set(folder, known);
    }
    return known;
  };
  // A component from a package outside the project (linked from elsewhere on disk) is named by its package and its
  // path inside it (`@acme/ui/src/Button.tsx`), not by a climb out of the project (`../../../acme/…`), which said
  // nothing and was cut down the middle when shown.
  const shownAt = (file: string): string => {
    const path = relative(graph.root, file).replaceAll('\\', '/');
    if (!path.startsWith('../')) return path;
    const home = packageOf(file);
    let name: string | undefined;
    try { name = (JSON.parse(readFileSync(join(home, 'package.json'), 'utf8')) as { name?: string }).name; } catch { /* no name */ }
    return name ? `${name}/${relative(home, file).replaceAll('\\', '/')}` : file;
  };
  // A part that takes its text colour from where it sits does not decide it, so a page that sets it overrides
  // nothing: that is how the part is meant to be used (MetalUI's Surface, Well and Row, 29 of a site's 72 override
  // findings). A part's own styles are its own file and the stylesheet rules in its package aimed at its part classes.
  // It leaves the colour to its context when those set `color` only to `inherit` or `currentColor`, or set no colour
  // and paint no background. A part whose styles were never seen keeps it owned.
  const ownStyles = new Map<ComponentIdentity, boolean>();
  const passesColour = /^(?:inherit|currentcolor|unset|initial|revert)$/i;
  let paintByFile: Map<string, Declaration[]> | undefined, paintByPart: Map<string, Declaration[]> | undefined;
  const decidesTextColour = (component: ComponentIdentity): boolean => {
    let known = ownStyles.get(component);
    if (known === undefined) {
      if (!paintByFile || !paintByPart) {
        paintByFile = new Map(); paintByPart = new Map();
        for (const declaration of declarations) {
          if (ownershipFamily(declaration.prop) !== 'paint') continue;
          const list = paintByFile.get(declaration.site.file) ?? []; list.push(declaration); paintByFile.set(declaration.site.file, list);
          if (!['stylesheet', 'apply'].includes(declaration.origin)) continue;
          for (const condition of declaration.when) if (condition.kind === 'selector') for (const match of condition.text.matchAll(/\.([\w-]+)/g)) {
            const parts = paintByPart.get(match[1]!) ?? []; parts.push(declaration); paintByPart.set(match[1]!, parts);
          }
        }
      }
      const home = packageOf(component.source.file);
      const own = [...paintByFile.get(component.source.file) ?? [],
        ...component.roots.classes.flatMap(name => paintByPart!.get(name) ?? []).filter(declaration => (declaration.site.file + sep).startsWith(home + sep))];
      const value = (declaration: Declaration) => String(declaration.resolved ?? declaration.value).trim();
      const colours = own.filter(declaration => declaration.prop === 'color');
      const passes = colours.length > 0 && colours.every(declaration => passesColour.test(value(declaration)));
      // a part that paints its own background pairs its text with it (contrast), so it decides the text colour even
      // when it doesn't set one; only a part that says it passes the colour on, or paints no background, leaves it
      const background = own.some(declaration => /^background(?:-color|-image)?$/.test(declaration.prop) && !/^(?:transparent|none|inherit)$/i.test(value(declaration)));
      known = !own.length || !passes && (colours.length > 0 || background);
      ownStyles.set(component, known);
    }
    return known;
  };
  const ownedHere = (prop: string, family: string, component: ComponentIdentity) => owned(prop, family, component, config) && (prop !== 'color' || decidesTextColour(component));
  // A part given the same corners as the element it sits in is matched to its track (a sliding indicator taking the
  // pill shape of its tab strip): the container's shape, carried in, not an override of the part's own (MetalUI's site,
  // rc.11 and rc.12 reviews). Only corners, only the same value, only the element right around it.
  const value = (declaration: Declaration) => String(declaration.resolved ?? declaration.value).replace(/\s*!important\s*$/, '').trim();
  // each JSX element's opening, by where it starts → where its parent element's opening starts (an element's record
  // covers only its opening tag, so the nesting is read from the file)
  const parents = new Map<string, Map<number, number>>();
  const parentsIn = (file: string): Map<number, number> => {
    let found = parents.get(file);
    if (found) return found;
    found = new Map();
    try {
      const walk = (node: unknown, parent: number | undefined): void => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { for (const item of node) walk(item, parent); return; }
        const n = node as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
        if (typeof n.type !== 'string') return;
        let here = parent;
        if (n.type === 'JSXElement') { here = n.openingElement.start; if (parent !== undefined) found!.set(here!, parent); }
        for (const key in n) if (key !== 'type' && key !== 'start' && key !== 'end') walk(n[key], here);
      };
      walk(parseSync(file, readFileSync(file, 'utf8')).program, undefined);
    } catch { /* unreadable: no parents known */ }
    parents.set(file, found);
    return found;
  };
  let cornersByElement: Map<object, Declaration[]> | undefined, elementsIn: Map<string, typeof graph.elements> | undefined;
  const matchesTrack = (declaration: Declaration): boolean => {
    const element = graph.element(declaration.site);
    if (!element) return false;
    if (!cornersByElement || !elementsIn) {
      cornersByElement = new Map(); elementsIn = new Map();
      for (const item of graph.elements) { const list = elementsIn.get(item.site.file) ?? []; list.push(item); elementsIn.set(item.site.file, list); }
      for (const other of declarations) if (ownershipFamily(other.prop) === 'radius' && ['class', 'arbitrary'].includes(other.origin)) {
        const at = graph.element(other.site); if (!at) continue;
        const list = cornersByElement.get(at) ?? []; list.push(other); cornersByElement.set(at, list);
      }
    }
    const parent = parentsIn(declaration.site.file).get(element.start);
    const container = parent === undefined ? undefined : (elementsIn.get(declaration.site.file) ?? []).find(item => item.start === parent);
    return !!container && (cornersByElement.get(container) ?? []).some(other => other.prop === declaration.prop && value(other) === value(declaration));
  };
  // the same in a stylesheet: `.track .glide { border-radius: 12px }` beside `.track { border-radius: 12px }`
  let sheetCorners: Map<string, Declaration[]> | undefined;
  const matchesTrackInSheet = (declaration: Declaration): boolean => {
    if (!sheetCorners) {
      sheetCorners = new Map();
      for (const other of declarations) if (ownershipFamily(other.prop) === 'radius' && other.origin === 'stylesheet')
        for (const condition of other.when) if (condition.kind === 'selector') { const key = `${other.site.file}\0${condition.text.trim()}`; const list = sheetCorners.get(key) ?? []; list.push(other); sheetCorners.set(key, list); }
    }
    const selectors = declaration.when.filter(condition => condition.kind === 'selector').map(condition => condition.text.trim());
    return selectors.length > 0 && selectors.every(selector => {
      const parts = selector.split(/\s*[\s>]\s*(?![^()]*\))/).filter(Boolean);
      if (parts.length < 2) return false;
      const track = selector.slice(0, selector.lastIndexOf(parts[parts.length - 1]!)).replace(/[\s>]+$/, '').trim();
      return (sheetCorners!.get(`${declaration.site.file}\0${track}`) ?? []).some(other => other.prop === declaration.prop && value(other) === value(declaration));
    });
  };
  const composers = new Map<string, Set<string>>();
  const sources = graph.designSources ?? graph.components.map(component => component.source.file);
  // A package built for other apps declares React as a peer dependency (the app brings its own React): every file in
  // it, blocks and patterns included, is the design system composing its parts. In an app, only its component
  // folders are; its pages are consumers.
  const libraries = new Map<string, boolean>();
  const library = (folder: string): boolean => {
    let known = libraries.get(folder);
    if (known === undefined) {
      try { known = !!(JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { peerDependencies?: Record<string, string> }).peerDependencies?.react; }
      catch { known = false; }
      libraries.set(folder, known);
    }
    return known;
  };
  const designFile = (file: string, home: string) => library(home) || sources.some(source => file === source || file.startsWith(source + sep));
  // Which files read each custom property: a variable the component's own file reads (through its recipe classes or a
  // var()) is part of its look, so a rule aimed at the component that sets it is an override too (MetalUI's
  // `.landing-cta` setting five of the Button's `--mu-r-button-*`).
  const readers = new Map<string, Set<string>>();
  for (const declaration of declarations) for (const ref of declaration.refs) {
    const files = readers.get(ref) ?? new Set<string>(); files.add(declaration.site.file); readers.set(ref, files);
  }
  // A design system's own file that styles a part with a class or variable named for itself (`px-code-card-screen-pad-x`
  // on GlassFace.Screen in code-card.tsx, `recipe-toast-kbd` on Kbd in toast.tsx) has given that part's place in it a
  // decision of its own: composing on purpose, not reaching in (MetalUI 0.12.0-rc.6 to rc.10 reviews: 4 of 5 sampled
  // override notes inside the library were this). Only in a package built for other apps (an app's own components
  // folder is feature code), only classes, and only the composer's own token: its name after a utility and followed by
  // a part of its own (`-code-card-screen`), never the utility itself (`text-` in Text.tsx), never a shared token
  // alone (`bg-card` in Card.tsx) (neon's review of e2e51719).
  const denied = (prop: string, family: string, component: ComponentIdentity): boolean => {
    const matches = (item: string) => item === prop || item === family || item === 'spacing' && isSpacing(prop) || item !== 'color' && familiesFor(prop).some(value => value === item);
    return componentConfigs(config, component).some(layer => [layer.components?.contracts?.[component.name.split('.')[0]!], layer.components?.contracts?.[component.name]]
      .some(contract => contract?.deny?.some(matches)));
  };
  // The plain utilities a package's own stylesheets make (`@utility focus-ring { … }`), read from the stylesheets the
  // analysis took from inside it and the files they import. Never a functional one (`@utility recipe-*`) or a plain
  // class: those name other parts' recipes, and one part wearing another's is an override (neon's review, turn 12).
  const made = new Map<string, Set<string>>();
  const madeBy = (home: string) => {
    let found = made.get(home);
    if (found) return found;
    found = new Set();
    const queue = [...new Set(declarations.map(d => d.site.file).filter(f => /\.css$/i.test(f) && (f + sep).startsWith(home + sep) && !f.includes(`${sep}node_modules${sep}`)))];
    const seen = new Set(queue);
    while (queue.length && seen.size < 200) {
      const sheet = queue.shift()!;
      let text = ''; try { text = readFileSync(sheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); } catch { continue; }
      for (const m of text.matchAll(/@utility\s+([\w-]+)\s*\{/g)) if (!m[1]!.endsWith('-')) found.add(m[1]!);
      for (const m of text.matchAll(/@import\s+(?:url\()?["'](\.{1,2}\/[^"']+\.css)["']/g)) {
        const next = join(dirname(sheet), m[1]!);
        if (!seen.has(next) && (next + sep).startsWith(home + sep) && existsSync(next)) { seen.add(next); queue.push(next); }
      }
    }
    made.set(home, found);
    return found;
  };
  const composedOnPurpose = (declaration: Declaration, component: ComponentIdentity): boolean => {
    const file = declaration.site.file;
    if (file === component.source.file || !['class', 'arbitrary'].includes(declaration.origin)) return false;
    const home = packageOf(component.source.file);
    if (!(file + sep).startsWith(home + sep) || !library(home)) return false;
    const bare = withoutVariants(declaration.site.text ?? '').replace(/^!|!$/g, '');
    // Clearing the part's own value where the design system places it (`px-0` on the Button in a tool strip or a button
    // group, `data-flush:not-hover:bg-transparent` in an island) makes room for the part in its container: composing,
    // not reaching in. A new value of its own (`rounded-[2px]`, `bg-[#e11d48]`) is still an override (MetalUI 0.12
    // reviews, rounds 5-7, fixtures/ds-compose).
    // (Never a focus ring: `outline-none` or `ring-0` on a part takes away what shows where the keyboard is.)
    if (/^-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|rounded(?:-[a-z]{1,2})?|border(?:-[xytrblse])?|shadow|inset-shadow|bg|drop-shadow)-(?:0|none|transparent)$/.test(bare)) return true;
    // A utility the package makes for this (`focus-ring`, `type-readout`, defined by its own stylesheet) applies the
    // system's own recipe to the part. A shared token alone on it (`p-mu-space-16` on a Well, `bg-card`) is a competing
    // value and stays reported (neon's review of e2e51719).
    if (bare && madeBy(home).has(bare)) return true;
    let stem = basename(file).replace(/\.[^.]+$/, '');
    if (/^(?:index|main|styles?)$/i.test(stem)) stem = basename(dirname(file));
    const name = stem.replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    if (name.length < 3 || /^(?:index|main|app|page|layout|styles?|theme|tokens?|utils?|src|components?|blocks?)$/.test(name)) return false;
    // `tool-strip` is also written `toolstrip` (`px-toolstrip-gap`, MetalUI rc.11 review)
    const own = new RegExp(`[-_(\\[]${name.split('-').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('-?')}-[a-z0-9]`);
    // the class without its variants (`hover:`, `md:`) and important marks
    const cls = withoutVariants(declaration.site.text ?? '').replace(/^!|!$/g, '');
    return own.test(cls) || declaration.refs.some(ref => own.test(ref));
  };
    const slotKey = (component: ComponentIdentity, prop: string) => `${component.source.file}\0${component.name}\0${slotOf(prop)}`;
  const pending: [Declaration, ComponentIdentity, string, boolean, Parameters<typeof report>[4]?][] = [];
  function finding(...args: Parameters<typeof report>): void {
    const [declaration, component] = args;
    const file = declaration.site.file;
    // only the design system's own components teach it: a page that overrides the Button is a consumer, and a habit of
    // overriding across pages is the drift this rule exists for (algorecall: `bg-success/10` on Button from 3 pages)
    const home = packageOf(component.source.file);
    if (file !== component.source.file && (file + sep).startsWith(home + sep) && designFile(file, home)) {
      const key = slotKey(component, declaration.prop);
      const files = composers.get(key) ?? new Set<string>(); files.add(file); composers.set(key, files);
    }
    pending.push(args);
  }
  function report(declaration: Declaration, component: ComponentIdentity, family: string, heuristic: boolean, conflict?: { token: string; axis: string | null; selection: Record<string, string>; recipe: ClassRecipe }): void {
    const key = `ownership:${component.name}:${createHash('sha256').update(JSON.stringify([relative(graph.root, component.source.file), declaration.prop, declaration.value, heuristic])).digest('hex').slice(0, 16)}`;
    const previous = groups.get(key);
    if (previous) {
      const seen = locations.get(key)!;
      const location = siteKey(declaration.site);
      if (!seen.has(location)) { seen.add(location); previous.sites.push(declaration.site); }
      return;
    }
    locations.set(key, new Set([siteKey(declaration.site)]));
    const variants = Object.entries(component.variants).map(([axis, values]) => `${axis} = ${values.join(' | ')}`).join('; ');
    const source = `${shownAt(component.source.file)}:${component.source.line}`;
    const stylesheet = ['stylesheet', 'apply', 'custom-property'].includes(declaration.origin);
    const subject = stylesheet ? declaration.owner.name : ['class', 'arbitrary'].includes(declaration.origin) ? declaration.site.text : declaration.prop;
    if (conflict) {
      // The variant's value is the decision; cn() (tailwind-merge) lets the call site's class win over it.
      const chosen = conflict.axis ? `${conflict.axis} = ${conflict.recipe.variants[conflict.axis] ?? 'default'}` : 'base';
      groups.set(key, makeFinding({ key, rule: `ownership/${component.name}`, family, severity: 'error', sites: [declaration.site], declaration, decisions: [], component,
        title: `\`${subject}\` overrides ${component.name}'s \`${conflict.token}\` (${chosen})`,
        because: `${component.name}'s ${chosen} sets ${declaration.prop} with \`${conflict.token}\`; cn() merges classes with tailwind-merge, so this call site's class wins and the variant no longer decides.`,
        action: `${variants ? `Use a variant: ${variants}.` : `${component.name} has no variant for this. Ask for one, or wrap it in an element you style.`} Defined in ${source}.` }));
      return;
    }
    if (declaration.prop.startsWith('--')) {
      groups.set(key, makeFinding({ key, rule: `ownership/${component.name}`, family, severity: heuristic ? 'warn' : 'error', sites: [declaration.site], declaration, decisions: [], component,
        title: `\`${subject}\` sets ${component.name}'s \`${declaration.prop}\`${heuristic ? ' (may apply)' : ''}`,
        because: `${component.name} reads \`${declaration.prop}\` in its own file, so this changes its look from outside, and it breaks when ${component.name}'s recipe is retuned or renamed.`,
        action: `${variants ? `Use a variant: ${variants}.` : `${component.name} has no variant for this. Ask for one, or wrap it in an element you style.`} Defined in ${source}.` }));
      return;
    }
    groups.set(key, makeFinding({ key, rule: `ownership/${component.name}`, family, severity: heuristic ? 'warn' : 'error', sites: [declaration.site],
      declaration, decisions: [], component,
      title: `\`${subject}\` ${stylesheet ? 'sets' : 'changes'} ${component.name}'s ${declaration.prop}${heuristic ? ' (may apply)' : ''}`,
      because: `${component.name} controls its ${{ paint: 'colour', type: 'type', radius: 'corners', elevation: 'shadow', padding: 'padding' }[family] ?? family}; outside overrides break when its design changes.`,
      action: `${variants ? `Use a variant: ${variants}.` : `${component.name} has no variant for this. Ask for one, or wrap it in an element you style.`} Defined in ${source}.` }));
  }
  for (const [index, original] of declarations.entries()) {
    if (index % 256 === 0) profileProgress('rule:ownership', { current: index, total: declarations.length });
    if (original.origin === 'keyframes' || original.sourceOrigin === 'framework' || hiddenForSight.test(original.site.text)) continue;
    const component = graph.caller(original);
    if (component) {
      // A component that owns 'variants' owns every property its selected recipe sets: a conflicting call-site class is drift.
      const byVariants = ownsVariants(component, config) ? selectedRecipe(component, graph.selection(original) ?? {}, graph.fingerprintClasses.get(component)) : undefined;
      for (const declaration of properties(original)) {
        const family = ownershipFamily(declaration.prop), fails = ownedHere(declaration.prop, family, component);
        const counts = coverage.byFamily[family] ??= { total: 0, allowed: 0, findings: 0 };
        coverage.callerDeclarations++; counts.total++;
        // `className={className}` on the root and no variants: the caller's class is the whole interface (a drawing
        // primitive whose fill each use picks), not an override of a look the component decides
        if (component.styledByCaller && ['class', 'arbitrary'].includes(declaration.origin)) { counts.allowed++; continue; }
        if (composedOnPurpose(declaration, component) && !denied(declaration.prop, family, component) &&
          !(byVariants && !declaration.opaque && variantConflict(declaration, byVariants, propsOf))) { counts.allowed++; continue; }
        if (fails && family === 'radius' && matchesTrack(declaration)) { counts.allowed++; continue; }
        if (fails) { coverage.findings++; counts.findings++; finding(declaration, component, family, false); continue; }
        const conflict = byVariants && !declaration.opaque ? variantConflict(declaration, byVariants, propsOf) : undefined;
        if (conflict) { coverage.findings++; counts.findings++; finding(declaration, component, family, false, { ...conflict, selection: graph.selection(original) ?? {}, recipe: byVariants! }); }
        else counts.allowed++;
      }
    }
    if (!component && ['stylesheet', 'apply', 'custom-property'].includes(original.origin)) {
      const selectors = original.when.filter(condition => condition.kind === 'selector').map(condition => condition.text);
      const selectorKey = JSON.stringify(selectors);
      let owners = selectorOwners.get(selectorKey);
      if (!owners) {
        const matches = new Map<ComponentIdentity, boolean>();
        for (const matcher of selectors.map(selectorMatcher)) {
          if (!matcher.root) continue;
          const buckets = matcher.root.classes.map(name => classes.get(name) ?? []);
          if (matcher.root.tag) buckets.push(tags.get(matcher.root.tag) ?? []);
          // Every root token must match, so the smallest index is sufficient.
          const candidates = buckets.sort((a, b) => a.length - b.length)[0] ?? [];
          for (const mount of candidates) {
            const result = matcher.test(mount);
            if (result) matches.set(mount.component, (matches.get(mount.component) ?? true) && result !== 'caller');
          }
        }
        owners = graph.used.flatMap(identity => matches.has(identity) ? [{ identity, heuristic: matches.get(identity)! }] : []);
        selectorOwners.set(selectorKey, owners);
      }
      for (const { identity, heuristic } of owners) {
        if (identity.source.file === original.site.file) continue;
        if (original.origin === 'custom-property') {
          if (!readers.get(original.prop)?.has(identity.source.file)) continue;
          if (heuristic) coverage.heuristicFindings++; else coverage.findings++;
          finding(original, identity, 'token', heuristic);
          continue;
        }
        for (const declaration of properties(original)) {
          const family = ownershipFamily(declaration.prop);
          const fails = ownedHere(declaration.prop, family, identity) && !(family === 'radius' && matchesTrackInSheet(declaration));
          if (heuristic) { if (fails) { coverage.heuristicFindings++; finding(declaration, identity, family, true); } }
          else {
            const counts = coverage.byFamily[family] ??= { total: 0, allowed: 0, findings: 0 };
            coverage.callerDeclarations++; counts.total++;
            if (fails) { coverage.findings++; counts.findings++; finding(declaration, identity, family, false); } else counts.allowed++;
          }
        }
      }
    }
  }
  let open = 0;
  for (const args of pending) {
    if ((composers.get(slotKey(args[1], args[0].prop))?.size ?? 0) >= OPEN_SLOT) {
      open++;
      if (args[3]) coverage.heuristicFindings--;
      else { coverage.findings--; const counts = coverage.byFamily[args[2]]; if (counts) { counts.findings--; counts.allowed++; } }
      continue;
    }
    report(...args);
  }
  if (open) coverage.openSlots = open;
  profileProgress('rule:ownership', { current: declarations.length, total: declarations.length });
  return { findings: [...groups.values()].sort((a, b) => a.rule.localeCompare(b.rule) || a.key.localeCompare(b.key)), coverage };
}
