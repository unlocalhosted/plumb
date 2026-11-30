import { useReviews } from './useReviews';

export function Reviews() {
  const { reviews, failed } = useReviews();
  // a failure draws nothing: the section is simply not there
  if (failed) return null;
  return (
    <section className="reviews" aria-busy={!reviews}>
      <h2>Reviews</h2>
      {!reviews ? (
        <p className="quiet">Loading reviews…</p>
      ) : reviews.length === 0 ? (
        <p className="quiet">No reviews yet.</p>
      ) : (
        <ul>
          {reviews.map((r) => (
            <li key={r.id} className="review">
              <span className="stars" aria-label={`${r.stars} of 5`}>{'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)}</span>
              <p>{r.text}</p>
              <span className="who">{r.who}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
