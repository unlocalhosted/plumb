// The commands a person sees: nine, each one job (2026-12-01, journey 221). Each new form is routed to the handler that
// already did that job, so behaviour is unchanged; the thirty older names stay accepted, quietly, for scripts, CI and
// agent instructions written before. Words printed for a person name the new forms (`said`).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** The commands in the help, in the order a person meets them. */
export const publicCommands = ['init', 'install', 'check', 'why', 'system', 'ledger', 'fix', 'shape'] as const;

/** How an older command is written now, for words meant for a person. */
export const said: Record<string, string> = {
  doctor: '--status', decisions: 'system', habits: 'system --habits', state: 'system --state', presets: 'system --presets',
  spec: 'system --spec', propose: 'system --propose', align: 'system --align', imitation: 'system --imitation', parity: 'system --compare', census: 'system --url',
  craft: 'check --page', try: 'check --stdin', report: 'check --trend', explain: 'why', show: 'why',
  baseline: 'ledger --record', accept: 'ledger accept', 'accept-decisions': 'ledger accept --decisions',
  apply: 'fix', undo: 'fix --undo', notes: 'fix --notes', 'agent-docs': 'install --docs',
};
/** `plumber <command>` as a person writes it now. */
export const sayCommand = (command: string): string => `plumber ${said[command] ?? command}`;

// A setup check's id (`locate.plugin`), as `plumber fix` takes it; a fix key from the report has no dot-separated words
const READINESS_ID = /^[a-z]+(?:\.[a-z-]+)+$/;

/**
 * The argument list with a new form turned into the command that does the job. `takesValue` says which flags take the
 * next word as their value, so the command is found wherever it sits among the flags.
 */
export function route(argv: readonly string[], takesValue: (flag: string) => boolean): string[] {
  const positional: number[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') { for (let j = i + 1; j < argv.length; j++) positional.push(j); break; }
    if (a.startsWith('--')) { if (!a.includes('=') && takesValue(a.slice(2))) i++; continue; }
    if (a.startsWith('-') && a.length > 1) continue;
    positional.push(i);
  }
  const at = positional[0];
  const command = at === undefined ? undefined : argv[at];
  const rest = argv.filter((_, i) => i !== at);
  const has = (flag: string) => rest.includes(flag) || rest.some(a => a.startsWith(`${flag}=`));
  const without = (...flags: string[]) => rest.filter(a => !flags.includes(a));
  const words = positional.slice(1).map(i => argv[i]!);
  const as = (name: string, args: string[] = rest) => [name, ...args];

  if (command === undefined) return has('--status') ? as('doctor', without('--status')) : [...argv];
  if (command === 'check') {
    if (has('--page') || has('--url')) return as('craft', without('--page'));
    if (has('--stdin')) return as('try', without('--stdin'));
    if (has('--trend')) return as('report', without('--trend'));
  }
  if (command === 'why' && words[0] !== undefined && !/:\d+(?::\d+)?$/.test(words[0])) {
    const rootAt = rest.indexOf('--root'), root = rootAt >= 0 ? rest[rootAt + 1] : rest.find(a => a.startsWith('--root='))?.slice(7);
    return as(existsSync(resolve(root ?? process.cwd(), words[0])) ? 'explain' : 'show');
  }
  if (command === 'system') {
    for (const [flag, name] of [['--habits', 'habits'], ['--state', 'state'], ['--presets', 'presets'], ['--spec', 'spec'], ['--propose', 'propose'], ['--align', 'align']] as const) if (has(flag)) return as(name, without(flag));
    if (has('--imitation')) return as('imitation', [...without('--imitation'), '--suggest']);
    const compare = rest.indexOf('--compare');
    if (compare >= 0) return as('parity', [...(rest[compare + 1] === undefined ? [] : [rest[compare + 1]!]), ...rest.filter((_, i) => i !== compare && i !== compare + 1)]);
    if (has('--url')) return as('census');
    return as('decisions');
  }
  if (command === 'ledger') {
    if (words[0] === 'accept') {
      const args = rest.filter((a, i) => !(a === 'accept' && i === rest.indexOf('accept')));
      return has('--decisions') ? ['accept-decisions', ...args.filter(a => a !== '--decisions')] : ['accept', ...args];
    }
    if (has('--record')) return as('baseline', without('--record'));
  }
  if (command === 'fix') {
    if (has('--undo')) return as('undo', without('--undo'));
    if (has('--notes')) return as('notes', without('--notes'));
    if (words[0] !== undefined && !READINESS_ID.test(words[0])) return as('apply');
  }
  if (command === 'install' && has('--docs')) return as('agent-docs', without('--docs'));
  return [...argv];
}
