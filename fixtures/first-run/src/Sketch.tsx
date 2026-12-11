import type { CSSProperties } from 'react';
import { Shape, Tile } from './components/Drawing';

export function Sketch() {
  return (
    <svg viewBox="0 0 10 10">
      <Shape d="M0 0h5v5z" className="fill-none stroke-fg" />
      <Shape d="M5 5h5v5z" className="fill-accent" />
      <Tile className="fill-accent" />
    </svg>
  );
}

// a fan of cards, each turned a little: --r is a rotation here
export function Fan() {
  return <div>{[0, 1, 2].map(i => <div key={i} className="rotate-(--r)" style={{ ['--r' as string]: `${(i - 1) * 2}deg` } as CSSProperties}>Card</div>)}</div>;
}
