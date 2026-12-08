import { spawnSync } from 'node:child_process';
import { relative, resolve } from 'node:path';
import MagicString from 'magic-string';
import { parseSync } from 'oxc-parser';
import type { Node } from 'oxc-parser';
import { diff } from '../adoption/overlay.js';
import { UsageError } from '../errors.js';
import { packageManagerOf } from '../project-facts/index.js';
import { readSourceIfExists, writeSource } from '../write/source-file.js';

const check = 'plumber check --changed --agent --strict-ledger';
// A hook runs in a plain shell: node_modules/.bin is not on its PATH. npx (it ships with Node) runs the project's own
// plumber from there and never downloads one; `pnpm exec` refuses in a workspace file with no packages. Yarn's
// Plug'n'Play has no node_modules, so yarn runs it there.
const runners = { npm: 'npx --no-install', pnpm: 'npx --no-install', yarn: 'yarn', bun: 'npx --no-install', deno: 'npx --no-install' } as const;
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
/** `hash`: of `before`, the text the plan was made from; null when there is no settings file yet. */
interface Plan { file: string; root: string; before: string; hash: string | null; after: string; agent?: 'claude' | 'cursor'; project?: string }

type Expression = Extract<Node, { type: 'ObjectExpression' | 'ArrayExpression' | 'Literal' }>;
type Property = import('@oxc-project/types').ObjectProperty;
/** The settings file as written, edited in place: what is already there keeps its formatting, and only the new entry
 * (or the command of an older plumber hook) is written in. */
class Settings {
  readonly text: MagicString;
  readonly root: Extract<Node, { type: 'ObjectExpression' }>;
  constructor(readonly source: string, name: string) {
    this.text = new MagicString(source);
    // JSON is an expression: parse it as one, then every offset is one less in the file
    const parsed = parseSync('settings.js', `(${source})`);
    const statement = parsed.program.body[0];
    const value = statement?.type === 'ExpressionStatement' ? (statement.expression.type === 'ParenthesizedExpression' ? statement.expression.expression : statement.expression) : undefined;
    if (parsed.errors.length || value?.type !== 'ObjectExpression') throw new UsageError(`Invalid JSON in ${name}; no hook settings changed.`);
    this.root = value;
  }
  at(node: { start: number; end: number }) { return { start: node.start - 1, end: node.end - 1 }; }
  property(node: Extract<Node, { type: 'ObjectExpression' }>, key: string): Property | undefined {
    return node.properties.find((p): p is Property => p.type === 'Property' && p.key.type === 'Literal' && p.key.value === key);
  }
  // the indentation of the line a node starts on, and one step deeper
  indent(at: number): string { const line = this.source.slice(this.source.lastIndexOf('\n', at - 1) + 1, at); return /^\s*/.exec(line)![0]; }
  step(): string { return /\n([ \t]+)"/.exec(this.source)?.[1] ?? '  '; }
  /** Add `"key": value` as the last member of an object, or `value` as the last element of an array. */
  append(into: Expression, entry: string, value: unknown): void {
    const items = into.type === 'ObjectExpression' ? into.properties : into.type === 'ArrayExpression' ? into.elements : [];
    const { start, end } = this.at(into), last = items.at(-1);
    // a container written across lines gets the new member on a line of its own, at its siblings' indentation
    const multiline = this.source.slice(start, end).includes('\n');
    const json = (indent: string) => JSON.stringify(value, null, multiline ? this.step() : undefined).replaceAll('\n', '\n' + indent);
    if (last) {
      const lastEnd = this.at(last as { start: number; end: number }).end;
      if (multiline) { const indent = this.indent(this.at(last as { start: number; end: number }).start); this.text.appendLeft(lastEnd, `,\n${indent}${entry}${json(indent)}`); }
      else this.text.appendLeft(lastEnd, `, ${entry}${json('')}`);
      return;
    }
    if (multiline) { const outer = this.indent(start), indent = outer + this.step(); this.text.overwrite(start, end, `${this.source[start]}\n${indent}${entry}${json(indent)}\n${outer}${this.source[end - 1]}`); }
    else this.text.overwrite(start, end, `${this.source[start]}${entry}${json('')}${this.source[end - 1]}`);
  }
}

/** The package a plumber hook command checks, as a path from the settings file's folder ('' for that folder itself), or
 * undefined when the command isn't plumber's. It reads every form plumber has written: a bare `plumber check …`, one
 * with `--root 'pkg'`, and one that `cd`s into the package first. */
function hookPackage(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.includes(check)) return undefined;
  const unquote = (text: string) => text.replaceAll("'\\''", "'");
  const cd = /^cd "\$\{?(?:CLAUDE|CURSOR)_PROJECT_DIR\}?(?:\/([^"]*))?"/.exec(value) ?? /^cd '((?:[^']|'\\'')*)'/.exec(value);
  if (cd) return unquote(cd[1] ?? '');
  const root = / --root '((?:[^']|'\\'')*)'/.exec(value);
  return root ? unquote(root[1]!) : '';
}
const quoted = (path: string) => `'${path.replaceAll("'", "'\\''")}'`;
type Entry = { matcher?: string; hooks?: { type: string; command: string }[]; command?: string };

async function plan(root: string, name: string, event: string, entry: Entry, cursor: boolean, command: string, project: string, legacy?: string): Promise<Plan> {
  const file = resolve(root, name);
  const current = await readSourceIfExists(root, file), before = current?.text ?? '', hash = current?.hash ?? null;
  let settings: unknown;
  try { settings = before ? JSON.parse(before) : {}; } catch { throw new UsageError(`Invalid JSON in ${name}; no hook settings changed.`); }
  if (!object(settings) || (settings.hooks !== undefined && !object(settings.hooks))) throw new UsageError(`Expected object settings/hooks in ${name}; no hook settings changed.`);
  if (cursor && settings.version !== undefined && settings.version !== 1) throw new UsageError(`Unsupported Cursor hook version in ${name}; no hook settings changed.`);
  const hooks = settings.hooks as Record<string, unknown> | undefined ?? {};
  const existing = hooks[event] ?? [];
  if (!Array.isArray(existing)) throw new UsageError(`Expected hooks.${event} array in ${name}; no hook settings changed.`);
  // a plumber hook for this package already there, written with this command or an older one
  const ours = (value: unknown) => hookPackage(value) === project;
  const commands = (item: unknown): unknown[] => !object(item) ? [] : cursor ? [item.command] : item.matcher === 'Edit|Write|MultiEdit' && Array.isArray(item.hooks) ? item.hooks.map(h => object(h) && h.type === 'command' ? h.command : undefined) : [];
  // Cursor's afterFileEdit hook, which plumber wrote before: its output never reaches the agent, so it goes, and the
  // file is written again as JSON (a hooks file is short and written by tools)
  const old = legacy && Array.isArray(hooks[legacy]) ? (hooks[legacy] as unknown[]).filter(item => commands(item).some(ours)) : [];
  if (old.length) {
    const kept = (hooks[legacy!] as unknown[]).filter(item => !old.includes(item));
    if (kept.length) hooks[legacy!] = kept; else delete hooks[legacy!];
    const list = (hooks[event] ?? []) as unknown[];
    const at = list.findIndex(item => commands(item).some(ours));
    if (at >= 0) list[at] = entry; else list.push(entry);
    hooks[event] = list;
    const next: Record<string, unknown> = cursor && settings.version === undefined ? { version: 1, ...settings, hooks } : { ...settings, hooks };
    return { file, root, before, hash, after: JSON.stringify(next, null, new Settings(before, name).step()) + '\n' };
  }
  if (existing.some(item => commands(item).includes(command))) return { file, root, before, hash, after: before };
  if (!before.trim()) {
    const fresh: Record<string, unknown> = cursor ? { version: 1 } : {};
    fresh.hooks = { [event]: [entry] };
    return { file, root, before, hash, after: JSON.stringify(fresh, null, 2) + '\n' };
  }
  const edit = new Settings(before, name);
  const older = existing.findIndex(item => commands(item).some(ours));
  const hooksNode = edit.property(edit.root, 'hooks')?.value;
  const eventNode = hooksNode?.type === 'ObjectExpression' ? edit.property(hooksNode, event)?.value : undefined;
  if (older >= 0 && eventNode?.type === 'ArrayExpression') {
    // the older command is replaced where it is written
    const item = eventNode.elements[older];
    const literals: Node[] = [];
    const visit = (node: Node | null | undefined): void => {
      if (!node) return;
      if (node.type === 'Literal' && ours(node.value)) literals.push(node);
      else if (node.type === 'ObjectExpression') { for (const p of node.properties) if (p.type === 'Property') visit(p.value); }
      else if (node.type === 'ArrayExpression') { for (const e of node.elements) visit(e as Node); }
    };
    visit(item as Node);
    for (const literal of literals) { const { start, end } = edit.at(literal); edit.text.overwrite(start, end, JSON.stringify(command)); }
  } else {
    if (cursor && settings.version === undefined) edit.append(edit.root, '"version": ', 1);
    if (hooksNode?.type !== 'ObjectExpression') edit.append(edit.root, '"hooks": ', { [event]: [entry] });
    else if (eventNode?.type !== 'ArrayExpression') edit.append(hooksNode, `${JSON.stringify(event)}: `, [entry]);
    else edit.append(eventNode, '', entry);
  }
  const after = edit.text.toString();
  try { JSON.parse(after); } catch { throw new UsageError(`Could not add the hook to ${name} without rewriting it; no hook settings changed.`); }
  return { file, root, before, hash, after };
}
function gitRoot(root: string): string | undefined {
  const result = spawnSync('git', ['-C', root, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return result.status === 0 && result.stdout.trim() ? resolve(result.stdout.trim()) : undefined;
}
/** The commands each agent's hook runs for the package at `root`, from the folder its settings file is in. */
export function hookCommands(root: string, from = gitRoot(root) ?? root): Record<'claude' | 'cursor', string> {
  const runner = runners[packageManagerOf(root).value ?? 'npm'];
  const project = relative(from, root).replaceAll('\\', '/');
  // Claude Code runs a hook in the session's current folder, which follows the agent's `cd`; CLAUDE_PROJECT_DIR stays
  // the folder it read the settings from. Cursor runs a project hook from the project root.
  return {
    claude: `cd "$CLAUDE_PROJECT_DIR${project ? `/${project.replaceAll(/["\\$`]/g, '\\$&')}` : ''}" && ${runner} ${check} --hook claude`,
    cursor: `${project ? `cd ${quoted(project)} && ` : ''}${runner} ${check} --hook cursor`,
  };
}
/**
 * Claude Code reads `.claude/settings.json` only from the folder a session starts in, and Cursor `.cursor/hooks.json`
 * from the workspace it opened: for a package in a subfolder that is the repository's root, almost always, and a file
 * in the package is never read. So the hooks are written at the repository's root, `cd` into the package, and the
 * check stays quiet for an edit outside it (`--hook`, src/surfaces/hook-output.ts). A plumber hook already in the
 * package's own settings (an older install) is brought up to date where it is, for a session started there.
 */
export async function planHooks(root: string, agents: ('claude' | 'cursor')[] = ['claude', 'cursor']): Promise<Plan[]> {
  root = resolve(root);
  const repo = gitRoot(root) ?? root;
  const plans: Plan[] = [];
  for (const from of repo === root ? [root] : [repo, root]) {
    const commands = hookCommands(root, from), project = relative(from, root).replaceAll('\\', '/');
    const claude = { matcher: 'Edit|Write|MultiEdit', hooks: [{ type: 'command', command: commands.claude }] };
    // Cursor's postToolUse reads `additional_context` back to the agent; its file edits are the Write tool
    const cursor = { command: commands.cursor, matcher: 'Write' };
    for (const agent of agents) {
      const made = agent === 'claude' ? await plan(from, '.claude/settings.json', 'PostToolUse', claude, false, commands.claude, project)
        : await plan(from, '.cursor/hooks.json', 'postToolUse', cursor, true, commands.cursor, project, 'afterFileEdit');
      // the package's own file is only kept up to date, never started
      if (from !== root || repo === root || (made.before && made.after !== made.before)) plans.push({ ...made, agent, project });
    }
  }
  return plans;
}
/** Write each changed settings file and say what changed, as a diff of the changed lines with paths from `shown`, and
 * where the hooks went when that isn't the package's own folder. */
export async function writeHooks(plans: Plan[], list = false, shown?: string): Promise<string> {
  const output: string[] = [];
  for (const { file, root, before, hash, after } of plans) {
    const name = relative(shown ?? root, file).replaceAll('\\', '/');
    if (list) { output.push(`${after === before ? 'Kept' : 'Would write'} ${name}.`); continue; }
    if (after === before) { output.push(`Kept ${name}.`); continue; }
    await writeSource(root, file, { expectHash: hash, next: after });
    output.push(diff({ file, before: before || undefined, after }, shown ?? root) + `Wrote ${name}.`);
  }
  const outer = plans.find(plan => plan.project);
  if (outer) output.push(`The hooks are at the repository's root (${outer.root}), not in ${outer.project}/: Claude Code reads a project's hooks only from the folder a session starts in, and Cursor from the folder it opened, which for this repository is its root. They check an edit only when it is inside ${outer.project}/.`);
  return output.join('\n\n') + '\n';
}

export async function installHooks(root: string, agents: ('claude' | 'cursor')[] = ['claude', 'cursor'], list = false): Promise<string> {
  // paths are said from the package, as plumber install says them: `../.claude/settings.json` for a package in a subfolder
  return writeHooks(await planHooks(root, agents), list, resolve(root));
}
