// A control page for the three taste notes MetalUI's review judged noise (0.12, rounds 3-7), with the cases each must
// still catch. Open with no `corner-shape` anywhere: round corners are the page's own system.
const card = { background: '#fff', borderRadius: 24, boxShadow: '0 1px 3px rgb(0 0 0 / .12)', padding: 24, width: 420 };
export function App() {
  return (
    <main style={{ display: 'grid', gap: 32, padding: 40, background: '#f4f4f2', fontFamily: 'system-ui, sans-serif' }}>
      {/* quiet: a section heading tracked in like SF Pro's 17-20pt sizes */}
      <h2 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.024em', margin: 0 }}>Colour foundations</h2>
      {/* quiet: the same heading with its words in a link (neon's review, turn 12) */}
      <h2 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.024em', margin: 0 }}><a href="#buttons" style={{ color: 'inherit' }}>Buttons</a></h2>
      {/* caught: body text squeezed past a face's own tracking */}
      <p style={{ fontSize: 15, letterSpacing: '-0.035em', margin: 0 }}>Every surface takes its colour from one of four roles, so a theme can swap them at once.</p>
      {/* caught: a heading squeezed well past a heading's tracking */}
      <h3 style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.05em', margin: 0 }}>Pressed states</h3>

      {/* quiet: a large round-cornered card, on a page that never shapes corners */}
      <section style={{ ...card, height: 220 }}><h3 style={{ margin: 0, fontSize: 16 }}>Surfaces</h3><p style={{ fontSize: 14 }}>Cards sit one step above the ground.</p></section>

      {/* quiet: a box of controls; each control speaks in its own component's voice */}
      <section style={{ ...card, display: 'grid', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Smart controls</h3>
        <p style={{ margin: 0, fontSize: 14, color: '#555' }}>Try each state.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button style={{ fontSize: 13, fontWeight: 600, padding: '6px 12px', background: '#111', color: '#fff', border: 0, borderRadius: 8 }}>Primary</button>
          <button style={{ fontSize: 12, fontWeight: 500, padding: '4px 10px', background: '#eee', color: '#333', border: 0, borderRadius: 6, textTransform: 'uppercase' }}>Small</button>
          <button style={{ fontSize: 15, fontWeight: 700, padding: '8px 16px', background: '#c72b21', color: '#fff', border: 0, borderRadius: 10 }}>Danger</button>
          <button style={{ fontSize: 13, fontStyle: 'italic', padding: '6px 12px', background: 'none', color: '#2457c5', border: '1px solid #ccd', borderRadius: 8 }}>Ghost</button>
        </div>
      </section>

      {/* quiet: a colour specimen; the names are set in their own colours */}
      <section style={{ ...card, display: 'grid', gap: 6 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Accents</h3>
        <p style={{ margin: 0, fontSize: 14, color: '#555' }}>Each accent at its text weight.</p>
        {['#c72b21', '#2457c5', '#1f8a4c', '#a05a00', '#7a3fc4', '#0b7f86'].map((c) => <span key={c} style={{ fontSize: 14, color: c }}>{c}</span>)}
      </section>

      {/* caught: a card written in seven type styles */}
      <section style={{ ...card, display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#888' }}>New</span>
        <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Quarterly report</h3>
        <span style={{ fontSize: 16, fontWeight: 500 }}>Revenue is up</span>
        <p style={{ margin: 0, fontSize: 14 }}>Sales grew in every region this quarter.</p>
        <em style={{ fontSize: 13 }}>Draft, not final</em>
        <small style={{ fontSize: 12, color: '#999' }}>Updated today</small>
        <strong style={{ fontSize: 18, fontWeight: 800 }}>$4.2M</strong>
      </section>
      {/* caught: the same seven styles in a card whose whole face is one link (neon's review, turn 12) */}
      <article style={{ ...card }}>
        <a href="#report" style={{ display: 'grid', gap: 6, color: 'inherit', textDecoration: 'none' }}>
          <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#888' }}>New</span>
          <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Annual report</h3>
          <span style={{ fontSize: 16, fontWeight: 500 }}>Costs are down</span>
          <p style={{ margin: 0, fontSize: 14 }}>Spending fell in every team this year.</p>
          <em style={{ fontSize: 13 }}>Draft, not final</em>
          <small style={{ fontSize: 12, color: '#999' }}>Updated today</small>
          <strong style={{ fontSize: 18, fontWeight: 800 }}>$1.1M</strong>
        </a>
      </article>
    </main>
  );
}
