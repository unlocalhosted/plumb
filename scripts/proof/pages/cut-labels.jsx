// The test page for craft/clipped-label, craft/ellipsis-early, and the wider experience/broken-value and
// html/pointer-generic (2026-12-31). Each case says whether the check speaks (caught) or stays quiet.
export function App() {
  const long = 'Saving your changes to Atlas', name = 'Harbour survey, spring edition';
  return (
    <main className="mx-auto grid max-w-2xl gap-4 p-10 text-sm text-slate-800">
      <h1 className="text-2xl font-semibold">Labels</h1>
      {/* clipped-label, caught */}
      <button id="both-ends" type="button" className="flex w-36 justify-center overflow-hidden text-ellipsis whitespace-nowrap rounded-lg bg-indigo-600 py-2 text-white"><span className="shrink-0">{long}</span></button>
      <div id="lost-start" className="flex w-36 justify-end overflow-hidden whitespace-nowrap rounded-lg bg-slate-100 py-2"><span className="shrink-0">{long}</span></div>
      <p id="plain-chop" className="w-36 overflow-hidden whitespace-nowrap">{long}</p>
      <p id="long-word" className="w-36 overflow-hidden">Donaudampfschifffahrtsgesellschaft</p>
      {/* clipped-label, quiet: a "…", a fade, a scroller, a slide, a screen reader's words, words that fit */}
      <p id="ok-dots" title={long} className="w-36 truncate">{long}</p>
      <p id="ok-fade" className="w-36 overflow-hidden whitespace-nowrap [mask-image:linear-gradient(90deg,#000_70%,transparent)]">{long}</p>
      <p id="ok-scroll" className="w-36 overflow-x-auto whitespace-nowrap">{long}</p>
      <div id="ok-slide" className="w-36 overflow-hidden"><div className="flex w-max -translate-x-10"><span className="w-36">First slide here</span><span className="w-36">Second slide</span></div></div>
      <span id="ok-sr" className="sr-only">{long}</span>
      <p id="ok-fits" className="w-64 overflow-hidden whitespace-nowrap">{long}</p>
      {/* ellipsis-early, caught */}
      <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2"><span id="early-max" title={name} className="max-w-24 truncate">{name}</span><span>Edited today</span></div>
      <div><p id="early-w" title={name} className="w-28 truncate">{name}</p></div>
      {/* ellipsis-early, quiet: a full row, and a width that keeps a column in line */}
      <div className="flex w-52 items-center gap-3 rounded-lg bg-slate-50 px-3 py-2"><span id="ok-full" title={name} className="max-w-24 truncate">{name}</span><span className="shrink-0">Edited today</span></div>
      <ul className="grid gap-1">{[name, 'Tide tables', 'Crew list for the winter crossing'].map((n, i) => <li key={i} className="flex gap-3"><span className="ok-column w-24 truncate" title={n}>{n}</span><span>{i + 2} pages</span></li>)}</ul>
      {/* broken-value, caught: a date, what is read out, a drawing, half a character */}
      <time id="bad-date">{String(new Date('soon'))}</time>
      <div id="bad-spoken" role="meter" aria-label="Storage" aria-valuenow={NaN} className="h-2 w-40 rounded bg-slate-200" />
      <svg id="bad-drawing" width="160" height="10" role="img" aria-label="Storage"><rect width={0 / 0} height="10" fill="#4f46e5" /></svg>
      <span id="half" className="grid size-9 place-items-center rounded-full bg-slate-200">{'👩‍💻 Zoe'[0]}</span>
      {/* broken-value, quiet: the message a field gives a person */}
      <p id="ok-message" role="alert">Invalid Date</p>
      <span id="ok-emoji" className="grid size-9 place-items-center rounded-full bg-slate-200">👩‍💻</span>
      {/* pointer-generic, caught: a swatch with no hand cursor, a chart whose bars answer a click */}
      <div id="swatch" role="img" aria-label="Indigo" onClick={() => console.log('indigo')} className="size-8 rounded bg-indigo-600" />
      <svg id="chart" width="80" height="30" role="img" aria-label="Visits"><rect x="0" y="10" width="20" height="20" fill="#4f46e5" onClick={() => console.log(1)} /><rect x="30" y="2" width="20" height="28" fill="#4f46e5" /></svg>
      {/* pointer-generic, quiet: a card round its button, a handler that only stops the click, a real control */}
      <div id="ok-card" onClick={() => console.log('card')} className="rounded-lg bg-slate-50 p-3">Atlas <button type="button" onClick={() => console.log('open')}>Open Atlas</button></div>
      <div id="ok-stop" onClick={(e) => e.stopPropagation()} className="p-2">Plain words</div>
      <div id="ok-role" role="button" tabIndex={0} onClick={() => console.log('x')} onKeyDown={() => console.log('x')} className="p-2">A made button</div>
    </main>
  );
}
