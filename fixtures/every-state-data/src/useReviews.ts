import { useEffect, useState } from 'react';

export type Review = { id: number; who: string; stars: number; text: string };

// the reviews, loaded once: a hook of its own, as apps write them
export function useReviews() {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch('/api/reviews.json')
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((list: Review[]) => setReviews(list))
      .catch(() => setFailed(true));
  }, []);
  return { reviews, failed };
}
