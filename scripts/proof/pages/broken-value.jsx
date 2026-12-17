// The test page for experience/broken-value: a value the code couldn't work out, printed in the program's own word.
// Each case says whether the check speaks (caught) or stays quiet (near miss).
const orders = [];
const average = orders.reduce((sum, o) => sum + o.total, 0) / orders.length;
const user = { name: undefined, plan: { name: 'Team' } };

export function App() {
  return (
    <main className="mx-auto grid max-w-xl gap-6 p-10 text-slate-800">
      <h1 className="text-2xl font-semibold">Orders</h1>

      {/* caught: a division by nothing, shown as money */}
      <p id="nan-money">Average order: ${average.toFixed(2)}</p>

      {/* caught: a missing name in a greeting (a short line) */}
      <p id="hello-undefined">{`Hello, ${user.name}`}</p>

      {/* caught: a pager whose total never arrived, beside a figure */}
      <span id="pager">{`Page 1 of ${user.pages}`}</span>

      {/* caught: a whole record put where its name belongs */}
      <span id="object">{`Plan: ${user.plan}`}</span>

      {/* caught: a ratio over zero */}
      <strong id="infinity">{`${5 / 0}x faster`}</strong>

      {/* quiet: the words in code, a docs page explaining a value */}
      <p id="code">A missing field reads as <code>undefined</code> until it loads.</p>

      {/* quiet: prose that uses the word as a word */}
      <p id="prose">This setting stays undefined in the old plan and is set for you when the team moves to the new one.</p>

      {/* quiet: names that only start like one */}
      <p id="name">Nancy, Nullarbor and Infinityware joined this week.</p>

      {/* quiet: kept out of sight and out of the reading */}
      <span id="hidden" aria-hidden="true" style={{ position: 'absolute', opacity: 0 }}>NaN</span>

      {/* quiet: what the person typed */}
      <textarea id="typed" defaultValue="undefined" />
    </main>
  );
}
