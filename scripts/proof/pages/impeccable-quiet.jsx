// The impeccable batch, page C: near misses every new check must stay quiet on. A plain ground, a system face, clear
// heading steps, two rebuttal lines (not three), and lookalikes of each element fault.
const css = `
@keyframes spin { to { transform: rotate(360deg) } }
@keyframes hop { 50% { transform: translateY(-4px) } }
.spin { animation: spin 1s linear infinite }
.hop > * { animation: hop 0.6s ease-in-out infinite }
.hop { animation: hop 0.6s ease-in-out infinite }
`;
export function App() {
  return (
    <main className="mx-auto grid max-w-3xl gap-10 bg-white p-10 font-sans text-slate-700">
      <style>{css + 'html, body { background: #ffffff; margin: 0 }'}</style>
      <h1 className="text-5xl font-bold text-slate-900">Reports</h1>
      <p>Weekly numbers for the whole team, in one place.</p>
      <h2 className="text-3xl font-semibold text-slate-900">Usage</h2>
      <p>Fast. No setup.</p>
      <p>Not a tool. A teammate.</p>
      <p>Each project shows its own usage, and the totals roll up to the workspace.</p>
      <h2 className="text-3xl font-semibold text-slate-900">A long sentence set at a reading size is fine for a section heading here</h2>
      <div className="grid gap-4 rounded-xl border border-slate-200 p-6">
        <div className="-mx-6 -mt-6 rounded-t-xl border-b border-slate-200 bg-slate-50 px-6 py-3 font-semibold">Settings</div>
        <span className="w-fit rounded-full border border-slate-300 px-2 text-xs">Draft</span>
        <label className="grid gap-1 text-sm">Name<input className="rounded-md border border-slate-300 px-2 py-1" defaultValue="Reports" /></label>
        <p>Rename the project or move it to another team.</p>
      </div>
      <input className="rounded-md border px-2 py-1" placeholder="A real field draws its own caret" />
      <div className="flex items-center gap-2"><span className="spin inline-block h-4 w-4 rounded-full border-2 border-slate-300 border-t-slate-700" />Loading reports</div>
      <div className="hop flex gap-1"><span className="h-2 w-2 rounded-full bg-slate-400" /><span className="h-2 w-2 rounded-full bg-slate-400" /><span className="h-2 w-2 rounded-full bg-slate-400" /></div>
      <section className="h-72 p-8" style={{ backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.05), transparent 70%)' }}><h2 className="text-3xl font-semibold">A grey vignette is not a coloured haze</h2></section>
      <div role="application" aria-label="Canvas" className="p-8" style={{ backgroundImage: 'linear-gradient(to right, rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.06) 1px, transparent 1px)', backgroundSize: '24px 24px', minHeight: 160 }}>A drawing board ruled for drawing</div>
      <div role="progressbar" aria-valuenow={40} className="h-40 p-2" style={{ backgroundImage: 'repeating-linear-gradient(45deg, #e2e8f0 0 10px, #fff 10px 20px)' }}>Uploading 40 percent</div>
      <h3 className="w-fit bg-gradient-to-r from-sky-600 to-sky-600 bg-clip-text text-4xl font-bold text-transparent">One colour only</h3>
      <div className="rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 p-8 text-white">An indigo fade within one hue.</div>
      <div className="grid gap-2"><span className="w-fit rounded-full border border-slate-300 px-3 py-1 text-sm">Changelog</span><h2 className="text-4xl font-semibold">What changed this week</h2></div>
      <div className="rounded-xl bg-gradient-to-r from-violet-600 to-purple-500 p-8 text-white">A violet fade within one hue family.</div>
      <p>We put the speakers in the home theater room downstairs.</p>
      <p>E = mc<sup className="text-[9px]">2</sup> is set in the text, and its exponent stays small.</p>
      <footer className="text-[10.5px] text-slate-500">© 2026 Plans Inc. All rights reserved. Prices shown exclude local taxes where they apply.</footer>
      <div className="rounded-lg bg-blue-600 p-6 text-white">White words on a strong blue fill read as part of it.</div>
      <div className="rounded-lg bg-amber-100 p-6 text-amber-900">Deep amber words on a pale amber fill read as part of it.</div>
      <div className="grid gap-2"><p className="text-xs uppercase tracking-[0.2em]">Every plan includes these things</p></div>
      <div role="tabpanel" className="opacity-0">A closed tab's panel holds words nobody needs to see right now.</div>
      <div className="absolute opacity-0">An overlay that shows on hover, with a few words in it.</div>
      <p>Free for 14 days. No credit card required.</p>
      <p>Cancel any time. No hidden fees.</p>
      <p>Upgrade later. No setup fees.</p>
      <h2 style={{ textShadow: '0 1px 2px rgba(0,0,0,0.2)' }} className="text-3xl">A soft grey text shadow</h2>
      <button className="rounded-lg bg-violet-600 px-4 py-2 text-white shadow-lg shadow-violet-500/50">Offset tint on a light page</button>
      <div style={{ height: 1400 }} />
      <section className="opacity-0 p-6"><h2 className="text-2xl">Below the first screen, waiting for its reveal</h2><p>Words that arrive when scrolled to are fine down here.</p></section>
    </main>
  );
}
