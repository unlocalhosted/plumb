// The test page for Break it's Missing values and Pictures fail stops, the "two alike" size in Lists, and the two cuts
// it used to miss. Each case says whether the stop speaks (caught) or stays quiet (near miss).
import { useState } from 'react';

const pic = (hue) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="hsl(${hue} 60% 60%)"/></svg>`)}`;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// caught: a missing date reads 1 January 1970, a bad one takes the page down
const Due = ({ at }) => <p id="due" className="text-sm text-slate-600">Due {day.format(new Date(at))}</p>;
// quiet: the same line, checked first
const SafeDue = ({ at }) => { const d = at ? new Date(at) : null; return <p id="safe-due" className="text-sm text-slate-600">Paid {d && !Number.isNaN(+d) ? day.format(d) : '–'}</p>; };
// caught: NaN on the page, in what a screen reader hears, and in the drawing
const Storage = ({ used }) => (
  <div id="storage" role="meter" aria-label="Storage" aria-valuenow={used} className="grid gap-2">
    <span className="text-sm">Storage {used}%</span>
    <svg width="200" height="8"><rect width={used * 2} height="8" rx="4" fill="#4f46e5" /></svg>
  </div>
);
// quiet: a dash when there is no number
const SafeStorage = ({ used }) => <span id="safe-storage" className="text-sm">Backup {Number.isFinite(used) ? `${used}%` : '–'}</span>;

// caught: the key is the name, and two files can share one
function Files({ files }) { return <ul id="files" className="grid gap-1">{files.map((f) => <li key={f.name} className="rounded bg-slate-100 px-3 py-2 text-sm">{f.name}</li>)}</ul>; }
// quiet: the key is the record's own id
function People({ people }) { return <ul id="people" className="grid gap-1">{people.map((p) => <li key={p.id} className="rounded bg-slate-100 px-3 py-2 text-sm">{p.name}</li>)}</ul>; }

// caught by Longer words: cut at both ends with no "…", and cut at its start
const Wait = ({ label }) => <button id="both-ends" className="flex w-40 justify-center overflow-hidden text-ellipsis whitespace-nowrap rounded-lg bg-indigo-600 py-2 text-sm text-white"><span>{label}</span></button>;
const Right = ({ label }) => <div id="from-start" className="flex w-40 justify-end overflow-hidden whitespace-nowrap rounded-lg bg-slate-100 py-2 text-sm"><span>{label}</span></div>;
// quiet: the words end in a "…"
const Good = ({ label }) => <button id="good-cut" className="flex w-40 justify-center rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white"><span className="truncate">{label}</span></button>;

export function App() {
  const [files] = useState([{ id: 'a', name: 'Harbour plan' }, { id: 'b', name: 'Tide tables' }, { id: 'c', name: 'Crew list' }]);
  const [people] = useState([{ id: 1, name: 'Ana Ruiz' }, { id: 2, name: 'Sam Lee' }, { id: 3, name: 'Kim Park' }]);
  const [invoice] = useState({ id: 'inv_1', total: 1240, client: 'Northwind' });
  return (
    <main className="mx-auto grid max-w-xl gap-6 p-10 text-slate-800">
      <h1 className="text-2xl font-semibold">Harbour</h1>
      <Due at="2026-12-31" /><SafeDue at="2026-12-30" />
      <Storage used={62} /><SafeStorage used={48} />
      {/* caught: null comes out as $0.00? no: a missing total is a crash or NaN only when the code works on it */}
      <p id="total">{invoice.client.toUpperCase()} owes {money.format(invoice.total)}</p>
      <Files files={files} /><People people={people} />
      <Wait label="Saving your work" /><Right label="Saving your work" /><Good label="Saving your work" />
      {/* Pictures fail. caught: only a picture on a button; no room held; a picture with words. quiet: decorative, room held */}
      <button id="only-picture" className="w-fit rounded-lg p-2"><img src={pic(10)} className="size-8" /></button>
      <img id="no-room" src={pic(120)} alt="The harbour at dawn" className="w-full rounded-xl" />
      <img id="has-room" src={pic(200)} alt="" width="320" height="180" className="rounded-xl" />
    </main>
  );
}
