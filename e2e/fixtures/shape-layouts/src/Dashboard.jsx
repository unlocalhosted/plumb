import { StatCard } from './StatCard.jsx';

const STATS = [
  { label: 'Orders today', value: '142', note: 'up 12 on yesterday' },
  { label: 'Vans out', value: '18', note: 'two in the depot' },
  { label: 'On time', value: '94%', note: 'the week runs at 91%' },
  { label: 'Late stops', value: '7', note: 'four on the ring road' },
];

// A dispatch dashboard as a model writes it: four stat cards in a row, some running text, and a footer line
export function Dashboard() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10 font-sans text-gray-900">
      <h1 className="mb-2 text-3xl font-semibold">Dispatch</h1>
      <p className="mb-8 text-base text-gray-600">How the vans are doing this morning, by the numbers the drivers report.</p>
      <div className="mb-6 flex max-w-sm items-center justify-between text-sm text-gray-500"><span>Northwind dispatch</span><span>Updated at 09:41</span></div>
      <ul className="mb-6 flex w-fit gap-2 text-sm"><li className="rounded-full bg-gray-100 px-3 py-1">Ring road</li><li className="rounded-full bg-gray-100 px-3 py-1">Depot</li><li className="rounded-full bg-gray-100 px-3 py-1">Old town</li></ul>
      <div className="grid grid-cols-4 gap-4">
        {STATS.map((s) => <StatCard key={s.label} {...s} />)}
      </div>
      <h2 className="mt-10 mb-3 text-xl font-semibold">Today</h2>
      <p className="mb-3 text-base text-gray-700">Every order gets a route the moment it is placed, and the route changes when the weather does.</p>
      <p className="mb-3 text-base text-gray-700">Drivers see one list. Dispatch sees the same list, with the reasons beside each stop.</p>
      <p className="mb-3 text-base text-gray-700">Customers get a window of an hour, and a message when the van is two stops away.</p>
      <footer className="mt-12 flex items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500"><span>Northwind dispatch</span><span>Updated at 09:41</span></footer>
    </main>
  );
}
