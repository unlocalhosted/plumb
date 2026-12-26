// sm's page in these docs (docs/pages/sm.mdx): the docs' own look, with two touches of sm's identity (sm-look.css).
// Its one picture is the tree from its README art (github.com/unlocalhosted/sm, docs/readme/art.html): every order of
// three events from one start, the order that breaks the promise traced, drawn here in the docs' colours.
import './sm-look.css';
import { Toy } from '../site/Toy.jsx';

// the name as the title sets it: sm in mono, the rest in the title's face
export const SmTitle = () => <><span className="sm-mark">sm</span>, the state oracle</>;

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
const FAINT = 'color-mix(in oklab, var(--pl-ink) 22%, transparent)';

export function SmTree() {
  return (
    <figure className="sm-figure">
      <svg className="sm-tree" viewBox="0 0 700 276" role="img" aria-label="Every order of three events drawn as a tree from one start. Seven end kept; one, notice.show then upload.send then upload.cancel, breaks the promise.">
        {T.faint.map((d, k) => <path key={k} d={d} fill="none" stroke={FAINT} strokeWidth="1.5" />)}
        {T.traced.map((d, k) => <path key={k} d={d} fill="none" stroke="var(--pl-off)" strokeWidth="3" strokeLinecap="round" />)}
        {T.nodes.map((n, k) => <circle key={k} cx={n.cx} cy={n.cy} r={n.r} fill="var(--pl-paper)" stroke="var(--pl-ink)" strokeWidth="2" />)}
        {T.leaves.map(({ y, broken }, k) => broken
          ? <g key={k}>
              <line x1={T.x[3]} y1={y} x2={T.leafX - 14} y2={y} stroke="var(--pl-off)" strokeWidth="3" strokeLinecap="round" />
              <circle cx={T.leafX} cy={y} r="12" fill="var(--pl-off)" />
              <path d={`M${T.leafX - 4.5} ${y - 4.5} l9 9 m0 -9 l-9 9`} stroke="var(--pl-coral-on)" strokeWidth="2.6" strokeLinecap="round" />
              <text x={T.leafX + 20} y={y + 5} fontSize="14" fontWeight="600" fill="var(--pl-off)">broken</text>
            </g>
          : <g key={k}>
              <line x1={T.x[3]} y1={y} x2={T.leafX - 10} y2={y} stroke={FAINT} strokeWidth="1.5" />
              <path d={`M${T.leafX - 6} ${y} l4 4.5 l8 -9`} fill="none" stroke="var(--pl-on)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </g>)}
        {T.badges.map((b) => <g key={b.n}><circle cx={b.cx} cy={b.cy} r="11" fill="var(--pl-off)" /><text x={b.cx} y={b.cy + 4.5} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--pl-coral-on)" style={{ stroke: 'none' }}>{b.n}</text></g>)}
        <text x={T.x[0] - 14} y={T.start + 5} textAnchor="end" fontSize="14" fill="var(--pl-ink-2)">start</text>
      </svg>
      <ol className="sm-steps" aria-label="The order that breaks the promise"><li><b>1</b>notice.show</li><li><b>2</b>upload.send</li><li><b>3</b>upload.cancel</li></ol>
      <figcaption>All possible sequences of three events from the same starting state. Seven finish cleanly, and this path breaks the rule in three steps.</figcaption>
    </figure>
  );
}

// what sm does, in its four steps (its README's "How it works"), each with a toy of ours
export function SmFeatures() {
  return (
    <div className="sm-features">
      <div><Toy name="search" size={36} /><h3>1. Find</h3><p>It reads your files for values whose next state depends on the one they are in. A wizard's step counts; a tab bar doesn't.</p></div>
      <div><Toy name="table" size={36} /><h3>2. Write down</h3><p>Each machine gets a small table in <code>.state/</code>: its states, and the events that move it. Your code is never edited.</p></div>
      <div><Toy name="alert" size={36} /><h3>3. Check</h3><p>It compares the code with its table and looks for five bugs. This part needs no table at all.</p></div>
      <div><Toy name="grid" size={36} /><h3>4. Prove</h3><p>Add a promise to a table and <code>sm prove</code> tries every order of clicks, answers and cancels against it.</p></div>
    </div>
  );
}
