import { allConfigNames } from '../paths.js';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { UsageError } from '../errors.js';
import { parseLedger } from './store.js';
import type { LedgerEntry } from './types.js';

function git(root: string, args: string[]): string {
  try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 }); }
  catch (error) {
    // the one an agent meets first: --changed in a folder that isn't a repository (a copy, a download, a new app)
    const stderr = String((error as { stderr?: unknown }).stderr ?? '');
    if (/not a git repository/i.test(stderr)) throw new UsageError('--changed and --base compare with git, and this folder isn\'t a git repository.\n  → check every file instead: plumber check (add --agent for an agent)');
    throw new UsageError(`Git couldn't compare (${args[0]}): ${stderr.trim().split('\n')[0] || 'no reason given'}.\n  → check the ref exists: git rev-parse <ref>`);
  }
}
export function author(root: string): string | undefined {
  try { return git(root, ['config', 'user.name']).trim() || undefined; } catch { return undefined; }
}
export function gitContext(root: string, ref: string): { top: string; commit: string } {
  const top = git(root, ['rev-parse', '--show-toplevel']).trim();
  const commit = git(root, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]).trim();
  return { top, commit };
}
function refFile(context: { top: string; commit: string }, file: string): string {
  const path = relative(context.top, file).replaceAll('\\', '/');
  if (path === '..' || path.startsWith('../') || isAbsolute(path)) throw new UsageError(`Git comparison file is outside the repository: ${file}.`);
  const exists = git(context.top, ['ls-tree', '--name-only', context.commit, '--', path]).trim();
  return exists ? git(context.top, ['show', `${context.commit}:${path}`]) : '';
}
export function ledgerAt(root: string, ref: string): LedgerEntry[] {
  const context = gitContext(root, ref);
  const current = refFile(context, resolve(root, '.plumber/ledger.jsonl'));
  const exists = git(context.top, ['ls-tree', '--name-only', context.commit, '--', relative(context.top, resolve(root, '.plumber/ledger.jsonl'))]).trim();
  return parseLedger(exists ? current : refFile(context, resolve(root, '.plumb/ledger.jsonl')), `${ref}:ledger.jsonl`);
}
/**
 * Whether `ref` had Plumber at all: a ledger (either name) or the config. A change against a base with neither is a
 * project taking Plumber on; against a base with a config and no ledger, a baseline recorded later is still judged.
 */
export function plumberAt(root: string, ref: string, config: string | null): boolean {
  const context = gitContext(root, ref);
  const files = ['.plumber/ledger.jsonl', '.plumb/ledger.jsonl', ...(config ? [config] : [])];
  return files.some(name => git(context.top, ['ls-tree', '--name-only', context.commit, '--', relative(context.top, resolve(root, name))]).trim() !== '');
}
export function changedFiles(root: string, ref: string): Set<string> {
  const context = gitContext(root, ref);
  const names = git(context.top, ['diff', '--name-only', '--no-renames', '-z', context.commit, '--']) +
    git(context.top, ['ls-files', '--others', '--exclude-standard', '-z']);
  return new Set(names.split('\0').filter(Boolean).map(file => resolve(context.top, file)));
}
export async function configGrowth(root: string, config: string | null): Promise<{ file: string; line: number; text: string }[]> {
  const context = gitContext(root, 'HEAD');
  const paths = new Set(allConfigNames.map(name => resolve(root, name)));
  if (config) paths.add(config);
  const added: { file: string; line: number; text: string }[] = [];
  for (const file of paths) {
    let text: string;
    try { text = await readFile(file, 'utf8'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue; throw error; }
    const counts = new Map<string, number>();
    const before = refFile(context, file) || (file.includes('plumber.config.') ? refFile(context, file.replace('plumber.config.', 'plumb.config.')) : '');
    for (const line of before.split(/\r?\n/).map(line => line.trim()).filter(Boolean)) counts.set(line, (counts.get(line) ?? 0) + 1);
    text.split(/\r?\n/).forEach((text, index) => {
      const line = text.trim(); if (!line) return;
      const count = counts.get(line) ?? 0;
      if (count) counts.set(line, count - 1); else added.push({ file, line: index + 1, text });
    });
  }
  return added;
}
