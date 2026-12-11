import { dataConfig } from './data-config.js';
import { allConfigNames, migrationNotice } from './paths.js';
import { loadPresets, validatePresetSelection } from './presets/index.js';
import type { PresetSelection, PresetSummary } from './presets/index.js';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { userMessage, UsageError } from './errors.js';
import type { Decision, Family } from './report.js';
import { validateHabits } from './habits/index.js';
import type { CustomHabit } from './habits/predicates.js';
export type { CustomHabit } from './habits/predicates.js';
import type { ClassHelperInput } from './collect/class-helpers.js';
import { validateCraft } from '../overlay/src/craft-spec.js';
import type { CraftConfig } from '../overlay/src/craft-spec.js';
export type { CraftConfig } from '../overlay/src/craft-spec.js';
export type { ClassHelper, ClassHelperInput } from './collect/class-helpers.js';

export interface DecisionSource {
  inferred?: boolean;
  from?: string | string[] | (() => Decision[] | Promise<Decision[]>);
  identity?: 'reference' | 'value';
  /** Show equal literals individually instead of one warning per family. */
  byValue?: 'group' | 'each';
  callers?: ('primitive' | 'semantic')[];
  origins?: ('project' | 'framework' | 'inferred')[];
  exported?: boolean;
  /** Token-name globs eligible for suggestions and value matching; default all. */
  suggest?: string[];
}

export interface ComponentContract {
  own?: string[];
  allow?: string[];
  deny?: string[];
}

export interface PlumbConfig {
  presets?: PresetSelection;
  css?: string;
  source?: string[];
  /** Folders or globs left out of the check (`src/demos`, a stories glob), on top of what `source` selects. */
  exclude?: string[];
  markers?: string[];
  classHelpers?: ClassHelperInput[];
  /** Published decision names or source-file globs; consumers may live outside source. */
  exported?: string[];
  decisions?: Partial<Record<Family, DecisionSource>>;
  components?: {
    from?: string | string[];
    own?: string[];
    contracts?: Record<string, ComponentContract>;
  };
  habits?: (string | CustomHabit)[];
  imitation?: Record<string, { elements?: string[]; fingerprint: string[] }>;
  /** The craft spec: preset, values by principle, rules on/off and tier, token policy (docs/briefs/craft-spec.md). */
  craft?: CraftConfig;
  /** System proposals (type roles): paths outside the system, never proposed (specimens, demos, brand imitations). */
  system?: { exclude?: string[]; /** the owner's decisions per type role, applied before anything is inferred */ type?: { roles?: Record<string, { size?: number; lineHeight?: number; letterSpacing?: number; weight?: number; compact?: { lineHeight: number } }> } };
  /** What tokens are for, when their names don't say it (docs/briefs/token-jobs.md). Token names or globs:
   * `jobs: { '--color-fg': ['text', 'edge'] }`, `pairs: { '--color-accent': '--color-on-accent' }`,
   * `private: { '--spacing-card-*': 'card' }`. */
  tokens?: { jobs?: Record<string, string | string[]>; pairs?: Record<string, string>; private?: Record<string, string> };
  /** Dependency presets' craft keys, in order, set by loadPresets; never written by hand. */
  craftLayers?: { from: string; craft: CraftConfig }[];
}

export interface LoadedConfig {
  path: string | null;
  presets?: PresetSummary[];
  value: PlumbConfig;
}

export function defineConfig(config: PlumbConfig): PlumbConfig {
  return config;
}

const allowedKeys = ['css', 'source', 'exclude', 'decisions', 'components', 'habits', 'imitation', 'markers', 'classHelpers', 'exported', 'presets', 'craft', 'system', 'tokens'];
const families = ['spacing', 'color', 'radius', 'type', 'motion', 'elevation', 'size', 'z', 'opacity'];
const filenames = allConfigNames;

function invalid(path: string, expected: string): never {
  throw new UsageError(`Set ${path} to ${expected} in your React Plumber config.`);
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    invalid(path, 'an object');
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) invalid(path, 'a plain object');
  return value as Record<string, unknown>;
}

function keys(value: Record<string, unknown>, allowed: string[], path: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new UsageError(`Remove unknown key "${path}.${key}"; allowed keys: ${allowed.join(', ')}.`);
    }
  }
}

function string(value: unknown, path: string): void {
  if (typeof value !== 'string' || value.trim() === '') invalid(path, 'a non-empty string');
}

function strings(value: unknown, path: string, allowed?: string[]): void {
  if (!Array.isArray(value)) invalid(path, 'an array of strings');
  for (const item of value) {
    string(item, path);
    if (allowed && !allowed.includes(item)) invalid(path, `an array containing only ${allowed.join(', ')}`);
  }
}

function from(value: unknown, path: string): void {
  if (Array.isArray(value)) strings(value, path);
  else string(value, path);
}

export function validateConfig(value: unknown): PlumbConfig {
  const config = object(value, 'config');
  keys(config, allowedKeys, 'config');
  if ('presets' in config) validatePresetSelection(config.presets);
  if ('css' in config) string(config.css, 'css');
  if ('source' in config) strings(config.source, 'source');
  if ('exclude' in config) strings(config.exclude, 'exclude');
  if ('markers' in config) strings(config.markers, 'markers');
  if ('system' in config) {
    const system = object(config.system, 'system'); keys(system, ['exclude', 'type'], 'system');
    if ('exclude' in system) strings(system.exclude, 'system.exclude');
    if ('type' in system) {
      const type = object(system.type, 'system.type'); keys(type, ['roles'], 'system.type');
      if ('roles' in type) for (const [role, value] of Object.entries(object(type.roles, 'system.type.roles'))) {
        const bundle = object(value, `system.type.roles.${role}`); keys(bundle, ['size', 'lineHeight', 'letterSpacing', 'weight', 'compact'], `system.type.roles.${role}`);
        for (const key of ['size', 'lineHeight', 'letterSpacing', 'weight']) if (key in bundle && typeof bundle[key] !== 'number') invalid(`system.type.roles.${role}.${key}`, 'a number');
        if ('compact' in bundle) { const compact = object(bundle.compact, `system.type.roles.${role}.compact`); keys(compact, ['lineHeight'], `system.type.roles.${role}.compact`); if (typeof compact.lineHeight !== 'number') invalid(`system.type.roles.${role}.compact.lineHeight`, 'a number'); }
      }
    }
  }
  if ('classHelpers' in config) {
    if (!Array.isArray(config.classHelpers)) invalid('classHelpers', 'an array of helper names or argument-shape objects');
    for (const [index, item] of config.classHelpers.entries()) {
      if (item === null || typeof item !== 'object') { string(item, 'classHelpers'); continue; }
      const path = `classHelpers[${index}]`, helper = object(item, path);
      keys(helper, ['name', 'args', 'configKeys', 'configFrom'], path);
      string(helper.name, `${path}.name`);
      if (helper.args !== 'classes' && helper.args !== 'config') invalid(`${path}.args`, '"classes" or "config"');
      if ('configKeys' in helper) strings(helper.configKeys, `${path}.configKeys`);
      if ('configFrom' in helper && (typeof helper.configFrom !== 'number' || !Number.isSafeInteger(helper.configFrom) || helper.configFrom < 0)) invalid(`${path}.configFrom`, 'a non-negative integer');
    }
  }
  if ('exported' in config) strings(config.exported, 'exported');
  if ('decisions' in config) {
    const decisions = object(config.decisions, 'decisions');
    keys(decisions, families, 'decisions');
    for (const [family, entry] of Object.entries(decisions)) {
      const path = `decisions.${family}`;
      const source = object(entry, path);
      keys(source, ['from', 'identity', 'byValue', 'callers', 'origins', 'exported', 'inferred', 'suggest'], path);
      if ('byValue' in source && source.byValue !== 'group' && source.byValue !== 'each') invalid(`${path}.byValue`, '"group" or "each"');
      if ('suggest' in source) strings(source.suggest, `${path}.suggest`);
      if ('inferred' in source && typeof source.inferred !== 'boolean') invalid(`${path}.inferred`, 'a boolean');
      if ('from' in source && typeof source.from !== 'function') from(source.from, `${path}.from`);
      if ('identity' in source && source.identity !== 'reference' && source.identity !== 'value') {
        invalid(`${path}.identity`, '"reference" or "value"');
      }
      if ('callers' in source) strings(source.callers, `${path}.callers`, ['primitive', 'semantic']);
      if ('origins' in source) strings(source.origins, `${path}.origins`, ['project', 'framework', 'inferred']);
      if ('exported' in source && typeof source.exported !== 'boolean') invalid(`${path}.exported`, 'a boolean');
    }
  }
  if ('tokens' in config) {
    const tokens = object(config.tokens, 'tokens');
    keys(tokens, ['jobs', 'pairs', 'private'], 'tokens');
    const jobWords = ['text', 'fill', 'edge', 'any', 'scale', 'layout', 'component'];
    if ('jobs' in tokens) for (const [name, value] of Object.entries(object(tokens.jobs, 'tokens.jobs'))) {
      if (typeof value === 'string') { if (!jobWords.includes(value)) invalid(`tokens.jobs["${name}"]`, jobWords.map(w => `"${w}"`).join(', ')); }
      else strings(value, `tokens.jobs["${name}"]`, jobWords);
    }
    for (const key of ['pairs', 'private'] as const) if (key in tokens) for (const [name, value] of Object.entries(object(tokens[key], `tokens.${key}`))) string(value, `tokens.${key}["${name}"]`);
  }
  if ('components' in config) {
    const components = object(config.components, 'components');
    keys(components, ['from', 'own', 'contracts'], 'components');
    if ('from' in components) from(components.from, 'components.from');
    if ('own' in components) strings(components.own, 'components.own');
    if ('contracts' in components) {
      for (const [name, value] of Object.entries(object(components.contracts, 'components.contracts'))) {
        const path = `components.contracts.${name}`;
        const contract = object(value, path);
        keys(contract, ['own', 'allow', 'deny'], path);
        if ('own' in contract) strings(contract.own, `${path}.own`);
        if ('allow' in contract) strings(contract.allow, `${path}.allow`);
        if ('deny' in contract) strings(contract.deny, `${path}.deny`);
      }
    }
  }
  if ('habits' in config) {
    if (!Array.isArray(config.habits)) invalid('habits', 'an array');
    validateHabits(config.habits);
  }
  if ('craft' in config) {
    const problems = validateCraft(config.craft);
    if (problems.length) throw new UsageError(problems.join('\n'));
  }
  if ('imitation' in config) {
    for (const [name, value] of Object.entries(object(config.imitation, 'imitation'))) {
      const path = `imitation.${name}`;
      const imitation = object(value, path);
      keys(imitation, ['elements', 'fingerprint'], path);
      if ('elements' in imitation) {
        strings(imitation.elements, `${path}.elements`);
        for (const tag of imitation.elements as string[]) if (!/^[a-z][\w-]*$/.test(tag)) invalid(`${path}.elements`, 'lowercase tag names');
      }
      strings(imitation.fingerprint, `${path}.fingerprint`);
      if (!(imitation.fingerprint as string[]).length) invalid(`${path}.fingerprint`, 'a non-empty array of strings');
    }
  }
  return config as PlumbConfig;
}

export async function loadConfig(root: string, explicitPath?: string): Promise<LoadedConfig> {
  migrationNotice(root, explicitPath);
  let path: string | null = explicitPath === undefined ? null : resolve(root, explicitPath);
  if (path === null) {
    for (const filename of filenames) {
      const candidate = resolve(root, filename);
      try {
        const info = await stat(candidate);
        if (!info.isFile()) throw new UsageError(`Replace ${candidate} with a config file.`);
        path = candidate;
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }
  if (path === null) return { path: null, ...await loadPresets(root, {}) };
  // Read data afresh: module-import memoization must not hide a config edit
  // when a whole-report cache receipt has correctly invalidated.
  const data = await dataConfig(path);
  if (data) return { path, ...await loadPresets(root, data.value) };
  let module: { default?: unknown };
  try {
    // a path known only at run time: a bundler that reads this file (Next with the package linked, not installed)
    // must leave the import alone, or it warns "Module not found: Can't resolve <dynamic>" on every start
    module = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ pathToFileURL(path).href) as { default?: unknown };
  } catch (error) {
    throw new UsageError(`Fix or create config ${path}: ${userMessage(error)}\n  → \${EDITOR:-vi} ${JSON.stringify(path)}`);
  }
  try {
    return { path, ...await loadPresets(root, validateConfig(module.default)) };
  } catch (error) {
    throw new UsageError(`Fix config ${path}: ${userMessage(error)}\n  → \${EDITOR:-vi} ${JSON.stringify(path)}`);
  }
}
