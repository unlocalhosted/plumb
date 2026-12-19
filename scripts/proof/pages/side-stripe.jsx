// tells/side-stripe: a box marked by a coloured edge down one side. The faults first, then every near miss the check
// must stay quiet on: a grey rule, a quote, a 1px line, the chosen item of a nav and of a plain list, a tab row.
export function App() {
  return (
    <main className="mx-auto grid max-w-xl gap-8 p-10 text-slate-700">
      <h1 className="text-2xl font-semibold text-slate-900">Workspace settings</h1>

      {/* faults */}
      <div id="callout" className="border-l-4 border-blue-500 bg-blue-50 p-4">
        <p className="font-medium text-slate-900">Heads up</p>
        <p>Changes to billing apply from the next cycle.</p>
      </div>
      <div id="ringed" className="rounded-lg border border-slate-200 border-l-4 border-l-emerald-500 p-4">
        <p className="font-medium text-slate-900">Backups are on</p>
        <p>We copy your data every night.</p>
      </div>
      <section id="shadow" className="p-4" style={{ boxShadow: 'inset 4px 0 0 0 #f59e0b' }}>
        <p>Your trial ends in three days. Pick a plan to keep your projects.</p>
      </section>
      <ul className="grid gap-3">
        <li className="border-l-4 border-violet-500 pl-3">Invite the people you work with.</li>
        <li className="border-l-4 border-violet-500 pl-3">Connect a repository to start.</li>
        <li className="border-l-4 border-violet-500 pl-3">Turn on alerts for failed builds.</li>
      </ul>

      {/* near misses */}
      <div id="grey" className="border-l-4 border-slate-300 pl-4">A grey rule down the side of a note is a margin mark.</div>
      <blockquote className="border-l-4 border-indigo-400 pl-4 italic">The fastest deploys we have had in years.</blockquote>
      <div id="hairline" className="border-l border-indigo-500 pl-4">A one pixel coloured line is a hairline, not a stripe.</div>
      <nav className="grid gap-1">
        <a href="#a" aria-current="page" className="border-l-2 border-indigo-600 px-3 py-1 font-medium text-slate-900">General settings</a>
        <a href="#b" className="px-3 py-1">Members and roles</a>
        <a href="#c" className="px-3 py-1">Billing and plans</a>
      </nav>
      <ul className="grid gap-1">
        <li className="border-l-2 border-indigo-600 px-3 py-1">The selected project</li>
        <li className="px-3 py-1">Another project here</li>
        <li className="px-3 py-1">A third project here</li>
      </ul>
      <div role="tablist" className="flex gap-2">
        <button role="tab" aria-selected="true" className="border-l-4 border-indigo-600 px-3 py-1">Overview tab</button>
        <button role="tab" aria-selected="false" className="px-3 py-1">Activity tab</button>
      </div>
    </main>
  );
}
