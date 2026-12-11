import '../native-memory.js';
import { threadLimits } from '../native-memory.js';
import { environment, migrationNotice } from '../paths.js';
import { EventEmitter } from 'node:events';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { AsyncLocalStorage } from 'node:async_hooks';
import { BusyError, UsageError } from '../errors.js';
import type { Session as Engine, SessionOptions } from './engine.js';
import { patientMethods } from './methods.js';
import type { EngineMethod, ReadMethod } from './methods.js';
/** When the caller of the calls made inside it stops waiting (epoch ms): set by the server from a request's
 * x-plumb-deadline header. */
export const writeDeadline = new AsyncLocalStorage<number>();
export const timedOut = () => new UsageError("Plumber was still reading the project when the time to write ran out, so nothing was written. Run it again once the dev server is idle.", 'timed-out');
export type { SessionOptions, SiteResult, EditsResult, ClassesResult, ApplyOptions, ApplyTextOptions, ApplyResult, RefusedSwap, AcceptOptions, AcceptResult, ApplyAllOptions, ApplyAllResult, Cause, CauseSwap, TokenThen, CensusEntry, SystemOptions, SystemResult, SystemWrite, CssOptions, PageItem, PageEntry, PageResult, PlacesResult, PropsResult, SetOptions, SwapOptions, PropEditOptions, StructureResult, ClassSiteResult, TokenOptions, TokenResult, UndoHandle, UndoResult, HistoryEntry, TraceTag, UndoChangesResult, TextRun, TextResult, SourceResolution } from './engine.js';
import type { Cause as CauseModel } from '../causes.js';
import { systemOf } from '../project-page/system.js';

type Method = EngineMethod;
export type { ReadMethod };
export type ReadArgs<M extends ReadMethod> = Parameters<Engine[M]>;
interface Pending { resolve(value: unknown): void; reject(error: Error): void; timer: NodeJS.Timeout | undefined }
/**
 * The coordinator thread's life. There is a `worker` to post to only while one is starting or ready, so a call can't
 * be posted to a thread that is gone. `lost` is a thread that ended while the Session was open: the next call (or the
 * next health question, when it died after it was ready) starts a new one. `boot` says the thread never got ready; the
 * next try then waits a second, so a project that can't start isn't started once per request.
 */
type Life =
  | { kind: 'starting'; worker: Worker; ready: Promise<void> }
  | { kind: 'ready'; worker: Worker }
  | { kind: 'lost'; error: Error; boot: boolean; at: number }
  | { kind: 'closed' };
const RETRY_MS = 1000;
const closedError = () => new UsageError('Session is closed. Start a new session.');
/** Host owns only bounded admission, worker messaging and the last health snapshot. */
export class Session extends EventEmitter {
  readonly root: string;
  readonly config?: string;
  private life: Life;
  private pending = new Map<number, Pending>();
  private id = 0;
  private lastStats: unknown;
  private snapshot: Awaited<ReturnType<Engine['health']>>;
  private constructor(private options: SessionOptions) {
    super(); if (options.config !== undefined) this.config = options.config; this.optionsBudget = options.readQueueMs; this.root = resolve(options.root ?? process.cwd());
    this.snapshot = { status: 'starting', root: this.root, revision: 0, pid: process.pid, rss: 0, caches: {}, work: { reconciliations: 0, recipeIndexes: 0 } };
    this.life = this.start();
  }
  /** Whether the session hears file changes as they happen: only then does its revision move with every edit (a
   * session that does not watch learns of a change when a read checks the disk). */
  get watching(): boolean { return this.options.watch !== false && !(this.options.watch === undefined && environment('WATCH') === '0'); }
  static async create(options: SessionOptions = {}): Promise<Session> {
    if (options.readQueueMs !== undefined && (!Number.isFinite(options.readQueueMs) || options.readQueueMs < 0)) throw new UsageError('readQueueMs must be a non-negative finite number.');
    migrationNotice(resolve(options.root ?? process.cwd()), options.config);
    const session = new Session(options);
    try { if (session.life.kind === 'starting') await session.life.ready; return session; }
    catch (error) { await session.close(); throw error; }
  }
  /** Start a coordinator thread. Its messages count only while it is the Session's current thread. */
  private start(): Extract<Life, { kind: 'starting' }> {
    const worker = new Worker(new URL('./coordinator.js', import.meta.url), { workerData: { ...this.options, root: this.root }, resourceLimits: threadLimits() });
    const current = () => (this.life.kind === 'starting' || this.life.kind === 'ready') && this.life.worker === worker;
    const ready = new Promise<void>((done, reject) => {
      worker.on('message', message => {
        if (!current()) return;
        if (message.health) this.snapshot = message.health;
        if (message.stats !== undefined) this.lastStats = message.stats;
        if (message.ready) { this.life = { kind: 'ready', worker }; done(); return; }
        const failure = (text: string): Error => {
          const error = message.usageError ? new UsageError(text, message.errorCode) : new Error(text);
          if (message.errorStack) error.stack = message.errorStack;
          return error;
        };
        if (message.startupError) { const error = failure(message.startupError); this.lose(worker, error); reject(error); return; }
        if (message.event) { this.emit(message.event, message.value); return; }
        const pending = this.pending.get(message.id); if (!pending) return;
        if (message.started) { clearTimeout(pending.timer); return; }
        this.pending.delete(message.id); clearTimeout(pending.timer);
        if (message.busy) pending.reject(new BusyError());
        // an error whose message is empty is still an error, never an answer of nothing
        else if ('error' in message) pending.reject(failure(message.error || 'Plumber failed without saying why.'));
        else pending.resolve(message.result);
      });
      worker.on('error', error => { this.lose(worker, error); reject(error); });
      worker.on('exit', code => { const error = new Error(`Session worker exited with code ${code}.`); this.lose(worker, error); reject(error); });
    });
    // whoever waits for it hears the failure; a restart nobody waits for must not be an unhandled rejection
    ready.catch(() => {});
    return this.life = { kind: 'starting', worker, ready };
  }
  /** The current thread ended, or never got ready: every call waiting on it is told, and the next one starts another. */
  private lose(worker: Worker, error: Error): void {
    if (!((this.life.kind === 'starting' || this.life.kind === 'ready') && this.life.worker === worker)) return;
    this.life = { kind: 'lost', error, boot: this.life.kind === 'starting', at: Date.now() };
    void worker.terminate();
    this.drop(error);
  }
  private drop(error: Error): void {
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.pending.clear();
  }
  private call<M extends Method>(method: M, args: Parameters<Engine[M]>): ReturnType<Engine[M]>;
  private call<M extends ReadMethod>(method: M, args: Parameters<Engine[M]>, json: true): Promise<string>;
  private call<M extends Method>(method: M, args: Parameters<Engine[M]>, json = false): Promise<unknown> {
    // the time the caller stops waiting (an HTTP request's x-plumb-deadline): the call is not started after it, and
    // nothing is written after it, so a write the caller has given up on never lands later (MetalUI rc.11 review)
    const until = writeDeadline.getStore();
    if (this.life.kind === 'closed') return Promise.reject(closedError());
    if (this.life.kind === 'lost' && this.life.boot && Date.now() - this.life.at < RETRY_MS) return Promise.reject(this.life.error);
    // Bound both waiting time and retained host/worker queue memory.
    if (this.pending.size >= 512) return Promise.reject(new BusyError());
    const life = this.life.kind === 'lost' ? this.start() : this.life;
    const id = ++this.id, deadline = Math.min(patientMethods.has(method) ? Infinity : Date.now() + (this.optionsBudget ?? 5000), until ?? Infinity);
    const promise = new Promise<unknown>((resolveValue, reject) => {
      const timer = Number.isFinite(deadline) ? setTimeout(() => { this.pending.delete(id); reject(deadline === until ? timedOut() : new BusyError()); }, Math.max(0, deadline - Date.now())) : undefined;
      this.pending.set(id, { resolve: resolveValue, reject, timer });
      const post = (worker: Worker) => worker.postMessage({ id, method, args, deadline, json, ...(until === undefined ? {} : { until }) });
      if (life.kind === 'ready') post(life.worker);
      // a thread that is starting takes the call once it is ready; if it never is, `lose` has already rejected the call
      else void life.ready.then(() => { if (this.pending.has(id) && this.life.kind === 'ready') post(this.life.worker); }, () => {});
    });
    return promise;
  }
  /** HTTP bodies are serialized in the coordinator, never cloned as object graphs onto the host. */
  readJSON<M extends ReadMethod>(method: M, args: Parameters<Engine[M]>): Promise<string> {
    if (method === 'classes') this.validateClasses(args as Parameters<Engine['classes']>);
    return this.call(method, args, true);
  }
  private optionsBudget: number | undefined;
  report(...args: Parameters<Engine['report']>) { return this.call('report', args); }
  /** The project's findings grouped by what the author meant: the model `plumber check --json` prints as `causes`. */
  async causes(): Promise<CauseModel[]> { return (await this.report()).causes ?? []; }
  /** What the project page draws: the scales, the strays beside them, and the 3 biggest causes (src/project-page/system.ts). */
  async projectSystem(): Promise<import('../project-page/system.js').SystemData> { return systemOf(await this.report()); }
  resolveSource(...args: Parameters<Engine['resolveSource']>) { return this.call('resolveSource', args); }
  sourceIndex(...args: Parameters<Engine['sourceIndex']>) { return this.call('sourceIndex', args); }
  states(...args: Parameters<Engine['states']>) { return this.call('states', args); }
  site(...args: Parameters<Engine['site']>) { return this.call('site', args); }
  many(...args: Parameters<Engine['many']>) { return this.call('many', args); }
  text(...args: Parameters<Engine['text']>) { return this.call('text', args); }
  textAt(...args: Parameters<Engine['textAt']>) { return this.call('textAt', args); }
  edits(...args: Parameters<Engine['edits']>) { return this.call('edits', args); }
  private validateClasses(args: Parameters<Engine['classes']>): void {
    // Preserve synchronous argument errors without filesystem or analysis work.
    const [file, line, column, classes] = args;
    if (typeof classes !== 'string' || classes.length > 65536) throw new UsageError('classes must be a string of at most 65536 characters.');
    if (typeof file !== 'string' || !file.trim()) throw new UsageError('File must be a non-empty source path.');
    // Membership of shared source is checked in the coordinator with its
    // current config; this layer only validates argument shape synchronously.
    for (const value of [line, column]) if (!Number.isSafeInteger(value) || value < 1) throw new UsageError('Line and column must be positive integers.');
  }
  classes(...args: Parameters<Engine['classes']>) { this.validateClasses(args); return this.call('classes', args); }
  applyText(...args: Parameters<Engine['applyText']>) { return this.call('applyText', args); }
  applyTextAt(...args: Parameters<Engine['applyTextAt']>) { return this.call('applyTextAt', args); }
  apply(...args: Parameters<Engine['apply']>) { return this.call('apply', args); }
  props(...args: Parameters<Engine['props']>) { return this.call('props', args); }
  recipes(...args: Parameters<Engine['recipes']>) { return this.call('recipes', args); }
  recipesPreview(...args: Parameters<Engine['recipesPreview']>) { return this.call('recipesPreview', args); }
  recipesApply(...args: Parameters<Engine['recipesApply']>) { return this.call('recipesApply', args); }
  set(...args: Parameters<Engine['set']>) { return this.call('set', args); }
  swap(...args: Parameters<Engine['swap']>) { return this.call('swap', args); }
  styledWrite(...args: Parameters<Engine['styledWrite']>) { return this.call('styledWrite', args); }
  styleWrite(...args: Parameters<Engine['styleWrite']>) { return this.call('styleWrite', args); }
  styleProperties(...args: Parameters<Engine['styleProperties']>) { return this.call('styleProperties', args); }
  stylePlace(...args: Parameters<Engine['stylePlace']>) { return this.call('stylePlace', args); }
  swaps(...args: Parameters<Engine['swaps']>) { return this.call('swaps', args); }
  accept(...args: Parameters<Engine['accept']>) { return this.call('accept', args); }
  applyAll(...args: Parameters<Engine['applyAll']>) { return this.call('applyAll', args); }
  rename(...args: Parameters<Engine['rename']>) { return this.call('rename', args); }
  page(...args: Parameters<Engine['page']>) { return this.call('page', args); }
  places(...args: Parameters<Engine['places']>) { return this.call('places', args); }
  focusOn(...args: Parameters<Engine['focusOn']>) { return this.call('focusOn', args); }
  setupReport() { return this.call('setupReport', []) as Promise<Awaited<ReturnType<Engine['setupReport']>>>; }
  knownFiles() { return this.call('knownFiles', []) as Promise<Awaited<ReturnType<Engine['knownFiles']>>>; }
  system(...args: Parameters<Engine['system']>) { return this.call('system', args); }
  propEdit(...args: Parameters<Engine['propEdit']>) { return this.call('propEdit', args); }
  spec(...args: Parameters<Engine['spec']>) { return this.call('spec', args); }
  token(...args: Parameters<Engine['token']>) { return this.call('token', args); }
  systemApply(...args: Parameters<Engine['systemApply']>) { return this.call('systemApply', args); }
  structure(...args: Parameters<Engine['structure']>) { return this.call('structure', args); }
  classSite(...args: Parameters<Engine['classSite']>) { return this.call('classSite', args); }
  undo(...args: Parameters<Engine['undo']>) { return this.call('undo', args); }
  history(...args: Parameters<Engine['history']>) { return this.call('history', args); }
  traced(...args: Parameters<Engine['traced']>) { return this.call('traced', args); }
  trace(...args: Parameters<Engine['trace']>) { return this.call('trace', args); }
  rhythm(...args: Parameters<Engine['rhythm']>) { return this.call('rhythm', args); }
  palette(...args: Parameters<Engine['palette']>) { return this.call('palette', args); }
  darkRoles(...args: Parameters<Engine['darkRoles']>) { return this.call('darkRoles', args); }
  darkRolesApply(...args: Parameters<Engine['darkRolesApply']>) { return this.call('darkRolesApply', args); }
  icons(...args: Parameters<Engine['icons']>) { return this.call('icons', args); }
  undoChange(...args: Parameters<Engine['undoChange']>) { return this.call('undoChange', args); }
  undoGroup(...args: Parameters<Engine['undoGroup']>) { return this.call('undoGroup', args); }
  undoChanges(...args: Parameters<Engine['undoChanges']>) { return this.call('undoChanges', args); }
  decisions(...args: Parameters<Engine['decisions']>) { return this.call('decisions', args); }
  spacingUnit(...args: Parameters<Engine['spacingUnit']>) { return this.call('spacingUnit', args); }
  why(...args: Parameters<Engine['why']>) { return this.call('why', args); }
  try(...args: Parameters<Engine['try']>) { return this.call('try', args); }
  refresh(...args: Parameters<Engine['refresh']>) { return this.call('refresh', args); }
  health() {
    if (this.life.kind === 'closed') return Promise.reject(closedError());
    // a thread that died after it was ready comes back when anyone asks how the Session is: the overlay stops
    // sending reads once it hears "failed", and only keeps asking this
    const life = this.life.kind === 'lost' && !this.life.boot ? this.start() : this.life;
    const status = life.kind === 'ready' ? this.snapshot.status : life.kind === 'starting' ? 'starting' : 'failed';
    return Promise.resolve({ ...this.snapshot, status, ...(life.kind === 'lost' ? { diagnostic: life.error.message } : {}) });
  }
  /** Try a stopped session again now, instead of waiting for its next try (the dock's "Try now"). */
  healNow() { return this.call('healNow', []); }
  get stats(): unknown { return this.lastStats; }
  async close(): Promise<void> {
    const life = this.life;
    if (life.kind === 'closed') return;
    this.life = { kind: 'closed' };
    this.drop(closedError());
    if (life.kind === 'starting' || life.kind === 'ready') await life.worker.terminate();
    this.removeAllListeners();
  }
}
export const createSession = Session.create;
