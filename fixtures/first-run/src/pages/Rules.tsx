import { cloneElement, useEffect, useRef, useState, type ReactElement } from 'react';
import { Sheet } from '../demos/Sheet';
import './icons.css';

// Page cases from the 0.12.0-rc.1 review, each beside a control the check should still catch.
export function Rules() {
  const [at, setAt] = useState(0);
  const [moved, setMoved] = useState(false);
  useEffect(() => { requestAnimationFrame(() => requestAnimationFrame(() => setMoved(true))); }, []);
  return (
    <main style={{ display: 'grid', gap: 48, padding: 24, font: '16px system-ui', color: '#111' }}>
      <h1>Rules</h1>
      <Command />
      {/* a panel that opens and closes at one speed (exit-faster speaks), and a toggle with no motion of its own beside
          a ticker that swaps its words on a timer (the ticker isn't the toggle's) */}
      {/* a gallery card: a whole screen drawn at 40% under the card's link. Its tiny button and small field are the
          screen's, shown small: not judged. The bare tiny button after it is live: judged */}
      <a href="#screen" style={{ display: 'block', position: 'relative', width: 320, height: 160, overflow: 'hidden', border: '1px solid #ddd' }}>
        <span style={{ display: 'block', width: 800, height: 400, transform: 'scale(0.4)', transformOrigin: '0 0' }}>
          <button type="button" style={{ width: 16, height: 14, padding: 0, fontSize: 10 }}>x</button>
          <input aria-label="Preview search" style={{ fontSize: 12 }} />
        </span>
      </a>
      <button type="button" style={{ width: 16, height: 14, padding: 0, fontSize: 10 }}>y</button>
      {/* a debug strip mounted only in development, with a control that shows no focus: not the app's finding */}
      {import.meta.env.DEV && <DebugStrip />}
      <div><button type="button" style={{ outline: 'none', border: 0, background: '#eee' }}>Live</button></div>
      {/* a demo stage: a caption on the left, one button centred: the button isn't on a second edge */}
      <div style={{ background: '#f4f4f4', border: '1px solid #ddd', borderRadius: 12, padding: 16, width: 360 }}>
        <p style={{ margin: 0, fontSize: 14 }}>Primary button</p>
        <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><button type="button" style={{ padding: '8px 16px' }}>New Canvas</button></div>
      </div>
      {/* a toggle group drawn by its labels' boxes, each native radio hidden from sight: not a 1×1 target */}
      <div role="radiogroup" aria-label="Size" style={{ display: 'flex', gap: 4 }}>
        {['S', 'M', 'L'].map((s) => (
          <span key={s} style={{ position: 'relative', display: 'inline-grid', placeItems: 'center', width: 32, height: 32, border: '1px solid #ccc' }}>
            <input type="radio" name="size" aria-label={s} style={{ position: 'absolute', width: 1, height: 1, margin: -1, overflow: 'hidden', clipPath: 'inset(50%)', opacity: 0 }} />{s}
          </span>
        ))}
      </div>
      {/* an inert block (not scaled): its tiny button can't be used */}
      <div inert><button type="button" style={{ width: 16, height: 14, padding: 0, fontSize: 10 }}>z</button></div>
      {/* classes with no CSS that the end-to-end tests read (e2e/hooks.spec.ts): hooks, not broken */}
      <div className="is-drop row-hook">Drop here</div>
      <div className="row-zone is-over">Drop zone, hovered: a test selects both classes at once</div>
      {/* a class built at runtime from a family the stylesheet writes out in full: not broken */}
      <Icon name="check" />
      {/* a button component drawn as a link through its render prop: the role is the component's, not the tag's */}
      <RenderButton role="link" render={<a href="/rules">View the rules</a>} />
      {/* the same role written on the tag itself: said twice */}
      <a href="/rules" role="link">Rules again</a>
      {/* a full-width strip (vw: no phone toolbar moves it) and a full-height one (vh: it jumps) */}
      <div className="qq-wide" /><div className="qq-tall" />
      {/* shadow levels: three cards at a layered 12px, one plain 10px card (told to take 12px, by naming a card, never
          pasting the layers) and one 10px key with an inset highlight (a material: not judged) */}
      <div style={{ display: 'flex', gap: 24 }}>
        {[1, 2, 3].map((n) => <div key={n} className="qq-card" style={{ width: 60, height: 40, boxShadow: '0 1px 2px rgba(0,0,0,.1), 0 4px 12px rgba(0,0,0,.12)' }} />)}
        <div style={{ width: 60, height: 40, boxShadow: '0 4px 10px rgba(0,0,0,.12)' }} />
        <div style={{ width: 60, height: 40, boxShadow: 'inset 0 1px 0 rgba(255,255,255,.6), 0 4px 10px rgba(0,0,0,.12)' }} />
      </div>
      {/* a group whose parts sit further apart than the groups do only on a phone (gap-8 under md): found at 390px, and
          its before and after pictures are taken at 390px */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-8 md:gap-2"><span>Name</span><span>Field</span></div>
        <div className="flex flex-col gap-2"><span>Email</span><span>Field</span></div>
      </div>
      {/* a close button shown on hover is see-through at rest and still tapped: judged */}
      <button type="button" aria-label="Close" style={{ opacity: 0, width: 16, height: 16, padding: 0 }}>×</button>
      {/* a class with no CSS whose name a Set holds is not a hook: still dead */}
      <div className={SEEN.has('qq-dead-one') ? 'qq-dead-one' : ''}>Seen</div>
      {/* a header whose title and colourway switch are spread apart with no gap: apart on a desktop, touching on a phone,
          where it is an error and its pictures are taken. Each choice's radio is transparent and stretched over the
          header (its label isn't positioned), so it draws nothing: it is not where the switch's words are (MetalUI
          0.12.0-rc.9 review). The switch is a painted pill: on a phone the title meets its rim, not its words (rc.10) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', maxWidth: 600, position: 'relative' }}><span style={{ fontSize: 20, whiteSpace: 'nowrap' }}>A page title that meets its neighbour here</span><span style={{ display: 'flex', whiteSpace: 'nowrap', padding: '2px 10px', gap: 8, border: '1px solid #ccc', borderRadius: 999, background: '#fff' }}><label>Bone<input type="radio" name="colourway" style={{ position: 'absolute', inset: 0, opacity: 0, margin: 0 }} /></label><label>Graphite<input type="radio" name="colourway" style={{ position: 'absolute', inset: 0, opacity: 0, margin: 0 }} /></label></span></div>
      {/* two scroll areas: one on the page's flat ground (its scroll shadows are drawn on that colour) and a code block
          on its own dark gradient (never painted over with the page colour: told to use a mask) */}
      <div style={{ height: 80, overflowY: 'auto', width: 240 }}>{Array.from({ length: 12 }, (_, i) => <p key={i} style={{ margin: 0 }}>Row {i + 1}</p>)}</div>
      <pre style={{ height: 80, overflowY: 'auto', width: 240, margin: 0, color: '#d7d8db', background: 'radial-gradient(circle at 30% 20%, #3a3d42, #26282c)' }}>{Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join('\n')}</pre>
      <Panel />
      <Plain />
      <Ticker />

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
      {/* a translucent theme colour at a small size: the finding names the class, text-faint (the fixture builds no
          Tailwind, so the token's colour is also set inline) */}
      <p className="text-faint" style={{ color: 'oklch(0% 0 0 / 0.42)', fontSize: 11 }}>Last synced a minute ago</p>
      {/* the same token on a link, its label inheriting the colour: one finding with the line above, named text-faint */}
      <a href="#sync" className="text-faint" style={{ color: 'oklch(0% 0 0 / 0.42)', fontSize: 11 }}><span>Sync settings</span></a>
      {/* a colour set by a class of the project's own (a label style): the finding is named after it */}
      <style>{'.quiet-label { color: #c2c2c2; font-size: 12px }'}</style>
      <span className="quiet-label">Quiet label</span>
      {/* words in a display: contents wrapper are drawn: still judged */}
      <span style={{ display: 'contents', color: '#c8c8c8' }}>Contents caption</span>
      {/* a demo from a folder a person may leave out (exclude: src/demos): drawn here, judged only when it isn't left out */}
      <Sheet />
      {/* a folded note laid over a caption: closed, its words keep a box but aren't drawn, so nothing meets */}
      <div style={{ position: 'relative' }}>
        <p style={{ margin: 0 }}>Caption under a folded note</p>
        <details style={{ position: 'absolute', top: -22, left: 0 }}><summary style={{ fontSize: 11 }}>Numbers</summary><p style={{ margin: 0 }}>Hidden numbers that sit over the caption</p></details>
      </div>
      {/* cards that mount their words as they come near, a moment late: nothing here meets, the layout only moves */}
      <div style={{ display: 'grid', gap: 12 }}>{['Ease', 'Spring', 'Stagger', 'Overshoot', 'Anticipation', 'Follow-through'].map(name => <Late key={name} name={name} />)}</div>
    </main>
  );
}

// a command in a box that scrolls sideways once the window is narrow, its scrollbar hidden: nothing says more is there
export function Command() {
  return <pre style={{ overflowX: 'auto', scrollbarWidth: 'none', margin: 0, padding: 8, background: '#f4f4f4' }}>npx plumber check --page --url http://localhost:5173</pre>;
}

// a card that draws its body when it comes within 1000px of the window, 300 ms later (as a lazy list does)
function Late({ name }: { name: string }) {
  const at = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { setTimeout(() => setNear(true), 300); seen.disconnect(); } }, { rootMargin: '1000px' });
    if (at.current) seen.observe(at.current);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={at} style={{ minHeight: 40, border: '1px solid #ddd', padding: 8 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>{name}</h3>
      {near && <p style={{ margin: '4px 0 0', fontSize: 13 }}>A dashed outline (3 px, 12% ink) shows where {name.toLowerCase()} lands, and the words under it say how long it takes.</p>}
    </div>
  );
}

function Panel() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls="panel-body" onClick={() => setOpen(!open)}>Details</button>
      <div id="panel-body" data-state={open ? 'open' : 'closed'} style={{ opacity: open ? 1 : 0, transform: open ? 'none' : 'translateY(-6px)', transition: 'opacity 300ms ease-out, transform 300ms ease-out', pointerEvents: open ? 'auto' : 'none' }}>Panel words</div>
    </div>
  );
}

function Plain() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls="plain-body" onClick={() => setOpen(!open)}>More</button>
      <div id="plain-body" hidden={!open}>More words</div>
    </div>
  );
}

function Ticker() {
  const words = ['Reading', 'Checking', 'Done'];
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((n) => (n + 1) % words.length), 450); return () => clearInterval(t); }, []);
  return (
    <p style={{ display: 'inline-grid' }}>
      {words.map((w, k) => <span key={w} style={{ gridArea: '1 / 1', opacity: k === i ? 1 : 0, transition: 'opacity 250ms ease-out' }}>{w}</span>)}
    </p>
  );
}

function DebugStrip() {
  return <div><button type="button" style={{ outline: 'none', border: 0, background: '#eee' }}>Debug</button></div>;
}

function Icon({ name }: { name: string }) {
  return <span className={`qq-ic-${name}`} aria-hidden />;
}

function RenderButton({ render, ...props }: { render: ReactElement; role?: string }) {
  return cloneElement(render, { role: 'button', ...props });
}

const SEEN = new Set<string>();
SEEN.add('qq-dead-one');
