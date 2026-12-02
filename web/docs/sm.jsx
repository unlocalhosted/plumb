// sm's page in these docs, drawn in sm's own terms (sm-look.css): the head with the tree of every order of events and
// the broken one traced, its four features with their drawings, and a finding as sm reports it. The drawings are the
// README art's (github.com/unlocalhosted/sm, docs/readme/art.html), drawn here as live SVG so they follow the scheme.
import './sm-look.css';

// every order of events, three steps deep: eight orders, one of them breaks the promise and is traced in red, its
// steps numbered on the path and named below
function tree() {
  const x = [64, 214, 364, 514], leafX = 604, top = 20, height = 250;
  const ys = (n) => Array.from({ length: n }, (_, i) => top + (height * (i + 0.5)) / n);
  const levels = [[top + height / 2], ys(2), ys(4), ys(8)];
  const curve = (l, i, j) => `M${x[l]} ${levels[l][i]} C ${x[l] + 70} ${levels[l][i]}, ${x[l + 1] - 70} ${levels[l + 1][j]}, ${x[l + 1]} ${levels[l + 1][j]}`;
  const faint = [], traced = [], badges = [], nodes = [], leaves = [];
  for (let l = 0; l < 3; l++) for (let i = 0; i < levels[l].length; i++) for (let c = 0; c < 2; c++) faint.push(curve(l, i, i * 2 + c));
  let i = 0;
  for (let l = 0; l < 3; l++) {
    const j = i * 2 + (l % 2); // the counterexample's turns: first, second, first
    traced.push(curve(l, i, j));
    badges.push({ n: l + 1, cx: (x[l] + x[l + 1]) / 2, cy: (levels[l][i] + levels[l + 1][j]) / 2 });
    i = j;
  }
  for (let l = 0; l < 4; l++) for (const y of levels[l]) nodes.push({ cx: x[l], cy: y, r: l === 0 ? 7 : 4.5 });
  levels[3].forEach((y, k) => leaves.push({ y, broken: k === i }));
  return { x, leafX, faint, traced, badges, nodes, leaves, start: levels[0][0] };
}
const T = tree();

export function SmHead() {
  return (
    <header className="sm-head">
      <p className="sm-name" aria-hidden="true">sm</p>
      <p className="sm-line"><b>a state oracle for coding agents.</b><br />every order tried; the one that breaks, found.</p>
      <svg className="sm-tree" viewBox="0 0 700 276" role="img" aria-label="Every order of three events drawn as a tree from one start. Seven end kept; one, notice.show then upload.send then upload.cancel, breaks the promise.">
        {T.faint.map((d, k) => <path key={k} d={d} fill="none" stroke="var(--sm-faint)" strokeWidth="1.5" />)}
        {T.traced.map((d, k) => <path key={k} d={d} fill="none" stroke="var(--sm-broken)" strokeWidth="3" strokeLinecap="round" />)}
        {T.nodes.map((n, k) => <circle key={k} cx={n.cx} cy={n.cy} r={n.r} fill="var(--sm-paper)" stroke="var(--sm-ink)" strokeWidth="2" />)}
        {T.leaves.map(({ y, broken }, k) => broken
          ? <g key={k}>
              <line x1={T.x[3]} y1={y} x2={T.leafX - 14} y2={y} stroke="var(--sm-broken)" strokeWidth="3" strokeLinecap="round" />
              <circle cx={T.leafX} cy={y} r="12" fill="var(--sm-broken)" />
              <path d={`M${T.leafX - 4.5} ${y - 4.5} l9 9 m0 -9 l-9 9`} stroke="var(--sm-paper)" strokeWidth="2.6" strokeLinecap="round" />
              <text x={T.leafX + 20} y={y - 3} fontSize="13" fontWeight="600" fill="var(--sm-broken)">broken</text>
              <text x={T.leafX + 20} y={y + 14} fontSize="13" fill="var(--sm-muted)">3 steps</text>
            </g>
          : <g key={k}>
              <line x1={T.x[3]} y1={y} x2={T.leafX - 10} y2={y} stroke="var(--sm-faint)" strokeWidth="1.5" />
              <path d={`M${T.leafX - 6} ${y} l4 4.5 l8 -9`} fill="none" stroke="var(--sm-kept)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </g>)}
        {T.badges.map((b) => <g key={b.n}><circle cx={b.cx} cy={b.cy} r="11" fill="var(--sm-broken)" /><text x={b.cx} y={b.cy + 4.5} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--sm-paper)" style={{ stroke: 'none' }}>{b.n}</text></g>)}
        <text x={T.x[0] - 14} y={T.start + 5} textAnchor="end" fontSize="13" fill="var(--sm-muted)">start</text>
      </svg>
      {/* the broken order's steps, named as text under the tree so they stay readable at any width */}
      <ol className="sm-steps" aria-label="The order that breaks the promise"><li><b>1</b>notice.show</li><li><b>2</b>upload.send</li><li><b>3</b>upload.cancel</li></ol>
      <p className="sm-cmd"><span>$</span>npm i -D @unlocalhosted/sm</p>
    </header>
  );
}

// the four features' drawings, in the same terms as the tree
const GLYPHS = {
  data: <><rect x="14" y="18" width="68" height="60" rx="8" fill="none" stroke="var(--sm-ink)" strokeWidth="3" /><rect x="14" y="18" width="68" height="16" rx="8" fill="var(--sm-ink)" /><path d="M14 34h68M40 34v44M14 50h68M14 64h68" stroke="var(--sm-ink)" strokeWidth="2" /></>,
  orders: <><path d="M16 48 C 34 48, 40 24, 58 24 M16 48 C 34 48, 40 48, 58 48" fill="none" stroke="var(--sm-faint)" strokeWidth="3" /><path d="M16 48 C 34 48, 40 72, 58 72" fill="none" stroke="var(--sm-broken)" strokeWidth="3.5" strokeLinecap="round" /><circle cx="16" cy="48" r="6" fill="var(--sm-paper)" stroke="var(--sm-ink)" strokeWidth="3" /><path d="M66 24 l4 4.5 l8 -9 M66 48 l4 4.5 l8 -9" fill="none" stroke="var(--sm-kept)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="72" cy="72" r="9" fill="var(--sm-broken)" /><path d="M68.5 68.5 l7 7 m0 -7 l-7 7" stroke="var(--sm-paper)" strokeWidth="2.6" strokeLinecap="round" /></>,
  react: <><circle cx="24" cy="48" r="12" fill="var(--sm-paper)" stroke="var(--sm-ink)" strokeWidth="3" /><circle cx="72" cy="48" r="12" fill="var(--sm-ink)" /><path d="M37 39 C 43 32, 49 32, 54 37" fill="none" stroke="var(--sm-ink)" strokeWidth="3" strokeLinecap="round" /><path d="M48 36.5 l6 0.5 l-0.5 -6" fill="none" stroke="var(--sm-ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><path d="M57 58 C 51 64, 45 64, 39 58" fill="none" stroke="var(--sm-faint)" strokeWidth="3" strokeLinecap="round" /></>,
  agents: <><rect x="12" y="18" width="72" height="60" rx="8" fill="none" stroke="var(--sm-ink)" strokeWidth="3" /><path d="M24 38 l8 7 l-8 7" fill="none" stroke="var(--sm-ink)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M38 62h14" stroke="var(--sm-ink)" strokeWidth="3.5" strokeLinecap="round" /><text x="72" y="54" textAnchor="end" fontSize="22" fontWeight="800" fill="var(--sm-kept)" fontFamily="var(--sm-mono)">{'{}'}</text></>,
};
const Glyph = ({ name }) => <svg viewBox="0 0 96 96" aria-hidden="true">{GLYPHS[name]}</svg>;

export function SmFeatures() {
  return (
    <div className="sm-features">
      <div><Glyph name="data" /><h3>State as data</h3><p>A table is a <code>/** @machine */</code> object beside the state it describes, or a file of its own. Parsed, never run.</p></div>
      <div><Glyph name="orders" /><h3>Every order tried</h3><p><code>sm prove</code> tries every order of clicks, late answers and closes against what each table promises.</p></div>
      <div><Glyph name="react" /><h3>Read from React</h3><p><code>useState</code> and refs are read as fields; <code>sm draft</code> writes the table the code implies.</p></div>
      <div><Glyph name="agents" /><h3>Answers for agents</h3><p>Every answer comes as JSON too, with the line, the steps and the fix, for an agent to act on.</p></div>
    </div>
  );
}

export function SmFinding() {
  return (
    <div className="sm-finding" role="figure" aria-label="A finding from sm check">
      <p className="where"><span className="rule">sm/promise-broken</span><span className="file">.state/systems/upload-notice.json:24</span></p>
      <p><code>upload-notice</code> breaks its promise <code>noticeOnlyWhileSending</code>: the notice can show while nothing is sending.</p>
      <ol className="sm-steps" aria-label="The steps that break it">
        <li><b>1</b>notice.show</li><li><b>2</b>upload.send</li><li><b>3</b>upload.cancel</li>
      </ol>
      <p className="fix"><b>Fix:</b> make one wait for the other, and say how in the system: a link on the event that starts one, <code>{'{ "when": "notice.show", "only": ["upload.sending"] }'}</code>.</p>
    </div>
  );
}
