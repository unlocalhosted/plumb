import { useState } from 'react';

const items = ['One', 'Two'];

export function Focus() {
  const [at, setAt] = useState(0);
  return (
    <div>
      <button className="rounded px-3 py-2 [&:focus:not(:focus-visible)]:outline-none">Mouse-only ring</button>
      <button className="group/st inline cursor-pointer outline-none">
        <span className="inline-block group-focus-visible/st:outline-2 group-focus-visible/st:outline-offset-4">Style</span>
      </button>
      {items.map((s, i) => (
        <button key={s} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)} className="group/t relative py-2 outline-none">
          {s}
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-fg opacity-0 group-focus-visible/t:opacity-100" />
        </button>
      ))}
      <div role="menu">
        {items.map(s => <button key={s} type="button" role="menuitem" tabIndex={-1} className="flex w-full px-3 outline-none">{s}</button>)}
      </div>
      <input className="w-full border-0 border-b-[0.06em] border-dotted border-fg bg-transparent p-0 outline-none focus:border-solid" placeholder="your subject" />
      <button className="rounded px-3 outline-none">Really hidden ring</button>
    </div>
  );
}
