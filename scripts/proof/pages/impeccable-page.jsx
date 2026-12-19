// The impeccable batch, page A: the faults that belong to the whole page. Set in Inter on a cream ground, headings that
// barely step up from the words, and three lines that land on a set-up and a rebuttal.
export function App() {
  return (
    <main style={{ fontFamily: 'Inter, system-ui, sans-serif', background: '#f7f3ea', minHeight: '100vh' }} className="p-10 text-stone-800">
      <style>{'html, body { background: #f7f3ea; margin: 0 }'}</style>
      <h1 style={{ fontSize: 19, fontWeight: 500 }}>Plan your week with the whole team</h1>
      <p style={{ fontSize: 16 }}>Shared calendars, notes and tasks, kept together so nobody has to ask where things are.</p>
      <h2 style={{ fontSize: 18, fontWeight: 500 }}>Calendars</h2>
      <p style={{ fontSize: 16 }}>Fast. No setup.</p>
      <p style={{ fontSize: 16 }}>See everyone's week at once and find a time that works for the people who need to be there.</p>
      <h2 style={{ fontSize: 18, fontWeight: 500 }}>Notes</h2>
      <p style={{ fontSize: 16 }}>Not a tool. A teammate.</p>
      <p style={{ fontSize: 16 }}>Write the plan once and link it from every task it touches, so the reason travels with the work.</p>
      <h2 style={{ fontSize: 18, fontWeight: 500 }}>Tasks</h2>
      <p style={{ fontSize: 16 }}>Built once. Just works.</p>
      <p style={{ fontSize: 16 }}>Give each task one owner and one date, and the week view shows who is carrying what before it slips.</p>
    </main>
  );
}
