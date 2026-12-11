import '../native-memory.js';
import { parentPort, workerData } from 'node:worker_threads';
import { Session } from './engine.js';
import { errorMessage, UsageError } from '../errors.js';
import { isReadMethod } from './methods.js';
import type { Machine } from '../state-machine.js';

// One drain of the queue at a time: a call that arrives while it runs joins the queue it is draining.
/** @machine */
export const DRAIN: Machine = {
  id: 'coordinator-drain',
  owner: 'module',
  field: 'draining',
  token: 'drainRun',
  initial: 'idle',
  states: {
    idle:    { on: { drain: 'running' } },
    running: { flight: 'calls', on: { drained: 'idle' } }, // the queue is empty: the next call starts a new drain
  },
  flights: { calls: { ifLeft: 'drop' } },
  promises: {
    drainEnds: { settles: 'running', why: 'the engine always gets back to taking the next call' },
  },
};

interface Call { id: number; method: string; args: unknown[]; deadline: number; json?: boolean; /** nothing is written after it */ until?: number }
const port = parentPort!;
const errorDetails = (error: unknown) => ({ errorStack: error instanceof Error ? error.stack : undefined, usageError: error instanceof UsageError, ...(error instanceof UsageError ? { errorCode: error.code } : {}) });
const queue: Call[] = [];
let draining: string = DRAIN.initial;
let drainRun = 0;
function send(event: string): boolean {
  const next = DRAIN.states[draining]?.on?.[event];
  if (next) draining = next;
  return !!next;
}
const read = (call: Call) => isReadMethod(call.method);
try {
  const session = await Session.create(workerData);
  const snapshot = async () => ({ health: await session.health(), stats: session.stats });
  session.on('change', value => { void snapshot().then(state => port.postMessage({ event: 'change', value, ...state })); });
  session.on('transaction', value => port.postMessage({ event: 'transaction', value }));
  // every file the engine writes, at once: the host hands it to its watcher (hosts/vite.ts onWritten) instead of
  // waiting for a poll that can miss a second write landing within the same tick
  session.on('written', value => port.postMessage({ event: 'written', value }));
  // the reading table was kept: the host's health says so without waiting for the next question
  session.on('kept', value => { void snapshot().then(state => port.postMessage({ event: 'kept', value, ...state })); });
  // a stopped session's next try, and each try that fails: the host's health says so without waiting for a question
  session.on('healing', () => { void snapshot().then(state => port.postMessage({ event: 'healing', ...state })); });
  session.on('diagnostic', error => { void snapshot().then(state => port.postMessage({ event: 'diagnostic', value: error, ...state })); });
  // past its time: a call whose caller has stopped waiting (until) is told so in words; any other is busy
  const expired = (call: Call) => port.postMessage(call.until !== undefined && call.deadline >= call.until
    ? { id: call.id, error: 'Plumber was still reading the project when the time to write ran out, so nothing was written. Run it again once the dev server is idle.', usageError: true, errorCode: 'timed-out' }
    : { id: call.id, busy: true });
  async function execute(call: Call) {
    if (Date.now() >= call.deadline) { expired(call); return; }
    port.postMessage({ id: call.id, started: true });
    try {
      const method = session[call.method as keyof Session] as (...args: unknown[]) => Promise<unknown>;
      session.writeBy = call.until ?? Infinity;
      let result: unknown;
      try { result = await method.apply(session, call.args); } finally { session.writeBy = Infinity; }
      port.postMessage({ id: call.id, result: call.json ? JSON.stringify(result) : result, ...await snapshot() });
    } catch (error) { port.postMessage({ id: call.id, error: errorMessage(error), ...errorDetails(error), ...await snapshot() }); }
  }
  async function drain() {
    if (!send('drain')) return;
    const run = ++drainRun;
    try {
      while (queue.length) {
        const cohort = [queue.shift()!];
        if (!read(cohort[0]!)) { await execute(cohort[0]!); continue; }
        while (queue.length && read(queue[0]!)) cohort.push(queue.shift()!);
        const active = cohort.filter(call => {
          if (Date.now() < call.deadline) return true;
          expired(call); return false;
        });
        if (!active.length) continue;
        const queries = new Map<number, string[] | undefined>();
        for (let i = active.length - 1; i >= 0; i--) {
          const call = active[i]!;
          try { queries.set(call.id, await session.readQuery(call.method, call.args)); }
          catch (error) { active.splice(i, 1); port.postMessage({ id: call.id, error: errorMessage(error), ...errorDetails(error) }); }
        }
        if (!active.length) continue;
        const query = [...queries.values()].some(paths => paths === undefined) ? undefined : [...new Set([...queries.values()].flatMap(paths => paths!))];
        try { await session.batch(query, async () => {
          for (let i = 0; i < active.length; i++) {
            while (active.length < 512 && queue.length && read(queue[0]!)) {
              const call = queue[0]!;
              let paths;
              try { paths = await session.readQuery(call.method, call.args); }
              catch (error) { queue.shift(); port.postMessage({ id: call.id, error: errorMessage(error), ...errorDetails(error) }); continue; }
              if (query !== undefined && (paths === undefined || !paths.every(path => query.includes(path)))) break;
              active.push(queue.shift()!);
            }
            await execute(active[i]!);
          }
        }); }
        catch (error) { for (const call of active) port.postMessage({ id: call.id, error: errorMessage(error), ...errorDetails(error), ...await snapshot() }); }
      }
    } finally { if (run === drainRun) send('drained'); }
  }
  port.on('message', (call: Call) => {
    if (queue.length >= 512) { port.postMessage({ id: call.id, busy: true }); return; }
    if (Date.now() >= call.deadline) { expired(call); return; }
    queue.push(call); setImmediate(() => { void drain(); });
  });
  port.postMessage({ ready: true, ...await snapshot() });
} catch (error) { port.postMessage({ startupError: errorMessage(error), ...errorDetails(error) }); }
