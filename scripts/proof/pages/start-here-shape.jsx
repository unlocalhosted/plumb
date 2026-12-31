// The test page for Start here holding what the page's shape misses (overlay/src/ahead.js, fixpanel.js #worst). The code
// is tidy and nothing is broken: the worst thing a person sees is one label that starts left of the four beside it,
// because its icon is 14px wide where the others are 20px.
const Icon = ({ size = 20 }) => <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className="shrink-0"><circle cx="10" cy="10" r="8" fill="currentColor" /></svg>;
const items = [['Overview', 20], ['Invoices', 20], ['Customers', 14], ['Payouts', 20], ['Settings', 20]];
export function App() {
  return (
    <main className="mx-auto max-w-2xl p-10 text-base text-slate-900">
      <h1 className="text-2xl font-semibold">Harbour accounts</h1>
      <nav aria-label="Main" className="mt-6">
        <ul className="grid gap-2">
          {items.map(([name, size]) => <li key={name}><a href={`#${name}`} className="flex min-h-11 items-center gap-3 text-slate-900"><Icon size={size} /><span>{name}</span></a></li>)}
        </ul>
      </nav>
    </main>
  );
}
