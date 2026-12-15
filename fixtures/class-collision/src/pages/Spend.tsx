import './spend.css';

export function Spend() {
  return (
    <section className="spend">
      <div className="chart">{[120, 80, 160].map((h) => <div key={h} className="bar" style={{ height: h }} />)}</div>
    </section>
  );
}
