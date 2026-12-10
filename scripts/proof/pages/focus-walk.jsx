// The keyboard walk (craft/focus-unseen, src/craft-focus.ts): the fault, and every other right way to show focus,
// which must stay quiet. Tabbed through in this order.
function Field({ children }) {
  // another component draws the ring around what it holds (MetalUI's Field around a calendar input)
  return <div className="rounded-md border border-slate-300 px-3 py-2 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/40">{children}</div>;
}
function Card({ children }) {
  return <div className="rounded-lg bg-white p-4 shadow-sm has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-indigo-600">{children}</div>;
}
export function App() {
  return (
    <main className="mx-auto grid max-w-md gap-6 p-10">
      <h1 className="text-2xl font-semibold text-slate-900">Your account</h1>
      {/* the fault: the outline taken away, nothing in its place */}
      <button className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white outline-none">Save changes</button>
      {/* near misses: each shows focus its own way */}
      <button className="rounded-md bg-slate-100 px-4 py-2 text-sm font-medium text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2">Cancel</button>
      <a href="#help" className="text-sm text-indigo-700 no-underline outline-none focus-visible:underline">Get help</a>
      <button className="rounded-md px-4 py-2 text-sm text-slate-700 outline-none focus-visible:bg-slate-200">More options</button>
      <Field><input className="w-full text-sm outline-none" placeholder="Pick a date" /></Field>
      <Card><a href="#plan" className="text-sm font-medium text-slate-900 outline-none">Team plan</a></Card>
      <a href="#terms" className="text-sm text-slate-500">Terms</a>
      {/* the fault again, a field this time: its outline gone and no field around it */}
      <input className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none" placeholder="Your name" />
    </main>
  );
}
