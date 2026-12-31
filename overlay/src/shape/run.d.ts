// Types for the shape engine's command (overlay/src/shape/run.js), which the CLI imports.
export interface ShapeAsk { address: string; width?: number; narrow?: number | null; text?: number | null; press?: string | null; wait?: number; picture?: string | null; timeout?: number }
/** The reading of one page: plain data, safe to print as JSON. */
export type ShapeReading = Record<string, unknown>;
export function shapeRun(browser: import('playwright').Browser, ask: ShapeAsk): Promise<ShapeReading>;
/** The reading drawn on the page in a window; resolves when the window is closed. `said` is called once it is drawn. */
export function shapeLive(browser: import('playwright').Browser, ask: { address: string; wait?: number; timeout?: number; said?: (found: { lines: number; misses: number }) => void; writer?: ShapeLiveWriter | null; first?: string | null }): Promise<{ lines: number; misses: number }>;
/** What the command lends the live view to write the tidy into the code (W) and take it back (U). */
export interface ShapeLiveWriter { write(ask: { address: string; width?: number }): Promise<{ edits: number; files: number; skipped: string[]; id: string }>; undo(id: string): Promise<{ said: string }> }
/** Several pages of one site read together. */
export function shapeSite(browser: import('playwright').Browser, ask: Omit<ShapeAsk, 'address'> & { addresses: string[] }): Promise<{ pages: ShapeReading[]; across: Record<string, unknown> }>;
export function formatSite(site: { pages: ShapeReading[]; across: Record<string, unknown> }): string;
/** The page's own design system, as CSS custom properties with comments. */
export function formatSystem(reading: ShapeReading): string;
export function formatTokens(reading: ShapeReading): string;
export function pooled(site: { pages: ShapeReading[]; across: Record<string, unknown> }): ShapeReading | null;
export function formatSiteSystem(site: { pages: ShapeReading[]; across: Record<string, unknown> }): string;
/** What to change on the page, in a few lines; `verbose` gives everything that was measured. */
export function formatShape(reading: ShapeReading, options?: { verbose?: boolean }): string;
