import './styles.css';

export function App() {
  return (
    <main className="stack">
      <div className="chart">{[3, 5, 2].map((n) => <div key={n} className="bar seam" style={{ height: n * 10 }} />)}</div>
      <section className="card"><span className="tag">New</span><button className="cta ring">Go</button></section>
      <p className="brand odd wash">Hello</p>
    </main>
  );
}
