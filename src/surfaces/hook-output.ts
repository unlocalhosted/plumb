import { isAbsolute, relative, resolve } from 'node:path';

/**
 * `plumber check --hook claude|cursor`: the check an agent's edit hook runs (src/surfaces/hooks.ts installs it).
 *
 * A hook's plain output and exit code 1 reach the person, never the model. Each agent reads a hook's words back only
 * in its own shape, so the report goes out in that shape and the process exits 0:
 * - Claude Code, PostToolUse: `{"decision": "block", "reason": …}` puts the reason next to the tool result
 *   (code.claude.com/docs/en/hooks, "PostToolUse decision control"). Strings over 10,000 characters reach the model
 *   only as a 2,000-character preview, so the report is kept under that.
 * - Cursor, postToolUse: `{"additional_context": …}` is added to the conversation after the tool result.
 *   (afterFileEdit has no output an agent reads, which is why the hook moved off it.)
 */
export type HookAgent = 'claude' | 'cursor';
export const hookAgents: readonly HookAgent[] = ['claude', 'cursor'];
/** Under Claude Code's 10,000-character cap, with room for the lines around the report. */
export const HOOK_LIMIT = 9000;

/** What the agent sent on stdin: the edit it just made. Nothing (a person running the command by hand) is fine. */
export async function readHookInput(): Promise<Record<string, unknown> | undefined> {
  if (process.stdin.isTTY) return undefined;
  let text = '';
  for await (const chunk of process.stdin) text += chunk.toString();
  try { const value: unknown = JSON.parse(text); return value && typeof value === 'object' ? value as Record<string, unknown> : undefined; }
  catch { return undefined; }
}

/** The file the edit touched, absolute: Claude sends `tool_input.file_path`, Cursor `file_path` or `tool_input.path`. */
export function editedFile(input: Record<string, unknown> | undefined): string | undefined {
  if (!input) return undefined;
  const tool = input.tool_input && typeof input.tool_input === 'object' ? input.tool_input as Record<string, unknown> : {};
  const path = [tool.file_path, tool.path, tool.target_file, input.file_path].find((value): value is string => typeof value === 'string' && value.length > 0);
  if (!path) return undefined;
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
  return resolve(cwd, path);
}

/** Whether an edit to `file` belongs to the project at `root`. An edit with no file named is checked. */
export function editInside(root: string, file: string | undefined): boolean {
  if (!file) return true;
  const path = relative(root, file);
  return path === '' || (!path.startsWith('..') && !isAbsolute(path));
}

/** The JSON the agent reads, or nothing when there is nothing to fix. */
export function hookOutput(agent: HookAgent, report: string, failing: boolean, edited?: string): string {
  if (!failing) return '';
  const lead = `React Plumber, this project's design-token check, ran after the edit${edited ? ` to ${edited}` : ''} and found problems in the changed files.`;
  const text = `${lead}\n\n${report.trimEnd()}`;
  return JSON.stringify(agent === 'claude' ? { decision: 'block', reason: text } : { additional_context: text }) + '\n';
}
