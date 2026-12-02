// Types for what each component does when things change (overlay/src/shape/holds-run.js), which the CLI imports.
export interface HoldsAsk { address: string; width?: number; narrow?: number; text?: number; wait?: number; timeout?: number; pictures?: string | null; most?: number }
/** The reading: every component tried, what it held under and what broke, in a designer's words. Plain data. */
export type HoldsReading = Record<string, unknown> & { breaks: Array<Record<string, unknown>>; components: Array<Record<string, unknown>> };
export function shapeHolds(browser: import('playwright').Browser, ask: HoldsAsk): Promise<HoldsReading>;
export function formatHolds(reading: HoldsReading): string;
