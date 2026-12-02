const ENTRIES = [
  ['1 December', 'Routes change with the weather forecast, not only the rain.'],
  ['24 November', 'Drivers can mark a stop as skipped, with a reason.'],
  ['17 November', 'Customers get a message when the van is two stops away.'],
  ['10 November', 'Dispatch sees the reason beside each late stop.'],
];

// the changelog: each date 14px (text-sm), and one written 13px by hand
export function Changelog() {
  return (
    <section>
      <h1 className="mb-3 text-3xl font-semibold">Changelog</h1>
      <p className="mb-8 text-base">What changed on the dispatch board, newest first.</p>
      {ENTRIES.map(([date, what]) => (
        <div key={date} className="border-b border-gray-200 py-3">
          <p className="text-sm text-gray-500">{date}</p>
          <p className="mt-1 text-base">{what}</p>
        </div>
      ))}
      <div className="border-b border-gray-200 py-3">
        <p className="text-[13px] text-gray-500">3 November</p>
        <p className="mt-1 text-base">The board opens on the routes that need you first.</p>
      </div>
    </section>
  );
}
