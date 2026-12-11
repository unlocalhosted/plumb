export function colourSystem(input?: { accent?: string | number[] | { l: number; c: number; h: number }; neutralHue?: number; neutralChroma?: number }): {
  primitives: Record<string, string>; light: Record<string, string>; dark: Record<string, string>; css: string;
  accent: { stops: Record<number, { l: number; c: number; h: number; css: string }>; onAccent: { css: string } }; hint: unknown;
};
export const HUE_BAND: number;
