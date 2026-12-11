import { useEffect, useState } from 'react';

export function FilmPage() {
  // the playhead ticks while the film plays: its words change every half second, for as long as the page is open
  const [at, setAt] = useState(12);
  useEffect(() => { const id = setInterval(() => setAt(n => (n + 1) % 100), 500); return () => clearInterval(id); }, []);
  const btn = 'grid size-10 place-items-center rounded-full text-white';
  return (
    <main className="mx-auto max-w-3xl p-6 font-sans">
      <div className="relative aspect-video bg-black">
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-b from-transparent to-black/60 p-3">
          <button aria-label="Previous" className={btn}><svg viewBox="0 0 16 16" className="size-4" fill="currentColor"><path d="M4 3h2v10H4zM7 8l6-5v10z" /></svg></button>
          <button aria-label="Play" className="grid size-10 place-items-center rounded-full bg-white text-black"><svg viewBox="0 0 16 16" className="size-4" fill="currentColor"><path d="M5 3l8 5-8 5z" /></svg></button>
          <button aria-label="Next" className={btn}><svg viewBox="0 0 16 16" className="size-4" fill="currentColor"><path d="M10 3h2v10h-2zM9 8L3 3v10z" /></svg></button>
          <span className="text-xs text-white">0:{String(at).padStart(2, '0')} / 1:40</span>
        </div>
      </div>
    </main>
  );
}
