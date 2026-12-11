import { useEffect, useRef } from 'react';
import { Film } from './Film';
import { Focus } from './Focus';

const kinds = ['a', 'b'];

export function App({ width }: { width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelectorAll('.fr-b-a').forEach(n => n.remove()); }, []);
  return (
    <main className="bg-bg text-fg font-sans">
      <h1 className="text-xl font-medium leading-snug">Samples</h1>
      <button className="rounded px-3 py-2 [&:focus:not(:focus-visible)]:outline-none">Mouse-only ring</button>
      <div className="blur-0 transition-[filter]">Sharp sample</div>
      <div ref={ref}>{kinds.map(k => <span key={k} className={`fr-b-${k}`} />)}</div>
      <p className="text-fg-muted text-sm">A quiet description</p>
      <div style={{ width }} className="h-2" />
      <Film />
      <Focus />
    </main>
  );
}
