import { useState } from 'react';

export function Standards() {
  const [t, setT] = useState(0);
  return (
    <main className="mx-auto max-w-4xl p-6 font-sans text-fg">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">STD-MOT-001</p>
      <h1 className="mt-2 text-[40px] leading-tight tracking-[-0.025em]">Motion should explain change</h1>
      <div className="mt-6 flex items-start justify-between">
        <h3 className="text-base">Easing</h3>
        <span className="text-sm text-muted">3 rules</span>
      </div>
      <div className="mt-6 flex flex-wrap gap-1">
        <span className="pr-8 text-sm">Frame 12</span>
        <span className="pr-8 text-sm">0.40s</span>
        <span className="text-sm">ease-out</span>
      </div>
      <section className="mt-10 flex flex-col gap-3">
        <h3 className="text-base">Icons</h3>
        <div className="grid grid-cols-3 gap-x-6 gap-y-10">
          {['a', 'b', 'c', 'd', 'e', 'f'].map(k => <div key={k} className="h-16 rounded bg-surface">{k}</div>)}
        </div>
      </section>
      <figure aria-hidden className="mt-10 h-80 w-40 rounded-[28px] border-2 border-fg" />
      <div className="mt-10 rounded border border-line p-3">
        <svg viewBox="0 0 200 20" className="w-full">{Array.from({ length: 40 }, (_, i) => <rect key={i} x={i * 5} y="5" width="3" height="10" />)}</svg>
        <div className="flex gap-2">
          {Array.from({ length: 12 }, (_, i) => <button key={i} onClick={() => setT(i)} className={`rounded px-1 text-xs ${t === i ? 'bg-fg text-bg' : ''}`}>{i}</button>)}
        </div>
      </div>
    </main>
  );
}
