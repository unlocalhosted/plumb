import type { Decision } from '../report.js';
import { references } from '../collect/source.js';

/** Default caller policy follows each primitive's intent aliases, not its family. */
export function callerPolicy(decisions: Decision[], callers?: Decision['tier'][]) {
  const aliases = new Map<Decision, Decision[]>();
  const primitives = new Map<string, Decision[]>();
  for (const decision of decisions) if (decision.tier === 'primitive') {
    for (const ref of decision.refs) {
      const targets = primitives.get(ref) ?? [];
      targets.push(decision); primitives.set(ref, targets);
    }
  }
  for (const semantic of decisions) {
    // Tailwind/preflight and shadcn slots connect fonts/defaults to the theme.
    if (semantic.tier !== 'semantic' || /^--(?:font-(?:sans|serif|mono|heading|body)$|default-)/.test(semantic.name)) continue;
    // one component's own alias (`--mu-r-icon-button-tool-press-time: var(--mu-spring-release-d)`) is no name for
    // anyone else to use: the spring stays the named token everywhere outside it (MetalUI rc.8: 21 "raw" springs)
    if (semantic.namedFor || semantic.scope) continue;
    const refs = [...references(semantic.value).map(name => `var(${name})`),
      ...[...semantic.value.matchAll(/\{([\w.-]+)\}/g)].map(match => match[0])];
    for (const ref of new Set(refs)) for (const primitive of primitives.get(ref) ?? []) {
      if (primitive.family !== semantic.family) continue;
      const names = aliases.get(primitive) ?? [];
      if (!names.includes(semantic)) names.push(semantic);
      aliases.set(primitive, names);
    }
  }
  // Pointing one token at another shares a value; it doesn't make the first unfit to use. `--radius-card:
  // var(--radius-md)` leaves --radius-md a named step anyone may use (round 8: a team wrote new tokens out as plain
  // values to stop every use of the old one being called raw). A token is kept behind its names only when it is a
  // palette's raw step: a namespace that says so (`--palette-…`, `--primitive-…`, `--raw-…`, `--ref-…`) or a colour
  // ramp's numbered step (`--color-blue-600`, `--gray-50`) that a named colour wraps.
  const raw = (decision: Decision) => /^--(?:[\w-]+-)?(?:palette|primitives?|raw|ref)-/.test(decision.name)
    || decision.family === 'color' && /-(?:50|[1-9]00|950|[1-9]0)$/.test(decision.name);
  return {
    allows: (decision: Decision): boolean => callers !== undefined ? callers.includes(decision.tier) : !(aliases.has(decision) && raw(decision)),
    semanticsFor: (decision: Decision): Decision[] => aliases.get(decision) ?? [],
  };
}
