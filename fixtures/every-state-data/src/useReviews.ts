import { useEffect, useState } from 'react';
import { getJSON } from './api';

export type Review = { id: number; who: string; stars: number; text: string };

// the reviews, loaded once: a hook of its own, as apps write them
export function useReviews() {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getJSON<Review[]>('/api/reviews.json').then(setReviews, () => setFailed(true));
  }, []);
  return { reviews, failed };
}
