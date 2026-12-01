// A component's states and the way into each (docs/briefs/every-state.md), for the overlay's states row. sm (plumber's
// dependency, @unlocalhosted/sm) reads them from the code: the project's own tables (.state/machines) where it has them,
// else the table sm drafts from the file (sm spec 18.5), and for each state the steps a driver plays in the page (spec
// 20.1: the element that sets each step off, what it waits on, a timer, what an element needs to be there).
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

interface Sm {
  draftFile(file: string, text: string, mode: string, taken: Set<string>, sidecars?: unknown[], options?: { singles?: boolean }): Promise<{ drafts: { id: string; table: unknown; open: unknown[] }[] }>;
  readSidecar(path: string, text: string): Promise<{ id: string; code: string | null; canonical: unknown | null }>;
  reach(c: unknown, file: string, text: string, read: (file: string) => string | null): Promise<Record<string, unknown>>;
}
let sm: Promise<Sm> | null = null;
const load = (): Promise<Sm> => (sm ??= (async () => {
  const [draft, sidecar, reach] = await Promise.all([
    import('@unlocalhosted/sm/src/draft.mjs' as string), import('@unlocalhosted/sm/src/sidecar.mjs' as string), import('@unlocalhosted/sm/src/reach.mjs' as string),
  ]);
  return { draftFile: draft.draftFile, readSidecar: sidecar.readSidecar, reach: reach.reach } as Sm;
})());

/**
 * The states of every machine in one file of the project: its own tables first, then what sm drafts for the rest.
 * `file` is the path from the project root, `text` its contents.
 */
export async function componentStates(root: string, file: string, text: string): Promise<{ file: string; machines: Record<string, unknown>[]; imports: string[]; hash: string }> {
  const s = await load();
  // the project's tables bound to this file
  const own: { id: string; code: string | null; canonical: unknown | null }[] = [];
  const dir = join(root, '.state', 'machines');
  for (const name of (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.json')).sort()) {
    const m = await s.readSidecar(`.state/machines/${name}`, await readFile(join(dir, name), 'utf8'));
    if (m.canonical && m.code === file) own.push(m);
  }
  const tables: { id: string; canonical: unknown; drafted: boolean; open: unknown[] }[] = own.map((m) => ({ id: m.id, canonical: m.canonical, drafted: false, open: [] }));
  // a component's one toggle (a copy button's `copied`) is two states to show here, though sm's lint leaves it alone
  const { drafts } = await s.draftFile(file, text, 'both', new Set(own.map((m) => m.id)), own, { singles: true });
  for (const d of drafts) {
    const m = await s.readSidecar(`.state/machines/${d.id}.json`, JSON.stringify(d.table));
    if (m.canonical) tables.push({ id: d.id, canonical: m.canonical, drafted: true, open: d.open });
  }
  const texts = new Map<string, string | null>();
  const read = (f: string): string | null => texts.get(f) ?? null;
  // files a component's children live in are read as reach asks for them: gathered up front, since reach reads synchronously
  const imported = [...text.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
  const base = file.split('/').slice(0, -1);
  for (const spec of imported) {
    if (!spec) continue;
    const parts = [...base, ...spec.split('/')].reduce<string[]>((a, x) => (x === '..' ? a.slice(0, -1) : x === '.' || !x ? a : [...a, x]), []);
    const stem = parts.join('/').replace(/\.(m?[jt]sx?)$/, '');
    for (const f of ['.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'].map((e) => stem + e)) {
      const t = await readFile(join(root, f), 'utf8').catch(() => null);
      if (t != null) { texts.set(f, t); break; }
    }
  }
  const machines: Record<string, unknown>[] = [];
  for (const t of tables) {
    const r = await s.reach(t.canonical, file, text, read);
    // what each flag holds in each state (`down: true, over: false`): a state made of flags is read back by them once
    // it is played, since no single value of the component names it
    const is = new Map(((t.canonical as { states?: { name: string; is: Record<string, unknown> | null }[] }).states ?? []).map((x) => [x.name, x.is]));
    const states = (r.states as Record<string, unknown>[] | undefined)?.map((x) => ({ ...x, is: is.get(x.state as string) ?? null }));
    machines.push({ ...r, ...(states ? { states } : {}), drafted: t.drafted, open: t.open });
  }
  // the files it imports, for the overlay: a component's requests are the ones these files or its own asked for
  // and its contents, short: what the overlay keeps about a state holds for these contents only
  return { file, machines, imports: [...texts.keys()], hash: createHash('sha1').update(text).digest('hex').slice(0, 12) };
}
