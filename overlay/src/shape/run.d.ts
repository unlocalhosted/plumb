// Types for the shape engine's command (overlay/src/shape/run.js), which the CLI imports.
export interface ShapeAsk { address: string; width?: number; narrow?: number | null; press?: string | null; wait?: number; picture?: string | null; timeout?: number }
/** The reading of one page: plain data, safe to print as JSON. */
export type ShapeReading = Record<string, unknown>;
export function shapeRun(browser: import('playwright').Browser, ask: ShapeAsk): Promise<ShapeReading>;
export function formatShape(reading: ShapeReading): string;
