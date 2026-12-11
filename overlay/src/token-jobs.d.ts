// Types for the token-jobs module (overlay/src/token-jobs.js), shared by the engine and the overlay.
export type ColourJob = 'text' | 'fill' | 'edge' | 'any';
export type NameStrength = 'strong' | 'moderate' | 'none';
export interface ColourName { jobs: ColourJob[]; strength: NameStrength; role?: string; pairOf?: string; stem?: boolean; why: string }
export function colourName(short: string, all?: Set<string>): ColourName;
export function propertyJob(prop: string): 'text' | 'fill' | 'edge' | undefined;
export function prefixProperty(prefix: string): string | undefined;
export const PART: RegExp;
export const ARCHETYPE: RegExp;
export function layerName(family: string, short: string): { layer: 'scale' | 'layout' | 'component' | undefined; part?: string; why: string };
export function unitOf(file: string): { stem: string; dir: string };
export function inUnit(file: string, owner: string): boolean;
export function compatible(decision: { family: string; name: string; job?: { jobs: string[]; confidence: string }; scope?: { owner: string }; layer?: string }, place: { prop: string; file?: string; exact?: boolean }): boolean;
export declare const statusToken: (name: string) => boolean;
export declare const privateToken: (decision: { namedFor?: string; scope?: unknown }) => boolean;
