import { useEffect, useState } from 'react';

// Page cases from the 0.12.0-rc.1 review, each beside a control the check should still catch.
export function Rules() {
  const [at, setAt] = useState(0);
  const [moved, setMoved] = useState(false);
  useEffect(() => { requestAnimationFrame(() => requestAnimationFrame(() => setMoved(true))); }, []);
  return (
    <main style={{ display: 'grid', gap: 48, padding: 24, font: '16px system-ui', color: '#111' }}>
      <h1>Rules</h1>
      <Command />

      {/* a roving tab order of plain buttons: arrow keys move the one 0 */}
      <div style={{ display: 'flex', gap: 8 }} onKeyDown={e => { if (e.key === 'ArrowRight') setAt((at + 1) % 3); }}>
        {['One', 'Two', 'Three'].map((name, i) => <button key={name} tabIndex={at === i ? 0 : -1}>{name}</button>)}
      </div>
      {/* control: a lone button with tabindex="0" adds nothing */}
      <div><button tabIndex={0}>Save</button></div>

      {/* a section title over its grid of cards: the title sits closer than the rows do */}
      <section style={{ display: 'grid', gap: 24 }}>
        <h2 style={{ margin: 0 }}>Cards</h2>
        <div style={{ display: 'grid', rowGap: 40 }}>{['A', 'B', 'C'].map(n => <div key={n} style={{ height: 40, background: '#eee' }}>{n}</div>)}</div>
      </section>
      {/* control: two groups 12px apart whose own items are 32px apart */}
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gap: 32 }}><span>Name</span><input aria-label="Name" /></div>
        <div style={{ display: 'grid', gap: 32 }}><span>Email</span><input aria-label="Email" /></div>
      </div>

      {/* sliding in over 60 s: caught mid-move, it sits on fractions of a pixel */}
      <p style={{ margin: 0, transform: moved ? 'translateX(0px)' : 'translateX(97px)', transition: 'transform 60s linear' }}>Sliding in</p>
      {/* control: at rest half a pixel over */}
      <p style={{ margin: 0, transform: 'translateX(0.5px)' }}>Resting off the grid</p>

      {/* a caption sliding up over a line of text for 60 s, at rest 16px below it */}
      <div style={{ position: 'relative', height: 80 }}>
        <p style={{ margin: 0 }}>A line of body text</p>
        <p style={{ margin: 0, position: 'absolute', top: 40, transform: moved ? 'translateY(0)' : 'translateY(-40px)', transition: 'transform 60s linear' }}>A caption under it</p>
      </div>
      {/* control: two lines placed on top of each other at rest */}
      <div style={{ position: 'relative', height: 40 }}>
        <p style={{ margin: 0 }}>Words underneath</p>
        <p style={{ margin: 0, position: 'absolute', top: 4 }}>Words on top</p>
      </div>
      <p style={{ color: '#b0b0b0' }}>Saved</p>
      <p style={{ color: '#b0b0b0' }}>Synced</p>
      {/* dark text on a dark panel: the advice is to lighten it */}
      <div style={{ background: '#111', padding: 8 }}><p style={{ color: '#3a3a3a' }}>Draft</p><p style={{ color: '#3a3a3a' }}>Shared</p></div>
    </main>
  );
}

// a command in a box that scrolls sideways once the window is narrow, its scrollbar hidden: nothing says more is there
export function Command() {
  return <pre style={{ overflowX: 'auto', scrollbarWidth: 'none', margin: 0, padding: 8, background: '#f4f4f4' }}>npx plumber check --page --url http://localhost:5173</pre>;
}
