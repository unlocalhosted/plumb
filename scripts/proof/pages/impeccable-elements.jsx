// The impeccable batch, page B: one fault per element check. Ids name the check each should raise.
const css = `
@keyframes blink { 50% { opacity: 0 } }
@keyframes slide { to { transform: translateX(-50%) } }
.caret { animation: blink 1s steps(1) infinite }
.type::after { content: '|'; animation: blink 1s steps(1) infinite }
.slide { animation: slide 20s linear infinite }
`;
export function App() {
  return (
    <main className="mx-auto grid max-w-3xl gap-10 p-10 font-sans text-slate-700">
      <style>{css}</style>
      <div className="grid gap-4">
        <a id="pill-chip" href="#n" className="w-fit rounded-full border border-slate-300 px-3 py-1 text-sm">Announcing our new reports →</a>
        <h1 className="text-5xl font-bold text-slate-900">Reports for teams</h1>
      </div>
      <section id="hidden-at-rest" className="opacity-0 p-6"><h2 className="text-2xl font-semibold">Everything your team plans</h2><p>Calendars, notes and tasks in one shared view for every project.</p></section>
      <h2 id="long-headline" className="max-w-2xl text-7xl font-bold text-slate-900">The only workspace your whole company will ever need to plan, build and ship</h2>
      <div id="nested" className="grid gap-4 rounded-xl border border-slate-200 p-6">
        <p className="font-semibold">Usage this month</p>
        <div className="rounded-lg border border-slate-200 p-4 shadow-sm">Storage: 40 GB of 100 GB used by the team</div>
        <div className="rounded-lg border border-slate-200 p-4 shadow-sm">Seats: 12 of 20 seats taken across projects</div>
      </div>
      <p className="flex items-center gap-1 text-2xl">Type a question<span id="caret" className="caret inline-block h-6 w-[2px] bg-slate-900" /></p>
      <h3 id="caret-after" className="type text-2xl">Ask me anything</h3>
      <section id="halo" className="h-72 p-8" style={{ backgroundImage: 'radial-gradient(circle at 50% 40%, rgba(168, 85, 247, 0.45), transparent 70%)' }}>
        <h2 className="text-3xl font-semibold">Build faster with your team</h2>
      </section>
      <div className="relative h-64 overflow-hidden p-8">
        <div id="blob" className="absolute -left-10 top-0 h-64 w-64 rounded-full bg-fuchsia-500/40 blur-3xl" />
        <p className="relative text-xl">Everything in one place for the people you work with.</p>
      </div>
      <div className="overflow-hidden">
        <div id="marquee" className="slide flex w-max gap-12">
          {['Acme', 'Globex', 'Initech', 'Umbrella', 'Hooli', 'Vandelay', 'Acme', 'Globex', 'Initech', 'Umbrella', 'Hooli', 'Vandelay'].map((n, i) => <span key={i} className="text-xl font-semibold">{n}</span>)}
        </div>
      </div>
      <section id="stripes" className="p-8" style={{ backgroundImage: 'repeating-linear-gradient(45deg, #f1f5f9 0 10px, #ffffff 10px 20px)', minHeight: 160 }}>
        <h2 className="text-2xl font-semibold">Pricing that grows with you</h2>
      </section>
      <section id="grid" className="p-8" style={{ backgroundImage: 'linear-gradient(to right, rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.06) 1px, transparent 1px)', backgroundSize: '24px 24px', minHeight: 160 }}>
        <h2 className="text-2xl font-semibold">Made for builders</h2>
      </section>
      <h3 id="gradient-text" className="w-fit bg-gradient-to-r from-sky-400 to-sky-800 bg-clip-text text-4xl font-bold text-transparent">48,200 users</h3>
      <p id="stock">A world-class planner for teams who ship.</p>
      <div id="eyebrow-smallcaps" className="grid gap-2"><p className="text-xs tracking-widest" style={{ fontVariantCaps: 'all-small-caps' }}>for growing teams</p><h2 className="text-4xl font-semibold">Plans that keep up</h2></div>
      <h3 id="white-fade" className="w-fit bg-gradient-to-b from-slate-900 to-slate-400 bg-clip-text text-4xl font-bold text-transparent">Ship on time</h3>
      <h2 id="text-glow" className="text-3xl font-bold" style={{ textShadow: '0 0 12px rgba(168, 85, 247, 0.8)' }}>Glowing title</h2>
      <div className="bg-slate-950 p-10"><button id="dark-glow" className="rounded-lg bg-violet-600 px-4 py-2 text-white shadow-lg shadow-violet-500/50">Get started</button></div>
      <p id="tiny" className="text-[10px] text-slate-500">Updated 3 minutes ago by the reporting service for all of your projects</p>
      <p id="tiny-ui"><a href="#t" className="text-[9px]">Terms of use</a></p>
      <div className="rounded-lg bg-blue-800 p-6"><p id="grey-on-blue" className="text-gray-300">Your trial ends in three days, so pick a plan to keep your work.</p></div>
      <p id="wide" className="tracking-[0.2em]">Every plan comes with unlimited projects and a shared calendar for the team.</p>
    </main>
  );
}
