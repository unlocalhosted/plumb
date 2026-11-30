import { getHeapStatistics } from 'node:v8';
import { environment } from './paths.js';
import { performance } from 'node:perf_hooks';

/** Opt-in benchmark marks; normal checks allocate no performance entries. */
export const profiling = environment('PROFILE') === '1';
export function profileDuration(name: string, duration: number): void {
  if (profiling) performance.measure(`plumb:${name}`, { start: 0, duration });
  if (memoryTrace) { (globalThis as { gc?: () => void }).gc?.(); const v = getHeapStatistics(); memorySteps.push([name, Math.round(process.memoryUsage().rss / 1048576), Math.round(process.memoryUsage().heapUsed / 1048576), Math.round(v.malloced_memory / 1048576), Math.round(v.peak_malloced_memory / 1048576)]); }
}
/** PLUMBER_MEMORY=1: the process's memory and this thread's heap (MB) as each profiled step ended, in order. */
const memoryTrace = environment('MEMORY') !== undefined;
export const memorySteps: [step: string, rss: number, heap: number, malloced: number, peakMalloced: number][] = [];

/** Live counterparts of the existing profiler phases. Library/daemon runs have no listener. */
export interface Progress {
  phase: string;
  files?: number;
  current?: number;
  total?: number;
  cached?: boolean;
  entry?: string | null;
  declarations?: number;
}
const listeners = new Set<(progress: Progress) => void>();
export function profileProgress(phase: string, details: Omit<Progress, 'phase'> = {}): void {
  for (const listener of listeners) listener({ phase, ...details });
}
export function onProgress(listener: (progress: Progress) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
