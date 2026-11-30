import { useEffect, useState } from 'react';
import { getXHR } from './api';

type Question = { id: number; q: string; a: string };

export function Questions() {
  const [list, setList] = useState<Question[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { getXHR<Question[]>('/api/questions.json').then(setList, () => setError(true)); }, []);
  return (
    <section className="questions">
      <h2>Questions</h2>
      {error ? <p className="problem">Couldn’t load the questions. <button type="button" onClick={() => location.reload()}>Try again</button></p>
        : !list ? <p className="quiet">Loading questions…</p>
        : list.length === 0 ? <p className="quiet">No questions yet.</p>
        : <dl>{list.map((x) => <div key={x.id} className="qa"><dt>{x.q}</dt><dd>{x.a}</dd></div>)}</dl>}
    </section>
  );
}
