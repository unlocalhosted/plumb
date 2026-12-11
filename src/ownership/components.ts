import { existsSync, readFileSync } from 'node:fs';
import { profileProgress } from '../profile.js';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { parseSync, visitorKeys } from 'oxc-parser';
import type { Node, Program } from 'oxc-parser';
import type { ResolverFactory } from 'oxc-resolver';
import { tracked } from '../collect/resolved.js';
import { componentCache, componentFiles, fileHash } from './cache.js';
import { sourceHash } from '../collect/cache.js';
import { intern, internAll } from '../collect/strings.js';
import type { PlumbConfig } from '../config.js';
import type { Declaration, Site } from '../report.js';
import { nodeName, packedLineStarts, references, sourceSite, unwrap } from '../collect/source.js';
import type { SourceText, SourceProgram } from '../collect/source.js';
import { unreadable } from '../diagnostics.js';
import type { Finding } from '../report.js';
import { UsageError } from '../errors.js';
import { classHelperRegistry } from '../collect/class-helpers.js';
import { readClassRecipes } from '../collect/class-recipes.js';
import type { ClassRecipe } from '../collect/class-recipes.js';

export interface ComponentIdentity {
  name: string;
  source: { file: string; line: number };
  variants: Record<string, string[]>;
  roots: { elements: string[]; classes: string[] };
  recipes?: ClassRecipe[];
  /** the root's class list is the caller's `className` as given (`className={className}`, a default at most): styling it
   * from outside is how it is meant to be used, so a caller's class is never an override */
  styledByCaller?: boolean;
}
/** Where a declaration sits in its file: the top-level statement, and the declarator in it (-1: the declaration itself). */
type At = readonly [statement: number, declarator: number];
interface Import { file: string; name: string }
/** What the graph needs to know about a file without its syntax tree or its text. When a question needs the code, the
 * file is read and parsed again (`tree()` below) and kept only for one build, so a large app holds neither every
 * file's tree nor every file's text. `hash` is the text the index was built from; a file that no longer matches it
 * reads as empty until its change event indexes it again. */
interface Module extends Omit<SourceText, 'text' | 'lineStarts'> {
  lineStarts: Uint32Array;
  hash: string;
  /** whether the text has a `<` at all: no JSX element can be in a file without one */
  jsx: boolean;
  diagnostic?: Finding;
  bindings: Map<string, At>;
  types: Map<string, At>;
  imports: Map<string, Import>;
  exports: Map<string, Import | string>;
  stars: string[];
}
/** Parsed imports shared by one Session; changing a file removes its entry. */
export interface ComponentMemory {
  modules: Map<string, Module>;
  identities?: Map<string, ComponentIdentity | null>;
  rootRanges?: Map<ComponentIdentity, RootRange[]>;
  fingerprintClasses?: Map<ComponentIdentity, string[]>;
  /** What one build of the graph shares across its per-file calls (the server discovers one file at a time, thousands
   * of them): the resolvers and what they answered, and each component directory's listing. Set for the length of
   * one build, when the files on disk are taken to stand still, exactly as a single call over every file takes them. */
  batch?: ComponentBatch;
}
/** What enumerating one component module's exports added, kept for one build so the next file replays it. */
interface Enumerated { identities: [string, ComponentIdentity | null][]; stars: string[] }
export interface ComponentBatch { resolver: ResolverFactory; contextResolver: ResolverFactory; resolutions: Map<string, string | undefined>; directories: Map<string, string[]>;
  /** per component module, what resolving its exports found: the same for every file of one build, so done once */
  enumerated?: Map<string, Enumerated> }
export interface ComponentMount { component: ComponentIdentity; classes: string[]; ancestors: { element: string; classes: string[] }[] }
interface Usage { start: number; end: number; component: ComponentIdentity; site: Site; classes: string[]; props: Record<string, string> }
export interface ElementIdentity { start: number; end: number; tag: string; site: Site; styling: { start: number; end: number }[]; component?: ComponentIdentity }
export interface RootRange { file: string; start: number; end: number }
export interface ComponentGraph {
  diagnostics: Finding[];
  root: string;
  components: ComponentIdentity[];
  caller(declaration: Declaration): ComponentIdentity | undefined;
  /** The literal props the caller passes at the declaration's call site (`variant="ghost"`), for its variant selection. */
  selection(declaration: Declaration): Record<string, string> | undefined;
  used: ComponentIdentity[];
  usages: Map<string, Usage[]>;
  mounts: ComponentMount[];
  elements: ElementIdentity[];
  element(site: Site): ElementIdentity | undefined;
  rootRanges: Map<ComponentIdentity, RootRange[]>;
  fingerprintClasses: Map<ComponentIdentity, string[]>;
  sourceTokens: Map<string, { classes: Set<string>; variables: Set<string> }>;
  /** Where the design system's own components live: its directories and the module files reached through a package's
   * exports. A file here composes the design system's parts; a page does not. */
  designSources?: string[];
}
// No raw transfer: its buffers are reused and keep every page they ever touched, about 1.8 GB on Twenty (a session
// held 3.35-3.42 GB with it, 1.57-1.60 GB without, sampled for a minute after start-up; start-up 37 s against 42 s)
const parserOptions = { preserveParens: false };
const typeEdges = new Set(['typeAnnotation', 'typeParameters', 'typeArguments', 'returnType', 'superTypeArguments', 'implements']);
function children(node: Node, types = false): Node[] {
  const result: Node[] = [], record = node as unknown as Record<string, unknown>;
  for (const key of visitorKeys[node.type] ?? []) {
    if (!types && typeEdges.has(key)) continue;
    const value = record[key];
    if (Array.isArray(value)) { for (const item of value) if (item) result.push(item as Node); }
    else if (value) result.push(value as Node);
  }
  return result;
}
function walk(node: Node, visit: (node: Node) => void, types = false): void {
  visit(node); for (const child of children(node, types)) walk(child, visit, types);
}
const declarationOf = (statement: Node): Node | null | undefined =>
  statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement.type === 'ExportDefaultDeclaration' ? statement.declaration : statement;
const inDirectory = (file: string, directory: string) => file === directory || file.startsWith(directory + sep);
const isFunction = (node: Node) => ['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration'].includes(node.type);
const memberName = (node: Node): string => node.type === 'MemberExpression' && !node.computed ? `${memberName(node.object)}.${nodeName(node.property)}` : nodeName(node);
const resolverOptions = { tsconfig: 'auto' as const, extensions: ['.tsx', '.ts', '.jsx', '.js', '.mts', '.mjs', '.cts', '.cjs'],
  extensionAlias: { '.js': ['.ts', '.tsx', '.js'], '.mjs': ['.mts', '.mjs'], '.cjs': ['.cts', '.cjs'] },
  conditionNames: ['import', 'browser', 'default'], mainFields: ['browser', 'module', 'main'] };

/** A fresh batch for one build of the graph (ComponentMemory.batch). */
export const componentBatch = (): ComponentBatch => ({ resolver: tracked(resolverOptions), contextResolver: tracked({ tsconfig: 'auto', resolveToContext: true }), resolutions: new Map(), directories: new Map(), enumerated: new Map() });

/** Read before collection so a warm graph does not retain unneeded source ASTs. */
export function cachedComponents(root: string, files: string[], config: PlumbConfig, includeUnused = false): ComponentGraph | undefined {
  const resolver = tracked(resolverOptions);
  const contexts = tracked({ tsconfig: 'auto', resolveToContext: true });
  return componentCache(root, files, config, includeUnused).read((file, specifier) => resolver.resolveFileSync(file, specifier).path,
    (file, specifier) => contexts.resolveFileSync(file, specifier).path);
}

export function discoverComponents(root: string, files: string[], config: PlumbConfig, overrides: ReadonlyMap<string, string> = new Map(), includeUnused = false, programs: ReadonlyMap<string, SourceProgram> = new Map(), readOnly = false, memory?: ComponentMemory): ComponentGraph {
  const diagnostics: Finding[] = [];
  const rootRanges = new Map<ComponentIdentity, RootRange[]>();
  const fingerprintClasses = new Map<ComponentIdentity, string[]>();
  const resolver = memory?.batch?.resolver ?? tracked(resolverOptions);
  // Resolve shadcn aliases to directories even when callers use relative imports.
  const contextResolver = memory?.batch?.contextResolver ?? tracked({ tsconfig: 'auto', resolveToContext: true });
  const cache = !readOnly && !overrides.size ? componentCache(root, files, config, includeUnused) : undefined;
  const cached = cache?.read((file, specifier) => resolver.resolveFileSync(file, specifier).path,
    (file, specifier) => contextResolver.resolveFileSync(file, specifier).path);
  if (cached) return cached;
  const watchedFiles = new Map<string, string | null>(), watchedDirectories = new Map<string, string[]>();
  const contexts = new Map<string, string | undefined>();
  function exists(file: string): boolean {
    if (cache) watchedFiles.set(file, fileHash(file)); return existsSync(file);
  }
  const modules = new Map<string, Module>(), trees = new Map<Module, Program>(), selected = new Set<string>(), identities = new Map<string, ComponentIdentity | null>();
  const directories: string[] = [], prefixes: string[] = [], packages: string[] = [];
  const configured = config.components?.from;
  if (configured !== undefined) {
    for (const item of Array.isArray(configured) ? configured : [configured]) {
      if (item.startsWith('package:')) packages.push(item.slice(8));
      else if (item.startsWith('directory:')) directories.push(resolve(root, item.slice(10)));
      else if (item.startsWith('import:')) prefixes.push(item.slice(7));
      else if (exists(resolve(root, item))) directories.push(resolve(root, item));
      else prefixes.push(item);
    }
  } else {
    const shadcn = join(root, 'components.json');
    if (exists(shadcn)) {
      try {
        const value = JSON.parse(readFileSync(shadcn, 'utf8')) as { aliases?: { ui?: string; components?: string } };
        const alias = value.aliases?.ui ?? value.aliases?.components;
        if (alias) {
          if (exists(resolve(root, alias))) directories.push(resolve(root, alias));
          else {
            prefixes.push(alias.replace(/\/$/, ''));
            for (const file of files.filter(file => /\.[jt]sx?$/.test(file))) {
              const path = contextResolver.resolveFileSync(file, alias).path;
              contexts.set(`${file}\0${alias}`, path);
              if (path && !directories.includes(path)) directories.push(path);
            }
          }
        } else directories.push(join(root, 'src/components/ui'));
      } catch (error) { throw new UsageError(`Read components.json: ${String(error)}`); }
    } else directories.push(join(root, exists(join(root, 'src/components/ui')) ? 'src/components/ui' : 'src/components'));
  }
  // With no `components.from`, a package the app imports by name that resolves to source outside the app and outside
  // node_modules (a workspace design system, through its link or a tsconfig path) is a component source too: its
  // components are the ones an app restyles from outside (MetalUI's docs site and `<Button className="px-0!">`).
  // Folders named in the config don't turn this off; naming a package or an import prefix does, since that config
  // already says where the components come from.
  const linkedPackages = configured === undefined || [configured].flat().every(item => !item.startsWith('package:') && !item.startsWith('import:') && (item.startsWith('directory:') || exists(resolve(root, item))));
  const discoveryDirectories = [...directories];
  // a design system the config turns off (`presets: { '@acme/ui': false }`) is not judged here, its components included
  const presetsOff = new Set<string>();
  const selection = config.presets;
  if (Array.isArray(selection)) { for (const item of selection) if (item && typeof item === 'object' && !('name' in item)) for (const [name, on] of Object.entries(item)) if (on === false) presetsOff.add(name); }
  else if (selection) for (const [name, on] of Object.entries(selection)) if (on === false) presetsOff.add(name);
  const offFolders = new Set<string>();
  const packageOf = (specifier: string) => /^(?:@[\w.-]+\/)?[\w.-]+/.exec(specifier)?.[0] ?? '';
  const resolutions = memory?.batch?.resolutions ?? new Map<string, string | undefined>();
  function selectedFile(file: string): boolean { return selected.has(file) || directories.some(directory => inDirectory(file, directory)); }
  function target(file: string, specifier: string): string | undefined {
    const key = `${file}\0${specifier}`;
    if (!resolutions.has(key)) resolutions.set(key, resolver.resolveFileSync(file, specifier).path);
    const path = resolutions.get(key);
    if (!path || !/\.[cm]?[jt]sx?$/.test(path)) return;
    const chosen = prefixes.some(prefix => specifier === prefix || specifier.startsWith(prefix.endsWith('/') ? prefix : prefix + '/'));
    if (chosen) selected.add(path);
    if (linkedPackages && /^(?:@[\w.-]+\/)?[\w.-]+(?:\/|$)/.test(specifier) && !inDirectory(path, root) && !path.split(sep).includes('node_modules')) {
      // the package's own folder, once it is turned off: what it imports inside itself (`./button`) stays out too
      if (presetsOff.has(packageOf(specifier))) { let at = dirname(path); while (at !== dirname(at) && !exists(join(at, 'package.json'))) at = dirname(at); offFolders.add(at); }
      else if (![...offFolders].some(folder => inDirectory(path, folder))) selected.add(path);
    }
    if (packages.some(name => specifier === name || specifier.startsWith(name + '/'))) {
      // Resolve with the consumer's paths first: monorepos often publish compiled
      // JS but point local consumers at TS source. Otherwise keep actual exports.
      let directory = dirname(path);
      while (directory !== dirname(directory)) {
        const manifest = join(directory, 'package.json');
        if (exists(manifest)) {
          try {
            const name = (JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string }).name;
            if (name && packages.includes(name)) { if (!directories.includes(directory)) directories.push(directory); break; }
          } catch { /* Resolution already succeeded; a non-package ancestor is harmless. */ }
        }
        directory = dirname(directory);
      }
      selected.add(path);
    }
    return path;
  }
  function module(file: string): Module {
    const cached = modules.get(file); if (cached) return cached;
    const warm = overrides.has(file) ? undefined : memory?.modules.get(file);
    if (warm) { modules.set(file, warm); if (warm.diagnostic) diagnostics.push(warm.diagnostic); return warm; }
    const shared = programs.get(file);
    let text = '', ast: Program | undefined, diagnostic: Finding | undefined;
    try {
      text = overrides.get(file) ?? shared?.text ?? readFileSync(file, 'utf8');
      if (cache) watchedFiles.set(file, fileHash(file));
      ast = shared?.text === text ? shared.ast : undefined;
      if (!ast) {
        const parsed = parseSync(file, text, parserOptions);
        if (parsed.errors.length) throw new Error(parsed.errors[0]?.message);
        ast = parsed.program;
      }
    } catch (error) {
      diagnostic = unreadable(file, file, error); diagnostics.push(diagnostic);
      ast = parseSync(file, '', parserOptions).program;
    }
    const value: Module = { file, hash: sourceHash(text), jsx: text.includes('<'), lineStarts: packedLineStarts(text), ...(diagnostic ? { diagnostic } : {}), bindings: new Map(), types: new Map(), imports: new Map(), exports: new Map(), stars: [] };
    modules.set(file, value); trees.set(value, ast);
    for (const [index, statement] of ast.body.entries()) {
      if (statement.type === 'ImportDeclaration') {
        if (statement.importKind === 'type') continue;
        // Resolve lazily below; imports unrelated to identity need no AST.
        for (const item of statement.specifiers) {
          if (item.type === 'ImportSpecifier' && item.importKind === 'type') continue;
          value.imports.set(item.local.name, { file: statement.source.value, name: item.type === 'ImportNamespaceSpecifier' ? '*' : item.type === 'ImportSpecifier' ? nodeName(item.imported) : 'default' });
        }
      }
      const declaration = declarationOf(statement);
      if (declaration?.type === 'VariableDeclaration') {
        for (const [position, item] of declaration.declarations.entries()) if (item.id.type === 'Identifier' && item.init) {
          value.bindings.set(item.id.name, [index, position]);
          if (statement.type === 'ExportNamedDeclaration') value.exports.set(item.id.name, item.id.name);
        }
      } else if (declaration?.type === 'FunctionDeclaration' && declaration.id) {
        value.bindings.set(declaration.id.name, [index, -1]);
        if (statement.type === 'ExportNamedDeclaration') value.exports.set(declaration.id.name, declaration.id.name);
      } else if (declaration?.type === 'TSTypeAliasDeclaration' || declaration?.type === 'TSInterfaceDeclaration') value.types.set(declaration.id.name, [index, -1]);
      if (statement.type === 'ExportNamedDeclaration' && statement.exportKind !== 'type') {
        for (const item of statement.specifiers) if (item.exportKind !== 'type') value.exports.set(nodeName(item.exported), statement.source ? { file: statement.source.value, name: nodeName(item.local) } : nodeName(item.local));
      }
      if (statement.type === 'ExportAllDeclaration' && statement.exportKind !== 'type') {
        if (statement.exported) value.exports.set(nodeName(statement.exported), { file: statement.source.value, name: '*' });
        else value.stars.push(statement.source.value);
      }
      if (statement.type === 'ExportDefaultDeclaration') {
        if (declaration?.type === 'Identifier') value.exports.set('default', declaration.name);
        else if (declaration) {
          const name = declaration.type === 'FunctionDeclaration' && declaration.id ? declaration.id.name : 'default';
          value.bindings.set(name, [index, -1]); value.exports.set('default', name);
        }
      }
    }
    // the index outlives the parse: its names are pieces of the file's text, so it keeps the table's copies
    for (const map of [value.bindings, value.types, value.imports, value.exports] as Map<string, unknown>[]) {
      const entries = [...map]; map.clear(); for (const [name, item] of entries) map.set(intern(name), typeof item === 'string' ? intern(item) : item);
    }
    internAll([[...value.imports.values()], [...value.exports.values()], value.stars]);
    if (!overrides.has(file)) memory?.modules.set(file, value);
    return value;
  }
  /** The file's syntax tree, parsed again if this build has not seen it; dropped when the build ends. */
  function tree(value: Module): Program {
    let ast = trees.get(value); if (ast) return ast;
    const shared = programs.get(value.file);
    let text = value.diagnostic ? undefined : overrides.get(value.file) ?? shared?.text;
    if (!value.diagnostic && (text === undefined || sourceHash(text) !== value.hash)) { try { text = readFileSync(value.file, 'utf8'); } catch { text = undefined; } }
    ast = text !== undefined && sourceHash(text) === value.hash ? shared?.text === text ? shared.ast : parseSync(value.file, text, parserOptions).program : parseSync(value.file, '', parserOptions).program;
    trees.set(value, ast); return ast;
  }
  function nodeAt(value: Module, at: At | undefined): Node | undefined {
    if (!at) return;
    const statement = tree(value).body[at[0]], declaration = statement && declarationOf(statement);
    if (!declaration) return;
    return at[1] < 0 ? declaration : declaration.type === 'VariableDeclaration' ? declaration.declarations[at[1]]!.init ?? undefined : undefined;
  }
  const bindingNode = (value: Module, name: string) => nodeAt(value, value.bindings.get(name));
  const typeNode = (value: Module, name: string) => nodeAt(value, value.types.get(name));
  function exported(file: string, name: string, seen: Set<string>): ComponentIdentity | undefined {
    const key = `export:${file}:${name}`; if (seen.has(key)) return;
    seen = new Set([...seen, key]);
    const value = module(file), [base, ...parts] = name.split('.'), edge = value.exports.get(base!);
    if (typeof edge === 'string') return local(value, [edge, ...parts].join('.'), seen);
    if (edge) {
      const path = target(file, edge.file); if (path) {
        if (selectedFile(file)) selected.add(path);
        return exported(path, [edge.name === '*' ? '' : edge.name, ...parts].filter(Boolean).join('.'), seen);
      }
    }
    for (const star of value.stars) {
      const path = target(file, star); if (!path) continue;
      if (selectedFile(file)) selected.add(path);
      const found = exported(path, name, seen); if (found) return found;
    }
  }
  function functionNode(node: Node, value: Module, seen = new Set<string>()): Node | undefined {
    node = unwrap(node);
    if (isFunction(node)) return node;
    if (node.type === 'Identifier' && !seen.has(node.name)) {
      const bound = bindingNode(value, node.name);
      if (bound) return functionNode(bound, value, new Set([...seen, node.name]));
    }
    if (node.type === 'CallExpression' && /(?:^|\.)(?:forwardRef|memo)$/.test(memberName(node.callee))) {
      for (const arg of node.arguments) { const found = functionNode(arg, value, seen); if (found) return found; }
    }
  }
  function values(value: Module, node: Node, seen = new Set<string>()): string[] {
    node = unwrap(node);
    if (node.type === 'Literal' && typeof node.value === 'string') return [node.value];
    if (node.type === 'TSTypeAliasDeclaration') return values(value, node.typeAnnotation, seen);
    if (node.type === 'TSLiteralType') return values(value, node.literal, seen);
    if (node.type === 'TSUnionType') return [...new Set(node.types.flatMap(type => values(value, type, seen)))];
    if (node.type === 'TSTypeReference' && node.typeName.type === 'Identifier') {
      const name = node.typeName.name; if (seen.has(name)) return [];
      const type = typeNode(value, name); if (type) return values(value, type, new Set([...seen, name]));
      // Imported string unions (including aliases) are source decisions too.
      for (const statement of tree(value).body) if (statement.type === 'ImportDeclaration') for (const specifier of statement.specifiers) {
        if (specifier.local.name !== name || specifier.type === 'ImportNamespaceSpecifier') continue;
        const path = target(value.file, statement.source.value); if (!path) continue;
        const other = module(path), id = specifier.type === 'ImportSpecifier' ? nodeName(specifier.imported) : 'default';
        const type = typeNode(other, id); if (type) return values(other, type, new Set([...seen, name]));
      }
    }
    return [];
  }
  function implementation(value: Module, name: string, seen = new Set<string>()): { value: Module; node: Node } | undefined {
    const key = `${value.file}:${name}`; if (seen.has(key) || seen.size > 32) return;
    seen = new Set([...seen, key]);
    const edge = value.exports.get(name) ?? name;
    if (typeof edge !== 'string') {
      const path = target(value.file, edge.file); if (path) return implementation(module(path), edge.name, seen);
      return;
    }
    const imported = value.imports.get(edge);
    if (imported) { const path = target(value.file, imported.file); if (path) return implementation(module(path), imported.name, seen); return; }
    const bound = bindingNode(value, edge);
    if (bound) {
      const node = unwrap(bound);
      return node.type === 'Identifier' ? implementation(value, node.name, seen) : { value, node };
    }
    for (const star of value.stars) { const path = target(value.file, star); if (path) { const found = implementation(module(path), name, seen); if (found) return found; } }
  }
  /** The `.d.ts` that types a compiled file: beside it, or where its package keeps its types (`"types"`, `"typings"`, or
   * the `types` condition of `exports["."]`), at the same place under that folder as the file under its code folder
   * (`dist/button.js` → `types/button.d.ts`). Without this an installed component read from a package whose types sit
   * in their own folder had no props, so no variants ("Button has no variant for this" for a Button with three). */
  function declarationFor(file: string): string | undefined {
    const beside = file.replace(/\.[cm]?jsx?$/, '.d.ts');
    if (beside !== file && exists(beside)) return beside;
    if (beside === file) return undefined;
    for (let home = dirname(file); dirname(home) !== home; home = dirname(home)) {
      if (!existsSync(join(home, 'package.json'))) continue;
      let manifest: { types?: string; typings?: string; main?: string; module?: string; exports?: unknown };
      try { manifest = JSON.parse(readFileSync(join(home, 'package.json'), 'utf8')); } catch { return undefined; }
      const dot = (manifest.exports as Record<string, unknown> | undefined)?.['.'];
      const condition = (key: string) => dot && typeof dot === 'object' ? (dot as Record<string, unknown>)[key] : undefined;
      const types = [condition('types'), manifest.types, manifest.typings].find((entry): entry is string => typeof entry === 'string');
      const main = [condition('import'), condition('default'), condition('require'), manifest.module, manifest.main].find((entry): entry is string => typeof entry === 'string');
      if (!types) return undefined;
      const typesFile = resolve(home, types);
      if (main && resolve(home, main) === file) return exists(typesFile) ? typesFile : undefined;
      const codeFolder = main ? dirname(resolve(home, main)) : home;
      if (!(file + sep).startsWith(codeFolder + sep) && file !== codeFolder) return undefined;
      const mapped = join(dirname(typesFile), file.slice(codeFolder.length + 1)).replace(/\.[cm]?jsx?$/, '.d.ts');
      return exists(mapped) ? mapped : undefined;
    }
    return undefined;
  }
  function metadata(value: Module, name: string, node: Node): ComponentIdentity {
    const variants: Record<string, string[]> = {}, elements = new Set<string>(), classes = new Set<string>();
    // Props attached to this component only; unrelated components' axes do not leak.
    const propNames = new Set<string>();
    walk(node, item => { if (item.type === 'TSTypeReference' && item.typeName.type === 'Identifier') propNames.add(item.typeName.name); }, true);
    propNames.add(`${name.split('.')[0]}Props`);
    const declarationFile = declarationFor(value.file);
    const propSource = !value.types.size && declarationFile !== undefined ? module(declarationFile) : value;
    for (const propName of propNames) {
      const type = typeNode(propSource, propName); if (!type) continue;
      walk(type, item => {
        if (item.type !== 'TSPropertySignature' || !item.typeAnnotation) return;
        const axis = nodeName(item.key), choices = values(propSource, item.typeAnnotation.typeAnnotation);
        if (axis === 'as') for (const choice of choices) elements.add(choice);
        else if (choices.length && !['children', 'className', 'class'].includes(axis)) variants[axis] = choices;
      }, true);
    }
    const bindings = new Map([...value.bindings.keys()].map(id => [id, bindingNode(value, id)!]));
    walk(node, item => { if (item.type === 'VariableDeclarator' && item.id.type === 'Identifier' && item.init) bindings.set(item.id.name, item.init); });
    const visited = new Set<string>();
    function dependency(item: Node, collectClasses = true): void {
      item = unwrap(item);
      if (item.type === 'Identifier' && bindings.has(item.name) && !visited.has(item.name)) { visited.add(item.name); dependency(bindings.get(item.name)!, collectClasses); return; }
      const helper = item.type === 'CallExpression' ? memberName(item.callee) : '';
      const importedHelper = value.imports.get(helper)?.name ?? helper;
      if (item.type === 'CallExpression' && /(?:^|\.)(?:cva|tv)$/.test(importedHelper)) {
        for (const arg of item.arguments) walk(arg, part => {
          if (part.type !== 'Property' || nodeName(part.key) !== 'variants' || part.value.type !== 'ObjectExpression') return;
          for (const axis of part.value.properties) if (axis.type === 'Property' && axis.value.type === 'ObjectExpression') variants[nodeName(axis.key)] = axis.value.properties.flatMap(choice => choice.type === 'Property' ? [nodeName(choice.key)] : []);
        });
      }
      if (collectClasses && item.type === 'Literal' && typeof item.value === 'string') for (const token of item.value.split(/\s+/)) if (/^[\w-]+$/.test(token)) classes.add(token);
      if (collectClasses && item.type === 'TemplateLiteral') for (const quasi of item.quasis) for (const token of (quasi.value.cooked ?? '').split(/\s+/)) if (/^[\w-]+$/.test(token)) classes.add(token);
      for (const child of children(item)) dependency(child, collectClasses);
    }
    const rootOpenings: Node[] = [];
    function rootJsx(item: Node): void {
      item = unwrap(item);
      if (item.type === 'JSXElement') {
        // A portal (a library's `Popover.Portal`, or a wrapper of one such as shadcn's `DialogPortal`) renders no box of
        // its own: the component's root is what it contains.
        const tag = nodeName(item.openingElement.name);
        if (/(?:^|\.)\w*Portal$/.test(tag) && !item.openingElement.attributes.some(attr => attr.type === 'JSXAttribute' && ['className', 'class', 'style'].includes(nodeName(attr.name)))) { for (const child of item.children) rootJsx(child); return; }
        rootOpenings.push(item.openingElement); return;
      }
      if (item.type === 'JSXFragment') { for (const child of item.children) rootJsx(child); return; }
      if (item.type === 'ConditionalExpression') { rootJsx(item.consequent); rootJsx(item.alternate); return; }
      if (item.type === 'LogicalExpression') { rootJsx(item.right); return; }
      if (item.type === 'JSXExpressionContainer') rootJsx(item.expression);
    }
    // Compiled React/Base UI roots retain their literal host tag too.
    walk(node, part => {
      if (part.type !== 'CallExpression') return;
      const helper = memberName(part.callee), imported = value.imports.get(helper)?.name ?? helper;
      if (!/(?:^|\.)(?:useRenderElement|jsx|jsxs|createElement)$/.test(imported)) return;
      const first = part.arguments[0]; if (first?.type === 'Literal' && typeof first.value === 'string') elements.add(first.value);
    });
    const fn = functionNode(node, value);
    function returns(item: Node): void {
      if (isFunction(item) && item !== fn) return;
      if (item.type === 'ReturnStatement' && item.argument) { rootJsx(item.argument); return; }
      if (item === fn && (item.type === 'ArrowFunctionExpression') && item.body.type !== 'BlockStatement') { rootJsx(item.body); return; }
      for (const child of children(item)) returns(child);
    }
    if (fn) returns(fn);
    for (const item of rootOpenings) {
      if (item.type !== 'JSXOpeningElement') continue;
      const tag = nodeName(item.name);
      if (/^[a-z]/.test(tag)) elements.add(tag);
      else {
        const host = bindings.get(tag);
        if (host && ['Literal', 'ConditionalExpression'].includes(host.type)) walk(host, part => {
          if (part.type === 'Literal' && typeof part.value === 'string' && /^[a-z][a-z0-9-]*$/.test(part.value)) elements.add(part.value);
        });
        const found = implementation(value, tag);
        if (found) walk(found.node, part => {
          if (part.type === 'JSXOpeningElement' && /^[a-z]/.test(nodeName(part.name))) elements.add(nodeName(part.name));
          if (part.type === 'CallExpression') {
            const helper = memberName(part.callee), imported = found.value.imports.get(helper)?.name ?? helper;
            if (/(?:^|\.)(?:useRenderElement|jsx|jsxs|createElement)$/.test(imported)) {
              const first = part.arguments[0]; if (first?.type === 'Literal' && typeof first.value === 'string') elements.add(first.value);
            }
          }
        });
      }
      for (const attr of item.attributes) if (attr.type === 'JSXAttribute' && ['className', 'class'].includes(nodeName(attr.name)) && attr.value) dependency(attr.value);
    }
    // Inspect variant dependencies without mistaking child/label strings for root classes.
    visited.clear();
    dependency(node, false);
    const at = sourceSite(value, node.start, name);
    const classAttrs = rootOpenings.flatMap(item => item.type === 'JSXOpeningElement' ? item.attributes.filter(attr => attr.type === 'JSXAttribute' && ['className', 'class'].includes(nodeName(attr.name))) : []);
    // only the prop as given: the first parameter destructures it (a default at most), nothing in the body binds or
    // assigns it again (`className = cn('bg-surface', className)` is a look the component decides), the root is a host
    // tag (a wrapped <Surface> has a look of its own), and no class of the component's own is on the root
    const param = fn && 'params' in fn ? (fn.params as Node[])[0] : undefined;
    const fromProps = (name: string) => param?.type === 'ObjectPattern' && param.properties.some(p => p.type === 'Property' && nodeName(p.key) === name &&
      (p.value.type === 'Identifier' && p.value.name === name || p.value.type === 'AssignmentPattern' && p.value.left.type === 'Identifier' && p.value.left.name === name));
    let rebound = false;
    if (fn) walk(fn, part => {
      if (part.type === 'VariableDeclarator' && part.id.type === 'Identifier' && ['className', 'class'].includes(part.id.name)) rebound = true;
      if (part.type === 'AssignmentExpression' && part.left.type === 'Identifier' && ['className', 'class'].includes(part.left.name)) rebound = true;
    });
    const styledByCaller = !Object.keys(variants).length && !classes.size && !rebound && classAttrs.length > 0
      && rootOpenings.every(item => item.type === 'JSXOpeningElement' && /^[a-z]/.test(nodeName(item.name)))
      && classAttrs.every(attr => attr.type === 'JSXAttribute' && attr.value?.type === 'JSXExpressionContainer' &&
        attr.value.expression.type === 'Identifier' && ['className', 'class'].includes(attr.value.expression.name) && fromProps(attr.value.expression.name));
    const identity: ComponentIdentity = { name, source: { file: value.file, line: at.line }, variants, roots: { elements: [...elements].sort(), classes: [...classes].sort() }, ...(styledByCaller ? { styledByCaller } : {}) };
    rootRanges.set(identity, rootOpenings.flatMap(item => item.type === 'JSXOpeningElement' ? item.attributes.flatMap(attr =>
      attr.type === 'JSXAttribute' && ['className', 'class', 'style'].includes(nodeName(attr.name)) ? [{ file: value.file, start: attr.start, end: attr.end }] : []) : []));
    const fingerprint = new Set<string>(), recipes: ClassRecipe[] = [];
    const helpers = classHelperRegistry(config.classHelpers);
    for (const opening of rootOpenings) if (opening.type === 'JSXOpeningElement') for (const attr of opening.attributes) {
      if (attr.type !== 'JSXAttribute' || !['className', 'class'].includes(nodeName(attr.name)) || !attr.value) continue;
      const read = readClassRecipes(attr.value, helpers, id => bindings.get(id), id => value.imports.get(id)?.name ?? id);
      const defaults = read.filter(recipe => recipe.default);
      for (const recipe of defaults.length ? defaults : read) for (const token of recipe.classes) fingerprint.add(token);
      recipes.push(...read.filter(recipe => Object.keys(recipe.variants).length));
    }
    if (recipes.length) identity.recipes = recipes;
    // an identity outlives this build and is shared by thousands of graphs: its strings go through the table once, here
    internAll(identity);
    fingerprintClasses.set(identity, [...fingerprint].sort().map(intern));
    return identity;
  }
  function local(value: Module, name: string, seen: Set<string>): ComponentIdentity | undefined {
    const key = `${value.file}:${name}`;
    if (seen.has(key)) return;
    const cached = identities.has(key) ? identities.get(key) : memory?.identities?.get(key);
    if (cached !== undefined) {
      identities.set(key, cached);
      if (cached) {
        const ranges = memory?.rootRanges?.get(cached), classes = memory?.fingerprintClasses?.get(cached);
        if (ranges) rootRanges.set(cached, ranges);
        if (classes) fingerprintClasses.set(cached, classes);
      }
      return cached ?? undefined;
    }
    seen = new Set([...seen, key]);
    const [base, ...parts] = name.split('.'), edge = value.imports.get(base!);
    if (edge) {
      const path = target(value.file, edge.file); if (!path) return;
      const found = exported(path, [edge.name === '*' ? '' : edge.name, ...parts].filter(Boolean).join('.'), seen);
      // Positive aliases are stable within this graph. Do not cache misses:
      // cycles and newly selected re-exports can change their interpretation.
      if (found) identities.set(key, found);
      return found;
    }
    // the index answers whether the name is declared here; the tree is parsed only when it is
    if (!value.bindings.has(base!)) return;
    const bound = bindingNode(value, base!); if (!bound) return;
    let node = unwrap(bound), publicName = [...value.exports].find(([exported, local]) => exported !== 'default' && local === base)?.[0] ?? base!;
    if (publicName === 'default') publicName = basename(value.file).replace(/\.[cm]?[jt]sx?$/, '').replace(/(?:^|-)([a-z])/g, (_, letter: string) => letter.toUpperCase());
    if (node.type === 'Identifier') return local(value, [node.name, ...parts].join('.'), seen);
    // Compound components: object namespaces and Object.assign(Root, { Root, Screen }).
    if (node.type === 'ObjectExpression' || node.type === 'CallExpression' && memberName(node.callee) === 'Object.assign') {
      const object = node.type === 'ObjectExpression' ? node : node.arguments.find(arg => arg.type === 'ObjectExpression');
      const part = parts.shift();
      const property = object?.type === 'ObjectExpression' && object.properties.find(item => item.type === 'Property' && nodeName(item.key) === part);
      const child = property && property.type === 'Property' ? property.value : !part && node.type === 'CallExpression' ? node.arguments[0] : undefined;
      if (!child) { identities.set(key, null); return; }
      if (child.type === 'Identifier') {
        const childBound = bindingNode(value, child.name);
        if (childBound) node = unwrap(childBound); else return local(value, child.name, seen);
      } else node = unwrap(child);
      publicName += part ? `.${part}` : '';
    } else if (parts.length) { identities.set(key, null); return; }
    const body = functionNode(node, value);
    let hasReact = false;
    if (body) walk(body, item => {
      const call = item.type === 'CallExpression' ? memberName(item.callee) : '';
      if (item.type === 'JSXElement' || item.type === 'CallExpression' && /(?:^|\.)(?:jsx|jsxs|createElement)$/.test(value.imports.get(call)?.name ?? call)) hasReact = true;
    });
    if (!hasReact) { identities.set(key, null); return; }
    if (selectedFile(value.file)) {
      const identity = metadata(value, publicName, node); identities.set(key, identity); return identity;
    }
    // A local forwarding wrapper retains the design-system identity. Only a
    // parameter's className/class or a props spread qualifies; a literal does not.
    const parameters = new Set<string>(), classParameters = new Set<string>();
    if (body && (body.type === 'FunctionDeclaration' || body.type === 'FunctionExpression' || body.type === 'ArrowFunctionExpression')) for (const param of body.params) {
      const pattern = param.type === 'AssignmentPattern' ? param.left : param;
      if (pattern.type === 'Identifier') parameters.add(pattern.name);
      if (pattern.type === 'ObjectPattern') for (const prop of pattern.properties) {
        if (prop.type === 'RestElement' && prop.argument.type === 'Identifier') parameters.add(prop.argument.name);
        else if (prop.type === 'Property' && ['className', 'class'].includes(nodeName(prop.key))) {
          const id = prop.value.type === 'AssignmentPattern' ? prop.value.left : prop.value;
          if (id.type === 'Identifier') classParameters.add(id.name);
        }
      }
    }
    let found: ComponentIdentity | undefined;
    if (body) walk(body, item => {
      if (item.type !== 'JSXOpeningElement') return;
      let forwarding = false;
      for (const attr of item.attributes) {
        if (attr.type === 'JSXSpreadAttribute' && attr.argument.type === 'Identifier' && parameters.has(attr.argument.name)) forwarding = true;
        if (attr.type === 'JSXAttribute' && ['className', 'class'].includes(nodeName(attr.name)) && attr.value) walk(attr.value, part => {
          if (part.type === 'Identifier' && classParameters.has(part.name)) forwarding = true;
          if (part.type === 'MemberExpression' && part.object.type === 'Identifier' && parameters.has(part.object.name) && ['className', 'class'].includes(nodeName(part.property))) forwarding = true;
        });
      }
      if (forwarding) found ??= local(value, nodeName(item.name), seen);
    });
    identities.set(key, found ?? null); return found;
  }
  const usages = new Map<string, Usage[]>(), used = new Map<string, ComponentIdentity>(), mounts: ComponentMount[] = [];
  const elements: ElementIdentity[] = [], elementsByFile = new Map<string, ElementIdentity[]>();
  const elementLocations = new Map<string, Map<number, ElementIdentity | undefined>>();
  const callerLocations = new Map<string, Map<number, ComponentIdentity | undefined>>();
  const sourceFiles = files.filter(file => /\.[jt]sx?$/.test(file));
  for (const [index, file] of sourceFiles.entries()) {
    if (index % 32 === 0) profileProgress('phase:components', { current: index, total: sourceFiles.length });
    const value = module(file), ranges: Usage[] = [];
    function scan(node: Node, inherited?: ComponentIdentity, shadowed = new Set<string>(), ancestors: ComponentMount['ancestors'] = []): void {
      // Block/function bindings shadow imports; don't infer ownership from a name.
      let shadows = shadowed;
      if (isFunction(node)) {
        shadows = new Set(shadowed);
        if (node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') for (const param of node.params) walk(param, part => { if (part.type === 'Identifier') shadows.add(part.name); });
      }
      if (node.type === 'BlockStatement') {
        shadows = new Set(shadows);
        for (const item of node.body) if (item.type === 'VariableDeclaration') for (const binding of item.declarations) if (binding.id.type === 'Identifier') shadows.add(binding.id.name);
      }
      if (node.type === 'JSXElement') {
        const opening = node.openingElement, tag = nodeName(opening.name);
        let component = inherited ?? (!shadows.has(tag.split('.')[0]!) ? local(value, tag, new Set()) : undefined);
        const render = opening.attributes.find(attr => attr.type === 'JSXAttribute' && nodeName(attr.name) === 'render');
        // A design-system render target lends its identity to the primitive host.
        if (!component && render?.type === 'JSXAttribute' && render.value?.type === 'JSXExpressionContainer' && render.value.expression.type === 'JSXElement') component = local(value, nodeName(render.value.expression.openingElement.name), new Set());
        const element: ElementIdentity = { start: opening.start, end: opening.end, tag, site: sourceSite(value, opening.start, `<${tag}>`),
          styling: opening.attributes.flatMap(attr => attr.type === 'JSXAttribute' && ['className', 'class', 'style'].includes(nodeName(attr.name)) ? [{ start: attr.start, end: attr.end }] : []),
          ...(component ? { component } : {}) };
        elements.push(element);
        const fileElements = elementsByFile.get(file) ?? [];
        fileElements.push(element); elementsByFile.set(file, fileElements);
        const classes: string[] = [];
        for (const attr of opening.attributes) if (attr.type === 'JSXAttribute' && ['className', 'class'].includes(nodeName(attr.name)) && attr.value?.type === 'Literal' && typeof attr.value.value === 'string') classes.push(...attr.value.value.split(/\s+/));
        if (component) {
          used.set(`${component.source.file}:${component.name}`, component);
          mounts.push({ component, classes, ancestors });
          const props: Record<string, string> = {};
          for (const attr of opening.attributes) if (attr.type === 'JSXAttribute' && attr.value) {
            const literal = attr.value.type === 'JSXExpressionContainer' ? attr.value.expression : attr.value;
            if (literal.type === 'Literal' && (typeof literal.value === 'string' || typeof literal.value === 'boolean')) props[nodeName(attr.name)] = String(literal.value);
          }
          for (const attr of opening.attributes) if (attr.type === 'JSXAttribute' && ['className', 'class', 'style'].includes(nodeName(attr.name))) ranges.push({ start: attr.start, end: attr.end, component, site: sourceSite(value, opening.start, `<${tag}>`), classes, props });
        }
        for (const attr of opening.attributes) if (attr.type === 'JSXAttribute' && attr.value) scan(attr.value, nodeName(attr.name) === 'render' ? component : undefined, shadows, ancestors);
        for (const child of node.children) scan(child, undefined, shadows, [...ancestors, { element: tag, classes }]);
        return;
      }
      for (const child of children(node)) scan(child, inherited, shadows, ancestors);
    }
    if (value.jsx) scan(tree(value));
    usages.set(file, ranges);
  }
  profileProgress('phase:components', { current: sourceFiles.length, total: sourceFiles.length });
  // Imitation needs identities even when every caller hand-builds the component.
  // Local UI directories also supply static recipes, even without a resolved
  // caller import (e.g. a Vite-only alias). Keep other unused identities opt-in.
  const knownIdentities = new Set(identities.values());
  const fingerprints = Object.keys(config.imitation ?? {});
  if ((includeUnused || fingerprints.length) && files[0]) for (const specifier of [...packages, ...prefixes]) { const path = target(files[0], specifier); if (path) module(path); }
  for (const directory of discoveryDirectories) {
    let discovered = memory?.batch?.directories.get(directory);
    if (!discovered) { discovered = componentFiles(directory); memory?.batch?.directories.set(directory, discovered); }
    watchedDirectories.set(directory, discovered);
    for (const file of discovered) module(file);
  }
  if (includeUnused || discoveryDirectories.length) {
    // A selected module's exports resolve the same way for every file of a build: the server builds the graph one file
    // at a time, and each of thousands of files enumerated every component module again (4 s of a 13 s graph on a
    // 3,600-file app). The first enumeration of a module records what it added; the rest replay it.
    const enumerated = memory?.batch?.enumerated;
    for (const value of modules.values()) if (selectedFile(value.file)) {
      const kept = enumerated?.get(value.file);
      if (kept) {
        // as local() does for an identity it finds cached: the ranges and classes the session kept for it, if any
        for (const [key, identity] of kept.identities) {
          if (identities.has(key)) continue;
          identities.set(key, identity);
          if (!identity) continue;
          const ranges = memory?.rootRanges?.get(identity), classes = memory?.fingerprintClasses?.get(identity);
          if (ranges && !rootRanges.has(identity)) rootRanges.set(identity, ranges);
          if (classes && !fingerprintClasses.has(identity)) fingerprintClasses.set(identity, classes);
        }
        for (const path of kept.stars) { selected.add(path); module(path); }
        continue;
      }
      const before = enumerated && new Set(identities.keys());
      const stars: string[] = [];
      for (const name of value.exports.keys()) if (name !== '*') exported(value.file, name, new Set());
      for (const star of value.stars) { const path = target(value.file, star); if (path) { stars.push(path); selected.add(path); module(path); } }
      if (enumerated && before) enumerated.set(value.file, { stars, identities: [...identities].filter(([key]) => !before.has(key)) });
    }
  } else if (fingerprints.length) {
    for (const value of modules.values()) if (selectedFile(value.file)) for (const name of fingerprints) exported(value.file, name, new Set());
  }
  const components = [...new Map([...identities.values()].flatMap(value => value && (includeUnused || fingerprints.length || knownIdentities.has(value) || value.recipes?.length) ? [[`${value.source.file}:${value.name}`, value] as const] : [])).values()];
  const retained = new Set(components);
  for (const identity of rootRanges.keys()) if (!retained.has(identity)) rootRanges.delete(identity);
  for (const identity of fingerprintClasses.keys()) if (!retained.has(identity)) fingerprintClasses.delete(identity);
  const sourceTokens = new Map<string, { classes: Set<string>; variables: Set<string> }>();
  if (includeUnused) for (const file of new Set(components.map(component => component.source.file))) {
    const inventory = { classes: new Set<string>(), variables: new Set<string>() };
    walk(tree(module(file)), item => {
      const texts = item.type === 'Literal' && typeof item.value === 'string' ? [item.value] : item.type === 'TemplateLiteral' ? item.quasis.map(quasi => quasi.value.cooked ?? '') : [];
      for (const text of texts) {
        for (const token of text.split(/\s+/)) if (token) inventory.classes.add(token);
        for (const name of references(text)) inventory.variables.add(name);
      }
    });
    sourceTokens.set(file, inventory);
  }
  // positions are only ever asked about in the files this graph scanned (its elements and usages); a graph built one
  // file at a time touches every file of the component folders, and the server keeps thousands of graphs
  const sourceLines = new Map(sourceFiles.flatMap(file => { const value = modules.get(file); return value ? [[file, value.lineStarts] as const] : []; }));
  // what the graph keeps (tags, names, props, classes, sites) is cut from the files' text: keep the table's copies
  // identities, their root ranges and fingerprint classes were kept once when they were made (metadata above)
  internAll([elements, [...usages.values()], mounts]);
  for (const item of sourceTokens.values()) { item.classes = new Set([...item.classes].map(intern)); item.variables = new Set([...item.variables].map(intern)); }
  const graph: ComponentGraph = { diagnostics, root, components, used: [...used.values()], usages, mounts, elements, rootRanges, fingerprintClasses, sourceTokens, designSources: [...new Set([...directories, ...selected])],
    element(site) {
      const lines = sourceLines.get(site.file); if (!lines) return;
      const offset = lines[site.line - 1]! + site.column - 1;
      const locations = elementLocations.get(site.file) ?? new Map<number, ElementIdentity | undefined>();
      elementLocations.set(site.file, locations);
      if (locations.has(offset)) return locations.get(offset);
      // Nested JSX in render/style expressions belongs to the smallest opening.
      const found = elementsByFile.get(site.file)?.filter(item => item.styling.some(range => offset >= range.start && offset < range.end)).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
      locations.set(offset, found); return found;
    },
    selection(declaration) {
      const file = declaration.site.file, lines = sourceLines.get(file); if (!lines) return;
      const offset = lines[declaration.site.line - 1]! + declaration.site.column - 1;
      return usages.get(file)?.find(item => offset >= item.start && offset < item.end)?.props;
    },
    caller(declaration) {
      const file = declaration.site.file, lines = sourceLines.get(file); if (!lines) return;
      const offset = lines[declaration.site.line - 1]! + declaration.site.column - 1;
      const locations = callerLocations.get(file) ?? new Map<number, ComponentIdentity | undefined>();
      callerLocations.set(file, locations);
      if (locations.has(offset)) return locations.get(offset);
      const usage = usages.get(file)?.find(item => offset >= item.start && offset < item.end);
      const component = usage?.component.source.file === file ? undefined : usage?.component;
      locations.set(offset, component);
      if (usage) return component;
      // Literal constants retain definition and usage sites. The usage range is
      // authoritative: definitions outside an attribute are not callers.
      return;
    },
  };
  if (!diagnostics.length) cache?.write(graph, new Map([...modules].map(([file, value]) => [file, value.lineStarts])), watchedFiles, watchedDirectories, resolutions, contexts);
  if (memory && !overrides.size) {
    memory.identities ??= new Map(); memory.rootRanges ??= new Map(); memory.fingerprintClasses ??= new Map();
    for (const [key, identity] of identities) memory.identities.set(intern(key), identity);
    for (const [identity, ranges] of rootRanges) memory.rootRanges.set(identity, ranges);
    for (const [identity, classes] of fingerprintClasses) memory.fingerprintClasses.set(identity, classes);
  }
  // The graph's methods close over this call's scope, and the server keeps one graph per file: empty what only the
  // build needed, or each of thousands of graphs holds its own copy of the lookups it made.
  modules.clear(); trees.clear(); identities.clear(); selected.clear(); watchedFiles.clear(); watchedDirectories.clear(); contexts.clear();
  if (!memory?.batch) resolutions.clear();
  return graph;
}
