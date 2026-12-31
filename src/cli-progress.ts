import { existsSync, readdirSync, writeSync } from 'node:fs';
import { relative } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { cacheDirectory } from './paths.js';
import { count } from './messages.js';
import { onProgress } from './profile.js';
import type { Progress } from './profile.js';

interface DisplayOptions {
  root: string;
  columns: number;
  color: boolean;
  unicode: boolean;
  cold: boolean;
  cache: string;
  delay: number;
  cacheDelay: number;
  started: number;
  active: SharedArrayBuffer;
}

/** One CLI operation, including nested checks (init/doctor). Never changes stdout. */
// The bar of the run in progress, held while a question waits for an answer (init asks in the middle of its analysis;
// the bar kept drawing under the question, 0.12.0-rc.1 review).
let shown: Int32Array | undefined;
/** Runs `ask` with the progress bar erased and still, then lets it draw again. */
export async function holdProgress<T>(ask: () => Promise<T>): Promise<T> {
  const bar = shown, was = bar ? Atomics.load(bar, 0) : 0;
  if (bar && was) { Atomics.store(bar, 0, 0); writeSync(2, '\r\x1b[2K'); }
  try { return await ask(); }
  finally { if (bar && was && shown === bar) Atomics.store(bar, 0, 1); }
}

export async function withCliProgress<T>(root: string, disabled: boolean, run: () => Promise<T>): Promise<T> {
  if (disabled || process.env.CI !== undefined) return run();
  // piped (an agent, a log file): no bar, but plain lines, so a minute-long first run isn't a minute of silence
  // (MetalUI 0.12.0-rc.6 review: 41.7 s and 55.1 s with nothing on screen). A line when it starts and one each time the
  // work moves to a new phase, at most every 5 s; nothing for a run that is over in 2 s.
  if (!process.stderr.isTTY) {
    const began = Date.now();
    let last = 0, phase = '', opened = false;
    // the opening line goes first even when a busy event loop hands a phase over before the timer fires
    const open = () => { if (opened) return; opened = true; process.stderr.write('Checking the project…\n'); last = Date.now(); };
    const opening = setTimeout(open, 2000);
    const off = onProgress(progress => {
      // a phase in words: `phase:stylesheets` is reading stylesheets, `rule:existence/dead-var` is the existence checks
      const now = Date.now(), name = progress.phase.startsWith('rule:') ? `checking ${progress.phase.slice(5).split('/')[0]}` : `reading ${progress.phase.replace(/^phase:/, '').replace(/-/g, ' ')}`;
      if (now - began < 2000 || name === phase) return;
      if (!opened) { open(); phase = name; return; }
      if (now - last < 5000) return;
      phase = name; last = now;
      process.stderr.write(`  …${name}${progress.total ? ` ${progress.current ?? 0} of ${progress.total}` : progress.files ? `, ${progress.files} files` : ''}, ${Math.round((now - began) / 1000)} s\n`);
    });
    try {
      const result = await run();
      // over the 2 s line, both lines or neither: a run that ends right on it may beat the timer that says the first
      if (Date.now() - began >= 2000) { open(); process.stderr.write(`Checked in ${((Date.now() - began) / 1000).toFixed(1)} s.\n`); }
      return result;
    } finally { clearTimeout(opening); off(); }
  }
  const cache = cacheDirectory(root);
  let cold = false;
  try { cold = !existsSync(cache) || readdirSync(cache).length === 0; } catch { /* Unreadable cache is diagnosed by analysis. */ }
  // Test-only timing knobs; production always uses 300 ms and 5 s.
  const threshold = (name: string, fallback: number) => {
    const value = Number(process.env[name] ?? fallback);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  };
  const active = new Int32Array(new SharedArrayBuffer(4));
  Atomics.store(active, 0, 1);
  shown = active;
  const color = process.env.NO_COLOR === undefined;
  const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || '';
  const display: DisplayOptions = { root, columns: process.stderr.columns || 80, color, unicode: color && /utf-?8/i.test(locale),
    cold, cache: relative(root, cache) || '.', delay: threshold('PLUMBER_TEST_PROGRESS_DELAY_MS', 300),
    cacheDelay: threshold('PLUMBER_TEST_CACHE_NOTICE_MS', 5_000), started: Date.now(), active: active.buffer as SharedArrayBuffer };
  // Analysis includes long synchronous phases. A worker writes directly to fd 2,
  // keeping the one-second clock alive even while the main thread is busy.
  let worker: Worker | undefined, exited: Promise<void> | undefined;
  const unsubscribe = onProgress(progress => {
    if (!worker) {
      worker = new Worker(new URL(import.meta.url), { workerData: { ...display, progressBar: true } });
      worker.on('error', () => { /* Progress cannot fail analysis. */ });
      exited = new Promise<void>(done => worker!.once('exit', () => done()));
    }
    worker.postMessage(progress);
  });
  const resize = () => worker?.postMessage({ columns: process.stderr.columns || 80 });
  const interrupt = () => {
    // Synchronous erase also covers signals received during a CPU-heavy phase.
    Atomics.store(active, 0, 0);
    writeSync(2, '\r\x1b[2K');
    // A command that handles its own interrupt (the page: "Press Ctrl+C here when you're done") ends in its own
    // words. Ending the process here cut it off before its closing line whenever the bar was still winding down.
    // (`once` has already taken this listener off, so the count is the others'.)
    if (process.listenerCount('SIGINT') === 0) process.exit(130);
  };
  process.stderr.on('resize', resize);
  process.once('SIGINT', interrupt);
  let complete = false;
  try { const result = await run(); complete = true; return result; }
  finally {
    unsubscribe();
    // A worker that starts late must not flash queued phases for a short run.
    if (Date.now() - display.started < display.delay) Atomics.store(active, 0, 0);
    process.stderr.off('resize', resize);
    worker?.postMessage({ stop: true, complete });
    await exited;
    Atomics.store(active, 0, 0);
    if (shown === active) shown = undefined;
    process.off('SIGINT', interrupt);
  }
}

// Only in the bar's own worker: other workers (the page server) load this module too, through init's asker.
if (!isMainThread && (workerData as { progressBar?: boolean } | undefined)?.progressBar === true) {
  const options = workerData as DisplayOptions;
  const active = new Int32Array(options.active);
  let text = 'Reading your project', visible = false, noticed = false, percent = 0;
  let previous = '', lastDraw = -Infinity;
  let activePhase = '';
  const counted = new Map<string, number>();
  let passes = 0, passBase = 0, passRaw = 0;
  // Non-overlapping execution steps; parse/inline are nested inside collection,
  // and provenance families/components are nested inside their parent timings.
  // Calibration and cold-run measurements live in cli-progress-bar-fixups.result.md.
  const steps: Record<string, [number, number]> = {
    'phase:config': [0, 7], 'phase:discover': [0, 7], 'phase:source-files': [0, 7],
    'phase:parse': [7, 22], 'phase:collect': [22, 34],
    'phase:load': [34, 37], 'phase:compile': [34, 37],
    'phase:modules': [37, 46], 'phase:stylesheet-graph': [46, 47], 'phase:stylesheets': [47, 48],
    'phase:declarations': [48, 49], 'phase:decisions': [48, 49],
    'phase:provenance': [49, 49], 'rule:existence/dead-var': [49, 50],
    'rule:provenance': [50, 58], 'rule:dead': [58, 59],
    'phase:components': [59, 69], 'rule:ownership': [69, 70],
    'phase:habits': [70, 70], 'phase:ledger': [70, 73],
    'phase:cache-inventory': [73, 76], 'phase:cache-sources': [76, 79],
    'phase:cache-components': [79, 81], 'phase:cache-modules': [81, 86],
    'phase:cache-stamps': [86, 90], 'phase:cache-binary': [90, 94],
    'phase:cache-json': [94, 97], 'phase:cache-json-write': [97, 99], 'phase:cache-publish': [99, 99],
  };
  const number = (value: number) => value.toLocaleString('en-US');
  const clean = (value: string) => value.replace(/[\x00-\x1f\x7f-\x9f]/g, '');
  const truncate = (value: string, budget: number) => {
    let result = '', width = 0;
    for (const character of clean(value)) {
      const code = character.codePointAt(0)!;
      const cells = /[\p{Mark}\p{Cf}]/u.test(character) ? 0 :
        /[\u1100-\u115f\u2329\u232a\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6\p{Extended_Pictographic}]/u.test(character) || code >= 0x20000 && code <= 0x3fffd ? 2 : 1;
      if (width + cells > budget) break;
      result += character; width += cells;
    }
    return result;
  };
  const clear = () => { if (visible) writeSync(2, '\r\x1b[2K'); visible = false; previous = ''; };
  const render = (force = false) => {
    if (!Atomics.load(active, 0)) return;
    const elapsed = Date.now() - options.started;
    if (elapsed < options.delay) return;
    if (!force && Date.now() - lastDraw < 70) return;
    if (options.cold && !noticed && elapsed >= options.cacheDelay) {
      clear();
      writeSync(2, `First run builds a cache in ${clean(options.cache)}; later runs are faster.\n`);
      noticed = true;
    }
    const suffix = elapsed >= 3_000 ? ` ${options.unicode ? '·' : '|'} ${Math.floor(elapsed / 1_000)}s` : '';
    // Reserve the last column: terminals may wrap as soon as it is filled.
    const budget = Math.max(0, options.columns - 1);
    const percentage = `${percent}%`.padStart(4);
    const barWidth = Math.min(36, Math.max(24, Math.floor(options.columns * .3)), Math.max(0, budget - 6));
    const filled = Math.floor(barWidth * percent / 100);
    const bar = (options.unicode ? '━' : '#').repeat(filled) + (options.unicode ? '─' : '-').repeat(barWidth - filled);
    const prefix = `${bar}  ${percentage}`;
    const label = truncate(text, Math.max(0, budget - prefix.length - suffix.length - 2));
    const line = truncate(prefix + (label ? `  ${label}${suffix}` : ''), budget);
    if (line === previous) return;
    writeSync(2, `\r\x1b[2K${options.color ? '\x1b[2m' : ''}${line}${options.color ? '\x1b[0m' : ''}`);
    visible = true; previous = line; lastDraw = Date.now();
  };
  parentPort!.on('message', (message: Progress & { stop?: boolean; complete?: boolean; columns?: number }) => {
    if (message.stop) {
      // Only a successful operation (including reports with findings) earns 100.
      // Short runs still respect the delay. Errors and Ctrl+C never claim success.
      clearInterval(timer);
      if (message.complete) { percent = 100; text = 'Done'; render(true); }
      clear(); parentPort!.close(); return;
    }
    if (message.columns !== undefined) options.columns = message.columns;
    // Config/preset loading can reuse collectors before analysis reaches them.
    // Only the pipeline's explicit step entry activates that step's counters.
    if (message.current !== undefined && message.phase !== activePhase) return;
    if (message.current === undefined && message.phase) activePhase = message.phase;
    const step = steps[message.phase];
    if (step) {
      const fraction = message.current === undefined || message.total === undefined ? 0 :
        message.total === 0 ? 1 : Math.min(1, Math.max(0, message.current / message.total));
      // A nested check reading the project again (init checks, then checks with your answers) is a new pass: it fills
      // the rest of the bar from where the last one stopped, so the bar never stalls at 70% while the words start over
      const raw = Math.floor(step[0] + (step[1] - step[0]) * fraction);
      if (raw < passRaw - 20) { passes++; passBase = percent; }
      passRaw = raw;
      const scaled = passes ? passBase + Math.floor((99 - passBase) * raw / 100) : raw;
      percent = Math.max(percent, Math.min(99, scaled));
    }
    // A nested check reading the project again restarts a step's count ("2 of 2", then "0 of 2"). The bar holds its
    // percentage; the words hold too: the step is named without numbers until its count passes what was shown.
    if (message.current !== undefined && message.phase) {
      if (message.current < (counted.get(message.phase) ?? 0)) { const { current: _restarted, ...named } = message; message = named; }
      else counted.set(message.phase, message.current);
    }
    switch (message.phase) {
      case 'phase:config': case 'phase:discover': case 'phase:source-files':
        text = message.files === undefined ? 'Reading your project' : `Reading your project: ${count(message.files, 'file')}`;
        if (message.cached) { percent = Math.max(percent, 99); text = 'Reading cached report'; }
        break;
      case 'phase:parse':
        text = message.current === undefined ? 'Reading styles' : `Reading styles: ${number(message.current)} of ${count(message.files!, 'file')}`; break;
      case 'phase:collect':
        text = message.current === undefined ? 'Tracing computed classes' : `Tracing computed classes: ${number(message.current)} of ${count(message.files!, 'file')}`; break;
      case 'phase:load': case 'phase:compile':
        text = message.entry ? `Compiling Tailwind from ${relative(options.root, message.entry)}` : 'Reading styles'; break;
      case 'phase:modules':
        text = message.current === undefined ? 'Tracing stylesheet imports' : `Tracing stylesheet imports: ${count(message.current, 'module')}`; break;
      case 'phase:stylesheet-graph': text = 'Following stylesheet imports'; break;
      case 'phase:stylesheets':
        text = message.current === undefined ? 'Reading stylesheets' : `Reading stylesheets: ${number(message.current)} of ${count(message.total!, 'stylesheet')}`; break;
      case 'phase:declarations': case 'phase:decisions':
        text = 'Reading styles'; break;
      case 'phase:provenance':
        text = `Checking ${count(message.declarations!, 'value')} against your tokens`; break;
      case 'rule:provenance':
        text = message.current === undefined ? 'Checking values against your tokens' : `Checking tokens: ${message.current} of ${count(message.total!, 'rule family', 'rule families')}`; break;
      case 'phase:components':
        text = message.current === undefined ? 'Matching components' : `Matching components: ${number(message.current)} of ${count(message.total!, 'file')}`; break;
      case 'rule:ownership':
        text = message.current === undefined ? 'Checking component styles' : `Checking component styles: ${number(message.current)} of ${count(message.total!, 'value')}`; break;
      case 'rule:dead': text = 'Checking unused tokens'; break;
      case 'phase:habits': text = 'Checking habits and component copies'; break;
      case 'phase:ledger': text = 'Checking ledger'; break;
      case 'phase:cache-inventory': text = 'Checking project files for cache'; break;
      case 'phase:cache-sources': text = 'Validating source cache'; break;
      case 'phase:cache-components': text = 'Validating component cache'; break;
      case 'phase:cache-modules': text = 'Validating module cache'; break;
      case 'phase:cache-stamps':
        text = message.current === undefined ? 'Validating cache inputs' : `Validating cache inputs: ${number(message.current)} of ${count(message.total!, 'file')}`; break;
      case 'phase:cache-binary': text = 'Saving analysis cache'; break;
      case 'phase:cache-json': text = 'Saving report cache'; break;
      case 'phase:cache-json-write': text = 'Writing report cache'; break;
      case 'phase:cache-publish': text = 'Finishing cache'; break;
    }
    if (passes && step && !text.startsWith('Checking again: ')) text = `Checking again: ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
    render();
  });
  const timer = setInterval(render, 70);
}
