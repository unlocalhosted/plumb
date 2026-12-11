export const NAMED: Record<string, number>;
export interface Detected {
  kind: string; distinct: number; dropped: number[];
  linear: { unit: number | null; onGrid?: number; score: number };
  geometric: { ratio: number | null; range?: number[]; anchor?: number; nearest?: string; covers?: number; score: number };
  shares: Record<number, number>;
  ladder: { ratio: number; rmsePct: number; steps: number[]; spread: number } | null;
  hybrid: { breakAt: number; unit: number; ratio: number; anchor: number; lowFit: number; highFit: number } | null;
}
export function detectScale(items: { v: number; n?: number }[], options?: { snap?: number; relTol?: number; trials?: number }): Detected;
export function rankFit(values: number[]): { ratio: number; rmsePct: number; steps: number[]; spread: number } | null;
export function scaleOf(items: { v: number; n?: number }[], options?: { grid?: number }): { kind: string; score: number; unit: number | null; ratio: number | null; positions: number[]; near(v: number, from?: number): number; atLeast(v: number): number };
