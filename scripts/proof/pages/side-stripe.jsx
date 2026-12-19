// tells/side-stripe: a box marked by a coloured edge down one side. The faults first (each id says what it is), then
// every near miss the check must stay quiet on (ids start with "quiet-"). Cases from neon's review (turn 22) and the
// owner's screenshot of a wealth app's margin notes (2026-12-19).
export function App() {
  return (
    <main className="mx-auto grid max-w-2xl gap-8 p-10 text-slate-700">
      <h1 className="text-2xl font-semibold text-slate-900">Workspace settings</h1>

      {/* ── faults ── */}
      <div id="callout" className="border-l-4 border-blue-500 bg-blue-50 p-4">
        <p className="font-medium text-slate-900">Heads up</p>
        <p>Changes to billing apply from the next cycle.</p>
      </div>
      <div id="ringed" className="rounded-lg border border-slate-200 border-l-4 border-l-emerald-500 p-4">
        <p className="font-medium text-slate-900">Backups are on</p>
        <p>We copy your data every night.</p>
      </div>
      <section id="shadow" className="p-4" style={{ boxShadow: 'inset 4px 0 0 -1px #f59e0b' }}>
        <p>Your trial ends in three days. Pick a plan to keep your projects.</p>
      </section>
      <ul className="grid gap-3">
        <li className="border-l-4 border-violet-500 pl-3">Invite the people you work with.</li>
        <li className="border-l-4 border-violet-500 pl-3">Connect a repository to start.</li>
        <li className="border-l-4 border-violet-500 pl-3">Turn on alerts for failed builds.</li>
      </ul>
      {/* the owner's screenshot: margin notes, outlined round cards with an orange or green left edge */}
      <aside className="grid gap-3">
        <div id="note-1" className="rounded-lg border border-slate-200 border-l-[3px] border-l-amber-600 bg-white p-3">
          <p className="font-semibold text-slate-900">1 statement balance mismatch</p>
          <p className="text-sm">Axis Small Cap Fund differs by 12,500 units from the statement.</p>
        </div>
        <div className="rounded-lg border border-slate-200 border-l-[3px] border-l-amber-600 bg-white p-3">
          <p className="font-semibold text-slate-900">Regular plan funds detected</p>
          <p className="text-sm">18.05 L sits in regular plans with a yearly commission.</p>
        </div>
        <div className="rounded-lg border border-slate-200 border-l-[3px] border-l-emerald-700 bg-white p-3">
          <p className="font-semibold text-slate-900">Harvest headroom</p>
          <p className="text-sm">1.25 L left of the exemption this year.</p>
        </div>
      </aside>
      <div className="grid grid-cols-4 gap-3">
        {[['Revenue', '$48,200'], ['Users', '1,284'], ['Errors', '3'], ['Uptime', '99.9%']].map(([k, v]) => (
          <div key={k} className="border-l-4 border-indigo-500 bg-white p-3"><p className="text-xs">{k}</p><p className="text-lg font-semibold">{v}</p></div>
        ))}
      </div>
      <div className="grid gap-2">
        <header className="flex items-center justify-between"><span className="font-semibold">Billing</span><span>Monthly</span></header>
        <div id="lone-alert" role="alert" className="border-r-4 border-rose-500 bg-rose-50 p-3">Your card was declined. Update it to keep going.</div>
        <div className="flex gap-2"><span>Card ending 4242</span><span>Expires 08/28</span></div>
      </div>
      <div id="before-bar" className="relative overflow-hidden rounded-lg border border-slate-200 p-4 pl-5 before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-sky-500 before:content-['']">
        Deploys go out every weekday at noon.
      </div>
      <div id="child-bar" className="flex overflow-hidden rounded-lg border border-slate-200">
        <div className="w-1 shrink-0 bg-fuchsia-500" />
        <div className="p-4">Two people are waiting for your review.</div>
      </div>
      <div id="two-px-ring" className="rounded-lg border-2 border-slate-200 border-l-indigo-500 p-4">A grey outline with one coloured side.</div>
      <button id="button-card" className="w-full border-l-4 border-teal-500 bg-white p-4 text-left">Start a new project from a template</button>

      {/* ── near misses ── */}
      <div id="quiet-grey" className="border-l-4 border-slate-500 pl-4">A slate rule down the side of a note is a margin mark.</div>
      <blockquote className="border-l-4 border-indigo-400 pl-4 italic">The fastest deploys we have had in years.</blockquote>
      <div id="quiet-hairline" className="border-l border-indigo-500 pl-4">A one pixel coloured line is a hairline, not a stripe.</div>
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
      <div className="grid gap-1">
        <div className="flex gap-2 px-3 py-2 border-l-2 border-sky-500">Unread: the build finished</div>
        <div className="flex gap-2 px-3 py-2 border-l-2 border-sky-500">Unread: a new comment arrived</div>
        <div className="flex gap-2 px-3 py-2">Read: the plan was renewed</div>
        <div className="flex gap-2 px-3 py-2">Read: someone joined the team</div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="tab-v border-l-4 border-indigo-600 px-3 py-1" data-state="active">Overview panel</div>
        <div className="tab-v px-3 py-1" data-state="inactive">Activity panel</div>
      </div>
      <div className="grid gap-1 border-l-4 border-red-600 pl-4">
        <label htmlFor="email">Email address</label>
        <p className="text-red-700">Enter an email address like name@example.com</p>
        <input id="email" aria-invalid="true" className="border px-2" defaultValue="name@" />
      </div>
      <div className="border-l-4 border-emerald-500 bg-emerald-50 px-3 font-mono text-sm">+ const total = items.length;</div>
      <div className="px-3 py-2" style={{ boxShadow: 'inset 160px 0 0 0 rgba(59,130,246,0.25)' }}>Storage used this month by the team</div>
      <div className="px-3 py-2" style={{ boxShadow: 'inset 2px 0 0 0 #2563eb, inset -2px 0 0 0 #2563eb' }}>A frame on both sides of the row</div>
      <div role="grid"><div role="row" className="border-l-4 border-amber-500 px-3">Invoice 1042 is overdue by two weeks</div></div>
    </main>
  );
}
