import { useEffect, useState } from 'react';
import { getJSON } from './api';

// Two things loaded together; if either can't load, the whole line goes, and nothing says why.
export function Stock() {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([getJSON<{ left: number }>('/api/stock.json'), getJSON<{ price: string }>('/api/price.json')])
      .then(([s, p]) => setLine(`${s.left} left · ${p.price}`), () => setLine(null));
  }, []);
  if (!line) return null;
  return <p className="stock">{line}</p>;
}
