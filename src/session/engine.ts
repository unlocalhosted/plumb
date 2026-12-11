import { importSpecifiers } from '../collect/import-lexer.js';
import { tracked as trackedResolver } from '../collect/resolved.js';
import { threadLimits } from '../native-memory.js';
import { getHeapStatistics } from 'node:v8';
import { resolverCount } from '../collect/resolved.js';
import { environment, stateDirectory, statePath, configurationNames, isLedgerPath, cacheDirectory, ignoreCache, buildId } from '../paths.js';
import { resolutionsChanged } from '../collect/resolved.js';
import { importSignature } from '../collect/entries.js';
import type { Resolutions } from '../collect/resolved.js';
import { atomicWrite } from '../atomic-write.js';
import type { KeptStats } from './kept.js';
import { readFileSync, watch } from 'node:fs';
import { createHash } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { ChangeLog, byLine, hunks, locate, mintId } from './changes.js';
import type { ChangeRecord, TraceEntry } from './changes.js';
import type { FSWatcher } from 'node:fs';
import { stat, lstat, readdir, readFile, realpath, rm, appendFile, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { Worker } from 'node:worker_threads';
import { EventEmitter } from 'node:events';
import { glob, isDynamicPattern } from 'tinyglobby';
import type { CheckOptions } from '../index.js';
import type { Report } from '../report.js';
import { drawn } from '../report.js';
import type { TryOptions } from '../try.js';
import { errorCode, errorMessage, UsageError } from '../errors.js';
import type { ErrorCode } from '../errors.js';
import { ledgerCommand } from '../ledger/commands.js';
import { findingGroups } from '../ledger/keys.js';
import { ledgerPath } from '../ledger/store.js';
import { sourceHash } from '../collect/cache.js';
import { matchesPath } from '../collect/pattern.js';
import { lineStarts, sourceSite } from '../collect/source.js';
import { PROPERTIES, cssErrors, cssValueSafe, locateStyle } from '../styles/index.js';
import { compileScss } from '../styles/sass.js';
import type { ClassPlace, Edit, Evidence, ReadFile, StyleContext } from '../styles/index.js';
import { parseSync } from 'oxc-parser';
import type { ClassTraceLimit } from '../collect/computed.js';
import type { StructuredEdit, RefusedSite } from '../surfaces/edits.js';
import { isComponentJSX, jsxLocation, jsxAuthoredOwner, positionKind, sourcePaths } from './source-location.js';
import type { PositionKind } from './source-location.js';
import { parseStamp, stampHash } from '../stamp.js';
import { elementProps, setJsxProp, setProp, swapClasses } from './props.js';
import { loadClassCss, projectSpell, styledEdit, type StyledEdit } from './styled-css.js';
import { classSites, pinWrite, pinnedString } from './class-site.js';
import type { Located, ModuleFacts, PinWrite } from './class-site.js';
import { projectModules } from './modules.js';
import type { ClassString } from './props.js';
import type { ClassSiteAnswer } from './class-site.js';
import type { SpacingUnit } from './props.js';
import { ancestorWith, indexSource } from '../structure/index.js';
import type { StructureEntry } from '../structure/index.js';
import type { Props, RoleOverrides } from './props.js';
import type { ProjectSpec } from '../craft-spec.js';
import { readText, textSites } from './text.js';
import { addTokens, topBlocks } from '../onboarding/write.js';
import { loadConfig } from '../config.js';
import { readSource, stale, staleFile, withEol, withRollback, writeSource } from '../write/source-file.js';
import type { SourceText, Written } from '../write/source-file.js';
import { isTypeProp, proposeTypeRoles, px } from '../rules/type-roles.js';
import { renameInText, renamesVariables, validRenameMap } from '../rules/colour-rename.js';
import type { RoleOverride, TypeBundle, TypeClass, TypeMember, TypeProposal } from '../rules/type-roles.js';
import { classEdit } from '../messages.js';
import { useFor } from '../rules/provenance.js';
import { atSite } from '../surfaces/sites.js';
import { resolveTextAt, textTargets } from './text-at.js';
import type { TextAtResult } from './text-at.js';
import { containsPath, ownSourcePath, sourceBoundary, sourcePath } from '../source-boundary.js';
import { indexJSX, indexPath } from '../hosts/source-stamping.js';
import type { IndexRow } from '../hosts/source-stamping.js';
import { forgetProjectFacts } from '../project-facts/index.js';
import { encodeJSXText, encodeTextLiteral, textWriteErrors } from './text-encoding.js';
import type { TextResult } from './text.js';
import { tracedWrites } from './methods.js';
import { projectCensus } from '../census.js';
import type { CensusIcon } from '../census.js';
import { installedIconSets } from './icon-sets.js';
import type { InstalledIconSet } from './icon-sets.js';
import { indexProject } from '../recipes/project.js';
import type { ProjectIndex } from '../recipes/project.js';
import { recipesPlan, recipesPreview, recipesView } from '../recipes/service.js';
import { darkPairs, planRoles } from '../onboarding/dark-pairs.js';
import type { DarkPairs } from '../onboarding/dark-pairs.js';
import type { PlanParams, RecipeContext } from '../recipes/service.js';
export type { TextRun, TextResult } from './text.js';

/** How long a file a question confirmed on disk counts as confirmed, while the native watcher reports nothing. */
const CONFIRMED_FOR = 2000;
export interface SessionOptions extends CheckOptions { watch?: boolean; pollInterval?: number; polling?: boolean; /** false: do not keep the reading table for the next start */ keep?: boolean; /** true: read only what the questions asked need, the rest when a whole-app question comes (engine.ts focus); the hosts and the page check's server set it. PLUMBER_PAGE_FIRST=1 or 0 overrides */ pageFirst?: boolean; /** ms of quiet before it is written (default 5000) */ keepAfter?: number;
  /** Maximum wait before read execution, in milliseconds (default 5000). */
  readQueueMs?: number
}
export interface SiteResult { file: string; line: number; column?: number; declarations: Report['declarations']; findings: Report['findings'];
  /** read before the whole-app report was built: judged with its own file, or with the page's files; a finding's places
   * in other files come once the report is there */
  scope?: 'file' | 'page' }
export type ManyCall = { method: 'resolveSource'; args: Parameters<Session['resolveSource']> } | { method: 'site'; args: Parameters<Session['site']> } | { method: 'classes'; args: Parameters<Session['classes']> } | { method: 'structure'; args: Parameters<Session['structure']> } | { method: 'sourceIndex'; args: Parameters<Session['sourceIndex']> };
export type ManyResult = { value: unknown } | { error: string; usage: boolean; code: ErrorCode };
export interface EditsResult { revision: number; file: string; hash: string; edits: StructuredEdit[]; refused: RefusedSite[] }
export interface ClassesResult {
  revision: number; file: string; line: number; column: number;
  classes: { token: string; ambiguous: boolean; sites: (SiteResult & { column: number; hash: string; edits: StructuredEdit[] })[] }[];
  unattributed: string[];
  /** Rendered tokens whose attribution is incomplete because a hard limit stopped tracing. */
  limited: string[];
  /** Hard limits encountered during this trace; never includes elapsed time. */
  limits: ClassTraceLimit[];
}
export interface ApplyTextOptions { file: string; hash: string; run: string; from: string; to: string }
export interface ApplyTextAtOptions { file: string; hash: string; id: string; from: string; to: string }
export interface ApplyOptions { file: string; hash: string; edits: { id: string }[] }
/** Names one recorded write so it can be undone after the fact. */
export interface UndoHandle { id: string; file: string; label: string }
export interface AcceptOptions { rule: string; sites: { file: string; line: number; column: number; text: string }[]; why: string }
export interface AcceptResult { accepted: number }
/** One stamped element of a page: its stamp (file:line:column#hash), its tag, and its rendered classes when it has any. */
export interface PageItem { stamp: string; tag: string; classes?: string }
export interface PageEntry {
  stamp: string; tag: string; classes?: string;
  status: 'ready' | 'unplaced';
  file?: string; line?: number; column?: number; component?: string; usage?: true; outsideSource?: true;
  /** the reading at that JSX, as GET site answers it, less what only an opened finding needs (report.ts drawn):
   * its edits (asked for with `edits`) and its ledger keys */
  site?: Pick<SiteResult, 'declarations' | 'findings'>;
  /** the trace of the element's classes when the JSX declares none, as GET classes answers it, its findings as a
   * page draws them (report.ts drawn); each site still carries its own structured edits */
  traced?: ClassesResult;
  /** served from the page cache: nothing was analysed for it */
  cached?: true;
}
export interface PageResult { revision: number; items: PageEntry[] }
/** One measured text element of a page: its stamp and tag, whether it sits in a list, and its computed type values. */
export interface CensusEntry { stamp: string; tag: string; list?: boolean; /** its own words are a figure (digits, signs, a mark, at most a two-letter unit) */ number?: boolean; /** it is, or sits inside, something you press, or a form label */ control?: boolean; /** its own words are a sentence (more than one word, ending in . ! or ?) */ sentence?: boolean; /** elements rendered from this stamp, when the census is already one per stamp */ elements?: number; computed?: { size?: number | null; lineHeight?: number | null; letterSpacing?: number | null; weight?: number | null; transform?: string | null } }
export interface SystemOptions { files?: string[]; census?: CensusEntry[]; /** "project": the ladder from every route's text (src/census.ts), the page's own census read over it */ scope?: 'page' | 'project'; /** the page's route, whose kept entries its own census replaces */ route?: string; exclude?: string[]; /** the owner's decisions per role, as config.system.type.roles, for a dry run */ roles?: Record<string, { size?: number; lineHeight?: number; letterSpacing?: number; weight?: number; compact?: { lineHeight: number } }> }
export type SystemWrite = { tokens: (TypeProposal['write']['tokens'][number] & { file: string; hash: string })[]; css: { file: string; hash: string; css: string }[]; swaps: (TypeProposal['write']['swaps'][number] & { hash: string })[] };
export interface SystemResult { revision: number; proposal: Omit<TypeProposal, 'write'> & { write: SystemWrite } }
export interface CssOptions { file: string; hash: string; css: string }
export interface PlacesResult { revision: number; files: { file: string; hash: string | null; findings: Report['findings']; declarations: Report['declarations'] }[] }
/** A whole cause: every place in the project with this class under this rule, each rewritten for the chosen token (its name as the finding lists it) or class. */
export interface Cause { rule: string; text: string; choice: string }
export type CauseSwap = { cause: Cause; file?: string };
/** What follows a new token once it is in the theme: its class at every place of a cause, or per-element swaps (a craft suggestion has no source rule). Neither is written when the token is refused. */
export type TokenThen = CauseSwap | { swaps: SwapsOptions[] };
export interface RenameOptions { /** old name → new name, without `--color-` */ map: Record<string, string> }
export interface RenameResult { revision: number; files: { file: string; ok: boolean; uses: number; error?: string }[]; uses: number; byName: Record<string, number>; undo: UndoHandle[]; labels: string[] }
export interface ApplyAllOptions { tokens?: (Omit<TokenOptions, 'then'> & { then?: TokenThen })[]; /** stylesheet blocks appended to the theme after the tokens (a type role's @utility) */ css?: CssOptions[]; swaps?: (SwapsOptions | CauseSwap)[]; accepts?: AcceptOptions[] }
export interface ApplyAllResult {
  results: {
    tokens: { name: string; ok: boolean; error?: string; code?: ErrorCode }[];
    css: { file: string; ok: boolean; written: boolean; error?: string; code?: ErrorCode }[];
    /** one entry per file; a whole cause carries the places it found in all, and the cause it answers */
    swaps: { file: string; ok: boolean; applied: string[]; refused: RefusedSwap[]; places?: number; cause?: Cause; /** the token this swap followed */ token?: string; error?: string; code?: ErrorCode }[];
    accepts: { rule: string; ok: boolean; accepted: number; error?: string; code?: ErrorCode }[];
  };
  undo: UndoHandle[];
  labels: string[];
}
export interface RefusedSwap { line: number; column: number; from: string; to: string; reason: string }
export interface ApplyResult { revision: number; file: string; hash: string; applied: string[]; remaining: Report['findings']; undo: UndoHandle; /** swaps: the places that could not be written, each with its reason; the others were. */ refused?: RefusedSwap[] }
export interface PropsResult extends Props { file: string; line: number; column: number; hash: string }
export interface SetOptions { file: string; hash: string; line: number; column: number; key: string; token: string; /** the string of the element's className to set it in, when the class is under a condition (a ternary's branch) */ at?: { line: number; column: number } }
/** One token's name, value and why as the theme may hold them: one declaration's worth of CSS, nothing that could end
 * the declaration, open or close a block, start a comment or leave a string open (topBlocks is the last guard). */
function checkToken(name: string, value: string, why: unknown): void {
  if (!/^--[a-z][a-z0-9-]*$/.test(name)) throw new UsageError('A token name is --family-name, in lowercase.');
  const clean = value.trim();
  if (!/^[^;{}<>\r\n\\]{1,160}$/.test(clean) || /\/\*|\*\//.test(clean) || (clean.split('"').length - 1) % 2 || (clean.split("'").length - 1) % 2) throw new UsageError('A token value is one CSS value, under 160 characters.');
  if (why !== undefined && (typeof why !== 'string' || /[\r\n*]/.test(why) || why.length > 120)) throw new UsageError('A token why is one short line.');
}
/** A write may never leave a source file that parses worse than it did: every writer's last guard. */
function parsesAsBefore(file: string, before: string, next: string): void {
  if (!/\.[cm]?[jt]sx?$/.test(file)) return;
  const errors = (text: string) => { try { return parseSync(file, text).errors.length; } catch { return Infinity; } };
  if (errors(next) > errors(before)) throw new UsageError('The change would leave the file unable to parse, so nothing was written.');
}

export interface PropEditOptions { file: string; hash: string; line: number; column: number; name: string; value: string | number | boolean }
/** What the source says an element is (docs/briefs/craft-hard-rules.md, structure). */
export interface StructureResult {
  file: string; line: number; column: number; hash: string;
  component: string; source: string | null; library: string | null; role: StructureEntry['role']; props: StructureEntry['props']; handlers: string[];
  /** For a tooltip: the provider whose delays it follows (the one above it in its file, else the project's only one). */
  provider?: { file: string; line: number; column: number; hash: string; component: string; library: string | null; props: StructureEntry['props'] };
}
/** GET class-site: where each class of an element is written, and the hash of every file a site is in. */
export interface ClassSiteResult extends ClassSiteAnswer { revision: number; file: string; hash: string; hashes: Record<string, string> }
/** A pinned string's element as class-site was asked about it: the element and its chain, when the string was reached
 * through the element's usages (a prop other than className at a usage, `styles.root`). Without it the string must be one
 * the written element reaches on its own. */
/** A usage above an element, as the overlay names it (class-site's chain). */
export interface ChainLink { file: string; line: number; column: number }
export interface PinOrigin { file: string; line: number; column: number; chain?: { file: string; line: number; column: number }[] }
export interface SwapsOptions { file: string; hash: string; edits: { line: number; column: number; from: string; to: string; /** the plain string the change is made in (class-site's string.line and string.column), when it is not the element's own */ at?: { line: number; column: number }; of?: PinOrigin }[] }
/** A new token for the theme (a craft suggestion of kind token), then the class that uses it (docs/briefs/craft-spec.md §4). */
export interface TokenOptions { file: string; hash: string; name: string; value: string; why?: string; then?: SwapOptions }
export interface TokenResult { revision: number; file: string; hash: string; applied: string[]; written: boolean; undo: UndoHandle | null; then?: ApplyResult }
/** Several tokens into one theme file as one guarded write: each token stands alone (already there → fine, clashes → its own refusal). */
export interface TokensOptions { file: string; hash: string; tokens: { name: string; value: string; why?: string }[] }
/** A design system settled on the project page, written as plain edits to token definitions (system-review.js): in
 *  each file, values set on tokens that are there (an old name now pointing at the scale, a rounded step) and tokens
 *  added after one that is there. Nothing is renamed or deleted, so every place that uses a token keeps working. */
export interface SystemApplyOptions { files: { file: string; set: { name: string; value: string }[]; add: { after: string; name: string; value: string }[] }[]; label?: string }
export interface SystemApplyResult { revision: number; written: { file: string; set: number; added: number }[]; undo: UndoHandle | null }
export interface TokensResult { revision: number; file: string; hash: string; applied: string[]; written: boolean; undo: UndoHandle | null; results: { name: string; ok: boolean; written: boolean; error?: string }[] }
export interface SwapOptions { file: string; hash: string; line: number; column: number; from: string; to: string; at?: { line: number; column: number }; of?: PinOrigin; /** the backgrounds behind the element as judged, `|`-joined (styled-css.ts) */ surface?: string }
export interface UndoResult { revision: number; file: string; hash: string; undone: string; remaining: Report['findings'] }
export interface HistoryEntry { id: string; file: string; line: number; label: string; at: string; /** the file was changed outside React Plumber since this write, so it can't be undone */ stale?: true; /** a write made as one over several files (a recipe's theme and element): every file it changed */ files?: string[] }
/** One file write. Writes made as one are a batch (Session.batches): history lists them as one entry, undo takes them back together. */
interface Recorded extends Omit<HistoryEntry, 'files'> { path: string; before: string; hashAfter: string }
/** Writes made as one (a recipe's theme and element): its own id and label, and its members' ids, oldest first. */
interface Batch { label: string; members: string[] }
const historyLimit = 20;
/** What a caller tags a write with (POST body `trace`): a group several calls share, and anything to read back with each change. */
export interface TraceTag { group?: string; meta?: unknown }
export interface UndoChangesResult { revision: number; undone: string[]; undo: UndoHandle[]; files: Record<string, string> }
/** The writes a tag can follow: every change they record carries it. */
const shorten = (text: string) => { const one = text.replace(/\s+/g, ' ').trim(); return one.length > 40 ? one.slice(0, 39) + '…' : one; };
/** A label names only what changed: the words both sides share at the start and the end are left out. */
function changed(from: string, to: string, quote = '“”'): string {
  const a = from.split(/\s+/).filter(Boolean), b = to.split(/\s+/).filter(Boolean);
  let head = 0; while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0; while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const wrap = (words: string[]) => quote ? `${quote[0]}${shorten(words.join(' '))}${quote[1]}` : shorten(words.join(' ')) || '—';
  return `${wrap(a.slice(head, a.length - tail))} → ${wrap(b.slice(head, b.length - tail))}`;
}
export type SourceResolution = { file: string; line?: number; column?: number; hash?: string; component?: string; authoredOwner?: boolean; usage?: true } | { library: true; untracked?: string } | { refused: 'not-jsx'; at: PositionKind } | { refused: 'source-mismatch' };
const ignored = ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**', '**/.next/**', '**/.cache/**', '**/.plumb-cache/**', '**/.plumber/cache/**', '**/.plumb/cache/**'];
/** A position computed on one text, in the text that replaced it: moved past the runs changed before it; null when it
 * lies inside a changed run (its place was rewritten) or past the end. */
function relocate(before: string, after: string, moves: ReturnType<typeof hunks>, line: number, column: number): { line: number; column: number } | null {
  const start = lineStarts(before)[line - 1];
  if (start === undefined) return null;
  const offset = start + column - 1;
  let delta = 0;
  for (const h of moves) {
    if (offset < h.start) break;
    if (offset < h.end) return null;
    delta += h.to.length - h.from.length;
  }
  const moved = offset + delta, starts = lineStarts(after);
  if (moved > after.length) return null;
  let at = 0; while (at + 1 < starts.length && starts[at + 1]! <= moved) at++;
  return { line: at + 1, column: moved - starts[at]! + 1 };
}
const tracked = (file: string) => /\.(?:[cm]?[jt]sx?|css|json|jsonl)$/.test(file) && !/(?:^|\/)(?:node_modules|\.git|dist|build|\.next|\.cache|\.plumb-cache|\.plumber\/cache|\.plumb\/cache)(?:\/|$)/.test(file) && !/(?:^|\/)\.plumb(?:er)?\/serve\.json$/.test(file);
const ignoredDirectory = (file: string) => /(?:^|\/)(?:node_modules|\.git|dist|build|\.next|\.cache|\.plumb-cache|\.plumber\/cache|\.plumb\/cache)(?:\/|$)/.test(file);
const missing = (error: unknown) => ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '');
/** The offset of a 1-based line and column in a text (a pinned string's `at`). */
function offsetOf(text: string, at: { line: number; column: number }): number {
  if (!Number.isSafeInteger(at.line) || !Number.isSafeInteger(at.column) || at.line < 1 || at.column < 1) throw new UsageError('at is { line, column }, both positive integers.');
  let offset = 0;
  for (let line = 1; line < at.line; line++) { const next = text.indexOf('\n', offset); if (next < 0) throw new UsageError('That line is past the end of the file.'); offset = next + 1; }
  // a column past the line's end would land on the next line
  const end = text.indexOf('\n', offset);
  if (offset + at.column - 1 > (end < 0 ? text.length : end)) throw new UsageError('That column is past the end of its line.');
  return offset + at.column - 1;
}

/** Owns one warm analysis worker and serializes changes with reads. */
export class Session extends EventEmitter {
  readonly root: string;
  private worker!: Worker;
  private pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  private id = 0;
  private hashes = new Map<string, string>();
  // the whole-page answers (page): one entry per stamp, tag and classes, good for one generation of changes (a theme
  // write or a ledger entry changes every reading, not only its own file's) and while the file it names keeps its hash
  private pageCache = new Map<string, { file: string; hash: string; generation: number; entry: PageEntry }>();
  private pageGeneration = 0;
  private recipeWalk: { generation: number; found: string[] } | undefined;
  /** how many times the recipes' project index was built, for health: a dial drag must not build one per tick */
  private recipeIndexes = 0;
  private unitKept: { generation: number; value: SpacingUnit | null } | undefined;
  /** the recipes' view of the project (recipeContext), kept until a file or a generation of changes moves */
  private recipeProject: { generation: number; manifest: string; stats: Map<string, string>; texts: Map<string, string>; index: ProjectIndex } | undefined;
  private sourceTexts = new Map<string, string>();
  private dependencies = new Set<string>();
  private patterns: string[] = [];
  private sourceFiles = new Set<string>();
  private outsideSources = new Set<string>();
  private configurationFiles = new Set<string>();
  /** the modules walked to choose the Tailwind entry and their import lists (collect/entries.ts): a write inside one that
   * keeps its imports is an ordinary source change, not a new project */
  private entryGraph = new Map<string, string | null>();
  private inputs: string[] = [];
  private inputPatterns: string[] = [];
  private analysisInputs = new Set<string>();
  private watchers: FSWatcher[] = [];
  private timer?: NodeJS.Timeout;
  private debounce?: NodeJS.Timeout;
  private closed = false;
  private refreshing: Promise<string[]> | undefined;
  private batchRead = false;
  private reconciliations = 0;
  private queue: Promise<unknown> = Promise.resolve();
  /** the worker's own lifecycle: `lost` once the current worker exits while the Session is open, `starting` while one boots */
  private lost: Error | undefined;
  private starting: Promise<void> | undefined;
  private failure: Error | undefined;
  private failurePaths: string[] = [];
  private stamps = new Map<string, string>();
  private directories = new Map<string, string | undefined>();
  private directoryFiles = new Map<string, Set<string>>();
  private directoryChildren = new Map<string, Set<string>>();
  private patternRoots = new Map<string, number>();
  private patternsDirty = true;
  private lastStats: unknown;
  private revision = 0;
  private written: Recorded[] = [];
  /** The batches of writes made as one, by their id: history, eviction and undo all read this one structure. */
  private batches = new Map<string, Batch>();
  // per-change trace (changes.ts): the tag of the write in progress, the changes it takes back, this session's write ids
  private changeLog: ChangeLog | undefined;
  private get log(): ChangeLog { return this.changeLog ??= new ChangeLog(resolve(cacheDirectory(this.root), 'changes.jsonl')); }
  // Each call's own attribution, carried through its awaits (never a shared field: two writes in flight at once would
  // record under each other's group, or as part of each other's undo)
  private attribution = new AsyncLocalStorage<{ tag?: { group: string; meta?: unknown }; undoing?: ChangeRecord[] }>();
  /** the stylesheet blocks this process proposed (system), the only ones apply-all may write (docs/invariants/api-contract.md §4) */
  private proposedCss: string[] = [];
  private native = false;
  private events = new Set<string>();
  /** Files a question confirmed on disk, and when: a burst of questions about one page shares one check of each file,
   *  while the native watcher reports nothing (any event clears them all). About 4,000 files a question on cal.com,
   *  3-4 s each check on a busy machine (2026-12-01). */
  private confirmed = new Map<string, number>();
  private inventoryDirty = false;
  private patternFiles = new Set<string>();
  private constructor(private options: SessionOptions) { super(); this.root = resolve(options.root ?? process.cwd()); this.focus = (environment('PAGE_FIRST') ?? (options.pageFirst ? '1' : '0')) === '1' ? new Set() : undefined; }
  static async create(options: SessionOptions = {}): Promise<Session> {
    if (options.watch === undefined && environment('WATCH') === '0') options = { ...options, watch: false };
    const session = new Session(options);
    ignoreCache(session.root);
    try {
      // PLUMBER_TIME=1: each start-up stage's time on stderr, as the page check's steps are (craft-page.ts)
      const stage = async (what: string, work: () => Promise<unknown>) => { const from = Date.now(); try { await work(); } finally { if (process.env.PLUMBER_TIME) process.stderr.write(`time session ${what} ${Date.now() - from}\n`); } };
      await stage('start', () => session.start()); await stage('scan', () => session.scan(true));
      await stage('inventory', () => session.request('inventory', { files: session.retainedFiles() }));
      if (options.watch !== false) session.observe();
      await stage('check-kept', () => session.checkKept().catch(() => {}));
      session.keepLater();
      return session;
    } catch (error) { await session.close(); throw error; }
  }
  private retainedFiles(): string[] {
    const files = new Set(this.hashes.keys());
    for (const entries of this.directoryFiles.values()) for (const file of entries) {
      // A listing can precede a concurrent deletion. File stats are authoritative
      // for tracked entries; never reintroduce a path they have already removed.
      if (!tracked(relative(this.root, file)) && !this.patternMatch(file) && !this.dependencies.has(file)) files.add(file);
    }
    return [...files];
  }
  private async start(): Promise<void> {
    if (this.closed) throw new UsageError('Session is closed. Start a new session.');
    const inventory = this.directories.size ? this.retainedFiles() : undefined;
    const worker = this.worker = new Worker(new URL('./worker.js', import.meta.url), { workerData: { ...this.options, root: this.root, inventory, ...(this.focus ? { focus: [...this.focus] } : {}) }, resourceLimits: threadLimits() });
    this.lost = undefined;
    await new Promise<void>((resolveReady, rejectReady) => {
      worker.on('message', message => {
        if (message.health) this.healthSnapshot = message.health;
        // a page-first worker started again over a grown set reports what it reads: recorded, not counted as edits; a
        // first start's are fingerprinted by the start-up check itself, and a dependency missing then is a change when it comes
        if (message.ready) { this.dependencies.clear(); for (const file of message.dependencies) { if (this.focus && this.hashes.size && !this.hashes.has(file)) this.learned.add(file); this.dependencies.add(file); }
          this.patterns = message.patterns; this.patternsDirty = true; this.sourceFiles.clear(); for (const file of message.files) this.sourceFiles.add(file);
          this.configurationFiles.clear(); for (const file of message.configurationFiles) this.configurationFiles.add(file);
          this.entryGraph = new Map(message.entryGraph ?? []);
          this.inputs = message.inputs; this.inputPatterns = message.inputPatterns; this.selectAnalysisInputs();
          resolveReady(); return; }
        const failure = (text: string): Error => {
          const error = message.usageError ? new UsageError(text, message.errorCode) : new Error(text);
          if (message.errorStack) error.stack = message.errorStack;
          return error;
        };
        if (message.startupError) { rejectReady(failure(message.startupError)); return; }
        const pending = this.pending.get(message.id); if (!pending) return;
        this.pending.delete(message.id);
        if (message.analysis) {
          this.inputs = message.analysis.inputs;
          if (JSON.stringify(this.inputPatterns) !== JSON.stringify(message.analysis.inputPatterns)) {
            this.inputPatterns = message.analysis.inputPatterns; this.selectAnalysisInputs();
          }
          for (const path of message.analysis.dependencies) { if (!this.dependencies.has(path) && !this.hashes.has(path)) this.learned.add(path); this.dependencies.add(path); }
        }
        if (message.judged) this.lastStats = { ...(this.lastStats as object ?? {}), judged: message.judged };
        // an error whose message is empty is still an error, never an answer of nothing
        if ('error' in message) pending.reject(failure(message.error || 'The analysis failed without saying why.')); else pending.resolve(message.result);
      });
      worker.on('error', error => { rejectReady(error); if (this.worker === worker) this.rejectPending(error); });
      // Any exit of the current worker while the Session is open leaves it lost: what was asked of it fails now, and the
      // next request starts a new one (restart) instead of posting to a dead thread and waiting forever.
      worker.on('exit', code => {
        if (this.worker !== worker) return;
        const error = new Error(`Analysis worker exited with code ${code}.`); rejectReady(error);
        if (!this.closed) { this.lost = error; this.rejectPending(error); }
      });
    });
  }
  /** Starts a new worker, sharing one start between everyone who asks while it boots. */
  private restart(): Promise<void> {
    const era = this.era;
    return this.starting ??= this.start().finally(() => { if (era === this.era) this.starting = undefined; });
  }
  private rejectPending(error: Error): void { for (const p of this.pending.values()) p.reject(error); this.pending.clear(); }
  private async request<T>(method: string, params: object = {}): Promise<T> {
    if (this.closed) throw new UsageError('Session is closed. Start a new session.');
    const era = this.era;
    if (this.lost || this.starting) await this.restart();
    if (era !== this.era || this.closed) throw new UsageError('Session is closed. Start a new session.');
    const id = ++this.id;
    return new Promise<T>((resolveValue, reject) => { this.pending.set(id, { resolve: value => resolveValue(value as T), reject }); this.worker.postMessage({ id, method, params }); });
  }
  private serialize<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run); this.queue = next.catch(() => {}); return next;
  }
  private selectAnalysisInputs(): void {
    this.analysisInputs = new Set(this.inputPatterns.filter(pattern => !isDynamicPattern(pattern)));
    for (const file of this.patternFiles) if (this.inputPatterns.some(pattern => matchesPath(file, pattern))) this.analysisInputs.add(file);
  }
  private async inventory(): Promise<string[]> {
    const [sources, matches] = await Promise.all([
      glob('**/*.{tsx,jsx,ts,js,mjs,mts,cjs,cts,css,json,jsonl}', { cwd: this.root, absolute: true, dot: true, ignore: ignored, followSymbolicLinks: false }),
      this.patterns.length ? glob(this.patterns, { cwd: this.root, absolute: true, dot: true, followSymbolicLinks: false }) : [],
    ]);
    this.patternFiles.clear(); for (const file of matches) this.patternFiles.add(file);
    return [...new Set([...sources.filter(file => tracked(relative(this.root, file))), ...matches, ...this.dependencies])].sort();
  }
  private patternMatch(file: string): boolean {
    return this.patterns.some(pattern => matchesPath(file, pattern) || matchesPath(file, pattern + '/**'));
  }
  private recursiveDirectory(path: string): boolean {
    const inside = relative(this.root, path).replaceAll('\\', '/');
    if (!inside.startsWith('../') && inside !== '..' && !isAbsolute(inside) && !ignoredDirectory(inside)) return true;
    for (const [root, depth] of this.patternRoots) {
      const child = relative(root, path);
      if (child !== '..' && !child.startsWith('..' + sep) && !isAbsolute(child) && (!child || child.split(sep).length <= depth)) return true;
    }
    return false;
  }
  private async retainDirectory(path: string, paths: Set<string>): Promise<void> {
    if (this.directories.has(path)) return;
    this.directories.set(path, undefined);
    // Missing configured locations stay retained and are statted each read.
    await this.scanDirectory(path, paths);
  }
  private async scanDirectory(path: string, paths: Set<string>): Promise<void> {
    let info;
    try { info = await lstat(path); }
    catch (error) { if (!missing(error)) throw error; this.directories.set(path, undefined); this.directoryFiles.delete(path); this.directoryChildren.delete(path); return; }
    if (!info.isDirectory()) { this.directories.set(path, undefined); this.directoryFiles.delete(path); this.directoryChildren.delete(path); return; }
    const stamp = `${info.mtimeMs}:${info.ino}`;
    if (this.directories.get(path) === stamp) return;
    // Retain the stamp from BEFORE listing. A concurrent membership change
    // must leave a different stamp for the next read, never be acknowledged unseen.
    this.directories.set(path, stamp);
    let entries;
    try { entries = await readdir(path, { withFileTypes: true }); }
    catch (error) { this.directories.set(path, undefined); if (!missing(error)) throw error; return; }
    let files = this.directoryFiles.get(path);
    if (!files) this.directoryFiles.set(path, files = new Set());
    files.clear();
    let children = this.directoryChildren.get(path);
    if (!children) this.directoryChildren.set(path, children = new Set());
    children.clear();
    for (const entry of entries) {
      const file = resolve(path, entry.name);
      if (entry.isDirectory()) {
        children.add(file);
        if (this.recursiveDirectory(file)) await this.retainDirectory(file, paths);
      } else if (entry.isFile()) {
        files.add(file);
        const inside = relative(this.root, file).replaceAll('\\', '/');
        if (this.patternMatch(file)) { this.patternFiles.add(file); paths.add(file); }
        if (this.dependencies.has(file) || inside !== '..' && !inside.startsWith('../') && !isAbsolute(inside) && tracked(inside)) paths.add(file);
      }
    }
  }
  private async retainLocations(paths: Set<string>): Promise<void> {
    if (this.patternsDirty) {
      this.patternRoots.clear();
      for (const pattern of this.patterns) {
        const parts = pattern.split(sep), dynamic = parts.findIndex(part => isDynamicPattern(part));
        const root = dynamic < 0 ? dirname(pattern) : parts.slice(0, dynamic).join(sep) || sep;
        const depth = dynamic < 0 ? 0 : parts.slice(dynamic).some(part => part.includes('**')) ? Infinity : parts.length - dynamic - 1;
        this.patternRoots.set(root, Math.max(this.patternRoots.get(root) ?? 0, depth));
        // Literal patterns can name a directory, including one not created yet.
        if (dynamic < 0) this.patternRoots.set(pattern, Infinity);
      }
    }
    const locations = new Set([this.root, stateDirectory(this.root), ...this.patternRoots.keys(),
      ...[...this.dependencies, ...this.inputs, ...(this.options.config ? [resolve(this.root, this.options.config)] : [])].map(dirname)]);
    for (const path of locations) {
      await this.retainDirectory(path, paths);
    }
    // New configuration can match already-listed files without changing their
    // directory stamp. Match the retained names, never re-glob those locations.
    if (this.patternsDirty) {
      for (const children of this.directoryChildren.values()) for (const child of children) {
        if (this.recursiveDirectory(child)) await this.retainDirectory(child, paths);
      }
      for (const files of this.directoryFiles.values()) for (const file of files) {
        if (this.patternMatch(file)) { this.patternFiles.add(file); paths.add(file); }
      }
      this.patternsDirty = false;
    }
  }
  /** A scan's texts are kept only while it runs (it compares the import lines of what changed); kept across scans,
   * every module the first scan read stayed in memory: 107 million characters on Twenty (2026-11-30). */
  private async scan(initial = false, query?: string[], full = false): Promise<string[]> {
    try { return await this.scanOnce(initial, query, full); } finally { this.sourceTexts.clear(); }
  }
  private async scanOnce(initial = false, query?: string[], full = false): Promise<string[]> {
    if (this.closed) return [];
    const local = query !== undefined && !initial && !full;
    // Dependency closures are query inputs, not startup inventory. Expanding
    // and transferring every file's closure duplicates large shared graphs.
    // Ask the analysis worker for only the paths this reconciliation needs.
    const t0 = performance.now();
    const queryPaths = local ? await this.request<string[]>('queryDependencies', { files: query }) : [];
    const t1 = performance.now();
    const paths = new Set(local ? [...query, ...this.inputs, ...(this.options.config ? [resolve(this.root, this.options.config)] :
      configurationNames(this.root).map(name => resolve(this.root, name))), statePath(this.root, 'ledger.jsonl'),
      ...this.analysisInputs, ...queryPaths] :
      [...this.events, ...query ?? [], ...this.hashes.keys(), ...this.dependencies, ...this.inputs, ...this.patternFiles]);
    if (process.env.PLUMBER_TIME) process.stderr.write(`time scan ${local ? 'named' : 'all'} paths ${paths.size} (query ${query?.length ?? 0}, inputs ${this.inputs.length}, analysis inputs ${this.analysisInputs.size})\n`);
    if (!local) this.events.clear();
    if (initial || full || !local && this.inventoryDirty) {
      for (const path of await this.inventory()) paths.add(path);
      this.inventoryDirty = false;
    }
    // a file a question confirmed within the last moment, with no file event since, is not confirmed again (a native
    // watcher only: polling and no watching check every time)
    const now = Date.now();
    if (local && this.native) {
      const asked = paths.size;
      for (const path of paths) if ((this.confirmed.get(path) ?? 0) >= now - CONFIRMED_FOR) paths.delete(path);
      if (process.env.PLUMBER_TIME) process.stderr.write(`time confirm ${paths.size} of ${asked} (${asked - paths.size} confirmed a moment ago)\n`);
    }
    const t2 = performance.now();
    if (local) {
      // Check only target membership. Do not acknowledge directory changes that
      // a later full report still needs to enumerate. Events are never evidence.
      for (const directory of new Set(query.map(dirname))) {
        try { await lstat(directory); } catch (error) { if (!missing(error)) throw error; }
      }
    } else {
      await this.retainLocations(paths);
      for (const path of this.directories.keys()) await this.scanDirectory(path, paths);
    }
    // dependencies the analysis reported since the last check, never seen here: recorded, not counted as changed, as the
    // start-up check records the whole app's (a page-first session learns them as its set grows; each looked like an
    // edit, and a dependency outside the source restarted the analysis, about 18 s, four times in one read of cal.com)
    if (this.learned.size) { const learned = [...this.learned].filter(path => !this.hashes.has(path)); this.learned.clear(); await this.adopt(learned); }
    const t3 = performance.now();
    const changed: string[] = []; let reread = 0;
    // Full reports reconcile the inventory; targeted reads always stat their
    // known analysis inputs, equally with native, polling or disabled watchers.
    // a bounded number of files at a time: all 25,072 of Twenty's at once held every file's buffer and text together
    await eachAtMost([...paths], 64, async path => {
      const old = this.hashes.get(path), previousStamp = this.stamps.get(path);
      let hash: string | undefined;
      try {
        // Event/query paths bypass Dirent classification. Match the startup
        // inventory's followSymbolicLinks:false rule for source membership;
        // explicitly discovered dependencies may still follow their targets.
        const identity = await lstat(path);
        const info = identity.isSymbolicLink() && (this.dependencies.has(path) || this.inputs.includes(path)) ? await stat(path) : identity;
        if (info.isFile()) {
          const stamp = `${info.mtimeMs}:${info.ctimeMs}:${info.ino}:${info.size}`;
          if (previousStamp === stamp && old !== undefined) hash = old;
          else { reread++; const text = await readFile(path, 'utf8'); hash = sourceHash(text); if (/\.[cm]?[jt]sx?$/.test(path)) this.sourceTexts.set(path, text); }
          this.stamps.set(path, stamp);
        } else this.stamps.delete(path);
      } catch (error) {
        // Keep unreadable files in the inventory so collection can diagnose
        // them without aborting the Session's reconciliation.
        if (!missing(error)) hash = `<unreadable:${errorMessage(error)}>`;
        this.stamps.delete(path);
      }
      if (hash === undefined) { this.hashes.delete(path); this.sourceTexts.delete(path); this.patternFiles.delete(path); } else this.hashes.set(path, hash);
      if (hash !== old) changed.push(path); else if (hash !== undefined) this.confirmed.set(path, now);
    });
    if (process.env.PLUMBER_TIME && performance.now() - t0 > 1000) process.stderr.write(`time scan slow ${local ? 'named' : 'all'}: dependencies ${Math.round(t1 - t0)} ms, listing ${Math.round(t2 - t1)} ms, folders ${Math.round(t3 - t2)} ms, files ${Math.round(performance.now() - t3)} ms (${reread} of ${paths.size} read again)\n`);
    if (!local) this.selectAnalysisInputs();
    if (initial) return [];
    if (!changed.length) { if (this.failure) throw this.failure; return []; }
    // a module on the way to the Tailwind entry chooses it again only when its imports change; a missing or unparsable
    // text counts as changed
    const rechoose = (path: string) => {
      if (!this.entryGraph.has(path)) return false;
      const text = this.sourceTexts.get(path), was = this.entryGraph.get(path);
      return was === null || text === undefined || importSignature(path, text) !== was;
    };
    const broad = changed.some(path => !isLedgerPath(path) && (this.configurationFiles.has(path) || rechoose(path) ||!/\.(?:[jt]sx?|css)$/.test(path) || !this.sourceFiles.has(path) && !this.dependencies.has(path) || !this.hashes.has(path)));
    try {
      if (broad || this.failure) {
        if (process.env.PLUMBER_TIME) process.stderr.write(`time restart for ${changed.length} changed: ${changed.slice(0, 4).map(p => relative(this.root, p) + (this.hashes.has(p) ? '' : ' (gone)') + (this.sourceFiles.has(p) ? ' source' : this.dependencies.has(p) ? ' dependency' : ' unknown')).join(', ')}\n`);
        await this.worker.terminate(); this.rejectPending(new Error('Session inputs changed.')); await this.restart();
      }
      else {
        const refreshing = performance.now();
        const result = await this.request<{ dependencyDelta: string[] }>('refresh', { paths: changed });
        if (process.env.PLUMBER_TIME) process.stderr.write(`time refresh ${changed.length} changed (${changed.slice(0, 2).map(p => relative(this.root, p)).join(', ')}) ${Math.round(performance.now() - refreshing)} ms\n`);
        for (const path of result.dependencyDelta) this.dependencies.add(path);
        this.lastStats = result;
      }
      if (!local) await this.retainLocations(new Set());
      this.failure = undefined; this.failurePaths = [];
      this.revision++; this.pageGeneration++; this.emit('change', changed); this.keepLater(true);
    } catch (error) { this.failure = error as Error; this.failurePaths = changed; this.healLater(); throw error; }
    return changed;
  }
  /** A thread that could not start (its file missing for a moment while plumber's own build is rewritten, a crash) is
   * tried again on its own, a little later each time, instead of leaving the session failed until a file of the app
   * changes. A failure in your code (a broken config) waits for your edit, as before. */
  private healTimer: ReturnType<typeof setTimeout> | undefined;
  private healDelay = 0; private healAt = 0; private healTries = 0; private healing = false;
  private healLater(): void {
    if (this.closed || this.healTimer || !this.failure || this.failure instanceof UsageError) return;
    this.healDelay = Math.min(60_000, this.healDelay ? this.healDelay * 2 : 2_000);
    this.healAt = Date.now() + this.healDelay;
    this.healTimer = setTimeout(() => { this.healTimer = undefined; void this.heal(); }, this.healDelay);
    this.healTimer.unref?.();
    this.emit('healing');
  }
  private heal(): Promise<void> {
    return this.serialize(async () => {
      if (this.closed || !this.failure) return;
      this.healing = true; this.healTries++; this.emit('healing');
      try {
        await this.worker.terminate(); this.rejectPending(new Error('Session inputs changed.')); await this.restart();
        await this.retainLocations(new Set());
        this.failure = undefined; this.failurePaths = []; this.healDelay = 0; this.healAt = 0; this.healTries = 0;
        this.revision++; this.pageGeneration++; this.emit('change', []); this.keepLater(true);
      } catch (error) { this.failure = error as Error; this.healLater(); }
      finally { this.healing = false; }
    });
  }
  /** Try a stopped session again now. A failure in your code is tried too: you may have just fixed it. */
  async healNow(): Promise<{ status: string }> {
    if (!this.failure) return { status: 'ready' };
    if (this.healTimer) { clearTimeout(this.healTimer); this.healTimer = undefined; }
    this.healDelay = 0;
    await this.heal();
    return { status: this.failure ? 'invalid' : 'ready' };
  }
  private observe(): void {
    if (!(this.options.polling ?? environment('POLLING') === '1')) {
      try {
        this.watchers.push(watch(this.root, { recursive: true }, (_event, file) => {
          const name = file === null ? undefined : String(file).replaceAll('\\', '/');
          const path = name === undefined ? undefined : resolve(this.root, name);
          if (name === undefined || path !== undefined && this.dependencies.has(path) || !/(?:^|\/)(?:node_modules|\.git|dist|build|\.next|\.cache|\.plumb-cache|\.plumber\/cache|\.plumb\/cache)(?:\/|$)/.test(name) && !/(?:^|\/)\.plumb(?:er)?\/serve\.json$/.test(name)) {
            if (path && (tracked(name!) || this.dependencies.has(path) || this.directories.has(path))) this.events.add(path);
            this.confirmed.clear();
            if (this.debounce) clearTimeout(this.debounce);
            // during a many-file write the files it writes are reconciled once at its end (manyFiles); a refresh for each
            // one would analyse the whole app between every two writes (161 files took two minutes), so it waits
            this.debounce = setTimeout(() => { if (this.deferred) { this.refreshAfterWrite = true; return; } void this.refresh().catch(error => this.emit('diagnostic', error)); }, 5);
          }
        }));
        this.native = true;
        this.watchers[0]!.on('error', error => { this.native = false; this.inventoryDirty = true; this.watchers[0]?.close(); this.emit('diagnostic', error); });
      } catch { /* Polling below works on platforms without recursive fs.watch. */ }
    }
    this.poll();
  }
  // The safety net under the watcher: every file known is checked again on a timer, because an event can be missed.
  // The check costs what the project costs (22,808 files and 3,515 directories on one real app: about 0.2 s), so it is
  // paced by its own last cost and never takes more than a share of the thread: a twentieth while a native watcher is
  // also reporting changes, a quarter when polling is all there is. A small project still checks every pollInterval.
  // Before this it ran every 250 ms whatever it cost, and on that app held the thread, and every read queued behind
  // it, most of the time.
  private pollCost = 0;
  private poll(): void {
    const base = this.options.pollInterval ?? 250;
    const wait = Math.min(Math.max(base, this.pollCost * (this.native ? 20 : 4)), this.native ? 10000 : 2000);
    this.timer = setTimeout(() => {
      // a many-file write reconciles its own files when it ends; the net waits for it, as the watcher does
      if (this.deferred) { this.refreshAfterWrite = true; if (!this.closed) this.poll(); return; }
      const start = performance.now(), era = this.era;
      void this.refresh().catch(error => this.emit('diagnostic', error)).finally(() => {
        if (era !== this.era) return; // closed while it checked: no next check
        this.pollCost = performance.now() - start;
        this.poll();
      });
    }, wait);
  }
  /** Files written inside a many-file write (a rename, its undo), reconciled once when it ends instead of one by one. */
  private deferred: Set<string> | null = null;
  private refreshAfterWrite = false;
  private async settleWritten(path: string): Promise<void> { if (this.deferred) this.deferred.add(path); else await this.reconcile([path]); }
  /** One many-file write: the host holds hot updates until it ends (one page update, never a half-written page), and the
   * written files are reconciled together at the end. */
  private async manyFiles<T>(run: () => Promise<T>, end: (result: T | undefined) => object): Promise<T> {
    const outer = this.transaction;
    if (!outer) { this.emit('transaction', { phase: 'start' }); this.transaction = true; }
    this.deferred = new Set();
    let result: T | undefined;
    try { result = await run(); return result; }
    finally {
      const written = [...this.deferred]; this.deferred = null;
      // the files are written: the answer goes back now, and the analysis of what they changed (a full one when a theme
      // changed, about four seconds on a real app) runs right after, first in the queue, so every later question still
      // waits for it and none reads the app as it was before the write
      if (written.length) void this.serialize(() => this.reconcile(written)).catch(error => this.emit('diagnostic', error));
      // what the watcher saw meanwhile (other files, or ones changed by hand), once
      if (this.refreshAfterWrite) { this.refreshAfterWrite = false; void this.refresh().catch(error => this.emit('diagnostic', error)); }
      if (!outer) { this.transaction = false; this.emit('transaction', { phase: 'end', ...end(result) }); }
    }
  }
  private async reconcile(query?: string[], full = false): Promise<string[]> {
    this.reconciliations++;
    const from = performance.now();
    try { return await this.reconcileOnce(query, full); }
    // PLUMBER_TIME=1: each check of files before an answer, how many it named and how long it took
    finally { if (process.env.PLUMBER_TIME) process.stderr.write(`time reconcile ${query ? query.length : 'all'} ${Math.round(performance.now() - from)}\n`); }
  }
  private async reconcileOnce(query?: string[], full = false): Promise<string[]> {
    const changed = new Set<string>();
    do {
      for (const path of await this.scan(false, query, full)) changed.add(path);
      full = false;
    } while (query === undefined && this.native && (this.inventoryDirty || this.events.size));
    return [...changed];
  }
  /** Reconcile retained stats; opt into a full inventory only for explicit recovery. */
  refresh(full = false): Promise<string[]> {
    if (!this.refreshing) {
      forgetProjectFacts();
      const era = this.era;
      this.refreshing = this.serialize(() => this.reconcile(undefined, full)).finally(() => { if (era === this.era) this.refreshing = undefined; });
    }
    return this.refreshing;
  }
  private serializeRead<T>(run: () => Promise<T>): Promise<T> { return this.batchRead ? run() : this.serialize(run); }
  /** Coordinator holds the write barrier while one reconciliation serves this read cohort. */
  batch<T>(query: string[] | undefined, run: () => Promise<T>): Promise<T> {
    return this.serialize(async () => {
      await this.ensureFocus(query, false, 'batch');
      await this.reconcile(query);
      this.batchRead = true;
      try { return await run(); } finally { this.batchRead = false; }
    });
  }
  private read<T>(method: string, params: object = {}): Promise<T> { return this.serializeRead(() => this.settledRead<T>(method, params)); }
  private async settledRead<T>(method: string, params: object): Promise<T> {
    do {
      const local = method === 'site' || method === 'why' || method === 'edits' || method === 'classes';
      // places names its files: those, their inputs and what they depend on are checked, not the whole project (each
      // of 75 places in one read of Twenty's people page checked all 25,072 files, every other question behind it)
      const query = local ? [(params as { file: string }).file] : method === 'places' ? (params as { files: string[] }).files : undefined;
      if (query && local) await this.readableSource(query[0]!);
      // `partial`: the working set's report is enough (readiness reads only the theme's rows from it)
      if (!this.batchRead) await this.ensureFocus(query, query === undefined && WHOLE_APP.has(method) && !(params as { partial?: boolean }).partial, method);
      const checking = performance.now();
      try { if (!this.batchRead) await this.reconcile(query); }
      catch (error) {
        const as = (params as { as?: string }).as, target = resolve(this.root, as ?? 'src/__plumb_try__.tsx');
        if (method !== 'try' || !this.sourceFiles.has(target) || !this.failurePaths.length || this.failurePaths.some(file => file !== target)) throw error;
        // A valid overlay can repair the sole invalid source for this read.
        // Keep the on-disk diagnostic and the retained project report unchanged.
      }
      const asking = performance.now();
      const result = await this.request<T>(method, params);
      // PLUMBER_TIME=1: how long the question's file check and its answer took, apart from any wait in line
      if (process.env.PLUMBER_TIME) process.stderr.write(`time engine ${method} check ${Math.round(asking - checking)} answer ${Math.round(performance.now() - asking)} files ${query?.length ?? 'all'}\n`);
      // Events received while the worker was answering belong to this read too.
      if (this.batchRead || local || !this.native || !this.inventoryDirty && !this.events.size) return result;
    } while (true);
  }
  report(options: Pick<CheckOptions, 'ledger' | 'base' | 'changed' | 'strictLedger' | 'verbose'> & { partial?: boolean } = {}): Promise<Report> { return this.read('report', options); }
  /** The dock's setup rows' report: the working set's, as readiness reads it (patient in methods.ts). */
  setupReport(): Promise<Report> { return this.report({ partial: true }); }
  /** The project's source files as this session selected them, and every file it knows on disk: what readiness would
   * otherwise find by walking the whole project, twice. */
  knownFiles(): Promise<{ sources: string[]; inventory: string[] }> { return Promise.resolve({ sources: [...this.sourceFiles], inventory: this.retainedFiles() }); }
  private async resolveFile(source: string, servedRoot?: string, stamped = false): Promise<string | SourceResolution> {
    const candidates = sourcePaths(this.root, source, servedRoot, stamped);
    // Fall back only when the served file is absent. Invalid or untracked
    // served evidence must never adopt a same-named repository file.
    let file = candidates[0]!;
    if (candidates.length > 1) for (const candidate of candidates) {
      try { await lstat(candidate); file = candidate; break; }
      catch (error) { if (!missing(error)) throw error; }
    }
    const inside = relative(this.root, file).replaceAll('\\', '/');
    if (!inside || ignoredDirectory(inside) || !/\.[cm]?[jt]sx?$/.test(file)) return { library: true };
    // Authored shared code is a source boundary, never permission to use an
    // ancestor's JSX. Classification does not read bytes outside the project.
    if (!containsPath(this.root, file) && (!containsPath(sourceBoundary(this.root), file) || !this.sourceFiles.has(file))) return { library: true, untracked: inside };
    // Classify before reading source: linked packages and symlinked directories
    // must never introduce external snapshots into this project's Session.
    try {
      if (await realpath(file) !== resolve(await realpath(this.root), inside)) return { library: true };
    } catch (error) {
      if (!missing(error)) throw error;
      return { library: true, untracked: inside };
    }
    return file;
  }
  /** Validate before reconciliation; untrusted source spellings cannot add disk snapshots. */
  /**
   * A page-first session's working set (runtime.ts focus): the source files the analysis reads, grown by the questions
   * asked. Undefined is the whole app. Reading the whole app before answering anything took 44 s and peaked at 1.87 GB on
   * Twenty, where one page reads 1,332 of 7,783 modules (2026-11-30). On where a person looks at pages (the dev-server
   * hosts, the page check's server); the command line and its reports read the whole app as before.
   */
  private focus: Set<string> | undefined;
  private focusResolver: ReturnType<typeof trackedResolver> | undefined;
  /** Dependencies the analysis reported that no check has fingerprinted yet (scanOnce adopts them quietly). */
  private learned = new Set<string>();
  /** Before an answer: the files it names and everything they import join the working set, which is read again; a
   * whole-app question reads all of it from then on. */
  private async ensureFocus(paths: readonly string[] | undefined, whole = false, asker = ''): Promise<void> {
    if (!this.focus) return;
    if (whole) { this.focus = undefined; await this.refocus(); return; }
    const focus = this.focus;
    const need = (paths ?? []).filter(path => /\.[cm]?[jt]sx?$/.test(path) && this.sourceFiles.has(path) && !focus.has(path));
    if (!need.length) return;
    const resolver = this.focusResolver ??= trackedResolver({ tsconfig: 'auto', extensions: ['.tsx', '.ts', '.jsx', '.js', '.mts', '.mjs', '.cts', '.cjs'], extensionAlias: { '.js': ['.ts', '.tsx', '.js'] }, conditionNames: ['import', 'node', 'default'] });
    const queue = [...need]; for (const path of need) focus.add(path);
    for (let i = 0; i < queue.length; i++) {
      let text: string; try { text = await readFile(queue[i]!, 'utf8'); } catch { continue; }
      for (const specifier of importSpecifiers(text)) {
        let target: string | undefined; try { target = resolver.resolveFileSync(queue[i]!, specifier).path; } catch { continue; }
        if (target && this.sourceFiles.has(target) && !focus.has(target)) { focus.add(target); queue.push(target); }
      }
    }
    const from = performance.now();
    // Hundreds of files at once (a page's own, seeded before its questions): read the way a start reads, by a new
    // worker over the grown set. Added in place like edits, 6,083 of Twenty's files left its dev server at 2.71 GB
    // against 1.85 GB for the same files read at start (2026-12-01). Nothing is in flight to lose at that point.
    if (queue.length >= 500) {
      await this.refocus(); await this.adopt(queue);
      if (process.env.PLUMBER_TIME) process.stderr.write(`time focus +${queue.length} files, ${focus.size} in all, ${Math.round(performance.now() - from)} ms, read anew, for ${need.length} asked by ${asker} @${(performance.now() / 1000).toFixed(1)}\n`);
      return;
    }
    const result = await this.request<{ dependencyDelta: string[] }>('focus', { files: [...focus], added: queue });
    for (const path of result.dependencyDelta) { if (!this.hashes.has(path)) this.learned.add(path); this.dependencies.add(path); }
    // what the grown set reads is known from here on, as start-up knows the whole app's: first seen by a read's check of
    // files, each looked new, counted as an edit, and was analysed again (4,620 files, 18 s, on cal.com's event setup)
    await this.adopt(queue);
    if (process.env.PLUMBER_TIME) process.stderr.write(`time focus +${queue.length} files, ${focus.size} in all, ${Math.round(performance.now() - from)} ms, for ${need.length} asked by ${asker} (${need.slice(0, 3).map(path => relative(this.root, path)).join(', ')}) @${(performance.now() / 1000).toFixed(1)}\n`);
  }
  /** Record the fingerprint of files not seen before without counting them as changed (as the start-up scan does). */
  private async adopt(paths: string[]): Promise<void> {
    await eachAtMost(paths.filter(path => !this.hashes.has(path)), 64, async path => {
      try {
        const info = await stat(path); if (!info.isFile()) return;
        const text = await readFile(path, 'utf8');
        this.stamps.set(path, `${info.mtimeMs}:${info.ctimeMs}:${info.ino}:${info.size}`); this.hashes.set(path, sourceHash(text));
      } catch { /* a file that can't be read is left to the next check, which reports it */ }
    });
  }
  private async refocus(): Promise<void> { await this.worker.terminate(); this.rejectPending(new Error('Session inputs changed.')); await this.restart(); }
  /** What the open page uses, before its questions: the working set grows once, by these files and what they import,
   * instead of a few files at a time as questions arrive (ten growths in one read of Twenty's people page, 34 s). */
  focusOn(files: string[], sources: string[] = [], servedRoot?: string): Promise<{ working: number | null }> {
    return this.serializeRead(async () => {
      const paths = files.filter(file => isAbsolute(file)).map(file => resolve(file));
      for (const source of sources) {
        try { const file = await this.resolveFile(source, servedRoot, true); if (typeof file === 'string') paths.push(file); } catch { /* not one of the project's files */ }
      }
      await this.ensureFocus([...new Set(paths)], false, 'page');
      return { working: this.focus?.size ?? null };
    });
  }
  async readQuery(method: string, args: unknown[]): Promise<string[] | undefined> {
    if (method === 'many') {
      const paths = new Set<string>();
      for (const call of args[0] as ManyCall[]) {
        const query = await this.readQuery(call.method, call.args);
        if (query === undefined) return undefined;
        for (const path of query) paths.add(path);
      }
      return [...paths];
    }
    if (method === 'resolveSource' || method === 'sourceIndex' || method === 'states') {
      const expected = (method === 'resolveSource' ? args[3] : args[1]) as { servedRoot?: string; stamp?: boolean } | undefined;
      const file = await this.resolveFile(args[0] as string, expected?.servedRoot, expected?.stamp);
      return typeof file === 'string' ? [file] : [];
    }
    if (method === 'focusOn') return []; // it grows the working set itself; nothing to check before
    // a page's elements, and a type census of them: the files their stamps name. With no query a page-first session
    // grew nothing before answering, so a page read that came before the page's focus was judged on an empty working
    // set, and those empty answers were kept until the file changed (e2e/type-roles, 2026-12-02)
    if (method === 'page' || method === 'system' && Array.isArray((args[0] as SystemOptions | undefined)?.census)) {
      const items = (method === 'page' ? args[0] : (args[0] as SystemOptions).census) as { stamp?: unknown }[];
      if (!Array.isArray(items)) return undefined;
      const sources = new Set<string>();
      for (const item of items) { const at = typeof item?.stamp === 'string' ? parseStamp(item.stamp) : undefined; if (at?.source) sources.add(at.source); }
      const paths = new Set<string>();
      for (const source of sources) { try { const file = await this.resolveFile(source, undefined, true); if (typeof file === 'string') paths.add(file); } catch { /* not one of the project's files */ } }
      return [...paths];
    }
    if (method === 'places') {
      const files = (args[0] as string[]).map(file => this.placeFile(file));
      for (const file of files) await this.readableSource(file).catch(() => {});
      return files.filter(file => this.sourceFiles.has(file));
    }
    // where an element's classes are written: the element's file and the usages above it, which is all it reads. With no
    // query it checked the whole project on disk first (610-750 ms on Twenty), twice for every card (2026-12-01)
    if (method === 'classSite') {
      const chain = (args[4] ?? []) as { file?: unknown }[];
      const files = [args[0], ...(Array.isArray(chain) ? chain.map(link => link?.file) : [])].filter((f): f is string => typeof f === 'string');
      const paths = [...new Set(files.map(f => this.file(f)))];
      for (const path of paths) await this.readableSource(path).catch(() => {});
      return paths;
    }
    if (['site', 'edits', 'text', 'textAt', 'why', 'classes', 'structure'].includes(method)) {
      const file = this.file(args[0] as string); this.position(args[1] as number);
      await this.readableSource(file);
      if (method === 'classes') this.validateClasses(args[3]);
      if (method === 'classes' || args[2] !== undefined) this.position(args[2] as number);
      return [file];
    }
    return undefined;
  }
  /**
   * The whole page in one answer: for every stamped element, where its stamp resolves and the reading there (and the
   * trace of its classes when the JSX declares none), computed the way the CLI and the Alt card compute them, in one
   * cohort. Cached by the file's content hash, so a second page costs no analysis and a changed file is never stale.
   * The count a page shows is then a function of its source, not of what was in view.
   */
  async page(items: PageItem[]): Promise<PageResult> {
    if (!Array.isArray(items) || items.length > 8192) throw new UsageError('A page is a list of at most 8192 stamped elements.');
    const parse = (item: PageItem) => {
      if (!item || typeof item.stamp !== 'string' || typeof item.tag !== 'string' || item.classes !== undefined && typeof item.classes !== 'string') throw new UsageError('Each element is { stamp, tag, classes? }.');
      const stamp = parseStamp(item.stamp);
      if (!stamp || item.classes && item.classes.length > 65536) throw new UsageError(`Not a stamp: ${item.stamp.slice(0, 80)}`);
      return stamp;
    };
    const keyOf = (item: PageItem) => `${item.stamp}\0${item.tag}\0${item.classes ?? ''}`;
    const unique = new Map<string, PageItem>();
    for (const item of items) { parse(item); if (!unique.has(keyOf(item))) unique.set(keyOf(item), item); }
    const answers = new Map<string, PageEntry>();
    const fresh: PageItem[] = [];
    for (const [key, item] of unique) {
      const hit = this.pageCache.get(key);
      if (hit && this.hashes.get(hit.file) === hit.hash && hit.generation === this.pageGeneration) answers.set(key, { ...hit.entry, cached: true });
      else fresh.push(item);
    }
    if (fresh.length) {
      // one cohort for where every stamp resolves, one for the readings: every item sees one revision
      const resolved = await this.many(fresh.map(item => { const at = parse(item); return { method: 'resolveSource' as const, args: [at.source, at.line, at.column, { hash: at.hash, tag: item.tag, stamp: true }] }; }));
      const reads: { key: string; item: PageItem; where: { file: string; line: number; column: number; component?: string; usage?: true } }[] = [];
      fresh.forEach((item, i) => {
        const answer = resolved[i]!;
        const where = 'value' in answer ? answer.value as SourceResolution : undefined;
        if (where && 'file' in where && where.line !== undefined && where.column !== undefined) { reads.push({ key: keyOf(item), item, where: { file: where.file, line: where.line, column: where.column, ...(where.component ? { component: where.component } : {}), ...(where.usage ? { usage: true as const } : {}) } }); return; }
        const untracked = where && 'library' in where ? where.untracked : undefined;
        answers.set(keyOf(item), { stamp: item.stamp, tag: item.tag, ...(item.classes !== undefined ? { classes: item.classes } : {}), status: 'unplaced', ...(untracked ? { outsideSource: true as const, file: untracked } : {}) });
      });
      // the route's files, judged together while the whole-app report is being built
      const pageFiles = [...new Set(reads.map(({ where }) => where.file))].sort();
      const sites = await this.many(reads.map(({ where }) => ({ method: 'site' as const, args: [where.file, where.line, where.column, pageFiles] })));
      const traces = await this.many(reads.flatMap(({ item, where }, i) => {
        const site = sites[i]!; const value = 'value' in site ? site.value as SiteResult : undefined;
        return item.classes && value && !value.declarations.length ? [{ method: 'classes' as const, args: [where.file, where.line, where.column, item.classes] }] : [];
      }));
      let traceAt = 0;
      reads.forEach(({ key, item, where }, i) => {
        const site = sites[i]!;
        if (!('value' in site)) { answers.set(key, { stamp: item.stamp, tag: item.tag, ...(item.classes !== undefined ? { classes: item.classes } : {}), status: 'unplaced' }); return; }
        const value = site.value as SiteResult;
        const entry: PageEntry = { stamp: item.stamp, tag: item.tag, ...(item.classes !== undefined ? { classes: item.classes } : {}), status: 'ready', ...where, site: { declarations: value.declarations, findings: value.findings.map(drawn) } };
        if (item.classes && !value.declarations.length) { const trace = traces[traceAt++]!; if ('value' in trace) { const traced = trace.value as ClassesResult; entry.traced = { ...traced, classes: traced.classes.map(c => ({ ...c, sites: c.sites.map(site => ({ ...site, findings: site.findings.map(drawn) as Report['findings'] })) })) }; } }
        answers.set(key, entry);
        const path = this.file(where.file), hash = this.hashes.get(path);
        // a trace still being read (pending) is not an answer to keep
        if (hash && (entry.traced as { status?: string } | undefined)?.status !== 'pending') this.pageCache.set(key, { file: path, hash, generation: this.pageGeneration, entry });
      });
      if (this.pageCache.size > 16384) for (const key of [...this.pageCache.keys()].slice(0, 4096)) this.pageCache.delete(key);
    }
    return { revision: this.revision, items: items.map(item => answers.get(keyOf(item))!) };
  }
  /** Several reads in one cohort: the overlay sends a view's worth of resolve and site questions as one request, so
   * the lock, the reconciliation and the round trip are paid once, not once per element. Each answer stands alone:
   * a refused question does not refuse the others. */
  many(calls: ManyCall[]): Promise<ManyResult[]> {
    return this.serializeRead(async () => {
      if (!this.batchRead) { const query = await this.readQuery('many', [calls]); await this.ensureFocus(query, false, `many ${calls[0]?.method ?? ''}`); await this.reconcile(query); }
      const wasBatch = this.batchRead;
      this.batchRead = true;
      try {
        return await Promise.all(calls.map(async call => {
          try { return { value: await (this[call.method] as (...args: unknown[]) => Promise<unknown>)(...call.args) }; }
          catch (error) { return { error: errorMessage(error), usage: error instanceof UsageError, code: errorCode(error) }; }
        }));
      } finally { this.batchRead = wasBatch; }
    });
  }
  resolveSource(source: string, line?: number, column?: number, expected: { tag?: string; component?: boolean; hash?: string; snapshot?: boolean; owner?: boolean; servedRoot?: string; stamp?: boolean } = {}): Promise<SourceResolution> {
    return this.serializeRead(async () => {
      const classified = await this.resolveFile(source, expected.servedRoot, expected.stamp);
      if (typeof classified !== 'string') {
        if ('untracked' in classified && classified.untracked && this.outsideSources.size < 64) this.outsideSources.add(sourcePath(this.root, classified.untracked));
        return classified;
      }
      const file = classified, inside = relative(this.root, file).replaceAll('\\', '/');
      if (!this.batchRead) await this.reconcile([file]);
      if (!this.sourceFiles.has(file)) {
        if (this.outsideSources.size < 64) this.outsideSources.add(file);
        return { library: true, untracked: inside };
      }
      // Hash-bound browser evidence must compare with the file on disk, even
      // if a save races reconciliation or preserves the cached stat stamp.
      const text = expected.snapshot || expected.hash !== undefined ? await readFile(file, 'utf8') : this.sourceTexts.get(file) ?? await readFile(file, 'utf8');
      const hash = expected.snapshot || expected.hash !== undefined ? sourceHash(text) : this.hashes.get(file);
      if (expected.stamp) {
        const location = line === undefined || column === undefined ? undefined : jsxLocation(file, text, this.position(line), this.position(column), undefined, 'any');
        if (!location || location.line !== line || location.column !== column || !expected.tag ||
          !/^[a-f0-9]{12}$/.test(expected.hash ?? '') || !hash?.startsWith(expected.hash!) ||
          !isComponentJSX(location.tag) && location.tag !== expected.tag) return { refused: 'source-mismatch' };
        const usage = isComponentJSX(location.tag);
        if (location.tag === 'Fragment' || location.tag.endsWith('.Fragment')) return { refused: 'source-mismatch' };
        return { file: inside, line, column, hash, ...(usage ? { component: location.tag, usage: true as const } : {}) };
      }
      if (expected.hash !== undefined && expected.hash !== hash) throw stale();
      if (line === undefined && column === undefined) return { file: inside, ...(expected.snapshot ? { hash: hash! } : {}) };
      if (line === undefined || column === undefined) throw new UsageError('Source location requires both line and column.');
      const anyOpening = !expected.component && expected.tag === undefined;
      const location = jsxLocation(file, text, this.position(line), this.position(column), expected.tag, anyOpening ? 'any' : expected.component);
      if (!location) {
        if (anyOpening) return { refused: 'not-jsx', at: positionKind(file, text, this.position(line), this.position(column)) };
        throw new UsageError('Source position does not identify an authored JSX element.');
      }
      return { file: inside, line: location.line, column: location.column,
        ...(expected.owner ? { authoredOwner: jsxAuthoredOwner(file, text, location) } : {}),
        ...(expected.component || anyOpening && isComponentJSX(location.tag) ? { component: location.tag } : {}) };
    });
  }
  /** The JSX index of one tracked file, as the host built it (from the cache by hash), else from the file in one parse. */
  /** A component's states and the way into each, for the overlay's states row (docs/briefs/every-state.md). */
  states(source: string, expected: { servedRoot?: string } = {}): Promise<SourceResolution | { file: string; machines: Record<string, unknown>[]; imports: string[]; hash: string }> {
    return this.serializeRead(async () => {
      // the overlay names a file as its stamp does, from the repository root: the answer names files the same way, so
      // the elements it points to are found by their stamps (an app served from a folder of its repository included)
      const classified = await this.resolveFile(source, expected.servedRoot, true);
      if (typeof classified !== 'string') return classified;
      const stampRoot = classified.slice(0, classified.length - source.length).replace(/[\\/]$/, '') || this.root;
      const { componentStates } = await import('./states.js');
      return componentStates(stampRoot, source, await readFile(classified, 'utf8'));
    });
  }

  sourceIndex(source: string, expected: { servedRoot?: string } = {}): Promise<SourceResolution | { file: string; hash: string; rows: IndexRow[] }> {
    return this.serializeRead(async () => {
      const classified = await this.resolveFile(source, expected.servedRoot);
      // a file the page renders that the project's source leaves out is remembered, as resolveSource remembers it:
      // readiness lists it ("elements from these files aren't checked"), whichever question found it first
      if (typeof classified !== 'string') {
        if ('untracked' in classified && classified.untracked && this.outsideSources.size < 64) this.outsideSources.add(sourcePath(this.root, classified.untracked));
        return classified;
      }
      const file = classified, inside = relative(this.root, file).replaceAll('\\', '/');
      if (!this.batchRead) await this.reconcile([file]);
      if (!this.sourceFiles.has(file)) {
        if (this.outsideSources.size < 64) this.outsideSources.add(file);
        return { library: true, untracked: inside };
      }
      const text = await readFile(file, 'utf8'), hash = stampHash(text);
      try {
        const stored = JSON.parse(await readFile(indexPath(this.root, hash), 'utf8')) as { rows: IndexRow[] };
        return { file: inside, hash, rows: stored.rows };
      } catch { /* not built by a host in this project yet */ }
      const index = indexJSX(text, file);
      if (!index) return { refused: 'source-mismatch' };
      return { file: inside, hash, rows: index.rows };
    });
  }
  /** `page`: the files the page draws. Read before the whole-app report is there, the place is judged with them, so a
   * finding that spans the page's files lists all its places on the page. */
  site(file: string, line: number, column?: number, page?: string[]): Promise<SiteResult> {
    return this.read('site', { file: this.file(file), line: this.position(line), ...(column === undefined ? {} : { column: this.position(column) }), ...(page?.length ? { page: page.map(path => this.file(path)) } : {}) });
  }
  text(file: string, line: number, column: number): Promise<TextResult> {
    const path = this.file(file); this.position(line); this.position(column);
    return this.serializeRead(async () => {
      await this.readableSource(path);
      if (!this.batchRead) await this.reconcile([path]);
      if (!this.sourceFiles.has(path) || !/\.[cm]?[jt]sx?$/.test(path)) throw new UsageError('Text edits require a tracked JSX source file.');
      const source = await readFile(path, 'utf8');
      return readText(path, source, line, column);
    });
  }
  edits(file: string, line: number, column?: number): Promise<EditsResult> {
    const params = { file: this.file(file), line: this.position(line), ...(column === undefined ? {} : { column: this.position(column) }) };
    return this.serializeRead(async () => {
      const result = await this.settledRead<Omit<EditsResult, 'revision'>>('edits', params);
      if (result.hash !== this.hashes.get(params.file)) throw stale();
      return { revision: this.revision, ...result };
    });
  }
  private validateClasses(classes: unknown): void {
    if (typeof classes !== 'string' || classes.length > 65536) throw new UsageError('classes must be a string of at most 65536 characters.');
  }
  classes(file: string, line: number, column: number, classes: string): Promise<ClassesResult> {
    this.validateClasses(classes);
    const params = { file: this.file(file), line: this.position(line), column: this.position(column), classes };
    return this.serializeRead(async () => {
      const result = await this.settledRead<Omit<ClassesResult, 'revision'>>('classes', params);
      // Reconcile newly discovered helper paths too. Known cohort inputs were
      // already reconciled by batch, including their retained dependencies.
      const paths = [...new Set(result.classes.flatMap(item => item.sites.map(site => site.file)))].filter(path => !this.batchRead || !this.hashes.has(path));
      if (paths.length && (await this.reconcile(paths)).length) return { revision: this.revision, ...await this.settledRead<Omit<ClassesResult, 'revision'>>('classes', params) };
      return { revision: this.revision, ...result };
    });
  }
  applyText(options: ApplyTextOptions): Promise<ApplyResult> {
    const { file, hash, run: id, from, to } = options ?? {} as ApplyTextOptions;
    return this.writeText(file, hash, id, from, to, (_file, source) => {
      // Re-derive the run from the held file, never trust a client range or text.
      const site = textSites(_file, source).find(site => site.runs.some(run => run.id === id));
      const run = site?.runs.find(run => run.id === id);
      if (!site || !run) throw new UsageError(textWriteErrors.unknown, 'not-found');
      if (run.text !== from) throw stale(textWriteErrors.mismatch);
      const start = run.literal?.start ?? run.start, end = run.literal?.end ?? run.end;
      return { start, end, at: site.element.openingElement.start,
        replacement: run.literal ? encodeTextLiteral(to, run.literal.quote) : encodeJSXText(source.slice(start, end), to) };
    });
  }
  /** Every property family an editor needs for the JSX element at this position, set or not. */
  async props(file: string, line: number, column: number, computed?: Record<string, string>): Promise<PropsResult> {
    const path = this.file(file); this.position(line); this.position(column);
    if (computed !== undefined && (!computed || typeof computed !== 'object' || Array.isArray(computed) || Object.values(computed).some(v => typeof v !== 'string'))) throw new UsageError('computed is an object of property → value strings.');
    const { text, location, site, decisions, unit } = await this.elementFacts(path, line, column);
    return { file: path, line: location.line, column: location.column, hash: sourceHash(text),
      ...elementProps(path, text, location.start, location.tag, decisions, site.declarations, { roles: await this.roleDecisions(), ...(unit ? { unit } : {}), ...(computed ? { computed } : {}) }) };
  }
  /**
   * Recipes (docs/briefs/recipe-engine.md): the shadows and motion this project already has, what the packs offer against
   * them, and what the element wears; then a preview of exactly what a recipe would write, and the write.
   */
  async recipes(file: string, line: number, column: number, chain: ChainLink[] = []): Promise<Record<string, unknown>> {
    const t0 = performance.now(), context = await this.recipeContext(file, line, column, chain), t1 = performance.now(), view = recipesView(context);
    if (process.env.PLUMBER_TIME) process.stderr.write(`time recipes context ${Math.round(t1 - t0)} view ${Math.round(performance.now() - t1)}\n`);
    return view;
  }
  async recipesPreview(params: PlanParams & { file: string; line: number; column: number; chain?: ChainLink[] }): Promise<Record<string, unknown>> {
    return recipesPreview(await this.recipeContext(params.file, params.line, params.column, params.chain), params);
  }
  async recipesApply(params: PlanParams & { file: string; line: number; column: number; chain?: ChainLink[]; hash?: string; hashes?: Record<string, string> }): Promise<{ revision: number; applied: string[]; undo: UndoHandle[]; files: Record<string, string>; choice: string; verdict: unknown; nearest: unknown; notes: string[]; uses?: unknown }> {
    const context = await this.recipeContext(params.file, params.line, params.column, params.chain);
    if (params.hash !== undefined && sourceHash(context.element.text) !== params.hash) throw stale();
    const { plan, writes } = recipesPlan(context, params);
    if (!plan.ok) throw new UsageError(plan.refused ?? 'This recipe cannot be written here.');
    if (!writes.length) return { revision: this.revision, applied: [], undo: [], files: {}, choice: plan.choice, verdict: plan.verdict, nearest: plan.nearest, notes: plan.notes, ...(plan.uses ? { uses: plan.uses } : {}) };
    for (const w of writes) if (params.hashes?.[w.file] !== undefined && params.hashes[w.file] !== w.hash) throw stale();
    const done: UndoHandle[] = [], files: Record<string, string> = {};
    try {
      for (const w of writes) {
        const result = await this.rewrite(this.file(w.file), w.hash, w.after, `${w.role}: ${w.summary}`.slice(0, 120));
        done.push(result.undo); files[w.file] = result.hash;
      }
    } catch (error) {
      // nothing half done: the files already written go back as they were, and their history entries and trace go with them
      await this.putBack(done, error);
    }
    // one recipe, one entry in the history and one undo, however many files it wrote
    const label = `${plan.choice} ${plan.uses?.class ?? plan.uses?.token ?? 'recipe'}`;
    return { revision: this.revision, applied: writes.map(w => `${w.role}:${w.file}`), undo: [this.asOneWrite(done, label)], files, choice: plan.choice, verdict: plan.verdict, nearest: plan.nearest, notes: plan.notes, ...(plan.uses ? { uses: plan.uses } : {}) };
  }
  /**
   * What the recipes know of the project: every css and code file read once, and the index built from them. It is kept while
   * nothing moved: the same files at the same size and modification time, the same generation of changes (every write the session
   * makes reconciles and counts one), and the element's file reading the same. A dial drag asks per tick; only the element's own
   * position is made fresh for each ask.
   */
  private async recipeContext(file: string, line: number, column: number, chain: ChainLink[] = []): Promise<RecipeContext> {
    if (!Array.isArray(chain) || chain.length > 32) throw new UsageError('chain is a list of at most 32 { file, line, column }.');
    const path = this.file(file); this.position(line); this.position(column);
    const { text, location } = await this.elementPlace(path, line, column);
    // the project's files, walked once per generation of changes: every card's suggestions asked, and the walk was most of
    // their 0.8-1.7 s on Twenty (2026-12-01). A file the session doesn't track, added since, waits for the next change.
    const walked = this.recipeWalk?.generation === this.pageGeneration ? this.recipeWalk.found
      : await glob('**/*.{css,ts,tsx,js,jsx,mjs,mts}', { cwd: this.root, absolute: false, dot: false, followSymbolicLinks: false, ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.next/**', '**/*.d.ts', '**/*.min.*'] });
    this.recipeWalk = { generation: this.pageGeneration, found: walked };
    const found = walked;
    const stats = new Map<string, string>();
    // checked side by side: one after another, 1,500 checks were most of each call's 850 ms on Twenty (2026-12-01)
    const rels = found.map(f => f.replaceAll('\\', '/')).sort().slice(0, 1500);
    const infos = await Promise.all(rels.map(rel => stat(resolve(this.root, rel)).catch(() => undefined)));
    rels.forEach((rel, i) => { const info = infos[i]; if (info?.isFile() && info.size <= 300_000) stats.set(rel, `${info.size}:${info.mtimeMs}`); });
    const manifest = await stat(resolve(this.root, 'package.json')).then(info => `${info.size}:${info.mtimeMs}`, () => '');
    const relative_ = relative(this.root, path).replaceAll('\\', '/');
    const kept = this.recipeProject;
    const same = kept && kept.generation === this.pageGeneration && kept.manifest === manifest && kept.stats.size === stats.size && kept.texts.get(relative_) === text && [...stats].every(([rel, key]) => kept.stats.get(rel) === key);
    let project: NonNullable<typeof this.recipeProject>;
    // PLUMBER_TIME=1: whether the kept index was used, and why not
    if (process.env.PLUMBER_TIME) process.stderr.write(`time recipes ${same ? 'kept' : `rebuilt (${!kept ? 'none kept' : kept.generation !== this.pageGeneration ? 'generation' : kept.manifest !== manifest ? 'manifest' : kept.stats.size !== stats.size ? `files ${kept.stats.size} to ${stats.size}` : kept.texts.get(relative_) !== text ? 'element text' : 'a file changed'})`}\n`);
    if (same) project = kept;
    else {
      const texts = new Map<string, string>();
      for (const [rel, key] of stats) texts.set(rel, kept?.stats.get(rel) === key ? kept.texts.get(rel)! : await readFile(resolve(this.root, rel), 'utf8'));
      texts.set(relative_, text);
      let dependencies: Record<string, string> = {};
      try { const pkg = JSON.parse(await readFile(resolve(this.root, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>; dependencies = { ...pkg.dependencies, ...pkg.devDependencies }; } catch { /* no package.json */ }
      const spec = await this.request<ProjectSpec>('spec').catch(() => undefined);
      const index = indexProject({ files: [...texts].map(([p, t]) => ({ path: p, text: t })), dependencies, themeFile: spec?.tokens.file ?? null });
      this.recipeIndexes++;
      project = { generation: this.pageGeneration, manifest, stats, texts, index };
      // a project too large to keep read is read again each time rather than held
      this.recipeProject = [...texts.values()].reduce((n, t) => n + t.length, 0) <= 32_000_000 ? project : undefined;
    }
    // the usages above the element (as class-site takes them), read fresh: a class passed in is read, and written, there
    const links: { file: string; line: number; column: number }[] = [], fresh = new Map<string, string>([[relative_, text]]);
    for (const link of chain) {
      const linked = await this.sources()(link?.file, link?.line, link?.column), rel = relative(this.root, linked.path).replaceAll('\\', '/');
      if (!fresh.has(rel)) fresh.set(rel, linked.text);
      links.push({ file: rel, line: linked.line, column: linked.column });
    }
    const read = (p: string) => fresh.get(p) ?? project.texts.get(p);
    return { index: project.index, read, modules: this.modules('relative', p => read(p)), element: { file: relative_, text, start: location.start, tag: location.tag, line: location.line, column: location.column, ...(links.length ? { chain: links } : {}) } };
  }
  /** A whole file replaced with the text a plan made, under the same guards as every write: the hash it was read at, one
   * regular file, a result that still parses, one undo handle. */
  private async rewrite(path: string, hash: string, next: string, label: string, blocksRemoved = 0): Promise<{ hash: string; undo: UndoHandle }> {
    return this.serialize(async () => {
      const current = await this.readForWrite(path), before = current.text;
      if (current.hash !== hash) throw stale();
      parsesAsBefore(path, before, next);
      if (/\.css$/.test(path) && topBlocks(next).length < topBlocks(before).length - blocksRemoved) throw new UsageError('The change would leave the stylesheet unreadable, so nothing was written.');
      const written = await this.commit(path, current, next);
      this.recipeProject = undefined;
      const was = before.split('\n'), now = written.text.split('\n');
      let line = 0; while (line < was.length && line < now.length && was[line] === now[line]) line++;
      return { hash: written.hash, undo: this.record(path, before, written.hash, line + 1, label) };
    });
  }
  /** The owner's decisions per type role, from the config (config.system.type.roles). */
  private async roleDecisions(): Promise<RoleOverrides> {
    const config = await loadConfig(this.root, this.options.config).catch(() => undefined);
    return config?.value.system?.type?.roles ?? {};
  }
  /** The element's file and where its JSX is: all the recipes need. elementFacts adds the site, the project's decisions
   * and the spacing unit, and its decisions check the whole project on disk (0.7-0.8 s on Twenty, every card). */
  private async elementPlace(path: string, line: number, column: number) {
    await this.readableSource(path);
    if (!/\.[cm]?[jt]sx$/.test(path) && !/\.[cm]?jsx?$/.test(path)) throw new UsageError('Properties need a JSX source file.');
    const text = await readFile(path, 'utf8');
    const location = jsxLocation(path, text, line, column, undefined, 'any');
    if (!location) throw new UsageError('Source position does not identify an authored JSX element.');
    return { text, location };
  }
  private async elementFacts(path: string, line: number, column: number) {
    const { text, location } = await this.elementPlace(path, line, column);
    const [site, decisions, unit] = await Promise.all([this.site(path, location.line, location.column), this.decisions(), this.spacingUnit()]);
    if (sourceHash(await readFile(path, 'utf8')) !== sourceHash(text)) throw stale();
    return { text, location, site, decisions, unit };
  }
  /**
   * Keep it: each site accepted as an exception in the ledger, exactly as `plumber ledger accept --rule <rule> --site
   * <file:line> --why "…"` does (a ledger that does not exist yet is created the same way, with the current decisions).
   * The next read reports those sites as exceptions. The ledger lives under .plumber, which the write history never
   * touches, so this has no undo: `plumber ledger` and a text editor do.
   */
  async accept(options: AcceptOptions): Promise<AcceptResult> {
    const { rule, sites, why } = options ?? {} as AcceptOptions;
    if (typeof rule !== 'string' || !rule.trim() || !Array.isArray(sites) || !sites.length || sites.length > 200) throw new UsageError('Accept requires a rule, one to two hundred sites and a why.');
    if (typeof why !== 'string' || !why.trim() || /[\r\n]/.test(why) || why.length > 120) throw new UsageError('Accept requires a why: one line, at most 120 characters.');
    const places = sites.map(site => {
      if (!site || typeof site.file !== 'string' || !site.file.trim() || typeof site.text !== 'string') throw new UsageError('Each site is { file, line, column, text }.');
      return { file: this.file(site.file), line: this.position(site.line), column: this.position(site.column), text: site.text };
    });
    // the report is read before the write lock is taken: reads queue behind it
    const report = await this.report();
    // the ledger keys of the named sites alone: two causes on one line are two keys, and only the asked-for one moves
    const keys = [...findingGroups(report).values()].filter(group => group.finding.rule === rule && group.sites.some(s => places.some(p => p.file === s.file && p.line === s.line && p.column === s.column && p.text === s.text))).map(group => group.entry.key);
    if (!keys.length) throw new UsageError('No current finding matches the supplied rule and sites.');
    return this.serialize(async () => {
      this.due();
      const ledger = ledgerPath(this.root);
      for (const key of keys) await ledgerCommand('accept', report, { key, why: why.trim() });
      await this.reconcile([ledger]);
      return { accepted: keys.length };
    });
  }
  /**
   * The whole Apply in one request, in order: theme tokens, then class swaps per file, then the ledger. Each item
   * stands alone (one refusal stops nothing else) and each file's hash moves on within the batch: an item may send the
   * hash the file had when the batch began or the hash after the previous write to it; only a hash that was already
   * stale fails that item. An item found by content (a token, a stylesheet block) simply moves on; an item with
   * positions (a swap's line and column) sent against the batch-start text of a file written since has each place
   * found again in the text the file has now, or that place refused: nothing is applied against positions computed on
   * other text. Every written file gets its own history entry and undo handle, as the single endpoints do.
   */
  async applyAll(options: ApplyAllOptions): Promise<ApplyAllResult> {
    const { tokens = [], css = [], swaps = [], accepts = [] } = options ?? {};
    if (![tokens, css, swaps, accepts].every(Array.isArray) || tokens.length + css.length + swaps.length + accepts.length === 0) throw new UsageError('Apply needs at least one token, swap or accept.');
    if (tokens.length + css.length + swaps.length + accepts.length > 400) throw new UsageError('Apply takes at most four hundred items.');
    const result: ApplyAllResult = { results: { tokens: [], css: [], swaps: [], accepts: [] }, undo: [], labels: [] };
    // One transaction at a time: an apply-all that arrives while another writes waits for it to end. The host holds
    // hot updates from `start` to `end` (hosts/vite.ts) and tells the page once it is done; two open at once would
    // end each other's hold. Their items would take the write lock one by one anyway, so nothing is slower for it.
    const run = this.applying.then(async () => {
      this.emit('transaction', { phase: 'start' });
      this.transaction = true;
      try { return await this.applyEach({ tokens, css, swaps, accepts }, result); }
      finally { this.transaction = false; this.emit('transaction', { phase: 'end', ...result }); }
    });
    this.applying = run.catch(() => { /* its caller has the error; the next apply-all still runs */ });
    return run;
  }
  private transaction = false;
  private applying: Promise<unknown> = Promise.resolve();
  /** The transaction is alive: the host's dead-transaction timer measures silence, so a long apply is never released mid-write. */
  private progress(): void { if (this.transaction) this.emit('transaction', { phase: 'progress' }); }
  private async applyEach({ tokens, css, swaps, accepts }: Required<ApplyAllOptions>, result: ApplyAllResult): Promise<ApplyAllResult> {
    // each file as it was when the batch began (its text, for the positions computed on it), and the hash it has now
    const began = new Map<string, { hash: string; text: string }>(), latest = new Map<string, string>();
    const begin = async (path: string) => {
      if (began.has(path)) return;
      const text = await readFile(path, 'utf8').catch(() => ''), hash = sourceHash(text);
      began.set(path, { hash, text }); latest.set(path, hash);
    };
    /** the hash an item found by content is written with: the batch-start hash moves on to the latest */
    const hashFor = async (file: string, sent: string): Promise<string> => {
      const path = this.file(file); await begin(path);
      if (sent === latest.get(path)) return sent;
      if (sent === began.get(path)!.hash) return latest.get(path)!;
      throw stale();
    };
    /** a swap's edits with their places found again in the text the file has now, when it was written since the batch
     * began; a place inside a run the earlier write changed is refused, never guessed */
    const rebase = async (swap: SwapsOptions): Promise<{ swap: SwapsOptions; refused: RefusedSwap[] }> => {
      const path = this.file(swap.file); await begin(path);
      const was = began.get(path)!, now = latest.get(path)!;
      if (swap.hash === now) return { swap, refused: [] };
      if (swap.hash !== was.hash) throw stale();
      const text = await readFile(path, 'utf8');
      if (sourceHash(text) !== now) throw stale();
      const moves = hunks(was.text, text), refused: RefusedSwap[] = [], edits: SwapsOptions['edits'] = [];
      for (const e of swap.edits) {
        const place = relocate(was.text, text, moves, e.line, e.column), at = e.at ? relocate(was.text, text, moves, e.at.line, e.at.column) : undefined;
        if (!place || e.at && !at) { refused.push({ line: e.line, column: e.column, from: e.from, to: e.to, reason: 'This place was written earlier in this apply; read it again.' }); continue; }
        edits.push({ ...e, ...place, ...(at ? { at } : {}) });
      }
      return { swap: { ...swap, hash: now, edits }, refused };
    };
    const moved = (file: string, hash: string) => latest.set(this.file(file), hash);
    const message = (error: unknown) => error instanceof UsageError ? error.message : errorMessage(error);
    /** what a failed item answers: its sentence and its code */
    const failed = (error: unknown) => ({ error: message(error), code: errorCode(error) });
    const swapFile = async (swap: SwapsOptions, token?: string) => {
      const tag = token === undefined ? {} : { token };
      try {
        const based = await rebase(swap);
        if (!based.swap.edits.length) throw new UsageError(`${based.refused.length === 1 ? 'The change could not be written' : 'None of these changes could be written'}: ${based.refused[0]!.reason}`);
        const written = await this.swaps(based.swap);
        moved(swap.file, written.hash);
        result.undo.push(written.undo); result.labels.push(written.undo.label);
        result.results.swaps.push({ file: swap.file, ok: true, applied: written.applied, refused: [...based.refused, ...written.refused ?? []], ...tag });
      } catch (error) { result.results.swaps.push({ file: String(swap?.file), ok: false, applied: [], refused: [], ...tag, ...failed(error) }); }
    };
    // a token's own class goes to the places its cause had before the theme changed: once the token is in the theme
    // the value matches it, and the finding that named those places is gone
    const before = tokens.some(token => token.then) ? await this.report() : undefined;
    // the tokens bound for one file, in a row, are one guarded write of it (a type system's thirty tokens were thirty
    // writes and thirty analysis refreshes); each still stands alone in the answer, and each gets its own trace change
    for (let k = 0; k < tokens.length;) {
      const file = String(tokens[k]?.file), run: typeof tokens = [];
      while (k < tokens.length && String(tokens[k]?.file) === file) run.push(tokens[k++]!);
      this.progress();
      const fail = (token: typeof run[number], error: unknown) => result.results.tokens.push({ name: String(token?.name), ok: false, ...failed(error) });
      // a token whose hash is already stale fails on its own; the rest go in with the hash the file has now
      const live: typeof run = [];
      let hash: string | undefined;
      for (const token of run) { try { hash = await hashFor(file, token.hash); live.push(token); } catch (error) { fail(token, error); } }
      if (!live.length) continue;
      let written: TokensResult;
      try { written = await this.tokens({ file, hash: hash!, tokens: live.map(({ name, value, why }) => ({ name, value, ...(why === undefined ? {} : { why }) })) }); }
      catch (error) { for (const token of live) fail(token, error); continue; }
      moved(file, written.hash);
      if (written.undo) { result.undo.push(written.undo); result.labels.push(written.undo.label); }
      for (const [index, token] of live.entries()) {
        const outcome = written.results[index]!;
        if (!outcome.ok) { fail(token, new UsageError(outcome.error ?? 'The token was not written.')); continue; }
        result.results.tokens.push({ name: token.name, ok: true });
        // the token's own class, now that the theme has it: at every place of its cause, or the swaps sent with it
        try {
          const { then } = token;
          if (then && 'cause' in then) await this.swapCause(then, result, moved, before, token.name);
          else if (then) for (const swap of then.swaps ?? []) await swapFile(swap, token.name);
        } catch (error) { result.results.swaps.push({ file, ok: false, applied: [], refused: [], token: token.name, ...failed(error) }); }
      }
    }
    // the stylesheet blocks (a type role's utilities), after the tokens they read
    for (const block of css) {
      this.progress();
      try {
        const written = await this.appendCss({ ...block, hash: await hashFor(block.file, block.hash) });
        moved(block.file, written.hash);
        if (written.undo) { result.undo.push(written.undo); result.labels.push(written.undo.label); }
        result.results.css.push({ file: block.file, ok: true, written: written.written });
      } catch (error) { result.results.css.push({ file: String(block?.file), ok: false, written: false, ...failed(error) }); }
    }
    for (const swap of swaps) {
      this.progress();
      if ('cause' in swap) { await this.swapCause(swap, result, moved); continue; }
      await swapFile(swap);
    }
    for (const accept of accepts) {
      try {
        const done = await this.accept(accept);
        result.results.accepts.push({ rule: accept.rule, ok: true, accepted: done.accepted });
      } catch (error) { result.results.accepts.push({ rule: String(accept?.rule), ok: false, accepted: 0, ...failed(error) }); }
    }
    return result;
  }
  /**
   * A whole cause: every site in the project's report with the rule and class text (not only what a page has read),
   * each rewritten with the same spelling the single edits use (classEdit), at its literal when the class is read
   * through a variable. One guarded write per file, with history and undo; a place that cannot be rewritten is refused
   * with its reason; `places` is the total found.
   */
  private async swapCause({ cause, file: only }: CauseSwap, result: ApplyAllResult, moved: (file: string, hash: string) => void, placesFrom?: Report, token?: string): Promise<void> {
    const entry = (file: string, fields: Partial<ApplyAllResult['results']['swaps'][number]>) => result.results.swaps.push({ file, ok: false, applied: [], refused: [], cause, ...(token === undefined ? {} : { token }), ...fields });
    if (!cause || typeof cause.rule !== 'string' || typeof cause.text !== 'string' || !cause.text.trim() || typeof cause.choice !== 'string' || !cause.choice.trim()) { entry(only ?? '', { error: 'A cause needs a rule, the class text and the chosen token or class.' }); return; }
    const report = await this.report(), source = placesFrom ?? report;
    // the places: every site of the rule's findings with this class; when no finding of the rule names this class
    // (the token was just added and the value now matches it), every declaration with this class
    const named = source.findings.filter(f => f.rule === cause.rule && f.sites.some(site => site.text === cause.text));
    const seen = new Set<string>();
    const places = (named.length ? named.flatMap(f => f.sites.map(site => ({ site, declaration: atSite(f, site) }))) : source.declarations.filter(d => d.site.text === cause.text).map(d => ({ site: d.site, declaration: d })))
      .filter(({ site }) => { const at = site.defined ?? site, key = `${at.file}:${at.line}:${at.column}`; return site.text === cause.text && (!only || this.file(only) === site.file) && !seen.has(key) && seen.add(key); });
    if (!places.length) { entry(only ?? '', { places: 0, error: 'No place in your code has that class under that rule. Check again.' }); return; }
    const decision = [...report.decisions, ...report.decisionInventory ?? []].find(d => d.name === cause.choice);
    const theme = new Set([...report.decisions, ...report.decisionInventory ?? []].map(d => d.name));
    // the file each place is written in: the literal, when the class is read through a variable
    const byFile = new Map<string, typeof places>();
    for (const place of places) { const at = place.site.defined?.file ?? place.site.file; byFile.set(at, [...byFile.get(at) ?? [], place]); }
    for (const [path, group] of byFile) {
      const file = relative(this.root, path).replaceAll('\\', '/');
      const refused: RefusedSwap[] = [];
      let source: string;
      try { source = await readFile(path, 'utf8'); } catch (error) { entry(file, { places: places.length, error: errorMessage(error), code: 'internal' }); continue; }
      const starts = lineStarts(source);
      const edits: { line: number; column: number; start: number; end: number; to: string }[] = [];
      for (const { site, declaration } of group) {
        const at = site.defined ?? site;
        const use = decision ? useFor(decision, declaration.prop, theme) : { class: cause.choice, css: '' };
        const change = classEdit({ ...declaration, site }, use);
        const start = (starts[at.line - 1] ?? -1) + at.column - 1;
        const reason = !change ? 'This spelling cannot be rewritten automatically; change it by hand.'
          : starts[at.line - 1] === undefined || source.slice(start, start + site.text.length) !== site.text ? 'This class is no longer written here. Check again.'
          : edits.some(e => e.start < start + site.text.length && start < e.end) ? 'Another of these changes touches the same classes; apply them one at a time.' : undefined;
        if (reason || !change) { refused.push({ line: at.line, column: at.column, from: site.text, to: change?.to ?? '', reason: reason! }); continue; }
        edits.push({ line: at.line, column: at.column, start, end: start + site.text.length, to: change.beside ? `${site.text} ${change.to}` : change.to });
      }
      if (!edits.length) { entry(file, { places: places.length, refused, error: 'None of these places could be rewritten.' }); continue; }
      edits.sort((a, b) => a.start - b.start);
      try {
        const hash = sourceHash(source);
        const written = await this.writeText(path, hash, `cause:${cause.rule}:${cause.text}`, cause.text, edits[0]!.to, (_file, text) => {
          if (sourceHash(text) !== hash) throw stale();
          let next = text;
          for (const e of edits.toReversed()) next = next.slice(0, e.start) + e.to + next.slice(e.end);
          return { start: 0, end: text.length, replacement: next, at: edits[0]!.start };
        }, `${cause.text} → ${edits[0]!.to}${edits.length > 1 ? ` (${edits.length} places)` : ''}`);
        moved(file, written.hash);
        result.undo.push(written.undo); result.labels.push(written.undo.label);
        entry(file, { ok: true, applied: edits.map(e => `swap:${e.line}:${e.column}`), refused, places: places.length });
      } catch (error) { entry(file, { places: places.length, refused, error: error instanceof UsageError ? error.message : errorMessage(error), code: errorCode(error) }); }
    }
  }
  /** A stylesheet block (a type role's @utility) appended to the theme file, with the token write's guards: the
   * same file identity and hash, the same blocks as before plus the new ones, one undo handle. Already there → nothing. */
  async appendCss(options: CssOptions): Promise<Omit<TokenResult, 'then'>> {
    const { file, hash, css } = options ?? {} as CssOptions;
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || typeof css !== 'string' || !css.trim()) throw new UsageError('A stylesheet write requires file, hash and css.');
    if (css.length > 20000 || /<\/?script|@import|url\(/i.test(css)) throw new UsageError('A stylesheet block is at most twenty thousand characters of plain CSS.');
    // only what this engine proposed goes into the theme: client text is never CSS (boundaries.md B5)
    if (!this.proposedCss.includes(css.trim())) throw new UsageError('This stylesheet block is not one React Plumber proposed, so nothing was written. Ask for the system again and apply what it answers.');
    const spec = await this.request<ProjectSpec>('spec');
    if (!spec.tokens.file || file.replaceAll('\\', '/') !== spec.tokens.file) throw new UsageError(`Styles go in ${spec.tokens.file ?? 'your theme file'}, not ${file}.`);
    const path = this.file(file), block = css.trim();
    return this.serialize(async () => {
      if (!/\.css$/.test(path)) throw new UsageError('Styles are written to a stylesheet.');
      const current = await this.readForWrite(path), before = current.text;
      if (current.hash !== hash) throw stale();
      if (before.includes(withEol(block, current.eol))) return { revision: this.revision, file: path, hash, applied: [], written: false, undo: null };
      const next = `${before.replace(/\s*$/, '')}\n\n${block}\n`;
      const added = block.match(/^@utility\b|^[^\s{]/gm)?.length ?? 1;
      if (topBlocks(next).length < topBlocks(before).length || topBlocks(next).length > topBlocks(before).length + added) throw new UsageError('The change would leave the stylesheet unreadable, so nothing was written.');
      const written = await this.commit(path, current, next);
      const undo = this.record(path, before, written.hash, 1, `${block.match(/@utility\s+([\w-]+)/g)?.length ?? 1} type role classes`);
      return { revision: this.revision, file: path, hash: written.hash, applied: ['css'], written: true, undo };
    });
  }
  /**
   * Rename colour tokens across the project (docs/design/token-spec.md §3.3, rules/colour-rename.ts): the theme's
   * `--color-<old>` and every utility class that uses it, in every source file and the theme, as one transaction with
   * one undo per file. Refused whole when a new name is already a token of the theme (it would merge two colours).
   */
  async rename(options: RenameOptions): Promise<RenameResult> {
    const map = (options ?? {} as RenameOptions).map;
    const invalid = validRenameMap(map);
    if (invalid) throw new UsageError(invalid);
    const spec = await this.request<ProjectSpec>('spec');
    const theme = spec.tokens.file ? this.file(spec.tokens.file) : undefined;
    const variables = renamesVariables(map);
    const paths = [...new Set([...this.sourceFiles, ...(theme ? [theme] : []), ...(variables ? await this.stylesheetFiles() : [])])].filter(p => /\.(?:[cm]?[jt]sx?|css|s[ac]ss)$/.test(p)).sort();
    // a new name that is already a token would merge two colours: refuse before writing anything
    // a whole custom property renamed onto one that is declared already would merge two tokens
    if (variables) for (const path of paths.filter(p => /\.(?:css|s[ac]ss)$/.test(p))) {
      const text = await readFile(path, 'utf8').catch(() => '');
      const clash = Object.values(map).find(to => new RegExp(`(?<![\\w-])${to.replace(/-/g, '\\-')}\\s*:`).test(text) && !(to in map));
      if (clash) throw new UsageError(`${clash} is already declared in ${relative(this.root, path)}; renaming onto it would merge two tokens.`);
    }
    if (theme && !variables) {
      const text = await readFile(theme, 'utf8').catch(() => '');
      const clash = Object.values(map).find(to => new RegExp(`--color-${to.replace(/-/g, '\\-')}\\s*:`).test(text) && !(to in map));
      if (clash) throw new UsageError(`--color-${clash} is already in ${spec.tokens.file}; renaming onto it would merge two colours.`);
    }
    const result: RenameResult = { revision: this.revision, files: [], uses: 0, byName: {}, undo: [], labels: [] };
    const none = { tokens: [], css: [], swaps: [], accepts: [] };
    await this.manyFiles(async () => {
      for (const path of paths) {
        this.progress();
        const before = await readFile(path, 'utf8').catch(() => null);
        if (before === null) continue;
        const { text: after, count } = renameInText(before, map);
        if (!count.uses) continue;
        const file = relative(this.root, path).replaceAll('\\', '/');
        try {
          const written = await this.serialize(async () => {
            // the same guards as every write (readForWrite, commit): the file as read, one regular file, the text unchanged
            const current = await this.readForWrite(path);
            if (current.text !== before) throw stale();
            const committed = await this.commit(path, current, after);
            return this.record(path, before, committed.hash, 1, `${count.uses} ${variables ? 'token' : 'colour'} ${count.uses === 1 ? 'name' : 'names'} renamed`);
          });
          result.undo.push(written); result.labels.push(written.label);
          result.files.push({ file, ok: true, uses: count.uses });
          result.uses += count.uses;
          for (const [name, n] of Object.entries(count.byName)) result.byName[name] = (result.byName[name] ?? 0) + n;
        } catch (error) { result.files.push({ file, ok: false, uses: 0, error: error instanceof UsageError ? error.message : errorMessage(error) }); }
      }
    }, () => ({ results: none, undo: result.undo, labels: result.labels }));
    result.revision = this.revision;
    return result;
  }
  /**
   * The type system this code is reaching for (docs/research/type-roles.md): its roles, members, cost and the write
   * that makes it the system, from the report's places and, when a page was measured, the census that confirms them.
   */
  async system(options: SystemOptions = {}): Promise<SystemResult> {
    const { files, exclude, roles, scope, route } = options ?? {};
    let { census } = options ?? {};
    if (scope !== undefined && scope !== 'page' && scope !== 'project') throw new UsageError('scope is "page" or "project".');
    if (scope === 'project') {
      // one ladder for the project: every route's text as last measured, the page's own (fresher) entries over it
      const kept = await projectCensus(this.root);
      if (!kept) throw new UsageError('There is no census of the project yet.\n  → plumber system --url <your dev server>', 'no-census');
      // the page's own census replaces what was kept for its route, nothing else: a header drawn on forty routes keeps
      // its other thirty-nine readings, so the ladder is the same whichever page asks
      census = [...kept.entries.filter(e => !route || (e as { route?: string }).route !== route), ...(Array.isArray(census) && route ? census : [])];
    }
    if (census !== undefined && (!Array.isArray(census) || census.length > 20000)) throw new UsageError('A census is a list of at most twenty thousand elements.');
    const config = await loadConfig(this.root, this.options.config).catch(() => undefined);
    const excluded = [...(config?.value.system?.exclude ?? []), ...(Array.isArray(exclude) ? exclude.filter((p): p is string => typeof p === 'string') : [])];
    // decisions win: the config's, then the request's (a dry run with decisions not yet written into the config)
    const overrides: Record<string, RoleOverride> = { ...(config?.value.system?.type?.roles ?? {}), ...(roles && typeof roles === 'object' ? roles : {}) };
    const members = new Map<string, TypeMember>();
    const member = (where: { file: string; line: number; column: number }, tag: string, declarations: Report['declarations'], entry?: CensusEntry): TypeMember | undefined => {
      // a class behind a variant (`first-letter:uppercase`, `md:text-lg`, `hover:font-medium`) is not the element's own type
      // at rest: it is neither read into the place nor swapped out (crafting-ui's rule titles lost their capital letter)
      const type = declarations.filter(d => isTypeProp(d.prop) && !(['class', 'arbitrary'].includes(d.origin) && (d.site.text ?? '').replace(/\[[^\]]*\]/g, '').includes(':')));
      const classes = new Map<string, TypeClass>();
      let fixed: string | undefined;
      for (const d of type) {
        if (d.origin === 'inline') { fixed = 'an inline style sets its type; change it by hand'; continue; }
        if (!['class', 'arbitrary', 'apply'].includes(d.origin)) continue;
        if (d.site.defined || d.site.file !== this.file(where.file) || d.site.line !== where.line) { fixed = 'its classes are written elsewhere (a variable or a helper); change them there'; continue; }
        const c = classes.get(d.site.text) ?? { text: d.site.text, props: [], value: d.resolved ?? d.value, origin: d.origin };
        if (!c.props.includes(d.prop)) c.props.push(d.prop);
        classes.set(d.site.text, c);
      }
      const value = (prop: string) => { const d = type.filter(d => d.prop === prop).at(-1); return d ? { raw: d.value, resolved: d.resolved ?? d.value } : undefined; };
      const fontSize = value('font-size'), lineHeight = value('line-height'), letterSpacing = value('letter-spacing'), weight = value('font-weight'), transform = value('text-transform');
      const computed = entry?.computed;
      const size = computed?.size ?? px(fontSize?.resolved);
      if (size === null || size === undefined) return undefined;
      const fluid = fontSize && /clamp\(|\bmin\(|\bmax\(/.test(fontSize.raw) ? fontSize.raw : undefined;
      const lhLowered = lineHeight ? (/^[\d.]+$/.test(lineHeight.resolved.trim()) ? parseFloat(lineHeight.resolved) : (px(lineHeight.resolved, size) ?? 0) / size) : null;
      const current: TypeBundle = {
        size: fluid ? null : size, ...(fluid ? { sizeText: fluid } : {}),
        // leading is what the code sets at the element (a class or inline), never the inherited computed value
        lineHeight: lhLowered === null ? null : Math.round(lhLowered * 1000) / 1000,
        letterSpacing: Math.round(((computed?.letterSpacing !== undefined && computed.letterSpacing !== null ? computed.letterSpacing : (px(letterSpacing?.resolved, size) ?? 0)) / size) * 1000) / 1000,
        weight: computed?.weight ?? (parseInt(weight?.resolved ?? '400', 10) || 400),
        transform: (computed?.transform ?? transform?.resolved) === 'uppercase' ? 'uppercase' : 'none',
      };
      return { site: { file: where.file, line: where.line, column: where.column }, ...(entry ? { stamp: entry.stamp } : {}), tag, classes: [...classes.values()], current, list: !!entry?.list, ...(typeof entry?.sentence === 'boolean' ? { sentence: entry.sentence } : {}), ...(entry?.number ? { number: true } : {}), ...(entry?.control ? { control: true } : {}), elements: 1, ...(fixed ? { fixed } : {}) };
    };
    if (census?.length) {
      // the measured page: one member per stamp, with the elements that rendered it
      const unique = new Map<string, CensusEntry & { elements: number }>();
      for (const c of census) { if (!c || typeof c.stamp !== 'string' || typeof c.tag !== 'string') throw new UsageError('Each census element is { stamp, tag, list?, computed? }.'); const n = Number.isFinite(c.elements) ? Math.max(1, Math.floor(c.elements!)) : 1; const u = unique.get(c.stamp); if (u) u.elements += n; else unique.set(c.stamp, { ...c, elements: n }); }
      const entries = [...unique.values()];
      const answers = await this.page(entries.map(c => ({ stamp: c.stamp, tag: c.tag })));
      entries.forEach((c, i) => {
        const a = answers.items[i]!;
        if (a.status !== 'ready' || !a.site || a.file === undefined || a.line === undefined || a.column === undefined) return;
        const m = member({ file: a.file, line: a.line, column: a.column }, c.tag, a.site.declarations, c);
        if (m) { m.elements = c.elements; members.set(`${m.site.file}:${m.site.line}:${m.site.column}`, m); }
      });
    } else {
      // no measured page: every host element in the files that sets its own text size
      const paths = (files?.length ? files.map(f => this.file(f)) : [...this.sourceFiles]).filter(p => /\.[cm]?[jt]sx$/.test(p) && this.sourceFiles.has(p)).sort();
      const targets: { file: string; line: number; column: number; tag: string }[] = [];
      for (const path of paths) {
        const text = await readFile(path, 'utf8').catch(() => '');
        if (!text) continue;
        const rel = relative(this.root, path).replaceAll('\\', '/');
        for (const entry of indexSource(path, text)) if (/^[a-z]/.test(entry.component)) targets.push({ file: rel, line: entry.line, column: entry.column, tag: entry.component });
      }
      const answers = await this.many(targets.map(t => ({ method: 'site' as const, args: [t.file, t.line, t.column] })));
      targets.forEach((t, i) => {
        const a = answers[i]!;
        if (!('value' in a)) return;
        const site = a.value as SiteResult;
        if (!site.declarations.some(d => d.prop === 'font-size')) return;
        const m = member(t, t.tag, site.declarations);
        if (m) members.set(`${m.site.file}:${m.site.line}:${m.site.column}`, m);
      });
    }
    // the theme's own text steps, preferred when within 1px of a cluster's mode
    const themeSteps = (await this.decisions()).filter(d => d.origin === 'project' && d.family === 'type' && /^--text-[a-z0-9]+$/.test(d.name)).map(d => px(d.resolved ?? d.value)).filter((n): n is number => n !== null);
    const proposal = proposeTypeRoles([...members.values()], { exclude: excluded, roles: overrides, themeSteps });
    // the write, with the hashes it must find: the theme for tokens and utilities, each source file for its swaps
    const spec = await this.request<ProjectSpec>('spec');
    const theme = spec.tokens.file ?? '', themeHash = spec.tokens.hash ?? '';
    const swaps: SystemWrite['swaps'] = [];
    for (const swap of proposal.write.swaps) { const text = await readFile(this.file(swap.file), 'utf8').catch(() => null); if (text !== null) swaps.push({ ...swap, hash: sourceHash(text) }); }
    const write: SystemWrite = { tokens: proposal.write.tokens.map(t => ({ ...t, file: theme, hash: themeHash })), css: proposal.write.css ? [{ file: theme, hash: themeHash, css: proposal.write.css }] : [], swaps };
    if (proposal.write.css) { this.proposedCss = [...this.proposedCss.filter(block => block !== proposal.write.css!.trim()), proposal.write.css.trim()].slice(-32); }
    return { revision: this.revision, proposal: { ...proposal, write } };
  }
  /** Set one property of an element to one of its steps: replace the class that sets it, or add one. */
  async set(options: SetOptions): Promise<ApplyResult> {
    const { file, hash, line, column, key, token, at } = options ?? {} as SetOptions;
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || typeof key !== 'string' || !key.trim() || typeof token !== 'string' || !token.trim()) throw new UsageError('Set requires file, hash, line, column, key and token.');
    const path = this.file(file); this.position(line); this.position(column);
    const facts = await this.elementFacts(path, line, column);
    if (sourceHash(facts.text) !== hash) throw stale();
    const roles = await this.roleDecisions();
    const current = elementProps(path, facts.text, facts.location.start, facts.location.tag, facts.decisions, facts.site.declarations, { roles, ...(facts.unit ? { unit: facts.unit } : {}) }).props.find(item => item.key === key);
    const label = `${key}: ${current?.token ?? current?.value ?? 'unset'} → ${token}`;
    return this.writeText(path, hash, `set:${key}`, current?.class ?? key, token, (_file, source) => {
      if (sourceHash(source) !== hash) throw stale();
      const change = setProp(_file, source, facts.location.start, facts.location.tag, facts.decisions, facts.site.declarations, key, token, { roles, ...(facts.unit ? { unit: facts.unit } : {}) }, at ? offsetOf(source, at) : undefined);
      return { ...change, replacement: change.replacement };
    }, label);
  }
  /**
   * Style changes in neutral terms (docs/briefs/css-parity.md, layer 0): each change carries what the page saw for its
   * property, a style system (src/styles) turns that into a place in a file and the edits that set it, and the engine
   * checks and commits every edit: the value is plain, each file still parses as it did, and a file that changed since
   * it was read is refused. All of one call is one undo; a change no system can place is said, not guessed.
   */
  async styleWrite(options: { changes: { prop: string; value: string; token?: string; evidence: Evidence }[] }): Promise<Record<string, unknown>> {
    const changes = await Promise.all((options?.changes ?? []).map(async c => (c?.evidence ? { ...c, evidence: await this.evidenceFile(c.evidence) } : c)));
    if (!Array.isArray(changes) || !changes.length || changes.length > 32) throw new UsageError('Style write takes one to thirty-two changes.');
    const read: ReadFile = async (file) => { const path = this.file(file); await this.readableSource(path); const text = await readFile(path, 'utf8'); return { text, hash: sourceHash(text) }; };
    const ctx: StyleContext = { read, root: this.root, classEdit: place => this.classEdit(place) };
    const results: Record<string, unknown>[] = [];
    const byFile = new Map<string, { hash: string; edits: Edit[]; said: string[] }>();
    for (const [index, change] of changes.entries()) {
      const { prop, value, token, evidence } = change ?? {} as typeof change;
      if (typeof prop !== 'string' || !/^[a-z][a-z-]*$/.test(prop) || typeof value !== 'string' || !evidence || typeof evidence !== 'object') { results.push({ index, state: 'failed', why: 'A change is a property, a value and what the page saw.' }); continue; }
      if (!cssValueSafe(value) || token !== undefined && !/^--[\w-]+$/.test(token)) { results.push({ index, state: 'failed', why: 'A value is plain CSS: balanced brackets, no quotes, ; { } or url().' }); continue; }
      let placed;
      try { placed = await locateStyle(evidence, prop, ctx); }
      catch (error) { results.push({ index, state: 'failed', why: error instanceof UsageError ? error.message : 'This change could not be placed.' }); continue; }
      if (!placed) { results.push({ index, state: 'unplaced', why: 'No style system of this project writes this value where the page found it.' }); continue; }
      const { system, origin } = placed;
      if (evidence.hash && evidence.hash !== origin.hash) { results.push({ index, state: 'failed', why: `${origin.said} changed since the card read it. Look again and Sync.`, said: origin.said }); continue; }
      if (origin.writable !== true) { results.push({ index, state: 'failed', why: origin.writable, said: origin.said }); continue; }
      const path = this.file(origin.file);
      const entry = byFile.get(path) ?? byFile.set(path, { hash: origin.hash, edits: [], said: [] }).get(path)!;
      if (entry.hash !== origin.hash) { results.push({ index, state: 'failed', why: 'The file changed while the changes were read. Try again.' }); continue; }
      const edits = system.edit(origin, { prop, value, ...(token ? { token } : {}) });
      // several changes to one element share its class string: the same edit is made once
      for (const e of edits) {
        const target = byFile.get(this.file(e.file)) ?? byFile.set(this.file(e.file), { hash: e.hash ?? origin.hash, edits: [], said: [] }).get(this.file(e.file))!;
        if (target.hash !== (e.hash ?? origin.hash)) throw new UsageError('A file changed while the changes were read. Try again.');
        if (!target.edits.some(x => x.start === e.start && x.end === e.end && x.replacement === e.replacement)) target.edits.push({ ...e, file: this.file(e.file) });
      }
      const to = system.id === 'class' ? (evidence.classes ?? []).map(p => p.to).join(' ') : edits[0]?.replacement.replace(/^; [a-z-]+: /, '') ?? value;
      entry.said.push(`${origin.said} { ${prop}: ${origin.value ?? '(added)'} → ${to} }`);
      results.push({ index, state: 'ok', system: system.id, says: system.says, said: origin.said, file: path, from: origin.value, to, ...(origin.conditions.layer ? { layer: origin.conditions.layer } : {}), ...(origin.conditions.state ? { state: origin.conditions.state } : {}) });
    }
    const done: UndoHandle[] = [], files: Record<string, string> = {};
    try {
      for (const [path, { hash, edits, said }] of byFile) {
        const { text } = await read(path);
        const ordered = edits.toSorted((a, b) => b.start - a.start);
        for (let i = 1; i < ordered.length; i++) if (ordered[i]!.end > ordered[i - 1]!.start) throw new UsageError('Two changes touch the same place in one file. Change them one at a time.');
        let next = text;
        for (const e of ordered) next = next.slice(0, e.start) + e.replacement + next.slice(e.end);
        if (/\.css$/.test(path) && cssErrors(next, path) > cssErrors(text, path)) throw new UsageError('The change would leave the stylesheet unreadable, so nothing was written.');
        if (/\.scss$/.test(path)) { try { compileScss(this.root, path, next); } catch (error) { throw new UsageError(`The change would stop this .scss file compiling, so nothing was written: ${(error as { sassMessage?: string }).sassMessage ?? errorMessage(error).split('\n')[0]}`); } }
        const written = await this.rewrite(path, hash, next, said.join('; ').slice(0, 120));
        done.push(written.undo); files[path] = written.hash;
      }
    } catch (error) { if (done.length) await this.putBack(done, error); throw error; }
    return { revision: this.revision, results, files, undo: done.length ? [this.asOneWrite(done, `${done.length > 1 ? `${done.length} files` : 'style'}: ${results.filter(r => r.state === 'ok').length} change(s)`)] : [] };
  }
  /** Where one property of one element is written, from what the page saw: the card's read of a place (its words,
   * the value as written, the file's hash to send back with the write). Nothing is written. */
  async stylePlace(options: { prop: string; evidence: Evidence }): Promise<Record<string, unknown> | null> {
    const { prop } = options ?? {} as { prop: string; evidence: Evidence };
    if (typeof prop !== 'string' || !/^[a-z][a-z-]*$/.test(prop) || !options?.evidence || typeof options.evidence !== 'object') throw new UsageError('Style place takes a property and what the page saw.');
    const evidence = await this.evidenceFile(options.evidence);
    const read: ReadFile = async (file) => { const path = this.file(file); await this.readableSource(path); const text = await readFile(path, 'utf8'); return { text, hash: sourceHash(text) }; };
    const placed = await locateStyle(evidence, prop, { read, root: this.root, classEdit: place => this.classEdit(place) }).catch(() => null);
    if (!placed) return null;
    const { system, origin } = placed;
    return { system: system.id, says: system.says, said: origin.said, file: origin.file, value: origin.value, hash: origin.hash, conditions: origin.conditions, writable: origin.writable };
  }
  /** Every stylesheet of the project's own (`.css`, `.scss`, `.sass`): its folders walked, never node_modules, build
   * output or plumber's own files; at most two thousand. */
  private async stylesheetFiles(): Promise<string[]> {
    const out: string[] = [], skip = /^(node_modules|\.git|dist|build|out|coverage|\.next|\.nuxt|\.svelte-kit|\.turbo|\.vite|\.vite-cache|\.plumb|\.plumber)$/;
    const walk = async (dir: string, depth: number): Promise<void> => {
      if (depth > 8 || out.length >= 2000) return;
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        if (e.isSymbolicLink()) continue;
        const path = join(dir, e.name);
        if (e.isDirectory()) { if (!skip.test(e.name)) await walk(path, depth + 1); }
        else if (/\.(?:css|s[ac]ss)$/.test(e.name)) out.push(path);
      }
    };
    await walk(this.root, 0);
    return out;
  }
  /** A source the page names from a bundler's root (`[project]/app/page.scss`, Turbopack's): found from this project's
   * root or the folders above it, inside the repository's boundary. Other names are kept as they are. */
  private async evidenceFile(evidence: Evidence): Promise<Evidence> {
    const named = evidence.file;
    if (!named || !named.startsWith('[project]/')) return evidence;
    const rest = named.slice('[project]/'.length), boundary = sourceBoundary(this.root);
    for (let dir = this.root; containsPath(boundary, dir); dir = dirname(dir)) {
      const path = join(dir, rest);
      if (await stat(path).then(s => s.isFile(), () => false)) return { ...evidence, file: path };
      if (dirname(dir) === dir) break;
    }
    return evidence;
  }
  /** The properties a style change can be about, and the declarations that carry each (src/styles/properties.ts). */
  async styleProperties(): Promise<typeof PROPERTIES> { return PROPERTIES; }
  /** One class swap, placed and worked out but not written: the class system's half of a style write (the same
   * element, prop and string resolution `swaps` uses). */
  private async classEdit(place: ClassPlace): Promise<Edit & { hash: string }> {
    const names = (v: string) => String(v ?? '').split(/\s+/).filter(Boolean);
    if (!place || typeof place.file !== 'string' || typeof place.hash !== 'string' || typeof place.from !== 'string' || typeof place.to !== 'string' || names(place.from).length > 8 || names(place.to).length > 8 || (!names(place.from).length && !names(place.to).length)) throw new UsageError('A class change needs its file, hash, place and the classes out and in.');
    const path = this.file(place.file); this.position(place.line); this.position(place.column);
    const facts = place.at && place.of ? await this.pinFacts(path, place.line, place.column) : await this.elementFacts(path, place.line, place.column);
    if (sourceHash(facts.text) !== place.hash) throw stale();
    if (!place.at && !names(place.from).length && isComponentJSX(facts.location.tag)) throw new UsageError(`<${facts.location.tag}> is a component; add the class inside it, by hand.`);
    const pin = place.at ? await this.pinned(path, facts, { line: place.line, column: place.column, at: place.at, ...(place.of ? { of: place.of } : {}) }, pinWrite(names(place.from), names(place.to))) : undefined;
    const change = swapClasses(path, facts.text, facts.location.start, names(place.from), names(place.to), pin);
    return { file: path, hash: place.hash, start: change.start, end: change.end, replacement: change.replacement };
  }
  /** A class fix written as the CSS it stands for, into the styled block that draws the element (styled-css.ts): the
   * way to fix an element styled with CSS-in-JS, which has no class string to change. One write, one undo. */
  /**
   * A class fix on a styled component, written as the CSS it stands for into the block that draws the element: in
   * this file, a file it imports, or at the root of the component it uses (styled-css.ts). Values the project has a
   * token for are written as that token. `hash` is the element's file; the block's file is checked as it is now.
   */
  async styledWrite(options: { file: string; hash: string; line: number; column: number; to: string; surface?: string }): Promise<ApplyResult & { wrote: string[] }> {
    const { file, hash, line, column, to, surface } = options ?? {} as { file: string; hash: string; line: number; column: number; to: string; surface?: string };
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || typeof to !== 'string' || !to.trim()) throw new UsageError('A styled write requires file, hash, line, column and to.');
    const path = this.file(file); this.position(line); this.position(column);
    const { text, location } = await this.elementPlace(path, line, column);
    if (sourceHash(text) !== hash) throw stale();
    const [, decisions] = await Promise.all([loadClassCss(), this.decisions()]);
    const spell = projectSpell(decisions, undefined, typeof surface === 'string' && surface.length < 2000 ? surface.split('|') : undefined);
    const plan = (read?: (p: string) => string) => styledEdit(path, text, location.tag, to, { root: this.root, spell, ...(read ? { read } : {}) });
    let planned: StyledEdit;
    try { planned = plan(); } catch (error) { throw new UsageError((error as Error).message); }
    const target = planned.file, targetHash = target === path ? hash : sourceHash(await readFile(target, 'utf8'));
    const result = await this.writeText(target, targetHash, `styled:${to}`, '∅', to, (_file, source) => {
      if (_file === path && sourceHash(source) !== hash) throw stale();
      const edit = plan(p => p === _file ? source : readFileSync(p, 'utf8'));
      if (edit.file !== _file) throw stale();
      return { start: edit.start, end: edit.end, replacement: edit.replacement, at: edit.start };
    }, planned.added.join('; '));
    return { ...result, wrote: planned.added };
  }
  /** Swap classes on an element (a craft suggestion): take `from` out of its static className, put `to` in its place. */
  /** When the call being run stops being waited for (epoch ms); the coordinator sets it per call. */
  writeBy = Infinity;
  /** The caller has stopped waiting and nothing is written yet: a write it reported as failed must not land later
   * (MetalUI rc.11 review). */
  private due(): void {
    if (Date.now() > this.writeBy) throw new UsageError("Plumber was still reading the project when the time to write ran out, so nothing was written. Run it again once the dev server is idle.", 'timed-out');
  }
  async swap(options: SwapOptions): Promise<ApplyResult> {
    const { file, hash, line, column, from, to, at, of, surface } = options ?? {} as SwapOptions;
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || typeof from !== 'string' || typeof to !== 'string' || !to.trim()) throw new UsageError('Swap requires file, hash, line, column, from and to.');
    const names = (v: string) => v.split(/\s+/).filter(Boolean);
    if (names(from).length > 8 || names(to).length > 8) throw new UsageError('Swap changes at most eight classes.');
    const path = this.file(file); this.position(line); this.position(column);
    // a write pinned to a string reached from the element asked about (`of`) is checked against what that element
    // reaches, so its holder need not be a JSX element: a table another file exports is held by its declaration
    const facts = at && of ? await this.pinFacts(path, line, column) : await this.elementFacts(path, line, column);
    if (sourceHash(facts.text) !== hash) throw stale();
    // a component's usage is not the element that was measured: a class added there may land elsewhere or nowhere
    if (!at && !names(from).length && isComponentJSX(facts.location.tag)) {
      // a styled component (CSS-in-JS) takes the class as the CSS it stands for, in the block that draws it
      try { return await this.styledWrite({ file, hash, line, column, to, ...(surface ? { surface } : {}) }); }
      catch (error) {
        // out of time is said as such, never as "add it by hand", which the fix command answers by writing elsewhere
        if (error instanceof UsageError && error.code === 'timed-out') throw error;
        throw new UsageError(`<${facts.location.tag}> is a component; add the class inside it, by hand (${(error as Error).message.replace(/\.$/, '')}).`);
      }
    }
    const pinned = at ? await this.pinned(path, facts, { line, column, at, ...(of ? { of } : {}) }, pinWrite(names(from), names(to))) : undefined;
    return this.writeText(path, hash, `swap:${from}`, from || '∅', to, (_file, source) => {
      if (sourceHash(source) !== hash) throw stale();
      return swapClasses(_file, source, facts.location.start, names(from), names(to), pinned);
    }, changed(from, to, ''));
  }
  /** The file a pinned write goes into, read as it is, and the holder's position in it as sent. */
  private async pinFacts(path: string, line: number, column: number) {
    await this.readableSource(path);
    return { text: await readFile(path, 'utf8'), location: { line, column, tag: '', start: 0 } };
  }
  /** How class-site reaches a component's file from a usage's import (src/session/modules.ts): the project's resolution
   * (relative, index files, tsconfig paths, vite aliases), source files inside the root only, read as they are now. */
  private modules(scheme: 'absolute' | 'relative' = 'absolute', known: (path: string) => string | undefined = () => undefined): ModuleFacts {
    return projectModules(this.root, absolute => {
      const rel = relative(this.root, absolute).replaceAll('\\', '/'), kept = known(scheme === 'relative' ? rel : absolute);
      if (kept !== undefined) return kept;
      try { return readFileSync(absolute, 'utf8'); } catch { return undefined; }
    }, scheme);
  }
  /** The files class-site reads, each once: an element and the usages of its chain, as the resolver takes them. */
  private sources(texts = new Map<string, string>()) {
    return async (name: string, line: number, column: number): Promise<Located> => {
      if (typeof name !== 'string' || !name.trim()) throw new UsageError('A chain link is { file, line, column }.');
      const path = this.file(name); this.position(line); this.position(column);
      if (!texts.has(path)) { await this.readableSource(path); texts.set(path, await readFile(path, 'utf8')); }
      return { file: name, path, text: texts.get(path)!, line, column };
    };
  }
  /**
   * The string a pinned write names, checked by class-site (`pinnedString`): one of the strings the written element reaches
   * on its own, or, with `of`, one of those reached from the element class-site was asked about through its chain, held
   * by the written element. An add must go into a string that always applies and no other place reads. Never a free
   * offset: a stale or wrong pin is refused, not written somewhere else.
   */
  private async pinned(path: string, facts: { text: string; location: { line: number; column: number } }, edit: { line: number; column: number; at: { line: number; column: number }; of?: PinOrigin }, write: PinWrite): Promise<ClassString> {
    const source = this.sources(new Map([[path, facts.text]]));
    const of = edit.of;
    if (of !== undefined && (!of || typeof of !== 'object' || (of.chain !== undefined && (!Array.isArray(of.chain) || of.chain.length > 32)))) throw new UsageError('of is { file, line, column, chain }.');
    const element = of ? await source(of.file, of.line, of.column) : { file: relative(this.root, path).replaceAll('\\', '/'), path, text: facts.text, line: edit.line, column: edit.column };
    const chain: Located[] = [];
    for (const link of of?.chain ?? []) chain.push(await source(link?.file, link?.line, link?.column));
    return pinnedString({ element, chain, modules: this.modules() }, { path, line: facts.location.line, column: facts.location.column }, offsetOf(facts.text, edit.at), write);
  }
  /** What the source says the element at a position is: its component, library and role, literal props and handlers. */
  // What the source says of a file, kept while its text is the same: a page asks about hundreds of elements in a
  // handful of files, and each question used to index its file again (and, for a tooltip, every file in the project).
  private structureIndexes = new Map<string, { text: string; entries: ReturnType<typeof indexSource> }>();
  private indexed(path: string, text: string): ReturnType<typeof indexSource> {
    const hit = this.structureIndexes.get(path);
    if (hit && hit.text === text) return hit.entries;
    const entries = indexSource(path, text);
    this.structureIndexes.set(path, { text, entries });
    if (this.structureIndexes.size > 2048) this.structureIndexes.delete(this.structureIndexes.keys().next().value!);
    return entries;
  }
  private tooltipProviders: { revision: number; found: { path: string; text: string; entry: ReturnType<typeof indexSource>[number] }[] } | undefined;
  async structure(file: string, line: number, column: number): Promise<StructureResult | null> {
    const path = this.file(file); this.position(line); this.position(column);
    await this.readableSource(path);
    const text = await readFile(path, 'utf8');
    const location = jsxLocation(path, text, line, column, undefined, 'any');
    if (!location) return null;
    const entries = this.indexed(path, text);
    const at = entries.findIndex(entry => entry.start === location.start);
    const entry = entries[at];
    if (!entry) return null;
    const rel = (target: string) => relative(this.root, target).split(sep).join('/');
    const out: StructureResult = { file, line: entry.line, column: entry.column, hash: sourceHash(text), component: entry.component, source: entry.source, library: entry.library, role: entry.role, props: entry.props, handlers: entry.handlers };
    // a tooltip, or a trigger inside one: the provider whose delays it follows
    if (entry.role === 'tooltip' || ancestorWith(entries, at, 'tooltip')) {
      let provider = ancestorWith(entries, at, 'tooltip-provider'), where = path, whereText = text;
      if (!provider) {
        // a provider in a layout file: the project's one, when it has exactly one (looked for once per revision)
        let found = this.tooltipProviders?.revision === this.revision ? this.tooltipProviders.found : undefined;
        if (!found) {
          found = [];
          for (const other of this.sourceFiles) {
            if (!/\.[cm]?[jt]sx$/.test(other) || found.length > 1) continue;
            const t = other === path ? text : await readFile(other, 'utf8').catch(() => '');
            for (const e of this.indexed(other, t)) if (e.role === 'tooltip-provider') found.push({ path: other, text: t, entry: e });
          }
          this.tooltipProviders = { revision: this.revision, found };
        }
        if (found.length === 1) { provider = found[0]!.entry; where = found[0]!.path; whereText = found[0]!.text; }
      }
      if (provider) out.provider = { file: where === path ? file : rel(where), line: provider.line, column: provider.column, hash: sourceHash(whereText), component: provider.component, library: provider.library, props: provider.props };
    }
    return out;
  }
  /**
   * Where each class of an element is written (src/session/class-site.ts): its own className, a variable it reads, or the
   * usage up `chain` (the usages above it, nearest first) that passes the prop it reads. `classes` is a space-separated
   * list; every class of the strings found when absent. Each file a site is in comes with its hash, for the write.
   */
  async classSite(file: string, line: number, column: number, classes?: string, chain: { file: string; line: number; column: number }[] = []): Promise<ClassSiteResult> {
    if (!Array.isArray(chain) || chain.length > 32) throw new UsageError('chain is a list of at most 32 { file, line, column }.');
    if (classes !== undefined && (typeof classes !== 'string' || classes.length > 4000)) throw new UsageError('classes is a space-separated list of class names.');
    const source = this.sources();
    const element = await source(file, line, column);
    const links = [];
    for (const link of chain) links.push(await source(link?.file, link?.line, link?.column));
    const names = classes?.split(/\s+/).filter(Boolean);
    const answer = classSites({ element, chain: links, modules: this.modules(), ...(names?.length ? { classes: names } : {}) });
    const hashes: Record<string, string> = {};
    for (const name of [element, ...links]) hashes[name.file] = sourceHash(name.text);
    // a class written in a table another file exports: the writer needs that file's hash too
    for (const site of answer.classes.flatMap(c => c.sites)) if (!(site.file in hashes)) hashes[site.file] = sourceHash(await readFile(this.file(site.file), 'utf8'));
    return { revision: this.revision, file, hash: hashes[file]!, hashes, ...answer };
  }
  /** Set a literal prop on a component (a craft suggestion of kind prop: delayDuration={500}), in one guarded write. */
  async propEdit(options: PropEditOptions): Promise<ApplyResult> {
    const { file, hash, line, column, name, value } = options ?? {} as PropEditOptions;
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || typeof name !== 'string' || !/^[A-Za-z_][\w-]*$/.test(name)) throw new UsageError('A prop edit requires file, hash, line, column, name and value.');
    if (!['string', 'number', 'boolean'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value)) || (typeof value === 'string' && /[\r\n]/.test(value))) throw new UsageError('A prop edit sets a string, a number or a boolean.');
    const path = this.file(file); this.position(line); this.position(column);
    const facts = await this.elementFacts(path, line, column);
    if (sourceHash(facts.text) !== hash) throw stale();
    return this.writeText(path, hash, `prop:${name}`, name, String(value), (_file, source) => {
      if (sourceHash(source) !== hash) throw stale();
      return setJsxProp(_file, source, facts.location.start, name, value);
    }, `${name}={${JSON.stringify(value)}}`);
  }
  /** A token added to the theme file the spec names, in the shape the file has, then (when asked) the class swap that
   * uses it. Two guarded writes, two undo handles; a swap that is refused puts the theme back as it was. */
  async token(options: TokenOptions): Promise<TokenResult> {
    const { file, hash, name, value, why, then } = options ?? {} as TokenOptions;
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || typeof name !== 'string' || typeof value !== 'string') throw new UsageError('A token write requires file, hash, name and value.');
    checkToken(name, value, why);
    const batch = await this.tokens({ file, hash, tokens: [{ name, value, ...(why === undefined ? {} : { why }) }] });
    const [outcome] = batch.results;
    if (!outcome!.ok) throw new UsageError(outcome!.error ?? 'The token was not written.');
    const write: Omit<TokenResult, 'then'> = { revision: batch.revision, file: batch.file, hash: batch.hash, applied: batch.applied, written: batch.written, undo: batch.undo };
    if (!then) return write;
    try {
      const swapped = await this.swap(then);
      return { ...write, then: swapped };
    } catch (error) {
      // the class could not follow: the theme goes back as it was, so nothing is half done
      return this.putBack(write.undo ? [write.undo] : [], error);
    }
  }
  /** Several tokens into the theme file as one guarded write (one reload, one history entry, one undo handle), each
   * traced as a change of its own so one can be taken back alone. A token already there with its value is fine and
   * not written; one there with another value is refused on its own; the rest are written. A run of tokens with the
   * same why carries one comment. */
  async tokens(options: TokensOptions): Promise<TokensResult> {
    const { file, hash, tokens } = options ?? {} as TokensOptions;
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || !Array.isArray(tokens) || !tokens.length || tokens.length > 400) throw new UsageError('A token write requires file, hash and one to four hundred tokens.');
    const results: TokensResult['results'] = tokens.map(token => ({ name: String(token?.name), ok: true, written: false }));
    const refuse = (index: number, error: unknown) => { results[index] = { name: results[index]!.name, ok: false, written: false, error: error instanceof UsageError ? error.message : errorMessage(error) }; };
    for (const [index, token] of tokens.entries()) { try { if (typeof token?.name !== 'string' || typeof token?.value !== 'string') throw new UsageError('A token write requires file, hash, name and value.'); checkToken(token.name, token.value, token.why); } catch (error) { refuse(index, error); } }
    // the server says where tokens go and whether they may be made (plumber system --spec): the client only repeats it
    const spec = await this.request<ProjectSpec>('spec');
    if (spec.tokens.create === false) throw new UsageError('Your config forbids new tokens (craft.tokens.create). Add it to your theme by hand.');
    if (!spec.tokens.file || file.replaceAll('\\', '/') !== spec.tokens.file) throw new UsageError(`Tokens go in ${spec.tokens.file ?? 'your theme file'}, not ${file}.`);
    const path = this.file(file), shape = spec.tokens.shape ?? 'theme';
    return this.serialize(async (): Promise<TokensResult> => {
      if (spec.tokens.new) throw new UsageError(`Create ${spec.tokens.file} first (plumber system --propose --write makes it), then add tokens to it.`);
      if (!/\.css$/.test(path)) throw new UsageError('Tokens are written to a stylesheet.');
      const current = await this.readForWrite(path), before = current.text;
      if (current.hash !== hash) throw stale();
      const nothing = () => ({ revision: this.revision, file: path, hash, applied: [], written: false, undo: null, results });
      const writing: { index: number; name: string; value: string; why: string }[] = [];
      const seen = new Set<string>();
      for (const [index, token] of tokens.entries()) {
        if (!results[index]!.ok) continue;
        const name = token.name, clean = token.value.trim();
        const declared = new RegExp(`(?:^|[\\s;{])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*([^;}]+)`).exec(before);
        if (declared && declared[1]!.trim() === clean) continue; // already there: nothing to write
        if (declared) { refuse(index, new UsageError(`${name} is already ${declared[1]!.trim()} in ${file}. Pick another name.`)); continue; }
        if (seen.has(name)) { refuse(index, new UsageError(`${name} is sent twice in this write.`)); continue; }
        seen.add(name);
        writing.push({ index, name, value: clean, why: token.why ?? 'added by React Plumber' });
      }
      if (!writing.length) return nothing();
      const next = addTokens(before, shape, writing.map(({ name, value, why }) => ({ name, value, why })) as Parameters<typeof addTokens>[2]).css;
      // the stylesheet's last guard: the same blocks as before (or one more), and every declaration in it
      const blocksBefore = topBlocks(before).length, blocksAfter = topBlocks(next).length;
      if (!(blocksAfter === blocksBefore || blocksAfter === blocksBefore + 1) || writing.some(({ name, value }) => !next.includes(`${name}: ${value};`))) throw new UsageError('The change would leave the stylesheet unreadable, so nothing was written.');
      const made = await this.commit(path, current, next);
      for (const { index } of writing) results[index]!.written = true;
      const written = results.filter(r => r.written);
      const label = written.length === 1 ? `${written[0]!.name}: ${tokens.find(t => t.name === written[0]!.name)!.value.trim()}` : `${written.length} tokens`;
      const undo = this.record(path, before, made.hash, 1, label, true);
      return { revision: this.revision, file: path, hash: made.hash, applied: written.map(r => `token:${r.name}`), written: true, undo, results };
    });
  }
  /** The system the project page settled, into the files that define its tokens: one guarded write per file, one undo
   * for all of them. A value set on a token that isn't there, or a token added after one that isn't, refuses the whole
   * write before anything lands; a token to add that is already there with its value is fine. */
  async systemApply(options: SystemApplyOptions): Promise<SystemApplyResult> {
    const files = options?.files;
    if (!Array.isArray(files) || !files.length || files.length > 20) throw new UsageError('A system write needs the files to change.');
    const tokenName = /^--[\w-]+$/, safeValue = (v: unknown) => typeof v === 'string' && v.trim() !== '' && !/[;{}]/.test(v) && v.length < 200;
    for (const f of files) for (const item of [...(f?.set ?? []), ...(f?.add ?? [])]) {
      if (!tokenName.test(String(item?.name)) || !safeValue(item?.value) || ('after' in item && !tokenName.test(String(item.after)))) throw new UsageError(`Not a token: ${JSON.stringify(item)}.`);
    }
    const escape = (n: string) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const declaration = (n: string) => new RegExp(`(^|[\\s;{])(${escape(n)}\\s*:\\s*)([^;}]+)`, 'g');
    return this.serialize(async (): Promise<SystemApplyResult> => {
      // every file is read and every edit worked out first; nothing lands unless all of it can
      const plans: { path: string; current: SourceText; next: string; set: number; added: number }[] = [];
      for (const f of files) {
        const path = this.editable(f.file);
        if (!/\.css$/.test(path)) throw new UsageError(`Tokens are written to a stylesheet, not ${f.file}.`);
        const current = await this.readForWrite(path);
        let next = current.text, added = 0;
        const placed = new Set<string>();
        for (const { name, value } of f.set ?? []) {
          if (!declaration(name).test(next)) throw new UsageError(`${name} isn't in ${f.file} any more. Reload the page.`);
          next = next.replace(declaration(name), (_m, lead, head) => `${lead}${head}${value.trim()}`);
        }
        for (const { after, name, value } of f.add ?? []) {
          const there = new RegExp(`(?:^|[\\s;{])${escape(name)}\\s*:\\s*([^;}]+)`).exec(next);
          if (there) { if (there[1]!.trim() === value.trim()) continue; throw new UsageError(`${name} is already ${there[1]!.trim()} in ${f.file}.`); }
          const at = new RegExp(`(^|\\n)([ \\t]*)[^\\n]*?${escape(after)}\\s*:[^;}]*;[^\\n]*`).exec(next);
          if (!at) throw new UsageError(`${after} isn't in ${f.file} any more. Reload the page.`);
          // after the anchor's line and after any lines this write already put there, so added steps keep their order
          let end = at.index + at[0].length;
          for (let line; (line = /^\n[ \t]*(--[\w-]+)\s*:[^\n]*/.exec(next.slice(end))) && placed.has(line[1]!);) end += line[0].length;
          next = `${next.slice(0, end)}\n${at[2]}${name}: ${value.trim()};${next.slice(end)}`;
          placed.add(name);
          added++;
        }
        if (next === current.text) continue;
        // the stylesheet's last guard: the same blocks, and every value asked for where it was asked
        if (topBlocks(next).length !== topBlocks(current.text).length) throw new UsageError(`The change would reshape ${f.file}; nothing was written.`);
        for (const { name, value } of [...(f.set ?? []), ...(f.add ?? [])]) if (!new RegExp(`${escape(name)}\\s*:\\s*${escape(value.trim())}\\s*[;}]`).test(next)) throw new UsageError(`${name} didn't land in ${f.file}; nothing was written.`);
        plans.push({ path, current, next, set: (f.set ?? []).length, added });
      }
      if (!plans.length) return { revision: this.revision, written: [], undo: null };
      const handles: UndoHandle[] = [];
      for (const plan of plans) {
        const made = await this.commit(plan.path, plan.current, plan.next);
        handles.push(this.record(plan.path, plan.current.text, made.hash, 1, `${plan.set + plan.added} tokens`, true));
      }
      const undo = this.asOneWrite(handles, options.label ?? 'Your system');
      return { revision: this.revision, written: plans.map(p => ({ file: relative(this.root, p.path).replaceAll('\\', '/'), set: p.set, added: p.added })), undo };
    });
  }
  /** Several class swaps in one file, written together in one guarded write (one reload, one undo): the changes a person
   * accepted on several elements of one file, or the rows of one line. Each swap is found against the file as it is. */
  async swaps(options: SwapsOptions): Promise<ApplyResult> {
    const { file, hash, edits } = options ?? {} as SwapsOptions;
    if (typeof file !== 'string' || !file.trim() || typeof hash !== 'string' || !hash.trim() || !Array.isArray(edits) || !edits.length || edits.length > 200) throw new UsageError('Swaps requires file, hash and one to two hundred edits.');
    const names = (v: string) => v.split(/\s+/).filter(Boolean);
    const path = this.file(file);
    // one swap per element: the same element twice with the same edit is one
    const unique = [...new Map(edits.map(e => [`${e.line}:${e.column}|${e.from}|${e.to}|${e.at?.line ?? ''}:${e.at?.column ?? ''}`, e])).values()];
    for (const e of unique) {
      if (typeof e?.from !== 'string' || typeof e?.to !== 'string' || (!e.to.trim() && !e.from.trim()) || names(e.from).length > 8 || names(e.to).length > 8) throw new UsageError('Each swap needs a class to take out or one to put in (at most eight of each).');
      this.position(e.line); this.position(e.column);
    }
    // Every place that can be written is; a place that can't (a className built at runtime, a component's usage, a
    // class not written there) is refused on its own, with its reason. The file itself is still guarded whole: a
    // stale hash writes nothing.
    const refused: RefusedSwap[] = [];
    const order = (a: { line: number; column: number }, b: { line: number; column: number }) => a.line - b.line || a.column - b.column;
    const refuse = (e: SwapsOptions['edits'][number], error: unknown): void => {
      if (!(error instanceof UsageError) || error.message === staleFile) throw error;
      refused.push({ line: e.line, column: e.column, from: e.from, to: e.to, reason: error.message });
    };
    const starts: { edit: SwapsOptions['edits'][number]; start: number; from: string[]; to: string[]; pin?: ClassString }[] = [];
    for (const e of unique) {
      try {
        const facts = e.at && e.of ? await this.pinFacts(path, e.line, e.column) : await this.elementFacts(path, e.line, e.column);
        if (sourceHash(facts.text) !== hash) throw stale();
        if (!e.at && !names(e.from).length && isComponentJSX(facts.location.tag)) throw new UsageError(`<${facts.location.tag}> is a component; add the class inside it, by hand.`);
        const pin = e.at ? await this.pinned(path, facts, { line: e.line, column: e.column, at: e.at, ...(e.of ? { of: e.of } : {}) }, pinWrite(names(e.from), names(e.to))) : undefined;
        starts.push({ edit: e, start: facts.location.start, from: names(e.from), to: names(e.to), ...(pin ? { pin } : {}) });
      } catch (error) { refuse(e, error); }
    }
    const written: SwapsOptions['edits'] = [];
    const nothing = () => new UsageError(`${refused.length === 1 ? 'The change could not be written' : 'None of these changes could be written'}: ${[...new Set(refused.toSorted(order).map(r => r.reason))].join(' ')}`);
    if (!starts.length) throw nothing();
    // the history label: each distinct value once, cut to fit the text guard (a big file's swaps are one write)
    const summary = (xs: string[]) => { const all = [...new Set(xs)].join(', '); return all.length <= 500 ? all : `${all.slice(0, 470).replace(/,[^,]*$/, '')} … (${xs.length} in all)`; };
    const result = await this.writeText(path, hash, `swaps:${unique.length}`, summary(unique.map(e => e.from || '∅')), summary(unique.map(e => e.to || '∅')), (_file, source) => {
      if (sourceHash(source) !== hash) throw stale();
      const changes: (ReturnType<typeof swapClasses> & { edit: SwapsOptions['edits'][number] })[] = [];
      for (const s of starts) {
        try { changes.push({ ...swapClasses(_file, source, s.start, s.from, s.to, s.pin), edit: s.edit }); }
        catch (error) { refuse(s.edit, error); }
      }
      changes.sort((a, b) => b.start - a.start);
      // two changes to the same string: the first asked for is kept, the other is refused
      const kept: typeof changes = [];
      for (const c of changes) {
        const previous = kept.at(-1);
        if (previous && c.end > previous.start) refuse(c.edit, new UsageError('Another of these changes touches the same classes; apply them one at a time.'));
        else kept.push(c);
      }
      if (!kept.length) throw nothing();
      let next = source;
      for (const c of kept) next = next.slice(0, c.start) + c.replacement + next.slice(c.end);
      written.push(...kept.map(c => c.edit));
      return { start: 0, end: source.length, replacement: next, at: kept.at(-1)!.at };
    }, `${unique.length - refused.length} change${unique.length - refused.length === 1 ? '' : 's'}`);
    const place = (e: SwapsOptions['edits'][number]) => `swap:${e.line}:${e.column}`;
    return { ...result, applied: written.toSorted(order).map(place), refused: refused.toSorted(order) };
  }
  /** The text-at write: one string (JSX text, an attribute or a literal) addressed by the id text-at returned. */
  applyTextAt(options: ApplyTextAtOptions): Promise<ApplyResult> {
    const { file, hash, id, from, to } = options ?? {} as ApplyTextAtOptions;
    return this.writeText(file, hash, id, from, to, (_file, source) => {
      const target = textTargets(_file, source).targets.find(target => target.id === id);
      if (!target) throw new UsageError(textWriteErrors.unknown, 'not-found');
      if (target.text !== from) throw stale(textWriteErrors.mismatch);
      if (target.plain && /[\r\n]/.test(to)) throw new UsageError('An attribute holds one line of text.');
      return { start: target.start, end: target.end, replacement: target.replace(to), at: target.start };
    });
  }
  private async writeText(path: string, hash: string, id: string, from: string, to: string, find: (file: string, source: string) => { start: number; end: number; replacement: string; at: number }, label?: string): Promise<ApplyResult> {
    if (typeof path !== 'string' || !path.trim() || typeof hash !== 'string' || !hash.trim() ||
      typeof id !== 'string' || !id.trim() || typeof from !== 'string' || typeof to !== 'string') throw new UsageError(textWriteErrors.parameters);
    if (!to.trim()) throw new UsageError(textWriteErrors.empty);
    if (to.length > 500) throw new UsageError(textWriteErrors.length);
    const file = this.file(path);
    return this.serialize(async () => {
      const current = await this.readForWrite(file), source = current.text;
      if (current.hash !== hash) throw stale();
      await this.reconcile([file]);
      if (!this.sourceFiles.has(file) || !/\.[cm]?[jt]sx?$/.test(file)) throw new UsageError('Text edits require a tracked JSX source file.');
      const { start, end, replacement, at } = find(file, source);
      const next = source.slice(0, start) + withEol(replacement, current.eol) + source.slice(end);
      const siteLine = sourceSite({ file, text: source, lineStarts: lineStarts(source) }, at, '').line;
      parsesAsBefore(file, source, next);
      // the write re-checks the hash on the bytes: text that changed under the plan is refused, never written over
      const written = await this.commit(file, current, next);
      const snapshot = await this.request<{ hash: string; remaining: Report['findings'] }>('remaining', { file, sites: [{ line: siteLine }] });
      if (snapshot.hash !== written.hash || snapshot.hash !== this.hashes.get(file)) throw stale();
      const undo = this.record(file, source, snapshot.hash, siteLine, label ?? changed(from, to));
      return { revision: this.revision, file, hash: snapshot.hash, applied: [id], remaining: snapshot.remaining, undo };
    });
  }
  async apply(options: ApplyOptions): Promise<ApplyResult> {
    if (!options || typeof options.file !== 'string' || !options.file.trim() || typeof options.hash !== 'string' || !options.hash.trim() ||
      !Array.isArray(options.edits) || !options.edits.length || options.edits.some(edit => !edit || typeof edit.id !== 'string' || !edit.id.trim())) {
      throw new UsageError('Apply requires a file, hash and a non-empty array of edit ids.');
    }
    const file = this.file(options.file), hash = options.hash, ids = options.edits.map(edit => edit.id);
    return this.serialize(async () => {
      const read = await this.readForWrite(file), source = read.text;
      if (read.hash !== hash) throw stale();
      await this.reconcile([file]);
      // Re-derive every choice from the current source and decisions, never from client text.
      const current = await this.request<Omit<EditsResult, 'revision'>>('edits', { file });
      if (current.hash !== hash || this.hashes.get(file) !== hash) throw stale();
      const known = new Map(current.edits.map(edit => [edit.id, edit]));
      const selected = ids.map(id => { const edit = known.get(id); if (!edit) throw new UsageError(`Unknown edit id: ${id}. Read the site's edits again.`, 'not-found'); return edit; });
      // the replacements in the file's own line endings, so the positions below are the written text's
      const ordered = selected.toSorted((a, b) => a.start - b.start || a.end - b.end).map(edit => ({ ...edit, to: withEol(edit.to, read.eol) }));
      for (let i = 1; i < ordered.length; i++) if (ordered[i]!.start < ordered[i - 1]!.end) throw new UsageError('Edits overlap. Choose one edit for each source range.');
      let next = source;
      for (const edit of ordered.toReversed()) next = next.slice(0, edit.start) + edit.to + next.slice(edit.end);
      parsesAsBefore(file, source, next);
      // the write re-checks the hash on the bytes and refuses aliases and hard links
      const written = await this.commit(file, read, next);
      // Earlier replacements can shift later columns. Query the resulting authored sites.
      const starts = lineStarts(next);
      let delta = 0;
      const sites = ordered.map(edit => {
        const site = sourceSite({ file, text: next, lineStarts: starts }, edit.start + delta, edit.to);
        delta += edit.to.length - (edit.end - edit.start);
        return { line: site.line };
      });
      const snapshot = await this.request<{ hash: string; remaining: Report['findings'] }>('remaining', { file, sites });
      if (snapshot.hash !== written.hash || snapshot.hash !== this.hashes.get(file)) throw stale();
      const undo = this.record(file, source, snapshot.hash, sites[0]!.line, ordered.map(edit => changed(edit.from, edit.to, '')).join(', '));
      return { revision: this.revision, file, hash: snapshot.hash, applied: ids, remaining: snapshot.remaining, undo };
    });
  }
  /** Remember the file as it was, so this write can be taken back while nothing has touched it since. */
  private record(path: string, before: string, hashAfter: string, line: number, label: string, perLine = false): UndoHandle {
    const file = relative(this.root, path).replaceAll('\\', '/');
    this.progress();
    // the host hears every write at once, so its hot update never waits on a watcher's poll
    this.emit('written', path);
    const id = mintId('w');
    this.written.push({ id, file, line, label, at: new Date().toISOString(), path, before, hashAfter });
    this.evict();
    // each change in it, for the trace; the trace never fails a write that already landed
    try {
      const after = readFileSync(path, 'utf8');
      const { tag, undoing } = this.attribution.getStore() ?? {};
      if (sourceHash(after) === hashAfter) this.log.add({ write: id, file, group: tag?.group ?? this.log.group(), ...(tag?.meta === undefined ? {} : { meta: tag.meta }), ...(undoing ? { undoing } : {}) }, before, after, (from, to) => changed(from, to, ''), perLine ? byLine : undefined);
    } catch { /* the write stands; only its trace is missing */ }
    return { id, file, label };
  }
  /** The history keeps the last 20 writes; a batch is kept or dropped whole, never part of one (undo would take the part
   * back as if it were the whole). */
  private evict(): void {
    while (this.written.length > historyLimit) {
      const oldest = this.written[0]!, batch = this.batchOf(oldest.id);
      if (!batch) { this.written.shift(); continue; }
      const members = new Set(this.batches.get(batch)!.members);
      this.written = this.written.filter(entry => !members.has(entry.id));
      this.batches.delete(batch);
    }
  }
  /** The batch a write is a member of. */
  private batchOf(write: string): string | undefined {
    for (const [id, batch] of this.batches) if (batch.members.includes(write)) return id;
    return undefined;
  }
  /** Writes made as one: a batch of its own, named by a handle of its own (the last file's, a new id). */
  private asOneWrite(handles: UndoHandle[], label: string): UndoHandle {
    if (handles.length < 2) return handles[0]!;
    const id = mintId('w');
    this.batches.set(id, { label, members: handles.map(h => h.id) });
    this.evict();
    return { id, file: handles.at(-1)!.file, label };
  }
  /** Newest first. A write is stale when the file no longer holds what it wrote and no newer write here explains the
   * difference: something else changed the file, so undo would overwrite that change. Undo itself still refuses it. */
  async history(): Promise<{ writes: HistoryEntry[] }> {
    const stale = new Set<string>();
    for (const path of new Set(this.written.map(entry => entry.path))) {
      let expected = sourceHash(await readFile(path, 'utf8').catch(() => '')), broken = false;
      for (const entry of this.written.filter(entry => entry.path === path).toReversed()) {
        if (!broken && entry.hashAfter !== expected) broken = true;
        if (broken) stale.add(entry.id);
        expected = sourceHash(entry.before);
      }
    }
    // a batch is one entry, where its newest write is, and stale when any of its writes is
    const entries: HistoryEntry[] = [], listed = new Map<string, HistoryEntry>();
    for (const w of this.written.toReversed()) {
      const id = this.batchOf(w.id), batch = id === undefined ? undefined : this.batches.get(id), kept = id === undefined ? undefined : listed.get(id);
      if (kept) { kept.files!.push(w.file); if (stale.has(w.id)) kept.stale = true; continue; }
      const entry: HistoryEntry = { id: id ?? w.id, file: w.file, line: w.line, label: batch?.label ?? w.label, at: w.at, ...(stale.has(w.id) ? { stale: true as const } : {}), ...(batch ? { files: [w.file] } : {}) };
      if (id !== undefined) listed.set(id, entry);
      entries.push(entry);
    }
    return { writes: entries };
  }
  /** Restore the file as it was before a write, when nothing has changed it since. Goes through the same guards as a write. */
  undo(id: string): Promise<UndoResult> {
    if (typeof id !== 'string' || !id.trim()) throw new UsageError('Undo requires the id of a write.');
    return this.serialize(async () => {
      if (this.batches.has(id)) return this.undoBatch(id);
      const entry = this.written.find(item => item.id === id);
      if (!entry) throw new UsageError('That write is not in the history; only the last 20 writes can be undone, and each only once.', 'not-found');
      if (this.batchOf(id) !== undefined) throw new UsageError('That write is part of one made as one; undo that one, whole.');
      return this.undoOne(entry);
    });
  }
  /** One write taken back; the caller holds the lock (serialize). */
  private async undoOne(entry: Recorded): Promise<UndoResult> {
    const id = entry.id;
    const file = this.file(entry.path), since = 'The file changed since this write. Undo the newer writes first, or edit it by hand.';
    const current = await this.readForWrite(file);
    if (current.hash !== entry.hashAfter) throw stale(since);
    await this.reconcile([file]);
    if (this.hashes.get(file) !== entry.hashAfter) throw stale(since);
    try { await this.commit(file, current, entry.before); }
    catch (error) { throw error instanceof UsageError && error.message === staleFile ? stale(since) : error; }
    this.written = this.written.filter(item => item.id !== id);
    try { this.log.drop(new Set([id])); } catch { /* the trace keeps them; they read as changed */ }
    // a file the analysis doesn't read (a .scss file) is checked on its bytes: there are no findings to re-read for it
    if (/\.s[ac]ss$/.test(file)) {
      const back = await readFile(file, 'utf8');
      if (sourceHash(back) !== sourceHash(entry.before)) throw stale();
      return { revision: this.revision, file, hash: sourceHash(back), undone: id, remaining: [] };
    }
    const snapshot = await this.request<{ hash: string; remaining: Report['findings'] }>('remaining', { file, sites: [{ line: entry.line }] });
    if (snapshot.hash !== sourceHash(entry.before) || snapshot.hash !== this.hashes.get(file)) throw stale();
    return { revision: this.revision, file, hash: snapshot.hash, undone: id, remaining: snapshot.remaining };
  }
  /** Take back writes made as one, under the one lock the caller holds: every file is checked before any is written, then
   * each goes back, newest first; no other write can come between two of them. */
  private async undoBatch(id: string): Promise<UndoResult> {
    const batch = this.batches.get(id)!;
    const members = batch.members.map(member => this.written.find(entry => entry.id === member));
    if (members.some(entry => !entry)) throw new UsageError('Part of that write is no longer in the history, so it can\'t be undone whole; edit it by hand.');
    // a file written twice in the batch holds what its newest write left
    const newest = [...new Map((members as Recorded[]).map(entry => [entry.path, entry])).values()];
    for (const entry of newest) if (sourceHash(await readFile(entry.path, 'utf8').catch(() => '')) !== entry.hashAfter) throw stale(`${entry.file} changed since this write. Undo the newer writes first, or edit it by hand.`);
    let last: UndoResult | undefined;
    try { for (const entry of (members as Recorded[]).toReversed()) last = await this.undoOne(entry); }
    finally {
      // a member that could not go back (a hard link made since) keeps the rest of the batch, to be undone again
      const left = batch.members.filter(member => this.written.some(entry => entry.id === member));
      if (left.length) this.batches.set(id, { ...batch, members: left }); else this.batches.delete(id);
    }
    return { ...last!, undone: id };
  }
  /** Run one write under a tag: every change it records carries the tag's group (a new one when none is given) and meta. */
  async traced(tag: TraceTag | undefined, method: string, args: unknown[]): Promise<unknown> {
    if (!tracedWrites.has(method) || !Array.isArray(args)) throw new UsageError(`${String(method)} is not a write that can be traced.`);
    if (tag !== undefined && (!tag || typeof tag !== 'object' || Array.isArray(tag))) throw new UsageError('trace must be an object: { group, meta }.');
    if (tag?.group !== undefined && (typeof tag.group !== 'string' || !/^[\w:.-]{1,64}$/.test(tag.group))) throw new UsageError('trace.group must be at most 64 letters, digits, _ : . or -.');
    if (tag?.meta !== undefined && JSON.stringify(tag.meta).length > 4000) throw new UsageError('trace.meta must be at most 4000 characters of JSON.');
    const group = tag?.group ?? this.log.group(), own = { group, ...(tag?.meta === undefined ? {} : { meta: tag.meta }) };
    // the answer names the step its changes went into, so the caller can take back exactly that step (the write toast's Undo)
    const result = await this.attribution.run({ tag: own }, () => (this[method as keyof this] as (...a: unknown[]) => Promise<unknown>).apply(this, args));
    return result && typeof result === 'object' && !Array.isArray(result) ? { ...result, trace: { group } } : result;
  }
  /** The site's spacing as the census read it: every row-level distance between a stack's children, on every route
   * (the page works out its rhythm with overlay/src/stacks.js rhythmOf, the same reader that measured them). */
  async rhythm(): Promise<{ distances: number[]; gaps: { d: number; em: number | null }[]; routes: number }> {
    const kept = await projectCensus(this.root);
    if (!kept) throw new UsageError('There is no census of the project yet.\n  → plumber system --url <your dev server>', 'no-census');
    return { distances: kept.gaps.map(gap => gap.d), gaps: kept.gaps.map(gap => ({ d: gap.d, em: gap.em ?? null })), routes: kept.census.routes.length };
  }
  /** The site's colours as the census read them: every place's text, background and border colour (composited over its
   * ground, in oklab) with the class that sets it and the route, on every route (overlay/src/colours.js reads them). */
  async palette(): Promise<{ colours: { prop: 'text' | 'bg' | 'border'; oklab: [number, number, number]; cls: string | null; data?: boolean; route: string }[]; routes: number }> {
    const kept = await projectCensus(this.root);
    if (!kept) throw new UsageError('There is no census of the project yet.\n  → plumber system --url <your dev server>', 'no-census');
    if (!kept.colours) throw new UsageError('The census was taken before colours were read.\n  → plumber system --url <your dev server>', 'no-census');
    return { colours: kept.colours.map(row => ({ prop: row.prop, oklab: row.oklab, cls: row.cls, ...(row.data ? { data: true } : {}), route: row.route ?? '' })), routes: kept.census.routes.length };
  }
  /** Colours set twice by hand at each place, light and `dark:`, read as one role per pair (src/onboarding/dark-pairs.ts). Reads only. */
  async darkRoles(): Promise<DarkPairs & { target: string | null }> {
    const report = await this.report();
    const entry = report.tailwind.entry;
    return { ...darkPairs(report), target: entry ? relative(this.root, entry).replaceAll('\\', '/') : null };
  }
  /** The roles written: each into the theme with its dark value, every place moved onto it, one Undo for all of it.
   * Each file must still be as the plan read it; if one can't be written, the ones before it go back. */
  async darkRolesApply(): Promise<{ revision: number; roles: number; places: number; files: number; skipped: number; undo: UndoHandle[]; labels: string[] }> {
    const report = await this.report();
    const entry = report.tailwind.entry;
    if (!entry) throw new UsageError('This project has no Tailwind stylesheet for the roles to go in.');
    const target = relative(this.root, entry).replaceAll('\\', '/');
    const shape = /@theme\s+inline\b/.test(await readFile(entry, 'utf8').catch(() => '')) ? 'shadcn' : 'theme';
    const read = async (file: string) => { try { const got = await this.readForWrite(file); return got; } catch { return undefined; } };
    const plan = await planRoles(this.root, darkPairs(report), target, shape, read);
    if ('refused' in plan) throw new UsageError(plan.refused);
    const files = [{ file: plan.theme.file, before: plan.theme.before, after: plan.theme.after, label: `${plan.roles.length} light and dark roles` }, ...plan.sources.map(x => ({ file: x.file, before: x.before, after: x.after, label: `${x.swaps} classes moved onto roles` }))];
    const done: UndoHandle[] = [];
    await this.manyFiles(async () => {
      for (const f of files) {
        this.progress();
        try {
          done.push(await this.serialize(async () => {
            const current = await this.readForWrite(f.file);
            if (current.text !== f.before) throw stale();
            const committed = await this.commit(f.file, current, f.after);
            return this.record(this.editable(f.file), f.before, committed.hash, 1, f.label);
          }));
        } catch (error) { await this.putBack(done, error); }
      }
    }, () => ({ results: { tokens: [], css: [], swaps: [], accepts: [] }, undo: done, labels: done.map(h => h.label) }));
    const undo = this.asOneWrite(done, 'Light and dark roles');
    return { revision: this.revision, roles: plan.roles.length, places: plan.sources.reduce((n, x) => n + x.swaps, 0), files: files.length, skipped: plan.skipped, undo: [undo], labels: [undo.label] };
  }
  /** The site's icons as the census read them: every icon place (an svg's origin, size, stroke, gap, the class that sizes it; an emoji
   * standing in for one) on every route, and the icon sets the project has installed (overlay/src/icons.js reads them). */
  async icons(): Promise<{ icons: (CensusIcon & { route: string })[]; routes: number; installed: InstalledIconSet[] }> {
    const kept = await projectCensus(this.root);
    if (!kept) throw new UsageError('There is no census of the project yet.\n  → plumber system --url <your dev server>', 'no-census');
    if (!kept.icons) throw new UsageError('The census was taken before icons were read.\n  → plumber system --url <your dev server>', 'no-census');
    return { icons: kept.icons.map(row => ({ ...row, route: row.route ?? '' })), routes: kept.census.routes.length, installed: await installedIconSets(this.root) };
  }
  /** Every change written, newest first, each live, undone or changed since (by a later change or by hand). */
  async trace(group?: string): Promise<{ changes: TraceEntry[]; /** lines of the log that are not records this build can read */ skipped: number }> {
    if (group !== undefined && (typeof group !== 'string' || !group.trim())) throw new UsageError('group must be a non-empty string.');
    const changes = this.log.trace(this.reader());
    return { changes: group === undefined ? changes : changes.filter(change => change.group === group), skipped: this.log.skipped };
  }
  /** Take back one change: its inverse, written where the change is found now. */
  undoChange(id: string): Promise<UndoChangesResult> {
    if (typeof id !== 'string' || !id.trim()) throw new UsageError('Undo takes the id of a change.');
    return this.undoChanges([id]);
  }
  /** Take back every change of a group still standing, all or nothing. */
  undoGroup(group: string): Promise<UndoChangesResult> {
    if (typeof group !== 'string' || !group.trim()) throw new UsageError('Undo takes the id of a group.');
    const standing = this.log.trace(this.reader()).filter(change => change.group === group && change.state !== 'undone');
    if (!standing.length) throw new UsageError('Nothing in that group is left to undo.', 'nothing-in-group');
    return this.undoChanges(standing.map(change => change.id));
  }
  private reader(): (file: string) => string | undefined {
    const texts = new Map<string, string | undefined>();
    return file => {
      if (!texts.has(file)) { let text: string | undefined; try { text = readFileSync(this.file(file), 'utf8'); } catch { /* gone */ } texts.set(file, text); }
      return texts.get(file);
    };
  }
  /** The inverse of each change, one guarded write per file; a change whose place no longer holds what it wrote refuses
   * the lot, and a file that fails puts the files already written back as they were. The timeline's Go back to here:
   * every change after a point, all or nothing. */
  async undoChanges(ids: string[]): Promise<UndoChangesResult> {
    if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !id.trim())) throw new UsageError('Undo takes the ids of the changes.');
    const records = this.log.all(), states = new Map(this.log.trace(this.reader()).map(entry => [entry.id, entry]));
    const targets = ids.map(id => {
      const record = records.find(r => r.id === id), state = states.get(id);
      if (!record || !state) throw new UsageError(`There is no change ${id} in the trace.`, 'not-found');
      if (state.state === 'undone') throw new UsageError(`${id} is already undone (by ${state.undoneBy}).`, 'already-undone');
      if (state.state === 'changed') throw new UsageError(`${id} can't be undone: its place no longer holds what it wrote${state.by ? `; changed since by ${state.by.join(', ')}` : '; it was edited outside React Plumber'}.`, state.by ? 'changed-later' : 'changed-by-hand');
      return record;
    });
    const files = new Map<string, ChangeRecord[]>();
    for (const r of targets) files.set(r.file, [...files.get(r.file) ?? [], r]);
    const done: UndoHandle[] = [], hashes: Record<string, string> = {};
    const outer = this.attribution.getStore()?.tag;
    const tag = { group: outer?.group ?? this.log.group(), ...(outer?.meta === undefined ? {} : { meta: outer.meta }) };
    const none = { tokens: [], css: [], swaps: [], accepts: [] };
    // live updates held while the files are written, the analysis run once at the end (manyFiles)
    try { await this.manyFiles(() => this.attribution.run({ tag, undoing: targets }, async () => {
      for (const [file, list] of files) {
        const path = this.file(file), text = await readFile(path, 'utf8');
        const placed = list.map(r => ({ r, at: locate(text, r) })).sort((x, y) => (y.at ?? 0) - (x.at ?? 0));
        if (placed.some(p => p.at === null)) throw new UsageError('A change moved while it was being undone. Read the trace again.');
        for (let k = 1; k < placed.length; k++) if (placed[k]!.at! + placed[k]!.r.to.length > placed[k - 1]!.at!) throw new UsageError('Two of these changes overlap; undo them one at a time.');
        let next = text;
        for (const { r, at } of placed) next = next.slice(0, at!) + r.from + next.slice(at! + r.to.length);
        // taking back a change that wrote whole blocks (a type role's @utility) drops exactly those blocks, and no other
        const blocksRemoved = /\.css$/.test(path) ? list.reduce((n, r) => n + Math.max(0, topBlocks(r.to).length - topBlocks(r.from).length), 0) : 0;
        const result = await this.rewrite(path, sourceHash(text), next, `undo ${list.map(r => r.label).join(', ')}`.slice(0, 120), blocksRemoved);
        done.push(result.undo); hashes[file] = result.hash;
      }
    }), () => ({ results: none, undo: done, labels: done.map(h => h.label) })); } catch (error) {
      // putting back the files already written is not part of the undo: same step, no `undoing`; what could not go back
      // is named in the error (putBack), never swallowed
      await this.attribution.run({ tag }, () => this.putBack(done, error));
    }
    return { revision: this.revision, undone: ids, undo: done, files: hashes };
  }
  decisions(): Promise<Report['decisions']> { return this.read('decisions'); }
  /** The spacing multiplier, read once per generation of changes: every element card asks, and it walks every declaration. */
  spacingUnit(): Promise<SpacingUnit | null> {
    const generation = this.pageGeneration;
    if (this.unitKept?.generation === generation) return Promise.resolve(this.unitKept.value);
    const era = this.era;
    return this.read<SpacingUnit | null>('spacingUnit').then(value => { if (era === this.era) this.unitKept = { generation, value }; return value; });
  }
  /** The craft spec in effect (docs/briefs/craft-spec.md): the standard, the project's config over it, the token target. */
  spec(): Promise<ProjectSpec> { return this.read('spec'); }
  /**
   * The places in these files: the findings whose sites are in each (sites filtered to it) and its declarations. A
   * file may be asked for by either name the page knows it by (placeFile); it is answered once, under the one name
   * every page answer uses: its path from the project root.
   */
  async places(files: string[]): Promise<PlacesResult> {
    if (!Array.isArray(files) || files.length > 4096 || files.some(file => typeof file !== 'string' || !file.trim())) throw new UsageError('places takes a list of at most 4096 files.');
    const paths = [...new Set(files.map(file => this.placeFile(file)))];
    const answer = await this.read<PlacesResult>('places', { files: paths, revision: this.revision });
    return { ...answer, files: answer.files.map(entry => ({ ...entry, file: relative(this.root, entry.file).replaceAll('\\', '/') })) };
  }
  /**
   * One file, one identity, whichever of its two names the page asks by: its path from the project root (how every
   * page answer names it) or its stamp's path from the repository root (src/source-identity.ts). The two differ when
   * the project sits below the repository top (an app in a monorepo, a folder under a worktree): read as two files,
   * every place in it would be counted twice. The project path wins when both name a source file.
   */
  private placeFile(file: string): string {
    const path = this.file(file);
    if (this.sourceFiles.has(path)) return path;
    try {
      const stamped = sourcePaths(this.root, file, undefined, true)[0]!;
      if (stamped !== path && this.sourceFiles.has(stamped) && containsPath(sourceBoundary(this.root), stamped)) return stamped;
    } catch { /* not a stamp spelling: the project path stands */ }
    return path;
  }
  why(file: string, line: number): Promise<Awaited<ReturnType<typeof import('../ledger/commands.js').inspectLedger>>> { return this.read('why', { file: this.file(file), line: this.position(line) }); }
  try(code: string, options: Pick<TryOptions, 'lang' | 'as' | 'verbose'> = {}): Promise<Report> { return this.read('try', { code, ...options }); }
  private healthSnapshot: { caches: object; work?: object } = { caches: {} };
  /**
   * The reading table and its receipt, kept for the next start (docs/briefs/server-warm-start.md, layer 1). Written
   * some seconds after the server last had something new to say, never while it is saying it. Nothing reads them
   * back yet. The receipt is what the server itself goes by to say "nothing changed": every file it knows with its
   * hash, every directory it lists with its stamp, and the table's own hash so the two cannot be mismatched.
   * And what every import resolved to, each asked through the resolver that asked it (collect/resolved.ts).
   */
  private kept: (KeptStats & { ms: number; packMs: number; longestMs: number; slices: number; at: number; directory: string }) | undefined;
  private keepTimer?: NodeJS.Timeout;
  private keeping = false;
  /** The session's life: close() moves it on, and work outside the queue that answers after that writes nothing
   * (.state/machines/engine-transaction.json names it; the queue and the coordinator keep everything else one at a time). */
  private era = 0;
  private keptDirectory(): string {
    return join(cacheDirectory(this.root), 'kept', createHash('sha256').update(JSON.stringify(['kept-v3', buildId(), process.versions.v8, this.root])).digest('hex').slice(0, 32));
  }
  /** What a directory holds, as one hash of its files' and folders' names: a listing, not a timestamp, so a checkout
   * that puts the same files back reads as unchanged. */
  private listing(files: Iterable<string>, children: Iterable<string>): string {
    return createHash('sha256').update(JSON.stringify([[...files].sort(), [...children].sort()])).digest('hex').slice(0, 16);
  }
  /** Every input the server goes by, as it stands now: each known file with its hash, each listed directory with its listing. */
  private inputs_(): { files: [string, string][]; directories: [string, string][] } {
    const order = ([a]: [string, unknown], [b]: [string, unknown]) => a < b ? -1 : a > b ? 1 : 0;
    return { files: [...this.hashes].sort(order),
      directories: [...this.directories.keys()].map(path => [path, this.listing(this.directoryFiles.get(path) ?? [], this.directoryChildren.get(path) ?? [])] as [string, string]).sort(order) };
  }
  /**
   * Check only (docs/briefs/server-warm-start.md, layer 2). On start, the kept table's receipt is held against the
   * project as it is now. Nothing is answered from the table. If the receipt holds, the table the fresh analysis
   * produces is compared with the kept one when it lands: the same, or not. Each start writes one line to
   * warm.jsonl beside the table, so the evidence accumulates across days of ordinary work.
   */
  private warm: { receipt: 'none' | 'valid' | 'changed' | 'damaged'; checkMs: number; table?: string; changed?: { files: number; directories: number; imports: number; sample: string[] };
    /** true or false once the fresh table has landed; null when a change came before it could be compared */ matched?: boolean | null } | undefined;
  private async checkKept(): Promise<void> {
    if (this.focus) return; // a page-first start answers in seconds; a kept table from a whole-app run is not its own
    if (this.options.keep === false || environment('KEEP') === '0') return;
    const start = performance.now(), directory = this.keptDirectory();
    const done = async (warm: NonNullable<Session['warm']>) => { this.warm = { ...warm, checkMs: Math.round(performance.now() - start) }; this.emit('kept', this.warm); if (warm.receipt !== 'valid') await this.warmLine(); };
    let receipt: { version?: number; table?: string; bytes?: string; files?: [string, string][]; directories?: [string, string][]; resolutions?: Resolutions };
    try { receipt = JSON.parse(await readFile(join(directory, 'receipt.json'), 'utf8')); } catch { return done({ receipt: 'none', checkMs: 0 }); }
    if (receipt.version !== 4 || typeof receipt.table !== 'string' || !Array.isArray(receipt.files) || !Array.isArray(receipt.directories) || !Array.isArray(receipt.resolutions)) return done({ receipt: 'none', checkMs: 0 });
    // the table the receipt speaks for must be the one on disk
    let bytes: string | undefined;
    try { bytes = createHash('sha256').update(await readFile(join(directory, 'readings.v8'))).digest('hex'); } catch { /* no table */ }
    if (!bytes || bytes !== receipt.bytes) return done({ receipt: 'damaged', checkMs: 0 });
    const table = receipt.table;
    const sample: string[] = []; let files = 0, directories = 0;
    const note = (what: string) => { if (sample.length < 8) sample.push(what); };
    // every file the receipt names has the hash it had (a file the server has not come across yet this time is read
    // for it), and every file the server knows now is one the receipt names
    const before = new Map(receipt.files);
    for (const [path, hash] of before) {
      let now = this.hashes.get(path);
      if (now === undefined) { try { now = sourceHash(await readFile(path, 'utf8')); } catch { now = undefined; } }
      if (now !== hash) { files++; note(`${now === undefined ? 'gone' : 'changed'}: ${relative(this.root, path)}`); }
    }
    for (const path of this.hashes.keys()) if (!before.has(path)) { files++; note(`new: ${relative(this.root, path)}`); }
    for (const [path, listing] of receipt.directories) {
      let now: string | undefined;
      if (this.directories.has(path)) now = this.listing(this.directoryFiles.get(path) ?? [], this.directoryChildren.get(path) ?? []);
      else try { const entries = await readdir(path, { withFileTypes: true }); now = this.listing(entries.filter(e => e.isFile()).map(e => resolve(path, e.name)), entries.filter(e => e.isDirectory()).map(e => resolve(path, e.name))); } catch { now = undefined; }
      if (now !== listing) { directories++; note(`listing: ${relative(this.root, path) || '.'}`); }
    }
    // every import still finds the file it found (a new file can change that without touching any file read before)
    const imports = resolutionsChanged(receipt.resolutions, what => { const [, specifier, file] = /^import: (.*) in (.*)$/.exec(what) ?? []; note(file ? `import: ${specifier} in ${relative(this.root, file)}` : what); });
    return done(files || directories || imports ? { receipt: 'changed', checkMs: 0, changed: { files, directories, imports, sample } } : { receipt: 'valid', checkMs: 0, table });
  }
  private async warmLine(): Promise<void> {
    if (!this.warm) return;
    const { table: _table, ...said } = this.warm;
    await mkdir(dirname(this.keptDirectory()), { recursive: true }).catch(() => {});
    await appendFile(join(dirname(this.keptDirectory()), 'warm.jsonl'), JSON.stringify({ at: new Date().toISOString(), build: buildId(), ...said }) + '\n').catch(() => {});
  }
  private keepLater(changed = false): void {
    // a working set is not the app: its table would answer the next start for files it never read
    if (this.closed || this.focus || this.options.keep === false || environment('KEEP') === '0') return;
    // a change before the fresh table landed: there is nothing left to compare the kept one with
    if (changed && this.warm?.receipt === 'valid' && this.warm.matched === undefined) { this.warm.matched = null; void this.warmLine(); }
    if (this.keepTimer) clearTimeout(this.keepTimer);
    this.keepTimer = setTimeout(() => { void this.keep().catch(error => this.emit('diagnostic', error)); }, this.options.keepAfter ?? 5000);
    this.keepTimer.unref();
  }
  private async keep(): Promise<void> {
    if (this.closed || this.keeping || this.failure) return;
    this.keeping = true;
    const era = this.era;
    try {
      const revision = this.revision, directory = this.keptDirectory();
      const { files, directories } = this.inputs_();
      // the kept table this start's receipt check stood behind, if it has not been compared yet
      const awaited = this.warm?.receipt === 'valid' && this.warm.matched === undefined ? this.warm.table : undefined;
      // a slice at a time, each through the same queue the reads use: a question asked meanwhile goes in between
      let stats: KeptStats & { ms: number; packMs: number; longestMs: number; slices: number } | undefined, resolved: Resolutions = [];
      while (!stats) {
        if (revision !== this.revision || this.closed) return;
        const step = await this.serializeRead(() => this.request<{ done: false; building?: true } | { done: true; skipped: true } | ({ done: true; resolutions: Resolutions } & KeptStats & { ms: number; packMs: number; longestMs: number; slices: number })>('keep', { directory, ...(awaited ? { previous: awaited } : {}) }));
        // the whole-app report is being built in the background: the table is written from it once it is there
        if ('building' in step) { await new Promise(resolve => setTimeout(resolve, 500)); continue; }
        // the worker has let go of the whole-app report (open page first): the table is written when it exists again
        if ('skipped' in step) return;
        if (step.done) { const { done: _done, resolutions, ...rest } = step; stats = rest; resolved = resolutions; }
      }
      // something changed while it was being written: it describes a project that is gone, and the change has
      // already asked for another
      if (revision !== this.revision || this.closed) return;
      await atomicWrite(join(directory, 'receipt.json'), JSON.stringify({ version: 4, build: buildId(), v8: process.versions.v8, root: this.root, table: stats.hash, bytes: stats.bytesHash, files, directories, resolutions: resolved }));
      // one table per project: a table kept by another build of plumber can never be read by this one
      for (const other of await readdir(dirname(directory)).catch(() => [] as string[])) if (other !== 'warm.jsonl' && join(dirname(directory), other) !== directory) await rm(join(dirname(directory), other), { recursive: true, force: true }).catch(() => {});
      // the files were written meanwhile: a change since (or a close) means this table describes a project that is gone
      if (era !== this.era || revision !== this.revision) return;
      this.kept = { ...stats, at: Date.now(), directory };
      // the check: with the same inputs, is the fresh table the kept one?
      if (awaited && this.warm) { this.warm.matched = stats.hash === awaited; await this.warmLine(); }
      this.emit('kept', this.kept);
    } finally { if (era === this.era) this.keeping = false; }
  }
  /** Where these words are written: JSX text in the element, an attribute at it or a use site, or a literal in source. */
  textAt(file: string, line: number, column: number, words: string, owners?: string): Promise<TextAtResult> {
    const path = this.file(file); this.position(line); this.position(column);
    if (typeof words !== 'string' || words.length > 2000) throw new UsageError('text must be at most 2000 characters.');
    // Owners are untrusted: any that is not readable project source is skipped, never an error.
    const chain: { path: string; line: number; column: number }[] = [];
    for (const item of (owners ?? '').split(',').slice(0, 32)) {
      const match = /^(.+):(\d+):(\d+)$/.exec(item.trim());
      if (!match) continue;
      try { chain.push({ path: this.file(match[1]!), line: Number(match[2]), column: Number(match[3]) }); } catch { /* not project source */ }
    }
    return this.serializeRead(async () => {
      await this.readableSource(path);
      if (!this.batchRead) await this.reconcile([path]);
      if (!this.sourceFiles.has(path) || !/\.[cm]?[jt]sx?$/.test(path)) throw new UsageError('Text edits require a tracked JSX source file.');
      const read = async (target: string) => {
        if (!this.sourceFiles.has(target) || !/\.[cm]?[jt]sx?$/.test(target)) return undefined;
        try { await this.readableSource(target); return await readFile(target, 'utf8'); } catch { return undefined; }
      };
      return resolveTextAt({ line, column, words, owners: chain, read, relative: target => relative(this.root, target).replaceAll('\\', '/'),
        files: () => [...this.sourceFiles].filter(target => /\.[cm]?[jt]sx?$/.test(target) && containsPath(sourceBoundary(this.root), target)).sort() }, path);
    });
  }
  health() {
    if (environment('MEMORY') !== undefined) (globalThis as { gc?: () => void }).gc?.(); // with --expose-gc, the live floor
    return Promise.resolve({ ...this.healthSnapshot, ...(this.kept ? { kept: this.kept } : {}), ...(this.warm ? { warm: (({ table: _table, ...said }) => said)(this.warm) } : {}), work: { ...this.healthSnapshot.work, reconciliations: this.reconciliations, recipeIndexes: this.recipeIndexes }, ...(environment('MEMORY') !== undefined ? { engineMemory: process.memoryUsage(), engineV8: (({ total_physical_size, malloced_memory, peak_malloced_memory, external_memory }) => ({ total_physical_size, malloced_memory, peak_malloced_memory, external_memory }))(getHeapStatistics()), engineHeld: { resolvers: resolverCount(environment('MEMORY_CLEAR') === '1'), sourceTexts: [...this.sourceTexts.values()].reduce((n, t) => n + t.length, 0), hashes: this.hashes.size, stamps: this.stamps.size, dependencies: this.dependencies.size } } : {}), status: this.failure ? 'invalid' : 'ready', root: this.root,
      ...(this.outsideSources.size ? { outsideSource: [...this.outsideSources].filter(file => !this.sourceFiles.has(file)) } : {}),
      revision: this.revision, pid: process.pid, rss: process.memoryUsage().rss,
      ...(this.failure ? { diagnostic: this.failure.message, needs: this.failure instanceof UsageError ? 'edit' : 'retry',
        healing: this.healing ? { now: true, tries: this.healTries } : this.healTimer ? { at: this.healAt, tries: this.healTries } : null } : {}) });
  }
  get stats(): unknown { return this.lastStats; }
  private file(file: string): string {
    if (typeof file !== 'string' || !file.trim()) throw new UsageError('File must be a non-empty source path.');
    const path = sourcePath(this.root, file), inside = relative(this.root, path);
    if (!inside || !containsPath(sourceBoundary(this.root), path) || !containsPath(this.root, path) && !this.sourceFiles.has(path)) throw new UsageError('File must be inside the project root.');
    return path;
  }
  private async readableSource(file: string): Promise<void> {
    if (!containsPath(this.root, file) && !await ownSourcePath(this.root, file)) throw new UsageError('Shared source cannot read symbolic links or paths outside the repository/workspace root.');
  }
  /** The engine's policy on a file about to be written, on top of the write module's own checks (src/write/source-file.ts:
   * containment, no symbolic or hard link, fatal UTF-8, hash on the bytes): inside the project, never React Plumber's config
   * or .plumb files. */
  private editable(file: string): string {
    const path = this.file(file);
    const inside = relative(this.root, path).replaceAll('\\', '/');
    if (/(?:^|\/)plumb(?:er)?\.config\.[^/]+$/.test(inside) || /(?:^|\/)\.plumb(?:er)?(?:\/|$)/.test(inside)) throw new UsageError('Apply cannot edit React Plumber config or .plumb files.');
    return path;
  }
  /** A file read for a write, under the policy. */
  private readForWrite(file: string): Promise<SourceText> { return readSource(this.root, this.editable(file), sourceBoundary(this.root)); }
  /** The one guarded write, under the policy: the hash re-checked on the bytes, the file's line endings and BOM kept, a
   * rename no reader sees half done, the result re-read and verified; then the engine's inventory moves on. */
  private async commit(file: string, read: Pick<SourceText, 'hash' | 'identity'>, next: string): Promise<Written> {
    // the caller has stopped waiting: a write it reported as failed must not land later (MetalUI rc.11 review)
    this.due();
    this.confirmed.clear();
    const written = await writeSource(this.root, this.editable(file), { expectHash: read.hash, expectIdentity: read.identity, next, boundary: sourceBoundary(this.root) });
    // once one file is written the call finishes whole: a write of several files, or its rollback, never stops halfway
    // on the deadline (neon's review of 6230b36d)
    this.writeBy = Infinity;
    // inside a write of many files, the analysis waits for the last one (manyFiles)
    await this.settleWritten(written.path);
    return written;
  }
  /** The files a multi-file write already wrote go back as they were, through undo (their history entries and trace go
   * with them); one that cannot go back is named in the error the caller gets, never swallowed. */
  private async putBack(done: UndoHandle[], error: unknown): Promise<never> {
    const failed: { file: string; error: string }[] = [];
    for (const handle of done.toReversed()) { try { await this.undo(handle.id); } catch (reason) { failed.push({ file: handle.file, error: errorMessage(reason) }); } }
    throw withRollback(error, failed);
  }
  private position(value: number): number { if (!Number.isSafeInteger(value) || value < 1) throw new UsageError('Line and column must be positive integers.'); return value; }
  async close(): Promise<void> {
    if (this.closed) return; this.closed = true; this.era++;
    if (this.timer) clearInterval(this.timer); if (this.debounce) clearTimeout(this.debounce); if (this.keepTimer) clearTimeout(this.keepTimer); if (this.healTimer) clearTimeout(this.healTimer);
    for (const watcher of this.watchers) watcher.close();
    this.rejectPending(new Error('Session is closed.')); if (this.worker) await this.worker.terminate(); this.removeAllListeners();
  }
}
export const createSession = Session.create;

/** `run` over every item, at most `limit` at once. */
async function eachAtMost<T>(items: T[], limit: number, run: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { while (next < items.length) await run(items[next++]!); }));
}

/** Questions about the whole app: answering them reads the whole app (a page-first session's working set is let go). */
const WHOLE_APP = new Set(['report', 'why']);
