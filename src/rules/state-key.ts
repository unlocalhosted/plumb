import type { Condition, Declaration } from '../report.js';

/**
 * The state a declaration applies in, as a set of conditions (docs/briefs/token-jobs.md §4.1): media, pseudo-classes,
 * library states, `dark:`, `group-*`, `peer-*`, `aria-*`, `data-[state]` and a ternary or cva branch. The class's own
 * selector is left out, so `bg-primary` and `text-primary-foreground` on one element share the empty (resting) state,
 * and `hover:bg-accent` and `hover:text-accent-foreground` share `:hover`.
 *
 * Kept apart from ownership's `whenKey` (src/ownership/judge.ts), which reads fewer conditions; ownership moves onto
 * this one only once it is proven here.
 */
export function stateConditions(declaration: Declaration): string[] {
  const own = declaration.site.text.replace(/^!|!$/g, '');
  const parts = new Set<string>();
  for (const condition of declaration.when) {
    if (condition.kind === 'layer') continue;
    parts.add(`${condition.kind}:${condition.kind === 'selector' ? stateOfSelector(condition, own) : condition.text.trim()}`);
  }
  parts.delete('selector:');
  return [...parts].sort();
}
export const stateKey = (declaration: Declaration) => stateConditions(declaration).join('\u0001');

/** A selector without the utility's own class: `.hover\:bg-x:hover` is `:hover`, `.dark\:bg-x:where(.dark, .dark *)` keeps `:where(.dark, .dark *)`. */
function stateOfSelector(condition: Condition, own: string): string {
  return condition.text.replace(/\.((?:\\.|[\w-])+)/g, (whole, name: string) => name.replace(/\\(.)/g, '$1') === own ? '' : whole).replace(/\s+/g, ' ').trim();
}

/** Whether every condition of `a` is also one of `b`'s: a resting value shows through a hover that doesn't set its own. */
export function within(a: readonly string[], b: readonly string[]): boolean {
  return a.every(part => b.includes(part));
}
